#!/usr/bin/env node
/*
 * Browser checks for v0.16.0: the Link geometry tab (Link_Geometry_Foldin_Spec.md §5.2).
 * Oracles: the v0.15.0 page (backups/ or git tag v0.15.0) and the fixed standalone page (oracles/link_geometry_frozen-2026-11-30.html).
 *  1. Set tags and set files as v0.15.0 (the fresh page and the fixtures): the new tab changes nothing in the set.
 *  2. The tab: in Chassis parts after Suspension links, its purpose line, boots when opened, its tag K…, the Dimensions
 *     control hidden (it draws its own views).
 *  3. Every table is the standalone's, word for word: the default truck and 8 random setups (ride height, In flex at 20°,
 *     the build sheet; the report card in Basic).
 *  4. Basic / Advanced follow the app's one switch (Basic = the report card, Advanced = the full view).
 *  5. Dragging a rod end on the drawing moves its field and the set's link; Reset and Undo.
 *  6. Files: the build sheet (text, CSV), the drawing (SVG, a whole file with no drag handles), the tab's ZIP; the set's
 *     ZIP and BOM with "Add the link geometry" ticked; Identify a file reads the names.
 *  7. Design files and links: Export / Import JSON, a set link keeps the tab, a standalone setup code (LG1:) loads.
 *  8. The bridges: Use the Front bumper tab's wheelbase (with Undo). v0.43.0: Send to Suspension links: tests/browser/link-lengths.js.
 *  9. The status chip follows the report card; the three themes keep the link colours apart; no page errors.
 * Needs Playwright + Chromium:  node tests/browser/link-geometry-tab.js
 */
"use strict";
const respell = l => l.replace(/\b([Cc])enter(s|ed|line|lines)?\b/g, (m, c, e) => c + "entre" + (e === "ed" ? "d" : e || "")).replace(/\bgray\b/g, "grey");
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST_FILE = path.join(ROOT, "dist", "rock_slider_skid_designer.html"), OLD_FILE = path.join(ROOT, "backups", "rock_slider_skid_designer_v0.15.0_pre-link-geometry.html");
const STAND_FILE = path.join(ROOT, "oracles", "link_geometry_frozen-2026-11-30.html");
const DIST = "file://" + DIST_FILE, OLD = "file://" + OLD_FILE, STAND = "file://" + STAND_FILE;
const GO = require("../golden.js").golden("old-link-geometry-tab", { salt: [OLD.replace(/^file:\/\//, ""), __filename] }); // v0.28.0 (D15): old-page results, stored once (tests/golden.js); salted by the old page and this file
const FIX = path.join(__dirname, "fixtures"), OUT = path.join(__dirname, "out");
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
const b64e = s => Buffer.from(s, "utf8").toString("base64");

(async () => {
  for (const f of [OLD_FILE, STAND_FILE]) if (!fs.existsSync(f)) { console.log("missing oracle " + f); process.exit(1); }
  fs.mkdirSync(OUT, { recursive: true });
  const { launch, idle, offline, dlBytes } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 }, acceptDownloads: true }); await offline(ctx, { theme: null });
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() !== "error") return; if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  page.on("dialog", d => d.dismiss().catch(() => {}));
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 1500); };
  const settle = () => idle(page, 900);
  const setTab = async t => { await page.evaluate(t => Shell._test.setTab(t), t); await settle(); };
  const ev = (f, a) => page.evaluate(f, a);
  const mode = async m => { await ev(m => TabKit.setMode(m), m); await page.waitForTimeout(300); };
  const download = async fn => { const [d] = await Promise.all([page.waitForEvent("download"), fn()]); return { name: d.suggestedFilename(), bytes: await dlBytes(d) }; };

  console.log("1. Set tags and set files as v0.15.0");
  const fixtures = [["fresh page", ""]].concat(fs.readdirSync(FIX).filter(f => f.endsWith(".cfg")).map(f => [f, "#cfg=" + fs.readFileSync(path.join(FIX, f), "utf8").trim().replace(/^#?cfg=/, "")]));
  for (const f of fs.readdirSync(FIX).filter(f => f.endsWith(".json"))) { const d = JSON.parse(fs.readFileSync(path.join(FIX, f), "utf8")); fixtures.push([f, "#cfg=" + b64e(JSON.stringify(d.design || d))]); }
  for (const [nm, h] of fixtures) {
    const a = await GO.oracleAsync(h, async () => { await open(OLD + h); return await ev(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name) })); }); // v0.28.0 (D15): the old page's side is stored once (tests/golden.js)
    await open(DIST + h); const b = await ev(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name) }));
    ok(a.tag === b.tag && JSON.stringify(a.files) === JSON.stringify(b.files), `${nm}: same set tag (${a.tag} / ${b.tag}) and set files`);
  }

  console.log("2. The tab");
  await open(DIST);
  const bar = await ev(() => [...document.querySelectorAll("#tabBar .tabGrp")].map(g => [g.querySelector(".tabGrpName").textContent, [...g.querySelectorAll("button")].map(b => b.textContent)]));
  const chassis = (bar.find(g => g[0] === "Chassis parts") || [0, []])[1];
  ok(chassis.indexOf("Link geometry") === chassis.indexOf("Suspension links") + 1 && chassis.indexOf("Link geometry") > 0, "Link geometry sits in Chassis parts, after Suspension links: " + chassis.join(" · "));
  ok(await ev(() => Shell._test.lazy().geometry === false), "it doesn't boot with the page");
  const tag0 = await ev(() => Shell._test.tag());
  await setTab("geometry");
  ok(await ev(() => Shell._test.lazy().geometry === true && !document.getElementById("ge-hud").hidden && !document.getElementById("ge-app").hidden), "it boots when opened, and its drawing covers the view");
  ok(await ev(() => /roll centre, roll steer, anti-squat/.test(document.getElementById("tabPurpose").textContent)), "its purpose line: " + await ev(() => document.getElementById("tabPurpose").textContent));
  ok(await ev(() => /^K[0-9a-f]{6}$/.test(GeometryApp.tag())) && await ev(() => Shell._test.tag()) === tag0, "its own tag (" + await ev(() => GeometryApp.tag()) + "), and the set tag stays " + tag0);
  ok(await ev(() => document.getElementById("dimCtl").hidden), "the Dimensions control is hidden on this tab");
  await setTab("links"); ok(await ev(() => !document.getElementById("dimCtl").hidden && document.getElementById("ge-hud").hidden), "…and back on the next tab");

  console.log("3. Every table is the standalone's, word for word");
  let seed = 777; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const designs = [["the default truck", null]];
  for (let i = 0; i < 8; i++) {
    const d = await ev(() => JSON.parse(JSON.stringify(GeometryApp._test.readP())));
    ["front", "rear"].forEach(k => { const a = d[k]; a.mode = rnd() < 0.3 ? "3link" : "4link"; if (rnd() < 0.2 && a.mode === "4link") { a.asym = 1; a.lowerR = JSON.parse(JSON.stringify(a.lower)); a.upperR = JSON.parse(JSON.stringify(a.upper)); a.lowerR.fr.y += 3; }
      ["lower", "upper", "upper3", "panhard", "shock"].forEach(lk => ["ax", "fr"].forEach(e => ["u", "y", "z"].forEach(dim => { a[lk][e][dim] = +(a[lk][e][dim] + (rnd() - 0.5) * (dim === "u" ? 24 : 12)).toFixed(1); }))); });
    d.wb = 300 + Math.round(rnd() * 40); d.cg = 55 + Math.round(rnd() * 30); d.limit = 20 + Math.round(rnd() * 10); d.flex = 0; d.heave = 0;
    designs.push([`random setup ${i + 1}`, d]);
  }
  const READ = ["results", "flexResults", "build"];
  for (const [nm, d] of designs) {
    const want = d || await ev(() => { const o = GeometryApp._test.readP(); delete o.view; return o; });
    // the standalone: its own storage key, then a reload; Full view, 20° of flex
    // the tab first; v0.17.0: then the standalone, up to three tries (under load it could still show its own defaults
    // 500 ms after the reload: a flaky miss, not a difference)
    await open(DIST); await mode("advanced"); await setTab("geometry");
    await ev(d => { GeometryApp.applyState(Object.assign({}, d, { flex: 20 })); }, want); await settle();
    const b = await ev(ids => ids.map(i => document.getElementById("ge-" + i).innerText), READ);
    let a = null;
    for (let t = 0; t < 3; t++) {
      await page.goto(STAND); await ev(d => { localStorage.setItem("linkgeo-v1", JSON.stringify(Object.assign({}, d, { view: "full", flex: 20 }))); }, want);
      await page.reload(); await page.waitForTimeout(500 + 1000 * t);
      // v0.29.0 (UX copy D2): the tab says centre / grey on screen; the standalone keeps its own spelling
      a = (await ev(ids => ids.map(i => document.getElementById(i).innerText), READ)).map(respell);
      if (JSON.stringify(a) === JSON.stringify(b)) break;
    }
    ok(JSON.stringify(a) === JSON.stringify(b), `${nm}: ride height, in flex at 20° and the build sheet read the same` + (JSON.stringify(a) === JSON.stringify(b) ? "" : (() => { const A = JSON.stringify(a), B = JSON.stringify(b); let i = 0; while (i < A.length && A[i] === B[i]) i++; return `\n      standalone: …${A.slice(Math.max(0, i - 120), i + 200)}\n      tab:        …${B.slice(Math.max(0, i - 120), i + 200)}`; })()));
  }
  // the report card (the standalone's Simple view = Basic)
  await page.goto(STAND); await ev(() => { localStorage.setItem("linkgeo-v1", JSON.stringify({ view: "simple" })); }); await page.reload(); await page.waitForTimeout(900);
  const rcA = respell(await ev(() => document.getElementById("report").innerText)); // v0.29.0: our spelling
  await open(DIST); await mode("basic"); await setTab("geometry"); await page.waitForTimeout(600);
  let rcB = await ev(() => document.getElementById("ge-report").innerText);
  // v0.28.0 (D13): it failed only in full runs (a busy machine): wait up to 5 s for the card instead of a fixed 600 ms
  for (let t = 0; t < 10 && rcB !== rcA; t++) { await page.waitForTimeout(500); rcB = await ev(() => document.getElementById("ge-report").innerText); }
  const rcAt = (() => { let i = 0; while (i < rcA.length && rcA[i] === rcB[i]) i++; return i; })(); // v0.28.0 (D13): say where they differ
  ok(rcA === rcB && /Roll steer/.test(rcB), "the report card reads the same as the standalone's Simple view" + (rcA === rcB ? "" : ` (${rcA.length} / ${rcB.length} chars, first difference at ${rcAt}: ${JSON.stringify(rcA.slice(rcAt, rcAt + 60))} vs ${JSON.stringify(rcB.slice(rcAt, rcAt + 60))})`));

  console.log("4. Basic / Advanced follow the app's switch");
  const vis = () => ev(() => ({ report: !!document.getElementById("ge-reportBlock").offsetParent, ride: !!document.getElementById("ge-results").offsetParent, simple: !!document.getElementById("ge-simplePanel").offsetParent, truck: !!document.getElementById("ge-truckRows").offsetParent }));
  let v = await vis(); ok(v.report && !v.ride && v.simple && !v.truck, "Basic: the report card and the five numbers per pair " + JSON.stringify(v));
  await mode("advanced"); v = await vis(); ok(!v.report && v.ride && !v.simple && v.truck, "Advanced: the full view " + JSON.stringify(v));
  ok(await ev(() => document.querySelectorAll("#ge-truckRows .nrPair").length >= 8), "every Truck number has its slider and typed box");

  console.log("5. Dragging a rod end; Reset and Undo");
  const before = await ev(() => JSON.stringify(GeometryApp.designState()));
  const h = await ev(() => { const hs = [...document.querySelectorAll("#ge-dv .hdl")]; const want = hs.find(c => { const r = c.getBoundingClientRect(); return r.width > 0 && r.top > 60 && r.top < 500; });
    const r = want.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, n: hs.length }; });
  await page.mouse.move(h.x, h.y); await page.mouse.down(); await page.mouse.move(h.x + 2, h.y - 25, { steps: 5 }); await page.mouse.up(); await settle();
  const after = await ev(() => GeometryApp._test.readP());
  ok(h.n > 20 && JSON.stringify(Object.assign({}, after, { flex: undefined })) !== before && await ev(() => JSON.stringify(GeometryApp.designState())) !== before, `dragging a handle moved a mount (${h.n} handles)`);
  ok(await ev(async () => { Shell._test.saveNow(); const d = await Shell.decodeAnyAsync(location.hash.slice(1)); const o = d && (d.o || d); return !!(o && o.geometry && JSON.stringify(o.geometry.front) === JSON.stringify(GeometryApp.designState().front)); }), "…and the set's link carries the moved mount");
  await ev(() => document.getElementById("ge-reset").click()); await settle();
  ok(await ev(() => { const s = GeometryApp._test.readP(); return s.front.lower.fr.y === 22 && s.rear.upper.fr.y === 28 && s.wb === 318; }), "Reset goes back to the example truck");
  ok(await ev(() => /Undo/.test(document.getElementById("ge-ioMsg").textContent)), "…and offers Undo");
  await ev(() => { const a = [...document.querySelectorAll("#ge-ioMsg a,#ge-ioMsg button")].find(x => /Undo/.test(x.textContent)); if (a) a.click(); }); await settle();
  const undone = await ev(() => GeometryApp._test.readP());
  ok(JSON.stringify(undone.front) === JSON.stringify(after.front) && JSON.stringify(undone.rear) === JSON.stringify(after.rear), "Undo brings the dragged mount back");

  console.log("6. Files");
  await ev(() => document.getElementById("ge-reset").click()); await settle();
  const gt = await ev(() => GeometryApp.tag());
  let f = await download(() => ev(() => document.getElementById("ge-dl").click()));
  let txt = f.bytes.toString("utf8");
  ok(f.name === `${gt}_linkgeo_buildsheet.txt` && /Upper link length: front 87\.5 mm, rear 88\.7 mm/.test(txt) && /Front \(4-link\): roll center 92\.2 mm, roll steer 0\.44° at 10° of flex, anti-lift 94\.2 %/.test(txt), "the build sheet: " + f.name);
  f = await download(() => ev(() => GeometryApp.exportFile("csv"))); txt = f.bytes.toString("utf8");
  ok(f.name === `${gt}_linkgeo_buildsheet.csv` && /^item,front,rear\n/.test(txt) && /Lower link length,106\.0 mm,106\.0 mm/.test(txt), "the CSV: " + txt.split("\n").slice(0, 3).join(" | "));
  f = await download(() => ev(() => GeometryApp.exportFile("svg"))); txt = f.bytes.toString("utf8");
  const svgOk = await ev(t => { const d = new DOMParser().parseFromString(t, "image/svg+xml"); return !d.querySelector("parsererror") && d.documentElement.nodeName === "svg" && !d.querySelector(".hdl") && d.querySelectorAll("line").length > 50 && !!d.querySelector("style"); }, txt);
  ok(f.name === `${gt}_linkgeo_drawing.svg` && svgOk, "the drawing is a whole SVG file, with its colours and without the drag handles");
  fs.writeFileSync(path.join(OUT, "link-geometry-drawing.svg"), f.bytes);
  f = await download(() => ev(() => GeometryApp.exportFile("zip")));
  const zipNames = []; { const b = f.bytes; for (let i = 0; i < b.length - 4; i++) if (b.readUInt32LE(i) === 0x04034b50) { const n = b.readUInt16LE(i + 26); zipNames.push(b.slice(i + 30, i + 30 + n).toString()); } }
  ok(f.name === `${gt}_geometry.zip` && ["txt", "csv", "svg"].every(e => zipNames.some(n => n.endsWith("." + e))) && zipNames.includes("BOM.txt") && zipNames.includes("geometry.json"), "the tab's ZIP: " + zipNames.join(", "));
  await setTab("assembly"); await ev(() => { const c = document.getElementById("as-part-geometry"); c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); }); await settle();
  const setF = await ev(() => Shell._test.setFiles().map(f => f.name)), bom = await ev(() => Shell._test.bomText(Shell._test.setFiles(), Shell._test.assemblyData()));
  ok(setF.filter(n => /_linkgeo_/.test(n)).length === 3 && /LINK GEOMETRY \(not part of the set tag\)/.test(bom) && /Upper link length: front 87\.5 mm/.test(bom), "ticked on Assembly: the set's ZIP has the three files and the BOM a LINK GEOMETRY section");
  ok(await ev(() => Shell._test.tag()) === tag0, "…and the set tag is still " + tag0);
  const idd = await ev(n => describeTokens(parseExportName(n)), `${gt}_linkgeo_drawing.svg`);
  ok(JSON.stringify(idd).includes("Link geometry"), "Identify a file reads the name: " + JSON.stringify(idd));

  console.log("7. Design files, links and setup codes");
  await setTab("geometry");
  await ev(() => { const e = document.getElementById("ge-g-wb"); e.value = 305; e.dispatchEvent(new Event("input", { bubbles: true })); }); await settle();
  f = await download(() => ev(() => document.getElementById("ge-exportJson").click()));
  const jd = JSON.parse(f.bytes.toString("utf8"));
  ok(f.name === `${await ev(() => GeometryApp.tag())}_geometry.json` && jd.kind === "geometry" && jd.design.wb === 305, "Export JSON: " + f.name);
  await ev(() => document.getElementById("ge-reset").click()); await settle();
  await ev(t => Shell.importText(t, "geometry.json", document.getElementById("ge-ioMsg")), f.bytes.toString("utf8")); await settle();
  ok(await ev(() => GeometryApp._test.readP().wb === 305 && +document.getElementById("ge-g-wb").value === 305), "Import JSON loads it back");
  const hash = await ev(() => location.hash);
  await open(DIST + hash); await setTab("geometry");
  ok(await ev(() => GeometryApp._test.readP().wb === 305), "a set link keeps the tab's settings");
  const code = "LG1:" + b64e(JSON.stringify(Object.assign(await ev(() => GeometryApp.designState()), { wb: 333 })));
  await ev(() => document.getElementById("ge-showImport").click());
  await ev(c => { document.getElementById("ge-importBox").value = c; document.getElementById("ge-doImport").click(); }, code); await settle();
  ok(await ev(() => GeometryApp._test.readP().wb === 333 && /Loaded the setup from the code/.test(document.getElementById("ge-setupStatus").textContent)), "a standalone setup code (LG1:) loads");

  console.log("8. The bridges");
  await ev(() => document.getElementById("ge-reset").click()); await settle();
  ok(await ev(() => /\(322\)/.test(document.getElementById("ge-useWb").textContent)), "the button names the Front bumper tab's wheelbase: " + await ev(() => document.getElementById("ge-useWb").textContent));
  await ev(() => document.getElementById("ge-useWb").click()); await settle();
  ok(await ev(() => GeometryApp._test.readP().wb === 322 && /Undo/.test(document.getElementById("ge-ioMsg").textContent)), "…copies it here, with Undo");
  await ev(() => { const a = [...document.querySelectorAll("#ge-ioMsg a,#ge-ioMsg button")].find(x => /Undo/.test(x.textContent)); if (a) a.click(); }); await settle();
  ok(await ev(() => GeometryApp._test.readP().wb === 318), "Undo puts 318 back");
  await ev(() => document.getElementById("ge-useTire").click()); await settle();
  ok(await ev(() => Math.abs(GeometryApp._test.readP().tireD - RearBumperApp.getState().rbTireD) < 1e-9), "Use the Rear bumper tab's tire Ø copies " + await ev(() => RearBumperApp.getState().rbTireD));
  ok(await ev(() => !!document.getElementById("ge-sendLinks")), "v0.43.0: Send to Suspension links is there (tests/browser/link-lengths.js)");

  console.log("9. The dock, status, themes, errors");
  const dock = await ev(() => { const foot = document.getElementById("ge-foot"), kids = [...foot.children];
    const file = foot.querySelector(".tkFile .tkMenu"), exp = foot.querySelector(".tkExp .tkMenu");
    return { chipFirst: kids[0] && kids[0].id === "ge-status", primary: foot.querySelectorAll(".tkPrimary").length, primaryId: (foot.querySelector(".tkPrimary") || {}).id,
      file: !!file && ["ge-saveLink", "ge-exportJson", "ge-importJson"].every(i => file.contains(document.getElementById(i))), exp: !!exp && exp.contains(document.getElementById("ge-links")),
      quietReset: document.getElementById("ge-reset").classList.contains("tkQuiet") }; });
  ok(dock.chipFirst && dock.primary === 1 && dock.primaryId === "ge-dl" && dock.file && dock.exp && dock.quietReset, "the dock is laid out like every tab's: " + JSON.stringify(dock));
  await ev(() => document.getElementById("ge-reset").click()); await settle();
  // v0.43.0: this suite keeps the earlier example truck, whose lowers don't reach the skid; that line is the only one flagged
  ok(await ev(() => TabKit.status("ge")) === "warn" && await ev(() => document.querySelectorAll("#ge-checks .chk").length === 1 && /Lower links meet the frame/.test(document.getElementById("ge-checks").textContent)), "the earlier example truck: only the lowers-reach-the-skid line is flagged");
  await ev(() => { const e = document.getElementById("ge-g-limit"); e.value = 8; e.dispatchEvent(new Event("input", { bubbles: true })); }); await page.waitForTimeout(400);
  ok(await ev(() => TabKit.status("ge")) === "bad" && await ev(() => document.querySelectorAll("#ge-checks .chk.bad").length) >= 2, "an 8° rod-end limit: the chip says what to fix (" + await ev(() => document.getElementById("ge-status").textContent) + ")");
  await ev(() => document.getElementById("ge-reset").click()); await settle();
  const cols = {};
  for (const th of ["dark", "light", "contrast"]) { await ev(t => Theme.apply ? Theme.apply(t) : null, th); await page.waitForTimeout(250);
    cols[th] = await ev(() => { const s = getComputedStyle(document.getElementById("ge-hud")); return ["--g-upper", "--g-lower", "--g-axis", "--g-sheet"].map(v => s.getPropertyValue(v).trim()); });
    await page.screenshot({ path: path.join(OUT, `link-geometry-${th}.png`) }); }
  ok(Object.values(cols).every(c => c[0] && c[1] && c[2] && new Set(c.slice(0, 3)).size === 3) && cols.dark[3] !== cols.light[3], "each theme keeps uppers, lowers and the roll axis apart: " + JSON.stringify(cols));
  ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.slice(0, 4).join(" | ") : ""));

  await browser.close();
  console.log("  golden (old page): " + GO.stats()); GO.finish(fails);
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
