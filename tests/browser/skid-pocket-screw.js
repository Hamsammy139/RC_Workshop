#!/usr/bin/env node
/*
 * Browser checks for v0.33.0 (Skid_Pocket_Width_and_Screw_Hint_Spec.md): pocket width 7.8 with Fit 7.0 / 7.5 and the fit line,
 * the skid → transmission screw hint, Thread into the transmission outside the adaptor, the slider's M3 sizes matching the skid,
 * and the skid's Link bolt tile naming the Assembly tab's length.
 * Needs Playwright + Chromium:  node tests/browser/skid-pocket-screw.js
 * Compares with the v0.32.0 page in backups/ when it is there (saved designs at old widths: same tag, file and mesh).
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const OLD = path.join(ROOT, "backups", "rock_slider_skid_designer_v0.32.0_pre-pocket-screw.html");
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };

(async () => {
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch(process.env.CHROME ? { executablePath: process.env.CHROME } : undefined);
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } }); await offline(ctx, { oldM3Fresh: false }); // the real v0.33.0 fresh values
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

  console.log("1. Fresh page: pocket 7.5 (v0.35.0), the line at the bolt, counterbore boxes 6.2 × 3.4");
  await open(page, DIST); await settle();
  ok(+await val("sk-aPockW") === 7.5, "fresh pocket width 7.5 (" + await val("sk-aPockW") + ")");
  ok(+await val("sk-cbDia") === 6.2 && +await val("sk-cbDepth") === 3.4, "fresh counterbore boxes 6.2 × 3.4");
  ok(await text("sk-aPockFit") === "At the bolt: 7.50 mm wide · 7.5 rod end fits, no play · 7.0: 0.50 side play", "line at 7.5: " + await text("sk-aPockFit"));
  ok(await text("sk-bPockFit") === "", "End B mirrors A: no B line");
  ok(await page.evaluate(() => [...document.querySelectorAll("#sk-bPockFitQ button")].every(b => b.disabled)), "End B mirrors A: Fit buttons resting");
  ok(await page.evaluate(() => document.querySelector("#sk-rPock .v").textContent) === "7.50mm", "Pocket at bolt tile: 7.50 mm (" + await page.evaluate(() => document.querySelector("#sk-rPock").textContent) + ")");
  ok(await page.evaluate(() => [...document.querySelectorAll("#sk-rLink, #sk-rPock")].length === 2 && document.getElementById("sk-rLink").nextElementSibling.id === "sk-rPock"), "the tile sits right after Link spacing");
  ok(await page.evaluate(() => /pocket width at the bolt axis\s*7\.50/.test(document.getElementById("sk-measTbl") ? document.getElementById("sk-measTbl").textContent : document.body.textContent)), "Measurements: pocket width at the bolt axis 7.50");

  console.log("2. Fit buttons hit the width at the bolt, with straight and angled walls");
  const fit = async (e, v) => { await page.evaluate(s => document.querySelector(s).click(), `#sk-${e}PockFitQ [data-fit="${v}"]`); await settle(); };
  await fit("a", "7"); ok(+await val("sk-aPockW") === 7, "Fit 7.0 sets 7.0");
  ok(/^At the bolt: 7\.00 mm wide · 7\.5: too wide · 7\.0 rod end fits, no play$/.test(await text("sk-aPockFit")), "line at 7.0: " + await text("sk-aPockFit"));
  await fit("a", "7.5"); ok(+await val("sk-aPockW") === 7.5, "Fit 7.5 sets 7.5");
  await setVal("sk-aPockAngOut", 20); await settle(); // both walls (the default "same angle"): 2 × 2.44 wider at the bolt
  ok(/^At the bolt: 12\.38 mm wide/.test(await text("sk-aPockFit")), "20° on both walls: " + await text("sk-aPockFit"));
  await fit("a", "7.5");
  ok(+await val("sk-aPockW") === 7.5 && /start the flare at the bolt axis/.test(await text("sk-aPockFit")), "Fit 7.5 can't reach it (box would go under 3): says why, sets nothing");
  await setVal("sk-aPockAngSame", false); await setVal("sk-aPockAngIn", 0); await settle();
  ok(/^At the bolt: 9\.94 mm wide \(the angled walls open it 2\.44 past the 7\.5 setting\)/.test(await text("sk-aPockFit")) && !/start the flare/.test(await text("sk-aPockFit")), "20° wall from the floor: " + await text("sk-aPockFit"));
  await fit("a", "7.5");
  const wb = await page.evaluate(() => SkidApp.core.pocketAtBolt(SkidApp.readP(), "a").w);
  ok(Math.abs(wb - 7.5) < 0.006 && +await val("sk-aPockW") === 5.06, `Fit 7.5 with the 20° wall: box ${await val("sk-aPockW")}, ${wb.toFixed(3)} at the bolt`);
  await setVal("sk-aPockAngOut", 0); await setVal("sk-aPockW", 5.8); await settle();
  ok(/narrower than both common rod ends/.test(await text("sk-aPockFit")), "line at 5.8: narrower than both");
  ok(await page.evaluate(() => document.querySelector("#sk-rPock").classList.contains("warn")), "5.8: the tile turns amber");
  ok(!(await page.evaluate(() => SkidApp.current().me.issues.map(i => i.msg).join("|"))).includes("rod end"), "5.8: info only, no status warning");
  await setVal("sk-bSame", false); await settle();
  await fit("b", "7");
  ok(+await val("sk-bPockW") === 7 && +await val("sk-aPockW") === 5.8, "End B's own Fit 7.0 sets only End B");
  ok(/^A 5\.80 · B 7\.00$/.test(await page.evaluate(() => document.querySelector("#sk-rPock .v").textContent)), "tile shows both ends when they differ");

  console.log("3. Skid → transmission screw hint (rounded down, next size up)");
  await open(page, DIST); await settle();
  const rows = { off: /^4× M3×14 button \/ socket head, 4\.35 mm into the transmission \(M3×16 gives 6\.35/, fhcs: /^4× M3×14 flat head, 4\.50 mm .*M3×16 gives 6\.50/, cbore: /^4× M3×12 button \/ socket head, 5\.75 mm .*M3×14 gives 7\.75/ };
  ok(/4× M3×14 flat head, 4\.95 mm into the transmission \(M3×16 gives 6\.95/.test(await text("sk-slotInfo")), "measured cone: " + await text("sk-slotInfo"));
  ok(/tip: Hole size Clearance Ø3\.3/.test(await text("sk-slotInfo")), "tap-size measured holes: the clearance tip");
  for (const [c, re] of Object.entries(rows)) { await setVal("sk-patCsk", c); await settle(); ok(re.test(await text("sk-slotInfo")), c + ": " + await text("sk-slotInfo")); }
  await setVal("sk-patHole", "clear"); await settle();
  ok(!/tip: Hole size/.test(await text("sk-slotInfo")), "clearance holes: no tip");
  ok(await page.evaluate(() => !!document.getElementById("sk-adEngage").closest("#sk-adBox")) === false, "Thread into the transmission sits outside the adaptor block");
  await setVal("sk-adEngage", 4); await settle();
  ok(/^4× M3×10 button \/ socket head, 3\.75 mm/.test(await text("sk-slotInfo")), "thread 4 → M3×10: " + await text("sk-slotInfo"));
  const st = await page.evaluate(() => SkidApp.getState());
  ok(st.adEngage === "4" && !st.adPlate, "thread kept in the design with the plate off");
  await setVal("sk-adEngage", 6); await settle();
  ok(!("adEngage" in await page.evaluate(() => SkidApp.getState())), "at its default it is left out (older tags stay)");
  await setVal("sk-adPlate", true); await settle();
  ok(!/into the transmission/.test(await text("sk-slotInfo")), "adaptor on: the hint gives way to the adaptor's own line");

  console.log("4. Slider M3 sizes match the skid");
  await open(page, DIST); await settle();
  const sl = await page.evaluate(() => ["sl-skidTabBoltDia", "sl-skidTabCbDia", "sl-skidTabCbDepth", "sl-mountHoleDia", "sl-intBoltDia", "sl-frameHoleDia", "sl-endTabHoleDia"].map(id => +document.getElementById(id).value));
  const core = await page.evaluate(() => [SkidApp.core.M3_CLEAR, SkidApp.core.M3_CB.dia, SkidApp.core.M3_CB.depth]);
  ok(JSON.stringify(sl) === JSON.stringify([core[0], core[1], 2, core[0], core[0], core[0], core[0]]), "slider fresh M3 sizes = skid's " + JSON.stringify(core) + ", the head 2.0 deep in a 5 mm tab (v0.36.0)" + " (" + JSON.stringify(sl) + ")");
  ok(await page.evaluate(() => { const p = SliderApp.core.SCREW_PRESETS.m3; return p.mountHoleDia === SkidApp.core.M3_CLEAR && p.counterboreDiameter === SkidApp.core.M3_CB.dia && p.counterboreDepth === SkidApp.core.M3_CB.depth; }), "slider M3 preset = skid's sizes");

  console.log("5. Saved designs at the old widths keep their tag, file and mesh");
  const designs = [7.4, 6.5, 5.8].map(w => ({ aPockW: w, bPockW: w }));
  if (fs.existsSync(OLD)) {
    const p2 = await ctx.newPage(); await open(p2, "file://" + OLD); await settle(p2);
    for (const d of designs) {
      await open(page, DIST); await settle();
      const base = await p2.evaluate(() => SkidApp.getState()); const dd = Object.assign({}, base, d, { cbDia: "5.8", cbDepth: "3" });
      await load(p2, dd); await load(page, dd);
      const a = await snap(p2), b = await snap(page);
      // the set tag also covers the fresh sliders (their M3 sizes changed), so compare the skid's own file name after the tag
      const nm = s => s.replace(/^S[0-9a-f]{6}_/, "");
      ok(nm(a.skid) === nm(b.skid) && a.n === b.n && a.sum === b.sum, `pocket ${d.aPockW}: same skid file name and mesh as v0.32.0 (${a.skid} / ${b.skid})`);
    }
    await p2.close();
  } else console.log("  (v0.32.0 page not in backups/: the old-page comparison is skipped)");

  console.log("6. v0.35.1: the number tiles share even rows and long values never run into the next tile");
  for (const w of [1483, 1366]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.evaluate(() => { document.body.classList.add("tkAdvanced"); const v = (id, t) => { document.getElementById(id).querySelector(".v").innerHTML = t; };
      v("sk-rLink", '54.5/29.26<span class="u">mm</span>'); v("sk-rPock", "A 7.50 · B 7.00"); v("sk-rBolt", "M3×30 + M3×40"); });
    await settle(page, 600);
    const r = await page.evaluate(() => { const ms = [...document.querySelectorAll("#sk-grid .m")].filter(m => getComputedStyle(m).display !== "none"), rows = {};
      const over = ms.filter(m => { const v = m.querySelector(".v"); return v.getBoundingClientRect().left + v.scrollWidth > m.getBoundingClientRect().right + 0.5; }).map(m => m.id);
      ms.forEach(m => { const t = Math.round(m.getBoundingClientRect().top); rows[t] = (rows[t] || 0) + 1; });
      return { n: ms.length, over, rows: Object.values(rows) }; });
    ok(r.n === 12 && !r.over.length, `${w} px: 12 tiles, none overflowing (${r.n}, ${r.over.join(" ")})`);
    ok(Math.max(...r.rows) - Math.min(...r.rows) <= 1 && r.rows.length <= 3, `${w} px: rows even (${r.rows.join(" + ")})`);
    if (w === 1483) ok(r.rows.join() === "6,6", "1483 px: 2 rows of 6 (" + r.rows.join(" + ") + ")");
  }
  await page.evaluate(() => document.body.classList.remove("tkAdvanced")); await settle(page, 400);
  ok(await page.evaluate(() => getComputedStyle(document.getElementById("sk-rTris")).display === "none" && document.getElementById("sk-grid").style.gridTemplateColumns.startsWith("repeat(")), "Triangles hidden out of Advanced and the columns refit");

  if (errors.length) { fails++; console.log("  FAIL page errors:\n   " + errors.slice(0, 5).join("\n   ")); }
  console.log(`\n${passes} passed, ${fails} failed`);
  await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
