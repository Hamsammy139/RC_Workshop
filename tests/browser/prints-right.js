#!/usr/bin/env node
/*
 * Browser checks for v0.36.0 (Next_Level_Roadmap_Spec.md Release 1): long standoffs on their side, the slider tab's bolt seat,
 * the battery tray's floor on the bed with loose spacers, and the status chip's "Ready, needs supports".
 * Needs Playwright + Chromium:  node tests/browser/prints-right.js
 */
"use strict";
const path = require("path");
const DIST = "file://" + path.join(__dirname, "..", "..", "dist", "rock_slider_skid_designer.html");
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };

(async () => {
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch(process.env.CHROME ? { executablePath: process.env.CHROME } : undefined);
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } });
  await offline(ctx, { theme: null, pose: null, oldM3Fresh: false, oldWbFresh: false, oldBatteryFresh: false }); // today's fresh page
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  const open = async () => { await page.goto("about:blank"); await page.goto(DIST, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 500); };
  const tab = async t => { await page.click(`#tabBar [data-tab="${t}"]`); await idle(page); };
  const setVal = async (id, v) => { await page.evaluate(([id, v]) => { const e = document.getElementById(id); if (e.type === "checkbox") e.checked = !!v; else e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, [id, v]); await idle(page); };
  const val = id => page.evaluate(id => document.getElementById(id).value, id);
  const shown = id => page.evaluate(id => { const e = document.getElementById(id); return e.hidden ? "" : e.textContent; }, id);
  const chip = () => page.evaluate(() => { const c = [...document.querySelectorAll(".tkChip")].find(c => c.offsetParent); return c ? { text: c.textContent.trim().replace(/^\W|^i(?=R)/, ""), level: c.dataset.level || c.className, title: c.title } : null; });
  // a binary STL's size, and its area lying on the bed
  const stl = app => page.evaluate(app => { const f = window[app] ? window[app].files(false) : eval(app).files(false), d = f[0].data, b = d.buffer ? d : new Uint8Array(d), v = new DataView(b.buffer, b.byteOffset, b.byteLength), n = v.getUint32(80, true);
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], T = [];
    for (let i = 0; i < n; i++) { const t = []; for (let k = 0; k < 9; k++) { const x = v.getFloat32(84 + i * 50 + 12 + k * 4, true); t.push(x); lo[k % 3] = Math.min(lo[k % 3], x); hi[k % 3] = Math.max(hi[k % 3], x); } T.push(t); }
    let bed = 0; for (const t of T) if ([2, 5, 8].every(k => t[k] - lo[2] < 0.01)) bed += Math.abs((t[3] - t[0]) * (t[7] - t[1]) - (t[6] - t[0]) * (t[4] - t[1])) / 2;
    return { name: f[0].name, dim: hi.map((h, i) => +(h - lo[i]).toFixed(2)), bed: +bed.toFixed(1), n }; }, app);
  const state = app => page.evaluate(app => JSON.parse(JSON.stringify(eval(app).getState())), app);

  console.log("1. Standoffs: long ones on their side, the tag unchanged, an older design back on Auto");
  await open(); await tab("standoff");
  await setVal("so-shape", "hex"); await setVal("so-outerSize", 8); await setVal("so-lenL", 79);
  const tag = async () => { await page.waitForTimeout(150); return page.evaluate(() => document.getElementById("so-tag").textContent); }; // the tag is written 60 ms after an edit (foldkit.js), which idle() doesn't wait for
  const auto = await stl("StandoffApp"), tagAuto = await tag(), saved = await state("StandoffApp");
  ok(/_side\.stl$/.test(auto.name) && Math.max(auto.dim[0], auto.dim[1]) === 79 && auto.dim[2] < 9.3, `hex 8 × 79 lies down: ${auto.name} ${auto.dim}`);
  ok(!("printPose" in saved), "Auto isn't written into the design, so a saved one keeps its tag");
  const dimKeys = await page.evaluate(() => StandoffApp.onSide()); ok(dimKeys === true, "the 3D dimensions know it lies down");
  await setVal("so-printPose", "stand");
  const st = await stl("StandoffApp"), tagStand = await tag();
  ok(!/_side/.test(st.name) && st.dim[2] === 79, `Standing: ${st.name} ${st.dim}`);
  ok(tagStand !== tagAuto, `Standing is part of the design (${tagAuto} → ${tagStand})`);
  await page.evaluate(s => StandoffApp.applyState(s), saved); await idle(page);
  ok(await val("so-printPose") === "auto" && await tag() === tagAuto && /_side/.test((await stl("StandoffApp")).name), "opening an older design while on Standing goes back to Auto, with its tag");
  { // v0.36.1: Length from the Skid tab's width
    const btn = () => page.evaluate(() => { const b = document.getElementById("so-useSkidW"); return { text: b.textContent, off: b.disabled }; });
    await tab("skid"); await setVal("sk-widY", 79.5); await tab("standoff");
    const b0 = await btn(), setTag = () => page.evaluate(() => Shell._test.tag()), t0 = await setTag();
    ok(b0.text === "Use the Skid tab's width (79.5)" && !b0.off, "the button shows the skid's width: " + b0.text);
    await page.click("#so-useSkidW"); await idle(page);
    const s = await stl("StandoffApp");
    ok(+await val("so-lenL") === 79.5 && (await btn()).off && Math.max(s.dim[0], s.dim[1]) === 79.5 && /_side\.stl$/.test(s.name), `it sets the length, then greys out: ${s.name} ${s.dim}`);
    ok(await setTag() === t0, "the set tag is unchanged");
    await page.evaluate(() => { const u = [...document.querySelectorAll("#so-ioMsg button, #so-ioMsg a")].find(b => /Undo/.test(b.textContent)); u.click(); }); await idle(page);
    ok(+await val("so-lenL") === 79 && !(await btn()).off, "Undo restores 79");
    // a blind bore deeper than the skid is wide comes back with Undo
    await page.evaluate(() => { const t = document.getElementById("so-through"); t.checked = false; t.dispatchEvent(new Event("change", { bubbles: true })); });
    await setVal("so-lenL", 150); await setVal("so-blindDepthR", 140); const deep = await tag();
    await page.click("#so-useSkidW"); await idle(page);
    await page.evaluate(() => { const u = [...document.querySelectorAll("#so-ioMsg button, #so-ioMsg a")].find(b => /Undo/.test(b.textContent)); u.click(); }); await idle(page);
    ok(+await val("so-blindDepthR") === 140 && await tag() === deep, "Undo restores a deep blind bore too: " + await val("so-blindDepthR"));
    ok(await page.evaluate(() => !/Z=0/.test(document.getElementById("so-panel").textContent)), "no Z=0 wording left");
  }
  await setVal("so-lenL", 20); ok(!/_side/.test((await stl("StandoffApp")).name), "a short one stands");

  console.log("2. Slider: 3 mm of tab under the bolt head");
  await open(); await tab("slider");
  ok(+await val("sl-skidTabCbDepth") === 2 && +await val("sl-mountTabThickness") === 5, "fresh: 2.0 deep in a 5 mm tab");
  ok(await shown("sl-skidTabCbInfo") === "", "no line at the fresh depth");
  await setVal("sl-mountTabThickness", 6); ok(+await val("sl-skidTabCbDepth") === 3, "a 6 mm tab: 3.0 (" + await val("sl-skidTabCbDepth") + ")");
  await setVal("sl-mountTabThickness", 8); ok(+await val("sl-skidTabCbDepth") === 3.4, "an 8 mm tab: 3.4, a full head (" + await val("sl-skidTabCbDepth") + ")");
  await setVal("sl-mountTabThickness", 5); await setVal("sl-skidTabCbDepth", 3.4);
  ok(/^1\.6 mm of the 5\.0 mm tab is left under the bolt head/.test(await shown("sl-skidTabCbInfo")), "a saved 3.4 keeps its depth and says so: " + await shown("sl-skidTabCbInfo"));
  await setVal("sl-mountTabThickness", 6); ok(+await val("sl-skidTabCbDepth") === 3.4, "a typed depth doesn't follow the tab");

  console.log("3. Battery tray: the floor on the bed, the height as spacers");
  await open(); await tab("batteryTray");
  const riser = +await val("bt-riser"), tray = await stl("BatteryTrayApp"), at = await page.evaluate(() => BatteryTrayApp.current().built.holePts.length);
  ok(riser > 0 && at === 4 && tray.bed > 3000, `the floor lies on the bed: ${tray.bed} mm² (${at} spacers of ${riser})`);
  const hang = await page.evaluate(() => { const c = BatteryTrayApp.current(); const big = p => SupportCheck.find(p).filter(h => h.area > 1000).length; return { print: big(c.print.pos), fitted: big(c.built.pos) }; }); // the walls are shells sunk into the floor: only a floor-sized underside counts here
  ok(hang.print === 0 && hang.fitted === 1, `nothing hangs as exported (${hang.print}); as fitted the floor would (${hang.fitted})`);
  ok((await chip()).text === "Ready to print", "chip: " + (await chip()).text);
  await setVal("bt-riser", 0); const flat = await page.evaluate(() => { const c = BatteryTrayApp.current(); return c.print.pos === c.built.pos && c.print.spacers === 0; });
  ok(flat, "no height above the rail: the tray as before, no spacers");

  console.log("4. The status chip tells supports from errors");
  for (const [t, want] of [["skid", 0], ["slider", 0], ["bumper", 0], ["rearBumper", 0], ["flatbed", 1], ["bodyMount", 1], ["accessories", 0]]) {
    await tab(t); const c = await chip();
    ok(c && c.text === (want ? "Ready, needs supports" : "Ready to print") && (!want || (c.level === "support" && /supports/.test(c.title))), `${t}: ${c && c.text} (${c && c.title})`);
  }
  ok(errors.length === 0, "no page errors: " + errors.slice(0, 4).join(" | "));
  await browser.close();
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
