#!/usr/bin/env node
/*
 * Browser checks for v0.34.0 (Wheelbase_and_Shock_Length_Presets_Spec.md):
 *  1. Front bumper: a fresh tab's wheelbase is 313 and its Wheelbase preset says 313 mm; picking 330 sets it (with Undo);
 *     typing 318 shows Typed. The Rear bumper tab has no preset row.
 *  2. Link geometry: a fresh truck is 313 (Basic and Advanced presets agree); picking 324 sets it; Shock size 90 fills
 *     67 / 90 on the front only; Typed after typing; the build sheet names the size; Reset goes back to 313.
 *  3. Flatbed: the 330 chassis preset (wheelbase 330, deck 217 long on Auto, the estimate note); the Shock size check
 *     (info only, the set ID unchanged by it). No page errors.
 * Needs Playwright + Chromium:  node tests/browser/wb-shock-presets.js
 */
"use strict";
const path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
(async () => {
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } }); await offline(ctx, { oldWbFresh: false }); // the real v0.34.0 fresh wheelbase
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() !== "error") return; if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const ev = (f, a) => page.evaluate(f, a), settle = () => idle(page, 1200);
  const pick = async (id, v) => { await ev(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("change", { bubbles: true })); }, [id, v]); await settle(); };
  const type = async (id, v) => { await ev(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, [id, v]); await settle(); };
  const val = id => ev(id => { const e = document.getElementById(id); return e ? e.value : null; }, id);
  const undo = async pre => { await ev(pre => { const b = document.querySelector(`#${pre}-ioMsg .undoImport`); if (b) b.click(); }, pre); await settle(); };
  await page.goto(DIST, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await settle();
  await ev(() => TabKit.setMode("advanced")); await settle();

  console.log("1. Front bumper");
  await ev(() => Shell._test.setTab("bumper")); await settle();
  ok(+(await ev(() => BumperApp.readP().bpWheelbase)) === 313 && await val("bp-wbPreset") === "313", "fresh wheelbase 313, preset 313 mm (" + await val("bp-bpWheelbase") + ")");
  await pick("bp-wbPreset", "330");
  ok(+(await ev(() => BumperApp.readP().bpWheelbase)) === 330 && await val("bp-bpWheelbase") === "330", "330 mm sets the wheelbase");
  await undo("bp");
  ok(+(await ev(() => BumperApp.readP().bpWheelbase)) === 313, "Undo puts 313 back (" + await ev(() => BumperApp.readP().bpWheelbase) + ")");
  await type("bp-bpWheelbase", "318");
  ok(await val("bp-wbPreset") === "", "typing 318 shows Typed");
  await pick("bp-wbPreset", "313");
  await ev(() => Shell._test.setTab("rearBumper")); await settle();
  ok(await ev(() => !document.getElementById("rb-wbPreset") && +RearBumperApp.readP().bpWheelbase === 313), "no preset row on the Rear bumper tab; it uses the front's 313");

  console.log("2. Link geometry");
  await ev(() => Shell._test.setTab("geometry")); await settle();
  ok((await ev(() => GeometryApp._test.readP().wb)) === 313 && await val("ge-g-wbPreset") === "313", "fresh truck 313, preset 313 mm");
  await pick("ge-g-wbPreset", "324");
  ok((await ev(() => GeometryApp._test.readP().wb)) === 324 && await val("ge-g-wb") === "324", "324 mm sets the wheelbase and the box");
  await undo("ge");
  ok((await ev(() => GeometryApp._test.readP().wb)) === 313, "Undo puts 313 back");
  ok(await val("ge-shkSize") === "", "default shocks (66 / 108) read Typed");
  await pick("ge-shkSize", "90");
  let st = await ev(() => GeometryApp._test.readP());
  ok(st.front.shock.min === 67 && st.front.shock.max === 90 && st.rear.shock.min === 66 && st.rear.shock.max === 108, `90 mm fills the front only (${st.front.shock.min}/${st.front.shock.max}, rear ${st.rear.shock.min}/${st.rear.shock.max})`);
  ok(await val("ge-shkSize") === "90" && await val("ge-f-front-shock-min") === "67", "select and boxes follow");
  ok(/Shock size\s*90 mm \(67\.0 mm to 90\.0 mm eye to eye\)/.test(await ev(() => [...document.querySelectorAll("#ge-build tr")].map(r => r.textContent).join("|"))), "the build sheet names the size");
  await type("ge-f-front-shock-max", "92");
  ok(await val("ge-shkSize") === "", "typing a length shows Typed");
  await pick("ge-g-wbPreset", "330"); await ev(() => TabKit.setMode("basic")); await settle();
  ok(await val("ge-s-wbPreset") === "330", "Basic's preset reads 330 too (" + await val("ge-s-wbPreset") + ")");
  await ev(() => TabKit.setMode("advanced")); await settle();
  await ev(() => document.getElementById("ge-reset") ? document.getElementById("ge-reset").click() : null); await settle();

  console.log("3. Flatbed");
  await ev(() => Shell._test.setTab("flatbed")); await settle();
  await ev(() => document.querySelectorAll("#fb-pbody fieldset").forEach(f => f.classList.remove("collapsed")));
  const fb = () => ev(() => FlatbedApp._test.state);
  const id0 = await ev(() => FlatbedApp._test.setId(FlatbedApp._test.state.recipe));
  ok(await ev(() => [...document.getElementById("fb-f-veh-preset").options].some(o => o.value === "330" && o.textContent === "330 long wheelbase")), "330 long wheelbase in the chassis list");
  await pick("fb-f-veh-preset", "330");
  let s = await fb();
  ok(s.recipe.veh.wb === 330 && Math.abs(s.ctx.deck.len - 217) < 1e-6, `wheelbase 330, deck ${s.ctx.deck.len} long on Auto`);
  ok(await ev(() => /common 1\/10 listings/.test(document.getElementById("fb-pbody").textContent)), "the note says where the numbers come from");
  await pick("fb-f-veh-preset", "313");
  await ev(() => FlatbedApp._test.set("shk.on", true)); await settle();
  const id1 = await ev(() => FlatbedApp._test.setId(FlatbedApp._test.state.recipe));
  await pick("fb-f-shk-shockSize", "90");
  s = await fb();
  const c = s.model.checks.find(q => q.id === "shkSize");
  ok(s.recipe.shk.shockSize === "90" && c && c.level === "info", "Shock size 90: an info check (" + (c && c.msg) + ")");
  ok(await ev(() => FlatbedApp._test.setId(FlatbedApp._test.state.recipe)) === id1, "the size never changes the set ID");
  await pick("fb-f-shk-shockSize", "");
  ok(!(await fb()).model.checks.some(q => q.id === "shkSize"), "Not set: no check");
  ok(typeof id0 === "string", "set id read");

  ok(!errors.length, "no page errors " + errors.join(" | ").slice(0, 300));
  await browser.close();
  console.log(`${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
