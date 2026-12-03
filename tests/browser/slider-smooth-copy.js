#!/usr/bin/env node
/*
 * Browser checks for v0.3.8 Smooth copy (Slider tab -> Placement on the skid -> Copy the skid's bottom),
 * on the reference set of 2026-11-07 (through-body 120 mm slider, 52.5 mm skid with 40-degree ramps, pitch +7.91).
 * Needs Playwright + Chromium:  node tests/browser/slider-smooth-copy.js
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const OLD = "file://" + path.join(ROOT, "backups", "rock_slider_skid_designer_v0.3.7_pre-smooth-copy.html");
const CFG = fs.readFileSync(path.join(__dirname, "fixtures", "saved-copy-2026-11-07.cfg"), "utf8").trim();
const OUT = path.join(__dirname, "out"); fs.mkdirSync(OUT, { recursive: true });
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };

(async () => {
  const { chromium } = require("playwright");
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch(); // the shared browser under tests/run-all.js (T4)
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } }); await offline(ctx);
  const errors = [];
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { if (m.type() !== "error") return; const t = m.text(); if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async url => { await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 400); };
  const settle = ms => idle(page, ms || 1800);
  const setVal = (id, v, ev) => page.evaluate(([id, v, ev]) => { const e = document.getElementById(id); if (e.type === "checkbox") e.checked = !!v; else e.value = v; e.dispatchEvent(new Event(ev || "change", { bubbles: true })); }, [id, v, ev]);
  const click = id => page.evaluate(id => document.getElementById(id).dispatchEvent(new MouseEvent("click", { bubbles: true })), id);
  const chain = () => page.evaluate(() => Shell._test.assemblyData().chain.list.map(x => x.lvl + ": " + x.msg));
  const cp = () => page.evaluate(() => { const c = SliderApp.last().P._copy; return c ? { smooth: !!c.smooth, radius: c.radius, reached: c.reached, hug: c.hug, mode: c.mode, gave: c.gave, conflicts: c.conflicts } : null; });
  const text = id => page.evaluate(id => document.getElementById(id).textContent, id);
  const hidden = id => page.evaluate(id => { const e = document.getElementById(id); return !e || e.hidden || !!e.closest("[hidden]"); }, id);

  console.log("1. v0.3.7 gives the reference tag and slider bytes for the reference set");
  await open(OLD + "#cfg=" + CFG); await settle();
  const ref = await page.evaluate(() => ({ tag: Shell._test.tag(), n: SliderApp.last().world.length, sum: Array.from(SliderApp.last().world).reduce((a, v, i) => (a + v * ((i % 97) + 1)) % 1e9, 0) }));

  console.log("2. v0.3.8 opens it in Exact: same tag, same bytes, the older-copy notice");
  await open(DIST + "#cfg=" + CFG); await settle();
  const ex = await page.evaluate(() => ({ tag: Shell._test.tag(), n: SliderApp.last().world.length, sum: Array.from(SliderApp.last().world).reduce((a, v, i) => (a + v * ((i % 97) + 1)) % 1e9, 0), mode: Link.st.copyMode }));
  ok(ex.tag === ref.tag, `same set tag as v0.3.7 (${ex.tag} vs ${ref.tag})`);
  ok(ex.n === ref.n && Math.abs(ex.sum - ref.sum) < 1e-3, "slider mesh identical to v0.3.7");
  ok(ex.mode === "exact" && !(await hidden("sl-copyBox")) && (await hidden("sl-copySmoothBox")), "Copy style shows Exact (older); the smooth controls are hidden");
  let ch = await chain();
  ok(ch.some(x => /older Exact copy/.test(x)), "status: built with the older Exact copy, Smooth offered");
  ok(ch.some(x => /doesn't allow for the pitch/.test(x)), "status: the pitched Exact copy's real gap is reported (the readout is now true for a pitched slider)");
  await page.evaluate(() => Shell._test.setTab("slider")); await settle(600);
  await page.screenshot({ path: path.join(OUT, "smooth-copy-exact-v0.3.8.png") });

  console.log("3. Copy style: Smooth -> Ultra smooth defaults, new tag, the bolt-A note");
  await setVal("sl-copyMode", "smooth"); await settle(2500);
  let c = await cp();
  ok(c && c.smooth && c.radius === 30 && c.hug === 40 && c.mode === "taper", "Smooth copy with R 30, ramps 40 %, taper to the tips");
  ok(!(await hidden("sl-copySmoothBox")) && (await hidden("sl-copyBlendRow")), "smooth controls shown; Copy blend hidden (only for Keep own shape)");
  const tagS = await page.evaluate(() => Shell._test.tag()); ok(tagS !== ex.tag, "the set tag changes");
  ch = await chain();
  ok(ch.some(x => /near bolt A the bend tightens/.test(x)), "status names bolt A's head pocket as what tightens a bend");
  ok(/bends ≥ R/.test(await text("sl-copyInfo")), "the copy readout line is filled in");
  const ultraActive = await page.evaluate(() => document.querySelector('#sl-copyPresets button[data-preset="ultra"]').classList.contains("active"));
  ok(ultraActive, "the Ultra smooth preset button shows as active");

  console.log("4. Lower until smooth, then Undo");
  const bz0 = await page.evaluate(() => Link.st.bottomZ);
  await click("sl-copyLower"); await page.waitForFunction(() => !/Searching/.test(document.getElementById("sl-copyInfo").textContent), null, { timeout: 120000 }); await settle(2500);
  c = await cp(); const bz1 = await page.evaluate(() => Link.st.bottomZ);
  ok(typeof bz1 === "number" && bz1 < -1.5 && bz1 > -4 && c.reached >= 30 && !c.gave && !c.conflicts, `Lower until smooth sets Slider height ${bz1} and every bend reaches R 30`);
  ch = await chain(); ok(!ch.some(x => /bend tightens/.test(x)), "the bend warning is gone");
  await page.screenshot({ path: path.join(OUT, "smooth-copy-lowered-v0.3.8.png") });
  const nm = await page.evaluate(() => Shell._test.sliderFile ? Shell._test.sliderFile("L") : "");
  ok(/_cpS30h40t(_|\.stl$)/.test(nm), `slider file name carries the cp token (${nm})`); // v0.7.0: no material after it
  const bom = await page.evaluate(() => Shell._test.bomText([], Shell._test.assemblyData()));
  ok(/Slider bottom copies the skid over x .* \(smooth, R 30, ramps 40 %, tapers to the tips/.test(bom), "BOM line for the smooth copy");
  const hash = await page.evaluate(() => Shell._test.linkHash());
  await click("sl-copyLowerUndo"); await settle(2500);
  ok(JSON.stringify(await page.evaluate(() => Link.st.bottomZ)) === JSON.stringify(bz0), "Undo puts Slider height back");

  console.log("5. Presets, link round trip");
  await page.evaluate(() => document.querySelector('#sl-copyPresets button[data-preset="close"]').click()); await settle(2500);
  c = await cp(); ok(c.radius === 6 && c.hug === 100, "Follow closely: R 6, ramps 100 %");
  await page.evaluate(() => document.querySelector('#sl-copyPresets button[data-preset="ultra"]').click()); await settle(2500);
  await open(DIST + hash); await settle(2500);
  const rt = await page.evaluate(() => ({ tag: Shell._test.tag(), mode: Link.st.copyMode, r: Link.st.copyRadius, hug: Link.st.copyHug }));
  ok(rt.mode === "smooth" && rt.r === 30 && rt.hug === 40 && typeof (await page.evaluate(() => Link.st.bottomZ)) === "number", "the saved link reopens as the smooth, lowered set");

  console.log("6. Smooth shading is display only; untick/retick gives Smooth");
  const w1 = await page.evaluate(() => Array.from(SliderApp.last().world.slice(0, 900)).join(","));
  await setVal("as-smoothShade", false); await settle(800);
  const w2 = await page.evaluate(() => Array.from(SliderApp.last().world.slice(0, 900)).join(","));
  const tagShade = await page.evaluate(() => Shell._test.tag());
  ok(w1 === w2 && tagShade === rt.tag, "turning Smooth shading off changes neither the mesh nor the tag");
  await setVal("as-smoothShade", true); await settle(500);
  await setVal("sl-copySkidBottom", false); await settle(2000);
  ok(await hidden("sl-copyBox"), "copy off hides the copy controls");
  await page.evaluate(() => { Link.st.copyMode = "exact"; });
  await setVal("sl-copySkidBottom", true); await settle(2500);
  ok((await page.evaluate(() => Link.st.copyMode)) === "smooth", "ticking the copy gives the Smooth copy");
  await page.evaluate(() => Shell._test.setTab("slider")); await settle(600);
  await page.screenshot({ path: path.join(OUT, "smooth-copy-smooth-v0.3.8.png") });

  ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  await browser.close();
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
