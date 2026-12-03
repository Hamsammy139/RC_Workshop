"use strict";
// §8.4: the block's shells, webs and joints scale with it, so its cores keep the preset's proportions (measured on the mesh)
const { build, recipeOf, meshFp } = require("./common.js");
const IN = 25.4;
// every crossing of a ray (origin o, unit axis k) with a mesh, as distances along the axis (Möller–Trumbore)
function hits(m, o, k) {
  const P = m.pos, I = m.idx, d = [0, 0, 0]; d[k] = 1; const out = [];
  for (let t = 0; t < I.length; t += 3) {
    const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2];
    const e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
    if (Math.abs(det) < 1e-12) continue; const inv = 1 / det, s = [o[0] - P[a], o[1] - P[a + 1], o[2] - P[a + 2]];
    const u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) * inv; if (u < -1e-9 || u > 1 + 1e-9) continue;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) * inv;
    if (v < -1e-9 || u + v > 1 + 1e-9) continue; out.push((e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) * inv + o[k]);
  }
  out.sort((x, y) => x - y); const u = []; out.forEach(x => { if (!u.length || Math.abs(x - u[u.length - 1]) > 1e-6) u.push(x); }); return u;
}
// a single block's features at mid height: cores along x (a ray clear of the end grooves and the core corners), shells across y
function measure(m, s, size, cores) {
  const part = m.parts.find(p => p.group === "main" && p.paint === "block"), mesh = part.mesh, zm = size.z * s / 2;
  const xs = hits(mesh, [-1e4, 0.25 * IN * (size.y / 193.68) * s, zm], 0); // through the cores
  const out = { xs };
  if (cores === 2 && xs.length >= 6) { out.cl = xs[2] - xs[1]; out.cl2 = xs[4] - xs[3]; out.web = xs[3] - xs[2]; }
  if (cores === 1 && xs.length >= 4) { out.cl = xs[2] - xs[1]; out.endWeb = xs[1] - xs[0]; }
  const xc = cores ? (xs[1] + xs[2]) / 2 : 0, ys = hits(mesh, [xc, -1e4, zm], 1);
  if (ys.length >= 4) { out.shell = ys[1] - ys[0]; out.cw = ys[2] - ys[1]; out.W = ys[ys.length - 1] - ys[0]; }
  return out;
}
module.exports = T => {
  const A = T.A, O = T.O, R = A["recipe.js"], s12 = { scale: 12 };
  const singles = [["s8", 2], ["c8", 2], ["h8", 1], ["s6", 2], ["s12", 2]];
  const near = (a, b, tol, msg) => T.ok(Math.abs(a - b) <= tol, `${msg}: ${a.toFixed(4)} vs ${b.toFixed(4)}`);
  for (const [p, cores] of singles) {
    const nat = R.naturalSize("block", p), base = build(A, recipeOf(A, "block", p, s12)), s = base.s, m0 = measure(base, s, nat, cores);
    const ratio0 = { cl: m0.cl / (nat.x * s), cw: m0.cw / (nat.y * s) };
    const sizes = (T.quick ? [0.5, 2] : [0.5, 0.75, 1, 1.5, 2]).map(f => [`${f}×`, { x: nat.x * f, y: nat.y * f, z: nat.z * f }, true])
      .concat(T.quick ? [] : ["x", "y", "z"].map(a => [`${a} 1.5×`, Object.assign({}, nat, { [a]: nat[a] * 1.5 }), false]));
    for (const [lbl, size, lock] of sizes) {
      const r = recipeOf(A, "block", p, s12, size, lock), m = build(A, r), sz = R.normalizeRecipe(r).block.size;
      const kx = sz.x / nat.x, ky = sz.y / nat.y, mm = measure(m, s, sz, cores);
      const web = IN * kx * s, cl = (sz.x - (cores + 1) * IN * kx) / cores * s, shell = 1.375 * IN * ky * s, cw = sz.y * s - 2 * shell;
      near(mm.cl, cl, 0.01, `${p} ${lbl}: core length`); near(mm.shell, shell, 0.01, `${p} ${lbl}: face shell at mid height`); near(mm.cw, cw, 0.01, `${p} ${lbl}: core width at mid height`);
      if (cores === 2) { near(mm.web, web, 0.01, `${p} ${lbl}: cross web`); near(mm.cl2, mm.cl, 1e-6, `${p} ${lbl}: both cores the same`); }
      if (cores === 1) near(mm.endWeb, web, 0.01, `${p} ${lbl}: end web`);
      if (lock) { near(mm.cl / (sz.x * s), ratio0.cl, 1e-6, `${p} ${lbl}: core length / L = the preset's`); near(mm.cw / (sz.y * s), ratio0.cw, 1e-6, `${p} ${lbl}: core width / W = the preset's`); }
      T.ok(m.metrics.watertight && m.metrics.shells === 1, `${p} ${lbl}: watertight, one shell`);
      const info = m.checks.some(c => c.lvl === "info" && /cores now scale with the block/.test(c.msg)), at1 = Math.abs(kx - 1) < 1e-12 && Math.abs(ky - 1) < 1e-12 && Math.abs(sz.z / nat.z - 1) < 1e-12;
      T.ok(info === !at1, `${p} ${lbl}: the "cores now scale" note ${at1 ? "absent at the preset size" : "shown"}`);
      T.ok(!m.checks.some(c => /cores are under 1 in/.test(c.msg)), `${p} ${lbl}: no "cores under 1 in" warning`);
    }
  }
  // preset size = v0.7.0, for every block preset, single and multi
  for (const p of ["s8", "c8", "h8", "s6", "s12", "cap4", "stack3", "wall"]) T.ok(meshFp(build(A, recipeOf(A, "block", p, s12)).print) === meshFp(build(O, recipeOf(O, "block", p, s12)).print), `${p}: at its own size, v0.7.0's bytes`);
  // stack and wall: overall size true, joints scaled, half units' webs as the stretchers'
  for (const p of ["stack3", "wall"]) for (const f of (T.quick ? [0.5, 2] : [0.5, 0.75, 1.5, 2])) {
    const nat = R.naturalSize("block", p), r = recipeOf(A, "block", p, s12, { x: nat.x * f, y: nat.y * f, z: nat.z * f }, true), m = build(A, r), sz = R.normalizeRecipe(r).block.size, s = m.s;
    const sizeNow = m.metrics.size.map(v => v / s); T.ok(Math.abs(sizeNow[0] - sz.x) < 0.1 && Math.abs(sizeNow[1] - sz.y) < 0.1 && Math.abs(sizeNow[2] - sz.z) < 0.1, `${p} ${f}×: overall ${sizeNow.map(v => v.toFixed(2)).join(" × ")} = typed`);
    const blocks = m.parts.filter(q => q.paint === "block"), zs = blocks.map(q => { let lo = Infinity; for (let i = 2; i < q.mesh.pos.length; i += 3) lo = Math.min(lo, q.mesh.pos[i]); return lo; });
    const H = Math.max(...blocks.map(q => { let lo = Infinity, hi = -Infinity; for (let i = 2; i < q.mesh.pos.length; i += 3) { lo = Math.min(lo, q.mesh.pos[i]); hi = Math.max(hi, q.mesh.pos[i]); } return hi - lo; }));
    const z1 = [...new Set(zs.map(z => +z.toFixed(6)))].sort((a, b) => a - b), joint = z1[1] - z1[0] - H;
    T.ok(Math.abs(joint - 0.375 * IN * f * s) < 0.01, `${p} ${f}×: bed joint ${joint.toFixed(3)} = 3/8 in × ${f} at scale`);
    if (p === "wall") { const half = m.parts.find(q => q.id === "c2-1"), str = m.parts.find(q => q.id === "c2-2"), zm = z1[1] + H / 2, y = 0.25 * IN * f * s;
      const hh = hits(half.mesh, [-1e4, y, zm], 0), hs = hits(str.mesh, [-1e4, y, zm], 0);
      T.ok(hh.length >= 4 && hs.length >= 6 && Math.abs((hh[1] - hh[0]) - (hs[3] - hs[2])) < 0.01, `wall ${f}×: the half units' end web = the stretchers' cross web (${(hh[1] - hh[0]).toFixed(3)} / ${(hs[3] - hs[2]).toFixed(3)})`); }
  }
  // thin check and its fix
  const nat = R.naturalSize("block", "s8"), half = { x: nat.x / 2, y: nat.y / 2, z: nat.z / 2 };
  const t24 = build(A, recipeOf(A, "block", "s8", { scale: 24 }, half, true)), w = t24.checks.find(c => c.lvl === "warn" && /under the 0\.8 mm min wall/.test(c.msg));
  T.ok(!!w && !!w.fix, "0.5× at 1/24: the thin warning, with Thicken offered");
  const tk = build(A, recipeOf(A, "block", "s8", { scale: 24, thicken: true }, half, true));
  T.ok(!tk.checks.some(c => /min wall/.test(c.msg) && c.lvl !== "ok") && tk.checks.some(c => /Thickened for print/.test(c.msg)) && tk.metrics.watertight, "Thicken clears it (shell and web grow to the min wall, still one closed shell)");
  T.ok(!build(A, recipeOf(A, "block", "s8", { scale: 12 }, half, true)).checks.some(c => /min wall/.test(c.msg) && c.lvl !== "ok"), "0.5× at 1/12: no thin warning (1.32 mm shells)");
};
