#!/usr/bin/env node
/*
 * v0.50.0 (Two_Angle_Cab_Slider_Spec.md): the two-angle edge on the Sliders tab: the quick build, its boxes and messages, the
 * lip and bend handles, the user's own cuts and the saved design.
 */
"use strict";
const path = require("path"), ROOT = path.join(__dirname, "..", ".."), C = require("../check.js")(), ok = C.ok;
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
(async () => {
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch(), ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } }); await offline(ctx, { oldUnderside: false });
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message)); page.on("console", m => { if (m.type() === "error" && !/fonts\.g|ERR_|Failed to load/.test(m.text())) errors.push(m.text()); });
  await page.goto(DIST, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 });
  const settle = () => idle(page), ev = (f, a) => page.evaluate(f, a); await settle();
  await ev(() => Shell._test.setTab("slider")); await settle();
  const setv = async o => { await ev(o => { for (const [i, v] of Object.entries(o)) { const e = document.getElementById("sl-" + i); if (e.type === "checkbox") e.checked = v; else e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); } }, o); await settle(); };
  const val = id => ev(i => { const e = document.getElementById("sl-" + i); return e.type === "checkbox" ? e.checked : +e.value; }, id), off = id => ev(i => document.getElementById("sl-" + i).disabled, id), txt = id => ev(i => document.getElementById("sl-" + i).textContent, id);
  const built = () => ev(() => { const l = SliderApp.last(), r = p => SliderApp.core.manifoldReport(p); return { ok: r(l.built.pos).ok, L: l.P.sliderLength, W: l.P.sliderWidth, t: l.P.lipThickness, tabU: l.P.endTabOffsetU, tw: l.P._twoAngle || null, tag: Shell.fullState && JSON.stringify(SliderApp.designState()) }; });
  const list = () => ev(() => { const r = document.querySelector("#view").getBoundingClientRect(); return Handles.list().map(h => ({ id: h.id, v: h.value, vis: h.b.style.display !== "none", x: h.p && h.p[0] + r.left, y: h.p && h.p[1] + r.top })); });
  const cam = async (yaw, pitch, dist) => { await ev(([y, p, d]) => { const v = Shell._test.vp(), c = v.cams.slider; c.yaw = y; c.pitch = p; c.dist = d; v.invalidate(); }, [yaw, pitch, dist]); await settle(); };
  const drag = async (id, to) => { const h = (await list()).find(q => q.id === id); if (!h || !h.vis) return false;
    const p = await ev(([id, to]) => { const h = Handles.list().find(q => q.id === id), v = Shell._test.vp(), a = v.project(h.at(h.value)), b = v.project(h.at(to)); return [b[0] - a[0], b[1] - a[1]]; }, [id, to]);
    await page.mouse.move(h.x, h.y); await page.mouse.down(); for (let i = 1; i <= 4; i++) { await page.mouse.move(h.x + p[0] * i / 4, h.y + p[1] * i / 4); await page.waitForTimeout(30); } await page.mouse.up(); await settle(); return true; };

  C.section("1. A fresh slider doesn't know about it");
  let t0 = (await built()).tag; ok(!/twoAngle|edgeAngle|edgeBend|lipThicknessAuto|endTabAuto/.test(t0), "nothing new in an untouched design, so its tag stays"); ok(await off("edgeBendAt"), "the angles are greyed while it is off");
  await setv({ edgeBendAt: 70 }); ok((await built()).tag === t0, "a bend that does nothing leaves the tag alone"); await setv({ edgeBendAt: 51 });

  C.section("2. The quick build");
  await ev(() => { const s = document.getElementById("sl-quickBuild"); s.value = [...s.options].find(o => /two-angle/.test(o.text)).value; s.dispatchEvent(new Event("change", { bubbles: true })); }); await settle();
  let b = await built(); ok(b.ok && b.tw && b.L === 125 && b.W === 34.5 && b.t === 2.5, "builds, watertight: " + JSON.stringify([b.L, b.W, b.t])); ok(!/warn|bad/.test(await ev(() => document.getElementById("sl-note").className)), "no message: " + await txt("note"));
  const q0 = await ev(() => { const P = SliderApp.last().P; return [P.frameMountStyle, Link.st.bottomZ, Link.st.boltDia, Link.st.cbDia, P.lipHeight, P.edgeBendAt]; }); ok(JSON.stringify(q0) === '["skid",12,3.3,6.2,7,51]', "the printed slider's mount, height and screw holes: " + JSON.stringify(q0));
  ok(await ev(() => SliderApp.last().P.chassisWidth) === 83, "34.5 suits the 83 mm frame of the fresh skid"); ok(/34\.5 mm wide at the back/.test(await txt("twoAngleInfo")), await txt("twoAngleInfo")); ok(await off("lipThickness") && await off("endTabOffsetU") && !(await off("sliderLength")) && !(await off("sliderWidth")), "Auto sizes are greyed, length and width are not");

  C.section("3. Longer, wider, taller");
  await setv({ sliderLength: 175 }); b = await built(); ok(b.ok && b.tw.bend === 51, "longer: the bend stays 51 mm from the front");
  await setv({ sliderLength: 125, lipHeight: 15 }); b = await built(); ok(b.ok && b.t === 4.5, `a 15 mm lip is ${b.t} thick`); ok(await txt("lipThicknessV") === "4.5", "and the panel says so");
  await setv({ lipThicknessAuto: false, lipThickness: 2.5 }); ok(/15\.0 mm lip at 2\.5 mm thick may break/.test(await txt("note")), "a thin tall lip: " + await txt("note"));
  await setv({ lipThicknessAuto: true, lipHeight: 7, sliderWidth: 55 }); const u = (await built()).tabU; ok(/5 mm plate and a 7 mm tab/.test(await txt("note")) && u > 20, "wide: " + await txt("note")); await setv({ flatThickness: 5, mountTabThickness: 7 }); ok(!/5 mm plate/.test(await txt("note")), "thicker clears it");
  await setv({ flatThickness: 4, mountTabThickness: 5.5, sliderWidth: 26 }); ok(/front is only 16 mm wide/.test(await txt("note")), "narrow: " + await txt("note")); await setv({ sliderWidth: 41, edgeBendAt: 300 }); ok(/held at 120 mm/.test(await txt("twoAngleInfo")), "a bend past the end is held"); await setv({ edgeBendAt: 51 });

  C.section("4. Handles");
  await cam(-0.5, 1.15, 260); let l = await list(); ok(["lip", "bend", "rear", "width"].every(i => l.some(h => h.id === i)), "lip, bend, rear, width: " + l.map(h => h.id).join(" "));
  ok(await drag("lip", 12) && Math.abs(await val("lipHeight") - 12) < 0.6, "the lip drags up: " + await val("lipHeight")); ok((await built()).t === 3.5 || await val("lipHeight") !== 12, "and thickens"); await ev(() => Shell.undo()); await settle(); ok(await val("lipHeight") === 7, "one undo puts it back");
  ok(await drag("bend", 70) && Math.abs(await val("edgeBendAt") - 70) < 1.1, "the bend slides: " + await val("edgeBendAt")); await ev(() => Shell.undo()); await settle(); ok(await val("edgeBendAt") === 51, "and back");
  if (l.some(h => h.id === "front")) { ok(await drag("front", 145), "front end"); const L = await val("sliderLength"); ok(Math.abs(await val("edgeBendAt") - 51 - (L - 125)) < 0.01, `the front end moves, the bend stays on the truck (${L}, ${await val("edgeBendAt")})`); await ev(() => Shell.undo()); await settle(); ok(await val("edgeBendAt") === 51 && await val("sliderLength") === 125, "one undo for both"); }
  await setv({ lipSide: "left" }); const sides = []; for (const y of [-0.5, -0.5 + Math.PI]) { await cam(y, 1.15, 260); sides.push((await list()).some(h => h.id === "lip")); } ok(sides.filter(Boolean).length === 1, "a one-sided lip has its handle on that side only: " + sides); await setv({ lipSide: "both" });

  C.section("5. The user's own cuts, saving");
  await setv({ twoAngleOn: false }); await page.evaluate(() => document.getElementById("sl-addFitCut").click()); await settle(); const cut = await ev(() => JSON.stringify(SliderApp.getState()._fitCuts)), own = (await built()).tag;
  await setv({ twoAngleOn: true }); ok(/replaces your outboard Through cut/.test(await txt("twoAngleInfo")) && await ev(() => JSON.stringify(SliderApp.getState()._fitCuts)) === cut, "the cut is kept in the design, and it says why it is idle");
  const st = await ev(() => JSON.stringify(SliderApp.getState())), on = (await built()).tag; await ev(() => document.getElementById("sl-reset").click()); await settle(); ok(!(await val("twoAngleOn")) && !(await val("lipThicknessAuto")), "Reset turns it off");
  await ev(s => { SliderApp.applyState(JSON.parse(s)); SliderApp.update(); }, st); await settle(); ok((await built()).tag === on, "a saved design opens the same"); await setv({ twoAngleOn: false }); ok((await built()).tag === own, "switched off, the cut is back");

  C.section("6. The other mounts");
  await setv({ twoAngleOn: true });
  for (const m of ["skid", "integrated", "tab"]) { await setv({ frameMountStyle: m, edgeChamfer: 2 }); b = await built(); ok(b.ok && b.tw, `${m}: watertight`); }
  await setv({ flatThickness: 8, pocketsOn: true }); b = await built(); ok(b.ok, "with pockets in the top"); await setv({ pocketsOn: false, flatBody: false }); ok((await built()).ok, "on a curved slider too");

  C.section("7. Inboard cuts and the bottom"); // v0.52.0
  const pick = async (id, re) => { await ev(([i, r]) => { const s = document.getElementById("sl-" + i); s.value = [...s.options].find(o => new RegExp(r).test(o.text)).value; s.dispatchEvent(new Event("change", { bubbles: true })); }, [id, re]); await settle(); };
  const add = async () => { await ev(() => document.getElementById("sl-addFitCut").click()); await settle(); }, cuts = () => ev(() => SliderApp.getState()._fitCuts), note = async () => [await ev(() => document.getElementById("sl-note").className), await txt("note")];
  await pick("quickBuild", "two-angle"); await add(); let q = await cuts(); b = await built(); ok(q.length === 1 && q[0].edge === "inboard" && b.ok, "a new cut is on the inboard side: " + JSON.stringify(q[0])); ok(!(await note())[0], "no message: " + (await note())[1]);
  await add(); q = await cuts(); ok(q.length === 2 && (q[1].end <= q[0].start || q[1].start >= q[0].end), "the next one goes beside it"); ok((await built()).ok, "watertight");
  await ev(() => { const e = document.querySelectorAll(".fcEdge")[0]; e.value = "outboard"; e.dispatchEvent(new Event("change", { bubbles: true })); }); await settle(); ok(/Switch it to Inboard/.test(await txt("twoAngleInfo")), await txt("twoAngleInfo"));
  await ev(() => { const e = document.querySelectorAll(".fcEdge")[0]; e.value = "inboard"; e.dispatchEvent(new Event("change", { bubbles: true })); }); await settle();
  await setv({ frameMountStyle: "skid" }); await ev(() => { const r = document.querySelector(".fitCutRow"); for (const [c, v] of [[".fcShape", "notch"], [".fcStart", 5], [".fcEnd", 115]]) { const e = r.querySelector(c); e.value = v; e.dispatchEvent(new Event(c === ".fcShape" ? "change" : "input", { bubbles: true })); } }); await settle();
  b = await built(); ok(b.ok && !/float/.test((await note())[1]) && /whole at the frame screws/.test(await txt("twoAngleInfo")), "a cut across the skid's tab: no floating tab, and it says so");
  await pick("quickBuild", "two-angle"); await setv({ frameMountStyle: "tab" }); await add(); await setv({ lipHeight: 12 }); const keep = () => ev(() => { const s = SliderApp.getState(); return JSON.stringify(["sliderLength", "twoAngleOn", "edgeAngleRear", "edgeAngleFront", "edgeBendAt", "lipHeight", "lipThicknessAuto", "endTabOn", "endWallOn", "planCornerRearOutboard", "edgeChamfer", "_fitCuts"].map(k => s[k])); });
  const k0 = await keep(), w0 = (await built()).W, t1 = (await built()).tag; await pick("bottomSwap", "Shaped"); b = await built(); ok(b.ok && await keep() === k0, "the shaped bottom keeps the edge, the cut, the lip and the ends");
  ok(await ev(() => SliderApp.last().P.frameMountStyle === "integrated" && SliderApp.last().P.taperSide === "under"), "through-body mount, flat face up"); ok(Math.abs(b.W - w0 - 2.75) < 0.06, `the outboard edge stays put: ${w0} to ${b.W} wide, half a tab`); ok(!/warn|bad/.test((await note())[0]), (await note())[1]);
  ok(await val("bottomSwap") === 0 && /Changed the bottom: Shaped/.test(await ev(() => document.getElementById("sl-ioMsg").textContent)), "it can be undone"); await ev(() => Shell.undo()); await settle(); ok((await built()).tag === t1, "and Undo brings the design back");
  await pick("bottomSwap", "Shaped"); await pick("bottomSwap", "Flat"); ok((await built()).ok && await ev(() => SliderApp.last().P.flatBody === true && SliderApp.last().P.mountTabEnabled === true) && await keep() === k0, "and back to the flat plate");
  await pick("quickBuild", "wagon"); await pick("bottomSwap", "Shaped"); b = await built(); ok(b.ok && !/warn|bad/.test((await note())[0]), "the wagon slider takes it too: " + (await note())[1]);
  await pick("quickBuild", "two-angle"); await setv({ frameMountStyle: "tab" }); await add(); await ev(() => { const r = document.querySelector(".fitCutRow"); for (const [c, v] of [[".fcShape", "notch"], [".fcStart", 5], [".fcEnd", 120]]) { const e = r.querySelector(c); e.value = v; e.dispatchEvent(new Event(c === ".fcShape" ? "change" : "input", { bubbles: true })); } }); await settle();
  ok(/leave little frame tab/.test((await note())[1]), "a long cut on the flat plate: " + (await note())[1]); await pick("bottomSwap", "Shaped"); ok(!(await note())[0], "the shaped bottom takes it");
  const top = () => ev(() => SliderApp.last().P._sk.plc.bodyTopZ); await pick("quickBuild", "two-angle"); const z0 = await top(); await pick("bottomSwap", "Shaped"); const z1 = await top(), n1 = await note(); await pick("bottomSwap", "Flat"); const z2 = await top();
  ok(z0 === 16 && Math.abs(z1 - z0) < 0.03 && Math.abs(z2 - z0) < 0.03, `the body stays at the same height with either bottom: ${[z0, z1, z2].map(z => z.toFixed(2))}`); ok(!n1[0], "and the frame bolts have enough body: " + n1[1]);
  const hang = await ev(() => { const l = SliderApp.last(), SK = l.P._sk; return Object.values(SK.lays).some(y => y && y.holes && Link.headsBlocked(l.P, SK, y)); }); ok(!hang, "and the plate leaves the skid's screw heads free");
  await pick("quickBuild", "wagon"); await pick("bottomSwap", "Shaped"); ok(/sits 0\.\d mm higher/.test(await ev(() => document.getElementById("sl-bottomSwap").dataset.moved)), "a height that can't be kept is said"); await pick("quickBuild", "two-angle");
  const E = () => ev(() => { const s = SliderApp.last().P; return [s.sliderWidth - s.endTabOffsetU, s.intMountPositions.map(m => m.x == null ? m : m.x), s.bodyMountHolesEnabled]; });
  await pick("quickBuild", "wagon"); const e0 = await E(); await pick("bottomSwap", "Shaped"); ok(Math.abs((await E())[0] - e0[0]) < 0.01, "a hand-placed end tab keeps its distance from the outboard edge");
  await setv({ frameMountStyle: "tab", mountTabEnabled: false }); const w1 = await val("sliderWidth"); await pick("bottomSwap", "Flat"); if (await ev(() => SliderApp.last().P.frameMountStyle) === "tab") ok(Math.abs(await val("sliderWidth") - w1 + 1.75) < 0.01, "a tab that was off counts as no tab");
  await pick("quickBuild", "Flat slider"); await pick("bottomSwap", "Shaped"); ok((await E())[2] === false && (await built()).ok, "no body holes across the frame bolts");
  await pick("quickBuild", "two-angle"); await setv({ frameMountStyle: "tab", planCornerFrontInboard: 10 }); ok(/float/.test((await note())[1]), "a rounded corner under the tab still warns"); await setv({ planCornerFrontInboard: 0, wallPosition: "outboard" }); await add(); ok((await cuts()).length === 1, "+ Add cut works with the tab on the outboard side");
  ok(!errors.length, "no page errors: " + errors.slice(0, 3).join(" | ")); await browser.close(); C.finish();
})().catch(e => { console.log("  FAIL " + e.stack); process.exit(1); });
