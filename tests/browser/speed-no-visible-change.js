#!/usr/bin/env node
/*
 * Browser checks for v0.12.0 (Release A: speed, no visible change). Oracle: backups/rock_slider_skid_designer_v0.11.1_pre-speed.html.
 *  1. Same set tags and set files as v0.11.1 (fresh page and fixtures).
 *  2. Tabs boot when first needed: the fresh page boots Skid, Slider and Front bumper only; opening a tab, adding it to the
 *     set or opening a link on it boots it.
 *  3. The skid's styles, emitted once for ten tabs, give every element the same computed style as v0.11.1 (every tab opened).
 *  4. The rear bumper's panel (copied from the front's at load) has the same ids and markup as v0.11.1's.
 *  5. Smooth shading: the same normals, bit for bit, as v0.11.1.
 *  6. The 3D view draws on demand: no frames while idle, one after a change.
 *  7. Links: "#z=" (compressed) in the address bar, every older "#cfg=" link still opens, round trips, the Assembly import box,
 *     a pasted link, an unopened tab left out, BOM.txt keeps the full "#cfg=" link.
 *  8. The Plate tab's fonts are requested when that tab opens, not with the page; the page is smaller.
 * Needs Playwright + Chromium:  node tests/browser/speed-no-visible-change.js
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST_FILE = path.join(ROOT, "dist", "rock_slider_skid_designer.html"), OLD_FILE = path.join(ROOT, "backups", "rock_slider_skid_designer_v0.11.1_pre-speed.html");
const DIST = "file://" + DIST_FILE, OLD = "file://" + OLD_FILE;
const A_FILE = "file://" + path.join(ROOT, "backups", "rock_slider_skid_designer_v0.12.0_pre-tabkit.html"); // what Release A shipped
const FIX = path.join(__dirname, "fixtures");
const TABS = ["skid", "slider", "bumper", "rearBumper", "accessories", "bodyMount", "batteryTray", "standoff", "links", "plate", "gear", "assembly"];
const LAZY = ["rearBumper", "accessories", "bodyMount", "batteryTray", "standoff", "links", "plate", "gear"];
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
const b64e = s => Buffer.from(s, "utf8").toString("base64");

(async () => {
  if (!fs.existsSync(OLD_FILE)) { console.log("missing oracle " + OLD_FILE); process.exit(1); }
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); await offline(ctx);
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() !== "error") return; if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 1500); };
  const settle = () => idle(page, 900);
  const setTab = async t => { await page.evaluate(t => Shell._test.setTab(t), t); await settle(); };
  const lazy = () => page.evaluate(() => Shell._test.lazy());

  console.log("1. Same set tags and set files as v0.11.1");
  const fixtures = [["fresh page", ""]].concat(fs.readdirSync(FIX).filter(f => f.endsWith(".cfg")).slice(0, 3).map(f => [f, "#cfg=" + fs.readFileSync(path.join(FIX, f), "utf8").trim()]));
  { const d = JSON.parse(fs.readFileSync(path.join(FIX, "saved-top-Saa57f4.json"), "utf8")); fixtures.push(["saved-top-Saa57f4.json", "#cfg=" + b64e(JSON.stringify(d.design || d))]); }
  for (const [nm, h] of fixtures) {
    await open(OLD + h); const a = await page.evaluate(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name) }));
    await open(DIST + h); const b = await page.evaluate(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name) }));
    ok(a.tag === b.tag && JSON.stringify(a.files) === JSON.stringify(b.files), `${nm}: same tag (${a.tag} / ${b.tag}) and set files`);
  }

  console.log("2. Tabs boot when first needed");
  await open(DIST);
  let L = await lazy();
  ok(LAZY.every(k => L[k] === false), "the fresh page boots none of " + LAZY.join(", ") + ": " + JSON.stringify(L));
  ok(await page.evaluate(() => !!SkidApp.current() && !!SliderApp.last() && !!BumperApp.current()), "Skid, Slider and Front bumper are built with the page");
  ok(await page.evaluate(() => RearBumperApp.current() === null && RearBumperApp.busy() === false && GearApp.busy() === false), "an unbooted tab answers current() = null, busy() = false");
  await setTab("gear"); L = await lazy();
  ok(L.gear === true && L.plate === false && await page.evaluate(() => !!Shell._test.vp().extras.gear && Shell._test.vp().extras.gear.list.length > 0), "opening the Gear tab boots it (and only it)");
  await page.evaluate(() => Shell.setInc("standoff", true)); await settle(); L = await lazy();
  ok(L.standoff === true, "adding the Standoff to the set boots it");
  await setTab("rearBumper");
  ok(await page.evaluate(() => { const C = RearBumperApp.current(); return !!C && document.querySelectorAll("#rb-app .nrPair").length > 20; }), "the Rear bumper boots on its tab, its numbers paired with sliders");
  await open(DIST + "#cfg=" + b64e(JSON.stringify({ v: 1, ui: { tab: "bodyMount" } }))); L = await lazy();
  ok(L.bodyMount === true && L.rearBumper === false, "a link that opens on a tab boots that tab");

  console.log("3. Every element's computed style is v0.11.1's (every tab opened)");
  const styles = async () => { for (const t of TABS.slice(1).concat("skid")) await setTab(t);
    return page.evaluate(() => {
      const PROPS = ["display", "color", "background-color", "font-size", "font-family", "font-weight", "padding-top", "padding-left", "margin-top", "margin-left", "border-top-width", "border-top-color", "width", "height", "grid-template-columns", "gap", "text-transform", "letter-spacing", "opacity", "position", "flex-direction", "align-items", "justify-content", "white-space", "cursor", "border-radius", "line-height", "visibility"];
      const path = e => { const seg = []; while (e && !e.id) { const p = e.parentElement; if (!p) break; seg.unshift(e.tagName + ":" + [...p.children].filter(c => c.tagName === e.tagName).indexOf(e)); e = p; } return (e && e.id || "root") + "/" + seg.join("/"); };
      const out = {}; document.querySelectorAll("#appRoot [id], #appRoot .row, #appRoot fieldset, #appRoot legend, #appRoot button, #appRoot label").forEach(el => { const cs = getComputedStyle(el); out[el.id || path(el)] = PROPS.map(p => cs.getPropertyValue(p)).join(";"); });
      return out; }); };
  // v0.13.0: Release B lays out every dock and the Basic / Advanced switch on purpose, so from v0.13.0 these two checks (3, 4)
  // compare the page Release A shipped (backups/…v0.12.0_pre-tabkit.html) with v0.11.1; tests/browser/tabkit-mode-dock.js
  // checks that nothing outside the dock and the switch changed from v0.12.0
  await open(OLD); const sa = await styles(); await open(A_FILE); const sb = await styles();
  const keys = Object.keys(sa), diff = keys.filter(k => sa[k] !== sb[k]);
  ok(keys.length > 4000 && diff.length === 0, `${keys.length} elements, ${diff.length} with a different style${diff.length ? ": " + diff.slice(0, 5).join(", ") : ""}`);

  console.log("4. The rear bumper's panel, dock and HUD are v0.11.1's");
  // (the version text in the panel is the only difference)
  const markup = () => page.evaluate(() => ["rb-app", "rb-dockwrap", "rb-hud"].map(id => { const e = document.getElementById(id); return e ? e.innerHTML.replace(/\s+/g, " ").replace(/v\d+\.\d+\.\d+/g, "vX").trim() : null; }));
  const ids = () => page.evaluate(() => [...document.querySelectorAll("#rb-app [id], #rb-dockwrap [id], #rb-hud")].map(e => e.id).join(","));
  { await open(OLD); await setTab("rearBumper"); const a = await markup(), ia = await ids(); await open(A_FILE); await setTab("rearBumper"); const b = await markup(), ib = await ids();
    ok(ia.length > 1000 && ia === ib, `the same ${ia.split(",").length} ids in the same order`);
    ok(a[0].length > 50000 && JSON.stringify(a) === JSON.stringify(b), `the booted Rear bumper tab's markup is the same (${a.map(x => x.length).join(" / ")} characters)`); }

  console.log("5. Smooth shading normals are v0.11.1's");
  const normals = () => page.evaluate(() => { const V = Shell._test.vp(), h = a => { let x = 2166136261; const u = new Uint32Array(a.buffer, a.byteOffset, a.length); for (let i = 0; i < u.length; i++) { x ^= u[i]; x = Math.imul(x, 16777619) >>> 0; } return x.toString(16) + "/" + a.length; };
    return V.groups.sliders.children.map(m => h(m.geometry.attributes.normal.array)).join(" "); });
  await open(OLD); await setTab("slider"); const na = await normals(); await open(DIST); await setTab("slider"); const nb = await normals();
  ok(na.length > 10 && na === nb, `slider normals ${nb}`);
  { const S = fs.readFileSync(path.join(FIX, "saved-copy-2026-11-07.cfg"), "utf8").trim();
    await open(OLD + "#cfg=" + S); await setTab("slider"); const a = await normals(); await open(DIST + "#cfg=" + S); await setTab("slider"); const b = await normals();
    ok(a.length > 10 && a === b, "the Smooth copy set's slider normals are the same: " + b); }

  console.log("6. The 3D view draws on demand");
  await open(DIST); await setTab("skid");
  const fr = () => page.evaluate(() => Shell._test.vp().frames());
  const f0 = await fr(); await page.waitForTimeout(1200); const f1 = await fr();
  ok(f1 === f0, `no frames while idle (${f0} → ${f1})`);
  const box = await page.locator("#view > canvas") /* v0.18.0: the shared one (the Flatbed stage has its own) */.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.wheel(0, 120); await page.waitForTimeout(200);
  const f2 = await fr(); ok(f2 > f1, `a wheel zoom draws (${f1} → ${f2})`);
  await page.evaluate(() => { const e = document.getElementById("sk-lenX"); e.value = +e.value + 1; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }); await settle();
  const f3 = await fr(); ok(f3 > f2, `an edit draws (${f2} → ${f3})`);
  await page.setViewportSize({ width: 1300, height: 860 }); await page.waitForTimeout(300); const f4 = await fr();
  ok(f4 > f3 && await page.evaluate(() => { const c = document.querySelector("#view > canvas"), v = document.getElementById("view"); return Math.abs(c.width / devicePixelRatio - v.clientWidth) <= 1; }), "a resize draws at the new size");
  await page.setViewportSize({ width: 1400, height: 900 });

  console.log("7. Links");
  await open(DIST);
  let r = await page.evaluate(() => ({ h: location.hash, full: Shell._test.linkHash() }));
  ok(r.h.startsWith("#z=") && r.full.startsWith("#cfg=") && r.h.length * 2.5 < r.full.length, `the fresh link is #z= (${r.h.length} chars; the full #cfg= form ${r.full.length})`);
  await open(OLD); const oldLen = await page.evaluate(() => location.hash.length);
  ok(r.h.length * 4 < oldLen, `and a quarter of v0.11.1's fresh link or less (${oldLen} chars)`);
  await open(DIST); await setTab("batteryTray");
  await page.evaluate(() => { const e = document.getElementById("bt-battLength"); e.value = 77; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }); await settle();
  const h1 = await page.evaluate(() => location.hash);
  await open(DIST + h1);
  r = await page.evaluate(() => ({ L: +BatteryTrayApp.getState().battLength, tab: Shell._test.getTab(), st: Shell._test.fullState() }));
  ok(r.L === 77 && r.tab === "batteryTray", "a #z= link reopens the battery tray as it was (77, its tab)");
  ok(r.st.gear === undefined && r.st.plate === undefined && r.st.ui.lazy === 1, "tabs never opened are left out of the link (ui.lazy marks it)");
  for (const [nm, h] of fixtures.slice(1)) { await open(OLD + h); const a = await page.evaluate(() => Shell._test.tag()); await open(DIST + h); const b = await page.evaluate(() => ({ tag: Shell._test.tag(), z: location.hash.startsWith("#z=") }));
    ok(a === b.tag && b.z, `${nm}: an older #cfg= link opens (${b.tag}) and the address bar becomes #z=`); }
  { await open(DIST + fixtures[1][1]); const a = await page.evaluate(() => ({ tag: Shell._test.tag(), h: location.hash })); await open(DIST + a.h);
    ok(await page.evaluate(() => Shell._test.tag()) === a.tag, "its #z= link reopens the same set (" + a.tag + ")"); }
  await open(DIST); await page.evaluate(h => { location.hash = h; }, h1); await page.waitForTimeout(400); await settle();
  ok(await page.evaluate(() => +BatteryTrayApp.getState().battLength) === 77, "a #z= link pasted in the address bar loads");
  await open(DIST); await setTab("assembly");
  await page.evaluate(h => { document.getElementById("as-importText").value = "file:///any/page.html" + h; document.getElementById("as-importBtn").click(); }, h1); await page.waitForTimeout(400); await settle();
  ok(await page.evaluate(() => +BatteryTrayApp.getState().battLength) === 77, "the Assembly's Import link box reads a #z= link");
  // a v0.12.0 link with no line for a tab: that tab goes back to the fresh page's, also once it is open
  await open(DIST); await setTab("batteryTray"); await page.evaluate(() => { const e = document.getElementById("bt-battLength"); e.value = 90; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }); await settle();
  const fresh = await page.evaluate(() => { const s = Shell._test.fullState(); delete s.batteryTray; return s; });
  await page.evaluate(s => { location.hash = "#cfg=" + btoa(JSON.stringify(s)); }, fresh); await page.waitForTimeout(400); await settle();
  ok(await page.evaluate(() => +BatteryTrayApp.getState().battLength) === 139, "a v0.12.0 link without the battery tray puts it back to the fresh page's (139)");
  // an older link without a tab leaves that tab as it is (as before)
  await page.evaluate(() => { const e = document.getElementById("bt-battLength"); e.value = 90; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }); await settle();
  delete fresh.ui.lazy; fresh.skid.lenX = 61;
  await page.evaluate(s => { location.hash = "#cfg=" + btoa(JSON.stringify(s)); }, fresh); await page.waitForTimeout(400); await settle();
  ok(await page.evaluate(() => +BatteryTrayApp.getState().battLength) === 90, "an older link without the battery tray leaves it as it is (90)");
  const bom = await page.evaluate(() => Shell._test.bomText([], Shell._test.assemblyData()));
  ok(/DESIGN LINK[\s\S]*#cfg=/.test(bom), "BOM.txt keeps the full #cfg= link");

  console.log("8. Plate fonts and the page size");
  await open(DIST);
  ok(await page.evaluate(() => !document.getElementById("plateFonts") && ![...document.querySelectorAll("link[rel=stylesheet]")].some(l => /Anton|Black\+Ops/.test(l.href))), "the page asks for none of the Plate tab's fonts");
  await setTab("plate");
  ok(await page.evaluate(() => /Anton/.test((document.getElementById("plateFonts") || {}).href || "")), "opening the Plate tab asks for them");
  // v0.18.0: the Flatbed tab's code (0.8 MB) is in the page as text that runs only when the tab is first opened, so the check
  // is on what loads and runs with the page: the page without those three text blocks
  const live = fs.readFileSync(DIST_FILE, "utf8").replace(/<script type="text\/plain" id="fb-(coreSrc|workerSrc|uiSrc)">[\s\S]*?<\/script>/g, "");
  const sz = [fs.statSync(OLD_FILE).size, Buffer.byteLength(live, "utf8"), fs.statSync(DIST_FILE).size];
  // v0.17.0: v0.12.0 made the page 10 % smaller than v0.11.1; later tabs (Link geometry, v0.16.0) add their own bytes, so the
  // check is now that the page is still smaller than v0.11.1's, with every tab since
  ok(sz[1] < sz[0], `what the page loads and runs is still smaller than v0.11.1's: ${(sz[0] / 1024).toFixed(0)} KB → ${(sz[1] / 1024).toFixed(0)} KB (${(sz[2] / 1024).toFixed(0)} KB with the Flatbed's text)`);

  ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.slice(0, 4).join(" | ") : ""));
  await browser.close();
  console.log(`${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
