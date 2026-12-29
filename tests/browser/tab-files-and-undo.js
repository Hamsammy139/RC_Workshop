#!/usr/bin/env node
/*
 * v0.5.2 browser checks: the same file and undo tools on every design tab (Skid, Slider, Bumper, Accessories).
 *   1. every tab has Reset, Copy link to this build, Export JSON, Import JSON… (same labels and help) and a message line
 *   2. Reset + Undo on every tab (Undo puts the design and the set tag back)
 *   3. presets / quick builds offer Undo on every tab; an edit takes the Undo away
 *   4. Export JSON → change → Import JSON round trip on every tab; files from one tab load from any other
 *   5. the bumper's mounts file, the Assembly's Bumper option, the real file picker, older accessory recipe files
 *   6. a .json dropped anywhere is imported; another file is refused and the page stays
 *   7. Slider Expand all / Collapse all; the set tag is left alone throughout; no page errors
 * Needs Playwright + Chromium:  node tests/browser/tab-files-and-undo.js
 */
"use strict";
const path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };

(async () => {
  const { launch, idle, offline, dlBytes } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); await offline(ctx);
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { if (m.type() !== "error") return; const t = m.text(); if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  await page.goto(DIST, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 });
  const settle = (ms) => idle(page, ms || 1200);
  await settle(800);
  const tab = async t => { await page.evaluate(t => Shell._test.setTab(t), t); await settle(600); };
  const st = () => page.evaluate(() => ({ tag: Shell._test.tag(), skid: JSON.stringify(SkidApp.getState()), slider: JSON.stringify(SliderApp.designState()),
    bumper: JSON.stringify(BumperApp.designState()), acc: JSON.stringify(AccessoryApp.getState()), atag: AccessoryApp.atag() }));
  const msg = id => page.evaluate(id => { const e = document.getElementById(id); return { text: e.textContent, undo: !!e.querySelector(".undoImport") }; }, id);
  const undo = async id => { await page.evaluate(id => document.querySelector(`#${id} .undoImport`).click(), id); await settle(1500); };
  const setv = (id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, [id, v]);
  const pick = (id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("change", { bubbles: true })); }, [id, v]);
  const download = async sel => { const [d] = await Promise.all([page.waitForEvent("download"), require("./helpers.js").tap(page, sel)]); return { name: d.suggestedFilename(), text: (await dlBytes(d)).toString() }; };
  const TABS = { skid: "sk", slider: "sl", bumper: "bp", accessories: "ac" };
  const s0 = await st();

  console.log("1. The same tools on every tab");
  for (const [t, p] of Object.entries(TABS)) {
    const r = await page.evaluate(p => { const q = id => document.getElementById(id);
      const reset = q(p + "-resetBtn") || q(p + "-reset"), imp = q(p + "-importJson");
      return { reset: reset && reset.textContent.trim(), link: q(p + "-saveLink") && q(p + "-saveLink").textContent.trim(), exp: q(p + "-exportJson") && q(p + "-exportJson").textContent.trim(),
        imp: imp && imp.textContent.trim(), impTitle: imp && imp.title, msg: !!q(p + "-ioMsg") }; }, p);
    ok(r.reset === "Reset" && r.link === "Copy link to this build" && r.exp === "Export JSON" && r.imp === "Import JSON…" && r.msg, `${t}: Reset · Copy link to this build · Export JSON · Import JSON… · message line (${JSON.stringify(r)})`);
    ok(/skid, slider, bumper, accessory or a whole set/.test(r.impTitle || ""), `${t}: Import JSON… takes any design file`);
  }
  ok(await page.evaluate(() => !document.getElementById("ac-undoBtn") && !document.getElementById("ac-saveRecipe") && !document.getElementById("ac-importBtn")), "Accessories: its own Undo / Save recipe / Import… buttons are gone (the shared ones replace them)");
  ok(await page.evaluate(() => !!document.getElementById("bp-mountsFile") && [...document.querySelectorAll("#as-mountsWhich option")].some(o => o.value === "bumper")), "Bumper: Download mounts (.json); the Assembly's mounts list has Bumper");

  console.log("2. Reset + Undo on every tab");
  // skid
  await tab("skid"); await setv("sk-lenX", 60); await settle(); const sk1 = await st();
  await page.click("#sk-resetBtn"); await settle(1500); let m = await msg("sk-ioMsg"), a = await st();
  ok(/Reset the skid/.test(m.text) && m.undo && a.skid !== sk1.skid, `skid Reset: "${m.text}"`);
  await undo("sk-ioMsg"); a = await st(); ok(a.skid === sk1.skid && a.tag === sk1.tag, "skid Undo: the 60 mm skid and its tag are back");
  // slider
  await tab("slider"); await setv("sl-sliderLength", 200); await settle(1800); const sl1 = await st();
  await page.click("#sl-reset"); await settle(1800); m = await msg("sl-ioMsg"); a = await st();
  ok(/Reset the slider/.test(m.text) && m.undo && a.slider !== sl1.slider, `slider Reset: "${m.text}"`);
  await undo("sl-ioMsg"); await settle(1800); a = await st(); ok(a.slider === sl1.slider && a.tag === sl1.tag, "slider Undo: the 200 mm slider and its tag are back");
  // bumper
  await tab("bumper"); await page.selectOption("#bp-quick", "expedition"); await page.click("#bp-quickGo"); await settle(1800); const bp1 = await st();
  await page.click("#bp-resetBtn"); await settle(1500); m = await msg("bp-ioMsg"); a = await st();
  ok(/Reset the bumper/.test(m.text) && m.undo && a.bumper === s0.bumper, `bumper Reset gives the fresh page's bumper: "${m.text}"`);
  await undo("bp-ioMsg"); a = await st(); ok(a.bumper === bp1.bumper && a.tag === bp1.tag, "bumper Undo: the expedition bumper is back; the set tag never moved (not in the set)");
  // accessories
  await tab("accessories"); const xIn = [await page.$("#ac-f-size-x")]; await xIn[0].fill("12"); await xIn[0].dispatchEvent("change"); await settle(1800); const ac1 = await st();
  await page.click("#ac-reset"); await settle(1800); m = await msg("ac-ioMsg"); a = await st();
  ok(/Reset the block/.test(m.text) && m.undo && a.atag === s0.atag, `accessory Reset gives the standard block: "${m.text}"`);
  await undo("ac-ioMsg"); await settle(1800); a = await st(); ok(a.atag === ac1.atag && a.tag === ac1.tag, "accessory Undo: the 12 in block is back; the set tag never moved");

  console.log("3. Presets and quick builds offer Undo; an edit takes it away");
  await tab("skid"); await setv("sk-lenX", 58); await settle(); const sk2 = await st();
  await pick("sk-presetBody", "default"); await settle(1500); m = await msg("sk-ioMsg"); a = await st();
  ok(/Applied the .* preset/.test(m.text) && m.undo && a.skid !== sk2.skid, `skid preset: "${m.text}"`);
  await undo("sk-ioMsg"); a = await st(); ok(a.skid === sk2.skid, "skid preset Undo: the 58 mm skid is back");
  await tab("slider"); const sl2 = await st(); const qv = await page.evaluate(() => [...document.getElementById("sl-quickBuild").options].find(o => /Tapered Rail/.test(o.text)).value);
  await pick("sl-quickBuild", qv); await settle(1800); m = await msg("sl-ioMsg");
  ok(/Applied the .* quick build/.test(m.text) && m.undo, `slider quick build: "${m.text}"`);
  await undo("sl-ioMsg"); await settle(1800); a = await st(); ok(a.slider === sl2.slider && a.tag === sl2.tag, "slider quick build Undo: the slider and tag are back");
  await tab("bumper"); await page.selectOption("#bp-quick", "baja"); await page.click("#bp-quickGo"); await settle(1800); m = await msg("bp-ioMsg");
  ok(/Applied the High-clearance/.test(m.text) && m.undo, `bumper quick build: "${m.text}"`);
  await setv("bp-bfW", 180); await settle(2500); m = await msg("bp-ioMsg");
  ok(!m.undo, "an edit after the quick build takes the Undo link away");
  await tab("accessories"); const ac2 = await st();
  const presetSel = await page.evaluate(() => { const s = [...document.querySelectorAll("#ac-pbody select")].find(x => x.options.length > 3 && [...x.options].some(o => /stretcher/i.test(o.textContent))); if (!s) return null; s.id = s.id || "ac-presetSelT"; return { id: s.id, v: [...s.options].find(o => o.value !== s.value).value }; });
  if (presetSel) { await pick(presetSel.id, presetSel.v); await settle(1800); m = await msg("ac-ioMsg");
    ok(/Applied the .* preset/.test(m.text) && m.undo, `accessory preset: "${m.text}"`);
    await undo("ac-ioMsg"); await settle(1800); a = await st(); ok(a.atag === ac2.atag, "accessory preset Undo: the block is back"); }
  else ok(false, "accessory preset select found");

  console.log("4. Export JSON → change → Import JSON on every tab, and across tabs");
  await tab("bumper"); await page.selectOption("#bp-quick", "ranch"); await page.click("#bp-quickGo"); await settle(1800); const bpR = await st();
  const files = {};
  for (const [t, p] of Object.entries(TABS)) { await tab(t); files[t] = await download(`#${p}-exportJson`);
    const o = JSON.parse(files[t].text); ok(o.format === "rssd-design" && o.kind === (t === "accessories" ? "accessory" : t) && /\.json$/.test(files[t].name), `${t}: Export JSON → ${files[t].name} (kind ${o.kind})`); }
  ok(!!JSON.parse(files.accessories.text).recipe, "the accessory file keeps the recipe under \"recipe\" (the standalone generator reads it)");
  const before = await st();
  await tab("skid"); await setv("sk-lenX", 55); await settle();
  await tab("slider"); await setv("sl-sliderLength", 180); await settle(1800);
  await tab("bumper"); await page.click("#bp-resetBtn"); await settle(1500);
  await tab("accessories"); await page.click("#ac-reset"); await settle(1800);
  for (const [t, p] of Object.entries(TABS)) { await tab(t);
    const r = await page.evaluate(([txt, id]) => Shell.importText(txt, "file.json", document.getElementById(id)), [files[t].text, p + "-ioMsg"]); await settle(1800);
    m = await msg(p + "-ioMsg"); ok(r.ok && m.undo, `${t}: Import JSON loads its own file ("${m.text.slice(0, 70)}…")`); }
  a = await st(); ok(a.skid === before.skid && a.slider === before.slider && a.bumper === before.bumper && a.atag === before.atag && a.tag === before.tag, "after the four imports every tab is as exported (and the set tag too)");
  // across tabs: the bumper file from the Skid tab, a skid file from the Bumper tab, an accessory file from the Slider tab
  await tab("bumper"); await page.click("#bp-resetBtn"); await settle(1500);
  await tab("skid"); let r = await page.evaluate(t => Shell.importText(t, "bumper.json", document.getElementById("sk-ioMsg")), files.bumper.text); await settle(1800);
  a = await st(); ok(r.ok && a.bumper === bpR.bumper && /front bumper/.test(r.msg) && a.skid === before.skid, `a bumper file from the Skid tab loads the bumper only: "${r.msg}"`);
  await undo("sk-ioMsg"); a = await st(); ok(a.bumper === s0.bumper, "its Undo puts the reset bumper back");
  await tab("bumper"); r = await page.evaluate(t => Shell.importText(t, "skid.json", document.getElementById("bp-ioMsg")), files.skid.text); await settle(1500);
  ok(r.ok && /the skid/.test(r.msg), `a skid file from the Bumper tab loads the skid: "${r.msg}"`);
  await tab("slider"); r = await page.evaluate(t => Shell.importText(t, "acc.json", document.getElementById("sl-ioMsg")), files.accessories.text); await settle(1800);
  ok(r.ok && /accessory/.test(r.msg), `an accessory file from the Slider tab: "${r.msg}"`);
  // a set file carries the bumper; an older accessory recipe file still loads
  await tab("bumper"); r = await page.evaluate(t => Shell.importText(t, "old.json", document.getElementById("bp-ioMsg")), JSON.stringify({ app: "Rock Slider + Skid Designer", version: "0.5.1", accessoryTag: "A000000", recipe: JSON.parse(files.accessories.text).recipe }));
  ok(r.ok, "a v0.5.0–0.5.1 accessory recipe file (Save recipe) still loads");
  r = await page.evaluate(() => Shell.importText(JSON.stringify({ format: "rssd-design", formatVersion: 1, kind: "bumper", design: { foo: 1 } }), "bad.json", document.getElementById("bp-ioMsg")));
  ok(!r.ok && /no bumper/.test(r.msg), `a bumper file with no bumper in it is refused: "${r.msg}"`);

  console.log("5. Mounts file, file picker");
  await page.evaluate(t => Shell.importText(t, "b.json", document.getElementById("bp-ioMsg")), files.bumper.text); await settle(1800);
  const mf = await download("#bp-mountsFile"), mo = JSON.parse(mf.text);
  ok(mo.format === "rssd-mounts" && mo.part === "bumper" && mo.barHoles && mo.barHoles.length === 2 /* v0.9.0: the ranch quick build has 2 bar holes */ && mo.body && mo.body.overallWidth === 200 && /_bumper_mounts\.json$/.test(mf.name), `bumper mounts file ${mf.name}: holes, body, notes ${JSON.stringify(mo.notes || [])}`);
  ok((mo.notes || []).some(n => /not in the set/.test(n)), "it says the bumper is not in the set");
  ok(!!mo.design && mo.designFormatVersion === 1, "v0.6.1: it carries the bumper's settings (design), so Import JSON loads it back");
  await tab("assembly"); await page.selectOption("#as-mountsWhich", "bumper"); const mf2 = await download("#as-mountsFile"); ok(JSON.parse(mf2.text).part === "bumper", "Assembly → Download mounts (Bumper)");
  await tab("bumper"); await page.click("#bp-resetBtn"); await settle(1500);
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), require("./helpers.js").tap(page, "#bp-importJson")]);
  await chooser.setFiles({ name: "ranch.json", mimeType: "application/json", buffer: Buffer.from(files.bumper.text) }); await settle(2000);
  a = await st(); m = await msg("bp-ioMsg"); ok(a.bumper === bpR.bumper && /ranch\.json/.test(m.text), `Import JSON… through the file picker: "${m.text.slice(0, 60)}…"`);

  console.log("6. Drop a file anywhere");
  await page.click("#bp-resetBtn"); await settle(1500);
  const drop = (name, text, sel) => page.evaluate(([name, text, sel]) => { const dt = new DataTransfer(); dt.items.add(new File([text], name, { type: "application/json" }));
    const ev = new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }); document.querySelector(sel).dispatchEvent(ev); return ev.defaultPrevented; }, [name, text, sel]);
  ok(await drop("ranch.json", files.bumper.text, "#bp-pbody"), "a drop on the panel is taken (the browser doesn't open the file)"); await settle(2000);
  a = await st(); m = await msg("bp-ioMsg"); ok(a.bumper === bpR.bumper && /ranch\.json/.test(m.text), "a .json dropped on the Bumper tab is imported");
  ok(await drop("part.stl", "solid x", "#view"), "a .stl dropped on the view is taken too"); await settle(400);
  m = await msg("bp-ioMsg"); ok(/isn't a \.json design file/.test(m.text) && (await page.evaluate(() => /rock_slider_skid_designer/.test(location.href))), `…and refused, the page stays: "${m.text.slice(0, 50)}…"`);

  console.log("7. Slider sections; the set tag; errors");
  await tab("slider"); await page.click("#sl-collapseAll");
  ok(await page.evaluate(() => [...document.querySelectorAll("#sl-pbody fieldset.sec")].every(f => f.classList.contains("collapsed"))), "Slider: Collapse all");
  await page.click("#sl-expandAll");
  ok(await page.evaluate(() => [...document.querySelectorAll("#sl-pbody fieldset.sec")].every(f => !f.classList.contains("collapsed"))), "Slider: Expand all");
  ok(errors.length === 0, `no page errors${errors.length ? " — " + errors.slice(0, 3).join(" / ") : ""}`);
  console.log(`\n${passes} passed, ${fails} failed`);
  await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
