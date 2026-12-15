#!/usr/bin/env node
/*
 * Browser checks for v0.26.0: the Battery tray's Floor mount holes switch and Wall mount holes
 * (Battery_Tray_Wall_Mount_Holes_Spec.md). Oracle: backups/rock_slider_skid_designer_v0.25.1_pre-battery-wall-holes.html
 * (the page before): every tray that doesn't use the new settings keeps its T-tag and file names.
 * Needs Playwright + Chromium:  node tests/browser/battery-wall-holes.js
 */
"use strict";
const path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const OLD = "file://" + path.join(ROOT, "backups", "rock_slider_skid_designer_v0.25.1_pre-battery-wall-holes.html");
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
const stlZmin = buf => { const n = buf.readUInt32LE(80); let lo = Infinity; for (let t = 0; t < n; t++) for (let v = 0; v < 3; v++) lo = Math.min(lo, buf.readFloatLE(84 + t * 50 + 12 + v * 12 + 8)); return lo; };

(async () => {
  const { launch, idle, offline, dlBytes } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); await offline(ctx);
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() !== "error") return; if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 800); };
  const settle = async () => { await idle(page, 900); await page.waitForFunction(() => typeof BatteryTrayApp === "undefined" || !BatteryTrayApp.busy(), null, { timeout: 30000 }).catch(() => {}); await idle(page, 300); };
  const toTab = async () => { await page.click('#tabBar button[data-tab="batteryTray"]'); await settle(); };
  const bt = () => page.evaluate(() => { const C = BatteryTrayApp.current(); return { ttag: C.ttag, bad: !!C.bad, files: BatteryTrayApp.files(true).map(f => f.name), checks: C.checks.map(c => c.lvl + ":" + c.t), keys: C.checks.map(c => c.key), S: BatteryTrayApp.getState(), holes: C.built ? C.built.holePts.length : -1, wall: C.built && C.built.wallHoles ? C.built.wallHoles.count : -1, bom: BatteryTrayApp.bomLines().join("\n"), note: document.getElementById("bt-note").textContent, cap: document.getElementById("bt-planCap").textContent }; });
  const setv = (id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); if (e.type === "checkbox") { e.checked = v; e.dispatchEvent(new Event("change", { bubbles: true })); } else { e.value = v; e.dispatchEvent(new Event(e.tagName === "SELECT" ? "change" : "input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); } }, [id, v]);
  const dis = id => page.evaluate(id => document.getElementById(id).disabled, id);
  const apply = o => page.evaluate(o => BatteryTrayApp.applyState(o), o);
  const dl = async fn => { const [d] = await Promise.all([page.waitForEvent("download"), fn()]); return { name: d.suggestedFilename(), bytes: await dlBytes(d) }; };

  console.log("1. Every tray that doesn't use the new settings keeps its T-tag and file names (against v0.25.1)");
  const cases = [null, { quick: 0 }, { quick: 1 }, { quick: 2 }, { quick: 3 },
    { o: { battLength: 72, battWidth: 35, battHeight: 52, strapStyle: "lid", wallHeight: 30, holeDia: 4, holeCount: 3, holeAxis: "y", riser: 6, chamferOn: false, bottomStrapOn: true, bottomStrapX: true } },
    { o: { battLength: 120, battWidth: 60, battHeight: 30, strapStyle: "ziptie", strapSlotPosition: "front-rear", wallHeight: 0, saddleOn: true, dividerGap: 5, nozzle: 0.6 } }];
  const run = async url => { const out = [];
    await open(url); await toTab();
    for (const c of cases) {
      await page.evaluate(() => BatteryTrayApp.reset()); await settle();
      if (c && c.quick != null) { await page.evaluate(i => { const s = document.getElementById("bt-quickBuild"); s.value = String(i); s.dispatchEvent(new Event("change", { bubbles: true })); }, c.quick); await settle(); }
      if (c && c.o) { await apply(c.o); await settle(); }
      const s = await bt(); out.push(s.ttag + " " + s.files.join(",")); }
    return out; };
  const A = await run(OLD), B = await run(DIST);
  cases.forEach((c, i) => ok(A[i] === B[i], `${c ? JSON.stringify(c).slice(0, 60) : "fresh tray"}: ${A[i]} / ${B[i]}`));

  console.log("2. Floor mount holes off");
  await open(DIST); await toTab();
  let s = await bt(); const tag0 = s.ttag;
  ok(s.S.floorHolesOn === true && s.holes === 4 && !(await dis("bt-railSpacing")), "fresh: floor holes on, 4 holes");
  await setv("bt-floorHolesOn", false); await settle(); s = await bt();
  ok(s.holes === 0 && s.ttag !== tag0, `off: no holes, a new T-tag (${s.ttag})`);
  ok(await dis("bt-railSpacing") && await dis("bt-holeCount") && await dis("bt-holeOffX") && await dis("bt-riser"), "off: the floor-hole settings and Riser are greyed out");
  ok(s.S.railSpacing === 56 && s.S.holeCount === 4, "off: the hole settings are kept");
  ok(/no floor holes/.test(s.note) && /no floor holes/.test(s.cap) && /No floor mount holes/.test(s.bom), "the Ready line, plan and BOM say so");
  ok(s.checks.some(c => /^info:Nothing fixes the tray/.test(c)), "info: nothing fixes the tray");
  const stl = await dl(() => page.click("#bt-dl")); ok(Math.abs(stlZmin(stl.bytes)) < 1e-4, "the floor sits on the bed (STL z min 0)");
  await setv("bt-bottomStrapOn", true); await setv("bt-bottomStrapX", true); await settle(); s = await bt();
  ok(!s.checks.some(c => /Nothing fixes/.test(c)), "bottom strap slots on: no 'nothing fixes' note");
  await page.evaluate(() => BatteryTrayApp.reset()); await settle(); s = await bt();
  ok(s.ttag === tag0 && s.holes === 4, "Reset: the floor holes and the tag come back");

  console.log("3. Wall mount holes");
  ok(await page.evaluate(() => !!document.querySelector('#bt-pbody fieldset[data-fs="wallholes"].adv')), "a Wall mount holes section (Advanced)");
  ok(await dis("bt-wallHoleCountX") && await dis("bt-wallHoleDia") && !(await dis("bt-wallHolesX")), "off: the group's settings are greyed out, the switch isn't");
  await setv("bt-wallHolesX", "both"); await settle(); s = await bt();
  ok(s.wall === 4 && s.ttag !== tag0 && !s.bad, `X walls both, 2 per wall: 4 wall holes (${s.ttag})`);
  ok(/4 floor \+ 4 wall holes/.test(s.cap) && /4 × M3: through the X walls \(Ø3\.2, 40 C-C, 9 above the floor\)/.test(s.bom), "plan caption and BOM");
  ok(s.checks.some(c => /^info:Wall screw heads sit inside the pocket/.test(c)), "info: screw heads inside the pocket");
  ok(!s.checks.some(c => /^bad:/.test(c)), "the default X wall holes build clean: " + s.checks.filter(c => /^bad/.test(c)).join(" | "));
  const tagX = s.ttag;
  await setv("bt-wallHoleDia", 4); await settle(); s = await bt(); ok(s.ttag !== tagX, "the wall Ø is in the tag while holes are on");
  await setv("bt-wallHolesX", "off"); await settle(); s = await bt(); ok(s.ttag === tag0 && s.wall === 0, "off again: the fresh tag (hidden wall settings don't count)");
  await setv("bt-wallHolesX", "y1"); await setv("bt-wallHoleCountX", 1); await settle(); s = await bt();
  ok(s.wall === 1 && await dis("bt-wallHoleSpacingX") && /far X wall/.test(s.bom), "one wall, one hole: spacing greyed, the BOM names the wall");
  const dims = await page.evaluate(() => (Dims.lists.batteryTray || []).map(d => d.name));
  ok(dims.some(n => /X wall hole height/.test(n)), "Dimensions: the wall hole height (" + dims.join(", ") + ")");
  await setv("bt-wallHoleCountX", 2); await settle();
  ok((await page.evaluate(() => (Dims.lists.batteryTray || []).map(d => d.name))).some(n => /X wall holes C-C/.test(n)), "Dimensions: the wall holes' C-C");
  // placement checks
  await setv("bt-wallHoleHeightX", 2); await settle(); s = await bt();
  const i1 = s.checks.findIndex(c => /^bad:Long walls: a hole (is only .* above|runs into) the floor\. Raise X hole height\./.test(c)); ok(i1 >= 0 && s.keys[i1] === "wallHoleHeightX", "too low: bad, names X hole height and goes to it");
  await setv("bt-wallHoleHeightX", 9); await setv("bt-wallHoleSpacingX", 140); await settle(); s = await bt();
  ok(s.checks.some(c => /^bad:Long walls: a hole runs into the corner/.test(c)), "too wide: runs into the corner");
  await setv("bt-wallHoleSpacingX", 4); await settle(); s = await bt();
  ok(s.checks.some(c => /^bad:Long walls: two holes (are only|overlap)/.test(c)), "too close: two holes");
  await setv("bt-wallHoleSpacingX", 100); await setv("bt-strapSlotPosition", "front-rear"); await settle(); s = await bt();
  ok(s.checks.some(c => /^bad:Long walls: a hole (is only .* from|overlaps) a strap slot/.test(c)), "slots in the same walls at the same height: bad");
  await page.evaluate(() => BatteryTrayApp.reset()); await settle();
  await apply(Object.assign(await page.evaluate(() => BatteryTrayApp.getState()), { saddleOn: true, wallHolesY: "both", wallHoleCountY: 1, wallHoleHeightY: 14, strapSlotPosition: "front-rear" })); await settle(); s = await bt();
  ok(s.checks.some(c => /^bad:End walls: a hole (is only .* from|runs into) the saddle divider/.test(c)), "Y wall hole on the saddle divider: bad");
  await apply(Object.assign(await page.evaluate(() => BatteryTrayApp.getState()), { saddleOn: false, strapStyle: "lid", wallHeight: 20, wallHoleHeightY: 16 })); await settle(); s = await bt();
  ok(s.checks.some(c => /^warn:End walls: a hole sits behind the lid's skirt/.test(c)), "behind the lid's skirt: warn");
  await setv("bt-wallHeight", 0); await settle(); s = await bt();
  ok(s.wall === 0 && await dis("bt-wallHolesY") && s.S.wallHolesY === "both", "Wall height 0: no wall holes, greyed, the setting kept");

  console.log("4. Saved, links, Undo, bad values");
  await page.evaluate(() => BatteryTrayApp.reset()); await settle();
  await setv("bt-wallHolesY", "x0"); await setv("bt-wallHoleHeightY", 14); await setv("bt-floorHolesOn", false); await settle(); s = await bt();
  const j = await dl(() => require("./helpers.js").tap(page, "#bt-exportJson")), jo = JSON.parse(j.bytes.toString());
  ok(jo.design.wallHolesY === "x0" && jo.design.floorHolesOn === false && jo.batteryTrayTag === s.ttag, "the design file keeps the new settings");
  await page.evaluate(() => BatteryTrayApp.reset()); await settle();
  await page.evaluate(t => Shell.importText(t, "batterytray.json", document.getElementById("bt-ioMsg")), j.bytes.toString()); await settle();
  const s2 = await bt(); ok(s2.ttag === s.ttag && s2.wall === 2 && s2.holes === 0, "Import JSON: the same tray back");
  const hash = await page.evaluate(() => Shell._test.linkHash ? Shell._test.linkHash() : location.hash);
  await open(DIST + (hash.startsWith("#") ? hash : "#" + hash)); await settle();
  const s3 = await bt(); ok(s3.ttag === s.ttag && s3.S.wallHolesY === "x0", "the link keeps them");
  await toTab(); await setv("bt-wallHolesX", "both"); await settle(); const tagU = (await bt()).ttag;
  await page.evaluate(() => document.getElementById("bt-resetBtn").click()); await settle();
  const undo = await page.evaluate(() => { const a = document.querySelector("#bt-ioMsg .undoImport"); if (!a) return false; a.click(); return true; }); await settle(); s = await bt();
  ok(undo && s.ttag === tagU && s.S.wallHolesX === "both" && s.S.wallHolesY === "x0", "Reset, then Undo: the wall holes come back");
  await apply({ battLength: 139, battWidth: 47, wallHolesX: "sideways", wallHolesY: 7 }); await settle(); s = await bt();
  ok(s.S.wallHolesX === "off" && s.S.wallHolesY === "off" && s.wall === 0, "unknown wall-hole values fall back to off");

  console.log("5. Slot position words match what's built");
  const opts = await page.evaluate(() => [...document.querySelectorAll("#bt-strapSlotPosition option")].map(o => o.value + "=" + o.textContent).join("|"));
  ok(opts === "sides=End walls (Y)|front-rear=Long walls (X)", "options: " + opts);
  await page.evaluate(() => BatteryTrayApp.reset()); await settle(); s = await bt();
  ok(/each side \(the end walls \(Y\)\)/.test(s.bom), "BOM: sides = the end walls (Y)");
  ok(await page.evaluate(() => { const C = BatteryTrayApp.current(); return C.built.lrSlots.length === 2 && C.built.frSlots.length === 0; }), "and 'sides' does cut the Y (end) walls");

  ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  console.log(`\n${passes} passed, ${fails} failed`);
  await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
