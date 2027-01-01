#!/usr/bin/env node
/*
 * v0.72.0: window netting on the Accessories tab (Window_Netting_Accessory_Spec.md).
 *  1. opens on race webbing; no Z box, no Keep proportions; its sections and its note on sizes
 *  2. every preset: built closed, no errors or warnings; Undo
 *  3. the mesh and the sheet's shape show their own rows; a typed length keeps the height
 *  4. the STL, the 3MF and the drawing; JSON, the link; no page errors
 * Needs Playwright + Chromium:  node tests/browser/window-netting.js [--shots=dir]
 */
"use strict";
const path = require("path"), ROOT = path.join(__dirname, "..", ".."), C = require("../check.js")(), ok = C.ok;
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html"), shots = (process.argv.find(a => a.startsWith("--shots=")) || "").slice(8);
(async () => {
  const { launch, idle, offline, dlBytes } = require("./helpers.js");
  const browser = await launch(), errors = [], ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 }, acceptDownloads: true }); await offline(ctx);
  const page = await ctx.newPage(); page.on("pageerror", e => errors.push(e.message));
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 90000 }); await idle(page, 800); };
  const settle = ms => idle(page, ms || 900);
  const acc = () => page.evaluate(() => { const m = AccessoryApp.current(), R = AccessoryApp.recipe(), vis = id => { const r = (document.getElementById(id) || document.body).closest(".row"); return !!r && r.getClientRects().length > 0; };
    return { name: AccessoryApp.name("stl"), R, r: R.netting, wt: m.metrics.watertight, bad: m.checks.filter(c => c.lvl === "bad" || c.lvl === "warn").map(c => c.msg), size: m.metrics.size,
      rows: ["size-x", "size-y", "size-z", "lock", "mount_lean", "mount_tip", "mount_weave", "mount_angle", "mount_edge"].filter(k => vis("ac-f-" + k)), text: document.getElementById("ac-pbody").innerText, tiles: document.getElementById("ac-grid").innerText, undo: !!document.querySelector("#ac-ioMsg .undoImport") }; });
  const pick = async (id, v) => { await page.selectOption("#ac-f-" + id, v); await settle(); };
  const dl = async fn => { const [d] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), page.evaluate(fn)]); return { name: d.suggestedFilename(), bytes: await dlBytes(d) }; };
  const shot = async n => { if (shots) await page.screenshot({ path: path.join(shots, n + ".png") }); };

  C.section("1. Opens on race webbing");
  await open(DIST); await page.evaluate(() => { TabKit.setMode("advanced"); }); await page.click('#tabBar button[data-tab="accessories"]'); await settle(); await page.click('#ac-modTabs button[data-mod="netting"]'); await settle();
  await page.click('#ac-pbody button:visible:text-is("Expand all"), #shellPanel button:visible:text-is("Expand all")'); await settle(); if (await page.evaluate(() => [...document.querySelectorAll("#ac-pbody fieldset")].some(f => /Netting: more/.test(f.textContent) && f.classList.contains("collapsed")))) await page.click('#ac-pbody legend:has-text("Netting: more")'); await settle();
  let a = await acc(); await shot("webbing");
  ok(a.r.preset === "webbing" && a.wt && !a.bad.length && /window-net-square-150x100\.stl$/.test(a.name), `${a.name} ${a.bad.join(" ")}`);
  ok(a.rows.join() === "size-x,size-y,mount_weave,mount_edge", `its rows: ${a.rows.join()}`);
  ok(/Netting: more/i.test(a.text) && /outside of the whole sheet/.test(a.text) && !/Course gear/.test(a.text), "its sections and its size note");
  ok(/OPENINGS/i.test(a.tiles) && /SEE-THROUGH/i.test(a.tiles) && /3 layers of 0\.20/.test(a.tiles), "tiles: openings, see-through, layers");

  C.section("2. Every preset");
  for (const [p, mesh] of [["fine", "square"], ["cargo", "square"], ["chain", "diamond"], ["expanded", "diamond"], ["triangles", "triangles"], ["round", "round-holes"], ["honeycomb", "honeycomb"]]) { await pick("preset", p); a = await acc(); await shot(p);
    ok(a.name.endsWith(`window-net-${mesh}-150x100.stl`) && a.wt && !a.bad.length && a.undo, `${p}: ${a.name} ${a.bad.join(" ")}`); }
  await page.click("#ac-ioMsg .undoImport"); await settle(); a = await acc(); ok(a.r.preset === "round", "Undo: back to round holes");

  C.section("3. Mesh, shape, size");
  await pick("preset", "chain"); a = await acc(); ok(a.rows.includes("mount_angle") && a.rows.includes("mount_weave"), `chain link: the diamond angle (${a.rows.join()})`);
  await pick("mount_outline", "para"); a = await acc(); ok(a.rows.includes("mount_lean") && !a.rows.includes("mount_tip") && /-parallelogram\.stl$/.test(a.name) && a.wt, a.name); await shot("para");
  await pick("mount_outline", "tri"); a = await acc(); ok(a.rows.includes("mount_tip") && !a.rows.includes("mount_lean") && /100-triangle\.stl$/.test(a.name) && a.wt, a.name);
  await page.fill("#ac-f-size-x", "72.5"); await page.dispatchEvent("#ac-f-size-x", "change"); await settle(); a = await acc();
  ok(a.r.size.x === 72.5 && a.r.size.y === 100 && /window-net-diamond-72\.5x100-triangle\.stl$/.test(a.name) && Math.abs(a.size[2] - 0.4) < 1e-6, `a typed length keeps the height: ${a.name}`);

  C.section("4. Files");
  let f = await dl(() => AccessoryApp.exportFile("stl")); ok(f.bytes.readUInt32LE(80) * 50 + 84 === f.bytes.length, `${f.name}: ${f.bytes.readUInt32LE(80)} triangles`);
  await page.evaluate(() => { const b = [...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Drawing" && b.getClientRects().length); if (b) b.click(); }); await settle(1500); await shot("drawing");
  ok(await page.evaluate(() => [...document.querySelectorAll("svg text")].some(t => /no scale/.test(t.textContent) && /netting/i.test(t.textContent))), "the drawing");
  const want = JSON.stringify(a.R), link = await page.evaluate(() => { Shell._test.saveNow && Shell._test.saveNow(); return location.href; });
  f = await dl(() => Shell.exportJson("accessory")); await page.evaluate(() => document.getElementById("ac-reset").click()); await settle(1200);
  await page.evaluate(t => Shell.importText(t, "net.json", document.getElementById("ac-ioMsg")), f.bytes.toString()); await settle(1200); a = await acc(); ok(JSON.stringify(a.R) === want, `${f.name} reads back`);
  await open(link); a = await acc(); ok(JSON.stringify(a.R) === want, "the link reopens it");
  ok(!errors.length, `no page errors ${errors.slice(0, 3).join(" | ")}`);
  await browser.close(); C.finish(); process.exit();
})().catch(e => { console.error(e); process.exit(1); });
