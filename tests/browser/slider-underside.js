#!/usr/bin/env node
/*
 * v0.38.0 (Slider_Underside_and_Drag_Spec.md part A) in the page: the fresh slider, the Rock-face shape controls and what they
 * grey out, all three mounts beside a skid, Copy the skid's bottom with an edge slope, links, and designs from before.
 * The shapes themselves are in tests/slider/underside.js. Needs Playwright + Chromium:  node tests/browser/slider-underside.js
 */
"use strict";
const path = require("path"), fs = require("fs");
const C = require("../check.js")(), ok = C.ok;
const DIST = "file://" + path.join(__dirname, "..", "..", "dist", "rock_slider_skid_designer.html");
const Z = fs.readFileSync(path.join(__dirname, "fixtures", "strap-side-2026-12-13.z.txt"), "utf8").trim();
(async () => {
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch(), errors = [];
  const open = async (o, hash) => {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } }); await offline(ctx, Object.assign({ oldM3Fresh: false, oldUnderside: false }, o));
    const page = await ctx.newPage(); page.on("pageerror", e => errors.push(e.message));
    await page.goto(DIST + (hash || ""), { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 });
    await page.evaluate(() => Shell._test.setTab("slider")); await idle(page, 800); return page;
  };
  let page;
  const set = async (id, v) => { await page.evaluate(([id, v]) => { const e = document.getElementById("sl-" + id); if (e.type === "checkbox") e.checked = v; else e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); SliderApp.update(); }, [id, v]); };
  const S = () => page.evaluate(() => { const lb = SliderApp.last(), P = lb.P, w = lb.world, $ = id => document.getElementById("sl-" + id); let x = 0x811c9dc5; const u = new Uint8Array(w.buffer, w.byteOffset, w.byteLength); for (let i = 0; i < u.length; i++) x = Math.imul(x ^ u[i], 0x01000193);
    const pl = P._sk && P._sk.plc, off = id => $(id).disabled;
    return { hash: x >>> 0, tag: Shell._test.tag(), ok: SliderApp.core.manifoldReport(lb.built.pos).ok, D: P.thicknessInboard, mode: P.frameMountStyle, pad: P.intPadBoost, scale: typeof P._bottomScale,
      top: pl && pl.bodyTopZ, bottom: pl && pl.height && pl.height.want, info: $("undersideInfo").textContent, note: $("note").textContent, cls: $("note").className, lines: $("mLines").textContent, linesCls: $("mLines").parentElement.className,
      sum: document.querySelector("#sl-secRockFace .secsum").textContent, keys: Object.keys(SliderApp.designState()), v: { slope: $("edgeSlope").value, D: $("thicknessInboard").value, ch: $("edgeChamfer").value, front: $("rampFront").value, rear: $("rampRear").value, run: $("flatRun").value },
      off: Object.fromEntries(["edgeSlope", "sideAngle", "ridgeRound", "rampOn", "rampFront", "rampRear", "rampSame", "flatRun", "thicknessPeak", "thicknessInboard", "taperPeakPosition", "contourFullness", "intPadBoost", "copySkidBottom", "fitBottom", "thicknessOutboard"].map(k => [k, off(k)])),
      copyOff: !$("copyOff").hidden, copyBox: !$("copyBox").hidden, fit: P.frameMountStyle === "integrated" ? SliderApp.core.integratedBoltSpecs(P, P.sliderWidth).every(b => b.fitsWall) : true }; });

  C.section("1. Designs from before keep their part and tag");
  page = await open({ oldUnderside: true }); let s = await S();
  ok(s.tag === "S2a4f49" && s.D === 12 && s.v.slope === "0", `the v0.37.0 fresh slider has its v0.37.0 tag (${s.tag})`);
  ok(!s.keys.some(k => /^(underside|edgeSlope|sideAngle|ridge|ramp)/.test(k)), "and saves none of the new settings");
  const oldHash = s.hash, oldBottom = s.bottom, oldTop = s.top, oldState = await page.evaluate(() => SliderApp.getState());
  ok(/thinnest 1\.5 mm/.test(s.note) && s.lines === "2.4×" && !/bad|warn/.test(s.linesCls), `thinnest is the tip corner, with no new warning (${s.lines})`);
  ok(/level, so a stopped truck can park/.test(s.info), `the read-out says the outer strip is level (${s.info})`);
  page = await open({}); const fresh = await S();
  await page.evaluate(st => { const o = Object.assign({}, st); for (const k of ["undersideShape", "edgeSlope", "sideAngle", "ridgeRound", "rampOn", "rampSame", "rampFront", "rampRear"]) delete o[k]; SliderApp.applyState(o); SliderApp.update(); }, oldState); s = await S();
  ok(s.hash === oldHash && s.tag === "S2a4f49", "a saved design without the new settings opens as the same part on the new page");
  page = await open({}, "#z=" + Z); s = await S(); ok(s.v.slope === "0" && s.v.ch === "0" && s.ok, "a link from before opens with no edge slope and no chamfer");

  C.section("2. The fresh slider");
  page = await open({}); s = fresh;
  ok(s.D === 14 && s.v.slope === "8" && s.v.ch === "1.5" && s.ok && s.tag !== "S2a4f49", `14 deep, 8° edge slope, 1.5 chamfer, watertight (${s.tag})`);
  ok(Math.abs(s.bottom - oldBottom) < 0.75 && s.top > oldTop + 1, `the bottom stays within 0.75 mm and the top rises (${oldBottom.toFixed(2)} → ${s.bottom.toFixed(2)}, top ${oldTop.toFixed(2)} → ${s.top.toFixed(2)})`);
  ok(/8\.0° at the outboard edge/.test(s.info) && /friction 0\.14/.test(s.info) && /0 % of the width/.test(s.info), s.info);
  ok(/edge slope 8°/.test(s.sum), "the folded section says so");
  await set("edgeSlope", 3); await set("rampOn", true); await set("undersideShape", "flat"); await page.evaluate(() => document.getElementById("sl-reset").click()); await idle(page, 600); s = await S();
  ok(s.tag === fresh.tag && s.hash === fresh.hash, "Reset gives the fresh slider back");
  await page.evaluate(() => { const e = document.getElementById("sl-vehiclePreset"); e.value = 2; e.dispatchEvent(new Event("change", { bubbles: true })); }); await idle(page, 600); ok((await S()).D === 14, "the 1/10 trail preset is 14 deep too");

  C.section("3. Controls");
  ok(fresh.off.sideAngle && fresh.off.ridgeRound && fresh.off.rampFront && fresh.off.flatRun && !fresh.off.edgeSlope && !fresh.off.rampOn && !fresh.off.copySkidBottom, "curved: the flat-sided and ramp settings are greyed");
  await set("rampOn", true); s = await S(); ok(s.ok && !s.off.rampFront && s.off.rampRear && s.off.taperPeakPosition && /flat run 80 mm/.test(s.sum) && s.v.run === "80", "a flat run greys Peak position; 230 less two 75 mm ramps is 80");
  await set("flatRun", 100); s = await S(); ok(s.v.front === "65" && s.v.rear === "65" && s.v.run === "100", `typing the run moves both ramps (${s.v.front}, ${s.v.rear})`);
  await set("rampSame", false); await set("rampRear", 45); s = await S(); ok(s.v.run === "120" && s.v.front === "65", "separate ramps");
  await set("flatRun", 100); s = await S(); ok(s.v.front === "75" && s.v.rear === "55", "typing the run keeps their difference");
  await set("undersideShape", "flat"); s = await S();
  ok(s.ok && s.off.edgeSlope && s.off.rampOn && s.off.thicknessPeak && s.off.thicknessInboard && s.off.contourFullness && s.off.intPadBoost && !s.off.sideAngle && !s.off.thicknessOutboard, "flat-sided: the settings it doesn't read are greyed");
  ok(Math.abs(s.D - 15.618) < 0.001 && /17\.0° and the slider is 15\.6 mm deep/.test(s.info) && /friction 0\.31/.test(s.info) && /thinnest 4\.0 mm/.test(s.note), s.info);
  await set("rampFront", 150); await set("rampRear", 20); await set("flatRun", 150); s = await S(); ok(s.v.run === "150" && s.v.rear === "10" && s.v.front === "70", `a run one ramp has no room for is still built as typed (${s.v.front}, ${s.v.rear})`);
  await set("rampFront", 200); await set("rampRear", 200); s = await S(); ok(/slider is 10\.\d mm deep/.test(s.info) && /Part of it is level/.test(s.info) && /ramps meet/.test(s.info), "ramps that cross: the real depth, and no friction claim · " + s.info);
  await set("rampSame", true); await set("rampFront", 75); await set("rockFaceExtra", 3); ok(/18\.6 mm deep/.test((await S()).info), "the depth counts the extra thickness"); await set("rockFaceExtra", 0); s = await S();
  const link = await page.evaluate(() => SliderApp.designState()), tag = s.tag; const sided = page; page = await open({}); await page.evaluate(o => { SliderApp.applyState(o); SliderApp.update(); }, link); let r = await S(); ok(r.tag === tag && r.hash === s.hash, "saved and opened again: the same part and tag"); await page.close(); page = sided;
  await page.evaluate(() => { const e = document.getElementById("sl-taperOrientation"); e.value = "toward"; e.dispatchEvent(new Event("change", { bubbles: true })); SliderApp.update(); }); s = await S(); ok(/pushes the truck into it/.test(s.info) && !/unaided/.test(s.info), "Toward rocks says what it does");
  await set("taperOrientation", "away"); await set("flatBody", true); s = await S(); ok(s.off.sideAngle && s.off.rampFront && s.off.edgeSlope && /Flat slider/.test(s.info), "a Flat slider greys all of it"); await set("flatBody", false);

  C.section("4. Through-body and the standoff tab");
  for (const [n, o] of [["flat-sided 17", { undersideShape: "flat", sideAngle: 17 }], ["flat-sided 5", { undersideShape: "flat", sideAngle: 5 }], ["curved", { undersideShape: "curved", rampOn: false }], ["curved with a flat run", { undersideShape: "curved", rampOn: true }]]) for (const m of ["integrated", "tab", "skid"]) {
    for (const k in o) await set(k, o[k]); await set("frameMountStyle", m); s = await S();
    ok(s.ok && s.fit, `${n}, ${m}: watertight, every bolt has its wall`);
    if (m === "integrated" && n === "flat-sided 17") ok(s.pad === 0, "a deep flat side needs no pads");
  }

  // without a skid the bolts sit at their own height, so a shallow flat side is short of wall there
  await page.evaluate(() => Link.setParts({ skid: false })); await set("undersideShape", "flat"); await set("sideAngle", 5); await set("frameMountStyle", "integrated"); s = await S();
  ok(s.ok && s.fit && s.pad > 0 && s.pad < 4, `without a skid, a shallow flat side gets just the pad its bolts need (${s.pad.toFixed(1)} mm)`);
  await set("taperOrientation", "toward"); s = await S(); ok(s.pad === 0 && !s.fit && s.ok, "with the bolts on the thin edge a pad can't help: none is added, and the bolts still say they don't fit"); await set("taperOrientation", "away");
  await set("sideAngle", 17); ok((await S()).pad === 0, "and a deep one gets none"); await page.evaluate(() => Link.setParts({ skid: true }));
  await set("matchHoles", false); await set("sideAngle", 5); s = await S(); ok(s.ok && s.fit && s.pad > 0, "with a skid but its own hole positions: the same"); await set("taperOrientation", "toward"); await set("matchHoles", true); s = await S(); ok(s.pad < 1e-9 && s.ok, `the skid's holes on the thin edge: no runaway pad (${s.pad}, ${s.D.toFixed(1)} deep)`);
  await set("taperOrientation", "away"); await set("sideAngle", 17); await set("undersideShape", "curved");

  C.section("5. Copy the skid's bottom");
  await set("rampOn", false); await set("frameMountStyle", "integrated"); await set("copySkidBottom", true); s = await S();
  ok(s.scale === "function" && s.ok && s.copyBox && !s.copyOff, "works with an edge slope");
  await page.evaluate(() => { const e = document.getElementById("sl-topZ"); e.value = 16; e.dispatchEvent(new Event("input", { bubbles: true })); SliderApp.update(); }); s = await S(); ok(s.scale === "function" && s.ok, "and so does Top");
  for (const [k, v, back] of [["undersideShape", "flat", "curved"], ["rampOn", true, false]]) { await set(k, v); s = await S(); ok(s.scale === "undefined" && s.off.copySkidBottom && s.off.fitBottom && s.copyOff && !s.copyBox && s.ok, `${k}: the copy is off, and a line says why`); await set(k, back); s = await S(); ok(s.scale === "function" && !s.off.copySkidBottom && !s.copyOff, `${k} back: the copy is back`); }

  ok(errors.length === 0, "no page errors " + errors.slice(0, 3).join(" | "));
  await browser.close(); C.finish();
})().catch(e => { console.error(e); process.exit(1); });
