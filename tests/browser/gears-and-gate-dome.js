#!/usr/bin/env node
/*
 * Browser checks for v0.11.0: the Gear tab (HamSammy's Gear Designer folded in) and the Accessories tab's Gate dome.
 *  1. The set tag, the set files and the accessory tag are as before (oracle: backups/rock_slider_skid_designer_v0.10.0_pre-gear-gate.html).
 *  2. Twelve tabs; the Gear tab draws its gear (two in a pair), has its own tag (G) and a "?" with text on every option.
 *  3. Same bytes as the frozen standalone (oracles/gear_designer_frozen-2026-11-29.html): the defaults, every preset and random
 *     settings, single and pair, built here and in the standalone from the same settings.
 *  4. Gear files: STL, STEP, both gears, the tab's ZIP, the set ZIP + BOM, the design file, Reset + Undo, Import, the set's link,
 *     a standalone link, Identify a file.
 *  5. The gate dome: the sub-tab, its three presets in the view, the Dome options, course gear (no scale), its files, the set tag.
 * Needs Playwright + Chromium:  node tests/browser/gears-and-gate-dome.js [--quick]
 */
"use strict";
// v0.15.0 (small Release D): a fresh accessory opens at the truck's scale (1/10), not 1/12. This suite checks the items, so on
// the new page it pins the older default before comparing (the fixtures carry no accessory, so they open at it too)
const pinScale12 = page => page.evaluate(() => { const r = AccessoryApp.getState(); if (r && r.print && r.print.scale === 10) { r.print.scale = 12; AccessoryApp.applyRecipe(r, true); } });
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const OLD = "file://" + path.join(ROOT, "backups", "rock_slider_skid_designer_v0.10.0_pre-gear-gate.html");
const GO = require("../golden.js").golden("old-gears-and-gate-dome", { salt: [OLD.replace(/^file:\/\//, ""), __filename] }); // v0.28.0 (D15): old-page results, stored once (tests/golden.js); salted by the old page and this file
const ORA = "file://" + path.join(ROOT, "oracles", "gear_designer_frozen-2026-11-29.html");
const FIX = path.join(__dirname, "fixtures"), quick = process.argv.includes("--quick");
let fails = 0, passes = 0;
const eqv = (a, b) => String(a) === String(b) || (b !== "" && isFinite(+b) && +a === +b);
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
function unzip(buf) { const out = {}; let i = 0; while (buf.readUInt32LE(i) === 0x04034b50) { const n = buf.readUInt16LE(i + 26), x = buf.readUInt16LE(i + 28), sz = buf.readUInt32LE(i + 18); const name = buf.slice(i + 30, i + 30 + n).toString(); out[name] = buf.slice(i + 30 + n + x, i + 30 + n + x + sz); i += 30 + n + x + sz; } return out; }
const HASH = `(pos => { let h = 2166136261 >>> 0; const b = new Uint8Array(pos.buffer, pos.byteOffset, pos.byteLength); for (let i = 0; i < b.length; i++) { h ^= b[i]; h = Math.imul(h, 16777619) >>> 0; } return pos.length + ":" + h.toString(16); })`;
// the standalone's own build of the same settings: A then B, as GearApp._test.build
const ORA_BUILD = `(() => { const o = model(readP(), true), a = o.A ? o.A.M.positions() : new Float32Array(0), b = o.B ? o.B.M.positions() : new Float32Array(0), out = new Float32Array(a.length + b.length); out.set(a); out.set(b, a.length); return out; })()`;

(async () => {
  const { launch, idle, offline, dlBytes } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); await offline(ctx);
  // v0.13.0: one Basic / Advanced switch, Basic by default. The standalone opens in Advanced (its Basic forces an auto key size),
  // so the settings are compared in Advanced, as before
  await ctx.addInitScript(() => { try { if (!localStorage.getItem("rssd.mode")) localStorage.setItem("rssd.mode", "advanced"); } catch (_) {} });
  const errors = [], page = await ctx.newPage(), ora = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() !== "error") return; if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 800); };
  const settle = async (ms = 700) => { await idle(page, ms); };
  const tab = async t => { await page.click(`#tabBar button[data-tab="${t}"]`); await settle(1200); };
  const info = () => page.evaluate(() => ({ tag: GearApp.tag(), files: GearApp.files(true).map(f => f.name), S: GearApp.getState() }));
  const dl = async fn => { const [d] = await Promise.all([page.waitForEvent("download"), fn()]); return { name: d.suggestedFilename(), bytes: await dlBytes(d) }; };
  const setv = (id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); if (e.type === "checkbox") e.checked = !!v; else e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, [id, v]);

  console.log("1. No set tag, set file or accessory tag changes (fresh page and fixtures, against v0.10.0)");
  const fixtures = [null].concat(fs.existsSync(FIX) ? fs.readdirSync(FIX).filter(f => f.endsWith(".cfg")).slice(0, quick ? 1 : 3) : []);
  for (const f of fixtures) {
    const h = f ? "#cfg=" + fs.readFileSync(path.join(FIX, f), "utf8").trim() : "";
    const grab = () => page.evaluate(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name), atag: AccessoryApp.atag(), acc: AccessoryApp.files(true).map(f => f.name) }));
    const a = await GO.oracleAsync(h, async () => { await open(OLD + h); await idle(page, 1500); return await grab(); }); // v0.28.0 (D15): the old page's side is stored once (tests/golden.js)
    await open(DIST + h); await settle(1500); await pinScale12(page); await settle(800); const b = await grab();
    ok(a.tag === b.tag && JSON.stringify(a.files) === JSON.stringify(b.files), `${f || "fresh page"}: same set tag (${a.tag} / ${b.tag}) and set files`);
    ok(a.atag === b.atag && JSON.stringify(a.acc) === JSON.stringify(b.acc), `${f || "fresh page"}: same accessory tag (${a.atag} / ${b.atag}) and accessory files`);
  }

  console.log("2. Twelve tabs; the Gear tab draws its gear, with its own tag and a \"?\" on every option");
  await open(DIST);
  const tabs = await page.evaluate(() => [...document.querySelectorAll("#tabBar button")].map(b => b.dataset.tab).join(","));
  ok(tabs === "skid,slider,bumper,rearBumper,flatbed,bodyKit,bodyMount,batteryTray,standoff,links,geometry,weight,gear,gearing,accessories,plate,assembly", "v0.14.0: grouped as Armor, Body, Chassis parts, Scale details, The set; fourteen (v0.18.0: + Flatbed) tabs (v0.16.0: + Link geometry after Suspension links), Gear before Assembly: " + tabs);
  const setTag0 = await page.evaluate(() => Shell._test.tag());
  await tab("gear"); let s = await info();
  ok(/^G[0-9a-f]{6}$/.test(s.tag) && s.files.length === 1 && s.files[0] === `${s.tag}_gear_m0.8_z11_x0.36_b8_bore3.175.stl`, `gear: its own tag ${s.tag}, file ${s.files.join(", ")}`);
  const vp = () => page.evaluate(() => { const e = Shell._test.vp().extras.gear; return e ? { n: e.list.length, tris: e.list.reduce((a, x) => a + x.pos.length / 9, 0), place: e.opts.place } : null; });
  let v = await vp(); ok(v && v.n === 1 && v.tris > 1000 && v.place === null, `gear: the 3D view shows the pinion (${v && v.tris} triangles)`);
  const tips = await page.evaluate(() => { const miss = []; document.querySelectorAll("#gr-app .row").forEach(r => { const nx = r.nextElementSibling; const c = r.querySelector("input[id]:not(.nrBox),select[id]") || (nx && nx.matches("select[id],input[id]") ? nx : null); if (!c) return;
    const q = r.querySelector(".qtip"); if (!q) { miss.push(c.id + " (no ?)"); return; } if (!q.getAttribute("data-tip") && !TIPS_UI[c.id] && !TIPS_UI[q.dataset.ctl]) miss.push(c.id); }); return miss; });
  ok(tips.length === 0, `gear: every option has a "?" with text (${tips.slice(0, 6).join(", ")})`);
  const dims = await page.evaluate(() => [...document.querySelectorAll(".dimLbl, .dim-label, [data-dim]")].filter(e => e.offsetParent).length);
  ok(dims >= 2, `gear: dimensions are drawn (${dims} labels)`);
  ok(await page.evaluate(() => getComputedStyle(document.getElementById("gr-secMat")).display === "none" && !document.getElementById("gr-tMass") && !document.getElementById("gr-material")), "gear: Printing is hidden (print settings); no material, infill or mass (v0.24.0)");
  await page.evaluate(() => { const s = document.getElementById("gr-preset"); s.value = "2"; s.dispatchEvent(new Event("change")); }); await settle(1200);
  v = await vp(); s = await info();
  ok(v.n === 2 && s.files.length === 2 && s.files[1].includes("_z56_"), `gear: a mesh pair shows and exports both gears (${s.files.join(", ")})`);
  ok(await page.evaluate(() => Shell._test.tag()) === setTag0, "the Gear tab leaves the set tag");

  console.log("3. Same bytes as the frozen standalone");
  await ora.goto(ORA, { waitUntil: "load" }); await ora.waitForTimeout(1200);
  const nPre = await ora.evaluate(() => PRESETS.length);
  const cases = []; for (let i = 0; i < nPre; i++) cases.push({ preset: i }); for (let c = 0; c < (quick ? 4 : 12); c++) cases.push({ seed: 20261129 + c * 7919 });
  let same = 0, built = 0; const diffs = [];
  for (const C of cases) {
    // the settings: a preset, or random values for about half the controls (as the standalone stores them)
    const cfg = await page.evaluate(C => {
      if (C.preset != null) { const s = document.getElementById("gr-preset"); s.value = String(C.preset); s.dispatchEvent(new Event("change")); return GearApp.getState(); }
      let s = C.seed >>> 0; const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let x = s; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
      const o = GearApp.getState(), keep = new Set(["_ui", "_focus", "_preset", "res", "slices", "z1", "z2", "dpCustom", "boreCustom", "flat", "flatB", "keyW", "keyT2", "keyWB", "keyT2B"]);
      for (const k of Object.keys(o)) { if (keep.has(k) || rnd() < 0.5) continue; const el = document.getElementById("gr-" + k); if (!el) continue;
        if (el.type === "checkbox") o[k] = rnd() < 0.5;
        else if (el.tagName === "SELECT") { const ops = [...el.options].map(x => x.value).filter(x => x !== "custom"); if (ops.length) o[k] = ops[Math.floor(rnd() * ops.length)]; }
        else if (el.type === "hidden") { if (k === "mode") o[k] = rnd() < 0.4 ? "mesh" : "single"; else if (/^boreShape/.test(k)) o[k] = ["round", "d", "dd", "key"][Math.floor(rnd() * 4)]; }
        else if (el.type === "range" || el.type === "number") { const lo = +el.min, hi = +el.max, st = +el.step || 0.1; if (isFinite(lo) && isFinite(hi) && hi > lo) o[k] = String(+(lo + Math.round((hi - lo) * rnd() / st) * st).toFixed(4)); } }
      o.z1 = String(8 + Math.floor(rnd() * 40)); o.z2 = String(+o.z1 + 12 + Math.floor(rnd() * 50)); o.res = "12";
      GearApp.applyState(o); return GearApp.getState(); }, C);
    await settle(400);
    const mine = await page.evaluate(H => { try { const T = GearApp._test, P = T.readP(); return { P: JSON.stringify(P), h: eval(H)(T.build(P)) }; } catch (e) { return { err: e.message }; } }, HASH);
    if (mine.err) { diffs.push("here: " + mine.err); continue; }
    const theirs = await ora.evaluate(([cfg, H, B]) => { try { applyValues(cfg); flatTouched[""] = "flat" in cfg; flatTouched.B = "flatB" in cfg; const P = Object.assign({}, readP()); delete P.material; delete P.infill; /* v0.24.0: the tab has no material or infill */ return { P: JSON.stringify(P), h: eval(H)(eval(B)) }; } catch (e) { return { err: e.message }; } }, [cfg, HASH, ORA_BUILD]);
    if (theirs.err) { diffs.push("standalone: " + theirs.err); continue; }
    built++; if (mine.h === theirs.h && mine.P === theirs.P) same++; else diffs.push(`${C.preset != null ? "preset " + C.preset : "seed " + C.seed}: ${mine.h} vs ${theirs.h}${mine.P === theirs.P ? "" : " (settings differ)"}`);
  }
  ok(built === cases.length && same === cases.length, `gear: ${same}/${cases.length} settings (${nPre} presets + random) give the standalone's bytes${diffs.length ? " (" + diffs.slice(0, 3).join("; ") + ")" : ""}`);

  console.log("4. Files, the set ZIP, JSON, Reset + Undo, links, Identify a file");
  await open(DIST); await tab("gear"); s = await info();
  const stl = await dl(() => page.click("#gr-dl"));
  ok(stl.name === s.files[0] && stl.bytes.length === 84 + 50 * stl.bytes.readUInt32LE(80) && stl.bytes.readUInt32LE(80) > 1000, `Export STL ${stl.name} (${stl.bytes.readUInt32LE(80)} triangles)`);
  const stp = await dl(() => require("./helpers.js").tap(page, "#gr-dlStep"));
  ok(stp.name === s.files[0].replace(/\.stl$/, ".step") && /^ISO-10303-21;/.test(stp.bytes.toString()) && /CLOSED_SHELL/.test(stp.bytes.toString()), `Export STEP ${stp.name}`);
  await page.evaluate(() => { const s = document.getElementById("gr-preset"); s.value = "2"; s.dispatchEvent(new Event("change")); }); await settle(1200); s = await info();
  const both = []; page.on("download", d => both.push(d.suggestedFilename()));
  await require("./helpers.js").tap(page, "#gr-dlBoth"); await page.waitForTimeout(2500);
  ok(both.length === 2 && both.join() === s.files.join(), `Export both gears: ${both.join(", ")}`);
  const z = await dl(() => require("./helpers.js").tap(page, '#gr-links button[data-act="zip"]')), zf = unzip(z.bytes), bomT = zf["BOM.txt"] ? zf["BOM.txt"].toString() : "";
  ok(s.files.every(n => zf[n]) && /Centre distance 27\.078 mm/.test(bomT) && bomT.includes(s.tag) && zf["gear.json"], `the tab's ZIP (${Object.keys(zf).join(", ")})`);
  await setv("gr-inZip", true); await settle();
  const sf = await page.evaluate(() => ({ files: Shell._test.setFiles().map(f => f.name), tag: Shell._test.tag(), bom: Shell._test.bomText(Shell._test.setFiles(), Shell._test.assemblyData()) }));
  ok(sf.tag === setTag0 && s.files.every(n => sf.files.includes(n)) && sf.bom.includes("GEARS (not part of the set tag)"), "in the set ZIP and BOM (GEARS), the set tag unchanged");
  ok(await page.evaluate(() => document.getElementById("as-part-gear").checked), "Assembly's box follows");
  await setv("gr-z1", "17"); await settle(1000); s = await info(); ok(eqv(s.S.z1, "17") && s.files[0].includes("_z17_"), `teeth → 17 (${s.files[0]})`);
  const j = await dl(() => require("./helpers.js").tap(page, "#gr-exportJson")), jo = JSON.parse(j.bytes.toString());
  ok(jo.format === "rssd-design" && jo.kind === "gear" && jo.tabTag === s.tag && eqv(jo.design.z1, "17"), `design file ${j.name}`);
  await page.click("#gr-reset"); await settle(1000); let r = await info();
  ok(eqv(r.S.z1, "11") && r.S.mode === "single", "Reset (the 11T pinion)");
  const undo = await page.evaluate(() => { const a = document.querySelector("#gr-ioMsg .undoImport"); if (!a) return false; a.click(); return true; }); await settle(1000); r = await info();
  ok(undo && eqv(r.S.z1, "17") && r.S.mode === "mesh", "Undo brings it back");
  await page.click("#gr-reset"); await settle(800);
  const imp = await page.evaluate(txt => Shell.importText(txt, "x.json", document.getElementById("gr-ioMsg")), j.bytes.toString()); await settle(1000); r = await info();
  ok(imp.ok && eqv(r.S.z1, "17") && r.tag === s.tag, `Import JSON loads it back (${imp.msg})`);
  const id = await page.evaluate(names => names.map(n => { const r = parseExportName(n); return r.ok && r.kind === "fold" ? JSON.stringify(describeTokens(r)) : "no"; }), s.files);
  ok(id.every(d => d.includes(s.tag) && d.includes("Gear")), `Identify a file reads ${s.files.join(", ")}: ${id[0]}`);
  const hash = await page.evaluate(() => Shell._test.linkHash ? Shell._test.linkHash() : location.hash);
  await open(DIST + (hash.startsWith("#") ? hash : "#" + hash)); await settle(1500);
  const back = await page.evaluate(() => ({ z1: GearApp.getState().z1, mode: GearApp.getState().mode, inc: document.getElementById("as-part-gear").checked }));
  ok(eqv(back.z1, "17") && back.mode === "mesh" && back.inc, "the set's link keeps the Gear tab: " + JSON.stringify(back));
  await ora.goto(ORA, { waitUntil: "load" }); await ora.waitForTimeout(1200);
  const cfg = await ora.evaluate(() => { const e = document.getElementById("z1"); e.value = "23"; e.dispatchEvent(new Event("input", { bubbles: true })); return JSON.stringify(serializeConfig()); });
  await open(DIST + "#cfg=" + Buffer.from(cfg).toString("base64")); await settle(1500);
  r = await page.evaluate(() => ({ tab: Shell._test.getTab(), S: GearApp.getState() }));
  ok(r.tab === "gear" && eqv(r.S.z1, "23"), `a Gear Designer link opens on the Gear tab with its settings (${r.tab}, z1 ${r.S.z1})`);

  console.log("5. The gate dome (Accessories)");
  await open(DIST); const atag0 = await page.evaluate(() => AccessoryApp.atag());
  await tab("accessories");
  const subs = await page.evaluate(() => [...document.querySelectorAll("#ac-modTabs .tab")].map(b => b.dataset.mod).join(","));
  ok(subs === "cooler,ammocan,toolbox,tote,crate,bucket,waterjug,drum,propane,gascan,extinguisher,tools,roofrack,netting,lumber,ladder,haybale,firewood,sparetire,traction,pallet,block,gate,cone", "24 sub-tabs in three rows (v0.60.0), the gate dome in Course: " + subs);
  await page.evaluate(() => [...document.querySelectorAll("#ac-modTabs .tab")].find(b => b.dataset.mod === "gate").click()); await settle(2000);
  const g = () => page.evaluate(() => { const m = AccessoryApp.current(), e = Shell._test.vp().extras.accessories; return { name: AccessoryApp.name("stl"), size: m.metrics.size.map(v => +v.toFixed(2)), tris: m.metrics.tris, wt: m.metrics.watertight, vp: e ? e.list.reduce((a, x) => a + x.pos.length / 9, 0) : 0, scaleRow: !document.getElementById("ac-f-print_scale").closest(".row").hidden, legend: (l => (l.querySelector(".uFoldName") || l).textContent)(document.querySelector("#ac-fs-mount legend")) }; });
  let G = await g();
  ok(/^A[0-9a-f]{6}_gate-dome-smooth-63\.50x31\.75\.stl$/.test(G.name) && G.size.join() === "63.5,63.5,31.75" && G.tris === 43200 && G.wt && G.vp === 43200, `smooth dome: ${G.name}, ${G.size.join(" × ")}, ${G.tris} triangles, in the view`);
  ok(!G.scaleRow && G.legend === "Dome", "no Scale row; its options are the Dome section");
  for (const [p, tris] of [["geodesic", 390], ["swirl", 38400]]) {
    await page.evaluate(p => { const s = document.getElementById("ac-f-preset"); s.value = p; s.dispatchEvent(new Event("change")); }, p); await settle(2500); G = await g();
    ok(G.name.includes(`gate-dome-${p}-`) && G.tris === tris && G.wt && G.vp === tris, `${p} dome: ${G.name}, ${G.tris} triangles`);
  }
  await setv("ac-f-mount_hole", true); await settle(2000); await setv("ac-f-mount_hollow", true); await settle(2500); G = await g();
  ok(G.wt && G.name.endsWith("-pole3.20-hollow.stl"), `flag-pole hole + hollow: ${G.name}`);
  await page.evaluate(() => { const s = document.getElementById("ac-f-print_scale"); s.value = "8"; s.dispatchEvent(new Event("change")); }); await settle(2000);
  const G8 = await g(); ok(G8.size.join() === G.size.join(), "course gear: the scale (set under the hood) leaves the size alone");
  ok(await page.evaluate(() => Shell._test.tag()) === setTag0, "the gate dome leaves the set tag");
  await page.evaluate(() => [...document.querySelectorAll("#ac-modTabs .tab")].find(b => b.dataset.mod === "block").click()); await settle(2000);
  const id2 = await page.evaluate(() => { const r = parseExportName("A1315e7_gate-dome-swirl-63.50x31.75.stl"); return r.ok ? JSON.stringify(describeTokens(r)) : "no"; });
  ok(/gate dome swirl/.test(id2) && /course gear/.test(id2), "Identify a file reads a gate dome: " + id2);
  void atag0;

  ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  console.log("  golden (old page): " + GO.stats()); GO.finish(fails);
  console.log(`\n${passes} passed, ${fails} failed`);
  await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
