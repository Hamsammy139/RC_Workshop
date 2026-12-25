#!/usr/bin/env node
/*
 * v0.39.0 (Slider_Underside_and_Drag_Spec.md part B): the drag handles on the Sliders tab's 3D view.
 *   1. which handles show in each setup, their size, the switch beside Dimensions, only on the Sliders tab
 *   2. every handle: a drag moves its box to a whole step, the dot follows the pointer; one undo gives the same design back
 *      exactly, one redo the dragged one
 *   3. the other end stays put when an end is dragged; Shift = fine steps; Esc = nothing changed; limits as the boxes'
 *   4. locked holes say why; the slider's own holes drag; the front end keeps them where they are
 *   5. Through-body: an outline while dragging, the build on a pause; Match skid rebuilds while dragging
 *   6. the keyboard: Tab, arrows, Shift; a run of arrows is one step; dragging elsewhere still orbits
 */
"use strict";
const path = require("path"), ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
(async () => {
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch(), ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } }); await offline(ctx, { oldUnderside: false });
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message)); page.on("console", m => { if (m.type() === "error" && !/fonts\.g|ERR_|Failed to load/.test(m.text())) errors.push(m.text()); });
  await page.goto(DIST, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 });
  const settle = () => idle(page), ev = (f, a) => page.evaluate(f, a); await settle();
  const list = () => ev(() => { const r = document.querySelector("#view").getBoundingClientRect(); return Handles.list().map(h => ({ id: h.id, name: h.name, v: h.value, min: h.min, max: h.max, step: h.step, fine: h.fine, unit: h.unit, locked: h.locked || null, box: h.box || null, vis: h.b.style.display !== "none", x: h.p && h.p[0] + r.left, y: h.p && h.p[1] + r.top })); });
  const get = async id => (await list()).find(h => h.id === id), key = () => ev(() => Shell._hist.peek().key), full = () => ev(() => { const s = Shell.fullState(); delete s.slider._open; return JSON.stringify([s.slider, s.link, s.skid]); });
  const steps = () => ev(() => Shell._hist.peek().at), last = f => ev(f);
  const setv = async o => { await ev(o => { for (const [i, v] of Object.entries(o)) { const e = document.getElementById("sl-" + i); if (e.type === "checkbox") e.checked = v; else e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); } }, o); await settle(); };
  const cam = async (yaw, pitch, dist) => { await ev(([y, p, d]) => { const v = Shell._test.vp(), c = v.cams.slider; c.yaw = y; c.pitch = p; if (d) c.dist = d; v.invalidate(); }, [yaw, pitch, dist]); await settle(); };
  const undo = async () => { await ev(() => Shell.undo()); await settle(); }, redo = async () => { await ev(() => Shell.redo()); await settle(); };
  // drags a handle to where its dot is for value v (found from the handle itself), or by dx, dy
  const drag = async (id, to, o) => { o = o || {}; const h = await get(id); if (!h || !h.vis) return null;
    const p = o.by ? [h.x + o.by[0], h.y + o.by[1]] : await ev(([id, to]) => { const r = document.querySelector("#view").getBoundingClientRect(), h = Handles.list().find(q => q.id === id), v = Shell._test.vp(), a = v.project(h.at(h.value)), b = v.project(h.at(to)); return [h.p[0] + b[0] - a[0] + r.left, h.p[1] + b[1] - a[1] + r.top]; }, [id, to]);
    if (o.shift) await page.keyboard.down("Shift");
    await page.mouse.move(h.x, h.y); await page.mouse.down(); for (let i = 1; i <= 4; i++) { await page.mouse.move(h.x + (p[0] - h.x) * i / 4, h.y + (p[1] - h.y) * i / 4 + (i === 1 ? 0 : 0)); await page.waitForTimeout(30); }
    if (o.during) o.during = await o.during(); if (o.esc) await page.keyboard.press("Escape"); await page.mouse.up(); if (o.shift) await page.keyboard.up("Shift"); await settle(); return h; };

  console.log("1. Which handles, the switch");
  ok(await ev(() => document.getElementById("handleBtn").hidden), "no Handles switch on the Skid tab"); await ev(() => Shell._test.setTab("slider")); await settle();
  let l = await list(); const ids = l.map(h => h.id).join(" ");
  ok(ids === "rear front width height place pitch slope tipF tipR skidHole0 skidHole1", `a fresh slider (Match skid): ${ids}`); ok(l.filter(h => !h.vis).map(h => h.id).join() === "slope", "all but the slope (seen end-on from above) show from the opening view: hidden " + l.filter(h => !h.vis).map(h => h.id));
  ok(await ev(() => [...document.querySelectorAll(".hdl")].every(b => { const r = b.getBoundingClientRect(); return !r.width || (r.width >= 24 && r.height >= 24); })), "at least 24 px");
  await page.click("#handleBtn"); await settle(); ok(await ev(() => document.getElementById("handleBox").hidden && document.getElementById("handleBtn").getAttribute("aria-pressed") === "false"), "the switch takes them off");
  await page.click("#handleBtn"); await settle(); ok(await ev(() => !document.getElementById("handleBox").hidden), "and on"); const s0 = await steps(); ok(s0 === 0, "the switch is no undo step");
  await ev(() => Shell._test.setTab("assembly")); await settle(); ok(await ev(() => document.getElementById("handleBox").hidden), "none on the Assembly tab"); await ev(() => Shell._test.setTab("slider")); await settle();

  console.log("2. Every handle: drag, undo, redo");
  const round = async (id, to, what) => { const a = await full(), n = await steps(), h = await drag(id, to); if (!h) { ok(false, `${what} ${id} can't be seen`); return; }
    const b = await full(), g = await get(id), v = await ev(b => b && +document.getElementById("sl-" + b).value, h.box);
    ok(Math.abs(v - to) < h.step * 1.01 && Math.abs(v / h.step - Math.round(v / h.step)) < 1e-6, `${what} ${h.name}: dragged to ${to}, the box says ${v}`);
    ok(g && Math.abs(g.v - v) < 0.02, `${what} ${h.name}: built at ${g && g.v}`); ok(await steps() === n + 1, `${what} ${h.name}: one step (${await steps() - n})`);
    await undo(); const c = await full(); ok(c === a, `${what} ${h.name}: undo gives the same design`); await redo(); ok(await full() === b, `${what} ${h.name}: redo gives the dragged one`); await undo(); };
  for (const [id, to] of [["rear", 246], ["front", 215], ["width", 44], ["height", 10], ["place", 100], ["pitch", 6], ["tipF", 6], ["tipR", 2.5]]) await round(id, to, "fresh");
  await cam(-0.5, 1.75, 300); await round("slope", 12, "fresh, from lower down"); await cam(-0.5, 1.15, 330);
  await setv({ undersideShape: "flat", rampSame: false }); await cam(-0.6, 2.0, 260); l = await list(); ok(["rampF", "rampR", "ridge"].every(i => l.some(h => h.id === i)) && l.find(h => h.id === "slope").name === "Side angle", "flat-sided from below: side angle, two ramps, the ridge");
  for (const [id, to] of [["slope", 21], ["rampF", 60], ["rampR", 90], ["ridge", 10]]) await round(id, to, "flat-sided");
  await setv({ pitch: 7 }); await cam(-0.5, 1.15, 330); for (const [id, to] of [["rear", 210], ["height", 9], ["pitch", -4], ["front", 250]]) await round(id, to, "pitched");
  await setv({ pitch: 0, undersideShape: "curved" });

  console.log("3. The other end stays, fine steps, Esc, limits");
  const ends = () => ev(() => { const S = Shell._test.vp().data.sliders.R; let a = 1e9, b = -1e9; for (let i = 0; i < S.length; i += 3) { a = Math.min(a, S[i]); b = Math.max(b, S[i]); } return [a, b]; });
  let e0 = await ends(); await drag("front", 250); let e1 = await ends(); ok(Math.abs(e1[0] - e0[0]) < 0.01 && Math.abs(e1[1] - e0[1] - 20) < 1.01, `front end out 20: rear stays (${e0} → ${e1})`); await undo();
  await drag("rear", 210); e1 = await ends(); ok(Math.abs(e1[1] - e0[1]) < 0.01 && Math.abs(e1[0] - e0[0] - 20) < 1.01, `rear end in 20: front stays (${e1})`); await undo();
  await drag("width", 41.3, { shift: true }); let w = await ev(() => +document.getElementById("sl-sliderWidth").value); ok(Math.abs(w - 41.3) < 0.11 && Math.abs(w * 10 - Math.round(w * 10)) < 1e-6, `Shift: 0.1 mm steps (${w})`); await undo();
  const k3 = await full(), n3 = await steps(); await drag("width", 60, { esc: true }); ok(await full() === k3 && await steps() === n3, "Esc: the same design, no step"); ok(await ev(() => !Handles.dragging()), "the drag is over");
  await drag("tipF", 0, { by: [0, -200] }); const tf = await ev(() => +document.getElementById("sl-thicknessFront").value); ok(tf === 1.5 || tf === 10, `stops at the box's limit (${tf})`); if (await steps() > n3) await undo();
  const c0 = await ev(() => { const c = Shell._test.vp().cams.slider; return [c.yaw, c.pitch]; }); { const h = await get("width"); await page.mouse.move(h.x, h.y); await page.mouse.down(); await page.mouse.up(); await settle(); ok(await steps() === n3, "a click on a handle changes nothing"); }

  console.log("4. Holes");
  l = await list(); const lk = l.find(h => h.id === "skidHole0"); ok(lk.locked && /skid/i.test(lk.locked), "Match skid: a hole is locked and says so"); await page.mouse.move(lk.x, lk.y); await page.waitForTimeout(80); ok(/From the skid/.test(await ev(() => document.getElementById("handleTip").hidden ? "" : document.getElementById("handleTip").textContent)), "on hover too");
  const k4 = await key(); await drag("skidHole0", 0, { by: [40, 0] }); ok(await key() === k4, "dragging it does nothing");
  await setv({ frameMountStyle: "integrated" }); await setv({ matchHoles: false }); l = await list(); const own = l.filter(h => /^intHole/.test(h.id) && !h.locked); ok(own.length === 2, `own frame bolts: ${l.filter(h => /Hole/.test(h.id)).map(h => h.name + (h.locked ? " locked" : ""))}`);
  const T = i => ev(i => { const P = SliderApp.last().P, m = SliderApp.holes().int[i], x = typeof m === "object" ? m.x : m; return P._sk.plc.toT(1, x, 0, 0)[0]; }, i);
  const h1 = own[1]; await cam(-0.6, 1.15, 330); const before = await full(); const hv = (await get(h1.id)).v; await drag(h1.id, hv + 14); const nv = (await get(h1.id)).v; ok(Math.abs(nv - hv - 14) < 0.51, `a frame bolt: ${hv} → ${nv}`); await undo(); ok(await full() === before, "undone exactly");
  const t0 = await T(0); await drag("front", 245); ok(Math.abs(await T(0) - t0) < 0.02, "the front end moves, the slider's own bolts stay on the frame"); await undo(); ok(await full() === before, "undone exactly");
  await setv({ frameMountStyle: "tab" }); l = await list(); ok(l.some(h => /^tabHole/.test(h.id)), `the standoff tab's holes: ${l.filter(h => /Hole/.test(h.id)).map(h => h.name + (h.locked ? " locked" : ""))}`);

  console.log("5. Slow and quick builds");
  await setv({ matchHoles: true, frameMountStyle: "integrated" }); let o = { during: () => ev(() => ({ n: Handles.outlines || 0, lines: document.querySelectorAll("#handleSvg polyline").length })) };
  await drag("rear", 250, o); ok(o.during.n > 0 && o.during.lines > 0, `Through-body: an outline while dragging (${JSON.stringify(o.during)})`); ok(await ev(() => !document.querySelector("#handleSvg polyline") && SliderApp.last().P.sliderLength === +document.getElementById("sl-sliderLength").value), "built when let go, the outline gone"); await undo();
  await setv({ frameMountStyle: "skid" }); o = { during: async () => { await page.waitForTimeout(250); return ev(() => [SliderApp.last().P.sliderLength, +document.getElementById("sl-sliderLength").value]); } };
  await drag("rear", 250, o); ok(o.during[0] === o.during[1] && o.during[0] > 240, `Match skid: rebuilt while dragging (${o.during})`); await undo();

  console.log("5b. The other end stays, whatever it is measured from"); // v0.39.0 code review
  const at = xs => ev(xs => { const P = SliderApp.last().P, plc = P._sk.plc; return xs.map(x => { const q = plc.toT(1, x === "L" ? P.sliderLength : x, 0, plc.vFlat === undefined ? plc.vRef : plc.vFlat); return [q[0], q[2]]; }); }, xs);
  const near = (a, b, t) => Math.hypot(a[0] - b[0], a[1] - b[1]) < (t || 0.06);
  for (const piv of ["skid", "rear", "front"]) for (const flip of [false, true]) {
    await setv({ pitch: 10, pitchPivot: piv }); await ev(f => { const e = document.getElementById("sl-skidFlip"); if (e && e.checked !== f) { e.checked = f; e.dispatchEvent(new Event("change", { bubbles: true })); } }, flip); await settle(); await cam(-0.6, 1.15, 330);
    for (const [end, stay] of [["rear", 0], ["front", 1]]) { const a = await at([0, "L"]), h = await drag(end, 250), b = await at([0, "L"]); if (!h) { ok(false, `${end} can't be seen`); continue; }
      ok(Math.abs(a[stay][0] - b[stay][0]) < 0.3 && Math.abs(a[stay][1] - b[stay][1]) < 1.2 /* Auto height, for the screw heads */ && !near(a[1 - stay], b[1 - stay], 5), `10° about the ${piv}${flip ? ", turned round" : ""}: ${end} end dragged, the other ${a[stay].map(x => x.toFixed(2))} → ${b[stay].map(x => x.toFixed(2))}`); await undo(); } }
  for (const [box, v] of [["bottomZ", 8], ["topZ", 30]]) for (const [piv, end, stay] of [["rear", "rear", 0], ["front", "front", 1], ["skid", "front", 1]]) { await setv({ pitch: -8, pitchPivot: piv, [box]: v }); const flip = await ev(() => document.getElementById("sl-skidFlip").checked), i = stay, a = await at([0, "L"]), h = await drag(end, 250), b = await at([0, "L"]);
    ok(h && (box === "topZ" || piv !== "skid" ? near(a[i], b[i]) : Math.abs(a[i][0] - b[i][0]) < 0.06) && !near(a[1 - i], b[1 - i], 5), `${box} typed, -8° about the ${piv}${flip ? ", turned round" : ""}: the other end ${a[i].map(x => x.toFixed(2))} → ${b[i].map(x => x.toFixed(2))}`); await undo(); }
  await setv({ bottomZ: "", topZ: "" });
  await setv({ pitch: 0, pitchPivot: "skid" }); await ev(() => { const e = document.getElementById("sl-skidFlip"); if (e && e.checked) { e.checked = false; e.dispatchEvent(new Event("change", { bubbles: true })); } }); await settle();
  const holeX = () => ev(() => { const P = SliderApp.last().P, H = SliderApp.holes(), t = +document.getElementById("sl-sliderLength").value; return H.body.map(x => P._sk.plc.toT(1, x, 0, 0)[0]); });
  await setv({ bodyMountHolesEnabled: true }); { const a = await holeX(); await drag("front", 250); const b = await holeX(); ok(a.length && a.every((x, i) => Math.abs(x - b[i]) < 0.02), `Match skid: the body holes stay on the truck (${a} → ${b})`); await undo(); } await setv({ bodyMountHolesEnabled: false });
  await setv({ frameMountStyle: "tab", matchHoles: false, mountTabLengthMode: "custom", mountTabLength: 120 }); await ev(() => { SliderApp.setHoles(Object.assign(SliderApp.holes(), { tab: [20, 90] })); }); await settle();
  const tabX = () => ev(() => { const P = SliderApp.last().P, s = CoreTab(P); return [20, 90].map((_, i) => { const m = SliderApp.holes().tab[i]; return P._sk.plc.toT(1, s + (m.x === undefined ? m : m.x), 0, 0)[0]; }); function CoreTab(P) { const L = P.sliderLength, l = P.mountTabLength; return L / 2 + P.mountTabOffsetX - l / 2; } });
  for (const end of ["front", "rear"]) { const a = await tabX(); await drag(end, 250); const b = await tabX(); ok(a.every((x, i) => Math.abs(x - b[i]) < 0.02), `a tab with its own length: its holes stay on the truck, ${end} end (${a} → ${b})`); await undo(); }
  await setv({ mountTabLengthMode: "full" });

  console.log("5c. Dragged out and back: what is built is what the boxes say");
  await setv({ matchHoles: true, frameMountStyle: "integrated" }); { const h = await get("width"), w0 = h.v; await page.mouse.move(h.x, h.y); await page.mouse.down(); await page.mouse.move(h.x + 20, h.y + 20, { steps: 3 }); await page.waitForTimeout(700);
    const mid = await ev(() => SliderApp.last().P.sliderWidth); await page.mouse.move(h.x, h.y, { steps: 2 }); await page.mouse.up(); await settle(); const r = await ev(() => [SliderApp.last().P.sliderWidth, +document.getElementById("sl-sliderWidth").value]); ok(mid !== w0 && r[0] === w0 && r[1] === w0, `out to ${mid} and back: built ${r[0]}, box ${r[1]}`); }
  await setv({ frameMountStyle: "skid" });

  console.log("6. The keyboard; the view still turns");
  const n6 = await steps(), k6 = await full(); await ev(() => document.querySelector('.hdl[data-h="width"]').focus()); for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowUp"); await page.keyboard.press("Shift+ArrowUp"); await settle();
  w = await ev(() => +document.getElementById("sl-sliderWidth").value); ok(Math.abs(w - 39.6) < 1e-6 && await steps() === n6 + 1, `three arrows and a fine one: 38 → ${w}, ${await steps() - n6} step`);
  ok(await ev(() => document.activeElement.dataset.h === "width" && /39\.6 mm/.test(document.activeElement.getAttribute("aria-valuetext"))), "the focus stays on it, and it reads its value"); await page.keyboard.press("Control+z"); await settle(); ok(await full() === k6, "Ctrl+Z from there");
  await page.keyboard.press("Tab"); ok(await ev(() => document.activeElement.classList.contains("hdl") && document.activeElement.dataset.h !== "width"), "Tab goes to the next one");
  const v = await ev(() => { const r = document.querySelector("#view").getBoundingClientRect(); return [r.left + 40, r.bottom - 60]; }); await page.mouse.move(v[0], v[1]); await page.mouse.down(); await page.mouse.move(v[0] + 60, v[1] - 20, { steps: 3 }); await page.mouse.up(); await settle();
  const c1 = await ev(() => { const c = Shell._test.vp().cams.slider; return [c.yaw, c.pitch]; }); ok(c1[0] !== c0[0] && await full() === k6, "a drag beside them turns the view and changes nothing");
  await ev(() => { document.getElementById("as-partSkid").checked = false; document.getElementById("as-partSkid").dispatchEvent(new Event("change", { bubbles: true })); }); await settle(); await ev(() => { const v = Shell._test.vp(); v.resetView("slider"); }); await settle(); l = await list(); ok(l.some(h => h.id === "rear") && !l.some(h => /height|place|pitch|front$/.test(h.id)), `no skid in the set: ${l.map(h => h.id).join(" ")}`);
  await round("width", 42, "no skid"); await round("rear", 220, "no skid");
  await ev(() => { const o = JSON.parse(JSON.stringify(Shell.fullState().slider)); o._ref = "body"; SliderApp.applyState(o); SliderApp.update(); }); await settle(); await ev(() => Shell._test.vp().resetView("slider")); await settle();
  { const inb = () => ev(() => { const S = Shell._test.vp().data.sliders.R; let a = 1e9, b = -1e9; for (let i = 1; i < S.length; i += 3) { a = Math.min(a, Math.abs(S[i])); b = Math.max(b, Math.abs(S[i])); } return [a, b]; });
    const a = await inb(), h = await get("width"); if (h && h.vis) { await drag("width", h.v + 8); const b = await inb(); ok(Math.abs(a[1] - b[1]) < 0.02 && Math.abs(a[0] - b[0] - 8) < 0.6, `fitted to the body: the dot is on the inboard side, which is what moves (${a} → ${b})`); await undo(); } else ok(false, "no width dot when fitted to the body"); }
  ok(errors.length === 0, `no page errors${errors.length ? ": " + errors.slice(0, 3).join(" / ") : ""}`);
  console.log(`\n${passes} passed, ${fails} failed`); await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
