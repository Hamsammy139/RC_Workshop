#!/usr/bin/env node
/*
 * Browser checks for v0.21.0: the LCG 4-slot transmission pattern on the Skid tab (LCG_Transmission_Pattern_Spec.md).
 * Needs Playwright + Chromium:  node tests/browser/skid-lcg-pattern.js
 */
"use strict";
const path = require("path"), fs = require("fs"), vm = require("vm");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
// the frozen standalone's slotted pattern key, read from the oracle (not spelled here), as tests/skid/run_tests.js does
const OLD_ID = (() => {
  const html = fs.readFileSync(path.join(ROOT, "oracles", "skid_plate_designer_v0.4.2_frozen-2026-10-04.html"), "utf8"), ctx = {}; vm.createContext(ctx);
  vm.runInContext(html.slice(html.indexOf("/*CORE-BEGIN*/"), html.indexOf("/*CORE-END*/")) + "\n;this.K=Object.keys(PATTERNS);", ctx);
  return ctx.K.filter(k => k !== "std4" && k !== "yk3")[0];
})();

(async () => {
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch(process.env.CHROME ? { executablePath: process.env.CHROME } : undefined);
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } }); await offline(ctx);
  const errors = [];
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { if (m.type() !== "error") return; const t = m.text(); if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 500);
    await page.evaluate(() => { const fs = document.querySelector('#sk-pbody fieldset[data-fs="pattern"]'); if (fs) fs.classList.remove("collapsed"); }); };
  const settle = ms => idle(page, ms || 1200);
  const setVal = (id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); if (e.type === "checkbox") e.checked = !!v; else e.value = v; e.dispatchEvent(new Event("change", { bubbles: true })); }, [id, v]);
  const val = id => page.evaluate(id => { const e = document.getElementById(id); return e.type === "checkbox" ? e.checked : e.value; }, id);
  const vals = ids => Promise.all(ids.map(val));
  const skidSum = () => page.evaluate(() => { const p = Shell._test.vp().data.skid.pos; let s = 0; for (let i = 0; i < p.length; i++) s = (s + p[i] * ((i % 97) + 1)) % 1e9; return [p.length, s]; });
  const text = id => page.evaluate(id => document.getElementById(id).textContent, id);

  console.log("1. The fresh page is unchanged: Standard 4-hole, the same tag and skid file as v0.20.1");
  await open(DIST); await settle();
  const fresh = await page.evaluate(() => ({ tag: Shell._test.tag(), skid: Shell._test.skidFile() }));
  ok(await val("sk-patId") === "std4", "the fresh page starts on Standard 4-hole");
  ok(await page.evaluate(() => [...document.getElementById("sk-patId").options].map(o => o.value).join()) === "none,std4,lcg4s,custom", "the pattern list: None, Standard, LCG 4-slot, Custom");
  if (process.env.OLD_PAGE) { // the v0.20.1 page, when given: the fresh tag and skid file name don't move
    const p2 = await ctx.newPage(); await p2.goto("file://" + process.env.OLD_PAGE); await p2.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(p2, 500);
    const old = await p2.evaluate(() => ({ tag: Shell._test.tag(), skid: Shell._test.skidFile() })); await p2.close();
    ok(old.tag === fresh.tag && old.skid === fresh.skid, `fresh page: same tag and skid file as v0.20.1 (${old.skid} / ${fresh.skid})`);
  }

  console.log("2. Picking LCG 4-slot: its holes, recess and start position");
  await setVal("sk-patId", "lcg4s"); await settle(1500);
  const [x, y, slot, csk, cbd, cbz, hole, rot, mirL] = await vals(["sk-patX", "sk-patY", "sk-patSlot", "sk-patCsk", "sk-cbDia", "sk-cbDepth", "sk-patHole", "sk-patRot", "sk-patMirL"]);
  ok(+x === -2.75 && +y === 13, `start: X -2.75, Y 13 (${x}, ${y})`);
  ok(+slot === 6.75 && csk === "cbore" && +cbd === 6.2 && +cbz === 3.5 && hole === "measured" && +rot === 0 && mirL === false, "slot travel 6.75, counterbore Ø6.2 × 3.5, As measured, no rotation or mirror");
  let hint = await text("sk-slotInfo");
  ok(/stagger 1\.33/.test(hint) && /toward the middle ✓/.test(hint) && /Y 13/.test(hint) && /2\.75 toward the rear/.test(hint), "hint: stagger 1.33, the forward pair toward the middle, start X and Y: " + hint);
  ok(/4× M3×12 button \/ socket head, 5\.85 mm into the transmission/.test(hint), "hint: 4× M3×12 into the transmission (v0.33.0 screw hint, was the M3×10 reach line)");
  const holes = await page.evaluate(() => Array.from(document.querySelectorAll("#sk-holeTbl tr")).map(r => r.textContent));
  ok(holes.some(t => /27\.75/.test(t)) && holes.some(t => /-1\.75|−1\.75/.test(t)), "hole table: the pairs at Y 27.75 and -1.75");
  const note = await text("sk-note");
  ok(!/no longer built in/.test(note) && !/^\s*$/.test(note), "status line: " + note.slice(0, 120));
  const lcgFile = await page.evaluate(() => Shell._test.skidFile());
  ok(/_lcg4s@-2\.75,13r0s6\.75_/.test(lcgFile), "file name names the pattern: " + lcgFile);
  const lcgSum = await skidSum();

  console.log("3. Mirror L/R and Back to start position");
  await setVal("sk-patX", 1); await setVal("sk-patY", 0); await settle();
  await page.click("#sk-patCentre"); await settle();
  ok(+(await val("sk-patX")) === -2.75 && +(await val("sk-patY")) === 13, "Back to start position returns to X -2.75, Y 13");
  await setVal("sk-patMirL", true); await page.click("#sk-patCentre"); await settle();
  ok(+(await val("sk-patY")) === -13, "with Mirror L/R it goes 13 to the other side");
  hint = await text("sk-slotInfo");
  ok(/toward the middle ✓/.test(hint), "mirrored: the forward pair is still the one toward the middle");
  await setVal("sk-patMirL", false); await page.click("#sk-patCentre"); await settle();
  const back = await skidSum();
  ok(back[0] === lcgSum[0] && Math.abs(back[1] - lcgSum[1]) < 1e-3, "back at the start: the same skid as when picked");

  console.log("4. Leaving it for Standard puts Standard's values back");
  await setVal("sk-patId", "std4"); await settle(1500);
  const [s2, c2, d2, z2, x2, y2] = await vals(["sk-patSlot", "sk-patCsk", "sk-cbDia", "sk-cbDepth", "sk-patX", "sk-patY"]);
  ok(+s2 === 0 && c2 === "measured" && +d2 === 5.8 && +z2 === 3 && +x2 === 0 && +y2 === -15.625, "Standard: slot 0, As measured recess, counterbore 5.8 × 3, origin (0, -15.625)");
  const stdAgain = await page.evaluate(() => Shell._test.skidFile());
  ok(stdAgain === fresh.skid, "Standard again gives the fresh page's skid file");

  console.log("5. A link with the standalone's old pattern id opens as LCG 4-slot, with the same holes");
  await setVal("sk-patId", "lcg4s"); await settle(1500);
  const st = await page.evaluate(() => Shell._test.fullState());
  ok(st.skid && st.skid.patId === "lcg4s", "the saved link holds patId lcg4s");
  st.skid.patId = OLD_ID; st.skid.patY = 7.5; st.skid.patSlot = 8.75; // an older design, somewhere else, with its own travel
  const h = "#cfg=" + Buffer.from(JSON.stringify(st), "utf8").toString("base64");
  await open(DIST + h); await settle(1500);
  ok(await val("sk-patId") === "lcg4s" && +(await val("sk-patY")) === 7.5 && +(await val("sk-patSlot")) === 8.75, "it opens with lcg4s, keeping its own Y and travel");
  ok(!/no longer built in/.test(await text("sk-note")), "no 'no longer built in' note");
  const oldSum = await skidSum();
  await setVal("sk-patId", "std4"); await settle(); await setVal("sk-patId", "lcg4s"); await settle();
  await setVal("sk-patY", 7.5); await setVal("sk-patSlot", 8.75); await settle(1500);
  const newSum = await skidSum();
  ok(oldSum[0] === newSum[0] && Math.abs(oldSum[1] - newSum[1]) < 1e-3, "the old link's skid = LCG 4-slot picked fresh with the same Y and travel");

  ok(!errors.length, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  await browser.close();
  console.log(`${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
