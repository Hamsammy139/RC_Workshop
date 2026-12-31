#!/usr/bin/env node
/*
 * v0.39.0 (Slider_Underside_and_Drag_Spec.md part B): the 50-step undo and redo.
 *   1. the list itself (src/shell/history.js, no page): steps, folding, typing, holds, the 50 limit, a new change drops the redo
 *   2. Skid / Sliders: edits undo and redo to exactly the same design and set tag; Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z; not in a box
 *   3. one slider drag = one step; quick typing in one box = one step; a click on another control = another step
 *   4. Reset, a preset, a quick build and an import are steps; the message's Undo link does the same; Redo brings them back
 *   5. every other tab: one change, undone and redone; an undo made from another tab opens the tab it changes
 *   6. a random walk over several tabs, all the way back and all the way forward; nothing about it in the link
 */
"use strict";
const path = require("path"), ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };

function unit() {
  console.log("1. The list");
  const { makeHistory, HIST_MAX } = require(path.join(ROOT, "src", "shell", "history.js"));
  let st = { a: 0, v: 0 }, t = 0, changes = 0;
  const H = makeHistory({ read: () => Object.assign({}, st), keyOf: s => String(s.a), restore: s => { st = s; }, changed: () => { changes++; }, now: () => t });
  H.start(); ok(H.undo() === null && H.redo() === null, "nothing to undo or redo at the start");
  const el = {}, el2 = {}, set = (a, e, dt) => { t += dt === undefined ? 5000 : dt; H.edit({ label: "A " + a, tab: "x", el: e }); st = { a, v: st.v }; H.note(st); };
  set(1, el); set(2, el2); ok(H.peek().steps === 2 && H.peek().undo === "A 2", "two edits, two steps");
  ok(H.undo().label === "A 2" && st.a === 1 && H.peek().redo === "A 2", "undo"); ok(H.redo() && st.a === 2, "redo");
  st = { a: 2.5, v: 0 }; H.note(st); ok(H.peek().steps === 2, "a value that settles by itself joins its step"); H.undo(); H.redo(); ok(st.a === 2.5, "and comes back settled");
  st = { a: 2.5, v: 9 }; H.edit({ label: "view", tab: "x" }); H.note(st); ok(H.peek().steps === 2, "a view-only change is no step");
  set(3, el); set(4, el, 300); set(5, el, 300); ok(H.peek().steps === 3, "quick typing in one box: one step"); H.undo(); ok(st.a === 2.5, "undone at once");
  set(6, el); set(2.5, el, 200); ok(H.peek().steps === 2, "typed back to where it was: no step");
  set(7, el); H.split(); set(8, el, 100); ok(H.peek().steps === 4, "touching something else in between splits it");
  H.undo(); set(9, el); ok(H.peek().redo === null && H.peek().steps === 4, "a new change drops the redo");
  H.hold(true); for (const a of [10, 11, 12]) set(a, el); ok(H.peek().steps === 4, "nothing is a step while it is held"); H.hold(false); H.note(st); ok(H.peek().steps === 5 && H.undo() && st.a === 9, "let go: one step");
  H.before({ a: 9, v: 0 }, { label: "Reset", tab: "x" }); st = { a: 0, v: 0 }; H.note(st); ok(H.peek().undo === "Reset", "an action's own name"); H.undo(); ok(st.a === 9, "back before the action");
  for (let i = 0; i < 70; i++) set(100 + i, el); ok(H.peek().steps === HIST_MAX && HIST_MAX === 50, `the last ${HIST_MAX} are kept`);
  let n = 0; while (H.undo()) n++; ok(n === 50 && st.a === 119, "50 steps back"); n = 0; while (H.redo()) n++; ok(n === 50 && st.a === 169, "and forward");
}

(async () => {
  unit();
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch(), ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } }); await offline(ctx, { oldUnderside: false });
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { if (m.type() === "error" && !/fonts\.g|ERR_|Failed to load/.test(m.text())) errors.push(m.text()); });
  await page.goto(DIST, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 });
  const settle = () => idle(page), ev = (f, a) => page.evaluate(f, a);
  await settle();
  const tab = async t => { await ev(t => Shell._test.setTab(t), t); await settle(); };
  const key = () => ev(() => Shell._hist.peek().key), peek = () => ev(() => { const p = Shell._hist.peek(); return { undo: p.undo, redo: p.redo, steps: p.steps, at: p.at, tag: Shell._test.tag(), tab: Shell._test.getTab() }; });
  const setv = async (id, v) => { await ev(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, [id, v]); await settle(); };
  const val = id => ev(id => document.getElementById(id).value, id);
  const blur = () => ev(() => { if (document.activeElement) document.activeElement.blur(); });
  const undo = async () => { await page.click("#histUndo"); await settle(); }, redo = async () => { await page.click("#histRedo"); await settle(); };

  console.log("2. Undo and redo on the Skid and Sliders tabs, the keys");
  let p = await peek(); ok(p.steps === 0 && await ev(() => document.getElementById("histUndo").disabled && document.getElementById("histRedo").disabled), `a fresh page has nothing to undo (${JSON.stringify(p)})`);
  const k0 = await key(), t0 = p.tag;
  await setv("sk-lenX", 60); const k1 = await key(); await tab("slider"); await setv("sl-sliderLength", 200); const k2 = await key(); p = await peek(); const t2 = p.tag;
  ok(p.steps === 2 && k0 !== k1 && k1 !== k2, `two edits on two tabs: two steps (${JSON.stringify(p)})`);
  ok(/^Undo: .*ength/.test(await ev(() => document.getElementById("histUndo").title)), `the button says what it undoes: "${await ev(() => document.getElementById("histUndo").title)}"`);
  await undo(); ok(await key() === k1 && +(await val("sl-sliderLength")) !== 200, "undo: the slider's length is back"); ok(/^Undone: /.test(await ev(() => document.getElementById("sl-ioMsg").textContent)), "the message line says so");
  await undo(); p = await peek(); ok(await key() === k0 && p.tag === t0 && p.tab === "skid", `undo again: the fresh page and its tag, on the Skid tab (${JSON.stringify(p)})`);
  await redo(); await redo(); p = await peek(); ok(await key() === k2 && p.tag === t2 && p.tab === "slider", "redo twice: the same design, tag and tab");
  await blur(); await page.keyboard.press("Control+z"); await settle(); ok(await key() === k1, "Ctrl+Z");
  await page.keyboard.press("Control+y"); await settle(); ok(await key() === k2, "Ctrl+Y");
  await page.keyboard.press("Control+z"); await settle(); await page.keyboard.press("Control+Shift+z"); await settle(); ok(await key() === k2, "Ctrl+Shift+Z");
  await page.focus("#sl-sliderLength"); await page.keyboard.press("Control+z"); await settle(); ok(await key() === k2, "in a box the keys leave the page's steps alone");

  console.log("3. What counts as one step");
  let n = (await peek()).steps;
  await page.focus("#sl-sliderWidth"); await page.keyboard.press("Control+a"); await page.keyboard.type("41.5", { delay: 40 }); await settle(); p = await peek(); ok(p.steps === n + 1, `typing 41.5: one step (${p.steps - n})`);
  await blur(); await undo(); ok(await key() === k2, "undone in one go"); await redo();
  const rng = await ev(() => { const r = document.getElementById("sl-sliderLength").closest(".nrPair").querySelector("input[type=range]"); r.scrollIntoView({ block: "center" }); const b = r.getBoundingClientRect(); return { x: b.left, y: b.top + b.height / 2, w: b.width }; });
  n = (await peek()).steps; await page.mouse.move(rng.x + rng.w * 0.5, rng.y); await page.mouse.down();
  for (let i = 1; i <= 4; i++) { await page.mouse.move(rng.x + rng.w * (0.5 + 0.06 * i), rng.y); await page.waitForTimeout(550); }
  await page.mouse.up(); await settle(); p = await peek(); ok(p.steps === n + 1, `one drag of a slider over 2 s: one step (${p.steps - n})`);
  await undo(); ok(+(await val("sl-sliderLength")) === 200, "and one undo takes it back");

  console.log("4. Reset, presets, quick builds, imports; the message's Undo link");
  const kA = await key(); await page.click("#sl-reset"); await settle(); const kR = await key(); ok(kR !== kA && !!(await ev(() => document.querySelector("#sl-ioMsg .undoImport"))), "Reset, with its Undo link");
  await page.click("#sl-ioMsg .undoImport"); await settle(); ok(await key() === kA, "the link undoes it"); await redo(); ok(await key() === kR, "Redo resets again"); await undo();
  await ev(() => { const s = document.getElementById("sl-quickBuild"); s.value = [...s.options].find(o => /Tapered Rail/.test(o.text)).value; s.dispatchEvent(new Event("change", { bubbles: true })); }); await settle(); const kQ = await key();
  ok(kQ !== kA, "a quick build"); await undo(); ok(await key() === kA, "undone"); await redo(); ok(await key() === kQ, "redone"); await undo();
  const file = await ev(() => JSON.stringify({ format: "rssd-design", formatVersion: 1, kind: "set", app: "x", version: APP_VERSION, design: Object.assign(Shell.fullState(), { skid: Object.assign(SkidApp.getState(), { lenX: 71 }) }) }));
  const r = await ev(t => Shell.importText(t, "f.json", document.getElementById("sl-ioMsg")), file); await settle(); const kI = await key(); ok(r.ok && kI !== kA, `an import: ${r.msg}`);
  await undo(); ok(await key() === kA, "undone"); await redo(); ok(await key() === kI, "redone");
  const bad = await ev(() => Shell.importText("{\"format\":\"rssd-design\",\"formatVersion\":1,\"kind\":\"bumper\",\"design\":{\"foo\":1}}", "bad.json", document.getElementById("sl-ioMsg"))); await settle(); const pB = await peek(); ok(!bad.ok && await key() === kI, "a bad file makes no step");
  await setv("sl-sliderWidth", 39); ok((await peek()).steps === pB.steps + 1, "and the next edit is one step");

  console.log("5. Every other tab");
  const EDIT = { bumper: ["bp-bpRailL", 50], rearBumper: ["rb-bpRailL", 50], flatbed: null, accessories: ["ac-f-size-x", 33], bodyMount: ["bm-W", 21], batteryTray: ["bt-battLength", 80], standoff: ["so-lenL", 31], links: ["lk-totalLen", 111], geometry: null, bodyKit: ["bk-barS", 80], plate: ["pl-plateW", 150], gear: ["gr-z1", 23], gearing: ["gx-kv", 2200], weight: ["wt-fl", 1111], railSaddle: ["rs-rsRailT_f", 4] };
  for (const t of Object.keys(EDIT)) {
    await tab(t); const a = await key(), s0 = (await peek()).steps;
    const did = await ev(([t, e]) => { // the given box, or the first number box in the tab that changes the design
      const pane = document.getElementById({ bumper: "bp", rearBumper: "rb", flatbed: "fb", accessories: "ac", bodyMount: "bm", batteryTray: "bt", standoff: "so", links: "lk", geometry: "ge", plate: "pl", gear: "gr", gearing: "gx", weight: "wt", bodyKit: "bk", railSaddle: "rs" }[t] + "-app");
      let el = e && document.getElementById(e[0]), v = e && e[1];
      if (!el) { el = [...pane.querySelectorAll("input[type=number]")].find(x => !x.disabled && x.offsetParent && x.value !== "" && !/cv|uc|Target/.test(x.id)); if (el) v = +el.value + (+el.step || 1); }
      if (!el) return null; el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); el.dispatchEvent(new Event("blur")); return el.id || el.name || "box"; }, [t, EDIT[t]]);
    await settle(); const b = await key(), q = await peek();
    ok(did && a !== b && q.steps === Math.min(50, s0 + 1), `${t}: ${did} changed, one step (${q.steps - s0})`);
    await undo(); ok(await key() === a, `${t}: undone`); await redo(); ok(await key() === b, `${t}: redone`);
  }
  await tab("skid"); const last = await peek(); await undo(); ok((await peek()).tab === "railSaddle", `an undo from the Skid tab opens the tab it changes (${last.undo}: ${(await peek()).tab})`); await redo();

  console.log("5b. The drawings, an emptied list"); // v0.39.0 code review
  for (const [t, id] of [["skid", "sk-planCv"], ["bumper", "bp-planCv"]]) { await tab(t); const a = await key(), s0 = (await peek()).at; await ev(id => document.getElementById(id).scrollIntoView({ block: "center" }), id);
    const spots = await ev(id => { const r = document.getElementById(id).getBoundingClientRect(), o = []; for (let y = 0.1; y < 0.95; y += 0.05) for (let x = 0.1; x < 0.95; x += 0.05) o.push([r.left + r.width * x, r.top + r.height * y]); return o; }, id);
    const was = await ev(t => JSON.stringify(Shell.fullState()[t]), t); let hit = null; for (const [x, y] of spots) { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 7, y + 5, { steps: 2 }); await page.mouse.up(); await page.waitForTimeout(60); if (await ev(([t, w]) => JSON.stringify(Shell.fullState()[t]) !== w, [t, was])) { hit = [x, y]; break; } }
    await settle(); const b = await key(); ok(hit && a !== b && (await peek()).at === s0 + 1, `${t}: a drag on the drawing is one step (${(await peek()).at - s0}, ${(await peek()).undo})`); await undo(); ok(await key() === a, `${t}: undone`); await redo(); ok(await key() === b, `${t}: redone`); }
  await tab("slider"); await ev(() => { SliderApp.setHoles(Object.assign(SliderApp.holes(), { body: [] })); Shell._hist.edit({ label: "none", tab: "slider" }); }); await settle(); { const a = await key(); await ev(() => { SliderApp.setHoles(Object.assign(SliderApp.holes(), { body: [40] })); Shell._hist.edit({ label: "one", tab: "slider" }); }); await settle();
    ok(await key() !== a, "a body hole added"); await undo(); ok(await key() === a && await ev(() => SliderApp.holes().body.length === 0), "undone to an empty list"); await redo(); }

  console.log("6. All the way back and forward");
  const keys = []; let c = await peek(); keys[c.at] = await key(); while ((await peek()).at > 0) { await undo(); keys[(await peek()).at] = await key(); }
  ok(keys[0] === k0 && (await peek()).tag === t0, "back to the fresh page, step by step");
  let same = 0; while ((await peek()).redo !== null) { await redo(); if (await key() === keys[(await peek()).at]) same++; else { const p = keys[(await peek()).at] || "", q = await key(); let i = 0; while (p[i] === q[i]) i++; console.log("    differs at", (await peek()).at, (await peek()).undo, p.slice(i - 60, i + 60), "|", q.slice(i - 60, i + 60)); } } c = await peek(); ok(same === c.steps && c.at === c.steps, `forward again: ${same} of ${c.steps} steps the same`);
  ok(await ev(() => !/hist/i.test(JSON.stringify(Shell.fullState())) && !Object.keys(localStorage).some(k => /hist|undo/i.test(k))), "nothing of it in the link or the browser's storage");
  ok(errors.length === 0, `no page errors${errors.length ? ": " + errors.slice(0, 3).join(" / ") : ""}`);
  console.log(`\n${passes} passed, ${fails} failed`);
  await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
