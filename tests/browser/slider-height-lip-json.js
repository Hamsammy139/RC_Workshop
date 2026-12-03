#!/usr/bin/env node
/*
 * Browser checks for v0.3.4 – v0.3.6 (Slider_Flip_Height_Smooth_Spec.md, Slider_Arrow_and_JSON_IO_Spec.md):
 * front arrow on the Slider tab, JSON design files (export, import, undo, bad input, ZIP), mounts files,
 * Slider height controls, lip direction, the through-body quick build, and the reference set S83b8c6.
 * Needs Playwright + Chromium:  node tests/browser/slider-height-lip-json.js
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const S83 = fs.readFileSync(path.join(__dirname, "fixtures", "S83b8c6-v0.3.3.cfg"), "utf8").trim();
const OUT = path.join(__dirname, "out"); fs.mkdirSync(OUT, { recursive: true });
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };

(async () => {
  const { chromium } = require("playwright");
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch(); // the shared browser under tests/run-all.js (T4)
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1400, height: 900 } }); await offline(ctx);
  const errors = [];
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { if (m.type() !== "error") return; const t = m.text(); if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async url => { await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 30000 }); await idle(page, 300); };
  const settle = (ms) => idle(page, ms || 1200);
  const fp = `(a => { let h = 0x811c9dc5; const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < u.length; i++) { h ^= u[i]; h = Math.imul(h, 0x01000193) >>> 0; } return a.length + ":" + h.toString(16); })`;
  const setVal = (id, v, ev) => page.evaluate(([id, v, ev]) => { const e = document.getElementById(id); if (e.type === "checkbox") e.checked = !!v; else e.value = v; e.dispatchEvent(new Event(ev || "change", { bubbles: true })); }, [id, v, ev]);
  const click = id => page.evaluate(id => document.getElementById(id).click(), id);
  const chain = () => page.evaluate(() => Shell._test.assemblyData().chain.list.map(x => x.lvl + ": " + x.msg));

  /* ---------- 1. the reference set S83b8c6 still opens as it was ---------- */
  console.log("1. S83b8c6 (v0.3.3 link)");
  await open(DIST + "#cfg=" + S83); await settle();
  let r = await page.evaluate(() => ({ tag: Shell._test.tag(), bottomZ: Link.st.bottomZ, h: document.getElementById("sl-heightInfo").textContent }));
  ok(r.tag === "S83b8c6", `an old link keeps its set tag (got ${r.tag})`);
  ok(r.bottomZ === null && /saved before Slider height existed/.test(r.h), "an old link keeps the older height rule and says so");

  /* ---------- 2. Slider height: Auto, flush, up/down, top ---------- */
  console.log("2. Slider height");
  await page.evaluate(() => Shell._test.setTab("slider"));
  await click("sl-levelBelly"); await settle();
  r = await page.evaluate(() => { const h = SliderApp.last().P._sk.plc.height; return { auto: Link.st.bottomZ, want: h && h.want, why: h && h.autoWhy, top: SliderApp.last().P._sk.plc.bodyTopZ }; });
  ok(r.auto === "auto" && r.why === "heads" && r.want > 0, `Auto on a Match-skid slider rises clear of the screw heads (+${r.want && r.want.toFixed(2)})`);
  ok(!(await chain()).some(x => /screw head is inside/.test(x)), "no 'screw head inside the body' at Auto");
  await click("sl-bottomFlush"); await settle();
  r = await page.evaluate(() => ({ z: Link.st.bottomZ, top: SliderApp.last().P._sk.plc.bodyTopZ }));
  ok(r.z === 0 && Math.abs(r.top - 4) < 1e-6, "Flush with the skid: a 4 mm plate's flat face at +4");
  await page.evaluate(() => { const b = document.getElementById("sl-bottomUp"); b.dispatchEvent(new MouseEvent("click", { bubbles: true })); }); await settle();
  r = await page.evaluate(() => Link.st.bottomZ); ok(Math.abs(r - 0.5) < 1e-9, "▲ raises 0.5 mm");
  await page.evaluate(() => { const b = document.getElementById("sl-bottomDown"); b.dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: true })); }); await settle();
  r = await page.evaluate(() => Link.st.bottomZ); ok(Math.abs(r - 0.4) < 1e-9, "Shift+▼ lowers 0.1 mm");
  await click("sl-bottomTop"); await settle();
  r = await page.evaluate(() => { const c = SliderApp.last().P._sk; let zt = -Infinity; [c.I.plus, c.I.minus].forEach(ri => ri.contacts.forEach(k => k.forEach(p => { zt = Math.max(zt, p[1]); }))); return { top: c.plc.bodyTopZ, zt }; });
  ok(Math.abs(r.top - r.zt) < 0.02, `Level with the skid top: flat face ${r.top.toFixed(2)} = skid top ${r.zt.toFixed(2)}`);
  r = await page.evaluate(() => getComputedStyle(document.getElementById("sl-bottomZR")).display !== "none" && !document.getElementById("sl-bottomZR").closest(".adv"));
  ok(r, "the Slider height control is not an Advanced-only control");

  /* ---------- 3. riser: high slider stays connected ---------- */
  console.log("3. riser web");
  await setVal("sl-bottomZ", 25, "input"); await settle();
  r = await page.evaluate(() => { const lay = SliderApp.last().P._sk.lays.R; return { riser: lay.riser, gap: lay.gap, bond: document.querySelector("#as-tBond .v") && document.querySelector("#as-tBond .v").textContent }; });
  ok(r.riser > 15 && !(r.gap > 0), `Slider height 25: riser web ${r.riser.toFixed(1)} mm, no gap`);
  ok((await chain()).some(x => /long lever/.test(x)), "a riser over 15 mm warns");

  /* ---------- 4. lip direction ---------- */
  console.log("4. lip direction");
  await click("sl-bottomFlush"); await setVal("sl-lipDir", "down"); await settle(1800);
  r = await page.evaluate(() => { const lb = SliderApp.last(), c = lb.P._sk, s = c.sm.R, pos = lb.built.pos; let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < pos.length; i += 3) { const q = c.plc.toT(s, pos[i], pos[i + 1], pos[i + 2]); if (pos[i + 1] > 50) { lo = Math.min(lo, q[2]); hi = Math.max(hi, q[2]); } }
    return { lo, hi, top: c.plc.bodyTopZ, zLow: c.plc.height.zLow }; });
  ok(Math.abs(r.lo - r.zLow) < 0.05 && Math.abs(r.top - 10) < 1e-6, `lip down + flush: the lip's tip on the skid's belly, the plate's flat face at +10 (got lip ${r.lo.toFixed(2)}, face ${r.top.toFixed(2)})`);
  ok(r.hi <= r.top + 1e-6, "nothing at the outboard edge rises above the flat face");
  await page.evaluate(() => Shell._test.setTab("assembly"));
  await page.evaluate(() => { const c = Shell._test.vp().cams.assembly; c.yaw = 0.0001; c.pitch = Math.PI / 2 - 0.0001; }); await settle(700);
  await page.screenshot({ path: path.join(OUT, "S83b8c6-lipdown-flush-front-v0.3.6.png") });

  /* ---------- 5. front arrow on the Slider tab ---------- */
  console.log("5. front arrow");
  await page.evaluate(() => Shell._test.setTab("slider")); await settle(500);
  r = await page.evaluate(() => { const G = Shell._test.vp().groups, a = G.frontSl.children[0], b = G.front.children[0]; return { vis: G.frontSl.visible, skidVis: G.front.visible, n: G.frontSl.children.length, dir: a ? Math.sign(a.getWorldDirection ? 0 : 0) : null, x: a && a.position.x, bx: b && b.position.x }; });
  const arrow = await page.evaluate(() => { const G = Shell._test.vp().groups, a = G.frontSl.children[0]; if (!a) return null; const d = new THREE.Vector3(0, 1, 0).applyQuaternion(a.quaternion); const S = Shell._test.vp().data.sliders; let x0 = Infinity, x1 = -Infinity; [S.R, S.L].forEach(p => { for (let i = 0; i < p.length; i += 3) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); } }); return { dx: d.x, x: a.position.x, x0, x1, mode: S.mode, front: S.front }; });
  ok(r.vis && r.n === 1 && !r.skidVis, "Slider tab: its own arrow shows, the skid's is hidden");
  ok(arrow && arrow.mode === "T" && arrow.dx > 0.99 && Math.abs(arrow.x - (arrow.x1 + 4)) < 1e-6, "linked, End A front: the arrow points +X, 4 mm past the sliders' front end");
  await page.evaluate(() => Shell._test.setTab("skid")); await settle(300);
  r = await page.evaluate(() => { const G = Shell._test.vp().groups; return { sl: G.frontSl.visible, sk: G.front.visible }; });
  ok(!r.sl && r.sk, "Skid tab: only the skid's arrow");
  await setVal("sk-frontEnd", "B"); await settle(1500); await page.evaluate(() => Shell._test.setTab("slider")); await settle(400);
  const arrB = await page.evaluate(() => { const a = Shell._test.vp().groups.frontSl.children[0]; return new THREE.Vector3(0, 1, 0).applyQuaternion(a.quaternion).x; });
  ok(arrB < -0.99, "End B front: the arrow points −X");
  await setVal("sk-frontEnd", "A"); await settle(800);
  await page.evaluate(() => { const e = document.getElementById("as-partSkid"); e.checked = false; e.dispatchEvent(new Event("change", { bubbles: true })); }); await settle(1500);
  const arrW = await page.evaluate(() => { const S = Shell._test.vp().data.sliders, a = Shell._test.vp().groups.frontSl.children[0]; return { mode: S.mode, dx: new THREE.Vector3(0, 1, 0).applyQuaternion(a.quaternion).x }; });
  ok(arrW.mode === "world" && arrW.dx < -0.99, "no skid in the set: the arrow points out of the slider's x = 0 end (−X)");
  await page.evaluate(() => { const e = document.getElementById("as-partSkid"); e.checked = true; e.dispatchEvent(new Event("change", { bubbles: true })); }); await settle(1500);
  r = await page.evaluate(() => document.getElementById("sl-hud").textContent);
  ok(/amber arrow = front/.test(r), "the Slider HUD names the arrow");

  /* ---------- 6. JSON design files ---------- */
  console.log("6. JSON design files");
  await open(DIST + "#cfg=" + S83); await settle();
  await page.evaluate(() => Shell._test.setTab("assembly")); await settle(400);
  const setF = await page.evaluate(() => Shell.designFile("set"));
  const env = JSON.parse(setF.text);
  ok(env.format === "rssd-design" && env.formatVersion === 1 && env.kind === "set" && env.setTag === "S83b8c6" && env.design && env.design.v === 1, "set file: envelope + the combined design");
  ok(/^rock_slider_skid_set_S83b8c6_.*\.json$/.test(setF.name), `set file name follows the ZIP name (${setF.name})`);
  ok(setF.text.includes("\n  \"design\": {"), "pretty-printed, 2-space indent");
  const before = await page.evaluate(`(() => ({ tag: Shell._test.tag(), sk: ${fp}(new Float32Array(SkidApp.exportMesh(SkidApp.readP()).pos)), sl: ${fp}(new Float32Array(SliderApp.last().world)) }))()`);
  await open(DIST); await settle();
  await page.evaluate(() => Shell._test.setTab("skid")); await settle(300);
  const imp = await page.evaluate(t => Shell.importText(t, "set.json", document.getElementById("sk-ioMsg")), setF.text); await settle(1800);
  const after = await page.evaluate(`(() => ({ tag: Shell._test.tag(), sk: ${fp}(new Float32Array(SkidApp.exportMesh(SkidApp.readP()).pos)), sl: ${fp}(new Float32Array(SliderApp.last().world)), tab: Shell._test.getTab(), msg: document.getElementById("sk-ioMsg").textContent }))()`);
  ok(imp.ok && after.tag === before.tag && after.sk === before.sk && after.sl === before.sl, "round trip: same set tag, byte-identical skid and slider");
  ok(after.tab === "skid", "the import stays on the current tab (the file was saved on Assembly)");
  ok(/Loaded set S83b8c6 from set\.json/.test(after.msg) && /Undo/.test(after.msg), "the message names what was loaded and offers Undo");
  // undo
  await page.evaluate(() => document.querySelector("#sk-ioMsg .undoImport").click()); await settle(1800);
  r = await page.evaluate(() => Shell._test.tag()); ok(r !== "S83b8c6", "Undo puts the page back as it was before the import");
  // half files
  await page.evaluate(t => Shell.importText(t, "set.json", document.getElementById("sk-ioMsg")), setF.text); await settle(1800);
  const skF = await page.evaluate(() => Shell.designFile("skid")), slF = await page.evaluate(() => Shell.designFile("slider"));
  ok(JSON.parse(skF.kind === undefined ? skF.text : skF.text).kind === "skid" && /\.json$/.test(skF.name), `skid file (${skF.name})`);
  const slE = JSON.parse(slF.text);
  ok(slE.kind === "slider" && slE.design.slider && slE.design.link && "skidAtX" in slE.design.link && "bottomZ" in slE.design.link && !("explode" in slE.design.link), "slider file carries the placement keys only");
  await open(DIST); await settle();
  const tagFresh = await page.evaluate(() => Shell._test.tag());
  await page.evaluate(t => Shell.importText(t, "skid.json", document.getElementById("as-ioMsg")), skF.text); await settle(1500);
  r = await page.evaluate(() => ({ len: SkidApp.readP().lenX, sl: SliderApp.last().P.sliderLength, msg: document.getElementById("as-ioMsg").textContent }));
  ok(r.len === 52.5 && r.sl === 230 && /The sliders were left as they were/.test(r.msg), "a skid file fills the skid only");
  await page.evaluate(t => Shell.importText(t, "slider.json", document.getElementById("as-ioMsg")), slF.text); await settle(1800);
  r = await page.evaluate(() => ({ sl: SliderApp.last().P.sliderLength, flat: SliderApp.last().P.flatBody, tag: Shell._test.tag() }));
  ok(r.sl === 140 && r.flat === true && r.tag === "S83b8c6", "then the slider file: the whole set is back (same tag)");
  void tagFresh;
  // bad input
  const bad = await page.evaluate(() => {
    const t0 = Shell._test.tag(), out = [];
    for (const [t, why] of [["", "empty"], ["[]", "array"], ["null", "null"], ["\u0000\u0001garbage", "junk"], [JSON.stringify({ format: "rssd-design", formatVersion: 2, kind: "set", design: {} }), "newer format"],
      [JSON.stringify({ format: "rssd-mounts", formatVersion: 1, kind: "mounts" }), "mounts file"], [JSON.stringify({ format: "rssd-design", formatVersion: 1, kind: "set" }), "no design"], ["x".repeat(5 * 1024 * 1024 + 10), "6 MB"]]) {
      const r = Shell.importText(t, why, null); out.push({ why, ok: r.ok, msg: r.msg });
    }
    return { out, same: Shell._test.tag() === t0 };
  });
  ok(bad.out.every(x => !x.ok) && bad.same, "bad input is refused and changes nothing: " + bad.out.filter(x => x.ok).map(x => x.why).join(","));
  ok(bad.out.find(x => x.why === "mounts file").msg.includes("mounts file, not a design"), "a mounts file is named as such");
  r = await page.evaluate(t => Shell.importText("﻿" + t, "bom.json", null).ok, setF.text); ok(r, "a UTF-8 BOM is fine");
  // old formats through the file path: a bare old slider object and a v0.1.0 combined link
  const v010 = fs.readFileSync(path.join(__dirname, "fixtures", "S7ea3f9-v0.1.0.cfg"), "utf8").trim();
  r = await page.evaluate(t => Shell.importText(t, "old-link.txt", null), "#" + v010); ok(r.ok, "a v0.1.0 link pasted into a file loads: " + r.msg);
  // file input + drop zone
  await page.evaluate(() => Shell._test.setTab("assembly"));
  const tmp = path.join(OUT, "_set-roundtrip.json"); fs.writeFileSync(tmp, setF.text);
  await page.setInputFiles("#as-jsonFile", tmp); await settle(1800);
  r = await page.evaluate(() => Shell._test.tag()); ok(r === "S83b8c6", "the hidden file input imports a set file");
  await page.evaluate(async t => { const dt = new DataTransfer(); dt.items.add(new File([t], "dropped.json", { type: "application/json" })); const dz = document.getElementById("as-idDrop"); dz.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true })); }, setF.text); await settle(1800);
  r = await page.evaluate(() => document.getElementById("as-importMsg").textContent); ok(/Loaded set S83b8c6 from dropped\.json/.test(r), "a .json dropped on the Assembly drop zone is imported");
  r = await page.evaluate(() => ["sk-exportJson", "sk-importJson", "sk-mountsFile", "sl-exportJson", "sl-importJson", "sl-mountsFile", "as-exportJson", "as-importJson", "as-mountsFile", "as-importFileBtn"].every(id => !!document.getElementById(id)));
  ok(r, "Export / Import JSON and Download mounts on all three tabs");
  // mounts files
  const mounts = await page.evaluate(() => { const both = JSON.parse(Shell.mountsFile("both").text), sl = JSON.parse(Shell.mountsFile("slider").text), sk = JSON.parse(Shell.mountsFile("skid").text);
    const rows = Shell._test.assemblyData().rows; return { both, sl, sk, rows: rows.length, skidLM: JSON.parse(SkidApp.linkMounts()) }; });
  const slHoles = Object.values(mounts.sl.slider.holes).reduce((n, a) => n + a.length, 0);
  ok(mounts.both.format === "rssd-mounts" && mounts.both.skid && mounts.both.slider, "mounts 'Both': skid and slider in one file");
  ok(slHoles === mounts.rows, `slider mounts list every screw in the Assembly table (${slHoles} = ${mounts.rows})`);
  ok(JSON.stringify(mounts.sk.lowerLinkMounts) === JSON.stringify(mounts.skidLM.lowerLinkMounts), "skid mounts file = Copy link mounts");
  // ZIP carries design.json
  const [dl] = await Promise.all([page.waitForEvent("download"), page.evaluate(() => Shell.exportPart("set"))]);
  const zp = path.join(OUT, "_set.zip"); await dl.saveAs(zp); const zb = fs.readFileSync(zp).toString("latin1");
  ok(zb.includes("design.json") && zb.includes('"format": "rssd-design"') && zb.includes("DESIGN FILE"), `the set ZIP holds design.json and BOM.txt points to it (${[zb.includes("design.json"), zb.includes('"format": "rssd-design"'), zb.includes("DESIGN FILE"), zb.length].join(" ")})`);

  /* ---------- 7. through-body quick build ---------- */
  console.log("7. through-body quick build");
  await open(DIST); await settle();
  await page.evaluate(() => Shell._test.setTab("slider"));
  await page.evaluate(() => { const q = document.getElementById("sl-quickBuild"); const i = [...q.options].findIndex(o => o.text === "Through-body mount"); q.selectedIndex = i; q.dispatchEvent(new Event("change", { bubbles: true })); }); await settle(4000);
  r = await page.evaluate(() => ({ note: document.getElementById("sl-note").textContent, sm: document.getElementById("sl-mSmooth").textContent, cls: document.getElementById("sl-mSmoothBox").className, h: Link.st.bottomZ, opts: [...document.getElementById("sl-quickBuild").options].map(o => o.text) }));
  ok(r.opts.includes("Through-body mount") && !r.opts.some(o => /strap/i.test(o)), "the quick build is 'Through-body mount'");
  ok(!/strap slot/.test(r.note) && !/unpaired/.test(r.note), "no strap slots, watertight");
  const deg = parseFloat(r.sm), rad = parseFloat((r.sm.match(/R(\d+)/) || [])[1]);
  ok(deg <= 15 && rad >= 60 && !/warn/.test(r.cls), `smoothness tile ${r.sm} (≤ 15°, ≥ R60)`);
  ok(r.h === "auto", "a quick build with a skid starts at Auto height");
  const ch = await chain();
  ok(!ch.some(x => /^bad/.test(x)), "through-body at Auto: no bad status");
  await page.evaluate(() => { const c = Shell._test.vp().cams.slider; c.yaw = -0.9; c.pitch = 2.3; }); await settle(700);
  await page.screenshot({ path: path.join(OUT, "through-body-underside-v0.3.6.png") });

  console.log(errors.length ? "\n" + errors.join("\n") : "\nzero page/console errors");
  if (errors.length) fails++;
  console.log(`\n${passes} passed, ${fails} failed`);
  await browser.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
