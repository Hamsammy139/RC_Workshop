#!/usr/bin/env node
/*
 * Browser checks for the Accessories tab (v0.5.0; Bumper_Foldin_and_Test_Speedup_Spec.md §8.3, §8.6 Integration).
 * Needs Playwright + Chromium:  node tests/browser/accessories-tab.js
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const OLD = "file://" + path.join(ROOT, "backups", "rock_slider_skid_designer_v0.3.9_pre-bumper.html");
const FIX = path.join(__dirname, "fixtures");
const OUT = path.join(__dirname, "out"); fs.mkdirSync(OUT, { recursive: true });
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
const b64u = o => Buffer.from(JSON.stringify(o), "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const STANDARD = { v: 3, module: "block", units: "in", print: { scale: 12, scaleCustom: 10, orient: "auto", nozzle: 0.4, layer: 0.16, minWall: 0.8, thicken: false, printer: "enc256", material: "PLA", copies: 1, gapCopies: 6 },
  block: { preset: "s8", size: { x: 396.88, y: 193.68, z: 193.68 }, lock: true } };

(async () => {
  const { launch, idle, offline, dlBytes } = require("./helpers.js");
  const browser = await launch(); // the shared browser under tests/run-all.js (downloads via dlBytes)
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); await offline(ctx);
  const errors = [], infos = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() === "info") infos.push(t); if (m.type() !== "error") return; if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 800); };
  const settle = () => idle(page, 1200);
  const acc = () => page.evaluate(() => { const m = AccessoryApp.current(); return { atag: AccessoryApp.atag(), name: AccessoryApp.name("stl"), size: m.metrics.size.map(v => +v.toFixed(2)), mod: AccessoryApp.recipe().module,
    bad: m.checks.filter(c => c.lvl === "bad").map(c => c.msg), checks: m.checks.map(c => c.msg), set: Shell._test.tag() }; });

  console.log("1. Nothing here changes a set tag (fixtures and the fresh page against v0.3.9)");
  const G1 = require("../golden.js").golden("browser-v039-snaps", { salt: [OLD.replace(/^file:\/\//, "")] });
  for (const f of [null].concat(fs.readdirSync(FIX).filter(f => f.endsWith(".cfg")))) {
    const h = f ? "#cfg=" + fs.readFileSync(path.join(FIX, f), "utf8").trim() : "";
    const a = await G1.oracleAsync(h, async () => { await open(OLD + h); await settle(); return await page.evaluate(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name) })); }); // v0.3.9's side (shared with v040's)
    await open(DIST + h); await settle(); const b = await page.evaluate(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name) }));
    ok(a.tag === b.tag && JSON.stringify(require("./helpers.js").noMat(a.files)) === JSON.stringify(b.files), `${f || "fresh page"}: same tag (${a.tag} / ${b.tag}) and files`);
  }

  console.log("2. The Accessories tab opens on the standard crawler block (v0.15.0: at the truck's scale, 1/10)");
  await open(DIST); await settle();
  const set0 = await page.evaluate(() => Shell._test.tag());
  ok(infos.some(t => /checkCoverage: OK/.test(t)), "checkCoverage OK");
  await page.click('#tabBar button[data-tab="accessories"]'); await settle();
  let a = await acc();
  ok(a.mod === "block" && JSON.stringify(a.size) === JSON.stringify([39.69, 19.37, 19.37]), `block, model ${a.size.join(" × ")} mm`);
  ok(/^A[0-9a-f]{6}_cinder-block-stretcher-8x8x16-1to10\.stl$/.test(a.name) && a.name.startsWith(a.atag), `file name ${a.name}`);
  ok(await page.evaluate(() => document.getElementById("ac-atag").textContent === AccessoryApp.atag()), "the accessory tag shows on the tab");
  ok(await page.evaluate(() => { const g = Shell._test.vp().groups; return g.x_accessories && g.x_accessories.visible && g.x_accessories.children.length === 1 && !g.skid.visible && !g.sliders.visible && !(g.x_bumper && g.x_bumper.visible); }), "viewport: the block alone");
  ok(await page.evaluate(() => AccessoryApp.getState().print.scale === 10), "scale 1/10 (the truck's)");
  await page.screenshot({ path: path.join(OUT, "v050_block.png") });
  const at0 = a.atag;
  for (const t of ["skid", "bumper", "assembly", "accessories"]) { await page.click(`#tabBar button[data-tab="${t}"]`); await settle(); }
  a = await acc(); ok(a.atag === at0 && a.set === set0, "the accessory tag and the set tag are stable across tab switches");

  console.log("3. The five items");
  for (const m of ["pallet", "extinguisher", "gascan", "tools", "block"]) {
    await page.click(`#ac-modTabs button[data-mod="${m}"]`); await settle(); a = await acc();
    ok(a.mod === m && !a.bad.length && a.set === set0 && /1to10/.test(a.name), `${m}: builds at 1/10 (${a.name}), no errors, set tag unchanged`);
  }
  await page.screenshot({ path: path.join(OUT, "v050_items.png") });

  console.log("4. Size: cores scale with the block");
  const xIn = await page.$$("#ac-f-size-x"); await xIn[0].fill("16.93"); /* v0.11.1: printed mm (was 8 in, real) */ await xIn[0].dispatchEvent("change"); await settle(); // v0.7.0: Scale opens Size, so the X box is found by its id
  a = await acc();
  ok(Math.abs(a.size[0] - 16.93) < 0.02 && a.checks.some(c => /cores now scale with the block/.test(c)), `X 16.93 mm (printed mm, keep proportions): model ${a.size.join(" × ")}, the scaling note shows`);
  ok(a.atag !== at0 && a.set === set0, "the accessory tag follows the recipe; the set tag does not");
  await page.click("#ac-ioMsg .undoImport"); await settle(); a = await acc(); ok(a.atag === at0, "Undo (the tab's message line, v0.5.2) brings the standard block back");

  console.log("5. Views");
  ok(await page.evaluate(() => getComputedStyle(document.querySelector('#ac-viewSw button[data-v="pose"]')).display === "none"), "v0.7.0: the Print pose view is hidden (print settings are hidden)");
  await page.click('#ac-viewSw button[data-v="drawing"]'); await settle();
  ok(await page.evaluate(() => !document.getElementById("ac-drawWrap").hidden && /<svg/.test(document.getElementById("ac-drawHost").innerHTML)), "Drawing: front, side and top at true size");
  await page.screenshot({ path: path.join(OUT, "v050_drawing.png") });
  await page.click('#ac-viewSw button[data-v="3d"]'); await settle();

  console.log("6. Links: the standalone generator's (v3, v2, v1) and the combined one");
  await open(DIST + "#cfg=" + b64u(STANDARD)); await settle();
  a = await acc(); ok((await page.evaluate(() => Shell._test.getTab())) === "accessories" && JSON.stringify(a.size) === JSON.stringify([33.07, 16.14, 16.14]) && a.atag === "A88be6e", `the standard crawler link (1/12) opens the Accessories tab with its own tag, as before (${a.atag})`);
  await open(DIST + "#cfg=" + b64u({ v: 2, module: "extinguisher", units: "in", print: { scale: 10 }, extinguisher: { preset: "e10", cyl: { d: 120, h: 400 } } })); await settle();
  a = await acc(); ok(a.mod === "extinguisher" && !a.bad.length, "a v2 extinguisher link loads");
  await open(DIST + "#cfg=" + b64u({ v: 1, preset: "na4840", pal: { L: 1219.2, W: 1016, faces: "double" }, top: { t: 15.9 }, bot: { t: 15.9 }, str: { h: 88.9 } })); await settle();
  a = await acc(); ok(a.mod === "pallet" && !a.bad.length, "a v1 pallet link loads");
  await page.click('#ac-modTabs button[data-mod="gascan"]'); await settle();
  const before = await acc(), h = await page.evaluate(() => Shell._test.linkHash());
  await open(DIST + h); await settle(); a = await acc();
  ok(a.atag === before.atag && a.mod === "gascan", "the combined link keeps the accessory recipe (and its tag)");

  console.log("7. The set's ZIP");
  await page.click('#tabBar button[data-tab="assembly"]'); await settle();
  const t0 = await page.evaluate(() => Shell._test.tag());
  await page.check("#as-partAcc"); await settle();
  const sf = await page.evaluate(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name), bom: Shell._test.bomText(Shell._test.setFiles(), Shell._test.assemblyData()) }));
  ok(sf.tag === t0, "ticking it leaves the set tag alone");
  ok(sf.files.some(f => /^A[0-9a-f]{6}_gas-can-.*\.stl$/.test(f)) && sf.files.some(f => /^A[0-9a-f]{6}_gas-can-.*\.3mf$/.test(f)), "the set's files gain the accessory's STL and 3MF");
  ok(/ACCESSORIES \(not part of the set tag\)/.test(sf.bom), "BOM: an ACCESSORIES section");
  ok(await page.evaluate(() => document.getElementById("ac-inZip").checked), "the Accessories tab's box follows");

  console.log("8. Downloads");
  await page.click('#tabBar button[data-tab="accessories"]'); await settle();
  const dl = async sel => { const [d] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), require("./helpers.js").tap(page, sel)]); return { name: d.suggestedFilename(), buf: await dlBytes(d) }; };
  const st = await dl("#ac-dl"); ok(/^A[0-9a-f]{6}_gas-can-.*-1to\d+\.stl$/.test(st.name) && /RSSD v/.test(st.buf.slice(0, 80).toString("latin1")) && st.buf.length === 84 + 50 * st.buf.readUInt32LE(80), `STL ${st.name}: our header, sound size`);
  const mf = await dl("#ac-dl3mf"); ok(/\.3mf$/.test(mf.name) && /<metadata name="Application">Ham Sammy's RC Workshop/.test(mf.buf.toString("latin1")), `3MF ${mf.name}: this app's name`);
  const sp = await dl("#ac-dlSplit"); ok(/_by-color\.zip$/.test(sp.name) && sp.buf.length > 1000, `split STLs ${sp.name}`);

  ok(!errors.length, "no page errors" + (errors.length ? ": " + errors.slice(0, 5).join(" | ") : ""));
  G1.finish(fails);
  await browser.close();
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
