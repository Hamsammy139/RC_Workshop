#!/usr/bin/env node
/*
 * Browser checks for v0.6.0 (Rear_Bumper_Designer_Spec.md §13): the Rear bumper tab. Needs Playwright + Chromium:
 *   node tests/browser/rear-bumper-tab.js
 * The tag and mesh oracle is the app before this build (backups/rock_slider_skid_designer_v0.5.5_pre-rear-bumper.html).
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const OLD = "file://" + path.join(ROOT, "backups", "rock_slider_skid_designer_v0.5.5_pre-rear-bumper.html");
const FIX = path.join(__dirname, "fixtures");
const OUT = path.join(__dirname, "out"); fs.mkdirSync(OUT, { recursive: true });
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
const b64e = s => Buffer.from(s, "utf8").toString("base64");

(async () => {
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); await offline(ctx);
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { if (m.type() !== "error") return; const t = m.text(); if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 800); };
  const settle = () => idle(page, 1200);
  const setVal = (id, v, ev) => page.evaluate(([id, v, ev]) => { const e = document.getElementById(id); if (e.type === "checkbox") e.checked = !!v; else e.value = v; e.dispatchEvent(new Event(ev || "change", { bubbles: true })); }, [id, v, ev]);
  const text = id => page.evaluate(id => { const e = document.getElementById(id); return e ? e.textContent : null; }, id);
  const click = id => page.evaluate(id => document.getElementById(id).click(), id);
  const cur = f => page.evaluate(f);
  const tab = async t => { await page.click(`#tabBar button[data-tab="${t}"]`); await settle(); };
  const bodyHash = app => page.evaluate(app => { const b = (app === "BumperApp" ? BumperApp : RearBumperApp).current().S.parts.find(p => p.id === "body"); if (!b) return null; let h = 0; const p = b.print; for (let i = 0; i < p.length; i++) h = (Math.imul(h, 31) + Math.round(p[i] * 1000)) | 0; return h + ":" + p.length; }, app);
  const saved = JSON.parse(fs.readFileSync(path.join(FIX, "saved-bumper-2026-11-24.json"), "utf8"));
  const H = "#cfg=" + b64e(JSON.stringify(saved));

  console.log("1. Set tags and the front's parts: the fresh page, the fixtures and the reference link are as in v0.5.5");
  const fixtures = fs.readdirSync(FIX).filter(f => f.endsWith(".cfg"));
  for (const [name, h] of [["fresh page", ""], ["the reference link", H]].concat(fixtures.map(f => [f, "#cfg=" + fs.readFileSync(path.join(FIX, f), "utf8").trim()]))) {
    await open(OLD + h); await settle(); const a = await page.evaluate(() => Shell._test.tag()), ha = name === "the reference link" ? await bodyHash("BumperApp") : null;
    await open(DIST + h); await settle(); const b = await page.evaluate(() => Shell._test.tag()), hb = name === "the reference link" ? await bodyHash("BumperApp") : null;
    ok(a === b, `${name}: set tag ${a} / ${b}`); if (ha) ok(ha === hb, `the reference front body: the same mesh (${ha} / ${hb})`);
  }

  console.log("2. The tab bar and the panels");
  await open(DIST); await settle();
  ok(await cur(() => [...document.querySelectorAll("#tabBar button")].map(b => b.textContent).join("|")) === "Skid|Sliders|Front bumper|Rear bumper|Flatbed|" + await cur(() => BODYKIT_LABEL) + "|Body mounts|Battery tray|Standoffs|Suspension links|Link geometry|Weight & tip|Gears|Gearing|Accessories|License plate|Assembly", "the tabs: Front bumper / Rear bumper (v0.14.0: grouped and renamed)");
  await page.evaluate(() => { if (Shell.ensure) Shell.ensure("rearBumper"); }); await settle(); // v0.12.0: the Rear bumper tab boots when first needed (its section ids are set at boot)
  ok(await cur(() => !document.getElementById("bp-rhPos") && !document.getElementById("bp-fs_details") && !!document.getElementById("rb-rhPos") && !!document.getElementById("rb-fs_hitch")), "rear rows only on the rear");
  ok(await cur(() => !document.querySelector('#bp-bgKind option[value="corners"]') && !!document.querySelector('#rb-bgKind option[value="corners"]')), "Corner tubes only on the rear");
  await tab("rearBumper");
  ok((await text("rb-note")).startsWith("Rear bumper ·"), "rear status line"); ok(await text("rb-phead") !== null && /Rear bumper/.test(await cur(() => document.querySelector("#rb-phead h1").textContent)), "panel title");
  ok(await cur(() => document.querySelector('#rb-viewSw [data-v="front"]').textContent) === "Rear", "the Rear view button");

  console.log("3. Placement: turned 180°, B1 behind the skid centre; departure readout and placeholders");
  const pl = await cur(() => RearBumperApp.current().pl), fpl = await cur(() => BumperApp.current().pl);
  ok(Math.abs(pl.place.rz - (fpl.place.rz + Math.PI)) % (2 * Math.PI) < 1e-9 || Math.abs(Math.abs(pl.place.rz - fpl.place.rz) - Math.PI) < 1e-9, "rotation differs from the front's by 180°");
  ok(Math.sign(pl.place.x - (fpl.place.x + pl.place.x) / 2) === -Math.sign(fpl.place.ex) && pl.place.ex === -fpl.place.ex, "the rear sits and explodes the other way");
  ok(/Departure · placeholder/.test(await text("rb-tDep")) && /Placeholder/.test(await text("rb-groundInfo")), "placeholder note while the reach and the ground are the defaults");
  await click("rb-quickGo"); // measured: nothing
  await page.selectOption("#rb-quick", "step"); await click("rb-quickGo"); await settle();
  const d0 = await cur(() => RearBumperApp.current().rear.dep.deg);
  await setVal("rb-bpReach", "45", "input"); await settle(); const d1 = await cur(() => RearBumperApp.current().rear.dep.deg);
  ok(d1 < d0 - 1, `a longer reach lowers the departure (${d0.toFixed(1)} → ${d1.toFixed(1)})`);
  await setVal("rb-rbGroundZ", "60", "input"); await settle(); const d2 = await cur(() => RearBumperApp.current().rear.dep.deg);
  ok(d2 > d1 + 1 && !/placeholder/.test(await text("rb-tDep")), `a higher slot raises it (${d2.toFixed(1)}), placeholder gone`);
  await page.evaluate(() => { document.querySelector('#rb-viewSw [data-v="side"]').click(); }); await settle();
  ok(/departure ramp/.test(await text("rb-planCap")) && await cur(() => document.getElementById("rb-plan").getBoundingClientRect().width < 260), "the side view draws the ground, the tyre and the ramp");
  ok(!(await cur(() => RearBumperApp.current().list.some(c => /departure/i.test(c.msg)))), "readout only: no check");

  console.log("4. Quick builds: each draws clean; the textured step faces up");
  for (const q of ["step", "ranchpipe", "ranchchan", "modular", "highclear", "stubby", "workbody"]) {
    await page.selectOption("#rb-quick", q); await click("rb-quickGo"); await settle();
    const C = await cur(() => { const c = RearBumperApp.current(); return { bad: c.list.filter(x => x.lvl === "bad" || x.lvl === "warn").map(x => x.msg), pose: c.S.info.body.pose, tex: !!c.S.info.body.rear.texture, open: c.S.parts.filter(p => !p.watertight).map(p => p.id) }; });
    ok(!C.bad.length && !C.open.length, `${q}: ${C.bad.join(" / ") || "clean"}${C.open.length ? " · open " + C.open : ""}`);
    if (["step", "ranchpipe", "ranchchan", "workbody"].includes(q)) ok(C.tex && C.pose === "bottom", `${q}: diamond step facing up`);
    await page.screenshot({ path: path.join(OUT, `v060-rear-${q}.png`) });
  }
  ok(/rh/.test(await text("rb-fileNames")) && /rearbumperbody/.test(await text("rb-fileNames")), "rear names: rearbumperbody … rh");

  console.log("5. Copy from the front bumper, Undo, Same as the front");
  await tab("bumper"); await page.selectOption("#bp-quick", "plate"); await click("bp-quickGo");
  // v0.15.0: a fresh front bumper follows the skid's rails; untick that to type its frame width
  if (await page.evaluate(() => document.getElementById("bp-followSkid").checked)) { await click("bp-followSkid"); await settle(); }
  await setVal("bp-bbFrameW", "71", "input"); await settle();
  await tab("rearBumper"); 
  await click("rb-copyFront"); await settle();
  const after = await cur(() => [RearBumperApp.readP().bfWc, BumperApp.readP().bfWc, RearBumperApp.readP().bpReach, RearBumperApp.current().L]);
  ok(after[0] === after[1] && after[2] === 45, `copied the body, kept the reach (${after})`);
  ok(after[3] === 71, "the rear's width follows the Front bumper tab (71)");
  ok(/The same as the Front bumper: rear bumper mounts/.test(await text("rb-sameInfo")), "the rear details kept (the step's): only the mounts match: " + await text("rb-sameInfo"));
  for (const [k, v] of [["rb-rhPos", "off"], ["rb-rsStep", false], ["rb-rsTex", false], ["rb-rsTape", false], ["rb-rpLights", "none"]]) await setVal(k, v); await settle();
  ok(/These are the same parts as the Front bumper/.test(await text("rb-sameInfo")), "rear details off: the same parts line: " + await text("rb-sameInfo") + " " + JSON.stringify(await cur(() => [BumperApp.files(true).map(f => f.name), RearBumperApp.files(true).map(f => f.name)])));
  await setVal("rb-bfWc", "141", "input"); await settle();
  await click("rb-copyFront"); await settle(); ok(await cur(() => RearBumperApp.readP().bfWc) !== 141, "copied again");
  await page.evaluate(() => document.querySelector("#rb-ioMsg a.undoImport").click()); await settle(); ok(await cur(() => RearBumperApp.readP().bfWc) === 141, "Undo brings the rear back");
  await tab("bumper"); await setVal("bp-bbFrameW", "75", "input"); await settle(); await tab("rearBumper");
  ok(await cur(() => RearBumperApp.current().L) === 75, "and follows it back");

  console.log("6. In the set: tag, ZIP files, BOM; off restores the tag");
  await page.selectOption("#rb-quick", "step"); await click("rb-quickGo"); await settle();
  const t0 = await cur(() => Shell._test.tag());
  await setVal("rb-inSet", true); await settle(); const t1 = await cur(() => Shell._test.tag());
  ok(t1 !== t0, `tag changes in the set (${t0} → ${t1})`);
  const files = await cur(() => Shell._test.setFiles().map(f => f.name)), bom = await cur(() => { const f = Shell._test.setFiles(); return Shell._test.bomText(f, Shell._test.assemblyData()); });
  ok(files.some(n => /^S[0-9a-f]{6}_rearbumpermount_/.test(n)) && files.some(n => /_rearbumperbody_/.test(n)), "rear files in the set ZIP");
  ok(/\r?\nREAR BUMPER\r?\n/.test(bom) && /Departure: [\d.]+°/.test(bom) && /Receiver: decorative/.test(bom), "BOM: REAR BUMPER with the departure and the receiver");
  ok(files.filter(n => /rearbumper/.test(n)).every(n => n.startsWith(t1 + "_")), "rear names carry the set's tag");
  await tab("assembly"); const ex = await cur(() => { const X = Shell._test.vp().extras.rearBumper; return X && X.opts.place; });
  ok(ex && ex.ex === -(await cur(() => BumperApp.current().pl.place.ex)), "Assembly: placed, exploding rearward");
  await setVal("as-partRearBumper", false); await settle(); ok(await cur(() => Shell._test.tag()) === t0, "off restores the tag");

  console.log("7. Export / Import JSON (rear ↔ front), vehicle profile");
  await tab("rearBumper");
  const rf = await cur(() => Shell.designFile("rearBumper")); ok(/_rearbumper\.json$/.test(rf.name) && JSON.parse(rf.text).kind === "rearBumper", "rear design file");
  const fReach = await cur(() => BumperApp.readP().bpReach);
  const r = await page.evaluate(t => Shell.importText(t, "rear.json", document.getElementById("bp-ioMsg")), rf.text); await settle();
  ok(r.ok && await cur(() => BumperApp.readP().bfWc) === await cur(() => RearBumperApp.readP().bfWc) && await cur(() => BumperApp.readP().bpReach) === fReach, "a rear file onto the front: its keys, not its placement");
  await page.evaluate(() => document.querySelector("#bp-ioMsg a.undoImport").click()); await settle();
  const prof = JSON.stringify({ format: "rc-vehicle-profile", formatVersion: 1, chassis: { wb: 313, frameTop: 64, railH: 26 }, tires: { dia: 118 }, keepouts: [{ name: "shock hoop", pos: [-360, 40, 70], size: [10, 10, 20], mirror: true }] });
  await page.evaluate(t => RearBumperApp.applyProfileText(t, "truck.json"), prof); await settle();
  ok(await cur(() => RearBumperApp.readP().rbGroundZ) === 51 && await cur(() => RearBumperApp.readP().rbTireD) === 118, "profile: slot 64 − 13 = 51, tyre 118");
  ok(/313/.test(await text("rb-groundInfo")) && /keep-out/.test(await text("rb-keepInfo")), "profile notes: wheelbase and keep-outs");

  console.log("8. Memory: both bumper tabs, 20 rebuilds each");
  const heap = () => cur(() => performance.memory ? performance.memory.usedJSHeapSize : 0);
  await tab("bumper"); await tab("rearBumper"); const h1 = await heap();
  for (let i = 0; i < 20; i++) { await cur(i => { BumperApp.update(false, true); RearBumperApp.update(false, true); }, i); }
  await settle(); const h2 = await heap();
  ok(!h1 || h2 - h1 < 30 * 1048576, `heap ${(h1 / 1048576).toFixed(1)} → ${(h2 / 1048576).toFixed(1)} MB`);

  ok(!errors.length, "no page errors: " + errors.join(" | "));
  await browser.close();
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
