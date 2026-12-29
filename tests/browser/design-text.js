#!/usr/bin/env node
/*
 * v0.65.0: text in a design from someone else never runs in the page.
 *  1. HTML in a keep-out's name, the deck's height mode and the body mount's hole count, in a file and in a link: nothing runs
 *  2. ordinary text stays: a plate that says "<HAM & CO>", a keep-out called "A<B"
 *  3. the set's ZIP: no file in it is empty (the plate's 3MF was, v0.10.0 to v0.64.0)
 * Needs Playwright + Chromium:  node tests/browser/design-text.js
 */
"use strict";
const path = require("path"), ROOT = path.join(__dirname, "..", ".."), C = require("../check.js")(), ok = C.ok, DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
(async () => {
  const { launch, idle, offline, dlBytes } = require("./helpers.js"), browser = await launch(), ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }), errors = []; await offline(ctx);
  await ctx.addInitScript(() => { window.__ran = []; });
  const page = await ctx.newPage(); page.on("pageerror", e => errors.push(e.message));
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 90000 }); await idle(page, 800); };
  const tabs = async () => { for (const t of ["slider", "flatbed", "bodyMount"]) { await page.evaluate(t => Shell._test.setTab(t), t); await idle(page, 1500); } };
  await open(DIST); await tabs();

  C.section("1. HTML in a design");
  const bad = await page.evaluate(() => { const s = JSON.parse(JSON.stringify(Shell.fullState())), x = n => `"><img src=x onerror="__ran.push('${n}')">`;
    s.flatbed.keepouts = [{ name: "Box" + x("keepout"), pos: [-100, 45, 60], size: [200, 60, 200], mirror: true }]; s.flatbed.ko = Object.assign({}, s.flatbed.ko, { mode: "check" }); s.flatbed.deck.heightMode = "low" + x("height"); s.bodyMount.block.baseN = "2" + x("base");
    const ids = [...document.querySelectorAll("[data-hole]")].map(e => e.dataset.hole); window.__holes = ids.length; ids.forEach(k => { s.link.overrides[k] = `1" autofocus onfocus="__ran.push('hole')`; }); return JSON.stringify(s); });
  await page.evaluate(t => Shell.importText(t, "bad.json", document.createElement("div")), bad); await tabs(); await page.waitForTimeout(500);
  const seen = await page.evaluate(() => ({ ran: __ran, checks: document.getElementById("fb-checks").textContent, img: document.querySelectorAll('img[src="x"], [onfocus]').length, holes: window.__holes }));
  ok(!seen.ran.length && !seen.img && seen.holes > 0, `a file: nothing ran (${seen.ran.join(", ")}; ${seen.img} left, ${seen.holes} slider holes tried)`); ok(/keep-out "Box/.test(seen.checks), "a file: the keep-out's check shows its name as text");
  await open(DIST + "#cfg=" + Buffer.from(bad).toString("base64")); await tabs(); await page.waitForTimeout(500);
  const l = await page.evaluate(() => ({ ran: __ran, n: (Shell.fullState().flatbed.keepouts || []).length })); ok(!l.ran.length && l.n === 1, `a link: it opened, nothing ran (${l.ran.join(", ")})`);

  C.section("2. Ordinary text");
  await open(DIST); await tabs(); await page.evaluate(() => Shell._test.setTab("plate")); await idle(page, 800);
  const back = await page.evaluate(() => { const s = JSON.parse(JSON.stringify(Shell.fullState())), k = Object.keys(s.plate).includes("midText") ? s.plate : s.plate.P || s.plate; k.midText = "<HAM & CO>"; s.flatbed.keepouts = [{ name: "A<B", pos: [0, 45, 60], size: [20, 20, 20], mirror: true }];
    Shell.importText(JSON.stringify(s), "ok.json", document.createElement("div")); const t = Shell.fullState(); return [JSON.stringify(t.plate).includes("<HAM & CO>"), t.flatbed.keepouts[0].name]; });
  ok(back[0] && back[1] === "A<B", `the plate's words and a keep-out's name are kept: ${back.join(", ")}`);

  C.section("3. The set's ZIP");
  const files = await page.evaluate(() => { const i = document.getElementById("as-part-plate"); if (!i.checked) i.click(); return i.id; }); await idle(page, 800);
  const [d] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), page.evaluate(() => { Shell._test.setTab("assembly"); Shell.exportPart("set"); })]);
  const z = await dlBytes(d), dv = new DataView(z.buffer, z.byteOffset, z.byteLength), out = []; for (let o = 0; o + 30 <= z.length && dv.getUint32(o, true) === 0x04034b50;) { const n = dv.getUint16(o + 26, true), x = dv.getUint16(o + 28, true), sz = dv.getUint32(o + 18, true); out.push([z.slice(o + 30, o + 30 + n).toString(), sz]); o += 30 + n + x + sz; }
  ok(out.some(f => /\.3mf$/.test(f[0]) && f[1] > 1000) && out.every(f => f[1] > 0), `no empty file (${files}): ${out.map(f => f.join(" ")).join(", ")}`);
  ok(!errors.length, `no page errors ${errors.slice(0, 3).join(" | ")}`);
  await browser.close(); C.finish(); process.exit();
})().catch(e => { console.error(e); process.exit(1); });
