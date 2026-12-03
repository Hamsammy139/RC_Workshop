#!/usr/bin/env node
/*
 * Browser checks for v0.3.9 adaptor plate (Skid tab -> Transmission pattern -> Include adaptor plate).
 * Needs Playwright + Chromium:  node tests/browser/skid-adaptor-plate.js
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const OLD = "file://" + path.join(ROOT, "backups", "rock_slider_skid_designer_v0.3.8_pre-adaptor-plate.html");
const FIX = path.join(__dirname, "fixtures");
const OUT = path.join(__dirname, "out"); fs.mkdirSync(OUT, { recursive: true });
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };

(async () => {
  const { chromium } = require("playwright");
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch(); // the shared browser under tests/run-all.js (T4)
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } }); await offline(ctx);
  const errors = [];
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { if (m.type() !== "error") return; const t = m.text(); if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 500);
    await page.evaluate(() => { const fs = document.querySelector('#sk-pbody fieldset[data-fs="pattern"]'); if (fs) fs.classList.remove("collapsed"); }); }; // the Transmission pattern section open
  const settle = ms => idle(page, ms || 1200);
  const setVal = (id, v, ev) => page.evaluate(([id, v, ev]) => { const e = document.getElementById(id); if (e.type === "checkbox") e.checked = !!v; else e.value = v; e.dispatchEvent(new Event(ev || "change", { bubbles: true })); }, [id, v, ev]);
  const shown = id => page.evaluate(id => { const e = document.getElementById(id); if (!e) return false; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return !e.closest("[hidden]") && cs.display !== "none" && cs.visibility !== "hidden" && (r.width > 0 || r.height > 0) && !e.closest('[style*="display: none"]'); }, id);
  const snap = () => page.evaluate(() => ({ tag: Shell._test.tag(), skid: Shell._test.skidFile(), files: Shell._test.setFiles().map(f => f.name),
    skidSum: (() => { const p = Shell._test.vp().data.skid.pos; let s = 0; for (let i = 0; i < p.length; i++) s = (s + p[i] * ((i % 97) + 1)) % 1e9; return [p.length, s]; })() }));

  console.log("1. Plate off: every fixture and the fresh page keep v0.3.8's tag and file names");
  const fixtures = fs.readdirSync(FIX).filter(f => f.endsWith(".cfg"));
  const G1 = require("../golden.js").golden("browser-v038-snaps", { salt: [OLD.replace(/^file:\/\//, "").split("#")[0]] });
  for (const f of [null].concat(fixtures)) {
    const h = f ? "#cfg=" + fs.readFileSync(path.join(FIX, f), "utf8").trim() : "";
    const a = await G1.oracleAsync(h, async () => { await open(OLD + h); await settle(1500); return await snap(); }); // v0.3.8's side, stored once (T2)
    await open(DIST + h); await settle(1500); const b = await snap();
    ok(a.tag === b.tag && JSON.stringify(require("./helpers.js").noMat(a.files)) === JSON.stringify(b.files), `${f || "fresh page"}: same tag (${a.tag} / ${b.tag}) and file names`);
    ok(a.skidSum[0] === b.skidSum[0] && Math.abs(a.skidSum[1] - b.skidSum[1]) < 1e-3, `${f || "fresh page"}: skid mesh identical to v0.3.8`);
  }

  console.log("2. The toggle (std4) and Basic mode");
  await open(DIST); await settle();
  const base = await snap();
  ok(await shown("sk-adPlate"), "Include adaptor plate is shown with the standard 4-hole pattern");
  ok(!(await shown("sk-adThk")), "its settings stay hidden while it is off");
  await setVal("sk-adPlate", true); await settle(1500);
  const on = await snap();
  ok(on.tag !== base.tag, `the set tag changes (${base.tag} → ${on.tag})`);
  ok(on.skidSum[0] === base.skidSum[0] && Math.abs(on.skidSum[1] - base.skidSum[1]) < 1e-3, "the skid's own mesh is byte-identical with the plate on");
  for (const id of ["sk-adThk", "sk-adSlotCC", "sk-adSlotOff", "sk-adTravel"]) ok(await shown(id), `Basic shows ${id.slice(3)}`);
  ok(!(await shown("sk-adCskD")) && !(await shown("sk-adHole")), "Advanced settings stay hidden in Basic");
  const info = await page.evaluate(() => document.getElementById("sk-adInfo").textContent);
  ok(/27\.80 C-C/.test(info) && /M3×12/.test(info) && /M3×8/.test(info), "hint line: slot C-C and both screw lengths");
  ok(await page.evaluate(() => { const a = Shell._test.vp().data.adaptor; return !!(a && a.pos && a.pos.length > 9000); }), "the plate is drawn in the viewport");
  const adName = await page.evaluate(() => Shell._test.adaptorFile());
  ok(/_adaptor_ad3t6c27\.8_off\+8\.2\.stl$/.test(adName) && adName.startsWith(on.tag), `file name ${adName}`);
  ok(on.files.includes(adName) && on.files.length === base.files.length + 1, "the set's files gain the plate STL");
  await page.screenshot({ path: path.join(OUT, "adaptor-skidtab-v0.3.9.png") });

  console.log("3. Assembly, BOM, mounts, design file");
  await page.evaluate(() => Shell._test.setTab("assembly")); await settle(800);
  ok(await shown("as-partAdaptorRow") && await shown("as-exAdaptor"), "Assembly lists the plate and its export button");
  const bom = await page.evaluate(() => { const f = Shell._test.setFiles(); return Shell._test.bomText(f, Shell._test.assemblyData()); });
  ok(/Adaptor plate — S[0-9a-f]{6}_adaptor_/.test(bom) && /Adaptor plate 3 mm · 2 slots 27\.80 C-C, travel 6\.00, countersunk 90°/.test(bom), "BOM: the plate in PARTS");
  ok(/4 × M3 × 12 flat head: skid → adaptor plate/.test(bom) && /2 × M3 × 8 flat head: adaptor plate → transmission \(5\.00 mm/.test(bom), "BOM: both screw lines");
  await page.evaluate(() => Shell._test.vp().setOptions({ explode: 20 })); await settle(300);
  await page.screenshot({ path: path.join(OUT, "adaptor-assembly-v0.3.9.png") });
  await page.evaluate(() => Shell._test.vp().setOptions({ explode: 0 }));
  const mounts = await page.evaluate(() => { const m = JSON.parse(SkidApp.linkMounts()), M = SkidApp.current().M; return { a: m.adaptorPlate, f: M.fHoles.map(h => [h.x, h.y]) }; });
  ok(mounts.a && mounts.a.outerHoles.length === 4 && mounts.a.outerHoles.every(h => mounts.f.some(f => Math.abs(f[0] - h.x) < 1e-3 && Math.abs(f[1] - h.y) < 1e-3)), "mounts: adaptorPlate block, outer holes on the skid's holes");
  ok(mounts.a && mounts.a.slots.length === 2 && mounts.a.transRange[0] === 5.2 && mounts.a.transRange[1] === 11.2, "mounts: 2 slots, transmission range 5.2 … 11.2");
  await page.evaluate(() => Shell._test.setTab("skid"));
  await setVal("sk-adThk", "3.5", "input"); await settle(1500);
  const st = await page.evaluate(() => SkidApp.getState());
  ok(st.adPlate === true && st.adThk === "3.5" && !("adSlotCC" in st), "saved state: adPlate + only the changed keys");
  const design = await page.evaluate(() => Shell.designFile("set").text), tagOn = await page.evaluate(() => Shell._test.tag()), link = await page.evaluate(() => Shell._test.linkHash());

  console.log("4. Link and JSON round trips");
  await open(DIST + link); await settle(1500);
  ok(await page.evaluate(() => document.getElementById("sk-adPlate").checked && document.getElementById("sk-adThk").value === "3.5"), "the link reopens with the plate on at 3.5 mm");
  ok(await page.evaluate(() => Shell._test.tag()) === tagOn, "and the same tag");
  await open(DIST); await settle();
  const r = await page.evaluate(t => Shell.importText(t, "design.json", null), design); await settle(1500);
  ok(r.ok && await page.evaluate(() => document.getElementById("sk-adPlate").checked) && await page.evaluate(() => Shell._test.tag()) === tagOn, "Import JSON brings the plate back with the same tag");

  console.log("5. Off again, other patterns");
  await setVal("sk-adPlate", false); await settle(1200);
  ok(await page.evaluate(() => Shell._test.tag()) === base.tag, "turning it off restores the original tag");
  ok(await page.evaluate(() => !Object.keys(SkidApp.getState()).some(k => k.startsWith("ad"))), "no ad* keys are saved while it is off");
  ok(await page.evaluate(() => !Shell._test.setFiles().some(f => f.part === "adaptor")), "no plate STL while it is off");
  await setVal("sk-patId", "none"); await settle(1000);
  ok(!(await shown("sk-adPlate")), "the toggle is hidden for other patterns");
  await setVal("sk-patId", "std4"); await settle(800); await setVal("sk-adPlate", true); await settle(800); await setVal("sk-patId", "none"); await settle(1000);
  ok(await shown("sk-adPlate") && /standard 4-hole pattern/.test(await page.evaluate(() => document.getElementById("sk-adInfo").textContent)), "on with another pattern: the toggle stays so it can be turned off, and says why nothing is built");
  ok(await page.evaluate(() => !Shell._test.setFiles().some(f => f.part === "adaptor")), "and no plate is exported");
  ok(await page.evaluate(() => (window.__coverage || []).length === 0), "checkCoverage: no problems");

  ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  console.log("  golden (v0.3.8 snapshots): " + G1.stats()); G1.finish(fails);
  console.log(`\n${fails ? "FAILED" : "ALL PASS"} — ${passes} passed, ${fails} failed`);
  await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
