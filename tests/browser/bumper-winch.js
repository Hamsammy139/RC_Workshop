#!/usr/bin/env node
/* Browser checks for v0.67.0 (Next_Level_Roadmap_Spec.md R4.1 to R4.5): the Front bumper's Winch section and the width preset.
   Needs Playwright + Chromium:  node tests/browser/bumper-winch.js */
"use strict";
const path = require("path"), fs = require("fs"), DIST = "file://" + path.join(__dirname, "..", "..", "dist", "rock_slider_skid_designer.html");
const OUT = path.join(__dirname, "out"); fs.mkdirSync(OUT, { recursive: true });
let fails = 0, passes = 0; const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
(async () => {
  const { launch, idle, offline } = require("./helpers.js"), browser = await launch(), ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } }); await offline(ctx);
  const errors = [], page = await ctx.newPage(); page.on("pageerror", e => errors.push(e.message));
  const settle = () => idle(page, 1200), ev = (f, a) => page.evaluate(f, a);
  const set = (id, v) => ev(([id, v]) => { const e = document.getElementById(id); if (e.type === "checkbox") e.checked = !!v; else e.value = v; e.dispatchEvent(new Event(e.tagName === "SELECT" || e.type === "checkbox" ? "change" : "input", { bubbles: true })); }, [id, v]);
  const text = id => ev(id => document.getElementById(id).textContent, id), val = id => ev(id => document.getElementById(id).value, id), off = id => ev(id => document.getElementById(id).disabled, id), hid = id => ev(id => document.getElementById(id).hidden, id);
  await page.goto(DIST, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 800);
  await ev(() => Shell.showTab ? Shell.showTab("bumper") : document.querySelector('[data-tab="bumper"]').click()); await settle();
  const quick = k => ev(k => { document.getElementById("bp-quick").value = k; document.getElementById("bp-quickGo").click(); }, k);

  ok(await off("bp-bfWinch") && await off("bp-winchSize"), "the bar stack: the winch mount and its lists are greyed");
  await quick("plate"); await settle();
  ok(!await off("bp-bfWinch") && await off("bp-bsWEx") && /Tick Winch mount/.test(await text("bp-winchInfo")), "a full-width body: only the switch is live");
  const tag0 = await ev(() => JSON.stringify(BumperApp.designState()));
  ok(!/bfWinch/.test(tag0), "off: nothing about the winch mount in the saved design");
  await set("bp-bfWinch", true); await settle();
  ok(!await off("bp-bsWEx") && !await off("bp-bsFairW") && await val("bp-winchSize") === "" && await val("bp-winchHoles") === "41x9", "on: the boxes are live; the default size reads Typed, its holes 41 × 9");
  await set("bp-winchSize", "65x30x26"); await settle();
  ok(await val("bp-bsWEx") === "65" && await val("bp-bsWEy") === "30" && await val("bp-bsWEz") === "26" && await hid("bp-winchFix"), "a size from the list fills the three boxes and fits");
  ok(await ev(() => { const S = BumperApp.current().S; return !!S.envelope && S.parts[0].watertight && !S.checks.some(c => c.lvl === "bad"); }), "the body builds closed, no errors");
  await page.screenshot({ path: path.join(OUT, "bumper-winch.png") });
  await ev(() => document.getElementById("bp-winchSize").focus()); await ev(() => document.getElementById("histUndo").click()); await settle();
  ok(await val("bp-bsWEx") === "75" && await val("bp-winchSize") === "", "Undo: the list goes back with the boxes, also while it has the focus");
  await set("bp-winchSize", "78x27x30"); await settle();
  ok(!await hid("bp-winchFix") && /deep/.test(await text("bp-winchRoom")) && /bad/.test(await ev(() => document.getElementById("bp-note").className)), "78 across: an error, and Make room");
  await ev(() => document.getElementById("bp-winchRoom").click()); await settle();
  ok(await hid("bp-winchFix") && +await val("bp-bfD") > 22 && !/bad/.test(await ev(() => document.getElementById("bp-note").className)), "Make room deepens the body and clears the error");
  await set("bp-winchHoles", "25.4x11.4"); await settle();
  ok(await val("bp-bsWa") === "25.4" && await val("bp-bsWb") === "11.4" && await ev(() => /w25\.4x11\.4/.test(BumperApp.files(true).map(f => f.name).join())), "a hole pattern from the list fills both boxes and the file name");
  await set("bp-bsWa", "30"); await settle(); ok(await val("bp-winchHoles") === "", "a typed pattern reads Typed");
  ok(/Winch mount: 4 × M3/.test(await ev(() => BumperApp.bomLines().join("\n"))) && /4 holes Ø3\.4/.test(await text("bp-winchInfo")), "BOM and readout");
  const wc = await val("bp-bfWc"); for (const w of ["188", "124", "200"]) { await set("bp-widthPreset", w); await settle(); ok(await val("bp-bfW") === w && await val("bp-bfWc") === wc, `width preset ${w} sets only the overall width`); }
  await set("bp-bfW", "170"); await settle(); ok(await val("bp-widthPreset") === "", "a typed width reads Typed");
  // a round trip, and the rear
  const st = await ev(() => JSON.stringify(BumperApp.getState())); await quick("measured"); await settle(); await ev(s => BumperApp.applyState(JSON.parse(s)), st); await settle();
  ok(await ev(() => BumperApp.readP().bfWinch) && await ev(() => JSON.stringify(BumperApp.getState())) === st, "a saved design brings the winch mount back");
  await quick("plate"); await settle(); ok(!await ev(() => BumperApp.readP().bfWinch), "a quick build starts without it");
  await ev(() => document.querySelector('[data-tab="rearBumper"]').click()); await settle();
  ok(await ev(() => !document.getElementById("rb-bfWinch") && !!document.getElementById("rb-winchSize") && !!document.getElementById("rb-widthPreset")), "the rear: the plate's winch boxes and the width preset, no winch mount");
  ok(!errors.length, "no page errors: " + errors.join(" | "));
  await browser.close(); console.log(`${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
