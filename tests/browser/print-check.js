#!/usr/bin/env node
/*
 * v0.17.0: practice builds, checked the way a slicer sees them.
 *
 *   node tests/browser/print-check.js [--quick] [--report=out.json] [--keep=dir]
 *
 * Builds whole sets and every quick build / preset on every tab (and the saved fixtures), takes the exact files the
 * set ZIP would hold (Shell._test.setFiles), and checks each STL:
 *   - closed and manifold: every edge has exactly two faces, in opposite directions; no zero-area faces; outward (volume > 0)
 *   - fits the printers: a 220 × 220 × 270 bed (and 256³), in some turn on the bed
 *   - lies on the bed: the lowest face is flat, with enough contact area to stay put
 *   - overhang: the share of the underside steeper than 45° away from the bed (reported: the app's own checks say
 *     when a part needs supports)
 * A part that isn't closed or doesn't fit the bed fails. The tab's own status (Ready / Check / Fix) is recorded beside it.
 */
"use strict";
const path = require("path"), fs = require("fs");
const { launch, idle, offline } = require("./helpers");
const ROOT = path.join(__dirname, "..", "..");
const PAGE = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const arg = (k, d) => { const a = process.argv.find(x => x.startsWith("--" + k + "=")); return a ? a.slice(k.length + 3) : d; };
const QUICK = process.argv.includes("--quick"), KEEP = arg("keep", "");
const FIX = path.join(__dirname, "fixtures");
const BED = [[220, 220, 270], [256, 256, 256]];

let fails = 0, passes = 0; const findings = [];
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); findings.push(m); } };

/* ---------------- STL checks ---------------- */
function readSTL(buf) {
  const n = buf.readUInt32LE(80); if (84 + n * 50 !== buf.length) throw new Error(`STL size ${buf.length} doesn't match ${n} faces`);
  const tri = new Float64Array(n * 9);
  for (let i = 0; i < n; i++) for (let j = 0; j < 9; j++) tri[i * 9 + j] = buf.readFloatLE(84 + i * 50 + 12 + j * 4);
  return { n, tri };
}
function checkMesh(buf) {
  const { n, tri } = readSTL(buf);
  const key = (x, y, z) => `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`; // weld at 0.1 µm (float32 copies of one point)
  const ids = new Map(), vid = k => { let v = ids.get(k); if (v === undefined) { v = ids.size; ids.set(k, v); } return v; };
  const edges = new Map(); let degenerate = 0, vol = 0, area = 0, overhang = 0, bedArea = 0;
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n * 9; i += 3) for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], tri[i + a]); mx[a] = Math.max(mx[a], tri[i + a]); }
  const pts = [];
  for (let f = 0; f < n; f++) {
    const o = f * 9, A = [tri[o], tri[o + 1], tri[o + 2]], B = [tri[o + 3], tri[o + 4], tri[o + 5]], C = [tri[o + 6], tri[o + 7], tri[o + 8]];
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0], dA = Math.hypot(nx, ny, nz) / 2;
    area += dA; vol += (A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6;
    if (dA < 1e-9) { degenerate++; }
    else {
      const cz = nz / (2 * dA), zLow = Math.min(A[2], B[2], C[2]), zHigh = Math.max(A[2], B[2], C[2]);
      if (cz < -0.999 && zHigh - mn[2] < 0.02) bedArea += dA; // a face lying on the bed
      else if (cz < -Math.SQRT1_2 && zLow - mn[2] > 0.3) overhang += dA; // steeper than 45° from vertical, off the bed
    }
    const a = vid(key(...A)), b = vid(key(...B)), c = vid(key(...C));
    for (const [p, q] of [[a, b], [b, c], [c, a]]) { if (p === q) continue; const k = p + ">" + q; edges.set(k, (edges.get(k) || 0) + 1); }
    if (f % 3 === 0) pts.push([A[0], A[1]]);
  }
  // closed: every edge is used as often one way as the other (a shell's faces turn the same way round). Separate closed
  // shells that touch along an edge (raised lettering on a plate, an overlap boss) use it 2 + 2 times: closed, but a
  // slicer reports those edges as non-manifold and merges the shells
  let open = 0, nonManifold = 0, flipped = 0, touching = 0;
  for (const [k, c] of edges) { const [p, q] = k.split(">"), r = edges.get(q + ">" + p) || 0;
    if (c !== r) { if (r === 0 && c === 1) open++; else if (c > r) flipped++; } else if (c > 1) touching++; }
  const hangs = require("../../src/shell/supports.js").find(tri).map(h => ({ area: Math.round(h.area), width: +h.width.toFixed(1), z: +h.z.toFixed(1), share: +h.share.toFixed(2) })).slice(0, 6); // v0.36.0
  // smallest bed rectangle the footprint fits in, over turns of 1°
  const hullPts = pts.length > 4000 ? pts.filter((_, i) => i % Math.ceil(pts.length / 4000) === 0) : pts;
  let best = null;
  for (let d = 0; d < 90; d++) { const t = d * Math.PI / 180, c = Math.cos(t), s = Math.sin(t); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of hullPts) { const X = c * x - s * y, Y = s * x + c * y; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
    const w = x1 - x0 + 0.5, h = y1 - y0 + 0.5; if (!best || Math.max(w, h) < Math.max(best[0], best[1])) best = [Math.max(w, h), Math.min(w, h), d]; }
  const H = mx[2] - mn[2];
  const fits = BED.map(([bx, by, bz]) => best[0] <= Math.max(bx, by) && best[1] <= Math.min(bx, by) && H <= bz);
  nonManifold = touching;
  return { faces: n, open, nonManifold, flipped, degenerate, volume: vol, area, size: [mx[0] - mn[0], mx[1] - mn[1], H].map(x => +x.toFixed(2)),
    hangs, minZ: +mn[2].toFixed(3), bedArea: +bedArea.toFixed(1), overhangPct: +(100 * overhang / Math.max(area, 1e-9)).toFixed(1), footprint: best.map(x => +x.toFixed(1)), fits };
}

/* ---------------- page helpers ---------------- */
async function freshPage(browser, hash) {
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } }); await offline(ctx, { theme: null, pose: null, oldM3Fresh: false, oldWbFresh: false, oldBatteryFresh: false }); // v0.36.0: today's fresh values (helpers.js opens the older ones for the older suites)
  const page = await ctx.newPage(); const errs = []; page.on("pageerror", e => errs.push(String(e && e.message || e)));
  await page.goto(PAGE + (hash || "")); await page.waitForFunction(() => typeof Shell !== "undefined" && Shell.whenIdle, null, { timeout: 60000 }); await idle(page);
  return { ctx, page, errs };
}
const ALL_INC = ["bumper", "rearBumper", "flatbed", "accessories", "bodyMount", "batteryTray", "standoff", "links", "plate", "gear", "railSaddle"]; // v0.18.0: + the Flatbed; v0.19.0: + the rail saddle
async function includeAll(page) { await page.evaluate(ks => ks.forEach(k => Shell.setInc(k, true)), ALL_INC); await idle(page); }
async function tab(page, t) { await page.click(`#tabBar [data-tab="${t}"]`); await idle(page); }
async function files(page, parts) {
  return page.evaluate(parts => {
    const b64 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
    const st = {}; document.querySelectorAll(".tkChip").forEach(c => { st[c.id.replace(/-status$/, "")] = c.dataset.level; });
    return { status: st, files: Shell._test.setFiles().filter(f => /\.stl$/i.test(f.name) && (!parts || parts.includes(f.part)))
      .map(f => ({ name: f.name, part: f.part, b64: b64(f.data instanceof Uint8Array ? f.data : new TextEncoder().encode(f.data)) })) };
  }, parts || null);
}
const PRE_OF = { skid: "sk", sliderL: "sl", sliderR: "sl", adaptor: "sk", bumper: "bp", rearBumper: "rb", flatbed: "fb", accessory: "ac", bodyMount: "bm", batteryTray: "bt", standoff: "so", links: "lk", plate: "pl", gear: "gr", railSaddle: "rs" };
const seen = new Map(), rows = [];
function examine(scenario, got) {
  for (const f of got.files) {
    const buf = Buffer.from(f.b64, "base64"), h = require("crypto").createHash("sha1").update(buf.subarray(84)).digest("hex");
    if (seen.has(h)) continue; let m;
    try { m = checkMesh(buf); } catch (e) { ok(false, `${scenario}: ${f.name}: ${e.message}`); continue; }
    seen.set(h, f.name);
    const st = got.status[PRE_OF[f.part]] || "?";
    const row = Object.assign({ scenario, name: f.name, part: f.part, status: st }, m); rows.push(row);
    if (KEEP) { fs.mkdirSync(KEEP, { recursive: true }); fs.writeFileSync(path.join(KEEP, f.name), buf); }
    const closed = m.open === 0 && m.flipped === 0 && m.volume > 0;
    ok(closed, `${scenario}: ${f.name}: not a closed solid (open edges ${m.open}, one-way edges ${m.flipped}, volume ${m.volume.toFixed(1)}) [tab status ${st}]`);
    if (m.nonManifold) console.log(`  note ${f.name}: ${m.nonManifold} edges where two closed shells touch (the slicer merges them; it may say "non-manifold edges")`);
    ok(m.fits[0] || m.fits[1], `${scenario}: ${f.name}: ${m.footprint.join(" × ")} × ${m.size[2]} doesn't fit a 220 × 220 × 270 or 256³ bed`);
    if (!m.fits[0]) console.log(`  note ${f.name}: needs the bigger bed (${m.footprint.join(" × ")} × ${m.size[2]})`);
    if (m.degenerate) console.log(`  note ${f.name}: ${m.degenerate} zero-area faces (slicers drop them)`);
  }
}

(async () => {
  const browser = await launch();
  const run = async (name, setup, parts, hash) => {
    const { ctx, page, errs } = await freshPage(browser, hash);
    try { await includeAll(page); if (setup) await setup(page); await idle(page); examine(name, await files(page, parts)); }
    catch (e) { ok(false, `${name}: ${e.message.split("\n")[0]}`); }
    ok(errs.length === 0, `${name}: page errors: ${errs.join(" | ").slice(0, 300)}`); await ctx.close();
  };
  // a select's options, applied one by one on one page (the files of each)
  const eachOption = async (label, t, selId, goId, parts, max) => {
    const { ctx, page, errs } = await freshPage(browser); await includeAll(page); await tab(page, t);
    const opts = await page.evaluate(id => { const s = document.getElementById(id); return s ? [...s.options].filter(o => !o.disabled && o.value !== "").map(o => [o.value, o.textContent.trim()]) : []; }, selId);
    for (const [v, txt] of opts.slice(0, max || 99)) {
      await page.evaluate(([id, v, go]) => { const s = document.getElementById(id); s.value = v; s.dispatchEvent(new Event("input", { bubbles: true })); s.dispatchEvent(new Event("change", { bubbles: true })); if (go) { const b = document.getElementById(go); if (b) b.click(); } }, [selId, v, goId]);
      await idle(page);
      try { examine(`${label}: ${txt}`, await files(page, parts)); } catch (e) { ok(false, `${label} ${txt}: ${e.message.split("\n")[0]}`); }
      if (errs.length) { ok(false, `${label} ${txt}: page errors: ${errs.join(" | ").slice(0, 300)}`); errs.length = 0; }
    }
    console.log(`  ${label}: ${opts.length} options`); await ctx.close();
  };

  console.log("== slider pose");
  { const { ctx, page } = await freshPage(browser);
    const get = async pose => { await page.evaluate(p => Shell.sliderPose(p), pose); return (await files(page, ["sliderL", "sliderR"])).files.map(f => checkMesh(Buffer.from(f.b64, "base64"))); };
    const was = await get("truck"), now = await get("print");
    ok(await page.evaluate(() => Shell.sliderPose()) === "print" && was.length === 2 && now.length === 2, "the slider files, in both poses");
    now.forEach((m, i) => { const w = was[i];
      ok(m.faces === w.faces && Math.abs(m.volume - w.volume) < 1e-3 * w.volume && Math.abs(m.area - w.area) < 1e-3 * w.area, `slider ${i ? "R" : "L"}: the same solid turned (faces ${w.faces} / ${m.faces}, volume ${w.volume.toFixed(0)} / ${m.volume.toFixed(0)})`);
      ok(m.minZ === 0 && m.bedArea > 5 * w.bedArea && m.overhangPct < 5, `slider ${i ? "R" : "L"}: ready to print: ${w.bedArea} → ${m.bedArea} mm² on the bed, overhang ${w.overhangPct} → ${m.overhangPct} %`); });
    await ctx.close(); }
  console.log("== whole sets");
  await run("fresh page, every part in the set");
  for (const [v, s] of [["0", "1/24"], ["1", "1/18"], ["3", "1/8"]]) await run(`vehicle scale ${s}`, async p => { await p.evaluate(v => { const e = document.getElementById("sl-vehiclePreset"); e.value = v; e.dispatchEvent(new Event("change", { bubbles: true })); }, v); }, ["skid", "sliderL", "sliderR", "bumper", "rearBumper", "accessory", "plate"]);
  for (const f of fs.readdirSync(FIX).filter(f => /^(saved-|S7ea|S83b).*\.(cfg|json)$/.test(f))) {
    const t = fs.readFileSync(path.join(FIX, f), "utf8").trim();
    if (!t.startsWith("{")) await run(`saved design ${f}`, null, null, "#cfg=" + t.replace(/^#?cfg=/, ""));
    else await run(`saved design ${f}`, async p => { const r = await p.evaluate(t => Shell.importText(t, "fixture", null), t); if (!r || r.ok === false) throw new Error("import: " + (r && r.msg)); });
  }
  console.log("== quick builds and presets, tab by tab");
  await eachOption("Slider quick build", "slider", "sl-quickBuild", null, ["sliderL", "sliderR", "skid"]);
  await eachOption("Skid body preset", "skid", "sk-presetBody", null, ["skid", "adaptor"]);
  await eachOption("Front bumper quick build", "bumper", "bp-quick", "bp-quickGo", ["bumper"]);
  await eachOption("Rear bumper quick build", "rearBumper", "rb-quick", "rb-quickGo", ["rearBumper"]);
  await eachOption("Battery tray quick build", "batteryTray", "bt-quickBuild", null, ["batteryTray"]);
  await eachOption("Battery preset", "batteryTray", "bt-batteryPreset", null, ["batteryTray"]);
  await eachOption("Body post preset", "bodyMount", "bm-postPreset", null, ["bodyMount"]);
  await eachOption("Gear preset", "gear", "gr-preset", null, ["gear"]);
  { // v0.19.0: the Body mounts tab's Rail saddle pane: the generator's four saddle presets, its tie-brace, and the saved saddle (a pair, 84 tall)
    const { ctx, page, errs } = await freshPage(browser); await includeAll(page); await tab(page, "bodyMount"); await page.click('#bm-mountSw [data-kind="railsaddle"]'); await idle(page);
    const saved = JSON.parse(Buffer.from(fs.readFileSync(path.join(__dirname, "..", "railsaddle", "fixtures", "saved-railsaddle-2026-11-22.cfg"), "utf8").trim(), "base64").toString());
    const list = await page.evaluate(() => RailSaddleApp._test.PRESETS.map((p, i) => [i, p.name])); list.push([-1, "saved saddle 2026-11-22"]);
    for (const [i, nm] of list) {
      await page.evaluate(([i, saved]) => RailSaddleApp.applyState(i < 0 ? saved : Object.assign(RailSaddleApp._test.freshConfig(), RailSaddleApp._test.PRESETS[i].set)), [i, saved]); await idle(page);
      try { examine(`Rail saddle pane: ${nm}`, await files(page, ["railSaddle"])); } catch (e) { ok(false, `Rail saddle pane ${nm}: ${e.message.split("\n")[0]}`); }
      if (errs.length) { ok(false, `Rail saddle pane ${nm}: page errors: ${errs.join(" | ").slice(0, 300)}`); errs.length = 0; }
    }
    console.log(`  Rail saddle pane: ${list.length} designs`); await ctx.close();
  }
  { // v0.18.0: the Flatbed: each body style, the long tab-frame build, and a few cages
    const { ctx, page, errs } = await freshPage(browser); await includeAll(page); await tab(page, "flatbed");
    const designs = [["flatbed", null], ["service", null], ["skirted", null], ["open", null], ["dump", null], ["stake", null], ["long tab-frame build", "build"]].concat((QUICK ? [101] : [101, 202, 303]).map(sd => [`cage seed ${sd}`, sd]));
    for (const [nm, x] of designs) {
      await page.evaluate(([nm, x]) => { const T = FlatbedApp._test; let r = T.defaultRecipe();
        const Kn = self.__FBM["kernel.js"];
        if (x === "build") { Kn.applyChassis(r, "fp71l", { build: true }); }
        else if (typeof x === "number") { r.cage.on = true; r.cage = Kn.randomizeCage(Kn.normalizeRecipe(r), x); r.cage.on = true; }
        else if (nm !== "flatbed") r = Kn.applyStyle(r, nm).recipe;
        T.setRecipe(r); }, [nm, x]);
      await idle(page);
      try { examine(`Flatbed ${nm}`, await files(page, ["flatbed"])); } catch (e) { ok(false, `Flatbed ${nm}: ${e.message.split("\n")[0]}`); }
      if (errs.length) { ok(false, `Flatbed ${nm}: page errors: ${errs.join(" | ").slice(0, 300)}`); errs.length = 0; }
    }
    console.log(`  Flatbed: ${designs.length} designs`); await ctx.close();
  }
  await eachOption("Plate style", "plate", "pl-stylePreset", null, ["plate"]);
  await eachOption("Plate scale", "plate", "pl-scalePreset", null, ["plate"]);
  await eachOption("Standoff shape", "standoff", "so-shape", null, ["standoff"]);
  await eachOption("Link rod-end preset", "links", "lk-rodPreset", null, ["links"]);
  await eachOption("Link template", "links", "lk-linkTemplate", null, ["links"]);
  { // every accessory item, and each item's presets
    const { ctx, page, errs } = await freshPage(browser); await includeAll(page); await tab(page, "accessories");
    const mods = await page.evaluate(() => [...document.querySelectorAll("#ac-modTabs .tab")].map(t => t.dataset.mod));
    for (const m of mods) {
      await page.evaluate(m => document.querySelector(`#ac-modTabs .tab[data-mod="${m}"]`).click(), m); await idle(page);
      const pres = await page.evaluate(() => { const s = [...document.querySelectorAll("#ac-app select")].find(s => /preset/i.test(s.id)); return s ? { id: s.id, o: [...s.options].map(o => [o.value, o.textContent.trim()]) } : null; });
      const list = pres ? pres.o.slice(0, QUICK ? 2 : 12) : [[null, "default"]];
      for (const [v, txt] of list) {
        if (pres && v !== null) await page.evaluate(([id, v]) => { const s = document.getElementById(id); s.value = v; s.dispatchEvent(new Event("change", { bubbles: true })); }, [pres.id, v]);
        await idle(page); examine(`Accessory ${m}: ${txt}`, await files(page, ["accessory"]));
      }
      if (errs.length) { ok(false, `Accessory ${m}: page errors: ${errs.join(" | ").slice(0, 300)}`); errs.length = 0; }
    }
    console.log(`  Accessories: ${mods.length} items`); await ctx.close();
  }
  try { await browser.close(); } catch (_) {}
  // summary
  const byStatus = rows.reduce((o, r) => (o[r.status] = (o[r.status] || 0) + 1, o), {});
  console.log(`\n${rows.length} different STL files checked (tab status: ${JSON.stringify(byStatus)})`);
  const hi = rows.filter(r => r.overhangPct > 5).sort((a, b) => b.overhangPct - a.overhangPct).slice(0, 15);
  if (hi.length) { console.log("Most overhang (share of the surface facing down past 45°, off the bed):"); hi.forEach(r => console.log(`  ${r.overhangPct}%  ${r.name}  [${r.scenario}; tab ${r.status}]`)); }
  const low = rows.filter(r => r.bedArea < 30).slice(0, 15);
  if (low.length) { console.log("Small bed contact (< 30 mm²):"); low.forEach(r => console.log(`  ${r.bedArea} mm²  ${r.name}  [${r.scenario}]`)); }
  const out = arg("report", ""); if (out) fs.writeFileSync(out, JSON.stringify({ rows, findings }, null, 1));
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
