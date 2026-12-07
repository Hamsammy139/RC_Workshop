#!/usr/bin/env node
/* v0.19.0: the Body Mount Generator v0.5.0's own Node suite (its tests/core-tests.js), moved in to run on the Body mounts tab's
   rail saddle core (src/railsaddle/railsaddle-core.js) with the app's names.js and zip.js. Changes: the paths, and section 7
   uses the app's publish check (tools/publish-check.js) in place of the standalone's spelled-out word list. Run: node tests/railsaddle/core-tests.js
   (the standalone's header follows)
   Body Mount Generator -- Node tests (no browser). Run: node tests/core-tests.js
   Byte identity vs v0.4 (rounded digest; the browser test checks exact bytes), new ranges watertight,
   riser display, JSON round trip and refusals, the tag, schema coverage (tips, units), brand / file-name
   scan, fold-in hygiene, rebuild timing. */
const fs = require("fs"), path = require("path");
const { loadCore, qdigest, ROOT, HERE } = require("./load-core.js");
const X = loadCore();
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log("FAIL", msg); } };
const section = s => console.log("\n== " + s);

/* closed-mesh check: every directed edge has its reverse, none used twice */
function edges(pos) {
  const k = i => [pos[i], pos[i + 1], pos[i + 2]].map(v => Math.round(v * 1e3)).join(","), E = new Map();
  for (let t = 0; t < pos.length; t += 9) { const a = k(t), b = k(t + 3), c = k(t + 6); for (const [u, v] of [[a, b], [b, c], [c, a]]) { const key = u + ">" + v; E.set(key, (E.get(key) || 0) + 1); } }
  let open = 0, dup = 0; for (const [key, n] of E) { const [u, v] = key.split(">"); if (!E.has(v + ">" + u)) open++; if (n > 1) dup++; }
  return { open, dup };
}

section("1. v0.4 byte identity (40 configs, rounded to 0.00001 mm)");
const G = JSON.parse(fs.readFileSync(path.join(HERE, "golden/v0.4-meshes.json"), "utf8"));
for (const g of G) ok(qdigest(X.buildFromConfig(g.config).pos) === g.qdigest, "golden " + g.name);
console.log(`  ${G.length} configs checked`);

section("2. new ranges: tall posts and every type at its new slider max");
const fresh = X.freshConfig();
const tall = [["riser 0", { rsHeightMode: "perSection", rsRiserH: 0 }], ["riser 60", { rsHeightMode: "perSection", rsRiserH: 60 }],
  ["riser 100", { rsHeightMode: "perSection", rsRiserH: 100 }], ["riser 120", { rsHeightMode: "perSection", rsRiserH: 120 }],
  ["riser 250 (hard)", { rsHeightMode: "perSection", rsRiserH: 250 }], ["body 160 total", { rsBodyZ: 160 }], ["body 300 total", { rsBodyZ: 300 }],
  ["cap 15", { rsCapT: 15, rsBodyZ: 40 }], ["12 holes", { rsHoleN: 12, rsHolePitch: 5, rsBaseL: 80 }],
  ["square riser 120", { rsHeightMode: "perSection", rsRiserH: 120, rsRiserShape: "square" }],
  ["extremes", { rsRiserD: 30, rsPinD: 12, rsPinH: 40, rsTipH: 8, rsSlotDepth: 30, rsInnerDepth: 30, rsOuterT: 12, rsInnerT: 20, rsHoleZ: 12, rsBaseL: 80, rsBodyZ: 140 }]];
for (const [label, set] of tall) {
  const c = Object.assign({}, fresh, set), a = X.buildFromConfig(c), e = edges(a.pos);
  const want = c.rsHeightMode === "perSection" ? +c.rsCapT + +c.rsRiserH + +c.rsPinH + +c.rsTipH : +c.rsBodyZ;
  ok(e.open === 0 && e.dup === 0, `${label}: watertight (${e.open} open, ${e.dup} dup)`);
  ok(Math.abs(a.rs.bodyZ - want) < 0.01, `${label}: body height ${a.rs.bodyZ} = ${want}`);
}
for (const t of ["post", "lowprofile", "magnetic", "velcro", "adjustable", "side", "brace"]) {
  const c = Object.assign({}, fresh, { mountType: t });
  for (const fsd of X.CONTROL_SCHEMA) if (fsd.types.includes(t) && !fsd.rs) for (const r of fsd.rows) if (r.type === "num" && !["tiltX", "tiltY", "padYaw", "offX", "offY"].includes(r.id)) c[r.id] = r.max;
  const a = X.buildFromConfig(c);
  ok(a.pos.length > 0 && Number.isFinite(a.pos[0]), `${t} at slider max builds (${a.pos.length / 9} triangles)`);
}

section("3. riser display: no 60 mm cap");
const n140 = X.normalizeConfig(Object.assign({}, fresh, { rsBodyZ: 140 }));
ok(Math.abs(n140.rsRiserH - (140 - 3 - 6.1 - 1.8)) < 1e-9, "Total mode at 140: riser shows " + n140.rsRiserH);

section("4. JSON round trip, legacy links, refusals");
for (const g of G) {
  const text = X.designFileText(g.config), p = X.parseDesign(text);
  ok(!p.err && p.env.kind === "bodymount" && p.env.format === "rssd-design", "parse " + g.name);
  const v = X.validateDesign(p.raw);
  ok(v.notes.length === 0, `${g.name}: no notes (${v.notes.join(" | ")})`);
  ok(qdigest(X.buildFromConfig(v.cfg).pos) === g.qdigest, "round trip mesh " + g.name);
  ok(X.mountTagOf(v.cfg) === p.env.mountTag, "round trip tag " + g.name);
}
const saved = fs.readFileSync(path.join(HERE, "fixtures/saved-railsaddle-2026-11-22.cfg"), "utf8").trim();
const pl = X.parseDesign("file:///x/rc-body-mount-generator_2.html#cfg=" + saved);
ok(!pl.err && pl.legacy, "a v0.3 #cfg link pasted in a file parses");
ok(qdigest(X.buildFromConfig(X.validateDesign(pl.raw).cfg).pos) === G.find(g => g.name === "saved-2026-11-22").qdigest, "the v0.3 link builds as before");
const bare = X.parseDesign(JSON.stringify(G[0].config));
ok(!bare.err && bare.legacy, "a bare v0.4 config object parses");
const refuse = [
  ["{nope", "doesn't look like a design"], ['{"format":"rssd-mounts","formatVersion":1}', "mounts file"],
  ['{"format":"rssd-design","formatVersion":1,"kind":"skid","design":{}}', "skid design from the Rock Slider"],
  ['{"format":"rssd-design","formatVersion":2,"kind":"bodymount","design":{}}', "newer file format"],
  ['{"format":"rssd-design","formatVersion":1,"kind":"set","design":{"skid":{}}}', "whole-set design"],
  ["[1,2]", "doesn't look like a design"], ['{"hello":1}', "doesn't look like a design"]];
for (const [t, want] of refuse) { const r = X.parseDesign(t); ok(r.err && r.err.includes(want), `refused: ${want} (${r.err})`); }
const setFile = X.parseDesign(JSON.stringify({ format: "rssd-design", formatVersion: 1, kind: "set", design: { skid: {}, bodymount: { mountType: "brace", braceLength: 70 } } }));
ok(!setFile.err && setFile.raw.braceLength === 70, "a combined-app set file with a bodymount block is read");
const v1 = X.validateDesign({ mountType: "railsaddle", rsRiserH: 999, rsClip: "staple", rsPinD: "abc", mystery: 4 });
ok(v1.cfg.rsRiserH === 250 && v1.notes.some(n => n.includes("Riser height")), "out-of-range clamped with a note");
ok(v1.cfg.rsClip === "hole" && v1.notes.some(n => n.includes("isn't an option")), "unknown option falls back with a note");
ok(v1.cfg.rsPinD === 5.8 && v1.notes.some(n => n.includes("isn't a number")), "non-number falls back with a note");
ok(!("mystery" in v1.cfg), "unknown keys ignored");
ok(v1.cfg.rsBaseL === 14 && v1.cfg.offZ === 25, "missing keys take defaults");
const bom = X.parseDesign("﻿" + X.designFileText(fresh));
ok(!bom.err, "a leading BOM is stripped");
ok(X.parseDesign("x".repeat(5 * 1024 * 1024 + 1)).err, "over 5 MB refused");

section("5. mount tag");
const t0 = X.mountTagOf(fresh);
ok(/^M[0-9a-f]{6}$/.test(t0), "tag format " + t0);
for (const [k, v] of [["rsSide", "right"], ["rsExport", "pair"], ["rsGap", 20], ["rsCount", 5], ["rsStep", "0.01"], ["rsLocks", "rsPostY"], ["_mode", "basic"], ["material", "ASA"], ["nozzle", "0.6"], ["infill", 80], ["bmSaveAs", "zip"], ["offZ", 99], ["braceLength", 120]])
  ok(X.mountTagOf(Object.assign({}, fresh, { [k]: v })) === t0, `tag unchanged by ${k}`);
for (const [k, v] of [["rsPostY", 3], ["rsRiserD", 12], ["rsHoleN", 4], ["rsClip", "groove"], ["mountType", "post"]])
  ok(X.mountTagOf(Object.assign({}, fresh, { [k]: v })) !== t0, `tag changes with ${k}`);
ok(X.mountTagOf(Object.assign({}, fresh, { rsPostY: "3.2" })) === X.mountTagOf(Object.assign({}, fresh, { rsPostY: 3.2 })), "tag same for '3.2' and 3.2");
const indep = Object.assign({}, fresh, { rsExport: "pair", rsLinkMode: "independent", rsOPostY: 9 });
ok(X.mountTagOf(indep) !== X.mountTagOf(Object.assign({}, indep, { rsLinkMode: "mirror" })), "independent pair: the other side counts");
ok(X.fileStem(fresh).startsWith(t0 + "_railsaddle_left_"), "file name starts with the tag: " + X.fileStem(fresh));
ok(/^[A-Za-z0-9.\-_@,+]+$/.test(X.fileStem(Object.assign({}, fresh, { rsPostY: -1.25 }))), "file name characters are safe");

section("6. schema coverage");
const ids = Object.keys(X.CTL);
let tips = 0, rows = 0;
for (const fsd of X.CONTROL_SCHEMA) {
  ok(!!fsd.tip, "section tip: " + fsd.legend);
  for (const r of fsd.rows) {
    if (["hint", "read", "lr", "actions", "other", "matnote", "conv", "link", "triple"].includes(r.type)) continue;
    rows++; if (r.tip) tips++; else ok(false, "no tip: " + (r.id || r.type));
    if (r.type === "num") { ok(["mm", "deg", "pct", "count"].includes(r.unit), "unit: " + r.id); ok(r.hardMin <= r.min && r.hardMax >= r.max, "hard range covers slider: " + r.id); ok(r.def >= r.hardMin && r.def <= r.hardMax, "default in range: " + r.id); }
  }
}
console.log(`  ${tips}/${rows} controls have tips`);
ok(X.CTL.rsRiserH.row.max >= 120 && X.CTL.rsRiserH.row.hardMax >= 250, "riser 0-120 / 250");
ok(X.CTL.rsBodyZ.row.max >= 160 && X.CTL.rsBodyZ.row.hardMax >= 300, "body height 0-160 / 300");
ok(JSON.stringify(X.CTL.mountType.row.opts.map(o => o[0])) === JSON.stringify(["post", "lowprofile", "magnetic", "velcro", "adjustable", "side", "brace", "railsaddle"]), "exactly the 8 mount styles, in v0.4's order");
ok(JSON.stringify(X.PRESETS.map(p => p.name)) === JSON.stringify(["Rail Saddle — Short Centred", "Rail Saddle — Long 5-Hole", "Rail Saddle — Slim Inner Leg", "Rail Saddle — L/R Pair", "Rear Chassis Tie-Brace"]), "exactly the five presets, in order");

section("7. brand / file-name scan (the app's publish check) and fold-in hygiene");
const srcFiles = ["railsaddle/railsaddle-core.js", "railsaddle/railsaddle-ui.js", "railsaddle/railsaddle-panel.html", "railsaddle/railsaddle-dock.html", "railsaddle/railsaddle-hud.html", "railsaddle/railsaddle.css"];
const pc = require(path.join(ROOT, "tools/publish-check.js"));
for (const f of srcFiles) { const hits = pc.scanText(fs.readFileSync(path.join(ROOT, "src", f), "utf8")); ok(hits.length === 0, `${f}: publish check clean (${hits.map(h => h.word).join(", ")})`); }
for (const f of ["railsaddle/railsaddle-core.js", "railsaddle/railsaddle-ui.js"]) {
  const s = fs.readFileSync(path.join(ROOT, "src", f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  for (const bad of [/document\.getElementById/, /querySelector(All)?\(\s*["'`]#/, /document\.body/, /\blocation\./, /\bhistory\./]) ok(!bad.test(s), `${f}: no ${bad}`);
}
const core = fs.readFileSync(path.join(ROOT, "src/railsaddle/railsaddle-core.js"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
ok(!/\bdocument\b|\bwindow\b|\$\(/.test(core), "core has no DOM access");
const css = fs.readFileSync(path.join(ROOT, "src/railsaddle/railsaddle.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
ok(!/(^|[\s,}])(:root|html|body)\s*[{,]/m.test(css), "tab CSS has no :root / html / body selector");

section("8. rebuild timing at the new extremes");
const timeCases = [["fresh", {}], ["riser 120", { rsHeightMode: "perSection", rsRiserH: 120 }], ["12 holes + 3 notches + nuts + counterbore", { rsHoleN: 12, rsHolePitch: 6, rsBaseL: 80, rsNotches: "3", rsNutTrap: "m3", rsHead: "counterbore", rsHoleDOuter: 3.4 }],
  ["independent pair", { rsExport: "pair", rsLinkMode: "independent", rsOPostY: 9, rsOPostX: -2, rsOBodyZ: 40 }], ["square + fillet + groove", { rsRiserShape: "rsquare", rsRiserTopEdge: "fillet", rsClip: "groove" }]];
let worst = 0;
for (const [label, set] of timeCases) {
  X.rsPartCache.clear();
  const t = process.hrtime.bigint(); X.buildFromConfig(Object.assign({}, fresh, set)); const ms = Number(process.hrtime.bigint() - t) / 1e6;
  worst = Math.max(worst, ms); console.log(`  ${label}: ${ms.toFixed(0)} ms`);
}
X.rsPartCache.clear(); X.buildFromConfig(fresh);
let t = process.hrtime.bigint(); X.buildFromConfig(Object.assign({}, fresh, { rsSide: "right", rsExport: "pair", rsGap: 15 })); const relayout = Number(process.hrtime.bigint() - t) / 1e6;
console.log(`  side / layout change after a build: ${relayout.toFixed(1)} ms (CSG cached)`);
ok(relayout < 15, "changing side / layout doesn't rerun the CSG");
console.log(`  worst full rebuild: ${worst.toFixed(0)} ms ${worst > 150 ? "(over 150 ms: consider a worker)" : "(under 150 ms: no worker needed)"}`);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
