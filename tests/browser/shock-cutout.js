#!/usr/bin/env node
/*
 * Browser checks for v0.25.1 (Shock_Cutout_Length_Width_Spec.md): Flatbed → Rear shocks → Cut-out size = Length × width.
 *  1. A saved design (shock clearance on, no size keys) opens as From the shock with its set ID.
 *  2. Switching fills the boxes from the auto openings (64 × 40.5, centre 18 / 58.25 on the fixture), the eye rows hide,
 *     the size rows show, the summary says sized by hand, and Undo puts it back.
 *  3. Typing a size moves the opening; Hood shows Hood height; One across hides Centre from centreline. No page errors.
 * Needs Playwright + Chromium:  node tests/browser/shock-cutout.js
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST_FILE = path.join(ROOT, "dist", "rock_slider_skid_designer.html"), DIST = "file://" + DIST_FILE;
const FX = JSON.parse(fs.readFileSync(path.join(ROOT, "tests", "flatbed", "fixtures", "shock-cutout-313.recipe.json"), "utf8"));
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
(async () => {
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } }); await offline(ctx, { theme: null });
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() !== "error") return; if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const ev = (f, a) => page.evaluate(f, a), settle = () => idle(page, 1500);
  await page.goto(DIST + "#cfg=" + Buffer.from(JSON.stringify(FX), "utf8").toString("base64"), { waitUntil: "load" });
  await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 });
  await ev(() => Shell._test.setTab("flatbed")); await settle(); await ev(() => TabKit.setMode("advanced")); await settle();
  await ev(() => document.querySelectorAll("#fb-pbody fieldset").forEach(f => f.classList.remove("collapsed"))); await page.waitForTimeout(300);
  const vis = (id) => ev((id) => { const e = document.getElementById(id); if (!e) return null; const r = e.closest(".row") || e; return !!(r.offsetParent) && !r.hidden; }, id);
  const state = () => ev(() => FlatbedApp.getState().shk);
  const note = () => ev(() => { const s = document.getElementById("fb-f-shk-size"); const fs = s && s.closest("fieldset"); return fs ? fs.textContent : ""; });
  console.log("1. saved design");
  let s = await state();
  ok(s.on && s.size === "auto", "opens as From the shock (" + s.size + ")");
  ok(await vis("fb-f-shk-x") && !(await vis("fb-f-shk-cutL")), "eye rows shown, size rows hidden");
  console.log("2. switch to Length × width");
  await page.selectOption("#fb-f-shk-size", "manual"); await settle();
  s = await state();
  ok(s.size === "manual" && s.cutL === 64 && s.cutW === 40.5 && s.cutX === 18 && s.cutY === 58.25, `filled from the auto openings (${s.cutL} × ${s.cutW}, ${s.cutX} / ${s.cutY})`);
  ok(!(await vis("fb-f-shk-x")) && !(await vis("fb-f-shk-gap")) && await vis("fb-f-shk-cutL") && await vis("fb-f-shk-cutY"), "eye and gap rows hidden, size rows shown");
  ok(/sized by hand|aren't used/.test(await note()) && /64 × 40\.5/.test(await note()), "summary gives the size and says the shocks aren't used");
  console.log("3. typing");
  await page.fill("#fb-f-shk-cutL", "50"); await page.dispatchEvent("#fb-f-shk-cutL", "change"); await settle();
  ok((await state()).cutL === 50, "typed length kept");
  ok(/50 × 40\.5/.test(await note()), "summary follows the typed length");
  await page.selectOption("#fb-f-shk-cover", "hood"); await settle();
  ok(await vis("fb-f-shk-hoodH"), "Hood shows Hood height");
  await page.selectOption("#fb-f-shk-span", "across"); await settle();
  ok(!(await vis("fb-f-shk-cutY")), "One across hides Centre from centreline");
  await page.selectOption("#fb-f-shk-size", "auto"); await settle();
  s = await state(); ok(s.size === "auto" && s.cutL === 50 && await vis("fb-f-shk-x"), "back to From the shock: eye rows again, typed numbers kept");
  ok(!errors.length, "no page errors " + errors.join(" | ").slice(0, 300));
  await browser.close();
  console.log(`${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
