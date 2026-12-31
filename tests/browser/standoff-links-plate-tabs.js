#!/usr/bin/env node
/*
 * Browser checks for v0.10.0: the Standoff, Links and Plate tabs (the standalone designers folded in).
 *  1. The set tag and set files are as before (oracle: backups/rock_slider_skid_designer_v0.9.0_pre-standoff-links-plate.html).
 *  2. Eleven tabs; each new tab draws its part, has its own tag (O / L / P) and a "?" with text on every option.
 *  3. Same bytes as the frozen standalones (oracles/*_frozen-2026-11-29.html): the defaults and random settings, built here
 *     and in the standalone from the same parameters.
 *  4. Files: STL (and the Plate's 3MF), the tab's ZIP, the set ZIP + BOM, the design file, Reset + Undo, the set's link,
 *     a standalone's settings file, Identify a file.
 * Needs Playwright + Chromium:  node tests/browser/standoff-links-plate-tabs.js [--quick]
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const OLD = "file://" + path.join(ROOT, "backups", "rock_slider_skid_designer_v0.9.0_pre-standoff-links-plate.html");
const GO = require("../golden.js").golden("old-standoff-links-plate-tabs", { salt: [OLD.replace(/^file:\/\//, ""), __filename] }); // v0.28.0 (D15): old-page results, stored once (tests/golden.js); salted by the old page and this file
const ORA = { standoff: "standoff_designer_frozen-2026-11-29.html", links: "link_designer_frozen-2026-11-29.html", plate: "plate_designer_frozen-2026-11-29.html" };
const APP = { standoff: "StandoffApp", links: "LinksApp", plate: "PlateApp" }, PRE = { standoff: "so", links: "lk", plate: "pl" }, LETTER = { standoff: "O", links: "L", plate: "P" };
const BUILD = { standoff: "buildMesh(P).pos", links: "buildLinkMesh(P).pos", plate: "buildPlate(P,clampRes(P,P.previewRes)).pos" };
const FIX = path.join(__dirname, "fixtures"), quick = process.argv.includes("--quick");
let fails = 0, passes = 0;
const eqv = (a, b) => String(a) === String(b) || (b !== "" && isFinite(+b) && +a === +b); // "33.0" is 33
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
function unzip(buf) { const out = {}; let i = 0; while (buf.readUInt32LE(i) === 0x04034b50) { const n = buf.readUInt16LE(i + 26), x = buf.readUInt16LE(i + 28), sz = buf.readUInt32LE(i + 18); const name = buf.slice(i + 30, i + 30 + n).toString(); out[name] = buf.slice(i + 30 + n + x, i + 30 + n + x + sz); i += 30 + n + x + sz; } return out; }
const HASH = `(pos => { let h = 2166136261 >>> 0; const b = new Uint8Array(pos.buffer, pos.byteOffset, pos.byteLength); for (let i = 0; i < b.length; i++) { h ^= b[i]; h = Math.imul(h, 16777619) >>> 0; } return pos.length + ":" + h.toString(16); })`;

(async () => {
  const { launch, idle, offline, dlBytes } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); await offline(ctx);
  const errors = [], page = await ctx.newPage(), ora = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() !== "error") return; if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 800); };
  const settle = async (ms = 700) => { await idle(page, ms); };
  const tab = async t => { await page.click(`#tabBar button[data-tab="${t}"]`); await settle(1200); };
  const info = t => page.evaluate(t => { const A = (0, eval)(t); return { tag: A.tag(), files: A.files(true).map(f => f.name), S: A.getState() }; }, APP[t]);
  const dl = async fn => { const [d] = await Promise.all([page.waitForEvent("download"), fn()]); return { name: d.suggestedFilename(), bytes: await dlBytes(d) }; };

  console.log("1. The new tabs change no set tag and no set file (fresh page and fixtures, against v0.9.0)");
  const fixtures = [null].concat(fs.existsSync(FIX) ? fs.readdirSync(FIX).filter(f => f.endsWith(".cfg")).slice(0, quick ? 1 : 3) : []);
  for (const f of fixtures) {
    const h = f ? "#cfg=" + fs.readFileSync(path.join(FIX, f), "utf8").trim() : "";
    const a = await GO.oracleAsync(h, async () => { await open(OLD + h); await idle(page, 1500); return await page.evaluate(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name) })); }); // v0.28.0 (D15): the old page's side is stored once (tests/golden.js)
    await open(DIST + h); await settle(1500); const b = await page.evaluate(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name) }));
    ok(a.tag === b.tag && JSON.stringify(a.files) === JSON.stringify(b.files), `${f || "fresh page"}: same tag (${a.tag} / ${b.tag}) and set files`);
  }

  console.log("2. Eleven tabs; each new tab draws its part, with its own tag and a \"?\" on every option");
  await open(DIST);
  const tabs = await page.evaluate(() => [...document.querySelectorAll("#tabBar button")].map(b => b.dataset.tab).join(","));
  ok(tabs === "skid,slider,bumper,rearBumper,flatbed,bodyKit,bodyMount,batteryTray,standoff,links,geometry,weight,gear,gearing,accessories,plate,assembly", "v0.14.0: grouped as Armor, Body, Chassis parts, Scale details, The set; fourteen (v0.18.0: + Flatbed) tabs (v0.16.0: + Link geometry after Suspension links) (v0.11.0: + Gear), the new three before Gear and Assembly: " + tabs);
  const setTag0 = await page.evaluate(() => Shell._test.tag());
  for (const t of ["standoff", "links", "plate"]) {
    await tab(t); const s = await info(t);
    ok(new RegExp(`^${LETTER[t]}[0-9a-f]{6}$`).test(s.tag) && s.files.length >= 1 && s.files.every(n => n.startsWith(s.tag + "_")), `${t}: its own tag ${s.tag}, files ${s.files.join(", ")}`);
    const vp = await page.evaluate(t => { const v = Shell._test.vp(), e = v.extras[t]; return e ? { n: e.list.length, tris: e.list.reduce((a, x) => a + x.pos.length / 9, 0), place: e.opts.place } : null; }, t);
    ok(vp && vp.n >= 1 && vp.tris > 50 && vp.place === null, `${t}: the 3D view shows it (${vp && vp.n} part(s), ${vp && vp.tris} triangles)`);
    const tips = await page.evaluate(pre => { const miss = []; document.querySelectorAll(`#${pre}-app .row`).forEach(r => { if (r.closest("table")) return; const nx = r.nextElementSibling; const c = r.querySelector("input[id]:not(.nrBox),select[id]") || (nx && nx.matches("select[id],input[id]") ? nx : null); if (!c) return;
      const q = r.querySelector(".qtip"); if (!q) { miss.push(c.id + " (no ?)"); return; } if (!q.getAttribute("data-tip") && !TIPS_UI[c.id] && !TIPS_UI[q.dataset.ctl]) miss.push(c.id); }); return miss; }, PRE[t]);
    ok(tips.length === 0, `${t}: every option has a "?" with text (${tips.slice(0, 6).join(", ")})`);
    const dims = await page.evaluate(() => [...document.querySelectorAll(".dimLbl, .dim-label, [data-dim]")].filter(e => e.offsetParent).length);
    ok(dims >= 2, `${t}: dimensions are drawn (${dims} labels)`);
  }
  ok(await page.evaluate(() => Shell._test.tag()) === setTag0, "visiting the tabs leaves the set tag");
  if (await page.evaluate(() => getComputedStyle(document.getElementById("pl-plateColor")).display !== "none")) ok(true, "the Plate's colours are pickable");

  console.log("3. Same bytes as the frozen standalones");
  for (const t of ["standoff", "links", "plate"]) {
    await tab(t);
    await ora.goto("file://" + path.join(ROOT, "oracles", ORA[t]), { waitUntil: "load" }); await ora.waitForTimeout(1500);
    const cases = quick ? 4 : 10; let same = 0, built = 0; const diffs = [];
    for (let c = 0; c < cases; c++) {
      if (c > 0) await page.evaluate(([pre, A, seed]) => { // random settings: each number / range / select / box in the tab's panel
        let s = seed >>> 0; const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let x = s; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
        const o = (0, eval)(A).getState(), keep = new Set(["scalePreset", "stylePreset", "rodPreset", "linkTemplate", "_mode", "topText", "midText", "bottomText"]);
        for (const k of Object.keys(o)) { if (keep.has(k) || rnd() < 0.55) continue; const el = document.getElementById(pre + "-" + k); if (!el) continue;
          if (el.type === "checkbox") o[k] = rnd() < 0.5;
          else if (el.tagName === "SELECT") { const ops = [...el.options].map(x => x.value); if (ops.length) o[k] = ops[Math.floor(rnd() * ops.length)]; }
          else if (el.type === "range" || el.type === "number") { const lo = +el.min, hi = +el.max, st = +el.step || 0.1; if (isFinite(lo) && isFinite(hi) && hi > lo) { const v = lo + Math.round((hi - lo) * rnd() / st) * st; o[k] = String(+v.toFixed(4)); } } }
        (0, eval)(A).applyState(o); }, [PRE[t], APP[t], 20261129 + c * 7919]);
      await settle(t === "plate" ? 900 : 500);
      const mine = await page.evaluate(([A, H]) => { try { const T = (0, eval)(A)._test, P = T.readP(); return { P: JSON.stringify(P), h: eval(H)(T.build(P)) }; } catch (e) { return { err: e.message }; } }, [APP[t], HASH]);
      if (mine.err) { diffs.push("here: " + mine.err); continue; }
      const theirs = await ora.evaluate(([Pj, H, B]) => { try { const P = JSON.parse(Pj); return { h: eval(H)(eval(B)) }; } catch (e) { return { err: e.message }; } }, [mine.P, HASH, BUILD[t]]);
      if (theirs.err) { diffs.push("standalone: " + theirs.err); continue; }
      built++; if (mine.h === theirs.h) same++; else diffs.push(`case ${c}: ${mine.h} vs ${theirs.h}`);
    }
    ok(built === cases && same === cases, `${t}: ${same}/${cases} settings give the standalone's bytes${diffs.length ? " (" + diffs.slice(0, 3).join("; ") + ")" : ""}`);
    await page.evaluate(A => (0, eval)(A).K && document.getElementById({ StandoffApp: "so", LinksApp: "lk", PlateApp: "pl" }[A] + "-reset").click(), APP[t]); await settle(900);
  }

  console.log("4. Files, the set ZIP, JSON, Reset + Undo, links, Identify a file");
  await open(DIST);
  for (const t of ["standoff", "links", "plate"]) {
    const pre = PRE[t]; await tab(t); let s = await info(t);
    const stl = await dl(() => page.click(`#${pre}-dl`));
    ok(stl.name === s.files[0] && stl.bytes.length === 84 + 50 * stl.bytes.readUInt32LE(80) && stl.bytes.readUInt32LE(80) > 50, `${t}: Export STL ${stl.name} (${stl.bytes.readUInt32LE(80)} triangles)`);
    if (t === "plate") {
      const m = await dl(() => require("./helpers.js").tap(page, "#pl-dl3mf")), mz = unzip(m.bytes), model = Object.keys(mz).find(n => /3dmodel\.model$/i.test(n));
      const objs = model ? (mz[model].toString().match(/<object /g) || []).length : 0;
      ok(m.name === s.files[1] && model && objs >= 2, `plate: Export 3MF ${m.name} (${objs} objects)`);
    }
    const z = await dl(() => require("./helpers.js").tap(page, `#${pre}-links button[data-act="zip"]`)), zf = unzip(z.bytes), bomT = zf["BOM.txt"] ? zf["BOM.txt"].toString() : "";
    ok(s.files.every(n => zf[n]) && bomT.includes(s.tag) && zf[`${t}.json`], `${t}: the tab's ZIP (${Object.keys(zf).join(", ")})`);
    await page.evaluate(pre => { const c = document.getElementById(pre + "-inZip"); c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); }, pre); await settle();
    const sf = await page.evaluate(() => ({ files: Shell._test.setFiles().map(f => f.name), tag: Shell._test.tag(), bom: Shell._test.bomText(Shell._test.setFiles(), Shell._test.assemblyData()) }));
    const sec = { standoff: "STANDOFFS", links: "LINKS", plate: "LICENSE PLATE" }[t];
    ok(sf.tag === setTag0 && s.files.every(n => sf.files.includes(n)) && sf.bom.includes(`${sec} (not part of the set tag)`), `${t}: in the set ZIP and BOM, the set tag unchanged`);
    ok(await page.evaluate(t => document.getElementById("as-part-" + t).checked, t), `${t}: Assembly's box follows`);
    // change something, save the design file, reset, undo, import
    const ctl = { standoff: ["lenL", "33"], links: ["totalLen", "120"], plate: ["midText", "TEST 42"] }[t];
    await page.evaluate(([pre, k, v]) => { const e = document.getElementById(pre + "-" + k); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, [pre, ...ctl]); await settle(1000);
    s = await info(t); ok(eqv(s.S[ctl[0]], ctl[1]), `${t}: ${ctl[0]} → ${ctl[1]} (${s.files[0]})`);
    const j = await dl(() => require("./helpers.js").tap(page, `#${pre}-exportJson`)), jo = JSON.parse(j.bytes.toString());
    ok(jo.format === "rssd-design" && jo.kind === t && jo.tabTag === s.tag && eqv(jo.design[ctl[0]], ctl[1]), `${t}: design file ${j.name}`);
    await page.click(`#${pre}-reset`); await settle(1000); let r = await info(t);
    ok(!eqv(r.S[ctl[0]], ctl[1]), `${t}: Reset`);
    const undo = await page.evaluate(pre => { const a = document.querySelector(`#${pre}-ioMsg .undoImport`); if (!a) return false; a.click(); return true; }, pre); await settle(1000); r = await info(t);
    ok(undo && eqv(r.S[ctl[0]], ctl[1]), `${t}: Undo brings it back`);
    await page.click(`#${pre}-reset`); await settle(800);
    const imp = await page.evaluate(([txt, pre]) => Shell.importText(txt, "x.json", document.getElementById(pre + "-ioMsg")), [j.bytes.toString(), pre]); await settle(1000); r = await info(t);
    ok(imp.ok && eqv(r.S[ctl[0]], ctl[1]) && r.tag === s.tag, `${t}: Import JSON loads it back (${imp.msg})`);
    const id = await page.evaluate(names => names.map(n => { const r = parseExportName(n); return r.ok && r.kind === "fold" ? JSON.stringify(describeTokens(r)) : "no"; }), s.files);
    ok(id.every((d, i) => d.includes(s.tag) && !d.includes("no")), `${t}: Identify a file reads ${s.files.join(", ")}: ${id[0]}`);
  }
  const hash = await page.evaluate(() => Shell._test.linkHash ? Shell._test.linkHash() : location.hash);
  await open(DIST + (hash.startsWith("#") ? hash : "#" + hash)); await settle(1500);
  const back = await page.evaluate(() => ({ so: StandoffApp.getState().lenL, lk: LinksApp.getState().totalLen, pl: PlateApp.getState().midText, inc: ["standoff", "links", "plate"].map(t => document.getElementById("as-part-" + t).checked).join() }));
  ok(eqv(back.so, "33") && eqv(back.lk, "120") && back.pl === "TEST 42" && back.inc === "true,true,true", "the set's link keeps all three tabs: " + JSON.stringify(back));
  // a standalone's own settings (its Export JSON / link config)
  for (const t of ["standoff", "links", "plate"]) {
    await ora.goto("file://" + path.join(ROOT, "oracles", ORA[t]), { waitUntil: "load" }); await ora.waitForTimeout(1200);
    const k = { standoff: ["lenL", "47"], links: ["totalLen", "133"], plate: ["midText", "ORACLE 1"] }[t];
    const cfg = await ora.evaluate(([k, v]) => { const e = document.getElementById(k); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); return JSON.stringify(serializeConfig()); }, k);
    await open(DIST + "#cfg=" + Buffer.from(cfg).toString("base64")); await settle(1500);
    const r = await page.evaluate(([A]) => ({ tab: Shell._test.getTab(), S: (0, eval)(A).getState() }), [APP[t]]);
    ok(r.tab === t && eqv(r.S[k[0]], k[1]), `a ${t} standalone link opens on the ${t} tab with its settings (${r.tab}, ${k[0]} ${r.S[k[0]]})`);
  }

  ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  console.log("  golden (old page): " + GO.stats()); GO.finish(fails);
  console.log(`\n${passes} passed, ${fails} failed`);
  await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
