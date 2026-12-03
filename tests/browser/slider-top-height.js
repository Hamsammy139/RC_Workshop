#!/usr/bin/env node
/*
 * Browser checks for v0.5.3 Top (Slider_Top_Height_Spec.md §9.3): Slider tab -> Placement on the skid -> Top above the belly,
 * on the reference set Saa57f4 (through-body 160 mm slider, Smooth copy, pitch +6.445, the slider 16 mm below the skid) and the
 * v6 / v7 sets of the same design. Needs Playwright + Chromium:  node tests/browser/slider-top-height.js
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const OLD = "file://" + path.join(ROOT, "backups", "rock_slider_skid_designer_v0.5.2_pre-top-height.html");
const FX = n => JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", n), "utf8"));
const cfgOf = d => encodeURIComponent(Buffer.from(JSON.stringify(d.design), "utf8").toString("base64"));
const OUT = path.join(__dirname, "out"); fs.mkdirSync(OUT, { recursive: true });
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };

(async () => {
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } }); await offline(ctx);
  const errors = [];
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { if (m.type() !== "error") return; const t = m.text(); if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 400); };
  const settle = ms => idle(page, ms || 2500);
  const click = id => page.evaluate(id => document.getElementById(id).dispatchEvent(new MouseEvent("click", { bubbles: true })), id);
  const setVal = (id, v, ev) => page.evaluate(([id, v, ev]) => { const e = document.getElementById(id); if (e.type === "checkbox") e.checked = !!v; else e.value = v; e.dispatchEvent(new Event(ev || "change", { bubbles: true })); }, [id, v, ev]);
  const chain = () => page.evaluate(() => Shell._test.assemblyData().chain.list.map(x => ({ lvl: x.lvl, msg: x.msg, act: x.act })));
  const text = id => page.evaluate(id => document.getElementById(id).textContent, id);
  const hidden = id => page.evaluate(id => { const e = document.getElementById(id); return !e || e.hidden || !!e.closest("[hidden]"); }, id);
  const disabled = id => page.evaluate(id => document.getElementById(id).disabled, id);
  const snap = () => page.evaluate(() => { const lb = SliderApp.last(), pl = lb.P._sk.plc, h = pl.height;
    return { tag: Shell._test.tag(), n: lb.world.length, sum: Array.from(lb.world).reduce((a, v, i) => (a + v * ((i % 97) + 1)) % 1e9, 0),
      top: h && h.top ? { want: h.top.want, min: h.top.min, limited: h.top.limited } : null, bottom: h ? h.want : null, flat: pl.bodyTopZ, zLow: h ? h.zLow : 0,
      st: { topZ: Link.st.topZ, bottomZ: Link.st.bottomZ, copyFloor: Link.st.copyFloor, copyRadius: Link.st.copyRadius, copyHug: Link.st.copyHug, copyOutside: Link.st.copyOutside },
      edges: lb.P._copy && lb.P._copy.edges ? { thin: lb.P._copy.edges.thin, uStar: lb.P._copy.edges.uStar, uFar: lb.P._copy.edges.uFar } : null }; });

  const sets = [["Saa57f4", FX("saved-top-Saa57f4.json")], ["v6", FX("saved-top-v6-S995214.json")], ["v7", FX("saved-top-v7-Se6aabb.json")]];

  console.log("1. v0.5.2 and v0.5.3 build the three sets alike (no Top: same tag, same slider bytes)");
  const refs = {};
  for (const [nm, d] of sets) { await open(OLD + "#cfg=" + cfgOf(d)); await settle(); refs[nm] = await snap(); }
  for (const [nm, d] of sets) {
    await open(DIST + "#cfg=" + cfgOf(d)); await settle(); const s = await snap();
    ok(s.tag === refs[nm].tag && s.n === refs[nm].n && Math.abs(s.sum - refs[nm].sum) < 1e-3 && s.top === null, `${nm}: same tag (${s.tag}) and slider bytes as v0.5.2, no Top`);
  }
  ok(refs.Saa57f4.tag === "Saa57f4", `the Saa57f4 fixture gives its own tag (${refs.Saa57f4.tag})`);

  console.log("2. Saa57f4 opens as before, with Keep the bottom on the skid offered");
  await open(DIST + "#cfg=" + cfgOf(sets[0][1])); await page.evaluate(() => Shell._test.setTab("slider")); await settle();
  let s0 = await snap();
  ok(Math.abs(s0.bottom + 16) < 1e-9 && Math.abs(s0.flat - 18) < 1e-6, `bottom −16, top 18 as saved (${s0.bottom}, ${s0.flat})`);
  ok(!(await hidden("sl-keepOnSkid")), "the Keep the bottom on the skid button shows");
  ok((await text("sl-bottomZLbl")) === "Bottom vs the skid", "Slider height reads Bottom vs the skid with the Smooth copy");
  let ch = await chain();
  ok(ch.some(x => x.act === "keepOnSkid" && /bottom sits 16\.0 mm below the skid.*keeps the top at 18\.0 mm/.test(x.msg)), "status: the bottom sits 16.0 mm below the skid, with the one-click fix");
  ok(!(await hidden("sl-copyLower")), "Lower until smooth still shows (no Top yet)");

  console.log("3. Keep the bottom on the skid: Top 18, bottom 0, floor on, preset unchanged, Undo offered");
  const pre = s0.st;
  await click("sl-keepOnSkid"); await settle(4000);
  let s1 = await snap();
  ok(s1.st.topZ === 18 && s1.st.bottomZ === 0 && s1.st.copyFloor === true, `Link state: topZ ${s1.st.topZ}, bottomZ ${s1.st.bottomZ}, copyFloor ${s1.st.copyFloor}`);
  ok(s1.st.copyRadius === pre.copyRadius && s1.st.copyHug === pre.copyHug && s1.st.copyOutside === pre.copyOutside, "the copy preset is kept (decision 4)");
  ok(s1.top && Math.abs(s1.top.want - 18) < 0.01 && Math.abs(s1.flat - s1.zLow - 18) < 0.01 && Math.abs(s1.bottom) < 1e-9, `top lands at 18 (${s1.top && s1.top.want}), bottom on the skid`);
  ok(s1.edges && s1.edges.uStar === 0 && s1.edges.uFar === 58, "the edge map is on (frame side u 0, outboard u 58)");
  ok(s1.tag !== s0.tag, `a new set tag (${s1.tag})`);
  ok(/Undo/.test(await text("sl-ioMsg")), "the message line offers Undo");
  ok(/top 18 above the belly \(set\)/.test(await text("sl-heightInfo")) && /frame side 18(\.\d+)? mm tall at the skid/.test(await text("sl-heightInfo")), "readout: top 18 (set), the frame side 18 mm at the skid");
  ok(await hidden("sl-keepOnSkid"), "the button hides once the bottom is on the skid");
  ok(await hidden("sl-copyLower"), "Lower until smooth is hidden in the Top mode");
  ok(!(await hidden("sl-topShapeNote")), "Shape detail notes that the height now comes from Top");
  ch = await chain();
  ok(!ch.some(x => x.lvl === "bad"), "no bad status");
  ok(ch.some(x => /follow the skid's own corner/.test(x.msg) && x.lvl === "info"), "the corner at bolt A follows the skid's corner: info, not warn (decision 3)");
  ok(!ch.some(x => /move|smaller pocket|Lower until smooth/i.test(x.msg)), "no status line suggests moving a bolt, a smaller pocket or Lower until smooth");
  ok(!ch.some(x => /dips .* at x/.test(x.msg) && /rise to the tip/.test(x.msg)), "no dip in the rise to the tips");
  await page.screenshot({ path: path.join(OUT, "top-height-saa57f4-v0.5.3.png") });

  console.log("4. Name token, BOM line, mounts file");
  const nm = await page.evaluate(() => Shell._test.sliderFile("L"));
  ok(/_at53z18_.*_cpS30h40tk(_|\.stl$)/.test(nm), `slider file name: z18 and cpS30h40tk (${nm})`);
  const bom = await page.evaluate(() => Shell._test.bomText([], Shell._test.assemblyData()));
  ok(/Slider top \/ bottom: top 18 mm above the belly \(set\) · bottom on the skid · nothing below the skid · frame side [\d.]+ mm at the skid · outboard edge keeps its own thickness/.test(bom), "BOM line for the Top");

  console.log("5. ▼ / ▲, Lowest, Auto, the clamp");
  await click("sl-topDown"); await settle(4000); s1 = await snap();
  ok(s1.st.topZ === 17.5 && Math.abs(s1.top.want - 17.5) < 0.01, `▼ lowers the top 0.5 (${s1.st.topZ})`);
  await click("sl-topUp"); await settle(4000); s1 = await snap(); ok(s1.st.topZ === 18, "▲ raises it back");
  await click("sl-topLowest"); await settle(4000); s1 = await snap();
  ok(s1.top && !s1.top.limited && s1.st.topZ >= s1.top.min - 1e-9 && s1.st.topZ - s1.top.min < 0.1 + 1e-9, `Lowest: ${s1.st.topZ} (the limit ${s1.top && s1.top.min.toFixed(2)})`);
  await setVal("sl-topZ", "8", "input"); await settle(4000); s1 = await snap(); ch = await chain();
  ok(s1.top && s1.top.limited && Math.abs(s1.top.want - s1.top.min) < 1e-9, "a top under the lowest is clamped to it");
  ok(ch.some(x => x.lvl === "warn" && /^Top limited to/.test(x.msg)), "status: Top limited to …");
  await click("sl-topAuto"); await settle(4000); s1 = await snap();
  ok(s1.st.topZ === null && s1.top === null, "Auto clears the Top (the older rule)");

  console.log("6. Undo of Keep the bottom on the skid; Exact / copy off grey the Top row");
  await open(DIST + "#cfg=" + cfgOf(sets[0][1])); await page.evaluate(() => Shell._test.setTab("slider")); await settle();
  await click("sl-keepOnSkid"); await settle(4000);
  await page.evaluate(() => { const a = [...document.querySelectorAll("#sl-ioMsg a, #sl-ioMsg button")].find(e => /Undo/.test(e.textContent)); if (a) a.click(); }); await settle(4000);
  s1 = await snap(); ok(s1.tag === s0.tag && s1.st.topZ === null && s1.st.bottomZ === -16, `Undo restores the set (${s1.tag}, bottomZ ${s1.st.bottomZ})`);
  await setVal("sl-copyMode", "exact"); await settle(3000);
  ok(await disabled("sl-topZ"), "Exact copy: the Top row is greyed");
  ok((await text("sl-bottomZLbl")) === "Slider height", "Exact copy: the bottom row reads Slider height again");
  await setVal("sl-copySkidBottom", false); await settle(3000);
  ok(await disabled("sl-topZ") && await disabled("sl-topLowest"), "copy off: the Top row is greyed");

  console.log("7. The link round trip keeps the Top; the v7 set takes the Top as well");
  await open(DIST + "#cfg=" + cfgOf(sets[0][1])); await page.evaluate(() => Shell._test.setTab("slider")); await settle();
  await click("sl-keepOnSkid"); await settle(4000); const a1 = await snap();
  const hash = await page.evaluate(() => Shell._test.linkHash());
  await open(DIST + hash); await settle(4000); const a2 = await snap();
  ok(a2.tag === a1.tag && a2.st.topZ === 18 && a2.st.copyFloor === true && a2.n === a1.n && Math.abs(a2.sum - a1.sum) < 1e-3, "link round trip: same tag, Top and bytes");
  await open(DIST + "#cfg=" + cfgOf(sets[2][1])); await page.evaluate(() => Shell._test.setTab("slider")); await settle();
  await click("sl-keepOnSkid"); await settle(4000); const v7 = await snap(); ch = await chain();
  ok(v7.st.topZ === 27 && Math.abs(v7.bottom) < 1e-9 && !ch.some(x => x.lvl === "bad"), `v7: Keep the bottom on the skid keeps its top 27 (${v7.st.topZ}), no bad status`);
  console.log(`  REPORT v7 at top 27: thinnest wall ${v7.edges && v7.edges.thin.toFixed(2)} mm`);

  ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  console.log(`\n${passes} passed, ${fails} failed`);
  await browser.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
