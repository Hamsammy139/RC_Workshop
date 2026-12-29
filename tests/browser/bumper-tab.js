#!/usr/bin/env node
/*
 * Browser checks for the Bumper tab (v0.4.0 fold-in, v0.4.1–v0.4.3 styles; Bumper_Foldin_and_Test_Speedup_Spec.md §4.6, §5.8).
 * Needs Playwright + Chromium:  node tests/browser/bumper-tab.js
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const OLD = "file://" + path.join(ROOT, "backups", "rock_slider_skid_designer_v0.3.9_pre-bumper.html");
const FIX = path.join(__dirname, "fixtures");
const OUT = path.join(__dirname, "out"); fs.mkdirSync(OUT, { recursive: true });
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
const b64e = s => Buffer.from(s, "utf8").toString("base64");

(async () => {
  const { launch, idle, offline, dlBytes } = require("./helpers.js");
  const browser = await launch(); // the shared browser under tests/run-all.js (downloads via dlBytes)
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); await offline(ctx);
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { if (m.type() !== "error") return; const t = m.text(); if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 800); };
  const settle = () => idle(page, 1200);
  const setVal = (id, v, ev) => page.evaluate(([id, v, ev]) => { const e = document.getElementById(id); if (e.type === "checkbox") e.checked = !!v; else e.value = v; e.dispatchEvent(new Event(ev || "change", { bubbles: true })); }, [id, v, ev]);
  const snap = () => page.evaluate(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name) }));
  const note = () => page.evaluate(() => ({ text: document.getElementById("bp-note").textContent, cls: document.getElementById("bp-note").className }));

  console.log("1. Bumper out of the set: every fixture and the fresh page keep v0.3.9's tag and file names");
  const fixtures = fs.readdirSync(FIX).filter(f => f.endsWith(".cfg"));
  const G1 = require("../golden.js").golden("browser-v039-snaps", { salt: [OLD.replace(/^file:\/\//, "")] });
  for (const f of [null].concat(fixtures)) {
    const h = f ? "#cfg=" + fs.readFileSync(path.join(FIX, f), "utf8").trim() : "";
    const a = await G1.oracleAsync(h, async () => { await open(OLD + h); await settle(); return await snap(); }); // v0.3.9's side, stored once
    await open(DIST + h); await settle(); const b = await snap();
    ok(a.tag === b.tag && JSON.stringify(require("./helpers.js").noMat(a.files)) === JSON.stringify(b.files), `${f || "fresh page"}: same tag (${a.tag} / ${b.tag}) and file names`);
  }
  console.log("  golden (v0.3.9 side): " + G1.stats());

  console.log("2. The Bumper tab");
  await open(DIST); await settle();
  const base = await snap();
  await page.click('#tabBar button[data-tab="bumper"]'); await settle();
  ok(await page.evaluate(() => !document.getElementById("bp-app").hidden && !document.getElementById("bp-dockwrap").hidden && !document.getElementById("bp-hud").hidden), "panel, dock and HUD shown");
  ok(await page.evaluate(() => document.getElementById("sk-app").hidden && document.getElementById("as-app").hidden), "the other tabs' panels hidden");
  ok(await page.evaluate(() => { const g = Shell._test.vp().groups; return g.x_bumper && g.x_bumper.visible && g.x_bumper.children.filter(m => !m.userData.tabOnly).length === 5 && !g.skid.visible && !g.sliders.visible; }), "viewport: 2 mounts + 3 bars, skid and sliders hidden");
  let n = await note(); ok(/2 mounts 49 × 42\.5 × 2\.8 · 3 bars Ø8 · 83 wide/.test(n.text) && !/bad|warn/.test(n.cls), `default note (v0.15.0: the width follows the skid's rails, 83 outside): ${n.text}`);
  ok(await page.evaluate(() => document.querySelectorAll("#bp-holeTbl tr").length === 1 + 3 + 2), "hole table: 3 bar holes + hook + slot");
  const tiles = await page.evaluate(() => [...document.querySelectorAll("#bp-grid .m")].map(t => t.querySelector(".v").textContent));
  ok(tiles[0] === "49×42.5mm" && tiles[2] === "83mm" && /M3×10/.test(tiles[5]), `tiles: ${tiles.slice(0, 6).join(" | ")}`);
  ok((await snap()).tag === base.tag, "designing a bumper leaves the set tag alone while it is out of the set");
  await page.screenshot({ path: path.join(OUT, "v040_bumper_default.png") });

  console.log("3. Width from the frame (75, a variable) and from the rails");
  // v0.15.0: a fresh bumper follows the Skid tab's rails; untick that to type the frame width
  if (await page.evaluate(() => document.getElementById("bp-followSkid").checked)) { await page.click("#bp-followSkid"); await settle(); }
  await setVal("bp-bbFrameW", 82, "input"); await settle();
  ok(await page.evaluate(() => BumperApp.current().L === 82), "frame width 82 → bars 82 long");
  await setVal("bp-bbLenMode", "rail"); await settle();
  const rw = await page.evaluate(() => { const s = SkidApp.current().P; return s.widY + 2 * s.railThk; });
  ok(await page.evaluate(rw => Math.abs(BumperApp.current().L - rw) < 1e-6, rw), `From the rails → ${rw} (the skid's outside width)`);
  ok(await page.evaluate(() => document.getElementById("bp-bbFrameW").disabled), "frame width greyed in From the rails");
  await setVal("bp-bbLenMode", "frame"); await setVal("bp-bbFrameW", 75, "input"); await settle();

  console.log("4. Quick builds (v0.5.1: Measured bar stack + the body styles) and the v0.4 styles as key settings");
  const qk = await page.evaluate(() => [...document.querySelectorAll("#bp-quick option")].map(o => o.value));
  ok(qk[0] === "measured" && qk.length === 12 && !qk.includes("comp") && !qk.includes("wide"), `quick builds: ${qk.join(", ")}`);
  await page.selectOption("#bp-quick", "measured"); await page.click("#bp-quickGo"); await settle();
  { const r = await page.evaluate(() => { const c = BumperApp.current(); return { bars: c.bars.length, parts: c.S.parts.length, L: c.L }; });
    ok(r.bars === 3 && r.parts === 0 && r.L === 75, `measured: ${r.bars} bars + ${r.parts} parts, ${r.L} wide`); }
  // the retired v0.4 quick builds, set key by key (every style key reset first, as a quick build does)
  const want = { comp: [1, 1], lowered: [2, 1], prerunner: [1, 1], winch: [0, 1], wide: [1, 2] };
  for (const q of Object.keys(want)) {
    await page.evaluate(q => { const C = BumperApp.core, reset = { bpT: C.BP_DEFAULTS.bpT }; Object.keys(C.BS_DEFAULTS).forEach(k => { reset[k] = C.BS_DEFAULTS[k]; });
      BumperApp.applyState(Object.assign(BumperApp.getState(), reset, C.BS_LEGACY_SETS[q].set)); }, q); await settle();
    const r = await page.evaluate(() => { const c = BumperApp.current(); return { bars: c.bars.length, parts: c.S.parts.length, wt: c.S.parts.every(p => p.watertight), bad: c.list.filter(x => x.lvl === "bad").map(x => x.msg) }; });
    ok(r.bars === want[q][0] && r.parts === want[q][1], `v0.4 ${q}: ${r.bars} bars + ${r.parts} parts`);
    ok(r.wt && !r.bad.length, `v0.4 ${q}: watertight, no errors${r.bad.length ? " — " + r.bad.join(" / ") : ""}`);
    if (q === "comp" || q === "lowered" || q === "wide") await page.screenshot({ path: path.join(OUT, `v040_bumper_${q}.png`) });
  }
  ok(await page.evaluate(() => document.querySelectorAll("#bp-partBtns button").length === 2), "a download button per span part (beam, wings)");
  console.log("5. In the set: tag, files, BOM, Assembly");
  await page.check("#bp-inSet"); await settle();
  const inn = await snap();
  ok(inn.tag !== base.tag, `the set tag changes (${base.tag} → ${inn.tag})`);
  const bf = inn.files.filter(f => /_bumper(mount|bar|beam|wing)_/.test(f));
  ok(bf.length === 4 && bf.every(f => f.startsWith(inn.tag)), `set files gain the bumper parts: ${bf.join(", ")}`);
  ok(/_bumperwing_fw75_wg125s30_x2\.stl$/.test(bf.find(f => /wing/.test(f)) || ""), "wing name: frame width first (v0.5.4), then copies (v0.7.0: no material)");
  const bom = await page.evaluate(() => { const A = Shell._test.assemblyData(); return Shell._test.bomText(Shell._test.setFiles(), A); });
  ok(/FRONT BUMPER/.test(bom) && /Wings \(pair\)/.test(bom) && /M3×16–18/.test(bom), "BOM: a FRONT BUMPER section with its parts and screws");
  ok(await page.evaluate(() => document.getElementById("as-partBumper").checked), "the Assembly checkbox follows");
  await page.click('#tabBar button[data-tab="assembly"]'); await settle();
  const pl = await page.evaluate(() => { const g = Shell._test.vp().groups.x_bumper, c = BumperApp.current(); return { vis: g.visible, x: g.position.x, want: c.pl.place.x, z: g.position.z }; });
  ok(pl.vis && Math.abs(pl.x - pl.want) < 1e-6 && pl.x > 100, `Assembly: the bumper is shown ${pl.x.toFixed(1)} ahead of the skid centre`);
  await page.screenshot({ path: path.join(OUT, "v040_assembly.png") });
  await page.uncheck("#as-partBumper"); await settle();
  ok((await snap()).tag === base.tag && await page.evaluate(() => !Shell._test.vp().groups.x_bumper.visible), "out of the set again: the tag returns, the bumper leaves the Assembly");
  await page.check("#as-partBumper"); await settle();

  console.log("6. Link round trip and the design file");
  const h = await page.evaluate(() => Shell._test.linkHash());
  const before = await page.evaluate(() => ({ tag: Shell._test.tag(), P: BumperApp.getState() }));
  await open(DIST + h); await settle();
  const after = await page.evaluate(() => ({ tag: Shell._test.tag(), P: BumperApp.getState(), inc: Shell._test.inc().bumper }));
  ok(after.tag === before.tag && after.inc && after.P.bsWing === true && after.P.bsStyle === "beam", `the link reopens the same set (${after.tag}) with the bumper in it`);
  const df = await page.evaluate(() => JSON.parse(Shell.designFile("set").text));
  ok(df.design.bumper && df.design.ui.inc.bumper === true, "design.json carries the bumper");

  console.log("7. A standalone generator link (bumper tab)");
  const legacy = { lenX: "52.5", widY: "78", thkZ: "9.65", bpT: "3", bpBars: "0, 0\n1.154, 16.4596", bbCount: "2", bbLenMode: "typed", bbLen: "70", bpEarOn: true, _part: "bumper", _mode: "advanced" };
  await open(DIST + "#cfg=" + b64e(JSON.stringify(legacy))); await settle();
  const lg = await page.evaluate(() => ({ tab: Shell._test.getTab(), P: BumperApp.readP(), L: BumperApp.current().L, holes: BumperApp.current().BM.holes.length, inc: Shell._test.inc().bumper }));
  ok(lg.tab === "bumper" && lg.P.bpT === 3 && lg.L === 70 && lg.holes === 2 && !lg.inc, "opens on the Bumper tab with its settings (bumper not in the set)");

  console.log("8. Plan: pick a hole and nudge it; Down arm");
  await open(DIST); await settle(); await page.click('#tabBar button[data-tab="bumper"]'); await settle();
  const at = await page.evaluate(() => { const r = document.getElementById("bp-planCv").getBoundingClientRect(), p = BumperApp.planAt(1); return p && [r.left + p[0], r.top + p[1]]; });
  if (at) { await page.mouse.move(at[0], at[1]); await page.mouse.down(); await page.mouse.up(); }
  const picked = await page.evaluate(() => /class="sel"/.test(document.getElementById("bp-holeTbl").innerHTML));
  if (picked) { const b0 = await page.evaluate(() => document.getElementById("bp-bpBars").value); await page.focus("#bp-planCv"); await page.keyboard.press("ArrowRight"); await settle();
    const b1 = await page.evaluate(() => document.getElementById("bp-bpBars").value); ok(b1 !== b0, "arrow key moves the picked hole"); }
  else ok(false, "could not pick a hole on the plan");
  await setVal("bp-bpArmDir", "down"); await settle();
  const dn = await page.evaluate(() => ({ ys: BumperApp.current().BM.holes.map(h => h.y), note: document.getElementById("bp-note").className, name: BumperApp.files(true)[0].name }));
  ok(dn.ys.slice(1).every(y => y < 0) && /_dn_/.test(dn.name), `Down: holes hang below B1, name has dn (${dn.name})`);

  console.log("9. Downloads");
  const dl = async (sel) => { const [d] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), require("./helpers.js").tap(page, sel)]); return { name: d.suggestedFilename(), buf: await dlBytes(d) }; };
  const z = await dl("#bp-dl");
  const names = [...z.buf.toString("latin1").matchAll(/([A-Za-z0-9_.\-]+\.(stl|svg|dxf|json|txt))PK/g)].map(m => m[1]);
  ok(/_bumper\.zip$/.test(z.name) && z.buf.length > 20000, `bumper ZIP ${z.name} (${(z.buf.length / 1024).toFixed(0)} KB)`);
  const m1 = await dl('#bp-links button[data-act="mounts"]');
  ok(/_bumpermount_.*_x2\.stl$/.test(m1.name) && m1.buf.length > 84 + 50 * 1000, `mounts STL ${m1.name}`);
  const sv = await dl('#bp-links button[data-act="svg"]');
  ok(/\.svg$/.test(sv.name) && /<svg/.test(sv.buf.toString()), `mount SVG ${sv.name}`);
  void names;

  ok(!errors.length, "no page errors" + (errors.length ? ": " + errors.slice(0, 5).join(" | ") : ""));
  G1.finish(fails);
  await browser.close();
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
