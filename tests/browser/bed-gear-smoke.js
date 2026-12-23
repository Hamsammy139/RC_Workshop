#!/usr/bin/env node
/*
 * Browser checks for v0.22.0: six bed-gear accessories (Bed_Gear_Accessories_Spec.md §9).
 *  1. The fresh page and the .cfg fixtures keep their set tag, set files, accessory tag, accessory files and recipe
 *     (oracle: backups/rock_slider_skid_designer_v0.22.0's predecessor, …_v0.21.0_pre-bed-gear.html).
 *  2. The sub-tabs are two labelled rows (Bed gear · Site & course). Each new item opens on its default preset at the truck's
 *     scale (the spare tire at the truck's tire Ø), builds closed with no errors and shows in the view; its sections are there.
 *  3. Preset → Undo. A typed size → the Size tile, the Drawing and the file name; a scale change keeps the typed size.
 *  4. STL, 3MF (one colour per paint zone), split STLs (two files for the two-part tire and for a hollow cooler), the set ZIP and
 *     its BOM line.
 *  5. Export JSON → Import JSON, a dropped .json, Copy link to this build → reopened; Identify on every new name.
 *  6. Use the truck and the truck info line on the spare tire (with Undo). No page errors.
 * Needs Playwright + Chromium:  node tests/browser/bed-gear-smoke.js [--quick]
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const OLD = "file://" + path.join(ROOT, "backups", "rock_slider_skid_designer_v0.21.0_pre-bed-gear.html");
const GO = require("../golden.js").golden("old-bed-gear-smoke", { salt: [OLD.replace(/^file:\/\//, ""), __filename] }); // v0.28.0 (D15): old-page results, stored once (tests/golden.js); salted by the old page and this file
const FIX = path.join(__dirname, "fixtures"), quick = process.argv.includes("--quick");
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
function unzipStored(u8) { const out = {}, dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let o = 0;
  while (o + 30 <= u8.length && dv.getUint32(o, true) === 0x04034b50) { const n = dv.getUint16(o + 26, true), x = dv.getUint16(o + 28, true), sz = dv.getUint32(o + 18, true);
    out[Buffer.from(u8.slice(o + 30, o + 30 + n)).toString()] = Buffer.from(u8.slice(o + 30 + n + x, o + 30 + n + x + sz)); o += 30 + n + x + sz; } return out; }

(async () => {
  const { launch, idle, offline, dlBytes } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); await offline(ctx);
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() !== "error") return; if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 90000 }); await idle(page, 800); };
  const settle = async (ms = 700) => { await idle(page, ms); };
  const tab = async t => { await page.click(`#tabBar button[data-tab="${t}"]`); await settle(1200); };
  const sub = async m => { await page.click(`#ac-modTabs button[data-mod="${m}"]`); await settle(1500); };
  const acc = () => page.evaluate(() => { const m = AccessoryApp.current(), R = AccessoryApp.recipe(), e = Shell._test.vp().extras.accessories;
    return { atag: AccessoryApp.atag(), name: AccessoryApp.name("stl"), size: m.metrics.size.map(v => +v.toFixed(2)), mod: R.module, R, wt: m.metrics.watertight, bad: m.checks.filter(c => c.lvl === "bad").map(c => c.msg),
      checks: m.checks.map(c => c.msg), vp: e ? e.list.length : 0, tiles: [...document.querySelectorAll("#ac-grid .k")].map(k => k.textContent),
      box: ["x", "y", "z"].map(a => { const el = document.getElementById("ac-f-size-" + a); return el ? +el.value : null; }),
      legends: [...document.querySelectorAll("#ac-pbody fieldset legend")].map(l => (l.querySelector(".uFoldName") || l).textContent), msg: (document.getElementById("ac-ioMsg") || {}).textContent || "", undo: !!document.querySelector("#ac-ioMsg .undoImport") }; });
  const type = async (id, v) => { await page.fill("#" + id, String(v)); await page.dispatchEvent("#" + id, "change"); await settle(); };
  const pick = async (id, v) => { await page.selectOption("#" + id, String(v)); await settle(1200); };
  const dl = async (fn) => { const [d] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), page.evaluate(fn)]); return { name: d.suggestedFilename(), bytes: await dlBytes(d) }; };

  console.log("1. Set tags, set files, accessory tags and files as v0.21.0 (fresh page and fixtures)");
  if (!fs.existsSync(OLD.replace("file://", ""))) ok(false, "the v0.21.0 backup page is missing: " + OLD);
  else {
    const fixtures = [null].concat(fs.existsSync(FIX) ? fs.readdirSync(FIX).filter(f => f.endsWith(".cfg")).slice(0, quick ? 1 : 4) : []);
    const grab = () => page.evaluate(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name), atag: AccessoryApp.atag(), acc: AccessoryApp.files(true).map(f => f.name), R: JSON.stringify(((r) => { r = JSON.parse(JSON.stringify(r)); if (r.print) delete r.print.material; // v0.24.0: less the retired keys
      for (const v of Object.values(r)) if (v && v.mount) for (const k of Object.keys(v.mount)) if (/^c_|^color$/.test(k)) delete v.mount[k]; return r; })(AccessoryApp.recipe())) }));
    for (const f of fixtures) {
      const h = f ? "#cfg=" + fs.readFileSync(path.join(FIX, f), "utf8").trim() : "";
      const a = await GO.oracleAsync(h, async () => { await open(OLD + h); await settle(1500); return await grab(); }); // v0.28.0 (D15): the old page's side is stored once (tests/golden.js)
      await open(DIST + h); await settle(1500); const b = await grab();
      ok(a.tag === b.tag && JSON.stringify(a.files) === JSON.stringify(b.files), `${f || "fresh page"}: same set tag (${a.tag} / ${b.tag}) and set files`);
      ok(a.atag === b.atag && JSON.stringify(a.acc) === JSON.stringify(b.acc) && a.R === b.R, `${f || "fresh page"}: same accessory tag (${a.atag} / ${b.atag}), files and recipe`);
    }
  }

  console.log("2. Sub-tab rows and the six new items");
  await open(DIST); await tab("accessories");
  const rows = await page.evaluate(() => [...document.querySelectorAll("#ac-modTabs .acGrp")].map(g => [g.querySelector(".acGrpName").textContent, [...g.querySelectorAll("button.tab")].map(b => b.dataset.mod)]));
  ok(rows.length === 3 && ["cooler", "ammocan", "drum", "propane", "sparetire", "traction"].every(k => rows.some(r => r[1].includes(k))), "the six items are in the labelled rows (three since v0.23.0): " + JSON.stringify(rows));
  const set0 = await page.evaluate(() => Shell._test.tag());
  const ITEMS = [["cooler", "qt45", /^A[0-9a-f]{6}_cooler-45qt-1to10\.stl$/, "Cooler"], ["ammocan", "cal50", /^A[0-9a-f]{6}_ammo-can-50cal-1to10\.stl$/, "Ammo can"], ["drum", "g55c", /^A[0-9a-f]{6}_drum-55gal-closed-1to10\.stl$/, "Drum"],
    ["propane", "lb20", /^A[0-9a-f]{6}_propane-20lb-1to10\.stl$/, "Propane cylinder"], ["traction", "full", /^A[0-9a-f]{6}_traction-boards-45in-1to10\.stl$/, "Traction boards"], ["sparetire", "truck", /^A[0-9a-f]{6}_spare-tire-120\.00x45\.00\.stl$/, "Spare tire"]];
  const names = [];
  for (const [m, p, re, legend] of ITEMS) {
    await sub(m); const a = await acc(); names.push(a.name);
    ok(a.mod === m && a.R[m].preset === p && (m === "sparetire" || a.R.print.scale === 10) && re.test(a.name) && a.wt && !a.bad.length && a.vp > 0, `${m}: ${p}, ${a.name}, closed, no errors, ${a.vp} meshes in the view`);
    ok(a.legends.includes(legend) && a.legends.includes(legend + ": more") && !a.legends.includes("Colour"), `${m}: sections (v0.24.0: no Colour) ${a.legends.join(" · ")}`);
    ok(!a.tiles.includes("Real size"), `${m}: no Real size tile (${a.tiles.join(", ")})`);
  }
  { await sub("sparetire"); const a = await acc(); ok(a.box[0] === 120 && a.box[2] === 45, `the spare tire opens at the truck's tire: ${a.box.join(" × ")}`); }
  ok(await page.evaluate(() => Shell._test.tag()) === set0, "the set tag never moved");

  console.log("3. Preset → Undo, typed size, Drawing, scale");
  await sub("cooler"); await pick("ac-f-preset", "qt20"); let a = await acc();
  ok(a.R.cooler.preset === "qt20" && /cooler-20qt-1to10/.test(a.name) && a.undo, `20 qt preset: ${a.name}, Undo offered`);
  await page.click("#ac-ioMsg .undoImport"); await settle(1500); a = await acc();
  ok(a.R.cooler.preset === "qt45" && /cooler-45qt-1to10/.test(a.name), `Undo: back to 45 qt (${a.name})`);
  await page.uncheck("#ac-f-lock").catch(() => {}); await settle();
  await type("ac-f-size-x", 80); a = await acc();
  ok(Math.abs(a.box[0] - 80) < 0.01 && /cooler-45qt-1to10-80x40\.4x39\.4mm\.stl$/.test(a.name), `X 80 typed: ${a.box.join(" × ")}, ${a.name}`);
  await page.click('#ac-viewSw button[data-v="drawing"]'); await settle(1500);
  const svg = await page.evaluate(() => { const h = document.getElementById("ac-drawHost"); return h && h.querySelector("svg") ? h.innerHTML.length : 0; });
  ok(svg > 1000, `the Drawing renders (${svg} chars)`);
  await page.click('#ac-viewSw button[data-v="3d"]'); await settle();
  await pick("ac-f-print_scale", 12); a = await acc();
  ok(Math.abs(a.box[0] - 80) < 0.01 && /Kept your printed size/.test(a.msg), `1/10 → 1/12 keeps 80 mm: ${a.box[0]} ("${a.msg.trim().slice(0, 60)}…")`);
  await pick("ac-f-print_scale", 10);
  await page.evaluate(() => [...document.querySelectorAll("#ac-pbody button")].find(b => /Back to the preset size/.test(b.textContent)).click()); await settle(1200);

  console.log("4. STL, 3MF, split STLs, set ZIP and BOM");
  let f = await dl(() => AccessoryApp.exportFile("stl"));
  ok(/cooler-45qt-1to10\.stl$/.test(f.name) && f.bytes.length > 84 + 50 * 100 && f.bytes.readUInt32LE(80) * 50 + 84 === f.bytes.length, `STL ${f.name} (${f.bytes.length} bytes)`);
  f = await dl(() => AccessoryApp.exportFile("3mf"));
  { const z = unzipStored(new Uint8Array(f.bytes)), xml = (z["3D/3dmodel.model"] || Buffer.from("")).toString(); const objs = (xml.match(/<object id="\d+" name="[^"]+" type="model" pid/g) || []).length;
    ok(objs === 4 && /Latches, handles and drain/.test(xml), `3MF ${f.name}: ${objs} coloured objects (body, lid, trim, feet)`); }
  await page.evaluate(() => { const c = document.getElementById("ac-f-mount_hollow"); c.checked = true; c.dispatchEvent(new Event("change")); }); await settle(1500); a = await acc();
  ok(/cooler-45qt-hollow-1to10\.stl$/.test(a.name) && a.wt, `hollow cooler: ${a.name}`);
  f = await dl(() => AccessoryApp.exportFile("split"));
  { const z = unzipStored(new Uint8Array(f.bytes)), k = Object.keys(z).sort(); ok(/_by-part\.zip$/.test(f.name) && k.length === 2 && /-body\.stl$/.test(k[0]) && /-lid\.stl$/.test(k[1]), `split: ${f.name}: ${k.join(", ")}`); }
  await sub("sparetire"); f = await dl(() => AccessoryApp.exportFile("split"));
  { const z = unzipStored(new Uint8Array(f.bytes)), k = Object.keys(z).sort(); ok(k.length === 2 && /spare-tire-120\.00x45\.00-tire\.stl$/.test(k[0]) && /-wheel\.stl$/.test(k[1]), `two-part tire split: ${k.join(", ")}`); }
  await page.check("#ac-inZip"); await settle(1000);
  const setz = await page.evaluate(() => ({ files: Shell._test.setFiles().map(f => f.name), bom: Shell._test.bomText(Shell._test.setFiles(), Shell._test.assemblyData()) }));
  ok(setz.files.some(n => /spare-tire-120\.00x45\.00\.stl$/.test(n)) && setz.files.some(n => /spare-tire-120\.00x45\.00\.3mf$/.test(n)), "the set ZIP takes the tire's STL and 3MF");
  ok(/Spare tire, Truck tire \(120 × 45\): prints at 120\.0 × 120\.0 × 45\.00 mm \(course gear style: no scale, built at the size typed\)/.test(setz.bom) && /M3 self-tapping screw/.test(setz.bom), "the BOM line: " + (setz.bom.split("\n").find(l => /Spare tire/.test(l)) || "missing").trim());
  ok(await page.evaluate(() => Shell._test.tag()) === set0, "adding the accessory to the ZIP leaves the set tag");
  await page.uncheck("#ac-inZip"); await settle();

  console.log("5. JSON, drop, link, Identify");
  await sub("drum"); await pick("ac-f-mount_head", "open"); a = await acc(); const want = JSON.stringify(a.R), atagD = a.atag;
  f = await dl(() => Shell.exportJson("accessory"));
  ok(/drum-55gal-open-1to10\.json$/.test(f.name), "Export JSON: " + f.name);
  await page.evaluate(() => document.getElementById("ac-reset").click()); await settle(1500);
  ok((await acc()).R.drum === undefined || (await acc()).R.drum.mount.head === "closed", "Reset: the drum is back to its default");
  await page.evaluate(t => Shell.importText(t, "drum.json", document.getElementById("ac-ioMsg")), f.bytes.toString()); await settle(1500); a = await acc();
  ok(JSON.stringify(a.R) === want && a.atag === atagD, `Import JSON: the open-head drum is back (${a.atag})`);
  await page.evaluate(() => document.getElementById("ac-reset").click()); await settle(1500);
  await page.evaluate(t => { const dt = new DataTransfer(); dt.items.add(new File([t], "drum.json", { type: "application/json" })); document.getElementById("ac-pbody").dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt })); }, f.bytes.toString()); await settle(2000); a = await acc();
  ok(JSON.stringify(a.R) === want, "a dropped .json loads the drum");
  const link = await page.evaluate(() => { Shell._test.saveNow && Shell._test.saveNow(); return location.href; });
  await open(link); await settle(1500); a = await acc();
  ok(a.mod === "drum" && JSON.stringify(a.R) === want && a.atag === atagD, `Copy link to this build: the link reopens the open-head drum (${a.atag})`);
  const ids = await page.evaluate(ns => ns.map(n => { const r = parseExportName(n); return [n, r.ok && r.kind === "acc", describeTokens(r).map(x => x.join(": ")).join(" | ")]; }), names);
  for (const [n, k, d] of ids) ok(k && /Accessory tag: A[0-9a-f]{6}/.test(d) && /Scale: (1\/10|none)/.test(d), `Identify ${n}: ${d}`);

  console.log("6. Use the truck; errors");
  await tab("accessories"); await sub("sparetire"); await pick("ac-f-preset", "c1"); a = await acc();
  ok(a.checks.some(c => /Tire Ø 106\.4 here; the truck is 120\. Use the truck\./.test(c)), "the truck info line: " + (a.checks.find(c => /truck is/.test(c)) || "missing"));
  await page.evaluate(() => document.getElementById("ac-f-act-Use_the_truck").click()); await settle(1500); a = await acc();
  ok(a.box[0] === 120 && a.box[2] === 38 && !a.checks.some(c => /truck is/.test(c)) && a.undo, `Use the truck: ${a.box.join(" × ")} (width kept), Undo offered`);
  await page.click("#ac-ioMsg .undoImport"); await settle(1500); a = await acc();
  ok(a.box[0] === 106.4, `Undo: back to ${a.box[0]}`);
  const guide = await page.evaluate(() => document.documentElement.innerHTML.includes("Bed gear details"));
  ok(guide, "the Guide has the bed-gear paragraph");
  ok(errors.length === 0, `no page errors${errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""}`);

  await browser.close();
  console.log("  golden (old page): " + GO.stats()); GO.finish(fails);
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
