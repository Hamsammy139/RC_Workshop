#!/usr/bin/env node
/*
 * v0.40.0 (Slider_Underside_and_Drag_Spec.md part C): pockets and grip grooves on the Sliders tab.
 *   1. off on a fresh page, on an older design and after Reset; the tag is as before
 *   2. on: watertight on both sides, the tag changes, the infill box and settings that do nothing don't change it
 *   3. undo, redo and a design read back give the same thing; the lines under the switches
 *   4. the files lie on the frame side, with the short side of each pocket along the bed; a dragged handle shows an outline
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

  const txt = id => ev(id => document.getElementById("sl-" + id).textContent, id), tag = () => ev(() => Shell._test.tag()), built = () => ev(() => { const b = SliderApp.last(), M = SliderApp.core.manifoldReport; return { ok: M(b.world).ok && M(b.mirrored).ok, cells: (b.built.cells || []).length, grooves: (b.built.grooves || []).length, tris: b.world.length / 9 }; });
  const val = id => ev(id => { const e = document.getElementById("sl-" + id); return e.type === "checkbox" ? e.checked : e.value; }, id), off = id => ev(id => document.getElementById("sl-" + id).disabled, id);
  await ev(() => Shell._test.setTab("slider")); await settle();

  console.log("1. Off to start with");
  const t0 = await tag(), b0 = await built(), k0 = await full(); ok(!(await val("pocketsOn")) && !(await val("groovesOn")) && b0.cells === 0 && b0.grooves === 0, "a fresh slider has neither");
  ok(await off("pocketSkin") && await off("pocketInfill"), "the settings are greyed"); ok(/often add plastic/.test(await txt("pocketInfo")), "and the line says what pockets do to the weight");
  await setv({ pocketSkin: 4, pocketInfill: 40 }); ok(await tag() === t0, "settings that do nothing leave the tag alone"); await setv({ pocketSkin: 3, pocketInfill: 15 });

  console.log("2. On");
  await setv({ pocketsOn: true }); let b = await built(); const t1 = await tag(); ok(b.ok && b.cells >= 5 && t1 !== t0, `pockets: ${b.cells}, watertight on both sides, tag ${t0} → ${t1}`); ok(!(await off("pocketSkin")), "the settings are live");
  const line = await txt("pocketInfo"); ok(/^\d+ pockets, [\d.]+ to [\d.]+ mm deep\. Estimate at 15 % infill: [\d.]+ cm³ more plastic per slider\. They save above about \d+ %/.test(line), line);
  await setv({ pocketInfill: 100 }); ok(/less plastic/.test(await txt("pocketInfo")) && await tag() === t1, `solid, they save, and the tag stays: ${await txt("pocketInfo")}`); await setv({ pocketInfill: 15 });
  await setv({ groovesOn: true }); b = await built(); const t2 = await tag(); ok(b.ok && b.grooves >= 1 && t2 !== t1, `grooves: ${b.grooves}, watertight, tag ${t2}`); ok(await txt("grooveInfo") === "Grooves hold the truck on the rock. They work against sliding off.", "and what they do is said");
  ok(await ev(() => /pockets/.test(document.querySelector("#sl-secBodyType .secsum").textContent) && /grooves/.test(document.querySelector("#sl-secRockFace .secsum").textContent)), "the folded sections name them");
  for (const m of [{ frameMountStyle: "integrated" }, { undersideShape: "flat" }, { strapSlotsEnabled: true, strapSlotSide: "L" }, { frameMountStyle: "skid" }, { flatBody: true, flatThickness: 8 }]) { await setv(m); b = await built(); ok(b.ok && b.cells > 0, `${JSON.stringify(m)}: ${b.cells} pockets, ${b.grooves} grooves, watertight`); }
  await setv({ flatThickness: 3.5 }); ok(/No room/.test(await txt("pocketInfo")), "too thin: it says so"); await setv({ flatBody: false, undersideShape: "curved", strapSlotsEnabled: false, strapSlotSide: "both" });
  await setv({ taperOrientation: "toward" }); ok(/Away from rocks/.test(await txt("grooveInfo")), "deep side outboard: no grooves, and why"); await setv({ taperOrientation: "away" });

  console.log("3. Undo, and a design read back");
  await setv({ pocketSkin: 2 }); const k = await full(), tk = await tag(), n = (await built()).tris; await setv({ pocketsOn: false }); await undo(); ok(await full() === k && await tag() === tk && (await built()).tris === n, "undo puts the pockets back exactly"); await redo(); ok(!(await val("pocketsOn")), "redo"); await undo();
  const design = await ev(() => JSON.parse(JSON.stringify(SliderApp.getState()))); await page.click("#sl-reset"); await settle(); ok(!(await val("pocketsOn")) && !(await val("groovesOn")) && await val("pocketSkin") === "3", "Reset turns both off");
  await ev(o => { SliderApp.applyState(o); SliderApp.update(); }, design); await settle(); ok((await built()).tris === n && await val("pocketSkin") === "2", "the saved design builds the same slider");
  await ev(o => { const q = Object.assign({}, o); for (const i of Object.keys(q)) if (/^pocket|^grooves/.test(i)) delete q[i]; SliderApp.applyState(q); SliderApp.update(); }, design); await settle(); b = await built(); ok(b.cells === 0 && b.grooves === 0, "a design from before has neither");
  await ev(o => { SliderApp.applyState(o); SliderApp.update(); }, design); await settle();

  console.log("4. The files; dragging");
  { const f = await ev(() => { const p = SliderApp.last(), c = p.built.cells; const q = Shell._test.sliderPos ? Shell._test.sliderPos("R") : null; let a = 1e9, z = -1e9; if (q) for (let i = 2; i < q.length; i += 3) { a = Math.min(a, q[i]); z = Math.max(z, q[i]); } return { h: q ? z - a : null, w: p.P.sliderWidth, x: Math.max(...c.map(k => k.x1 - k.x0)), u: Math.max(...c.map(k => k.u1 - k.u0)) }; });
    ok(f.x <= 14.001, `${f.x.toFixed(1)} mm along the slider, ${f.u.toFixed(1)} across`); if (f.h !== null) ok(f.h > f.w, `the file stands on the frame side: ${f.h.toFixed(1)} tall for a ${f.w} wide slider`); }
  { const h = await get("rear"), L0 = h.v; await page.mouse.move(h.x, h.y); await page.mouse.down(); await page.mouse.move(h.x - 14, h.y - 14, { steps: 4 }); const lines = await ev(() => document.querySelectorAll("#handleSvg polyline").length); await page.mouse.up(); await settle(); const v = await ev(() => [SliderApp.last().P.sliderLength, +document.getElementById("sl-sliderLength").value]);
    ok(lines > 0 && v[0] === v[1] && v[0] !== L0, `an outline while dragging, then the build: ${L0} → ${v[0]}`); ok((await built()).ok, "watertight"); }
  ok(errors.length === 0, `no page errors${errors.length ? ": " + errors.slice(0, 3).join(" / ") : ""}`);
  console.log(`\n${passes} passed, ${fails} failed`); await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
