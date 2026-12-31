#!/usr/bin/env node
/*
 * v0.19.0 browser checks: the Body mounts tab's Rail saddle and Tie-brace panes (Body_Mount_Rail_Saddle_Foldin_Spec.md §6.3).
 * Oracles: oracles/body_mount_generator_v0.5.0_frozen-2026-12-04.html (the standalone generator) for the parts, tags and names;
 * backups/rock_slider_skid_designer_v0.18.0_pre-rail-saddle.html (the page before the fold-in) for the set and the Post + block pane.
 * Needs Playwright + Chromium:  node tests/browser/body-mount-rail-saddle.js
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const OLD = "file://" + path.join(ROOT, "backups", "rock_slider_skid_designer_v0.18.0_pre-rail-saddle.html");
const GO = require("../golden.js").golden("old-body-mount-rail-saddle", { salt: [OLD.replace(/^file:\/\//, ""), __filename] }); // v0.28.0 (D15): old-page results, stored once (tests/golden.js); salted by the old page and this file
const GEN = "file://" + path.join(ROOT, "oracles", "body_mount_generator_v0.5.0_frozen-2026-12-04.html");
const FIX = path.join(__dirname, "fixtures"), RS = path.join(ROOT, "tests", "railsaddle");
// v0.28.0 (Code_Review spec D13): the STL header carries the current version; read it from src/shell/version.js (it said v0.19.0 for good)
const APPV = /APP_VERSION\s*=\s*"([^"]+)"/.exec(fs.readFileSync(path.join(ROOT, "src", "shell", "version.js"), "utf8"))[1];
const HEAD_RE = new RegExp("RSSD v" + APPV.replace(/\./g, "\\."));
const OUT = path.join(__dirname, "out"); fs.mkdirSync(OUT, { recursive: true });
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
function unzip(buf) { const out = {}; let i = 0; while (buf.readUInt32LE(i) === 0x04034b50) { const n = buf.readUInt16LE(i + 26), x = buf.readUInt16LE(i + 28), sz = buf.readUInt32LE(i + 18); const name = buf.slice(i + 30, i + 30 + n).toString(); out[name] = buf.slice(i + 30 + n + x, i + 30 + n + x + sz); i += 30 + n + x + sz; } return out; }
// an STL past its 80-byte header, as one digest (both pages compute it the same way)
const DIG = `b => { let h1 = 0x811c9dc5, h2 = 0x01234567; for (let i = 80; i < b.length; i++) { h1 ^= b[i]; h1 = Math.imul(h1, 0x01000193) >>> 0; h2 = (Math.imul(h2 ^ b[i], 0x5bd1e995) + i) >>> 0; } return b.length + ":" + h1.toString(16) + h2.toString(16); }`;

(async () => {
  const { launch, idle, offline, dlBytes, noMat, tap } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); await offline(ctx);
  const errors = [], page = await ctx.newPage(), gen = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() !== "error") return; if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  gen.on("pageerror", e => errors.push("generator pageerror: " + e.message));
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 800); };
  const settle = async ms => { await idle(page, ms || 600); await page.waitForTimeout(60); await idle(page, 200); };
  const rs = () => page.evaluate(() => ({ tag: RailSaddleApp.tag(), kind: RailSaddleApp.kind(), files: RailSaddleApp.files(true).map(f => f.name), cfg: RailSaddleApp._test.readCfg(),
    note: document.getElementById("rs-note").textContent, tab: Shell._test.getTab(), lit: (document.querySelector("#tabBar button.active") || {}).dataset.tab,
    sw: [...document.querySelectorAll("#rs-mountSw button")].filter(b => b.getAttribute("aria-pressed") === "true").map(b => b.dataset.kind).join() }));
  const dl = async fn => { const [d] = await Promise.all([page.waitForEvent("download"), fn()]); return { name: d.suggestedFilename(), bytes: await dlBytes(d) }; };
  const undo = async () => { const r = await page.evaluate(() => { const a = document.querySelector("#rs-ioMsg .undoImport"); if (!a) return false; a.click(); return true; }); await settle(); return r; };
  const setNum = (id, v) => page.evaluate(([id, v]) => RailSaddleApp._test.numSet(id, v, { force: true }), [id, v]);

  console.log("1. No set tag, no set file and the Post + block pane change (fresh page and fixtures, against v0.18.0)");
  const fixtures = [null].concat(fs.readdirSync(FIX).filter(f => f.endsWith(".cfg")).slice(0, 3));
  for (const f of fixtures) {
    const h = f ? "#cfg=" + fs.readFileSync(path.join(FIX, f), "utf8").trim() : "";
    const grab = () => page.evaluate(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name) }));
    const a = await GO.oracleAsync(h, async () => { await open(OLD + h); await settle(1200); return await grab(); }); // v0.28.0 (D15): the old page's side is stored once (tests/golden.js)
    await open(DIST + h); await settle(1200); const b = await grab();
    ok(a.tag === b.tag && JSON.stringify(a.files) === JSON.stringify(b.files), `${f || "fresh page"}: same set tag (${a.tag} / ${b.tag}) and set files`);
  }
  const bmOf = async url => { await open(url); await page.click('#tabBar button[data-tab="bodyMount"]'); await settle(800);
    return page.evaluate(new Function("return (" + `() => { const f = BodyMountApp.files(false); const d = ${DIG}; return { mtag: BodyMountApp.mtag(), files: f.map(x => x.name + "=" + d(x.data)) }; }` + ")()")); };
  const bm0 = await bmOf(OLD), bm1 = await bmOf(DIST);
  ok(bm0.mtag === bm1.mtag && JSON.stringify(bm0.files) === JSON.stringify(bm1.files), `Post + block: the same tag (${bm1.mtag}), names and STL bytes as v0.18.0`);
  ok(await page.evaluate(() => [...document.querySelectorAll("#tabBar button")].map(b => b.dataset.tab).join()) === "skid,slider,bumper,rearBumper,flatbed,bodyKit,bodyMount,batteryTray,standoff,links,geometry,weight,gear,gearing,accessories,plate,assembly", "the rail saddle has no tab button of its own");

  console.log("2. The same parts as the Body Mount Generator v0.5.0 (every golden case it builds here)");
  const G = JSON.parse(fs.readFileSync(path.join(RS, "golden", "v0.4-meshes.json"), "utf8")).filter(g => g.config.mountType === "railsaddle" || g.config.mountType === "brace");
  await gen.goto(GEN, { waitUntil: "load" }); await gen.waitForTimeout(600);
  await open(DIST);
  let same = 0;
  for (const g of G) {
    const a = await gen.evaluate(new Function("cfg", `const d = ${DIG}; BodyMountApp.applyState(cfg); BodyMountApp.update(); const f = BodyMountApp.files(true)[0]; return { tag: BodyMountApp.mtag(), name: f.name, dig: d(BodyMountApp.files(false)[0].data) };`), g.config);
    const b = await page.evaluate(new Function("cfg", `const d = ${DIG}; if (!RailSaddleApp.applyState(cfg)) return null; const f = RailSaddleApp.files(false)[0]; return { tag: RailSaddleApp.tag(), name: f.name, dig: d(f.data), head: new TextDecoder().decode(f.data.slice(0, 80)) };`), g.config);
    const good = b && a.tag === b.tag && a.dig === b.dig && noMat([a.name])[0].replace(/_[A-Z][A-Z0-9]+(?=_x)/, "") === b.name && HEAD_RE.test(b.head);
    if (good) same++; else ok(false, `${g.name}: ${JSON.stringify(a)} vs ${JSON.stringify(b && { tag: b.tag, name: b.name, dig: b.dig })}`);
  }
  ok(same === G.length && G.length >= 30, `${same} / ${G.length} cases: the generator's STL bytes (past the header), tag and name (less the material)`);

  console.log("3. The Mount switch");
  await open(DIST); await page.click('#tabBar button[data-tab="bodyMount"]'); await settle();
  ok(await page.evaluate(() => [...document.querySelectorAll("#bm-mountSw button")].map(b => b.dataset.kind + ":" + b.getAttribute("aria-pressed")).join()) === "block:true,railsaddle:false,brace:false", "Post + block is lit on the Body mounts tab");
  await page.click('#bm-mountSw button[data-kind="railsaddle"]'); await settle();
  let s = await rs();
  ok(s.tab === "railSaddle" && s.lit === "bodyMount" && s.sw === "railsaddle" && s.kind === "railsaddle", `Rail saddle: its pane, the Body mounts button lit (${s.tab}, ${s.lit}, ${s.sw})`);
  ok(s.tag === "Me15e76" && s.files[0] === "Me15e76_railsaddle_left_y2.5_x0_z26.0.stl", `fresh: Rail Saddle — Short Centred, ${s.files[0]}`);
  ok(/Skid tab's rails are 2\.5 thick; this slot is 3\.50 \(1\.00 of slop\)/.test(s.note), "the rail line (D7): " + s.note);
  ok(/Drops over a frame rail/.test(await page.textContent("#tabPurpose")), "the purpose line");
  const vis = await page.evaluate(() => [...document.querySelectorAll("#rs-pbody > fieldset")].filter(f => getComputedStyle(f).display !== "none").map(f => f.id.slice(3)).join());
  ok(vis.replace(/^fsSet,/, "") === "fsPreset,fsRsPlace,fsRsStack,fsRsBase,fsRsHoles,fsRsOut", "the saddle's sections; no mount style, material or converter (D2, D5; v0.27.0 moved Add to the set out of its own section): " + vis);
  ok(await page.evaluate(() => document.querySelectorAll("#rs-app .nrBox").length === 0 && document.querySelectorAll("#rs-app input[type=range]").length >= 30), "every number keeps its own slider and typed field (none doubled)");
  ok(await page.evaluate(() => [...document.querySelectorAll("#rs-pbody .row, #rs-pbody .prow")].filter(r => r.offsetParent && r.querySelector("input[id]:not([type=hidden]),select[id]")).every(r => r.querySelector(".qtip"))), "every visible control row has a ?");
  await page.click('#rs-mountSw button[data-kind="brace"]'); await settle(); s = await rs();
  ok(s.kind === "brace" && s.sw === "brace" && s.lit === "bodyMount" && /bodymount_brace_x0_y0_z25\.stl$/.test(s.files[0]), "Tie-brace: " + s.files[0]);
  ok(/ties two chassis mount points/.test(await page.textContent("#tabPurpose")), "the tie-brace's purpose line");
  { const got = await page.evaluate(() => [...document.getElementById("rs-preset").options].map(o => o.textContent).join("|")); ok(/^(— pick a preset —|Pick a preset)\|Rear Chassis Tie-Brace$/.test(got), "the tie-brace pane lists its own preset: " + got); }
  await page.evaluate(() => TabKit.setMode("basic")); await settle();
  ok(await page.evaluate(() => ["fsBrace", "fsChassis"].every(id => getComputedStyle(document.getElementById("rs-" + id)).display !== "none")), "Basic: the tie-brace's span and bolts show");
  await page.evaluate(() => TabKit.setMode("advanced")); await settle();
  await page.click('#rs-mountSw button[data-kind="railsaddle"]'); await settle(); s = await rs();
  ok(s.kind === "railsaddle" && s.tag === "Me15e76", "back to the saddle: its own values kept");
  await page.click('#rs-mountSw button[data-kind="block"]'); await settle();
  ok(await page.evaluate(() => Shell._test.getTab() === "bodyMount" && !document.getElementById("bm-app").hidden && document.getElementById("rs-app").hidden), "Post + block: the block's pane");

  console.log("4. Presets, locks, Reset and Undo");
  await page.click('#bm-mountSw button[data-kind="railsaddle"]'); await settle();
  await page.selectOption("#rs-preset", "1"); await settle(); s = await rs();
  ok(s.tag === "M26ca53" && +s.cfg.rsHoleN === 5 && +s.cfg.rsBaseL === 26, "Long 5-Hole: " + s.tag);
  ok(await undo() && (await rs()).tag === "Me15e76", "Undo: back to Short Centred");
  await page.click("#rs-rsPostY_lock"); await setNum("rsPostY", 7.25); await settle();
  await page.selectOption("#rs-preset", "1"); await settle(); s = await rs();
  ok(+s.cfg.rsPostY === 2.5 && +s.cfg.rsHoleN === 5 && s.cfg.rsLocks === "rsPostY", "a preset loads over a locked value and keeps the lock, as in the generator (a lock holds against sliders, Copy and the walkthrough)");
  await page.click("#rs-rsPostY_lock"); await page.click("#rs-resetBtn"); await settle(); s = await rs();
  ok(s.tag === "Me15e76" && +s.cfg.rsPostY === 2.5, "Reset: Short Centred");
  ok(await undo() && (await rs()).tag !== "Me15e76", "Undo after Reset brings the build back");
  await page.click("#rs-resetBtn"); await settle();

  console.log("5. Placement tools: Enter measurements, left / right values");
  await page.click("#rs-rsMeasureBtn"); await page.waitForSelector("#rs-mwBack:not([hidden])");
  for (const v of [null, "4.4", "1.5", "31"]) { if (v !== null) await page.fill("#rs-mwVal", v); await page.click("#rs-mwNext"); }
  await page.click("#rs-mwApply"); await settle(); s = await rs();
  ok(+s.cfg.rsPostY === 4.4 && +s.cfg.rsPostX === 1.5 && +s.cfg.rsBodyZ === 31, `the walkthrough sets along ${s.cfg.rsPostY}, across ${s.cfg.rsPostX}, height ${s.cfg.rsBodyZ}`);
  ok(await undo() && +(await rs()).cfg.rsPostY === 2.5, "Undo after the walkthrough");
  await page.selectOption("#rs-rsExport", "pair"); await page.click("#rs-rsLinkIndep"); await settle();
  await page.fill("#rs-rsLR_right_rsPostX", "3.3"); await page.press("#rs-rsLR_right_rsPostX", "Enter"); await settle(); s = await rs();
  ok(s.cfg.rsLinkMode === "independent" && +s.cfg.rsOPostX === 3.3 && /railsaddle_LRpair_/.test(s.files[0]), "Independent pair: the right side's own value");
  await page.click("#rs-rsCopyLR"); await settle(); s = await rs();
  ok(+s.cfg.rsOPostX === +s.cfg.rsPostX, "Copy L → R");
  await page.click("#rs-resetBtn"); await settle();

  console.log("6. Bridges (D7, D8)");
  await page.click("#rs-useSkidRails"); await settle(); s = await rs();
  ok(+s.cfg.rsRailT === 2.5 && !/slop/.test(s.note) && s.tag !== "Me15e76", `Use the Skid tab's rails: 2.5 (${s.tag})`);
  ok(await undo() && +(await rs()).cfg.rsRailT === 3, "Undo: 3 again");
  await page.evaluate(() => TabKit.setMode("advanced")); await setNum("rsRiserD", 9); await setNum("rsClipD", 1.1); await settle();
  await page.click("#rs-samePostHead"); await settle(); s = await rs();
  ok(+s.cfg.rsRiserD === 11.8 && +s.cfg.rsPinD === 5.8 && +s.cfg.rsClipD === 1.5 && +s.cfg.rsClipFromTop === 4, `Same head as the Post: riser ${s.cfg.rsRiserD}, pin ${s.cfg.rsPinD}, clip ${s.cfg.rsClipD} at ${s.cfg.rsClipFromTop}`);
  ok(await undo() && +(await rs()).cfg.rsRiserD === 9, "Undo puts the head back");
  await page.click("#rs-resetBtn"); await settle();

  console.log("7. Files: the tab's ZIP, STL, design file, a generator file and link, Identify");
  const z = await dl(() => page.click("#rs-dl")), zf = unzip(z.bytes), bomT = zf["BOM.txt"] ? zf["BOM.txt"].toString() : "";
  ok(z.name === "Me15e76_railsaddle.zip" && zf["Me15e76_railsaddle_left_y2.5_x0_z26.0.stl"] && zf["railsaddle.json"] && /3 × M3 × 14 rail bolts/.test(bomT) && /body clip/.test(bomT), `the ZIP ${z.name}: ${Object.keys(zf).join(", ")}`);
  const st = await dl(() => tap(page, '#rs-links button[data-act="stl"]'));
  ok(st.name === "Me15e76_railsaddle_left_y2.5_x0_z26.0.stl" && st.bytes.length === 84 + 50 * 4562 && HEAD_RE.test(st.bytes.slice(0, 80).toString()), `STL only: ${st.name}, ${st.bytes.length} bytes`);
  const j = await dl(() => tap(page, "#rs-exportJson")), jo = JSON.parse(j.bytes.toString());
  ok(jo.format === "rssd-design" && jo.kind === "railSaddle" && jo.tabTag === "Me15e76" && jo.design.mountType === "railsaddle" && j.name === "Me15e76_railsaddle.json", "Export JSON: " + j.name);
  await setNum("rsHoleN", 4); await settle(); const t4 = (await rs()).tag;
  let imp = await page.evaluate(t => Shell.importText(t, "x.json", document.getElementById("rs-ioMsg")), j.bytes.toString()); await settle();
  ok(imp.ok && (await rs()).tag === "Me15e76" && /Body mounts tab/.test(imp.msg) && t4 !== "Me15e76", "Import JSON loads it back: " + imp.msg);
  const saved = fs.readFileSync(path.join(RS, "fixtures", "saved-railsaddle-2026-11-22.cfg"), "utf8").trim();
  const genFile = await gen.evaluate(c => { BodyMountApp.applyState(JSON.parse(atob(c))); BodyMountApp.update(); return BodyMountApp.core.designFileText(BodyMountApp._test.readCfg()); }, saved);
  imp = await page.evaluate(t => Shell.importText(t, "rail.json", document.getElementById("rs-ioMsg")), genFile); await settle(); s = await rs();
  ok(imp.ok && s.tag === "M63d81d" && s.files[0] === "M63d81d_railsaddle_LRpair_y3.2_x5.1_z75.9.stl", "a Body Mount Generator file (kind bodymount): " + s.files[0]);
  const low = await gen.evaluate(() => { BodyMountApp.applyState(Object.assign({}, BodyMountApp.core.freshConfig(), { mountType: "lowprofile" })); return BodyMountApp.core.designFileText(BodyMountApp._test.readCfg()); });
  imp = await page.evaluate(t => Shell.importText(t, "low.json", document.getElementById("rs-ioMsg")), low);
  ok(!imp.ok && /low-profile mount from the Body Mount Generator/.test(imp.msg) && (await rs()).tag === "M63d81d", "a low-profile file is refused, by name (D9): " + imp.msg);
  await open(DIST + "#cfg=" + saved); await settle(1200); s = await rs();
  ok(s.tab === "railSaddle" && s.lit === "bodyMount" && s.tag === "M63d81d", "a Body Mount Generator link opens on the Rail saddle pane");
  const id = await page.evaluate(n => n.map(x => { const r = parseExportName(x); return r.ok ? r.kind + ":" + describeTokens(r).map(p => p.join("=")).join(";") : "no"; }),
    ["M63d81d_railsaddle_LRpair_y3.2_x5.1_z75.9.stl", "M63d81d_railsaddle_LRpair_y3.2_x5.1_z75.9_PETG.stl"].concat(["M965761_bodymount_brace_x0_y0_z25", "M965761_bodymount_brace_NYLON_x0_y0_z25"].map(n => n + ".stl"))); // the brace names built here: the publish check reads a whole literal name as a reference file
  ok(/^railsaddle:Part=Rail saddles, a left \+ right pair/.test(id[0]) && /Material=PETG/.test(id[1]) && /^bodymountgen:Part=Tie-brace/.test(id[2]) && /Material=NYLON/.test(id[3]), "Identify: " + id.join(" | "));

  console.log("8. The set: in the ZIP and BOM, the tag kept; the link keeps the pane");
  const tag0 = await page.evaluate(() => Shell._test.tag());
  await page.evaluate(() => { const c = document.getElementById("rs-inZip"); c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); }); await settle();
  const sf = await page.evaluate(() => ({ files: Shell._test.setFiles().map(f => f.name), tag: Shell._test.tag(), bom: Shell._test.bomText(Shell._test.setFiles(), Shell._test.assemblyData()), box: document.getElementById("as-part-railSaddle").checked }));
  console.log("   " + sf.bom.split("\n").filter(l => /RAIL SADDLE|Rail saddle|rail bolts|body clip/.test(l)).join("\n   "));
  ok(sf.tag === tag0 && sf.files.includes(s.files[0]) && /BODY MOUNTS: RAIL SADDLE \/ TIE-BRACE \(not part of the set tag\)/.test(sf.bom) && /10 × M3 × 14 rail bolts \(5 per part\)/.test(sf.bom) && /2 × body clip/.test(sf.bom) && sf.box, "in the set's ZIP and BOM, the set tag unchanged, Assembly's box follows");
  await page.click('#rs-mountSw button[data-kind="brace"]'); await settle();
  const hash = await page.evaluate(() => Shell._test.linkHash()); await open(DIST + hash); await settle(1200); s = await rs();
  ok(s.tab === "railSaddle" && s.kind === "brace" && (await page.evaluate(() => Shell._test.inc().railSaddle)), "the set's link reopens the Tie-brace pane, in the ZIP");
  await page.click('#rs-mountSw button[data-kind="railsaddle"]'); await settle(); s = await rs();
  ok(s.tag === "M63d81d", "and the saddle under it is the one loaded before");
  await page.screenshot({ path: path.join(OUT, "v0190-rail-saddle.png") });

  ok(errors.length === 0, "no page errors: " + errors.join(" | "));
  await browser.close();
  console.log("  golden (old page): " + GO.stats()); GO.finish(fails);
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
