#!/usr/bin/env node
/*
 * v0.65.0: the roof rack on the Accessories tab (Roof_Rack_Accessory_Spec.md).
 *  1. opens on the four-door platform; no Z box, no Keep proportions; its sections and its note on sizes
 *  2. every preset: built closed, no errors or warnings; Undo
 *  3. the style: its own rows, its own slats, the typed length and width stay; Back to the preset size keeps the options
 *  4. the washer plates are on the plate and in the files, not in the view; split files; the drawing's drill template
 *  5. JSON, the link; no page errors
 * Needs Playwright + Chromium:  node tests/browser/roof-rack.js [--shots=dir]
 */
"use strict";
const path = require("path"), ROOT = path.join(__dirname, "..", ".."), C = require("../check.js")(), ok = C.ok;
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html"), shots = (process.argv.find(a => a.startsWith("--shots=")) || "").slice(8);
const names = u8 => { const out = [], dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let o = 0;
  while (o + 30 <= u8.length && dv.getUint32(o, true) === 0x04034b50) { const n = dv.getUint16(o + 26, true), x = dv.getUint16(o + 28, true), sz = dv.getUint32(o + 18, true); out.push(Buffer.from(u8.slice(o + 30, o + 30 + n)).toString()); o += 30 + n + x + sz; } return out; };
(async () => {
  const { launch, idle, offline, dlBytes } = require("./helpers.js");
  const browser = await launch(), errors = [], ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 }, acceptDownloads: true }); await offline(ctx);
  const page = await ctx.newPage(); page.on("pageerror", e => errors.push(e.message));
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 90000 }); await idle(page, 800); };
  const settle = ms => idle(page, ms || 900);
  const acc = () => page.evaluate(() => { const m = AccessoryApp.current(), R = AccessoryApp.recipe(), vis = id => { const r = (document.getElementById(id) || document.body).closest(".row"); return !!r && r.getClientRects().length > 0; };
    return { name: AccessoryApp.name("stl"), R, r: R.roofrack, wt: m.metrics.watertight, bad: m.checks.filter(c => c.lvl === "bad" || c.lvl === "warn").map(c => c.msg), size: m.metrics.size, vp: Shell._test.vp().extras.accessories.list.length, loose: m.parts.filter(p => p.loose).length, parts: m.parts.length,
      rows: ["size-x", "size-y", "size-z", "lock", "mount_sideH", "mount_rear", "mount_bars", "mount_slatW", "mount_washerD"].filter(k => vis("ac-f-" + k)), text: document.getElementById("ac-pbody").innerText, tiles: document.getElementById("ac-grid").innerText, undo: !!document.querySelector("#ac-ioMsg .undoImport"),
      back: [...document.querySelectorAll("#ac-pbody button")].filter(b => /^Back to/.test(b.textContent) && b.getClientRects().length).map(b => b.textContent) }; });
  const type = async (id, v) => { await page.fill("#ac-f-" + id, String(v)); await page.dispatchEvent("#ac-f-" + id, "change"); await settle(); };
  const pick = async (id, v) => { await page.selectOption("#ac-f-" + id, v); await settle(); };
  const dl = async fn => { const [d] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), page.evaluate(fn)]); return { name: d.suggestedFilename(), bytes: await dlBytes(d) }; };
  const shot = async n => { if (shots) await page.screenshot({ path: path.join(shots, n + ".png") }); };

  C.section("1. Opens on the four-door platform");
  await open(DIST); await page.evaluate(() => { TabKit.setMode("advanced"); }); await page.click('#tabBar button[data-tab="accessories"]'); await settle(); await page.click('#ac-modTabs button[data-mod="roofrack"]'); await settle();
  await page.click('#ac-pbody button:visible:text-is("Expand all"), #shellPanel button:visible:text-is("Expand all")'); await settle(); if (await page.evaluate(() => [...document.querySelectorAll("#ac-pbody fieldset")].some(f => /Roof rack: more/.test(f.textContent) && f.classList.contains("collapsed")))) await page.click('#ac-pbody legend:has-text("Roof rack: more")'); await settle();
  let a = await acc(); await shot("p140");
  ok(a.r.preset === "p140" && a.wt && !a.bad.length && /roof-platform-140x125\.stl$/.test(a.name), `${a.name} ${a.bad.join(" ")}`);
  ok(a.rows.join() === "size-x,size-y,mount_slatW,mount_washerD", `no Z box, no Keep proportions, no basket rows: ${a.rows.join()}`);
  ok(/ROOF RACK/i.test(a.text) && /Roof rack: more/i.test(a.text) && /outside of the whole rack/.test(a.text) && !/Course gear/.test(a.text), "its sections and its size note");
  ok(/ROOF HOLES/i.test(a.tiles) && /112\.0 × 109\.0/.test(a.tiles) && /ON THE ROOF/i.test(a.tiles), "tiles: the roof holes and the weight");

  C.section("2. Every preset");
  for (const [p, stem] of [["p110", "platform-110x115"], ["p190", "platform-190x125"], ["b140", "basket-140x125"], ["b190", "basket-190x125"], ["c110", "crossbars-110x115"]]) { await pick("preset", p); a = await acc(); await shot(p);
    ok(a.name.endsWith(`roof-${stem}.stl`) && a.wt && !a.bad.length && a.undo, `${p}: ${a.name} ${a.bad.join(" ")}`); }
  await page.click("#ac-ioMsg .undoImport"); await settle(); a = await acc(); ok(a.r.preset === "b190" && a.r.mount.style === "basket", "Undo: back to the wagon basket");

  C.section("3. Style and sizes");
  await pick("preset", "p140"); await type("size-x", 150); await pick("mount_style", "basket"); a = await acc();
  ok(/roof-basket-150x125\.stl$/.test(a.name) && a.r.size.y === 125 && a.wt && !a.bad.length, `basket, the typed length stays: ${a.name} ${a.bad.join(" ")}`);
  ok(a.rows.includes("mount_sideH") && a.rows.includes("mount_rear") && Math.abs(a.size[2] - 29) < 0.01, `the basket's rows, ${a.size[2]} high`);
  ok(a.back.join() === "Back to the preset size", `the button: ${a.back.join()}`);
  await page.click('#ac-pbody button:has-text("Back to the preset size")'); await settle(); a = await acc();
  ok(/roof-basket-140x125\.stl$/.test(a.name) && !a.back.length, `back to 140, still a basket: ${a.name}`);
  await pick("mount_style", "bars"); a = await acc(); ok(a.rows.includes("mount_bars") && !a.rows.includes("mount_slatW"), "crossbars: the bars' rows, no slats"); await pick("mount_style", "basket");
  await type("mount_footF", 12); await type("mount_sideH", 18); a = await acc(); ok(Math.abs(a.size[2] - 36) < 0.3 && Math.abs(a.r.size.z - 36) < 0.01 && !a.back.length, `the height follows the options: ${a.size[2].toFixed(2)}, ${JSON.stringify(a.r.size)}`);

  C.section("4. Washer plates, split files, drawing");
  ok(a.loose === 4 && a.vp > 0 && await page.evaluate(() => { const L = Shell._test.vp().extras.accessories.list; return !L.some(q => { const p = q.mesh ? q.mesh.pos : q.pos; if (!p) return false; for (let i = 2; i < p.length; i += 3) if (p[i] < -5) return true; return false; }); }), "four washer plates, none in the view");
  let f = await dl(() => AccessoryApp.exportFile("split")), z = names(new Uint8Array(f.bytes));
  ok(z.length === 6 && ["rack", "left", "right", "front", "rear", "washers"].every(k => z.some(n => n.endsWith(`-${k}.stl`))), `split: ${z.join(", ")}`);
  await page.evaluate(() => { const b = [...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Drawing" && b.getClientRects().length); if (b) b.click(); }); await settle(1500); await shot("drawing");
  ok(await page.evaluate(() => [...document.querySelectorAll("svg text")].some(t => /DRILL TEMPLATE/.test(t.textContent))), "the drawing has the drill template");

  { await page.evaluate(() => { window.__w = ""; window.open = () => ({ document: { write: t => { window.__w += t; }, close() {} } }); }); await page.click('button:visible:text-is("Print drill template")'); const t = await page.evaluate(() => window.__w);
    ok(/size:portrait/.test(t) && /<svg[^>]* width="1\d\d\.\dmm"/.test(t) && !/<image/.test(t) && (t.match(/<circle/g) || []).length === 4 && /this line is 50 mm/.test(t), "Print drill template: the template alone, on one sheet"); }

  C.section("5. JSON and the link");
  const want = JSON.stringify(a.R), link = await page.evaluate(() => { Shell._test.saveNow && Shell._test.saveNow(); return location.href; });
  f = await dl(() => Shell.exportJson("accessory")); await page.evaluate(() => document.getElementById("ac-reset").click()); await settle(1200);
  await page.evaluate(t => Shell.importText(t, "rack.json", document.getElementById("ac-ioMsg")), f.bytes.toString()); await settle(1200); a = await acc(); ok(JSON.stringify(a.R) === want, `${f.name} reads back`);
  await open(link); a = await acc(); ok(JSON.stringify(a.R) === want, "the link reopens it");
  ok(!errors.length, `no page errors ${errors.slice(0, 3).join(" | ")}`);
  await browser.close(); C.finish(); process.exit();
})().catch(e => { console.error(e); process.exit(1); });
