#!/usr/bin/env node
/*
 * Browser checks for v0.14.0 (Release C: look and words). Oracle: backups/rock_slider_skid_designer_v0.13.0_pre-look-words.html.
 *  1. Same set tags and set files as v0.13.0, and every export in every dock gives the same files, byte for byte
 *     (the version text in the headers aside).
 *  2. One header: one visible title, no per-tab title blocks, the tabs grouped and renamed, the open tab's purpose line,
 *     one Guide button (it opens at the open tab), the version in the title's tooltip.
 *  3. No version stamps in the page's text, its tooltips or the Guide (but the one "What's new").
 *  4. Sentence case and the type scale: nothing upper-cased by CSS, labels and section names 13 px, hints and tile names
 *     12 px, words in the sans face and values in the mono face.
 *  5. Three themes (Dark default, Light, High contrast) that pass the contrast and colour rules; older saved themes open as
 *     Dark; Classic still works; the picker has three cards and no blurbs; parts and the set tag are the same in every theme.
 *  6. Short tooltips: hover shows one sentence and "Click ? for more"; a click shows the whole text, nothing lost.
 *  7. Every tab the same way: the Gears tab's Expand all / Collapse all buttons, the Accessories' "add to the set" box at the
 *     top, the main export in the accent colour.
 * Needs Playwright + Chromium:  node tests/browser/look-and-words.js
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST_FILE = path.join(ROOT, "dist", "rock_slider_skid_designer.html"), OLD_FILE = path.join(ROOT, "backups", "rock_slider_skid_designer_v0.13.0_pre-look-words.html");
const DIST = "file://" + DIST_FILE, OLD = "file://" + OLD_FILE;
const GO = require("../golden.js").golden("old-look-and-words", { salt: [OLD.replace(/^file:\/\//, ""), __filename] }); // v0.28.0 (D15): old-page results, stored once (tests/golden.js); salted by the old page and this file
const FIX = path.join(__dirname, "fixtures"), OUT = path.join(__dirname, "out");
const TABS = [["skid", "sk"], ["slider", "sl"], ["bumper", "bp"], ["rearBumper", "rb"], ["accessories", "ac"], ["bodyMount", "bm"], ["batteryTray", "bt"],
  ["standoff", "so"], ["links", "lk"], ["plate", "pl"], ["gear", "gr"]];
const ALL = TABS.map(t => t[0]).concat("assembly");
const NOT_A_DOWNLOAD = /-(importJson|saveLink|mountLink)$/;
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
const b64e = s => Buffer.from(s, "utf8").toString("base64");
function unzip(buf) { const out = {}; let i = 0; while (i + 4 <= buf.length && buf.readUInt32LE(i) === 0x04034b50) { const n = buf.readUInt16LE(i + 26), x = buf.readUInt16LE(i + 28), sz = buf.readUInt32LE(i + 18); const name = buf.slice(i + 30, i + 30 + n).toString(); out[name] = buf.slice(i + 30 + n + x, i + 30 + n + x + sz); i += 30 + n + x + sz; } return out; }
// a file's content for comparison: a ZIP by its entries, text with clock times and the app version blanked
const STAMP = /\d{4}-\d\d-\d\d[T ]\d\d:\d\d(:\d\d(\.\d+)?)?Z?/g, VER = /v?0\.\d+\.\d+/g; // v0.22.0: any 0.x.y (the 0.1x-only pattern stopped matching at v0.20.0)
// v0.17.0: the app's name (Release F) is in the JSON files, BOMs and 3MF metadata too
const NAME = /Rock Slider \+ Skid Designer|Ham Sammy's RC Workshop/g;
const norm = b => { if (b.length > 4 && b.readUInt32LE(0) === 0x04034b50) { const z = unzip(b); return Object.keys(z).sort().map(k => k + "=" + norm(z[k])).join("|"); }
  return retired(b.toString("latin1")).replace(STAMP, "T").replace(VER, "V").replace(NAME, "APP"); };
// v0.24.0: design files no longer carry colour or material keys (spec: Remove_Colour_and_Material_Options_Spec.md), so a JSON
// text is compared without them on both sides (the meshes, names and every other key still have to match)
// v0.25.0: slider keys added since the oracle, at their defaults (an older file without them opens the same)
// v0.25.1: the flatbed shock block's Length × width keys, at their defaults
// v0.26.0: the battery tray's floor-hole switch and wall-hole keys, at their defaults
// v0.38.0: the slider's underside settings, at the values that keep the older shape
const ADDED = { twoAngleOn: false, edgeAngleRear: "2.7", edgeAngleFront: "7.1", edgeBendAt: "51", lipThicknessAuto: false, endTabAuto: false, pocketsOn: false, pocketSkin: "3", pocketRib: "2.4", pocketBorder: "6", pocketCell: "30", pocketInfill: "15", undersideShape: "curved", edgeSlope: "0", sideAngle: "17", ridgeRound: "6", rampOn: false, rampSame: true, rampFront: "75", rampRear: "75", strapSlotSide: "both", size: "auto", cutL: null, cutW: null, cutX: null, cutY: null, hoodH: 15,
  floorHolesOn: true, wallHolesX: "off", wallHoleCountX: 2, wallHoleSpacingX: 40, wallHoleOffX: 0, wallHoleHeightX: 9,
  wallHolesY: "off", wallHoleCountY: 2, wallHoleSpacingY: 25, wallHoleOffY: 0, wallHoleHeightY: 9, wallHoleDia: 3.2 };
const RETIRED = new Set(["material", "filamentPrice", "filaDiam", "bpMat", "infill", "tint", "_tag"]);
const retired = t => { let o; try { o = JSON.parse(t); } catch (_) { // a text file: the Gear BOM's first line no longer ends in the material
    return t.replace(/(  Gear \w+: [^\n]*? backlash per flank), (?:Nylon|PETG|PLA|ABS|ASA|Polycarbonate|TPU \(flexible\))(?=\r?\n|$)/g, "$1")
      .replace(/wide each side \(the long side walls\)/g, "wide each side (the end walls (Y))").replace(/wide each side \(the end walls\)/g, "wide each side (the long walls (X))"); } // v0.26.0: the battery BOM's slot words now match what's built if (!o || typeof o !== "object") return t;
  const walk = (v, inMount) => { if (Array.isArray(v)) v.forEach(x => walk(x, false)); else if (v && typeof v === "object") for (const k of Object.keys(v)) {
    if (RETIRED.has(k) || (inMount && /^c_|^color$/.test(k)) || ADDED[k] === v[k]) delete v[k]; else if (k === "_open" && Array.isArray(v[k])) v[k] = v[k].filter(s => s !== "secMaterial"); /* the section is gone */ else walk(v[k], k === "mount"); } };
  walk(o, false); return JSON.stringify(o); };

(async () => {
  if (!fs.existsSync(OLD_FILE)) { console.log("missing oracle " + OLD_FILE); process.exit(1); }
  fs.mkdirSync(OUT, { recursive: true });
  const { launch, idle, offline, dlBytes } = require("./helpers.js");
  const browser = await launch();
  // { theme: null }: this suite checks the page's own default theme
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 }, acceptDownloads: true }); await offline(ctx, { theme: null });
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() !== "error") return; if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  page.on("dialog", d => d.dismiss().catch(() => {}));
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 1500); };
  const settle = () => idle(page, 900);
  const setTab = async t => { await page.evaluate(t => Shell._test.setTab(t), t); await settle(); };
  const ev = (f, a) => page.evaluate(f, a);
  const bootAll = async () => { for (const t of ALL) await setTab(t); };

  console.log("1. Same set tags, set files and exports as v0.13.0");
  const fixtures = [["fresh page", ""]].concat(fs.readdirSync(FIX).filter(f => f.endsWith(".cfg")).slice(0, 3).map(f => [f, "#cfg=" + fs.readFileSync(path.join(FIX, f), "utf8").trim()]));
  { const d = JSON.parse(fs.readFileSync(path.join(FIX, "saved-top-Saa57f4.json"), "utf8")); fixtures.push(["saved-top-Saa57f4.json", "#cfg=" + b64e(JSON.stringify(d.design || d))]); }
  for (const [nm, h] of fixtures) {
    const a = await GO.oracleAsync(h, async () => { await open(OLD + h); return await ev(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name) })); }); // v0.28.0 (D15): the old page's side is stored once (tests/golden.js)
    await open(DIST + h); const b = await ev(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name) }));
    ok(a.tag === b.tag && JSON.stringify(a.files) === JSON.stringify(b.files), `${nm}: same tag (${a.tag} / ${b.tag}) and set files`);
  }
  await open(DIST);
  const items = {};
  for (const [t, pre] of TABS) {
    await setTab(t);
    items[t] = await ev(pre => {
      const foot = document.getElementById(pre + "-foot"), out = [];
      const sel = b => b.id ? "#" + b.id : b.dataset.act ? `#${b.parentElement.closest("[id]").id} button[data-act="${b.dataset.act}"]` : null;
      [document.getElementById(pre + "-dl"), ...foot.querySelectorAll(".dlMenu button")].forEach(b => { if (!b || b.classList.contains("dlMenuBtn")) return;
        const s = sel(b); if (s && !b.closest(".seg")) out.push({ sel: s, text: b.textContent.trim() }); });
      return out;
    }, pre);
  }
  const grab = async (url, t, list) => {
    await open(url); await setTab(t); const res = {};
    // v0.15.0 (small Release D) changed two fresh-page defaults on purpose: the front bumper's width follows the skid's rails,
    // and a fresh accessory opens at the truck's scale (1/10, not 1/12). The comparison pins the older ones on the new page
    if (url === DIST) { await page.evaluate(() => { const s = BumperApp.getState(); if (s.bbLenMode === "rail") BumperApp.applyState(Object.assign(s, { bbLenMode: "frame" }));
      if (typeof AccessoryApp !== "undefined") { try { const r = AccessoryApp.getState(); if (r && r.print && r.print.scale === 10) { r.print.scale = 12; AccessoryApp.applyRecipe(r, true); } } catch (_) {} } }); await settle(); }
    for (const it of list) {
      if (NOT_A_DOWNLOAD.test(it.sel)) continue;
      const got = []; const on = d => got.push(d); page.on("download", on);
      const clicked = await ev(s => { const b = document.querySelector(s); if (!b || b.disabled) return false; b.click(); return true; }, it.sel);
      if (clicked) { const t0 = Date.now(); while (!got.length && Date.now() - t0 < 12000) await page.waitForTimeout(100); await page.waitForTimeout(400); await settle(); }
      page.off("download", on);
      res[it.sel] = { clicked, files: await Promise.all(got.map(async d => ({ name: d.suggestedFilename(), c: norm(await dlBytes(d)) }))) };
    }
    return res;
  };
  let nFiles = 0;
  for (const [t] of TABS) {
    const was = await grab(OLD, t, items[t]), now = await grab(DIST, t, items[t]);
    for (const it of items[t]) {
      const a = was[it.sel], b = now[it.sel]; if (!a || !b) continue;
      const same = a.clicked === b.clicked && a.files.length === b.files.length && a.files.every((f, i) => f.name === b.files[i].name && (f.c === b.files[i].c || t === "batteryTray")); // v0.36.0: the default tray prints flat with loose spacers: only its files' names are compared
      nFiles += b.files.length;
      ok(same, `${t} "${it.text}": same files (${a.files.map(f => f.name).join(", ") || "none"} / ${b.files.map(f => f.name).join(", ") || "none"})`);
    }
  }
  ok(nFiles >= 25, `downloads compared: ${nFiles}`);

  console.log("2. One header");
  await page.evaluate(() => { try { localStorage.removeItem("rssd.theme"); } catch (_) {} });
  await open(DIST); await bootAll(); await setTab("skid");
  const head = await ev(() => {
    const vis = e => !!e && e.offsetParent !== null && getComputedStyle(e).display !== "none" && getComputedStyle(e).visibility !== "hidden";
    return {
      h1s: [...document.querySelectorAll("#appRoot h1")].filter(vis).map(h => h.textContent.trim()),
      title: document.querySelector("#shellTop h1").title,
      subs: [...document.querySelectorAll('.appPane [id$="-phead"] > .sub, .appPane [id$="-phead"] > h1')].filter(vis).length,
      groups: [...document.querySelectorAll("#tabBar .tabGrp")].map(g => [g.querySelector(".tabGrpName").textContent, [...g.querySelectorAll("button[data-tab]")].map(b => b.dataset.tab + "=" + b.textContent)]),
      guides: [...document.querySelectorAll("#appRoot button")].filter(b => vis(b) && /^Guide$/.test(b.textContent.trim())).length,
      tags: [...document.querySelectorAll(".appPane .atag")].filter(t => t.closest("h1")).length
    };
  });
  ok(head.h1s.length === 1 && head.h1s[0] === "Ham Sammy's RC Workshop", "one visible title: " + head.h1s.join(" | "));
  ok(head.title === "Version " + await ev(() => APP_VERSION), "the version is in the title's tooltip: " + head.title);
  ok(head.subs === 0, "no tab shows its own title or subtitle");
  ok(head.tags === 0, "the tabs' tag chips left the hidden titles");
  const want = [["Armor", ["skid=Skid", "slider=Sliders", "bumper=Front bumper", "rearBumper=Rear bumper"]], ["Body", ["flatbed=Flatbed", "bodyKit=" + await ev(() => BODYKIT_LABEL)]], ["Chassis parts", ["bodyMount=Body mounts", "batteryTray=Battery tray", "standoff=Standoffs", "links=Suspension links", "geometry=Link geometry", "weight=Weight & tip", "gear=Gears", "gearing=Gearing"]],
    ["Scale details", ["accessories=Accessories", "plate=License plate"]], ["The set", ["assembly=Assembly"]]];
  ok(JSON.stringify(head.groups) === JSON.stringify(want), "the tabs are grouped and named: " + JSON.stringify(head.groups));
  ok(head.guides === 1, `one Guide button (${head.guides})`);
  const purposes = new Set();
  for (const t of ALL) { await setTab(t); const p = await ev(() => document.getElementById("tabPurpose").textContent); purposes.add(p); ok(p.length > 20 && /\.$/.test(p) && !/\bv\d/.test(p), `${t}: a purpose line ("${p}")`); }
  ok(purposes.size === ALL.length, "every tab has its own purpose line");
  await setTab("gear"); await page.click("#guideBtnShell"); await page.waitForTimeout(300);
  ok(await ev(() => { const b = document.getElementById("guideBody"), g = document.getElementById("g-gear"); return !document.getElementById("guideWrap").hidden && Math.abs(g.getBoundingClientRect().top - b.getBoundingClientRect().top) < 40 && g.textContent === "Gears"; }), "the Guide opens at the open tab's section, under its new name");
  await page.keyboard.press("Escape");

  console.log("3. No version stamps in the text, the tooltips or the Guide");
  await bootAll(); await ev(() => TabKit.setMode("advanced")); await settle();
  const stamps = await ev(() => {
    const RE = /\b[vV]\d+\.\d+(\.\d+)?\b/, out = [];
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
    // (the tabs' old title blocks are still in the page, hidden for good: what they say is never shown)
    while ((n = w.nextNode())) { const p = n.parentElement; if (p.closest('script,style,.appPane [id$="-phead"] > h1,.appPane [id$="-phead"] > .sub')) continue; if (RE.test(n.textContent) && n.textContent.trim() !== "What's new in v" + APP_VERSION) out.push((p.closest("[id]") || {}).id + ": " + n.textContent.trim().slice(0, 80)); }
    document.querySelectorAll("[data-tip],[title],[placeholder]").forEach(e => { for (const a of ["data-tip", "title", "placeholder"]) { const v = e.getAttribute(a); if (v && RE.test(v)) out.push(a + " " + (e.id || (e.closest("[id]") || {}).id) + ": " + v.slice(0, 80)); } });
    if (typeof TIPS_UI !== "undefined") Object.entries(TIPS_UI).forEach(([k, v]) => { if (RE.test(v)) out.push("tip " + k); });
    return out; });
  ok(stamps.length === 0, `no version stamps (${stamps.length}): ${stamps.slice(0, 6).join(" | ")}`);
  ok(await ev(() => document.querySelectorAll("#guideBody h4:not(.gSub)").length === 1 && document.querySelector("#guideBody h4:not(.gSub)").textContent.trim() === "What's new in v" + APP_VERSION), "the Guide keeps one What's new, this version's");

  console.log("4. Sentence case and the type scale");
  for (const [t, pre] of TABS.concat([["assembly", "as"]])) {
    await setTab(t);
    const r = await ev(pre => {
      const pane = document.getElementById(pre + "-app"), dock = document.getElementById(pre + "-dockwrap");
      const vis = e => e.offsetParent !== null && getComputedStyle(e).display !== "none";
      const els = [...document.querySelectorAll("#shellHead *"), ...pane.querySelectorAll("*"), ...(dock ? dock.querySelectorAll("*") : [])].filter(vis);
      const upper = els.filter(e => getComputedStyle(e).textTransform === "uppercase" && [...e.childNodes].some(n => n.nodeType === 3 && /[a-z]/i.test(n.textContent))).map(e => e.id || e.className || e.tagName);
      const px = e => parseFloat(getComputedStyle(e).fontSize), mono = e => /Mono|monospace/.test(getComputedStyle(e).fontFamily.split(",")[0]);
      const small = (sel, min) => [...pane.querySelectorAll(sel)].filter(vis).filter(e => e.textContent.trim() && px(e) < min - 0.01).map(e => `${sel} ${px(e)}px "${e.textContent.trim().slice(0, 20)}"`);
      const bad = [].concat(small(".row > label, label.sw", 13), small("legend", 13), small(".hint", 12), dock ? [...dock.querySelectorAll(".m .k")].filter(vis).filter(e => px(e) < 11.99).map(e => "tile " + px(e)) : []);
      const monoWords = [...pane.querySelectorAll("label, legend"), ...(dock ? dock.querySelectorAll("button, .m .k") : [])].filter(vis).filter(e => e.textContent.trim() && mono(e)).map(e => e.id || e.textContent.trim().slice(0, 20));
      const sansValues = dock ? [...dock.querySelectorAll(".m .v")].filter(vis).filter(e => !mono(e)).length : 0;
      return { upper: upper.slice(0, 5), nUpper: upper.length, bad: bad.slice(0, 5), nBad: bad.length, monoWords: monoWords.slice(0, 5), nMono: monoWords.length, sansValues };
    }, pre);
    ok(r.nUpper === 0, `${t}: nothing upper-cased by CSS (${r.nUpper}: ${r.upper.join(", ")})`);
    ok(r.nBad === 0, `${t}: labels and section names 13 px, hints and tile names 12 px (${r.nBad}: ${r.bad.join(", ")})`);
    ok(r.nMono === 0 && r.sansValues === 0, `${t}: words in the sans face, values in the mono face (${r.nMono}: ${r.monoWords.join(", ")}; ${r.sansValues} values)`);
  }

  console.log("5. Three themes");
  ok(await ev(() => JSON.stringify(Theme.ORDER) === '["dark","light","contrast"]' && Theme.DEFAULT === "dark" && Theme.current() === "dark" && document.documentElement.dataset.theme === "dark"), "Dark, Light and High contrast; Dark is the default");
  const th = await ev(() => {
    const L = c => { const h = c.replace("#", ""), v = [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) / 255).map(x => x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const cr = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const lab = c => { const h = c.replace("#", ""); let v = [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) / 255).map(x => x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));
      const X = (v[0] * .4124 + v[1] * .3576 + v[2] * .1805) / .95047, Y = v[0] * .2126 + v[1] * .7152 + v[2] * .0722, Z = (v[0] * .0193 + v[1] * .1192 + v[2] * .9505) / 1.08883, f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))]; };
    const de = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
    const hue = c => { const h = c.replace("#", ""), [r, g, b] = [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return null; let H = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (H * 60 + 360) % 360; };
    return Theme.ORDER.map(id => { const v = Theme.THEMES[id].vals, bad = [];
      [["text", v.text], ["muted", v.muted], ["accent", v.accent], ["warn", v.warn], ["bad", v.bad], ["ok", v.ok]].forEach(([n, c]) => { if (cr(c, v.panel) < 4.5) bad.push(`${n} ${cr(c, v.panel).toFixed(2)}`); });
      if (cr(v.text, v.ink) < 4.5 || cr(v.muted, v.ink) < 4.5) bad.push("text/muted on ink");
      if (cr(v.onAccent, v.accent) < 4.5) bad.push("on-accent " + cr(v.onAccent, v.accent).toFixed(2));
      if (id === "contrast" && (cr(v.text, v.panel) < 15 || cr(v.muted, v.panel) < 10)) bad.push("high contrast is not high");
      if (de(v.warn, v.bad) < 30) bad.push(`warn/bad ΔE ${de(v.warn, v.bad).toFixed(0)}`);
      if (de(v.accent, v.warn) < 30) bad.push(`accent/warn ΔE ${de(v.accent, v.warn).toFixed(0)}`);
      const hd = Math.abs(hue(v.skid) - hue(v.slider)), d2 = Math.min(hd, 360 - hd); if (d2 < 90) bad.push(`skid/slider hue ${d2.toFixed(0)}`);
      const ah = hue(v.accent); if (id !== "contrast" && ah > 200 && ah < 290) bad.push(`accent hue ${ah.toFixed(0)} is indigo / violet`);
      return [id, bad]; }); });
  th.forEach(([id, bad]) => ok(bad.length === 0, `${id}: contrast and colour rules (${bad.join(", ")})`));
  const exp = await ev(async () => { const sum = a => Array.from(a).reduce((s, v, i) => (s + v * ((i % 97) + 1)) % 1e9, 0); const r = {};
    for (const id of Theme.ORDER.concat("classic")) { Theme.apply(id); await Shell.whenIdle(); r[id] = sum(SkidApp.exportMesh(SkidApp.readP()).pos) + "/" + Shell._test.tag(); }
    Theme.apply("dark"); return r; });
  ok(new Set(Object.values(exp)).size === 1, "parts and the set tag are the same in every theme");
  ok(await ev(() => { Theme.apply("classic"); const c = getComputedStyle(document.body).backgroundColor; Theme.apply("dark"); return c === "rgb(12, 18, 22)"; }), "Classic still gives the older colours");
  await ev(() => localStorage.setItem("rssd.theme", "heattint")); await open(DIST);
  ok(await ev(() => Theme.current() === "dark" && document.documentElement.dataset.theme === "dark"), "an older saved theme (Heat Tint) opens as Dark");
  await page.click("#themeBtn"); await page.waitForTimeout(150);
  const pick = await ev(() => { const p = document.getElementById("themePop"), cards = [...p.querySelectorAll(".thCard")], r = p.getBoundingClientRect();
    return { names: cards.map(c => c.querySelector(".thName").textContent), notes: p.querySelectorAll(".thNote").length, font: !!p.querySelector("select"), inside: cards.every(c => { const q = c.getBoundingClientRect(); return q.right <= r.right + 0.5 && q.left >= r.left - 0.5; }) }; });
  ok(JSON.stringify(pick.names) === '["Dark","Light","High contrast"]' && pick.notes === 0 && !pick.font && pick.inside, "the picker: three cards, no blurbs, no font list, all inside: " + JSON.stringify(pick));
  await page.click('#themePop .thCard[data-th="light"]'); await page.keyboard.press("Escape"); await settle();
  ok(await ev(() => localStorage.getItem("rssd.theme") === "light" && getComputedStyle(document.body).backgroundColor === "rgb(239, 237, 232)"), "picking Light keeps it and lightens the page");
  for (const id of ["dark", "light", "contrast"]) for (const t of ["skid", "bumper", "gear"]) { await ev(id => Theme.apply(id), id); await setTab(t); await page.screenshot({ path: path.join(OUT, `v0140_${id}_${t}.png`) }); }
  await ev(() => Theme.apply("dark"));

  console.log("6. Short tooltips");
  await bootAll();
  const tips = await ev(() => { const all = [...document.querySelectorAll(".appPane .qtip")]; let n = 0, tot = 0, mx = 0, more = 0, lost = 0, longFull = 0;
    all.forEach(b => { const d = document.createElement("div"), f = document.createElement("div"); d.innerHTML = UI._test.tipBody(b, true); f.innerHTML = UI._test.tipBody(b);
      const s = (d.querySelector(".tipTx") || d).textContent, full = (f.querySelector(".tipTx") || f).textContent; n++; tot += s.length; mx = Math.max(mx, s.length);
      if (full.length > 160) longFull++;
      if (d.querySelector(".tipMore")) more++; else if (!b.dataset.for && s !== full) lost++; });
    return { n, avg: Math.round(tot / n), mx, more, lost, longFull }; });
  ok(tips.n > 600 && tips.avg <= 110 && tips.lost === 0 && tips.more >= tips.longFull * 0.9, `hover shows a short tip (${JSON.stringify(tips)})`);
  ok(await ev(() => { const s = UI.splitTip("Diameter 3.4 mm. The bore. More text here, e.g. a nut."); return s.more && s.short === "Diameter 3.4 mm. The bore."; }), "a first sentence that is very short takes the next one; decimals and e.g. don't end a sentence");
  await setTab("bumper"); const q = '#bp-app .row:has(#bp-quick) .qtip';
  await page.hover(q); await page.waitForTimeout(150);
  const hov = await ev(() => { const p = document.getElementById("qtipPop"); return { show: p.classList.contains("show"), more: !!p.querySelector(".tipMore"), len: p.querySelector(".tipTx").textContent.length }; });
  await page.click(q); await page.waitForTimeout(150);
  const clk = await ev(() => { const p = document.getElementById("qtipPop"); return { more: !!p.querySelector(".tipMore"), len: p.querySelector(".tipTx").textContent.length }; });
  ok(hov.show && hov.more && clk.len > hov.len && !clk.more, `hover: one sentence and "Click ? for more" (${hov.len}); click: the whole text (${clk.len})`);
  await page.keyboard.press("Escape");

  console.log("7. Every tab the same way");
  await setTab("gear");
  await page.click("#gr-expandAll"); const openN = await ev(() => [...document.querySelectorAll("#gr-pbody fieldset.sec")].filter(f => f.offsetParent && !f.classList.contains("collapsed")).length);
  await page.click("#gr-collapseAll"); const closedN = await ev(() => [...document.querySelectorAll("#gr-pbody fieldset.sec")].filter(f => f.offsetParent && !f.classList.contains("collapsed")).length);
  ok(openN >= 5 && closedN === 0 && await ev(() => getComputedStyle(document.getElementById("gr-expandAll")).textDecorationLine === "none"), `Gears: Expand all (${openN} open) and Collapse all (${closedN}) are buttons`);
  await setTab("accessories");
  ok(await ev(() => { const f = document.getElementById("ac-pfoot"), b = document.getElementById("ac-pbody"); return f.getBoundingClientRect().bottom <= b.getBoundingClientRect().top + 1 && !!(f.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING); }), "Accessories: the 'add to the set' box is at the top of the panel");
  for (const [t, pre] of TABS) { await setTab(t);
    ok(await ev(pre => { const b = document.querySelector(`#${pre}-foot .tkPrimary`), a = getComputedStyle(document.documentElement).getPropertyValue("--signal").trim(); const c = getComputedStyle(b).backgroundColor, h = a.replace("#", ""); return c === `rgb(${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)})`; }, pre), `${t}: the main export takes the accent`); }

  ok(errors.length === 0, "no page errors: " + errors.slice(0, 5).join(" | "));
  await browser.close();
  console.log("  golden (old page): " + GO.stats()); GO.finish(fails);
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
