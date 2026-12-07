#!/usr/bin/env node
/*
 * Browser smoke test for the combined app (dist/rock_slider_skid_designer.html),
 * spec §11 "Browser" + the browser halves of Defaults, Steering, Names and
 * Legacy links. Needs Playwright + Chromium:  node tests/browser/combined-smoke.js [--quick]
 */
"use strict";
const path = require("path"), fs = require("fs");
const quick = process.argv.includes("--quick");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const SKID_ORACLE = "file://" + path.join(ROOT, "oracles", "skid_plate_designer_v0.4.2_frozen-2026-10-04.html");
const SLIDER_ORACLE = "file://" + path.join(ROOT, "oracles", "tapered_rail_slider_designer_frozen-2026-10-04.html");
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
let seed = 777; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

(async () => {
  const { chromium } = require("playwright");
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch(); // the shared browser under tests/run-all.js (T4)
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1400, height: 900 } }); await offline(ctx);
  const errors = [];
  const watch = (page, tag) => {
    page.on("pageerror", e => errors.push(tag + " pageerror: " + e.message));
    page.on("console", m => { if (m.type() !== "error") return; const t = m.text(); if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push(tag + " console.error: " + t); });
  };
  const page = await ctx.newPage(); watch(page, "combined");
  const open = async (url) => { await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 30000 }); await page.waitForTimeout(150); };
  const settle = () => idle(page, 450);
  const fp = `(a => { let h = 0x811c9dc5; const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < u.length; i++) { h ^= u[i]; h = Math.imul(h, 0x01000193) >>> 0; } return a.length + ":" + h.toString(16); })`;

  /* ---------- 1. fresh page ---------- */
  console.log("1. fresh page");
  await open(DIST);
  const fresh = await page.evaluate(() => {
    const lb = SliderApp.last(), ctx = lb.P._sk;
    return { three: typeof THREE !== "undefined" && THREE.REVISION, canvases: document.querySelectorAll("#view > canvas").length /* v0.18.0: the Flatbed stage has its own */,
      mode: document.getElementById("sl-frameMountStyle").value, link: Link.getState(), bodyTopZ: ctx.plc.bodyTopZ, autoZ: ctx.plc.autoZ,
      coverage: window.__coverage, asNote: document.getElementById("as-note").textContent, tag: Shell._test.tag() };
  });
  ok(fresh.three === "128" && fresh.canvases === 1, "one shared Three.js r128 renderer");
  ok(fresh.mode === "skid", "D5: a fresh page with a skid uses Match skid");
  ok(fresh.link.boltDia === 3.4 && fresh.link.cbOn && fresh.link.cbDia === 6 && fresh.link.cbDepth === 2 && fresh.link.margin === 0, "D3/D4 defaults: Ø3.4 + Ø6.0×2.0 counterbore, margin 0");
  // v0.3.5: a fresh page uses Slider height = Auto: flush with the skid's bottom, raised just enough for the tab's
  // screw heads to clear the body. D2 (autoZ, the older rule) is still computed for links saved before v0.3.5.
  ok(fresh.autoZ === 0 && fresh.link.bottomZ === "auto" && fresh.bodyTopZ > 0, "D2 (older links) + v0.3.5 Auto height on a fresh page");
  ok(Array.isArray(fresh.coverage) && fresh.coverage.length === 0, "skid checkCoverage() passes in the combined page: " + JSON.stringify(fresh.coverage));
  ok(/^Standard skid · sliders 230 L\+R matched · 2 bolts per side · M3×40 ×4 · set S[0-9a-f]{6}$/.test(fresh.asNote), "assembly status shows the neutral summary (v0.7.0: no masses): " + fresh.asNote);

  /* ---------- 2. tabs + rail elevation ---------- */
  console.log("2. tabs, rail elevation, 390 px");
  for (const t of ["skid", "slider", "assembly"]) {
    await page.click(`#tabBar button[data-tab="${t}"]`); await settle();
    const vis = await page.evaluate(t => { const p = { skid: "sk", slider: "sl", assembly: "as" }[t]; return !document.getElementById(p + "-app").hidden && !document.getElementById(p + "-dockwrap").hidden && ["sk", "sl", "as"].filter(q => q !== p).every(q => document.getElementById(q + "-app").hidden); }, t);
    ok(vis, `tab ${t}: its panel and dock show, the others hide`);
  }
  const railPix = await page.evaluate(() => {
    const count = id => { const c = document.getElementById(id), g = c.getContext("2d"), d = g.getImageData(0, 0, c.width, c.height).data; let blue = 0, orange = 0; for (let i = 0; i < d.length; i += 4) { if (d[i] < 90 && d[i + 2] > 180 && d[i + 1] > 130) blue++; if (d[i] > 170 && d[i + 1] > 110 && d[i + 1] < 170 && d[i + 2] < 90) orange++; } return { blue, orange }; };
    Shell._test.setTab("slider"); Shell.redrawRail(); const a = count("sl-skidRailView"); Shell._test.setTab("assembly"); const b = count("as-railView"); return { a, b };
  });
  ok(railPix.a.blue > 50 && railPix.a.orange > 50 && railPix.b.blue > 50 && railPix.b.orange > 50, "rail elevation overlays the skid outline (blue) and the slider tab (orange): " + JSON.stringify(railPix));
  await page.setViewportSize({ width: 390, height: 844 });
  for (const t of ["skid", "slider", "assembly"]) {
    await page.evaluate(t => Shell._test.setTab(t), t); await settle();
    const w = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, bw: document.body.scrollWidth }));
    ok(w.sw <= 390 && w.bw <= 390, `no sideways overflow at 390 px on the ${t} tab (${w.sw})`);
  }
  await page.setViewportSize({ width: 1400, height: 900 });

  /* ---------- 3. hash round trip ---------- */
  console.log("3. design link round trip");
  await page.evaluate(() => {
    const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); };
    set("sk-lenX", 58); set("sl-sliderLength", 210); set("sl-skidAtX", 95); set("sl-skidTabCbDepth", 1.6);
    Shell._test.setTab("slider");
  });
  await idle(page, 900);
  const before = await page.evaluate(`({ skid: ${fp}(SkidApp.core.buildMesh(SkidApp.readP()).pos), slider: ${fp}(SliderApp.last().built.pos), state: Shell._test.designState(), href: (Shell.persistSoon(), location.href) })`);
  await idle(page, 700);
  const href = await page.evaluate(() => location.href);
  await open(href);
  const after = await page.evaluate(`({ skid: ${fp}(SkidApp.core.buildMesh(SkidApp.readP()).pos), slider: ${fp}(SliderApp.last().built.pos), state: Shell._test.designState(), tab: Shell._test.getTab() })`);
  ok(JSON.stringify(after.state) === JSON.stringify(before.state), "every value round-trips through the combined #cfg= link");
  ok(after.skid === before.skid && after.slider === before.slider, "the reopened link rebuilds byte-identical meshes");
  ok(after.tab === "slider", "the open tab round-trips");

  /* ---------- 4. Reset = defaults ---------- */
  console.log("4. Reset");
  await open(DIST);
  const freshState = await page.evaluate(() => Shell._test.designState());
  await page.evaluate(() => { const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); }; set("sk-lenX", 61); set("sk-thkZ", 11); set("sl-sliderWidth", 41); set("sl-skidAtX", 80); });
  await idle(page, 500);
  await page.evaluate(() => { Shell._test.setTab("skid"); document.getElementById("sk-resetBtn").click(); Shell._test.setTab("slider"); document.getElementById("sl-reset").click(); });
  await idle(page, 800);
  const resetState = await page.evaluate(() => Shell._test.designState());
  const strip = s => { const c = JSON.parse(JSON.stringify(s)); delete c.slider.vehiclePreset; return c; };
  ok(JSON.stringify(strip(resetState).skid) === JSON.stringify(strip(freshState).skid), "skid Reset = DEFAULTS");
  const dif = Object.keys(freshState.slider).filter(k => JSON.stringify(freshState.slider[k]) !== JSON.stringify(resetState.slider[k]));
  ok(dif.every(k => ["_mounts"].includes(k)), "slider Reset = fresh slider (differs only in: " + dif.join(", ") + ")");
  ok(JSON.stringify(resetState.link) === JSON.stringify(freshState.link), "slider Reset restores the skid placement defaults");

  /* ---------- 5. Steering ---------- */
  console.log("5. Steering (D5)");
  await open(DIST);
  const direct = await page.evaluate(`${fp}(SliderApp.last().built.pos)`);
  for (const mode of ["integrated", "tab"]) {
    await page.evaluate(m => { const el = document.getElementById("sl-frameMountStyle"); el.value = m; el.dispatchEvent(new Event("change", { bubbles: true })); Shell._test.setTab("slider"); }, mode);
    await idle(page, 700);
    const st = await page.evaluate(() => { Shell._test.refreshAssembly(); const A = Shell._test.assemblyData(); return { steer: A.chain.list.some(x => x.steer), note: !document.getElementById("sl-steerNote").hidden, holes: (SliderApp.last().P.frameMountStyle === "integrated" ? SliderApp.last().P.intMountPositions : SliderApp.last().P.tabMountPositions).length }; });
    ok(st.steer && st.note && st.holes === 2, `${mode}: amber note, Switch button, holes matched (${JSON.stringify(st)})`);
    await page.click("#sl-switchSkid"); await idle(page, 700);
    const sw = await page.evaluate(`${fp}(SliderApp.last().built.pos)`);
    ok(sw === direct, `${mode} -> Switch to Match skid gives the same mesh as picking it directly`);
  }

  /* ---------- 6. Names over a config sweep ---------- */
  console.log("6. Names");
  const nCfg = quick ? 40 : 300;
  const sweep = await page.evaluate(n => {
    let seed = 99; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const pick = a => a[Math.floor(rnd() * a.length)];
    const set = (id, v) => { const el = document.getElementById(id); if (!el) return; if (el.type === "checkbox") el.checked = !!v; else el.value = v; };
    const out = { maxStd: 0, longest: "", bad: [], tagsMismatch: 0, collide: 0, unstable: 0, parseFail: 0, n: 0 };
    const seen = new Map();
    for (let i = 0; i < n; i++) {
      set("sk-presetBody", pick(["default", "custom"])); document.getElementById("sk-presetBody").dispatchEvent(new Event("change"));
      set("sk-lenX", (40 + rnd() * 30).toFixed(2)); set("sk-widY", (60 + rnd() * 25).toFixed(2)); set("sk-material", pick(["PETG", "ASA", "PACF"]));
      if (rnd() < .4) { set("sk-rhOn", true); set("sk-rhTable", pick(["-5, -1, 2.8, 6", "-12, 1, 2.8, 5, -Y\n-20, 0, 2.8, 6"])); } else set("sk-rhOn", false);
      if (rnd() < .3) { set("sk-seatMode", "angle"); set("sk-seatAng", (rnd() * 10 - 5).toFixed(1)); } else set("sk-seatMode", "flat");
      if (rnd() < .3) { set("sk-bSame", false); set("sk-bBoltZ", pick([4.5, 6.5])); } else set("sk-bSame", true);
      set("sl-sliderLength", Math.round(150 + rnd() * 100)); set("sl-sliderWidth", pick([34, 38, 42])); set("sl-thicknessPeak", pick([10, 11, 12.5]));
      set("sl-frameMountStyle", pick(["skid", "skid", "tab", "integrated"])); set("sl-lipEnabled", rnd() < .2); set("sl-strapSlotsEnabled", rnd() < .15);
      Link.st.margin = rnd() < .15 ? 1 : 0; Link.st.skidAtX = rnd() < .5 ? null : Math.round(60 + rnd() * 80);
      SkidApp.update(false); SliderApp.update();
      { // exportTokens() must string together to exactly the skid's own exportName()
        const P = SkidApp.readP(), t = SkidApp.exportTokens(P);
        const legacy = `skid_${t.style}_${t.dims.join("x")}_${t.pat}${t.link ? "_" + t.link : ""}${t.flare ? "_" + t.flare : ""}${t.seat ? "_seat" + t.seat : ""}${t.belly ? "_belly" + t.belly : ""}${t.rh ? "_rh" + t.rh : ""}${t.tower ? "_tower" : ""}_${t.material}.stl`;
        if (legacy !== SkidApp.exportName(P)) out.tokenMismatch = (out.tokenMismatch || 0) + 1;
      }
      const files = [Shell._test.skidFile(), Shell._test.sliderFile("L"), Shell._test.sliderFile("R")];
      const again = [Shell._test.skidFile(), Shell._test.sliderFile("L"), Shell._test.sliderFile("R")];
      if (files.join("|") !== again.join("|")) out.unstable++;
      const tags = files.map(f => f.slice(0, 7)); if (!tags.every(t => t === tags[0] && /^S[0-9a-f]{6}$/.test(t))) out.tagsMismatch++;
      const key = JSON.stringify(Shell._test.designState());
      files.forEach(f => {
        if (!/^[A-Za-z0-9.\-_@,+]+$/.test(f)) out.bad.push(f);
        if (f.length > out.maxStd) { out.maxStd = f.length; out.longest = f; }
        const p = parseExportName(f); if (!p.ok) out.parseFail++;
        const prev = seen.get(f); if (prev !== undefined && prev !== key) out.collide++; seen.set(f, key);
      });
      out.n++;
    }
    return out;
  }, nCfg);
  console.log(`  ${sweep.n} configs: longest Standard ${sweep.maxStd} (${sweep.longest})`);
  ok(sweep.maxStd <= 130, "Standard names stay ≤ 130 characters across the sweep");
  ok(sweep.bad.length === 0, "names use only the allowed characters " + sweep.bad.slice(0, 2).join(" "));
  ok(sweep.tagsMismatch === 0, "all files of one set share the set tag");
  ok(sweep.unstable === 0, "the same design always gets the same names and tag");
  ok(sweep.collide === 0, "two different designs never share a file name");
  ok(sweep.parseFail === 0, "every exported name parses back");
  ok(!sweep.tokenMismatch, "the skid's existing name is intact inside the new one (exportTokens == exportName)");

  /* ---------- 7. Export set: ZIP, BOM, STL header ---------- */
  console.log("7. Export set");
  await open(DIST);
  await page.evaluate(() => Shell._test.setTab("assembly"));
  const dl = page.waitForEvent("download"); await page.click("#as-exSet"); const d = await dl;
  const zbuf = await require("./helpers.js").dlBytes(d), zname = d.suggestedFilename();
  ok(/^rock_slider_skid_set_S[0-9a-f]{6}_skid52\.5x78x9\.65_slider230x38_M3x40\.zip$/.test(zname), "set ZIP name: " + zname);
  const entries = []; { let o = zbuf.readUInt32LE(zbuf.length - 6); const n = zbuf.readUInt16LE(zbuf.length - 12);
    for (let i = 0; i < n; i++) { const nl = zbuf.readUInt16LE(o + 28), lo = zbuf.readUInt32LE(o + 42), size = zbuf.readUInt32LE(o + 24); const name = zbuf.slice(o + 46, o + 46 + nl).toString(); const dataAt = lo + 30 + zbuf.readUInt16LE(lo + 26); entries.push({ name, data: zbuf.slice(dataAt, dataAt + size) }); o += 46 + nl; } }
  const tagZ = zname.match(/S[0-9a-f]{6}/)[0];
  // v0.3.6: + design.json (the set's own design file)
  ok(entries.length === 5 && entries.some(e => e.name === "design.json") && entries.filter(e => /\.stl$/.test(e.name)).every(e => e.name.startsWith(tagZ + "_")), "ZIP holds skid + slider L + slider R + BOM.txt + design.json, all tagged " + tagZ);
  const bom = (entries.find(e => e.name === "BOM.txt") || { data: Buffer.from("") }).data.toString();
  const groups = await page.evaluate(() => Shell._test.assemblyData().groups.map(g => `${g.n} × ${g.size} × ${g.stock} ${g.head}`));
  ok(groups.length && groups.every(g => bom.includes(g)), "BOM.txt lists the same screws as the Assembly screw table: " + groups.join("; "));
  const appVer = await page.evaluate(() => APP_VERSION);
  ok(/DESIGN LINK[\s\S]*#cfg=/.test(bom) && bom.includes("v" + appVer), "BOM.txt carries the app version and the full design link");
  const stl = entries.find(e => /_skid_/.test(e.name));
  const head = stl.data.slice(0, 80).toString().trim(), shortName = await page.evaluate(n => skidName(parseExportName(n).tokens, "short"), stl.name);
  ok(head.startsWith(shortName) && head.includes("v" + appVer), "STL header holds the Short name and APP_VERSION: " + head);
  ok(stl.data.length === 84 + stl.data.readUInt32LE(80) * 50, "skid STL is a complete binary STL");
  // identify box
  await page.fill("#as-idName", stl.name); await page.waitForTimeout(100);
  const idTxt = await page.evaluate(() => document.getElementById("as-idOut").textContent);
  ok(/Rail-bolt spacing along the rail \(Δx\)/.test(idTxt) && /matches the design open now/.test(idTxt), "Identify a file reads the sizes back and recognises the open set");

  /* ---------- 8. Legacy links: byte-identical to the frozen apps ---------- */
  console.log("8. Legacy links");
  const oracle = await ctx.newPage(); watch(oracle, "oracle");
  const nLeg = quick ? 8 : 50;
  const G8 = require("../golden.js").golden("browser-legacy-links", { salt: [SKID_ORACLE.replace(/^file:\/\//, ""), SLIDER_ORACLE.replace(/^file:\/\//, "")] });
  const skidIds = await G8.oracleAsync("skid-ids", async () => { await oracle.goto(SKID_ORACLE, { waitUntil: "load" }); await oracle.waitForTimeout(400); return oracle.evaluate(() => PERSIST_IDS.map(id => { const el = document.getElementById(id); return { id, type: el.type, tag: el.tagName, min: el.min, max: el.max, step: el.step, opts: el.tagName === "SELECT" ? [...el.options].map(o => o.value) : null }; })); });
  let legSkid = 0, legSkidBad = 0;
  for (let i = 0; i < nLeg; i++) {
    const vals = {};
    skidIds.forEach(f => {
      if (rnd() > 0.25 || ["presetBody", "patId", "patCustom", "rhTable", "matchTable", "towOn"].includes(f.id)) return;
      if (f.type === "checkbox") vals[f.id] = rnd() < .5;
      else if (f.opts) vals[f.id] = f.opts[Math.floor(rnd() * f.opts.length)];
      else if (f.type === "number" || f.type === "range") { const lo = +f.min || 0, hi = f.max !== "" ? +f.max : lo + 10; const v = lo + (hi - lo) * (0.3 + 0.4 * rnd()); vals[f.id] = +v.toFixed(2); }
    });
    const o = await G8.oracleAsync({ skid: vals }, async () => { await oracle.goto(SKID_ORACLE, { waitUntil: "load" }); await oracle.waitForTimeout(250); // the frozen app's side, stored once (T2)
      return oracle.evaluate(`(vals => { setValues(vals); update(false); return { cfg: serializeConfig(), mesh: ${fp}(buildMesh(readP()).pos) }; })(${JSON.stringify(vals)})`); });
    await open(DIST + "#" + o.cfg);
    const c = await page.evaluate(`${fp}(SkidApp.core.buildMesh(SkidApp.readP()).pos)`);
    legSkid++; if (c !== o.mesh) { legSkidBad++; if (process.env.DEBUG_LEG) { const st = await page.evaluate(() => SkidApp.getState()), lo = JSON.parse(Buffer.from(o.cfg.slice(4), "base64").toString());
      console.log("  DEBUG skid differs:", Object.keys(lo).filter(k => k[0] !== "_" && String(lo[k]) !== String(st[k])).map(k => `${k}: link ${lo[k]} page ${st[k]}`).join("; "), "| url", (await page.evaluate(() => location.hash)).slice(0, 30)); } }
  }
  ok(legSkid === nLeg && legSkidBad === 0, `${nLeg} old skid links import to byte-identical meshes (${legSkidBad} differ)`);
  const slIds = await G8.oracleAsync("slider-ids", async () => { await oracle.goto(SLIDER_ORACLE, { waitUntil: "load" }); await oracle.waitForTimeout(500); return oracle.evaluate(() => FIELD_IDS.map(id => { const el = document.getElementById(id); return { id, type: el.type, tag: el.tagName, min: el.min, max: el.max, opts: el.tagName === "SELECT" ? [...el.options].map(o => o.value).filter(Boolean) : null }; })); });
  let legSl = 0, legSlBad = 0;
  for (let i = 0; i < nLeg; i++) {
    const vals = {};
    slIds.forEach(f => {
      if (rnd() > 0.2 || ["railPattern", "material", "chassisGeoEnabled"].includes(f.id)) return;
      if (f.type === "checkbox") vals[f.id] = rnd() < .5;
      else if (f.opts && f.opts.length) vals[f.id] = f.opts[Math.floor(rnd() * f.opts.length)];
      else if (f.type === "range") { const lo = +f.min, hi = +f.max; vals[f.id] = +(lo + (hi - lo) * (0.3 + 0.4 * rnd())).toFixed(1); }
    });
    const o = await G8.oracleAsync({ slider: vals }, async () => { await oracle.goto(SLIDER_ORACLE, { waitUntil: "load" }); await oracle.waitForTimeout(300);
    return oracle.evaluate(`(vals => { for (const k in vals) { const el = document.getElementById(k); if (el.type === "checkbox") el.checked = vals[k]; else el.value = vals[k]; } update(); return { cfg: "cfg=" + btoa(JSON.stringify(serializeConfig())), mesh: ${fp}(buildSliderMesh(readP()).pos), world: lastSingle ? ${fp}(lastSingle) : null }; })(${JSON.stringify(vals)})`); });
    await open(DIST + "#" + o.cfg);
    const c = await page.evaluate(`({ mesh: ${fp}(SliderApp.core.buildSliderMesh(SliderApp.readP()).pos), world: SliderApp.last() ? ${fp}(SliderApp.last().world) : null, mode: document.getElementById("sl-frameMountStyle").value })`);
    legSl++; if (c.mesh !== o.mesh || c.world !== o.world) legSlBad++;
  }
  ok(legSl === nLeg && legSlBad === 0, `${nLeg} old slider links import to byte-identical meshes (${legSlBad} differ)`);
  // the Import link box does the same
  await open(DIST);
  await page.evaluate(() => Shell._test.setTab("assembly"));
  await oracle.goto(SLIDER_ORACLE, { waitUntil: "load" }); await oracle.waitForTimeout(400);
  const oi = await oracle.evaluate(`(() => { document.getElementById("frameMountStyle").value = "integrated"; update(); return { cfg: "#cfg=" + btoa(JSON.stringify(serializeConfig())), world: ${fp}(lastSingle) }; })()`);
  await page.fill("#as-importText", "https://example.invalid/old.html" + oi.cfg); await page.click("#as-importBtn"); await idle(page, 800);
  const ci = await page.evaluate(`({ world: ${fp}(SliderApp.last().world), msg: document.getElementById("as-importMsg").textContent, mode: document.getElementById("sl-frameMountStyle").value })`);
  ok(ci.world === oi.world && ci.mode === "integrated" && /Old slider link/.test(ci.msg), "Import link: an old slider link keeps its frame mount and builds byte-identically");
  console.log("  golden (frozen apps): " + G8.stats());

  /* ---------- 9. v0.2.0: slider orientation + rail-bolt distance, on the reference S7ea3f9 set ---------- */
  console.log("9. Orientation + rail bolts (S7ea3f9)");
  const S7 = fs.readFileSync(path.join(__dirname, "fixtures", "S7ea3f9-v0.1.0.cfg"), "utf8").trim();
  await open(DIST + "#" + S7);
  await page.evaluate(() => Shell._test.setTab("assembly")); await settle();
  const s7 = await page.evaluate(() => {
    const lb = SliderApp.last(), P = lb.P, ctx = P._sk, s = ctx.sm.R;
    const specs = SliderApp.core.integratedBoltSpecs(P, P.sliderWidth).map(b => ({ h: b.hFace, fits: b.fitsWall, z: ctx.plc.toI(b.mx, b.vc)[1] }));
    let bodyAbove = 0, lipAbove = 0, pos = lb.built.pos;
    for (let i = 0; i < pos.length; i += 3) { const z = ctx.plc.toT(s, pos[i], pos[i + 1], pos[i + 2])[2]; if (pos[i + 2] >= 0 && z > ctx.plc.bodyTopZ + 1e-6) bodyAbove++; if (pos[i + 2] < -1 && z > ctx.plc.bodyTopZ) lipAbove++; }
    const sp = Link.railBoltSpacing(P, ctx), cv = document.getElementById("as-railView"), dim = cv.dataset.dim ? JSON.parse(cv.dataset.dim) : null;
    let light = 0; if (dim) { const dpr = cv.width / cv.clientWidth, im = cv.getContext("2d").getImageData(Math.round((dim.x - 14) * dpr), Math.round((dim.y - 6) * dpr), Math.round(28 * dpr), Math.round(12 * dpr)).data; for (let i = 0; i < im.length; i += 4) if (im[i] > 180 && im[i + 1] > 190 && im[i + 2] > 200) light++; }
    return { bodyTopZ: ctx.plc.bodyTopZ, up: ctx.plc.up, specs, bodyAbove, lipAbove, tag: Shell._test.tag(), note: document.getElementById("as-note").textContent,
      tile: document.getElementById("as-tRailBolts").querySelector(".v").textContent, head: sp.L.head && { cc: sp.L.head.cc, dx: sp.L.head.dx, dz: sp.L.head.dz, web: sp.L.head.web }, same: sp.same, fromFront: sp.L.fromFront,
      sliderCc: Link.sliderPairCc(P, ctx, "L", sp.L.head), dim, light };
  });
  console.log(`  flat face z ${s7.bodyTopZ} · bolts at z ${s7.specs.map(b => b.z.toFixed(2)).join(", ")} (h ${s7.specs.map(b => b.h.toFixed(2)).join(", ")}) · tag ${s7.tag} · rail bolts ${s7.tile}`);
  ok(Math.abs(s7.bodyTopZ - 12.25) < 1e-9 && s7.up === -1, "S7ea3f9 (taper top, through-body): flat face auto at 12.25 = hole z 5.75 + bolt height 6.5");
  ok(s7.specs.length === 2 && s7.specs.every(b => Math.abs(b.z - 5.75) < 0.01 && Math.abs(b.h - 6.5) < 0.01 && b.fits), "both through-body bolts land on the rail holes (z 5.75) at h 6.5 and fit the wall");
  ok(s7.bodyAbove === 0 && s7.lipAbove > 0, "the body hangs below the flat face (rock face down) and the lip stands above it");
  ok(s7.tag !== "S7ea3f9", "the corrected set has a new tag (" + s7.tag + ")");
  ok(/saved by v0\.1\.0/.test(s7.note), "opening the v0.1.0 link shows the re-export notice");
  ok(s7.head && Math.abs(s7.head.cc - 22.75) < 1e-9 && Math.abs(s7.head.dx - 22.75) < 1e-9 && Math.abs(s7.head.dz) < 1e-9 && Math.abs(s7.head.web - 19.35) < 1e-9 && s7.same && Math.abs(s7.fromFront - 7) < 1e-9, "rail bolts A–B: 22.75 c-c, 22.75 along, 0 up, 19.35 of rail, A 7.00 from the front");
  ok(Math.abs(s7.sliderCc - 22.75) < 0.01, "slider A–B now matches the rail bolts");
  ok(s7.tile === "22.75mm", "RAIL BOLTS tile reads 22.75 mm");
  ok(s7.dim && s7.dim.cc === 22.75 && s7.light > 3, "the rail elevation draws the 22.75 dimension");
  { // front view for the record
    const vb = await page.$("#view"); const box = await vb.boundingBox();
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx - 47, cy - 32, { steps: 5 }); await page.mouse.move(cx - 94, cy - 65, { steps: 5 }); await page.mouse.up(); await idle(page, 400);
    fs.mkdirSync(path.join(__dirname, "out"), { recursive: true }); await page.screenshot({ path: path.join(__dirname, "out", "S7ea3f9-front-v0.2.0.png") });
  }
  // the BOM's rail lines
  const dl9 = page.waitForEvent("download"); await page.click("#as-exSet"); const d9 = await dl9, z9 = await require("./helpers.js").dlBytes(d9);
  const bom9 = (() => { let o = z9.readUInt32LE(z9.length - 6); const n = z9.readUInt16LE(z9.length - 12); for (let i = 0; i < n; i++) { const nl = z9.readUInt16LE(o + 28), lo = z9.readUInt32LE(o + 42), size = z9.readUInt32LE(o + 24), name = z9.slice(o + 46, o + 46 + nl).toString(), at = lo + 30 + z9.readUInt16LE(lo + 26); if (name === "BOM.txt") return z9.slice(at, at + size).toString(); o += 46 + nl; } return ""; })();
  ok(bom9.includes("Rail bolts, both rails: A–B 22.75 mm centre to centre (22.75 along the rail, +0.00 up) · 19.35 mm of rail between the Ø3.4 drill holes · A 7.00 mm from the front end of the skid"), "BOM.txt has the rail-bolt line");
  ok(bom9.includes("Rail-bolt spacing along the rail (Δx): 22.75 mm"), "BOM.txt relabels the bs token as the Δx along the rail");
  // what v0.1.0 did with the same link: the slider's A–B was off -- the §5.4 check would have fired
  const backup = path.join(ROOT, "backups", "rock_slider_skid_designer_v0.1.0_pre-slider-orientation.html");
  if (fs.existsSync(backup)) {
    await oracle.goto("file://" + backup + "#" + S7, { waitUntil: "load" }); await oracle.waitForFunction(() => window.__shellReady === true, null, { timeout: 30000 }); await oracle.waitForTimeout(300);
    const o9 = await oracle.evaluate(() => { const P = SliderApp.last().P, ctx = P._sk, b = SliderApp.core.integratedBoltSpecs(P, P.sliderWidth).map(s => ctx.plc.toI(s.mx, s.vc)); return { cc: Math.hypot(b[0][0] - b[1][0], b[0][1] - b[1][1]), z: b.map(q => q[1]) }; });
    console.log(`  v0.1.0 on the same link: slider bolts at z ${o9.z.map(z => z.toFixed(2)).join(", ")}, A–B ${o9.cc.toFixed(2)}`);
    ok(Math.abs(o9.cc - 22.75) > 0.05 && o9.z.some(z => Math.abs(z - 5.75) > 1), "v0.1.0 put the S7ea3f9 bolts off the rail holes (the new checks catch exactly this)");
  } else ok(false, "v0.1.0 backup present for the regression check");

  console.log(errors.length ? "\nPage errors:\n  " + errors.slice(0, 10).join("\n  ") : "\nzero page/console errors");
  ok(errors.length === 0, "no page or console errors");
  if (typeof G8 !== "undefined") G8.finish(fails);
  console.log(`\n${passes} passed, ${fails} failed`);
  await browser.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error("FATAL", e); process.exit(2); });
