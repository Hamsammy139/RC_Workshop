#!/usr/bin/env node
/*
 * Browser checks for v0.30.0: inset (counterbored) transmission holes on the Skid tab (Skid_Inset_Transmission_Holes_Spec.md).
 * Needs Playwright + Chromium:  node tests/browser/skid-inset-cbore.js
 * Compares with the v0.29.0 page in backups/ when it is there (fresh page and a saved design: same tag, file and skid mesh).
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const OLD = path.join(ROOT, "backups", "rock_slider_skid_designer_v0.29.0_pre-inset-cbore.html");
const EXAMPLE = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "skid-std4-slots-Sedc79c.json"), "utf8")).design; // std4, 6.5 travel, adaptor plate on
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };

(async () => {
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch(process.env.CHROME ? { executablePath: process.env.CHROME } : undefined);
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } }); await offline(ctx);
  const errors = [];
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { if (m.type() !== "error") return; const t = m.text(); if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async (p, url) => { await p.goto("about:blank"); await p.goto(url, { waitUntil: "load" }); await p.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(p, 500); };
  const settle = (p, ms) => idle(p || page, ms || 1200);
  const setVal = (id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); if (e.type === "checkbox") e.checked = !!v; else e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, [id, v]);
  const val = id => page.evaluate(id => document.getElementById(id).value, id);
  const text = id => page.evaluate(id => document.getElementById(id).textContent, id);
  const snap = p => p.evaluate(() => { const q = Shell._test.vp().data.skid.pos; let s = 0; for (let i = 0; i < q.length; i++) s = (s + q[i] * ((i % 97) + 1)) % 1e9;
    return { tag: Shell._test.tag(), skid: Shell._test.skidFile(), n: q.length, sum: s }; });
  const load = async (p, d) => { await p.evaluate(d => { SkidApp.applyState(d); SkidApp.update(false); }, d); await settle(p, 1500); };
  const issues = () => page.evaluate(() => SkidApp.current().me.issues.map(i => i.lvl + ": " + i.msg));

  console.log("1. Fresh page and a saved design are unchanged");
  await open(page, DIST); await settle();
  const fresh = await snap(page);
  ok(await val("sk-patCsk") === "measured" && +await val("sk-cbDia") === 5.8 && +await val("sk-cbDepth") === 3, "fresh page (the older fresh values, helpers.js): As measured, Ø5.8 × 3 in the boxes");
  ok(await page.evaluate(() => document.querySelector('#sk-patCsk option[value="cbore"]').textContent) === "Counterbore (inset, flat bottom)", "option text: Counterbore (inset, flat bottom)");
  await load(page, EXAMPLE);
  const ex = await snap(page);
  if (fs.existsSync(OLD)) {
    const p2 = await ctx.newPage(); await open(p2, "file://" + OLD); await settle(p2);
    const oFresh = await snap(p2); await load(p2, EXAMPLE); const oEx = await snap(p2); await p2.close();
    ok(JSON.stringify(oFresh) === JSON.stringify(fresh), `fresh page: same tag, skid file and mesh as v0.29.0 (${oFresh.tag} ${oFresh.skid} / ${fresh.tag} ${fresh.skid})`);
    ok(JSON.stringify(oEx) === JSON.stringify(ex), `saved design: same tag, skid file and mesh as v0.29.0 (${oEx.tag} / ${ex.tag})`);
    ok(ex.tag === "Sedc79c", "saved design keeps its set tag Sedc79c (" + ex.tag + ")");
  } else console.log("  (v0.29.0 page not in backups/: the old-page comparison is skipped)");
  let is = await issues();
  ok(is.some(t => /^warn: Slots are only Ø2\.5 wide/.test(t)), "saved design (tap-size holes, 6.5 travel): the narrow-slot warning");
  ok(/M3×12 flat head skid → plate/.test(await text("sk-adInfo")), "adaptor: M3×12 flat head with the countersunk skid");

  console.log("2. Picking Counterbore fills Ø6.2 × 3.4 (v0.33.0, was 3.5), unless the sizes were changed");
  await open(page, DIST); await settle();
  await setVal("sk-patCsk", "cbore"); await settle();
  ok(+await val("sk-cbDia") === 6.2 && +await val("sk-cbDepth") === 3.4, `untouched sizes: Ø6.2 × 3.4 (${await val("sk-cbDia")} × ${await val("sk-cbDepth")})`);
  ok(/4× M3×12 button \/ socket head, 5\.75 mm into the transmission/.test(await text("sk-slotInfo")), "std4: the screw hint (v0.33.0, was the M3×10 reach line): " + await text("sk-slotInfo"));
  await setVal("sk-patCsk", "measured"); await settle();
  ok(+await val("sk-cbDia") === 6.2 && +await val("sk-cbDepth") === 3.4, "back to As measured: the sizes stay in the boxes");
  await open(page, DIST); await settle();
  await setVal("sk-cbDia", 7); await setVal("sk-patCsk", "cbore"); await settle();
  ok(+await val("sk-cbDia") === 7 && +await val("sk-cbDepth") === 3, "an edited Ø: both sizes left as they were");
  is = await issues();
  ok(!is.some(t => /Counterbore Ø/.test(t)), "Ø7: no socket-head warning");
  await setVal("sk-cbDia", 5.8); await settle();
  is = await issues();
  ok(is.some(t => /^warn: Counterbore Ø5\.8 may not clear/.test(t)), "std4 + counterbore Ø5.8: the socket-head warning: " + is.join(" | "));

  console.log("3. The saved design with Counterbore: slotted recesses join, adaptor screws from the counterbore floor");
  await open(page, DIST); await settle();
  await load(page, EXAMPLE);
  await setVal("sk-patCsk", "cbore"); await settle(page, 1500);
  ok(+await val("sk-cbDia") === 6.2 && +await val("sk-cbDepth") === 3.4, "the saved design's untouched 5.8 × 3 become 6.2 × 3.4");
  const holes = await page.evaluate(() => SkidApp.current().M.fHoles.map(h => [h.csk && h.csk.type, h.csk && +h.csk.depth.toFixed(3), +(2 * h.hl).toFixed(3)]));
  ok(holes.length === 4 && holes.every(h => h[0] === "cb" && h[1] === 3.4 && h[2] === 6.5), "4 counterbores 3.4 deep along the 6.5 slots: " + JSON.stringify(holes));
  is = await issues();
  ok(is.some(t => /^warn: T1–T2: the counterbores join into one 3\.4 mm deep pocket/.test(t)) && !is.some(t => /^bad: Hole land/.test(t)), "narrow pair: amber join note, no red Hole land");
  const ad = await text("sk-adInfo");
  ok(/M3×8 button \/ socket head skid → plate/.test(ad), "adaptor: M3×8 button / socket head (" + ad.slice(0, 160) + ")");
  const bom = await page.evaluate(() => Shell._test.bomText(Shell._test.setFiles(), Shell._test.assemblyData()));
  ok(/4 × M3 × 8 button \/ socket head: skid → adaptor plate/.test(bom), "BOM.txt: 4 × M3 × 8 button / socket head");
  await setVal("sk-patHole", "clear"); await settle();
  is = await issues();
  ok(!is.some(t => /can't slide/.test(t)), "Clearance Ø3.3: the narrow-slot warning clears");
  const after = await snap(page);
  ok(after.tag !== ex.tag, `the set tag moves with the recess (${ex.tag} → ${after.tag})`);
  ok(after.n > 0 && await page.evaluate(() => SkidApp.core.manifoldCheck(SkidApp.core.buildMesh(SkidApp.readP())).badEdges) === 0, "the joined pocket builds watertight");

  ok(/max travel here 3\.75 mm \(land at T1–T2\), and 5 to 6\.75 mm with the counterbores joined/.test(await text("sk-slotInfo")), "slot line: up to 3.75, and 5 to 6.75 joined: " + await text("sk-slotInfo"));
  const mounts = await page.evaluate(() => JSON.parse(SkidApp.linkMounts()).adaptorPlate.screws.skidToPlate);
  ok(mounts.length === 8 && mounts.head === "button or socket", "mounts JSON: skid → plate M3×8 button or socket: " + JSON.stringify(mounts));
  ok(!errors.length, "no page errors: " + errors.join(" | "));
  console.log(`\n${fails ? "FAILED" : "ALL PASS"} — ${passes} passed, ${fails} failed`);
  await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
