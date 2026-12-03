"use strict";
// the shared kernel's primitives: closed, outward, the volume they should have
module.exports = T => {
  const { Solid } = T.A["csg.js"], S = T.A["shapes.js"];
  const vol = s => { const m = s.toMesh(), P = m.pos, I = m.idx; let v = 0; for (let t = 0; t < I.length; t += 3) { const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2];
    v += (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6; } return { v, wt: m.watertight }; };
  const near = (a, b, tol) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
  const cases = [
    ["box", Solid.box(0, 10, 0, 20, 0, 5), 1000, 1e-9],
    ["cylinder", Solid.cylinder("z", [0, 0, 0], 5, 10, 64), Math.PI * 25 * 10, 0.01],
    ["rbox", S.rbox(10, 20, 5, 1, 4), 968.71, 0.001], // 1000 less what the 1 mm rounded edges and corners take
    ["lathe", S.lathe([[0, 0], [5, 0], [5, 10], [0, 10]], 64), Math.PI * 25 * 10, 0.01],
    ["ring", S.ring(3, 5, 0, 4, 64), Math.PI * (25 - 9) * 4, 0.01],
    ["loft", S.loft(S.rrect2(10, 10, 1, 4), S.rrect2(8, 8, 1, 4), 0, 5), null, 0],
    ["sweepTube", S.sweepTube(S.filletPath([[0, 0, 0], [20, 0, 0], [20, 20, 0]], 5, 6), 2, 16), null, 0],
    ["torus", S.torus(10, 2, 48, 16), 2 * Math.PI * Math.PI * 10 * 4, 0.03], // a 48 × 16 polygon torus is about 2.8 % under the round one
    ["box − cylinder", Solid.box(-10, 10, -10, 10, 0, 5).subtract(Solid.cylinder("z", [0, 0, 2.5], 3, 7, 48)), 2000 - Math.PI * 9 * 5, 0.01],
    ["box ∪ box", Solid.box(0, 10, 0, 10, 0, 10).union(Solid.box(5, 15, 5, 15, 5, 15)), 2000 - 125, 1e-9],
    ["box ∩ box", Solid.box(0, 10, 0, 10, 0, 10).intersect(Solid.box(5, 15, 5, 15, 5, 15)), 125, 1e-9],
  ];
  cases.forEach(([n, s, want, tol]) => { const r = vol(s); T.ok(r.wt && r.v > 0, `${n}: closed, outward (volume ${r.v.toFixed(2)})`); if (want !== null) T.ok(near(r.v, want, tol), `${n}: volume ${r.v.toFixed(3)} ≈ ${want.toFixed(3)}`); });
  T.ok(S.stadium2(20, 6).length > 10 && S.rrect2(10, 6, 1).length > 10, "stadium / rounded-rect outlines");
};
