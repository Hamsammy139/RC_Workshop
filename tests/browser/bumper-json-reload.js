#!/usr/bin/env node
/*
 * Browser checks for v0.6.1 (Bumper_JSON_Reload_Spec.md §6.1): a bumper's dimensions JSON (bumper.json / rearBumper.json in its ZIP,
 * Copy bumper (JSON)) and its mounts file carry the bumper's settings, and Import JSON loads them back.
 *   1. the text: design + designFormatVersion at the end; everything else as v0.6.0 wrote it; part file names unchanged
 *   2. Copy → import (front), with Undo
 *   3. the bumper ZIP: its bumper.json loads, its BOM has the Design line
 *   4. the rear: rearBumper.json on the Rear tab (with its placement), onto the Front tab (its parts, not its placement), and back
 *   5. the mounts files load; the Assembly's skid + slider mounts file is still refused
 *   6. guards: the v0.5.4 file (no settings), a design with no bumper, a newer format, a newer app version
 *   7. drop and file picker; no page errors
 * Needs Playwright + Chromium:  node tests/browser/bumper-json-reload.js
 * The oracle for §1 is the app before this build (backups/rock_slider_skid_designer_v0.6.0_pre-bumper-json-reload.html).
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const OLD = "file://" + path.join(ROOT, "backups", "rock_slider_skid_designer_v0.6.0_pre-bumper-json-reload.html");
const FIX = path.join(__dirname, "fixtures");
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
const b64e = s => Buffer.from(s, "utf8").toString("base64");
/* the app's ZIPs are stored (no compression): read one entry through the central directory */
function unzipEntry(buf, want) {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) return null;
  const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16);
  for (let i = 0; i < n; i++) {
    const size = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nl).toString("utf8");
    if (name === want) { const lnl = buf.readUInt16LE(off + 26), lxl = buf.readUInt16LE(off + 28), s = off + 30 + lnl + lxl; return buf.slice(s, s + size).toString("utf8"); }
    p += 46 + nl + xl + cl;
  }
  return null;
}
const strip = t => { const o = JSON.parse(t); delete o.design; delete o.designFormatVersion; delete o.app; delete o.tag; /* v0.24.0: the fixture is a PLA bumper, so its own tag is now its PETG twin's (spec §9) */ return JSON.stringify(o); };

(async () => {
  const { launch, idle, offline, dlBytes, noMat } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); await offline(ctx);
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { if (m.type() !== "error") return; const t = m.text(); if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 800); };
  const settle = ms => idle(page, ms || 1200);
  const cur = (f, a) => page.evaluate(f, a);
  const tab = async t => { await cur(t => Shell._test.setTab(t), t); await settle(600); };
  const setVal = (id, v) => cur(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, [id, v]);
  const imp = async (text, label, msgId) => { const r = await cur(([t, l, id]) => Shell.importText(t, l, document.getElementById(id)), [text, label, msgId]); await settle(1800); return r; };
  const msg = id => cur(id => { const e = document.getElementById(id); return { text: e.textContent, undo: !!e.querySelector(".undoImport") }; }, id);
  const undo = async id => { await cur(id => document.querySelector(`#${id} .undoImport`).click(), id); await settle(1500); };
  const download = async (sel, fn) => { const [d] = await Promise.all([page.waitForEvent("download"), sel ? require("./helpers.js").tap(page, sel) : cur(fn)]); return { name: d.suggestedFilename(), buf: await dlBytes(d) }; };
  const st = () => cur(() => ({ tag: Shell._test.tag(), skid: JSON.stringify(SkidApp.getState()), slider: JSON.stringify(SliderApp.designState()),
    front: JSON.stringify(BumperApp.designState()), rear: JSON.stringify(RearBumperApp.designState()) }));
  const saved = JSON.parse(fs.readFileSync(path.join(FIX, "saved-bumper-2026-11-24.json"), "utf8"));
  const H = "#cfg=" + b64e(JSON.stringify(saved));

  console.log("1. The text: design last, the rest as v0.6.0 wrote it");
  await open(OLD + H); await settle();
  const old = await cur(() => ({ f: BumperApp.bumperJSON(), r: RearBumperApp.bumperJSON(), fn: BumperApp.files(true).map(f => f.name), rn: RearBumperApp.files(true).map(f => f.name), tag: Shell._test.tag() }));
  await open(DIST + H); await settle();
  const now = await cur(() => ({ f: BumperApp.bumperJSON(), r: RearBumperApp.bumperJSON(), fn: BumperApp.files(true).map(f => f.name), rn: RearBumperApp.files(true).map(f => f.name), tag: Shell._test.tag(),
    fd: JSON.stringify(JSON.parse(Shell.designFile("bumper").text).design), rd: JSON.stringify(JSON.parse(Shell.designFile("rearBumper").text).design) }));
  for (const [k, d, nm] of [["f", "fd", "front"], ["r", "rd", "rear"]]) {
    const o = JSON.parse(now[k]), keys = Object.keys(o);
    ok(o.designFormatVersion === 1 && JSON.stringify(o.design) === now[d], `${nm}: designFormatVersion 1 and the same design as Export JSON`);
    ok(keys.slice(-2).join() === "designFormatVersion,design", `${nm}: the two keys are last (${keys.slice(-3).join(", ")})`);
    // v0.8.2: the reference link has no rear bumper, so the rear is the fresh one: now the Rear step with no hook (it was the bar stack)
    if (k === "f") ok(strip(now[k]) === strip(old[k]), `${nm}: every other key as v0.6.0 wrote it`);
    else ok(JSON.parse(now[k]).design.rsStep === true && JSON.parse(now[k]).design.bpHookOn === false, `${nm}: the fresh rear is the Rear step with no recovery hook (v0.8.2)`);
    ok(/v0\.(6\.1|[789]\.\d+|[1-9]\d\.\d+)$/.test(o.app) /* v0.30.0: any two-digit minor */, `${nm}: app ${o.app}`);
  }
  ok(now.tag === old.tag && now.fn.map(n => n.replace(/^S\w{6}_/, "")).join() === noMat(old.fn).map(n => n.replace(/^S\w{6}_/, "")).join() /* v0.7.0: names drop the material; v0.24.0: a PLA bumper's own tag is its PETG twin's */, `the set tag (${now.tag}) and every front part file name are unchanged`);
  ok(now.rn.some(n => /_rearbumperbody_/.test(n)) && now.rn.some(n => /_rearbumpermount_.*_nohook_/.test(n)), `v0.8.2: the fresh rear's files are the Rear step's, no hook (${now.rn.join(", ")})`);

  console.log("2. Copy bumper (JSON) → Import JSON (front)");
  await open(DIST); await settle(); await tab("bumper");
  await page.selectOption("#bp-quick", "ranch"); await page.click("#bp-quickGo"); await settle(1800);
  const ranch = await st(), copied = await cur(() => BumperApp.bumperJSON());
  await page.click("#bp-resetBtn"); await settle(1500); const reset = await st();
  ok(reset.front !== ranch.front, "Reset changed the bumper");
  let r = await imp(copied, "bumper.json", "bp-ioMsg"), a = await st(), m = await msg("bp-ioMsg");
  ok(r.ok && a.front === ranch.front && /a front bumper/.test(r.msg) && m.undo, `the copied JSON loads the ranch build: "${r.msg}"`);
  ok(a.skid === reset.skid && a.slider === reset.slider && a.tag === reset.tag && a.rear === reset.rear, "the skid, slider, rear bumper and set tag are untouched");
  await undo("bp-ioMsg"); a = await st(); ok(a.front === reset.front, "Undo puts the reset bumper back");

  console.log("3. The bumper ZIP");
  await imp(copied, "bumper.json", "bp-ioMsg");
  const fz = await download("#bp-dl"), fjson = unzipEntry(fz.buf, "bumper.json"), fbom = unzipEntry(fz.buf, "BOM.txt");
  ok(/_bumper\.zip$/.test(fz.name) && !!fjson && JSON.parse(fjson).design, `${fz.name}: bumper.json carries the design`);
  ok(/Design: bumper\.json in this ZIP also holds this bumper's settings: load it with Import JSON \(Front bumper tab\)\./.test(fbom || ""), "its BOM has the Design line");
  await page.click("#bp-resetBtn"); await settle(1500);
  r = await imp(fjson, "bumper.json", "bp-ioMsg"); a = await st();
  ok(r.ok && a.front === ranch.front, "the ZIP's bumper.json loads the bumper");
  ok(!/Design:/.test(await cur(() => Shell._test.bomText(Shell._test.setFiles(), Shell._test.assemblyData()))), "the set BOM has no Design line (only the bumper ZIP's)");

  console.log("4. The rear: on its own tab, onto the front, and the front onto the rear");
  await tab("rearBumper"); await page.selectOption("#rb-quick", "step"); await page.click("#rb-quickGo"); await settle(1800);
  await setVal("rb-bpReach", 44); await settle(1500);
  const step = await st(), rz = await download("#rb-dl"), rjson = unzipEntry(rz.buf, "rearBumper.json"), rbom = unzipEntry(rz.buf, "BOM.txt");
  ok(!!rjson && JSON.parse(rjson).part === "rear bumper" && JSON.parse(rjson).design.bpReach === 44, `${rz.name}: rearBumper.json carries the design (reach 44)`);
  ok(/Design: rearBumper\.json in this ZIP also holds this bumper's settings: load it with Import JSON \(Rear bumper tab\)\./.test(rbom || ""), "the rear BOM's Design line");
  await page.click("#rb-resetBtn"); await settle(1500);
  r = await imp(rjson, "rearBumper.json", "rb-ioMsg"); a = await st();
  ok(r.ok && a.rear === step.rear && /a rear bumper/.test(r.msg) && await cur(() => RearBumperApp.readP().bpReach) === 44, `on the Rear tab: loads with its placement: "${r.msg}"`);
  await tab("bumper"); await setVal("bp-bpReach", 35); await settle(1500); const fBefore = await cur(() => ({ reach: BumperApp.readP().bpReach, x: BumperApp.readP().bpFrontX, place: BumperApp.readP().bpPlace }));
  r = await imp(rjson, "rearBumper.json", "bp-ioMsg");
  const fAfter = await cur(() => ({ reach: BumperApp.readP().bpReach, x: BumperApp.readP().bpFrontX, place: BumperApp.readP().bpPlace, wc: BumperApp.readP().bfWc, style: BumperApp.readP().bsStyle }));
  const rp = await cur(() => RearBumperApp.readP());
  ok(r.ok && /onto the front: its parts, not its placement/.test(r.msg) && fAfter.wc === rp.bfWc && fAfter.style === rp.bsStyle, `onto the Front tab: its parts: "${r.msg}"`);
  ok(fAfter.reach === fBefore.reach && fAfter.x === fBefore.x && fAfter.place === fBefore.place, "…not its placement");
  await undo("bp-ioMsg");
  await tab("rearBumper"); const rReach = await cur(() => RearBumperApp.readP().bpReach);
  r = await imp(fjson, "bumper.json", "rb-ioMsg");
  const rAfter = await cur(() => RearBumperApp.readP()), fp = await cur(() => BumperApp.readP());
  ok(r.ok && /onto the rear: its parts, not its placement/.test(r.msg) && rAfter.bgKind === fp.bgKind && rAfter.bpReach === rReach, `a front bumper.json onto the Rear tab: its parts, not its placement: "${r.msg}"`);
  await undo("rb-ioMsg");

  console.log("5. The mounts files");
  await tab("bumper"); const fNow = await st();
  const fm = await download("#bp-mountsFile"), fmt = fm.buf.toString(); const fmo = JSON.parse(fmt);
  ok(fmo.format === "rssd-mounts" && fmo.part === "bumper" && fmo.design && fmo.designFormatVersion === 1, `${fm.name}: carries the design`);
  await page.click("#bp-resetBtn"); await settle(1500);
  r = await imp(fmt, fm.name, "bp-ioMsg"); a = await st(); ok(r.ok && a.front === fNow.front, `the front mounts file loads: "${r.msg}"`);
  await tab("rearBumper"); const rNow = await st();
  const rm = await download("#rb-mountsFile"), rmt = rm.buf.toString();
  await page.click("#rb-resetBtn"); await settle(1500);
  r = await imp(rmt, rm.name, "rb-ioMsg"); a = await st(); ok(r.ok && a.rear === rNow.rear, `the rear mounts file loads: "${r.msg}"`);
  await tab("assembly"); await page.selectOption("#as-mountsWhich", "both"); const bm = await download("#as-mountsFile");
  const before5 = await st(); r = await imp(bm.buf.toString(), bm.name, "as-ioMsg"); a = await st();
  ok(!r.ok && /mounts file, not a design/.test(r.msg) && JSON.stringify(a) === JSON.stringify(before5), `the skid + slider mounts file is still refused: "${r.msg}"`);

  console.log("6. Guards");
  await tab("bumper"); const g0 = await st();
  const oldFile = fs.readFileSync(path.join(FIX, "bumper-dims-v0.5.4-Sa6a399.json"), "utf8");
  r = await imp(oldFile, "bumper.json", "bp-ioMsg"); a = await st();
  ok(!r.ok && /isn't a design from this app/.test(r.msg) && JSON.stringify(a) === JSON.stringify(g0), `the v0.5.4 file (no settings) is still refused, nothing changed: "${r.msg}"`);
  const base = JSON.parse(copied);
  r = await imp(JSON.stringify(Object.assign({}, base, { design: { foo: 1 } })), "x.json", "bp-ioMsg");
  ok(!r.ok && /no bumper in it/.test(r.msg), `a design with no bumper: "${r.msg}"`);
  r = await imp(JSON.stringify(Object.assign({}, base, { designFormatVersion: 2 })), "x.json", "bp-ioMsg");
  ok(!r.ok && /newer file format \(2\)/.test(r.msg), `designFormatVersion 2: "${r.msg}"`);
  r = await imp(JSON.stringify(Object.assign({}, fmo, { designFormatVersion: 2 })), "x.json", "bp-ioMsg");
  ok(!r.ok && /newer file format \(2\)/.test(r.msg), `a mounts file at designFormatVersion 2: "${r.msg}"`);
  r = await imp(JSON.stringify(Object.assign({}, base, { app: "Rock Slider + Skid Designer v9.9.9" })), "x.json", "bp-ioMsg");
  ok(r.ok && (r.notes || []).some(n => /newer version \(9\.9\.9\)/.test(n)), `app v9.9.9: loads, with the note ${JSON.stringify(r.notes)}`);
  r = await imp(JSON.stringify(Object.assign({}, base, { app: "Some other app v1.0" })), "x.json", "bp-ioMsg");
  ok(!r.ok, `another app's file with a "design" is not taken for a bumper: "${r.msg}"`);

  console.log("7. Drop, file picker, errors");
  await page.click("#bp-resetBtn"); await settle(1500);
  const dropped = await cur(([text]) => { const dt = new DataTransfer(); dt.items.add(new File([text], "bumper.json", { type: "application/json" }));
    const ev = new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }); document.querySelector("#bp-pbody").dispatchEvent(ev); return ev.defaultPrevented; }, [copied]);
  await settle(2000); a = await st(); m = await msg("bp-ioMsg");
  ok(dropped && a.front === ranch.front && /bumper\.json/.test(m.text), `bumper.json dropped on the Front bumper panel is imported: "${m.text.slice(0, 60)}…"`);
  await page.click("#bp-resetBtn"); await settle(1500);
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), require("./helpers.js").tap(page, "#bp-importJson")]);
  await chooser.setFiles({ name: "bumper.json", mimeType: "application/json", buffer: Buffer.from(fjson) }); await settle(2000);
  a = await st(); ok(a.front === ranch.front, "Import JSON… through the file picker loads bumper.json");
  ok(await cur(() => ["sk", "sl", "bp", "rb", "ac", "as"].every(p => /bumper's bumper\.json or mounts file/.test(document.getElementById(p + "-importJson").title))), "every Import JSON… says it takes a bumper's bumper.json or mounts file");
  ok(await cur(() => /Import JSON loads it back/.test(document.querySelector('#bp-io [data-act="json"]').title) && /Import JSON loads it back/.test(document.getElementById("rb-mountsFile").title)), "Copy bumper (JSON) and Download mounts say they load back");
  ok(!errors.length, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));

  await browser.close();
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
