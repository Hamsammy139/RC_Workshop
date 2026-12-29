#!/usr/bin/env node
/*
 * v0.59.0: the slider's height without its lip (dims.js "sl-Hn", the tile beside Size).
 * The check is the same slider built with the lip, end wall and end tab switched off: its height must be the number shown.
 */
"use strict";
const path = require("path"), DIST = "file://" + path.join(__dirname, "..", "..", "dist", "rock_slider_skid_designer.html");
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
(async () => {
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch(), ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } }); await offline(ctx, { oldUnderside: false });
  const errors = [], page = await ctx.newPage(); page.on("pageerror", e => errors.push(e.message));
  await page.goto(DIST, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 });
  await page.evaluate(() => Shell._test.setTab("slider")); await idle(page);
  const set = async o => { await page.evaluate(o => { for (const [i, v] of Object.entries(o)) { const e = document.getElementById("sl-" + i); if (e.type === "checkbox") e.checked = v; else { e.value = v; if (String(e.value) !== String(v)) throw new Error("sl-" + i + " does not take " + v); }
    e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); } }, o); await idle(page); };
  const read = () => page.evaluate(() => { const t = id => { const e = document.getElementById(id); return e && !e.hidden ? e.querySelector(".v").textContent : null; }, l = document.querySelector('.dimLbl[data-dim="sl-Hn"]');
    return { H: parseFloat(t("sl-mSize").split("×")[2]), n: t("sl-mNoLip") === null ? null : parseFloat(t("sl-mNoLip")), k: t("sl-mNoLip") === null ? null : document.querySelector("#sl-mNoLip .k").textContent, label: l && l.textContent }; });
  const bare = { lipEnabled: false, endWallOn: false, endTabOn: false };
  const lip = { lipEnabled: true, lipDir: "up", lipSide: "both", lipHeight: 6, lipAngle: 0 };
  const cases = [["lip", {}, lip, "Height without lip"], ["sloped lip", {}, Object.assign({}, lip, { lipAngle: 3 }), "Height without lip"],
    ["left lip only", {}, Object.assign({}, lip, { lipSide: "left" }), "Height without lip"], ["right lip only", {}, Object.assign({}, lip, { lipSide: "right" }), "Height without lip"], ["lip, pitched", { pitch: 4 }, lip, "Height without lip"],
    ["lip and end wall", { pitch: 0 }, Object.assign({}, lip, { endWallOn: true }), "Height without lip, end wall"],
    ["lip, end wall and end tab", {}, Object.assign({}, lip, { endWallOn: true, endTabOn: true }), "Height without lip, end wall, end tab"],
    ["lip, no skid tab", { frameMountStyle: "integrated" }, lip, "Height without lip"]];
  for (const [nm, base, rim, k] of cases) {
    await set(Object.assign({}, base, bare)); const a = await read(); ok(a.n === null && !a.label, `${nm}: nothing extra without a rim`);
    await set(rim); const b = await read();
    ok(b.n === a.H && b.H > b.n, `${nm}: ${b.n} without it (the bare slider is ${a.H}), ${b.H} in all`);
    ok(b.k === k && b.label === `${b.n} no lip`, `${nm}: words "${b.k}", "${b.label}"`);
  }
  // a frame tab that stands taller than the lip: both heights are the same, so only one shows
  await set(Object.assign({ frameMountStyle: "tab" }, bare)); const t0 = await read(); await set(lip); const t1 = await read();
  ok(t0.H === t1.H && t1.n === null, `a tab taller than the lip: one height (${t0.H}, ${t1.H}, ${t1.n})`);
  ok(errors.length === 0, "no page errors: " + errors.slice(0, 3).join(" | "));
  console.log(`\n${passes} passed, ${fails} failed`); await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
