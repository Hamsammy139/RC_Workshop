#!/usr/bin/env node
/*
 * UI_Dimensions_Controls_Themes_Spec.md §3.2: for each hidden print key, build at two values and compare the part bytes.
 * Same bytes → print-only (hidden). Different bytes → it shapes the part (kept visible under a shape name, or noted).
 * A one-off check, not in run-all.js:  node tests/browser/keycheck-print.js
 */
"use strict";
const path = require("path");
const DIST = "file://" + path.join(__dirname, "..", "..", "dist", "rock_slider_skid_designer.html");
(async () => {
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } }); await offline(ctx);
  const page = await ctx.newPage();
  const open = async () => { await page.goto("about:blank"); await page.goto(DIST, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 400); };
  const settle = () => idle(page, 2500);
  const snap = tab => page.evaluate(t => {
    const sum = a => a ? Array.from(a).reduce((s, v, i) => (s + v * ((i % 97) + 1)) % 1e9, 0) : null;
    // the part bytes only: names and the STL header carry the set / accessory tag, which hashes every saved key (hidden ones too)
    const body = d => { if (!d) return null; if (typeof d === "string") return /^solid/.test(d) ? new TextEncoder().encode(d.split("\n").slice(1).join("\n")) : new TextEncoder().encode(d);
      const u = d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength); return u.subarray(84); };
    const fsum = l => (l || []).filter(f => /\.stl$/i.test(f.name)).map(f => sum(body(f.data))).join(" ");
    if (t === "skid") return { mesh: sum(SkidApp.exportMesh(SkidApp.readP()).pos) };
    if (t === "slider") { const l = SliderApp.last(); return { mesh: l ? sum(l.world) : null }; }
    if (t === "bumper") return { mesh: sum(BumperApp.current().core.pos), files: fsum(BumperApp.files(true)) };
    if (t === "rearBumper") return { mesh: sum(RearBumperApp.current().core.pos), files: fsum(RearBumperApp.files(true)) };
    if (t === "accessories") return { files: fsum(AccessoryApp.files()), n: (AccessoryApp.files() || []).length };
  }, tab);
  const setEl = (id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); return e.value; }, [id, v]);
  const keys = [
    ["skid", "sk-material", "PETG", "PLA"], ["skid", "sk-lineW", "0.45", "0.6"], ["skid", "sk-adOrient", null, null],
    ["slider", "sl-material", null, null], ["slider", "sl-filamentPrice", "20", "35"], ["slider", "sl-nozzle", null, null],
    ["bumper", "bp-bpMat", "PETG", "PACF"], ["bumper", "bp-bpLineW", "0.45", "0.6"], ["bumper", "bp-bbGutter", "3", "8"], ["bumper", "bp-bfPose", null, null],
    ["rearBumper", "rb-bpMat", "PETG", "PACF"], ["rearBumper", "rb-bpLineW", "0.45", "0.6"], ["rearBumper", "rb-bbGutter", "3", "8"], ["rearBumper", "rb-bfPose", null, null],
  ];
  const out = [];
  for (const [tab, id, a0, b0] of keys) {
    await open(); await page.evaluate(t => Shell._test.setTab(t), tab); await settle();
    const exists = await page.evaluate(id => { const e = document.getElementById(id); return e ? { opts: e.tagName === "SELECT" ? [...e.options].map(o => o.value) : null, v: e.value } : null; }, id);
    if (!exists) { out.push(`${tab} ${id}: (no such control)`); continue; }
    const a = a0 != null ? a0 : exists.opts[0], b = b0 != null ? b0 : exists.opts[exists.opts.length - 1];
    await setEl(id, a); await settle(); const A = await snap(tab);
    await setEl(id, b); await settle(); const B = await snap(tab);
    const same = JSON.stringify(A) === JSON.stringify(B), meshSame = A.mesh === B.mesh;
    out.push(`${tab} ${id} ${a}→${b}: ${same ? "same bytes" : meshSame ? "mesh same; " + diff(A, B) : "MESH DIFFERS"}`);
  }
  function diff(A, B) { return Object.keys(A).filter(k => A[k] !== B[k]).map(k => k + " differs").join(", "); }
  // accessories: the hidden print.* keys, through the recipe
  await open(); await page.evaluate(() => Shell._test.setTab("accessories")); await settle();
  for (const [k, a, b, thick] of [["orient", "auto", "__last"], ["printer", "enc256", "S1"], ["material", "PETG", "PLA"], ["copies", 1, 3], ["nozzle", 0.4, 0.6], ["layer", 0.2, 0.12], ["minWall", 0.8, 1.6], ["gapCopies", 4, 10], ["minWall", 0.8, 1.6, true], ["nozzle", 0.4, 0.6, true]]) {
    const r0 = await page.evaluate(() => JSON.parse(JSON.stringify(AccessoryApp.getState())));
    const rec = r0.recipe || r0; const cur = rec.print && rec.print[k];
    let vals = [a, b];
    if (b === "__last") vals = [cur, "side"]; // orientation: Auto against one fixed choice
    const res = [];
    for (const v of (vals || [cur, cur])) { await page.evaluate(([k, v, thick]) => { const s = JSON.parse(JSON.stringify(AccessoryApp.getState())); const r = s.recipe || s; r.print[k] = v; if (thick) r.print.thicken = true; AccessoryApp.applyRecipe(r, true); }, [k, v, thick]); await settle(); res.push(await snap("accessories")); }
    out.push(`accessories print.${k}${thick ? " (Thicken on)" : ""} ${vals.join("→")}: ${res[0].files === res[1].files ? "same bytes" : "part bytes differ (" + res[0].n + " → " + res[1].n + " files)"}`);
  }
  console.log(out.join("\n"));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
