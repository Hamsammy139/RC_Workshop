#!/usr/bin/env node
/*
 * Browser checks for v0.7.0 (UI_Dimensions_Controls_Themes_Spec.md §11.2): the UI pass. Geometry and tags unchanged against
 * v0.6.1 (backups/…_v0.6.1_pre-ui-pass.html), names without a material, print settings hidden, slider + box on every number,
 * a "?" on every option, dimensions on every tab, the Guide, themes and fonts.
 * Needs Playwright + Chromium:  node tests/browser/ui-dimensions-themes.js
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const OLD = "file://" + path.join(ROOT, "backups", "rock_slider_skid_designer_v0.6.1_pre-ui-pass.html");
const GO = require("../golden.js").golden("old-ui-dimensions-themes", { salt: [OLD.replace(/^file:\/\//, ""), __filename] }); // v0.28.0 (D15): old-page results, stored once (tests/golden.js); salted by the old page and this file
const FX = n => fs.readFileSync(path.join(__dirname, "fixtures", n), "utf8");
const b64 = s => encodeURIComponent(Buffer.from(s, "utf8").toString("base64"));
const OUT = path.join(__dirname, "out"); fs.mkdirSync(OUT, { recursive: true });
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };

(async () => {
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } }); await offline(ctx, { theme: null }); // the page's own default (Night Draft)
  const errors = [];
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { if (m.type() !== "error") return; const t = m.text(); if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 400); };
  const settle = ms => idle(page, ms || 2500);
  const ev = (fn, a) => page.evaluate(fn, a);

  // the fixtures: a link (.cfg holds the #cfg= value) or a design file (its design is a whole set)
  const fixtures = [["fresh", ""]];
  for (const n of ["S7ea3f9-v0.1.0.cfg", "S83b8c6-v0.3.3.cfg", "saved-flat-2026-11-02.cfg", "saved-copy-2026-11-07.cfg"]) fixtures.push([n, "#cfg=" + FX(n).trim().replace(/^#?cfg=/, "")]);
  for (const n of ["saved-top-Saa57f4.json", "saved-bumper-2026-11-24.json"]) { const d = JSON.parse(FX(n)); fixtures.push([n, "#cfg=" + b64(JSON.stringify(d.design || d))]); }
  const snap = () => ev(() => {
    const sum = a => a ? Array.from(a).reduce((s, v, i) => (s + v * ((i % 97) + 1)) % 1e9, 0) : null;
    const lb = SliderApp.last(), sk = SkidApp.current();
    const bp = BumperApp.current(), rb = RearBumperApp.current();
    return { tag: Shell._test.tag(), skid: sk ? sum(SkidApp.exportMesh(SkidApp.readP()).pos) : null, slider: lb ? sum(lb.world) : null,
      bumper: bp ? sum(bp.core.pos) : null, rear: rb ? sum(rb.core.pos) : null, skidFile: Shell._test.skidFile(), sliderFile: Shell._test.sliderFile("L"),
      bumperFiles: BumperApp.files(true).map(f => f.name), atag: AccessoryApp.atag() };
  });

  console.log("1. Geometry, tags and names against v0.6.1");
  for (const [nm, h] of fixtures) {
    const a = await GO.oracleAsync(h, async () => { await open(OLD + h); await settle(); return await snap(); }); // v0.28.0 (D15): the old page's side is stored once (tests/golden.js)
    // v0.15.0 (small Release D) changed two fresh defaults on purpose (the front bumper's width follows the skid's rails; a
    // fresh accessory opens at the truck's 1/10): the new page gets the older ones back before the comparison
    await open(DIST + h); await settle(); await ev(() => { const s = BumperApp.getState(); if (s.bbLenMode === "rail") BumperApp.applyState(Object.assign(s, { bbLenMode: "frame" }));
      const r = AccessoryApp.getState(); if (r && r.print && r.print.scale === 10) { r.print.scale = 12; AccessoryApp.applyRecipe(r, true); } }); await settle(); const b = await snap();
    ok(a.tag === b.tag, `${nm}: same set tag (${a.tag} / ${b.tag})`);
    // v0.8.2: none of these carries a rear bumper, so the rear is the fresh one (now the Rear step, no hook): not compared
    ok(a.skid === b.skid && a.slider === b.slider && a.bumper === b.bumper, `${nm}: same skid, slider and front bumper meshes`);
    ok(a.atag === b.atag, `${nm}: same accessory tag`);
    const strip = s => s && s.replace(/_[A-Z][A-Z0-9]+(?=(_x\d+)?\.stl$)/, "");
    ok(strip(a.skidFile) === b.skidFile && !/_(PETG|PLA|ASA|PACF|PA6CF|PA)\.stl$/.test(b.skidFile), `${nm}: skid name is v0.6.1's minus the material (${b.skidFile})`);
    ok(!b.sliderFile || strip(a.sliderFile) === b.sliderFile, `${nm}: slider name is v0.6.1's minus the material`);
    ok(b.bumperFiles.every(n => !/_(PETG|PLA|ASA|PACF|PC)(_|\.)/.test(n)) && b.bumperFiles.length === a.bumperFiles.length, `${nm}: bumper names have no material`);
  }
  const old = await ev(() => parseExportName("S7ea3f9_skid_std_35x78x9.65_std4@0,-15.63r0_link29.26z5.75_bs38.5_PETG.stl"));
  ok(old.ok && old.tokens.material === "PETG", "an older name that ends in a material still parses");
  const neu = await ev(() => parseExportName("S7ea3f9_skid_std_35x78x9.65_std4@0,-15.63r0_link29.26z5.75_bs38.5.stl"));
  ok(neu.ok && !neu.tokens.material && neu.tokens.bs === "38.5", "a new name without a material parses (its last token kept)");

  console.log("2. Print settings hidden");
  await open(DIST); await settle();
  const vis = await ev(() => { const out = {};
    for (const t of ["skid", "slider", "bumper", "rearBumper", "accessories", "assembly"]) { Shell._test.setTab(t);
      const pre = { skid: "sk", slider: "sl", bumper: "bp", rearBumper: "rb", accessories: "ac", assembly: "as" }[t];
      const txt = [...document.querySelectorAll(`#${pre}-app label, #${pre}-app legend, #${pre}-dockwrap .m .k, #${pre}-dockwrap .hint, #${pre}-note`)].filter(e => e.offsetParent).map(e => e.textContent).join(" | ");
      out[t] = (txt.match(/\b(material|filament|nozzle|layer height|printer|infill|mass|grams?|cost|print time|line width)\b/gi) || []); }
    return out; });
  Object.entries(vis).forEach(([t, hits]) => ok(hits.length === 0, `${t}: no visible print words (${hits.join(", ")})`));
  ok(await ev(() => !!document.getElementById("sk-exportOrient") && !!document.getElementById("sk-exportOrient").closest(".dlMenu")), "Skid: STL orientation sits in the export menu");
  await open(DIST + "?print=1"); await settle();
  ok(await ev(() => { Shell._test.setTab("skid"); const e = document.getElementById("sk-lineW").closest("[data-hidden]"); return getComputedStyle(e).display !== "none"; }), "?print=1 shows the hidden settings again");

  console.log("3. Slider + box on every number");
  await open(DIST); await settle();
  const cov = await ev(() => { const out = {};
    for (const t of ["skid", "slider", "bumper", "rearBumper", "accessories", "assembly"]) { Shell._test.setTab(t); const pre = { skid: "sk", slider: "sl", bumper: "bp", rearBumper: "rb", accessories: "ac", assembly: "as" }[t];
      const app = document.getElementById(pre + "-app"), miss = [];
      app.querySelectorAll('input[type="number"][id]').forEach(i => { if (i.closest("[data-hidden]") || i.closest("table") || !i.closest(".row") || /ucMm|ucIn|cvMM|cvIN|ccTarget/.test(i.id) || i.classList.contains("nrBox")) return; if (!i.dataset.paired) miss.push(i.id); });
      app.querySelectorAll('input[type="range"][id]').forEach(r => { if (r.closest("[data-hidden]") || !r.closest(".row")) return; if (!r.dataset.paired) miss.push(r.id); });
      out[t] = miss; }
    return out; });
  Object.entries(cov).forEach(([t, m]) => ok(m.length === 0, `${t}: every number has a slider and a box (${m.join(", ")})`));
  // drag a paired slider on the Bumper tab: the box follows and the part rebuilds
  await ev(() => Shell._test.setTab("bumper")); await settle();
  if (await ev(() => document.getElementById("bp-followSkid").checked)) { await page.click("#bp-followSkid"); await settle(); } // v0.15.0: a fresh bumper follows the rails
  const drag = await ev(async () => { const inp = document.getElementById("bp-bbFrameW"), rng = inp.parentElement.querySelector(".nrRange"); const before = BumperApp.current().L;
    rng.value = "80"; rng.dispatchEvent(new Event("input", { bubbles: true })); rng.dispatchEvent(new Event("change", { bubbles: true }));
    await Shell.whenIdle(); return { box: inp.value, L: BumperApp.current().L, before }; });
  ok(drag.box === "80" && Math.abs(drag.L - 80) < 1e-9, `Bumper: dragging Frame width's slider sets the box and rebuilds (${drag.before} → ${drag.L})`);
  const past = await ev(async () => { const inp = document.getElementById("bp-bbFrameW"), w = inp.parentElement; inp.value = String(+w.querySelector(".nrRange").max + 5); inp.dispatchEvent(new Event("change", { bubbles: true })); await Shell.whenIdle(); return w.classList.contains("past"); });
  ok(past, "typing past the slider's end shows the › mark");
  // a slider on the Slider tab gets a box; typing in it moves the slider and rebuilds
  await ev(() => Shell._test.setTab("slider")); await settle();
  const sb = await ev(async () => { const r = document.getElementById("sl-thicknessPeak"), box = r.parentElement.querySelector(".nrBox"); box.value = "12"; box.dispatchEvent(new Event("change", { bubbles: true })); await Shell.whenIdle(); return { r: r.value, P: SliderApp.last().P.thicknessPeak }; });
  ok(sb.r === "12" && sb.P === 12, `Slider: typing 12 in Peak thickness's box moves the slider and rebuilds (${sb.r}, ${sb.P})`);

  console.log("4. A \"?\" on every option, one pop-up");
  const tips = await ev(() => { const miss = [];
    for (const t of ["skid", "slider", "bumper", "rearBumper", "accessories", "assembly"]) { Shell._test.setTab(t); const pre = { skid: "sk", slider: "sl", bumper: "bp", rearBumper: "rb", accessories: "ac", assembly: "as" }[t];
      document.querySelectorAll(`#${pre}-app .row`).forEach(r => { if (r.closest("[data-hidden]") || r.closest("table")) return; const c = r.querySelector("input[id]:not(.nrRange):not(.nrBox),select[id]"); if (!c) return;
        const q = r.querySelector(".qtip"); if (!q) { miss.push(c.id + " (no ?)"); return; } if (q.dataset.for) return;
        const body = UI._test.tipBody(q), tx = (body.match(/<div class="tipTx">([^<]*)/) || [])[1] || ""; if (!q.getAttribute("data-tip") && tx.replace(/\?$/, "").trim() === (r.querySelector("label") || {}).textContent.replace(/\?$/, "").trim()) miss.push(c.id + " (no text)"); }); }
    return miss; });
  ok(tips.length === 0, `every option has a "?" with text (${tips.slice(0, 8).join(", ")})`);
  const pop = await ev(async () => { Shell._test.setTab("bumper"); const b = document.querySelector("#bp-app .qtip[data-ctl='bp-bfW']"); b.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    const p = document.getElementById("qtipPop"); const shown = p.classList.contains("show"), text = p.textContent; document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    return { shown, text, closed: !p.classList.contains("show"), n: document.querySelectorAll(".uiTip").length }; });
  ok(pop.shown && /overall width/i.test(pop.text) && /default/.test(pop.text), `the pop-up shows the text and the meta line (${pop.text.slice(0, 80)})`);
  ok(pop.closed && pop.n === 1, "Esc closes it; one pop-up for the page");

  console.log("5. Dimensions on every tab");
  for (const t of ["skid", "slider", "bumper", "rearBumper", "accessories", "assembly"]) {
    await ev(t => Shell._test.setTab(t), t); await settle(); await page.waitForTimeout(150);
    const d = await ev(t => { const L = Dims.lists[t] || [], vis = L.filter(x => !x.hidden); return { n: L.length, vis: vis.length, shown: [...document.querySelectorAll(`.dimLbl[data-tab="${t}"]`)].filter(e => e.style.display !== "none").length, cats: [...new Set(L.map(x => x.cat))] }; }, t);
    ok(d.n > 0 && d.vis > 0 && d.shown > 0, `${t}: ${d.vis} dims on (${d.shown} labels placed), categories ${d.cats.join("")}`);
    ok(d.shown <= (t === "bumper" || t === "rearBumper" ? 18 : 12), `${t}: the defaults show at most ${t === "bumper" || t === "rearBumper" ? 18 : 12} labels (${d.shown})`);
  }
  await ev(() => Shell._test.setTab("skid")); await settle();
  const sk = await ev(() => { const L = Dims.lists.skid, g = id => L.find(d => d.id === id); return { L: g("sk-L").value, foot: document.querySelector("#sk-rFoot .v").textContent, cc: g("sk-cc").value, ccTile: document.querySelector("#sk-rRailCC .v").textContent, H: g("sk-H").value }; });
  ok(sk.foot.startsWith(String(+sk.L.toFixed(2))) && sk.ccTile.startsWith(sk.cc.toFixed(2)), `Skid: the dims equal the tiles (L ${sk.L} / ${sk.foot}, C-C ${sk.cc} / ${sk.ccTile})`);
  const tog = await ev(async () => { const shown = () => [...document.querySelectorAll('.dimLbl[data-tab="skid"]')].filter(e => e.style.display !== "none").length;
    const wait = () => new Promise(r => setTimeout(r, 400));
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "d" })); await wait(); const off = shown();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "d" })); await wait(); const on = shown(); return { off, on, saved: JSON.parse(localStorage.getItem("rssd.dims.skid")).on }; });
  ok(tog.off === 0 && tog.on > 0 && tog.saved === true, `D turns them off and on (${tog.off} / ${tog.on})`);
  const cat = await ev(async () => { document.getElementById("dimBtn").click(); const c = document.querySelector('#dimPanel input[data-cat="H"]'); c.click(); await new Promise(r => setTimeout(r, 80)); const hidden = Dims.lists.skid.filter(d => d.cat === "H").every(d => d.hidden); c.click(); await new Promise(r => setTimeout(r, 80)); document.getElementById("dimBtn").click(); return hidden; });
  ok(cat, "a category's box hides its dims");
  const width0 = await ev(() => Dims.lists.skid.find(d => d.id === "sk-W").value);
  await ev(async () => { const i = document.getElementById("sk-widY"); i.value = "70"; i.dispatchEvent(new Event("input", { bubbles: true })); await Shell.whenIdle(); });
  await page.waitForTimeout(150);
  const width1 = await ev(() => Dims.lists.skid.find(d => d.id === "sk-W").value);
  ok(width0 === 78 && width1 === 70, `the dims follow an edit (width ${width0} → ${width1})`);
  const csv = await ev(() => { Dims.copyCsv(); return Dims.lastCsv; });
  ok(/^category,name,value,unit,from,to\n/.test(csv) && /Size,Width,70,mm/.test(csv), "Copy dimensions (CSV) lists what shows");
  const foc = await ev(async () => { const e = [...document.querySelectorAll('.dimLbl[data-tab="skid"]')].find(x => x.dataset.dim === "sk-L"); e.click(); await new Promise(r => setTimeout(r, 150)); return document.activeElement && document.activeElement.id; });
  ok(foc === "sk-lenX", `clicking a label focuses its option (${foc})`);
  await page.screenshot({ path: path.join(OUT, "v070-dims-skid.png") });

  console.log("6. The Guide");
  const g = await ev(() => { Shell._test.setTab("slider"); document.getElementById("guideBtnShell").click(); const w = document.getElementById("guideWrap"), body = document.getElementById("guideBody");
    const open = !w.hidden, txt = body.textContent, top = body.querySelector("#g-slider").getBoundingClientRect().top - body.getBoundingClientRect().top;
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); return { open, closed: w.hidden, ver: txt.includes("What's new in v" + APP_VERSION), atTab: Math.abs(top) < 40, txt }; });
  ok(g.open && g.closed && g.ver, "the Guide opens, has this version's What's new, and Esc closes it");
  ok(g.atTab, "it opens at the current tab's section");
  const legends = await ev(() => { const out = [];
    for (const t of ["skid", "slider", "bumper", "rearBumper", "accessories", "assembly"]) { Shell._test.setTab(t); const pre = { skid: "sk", slider: "sl", bumper: "bp", rearBumper: "rb", accessories: "ac", assembly: "as" }[t];
      document.querySelectorAll(`#${pre}-app fieldset`).forEach(f => { if (f.closest("[data-hidden]") || f.hidden || f.closest("fieldset") !== f) return; const lg = f.querySelector("legend"); if (!lg) return;
        const n = (lg.querySelector(".fsName, .secbtn, .uFoldName") || lg) /* v0.27.0: a made fold button also holds the summary */.textContent.replace(/\?/g, "").trim(); if (n) out.push([t, n]); }); }
    return out; });
  const missing = legends.filter(([, n]) => !g.txt.includes(n)).map(([t, n]) => t + ": " + n);
  ok(missing.length === 0, `the Guide names every section (${[...new Set(missing)].join("; ")})`);

  console.log("7. Themes and fonts");
  const th = await ev(async () => {
    const L = c => { const h = c.replace("#", ""), v = [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) / 255).map(x => x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const cr = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const lab = c => { const h = c.replace("#", ""); let v = [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) / 255).map(x => x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));
      const X = (v[0] * .4124 + v[1] * .3576 + v[2] * .1805) / .95047, Y = v[0] * .2126 + v[1] * .7152 + v[2] * .0722, Z = (v[0] * .0193 + v[1] * .1192 + v[2] * .9505) / 1.08883, f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))]; };
    const de = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
    const hue = c => { const h = c.replace("#", ""), [r, g, b] = [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return null; let H = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (H * 60 + 360) % 360; };
    const out = [];
    for (const id of Theme.ORDER) { if (id === "classic") continue; const v = Theme.THEMES[id].vals, bad = [];
      [["text", v.text], ["muted", v.muted], ["accent", v.accent], ["warn", v.warn], ["bad", v.bad], ["ok", v.ok]].forEach(([n, c]) => { if (cr(c, v.panel) < 4.5) bad.push(`${n} ${cr(c, v.panel).toFixed(2)}`); });
      if (cr(v.text, v.ink) < 4.5 || cr(v.muted, v.ink) < 4.5) bad.push("text/muted on ink");
      if (cr(v.onAccent, v.accent) < 4.5) bad.push("on-accent");
      if (de(v.warn, v.bad) < 30) bad.push(`warn/bad ΔE ${de(v.warn, v.bad).toFixed(0)}`);
      if (de(v.accent, v.warn) < 30) bad.push(`accent/warn ΔE ${de(v.accent, v.warn).toFixed(0)}`);
      const hd = Math.abs(hue(v.skid) - hue(v.slider)), d2 = Math.min(hd, 360 - hd); if (d2 < 90) bad.push(`skid/slider hue ${d2.toFixed(0)}`);
      out.push([id, bad]); }
    return out; });
  th.forEach(([id, bad]) => ok(bad.length === 0, `${id}: contrast and colour rules (${bad.join(", ")})`));
  ok(await ev(() => document.documentElement.dataset.theme === "dark" && Theme.current() === "dark"), "Dark is the default (v0.14.0: Dark, Light and High contrast replace the six themes)");
  const exp = await ev(async () => { const sum = a => Array.from(a).reduce((s, v, i) => (s + v * ((i % 97) + 1)) % 1e9, 0); const r = {};
    for (const id of Theme.ORDER) { Theme.apply(id); await Shell.whenIdle(); r[id] = sum(SkidApp.exportMesh(SkidApp.readP()).pos) + "/" + Shell._test.tag(); }
    Theme.apply("dark"); return r; });
  ok(new Set(Object.values(exp)).size === 1, "exports and the set tag are the same in every theme");
  const recol = await ev(async () => { const vp = Shell._test.vp(), m = vp.groups.skid.children[0]; const a = m.material.color.getHexString(); Theme.apply("light"); const b = vp.groups.skid.children[0].material.color.getHexString(); Theme.apply("classic"); const c = vp.groups.skid.children[0].material.color.getHexString(); Theme.apply("dark"); return [a, b, c]; });
  ok(recol[0] !== recol[1] && recol[2] === "2e9bd6", `the 3D view re-colours with the theme (${recol.join(" → ")})`);
  const css = await ev(() => { Theme.apply("classic"); const c = getComputedStyle(document.body).backgroundColor; Theme.apply("light"); const d = getComputedStyle(document.body).backgroundColor; Theme.apply("dark"); return [c, d]; });
  ok(css[0] === "rgb(12, 18, 22)" && css[1] === "rgb(239, 237, 232)", `Classic is the older page colour; a theme changes it (${css.join(" → ")})`);
  // v0.29.0 (design system D14): one font pair; the older Font setting is gone from the code
  const fonts = await ev(() => { Theme.apply("dark"); return [getComputedStyle(document.documentElement).getPropertyValue("--disp"), typeof Theme.setFont, typeof Theme.FONTS]; });
  ok(/IBM Plex Sans/.test(fonts[0]) && fonts[1] === "undefined" && fonts[2] === "undefined", `the font: IBM Plex only, no Font setting (${fonts[0].slice(0, 22)} / ${fonts[1]})`);
  ok(!(await ev(() => location.hash.includes("theme") || /"theme"\s*:/.test(JSON.stringify(Shell._test.fullState())))), "the theme is never in the link or the design");
  for (const id of ["dark", "light", "contrast", "classic"]) for (const t of ["skid", "bumper", "assembly"]) {
    await ev(([id, t]) => { Theme.apply(id); Shell._test.setTab(t); }, [id, t]); await settle(800); await page.screenshot({ path: path.join(OUT, `v070_${id}_${t}.png`) }); }
  await ev(() => Theme.apply("dark"));

  ok(errors.length === 0, "no page errors: " + errors.slice(0, 3).join(" | "));
  console.log("  golden (old page): " + GO.stats()); GO.finish(fails);
  console.log(`\n${passes} passed, ${fails} failed`);
  await browser.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
