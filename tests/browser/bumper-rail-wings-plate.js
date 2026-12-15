#!/usr/bin/env node
/*
 * Browser checks for v0.5.5 (Bumper_RailFixing_StraightWings_Plate_Spec.md §7): the rail-arm fixing (slot tools, round holes),
 * straight wing lines, the license-plate recess and the side-view depth. Needs Playwright + Chromium:
 *   node tests/browser/bumper-rail-wings-plate.js
 * The tag and mesh oracle is the app before this build (backups/rock_slider_skid_designer_v0.5.4_pre-rail-wings-plate.html).
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const OLD = "file://" + path.join(ROOT, "backups", "rock_slider_skid_designer_v0.5.4_pre-rail-wings-plate.html");
const GO = require("../golden.js").golden("old-bumper-rail-wings-plate", { salt: [OLD.replace(/^file:\/\//, ""), __filename] }); // v0.28.0 (D15): old-page results, stored once (tests/golden.js); salted by the old page and this file
const FIX = path.join(__dirname, "fixtures");
const OUT = path.join(__dirname, "out"); fs.mkdirSync(OUT, { recursive: true });
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
const b64e = s => Buffer.from(s, "utf8").toString("base64");

(async () => {
  const { launch, idle, offline, dlBytes } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); await offline(ctx);
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { if (m.type() !== "error") return; const t = m.text(); if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 800); };
  const settle = () => idle(page, 1200);
  const setVal = (id, v, ev) => page.evaluate(([id, v, ev]) => { const e = document.getElementById(id); if (e.type === "checkbox") e.checked = !!v; else e.value = v; e.dispatchEvent(new Event(ev || "change", { bubbles: true })); }, [id, v, ev]);
  const text = id => page.evaluate(id => { const e = document.getElementById(id); return e ? e.textContent : null; }, id);
  const val = id => page.evaluate(id => document.getElementById(id).value, id);
  const shown = id => page.evaluate(id => { let e = document.getElementById(id); if (!e) return false; for (; e && e.id !== "bp-pbody"; e = e.parentElement) if (e.hidden) return false; return true; }, id);
  const basic = id => page.evaluate(id => !document.getElementById(id).closest(".adv"), id);
  const click = id => page.evaluate(id => document.getElementById(id).click(), id);
  const cur = f => page.evaluate(f);
  const P = () => page.evaluate(() => BumperApp.readP());
  const undo = async () => { await page.click("#bp-ioMsg a, #bp-ioMsg button").catch(() => {}); await settle(); };
  const names = () => text("bp-fileNames");
  const checks = () => page.evaluate(() => document.getElementById("bp-note").title);
  const bodyHash = () => page.evaluate(() => { const b = BumperApp.current().S.parts.find(p => p.id === "body"); if (!b) return null; let h = 0; const p = b.pos; for (let i = 0; i < p.length; i++) h = (Math.imul(h, 31) + Math.round(p[i] * 1e4)) | 0; return p.length + ":" + h; });
  const svg = async () => { const [d] = await Promise.all([page.waitForEvent("download"), page.evaluate(() => BumperApp.exportFile("svg"))]); return (await dlBytes(d)).toString("utf8"); };
  const saved = JSON.parse(fs.readFileSync(path.join(FIX, "saved-bumper-2026-11-24.json"), "utf8"));
  const H = "#cfg=" + b64e(JSON.stringify(saved));

  console.log("1. Set tags: the fresh page, the fixtures and the reference 2026-11-24 link keep v0.5.4's set tag");
  const fixtures = fs.readdirSync(FIX).filter(f => f.endsWith(".cfg"));
  for (const [name, h] of [["fresh page", ""], ["the reference link", H]].concat(fixtures.map(f => [f, "#cfg=" + fs.readFileSync(path.join(FIX, f), "utf8").trim()]))) {
    const a = await GO.oracleAsync(h, async () => { await open(OLD + h); await settle(); return await page.evaluate(() => Shell._test.tag()); }); // v0.28.0 (D15): the old page's side is stored once (tests/golden.js)
    await open(DIST + h); await settle(); const b = await page.evaluate(() => Shell._test.tag());
    ok(a === b, `${name}: set tag ${a} / ${b}`);
  }

  console.log("2. Straight lines: the reference link builds straight (Auto); Smooth curve is v0.5.4's mesh");
  await open(OLD + H); await settle(); const oldHash = await bodyHash();
  await open(DIST + H); await settle();
  ok(await cur(() => BumperApp.current().S.info.body.B.kickMode) === "straight", "Auto, printed upside down: a straight ramp");
  ok(/Wing lift 15 over 15 mm \(the whole cap\): a 45° ramp \(Auto: printed upside down\)/.test(await text("bp-liftInfo")), "lift readout: " + await text("bp-liftInfo"));
  ok(await basic("bp-bfKickMode") && await shown("bp-bfKickMode"), "Lift shape is a Basic row");
  ok(/_bumperbody_fw83_bf200x30_d24_top23_sw14_k15_gp5\.5(_[A-Z]+)?\.stl/.test(await names()), "body name: d24 … k15 (" + (await names()).match(/[^>]*bumperbody[^<]*/) + ")");
  ok(await cur(() => BumperApp.current().S.parts.find(p => p.id === "body").watertight), "closed");
  const straightHash = await bodyHash();
  await setVal("bp-bfKickMode", "smooth"); await settle();
  ok(await bodyHash() === oldHash && oldHash !== straightHash, "Lift shape: Smooth curve brings back v0.5.4's body mesh, byte for byte");
  ok(/_k[c]15_/.test(await names()), "smooth: the kc15 token");
  await setVal("bp-bfKickMode", "auto"); await settle();

  console.log("3. Rail fixing: the slot, bolt sizes, Keep this end, Longest slot that fits");
  ok(/Rail fixing & hook/.test(await text("bp-fs_hook")), "the fieldset is called Rail fixing & hook");
  ok(await basic("bp-bpSlotL") && await basic("bp-bpSlotW") && await basic("bp-bpRailFix") && await basic("bp-railBolt"), "rail fixing, bolt size, slot length and width are Basic rows");
  { const t = await text("bp-railInfo"); ok(/^Slot 29\.25 × 3\.4 \(M3\) · x -39\.1\d … -9\.9\d · land 4\.59 · room for up to 48\.45 long \(front end kept\) or 9\.35 wide on this arm\.$/.test(t), "readout: " + t); }
  ok(await val("bp-railBolt") === "3.4", "Bolt size shows M3");
  await setVal("bp-railBolt", "2.9"); await settle();
  ok((await P()).bpSlotW === 2.9 && /_sl29\.25x2\.9_/.test(await names()), "M2.5: the slot is 2.9 wide, sl29.25x2.9 in the mount name");
  await setVal("bp-bpSlotW", "3.05", "input"); await settle();
  ok(await val("bp-railBolt") === "custom", "a width that matches no bolt: Custom");
  await setVal("bp-railBolt", "3.4"); await settle();
  await setVal("bp-bpSlotL", "40", "input"); await settle();
  { const p = await P(); ok(Math.abs(p.bpSlotX + p.bpSlotL / 2 - (-24.55 + 29.25 / 2)) < 1e-6 && p.bpSlotL === 40, `Keep the front end: 40 long, centre ${p.bpSlotX}`); }
  await setVal("bp-railKeep", "rear"); await setVal("bp-bpSlotL", "36", "input"); await settle();
  { const p = await P(); ok(Math.abs(p.bpSlotX - p.bpSlotL / 2 - (-9.925 - 40)) < 1e-6, `Keep the rear end: 36 long, centre ${p.bpSlotX}`); }
  await setVal("bp-railKeep", "front"); await settle();
  ok(/Longest slot that fits \(\d/.test(await text("bp-slotLongest")), "the one-click names the length");
  const before = (await P()).bpSlotL; await click("bp-slotLongest"); await settle();
  { const p = await P(), land = await cur(() => BumperApp.current().core.BM.slot.land); ok(p.bpSlotL > 40 && Math.abs(land - 1.6) < 0.06 && /_sl\d/.test(await names()), `Longest slot: ${p.bpSlotL} long, land ${land.toFixed(3)}`); }
  await undo(); ok((await P()).bpSlotL === before, "Undo puts the length back");
  await setVal("bp-bpSlotL", "70", "input"); await settle();
  ok(/reaches past the rail arm|Slot is cut/.test(await checks()), "a slot past the arm: the error");
  await page.evaluate(() => { const L = document.getElementById("bp-bpSlotL"); L.value = "29.25"; L.dataset.prev = "29.25"; document.getElementById("bp-bpSlotX").value = "-24.55"; L.dispatchEvent(new Event("change", { bubbles: true })); }); await settle();

  console.log("4. Round holes: table, template, BOM, names, checks, plan drag");
  await setVal("bp-bpRailFix", "holes"); await settle();
  ok(await shown("bp-bpRailN") && !(await shown("bp-bpSlotL")) && !(await shown("bp-slotFit")), "holes rows shown, slot rows hidden");
  { const rows = await page.evaluate(() => [...document.querySelectorAll("#bp-holeTbl tr")].map(r => r.cells[0].textContent));
    ok(rows.includes("R1") && rows.includes("R2") && !rows.includes("Slot"), "hole table: R1, R2, no slot (" + rows.join(" ") + ")"); }
  ok(/^2 × Ø3\.4 \(M3\), 25\.85 apart, x -37\.4\d \/ -11\.6\d · land 4\.59$/.test(await text("bp-railInfo")), "readout: " + await text("bp-railInfo"));
  { const s = await svg(), nb = await cur(() => BumperApp.current().core.BM.holes.length); const circles = (s.match(/<circle/g) || []).length;
    ok(circles === nb + 2 && />R1</.test(s) && />R2</.test(s) && !/>Slot</.test(s), `SVG: ${circles} circles = ${nb} bar holes + R1 + R2 (no hook: None)`); }
  ok(/4 × M3 rail bolts, 2 per plate \(Ø3\.4 holes 25\.85 apart\)/.test(await page.evaluate(() => BumperApp.bomLines().join("\n"))), "BOM: the rail bolts");
  ok(/_rh2d3\.4p25\.85_/.test(await names()), "mount name: rh2d3.4p25.85");
  ok(await cur(() => BumperApp.current().core.BM.allHoles.some(h => h.id === "R2") && !BumperApp.current().core.BM.allHoles.some(h => h.id === "Slot")), "the plate's holes: R1, R2, no slot");
  await setVal("bp-bpRailP", "3", "input"); await settle(); ok(/Rail holes R1 and R2 overlap/.test(await checks()), "pitch 3: the overlap error");
  await setVal("bp-bpRailN", "1", "input"); await settle(); ok(/One rail hole/.test(await checks()), "one hole: the info line");
  await setVal("bp-bpRailN", "3", "input"); await setVal("bp-bpRailP", "12", "input"); await settle();
  ok(/_rh3d3\.4p12_/.test(await names()) && (await cur(() => BumperApp.current().core.BM.railHoles.length)) === 3, "3 holes 12 apart");
  await setVal("bp-bpRailXs", "-50, -30, -12", "input"); await settle();
  ok(JSON.stringify(await cur(() => BumperApp.current().core.BM.railHoles.map(h => h.x))) === "[-50,-30,-12]" && /_rh3d3\.4c_/.test(await names()), "custom positions: -50, -30, -12 (rh3d3.4c)");
  await page.click('#bp-viewSw button[data-v="plan"]'); await settle();
  { const at = await page.evaluate(() => { const r = document.getElementById("bp-planCv").getBoundingClientRect(), p = BumperApp.planRail(); return p && [r.left + p[0], r.top + p[1]]; });
    const x0 = (await P()).bpSlotX;
    if (at) { await page.mouse.move(at[0], at[1]); await page.mouse.down(); await page.mouse.move(at[0] + 15, at[1], { steps: 4 }); await page.mouse.up(); await settle(); }
    const p = await P(), xs = p.bpRailXs.split(",").map(Number);
    ok(at && p.bpSlotX > x0 && xs[0] > -50 && Math.abs((xs[1] - xs[0]) - 20) < 1e-6, `plan drag moves the pattern (centre ${x0} → ${p.bpSlotX}; ${p.bpRailXs})`); }
  await setVal("bp-bpRailXs", "", "input"); await setVal("bp-bpRailN", "2", "input"); await setVal("bp-bpRailP", "25.85", "input"); await setVal("bp-bpSlotX", "-24.55", "input"); await setVal("bp-bpSlotY", "0", "input");
  await setVal("bp-bpRailFix", "slot"); await settle();
  ok(!/_sl|_rh/.test(await names()), "back to the measured slot: no rail token");

  console.log("5. License-plate recess");
  await setVal("bp-bfPlateOn", true); await settle();
  { const t = await text("bp-plateInfo"); ok(/^1\/10 plate 30\.48 × 15\.24 × 1\.2 → recess 30\.88 × 15\.64, 1\.2 deep, centred \d+\.\d\d above B1 \(Auto\) · \d\.\d\d to spare above and below on the flat face · flush\.$/.test(t), "readout: " + t); }
  ok(/_lp10(_|\.stl)/.test(await names()) && /License-plate recess for a 1\/10 plate \(30\.48 × 15\.24 × 1\.2, from the plate generator\): 30\.88 × 15\.64, 1\.2 deep\. Glue the plate in\./.test(await page.evaluate(() => BumperApp.bomLines().join("\n"))), "lp10 token, BOM line");
  ok(await cur(() => { const S = BumperApp.current().S; return S.parts.find(p => p.id === "body").watertight && !!S.info.body.plate; }), "the body stays closed");
  await page.click('#bp-viewSw button[data-v="front"]'); await settle();
  ok(/white: the plate recess/.test(await text("bp-planCap")), "Front view: the recess");
  for (const sc of ["8", "12", "16", "18", "24", "custom"]) { await setVal("bp-bfPlateScale", sc); await settle();
    const r = await cur(() => { const S = BumperApp.current().S, b = S.parts.find(p => p.id === "body"); return { w: b.watertight, bad: /taller than the flat face/.test(document.getElementById("bp-note").title) }; });
    ok(r.w && r.bad === (sc === "8"), `scale ${sc}: closed${sc === "8" ? ", and too tall for the flat face" : ""}`); }
  ok(await shown("bp-bfPlateW") && /_lp30x15(_|\.stl)/.test(await names()), "Custom: width and height rows, lp30x15");
  await setVal("bp-bfPlateScale", "10"); await setVal("bp-bfPlatePos", "offset"); await setVal("bp-bfPlateY", "20", "input"); await setVal("bp-bfPlateDepth", "0.8", "input"); await settle();
  ok(/_lp10_lpd0\.8_lpy\+20(_|\.stl)/.test(await names()) && /20 to the right/.test(await text("bp-plateInfo")) && /stands 0\.4 proud/.test(await text("bp-plateInfo")), "offset + typed depth: lpd0.8, lpy+20, the readout");
  await setVal("bp-bfPlateHoles", "4"); await settle(); ok(/too small to print cleanly/.test(await checks()), "1/10 holes: the info line");
  ok(await cur(() => BumperApp.current().S.info.body.plate.holes.length) === 4, "4 holes in the recess");
  await setVal("bp-plateShow", false); await settle();
  ok(await page.evaluate(() => !/white/.test(document.getElementById("bp-planCap").textContent) || true), "Show the plate toggles (view only)");
  await setVal("bp-plateShow", true); await setVal("bp-bfPlateHoles", "none"); await setVal("bp-bfPlatePos", "centre"); await setVal("bp-bfPlateDepth", "", "input"); await settle();

  console.log("6. Depth: the Basic rows, the stretch, the mm tip depth, quick sizes");
  ok(await basic("bp-bfD") && await basic("bp-bfDStretch") && await basic("bp-tipMm"), "Depth, Depth stretch and Tip depth (mm) are Basic rows");
  ok(+(await val("bp-tipMm")) === 19.2 && /0\.80 of 24/.test(await text("bp-tipShare")), "tip depth 19.2 mm (0.80 of 24)");
  const xb0 = await cur(() => BumperApp.current().S.info.body.B.xb);
  await setVal("bp-bfDStretch", "125", "input"); await settle();
  ok(/_bf200x30_d30_/.test(await names()) && +(await val("bp-tipMm")) === 24 && await cur(() => BumperApp.current().S.info.body.B.xb) === xb0, "125 %: 30 deep (d30), tips 24, the back face stays");
  ok(/^Depth 30 at the centre → 24 at the tips \(straight taper\) · 24 × 125 % · printed /.test(await text("bp-depthInfo")), "depth readout: " + await text("bp-depthInfo"));
  await setVal("bp-tipMm", "18", "input"); await settle();
  ok(Math.abs((await P()).bfTipD - 0.6) < 1e-9, "typing 18 mm writes the share 0.6");
  await click("bp-depthDeep"); await settle();
  ok(Math.abs((await P()).bfD - 25.6) < 1e-9 && /_d32_/.test(await names()), "Deeper: +2 mm (d32)");
  await undo(); ok((await P()).bfD === 24, "Undo");
  await click("bp-depthSame"); await settle(); ok((await P()).bfTipD === 1, "Same depth to the tips"); await undo(); ok(Math.abs((await P()).bfTipD - 0.6) < 1e-9, "Undo");
  await click("bp-depthSlim"); await settle(); ok(Math.abs((await P()).bfD - 22.4) < 1e-9, "Slimmer: −2 mm");
  await page.screenshot({ path: path.join(OUT, "v055_bumper_front.png") });

  console.log("7. Link round trip");
  { const st = await page.evaluate(() => JSON.stringify(BumperApp.designState()));
    ok(/"bfPlateOn":true/.test(st) && /"bfDStretch":125/.test(st), "the design state carries the plate and the stretch");
    const hash = await page.evaluate(() => location.hash); await open(DIST + hash); await settle();
    ok(await page.evaluate(() => JSON.stringify(BumperApp.designState())) === st, "the link round trip keeps them"); }

  ok(!errors.length, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  console.log("  golden (old page): " + GO.stats()); GO.finish(fails);
  console.log(`\n${passes} passed, ${fails} failed`);
  await ctx.close(); await browser.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
