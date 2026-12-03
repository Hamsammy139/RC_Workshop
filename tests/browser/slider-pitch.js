#!/usr/bin/env node
/*
 * Browser checks for v0.3.7 Pitch (Slider tab -> Placement on the skid -> Pitch against the skid),
 * on the reference flat-slider set of 2026-11-02 (Match skid, 4 mm flat, 200 mm long).
 * Needs Playwright + Chromium:  node tests/browser/slider-pitch.js
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const CFG = fs.readFileSync(path.join(__dirname, "fixtures", "saved-flat-2026-11-02.cfg"), "utf8").trim();
const OUT = path.join(__dirname, "out"); fs.mkdirSync(OUT, { recursive: true });
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };

(async () => {
  const { chromium } = require("playwright");
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch(); // the shared browser under tests/run-all.js (T4)
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1400, height: 900 } }); await offline(ctx);
  const errors = [];
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { if (m.type() !== "error") return; const t = m.text(); if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async url => { await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 30000 }); await idle(page, 300); };
  const settle = ms => idle(page, ms || 1200);
  const setVal = (id, v, ev) => page.evaluate(([id, v, ev]) => { const e = document.getElementById(id); if (e.type === "checkbox") e.checked = !!v; else e.value = v; e.dispatchEvent(new Event(ev || "change", { bubbles: true })); }, [id, v, ev]);
  const click = (id, shift) => page.evaluate(([id, shift]) => document.getElementById(id).dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: !!shift })), [id, shift]);
  const plc = () => page.evaluate(() => { const p = SliderApp.last().P._sk.plc; return { pitch: p.pitch, pivot: p.pivot, rise: p.rise, bodyTopZ: p.bodyTopZ }; });
  const chain = () => page.evaluate(() => Shell._test.assemblyData().chain.list.map(x => x.lvl + ": " + x.msg));

  console.log("1. the reference flat-slider set opens level, tag unchanged by the new keys");
  await open(DIST + "#cfg=" + CFG); await settle();
  const tag0 = await page.evaluate(() => Shell._test.tag());
  let p = await plc();
  ok(p.pitch === 0 && p.pivot === "skid" && /Level with the skid/.test(await page.evaluate(() => document.getElementById("sl-pitchInfo").textContent)), "opens level (Turn about: skid centre), with the level hint");
  await page.screenshot({ path: path.join(OUT, "pitch-level-v0.3.7.png") });

  console.log("2. Lift the front end by 3 mm about the skid centre, then 6 mm about the rear end");
  await setVal("sl-pitchFrontRise", "3"); await settle();
  p = await plc();
  ok(Math.abs(p.rise.front - 3) < 0.01 && Math.abs(p.rise.skid) < 1e-9 && Math.abs(p.rise.rear + 3) < 0.01, `front +3 about the skid: the skid stays, rear ${p.rise.rear.toFixed(2)}`);
  let chs = await chain();
  ok(!chs.some(x => /^(bad|warn)/.test(x)), "about the skid centre the tab's screws stay clear: " + (chs.find(x => /^(bad|warn)/.test(x)) || "ok"));
  await setVal("sl-pitchPivot", "rear"); await settle(400);
  await setVal("sl-pitchFrontRise", "6"); await settle();
  p = await plc();
  ok(Math.abs(p.rise.front - 6) < 0.01 && Math.abs(p.rise.rear) < 1e-9 && p.pitch > 1 && p.pitch < 2, `front +6 mm about the rear: pitch ${p.pitch.toFixed(3)}°, front ${p.rise.front.toFixed(3)}, rear ${p.rise.rear.toFixed(3)}`);
  const info = await page.evaluate(() => document.getElementById("sl-pitchInfo").textContent);
  ok(/front end \+6 mm/.test(info) && /rear end \+0 mm/.test(info), "the info line shows the move at each end: " + info.slice(0, 90));
  ok(+(await page.evaluate(() => document.getElementById("sl-pitch").value)) === +p.pitch.toFixed(3), "the angle box shows the worked-out angle");
  const tag1 = await page.evaluate(() => Shell._test.tag());
  ok(tag1 !== tag0, `a pitched set gets its own tag (${tag0} -> ${tag1})`);
  const nm = await page.evaluate(() => Shell._test.assemblyData ? Shell._test.assemblyData().names || null : null);
  const ch = await chain();
  ok(!ch.some(x => /^bad/.test(x)), "no bad status: " + (ch.find(x => /^bad/.test(x)) || "ok"));
  ok(ch.some(x => /^warn: Hole \w reaches below the slider's flat face/.test(x)), "about the rear end the plate rises 3 mm at the skid on this set (flat face at the belly) and the hole warning says so");
  ok(!ch.some(x => /Interface mismatch/.test(x)), "the tab still mirrors the skid");
  await page.screenshot({ path: path.join(OUT, "pitch-front6-rear-v0.3.7.png") });
  const rail = await page.$("#sl-skidRailView"); if (rail) await rail.screenshot({ path: path.join(OUT, "pitch-front6-rail-v0.3.7.png") });

  console.log("3. Arrows, Level, pivots");
  await click("sl-pitchUp"); await settle(600); let p2 = await plc();
  ok(Math.abs(p2.pitch - (p.pitch + 0.1)) < 1e-6, "▲ adds 0.1°");
  await click("sl-pitchDown", true); await settle(600); p2 = await plc();
  ok(Math.abs(p2.pitch - (p.pitch + 0.05)) < 1e-6, "Shift ▼ takes 0.05° off");
  await setVal("sl-pitchPivot", "front"); await settle(600);
  ok(await page.evaluate(() => document.getElementById("sl-pitchFrontRise").disabled), "Lift the front end is off when the front end is the pivot");
  p2 = await plc(); ok(Math.abs(p2.rise.front) < 1e-9 && p2.rise.rear < 0, "about the front end the front stays and the rear drops");
  await setVal("sl-pitchPivot", "rear"); await settle(600);

  console.log("4. Link round trip, JSON, file name, BOM");
  const url = await page.evaluate(() => location.href);
  await open(url); await settle();
  p2 = await plc(); ok(Math.abs(p2.pitch - (p.pitch + 0.05)) < 1e-6 && p2.pivot === "rear", "the pitch and pivot come back from the design link");
  const names = await page.evaluate(() => { const n = []; document.querySelectorAll("#as-fileNames .fname span").forEach(e => n.push(e.textContent)); return n; });
  await page.evaluate(() => document.querySelector('#tabBar button[data-tab="assembly"]').click()); await settle();
  const names2 = await page.evaluate(() => { const n = []; document.querySelectorAll("#as-fileNames .fname span").forEach(e => n.push(e.textContent)); return n; });
  const sl = names2.concat(names).find(n => /_slider_/.test(n)) || "";
  ok(/_pitch\+1\.\d+r_/.test(sl), "the slider file name carries the pitch token: " + sl);
  const bom = await page.evaluate(() => { try { return Shell._test.bomText([], Shell._test.assemblyData()); } catch (e) { return "ERR " + e.message; } });
  if (bom !== null) ok(/Slider pitch: \+1\.\d+°/.test(bom), "BOM.txt has the pitch line");
  await page.screenshot({ path: path.join(OUT, "pitch-assembly-v0.3.7.png") });
  await page.evaluate(() => document.querySelector('#tabBar button[data-tab="slider"]').click()); await settle();
  await click("sl-pitchLevel"); await settle();
  p2 = await plc(); const tag2 = await page.evaluate(() => Shell._test.tag());
  ok(p2.pitch === 0 && tag2 === tag0, `Level with the skid returns to pitch 0 and the original tag (${tag2})`);

  ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  await browser.close();
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
