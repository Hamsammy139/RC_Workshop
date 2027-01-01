#!/usr/bin/env node
/*
 * Browser checks for v0.23.0: nine cargo and course accessories (Cargo_and_Course_Accessories_Spec.md §12).
 *  1. The fresh page and the .cfg fixtures keep their set tag, set files, accessory tag, accessory files and recipe
 *     (oracle: backups/rock_slider_skid_designer_v0.22.0_pre-cargo.html).
 *  2. The sub-tabs are three labelled rows (Bed gear · Loads · Course). Each new item opens on its default preset, builds closed
 *     with no errors and shows in the view; its sections are there; no Real size tile.
 *  3. Preset → Undo; a typed size → the file name. Lumber: a typed height, then an option → the stretch is kept; Reset to the
 *     options' size → Undo.
 *  4. Thicken scope: shown only with Thicken on and only on the new items; Everything → its info line; Undo.
 *  5. Shuffle on the firewood → a new seed and name; Undo.
 *  6. STL, 3MF, split STLs for a hollow gear case; JSON out and in, a dropped .json, the link; Identify on every new name.
 *  7. No page errors.
 * Needs Playwright + Chromium:  node tests/browser/cargo-smoke.js [--quick]
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const OLD = "file://" + path.join(ROOT, "backups", "rock_slider_skid_designer_v0.22.0_pre-cargo.html");
const GO = require("../golden.js").golden("old-cargo-smoke", { salt: [OLD.replace(/^file:\/\//, ""), __filename] }); // v0.28.0 (D15): old-page results, stored once (tests/golden.js); salted by the old page and this file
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
    const vis = (id) => { const el = document.getElementById(id); const r = el && el.closest(".row"); return !!r && !r.hidden && getComputedStyle(r).display !== "none"; };
    return { atag: AccessoryApp.atag(), name: AccessoryApp.name("stl"), size: m.metrics.size.map(v => +v.toFixed(2)), mod: R.module, R, wt: m.metrics.watertight, bad: m.checks.filter(c => c.lvl === "bad").map(c => c.msg),
      checks: m.checks.map(c => c.msg), vp: e ? e.list.length : 0, tiles: [...document.querySelectorAll("#ac-grid .k")].map(k => k.textContent),
      box: ["x", "y", "z"].map(a => { const el = document.getElementById("ac-f-size-" + a); return el ? +el.value : null; }), scope: vis("ac-f-mount_thickenScope"),
      reset: [...document.querySelectorAll("#ac-pbody button")].filter(b => /^Back to/.test(b.textContent) && !b.closest(".row").hidden).map(b => b.textContent),
      legends: [...document.querySelectorAll("#ac-pbody fieldset legend")].map(l => (l.querySelector(".uFoldName") || l).textContent), msg: (document.getElementById("ac-ioMsg") || {}).textContent || "", undo: !!document.querySelector("#ac-ioMsg .undoImport") }; });
  const type = async (id, v) => { await page.fill("#" + id, String(v)); await page.dispatchEvent("#" + id, "change"); await settle(); };
  const pick = async (id, v) => { await page.selectOption("#" + id, String(v)); await settle(1200); };
  const check = async (id, on) => { await page.evaluate(([i, v]) => { const c = document.getElementById(i); c.checked = v; c.dispatchEvent(new Event("change")); }, [id, on]); await settle(1200); };
  const undo = async () => { await page.click("#ac-ioMsg .undoImport"); await settle(1500); };
  const dl = async (fn) => { const [d] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), page.evaluate(fn)]); return { name: d.suggestedFilename(), bytes: await dlBytes(d) }; };

  console.log("1. Set tags, set files, accessory tags and files as v0.22.0 (fresh page and fixtures)");
  if (!fs.existsSync(OLD.replace("file://", ""))) ok(false, "the v0.22.0 backup page is missing: " + OLD);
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

  console.log("2. Sub-tab rows and the nine new items");
  await open(DIST); await tab("accessories");
  const rows = await page.evaluate(() => [...document.querySelectorAll("#ac-modTabs .acGrp")].map(g => [g.querySelector(".acGrpName").textContent, [...g.querySelectorAll("button.tab")].map(b => b.dataset.mod)]));
  ok(JSON.stringify(rows) === JSON.stringify([["Bed gear", ["cooler", "ammocan", "toolbox", "tote", "crate", "bucket", "waterjug", "drum", "propane", "gascan", "extinguisher", "tools", "roofrack", "netting"]],
    ["Loads", ["lumber", "ladder", "haybale", "firewood", "sparetire", "traction", "pallet", "block"]], ["Course", ["gate", "cone"]]]), "three labelled rows: " + JSON.stringify(rows));
  const set0 = await page.evaluate(() => Shell._test.tag());
  const ITEMS = [["tote", "g27", "gear-tote-27gal-1to10", "Gear case"], ["crate", "square", "milk-crate-square-1to10", "Milk crate"], ["bucket", "open", "bucket-5gal-open-1to10", "Bucket"],
    ["waterjug", "square", "water-jug-5gal-square-1to10", "Water jug"], ["lumber", "b2x4", "lumber-2x4-4x3-6ft-1to10", "Lumber"], ["ladder", "st6", "ladder-straight-6ft-1to10", "Ladder"],
    ["haybale", "s2", "hay-bale-2string-1to10", "Hay bale"], ["firewood", "small", "firewood-small-s1234-1to10", "Firewood"], ["cone", "tall", "traffic-cone-tall-35.56x71.12", "Traffic cone"]];
  const names = [];
  for (const [m, p, stem, legend] of ITEMS) {
    await sub(m); const a = await acc(); names.push(a.name);
    ok(a.mod === m && a.R[m].preset === p && (m === "cone" || a.R.print.scale === 10) && new RegExp(`^A[0-9a-f]{6}_${stem.replace(/\./g, "\\.")}\\.stl$`).test(a.name) && a.wt && !a.bad.length && a.vp > 0, `${m}: ${p}, ${a.name}, closed, no errors, ${a.vp} meshes in the view`);
    ok(a.legends.includes(legend) && a.legends.includes(legend + ": more") && !a.legends.includes("Colour") && !a.tiles.includes("Real size"), `${m}: sections ${a.legends.join(" · ")}; no Real size tile`);
  }
  ok(await page.evaluate(() => Shell._test.tag()) === set0, "the set tag never moved");

  console.log("3. Preset → Undo, typed size; lumber: stretch kept over an option, Reset to the options' size");
  await sub("crate"); await pick("ac-f-preset", "long"); let a = await acc();
  ok(a.R.crate.preset === "long" && /milk-crate-long-1to10/.test(a.name) && a.undo, `long crate preset: ${a.name}, Undo offered`);
  await undo(); a = await acc(); ok(a.R.crate.preset === "square", "Undo: back to the square crate");
  await sub("tote"); await type("ac-f-size-x", 80); a = await acc();
  ok(Math.abs(a.box[0] - 80) < 0.01 && /gear-tote-27gal-1to10-80x\d+(\.\d)?x\d+(\.\d)?mm\.stl$/.test(a.name), `tote X 80 (Keep proportions): ${a.box.join(" × ")}, ${a.name}`);
  await sub("lumber"); a = await acc();
  ok(!a.reset.length, `lumber at its options' size: no Reset button (${a.reset.join(", ")})`);
  await check("ac-f-lock", false); await type("ac-f-size-z", 30); a = await acc();
  ok(Math.abs(a.box[2] - 30) < 0.01 && a.reset.some(t => /options' size/.test(t)) && a.checks.some(c => /^Boards are .* \(stretched; not a standard size\)/.test(c)), `Z 30 typed: ${a.box.join(" × ")}, ${a.reset.join(", ")}, the stretched line`);
  await type("ac-f-mount_layers", 4); a = await acc();
  ok(Math.abs(a.box[2] - 41.25) < 0.05 && Math.abs(a.box[0] - 182.88) < 0.01, `a fourth layer keeps the stretch: ${a.box.join(" × ")} (30 × 20.96 ÷ 15.24 = 41.25 mm)`);
  await page.evaluate(() => [...document.querySelectorAll("#ac-pbody button")].find(b => /options' size/.test(b.textContent)).click()); await settle(1500); a = await acc();
  ok(Math.abs(a.box[2] - 20.96) < 0.05 && !a.reset.length && a.undo && /lumber-2x4-4x4-6ft-1to10\.stl$/.test(a.name), `Reset to the options' size: ${a.box.join(" × ")}, ${a.name}, Undo offered`);
  await undo(); a = await acc(); ok(Math.abs(a.box[2] - 41.25) < 0.05, `Undo: the stretch is back (${a.box[2]})`);

  console.log("4. Thicken scope");
  ok(!a.scope, "the scope is hidden while Thicken is off");
  await check("ac-f-print_thicken", true); a = await acc(); ok(a.scope, "Thicken on: the scope shows on the lumber");
  await sub("cooler"); a = await acc(); ok(!a.scope, "… and not on an older item (the cooler)");
  await sub("haybale");
  await pick("ac-f-print_scale", 24); await pick("ac-f-mount_thickenScope", "all"); a = await acc();
  ok(a.R.haybale.mount.thickenScope === "all" && a.checks.some(c => /^Thickened \(Everything\): .*Twine grooves to 0\.80 mm wide/.test(c)), "Everything at 1/24: " + (a.checks.find(c => /Everything/.test(c)) || "no line"));
  await pick("ac-f-mount_thickenScope", "walls"); await check("ac-f-print_thicken", false); await pick("ac-f-print_scale", 10);

  console.log("5. Shuffle the firewood");
  await sub("firewood"); a = await acc(); const seed0 = a.R.firewood.mount.seed, at0 = a.atag;
  await page.evaluate(() => document.getElementById("ac-f-act-Shuffle").click()); await settle(1500); a = await acc();
  ok(a.R.firewood.mount.seed !== seed0 && a.atag !== at0 && new RegExp(`firewood-small-s${a.R.firewood.mount.seed}-1to10\\.stl$`).test(a.name) && a.undo && a.wt, `Shuffle: seed ${seed0} → ${a.R.firewood.mount.seed}, ${a.name}, Undo offered`);
  await undo(); a = await acc(); ok(a.R.firewood.mount.seed === seed0 && a.atag === at0, "Undo: the seed and tag are back");

  console.log("6. Files, JSON, link, Identify");
  await sub("tote"); await page.evaluate(() => [...document.querySelectorAll("#ac-pbody button")].find(b => /Back to the preset size/.test(b.textContent)).click()); await settle(1200);
  await check("ac-f-mount_hollow", true); a = await acc();
  ok(/gear-tote-27gal-hollow-1to10\.stl$/.test(a.name) && a.wt, `hollow gear case: ${a.name}`);
  let f = await dl(() => AccessoryApp.exportFile("split"));
  { const z = unzipStored(new Uint8Array(f.bytes)), k = Object.keys(z).sort(); ok(/_by-part\.zip$/.test(f.name) && k.length === 2 && /-body\.stl$/.test(k[0]) && /-lid\.stl$/.test(k[1]), `split: ${f.name}: ${k.join(", ")}`); }
  f = await dl(() => AccessoryApp.exportFile("stl"));
  ok(/gear-tote-27gal-hollow-1to10\.stl$/.test(f.name) && f.bytes.readUInt32LE(80) * 50 + 84 === f.bytes.length, `STL ${f.name} (${f.bytes.length} bytes)`);
  f = await dl(() => AccessoryApp.exportFile("3mf"));
  { const z = unzipStored(new Uint8Array(f.bytes)), xml = (z["3D/3dmodel.model"] || Buffer.from("")).toString(); const objs = (xml.match(/<object id="\d+" name="[^"]+" type="model" pid/g) || []).length;
    ok(objs === 2, `3MF ${f.name}: ${objs} coloured objects (body, lid)`); }
  const want = JSON.stringify((await acc()).R), atagT = (await acc()).atag;
  f = await dl(() => Shell.exportJson("accessory")); ok(/gear-tote-27gal-hollow-1to10\.json$/.test(f.name), "Export JSON: " + f.name);
  await page.evaluate(() => document.getElementById("ac-reset").click()); await settle(1500);
  await page.evaluate(t => Shell.importText(t, "tote.json", document.getElementById("ac-ioMsg")), f.bytes.toString()); await settle(1500); a = await acc();
  ok(JSON.stringify(a.R) === want && a.atag === atagT, `Import JSON: the hollow gear case is back (${a.atag})`);
  await page.evaluate(() => document.getElementById("ac-reset").click()); await settle(1500);
  await page.evaluate(t => { const dt = new DataTransfer(); dt.items.add(new File([t], "tote.json", { type: "application/json" })); document.getElementById("ac-pbody").dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt })); }, f.bytes.toString()); await settle(2000); a = await acc();
  ok(JSON.stringify(a.R) === want, "a dropped .json loads the gear case");
  const link = await page.evaluate(() => { Shell._test.saveNow && Shell._test.saveNow(); return location.href; });
  await open(link); await settle(1500); a = await acc();
  ok(a.mod === "tote" && JSON.stringify(a.R) === want && a.atag === atagT, `the link reopens the hollow gear case (${a.atag})`);
  const ids = await page.evaluate(ns => ns.map(n => { const r = parseExportName(n); return [n, r.ok && r.kind === "acc", describeTokens(r).map(x => x.join(": ")).join(" | ")]; }), names);
  for (const [n, k, d] of ids) ok(k && /Accessory tag: A[0-9a-f]{6}/.test(d) && (/traffic-cone/.test(n) ? /Scale: none/.test(d) && /Cone: base 35\.56/.test(d) : /Scale: 1\/10/.test(d)), `Identify ${n}: ${d}`);
  // v0.26.0: the Guide keeps one What's new, this version's: read the version from src/shell/version.js (not a fixed v0.23.0),
  // which also catches a dist page that wasn't rebuilt after a version bump
  const APPV = /APP_VERSION\s*=\s*"([^"]+)"/.exec(fs.readFileSync(path.join(ROOT, "src", "shell", "version.js"), "utf8"))[1];
  const guide = await page.evaluate(v => document.documentElement.innerHTML.includes("What's new in v" + v) && document.documentElement.innerHTML.includes("Cargo and course"), APPV);
  ok(guide, `the Guide has the cargo paragraph and What's new in v${APPV}`);
  ok(errors.length === 0, `no page errors${errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""}`);

  await browser.close();
  console.log("  golden (old page): " + GO.stats()); GO.finish(fails);
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
