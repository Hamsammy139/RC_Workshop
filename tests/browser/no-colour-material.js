#!/usr/bin/env node
/*
 * v0.24.0 (Remove_Colour_and_Material_Options_Spec.md §10, "v240"): no colour or material options anywhere but the License
 * plate's four colours, and nothing else moved. On a fresh page (Advanced, ?print=1), against the v0.23.0 backup in the same run:
 *  1. No select, input or row on any tab whose id or label names a material, filament, colour or tint (but the plate's four
 *     colours and the weld export's option text); no option text that names a filament (but the Mud flaps checkbox).
 *  2. The Plate's four pickers are there and change the 3MF's <basematerials> colours.
 *  3. The fresh-page set tag (with each bumper), every accessory tag, the Flatbed's set ID and every other tab's tag are v0.23.0's.
 *  4. Every export at the defaults is v0.23.0's, byte for byte past the header (STLs; 3MF models; the STLs inside ZIPs). The
 *     Flatbed's names lose their material token, nothing else.
 *  5. Older designs load with no page error, and a save has no retired key: the saved fixtures and links, a bumper with
 *     bpMat PACF, an accessory with a red cooler body and a blue gate, a Flatbed recipe with ASA and a PC rack (shrink 0.5 and
 *     fit 0.35 now, so its deck is v0.23.0's ASA deck), a battery tray with material and filament price.
 *  6. Identify a file still reads names that end in a material (_PETG, _PA6CF, the rail saddle's _PETG and the brace's _NYLON).
 *   node tests/browser/no-colour-material.js
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const OLDF = path.join(ROOT, "backups", "rock_slider_skid_designer_v0.23.0_pre-no-colour-material.html"), OLD = "file://" + OLDF;
const FIX = path.join(__dirname, "fixtures");
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
const RETIRED = /"(material|filamentPrice|filaDiam|bpMat|tint|color|c_[A-Za-z]+)"\s*:/;
const TABS = ["skid", "slider", "bumper", "rearBumper", "flatbed", "accessories", "bodyMount", "batteryTray", "standoff", "links", "geometry", "plate", "gear", "railSaddle"];

(async () => {
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); await offline(ctx, { oldMount: true });
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() !== "error") return; if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 90000 }); await idle(page, 800); };
  const settle = async (ms = 700) => { await idle(page, ms); };
  const setTab = async t => { await page.evaluate(t => Shell._test.setTab(t), t); await settle(1200); };
  const ev = (fn, arg) => page.evaluate(fn, arg);

  // in the page: a signature per exported file (STL past its 80-byte header; a 3MF's model without the app name; ZIP entries the same way)
  const SIG = () => { if (window.__sig) return;
    const unzip = u8 => { const out = {}, dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let o = 0;
      while (o + 30 <= u8.length && dv.getUint32(o, true) === 0x04034b50) { const n = dv.getUint16(o + 26, true), x = dv.getUint16(o + 28, true), sz = dv.getUint32(o + 18, true);
        out[new TextDecoder().decode(u8.slice(o + 30, o + 30 + n))] = u8.slice(o + 30 + n + x, o + 30 + n + x + sz); o += 30 + n + x + sz; } return out; };
    const u8 = d => typeof d === "string" ? new TextEncoder().encode(d) : d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
    const hex = async b => [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].slice(0, 8).map(x => x.toString(16).padStart(2, "0")).join("");
    const one = async (name, b) => {
      if (/\.stl$/i.test(name)) return b.length > 84 ? hex(b.slice(80)) : "empty";
      if (/\.model$/i.test(name)) return hex(new TextEncoder().encode(new TextDecoder().decode(b).replace(/<metadata name="Application">[^<]*<\/metadata>/, "")));
      return null; };
    window.__sig = async files => { const out = [];
      for (const f of files || []) { if (!f.data) continue; const b = f.data instanceof Blob ? new Uint8Array(await f.data.arrayBuffer()) : u8(f.data);
        if (/\.(3mf|zip)$/i.test(f.name)) { const z = unzip(b); for (const k of Object.keys(z).sort()) { const s = await one(k, z[k]); if (s) out.push(f.name + "/" + k + " " + s); } }
        else { const s = await one(f.name, b); if (s) out.push(f.name + " " + s); } }
      return out; }; };
  const filesOf = t => ev(async t => {
    const F = { skid: () => Shell._test.setFiles(), slider: () => Shell._test.setFiles(), bumper: () => BumperApp.files(false), rearBumper: () => RearBumperApp.files(false),
      flatbed: () => FlatbedApp.files(false), accessories: () => AccessoryApp.files(false), bodyMount: () => BodyMountApp.files(false), batteryTray: () => BatteryTrayApp.files(false),
      standoff: () => StandoffApp.files(false), links: () => LinksApp.files(false), geometry: () => [], plate: () => PlateApp.files(false), gear: () => GearApp.files(false), railSaddle: () => RailSaddleApp.files(false) };
    return __sig(await F[t]()); }, t);
  const tagOf = t => ev(t => ({ skid: () => Shell._test.tag(), slider: () => Shell._test.tag(), bumper: () => Shell.tagIncl("bumper"), rearBumper: () => Shell.tagIncl("rearBumper"),
    flatbed: () => FlatbedApp.tag(), accessories: () => AccessoryApp.atag(), bodyMount: () => BodyMountApp.mtag(), batteryTray: () => BatteryTrayApp.ttag(),
    standoff: () => StandoffApp.tag(), links: () => LinksApp.tag(), geometry: () => GeometryApp.tag(), plate: () => PlateApp.tag(), gear: () => GearApp.tag(), railSaddle: () => RailSaddleApp.tag() })[t](), t);
  const accItems = () => ev(() => [...document.querySelectorAll("#ac-modTabs button[data-mod]")].map(b => b.dataset.mod));
  const accPick = async m => { await page.click(`#ac-modTabs button[data-mod="${m}"]`); await settle(1500); };
  const MAT_TOK = /_(PLA|PETG|ASA|ABS|PC|PA6-CF|TPU95A)(?=\.stl)/;

  // ---- one pass over a page: every tab's tag and file signatures, every accessory item's tag and files ----
  async function survey(url) {
    await open(url); await page.evaluate(SIG); const out = { tabs: {}, acc: {} };
    for (const t of TABS) { await setTab(t); out.tabs[t] = { tag: await tagOf(t), files: await filesOf(t) }; }
    await setTab("accessories");
    for (const m of await accItems()) { await accPick(m); out.acc[m] = { tag: await tagOf("accessories"), files: await filesOf("accessories") }; }
    return out;
  }

  if (!fs.existsSync(OLDF)) { ok(false, "the v0.23.0 backup page is missing: " + OLDF); await browser.close(); return finish(); }

  console.log("3–4. Tags and exports at the defaults: v0.23.0's");
  const A = await survey(OLD), B = await survey(DIST);
  for (const t of TABS) {
    const a = A.tabs[t], b = B.tabs[t];
    ok(a.tag === b.tag, `${t}: tag ${b.tag} (v0.23.0 ${a.tag})`);
    // v0.36.0: the headache rack, the plate bracket and the battery tray print another way up now, so only their names are compared
    const NEW = /_headache_|_plate_bracket_|_batterytray_/, own = L => L.map(s => NEW.test(s) ? s.split(" ")[0] : s);
    const af = own(t === "flatbed" ? a.files.map(s => s.replace(MAT_TOK, "")) : a.files); b.files = own(b.files);
    ok(af.length === b.files.length && JSON.stringify(af) === JSON.stringify(b.files), `${t}: ${b.files.length} exports byte for byte as v0.23.0${t === "flatbed" ? " (less the material in the names)" : ""}${JSON.stringify(af) === JSON.stringify(b.files) ? "" : ": " + b.files.filter(x => !af.includes(x)).slice(0, 2).join(" | ")}`);
  }
  const ADDED = ["toolbox", "roofrack", "netting"]; // items newer than v0.23.0 (toolbox: v0.60.0) have nothing to compare with
  const items = Object.keys(B.acc).filter(m => !ADDED.includes(m));
  ok(items.length >= 20 && items.every(m => A.acc[m]), `the accessory items are v0.23.0's (${items.length})`);
  let accSame = 0; for (const m of items) { const a = A.acc[m], b = B.acc[m]; if (a && a.tag === b.tag && JSON.stringify(a.files) === JSON.stringify(b.files)) accSame++; else ok(false, `accessory ${m}: tag ${b.tag} (v0.23.0 ${a && a.tag}) or its files differ`); }
  ok(accSame === items.length, `${accSame} / ${items.length} accessory items: the same tag, STL, 3MF models and split STLs as v0.23.0`);

  console.log("1. No colour or material controls (Advanced, ?print=1)");
  await open(DIST + "?print=1"); await page.evaluate(SIG);
  await ev(() => { const b = document.getElementById("modeAdvAll"); if (b) b.click(); }); await settle();
  for (const t of TABS) await setTab(t);
  await setTab("accessories"); for (const m of await accItems()) await accPick(m);
  const scan = await ev(() => {
    const KEEP = new Set(["pl-plateColor", "pl-textColor", "pl-borderColor", "pl-ornamentColor", "fb-f-weld-export"]), WORD = /material|filament|colou?r|tint/i;
    const bad = [];
    for (const e of document.querySelectorAll("select, input, .row")) {
      const id = e.id || "", lab = e.matches(".row") ? ((e.querySelector("label, .nlab") || {}).textContent || "") : ((e.labels && e.labels[0] && e.labels[0].textContent) || "");
      const inner = e.matches(".row") ? [...e.querySelectorAll("select, input")].map(x => x.id) : [id];
      if (inner.some(i => KEEP.has(i)) || KEEP.has(id)) continue;
      if (/^(modeBasicAll|modeAdvAll)$/.test(id) || e.closest("#themePop, .themeMenu, [data-theme-picker]")) continue; // the app's theme picker stays (D1)
      if (/Material above top hole|filament-pin hinges/.test(lab)) continue; // geometry words, not a material choice
      if (WORD.test(id) || WORD.test(lab)) bad.push(id || lab.trim().slice(0, 40));
    }
    const FIL = /\b(PLA|PETG|ABS|ASA|PA6-CF|PA-CF|Nylon|TPU)\b|\bPC\b/;
    const opts = [...document.querySelectorAll("option")].filter(o => FIL.test(o.textContent)).map(o => (o.parentElement.id || "?") + ": " + o.textContent.trim().slice(0, 40));
    const mud = [...document.querySelectorAll("label, .row")].some(l => /Mud flaps \(TPU\)/.test(l.textContent));
    return { bad: [...new Set(bad)], opts, mud };
  });
  ok(scan.bad.length === 0, `no colour, material, filament or tint control or row (${scan.bad.slice(0, 8).join(", ")})`);
  ok(scan.opts.length === 0, `no option names a filament (${scan.opts.slice(0, 6).join(" | ")})`);

  console.log("2. The Plate keeps its four colours");
  await setTab("plate");
  const plate = await ev(async () => {
    const ids = ["plateColor", "textColor", "borderColor", "ornamentColor"], have = ids.every(i => !!document.getElementById("pl-" + i));
    const model = async () => { const f = PlateApp.files(false).find(x => /\.3mf$/.test(x.name)); if (!f) return "";
      const u8 = f.data instanceof Blob ? new Uint8Array(await f.data.arrayBuffer()) : f.data instanceof Uint8Array ? f.data : new Uint8Array(f.data.buffer || f.data);
      return new TextDecoder("latin1").decode(u8); };
    const before = await model(); const el = document.getElementById("pl-plateColor"); el.value = "#123456"; el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true }));
    await Shell.whenIdle(); await new Promise(r => setTimeout(r, 600));
    const after = await model(); return { have, changed: before !== after && /#123456/i.test(after) && !/#123456/i.test(before) };
  });
  ok(plate.have, "the Plate's four colour pickers are there");
  ok(plate.changed, "the plate colour reaches the 3MF's <basematerials>");

  console.log("5. Older designs load, and save without the retired keys");
  const fx = fs.readdirSync(FIX).filter(f => /^saved-.*\.json$|\.cfg$/.test(f));
  for (const f of fx) {
    await open(DIST); const t = fs.readFileSync(path.join(FIX, f), "utf8").trim(), e0 = errors.length;
    const r = await ev(([t, f]) => Shell.importText(/\.cfg$/.test(f) && !/^#|cfg=/.test(t) ? "#cfg=" + t : t, f), [t, f]); await settle(1200);
    const saved = await ev(() => Shell.designFile("set").text);
    ok(r && r.ok !== false && errors.length === e0 && !RETIRED.test(saved), `${f}: loads (${r && r.msg ? r.msg.slice(0, 60) : "ok"}) and saves with no retired key${RETIRED.test(saved) ? " (" + saved.match(RETIRED)[0] + ")" : ""}`);
  }
  await open(DIST);
  { // a bumper with bpMat PACF: the default twin (same tag), and the save drops it
    const r = await ev(async () => { const f = Shell.designFile("bumper"), tag0 = Shell.tagIncl("bumper"), o = JSON.parse(f.text); o.design.bpMat = "PACF";
      const res = Shell.importText(JSON.stringify(o), "b.json", document.getElementById("bp-ioMsg")); await Shell.whenIdle();
      return { ok: res.ok !== false, same: Shell.tagIncl("bumper") === tag0, saved: Shell.designFile("bumper").text }; });
    ok(r.ok && r.same && !/bpMat/.test(r.saved), "a bumper saved with bpMat PACF loads as the default (same tag) and saves without it");
  }
  await setTab("accessories");
  { // a red cooler body and a blue gate
    const r = await ev(async () => { const out = {};
      for (const [mod, key, v] of [["cooler", "c_body", "red"], ["gate", "color", "blue"]]) {
        const R = JSON.parse(JSON.stringify(AccessoryApp.getState())); R.module = mod; AccessoryApp.applyRecipe(R); await Shell.whenIdle();
        const tag0 = AccessoryApp.atag(), R2 = JSON.parse(JSON.stringify(AccessoryApp.getState())); R2[mod].mount[key] = v; R2.print.material = "ASA";
        AccessoryApp.applyRecipe(R2); await Shell.whenIdle();
        out[mod] = { same: AccessoryApp.atag() === tag0, clean: !/"(c_[a-z]+|color|material)"\s*:/.test(JSON.stringify(AccessoryApp.getState())) }; }
      return out; });
    ok(r.cooler && r.cooler.same && r.cooler.clean, "an accessory with a red cooler body and ASA: the default's tag, saved without the keys");
    ok(r.gate && r.gate.same && r.gate.clean, "a blue gate dome: the default's tag, saved without its colour");
  }
  { // a flatbed recipe with ASA and a PC rack: shrink 0.5 and fit 0.35, so the deck is v0.23.0's ASA deck
    const deckOf = async () => { await setTab("flatbed");
      await ev(() => { const r = JSON.parse(JSON.stringify(FlatbedApp.getState())); r.print.material = "ASA"; r.rack.material = "PC"; FlatbedApp.applyState(r); }); await settle(2500);
      return ev(async () => { const st = FlatbedApp.getState(); return { st, files: await __sig(FlatbedApp.files(false)) }; }); };
    await open(OLD); await page.evaluate(SIG); const a = await deckOf();
    await open(DIST); await page.evaluate(SIG); const b = await deckOf();
    const deck = l => l.filter(s => /_deck_/.test(s)).map(s => s.replace(MAT_TOK, "").replace(/^FB[0-9a-z]{6}/, "FB"));
    ok(b.st.print.shrink === 0.5 && b.st.mnt.fit === 0.35 && !RETIRED.test(JSON.stringify(b.st)), `the ASA recipe now carries shrink ${b.st.print.shrink} % and fit ${b.st.mnt.fit} mm, and no material key`);
    ok(deck(a.files).length > 0 && JSON.stringify(deck(a.files)) === JSON.stringify(deck(b.files)), `its deck is v0.23.0's ASA deck (${deck(b.files).length} files)`);
  }
  { // a battery tray with material and filament price
    await setTab("batteryTray");
    const r = await ev(async () => { const s = Object.assign({}, BatteryTrayApp.getState(), { material: "abs", filamentPrice: 30 }); const okk = BatteryTrayApp.applyState(s); await Shell.whenIdle();
      return { ok: okk, clean: !/material|filamentPrice/.test(JSON.stringify(BatteryTrayApp.getState())) }; });
    ok(r.ok && r.clean, "a battery tray with material and filament price loads and saves without them");
  }

  console.log("6. Identify a file still reads names that end in a material");
  { const id = await ev(() => { const sk = Shell._test.skidFile(), sl = Shell._test.sliderFile("L");
      return [sk.replace(/\.stl$/, "_PETG.stl"), sl.replace(/\.stl$/, "_PA6CF.stl"), "M63d81d_railsaddle_LRpair_y3.2_x5.1_z75.9_PETG" + ".stl", "M965761_bodymount_brace_NYLON_x0_y0_z25" + ".stl"] // (split, so the publish check doesn't read them as reference files)
      .map(n => { const r = parseExportName(n); return r.ok ? describeTokens(r).map(p => p.join("=")).join(";") : "no"; }); });
    ok(/Material=PETG/.test(id[0]) && /Material=PA6CF/.test(id[1]) && /Material=PETG/.test(id[2]) && /Material=NYLON/.test(id[3]), "older names read back with their material: " + id.map(s => s.slice(0, 50)).join(" | "));
  }

  ok(errors.length === 0, `no page errors (${errors.slice(0, 3).join(" | ")})`);
  await browser.close();
  finish();
})().catch(e => { console.error(e); process.exit(1); });
function finish() { console.log(`\n${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0); }
