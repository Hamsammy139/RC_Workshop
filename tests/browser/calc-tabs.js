#!/usr/bin/env node
/*
 * Browser checks for v0.66.0 (Gearing_Weight_Tip_Spec.md): the Gearing and Weight & tip tabs.
 *  1. Gearing: the fresh page, the spec's example typed in, whole pinions, inches, bad numbers, the battery list.
 *  2. Open this pair in the Gear tab, with Undo.
 *  3. Weight & tip: the spec's example, typed CG height, the width helper, warnings, overdrive, bad numbers.
 *  4. The CG height to Link geometry and its wheelbase and track back, with Undo.
 *  5. Reset, the link, the design files, hostile input, the set's ZIP, Identify; the set tag never changes; narrow windows and themes.
 * Needs Playwright + Chromium:  node tests/browser/calc-tabs.js
 */
"use strict";
const path = require("path");
const DIST = "file://" + path.join(__dirname, "..", "..", "dist", "rock_slider_skid_designer.html");
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
(async () => {
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 850 } }); await offline(ctx, { oldWbFresh: false, oldLinksFresh: false });
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() !== "error" || /fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  page.on("dialog", d => { errors.push("dialog " + d.message()); d.dismiss(); });
  const ev = (f, a) => page.evaluate(f, a), settle = async () => { await idle(page, 600); await page.waitForTimeout(90); };
  const open = async h => { await page.goto("about:blank"); await page.goto(DIST + (h || ""), { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await settle(); };
  const set = async vals => { await ev(vals => { for (const [id, v] of Object.entries(vals)) { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); } }, vals); await settle(); };
  const click = async id => { await ev(id => document.getElementById(id).click(), id); await settle(); };
  const tab = async t => { await ev(t => Shell._test.setTab(t), t); await settle(); };
  const undo = async pre => { await ev(pre => document.querySelector(`#${pre}-ioMsg .undoImport`).click(), pre); await settle(); };
  const txt = id => ev(id => document.getElementById(id).textContent.replace(/\s+/g, " ").trim(), id), shown = id => ev(id => document.getElementById(id).getClientRects().length > 0, id);
  const setTag = () => ev(() => Shell._test.fullState && document.getElementById("shellHead") ? (Shell.tag ? Shell.tag() : "") : "");
  const has = async (id, ...res) => { const t = await txt(id); res.forEach(r => ok(r.test(t), `#${id} ${r}: ${t.slice(0, 260)}`)); };
  const noNaN = async pre => ok(!/NaN|Infinity|undefined|null/.test(await txt(pre + "-hud") + await txt(pre + "-grid") + await txt(pre + "-note")), `${pre}: no NaN on the page`);

  console.log("1. Gearing");
  await open(); await ev(() => TabKit.setMode("advanced")); const tag0 = await setTag();
  await tab("gearing");
  ok(await shown("gx-hud") && await shown("gx-example") && await ev(() => TabKit.status("gx")) === "ok" && /No problems/.test(await txt("gx-status")), "the fresh page says its numbers are examples, with no problems");
  await has("gx-tFd", /44\.97/); await noNaN("gx");
  await set({ "gx-trans": "2.6" }); ok(!await shown("gx-example"), "an edit takes the badge off");
  await has("gx-tFd", /30\.37/); await has("gx-tRpm", /658/); await has("gx-tKmh", /14\.9.*9\.2/); await has("gx-tRoll", /12\.41/); await has("gx-tIdeal", /12\.7/); await has("gx-tNew", /\+10\.0%/);
  await has("gx-now", /19980 rpm/, /14\.88 km\/h/, /9\.25 mph/); await has("gx-swap", /−9\.1%/);
  await has("gx-pins", /13Tclosest ?15\.20 km\/h.*\+2\.1%/, /12T ?14\.03 km\/h.*−5\.7%/, /0\.40 mm closer/);
  await has("gx-pinCap", /12\.7 teeth/, /14T to 13T raises the final drive by 14\/13 and lowers the speed by 13\/14/);
  await set({ "gx-portal": "14/10" }); await has("gx-tFd", /42\.52/); await has("gx-now", /10\.63 km\/h/); await set({ "gx-portal": "1" });
  await set({ "gx-units": "in" });
  ok(await ev(() => document.getElementById("gx-tire").value) === "4.7244" && /Tire Ø now \(in\)/.test(await txt("gx-pbody")) && Math.abs(await ev(() => GearingApp.getState().tire) - 120) < 1e-9, "inches show, the design stays in mm");
  await has("gx-now", /Tire 4\.72 in/, /14\.88 km\/h/); const rt = await ev(() => GearingApp.tag()); await set({ "gx-units": "mm" }); ok(await ev(() => GearingApp.tag()) === rt && await ev(() => document.getElementById("gx-tire").value) === "120", "the units aren't in the tag, and mm comes back exactly");
  await set({ "gx-batt": "7.4" }); ok(await ev(() => GearingApp.getState().volts) === 7.4, "2S fills in 7.4 V"); await set({ "gx-volts": "9" }); ok(await ev(() => document.getElementById("gx-batt").value) === "", "another voltage reads Typed");
  for (const [id, v] of [["gx-kv", "0"], ["gx-kv", ""], ["gx-pinion", "13.5"], ["gx-spur", "-3"], ["gx-trans", "abc"], ["gx-axle", "0/3"], ["gx-tire", "0"]]) {
    const was = await ev(id => document.getElementById(id).value, id); await set({ [id]: v }); await noNaN("gx");
    ok(await ev(() => TabKit.status("gx")) === "bad" && await ev(id => document.getElementById(id).getAttribute("aria-invalid"), id) === "true" && (await txt("gx-checks")).length > 10 && /^Final drive ?–?$/.test(await txt("gx-tFd")), `${id} = "${v}" is refused with a message: ${await txt("gx-checks")}`);
    await set({ [id]: was }); }
  ok(await ev(() => TabKit.status("gx")) === "ok", "good numbers clear it");
  await set({ "gx-newTire": "" }); await has("gx-now", /km\/h/); await has("gx-checks", /New tire/); await set({ "gx-newTire": "132" });
  await set({ "gx-module": "" }); await has("gx-pins", /13T/, /–/); await has("gx-checks", /Module/); await ev(() => TabKit.setMode("basic")); await settle(); ok(await ev(() => TabKit.status("gx")) === "ok" && !await shown("gx-module"), "Basic doesn't ask for a box it hides"); await ev(() => TabKit.setMode("advanced")); await settle(); ok(await ev(() => TabKit.status("gx")) === "bad", "Advanced does"); await set({ "gx-module": "0.8" });
  await set({ "gx-newTire": "300" }); await has("gx-pins", /14Tyours now/); await set({ "gx-newTire": "132" });

  console.log("2. Open this pair in the Gear tab");
  await tab("gear"); const g0 = await ev(() => JSON.stringify(GearApp.designState())); await tab("gearing"); await set({ "gx-pinion": "17", "gx-spur": "61" }); await click("gx-openPair");
  let g = await ev(() => ({ tab: Shell._test.getTab(), s: GearApp.getState(), P: GearApp._test.readP() })); const old = JSON.parse(g0);
  ok(g.tab === "gear" && g.P.mode === "mesh" && g.P.z1 === 17 && g.P.z2 === 61 && String(g.s.m) === String(old.m) && String(g.s.bore) === String(old.bore), "a 17 / 61 mesh pair, the tooth size and bore kept"); ok(+g.s.x1 < 0.05 && +g.s.x2 === 0, `the 11T gear's profile shift doesn't stay (${g.s.x1}, ${g.s.x2})`);
  await has("gr-ioMsg", /17T and spur 61T from Gearing/); await undo("gr"); ok(await ev(() => JSON.stringify(GearApp.designState())) === g0, "Undo puts the gear back");
  await tab("gearing"); await set({ "gx-pinion": "3" }); ok(await ev(() => document.getElementById("gx-openPair").disabled), "a pinion the Gear tab can't draw turns the button off"); await set({ "gx-pinion": "14" });

  console.log("3. Weight & tip");
  await tab("weight"); ok(await shown("wt-hud") && await shown("wt-example") && !await shown("gx-hud") && await ev(() => TabKit.status("wt")) === "ok", "the fresh page: example numbers, nothing flagged"); await has("wt-tBack", /68\.0/);
  await set({ "wt-wb": "318" }); ok(!await shown("wt-example"), "an edit takes the badge off");
  await has("wt-tTotal", /3710/); await has("wt-tFront", /56\.1 \/ 43\.9/); await has("wt-tCg", /70\.8/); await has("wt-tSide", /56\.0/); await has("wt-tBack", /68\.3/); await has("wt-tOd", /28\.6/);
  await has("wt-balCap", /Add 171 g at the front axle.*86 g left and 85 g right/); await has("wt-bal", /50\.4%/, /50\.1%/); await has("wt-tips", /63\.1°/, /53\.8°/, /66\.7°/, /61\.2°/); await has("wt-tipCap", /144\.6 mm/);
  await has("wt-loop", /45° ?1\.07 g/, /55° ?0\.62 g/, /65°your climb/); await noNaN("wt");
  ok(await shown("wt-tiltRow") && !await shown("wt-cgHRow") && await shown("wt-steps"), "a tilt test asks for the angle"); await set({ "wt-cgBy": "typed", "wt-cgH": "80" });
  ok(!await shown("wt-tiltRow") && await shown("wt-cgHRow") && !await shown("wt-steps"), "Typed asks for the height"); await has("wt-tCg", /80\.0/); await set({ "wt-cgBy": "tilt" });
  await click("wt-useWidth"); ok(await ev(() => WeightApp.getState().track) === 210, "255 outside less a 45 tire is 210"); await set({ "wt-outW": "260" }); const t1 = await ev(() => WeightApp.tag()); await click("wt-useWidth"); ok(await ev(() => WeightApp.getState().track) === 215, "the helper sets the track"); await undo("wt"); ok(await ev(() => WeightApp.getState().track) === 210 && await ev(() => WeightApp.tag()) === t1, "…with Undo; the helper's own boxes aren't in the tag");
  await set({ "wt-fl": "1250" }); await has("wt-checks", /% of the weight is on the left/); ok(await ev(() => TabKit.status("wt")) === "warn", "an uneven truck is flagged"); await set({ "wt-fl": "1050" });
  await set({ "wt-climb": "67" }); await has("wt-checks", /On the new tire it tips over backward at 66\.7°/); await set({ "wt-climb": "75" }); await has("wt-checks", /tips over backward at 68\.3°/); await has("wt-loop", /tips over/); await set({ "wt-climb": "65" });
  await set({ "wt-target": "50" }); await has("wt-balCap", /at the rear axle/); await set({ "wt-target": "58" });
  await set({ "wt-odBy": "pct", "wt-odF": "13.7", "wt-odR": "13.2" }); ok(await shown("wt-odFRow") && !await shown("wt-fdFRow"), "two percentages"); await has("wt-tOd", /28\.7/); await has("wt-od", /added: \+26\.9%/); await set({ "wt-odBy": "ratio" });
  for (const [id, v] of [["wt-fl", "0"], ["wt-wb", ""], ["wt-tilt", "10"], ["wt-target", "100"], ["wt-fdF", "x"], ["wt-newTire", "-1"]]) {
    const was = await ev(id => document.getElementById(id).value, id); await set({ [id]: v }); await noNaN("wt"); ok(await ev(() => TabKit.status("wt")) === "bad" && (await txt("wt-checks")).length > 10, `${id} = "${v}" is refused: ${await txt("wt-checks")}`);
    if (id === "wt-tilt") { await has("wt-bal", /56\.1%/); await has("wt-tips", /Fix the numbers/); } if (id === "wt-newTire") { await has("wt-tCg", /70\.8/); await has("wt-tips", /68\.3°/); await tab("geometry"); await click("ge-useCg"); await has("ge-ioMsg", /→ 71 mm|already 71/); if (await ev(() => !!document.querySelector("#ge-ioMsg .undoImport"))) await undo("ge"); await tab("weight"); } await set({ [id]: was }); }

  console.log("4. Link geometry");
  await tab("geometry"); const cg0 = await ev(() => GeometryApp.getState().cg); await click("ge-useCg");
  ok(await ev(() => GeometryApp.getState().cg) === 71, "the CG height arrives, to the millimeter"); await has("ge-ioMsg", new RegExp(`CG height from Weight & tip: ${cg0} → 71 mm`)); ok(!/example numbers/.test(await txt("ge-ioMsg")), "a typed truck carries no example note");
  await undo("ge"); ok(await ev(() => GeometryApp.getState().cg) === cg0, "Undo"); await ev(() => { document.getElementById("ge-g-wb").value = 330; document.getElementById("ge-g-wb").dispatchEvent(new Event("input", { bubbles: true })); }); await settle();
  await tab("weight"); await click("wt-useGeo"); let w = await ev(() => WeightApp.getState()); const gs = await ev(() => GeometryApp.getState()); ok(w.wb === gs.wb && w.wb === 330 && w.track === gs.track, "the wheelbase and track come back"); await has("wt-ioMsg", /318 → 330/);
  await undo("wt"); ok(await ev(() => WeightApp.getState().wb) === 318, "Undo"); await set({ "wt-tilt": "" }); await tab("geometry"); await click("ge-useCg"); await has("ge-ioMsg", /no CG height yet/); ok(await ev(() => GeometryApp.getState().cg) === cg0, "no height, no change"); await tab("weight"); await set({ "wt-tilt": "56" });

  console.log("5. Links, files, the set");
  const st = await ev(() => ({ g: GearingApp.getState(), w: WeightApp.getState(), gt: GearingApp.tag(), wt: WeightApp.tag() })); const hash = await ev(() => { Shell._test.saveNow(); return location.hash; });
  ok(await setTag() === tag0, "the set tag never changed"); ok(/^R[0-9a-f]{6}$/.test(st.gt) && /^W[0-9a-f]{6}$/.test(st.wt), `tags ${st.gt} ${st.wt}`);
  await open(hash); await tab("gearing"); await tab("weight"); ok(JSON.stringify(await ev(() => ({ g: GearingApp.getState(), w: WeightApp.getState(), gt: GearingApp.tag(), wt: WeightApp.tag() }))) === JSON.stringify(st), "the link brings both back");
  const files = await ev(() => ["gearing", "weight"].map(k => Shell.designFile(k).text)); await click("wt-reset"); ok(await shown("wt-example"), "Reset brings the example and its badge back"); await tab("gearing"); await click("gx-reset"); ok(await shown("gx-example"), "…on both");
  for (const [i, k] of [[0, "gearing"], [1, "weight"]]) { const r = await ev(t => { const m = document.getElementById("sk-ioMsg"); Shell.importText(t, "file", m); return m.textContent; }, files[i]); await settle(); ok(JSON.stringify(await ev(k => (k === "gearing" ? GearingApp : WeightApp).getState(), k)) === JSON.stringify(k === "gearing" ? st.g : st.w), `${k}: the design file loads back (${r.slice(0, 80)})`); }
  const bad = await ev(() => { GearingApp.applyState({ kv: "<img src=x onerror=alert(1)>", spur: 1e400, pinion: {}, trans: "<img src=x onerror=alert(1)>", units: "<b>", tire: [1] }); WeightApp.applyState({ fl: "x", rr: null, track: NaN, cgBy: "<i>", fdF: "'\"><script>alert(1)</script>" }); return [GearingApp.getState(), WeightApp.getState()]; }); await settle();
  ok(bad[0].kv === null && bad[0].units === "mm" && bad[1].cgBy === "tilt" && bad[1].fl === null && await ev(() => !document.querySelector("#gx-hud img, #wt-hud script, #gx-checks img")), "a hostile design is read key by key and never drawn as HTML"); await noNaN("gx"); await noNaN("wt");
  await ev(s => { GearingApp.applyState(s.g); WeightApp.applyState(s.w); }, st); await settle();
  const sh = await ev(() => { const d = f => new TextDecoder().decode(f.data); return [d(GearingApp.files(false)[0]), d(WeightApp.files(false)[0]), GearingApp.bomLines().join("\n"), WeightApp.bomLines().join("\n"), GearingApp.files(true)[0].name, WeightApp.files(true)[0].name]; });
  await tab("gearing"); const fd = (await txt("gx-tFd")).match(/[\d.]+/)[0]; ok(sh[0].includes(`final drive ${fd} : 1`) && /13T: /.test(sh[0]) && !/Example numbers/.test(sh[0]), `the gearing sheet has the page's final drive, ${fd}`); await tab("weight"); ok(/CG 70\.8 mm, side 56\.0°, backward 68\.3°, forward 63\.1°/.test(sh[1]) && /\+28\.6%/.test(sh[1]), "the weight sheet: " + sh[1].slice(0, 500)); ok(!/NaN|undefined|—/.test(sh.join()), "clean text");
  ok(await ev(n => { const a = parseExportName(n[0]), b = parseExportName(n[1]); return a.ok && b.ok && kindTab(a).tab === "gearing" && kindTab(b).tab === "weight"; }, [sh[4], sh[5]]), `Identify knows ${sh[4]} and ${sh[5]}`);
  ok(await ev(() => ["gearing", "weight"].every(k => { const A = k === "gearing" ? GearingApp : WeightApp, D = A.K.download; let n = ""; A.K.download = (b, name) => { n = name; }; A.exportFile("zip"); A.K.download = D; const p = parseExportName(n.replace(/^.*\//, "")); return /\.zip$/.test(n) && p.ok && kindTab(p).tab === k; })), "…and both tabs' ZIPs");
  ok(await ev(() => { const s = [GearingApp.getState(), WeightApp.getState()]; GearingApp.applyState({ kv: 1800, spur: 56, pinion: 14 }); WeightApp.applyState({ fl: 1050, rr: 810, track: 210 }); const t = [GearingApp, WeightApp].map(A => A.bomLines().join()); GearingApp.applyState(s[0]); WeightApp.applyState(s[1]); return t.every(x => /Example numbers/.test(x)) && ![GearingApp, WeightApp].some(A => /Example numbers/.test(A.bomLines().join())); }), "the BOM says when the numbers are the example's");
  await tab("assembly"); await ev(() => ["gearing", "weight"].forEach(k => { const c = document.getElementById("as-part-" + k); if (!c.checked) c.click(); })); await settle();
  ok(await ev(() => document.getElementById("gx-inZip").checked && document.getElementById("wt-inZip").checked) && await setTag() === tag0, "Assembly's boxes tick the tabs' own, and the set tag stays");
  for (const th of ["dark", "light", "contrast"]) { await ev(t => Theme.apply(t), th); for (const t of ["gearing", "weight"]) { await tab(t); ok(await ev(() => document.documentElement.scrollWidth <= innerWidth), `${th} ${t}: nothing runs off the page`); } }
  for (const w of [1366, 1440, 1536]) { await page.setViewportSize({ width: w, height: 850 }); await settle(); ok(await ev(() => new Set([...document.querySelectorAll("#tabBar button")].filter(b => b.offsetParent).map(b => Math.round(b.getBoundingClientRect().top))).size) === 1, `every tab on one row at ${w}`); } await page.setViewportSize({ width: 1366, height: 850 }); await settle(); await ev(() => TabKit.setMode("basic")); await settle(); ok(!await shown("wt-outW") && await shown("wt-wb"), "Basic hides the width helper");
  await tab("skid"); ok(!await shown("wt-hud") && !await shown("gx-hud"), "the sheets leave with their tabs");
  ok(!errors.length, "no page errors " + errors.join(" | ").slice(0, 400));
  await browser.close();
  console.log(`${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
