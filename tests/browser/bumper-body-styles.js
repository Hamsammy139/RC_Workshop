#!/usr/bin/env node
/*
 * Browser checks for the v0.5.1 bumper body (Bumper_Body_Styles_Spec.md §8): the quick-build list, every body style builds and
 * draws with no errors, height (move, stretch) and width change the body but never the mounts, the one-click height fixes, the
 * set tag, set files, BOM, link round trip, downloads.  Needs Playwright + Chromium:  node tests/browser/bumper-body-styles.js
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const OUT = path.join(__dirname, "out"); fs.mkdirSync(OUT, { recursive: true });
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };

(async () => {
  const { launch, idle, offline, dlBytes } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); await offline(ctx);
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { if (m.type() !== "error") return; const t = m.text(); if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 800); };
  const settle = () => idle(page, 1200);
  const setVal = (id, v, ev) => page.evaluate(([id, v, ev]) => { const e = document.getElementById(id); if (e.type === "checkbox") e.checked = !!v; else e.value = v; e.dispatchEvent(new Event(ev || "change", { bubbles: true })); }, [id, v, ev]);
  const snap = () => page.evaluate(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name) }));
  const quick = async k => { await page.selectOption("#bp-quick", k); await page.click("#bp-quickGo"); await settle(); };
  const cur = () => page.evaluate(() => { const c = BumperApp.current(), b = c.S.parts.find(p => p.kind === "bumperbody"), I = c.S.info.body;
    let fp = 0; for (let i = 0; i < c.M.pos.length; i += 7) fp = (fp * 31 + Math.round(c.M.pos[i] * 1000)) % 1000000007;
    return { parts: c.S.parts.map(p => p.kind), wt: c.S.parts.every(p => p.watertight), bad: c.list.filter(x => x.lvl === "bad").map(x => x.msg), warn: c.list.filter(x => x.lvl === "warn").map(x => x.msg),
      mount: fp, L: c.L, body: b ? { n: b.pos.length } : null, I: I ? { top: I.top, bottom: I.bottom, pose: I.pose, flush: I.flush, W: I.B.W, H: I.B.H } : null,
      drawn: Shell._test.vp().groups.x_bumper.children.filter(m => !m.userData.tabOnly).length, // v0.5.4: not the display-only ghosts
      files: BumperApp.files(true).map(f => f.name) }; });

  console.log("1. The quick builds");
  await open(DIST); await settle();
  const base = await snap();
  await page.click('#tabBar button[data-tab="bumper"]'); await settle();
  const m0 = await cur();
  const list = await page.evaluate(() => [...document.querySelectorAll("#bp-quick option")].map(o => [o.value, o.textContent]));
  ok(list.length === 12 && list[0][0] === "measured" && list[0][1] === "Measured bar stack", `Measured bar stack + 11 body styles: ${list.map(l => l[1]).join(" · ")}`);
  let m1 = null;
  for (const [k, label] of list.slice(1)) {
    await quick(k); const r = await cur();
    ok(r.parts[0] === "bumperbody" && r.wt && !r.bad.length && !r.warn.length, `${label}: ${r.parts.join(" + ")}, closed, no errors or warnings${r.bad.concat(r.warn).length ? " — " + r.bad.concat(r.warn).join(" / ") : ""}`);
    // v0.9.0: every body quick build has 2 bar holes (B1, B2) and no recovery hook: the same plates each time, 83 apart
    // (v0.15.0: the fresh bumper's width follows the skid's rails, 83 outside at the skid's defaults; it was a typed 75)
    const pl = await page.evaluate(() => ({ n: BumperApp.current().BM.holes.length, off: !!BumperApp.current().BM.hookOff }));
    if (!m1) m1 = r.mount;
    ok(r.mount === m1 && r.L === 83 && pl.n === 2 && pl.off, `${label}: 2 bar holes, no hook, the same plates 83 apart`);
    ok(r.drawn === 2 + r.parts.length && r.I.flush, `${label}: drawn (${r.drawn} meshes), prints ${r.I.pose === "top" ? "upside down" : "right way up"} without supports`);
    if (["plate", "expedition", "ranch", "lowered"].includes(k)) await page.screenshot({ path: path.join(OUT, `v051_bumper_${k}.png`) });
  }
  ok(await page.evaluate(() => document.querySelector('#bp-links button[data-act="bars"]').hidden), "no crossing bars: the Bars STL button is hidden");
  ok((await snap()).tag === base.tag, "designing bumper bodies leaves the set tag alone while the bumper is out of the set");
  await quick("measured"); { const r = await cur(); ok(r.parts.length === 0 && r.files.length === 2 && await page.evaluate(() => BumperApp.current().BM.holes.length === 3), "Measured bar stack again: the 3-bar bumper (the hook left as the body builds set it)");
    ok(!(await page.evaluate(() => document.querySelector('#bp-links button[data-act="bars"]').hidden)), "Measured bar stack: the Bars STL button is back"); }

  console.log("2. Height: move and stretch; width");
  await quick("plate"); const p0 = await cur();
  await setVal("bp-bfTop", 30, "input"); await settle(); const p1 = await cur();
  ok(Math.abs(p1.I.top - 30) < 1e-9 && Math.abs(p1.I.bottom - 2) < 1e-9 && p1.mount === p0.mount, "Top above B1 30: the body moves up 8 (top 30, bottom 2), the mounts don't change");
  await setVal("bp-bfStretch", 150, "input"); await settle(); const p2 = await cur();
  ok(Math.abs(p2.I.H - 42) < 1e-9 && Math.abs(p2.I.top - 30) < 1e-9 && Math.abs(p2.I.bottom + 12) < 1e-9 && p2.mount === p0.mount, `stretch 150 %: face 42 from the top (top 30, bottom ${p2.I.bottom})`);
  await setVal("bp-bfAnchor", "bottom"); await settle(); const p3 = await cur();
  ok(Math.abs(p3.I.bottom - 2) < 1e-9 && Math.abs(p3.I.top - 44) < 1e-9, "stretch from the bottom: the bottom stays at 2, the top goes to 44");
  await setVal("bp-bfW", 160, "input"); await settle(); const p4 = await cur();
  ok(p4.I.W === 160 && /bf160x42/.test(p4.files[1]), `overall width 160: ${p4.files[1]}`);
  await quick("plate");
  await setVal("bp-bfH", 22, "input"); await setVal("bp-bfTop", 19, "input"); await settle();
  const fx = await page.evaluate(() => ({ shown: !document.getElementById("bp-bodyFix").hidden, up: document.getElementById("bp-bodyUp").textContent, dn: document.getElementById("bp-bodyDn").textContent }));
  ok(fx.shown && /21/.test(fx.up) && /17\.5/.test(fx.dn), `an in-between height offers the fixes: "${fx.up}" / "${fx.dn}"`);
  /* v0.7.0: the print fix row is hidden (data-hidden="print"); the button still works */ await page.evaluate(() => document.getElementById("bp-bodyUp").click()); await settle(); const p5 = await cur();
  ok(p5.I.flush && Math.abs(p5.I.top - 20.96) < 0.06 && await page.evaluate(() => document.getElementById("bp-bodyFix").hidden), `one click: top ${p5.I.top}, flush, no supports`);

  console.log("3. Greyed controls");
  await quick("measured");
  ok(await page.evaluate(() => ["bp-bfW", "bp-bfTop", "bp-bfStretch", "bp-bgKind", "bp-bkOn"].every(id => document.getElementById(id).disabled)), "bars only: the body, guard and shackle controls are greyed");
  await quick("baja");
  ok(await page.evaluate(() => !document.getElementById("bp-bfW").disabled && !document.getElementById("bp-bgOD").disabled && document.getElementById("bp-bgInner").disabled && document.getElementById("bp-bsWing").disabled), "baja: body + hoop controls live; grille-guard-only and v0.4 wing controls greyed");

  console.log("4. In the set: tag, files, BOM; link round trip");
  await quick("expedition");
  await page.check("#bp-inSet"); await settle();
  const inn = await snap();
  ok(inn.tag !== base.tag, `the set tag changes (${base.tag} → ${inn.tag})`);
  const bf = inn.files.filter(f => /_bumper(mount|body|guard)_/.test(f));
  ok(bf.length === 3 && bf.every(f => f.startsWith(inn.tag)) && bf.some(f => /_bumperbody_fw83_bf200x30_d24_top23_sw14_k5_sk\.stl$/.test(f)) && bf.some(f => /_bumperguard_gb5h34_m2\.stl$/.test(f)), `set files: ${bf.join(", ")}`);
  const bom = await page.evaluate(() => { const A = Shell._test.assemblyData(); return Shell._test.bomText(Shell._test.setFiles(), A); });
  ok(/FRONT BUMPER/.test(bom) && /Bumper body/.test(bom) && /6 × M2×1\d|M2×1\d/.test(bom) && /Shackle tabs/.test(bom) && /lying flat/.test(bom), "BOM: body, guard, M2 cross screws, shackle tabs, print notes");
  const h = await page.evaluate(() => Shell._test.linkHash());
  const before = await page.evaluate(() => ({ tag: Shell._test.tag(), P: BumperApp.getState() }));
  await open(DIST + h); await settle();
  const after = await page.evaluate(() => ({ tag: Shell._test.tag(), P: BumperApp.getState(), inc: Shell._test.inc().bumper }));
  ok(after.tag === before.tag && after.inc && after.P.bsStyle === "body" && after.P.bgKind === "bull" && after.P.bfWc === 112, `the link reopens the same set (${after.tag}) with the body and guard`);
  const ds = await page.evaluate(() => Shell._test.designState(true).bumper), df = await page.evaluate(() => JSON.parse(Shell.designFile("set").text));
  ok(ds.bsStyle === "body" && !("bfW" in ds) && !("bfStretch" in ds) && ds.bfWc === 112 && ds.bgKind === "bull", "the tagged design state leaves body keys at their defaults out and keeps the changed ones");
  ok(df.design.bumper && df.design.bumper.bsStyle === "body" && df.design.bumper.bgKind === "bull", "design.json carries the body and guard");

  console.log("5. Downloads");
  await page.click('#tabBar button[data-tab="bumper"]'); await settle();
  const dl = async (sel) => { const [d] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), require("./helpers.js").tap(page, sel)]); return { name: d.suggestedFilename(), buf: await dlBytes(d) }; };
  const bb = await dl('#bp-partBtns button[data-act="part:body"]');
  ok(/_bumperbody_.*\.stl$/.test(bb.name) && bb.buf.length === 84 + 50 * bb.buf.readUInt32LE(80), `body STL ${bb.name} (${bb.buf.readUInt32LE(80)} triangles)`);
  const gg = await dl('#bp-partBtns button[data-act="part:guard"]');
  ok(/_bumperguard_.*\.stl$/.test(gg.name) && gg.buf.length === 84 + 50 * gg.buf.readUInt32LE(80), `guard STL ${gg.name}`);
  const z = await dl("#bp-dl");
  const names = [...z.buf.toString("latin1").matchAll(/([A-Za-z0-9_.\-]+\.(stl|svg|dxf|json|txt))/g)].map(m => m[1]);
  ok(names.some(n => /_bumperbody_/.test(n)) && names.some(n => /_bumperguard_/.test(n)) && names.includes("bumper.json"), `bumper ZIP ${z.name} has the body and the guard`);

  ok(!errors.length, "no page errors" + (errors.length ? ": " + errors.slice(0, 5).join(" | ") : ""));
  await browser.close();
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
