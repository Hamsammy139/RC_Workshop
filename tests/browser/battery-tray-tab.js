#!/usr/bin/env node
/*
 * Browser checks for v0.9.0: the Battery tray tab (the RC Battery Tray generator folded in), the bumper quick builds
 * (no recovery hook and 2 bar holes but on the Measured bar stack) and the tags gone from the Accessories / Body mount titles.
 * Oracle: backups/rock_slider_skid_designer_v0.8.2_pre-battery-tray.html (the page before).
 * Needs Playwright + Chromium:  node tests/browser/battery-tray-tab.js
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const OLD = "file://" + path.join(ROOT, "backups", "rock_slider_skid_designer_v0.8.2_pre-battery-tray.html");
const GO = require("../golden.js").golden("old-battery-tray-tab", { salt: [OLD.replace(/^file:\/\//, ""), __filename] }); // v0.28.0 (D15): old-page results, stored once (tests/golden.js); salted by the old page and this file
const FIX = path.join(__dirname, "fixtures");
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
function unzip(buf) { const out = {}; let i = 0; while (buf.readUInt32LE(i) === 0x04034b50) { const n = buf.readUInt16LE(i + 26), x = buf.readUInt16LE(i + 28), sz = buf.readUInt32LE(i + 18); const name = buf.slice(i + 30, i + 30 + n).toString(); out[name] = buf.slice(i + 30 + n + x, i + 30 + n + x + sz); i += 30 + n + x + sz; } return out; }
const stlZ = buf => { const n = buf.readUInt32LE(80); let lo = Infinity, hi = -Infinity; for (let t = 0; t < n; t++) for (let v = 0; v < 3; v++) { const z = buf.readFloatLE(84 + t * 50 + 12 + v * 12 + 8); lo = Math.min(lo, z); hi = Math.max(hi, z); } return [lo, hi, n]; };

(async () => {
  const { launch, idle, offline, dlBytes } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); await offline(ctx);
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() !== "error") return; if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 800); };
  const settle = async () => { await idle(page, 900); await page.waitForFunction(() => !BatteryTrayApp.busy(), null, { timeout: 30000 }).catch(() => {}); await idle(page, 300); };
  const bt = () => page.evaluate(() => { const C = BatteryTrayApp.current(); return { ttag: C.ttag, bad: !!C.bad, files: BatteryTrayApp.files(true).map(f => f.name), checks: C.checks.map(c => c.lvl + ":" + c.t), S: BatteryTrayApp.getState(), lid: !!C.lid }; });
  const setv = (id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); if (e.type === "checkbox") { e.checked = v; e.dispatchEvent(new Event("change", { bubbles: true })); } else { e.value = v; e.dispatchEvent(new Event(e.tagName === "SELECT" ? "change" : "input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); } }, [id, v]);
  const dl = async fn => { const [d] = await Promise.all([page.waitForEvent("download"), fn()]); return { name: d.suggestedFilename(), bytes: await dlBytes(d) }; };

  console.log("1. The new tab changes no set tag and no set file (fresh page and fixtures, against v0.8.2)");
  const fixtures = [null].concat(fs.existsSync(FIX) ? fs.readdirSync(FIX).filter(f => f.endsWith(".cfg")).slice(0, 3) : []);
  for (const f of fixtures) {
    const h = f ? "#cfg=" + fs.readFileSync(path.join(FIX, f), "utf8").trim() : "";
    const a = await GO.oracleAsync(h, async () => { await open(OLD + h); await idle(page, 1500); return await page.evaluate(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name) })); }); // v0.28.0 (D15): the old page's side is stored once (tests/golden.js)
    await open(DIST + h); await settle(); const b = await page.evaluate(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name) }));
    ok(a.tag === b.tag && JSON.stringify(a.files) === JSON.stringify(b.files), `${f || "fresh page"}: same tag (${a.tag} / ${b.tag}) and set files`);
  }

  console.log("2. Eight tabs; the Battery tray tab builds the standalone's default tray");
  await open(DIST);
  const tabs = await page.evaluate(() => [...document.querySelectorAll("#tabBar button")].map(b => b.dataset.tab).join(","));
  ok(tabs === "skid,slider,bumper,rearBumper,flatbed,bodyKit,bodyMount,batteryTray,standoff,links,geometry,weight,gear,gearing,accessories,plate,assembly", "v0.14.0: grouped as Armor, Body, Chassis parts, Scale details, The set; fourteen (v0.18.0: + Flatbed) tabs (v0.16.0: + Link geometry after Suspension links) (v0.10.0; v0.11.0 Gear), Battery tray before Standoff: " + tabs);
  await page.click('#tabBar button[data-tab="batteryTray"]'); await settle();
  let s = await bt();
  ok(!s.bad && /^T[0-9a-f]{6}$/.test(s.ttag) && s.files.length === 1 && s.files[0] === `${s.ttag}_batterytray_139x47x25_velcro.stl`, "the fresh tray: " + s.files.join(", "));
  ok(await page.evaluate(() => { const v = Shell._test.vp(); return v.extras.batteryTray.list.length === 1 && v.extras.batteryTray.list[0].part === "tray" && v.extras.batteryTray.opts.place === null; }), "the 3D view shows the tray (not on Assembly)");
  ok(await page.evaluate(() => { const C = BatteryTrayApp.current(), P = Object.assign({}, BatteryTrayApp.core.DEFAULTS, { railSpacing: 56, holeInset: 6 }); /* v0.31.1: the older fresh tray (helpers.js offline()) */ const r = BatteryTrayApp.core.buildTrayMesh(P); return r.pos.length === C.built.pos.length && r.pos.every((v, i) => v === C.built.pos[i]); }), "the tab's tray is the core's tray for the defaults");
  ok(await page.evaluate(() => document.getElementById("bt-ttag").hidden && document.getElementById("ac-atag").hidden && document.getElementById("bm-mtag").hidden), "no tag beside the Battery tray, Accessories and Body mount titles");
  const tips = await page.evaluate(() => { const miss = []; document.querySelectorAll("#bt-app .row").forEach(r => { const c = r.querySelector("input[id]:not(.nrRange):not(.nrBox),select[id]"); if (!c) return; const q = r.querySelector(".qtip"); if (!q) { miss.push(c.id + " (no ?)"); return; } if (!q.getAttribute("data-tip") && !TIPS_UI[c.id]) miss.push(c.id); }); return miss; });
  ok(tips.length === 0, `every Battery tray option has a "?" with text (${tips.join(", ")})`);
  ok(await page.evaluate(() => document.querySelectorAll("#bt-app input[type=number]:not(.nrBox):not(.nrRange)").length > 20 && document.querySelectorAll("#bt-app .nrRange").length > 15), "numbers have a slider and a box");
  ok(await page.evaluate(() => !document.getElementById("bt-nozzle").offsetParent), "the nozzle (a print setting) is hidden");
  const dimsN = await page.evaluate(() => [...document.querySelectorAll(".dimLbl, .dim-label, [data-dim]")].filter(e => e.offsetParent).length);
  ok(dimsN >= 2, `dimensions are drawn (${dimsN} labels)`);

  console.log("3. Editing, presets, quick builds, Undo, the lid");
  await setv("bt-battLength", "72"); await settle(); s = await bt();
  ok(s.S.battLength === 72 && s.files[0].includes("_72x47x25_"), "length 72: " + s.files[0]);
  await setv("bt-railOOTO", "45.2"); await settle(); s = await bt();
  ok(Math.abs(s.S.railSpacing - 42) < 1e-9, `outside to outside 45.2 → rail spacing ${s.S.railSpacing}`);
  await page.evaluate(() => { const q = document.getElementById("bt-quickBuild"); q.value = "1"; q.dispatchEvent(new Event("change", { bubbles: true })); }); await settle(); s = await bt();
  ok(s.S.saddleOn === true && s.S.strapSlotPosition === "front-rear" && s.S.battLength === 139, "Saddle-pack dual cradle quick build");
  const undo = await page.evaluate(() => { const a = document.querySelector("#bt-ioMsg .undoImport"); if (!a) return false; a.click(); return true; }); await settle(); s = await bt();
  ok(undo && s.S.saddleOn === false && s.S.battLength === 72, "Undo brings the build back");
  await page.evaluate(() => { const p = document.getElementById("bt-batteryPreset"); p.value = "4"; p.dispatchEvent(new Event("change", { bubbles: true })); }); await settle(); s = await bt();
  ok(s.S.battLength === 72 && s.S.battWidth === 35 && s.S.battHeight === 52, "4S shorty preset: 72 × 35 × 52");
  await setv("bt-strapStyle", "lid"); await setv("bt-wallHeight", "56"); await settle(); s = await bt();
  ok(s.lid && s.files.length === 2 && /_batterylid_72x35x52_lid\.stl$/.test(s.files[1]), "Lid & latch: a lid STL: " + s.files.join(", "));
  const lidF = await dl(() => require("./helpers.js").tap(page, "#bt-lidBtn")), [z0, z1] = stlZ(lidF.bytes);
  ok(Math.abs(z0) < 1e-4 && z1 < 10, `the lid STL lies cap down on the bed (z ${z0.toFixed(3)} … ${z1.toFixed(2)})`);
  await setv("bt-wallHeight", "0"); await settle(); s = await bt();
  ok(!s.lid && s.files.length === 1 && s.files[0].endsWith("_open.stl") && s.S.strapStyle === "lid" && s.checks.some(c => /Lid & latch needs walls/.test(c)), "Wall height 0: builds as open rails, says so, keeps the setting");
  await setv("bt-wallHeight", "20"); await setv("bt-holeDia", "8"); await settle(); s = await bt();
  ok(s.checks.some(c => /^bad:Boss wall/.test(c)) === false && s.checks.length > 0, "a big hole still builds (checks: " + s.checks.length + ")");

  console.log("4. Files, the set ZIP, JSON and links");
  const stl = await dl(() => page.click("#bt-dl")); ok(stl.name === (await bt()).files[0] && stl.bytes.readUInt32LE(80) > 100, "Export STL: " + stl.name);
  const z = await dl(() => require("./helpers.js").tap(page, '#bt-links button[data-act="zip"]')), zf = unzip(z.bytes);
  ok(Object.keys(zf).some(n => n.endsWith(".stl")) && zf["BOM.txt"] && /BATTERY TRAY \(not part of the set tag\)/.test(zf["BOM.txt"].toString()) && zf["batterytray.json"], "the tab's ZIP: STLs, BOM, design file");
  const tagBefore = await page.evaluate(() => Shell._test.tag());
  await page.evaluate(() => { const c = document.getElementById("bt-inZip"); c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); }); await settle();
  const sf = await page.evaluate(() => ({ files: Shell._test.setFiles().map(f => f.name), tag: Shell._test.tag(), box: document.getElementById("as-partBt").checked, bom: Shell._test.bomText(Shell._test.setFiles(), Shell._test.assemblyData()) }));
  ok(sf.tag === tagBefore && sf.box && sf.files.some(n => /_batterytray_/.test(n)) && /BATTERY TRAY \(not part of the set tag\)/.test(sf.bom), "in the set ZIP: files + BOM section, the set tag unchanged");
  const j = await dl(() => require("./helpers.js").tap(page, "#bt-exportJson")), jo = JSON.parse(j.bytes.toString());
  ok(jo.format === "rssd-design" && jo.kind === "batteryTray" && jo.design.battLength === 72 && jo.batteryTrayTag === (await bt()).ttag, "design file: " + j.name);
  await page.evaluate(() => document.getElementById("bt-resetBtn").click()); await settle(); s = await bt();
  ok(s.S.battLength === 139 && s.S.strapStyle === "velcro", "Reset: the fresh tray");
  const imp = await page.evaluate(t => Shell.importText(t, "batterytray.json", document.getElementById("bt-ioMsg")), j.bytes.toString()); await settle(); s = await bt();
  ok(imp.ok && s.S.battLength === 72 && s.S.holeDia === 8, "Import JSON loads it back: " + imp.msg);
  const hash = await page.evaluate(() => Shell._test.linkHash ? Shell._test.linkHash() : location.hash);
  await open(DIST + (hash.startsWith("#") ? hash : "#" + hash)); await settle(); s = await bt();
  ok(s.S.battLength === 72 && s.S.strapStyle === "lid", "the link keeps the battery tray");
  // the standalone generator's own link: its config, values as typed in its fields
  const legacy = Buffer.from(JSON.stringify({ battLength: "65", battWidth: "58", battHeight: "25", clearance: "1.5", saddleOn: false, railSpacing: "40", holeCount: "4", holeDia: "3.2", holeInset: "6", holeAxis: "x", riser: "3", strapStyle: "ziptie", wallHeight: "12", chamferOn: true, material: "petg", nozzle: "0.4", filamentPrice: "24", _mode: "advanced" })).toString("base64");
  await open(DIST + "#cfg=" + legacy); await settle(); s = await bt();
  ok(await page.evaluate(() => Shell._test.getTab()) === "batteryTray" && s.S.battLength === 65 && s.S.strapStyle === "ziptie" && s.files[0].endsWith("_65x58x25_ziptie.stl"), "a standalone generator link opens on the Battery tray tab: " + s.files[0]);

  console.log("5. Bumper quick builds: no hook and 2 bar holes but on the Measured bar stack");
  await open(DIST);
  const qb = (pre, key) => page.evaluate(([pre, key]) => { const q = document.getElementById(pre + "-quick"); q.value = key; document.getElementById(pre + "-quickGo").click(); }, [pre, key]);
  const bst = pre => page.evaluate(pre => ({ hook: document.getElementById(pre + "-hookMode").value, n: +document.getElementById(pre + "-bbCount").value, bad: (pre === "bp" ? BumperApp : RearBumperApp).current().S.checks.filter(c => c.lvl === "bad").map(c => c.msg) }), pre);
  await page.click('#tabBar button[data-tab="bumper"]'); await idle(page, 800);
  const fq = await page.evaluate(() => [...document.getElementById("bp-quick").options].map(o => o.value));
  let good = 0;
  for (const k of fq.filter(k => k !== "measured")) { await qb("bp", k); await idle(page, 1500); const r = await bst("bp"); if (r.hook === "none" && r.n === 2 && !r.bad.length) good++; else console.log("    front", k, JSON.stringify(r)); }
  ok(good === fq.length - 1, `front: ${good}/${fq.length - 1} quick builds with no hook, 2 bar holes and no errors`);
  await page.evaluate(() => { const h = document.getElementById("bp-hookMode"); h.value = "ear"; h.dispatchEvent(new Event("change", { bubbles: true })); });
  await qb("bp", "measured"); await idle(page, 1500); let r = await bst("bp");
  ok(r.hook === "ear", "front Measured bar stack keeps the hook as it is");
  await page.click('#tabBar button[data-tab="rearBumper"]'); await idle(page, 800);
  r = await bst("rb"); ok(r.hook === "none" && r.n === 2, `the fresh rear (Rear step): no hook, ${r.n} bar holes`);
  const rq = await page.evaluate(() => [...document.getElementById("rb-quick").options].map(o => o.value)); good = 0;
  for (const k of rq.filter(k => k !== "measured")) { await qb("rb", k); await idle(page, 1500); const x = await bst("rb"); if (x.hook === "none" && x.n === 2 && !x.bad.length) good++; else console.log("    rear", k, JSON.stringify(x)); }
  ok(good === rq.length - 1, `rear: ${good}/${rq.length - 1} quick builds with no hook, 2 bar holes and no errors`);

  console.log("v0.31.1. The real fresh tray (rail spacing 36, hole inset 7) opens with no warnings (Unslop spec D13)");
  { const c2 = await browser.newContext({ viewport: { width: 1400, height: 900 } }); await offline(c2, { oldBatteryFresh: false }); const p2 = await c2.newPage();
    p2.on("pageerror", e => errors.push("pageerror: " + e.message));
    await p2.goto(DIST, { waitUntil: "load" }); await p2.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(p2, 800);
    await p2.evaluate(() => Shell._test.setTab("batteryTray")); await idle(p2, 1500); await p2.waitForFunction(() => !BatteryTrayApp.busy() && BatteryTrayApp.current(), null, { timeout: 30000 }).catch(() => {});
    const f = await p2.evaluate(() => { const C = BatteryTrayApp.current(), S = BatteryTrayApp.getState(), chip = document.querySelector("#bt-status .tkTx");
      return { rs: S.railSpacing, hi: S.holeInset, lv: C.checks.filter(c => c.lvl === "warn" || c.lvl === "bad").map(c => c.lvl + ":" + c.t), sp: C.built.spacingUsed, hec: C.built.holeEdgeClearMin, chip: chip ? chip.textContent.trim() : "" }; });
    ok(f.rs === 36 && f.hi === 7, `fresh: rail spacing ${f.rs}, hole inset ${f.hi}`);
    ok(f.lv.length === 0 && Math.abs(f.sp - 36) < 1e-9 && f.hec >= 2, `fresh: no warnings or problems (${f.lv.join(" | ") || "none"}), holes ${f.sp} apart, ${(+f.hec).toFixed(1)} mm boss clearance`);
    ok(/^Ready/.test(f.chip), `fresh: the chip reads Ready (${f.chip || "no chip found"})`);
    await c2.close(); }

  ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  console.log("  golden (old page): " + GO.stats()); GO.finish(fails);
  console.log(`\n${passes} passed, ${fails} failed`);
  await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
