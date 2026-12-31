/* v0.70.0: the body kit tab's parts (src/bodykit). Every part is closed and one piece, his ready-made meshes come out as drawn, the redrawn
   parts match them, frame and body settings don't move each other, and the checks fire. node tests/bodykit/bodykit-tests.js [outdir for STLs] */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), ROOT = path.join(__dirname, "..", ".."), OUT = process.argv[2];
globalThis.self = globalThis; self.__ACC = {};
const { kernelText, KERNEL_FILES } = require(path.join(ROOT, "tools/kernel-libs.js"));
for (const f of KERNEL_FILES) vm.runInThisContext(kernelText(f), { filename: f });
for (const f of ["bodykit-files.js", "bodykit-core.js"]) vm.runInThisContext(fs.readFileSync(path.join(ROOT, "src/bodykit", f), "utf8"), { filename: f });
const K = self.__BK, C0 = K.CLIP, M0 = K.MOUNT;
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log("  FAIL", m); } };
// welded: closed (each edge used once each way), pieces, volume, box
function info(pos) {
  const id = new Map(), F = [], P = [], E = new Map();
  for (let i = 0; i < pos.length; i += 3) { const k = [0, 1, 2].map(a => Math.round(pos[i + a] * 2e3)).join(); let v = id.get(k); if (v === undefined) { v = id.size; id.set(k, v); P.push(v); } F.push(v); }
  const f = i => { while (P[i] !== i) i = P[i] = P[P[i]]; return i; }; let vol = 0;
  for (let t = 0; t < F.length; t += 3) {
    const a = 3 * t, p = pos; vol += (p[a] * (p[a + 4] * p[a + 8] - p[a + 5] * p[a + 7]) - p[a + 1] * (p[a + 3] * p[a + 8] - p[a + 5] * p[a + 6]) + p[a + 2] * (p[a + 3] * p[a + 7] - p[a + 4] * p[a + 6])) / 6;
    if (F[t] === F[t + 1] || F[t] === F[t + 2] || F[t + 1] === F[t + 2]) continue;
    for (let k = 0; k < 3; k++) { const u = F[t + k], v = F[t + (k + 1) % 3]; P[f(u)] = f(v); const s = u < v ? 1 : -1, key = u < v ? u + "," + v : v + "," + u; E.set(key, (E.get(key) || 0) + s); }
  }
  let open = 0; E.forEach(v => { if (v) open++; });
  return { open, pieces: new Set(F.map(f)).size, vol, size: K.sizeOf(pos) };
}
function stl(name, pos) { if (!OUT) return; const t = pos.length / 9, b = Buffer.alloc(84 + 50 * t); b.writeUInt32LE(t, 80); for (let i = 0; i < t; i++) for (let k = 0; k < 9; k++) b.writeFloatLE(pos[i * 9 + k], 96 + 50 * i + 4 * k); fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, name + ".stl"), b); }
const near = (a, b, t) => Math.abs(a - b) <= t;
function part(name, r, show) { const i = info(r.pos); ok(i.open === 0 && r.watertight !== false, `${name}: closed (${i.open} open edges, kernel ${r.watertight})`); ok(i.pieces === 1, `${name}: one piece (${i.pieces})`); if (show) { stl(name, r.pos); console.log("  " + name.padEnd(24), i.size.map(v => v.toFixed(2)).join(" x "), "vol", i.vol.toFixed(0), "tris", r.pos.length / 9); } return i; }

/* ready-made parts */
const WANT = { clip: [76.1, 14.78, 24.4, 4592], mount: [32, 82, 46, 25934], ventL: [36.34, 25.07, 4.8, 1081], ventR: [36.34, 25.07, 4.8, 1081], rear: [133.2, 35.3, 6, 13359] };
for (const k of Object.keys(WANT)) { const i = part("file-" + k, K.fileMesh(k), 1), w = WANT[k]; ok(w.slice(0, 3).every((v, a) => near(v, i.size[a], 0.03)) && near(i.vol, w[3], 2), `${k}: the size and volume of the drawn file`); }
{ const L = K.fileMesh("ventL").pos, R = K.fileMesh("ventR").pos; ok(near(L[0], -R[6], 1e-6) && L[1] === R[7], "the right vent is the left one mirrored"); }

/* the fresh page exports the drawn files; any change redraws, close to them */
ok(K.isFileClip(C0) && K.clipPart(C0).file && !K.isFileClip({ ...C0, barS: 72 }), "fresh clip = the file; a new width isn't");
ok(K.isFileMount(M0, C0) && !K.isFileMount(M0, { ...C0, postD: 8 }) && !K.isFileMount({ ...M0, frameW: 62 }, C0) && K.isFileMount({ ...M0, boreD: 11 }, C0), "fresh mount = the file while the post hole is 11");
const c = part("clip-redrawn", K.soup(K.buildClip(C0)), 1), m = part("mount-redrawn", K.soup(K.buildMount(M0, C0)), 1);
ok([76.1, 14.78, 24.4].every((v, a) => near(v, c.size[a], 0.03)) && near(c.vol / 4592, 1, 0.01), "redrawn clip matches the file within 1%: " + (c.vol / 4592).toFixed(4));
ok([32, 82, 46].every((v, a) => near(v, m.size[a], 0.03)) && near(m.vol / 25934, 1, 0.015), "redrawn mount matches the file within 1.5%: " + (m.vol / 25934).toFixed(4));
ok(K.autoPostH(C0) === 24.4 && K.autoPostH({ ...C0, clipN: 5 }) === 28.7, "4.3 more post per clip hole");
part("clip-slim", K.clipPart({ ...C0, ...K.CLIP_SLIM }), 1);

/* frame side and body side are separate */
const span = (pos, z0, z1) => { let a = 1e9, b = -1e9; for (let i = 0; i < pos.length; i += 3) if (pos[i + 2] >= z0 && pos[i + 2] <= z1) { a = Math.min(a, pos[i + 1]); b = Math.max(b, pos[i + 1]); } return [a, b]; };
for (const w of [45, 50, 73, 83, 100]) { const r = K.mountPart({ ...M0, frameW: w }, C0); part("mount-frame-" + w, r, w === 73 || w === 83); const lo = span(r.pos, -1, 4.01), up = span(r.pos, 45.9, 47); ok(near(lo[1], 41, 0.01) && near(up[1], w / 2 + 7.5, 1), `frame ${w}: walls move, the magnet bar doesn't (${lo[1]}, ${up[1]})`); }
{ const r = K.mountPart({ ...M0, side: "between", frameW: 73 }, C0); part("mount-between-73", r, 1); ok(near(span(r.pos, 30, 40)[1], 36.5, 0.01), "between the rails: the outside is the frame's inside width"); }
{ const a = K.mountPart({ ...M0, spacer: 6 }, C0), b = K.mountPart({ ...M0, side: "between", frameW: 73, spacer: 6, wallLo: 5 }, C0); part("mount-spacer-6", a, 1); part("mount-between-spacer", b, 1);
  ok(near(span(a.pos, 45.9, 47)[1], 30.5 + 6 + 7.5, 1), "spacers push the walls out"); let mn = 1e9; for (let i = 0; i < a.pos.length; i += 3) if (a.pos[i + 2] > 27 && a.pos[i + 2] < 31) mn = Math.min(mn, Math.abs(a.pos[i + 1])); ok(near(mn, 30.5, 0.01), "and their faces stay at the frame: " + mn); }
part("mount-slots", K.mountPart({ ...M0, pitch: 9, slot: 4, r1n: 2, r1x: 9, r2n: 3, r2x: 7, holeMode: "clear" }, C0), 1);
part("mount-typed", K.mountPart({ ...M0, holeBy: "typed", typed: "6,8; 26, 8\n16 14", holeMode: "insert", spacer: 3 }, C0), 1);
ok(K.mountHoles({ ...M0 }).length === 10 && K.mountHoles({ ...M0, holeBy: "typed", typed: "1,2; x; 3 4" }).length === 2, "holes by rows and typed");
part("clip-83", K.clipPart({ ...C0, barS: 83, barEnd: 3.9 }), 1); part("clip-50-slots", K.clipPart({ ...C0, barS: 50, barEnd: 5.4, barSlot: 3 }), 1);

/* checks */
const lv = (l, re) => l.some(x => re.test(x.t)), cc = o => K.clipChecks({ ...C0, ...o }), mc = (o, cl) => K.mountChecks({ ...M0, ...o }, { ...C0, ...cl });
ok(cc({}).filter(x => x.lvl === "bad").length === 0 && lv(cc({}), /0\.51 mm of plastic/), "fresh clip: only the thin ends warn: " + cc({}).map(x => x.t));
ok(!cc({ barEnd: 3.9 }).length, "2 mm past the holes clears it");
ok(mc({}).filter(x => x.lvl === "bad").length === 0, "fresh mount: no problem: " + mc({}).map(x => x.lvl + " " + x.t));
[[cc({ clipN: 5, postH: 24.4 }), /breaks out/], [cc({ postD: 6.5 }), /thick beside/], [cc({ clipP: 3.5 }), /run into each other/], [cc({ barS: 20 }), /covers a screw/], [mc({ pitch: 3 }), /between two|run into/], [mc({ boreD: 9 }), /too tight/], [mc({ r2n: 8 }), /off the wall/],
  [mc({ frameW: 11 }), /reaches the walls|too narrow/], [mc({ magS: 80 }), /too close to the ends/], [mc({ holeBy: "typed", typed: "a" }), /can't read/], [mc({ holeBy: "typed", typed: "" }), /No bolt holes/], [mc({ boreX: 2 }), /floor beside/], [mc({ magS: 50 }), /run up into/]].forEach(([l, re]) => ok(lv(l, re), "check fires: " + re));

/* from the v0.70.0 review */
[[mc({ boreX: 22 }), /over the upright/], [cc({ barT: 7.7 }), /inside the bar/], [cc({ clipZ: 3.1 }), /inside the bar/], [mc({ r1x: 2 }), /off the wall/], [mc({ r1x: 2.5 }), /from the wall's edge/], [cc({ barS: 130, postX: 40, postY: -12, padT: 0 }), /off the bar/]].forEach(([l, re]) => ok(lv(l, re), "check fires: " + re));
ok(K.autoPostH({ ...C0, clipHt: 5.6, clipP: 7 }) > 7.4 + 21 + 2.8 + 1.5 && !cc({ clipN: 0 }).some(x => x.lvl === "bad"), "an automatic post fits tall clip holes, and none");
{ const thin = K.mountPart({ ...M0, wallUp: 3 }, C0), low = K.mountPart({ ...M0, wallH: 10, rows: 1 }, C0), bt = K.mountPart({ ...M0, side: "between", frameW: 73, wallUp: 3 }, C0); part("mount-thin-top", thin, 1); part("mount-low", low, 1); part("mount-between-thin", bt, 1);
  ok(near(span(thin.pos, 45.9, 47)[1], 33.5, 0.02), "an upper wall thinner than the lower one: " + span(thin.pos, 45.9, 47)[1]); ok(K.sizeOf(low.pos)[0] === 32, "a low mount keeps its length"); }
part("clip-pad-hole", K.clipPart({ ...C0, clipZ: 6 }), 1);

/* anything without a stop is closed and one piece */
let sd = 7, tried = 0; const R = (a, b) => a + (b - a) * ((sd = (sd * 1103515245 + 12345) % 2147483648) / 2147483648), D = (a, b) => +R(a, b).toFixed(2), pick = (...a) => a[Math.floor(R(0, a.length - 1e-6))];
for (let i = 0; i < 60; i++) {
  const C = { ...C0, barS: D(45, 130), barHole: D(2.5, 4.2), barEnd: D(4, 8), barT: D(2.5, 6), barSlot: pick(0, 0, D(1, 4)), postD: D(7.6, 14), clipDir: pick("side", "front"), clipN: pick(0, 3, 4, 5, 6), postY: D(-6, 0), postX: pick(0, D(-8, 8)), padT: pick(0, D(0.5, 4)), barCut: pick(true, false) };
  if (!K.clipChecks(C).some(x => x.lvl === "bad")) { tried++; part("random clip " + JSON.stringify(C), K.clipPart(C)); }
  const M = { ...M0, side: pick("around", "between"), frameW: D(48, 110), gap: D(0, 1.5), spacer: pick(0, D(1, 20)), rows: pick(1, 2, 3), pitch: D(4.6, 9), r1n: pick(2, 3), r2n: pick(2, 3), r3n: 2, r3z: 10, holeMode: pick("tap", "clear", "insert"), slot: pick(0, D(0.5, 3)), wallH: D(8, 30), wallLo: D(3, 9), wallUp: D(3, 10), len: D(26, 45), drop: D(5, 50), magW: D(80, 120), tongueW: D(30, 64) };
  if (!K.mountChecks(M, C0).some(x => x.lvl === "bad")) { tried++; part("random mount " + JSON.stringify(M), K.mountPart(M, C0)); }
}
ok(tried > 50, "enough random parts were tried: " + tried);
console.log(`${bad ? "FAIL" : "PASS"} bodykit: ${n - bad}/${n}, ${tried} random parts`); process.exit(bad ? 1 : 0);
