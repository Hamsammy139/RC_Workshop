#!/usr/bin/env node
/*
 * v0.28.0 (Code_Review_and_Simplify_v0.26.0_Spec.md E1 / D6): a skid edit rebuilds the sliders and bumpers only when a value they
 * read from the skid changed. The net for that: after each skid edit, the set's tag and every set file (names and bytes) are the
 * same as a fresh page opened with the saved link, whether or not the sliders were rebuilt. And a rail-width edit does rebuild.
 * Fixture: the strap-side set (a Match-skid set with sliders, 2026-12-13), plus the front bumper in the set.
 *   node tests/browser/skip-rebuilds.js
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const Z = fs.readFileSync(path.join(__dirname, "fixtures", "strap-side-2026-12-13.z.txt"), "utf8").trim();
const C = require("../check.js")();

(async () => {
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } }); await offline(ctx);
  const errors = [];
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 1500); };
  const settle = () => idle(page, 1500);
  // the set's tag and files: names, and a hash of each file's bytes past the 80-byte STL header
  const state = () => page.evaluate(() => {
    const h = d => { const u = d instanceof Uint8Array ? d : d instanceof ArrayBuffer ? new Uint8Array(d) : typeof d === "string" ? new TextEncoder().encode(d) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
      let x = 0x811c9dc5; for (let i = 80; i < u.length; i++) { x ^= u[i]; x = Math.imul(x, 16777619) >>> 0; } return x.toString(16) + ":" + u.length; };
    return { tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name + "=" + h(f.data)) };
  });
  const mark = () => page.evaluate(() => { window.__lb = SliderApp.last(); });
  const rebuilt = () => page.evaluate(() => SliderApp.last() !== window.__lb);
  const setVal = (id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, [id, v]);
  const link = async () => { await page.evaluate(() => Shell._test.saveNow()); return page.evaluate(() => location.href); };

  C.section("1. Skid edits: the set matches a fresh page with the saved link");
  await open(DIST + "#z=" + Z);
  await page.evaluate(() => { Shell.setInc("bumper", true); Shell._test.setTab("skid"); }); await settle();
  let skipped = 0;
  // values that change the skid (the mounting pattern, its counterbores, an end ramp) and the rail width; whichever they are, the set must match a fresh page
  for (const [id, v] of [["sk-patHole", "3.2"], ["sk-patX", "2"], ["sk-cbDia", "6.5"], ["sk-aRampH", "3"], ["sk-widY", null]]) {
    const has = await page.evaluate(id => !!document.getElementById(id), id); if (!has) { C.note(`${id}: not on this page`); continue; }
    const val = v !== null ? v : String(+(await page.evaluate(() => document.getElementById("sk-widY").value)) + 2);
    await mark(); await setVal(id, val); await settle();
    const re = await rebuilt(), a = await state(), url = await link();
    await open(url); const b = await state();
    if (!re) skipped++;
    C.note(`${id}: sliders ${re ? "rebuilt" : "not rebuilt"}`);
    C.ok(a.tag === b.tag && JSON.stringify(a.files) === JSON.stringify(b.files), `${id} = ${val}: same tag (${a.tag} / ${b.tag}) and ${a.files.length} set files as a fresh page (sliders ${re ? "rebuilt" : "not rebuilt"})`);
    if (id === "sk-widY") C.ok(re, "a rail-width edit rebuilds the sliders");
    await page.evaluate(() => Shell._test.setTab("skid")); await settle();
  }
  C.ok(skipped >= 1, `at least one skid edit skipped the slider rebuild (${skipped})`);
  C.ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  await browser.close();
  C.finish();
})().catch(e => { console.error(e); process.exit(1); });
