#!/usr/bin/env node
/*
 * Browser checks for v0.43.0 (Manuals_Findings_and_Improvements_Spec.md, items 1, 2, 3 and 5):
 *  1. The fresh example truck: link lengths, frame mounts that fit the skid's 38.5 bolts, 90 mm shocks, nothing flagged.
 *  2. The lowers-reach-the-skid line: an older truck is flagged; it follows the Skid tab's own bolts.
 *  3. A wheelbase preset (Advanced and Basic) and the Front bumper's wheelbase move only the rear links; Undo; too short.
 *  4. Send to Suspension links: the length arrives centre to centre; a bent link keeps its bends; Undo.
 *  5. Centre to centre on the Suspension links tab against the law of cosines; older links keep their tag; links and files keep it.
 * Needs Playwright + Chromium:  node tests/browser/link-lengths.js
 */
"use strict";
const path = require("path");
const DIST = "file://" + path.join(__dirname, "..", "..", "dist", "rock_slider_skid_designer.html");
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
const near = (a, b, t) => Math.abs(a - b) <= t;
(async () => {
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } }); await offline(ctx, { oldWbFresh: false, oldLinksFresh: false }); // the real fresh page
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() !== "error" || /fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const ev = (f, a) => page.evaluate(f, a), settle = async () => { await idle(page, 1200); await page.waitForTimeout(150); };
  const open = async h => { await page.goto("about:blank"); await page.goto(DIST + (h || ""), { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await settle(); };
  const set = async (id, v) => { await ev(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, [id, String(v)]); await settle(); };
  const click = async id => { await ev(id => document.getElementById(id).click(), id); await settle(); };
  const tab = async t => { await ev(t => Shell._test.setTab(t), t); await settle(); };
  const undo = async pre => { await ev(pre => document.querySelector(`#${pre}-ioMsg .undoImport`).click(), pre); await settle(); };
  const G = () => ev(() => GeometryApp._test.readP()), txt = id => ev(id => document.getElementById(id).textContent, id);
  const len = (a, lk) => Math.hypot(a[lk].fr.u - a[lk].ax.u, a[lk].fr.y - a[lk].ax.y, a[lk].fr.z - a[lk].ax.z);
  const mode = async m => { await ev(m => TabKit.setMode(m), m); await settle(); };

  console.log("1. The fresh example truck");
  await open(); await mode("advanced"); await tab("geometry");
  let s = await G();
  ok(near(len(s.front, "lower"), 118, 0.5) && near(len(s.rear, "lower"), 136, 0.5) && near(len(s.front, "upper"), 108, 0.5) && near(len(s.rear, "upper"), 130, 0.5), `lowers ${len(s.front, "lower").toFixed(1)} / ${len(s.rear, "lower").toFixed(1)}, uppers ${len(s.front, "upper").toFixed(1)} / ${len(s.rear, "upper").toFixed(1)}`);
  ok(s.wb === 313 && s.wb - s.front.lower.fr.u - s.rear.lower.fr.u === 38.5, "the lowers' frame mounts are 38.5 apart");
  ok(s.front.shock.max === 90 && s.front.shock.min === 67 && s.rear.shock.max === 90 && await ev(() => document.getElementById("ge-shkSize").value) === "90", "both axles start on the 90 shock");
  ok(await ev(() => TabKit.status("ge")) === "ok" && !(await txt("ge-checks")), "nothing flagged on a fresh page: " + await txt("ge-checks"));
  ok(/38\.5 mm apart; the Skid tab's link bolts are 38\.5 apart/.test(await txt("ge-reach")), await txt("ge-reach"));

  console.log("2. Reaching the skid");
  await set("ge-f-front-lower-fr-u", 110);
  ok(await ev(() => TabKit.status("ge")) === "warn" && /56\.5 mm apart/.test(await txt("ge-checks")), "a short front lower is flagged: " + await txt("ge-checks"));
  await click("ge-reset");
  await tab("skid"); const L0 = await ev(() => { const x = SkidApp.current().M.bolts.map(b => b.x); return Math.max(...x) - Math.min(...x); });
  ok(near(L0, 38.5, 1e-6), "the fresh skid's link bolts are " + L0 + " apart");
  await set("sk-lenX", await ev(() => +document.getElementById("sk-lenX").value + 10));
  const L1 = await ev(() => { const x = SkidApp.current().M.bolts.map(b => b.x); return Math.max(...x) - Math.min(...x); });
  await tab("geometry");
  ok(new RegExp(`link bolts are ${L1.toFixed(1).replace(".", "\\.")} apart`).test(await txt("ge-checks")), `a longer skid (${L1.toFixed(1)}) is flagged: ` + await txt("ge-checks"));
  ok(L1 !== L0, "the longer skid moved its bolts");

  console.log("3. Wheelbase");
  await open(); await mode("advanced"); await tab("geometry"); const a = await G();
  await set("ge-g-wbPreset", "324"); let b = await G();
  ok(b.wb === 324 && JSON.stringify(b.front) === JSON.stringify(a.front), "324: the front links are unchanged");
  ok(["lower", "upper", "lowerR", "upperR", "upper3"].every(l => near(b.rear[l].fr.u - a.rear[l].fr.u, 11, 1e-9) && b.rear[l].ax.u === a.rear[l].ax.u) && JSON.stringify(b.rear.shock) === JSON.stringify(a.rear.shock), "…the rear links' frame ends move 11, the shocks stay");
  ok(/Rear links 11 mm longer, front links unchanged/.test(await txt("ge-ioMsg")) && /38\.5 mm apart/.test(await txt("ge-reach")), "…and it says so: " + await txt("ge-ioMsg"));
  ok(await ev(() => TabKit.status("ge")) === "ok", "…nothing flagged");
  await undo("ge"); ok(JSON.stringify((await G()).rear) === JSON.stringify(a.rear) && (await G()).wb === 313, "Undo puts the rear links and 313 back");
  await set("ge-g-wb", 324); ok(JSON.stringify((await G()).rear) === JSON.stringify(a.rear) && /49\.5 mm apart/.test(await txt("ge-checks")), "a typed wheelbase leaves the links alone and is flagged");
  await click("ge-useWb"); b = await G(); ok(b.wb === 313 && near(b.rear.lower.fr.u, a.rear.lower.fr.u - 11, 1e-9), "the Front bumper's wheelbase moves the rear links too");
  await click("ge-reset"); await set("ge-g-wb", 450); await set("ge-g-wbPreset", "313"); b = await G();
  ok(b.wb === 313 && b.rear.lower.fr.u === 146.5 && /too short/.test(await txt("ge-ioMsg")), "a change that would leave no rear link keeps the mounts and says so");
  await click("ge-reset"); await set("ge-g-wb", 450); await click("ge-reset"); await set("ge-g-wb", 450);
  await ev(() => { document.querySelector('.geAxTabs [data-tab="rear"], [data-tab="rear"][role="tab"]').click(); }); await settle();
  await set("ge-f-rear-lower-fr-u", 283.5); await set("ge-f-rear-upper-fr-u", 274); await set("ge-g-wbPreset", "313"); b = await G();
  ok(b.rear.lower.fr.u === 146.5 && b.rear.upper.fr.u === 137 && b.rear.lowerR.fr.u >= b.rear.lowerR.ax.u + 20, "a hidden right-side link never blocks the change");
  await click("ge-reset"); await mode("basic"); await ev(() => { const c = document.getElementById("ge-sSame"); c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); }); await settle();
  await set("ge-s-wbPreset", "330"); b = await G();
  ok(await ev(() => !document.getElementById("ge-sSame").checked && !!document.getElementById("ge-s-rear-lower-len")) && +(await ev(() => document.getElementById("ge-s-rear-lower-len").value)) === b.rear.lower.fr.u - b.rear.lower.ax.u, "Basic: a longer wheelbase shows the rear links on their own, at their new length");

  console.log("4. Send to Suspension links");
  await open(); await mode("advanced"); await tab("geometry");
  ok(/prints 78\.7 mm long: 117\.9 less 19\.6 at each end/.test(await txt("ge-printLen")), await txt("ge-printLen"));
  await click("ge-sendLinks");
  let k = await ev(() => ({ tab: Shell._test.getTab(), st: LinksApp.getState(), len: document.getElementById("lk-mLen").textContent, note: document.getElementById("lk-note").textContent, msg: document.getElementById("lk-ioMsg").textContent }));
  ok(k.tab === "links" && k.st.lenMode === "cc" && +k.st.ccLen === 117.9 && +k.st.rodAllow === 19.6 && +k.st.bendCount === 0 && /^78\.7/.test(k.len), `front lower: ${k.len}, straight (${k.msg})`);
  await undo("lk"); k = await ev(() => LinksApp.getState());
  ok(k.lenMode === "total" && +k.bendCount === 1 && +k.totalLen === 90 && !("ccLen" in k), "Undo puts the fresh link back");
  await set("lk-bend1Deg", 20);
  await tab("geometry");
  await ev(() => { const e = document.getElementById("ge-rodAllow"); for (const v of ["7", "70"]) { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); } e.dispatchEvent(new Event("change", { bubbles: true })); }); await settle();
  ok(await ev(() => +document.getElementById("ge-rodAllow").value === GeometryApp.getState().rodAllow), "an allowance out of range leaves the box showing the one in use");
  await set("ge-rodAllow", 15.5); await set("ge-sendLink", "rear.lower"); await click("ge-sendLinks");
  k = await ev(() => ({ st: LinksApp.getState(), tip: document.getElementById("lk-mChord").textContent, msg: document.getElementById("lk-ioMsg").textContent }));
  ok(+k.st.bendCount === 1 && +k.st.bend1Deg === 20 && +k.st.rodAllow === 15.5 && +k.st.ccLen === 136.3 && /1 bend kept/.test(k.msg), "a bent link keeps its bend: " + k.msg);
  const cfg = await ev(() => { Shell._test.saveNow(); return location.hash; }); await open(cfg); await tab("geometry");
  ok(await ev(() => +document.getElementById("ge-rodAllow").value === 15.5 && GeometryApp.getState().rodAllow === 15.5), "the set's link keeps the allowance");
  await click("ge-reset"); ok(await ev(() => +document.getElementById("ge-rodAllow").value === 19.6 && !("rodAllow" in GeometryApp.designState())), "Reset: 19.6, and it isn't stored");

  console.log("5. Centre to centre on the Suspension links tab");
  await tab("links"); await click("lk-reset"); const tag0 = await ev(() => LinksApp.tag());
  await set("lk-lenMode", "cc"); const cc0 = await ev(() => +document.getElementById("lk-ccLen").value);
  const half = 45 + 19.6, chord = (x, d) => 2 * x * Math.cos(d * Math.PI / 360);
  ok(near(cc0, chord(half, 30), 0.06) && near(await ev(() => +document.getElementById("lk-totalLen").value), 90, 0.1), `switching over keeps the link as it is (${cc0}; by hand ${chord(half, 30).toFixed(2)})`);
  for (const [cc, deg] of [[118, 0], [136, 25], [130, 60]]) {
    await set("lk-bend1Deg", deg); await set("lk-ccLen", cc);
    const tot = await ev(() => { const P = LinksApp._test.readP(); return P.segLen.reduce((a, b) => a + b, 0) + P.headLen_A + P.headLen_B + P.transLen_A + P.transLen_B; });
    ok(near(chord(tot / 2 + 19.6, deg), cc, 1e-6), `${cc} centre to centre with one ${deg}° bend: ${tot.toFixed(2)} printed`); }
  await set("lk-bendCount", 3); await set("lk-ccLen", 150);
  ok(/150\.0 mm centre to centre/.test(await txt("lk-note")), "three bends out of plane: " + await txt("lk-note"));
  await set("lk-ccLen", 60); ok(/too short/.test(await txt("lk-note")), "too short is flagged: " + await txt("lk-note"));
  await click("lk-reset"); ok(await ev(() => LinksApp.tag()) === tag0 && await ev(() => getComputedStyle(document.getElementById("lk-rowCC")).display) === "none", "back on Total length the link has its old tag (" + tag0 + ")");
  ok(!errors.length, "no page errors " + errors.join(" | ").slice(0, 400));
  await browser.close();
  console.log(`${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
