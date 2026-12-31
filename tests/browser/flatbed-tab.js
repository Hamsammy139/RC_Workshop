#!/usr/bin/env node
/*
 * Browser checks for v0.18.0: the Flatbed tab (Flatbed_Foldin_Spec.md §5.3).
 * Oracles: the v0.17.0 page (backups/) and the frozen standalone Flatbed Generator v0.6.9 (oracles/).
 *  1. Set tags and set files as v0.17.0 (the fresh page and the fixtures): the new tab changes nothing in the set.
 *  2. The tab: in Body, its purpose line, its code runs only when it is first opened (the page loads as before), its set ID
 *     (FB…) and the set tag unchanged, the Dimensions control hidden (its own view has its own).
 *  3. The same parts as the standalone: the default, the five body styles, the long tab-frame build, the owner's fixtures and
 *     random recipes give the frozen v0.6.9's file names and STL bytes (past the 80-byte header); the tab's own files() too.
 *  4. Basic / Advanced follow the app's switch; every number row a slider (or a stepper) and every row a "?".
 *  5. Undo after Reset, a chassis preset, a body style and an import.
 *  6. Files: the tab ZIP (STLs, BOM.txt, the PDF, the recipe, flatbed.json), the 3MF (with its recipe, which loads back), the
 *     drawing; Export / Import JSON; a standalone #cfg= link opens on the tab; Identify reads every name.
 *  7. The bridges (each with Undo), a #z= slider link pasted, and the standalone's last design (D10).
 *  8. The set: Add the flatbed to the ZIP (its STLs and PDF in the set's files, a FLATBED BOM section); the D8 note.
 *  9. v0.20.0: the service body's tailgate height (Flush / Half / 11 in, Undo, the readout, Basic) and the ladder rack's rear
 *     crossbar (fixed: part of the rack; removable: its own file).
 * 10. Themes: the 3D view's background follows; the downloaded SVG doesn't. The worker keeps the page live. No page errors.
 * Needs Playwright + Chromium:  node tests/browser/flatbed-tab.js
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST_FILE = path.join(ROOT, "dist", "rock_slider_skid_designer.html"), OLD_FILE = path.join(ROOT, "backups", "rock_slider_skid_designer_v0.17.0_pre-flatbed.html");
const STAND_FILE = path.join(ROOT, "oracles", "flatbed_generator_v0.6.9_frozen-2026-12-04.html");
const DIST = "file://" + DIST_FILE, OLD = "file://" + OLD_FILE, STAND = "file://" + STAND_FILE;
const GO = require("../golden.js").golden("old-flatbed-tab", { salt: [OLD.replace(/^file:\/\//, ""), __filename] }); // v0.28.0 (D15): old-page results, stored once (tests/golden.js); salted by the old page and this file
const FIX = path.join(__dirname, "fixtures"), FBFIX = path.join(ROOT, "tests", "flatbed", "fixtures");
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
const b64e = s => Buffer.from(s, "utf8").toString("base64");
const t0 = Date.now();

(async () => {
  for (const f of [OLD_FILE, STAND_FILE, DIST_FILE]) if (!fs.existsSync(f)) { console.log("missing " + f); process.exit(1); }
  const { launch, idle, offline, dlBytes, tap } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 }, acceptDownloads: true }); await offline(ctx, { theme: null });
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() !== "error") return; if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  page.on("dialog", d => d.dismiss().catch(() => {}));
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 1500); };
  const settle = () => idle(page, 1500);
  const ev = (f, a) => page.evaluate(f, a);
  const setTab = async t => { await ev(t => Shell._test.setTab(t), t); await settle(); };
  const mode = async m => { await ev(m => TabKit.setMode(m), m); await page.waitForTimeout(250); };
  const download = async fn => { const [d] = await Promise.all([page.waitForEvent("download"), fn()]); return { name: d.suggestedFilename(), bytes: await dlBytes(d) }; };
  const ioMsg = () => ev(() => document.getElementById("fb-ioMsg").textContent);
  const undo = async () => { await ev(() => { const a = document.querySelector(".undoImport"); if (a) a.click(); }); await settle(); };
  const recipe = () => ev(() => FlatbedApp.getState());

  console.log("1. Set tags and set files as v0.17.0");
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
  ok(bar.map(g => g[0]).join("|") === "Armor|Body|Chassis parts|Scale details|The set" && JSON.stringify(bar[1][1]) === JSON.stringify(["Flatbed", await ev(() => BODYKIT_LABEL)]), "the Flatbed tab is in a new Body group, after Armor: " + bar.map(g => g[0]).join(" · "));
  ok(await ev(() => Shell._test.lazy().flatbed === false && !FlatbedApp.loaded() && typeof self.__FBM === "undefined"), "the flatbed's code doesn't run with the page");
  ok(await ev(() => ["fb-coreSrc", "fb-workerSrc", "fb-uiSrc"].every(id => document.getElementById(id) && document.getElementById(id).type === "text/plain")), "its three bundles are in the page as text");
  const tag0 = await ev(() => Shell._test.tag());
  await setTab("flatbed"); await settle();
  ok(await ev(() => Shell._test.lazy().flatbed === true && FlatbedApp.loaded() && !document.getElementById("fb-hud").hidden && !document.getElementById("fb-app").hidden), "it boots when opened, and its own view covers the 3D view");
  ok(await ev(() => /work-truck bed/.test(document.getElementById("tabPurpose").textContent)), "its purpose line: " + await ev(() => document.getElementById("tabPurpose").textContent));
  const fbTag = await ev(() => FlatbedApp.tag());
  ok(/^FB[0-9a-z]{6}$/.test(fbTag) && await ev(() => Shell._test.tag()) === tag0, `its own set ID (${fbTag}), and the set tag stays ${tag0}`);
  ok(await ev(() => { const c = document.getElementById("dimCtl"); return !c || c.hidden; }), "the shared Dimensions control is hidden on this tab (the view's own Dimensions toggle stays)");
  ok(await ev(() => !!FlatbedApp._test.viewer() || !!document.querySelector("#fb-view3d .nogl")), "its own 3D view is up (or says why not)");
  ok(await ev(() => FlatbedApp.files(true).length > 0 && FlatbedApp.files(true).every(f => f.name.startsWith(FlatbedApp.tag() + "_"))), "every file name starts with its set ID");

  { // v0.47.0: Bed size
    const st = () => ev(() => { const s = document.getElementById("fb-f-bedSize"), h = s.closest(".customRow").querySelector(".hint"), d = FBG.state.recipe.deck; return { v: s.value, n: s.options.length, hint: h.hidden ? "" : h.textContent, len: d.len, w: d.w, tag: FlatbedApp.tag() }; });
    const a = await st(); await page.selectOption("#fb-f-bedSize", "ft7"); await settle(); const b = await st();
    ok(a.v === "auto" && a.hint === "" && b.v === "ft7" && b.len === 213 && b.w === 213 && /Full scale 7 × 7 ft.*Departure angle \d+°/.test(b.hint), `Bed size: 7 ft sets 213 × 213 and says "${b.hint}"`);
    await ev(() => FBG.set("deck.len", 220)); await settle(); const c = await st(); ok(c.v === "custom" && c.hint === "", "a typed length reads Custom");
    await page.selectOption("#fb-f-bedSize", "ft7"); await settle(); await page.selectOption("#fb-f-bedSize", "auto"); await settle(); const d = await st(); ok(d.v === "auto" && d.n === a.n && d.tag === a.tag, "Auto goes back to the fresh design and its tag");
  }

  console.log("3. The same parts as the standalone v0.6.9");
  const fbFix = [];
  for (const f of fs.readdirSync(FBFIX)) {
    const t = fs.readFileSync(path.join(FBFIX, f), "utf8").trim();
    if (/\.link\.txt$/.test(f)) fbFix.push([f, { link: t }]);
    else if (/\.recipe\.json$/.test(f) && !/body-fitter|skirt-taper-313/.test(f)) fbFix.push([f, { recipe: JSON.parse(t) }]);
  }
  // v0.36.1 (Flatbed_Body_Defaults_and_Standoff_Spec.md): four body styles start from new values; the standalone's page gets them
  // too, so today's defaults are still compared with it (tests/flatbed/styledefaults.mjs checks the values themselves)
  const STYLE_NOW = { service: { "deck.rearOH": 75, "ladder.on": false }, skirted: { "deck.rearOH": 75, "clr.flatHeight": "notch" }, dump: { "deck.rearOH": 75, "dump.shield": false, "boxes": [] }, stake: { "deck.rearOH": 75 }, open: { "clr.flatHeight": "notch" } }; // v0.47.0: open
  const STYLE_OLD = { stake: { "stakeBody.sides": "sections" } }; // v0.37.0: one-piece sides are not in the standalone (flatbed:stakeside tests them)
  const FP = async (pg, spec0) => pg.evaluate(async spec => {
    const Kn = self.__FBM["kernel.js"], A = self.__FBM["assemble.js"], E = self.__FBM["export.js"];
    let rec = spec.link ? Kn.decodeRecipe(spec.link.replace(/^.*cfg=/, "")) : spec.recipe ? spec.recipe : Kn.defaultRecipe();
    if (!spec.link && !spec.recipe) rec.mnt.style = "saddle"; // v0.56.0: the standalone's mount; today's between-rail tabs are in tests/flatbed/railtabs.mjs
    rec = Kn.normalizeRecipe(rec);
    if (spec.style) rec = Kn.applyStyle(rec, spec.style).recipe;
    if (spec.build) { Kn.applyChassis(rec, "fp71l", { build: true }); rec = Kn.normalizeRecipe(rec); }
    if ("through" in rec.tab) rec.tab.through = false; // v0.56.0: nor does its bumper let the rails by
    for (const k of ["dump", "stakeBody"]) if (rec[k] && "hinge" in rec[k]) rec[k].hinge = "pin"; // v0.61.0: its doors hang on filament (the screws: tests/flatbed/dumpdoor.mjs)
    if (spec.set) for (const [k, v] of Object.entries(spec.set)) { const ks = k.split("."); let o = rec; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]]; o[ks[ks.length - 1]] = v; }
    rec = Kn.normalizeRecipe(rec);
    // v0.47.0: the side rail stops behind the rack's bolt tabs (flatbed:styledefaults checks it), so those designs compare with a hidden-bolt rack
    if (rec.body.style !== "stake" && Kn.derive(rec).edge.lip && ["bolts", "both"].includes(rec.rack.attach)) rec.rack.attach = "hidden";
    // v0.45.0: the tab never cuts a part for the bed, so the standalone builds on a bed that never needs it (its set ID is the design's own)
    const m = A.buildModel(spec.wholeParts ? { ...rec, print: { ...rec.print, printer: "custom", bedX: 2000, bedY: 2000, bedZ: 2000, split: "off" } } : rec), id = E.setId(rec), out = [];
    const hex = async b => [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].slice(0, 8).map(x => x.toString(16).padStart(2, "0")).join("");
    for (const it of E.printItems(m)) { out.push(E.partFileName(id, it.part, m) + " " + await hex(E.stlBinary(it.mesh, it.part.label).slice(80))); if (it.welds) out.push("welds " + await hex(E.stlBinary(it.welds, "w").slice(80))); }
    return { id, out, rec };
  }, pg === stand ? { ...spec0, wholeParts: true, set: { ...STYLE_NOW[spec0.style], ...spec0.set } } : STYLE_OLD[spec0.style] ? { ...spec0, set: { ...STYLE_OLD[spec0.style], ...spec0.set } } : spec0);
  const stand = await ctx.newPage(); stand.on("pageerror", e => errors.push("standalone pageerror: " + e.message));
  await stand.goto(STAND, { waitUntil: "load" }); await stand.waitForFunction(() => self.__FBM && self.__FBM["export.js"] && window.FBG, null, { timeout: 60000 });
  let seed = 4242; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const pick = a => a[Math.floor(rnd() * a.length)];
  const specs = [["the default recipe", {}]].concat(["service", "skirted", "open", "dump", "stake"].map(s => [`the ${s} body style`, { style: s }]),
    [["the long tab-frame build", { build: true }]], fbFix.map(([f, s]) => [f, s]));
  for (let i = 0; i < 8; i++) specs.push([`random recipe ${i + 1}`, { style: pick(["flatbed", "service", "skirted", "open", "dump", "stake"]), set: {
    "veh.wb": 290 + Math.round(rnd() * 40), "deck.surface": pick(["diamond", "planks", "smooth"]), "rack.style": pick(["slats", "mesh", "ladder", "solid"]), "cage.on": rnd() < 0.3,
    "weld.on": rnd() < 0.25, "print.material": pick(["PLA", "ASA", "PETG"]), "print.printer": pick(["P2S", "S1"]), "rear.bumper": pick(["step", "tube", "none"]) } }]);
  // v0.20.0 (Service_Body_Enclosed_Tailgate_Ladder_Spec.md §5.1): the ladder rack's rear crossbar moved between the rails, so the
  // ladder rack's files (and their welds) differ from the standalone's and its separate rear-bar file is gone; every other file
  // is the standalone's. (tests/flatbed/svcgate.mjs checks the new rack.) v0.48.0: the stake body's thicker rear gates differ too (flatbed:stakeside). v0.49.0: and the dump body's rear doors (flatbed:dumpdoor).
  const noLadder = out => { const k = []; let skip = false; for (const e of out) { if (/^welds /.test(e)) { if (!skip) k.push(e); continue; } const rack = /_headache_|_plate_bracket_/.test(e); skip = rack || /_ladder(_bar)?_|_stake_[LR]\d?_|_rear_post_|_gate_[LR]_|_door_[LR]_/.test(e); if (!skip) k.push(e); else if (rack) k.push(e.split(" ")[0]); } return k; };
  // v0.36.0 (Headache_Rack_Prints_Flat_Spec.md §5): the separate headache rack's bars moved to its front face, and the plate bracket prints on its glue flange, so only those files' names are compared (tests/flatbed/rackflat.mjs checks the new rack)
  // v0.24.0 (Remove_Colour_and_Material_Options_Spec.md §7): the tab's file names end without the standalone's material token,
  // and a recipe saved with a material that shrinks (ASA, PETG…) carries that shrink as a number now, so only its set ID changes
  const MAT_TOK = /_(PLA|PETG|ASA|ABS|PC|PA6-CF|TPU95A)\.stl /;
  const noMat = (out, from, to) => out.map(e => e.replace(MAT_TOK, ".stl ").split(from).join(to));
  const keepsId = rec => !rec.print || !rec.print.material || rec.print.material === "PLA" || rec.print.material === "TPU 95A";
  // v0.54.0: the deck corners stay square above a skirt, and the rear skirt's glue tab stops short of the side skirts, so just these files
  // of just these designs are compared by name (flatbed:skirtgaps and flatbed:skirtfit check them). skirt-taper-313 has settings the standalone never had.
  // v0.58.0: closed rail slots in the deck's rear wall where a whole tube bumper blocks the rails: the last four (flatbed:frameclear checks them).
  const V54 = { "the open body style": /_deck_/, "cage-notch-tower.link.txt": /_deck_/, "random recipe 3": /_deck_/, "random recipe 4": /_deck_/, "random recipe 5": /_skirt_rear_/,
    "the long tab-frame build": /_deck_/, "cage-brace-313.link.txt": /_deck_/, "shock-lip-313.recipe.json": /_deck_/, "tabframe-long-default.link.txt": /_deck_/ };
  const nameOnly = (out, re) => re ? out.map(e => re.test(e) ? e.split(" ")[0] : e) : out;
  let same = 0, ladders = 0;
  for (const [nm, spec] of specs) {
    const a = await FP(stand, spec), b = await FP(page, spec);
    const eq = (keepsId(a.rec) ? a.id === b.id : true) && JSON.stringify(nameOnly(noLadder(noMat(a.out, a.id, b.id)), V54[nm])) === JSON.stringify(nameOnly(noLadder(b.out), V54[nm]));
    if (eq) same++; else ok(false, `${nm}: tab ${b.id} (${b.out.length} files) vs standalone ${a.id} (${a.out.length} files)`);
    if (a.rec.ladder && a.rec.ladder.on) { ladders++; ok(b.out.some(e => /_ladder_/.test(e)) && !b.out.some(e => /_ladder_bar_/.test(e)), `${nm}: a ladder rack, with its rear crossbar built in (no separate bar file)`); }
  }
  ok(same === specs.length, `${same} / ${specs.length} designs: the same set ID, file names and STL bytes as the frozen standalone (the headache rack's, the plate bracket's, the ladder rack's v0.54.0's skirt corners and v0.58.0's rail slots apart, in ${ladders})`);
  { // the tab's own export path (files()), on the owner's work-flatbed-313 link
    const spec = fbFix.find(([f]) => /work-flatbed-313\.link/.test(f))[1], a = await FP(stand, spec);
    await ev(r => FlatbedApp.applyState(r), a.rec); await settle();
    const b = await ev(async () => { const hex = async b => [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].slice(0, 8).map(x => x.toString(16).padStart(2, "0")).join("");
      const out = []; for (const f of FlatbedApp.files(false)) if (f.kind === "stl") out.push(/_welds\.stl$/.test(f.name) ? "welds " + await hex(f.data.slice(80)) : f.name + " " + await hex(f.data.slice(80))); return out; });
    ok(JSON.stringify(noLadder(noMat(a.out, a.id, a.id))) === JSON.stringify(noLadder(b)), `the tab's files() for work-flatbed-313: the standalone's names (less the material) and bytes (${b.length} files)`);
  }

  console.log("4. Basic / Advanced, sliders and the \"?\"");
  await open(DIST); await setTab("flatbed");
  await mode("basic");
  const vis = id => ev(id => { const e = document.getElementById(id); return !!e && !!e.offsetParent; }, id);
  await ev(() => document.querySelectorAll("#fb-pbody fieldset").forEach(f => f.classList.remove("collapsed")));
  ok(await vis("fb-f-veh-wb") && !(await vis("fb-f-veh-track")) && !(await vis("fb-f-deck-plateT")), "Basic: the wheelbase shows; the track and the plate thickness don't");
  ok(!(await vis("fb-fs-welds")) || await vis("fb-f-weld-on"), "Basic: a section with no Basic row is hidden, or shows its Basic row");
  ok(!(await vis("fb-fs-print")), "Basic: Printer is Advanced (D5)");
  await mode("advanced"); await ev(() => document.querySelectorAll("#fb-pbody fieldset").forEach(f => f.classList.remove("collapsed"))); await page.waitForTimeout(300);
  ok(await vis("fb-f-veh-track") && await vis("fb-f-deck-plateT") && await vis("fb-f-print-shrink") && !(await ev(() => !!document.getElementById("fb-f-print-material"))), "Advanced: every row shows (track, plate thickness, shrink); no material row (v0.24.0)");
  ok(!(await vis("fb-f-print-nozzle")) && !(await vis("fb-f-print-infill")), "the nozzle and infill rows stay hidden (the v0.7.0 rule), kept in effect");
  const rows = await ev(() => { const out = { n: 0, noPair: [], noTip: [] };
    document.querySelectorAll("#fb-pbody .row").forEach(r => { if (!r.offsetParent || r.closest("table")) return;
      const inp = r.querySelector('input[type="number"][id]:not(.nrBox)'); const ctl = r.querySelector("input[id],select[id]");
      if (inp) { out.n++; if (!inp.dataset.paired) out.noPair.push(inp.id); }
      if (ctl && !r.querySelector(".qtip")) out.noTip.push(ctl.id); });
    return out; });
  ok(rows.n > 40 && rows.noPair.length === 0, `every number row has a slider or a stepper (${rows.n}; ${rows.noPair.slice(0, 5).join(", ")})`);
  ok(rows.noTip.length === 0, `every row has a "?" (${rows.noTip.slice(0, 5).join(", ")})`);
  const tipless = await ev(() => [...document.querySelectorAll("#fb-pbody .qtip[data-auto]")].filter(b => b.offsetParent).map(b => b.dataset.ctl).filter(id => !TIPS_UI[id]));
  ok(tipless.length === 0, `every added "?" has its text in tips.js (${tipless.slice(0, 5).join(", ")})`);

  console.log("5. Undo");
  const r0 = await recipe();
  await ev(() => document.getElementById("fb-reset").click()); await settle();
  ok(JSON.stringify(await recipe()) === JSON.stringify(r0) || /Reset/.test(await ioMsg()), "Reset says so in the message line");
  await ev(() => FlatbedApp._test.set("veh.wb", 300)); await settle();
  ok((await recipe()).veh.wb === 300, "an edit takes (wheelbase 300)");
  await ev(() => document.getElementById("fb-reset").click()); await settle();
  ok((await recipe()).veh.wb === 313 && /Undo/.test(await ioMsg()), "Reset: back to the default (313) and an Undo is offered");
  await undo(); ok((await recipe()).veh.wb === 300, "Undo restores the edited design");
  await ev(() => { const s = document.getElementById("fb-f-veh-preset"); s.value = "290"; s.dispatchEvent(new Event("change", { bubbles: true })); }); await settle();
  ok((await recipe()).veh.wb === 290 && /Chassis preset/.test(await ioMsg()), "a chassis preset applies (290) and offers Undo");
  await undo(); ok((await recipe()).veh.wb === 300, "Undo takes the preset back");
  await ev(() => { const c = [...document.querySelectorAll("#fb-pbody .styleCard")].find(b => /Service/.test(b.textContent)); c.click(); }); await settle();
  ok((await recipe()).body.style === "service" && /Service body/.test(await ioMsg()) && /Rear overhang 40 → 75 mm\./.test(await ioMsg()), "a body style applies, says the overhang moved and offers Undo");
  await undo(); ok((await recipe()).body.style === "flatbed", "Undo takes the body style back");

  console.log("6. Files, design files and links");
  await open(DIST); await setTab("flatbed");
  const tag = await ev(() => FlatbedApp.tag());
  const zip = await download(() => ev(() => document.getElementById("fb-dl").click()));
  const zipNames = (() => { const b = zip.bytes, out = []; for (let i = 0; i + 30 < b.length; i++) if (b.readUInt32LE(i) === 0x04034b50) { const n = b.readUInt16LE(i + 26), e = b.readUInt16LE(i + 28); out.push(b.slice(i + 30, i + 30 + n).toString("utf8")); i += 29 + n + e; } return out; })();
  ok(zip.name === `${tag}_flatbed.zip`, "the tab ZIP is named by its set ID: " + zip.name);
  ok(zipNames.includes("BOM.txt") && zipNames.includes("flatbed.json") && zipNames.some(n => /\.recipe\.json$/.test(n)) && zipNames.includes(`${tag}_measurements.pdf`) && zipNames.filter(n => /\.stl$/.test(n)).length >= 3, "it holds the STLs, BOM.txt, the PDF, the recipe and flatbed.json: " + zipNames.length + " files");
  const tm = await download(() => ev(() => FlatbedApp.exportFile("3mf")));
  ok(/\.3mf$/.test(tm.name) && tm.bytes.length > 10000, "the 3MF: " + tm.name);
  const back = await ev(async b => (await FlatbedApp.recipeFrom3mf(new Uint8Array(b))).name, [...tm.bytes]);
  ok(back === (await recipe()).name, "the 3MF carries the recipe (it loads back)");
  const svg = await download(() => ev(() => FlatbedApp.exportFile("svg")));
  ok(svg.name === `${tag}_drawing.svg` && /<svg/.test(svg.bytes.toString("utf8")), "the drawing (SVG)");
  // Export JSON → change → Import JSON
  const jf = await download(() => ev(() => Shell.exportJson("flatbed")));
  ok(jf.name === `${tag}_flatbed.json` && JSON.parse(jf.bytes.toString("utf8")).kind === "flatbed", "Export JSON: " + jf.name);
  await ev(() => FlatbedApp._test.set("deck.plateT", 4.5)); await settle();
  await page.setInputFiles("#as-jsonFile", { name: jf.name, mimeType: "application/json", buffer: jf.bytes }); await settle();
  ok((await recipe()).deck.plateT !== 4.5 && await ev(() => FlatbedApp.tag()) === tag, "Import JSON loads it back (the set ID again)");
  // a flatbed .3mf through the shell's importer (as a drop or Import JSON…)
  await ev(() => FlatbedApp._test.set("deck.plateT", 4.5)); await settle();
  await page.setInputFiles("#as-jsonFile", { name: tm.name, mimeType: "model/3mf", buffer: tm.bytes }); await settle();
  ok((await recipe()).deck.plateT !== 4.5 && await ev(() => Shell._test.getTab()) === "flatbed", "a flatbed .3mf loads with Import JSON… on the Flatbed tab");
  // a standalone #cfg= link opens on the tab
  const link = fs.readFileSync(path.join(FBFIX, "work-flatbed-313.link.txt"), "utf8").trim();
  await open(DIST + "#cfg=" + link.replace(/^.*cfg=/, ""));
  ok(await ev(() => Shell._test.getTab()) === "flatbed" && (await recipe()).name === "work-flatbed-313" && (await recipe()).body.style === "skirted", "a standalone flatbed link opens on the Flatbed tab, with its design");
  const id2 = await ev(() => FlatbedApp.tag());
  // Identify every name
  const names = await ev(() => FlatbedApp.files(true).map(f => f.name).concat([FlatbedApp.tag() + "_flatbed.zip", FlatbedApp.tag() + "_drawing.svg"]));
  const parsed = await ev(n => n.map(x => { const r = parseExportName(x); return r.ok && r.kind === "flatbed" && describeTokens(r).some(([k, v]) => k === "Flatbed set ID"); }), names);
  ok(parsed.every(Boolean), `Identify reads every flatbed name (${names.length}, e.g. ${names[0]})`);
  // the set link keeps the flatbed
  await ev(() => Shell._test.saveNow()); const h = await ev(() => location.hash);
  await open(DIST + h); ok(await ev(() => FlatbedApp.tag()) === id2, "the set's own link (" + h.slice(0, 4) + "…) keeps the flatbed");

  console.log("7. Bridges");
  await open(DIST); await setTab("flatbed");
  await ev(() => { const s = document.getElementById("sk-widY"); s.value = "80"; s.dispatchEvent(new Event("input", { bubbles: true })); s.dispatchEvent(new Event("change", { bubbles: true })); }); await settle();
  await setTab("flatbed");
  await ev(() => document.getElementById("fb-useRails").click()); await settle();
  ok((await recipe()).rail.inside === 80 && /Rails from the Skid tab/.test(await ioMsg()), "Use the Skid tab's rails: 80 mm inside, with Undo");
  await undo(); ok((await recipe()).rail.inside === 78, "Undo puts the rails back");
  await ev(() => document.getElementById("fb-useWb").click()); await settle();
  ok((await recipe()).veh.wb === 322, "Use the Front bumper tab's wheelbase: 322");
  await ev(() => document.getElementById("fb-useTire").click()); await settle();
  ok(Math.abs((await recipe()).veh.tireDia - 120.7) < 1e-9, "Use the Rear bumper tab's tire Ø: 120.7");
  await ev(() => document.getElementById("fb-useSliders").click()); await settle();
  ok(/from the Skid and Sliders tabs/.test(await ioMsg()), "Use the Sliders tab: " + (await ioMsg()).slice(0, 80));
  // a #z= link pasted in the slider-link box
  await open(DIST + "#cfg=" + fs.readFileSync(path.join(FIX, "S7ea3f9-v0.1.0.cfg"), "utf8").trim().replace(/^#?cfg=/, "")); await ev(() => Shell._test.saveNow());
  const zlink = await ev(() => location.href);
  ok(/#z=/.test(zlink), "the app's own link is a #z= link");
  await setTab("flatbed");
  await mode("advanced");
  await ev(z => { const i = [...document.querySelectorAll("#fb-pbody input.listIn.wide")].find(x => /slider and skid/.test(x.placeholder)); i.value = z; const b = i.parentElement.querySelector("button"); b.click(); }, zlink);
  await page.waitForTimeout(400); await settle();
  ok(/from the link/.test(await ioMsg()), "a pasted #z= link is read (F1): " + (await ioMsg()).slice(0, 80));
  // D10: the standalone's last design in this browser
  // v0.43.1: the browser sometimes drops an item written just before a file:// page is left, so write it until the next page has it
  for (let i = 0, kept = false; i < 6 && !kept; i++) {
    await open(DIST); await ev(() => { try { localStorage.setItem("fbg:recipe:v1", JSON.stringify({ app: "HamSammy Flatbed Generator", version: 1, name: "my-old-bed" })); } catch (_) {} });
    await open(DIST); kept = await ev(() => !!localStorage.getItem("fbg:recipe:v1"));
  }
  await setTab("flatbed");
  const d10 = await ev(() => !!document.getElementById("fb-openLast"));
  if (d10) { await ev(() => document.getElementById("fb-openLast").click()); await settle(); ok((await recipe()).name === "my-old-bed", "Open your last flatbed from the standalone loads it (D10)"); }
  else ok(false, "D10: the button shows when the standalone's last design is in this browser");
  await ev(() => { try { localStorage.removeItem("fbg:recipe:v1"); } catch (_) {} });

  console.log("8. The set: the ZIP, the BOM, the two-rear-bumpers note");
  await open(DIST); await setTab("flatbed");
  await ev(() => { const z = document.getElementById("fb-inZip"); z.checked = true; z.dispatchEvent(new Event("change", { bubbles: true })); }); await settle();
  const sf = await ev(() => Shell._test.setFiles().filter(f => f.part === "flatbed").map(f => f.name));
  const ft = await ev(() => FlatbedApp.tag());
  ok(sf.length >= 4 && sf.some(n => /_measurements\.pdf$/.test(n)) && sf.every(n => n.startsWith(ft + "_")), `the set's files carry the flatbed's STLs and its PDF (${sf.length})`);
  const bom = await ev(() => { const fs = Shell._test.setFiles(); return Shell._test.bomText(fs, Shell._test.assemblyData()); });
  ok(/FLATBED \(not part of the set tag\)/.test(bom) && /Flatbed FB[0-9a-z]{6}/.test(bom), "the set BOM has a FLATBED section");
  ok(await ev(() => Shell._test.tag()) === tag0, "the set tag doesn't change");
  await ev(() => { const z = document.getElementById("as-part-rearBumper") || document.getElementById("as-partRearBumper"); z.checked = true; z.dispatchEvent(new Event("change", { bubbles: true })); }); await settle();
  ok(await ev(() => !document.getElementById("as-twoRear").hidden), "with the Rear bumper in the set too, Assembly says to print one rear bumper (D8)");
  await ev(() => FlatbedApp._test.set("rear.bumper", "none")); await settle();
  ok(await ev(() => document.getElementById("as-twoRear").hidden), "…and not once the flatbed's rear bumper is None");

  console.log("9. v0.20.0: the tailgate height and the ladder rack's rear crossbar");
  { await open(DIST); await setTab("flatbed");
    await ev(() => { const c = [...document.querySelectorAll("#fb-pbody .styleCard")].find(b => /Service/.test(b.textContent)); c.click(); }); await settle();
    let r1 = await recipe(); ok(r1.body.style === "service" && r1.svc.gateH === null && !r1.ladder.on && r1.deck.rearOH === 75, "the service body opens with Auto tailgate height, no ladder rack and a 75 mm overhang (v0.36.1)");
    await ev(() => FlatbedApp._test.set("ladder.on", true)); await settle(); r1 = await recipe();
    ok(r1.ladder.rearBar === "fixed", "its ladder rack, once on, has the fixed rear crossbar");
    const vis = id => ev(id => { const e = document.getElementById(id); return !!e && !!e.offsetParent; }, id);
    await mode("basic"); await ev(() => document.querySelectorAll("#fb-pbody fieldset").forEach(f => f.classList.remove("collapsed"))); await page.waitForTimeout(250);
    ok(await vis("fb-f-svc-gateH") && !(await vis("fb-f-svc-gateT")) && !(await vis("fb-f-ladder-rearBar")), "Basic: the tailgate height shows; its thickness and the rear crossbar are Advanced");
    await mode("advanced"); await ev(() => document.querySelectorAll("#fb-pbody fieldset").forEach(f => f.classList.remove("collapsed"))); await page.waitForTimeout(250);
    ok(await vis("fb-f-svc-gateT") && await vis("fb-f-ladder-rearBar"), "Advanced: the thickness and the rear crossbar show");
    const gate = () => ev(() => FlatbedApp._test.state.ctx.svc.gate);
    const tool = t => ev(t => { const b = [...document.querySelectorAll('#fb-pbody .row[data-k="svc.gateH"] button.mini')].find(x => x.textContent === t); b.click(); }, t);
    const g0 = await gate();
    ok(/mm above the floor/.test(await ev(() => [...document.querySelectorAll("#fb-pbody .row")].find(r => /^Tailgate\b/.test(r.querySelector("label") ? r.querySelector("label").textContent : "") && r.querySelector(".val")).querySelector(".val").textContent)), "a readout gives the tailgate's height above the floor");
    await tool("Flush"); await settle();
    ok(Math.abs((await recipe()).svc.gateH - +(g0.room - 0.5).toFixed(1)) < 1e-9 && /flush/i.test(await ioMsg()) && /Undo/.test(await ioMsg()), "Flush: level with the compartment tops, with Undo");
    const flushTop = await ev(() => { const m = FlatbedApp._test.state.model, p = m && m.parts.find(q => q.name === "tailgate"); return p ? p.props.bbox.mx[2] - m.ctx.deck.topZ : null; });
    ok(flushTop != null && Math.abs(flushTop - (await recipe()).svc.gateH) < 1e-6, `the built tailgate's top is where the row says (${flushTop && flushTop.toFixed(2)})`);
    await undo(); ok((await recipe()).svc.gateH === null, "Undo takes it back to Auto");
    await tool("Half"); await settle(); ok(Math.abs((await recipe()).svc.gateH - +Math.max(g0.min, g0.room / 2).toFixed(1)) < 1e-9, "Half: half the compartment height");
    await tool("11 in"); await settle(); ok((await recipe()).svc.gateH === null, "11 in: back to Auto");
    await ev(() => { const s = document.getElementById("fb-f-ladder-rearBar"); s.value = "removable"; s.dispatchEvent(new Event("change", { bubbles: true })); }); await settle();
    const names = () => ev(() => FlatbedApp.files(false).map(f => f.name));
    ok((await names()).some(n => /_ladder_bar_/.test(n)), "Removable: the rear bar is its own file");
    await ev(() => { const s = document.getElementById("fb-f-ladder-rearBar"); s.value = "fixed"; s.dispatchEvent(new Event("change", { bubbles: true })); }); await settle();
    const nf = await names(); ok(nf.some(n => /_ladder_/.test(n)) && !nf.some(n => /_ladder_bar_/.test(n)), "Fixed: the rear bar is part of the rack (no separate file)");
    ok((await ev(() => FlatbedApp._test.setId(FlatbedApp._test.state.recipe))) === (await ev(r => { const q = JSON.parse(JSON.stringify(r)); delete q.svc.gateH; delete q.svc.gateT; delete q.ladder.rearBar; return FlatbedApp._test.setId(q); }, r1)), "the set ID is the same with or without the new keys at their defaults");
  }

  console.log("9b. v0.58.0: Clear under the deck front, in Basic");
  { await setTab("flatbed"); await mode("basic"); const keep = await recipe();
    const sw = on => ev(async on => { const i = document.querySelector('[data-k="frm.clear.on"] input'); if (i.checked !== on) i.click(); }, on).then(settle), clr = async () => (await recipe()).frm.clear;
    ok(await ev(() => { const r = document.querySelector('[data-k="frm.clear.on"]'); return !!r && !r.classList.contains("adv"); }), "the switch is a Basic setting");
    await sw(true); let c = await clr(); ok(c.on && c.band === "full" && c.frontWall, "switched on from its starting values it clears the full width and the front wall");
    await ev(r => { r.frm.clear.band = "outboard"; r.frm.clear.frontWall = false; FlatbedApp.applyState(r); }, await recipe()); await settle();
    await sw(false); await sw(true); c = await clr(); ok(c.on && c.band === "outboard" && !c.frontWall, "a narrower choice is still there after off and on");
    await ev(r => FlatbedApp.applyState(r), keep); await settle(); }

  console.log("10. Themes, the worker, errors");
  await open(DIST); await setTab("flatbed");
  const bgs = [];
  for (const th of ["dark", "light", "contrast"]) { await ev(t => Theme.apply(t), th); await page.waitForTimeout(400); bgs.push(await ev(() => { const v = FlatbedApp._test.viewer(); return v ? v.bg.map(x => x.toFixed(3)).join(",") : "none"; })); }
  ok(new Set(bgs).size === 3, "the 3D view's background follows the theme: " + bgs.join(" | "));
  const svgs = [];
  for (const th of ["dark", "light"]) { await ev(t => Theme.apply(t), th); svgs.push((await download(() => ev(() => FlatbedApp.exportFile("svg")))).bytes.toString("utf8")); }
  ok(svgs[0] === svgs[1], "the downloaded drawing is the same in every theme");
  // a heavy build runs in the worker: the page answers while it builds
  await ev(() => { FlatbedApp._test.set("rack.style", "bands"); });
  const lat = await ev(() => new Promise(res => { const a = performance.now(); setTimeout(() => res(performance.now() - a), 0); }));
  ok(await ev(() => FlatbedApp.busy()) || lat < 200, `the page answers while the flatbed builds (${lat.toFixed(0)} ms)`);
  await settle(); ok(!(await ev(() => FlatbedApp.busy())), "and the build finishes");
  ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.slice(0, 4).join(" | ") : ""));

  await browser.close();
  console.log("  golden (old page): " + GO.stats()); GO.finish(fails);
  console.log(`\n${passes} passed, ${fails} failed (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
