#!/usr/bin/env node
/*
 * Browser checks for the Body mount tab (v0.8.0; Body_Mount_Spec.md §8, §9.3).
 * Oracle: backups/rock_slider_skid_designer_v0.7.0_pre-body-mount.html (the page before the tab).
 * Needs Playwright + Chromium:  node tests/browser/body-mount-tab.js
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const OLD = "file://" + path.join(ROOT, "backups", "rock_slider_skid_designer_v0.7.0_pre-body-mount.html");
const GO = require("../golden.js").golden("old-body-mount-tab", { salt: [OLD.replace(/^file:\/\//, ""), __filename] }); // v0.28.0 (D15): old-page results, stored once (tests/golden.js); salted by the old page and this file
const FIX = path.join(__dirname, "fixtures");
const OUT = path.join(__dirname, "out"); fs.mkdirSync(OUT, { recursive: true });
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
// a store-only ZIP's file names and bytes (the app's own zip.js writes stored entries)
function unzip(buf) { const out = {}; let i = 0; while (buf.readUInt32LE(i) === 0x04034b50) { const n = buf.readUInt16LE(i + 26), x = buf.readUInt16LE(i + 28), sz = buf.readUInt32LE(i + 18); const name = buf.slice(i + 30, i + 30 + n).toString(); out[name] = buf.slice(i + 30 + n + x, i + 30 + n + x + sz); i += 30 + n + x + sz; } return out; }

(async () => {
  const { launch, idle, offline, dlBytes } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); await offline(ctx);
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() !== "error") return; if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 800); };
  const settle = async () => { await idle(page, 1200); await page.waitForFunction(() => !BodyMountApp.busy(), null, { timeout: 30000 }).catch(() => {}); await idle(page, 300); };
  const bm = () => page.evaluate(() => { const C = BodyMountApp.current(); return { mtag: C.mtag, files: BodyMountApp.files(true).map(f => f.name), checks: C.checks.map(c => c.lvl + ":" + c.t), fit: C.fit, overall: BodyMountApp.core.postOverall(C.P), holes: C.post.r.holes.length, set: Shell._test.tag(), st: BodyMountApp.getState() }; });
  const dl = async fn => { const [d] = await Promise.all([page.waitForEvent("download"), fn()]); return { name: d.suggestedFilename(), bytes: await dlBytes(d) }; };

  console.log("1. The tab changes no set tag and no set file (fresh page and fixtures, against v0.7.0)");
  const fixtures = [null].concat(fs.existsSync(FIX) ? fs.readdirSync(FIX).filter(f => f.endsWith(".cfg")).slice(0, 3) : []);
  for (const f of fixtures) {
    const h = f ? "#cfg=" + fs.readFileSync(path.join(FIX, f), "utf8").trim() : "";
    const a = await GO.oracleAsync(h, async () => { await open(OLD + h); await idle(page, 1500); return await page.evaluate(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name) })); }); // v0.28.0 (D15): the old page's side is stored once (tests/golden.js)
    await open(DIST + h); await settle(); const b = await page.evaluate(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name) }));
    ok(a.tag === b.tag && JSON.stringify(a.files) === JSON.stringify(b.files), `${f || "fresh page"}: same tag (${a.tag} / ${b.tag}) and set files`);
  }

  console.log("2. The tab opens on the measured block and the Medium 60 post");
  await open(DIST); await page.click('#tabBar button[data-tab="bodyMount"]'); await settle();
  const t7 = await page.evaluate(() => [...document.querySelectorAll("#tabBar button")].map(b => b.dataset.tab).join(","));
  ok(t7 === "skid,slider,bumper,rearBumper,flatbed,bodyKit,bodyMount,batteryTray,standoff,links,geometry,weight,gear,gearing,accessories,plate,assembly", "v0.14.0: grouped as Armor, Body, Chassis parts, Scale details, The set; fourteen (v0.18.0: + Flatbed) tabs (v0.16.0: + Link geometry after Suspension links) (v0.9.0: Battery tray; v0.10.0: Standoff, Links, Plate; v0.11.0: Gear), Body mount before them: " + t7);
  let s = await bm();
  ok(s.files[0].endsWith("_bodymount_12x16x6.5_b6_ssrtap_2xtaps6.5.stl") || s.files[0].endsWith("_bodymount_12x16x6.5_b6_ssrtap_2xtaps6.stl"), "block file: " + s.files[0]);
  ok(s.files[1].endsWith("_bodypost_61.85_d5.59_13x2.8p3.875_c11.8.stl"), "post file: " + s.files[1]);
  ok(/^M[0-9a-f]{6}$/.test(s.mtag) && s.files.every(n => n.startsWith(s.mtag + "_")), "body-mount tag leads the names: " + s.mtag);
  ok(s.checks.length === 1 && /^info:The post prints upright and needs supports under its collar/.test(s.checks[0]), "the defaults have one note, the post's supports (v0.36.0): " + s.checks.join(" | "));
  ok(s.fit.k === 3 && Math.abs(s.fit.collar - 10.375) < 1e-9, `screw in hole 4: collar ${s.fit.collar} above the block`);
  const tiles = await page.evaluate(() => document.getElementById("bm-grid").innerText.replace(/\s+/g, " "));
  ok(/12×16×6\.5/.test(tiles) && /61\.85/.test(tiles) && /13×Ø2\.8/.test(tiles) && /3×M3×8/.test(tiles), "tiles: " + tiles);
  ok(await page.evaluate(() => [...document.querySelectorAll("#bm-pbody .row")].filter(r => !r.closest("[hidden]") && r.querySelector("input[id],select[id]")).every(r => r.querySelector(".qtip"))), "every control row has a ?");
  ok(await page.evaluate(() => { const T = TIPS_UI; return [...document.querySelectorAll("#bm-pbody input[id],#bm-pbody select[id]")].filter(e => !e.classList.contains("nrRange") && !e.classList.contains("nrBox")).every(e => T[e.id]); }), "every control has its own tip text");
  ok(await page.evaluate(() => document.querySelectorAll("#bm-pbody input.nrRange").length >= 10), "number boxes have sliders");
  const dims = await page.evaluate(() => { const v = Shell._test.vp(); return v && v.ok ? Dims.list ? null : true : null; });
  void dims;

  console.log("3. Re-length: typed and from the presets (with Undo)");
  await page.fill("#bm-overall", "101.85"); await page.dispatchEvent("#bm-overall", "change"); await settle();
  s = await bm(); ok(Math.abs(s.overall - 101.85) < 1e-9 && s.holes === 23 && s.files[1].includes("_bodypost_101.85_"), `101.85 typed: ${s.holes} holes, ${s.files[1]}`);
  ok(await page.evaluate(() => document.getElementById("bm-postPreset").value) === "p100", "the preset shows 100");
  await page.selectOption("#bm-postPreset", "p40"); await settle(); s = await bm();
  ok(Math.abs(s.overall - 41.85) < 1e-9 && s.holes === 7, `40 preset: 41.85 overall, ${s.holes} holes`);
  await page.click("#bm-ioMsg .undoImport"); await settle(); s = await bm(); ok(Math.abs(s.overall - 101.85) < 1e-9, "Undo brings 101.85 back");
  await page.fill("#bm-overall", "140"); await page.dispatchEvent("#bm-overall", "change"); await settle(); s = await bm(); ok(Math.abs(s.overall - 140) < 1e-9 && s.holes === 33, `140 typed (past the slider): ${s.holes} holes`);

  console.log("4. Base holes 8 deep: the bore check and its fix");
  await page.fill("#bm-baseDepth", "8"); await page.dispatchEvent("#bm-baseDepth", "change"); await settle(); s = await bm();
  ok(s.checks.some(c => /^bad:Base holes 8 deep break into the post bore by 0\.44/.test(c)), "8 deep: bad");
  ok(await page.evaluate(() => document.getElementById("bm-note").classList.contains("bad")), "the note is marked as a problem (v0.31.0: its words are the summary)");
  await page.click("#bm-checks .fix"); await settle(); s = await bm();
  ok(s.st.block.baseDepth === 6.7 && !s.checks.some(c => /^bad/.test(c)), `fixed: ${s.st.block.baseDepth} deep, no bad check`);
  ok(await page.evaluate(() => /M3 × 8 up through a 2 mm tab/.test(document.getElementById("bm-baseInfo").textContent)), "base screw readout: M3 × 8 through a 2 mm tab");

  console.log("5. Body height and the Fitted view");
  await page.fill("#bm-fitK", "6"); await page.dispatchEvent("#bm-fitK", "change"); await settle(); s = await bm();
  ok(s.fit.k === 5 && Math.abs(s.fit.collar - (2 + 5 * 3.875 - 3.25)) < 1e-9, `hole 6: collar ${s.fit.collar}`);
  await page.click('#bm-view3d button[data-v="fitted"]'); await settle();
  const fx = await page.evaluate(() => { const v = Shell._test.vp(); const L = v.extras.bodyMount.list; return { parts: L.map(i => i.part), ghosts: L.filter(i => i.ghost).length }; });
  ok(fx.parts.includes("sideScrew") && fx.parts.includes("baseScrew") && fx.ghosts === 1, "Fitted: side + base screws and the ghost tab: " + fx.parts.join(","));
  const dimNames = await page.evaluate(() => (Shell._test.vp().dimsOf ? [] : null));
  void dimNames;
  await page.click('#bm-viewSw button[data-v="fit"]'); await settle();
  await page.screenshot({ path: path.join(OUT, "v080-bodymount-fitted.png") });
  await page.click('#bm-view3d button[data-v="parts"]'); await settle();
  ok(await page.evaluate(() => Shell._test.vp().extras.bodyMount.list.every(i => i.part === "block" || i.part === "post")), "Parts: block and post only");

  console.log("6. Exports: the ZIP, the STLs");
  const z = await dl(() => page.click("#bm-dl")); const files = unzip(z.bytes), names = Object.keys(files);
  s = await bm();
  ok(/^M[0-9a-f]{6}_bodymount_x4\.zip$/.test(z.name), "ZIP name: " + z.name);
  ok(names.length === 4 && names.includes(s.files[0]) && names.includes(s.files[1]) && names.includes("BOM.txt") && names.includes("bodymount.json"), "ZIP holds: " + names.join(", "));
  const tris = n => files[n].readUInt32LE(80);
  const want = await page.evaluate(() => { const C = BodyMountApp.current(); return [C.block.soup.pos.length / 9, C.post.soup.pos.length / 9]; });
  ok(tris(s.files[0]) === want[0] && tris(s.files[1]) === want[1] && files[s.files[0]].length === 84 + 50 * want[0], `STL triangle counts ${tris(s.files[0])} / ${tris(s.files[1])}`);
  const bom = files["BOM.txt"].toString();
  ok(/BODY MOUNTS/.test(bom) && /8 × M3 × 8: up through the 2 mm body-mount tab/.test(bom) && /4 × M3 × 8: through the block's side/.test(bom) && /4 × body clips/.test(bom), "BOM: screws and clips for 4 sets");
  const st1 = await dl(() => require("./helpers.js").tap(page, '#bm-links button[data-act="post"]')); ok(st1.name === s.files[1] && st1.bytes.length === 84 + 50 * want[1], "Post STL button: " + st1.name);

  console.log("7. Export JSON → change → Import JSON; the link");
  const j = await dl(() => require("./helpers.js").tap(page, "#bm-exportJson")); const jo = JSON.parse(j.bytes.toString());
  ok(jo.format === "rssd-design" && jo.kind === "bodyMount" && jo.bodyMountTag === s.mtag && jo.design.block.baseDepth === 6.7, "design file: " + j.name);
  const jp = path.join(OUT, j.name); fs.writeFileSync(jp, j.bytes);
  await page.fill("#bm-W", "14"); await page.dispatchEvent("#bm-W", "change"); await settle(); ok((await bm()).st.block.W === 14, "changed W to 14");
  const [fc] = await Promise.all([page.waitForEvent("filechooser"), require("./helpers.js").tap(page, "#bm-importJson")]); await fc.setFiles(jp); await settle();
  s = await bm(); ok(s.st.block.W === 12 && Math.abs(s.overall - 140) < 1e-9 && s.st.fitK === 6, "imported back: W 12, 140 long, hole 6");
  ok(await page.evaluate(() => /Loaded a body mount/.test(document.getElementById("bm-ioMsg").textContent)), "the message says a body mount was loaded");
  const hash = await page.evaluate(() => { Shell._test.linkHash(); return Shell._test.linkHash(); });
  await open(DIST + hash); await settle(); const s2 = await bm();
  ok(JSON.stringify(s2.st.block) === JSON.stringify(s.st.block) && JSON.stringify(s2.st.post) === JSON.stringify(s.st.post) && s2.mtag === s.mtag, "the link reopens the same body mount (" + s2.mtag + ")");

  console.log("8. In the set's ZIP: the files and the BOM, the set tag kept");
  const tagBefore = await page.evaluate(() => Shell._test.tag());
  await page.click('#tabBar button[data-tab="assembly"]'); await settle();
  await page.check("#as-partBm"); await settle();
  const sf = await page.evaluate(() => ({ files: Shell._test.setFiles().map(f => f.name), tag: Shell._test.tag(), inc: Shell.inc().bodyMount, box: document.getElementById("bm-inZip").checked, names: document.getElementById("as-fileNames").innerText }));
  ok(sf.inc && sf.box && sf.files.includes(s2.files[0]) && sf.files.includes(s2.files[1]) && sf.tag === tagBefore, "ticked on Assembly: both files in the set, the tab's box ticked, set tag " + sf.tag);
  ok(sf.names.includes(s2.files[1]), "the Assembly lists the post's file");
  const bomSet = await page.evaluate(() => { const f = Shell._test.setFiles(); return Shell._test.bomText(f, Shell._test.assemblyData()); });
  ok(/BODY MOUNTS \(not part of the set tag\)/.test(bomSet) && !/Slider, right — M[0-9a-f]{6}_body/.test(bomSet), "set BOM has the BODY MOUNTS section");
  const idn = await page.evaluate(n => { const r = parseExportName(n); return r.ok && r.kind === "bodypost"; }, s2.files[1]); ok(idn, "the Assembly can identify the post's name");

  console.log("9. Reset + Undo; Advanced rows");
  await page.click('#tabBar button[data-tab="bodyMount"]'); await settle();
  await page.click("#bm-resetBtn"); await settle(); s = await bm(); ok(Math.abs(s.overall - 61.85) < 1e-9 && s.st.block.baseDepth === 6.5, "Reset: Medium 60 and the measured block");
  await page.click("#bm-ioMsg .undoImport"); await settle(); s = await bm(); ok(Math.abs(s.overall - 140) < 1e-9, "Undo brings the build back");
  await page.click("#bm-expandAll");
  ok(await page.evaluate(() => getComputedStyle(document.getElementById("bm-holeTopGap").closest(".row")).display === "none"), "Basic hides the Advanced rows");
  await page.click("#modeAdvAll"); ok(await page.evaluate(() => getComputedStyle(document.getElementById("bm-holeTopGap").closest(".row")).display !== "none"), "Advanced shows them");
  await page.click('#bm-view3d button[data-v="fitted"]'); await settle();
  await page.screenshot({ path: path.join(OUT, "v080-bodymount.png") });

  ok(errors.length === 0, "no page errors: " + errors.join(" | "));
  console.log("  golden (old page): " + GO.stats()); GO.finish(fails);
  console.log(`\n${passes} passed, ${fails} failed`);
  await browser.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
