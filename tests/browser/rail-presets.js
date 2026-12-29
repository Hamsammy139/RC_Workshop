#!/usr/bin/env node
/*
 * Browser checks for v0.41.0 (Rail_Measurements_and_Presets_Spec.md):
 *  1. Bumper placement: a fresh page is on the standard rails; the bumpers' rail bolts sit 38 / 185 (front) and 43 / 197 (rear)
 *     from the skid's bolts; the forward skid rails 31 / 170 and 31 / 228; the skid offset moves the reach, not the bumper;
 *     the parts don't change; Reset, Undo and the rear's estimated slot height follow.
 *  2. Older designs (no rail keys) keep their placement, and the design state leaves the keys out.
 *  3. Rail hole patterns: 8.0 apart on the slot's centre line, Typed after typing.
 *  4. Flatbed tab frame 73: 12 mm rail, the tower's top 31 up, every shock hole where the photos put it.
 *  5. Assembly: the height note when the Flatbed and the bumpers' rails disagree. No page errors.
 * Needs Playwright + Chromium:  node tests/browser/rail-presets.js
 */
"use strict";
const path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
const near = (a, b, t) => Math.abs(a - b) <= (t || 1e-6);
(async () => {
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } }); await offline(ctx, { oldWbFresh: false, oldRailsFresh: false }); // the real fresh page
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() !== "error") return; if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const ev = (f, a) => page.evaluate(f, a), settle = () => idle(page, 1200);
  const setCtl = async (id, v) => { await ev(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, [id, v]); await settle(); };
  const val = id => ev(id => { const e = document.getElementById(id); return e ? e.value : null; }, id);
  const text = id => ev(id => { const e = document.getElementById(id); return e ? e.textContent : ""; }, id);
  const tab = async t => { await ev(t => Shell._test.setTab(t), t); await settle(); };
  // the rail fixing's middle as placed on the truck, from the middle of the skid's two bolts: [out toward its own end, up]
  const bolts = rear => ev(rear => {
    const A = rear ? RearBumperApp : BumperApp, C = A.current(), s = SkidApp.current().M.bolts, p = C.pl.place, turn = Math.abs(p.rz) > 1 ? -1 : 1;
    const bx = s.reduce((a, h) => a + h.x, 0) / s.length, bz = s.reduce((a, h) => a + h.z, 0) / s.length, h = C.core.BM.railHoles, mx = h ? h.reduce((a, q) => a + q.x, 0) / h.length : C.P.bpSlotX;
    // the mount's own +X points away from the skid, out along ex
    return { out: Math.abs(p.x + p.ex * mx - bx), side: Math.sign(p.x + p.ex * mx - bx), up: p.z + C.P.bpSlotY - bz, reach: C.pl.reach, turn };
  }, rear);
  const parts = rear => ev(rear => (rear ? RearBumperApp : BumperApp).files(false).map(f => { const b = new Uint8Array(f.data.buffer || f.data); let h = 0; for (let i = 80; i < b.length; i++) h = (h * 31 + b[i]) | 0; return b.length + ":" + h; }).join(), rear);
  await page.goto(DIST, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await settle();
  await ev(() => TabKit.setMode("advanced")); await settle();

  console.log("1. Bumper placement");
  await tab("rearBumper"); await tab("bumper");
  const at = async (name, f, r) => { const a = await bolts(false), b = await bolts(true);
    ok(near(a.up, f[0]) && near(a.out, f[1]) && near(b.up, r[0]) && near(b.out, r[1]) && a.side === -b.side, `${name}: front ${a.up.toFixed(2)} up, ${a.out.toFixed(2)} out; rear ${b.up.toFixed(2)} up, ${b.out.toFixed(2)} out`); return [a, b]; };
  ok(await val("bp-bpRails") === "std73" && await ev(() => BumperApp.designState().bpRails) === "std73", "a fresh page is on the standard rails and stores it");
  const [f0, r0] = await at("standard rails", [38, 185], [43, 197]);
  ok(near(f0.reach, 185 + 24.55 - 156.5) && near(r0.reach, 197 + 24.55 - 156.5), `reach worked out from the axles (${f0.reach.toFixed(2)}, ${r0.reach.toFixed(2)})`);
  ok(await ev(() => document.getElementById("bp-bpReach").closest(".row").hidden && document.getElementById("bp-bpRise").closest(".row").hidden && document.getElementById("rb-bpReach").closest(".row").hidden), "the typed height and reach step aside");
  ok(await ev(() => !document.getElementById("rb-bpRails") && !document.getElementById("rb-bpSkidFwd")), "one set of rails: no picker on the Rear bumper tab");
  const slotZ = () => ev(() => { const e = document.getElementById("rb-rbGroundZ"); return e.value || "~" + e.placeholder; });
  ok(await slotZ() === "~92" && /Departure · estimate/.test(await text("rb-tDep")) && /Estimate:/.test(await text("rb-groundInfo")), "the rear slot starts at 43 + 6 + 43, marked an estimate");
  const p0 = [await parts(false), await parts(true)];
  await setCtl("bp-bpRails", "fwd");
  { const a = await bolts(false), b = await bolts(true); ok(near(a.up, 32.6, 0.05) && near(a.out, 162.3) && near(b.up, 30.6) && near(b.out, 219.8), "forward skid rails, on their own holes"); }
  ok(await slotZ() === "~80", "the estimate follows the rails (" + await slotZ() + ")");
  // v0.64.0: the frame's own bolt holes, on both bumpers. Compared with the holes measured on the photo (mm ahead of / above the skid's bolts)
  const placed = rear => ev(rear => { const A = rear ? RearBumperApp : BumperApp, C = A.current(), s = SkidApp.current().M.bolts, p = C.pl.place, bx = s.reduce((a, h) => a + h.x, 0) / s.length, bz = s.reduce((a, h) => a + h.z, 0) / s.length;
    return (C.BM.railHoles || []).map(h => [Math.abs(p.x + p.ex * h.x - bx), p.z + h.y - bz]).sort((a, b) => a[0] - b[0]); }, rear);
  const fits = async (rear, want, tol, what) => { const got = await placed(rear); ok(got.length === want.length && got.every((g, i) => Math.hypot(g[0] - want[i][0], g[1] - want[i][1]) < tol), `${what}: ${got.map(g => g.map(v => v.toFixed(1)).join("/")).join(" ")}`); };
  await fits(false, [[150.3, 35.1], [158.5, 33.5], [165.9, 30.9], [174.5, 30.8]], 0.25, "forward skid, front: the four measured holes");
  await fits(true, [[207.3, 30.6], [215.5, 30.6], [223.8, 30.5], [232.4, 30.5]], 0.25, "forward skid, rear: the four measured holes");
  const opts = id => ev(id => [...document.getElementById(id).options].map(o => o.value).join(), id);
  ok(await opts("bp-railHoles") === "4step," && await opts("rb-railHoles") === "4x8.4,", "each end lists its own holes only: " + await opts("bp-railHoles") + " / " + await opts("rb-railHoles"));
  ok(await ev(() => document.getElementById("bp-frameHoles").closest(".quick").hidden), "nothing left to apply");
  await ev(() => Shell.undo()); await settle();
  ok(await val("bp-bpRails") === "std73" && (await parts(false)) === p0[0] && (await parts(true)) === p0[1], "one Undo puts the rails and both bumpers back");
  await setCtl("bp-bpRails", "fwd"); await setCtl("bp-bpRails", "std73");
  await fits(false, [[180.7, 38.1], [188.7, 38.1]], 0.6, "standard, front"); await fits(true, [[193.2, 43.1], [201.4, 43.2]], 0.6, "standard, rear");
  ok(await ev(() => { const P = BumperApp.readP(); return P.bpTiltBy === "tab" && P.bpRailDip === 0 && !P.bpRailYs; }), "leaving the stepped holes takes their slope along");
  // the review's cases: the bolt size, By hand's slot centre, Back to the measured mount, Undo after a Reset
  await setCtl("bp-bpRailFix", "slot"); await setCtl("rb-bpRailFix", "slot"); await setCtl("bp-railBolt", "4.5"); await setCtl("bp-bpRails", "fwd");
  ok(await ev(() => BumperApp.current().BM.railHoles.every(h => Math.abs(h.r - 2.25) < 1e-9)), "the slot's M4 bolt carries over to the holes"); await setCtl("bp-railBolt", "3.4");
  await ev(() => document.getElementById("bp-bpBack").click()); await settle(); ok(await val("bp-bpRailFix") === "slot" && await val("bp-bpRailXs") === "" && +await val("bp-bpRailDip") === 0, "Back to the measured mount takes the stepped holes off");
  { const x0 = await val("bp-bpSlotX"); await setCtl("bp-bpRailDip", "10"); await setCtl("bp-bpTiltBy", "arm"); await setCtl("bp-bpTiltBy", "hand"); const x1 = await val("bp-bpSlotX"); await setCtl("bp-bpRails", "std73"); ok(x1 !== x0 && await val("bp-bpSlotX") === x0 && await val("bp-bpTiltBy") === "tab", `By hand's slot centre goes back (${x0}, ${x1}, ${await val("bp-bpSlotX")})`); await setCtl("bp-bpRailDip", "0"); }
  await ev(() => { const s = document.getElementById("bp-bpRails"); s.value = "fwd"; s.dispatchEvent(new Event("change", { bubbles: true })); document.getElementById("bp-resetBtn").click(); s.value = "fwd"; s.dispatchEvent(new Event("change", { bubbles: true })); }); await settle(); await ev(() => Shell.undo()); await settle();
  ok(await val("bp-bpRails") === "std73" && await val("bp-bpRailFix") === "slot", "Undo after a Reset and a new pick: " + await val("bp-bpRails"));
  await setCtl("rb-bpRailFix", "slot");
  await setCtl("bp-bpRails", "fwd"); await setCtl("bp-bpRailFix", "slot"); await ev(() => document.getElementById("rb-frameHoles").click()); await settle(); await setCtl("rb-bpRailFix", "slot");
  { const b = await bolts(true); ok(near(b.up, 31) && near(b.out, 228), "forward skid rear on the slot: the last two holes"); }
  await setCtl("bp-bpRails", "std73"); await setCtl("bp-bpSkidFwd", "20");
  const [f1, r1] = await at("skid 20 ahead", [38, 185], [43, 197]);
  ok(near(f1.reach, f0.reach + 20) && near(r1.reach, r0.reach - 20), "the skid offset lengthens the front reach and shortens the rear");
  await setCtl("rb-rbGroundZ", "85"); await setCtl("bp-bpRails", "fwd");
  ok(+await val("rb-rbGroundZ") === 85 && !/estimate|placeholder/.test(await text("rb-tDep")), "a measured slot height stays, and nothing is an estimate any more");
  await setCtl("bp-bpRails", "std73"); await setCtl("bp-bpRailFix", "holes"); await setCtl("bp-bpRailXs", "-40, -30, -20");
  { const a = await bolts(false); ok(near(a.out, 185) && near(a.up, 38), "typed holes: their middle goes on the rails' bolts"); }
  await setCtl("bp-bpRailXs", ""); await setCtl("bp-bpRailFix", "slot"); await setCtl("bp-bpSkidFwd", "0");
  await setCtl("bp-bpRails", ""); await setCtl("bp-bpRise", "20");
  { const a = await bolts(false); ok(near(a.up, 20) && near(a.reach, 30), "Typed: 20 above the skid's bolts, reach 30"); }
  await setCtl("bp-bpRise", "");
  ok(await ev(() => { const s = SkidApp.current(); return Math.abs(BumperApp.current().pl.z - (s.P.thkZ + 6)) < 1e-9; }), "blank: the earlier height");
  await ev(() => document.getElementById("bp-resetBtn").click()); await settle();
  ok(await val("bp-bpRails") === "std73", "Reset goes back to the standard rails");
  ok(await ev(() => { const L = Object.keys(RearBumperApp.copyKeys().reduce((a, k) => (a[k] = 1, a), {})); return !["bpRails", "bpSkidFwd", "bpRise"].some(k => L.includes(k)); }), "Copy between the bumpers skips the placement");

  // the review's cases: one skid bolt off, the front typed, a front file on the rear tab
  await tab("skid"); await ev(() => { const s = SkidApp.getState(); window.__sk = s; SkidApp.applyState(Object.assign({}, s, { bSame: false, bBoltOn: false })); SkidApp.update(false); }); await settle();
  ok(await ev(() => SkidApp.current().M.bolts.length === 1 && Math.abs(BumperApp.current().pl.frontX - 209.55) < 1e-6), "one skid bolt off: the bumper stays put (" + await ev(() => SkidApp.current().M.bolts.length) + " bolts, " + await ev(() => BumperApp.current().pl.frontX) + ")");
  await ev(() => { SkidApp.applyState(window.__sk); SkidApp.update(false); }); await settle(); await tab("bumper");
  await setCtl("bp-bpPlace", "typed"); ok(await ev(() => !document.getElementById("bp-bpRails").disabled), "a typed front keeps the Rails live for the rear"); await setCtl("bp-bpPlace", "auto"); await setCtl("rb-rbGroundZ", "");
  ok(await ev(() => { const C = RearBumperApp.current(); return Math.abs(RearBumperApp.bellyZ() - (49 + 43 - C.pl.z)) < 1e-9 && RearBumperApp.bellyZ() > 40; }), "the unmeasured belly is about 43 up");

  console.log("2. Older designs");
  const old = await ev(() => { const o = BumperApp.designState(); ["bpRails", "bpSkidFwd", "bpRise"].forEach(k => delete o[k]); return o; });
  await ev(o => BumperApp.applyState(o), old); await settle();
  ok(await ev(() => { const s = SkidApp.current(), C = BumperApp.current(); return Math.abs(C.pl.frontX - (313 / 2 + 30)) < 1e-9 && Math.abs(C.pl.z - (s.P.thkZ + 6)) < 1e-9; }), "no rail keys: half the wheelbase + the reach, the earlier height");
  ok(await ev(o => JSON.stringify(BumperApp.designState()) === JSON.stringify(o), old), "its design state is unchanged (same tag)"); await settle();
  ok(await ev(() => { RearBumperApp.applyState({}); return true; }) , "an older rear loads"); await settle(); ok(await slotZ() === "49" && +(await ev(() => RearBumperApp.readP().rbGroundZ)) === 49 && !("rbGroundZ" in await ev(() => RearBumperApp.designState())), "and keeps its 49 mm slot height (" + await slotZ() + ")");

  console.log("3. Rail hole patterns");
  await setCtl("bp-bpRailFix", "holes"); ok(await val("bp-railHoles") === "", "25.85 apart reads Typed");
  await setCtl("bp-railHoles", "2x8");
  const holes = () => ev(() => BumperApp.current().core.BM.railHoles.map(h => [h.x, h.y]));
  let h = await holes(); const slot = await ev(() => [BumperApp.readP().bpSlotX, BumperApp.readP().bpSlotY]);
  ok(h.length === 2 && near(h[1][0] - h[0][0], 8) && near((h[0][0] + h[1][0]) / 2, slot[0]) && h.every(q => near(q[1], slot[1])), "2 holes 8.0 apart on the slot's centre line");
  ok(/less well against turning/.test(await text("bp-railInfo")), "and the note about turning");
  ok(await ev(() => [...document.getElementById("bp-railHoles").options].map(o => o.value).join()) === "2x8,4step,", "Typed rails: each set's holes for this end");
  await setCtl("bp-bpRailN", "4"); await setCtl("bp-bpRailP", "8.4"); h = await holes();
  await setCtl("bp-bpRails", "std73"); ok(await val("bp-railHoles") === "2x8", "picking the rails puts their holes on");
  await setCtl("bp-bpRailN", "4"); await setCtl("bp-bpRailP", "8.4"); ok(await val("bp-railHoles") === "4x8.4" && await ev(() => BumperApp.current().list.some(c => /measured on other rails \(Forward skid rails, rear\)/.test(c.msg))), "another frame's holes get a warning");
  h = await holes();
  ok(h.length === 4 && [1, 2, 3].every(i => near(h[i][0] - h[i - 1][0], 8.4)) && !/turning/.test(await text("bp-railInfo")), "4 holes 8.4 apart");
  await setCtl("bp-bpRailP", "9"); ok(await val("bp-railHoles") === "", "typing a pitch reads Typed");

  console.log("4. Flatbed tab frame 73");
  await tab("flatbed");
  await ev(() => document.querySelectorAll("#fb-pbody fieldset").forEach(f => f.classList.remove("collapsed")));
  await ev(() => FlatbedApp._test.set("shk.on", true)); await settle();
  const row = id => ev(id => { const r = document.getElementById(id).closest(".row"); return r.offsetParent !== null; }, id);
  ok(!(await row("fb-f-shk-hole")), "no hole picker on the other frames");
  await setCtl("fb-f-veh-preset", "fp73");
  const st = () => ev(() => { const s = FlatbedApp._test.state; return { h: s.recipe.rail.h, ctxH: s.ctx.rail.h, at: s.ctx.tab.at, x: s.ctx.shk.x, z: s.ctx.shk.z, top: s.ctx.shk.z + s.ctx.shk.tAbove, id: FlatbedApp._test.setId(s.recipe), rx: s.recipe.shk.x }; });
  let s = await st(); const id0 = s.id;
  ok(s.h === 12 && s.ctxH === 12 && near(s.top, 31) && near(s.z, 20), `rail 12 tall, tower 31 above it (${s.h}, ${s.top})`);
  const T = [[44.1, 25.8], [37.6, 25.8], [31.4, 24.3], [25.2, 22.4], [19.3, 20.1], [13.4, 17.2], [7.7, 13.8], [2.6, 9.9], [-2.2, 5.8]];
  for (let i = 0; i < 9; i++) { await setCtl("fb-f-shk-hole", String(i + 1)); s = await st();
    ok(near(s.at - s.x, T[i][0], 0.06) && near(s.z, T[i][1]) && near(s.top, 31), `hole ${i + 1}: ${(s.at - s.x).toFixed(2)} behind, ${s.z} above, tower ${s.top}`); }
  ok(!(await row("fb-f-shk-x")) && s.id !== id0, "the typed top eye steps aside, and the hole counts in the set ID");
  await ev(() => FlatbedApp._test.set("tab.at", 100)); await settle(); s = await st();
  ok(near(s.x, 102.2), "a measured front tab hole moves the shock too (" + s.x + ")");
  await setCtl("fb-f-shk-hole", ""); s = await st();
  ok(near(s.x, 102.2) && s.rx === 102.2 && await row("fb-f-shk-x"), "Typed carries on from the hole");
  ok(await ev(() => { const r = JSON.parse(JSON.stringify(FlatbedApp._test.state.recipe)); return r.veh.preset === "fp73" && r.rail.h === 12 && /measured/.test([...document.querySelectorAll("#fb-pbody .customRow .row")].filter(e => /Rail height/.test(e.textContent)).map(e => e.textContent).join()); }), "the rail height reads measured");
  await ev(() => FlatbedApp._test.set("rail.h", 26)); await settle();
  ok(await ev(() => /The 26(\.0)? rail height is doubtful/.test(document.getElementById("fb-pbody").textContent)), "a design that still has 26 is told so"); await ev(() => FlatbedApp._test.set("rail.h", 12)); await settle();
  await setCtl("fb-f-shk-hole", "9"); await ev(() => FlatbedApp._test.set("tab.at", 110)); await settle(); const x9 = (await st()).x;
  await setCtl("fb-f-veh-wb", "320"); s = await ev(() => { const q = FlatbedApp._test.state; return { p: q.recipe.veh.preset, hole: q.recipe.shk.hole, x: q.ctx.shk.x }; });
  ok(s.p === "custom" && s.hole === "" && near(s.x, x9) && near(x9, 112.2), `a typed wheelbase makes the frame Custom; the shock stays (${s.x}, ${x9})`);
  // v0.64.0: the forward skid rails, picked from the bumper tab's rails
  await tab("bumper"); await setCtl("bp-bpRails", "fwd"); await tab("flatbed");
  ok(/Forward skid rails/.test(await text("fb-useFrame")), "the button names the bumpers' rails"); await ev(() => document.getElementById("fb-useFrame").click()); await settle();
  const F = await ev(() => { const q = FlatbedApp._test.state, t = q.ctx.tab; return { p: q.recipe.veh.preset, holes: t.holes, drop: t.drop, rel: t.reliefs, h: q.ctx.rail.h, need: [...document.querySelectorAll("#fb-pbody .chip.warn")].map(e => e.closest(".row").textContent).join("|"), off: document.getElementById("fb-useFrame").disabled }; });
  ok(F.p === "fskid" && near(F.holes[0] - F.holes[1], 46.5) && F.drop === 6.2 && F.h === 12 && F.rel.length === 1 && F.off, "the forward skid preset: " + JSON.stringify(F).slice(0, 160));
  ok(/Wheelbase/.test(F.need) && /Rail spacing/.test(F.need) && !/Rail height/.test(F.need), "it asks for the wheelbase and the rail spacing, not the rail height");
  { const T2 = [29.1, 22.8, 16.4, 10.1, 3.8]; for (const i of [1, 5, 6, 10]) { await setCtl("fb-f-shk-hole", String(i)); s = await st(); ok(near(s.at - s.x, T2[(i - 1) % 5], 0.06) && near(s.z, i < 6 ? 25.5 : 20.5) && near(s.top, 30), `forward skid shock hole ${i}`); } }
  await setCtl("fb-f-veh-preset", "313"); s = await ev(() => FlatbedApp._test.state.recipe); ok(s.rail.h === 26 && s.shk.hole === "", "the 313 keeps its 26 mm rail"); ok(s.tab.pitch === 45 && s.tab.drop === 6.4 && !s.tab.reliefs.length, "and none of the forward skid's tab holes");
  await setCtl("fb-f-veh-preset", "fskid"); await setCtl("fb-f-mnt-style", "saddle"); await setCtl("fb-f-mnt-style", "inboard"); s = await ev(() => FlatbedApp._test.state.recipe); ok(s.veh.preset === "fskid" && s.tab.pitch === 46.5 && s.tab.drop === 6.2, "the forward skid's tab holes survive a look at saddles"); await setCtl("fb-f-veh-preset", "313");

  console.log("5. Assembly");
  await tab("bumper"); await setCtl("bp-bpRails", "std73");
  await ev(() => { ["bumper", "flatbed"].forEach(k => { const c = document.getElementById(k === "bumper" ? "as-partBumper" : "as-part-" + k); if (c && !c.checked) c.click(); }); }); await tab("assembly");
  const note = () => ev(() => { const e = document.getElementById("as-railTop"); return e.hidden ? "" : e.textContent; });
  ok(/Flatbed has the rail tops 62 .* about 98/.test(await note()), "the two heights: " + await note());
  await ev(() => FlatbedApp._test.set("rail.top", 95)); await settle(); await tab("flatbed"); await tab("assembly");
  ok(await note() === "", "within 10 mm: no note");
  await ev(() => { FlatbedApp._test.set("veh.preset", "fskid"); }); await settle(); await tab("bumper"); await setCtl("bp-bpRails", "std73"); await tab("assembly");
  ok(/^Different rails: the Flatbed is on Forward skid rails, the bumpers on Standard/.test(await note()), "two frames: " + await note());
  ok(!errors.length, "no page errors " + errors.join(" | ").slice(0, 300));
  await browser.close();
  console.log(`${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
