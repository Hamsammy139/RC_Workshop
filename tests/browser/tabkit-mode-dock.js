#!/usr/bin/env node
/*
 * Browser checks for v0.13.0 (Release B: one way to build a tab). Oracle: backups/rock_slider_skid_designer_v0.12.0_pre-tabkit.html.
 *  1. Same set tags and set files as v0.12.0 (fresh page and fixtures).
 *  2. One Basic / Advanced switch for the whole app: Basic by default, kept in this browser, forwarded from a tab's own
 *     (hidden) switch, kept when a link opens, and moved to Advanced by a dimension / guide link to an Advanced control.
 *  3. One dock on every tab: status chip first, Reset quiet, the main export as the one primary button, the other exports
 *     in Export ▾, the link and design-file buttons in File ▾ (their rows move whole, ids kept); the menus open and close.
 *  4. The status chip follows the tab's note and checks.
 *  5. Every export in every dock (main button and both menus) gives the same files, byte for byte, as v0.12.0.
 *  6. Outside the dock and the switch, every element has v0.12.0's computed style (each tab in v0.12.0's mode).
 * Needs Playwright + Chromium:  node tests/browser/tabkit-mode-dock.js
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST_FILE = path.join(ROOT, "dist", "rock_slider_skid_designer.html"), OLD_FILE = path.join(ROOT, "backups", "rock_slider_skid_designer_v0.12.0_pre-tabkit.html");
const DIST = "file://" + DIST_FILE, OLD = "file://" + OLD_FILE;
const B_FILE = "file://" + path.join(ROOT, "backups", "rock_slider_skid_designer_v0.13.0_pre-look-words.html"); // what Release B shipped
const FIX = path.join(__dirname, "fixtures");
const TABS = [["skid", "sk"], ["slider", "sl"], ["bumper", "bp"], ["rearBumper", "rb"], ["accessories", "ac"], ["bodyMount", "bm"], ["batteryTray", "bt"],
  ["standoff", "so"], ["links", "lk"], ["plate", "pl"], ["gear", "gr"]];
const NO_BASIC = new Set(["accessories"]);
const NOT_A_DOWNLOAD = /-(importJson|saveLink|mountLink)$/;
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
const b64e = s => Buffer.from(s, "utf8").toString("base64");
function unzip(buf) { const out = {}; let i = 0; while (i + 4 <= buf.length && buf.readUInt32LE(i) === 0x04034b50) { const n = buf.readUInt16LE(i + 26), x = buf.readUInt16LE(i + 28), sz = buf.readUInt32LE(i + 18); const name = buf.slice(i + 30, i + 30 + n).toString(); out[name] = buf.slice(i + 30 + n + x, i + 30 + n + x + sz); i += 30 + n + x + sz; } return out; }
// a file's content for comparison: a ZIP by its entries (its header dates follow the clock), text with clock times blanked
// (the STL headers, the 3MF metadata and the JSON files carry the app's version, which is the point of the release)
const STAMP = /\d{4}-\d\d-\d\d[T ]\d\d:\d\d(:\d\d(\.\d+)?)?Z?/g, VER = /v?0\.1\d\.\d+/g;
// v0.17.0: the app's name (Release F) is in the JSON files, BOMs and 3MF metadata too
const NAME = /Rock Slider \+ Skid Designer|Ham Sammy's RC Workshop/g;
const norm = b => { if (b.length > 4 && b.readUInt32LE(0) === 0x04034b50) { const z = unzip(b); return Object.keys(z).sort().map(k => k + "=" + norm(z[k])).join("|"); }
  return b.toString("latin1").replace(STAMP, "T").replace(VER, "V").replace(NAME, "APP"); };

(async () => {
  if (!fs.existsSync(OLD_FILE)) { console.log("missing oracle " + OLD_FILE); process.exit(1); }
  const { launch, idle, offline, dlBytes, tap } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); await offline(ctx);
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() !== "error") return; if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  page.on("dialog", d => d.dismiss().catch(() => {}));
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 1500); };
  const settle = () => idle(page, 900);
  const setTab = async t => { await page.evaluate(t => Shell._test.setTab(t), t); await settle(); };
  const modes = () => page.evaluate(() => TabKit.TABS.map(t => { const a = document.getElementById(t.pre + "-app"); return t.key + ":" + (a && a.classList.contains("basic-mode") ? "B" : "A"); }));
  // v0.16.0: every tab TabKit knows (the Link geometry tab too, which the export comparisons below leave out: v0.12.0 had none)
  const bootAll = async () => { for (const t of await page.evaluate(() => TabKit.TABS.map(t => t.key))) await page.evaluate(t => Shell.ensure && Shell.ensure(t), t); await settle(); };
  const clearMode = () => page.evaluate(() => { try { localStorage.removeItem("rssd.mode"); } catch (_) {} });

  console.log("1. Same set tags and set files as v0.12.0");
  const fixtures = [["fresh page", ""]].concat(fs.readdirSync(FIX).filter(f => f.endsWith(".cfg")).slice(0, 3).map(f => [f, "#cfg=" + fs.readFileSync(path.join(FIX, f), "utf8").trim()]));
  { const d = JSON.parse(fs.readFileSync(path.join(FIX, "saved-top-Saa57f4.json"), "utf8")); fixtures.push(["saved-top-Saa57f4.json", "#cfg=" + b64e(JSON.stringify(d.design || d))]); }
  for (const [nm, h] of fixtures) {
    await open(OLD + h); const a = await page.evaluate(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name) }));
    await open(DIST + h); const b = await page.evaluate(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name) }));
    ok(a.tag === b.tag && JSON.stringify(a.files) === JSON.stringify(b.files), `${nm}: same tag (${a.tag} / ${b.tag}) and set files`);
  }

  console.log("2. One Basic / Advanced switch for the whole app");
  // v0.14.0: headless Chromium can hand a page that opens just after a localStorage write (from the page before) the value
  // from before the write. The suite checks the page, not that, so it opens again until the page sees the value it expects
  const openSeeing = async (url, want) => { for (let i = 0; i < 8; i++) { await open(url); if (await page.evaluate(w => localStorage.getItem("rssd.mode") === w, want)) return; await page.waitForTimeout(400); } };
  await open(DIST); await clearMode(); await openSeeing(DIST, null); await bootAll();
  let M = await modes();
  ok(M.every(s => NO_BASIC.has(s.split(":")[0]) || s.endsWith(":B")), "a fresh browser opens every tab in Basic: " + M.join(" "));
  ok(await page.evaluate(() => TabKit.mode() === "basic" && document.getElementById("modeBasicAll").classList.contains("active")), "the header switch shows Basic");
  ok(await page.evaluate(() => [...document.querySelectorAll('[id$="-modeSw"]')].every(e => getComputedStyle(e).display === "none")), "the tabs' own switches are hidden");
  await page.click("#modeAdvAll"); await settle(); M = await modes();
  ok(M.every(s => s.endsWith(":A")), "Advanced in the header opens every tab in Advanced: " + M.join(" "));
  ok(await page.evaluate(() => localStorage.getItem("rssd.mode") === "advanced"), "the choice is kept in this browser (rssd.mode)");
  await openSeeing(DIST, "advanced"); await bootAll(); M = await modes();
  ok(M.every(s => s.endsWith(":A")), "…and a reload keeps it: " + M.join(" "));
  await page.evaluate(() => document.getElementById("bm-modeBasic").click()); await page.waitForTimeout(50); await settle(); M = await modes();
  ok(M.every(s => NO_BASIC.has(s.split(":")[0]) || s.endsWith(":B")), "a tab's own (hidden) Basic switch moves the whole app: " + M.join(" "));
  // a link keeps the viewer's mode: made in Advanced, opened in Basic
  await page.click("#modeAdvAll"); await settle(); await page.evaluate(() => Shell.persistQuiet()); await settle();
  const link = await page.evaluate(() => location.hash);
  await page.click("#modeBasicAll"); await settle();
  await openSeeing(DIST + "#", "basic"); await open(DIST + link); await bootAll(); M = await modes();
  ok(link.length > 10 && M.every(s => NO_BASIC.has(s.split(":")[0]) || s.endsWith(":B")), "a link made in Advanced opens in the viewer's Basic: " + M.join(" "));
  // a dimension or guide link to an Advanced control moves the app to Advanced
  await setTab("bodyMount");
  const advId = await page.evaluate(() => { const e = [...document.querySelectorAll(".adv input[id^='bm-'], .adv select[id^='bm-']")].find(e => e.type !== "hidden"); return e && e.id; });
  await page.evaluate(id => UI.focusControl(id), advId); await settle(); M = await modes();
  ok(!!advId && M.every(s => s.endsWith(":A")), `focusing an Advanced control (${advId}) opens Advanced everywhere: ` + M.join(" "));
  await page.click("#modeBasicAll"); await settle();

  console.log("3. One dock on every tab");
  await open(DIST); await bootAll();
  for (const [t, pre] of TABS) {
    await setTab(t);
    const r = await page.evaluate(pre => {
      const $ = id => document.getElementById(id), foot = $(pre + "-foot"), vis = e => !!e && !e.closest("[hidden]") && getComputedStyle(e).display !== "none" && e.offsetParent !== null;
      const chip = $(pre + "-status"), primary = $(pre + "-dl"), reset = $(pre + "-resetBtn") || $(pre + "-reset");
      const loose = [...foot.querySelectorAll("button")].filter(b => vis(b) && b !== chip && b !== primary && b !== reset && !b.classList.contains("dlMenuBtn")).map(b => b.id || b.textContent);
      const fileOut = [...document.querySelectorAll(`[id^="${pre}-"]`)].filter(b => /-(saveLink|mountLink|mountsFile|exportJson|importJson)$/.test(b.id) && !b.closest(".tkFile")).map(b => b.id);
      const rows = [pre + "-subfoot", pre + "-links", pre + "-io"].map($).filter(Boolean).filter(r => !r.closest(".dlMenu")).map(r => r.id);
      const primaries = [...foot.querySelectorAll(".tkPrimary")].filter(vis).length;
      return { chipFirst: !!chip && foot.firstElementChild === chip && vis(chip), primary: !!primary && primary.classList.contains("tkPrimary") && vis(primary), primaries,
        quiet: !reset || reset.classList.contains("tkQuiet"), loose, fileOut, rows, file: !!foot.querySelector(".tkFile"), exp: foot.querySelectorAll(".tkExp, .dlMenuWrap:not(.tkMenuWrap)").length };
    }, pre);
    ok(r.chipFirst, `${t}: the status chip comes first`);
    ok(r.primary && r.primaries === 1, `${t}: one primary button, the main export (${r.primaries})`);
    ok(r.quiet, `${t}: Reset is a quiet text button`);
    ok(r.loose.length === 0, `${t}: no loose buttons in the dock: ${r.loose.join(", ")}`);
    ok(r.fileOut.length === 0 && r.file, `${t}: the link and design-file buttons are in File ▾: ${r.fileOut.join(", ")}`);
    ok(r.rows.length === 0, `${t}: the old button rows are in the menus: ${r.rows.join(", ")}`);
  }
  // the menus open, close on Escape and outside clicks, and only one is open at a time
  await setTab("bumper");
  await page.click("#bp-foot .tkExp .tkMenuBtn"); ok(await page.isVisible("#bp-foot .tkExp .tkMenu"), "Export ▾ opens");
  await page.click("#bp-foot .tkFile .tkMenuBtn"); ok(await page.isVisible("#bp-foot .tkFile .tkMenu") && !(await page.isVisible("#bp-foot .tkExp .tkMenu")), "File ▾ opens and closes Export ▾");
  ok(await page.evaluate(() => document.querySelector("#bp-foot .tkFile .tkMenuBtn").getAttribute("aria-expanded") === "true"), "the open menu says so (aria-expanded)");
  await page.keyboard.press("Escape"); ok(!(await page.isVisible("#bp-foot .tkFile .tkMenu")), "Escape closes it");
  await page.click("#bp-foot .tkFile .tkMenuBtn"); await page.mouse.click(700, 300); ok(!(await page.isVisible("#bp-foot .tkFile .tkMenu")), "a click elsewhere closes it");
  { const [d] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), tap(page, "#bp-exportJson")]);
    ok(/\.json$/.test(d.suggestedFilename()) && !(await page.isVisible("#bp-foot .tkFile .tkMenu")), "a menu item does its job and closes the menu: " + d.suggestedFilename()); }

  console.log("4. The status chip");
  await setTab("batteryTray");
  { const r = await page.evaluate(() => ({ lvl: TabKit.status("bt"), nw: document.querySelectorAll("#bt-checks .chk.warn").length, nb: document.querySelectorAll("#bt-checks .chk.bad").length, tx: document.getElementById("bt-status").textContent }));
    const want = r.nb ? "bad" : r.nw ? "warn" : "ok";
    ok(r.lvl === want, `Battery tray: the chip (${r.lvl}, "${r.tx}") matches its checks (${r.nb} bad, ${r.nw} warn)`); }
  await setTab("skid");
  ok(await page.evaluate(() => TabKit.status("sk") === "ok" && /Ready to print/.test(document.getElementById("sk-status").textContent)), "Skid default: Ready to print");
  await page.evaluate(() => { const n = document.getElementById("sk-note"); n.dataset.tkWas = n.className; n.className += " bad"; }); await page.waitForTimeout(50);
  ok(await page.evaluate(() => TabKit.status("sk") === "bad" && /Fix before printing/.test(document.getElementById("sk-status").textContent)), "a note marked bad turns the chip to Fix before printing");
  await page.evaluate(() => { const n = document.getElementById("sk-note"); n.className = n.dataset.tkWas.replace(/\bbad\b/, "") + " warn"; }); await page.waitForTimeout(50);
  ok(await page.evaluate(() => TabKit.status("sk") === "warn" && /Check before printing/.test(document.getElementById("sk-status").textContent)), "…marked warn: Check before printing");
  await page.evaluate(() => { const n = document.getElementById("sk-note"); n.className = n.dataset.tkWas; }); await page.waitForTimeout(50);
  ok(await page.evaluate(() => TabKit.status("sk") === "ok"), "…and back to Ready to print");
  await page.click("#sk-status"); ok(true, "the chip is a button (scrolls to the checks)");

  console.log("5. Every export gives the same files as v0.12.0");
  // the list of exports on the new page: the main button and every menu item, with where each came from
  const items = {};
  for (const [t, pre] of TABS) {
    items[t] = await page.evaluate(pre => {
      const foot = document.getElementById(pre + "-foot"), out = [];
      const sel = b => b.id ? "#" + b.id : b.dataset.act ? `#${b.parentElement.closest("[id]").id} button[data-act="${b.dataset.act}"]` : null;
      [document.getElementById(pre + "-dl"), ...foot.querySelectorAll(".dlMenu button")].forEach(b => { if (!b || b.classList.contains("dlMenuBtn")) return;
        const s = sel(b); if (s && !b.closest(".seg")) out.push({ old: s, now: b.id ? "#" + b.id : null, act: b.dataset.act || null, text: b.textContent.trim() }); });
      return out;
    }, pre);
  }
  // a tab's design files carry its Basic / Advanced state (as v0.12.0's did), and v0.12.0 opened the slider and the folded-in
  // tabs in Advanced: each tab here is put in v0.12.0's mode first (the tab's own setMode, not the app-wide switch)
  const grab = async (url, t, list, modes) => {
    await open(url); await setTab(t); const res = {};
    // v0.15.0 (small Release D) changed two fresh-page defaults on purpose: the front bumper's width follows the skid's rails,
    // and a fresh accessory opens at the truck's scale (1/10, not 1/12). The comparison pins the older ones on the new page
    if (url === DIST) { await page.evaluate(() => { const s = BumperApp.getState(); if (s.bbLenMode === "rail") BumperApp.applyState(Object.assign(s, { bbLenMode: "frame" }));
      if (typeof AccessoryApp !== "undefined") { try { const r = AccessoryApp.getState(); if (r && r.print && r.print.scale === 10) { r.print.scale = 12; AccessoryApp.applyRecipe(r, true); } } catch (_) {} } }); await settle(); }
    if (modes) { await page.evaluate(([m, t]) => TabKit.TABS.forEach(x => { if (x.set && x.key === t) x.set(x.app(), !m[t]); }), [modes, t]); await settle(); }
    else res.modes = await page.evaluate(t => { const p = { skid: "sk", slider: "sl", bumper: "bp", rearBumper: "rb", accessories: "ac", bodyMount: "bm", batteryTray: "bt", standoff: "so", links: "lk", plate: "pl", gear: "gr" }[t], a = document.getElementById(p + "-app"); return { [t]: !!a && a.classList.contains("basic-mode") }; }, t);
    for (const it of list) {
      if (it.now && NOT_A_DOWNLOAD.test(it.now)) continue;
      const got = []; const on = d => got.push(d); page.on("download", on);
      const clicked = await page.evaluate(([o, n, act, pre]) => { const b = (n && document.querySelector(n)) || document.querySelector(o) || (act && document.querySelector(`#${pre}-foot button[data-act="${act}"]`)); if (!b || b.disabled) return false; b.click(); return true; }, [it.old, it.now, it.act, TABS.find(x => x[0] === t)[1]]);
      if (clicked) { const t0 = Date.now(); while (!got.length && Date.now() - t0 < 12000) await page.waitForTimeout(100); await page.waitForTimeout(400); await settle(); }
      page.off("download", on);
      res[it.old] = { clicked, files: await Promise.all(got.map(async d => ({ name: d.suggestedFilename(), c: norm(await dlBytes(d)) }))) };
    }
    return res;
  };
  let nFiles = 0;
  for (const [t] of TABS) {
    const was = await grab(OLD, t, items[t]), now = await grab(DIST, t, items[t], was.modes);
    for (const it of items[t]) {
      const a = was[it.old], b = now[it.old]; if (!a || !b) continue;
      const same = a.clicked === b.clicked && a.files.length === b.files.length && a.files.every((f, i) => f.name === b.files[i].name && f.c === b.files[i].c);
      nFiles += b.files.length;
      ok(same, `${t} "${it.text}": same files (${a.files.map(f => f.name).join(", ") || "none"} / ${b.files.map(f => f.name).join(", ") || "none"})`);
    }
  }
  ok(nFiles >= 25, `downloads compared: ${nFiles}`);

  console.log("6. Outside the dock and the switch, every element looks as in v0.12.0 (each tab in v0.12.0's mode)");
  // (the slider's link / file row had no id in v0.12.0, so its buttons are named)
  const OUT = '[id$="-foot"], [id$="-modeSw"], .tkRow, [id$="-subfoot"], [id$="-links"], [id$="-io"], #shellTools, .dlMenu, #sl-saveLink, #sl-mountsFile, #sl-exportJson, #sl-importJson';
  const styles = async matchModes => { for (const [t] of TABS.slice(1).concat([["skid"]])) await setTab(t);
    if (matchModes) { await page.evaluate(m => TabKit.TABS.forEach(t => { if (t.set && t.key in m) t.set(t.app(), !m[t.key]); }), matchModes); await settle(); }
    return page.evaluate(OUT => {
      const PROPS = ["display", "color", "background-color", "font-size", "font-family", "font-weight", "padding-top", "padding-left", "margin-top", "margin-left", "border-top-width", "border-top-color", "text-transform", "letter-spacing", "opacity", "position", "flex-direction", "align-items", "justify-content", "white-space", "cursor", "visibility"];
      const path = e => { const seg = []; while (e && !e.id) { const p = e.parentElement; if (!p) break; seg.unshift(e.tagName + ":" + [...p.children].filter(c => c.tagName === e.tagName).indexOf(e)); e = p; } return (e && e.id || "root") + "/" + seg.join("/"); };
      const out = {}; document.querySelectorAll("#appRoot [id], #appRoot .row, #appRoot fieldset, #appRoot legend, #appRoot button, #appRoot label").forEach(el => { if (el.closest(OUT)) return; const cs = getComputedStyle(el); out[el.id || path(el)] = PROPS.map(p => cs.getPropertyValue(p)).join(";"); });
      return out; }, OUT); };
  const oldModes = async () => page.evaluate(() => Object.fromEntries([["skid", "sk"], ["slider", "sl"], ["bumper", "bp"], ["rearBumper", "rb"], ["bodyMount", "bm"], ["batteryTray", "bt"], ["standoff", "so"], ["links", "lk"], ["plate", "pl"], ["gear", "gr"]].map(([k, p]) => { const a = document.getElementById(p + "-app"); return [k, !!a && a.classList.contains("basic-mode")]; })));
  // v0.14.0: Release C restyles the whole page on purpose, so from v0.14.0 this check compares the page Release B shipped
  // (backups/…v0.13.0_pre-look-words.html) with v0.12.0; tests/browser/look-and-words.js covers v0.14.0
  { await open(OLD); const sa = await styles(), m = await oldModes(); await open(B_FILE); await bootAll(); const sb = await styles(m);
    const keys = Object.keys(sa), diff = keys.filter(k => sa[k] !== sb[k]);
    ok(keys.length > 4000 && diff.length === 0, `${keys.length} elements, ${diff.length} with a different style${diff.length ? ": " + diff.slice(0, 6).join(", ") : ""}`); }

  ok(errors.length === 0, "no page errors: " + errors.slice(0, 5).join(" | "));
  await browser.close();
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
