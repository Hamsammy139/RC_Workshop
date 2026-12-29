#!/usr/bin/env node
/*
 * Browser checks for v0.42.0 (Bumper_Mount_Angle_Spec.md), on the real page:
 *  1. Nothing asked for: no keys in the design state or the file, the same names and tag whatever way is picked.
 *  2. The settings: the slope helper, the result line, what is greyed, the names, the parts list, the JSON, SVG and DXF.
 *  3. On the truck: the rail bolts stay put for every way; the rear's departure angle uses the real position.
 *  4. By hand: starts from the way in use, single points (typed, dragged), and puts back what it changed.
 *  5. Fine adjust; the stepped front holes; quick builds, Back to measured, Copy from the front, a file onto the other end.
 *  6. Saved designs and links bring every setting back. No page errors.
 * Needs Playwright + Chromium:  node tests/browser/bumper-angle.js [folder for screenshots]
 */
"use strict";
const path = require("path"), DIST = "file://" + path.join(__dirname, "..", "..", "dist", "rock_slider_skid_designer.html"), SHOTS = process.argv[2];
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } }, near = (a, b, t) => Math.abs(a - b) <= (t || 1e-6);
(async () => {
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch(), ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } }); await offline(ctx, { oldWbFresh: false, oldRailsFresh: false, theme: null });
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() !== "error" || /fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const ev = (f, a) => page.evaluate(f, a), settle = () => idle(page, 1200);
  const setCtl = async (id, v) => { await ev(([id, v]) => { const e = document.getElementById(id); if (e.type === "checkbox") e.checked = v; else e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, [id, v]); await settle(); };
  const val = id => ev(id => document.getElementById(id).value, id), text = id => ev(id => document.getElementById(id).textContent, id), click = async id => { await ev(id => document.getElementById(id).click(), id); await settle(); };
  const tab = async t => { await ev(t => Shell._test.setTab(t), t); await settle(); };
  const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + ".png") }); };
  const names = rear => ev(rear => (rear ? RearBumperApp : BumperApp).files(true).map(f => f.name), rear), state = rear => ev(rear => (rear ? RearBumperApp : BumperApp).designState(), rear);
  const line = () => text("bp-angleInfo");
  // the rail bolts' middle on the truck, [x, z]: the plate's own point, turned by the aim, placed
  const bolt = rear => ev(rear => { const C = (rear ? RearBumperApp : BumperApp).current(), p = C.pl.place, x = C.fix[0]; return [p.x + (Math.abs(p.rz) > 1 ? -1 : 1) * x, p.z + C.fix[1]]; }, rear);
  await page.goto(DIST, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await settle();
  await ev(() => TabKit.setMode("advanced")); await tab("rearBumper"); await tab("bumper");

  console.log("1. Nothing asked for");
  const n0 = await names(), s0 = await state(), KEYS = await ev(() => BumperApp.core.BA_KEYS), has = o => KEYS.filter(k => k in o);
  ok(!has(s0).length && !has(await ev(() => BumperApp.getState())).length, "no angle keys saved");
  for (const w of ["arm", "bores", "tab"]) { await setCtl("bp-bpTiltBy", w); ok(JSON.stringify(await names()) === JSON.stringify(n0) && JSON.stringify(await state()) === JSON.stringify(s0), w + ": the same names and state on a level rail"); }
  ok(await ev(() => document.getElementById("bp-bpTiltBy").disabled) && /Level rail/.test(await line()), "Correct it with is greyed");

  console.log("2. The settings");
  await click("bp-dipShow"); await setCtl("bp-dipL", "20"); await setCtl("bp-dipD", "3");
  ok(/8\.5°/.test(await text("bp-dipUse")), "20 apart, 3 lower: 8.5°"); await click("bp-dipUse"); ok(await val("bp-bpRailDip") === "8.5", "the slope is filled in");
  await setCtl("bp-bpRailDip", "8"); ok(await line() === "Taller tab, 13.8 tall, corrects 8°. The bumper sits level at its normal height. Reprint the two mount plates only." || /^Taller tab, 13\.8 tall, corrects 8°\. The bumper sits level, at its normal height\. Reprint the two mount plates only\.$/.test(await line()), "the line: " + await line());
  let n = await names(); ok(/_ta8_x2\.stl$/.test(n[0]) && n.slice(1).join() === n0.slice(1).map((v, i) => n[i + 1].slice(0, 7) + v.slice(7)).join(), "ta8 on the plates only: " + n[0]);
  await setCtl("bp-bpLift", "5"); n = await names(); ok(/_ta8u5_x2/.test(n[0]), "ta8u5"); ok(/raises 5\. The bumper sits level, 5 higher/.test(await line()), await line());
  const j = JSON.parse(await ev(() => BumperApp.bumperJSON())); ok(near(j.mountAngle.correctedDeg, 8) && j.mountAngle.railPoints.length === 2 && j.design.bpRailDip === 8 && j.design.bpLift === 5, "bumper.json carries the angle and the settings");
  const bom = (await ev(() => BumperApp.bomLines())).join("\n"); ok(/Mount angle: the rails slope 8° down toward the bumper\. Taller tab/.test(bom) && /slot front end -6\.\d+, slot rear end -3\.\d+/.test(bom), "the parts list");
  ok(await ev(() => { const L = describeTokens(parseExportName(BumperApp.files(true)[0].name)); return JSON.stringify(L).includes("taller tab, 8°, raised 5 mm") && !JSON.stringify(L).includes('"Token"'); }), "the file name reads back");
  await setCtl("bp-bpLift", "0"); await ev(() => { document.querySelectorAll("#bp-pbody fieldset").forEach(f => f.classList.toggle("collapsed", f.dataset.fs !== "mount")); document.getElementById("bp-angleInfo").scrollIntoView({ block: "center" }); }); await shot("tab");
  ok(!/×0mm/.test(await text("bp-tOverall")), "the overall size");

  console.log("3. On the truck");
  await setCtl("bp-quick", "plate"); await click("bp-quickGo"); await setCtl("bp-bpRailDip", "0"); const b0 = await bolt(); await setCtl("bp-bpRailDip", "10");
  for (const [w, aim] of [["tab", 0], ["tab", 5], ["arm", 0], ["arm", -10], ["bores", 0]]) { await setCtl("bp-bpTiltBy", w); await setCtl("bp-bpAim", String(aim)); const b = await bolt(); ok(near(b[0], b0[0], 1e-6) && near(b[1], b0[1], 1e-6), `${w}, aim ${aim}: the rail bolts stay where they are`);
    if (w === "bores") { n = await names(); ok(!/_(aa|ta|ba)/.test(n[0]), "bores: the plate keeps its name"); ok(/Reprint the bumper only/.test(await line()), await line()); } }
  await setCtl("bp-bpTiltBy", "arm"); await setCtl("bp-bpAim", "-10");
  ok(/Nothing corrected: .*points down 10°/.test(await line()), "aim -10 on a 10° rail is today's plate: " + await line());
  await ev(() => document.querySelector('#bp-viewSw [data-v="side"]').click()); await settle(); await shot("side-today"); await setCtl("bp-bpAim", "0"); await setCtl("bp-bpTiltBy", "tab"); await shot("side-tab");
  ok(await ev(() => { const p = BumperApp.truckPos(); return p.length > 0 && p.every(isFinite); }), "the assembly copy");
  await ev(() => document.querySelector('#bp-viewSw [data-v="plan"]').click()); await settle();
  await tab("rearBumper"); await setCtl("rb-rbGroundZ", "49"); await setCtl("rb-bpPlace", "auto"); const dep = () => ev(() => RearBumperApp.rear().dep.deg), d0 = await dep();
  await setCtl("rb-bpRailDip", "10"); const d1 = await dep(); await setCtl("rb-bpAim", "-10"); const d2 = await dep(); await setCtl("rb-bpAim", "0"); await setCtl("rb-bpTiltBy", "arm"); const d3 = await dep();
  ok(near(d1, d0, 0.3) && d2 < d1 - 3 && d3 < d1 && d3 > d2, `departure: ${d0.toFixed(1)} level, ${d2.toFixed(1)} uncorrected, ${d3.toFixed(1)} turned arm, ${d1.toFixed(1)} taller tab`); await shot("rear");

  console.log("4. By hand");
  await tab("bumper"); await setCtl("bp-bpRailDip", "10"); const tabName = (await names())[0], pts = () => ev(() => BumperApp.current().A.pts), p0 = await pts();
  await setCtl("bp-bpTiltBy", "hand"); let p1 = await pts(); ok(p1.every((p, i) => near(p[0], p0[i][0], 1e-3) && near(p[1], p0[i][1], 1e-3)) && (await names())[0].slice(7) === tabName.slice(7), "starts from the taller tab");
  ok(await ev(() => document.querySelectorAll("#bp-handYs input[data-y]").length === 2 && document.getElementById("bp-bpAim").closest(".row").hidden), "two heights, front and rear"); await ev(() => document.getElementById("bp-angleInfo").scrollIntoView({ block: "center" })); await shot("hand");
  await setCtl("bp-handY0", "-1.665"); await setCtl("bp-handY1", "1.665"); await setCtl("bp-bpBoreAng", "2");
  ok(/^These points correct 7\.4° and the bores 2°\. On your 10° rail, the bumper points down 0\.6°/.test(await line()), await line()); ok(/_ba2_/.test((await names()).slice(1).join()), "ba2 on the bumper");
  await setCtl("bp-bpBoreAng", "0"); { const at = await ev(() => { const C = BumperApp.current(), f = C.A.pts[0], a = BumperApp.planAt(0), r = document.getElementById("bp-planCv").getBoundingClientRect(), b = BumperApp.planRail(), s = (a[0] - b[0]) / (C.BM.holes[0].x - C.BM.slot.x); document.getElementById("bp-planCv").scrollIntoView(); return { x: a[0] + s * (f[0] - C.BM.holes[0].x), y: a[1] - s * (f[1] - C.BM.holes[0].y), s }; });
    const box = await page.locator("#bp-planCv").boundingBox(); await page.mouse.move(box.x + at.x, box.y + at.y); await page.mouse.down(); await page.mouse.move(box.x + at.x, box.y + at.y + 2 * at.s, { steps: 4 }); await page.mouse.up(); await settle();
    const y = (await val("bp-bpRailYs")).split(",").map(Number); ok(y[0] < -2.9 && y[0] > -4.4 && near(y[1], 1.665), "dragging the front end moves that end only: " + y.join(", ")); }
  await setCtl("bp-bpRailFix", "holes"); ok(await ev(() => document.querySelectorAll("#bp-handYs input[data-y]").length === 2 && /R1/.test(document.getElementById("bp-handYs").textContent)), "round holes: one height each");
  await setCtl("bp-bpTiltBy", "tab"); const x0 = await val("bp-bpSlotX"), xs0 = await val("bp-bpRailXs"); await setCtl("bp-bpTiltBy", "hand"); ok((await val("bp-bpRailXs")) !== "", "holes: their positions are copied too"); await setCtl("bp-bpTiltBy", "tab"); ok((await val("bp-bpRailXs")) === xs0 && (await val("bp-bpSlotX")) === x0 && (await val("bp-bpRailYs")) === "", "and put back when another way is picked");

  console.log("5. Fine adjust, the stepped holes, what keeps the angle");
  await setCtl("bp-bpRailFix", "slot"); await setCtl("bp-quick", "measured"); await click("bp-quickGo"); ok(await ev(() => document.getElementById("bp-bpFine").disabled), "bars: no fine adjust"); await setCtl("bp-bpTiltBy", "bores"); ok(/no bores to turn/.test(await text("bp-note")), "bars: no bores to turn"); await setCtl("bp-bpTiltBy", "tab"); await setCtl("bp-quick", "plate"); await click("bp-quickGo");
  ok(+(await val("bp-bpRailDip")) === 10, "a quick build keeps the slope"); await setCtl("bp-bpFine", true); n = await names();
  ok(/_ta10_fa5_/.test(n[0]) && /washers/.test((await ev(() => BumperApp.bomLines())).join()), "fine adjust: the name and the washers"); await shot("fine"); await setCtl("bp-bpFine", false);
  await setCtl("bp-bpRails", "fwd"); /* v0.64.0: picks the holes too */ let C = await ev(() => { const C = BumperApp.current(); return { h: C.core.BM.railHoles.map(h => [h.x, h.y, h.land]), now: C.A.now, bad: C.list.filter(c => c.lvl !== "info").map(c => c.msg) }; });
  ok(C.h.length === 4 && near(C.h[0][1], 2.5) && near(C.h[3][1], -1.8) && C.h.every(h => h[2] > 3) && near(C.now, 0, 0.1) && !C.bad.length && await val("bp-railHoles") === "4step", "four stepped holes, the bumper level " + C.bad.join()); await shot("stepped");
  await setCtl("bp-quick", "plate"); await click("bp-quickGo"); ok(await val("bp-railHoles") === "4step", "a quick build keeps the frame's holes");
  { const b = await bolt(), s = await ev(() => { const b = SkidApp.current().M.bolts; return [b.reduce((a, h) => a + h.x, 0) / b.length, b.reduce((a, h) => a + h.z, 0) / b.length]; }); ok(near(Math.abs(b[0] - s[0]), 162.3, 0.05) && near(b[1] - s[1], 32.6, 0.05), "their middle on the forward skid rails: " + b.map(v => v.toFixed(2))); }
  { const rk = await ev(() => ({ k: RearBumperApp.ownKeys(BumperApp.readP()), a: BumperApp.readP().bpRailXs })); ok(rk.k.includes("bpRailXs") && rk.k.includes("bpRailDip"), "set by hand: a copy leaves the other end's rail points alone"); }
  await setCtl("bp-bpRails", "std73"); ok(+(await val("bp-bpRailDip")) === 0 && await val("bp-bpTiltBy") === "tab" && await val("bp-railHoles") === "2x8", "another pattern leaves them behind: " + [await val("bp-bpRailDip"), await val("bp-bpTiltBy"), await val("bp-railHoles")]);
  await ev(() => Shell.undo ? Shell.undo() : [...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Undo" && !b.disabled).click()); await settle(); ok(await val("bp-railHoles") === "4step" && +(await val("bp-bpRailDip")) === 10.9, "Undo brings the stepped holes back"); await setCtl("bp-bpRails", "std73"); await setCtl("bp-quick", "plate"); await click("bp-quickGo"); ok(await val("bp-railHoles") === "2x8", "and keeps the standard ones");
  await setCtl("bp-bpRailFix", "slot"); await setCtl("bp-bpRailDip", "6"); const rs = await state(true); await tab("rearBumper"); await click("rb-copyFront"); const rs2 = await state(true); ok(rs2.bpRailDip === 10 && rs2.bpTiltBy === rs.bpTiltBy, "Copy from the front keeps the rear's angle");
  await tab("bumper"); await click("bp-bpBack"); ok(+(await val("bp-bpRailDip")) === 0, "Back to the measured mount: a level plate");

  console.log("6. Saved designs");
  for (const o of [{ bpRailDip: "7.5", bpTiltBy: "tab", bpLift: "3", bpAim: "2" }, { bpRailDip: "-6", bpTiltBy: "arm" }, { bpRailDip: "9", bpTiltBy: "hand", bpHand: 1 }]) { await click("bp-resetBtn"); for (const [k, v] of Object.entries(o)) { if (k === "bpHand") await setCtl("bp-handY0", "-3"); else await setCtl("bp-" + k, v); }
    const s = await state(), g = await ev(() => BumperApp.getState()), nm = await names(); for (const q of [s, g]) { await click("bp-resetBtn"); await ev(q => BumperApp.applyState(q), q); await settle(); ok(JSON.stringify(await state()) === JSON.stringify(s) && (await names()).join() === nm.join(), "comes back: " + JSON.stringify(o)); } }
  await click("bp-resetBtn"); ok(!has(await state()).length && JSON.stringify(await names()) === JSON.stringify(n0), "Reset: as at the start");
  ok(!errors.length, "no page errors: " + errors.slice(0, 3).join(" | "));
  await browser.close(); console.log(`${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
