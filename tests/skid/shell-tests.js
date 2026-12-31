#!/usr/bin/env node
/* v0.68.0 (Shell_Skid_Option_Spec.md): the shell skid's hull against the test-printed part, the level transmission posts over
 * a spread of patterns, and the checks that name a hole that can't be built. Run: node tests/skid/shell-tests.js */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.join(__dirname, "..", ".."), C = require("../check.js")(), { ok, section } = C;
const { kernelText } = require(path.join(ROOT, "tools", "kernel-libs.js"));
const S = (() => {
  const ctx = { console, __ACC: {} }; ctx.self = ctx; vm.createContext(ctx);
  ["earcut.js", "csg.js", "shapes.js"].forEach(f => vm.runInContext(kernelText(f), ctx, { filename: f }));
  const src = ["skid-core.js", "skid-shell.js"].map(f => fs.readFileSync(path.join(ROOT, "src", "skid", f), "utf8")).join("\n");
  const names = [...new Set([...src.matchAll(/^(?:function|const) ([A-Za-z_]\w*)/gm)].map(m => m[1]))];
  vm.runInContext(src + "\n;this.C={" + names.join(",") + "};", ctx, { filename: "skid" });
  return ctx.C;
})();
const GRIP = 1.6;
const shell = o => Object.assign({}, S.DEFAULTS, { skidBody: "shell", patX: 2.1, patY: -18.5, patHole: "clear", patCsk: "fhcs" }, o);
const vol = R => { let v = 0; const V = R.verts, I = R.idx; for (let t = 0; t < I.length; t += 3) { const a = V[I[t]], b = V[I[t + 1]], c = V[I[t + 2]]; v += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); } return v / 6; };
const run = o => { const P = shell(o), R = S.buildMesh(P), st = S.meshStats(R); return { P, R, st, D: R.M.shell, bad: S.manifoldCheck(R).badEdges, m: S.measure(S.shellP(P), R.M, st) }; };
const sound = (r, n) => ok(r.bad === 0 && r.st.parts === 1 && vol(r.R) > 0, `${n}: closed and one piece (${r.bad} bad edges, ${r.st.parts} parts)`);
const bads = r => r.m.issues.filter(i => i.lvl === "bad").map(i => i.msg);
/* the area of the post tops at the level plane, all facing up */
const topArea = r => { let a = 0; const V = r.R.verts, I = r.R.idx; for (let t = 0; t < I.length; t += 3) { const p = [V[I[t]], V[I[t + 1]], V[I[t + 2]]]; if (p.every(q => Math.abs(q[2] - r.D.level) < 1e-4 && Math.abs(q[1]) < 34.6)) a += ((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0])) / 2; } return a; };

/* v0.69.0: the transmission plate: closed, the right thickness, and never inside the skid unless it says so */
const K = S.shK(), solidOf = (pos, w) => { const f = []; for (let i = 0; i < pos.length; i += 9) f.push([0, 3, 6].map(k => [pos[i + k], pos[i + k + 1], pos[i + k + 2]])); return K.Solid.fromFaces(f); };
const plateBad = r => {
  const p = S.shellPlate(r.P, r.R.M); if (!p) return "none"; const e = new Map(), q = p.print, z = [9, -9], k = i => [0, 1, 2].map(j => q[i + j].toFixed(4)).join();
  for (let t = 0; t < q.length; t += 9) for (let j = 0; j < 3; j++) { z[0] = Math.min(z[0], q[t + 3 * j + 2]); z[1] = Math.max(z[1], q[t + 3 * j + 2]); const a = k(t + 3 * j), b = k(t + 3 * ((j + 1) % 3)); e.set(a + ">" + b, (e.get(a + ">" + b) || 0) + 1); }
  for (const [g, n] of e) { const [a, b] = g.split(">"); if (e.get(b + ">" + a) !== n) return "open"; }
  if (Math.abs(z[0]) > 1e-6 || Math.abs(z[1] - r.P.shPlateT) > 1e-5) return "z " + z;
  const V = r.R.verts, f = []; for (let t = 0; t < r.R.idx.length; t += 3) f.push([0, 1, 2].map(j => V[r.R.idx[t + j]]));
  const both = K.Solid.fromFaces(f).intersect(solidOf(p.truck.map((v, i) => i % 3 === 2 ? v + 0.01 : v))), m = K.polysToMesh(both.polys);
  let v = 0; for (let t = 0; t < m.idx.length; t += 3) { const [a, b, c] = [0, 1, 2].map(j => m.pos.slice(3 * m.idx[t + j], 3 * m.idx[t + j] + 3)); v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; }
  return v > 0.05 && !p.info.issues.length ? `${v.toFixed(2)} mm3 inside the skid, not said` : "";
};

section("1. The hull is the test-printed one");
{
  const ref = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "shell-reference.json"), "utf8")), r = run({ patId: "none" });
  sound(r, "no transmission holes");
  ok(Math.abs(vol(r.R) - ref.vol) < 6, `volume ${vol(r.R).toFixed(1)}, printed ${ref.vol}`);
  const V = r.R.verts.map(q => [q[1], q[0], S.SHELL.top - q[2]]), T = []; for (let t = 0; t < r.R.idx.length; t += 3) T.push([V[r.R.idx[t]], V[r.R.idx[t + 1]], V[r.R.idx[t + 2]]]);
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], clamp = v => Math.max(0, Math.min(1, v));
  const seg2 = (p, a, b) => { const ab = sub(b, a), ap = sub(p, a), t = clamp(dot(ap, ab) / (dot(ab, ab) || 1)), d = [ap[0] - t * ab[0], ap[1] - t * ab[1], ap[2] - t * ab[2]]; return dot(d, d); };
  const tri2 = (p, [a, b, c]) => { const u = sub(b, a), v = sub(c, a), w = sub(p, a), uu = dot(u, u), uv = dot(u, v), vv = dot(v, v), wu = dot(w, u), wv = dot(w, v), D = uu * vv - uv * uv;
    if (D > 1e-12) { const s = (vv * wu - uv * wv) / D, t = (uu * wv - uv * wu) / D; if (s >= 0 && t >= 0 && s + t <= 1) { const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], h = dot(w, n); return h * h / dot(n, n); } }
    return Math.min(seg2(p, a, b), seg2(p, b, c), seg2(p, c, a)); };
  let worst = 0; for (let i = 0; i < ref.pts.length; i += 3) { const p = ref.pts.slice(i, i + 3); let d = Infinity; for (const t of T) { d = Math.min(d, tri2(p, t)); if (d < 1e-8) break; } worst = Math.max(worst, d); }
  ok(Math.sqrt(worst) < 0.03, `the printed surface is within ${Math.sqrt(worst).toFixed(4)} mm of the hull (limit 0.03)`);
  const xs = [0, 1, 2].map(k => { let a = Infinity, b = -Infinity; r.R.verts.forEach(q => { a = Math.min(a, q[k]); b = Math.max(b, q[k]); }); return [a, b]; });
  ok(Math.abs(xs[2][0]) < 1e-6 && Math.abs(xs[2][1] - 15.3) < 1e-6, "15.3 tall, belly at 0");
  const M = r.R.M; ok(M.W === 76 && Math.abs(M.bolts[0].x - M.bolts[1].x - 37.3) < 1e-9, "76 across the rails, frame bolts 37.3 apart");
}

section("2. The starting pattern at 8.5");
{
  const r = run({}); sound(r, "standard 4-hole");
  ok(r.D.level === 8.5 && r.D.need > 8 && r.D.need <= 8.5, `8.5 works; the lowest is ${r.D.need.toFixed(2)}`);
  ok(r.m.minGrip >= GRIP - 1e-6, `grip ${r.m.minGrip.toFixed(2)}`);
  ok(bads(r).length === 0, "nothing in the way: " + bads(r).join(" / "));
  ok(topArea(r) > 4 * 18, `all four posts end on the one plane (${topArea(r).toFixed(0)} mm² of it)`);
  const l = r.D.low, a = run({ shTrans: l }), b = run({ shTrans: l - 0.2 });
  ok(bads(a).length === 0 && bads(b).some(m => m.includes("post height of " + l)), `Lowest that works (${l}) builds; 0.2 under it is named: ${bads(b)}`);
}

section("3. Patterns, holes and recesses");
for (const [n, o] of Object.entries({ "low CG": { patId: "lcg4s" }, "counterbore": { patCsk: "cbore", shTrans: 11 }, "no recess": { patCsk: "none" }, "slots 3": { patSlot: 3, shTrans: 9.5 }, "turned 90": { patRot: 90, patX: 0, patY: 0, shTrans: 10 },
  "front at end B": { frontEnd: "B" }, "belly 3.75": { shThk: 3.75 }, "belly 6.75": { shThk: 6.75 }, "wide posts": { shPostD: 10 }, "each head as high as its spot allows": { shSame: false } })) {
  const r = run(o); sound(r, n);
  ok(r.D.good.length === r.D.rows.length ? topArea(r) > 18 * r.D.good.length : bads(r).length > 0, `${n}: level, or the hole is named (${bads(r)})`);
}
{
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, U = (a, b) => a + (b - a) * rnd(), pk = a => a[Math.floor(rnd() * a.length)];
  let built = 0, fine = 0, plates = [], bad = [], tries = 0;
  while (built < 24 && tries++ < 2000) {
    const o = { patHole: pk(["clear", "measured", "tap"]), patCsk: pk(["fhcs", "cbore", "measured", "none"]), patId: pk(["std4", "lcg4s", "custom"]), patCustom: "0,0,3.3\n20,0,3.3\n0,14,3.3\n20,14,3.3", patRot: pk([0, 90, U(-180, 180)]), patMirL: rnd() < .5, patMirF: rnd() < .5,
      patSlot: pk([0, 0, 3, 6.75]), patX: U(-12, 12), patY: pk([-18.5, 18.5, U(-20, 20)]), shThk: pk([3.75, 4.75, 6, 6.75]), shPostD: pk([6, 7, 9]), shSame: rnd() < .7, frontEnd: pk(["A", "B"]) };
    o.shPlateT = pk([1, 2, 5, 10]); const D = S.shellPlan(S.shellP(shell(o))); if (D.rows.some(r => r.off) || D.hits.length || D.need > 12) continue;
    o.shTrans = Math.max(D.low, pk([D.low, 8.5])); built++;
    const r = run(o); if (r.bad || r.st.parts !== 1 || r.D.rows.some(q => q.grip < GRIP - 1e-6) || topArea(r) < 18 * r.D.rows.length) bad.push(JSON.stringify(o)); const pb = plateBad(r); if (pb) plates.push(pb + " " + JSON.stringify(o)); else fine++;
  }
  ok(built === 24 && !bad.length, `${built} random layouts are closed, one piece, level and keep ${GRIP} above each head ${bad.join("\n")}`);
  ok(!plates.length, `${fine} transmission plates are closed and clear of the skid, or say what they meet ${plates.join("\n")}`);
}

for (const [n, o] of [["no recess", { patCsk: "none", shTrans: 10 }], ["counterbore", { patCsk: "cbore", shTrans: 11 }]]) { // v0.71.1: the screw length counts from where the head really sits
  const r = run(o), d = r.D.rows.map((q, i) => Math.abs(S.headSeatAt(r.R.M.fHoles[i]).sink - q.sink));
  ok(d.length === 4 && r.D.rows.some(q => q.sink > 1) && Math.max(...d) < 1e-6, `${n}: each screw's grip is measured from its own head (${r.D.rows.map(q => q.grip.toFixed(2)).join(", ")})`);
}

section("4. Holes that can't be built are named");
{
  ok(bads(run({ patX: 0, patY: 40 })).some(m => /^Transmission hole T\d is off the shell/.test(m)), "off the shell");
  const P = S.shellP(shell({ patId: "custom", patCustom: "0,0,3.3", patX: 18.65, patY: -30 })), D = S.shellPlan(P);
  ok(D.hits.length || D.rows.some(r => r.off), "a hole over a frame bolt is refused");
}

section("5. The Block is untouched");
{
  const a = S.buildMesh(Object.assign({}, S.DEFAULTS)), b = S.buildMesh(Object.assign({}, S.DEFAULTS, { shThk: 6, shTrans: 11, shPostD: 9, shSame: false }));
  ok(!a.M.shell && a.verts.length === b.verts.length && a.verts.every((v, i) => v.every((q, k) => q === b.verts[i][k])), "the shell's settings change nothing on the Block");
}
C.finish();
