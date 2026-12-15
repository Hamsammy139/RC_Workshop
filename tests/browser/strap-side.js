#!/usr/bin/env node
/*
 * Browser checks for v0.25.0 (Slider_Strap_Slots_One_Side_Spec.md): battery strap slots on one slider only (strapSlotSide),
 * the two-file download when the sliders differ, the strap name token and BOM line, the set tag at "both", the link round
 * trip, and the print pose (a tabbed slider lies mount side down, left and right).
 * Fixture: a Match-skid set with Pair strap slots on both sliders and a lip on both (2026-12-13).
 * Needs Playwright + Chromium:  node tests/browser/strap-side.js
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const Z = fs.readFileSync(path.join(__dirname, "fixtures", "strap-side-2026-12-13.z.txt"), "utf8").trim();
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };

/* binary STL → triangles; area of the facets lying on z = zMin (the bed), and of the facets on the y-min / y-max planes */
function tris(buf) { const n = buf.readUInt32LE(80), t = []; for (let i = 0; i < n; i++) { const o = 84 + i * 50 + 12, v = []; for (let k = 0; k < 9; k++) v.push(buf.readFloatLE(o + k * 4)); t.push(v); } return t; }
function area(v) { const ux = v[3] - v[0], uy = v[4] - v[1], uz = v[5] - v[2], wx = v[6] - v[0], wy = v[7] - v[1], wz = v[8] - v[2];
  const cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx; return 0.5 * Math.hypot(cx, cy, cz); }
function planeArea(t, axis, pick) { let ext = pick === "min" ? Infinity : -Infinity; t.forEach(v => { for (let k = axis; k < 9; k += 3) ext = pick === "min" ? Math.min(ext, v[k]) : Math.max(ext, v[k]); });
  let a = 0; t.forEach(v => { if (Math.abs(v[axis] - ext) < 0.02 && Math.abs(v[axis + 3] - ext) < 0.02 && Math.abs(v[axis + 6] - ext) < 0.02) a += area(v); }); return a; }

(async () => {
  const { launch, idle, offline, dlBytes } = require("./helpers.js");
  const browser = await launch({ local: true });
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1400, height: 900 } }); await offline(ctx, { pose: null });
  const errors = [];
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { if (m.type() !== "error") return; const t = m.text(); if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async url => { await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 300); };
  const settle = () => idle(page, 1500);
  const setVal = async (id, v) => { await page.evaluate(([id, v]) => { const e = document.getElementById(id); if (e.type === "checkbox") e.checked = !!v; else e.value = v; e.dispatchEvent(new Event("change", { bubbles: true })); }, [id, v]); await settle(); };
  const fp = () => page.evaluate(() => { const lb = SliderApp.last(); const h = a => { let x = 0x811c9dc5; const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < u.length; i++) { x ^= u[i]; x = Math.imul(x, 0x01000193) >>> 0; } return a.length + ":" + x.toString(16); };
    return { R: h(lb.world), L: h(lb.mirrored), side: lb.strapSide, tag: Shell._test.tag() }; });
  const downloads = async fn => { const got = []; const on = d => got.push(d); page.on("download", on); await fn(); await page.waitForTimeout(1500); page.off("download", on); return got; };

  console.log("1. the saved set opens as before");
  await open(DIST + "#z=" + Z); await page.evaluate(() => Shell._test.setTab("slider")); await settle();
  let r = await page.evaluate(() => ({ v: document.getElementById("sl-strapSlotSide").value, on: document.getElementById("sl-strapSlotsEnabled").checked, sk: !!(SliderApp.last().P._sk && SliderApp.last().P._sk.skidMode) }));
  ok(r.v === "both" && r.on, `a link without the key opens as Both (got ${r.v})`);
  ok(r.sk, "the fixture is a Match-skid set");
  const both = await fp(); ok(both.side === null, "Both: the sliders are not marked as differing");
  await setVal("sl-strapSlotsEnabled", false); const off = await fp();
  ok(await page.evaluate(() => document.getElementById("sl-strapSlotSide").disabled), "Slots on is greyed out with the slots off");
  ok(off.R !== both.R, "turning the slots off changes the part (sanity)");
  await setVal("sl-strapSlotsEnabled", true);
  ok((await fp()).tag === both.tag, "back on: the same tag");

  console.log("2. Left slider only");
  await setVal("sl-strapSlotSide", "L"); let s = await fp();
  ok(s.side === "L", "marked as slots on the left");
  ok(s.R === off.R, "right slider = the slots-off build, byte for byte");
  ok(s.L === both.L, "left slider = the slotted build, byte for byte");
  ok(s.tag !== both.tag, "the set tag changes");
  r = await page.evaluate(() => { const i = document.getElementById("sl-strapSideInfo"); return { hid: i.hidden, t: i.textContent, sum: document.querySelector("#sl-secStraps .secsum").textContent }; });
  ok(!r.hid && /left slider only/.test(r.t), "the info line says left only");
  ok(/left only/.test(r.sum), `the section summary says left only (${r.sum})`);
  r = await page.evaluate(() => ({ L: Shell._test.sliderTokens("L").straps, R: Shell._test.sliderTokens("R").straps, LR: Shell._test.sliderTokens("LR").straps }));
  ok(r.L === "1L" && r.R === undefined && r.LR === "1L", `name token only on the slotted file (${JSON.stringify(r)})`);
  r = await page.evaluate(() => { const t = Shell._test.sliderTokens("L"), n = sliderName(t, "full"), p = parseExportName(n); return { n, d: describeTokens(p).filter(x => x[0] === "Strap slots").map(x => x[1]) }; });
  ok(/straps1L/.test(r.n) && r.d[0] === "1 (left slider only)", `full name and read-back (${r.n} → ${r.d})`);
  r = await page.evaluate(() => { const A = Shell._test.assemblyData(); const fl = [{ name: Shell._test.sliderFile("L"), part: "sliderL" }, { name: Shell._test.sliderFile("R"), part: "sliderR" }]; return Shell._test.bomText(fl, A); });
  ok((r.match(/Battery strap slots: left slider only/g) || []).length === 1, "BOM.txt has one 'left slider only' line");

  console.log("3. Right slider only");
  await setVal("sl-strapSlotSide", "R"); s = await fp();
  ok(s.side === "R" && s.R === both.R && s.L === off.L, "right slotted, left = slots-off build");

  console.log("4. downloads with Export pair off");
  await setVal("sl-exportPair", false);
  let d = await downloads(() => page.evaluate(() => document.getElementById("sl-dl").click()));
  ok(d.length === 2, `one-sided slots: two files (${d.length})`);
  ok(/both files were saved/.test(await page.evaluate(() => document.getElementById("sl-strapSideInfo").textContent)), "the info line says both were saved");
  await setVal("sl-strapSlotSide", "both");
  d = await downloads(() => page.evaluate(() => document.getElementById("sl-dl").click()));
  ok(d.length === 1, `Both: one file, as before (${d.length})`);
  await setVal("sl-lipSide", "left");
  d = await downloads(() => page.evaluate(() => document.getElementById("sl-dl").click()));
  ok(d.length === 2, `lip on one side: two files (${d.length})`);
  await setVal("sl-lipSide", "both"); await setVal("sl-exportPair", true);
  ok((await fp()).tag === both.tag, "back to Both: the original tag");

  console.log("5. print pose: mount side down");
  await setVal("sl-strapSlotSide", "L");
  const grab = async k => { const g = await downloads(() => page.evaluate(k => Shell.exportPart(k), k)); return tris(await dlBytes(g[0])); };
  await page.evaluate(() => Shell.sliderPose("truck"));
  const tR = await grab("sliderR"), tL = await grab("sliderL");
  await page.evaluate(() => Shell.sliderPose("print"));
  const pR = await grab("sliderR"), pL = await grab("sliderL");
  const inR = planeArea(tR, 1, "min"), inL = planeArea(tL, 1, "max"), bedR = planeArea(pR, 2, "min"), bedL = planeArea(pL, 2, "min");
  ok(inR > 50 && Math.abs(bedR - inR) < 0.01 * inR, `right file lies on its inboard (rail) face: bed ${bedR.toFixed(0)} mm² = rail face ${inR.toFixed(0)} mm²`);
  ok(inL > 50 && Math.abs(bedL - inL) < 0.01 * inL, `left file lies on its inboard (rail) face: bed ${bedL.toFixed(0)} mm² = rail face ${inL.toFixed(0)} mm²`);
  await setVal("sl-strapSlotSide", "both");

  console.log("6. link round trip");
  await setVal("sl-strapSlotSide", "L");
  const link = await page.evaluate(() => Shell._test.linkHash());
  await open(DIST + link); await settle();
  r = await page.evaluate(() => ({ v: document.getElementById("sl-strapSlotSide").value, side: SliderApp.last().strapSide }));
  ok(r.v === "L" && r.side === "L", `the link keeps Left only (${r.v})`);

  ok(errors.length === 0, "no page errors: " + errors.slice(0, 3).join(" | "));
  await browser.close();
  console.log(`\nstrap-side: ${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
