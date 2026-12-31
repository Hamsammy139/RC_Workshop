/*SHELL-BEGIN*/
/* ============================================================================
   v0.68.0 (Shell_Skid_Option_Spec.md): the SHELL SKID, a second skid body for the Skid tab. Pure functions, no DOM; loads
   headless after skid-core.js with the shared CSG kernel in self.__ACC.
   The hull is one test-printed part: its outside sizes are fixed (SHELL). What moves is the belly thickness (it grows
   inward) and the transmission mounts: every hole gets a post that ends on one level plane, wherever it lands.
   The hull is drawn in its own frame H: a = across the skid, l = along it, h = up toward the belly face (rail bottom = 0,
   belly = 15.3). In the skid tab's frame G that is X = l, Y = a, Z = 15.3 - h (belly 0, up into the truck); with
   the front at End B the whole hull is turned half round, so the driveshaft room stays at the rear.
   Two pairs of link mounts per side: inner (in*, by the middle, just above the belly) and outer (out*, by the rails).
   ========================================================================== */
const SHELL = { top: 15.3, flatA: 22.4, flatL: 19.7, slope: 0.50, tongueSlope: 0.65, tongueA: 10.6, tongueL: 23.5,
  railIn: 34.65, railOut: 38, railH: 8.5, railL: 71.2, notchA: 18.25, notchL: 12.7, blockEnd: 27.4,
  outL: 31.9, outH: 5.65, inL: 18.65, inH: 11.8, frameL: 18.65, frameH: 5.65, armIn: 23.5, armOut: 26.7, lugIn: 21, lugR: 3.5, skin: 3.4,
  clearR: 1.65, tapR: 1.3, frameR: 1.25, headR: 3.2, headA: 23.9, inThread: 5.5, pinL: 10.8, pinR: 1.05, pinOut: 1.2, shaftA: 0.5, shaftH: 4.85, shaftR: 9.3 };
const SHELL_W = 2 * SHELL.railOut, SHELL_NAME = "Shell skid, 76 wide";
const SHELL_T_MIN = 3.75, SHELL_T_MAX = 6.75, SHELL_GRIP = 1.6, SHELL_WALL = 1.6, SHELL_SINK = 0.2;
/* where a pattern starts on the shell: the stock transmission's spot for the 4-hole pattern, the middle for the rest */
const SHELL_START = { std4: { x: 2.1, y: -18.5 } };
const shellOn = P => P.skidBody === "shell";
function shellStart(P, id) { const s = SHELL_START[id || P.patId] || { x: 0, y: 0 }; return { x: (P.frontEnd === "B" ? -1 : 1) * s.x || 0, y: s.y }; }

const shK = () => self.__ACC["csg.js"];
const shSlopeA = a => SHELL.top - SHELL.slope * (Math.abs(a) - SHELL.flatA), shSlopeL = l => SHELL.top - SHELL.slope * (Math.abs(l) - SHELL.flatL);
/* prisms and cylinders in frame H. The kernel's axis letters: x = a, y = l, z = h */
const shAH = (p, l0, l1) => shK().Solid.prism(p.map(q => [q[1], q[0]]), [], l0, l1, "y");    // polygon in (a,h) run along l
const shLH = (p, a0, a1) => shK().Solid.prism(p, [], a0, a1, "x");                           // polygon in (l,h) run along a
const shAL = (p, h0, h1) => shK().Solid.prism(p, [], h0, h1, "z");                           // plan polygon
const shBox = (a0, a1, l0, l1, h0, h1) => shK().Solid.box(a0, a1, l0, l1, h0, h1);
const shSeg = r => r < 2 ? 24 : r < 5 ? 36 : 64;                                             // chord error under 0.02 mm
const shCylA = (l, h, r, a0, a1) => shK().Solid.cylinder("x", [(a0 + a1) / 2, l, h], r, a1 - a0, shSeg(r));
const shMirror = s => { const { Solid } = shK(); return Solid.fromFaces(s.polys.map(p => p.v.map(q => [-q[0], q[1], q[2]]).reverse())); };
const shBoth = s => [s, shMirror(s)];
/* round a polygon's corners: inside corners by rIn, outside corners by rOut (0 = leave sharp), as the test print has them */
function shRound(poly, rIn, rOut) {
  const p = orient(poly, 1), n = p.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i + n - 1) % n], c = p[i], b = p[(i + 1) % n];
    const la = Math.hypot(c[0] - a[0], c[1] - a[1]), lb = Math.hypot(b[0] - c[0], b[1] - c[1]);
    const u = [(c[0] - a[0]) / la, (c[1] - a[1]) / la], v = [(b[0] - c[0]) / lb, (b[1] - c[1]) / lb];
    const cr = u[0] * v[1] - u[1] * v[0], phi = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1])));
    const r = cr > 0 ? rOut : rIn;
    if (!(r > 0) || phi < 1e-3) { out.push(c); continue; }
    const t = Math.min(r * Math.tan(phi / 2), la * 0.499, lb * 0.499), R = t / Math.tan(phi / 2), s = cr > 0 ? 1 : -1;
    const T = [c[0] - u[0] * t, c[1] - u[1] * t], o = [T[0] - u[1] * s * R, T[1] + u[0] * s * R];
    const a0 = Math.atan2(T[1] - o[1], T[0] - o[0]), N = Math.max(1, Math.ceil(phi / (Math.PI / 16)));
    for (let k = 0; k <= N; k++) { const g = a0 + s * phi * k / N; out.push([o[0] + R * Math.cos(g), o[1] + R * Math.sin(g)]); }
  }
  return dedupePts(out, 1e-6);
}
/* the shallow relief in a rail's outer face, in (l, h): deeper in the middle, over the two pins */
const SHELL_RELIEF = (h => h.concat(h.slice().reverse().map(p => [-p[0], p[1]])))([[50, -1], [50, 3.1], [15.05, 3.1], [14.61, 3.14], [14.24, 3.25], [13.89, 3.44], [13.59, 3.69], [13.34, 3.99],
  [13.11, 4.42], [12.96, 4.71], [12.64, 5.08], [12.24, 5.36], [11.78, 5.54], [11.29, 5.6]]);
/* the plan outline of the whole hull between the rails, and the side view of a rail */
function shellOutline() {
  const S = SHELL, q = [[S.notchA, S.notchL], [S.notchA, 22.3], [19.6, 25], [21.4, 27.3], [S.armIn, 29.2], [S.armIn, S.outL], [S.armOut, S.outL], [S.armOut, S.blockEnd], [S.railIn + 3, S.blockEnd]];
  const t = [[S.tongueA, S.notchL], [S.tongueA, S.tongueL]], r = t.slice().reverse().concat(q); // tongue corner, notch, arm, rail
  const half = r.concat(r.slice().reverse().map(p => [p[0], -p[1]]));
  return shRound(half.concat(half.map(p => [-p[0], -p[1]])), 1.2, 1.5);
}
function shellRailSide() {
  const S = SHELL, x = S.railL / 2, p = shRound([[-x, 0], [x, 0], [x, S.railH], [-x, S.railH]], 0, 1), top = shRound([[-x, 0], [x, 0], [x, S.railH], [-x, S.railH]], 0, 3);
  return dedupePts(p.filter(q => q[1] < 4).concat(top.filter(q => q[1] >= 4)).sort((a, b) => Math.atan2(a[1] - 4, a[0]) - Math.atan2(b[1] - 4, b[0])), 1e-6);
}
/* the belly side of the hull without its openings: posts are trimmed to it, so nothing ever sticks out below the skid */
function shellEnvelope() {
  const S = SHELL, i = S.railIn;
  return shAH([[-i, -6], [i, -6], [i, shSlopeA(i)], [S.flatA, S.top], [-S.flatA, S.top], [-i, shSlopeA(i)]], -45, 45)
    .intersect(shLH([[-45, -6], [45, -6], [45, shSlopeL(45)], [S.flatL, S.top], [-S.flatL, S.top], [-45, shSlopeL(45)]], -46, 46));
}
/* the link and frame bolt holes (with the head pockets of the inner link bolts). */
function shellBores() {
  const S = SHELL, r = [];
  for (const s of [1, -1]) r.push(...shBoth(shCylA(s * S.inL, S.inH, S.headR, S.headA, 50)), ...shBoth(shCylA(s * S.inL, S.inH, S.clearR, S.tongueA + 0.1, 25)),
    ...shBoth(shCylA(s * S.inL, S.inH, S.tapR, S.tongueA - S.inThread, S.tongueA + 0.5)), ...shBoth(shCylA(s * S.outL, S.outH, S.clearR, 30, 50)),
    ...shBoth(shCylA(s * S.outL, S.outH, S.tapR, 15, 30)), ...shBoth(shCylA(s * S.frameL, S.frameH, S.frameR, 29.9, 50)));
  return r;
}
/* room for the driveshaft under one end, with a 45 degree lead-in */
function shellShaft() {
  const { Solid } = shK(), S = SHELL, N = 64, ring = (l, r) => circlePts(S.shaftA, S.shaftH, r, N).map(p => [p[0], l, p[1]]);
  const R = [ring(-30, S.shaftR), ring(-21.4, S.shaftR), ring(-17.8, S.shaftR - 3.6)], f = [R[0], R[2].slice().reverse()];
  for (let m = 0; m < 2; m++) for (let j = 0; j < N; j++) { const q = (j + 1) % N; f.push([R[m][j], R[m + 1][j], R[m + 1][q], R[m][q]]); }
  return Solid.fromFaces(f).intersect(shBox(-4.8, 5.8, -40, -15, -5, 30));
}
/* the finished hull for one belly thickness, without transmission holes */
function shellHull(thick) {
  const { Solid } = shK(), S = SHELL, i = S.railIn, floor = S.top - thick, L = -1;
  const roof = d => S.top - S.skin - S.slope * d, k = (S.top - S.skin - floor) / S.slope, cA = S.flatA + k, cL = S.flatL + k;
  const env = shAH([[-i - 0.5, L], [i + 0.5, L], [i + 0.5, shSlopeA(i + 0.5)], [S.flatA, S.top], [-S.flatA, S.top], [-i - 0.5, shSlopeA(i + 0.5)]], -45, 45)
    .intersect(shLH([[-45.5, L - 1], [45.5, L - 1], [45.5, shSlopeL(45.5)], [S.flatL, S.top], [S.flatL, 20], [-S.flatL, 20], [-S.flatL, S.top], [-45.5, shSlopeL(45.5)]], -46, 46));
  const cav = shAH([[-i, L - 1], [i, L - 1], [i, roof(i - S.flatA)], [cA, floor], [-cA, floor], [-i, roof(i - S.flatA)]], -46.5, 46.5)
    .intersect(shLH([[-46, L - 2], [46, L - 2], [46, roof(46 - S.flatL)], [cL, floor], [-cL, floor], [-46, roof(46 - S.flatL)]], -47, 47));
  let out = env.subtract(cav);
  // the end tongues carry the belly on at a steeper slope
  const tw = S.tongueA + 0.01, drop = 8 * S.tongueSlope, lt = S.flatL + 8;
  const tongue = bot => shLH([[-lt, bot - drop], [-S.flatL, bot], [S.flatL, bot], [lt, bot - drop], [lt, S.top - drop], [S.flatL, S.top], [-S.flatL, S.top], [-lt, S.top - drop]], -tw, tw);
  const under = tongue(4), boss = [];
  for (const s of [1, -1]) boss.push(...shBoth(shCylA(s * S.inL, S.inH, 3.1, S.tongueA - 4.9, S.tongueA)), ...shBoth(shBox(S.tongueA - 4.9, S.tongueA, s * S.inL - 3.1, s * S.inL + 3.1, S.inH, S.inH + 4)));
  out = out.subtract(shBox(-tw, tw, -60, 60, -5, 30)).union(Solid.unionAll([tongue(floor)].concat(boss.map(b => b.intersect(under)))));
  const plan = shellOutline().map(p => [Math.max(-i - 0.4, Math.min(i + 0.4, p[0])), p[1]]);
  out = out.intersect(shAL(dedupePts(plan, 1e-6), -2, 25));
  // one side's rail, link and frame mounts; the other side is its mirror image
  const bar = shLH(shellRailSide(), i, S.railOut).subtract(shLH(SHELL_RELIEF, S.railOut - 0.7, S.railOut + 1));
  const hard = [bar, shAH([[i - 4, roof(i - 4 - S.flatA) + 0.3], [i + 0.1, roof(i - S.flatA) + 0.3], [i + 0.1, 1.2], [i - 1.2, 1.2]], -S.blockEnd, S.blockEnd)];
  for (const s of [1, -1]) {
    const lug = shCylA(s * S.outL, S.outH, S.lugR, S.lugIn, S.armOut);
    hard.push(shCylA(s * S.pinL, S.outH, S.pinR, S.railOut - 1, S.railOut + S.pinOut), shCylA(s * S.frameL, S.frameH, 3.3, 30.4, i + 0.2),
      shCylA(s * S.inL, S.inH, 4.4, S.notchA, i + 0.1).intersect(env), lug,
      shLH([[19, 8.6], [24, 5.4], [30.6, 2.45], [S.outL, 2.15], [S.outL, shSlopeL(S.outL)], [21, shSlopeL(21)], [19, 14]].map(p => [s * p[0], p[1]]), S.armIn, S.armOut).intersect(env.union(lug)));
  }
  const side = Solid.unionAll(hard);
  out = out.union(side).union(shMirror(side)).subtract(Solid.unionAll(shellBores())).subtract(shBox(-60, 60, -60, 60, -30, 0));
  return out.subtract(shellShaft());
}
/* ---------- fewer triangles ----------
   The booleans leave every flat face in hundreds of slivers. shTidy joins the triangles of one flat face, drops the points
   along straight edges that nothing else needs, and fills the face again. A face that can't be filled cleanly keeps its own
   triangles, so a closed mesh stays closed. mesh = { pos, idx }; returns { pos, idx }. */
function shTidy(mesh) {
  const X = mesh.pos, I = mesh.idx, nT = I.length / 3, K = 4194304, at = i => [X[3 * i], X[3 * i + 1], X[3 * i + 2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const N = [], area = new Float64Array(nT), thin = new Uint8Array(nT), twin = new Int32Array(I.length).fill(-1), E = new Map();
  for (let t = 0; t < nT; t++) {
    const a = at(I[3 * t]), b = at(I[3 * t + 1]), c = at(I[3 * t + 2]), u = sub(b, a), v = sub(c, a), w = sub(c, b), n = cross(u, v), l = Math.hypot(...n);
    area[t] = l; N.push(l > 0 ? [n[0] / l, n[1] / l, n[2] / l] : [0, 0, 0]); thin[t] = l / Math.max(Math.hypot(...u), Math.hypot(...v), Math.hypot(...w), 1e-12) < 2e-3 ? 1 : 0;
    for (let e = 0; e < 3; e++) E.set(I[3 * t + e] * K + I[3 * t + (e + 1) % 3], 3 * t + e);
  }
  for (const [k, h] of E) { const o = E.get((k % K) * K + Math.floor(k / K)); if (o === undefined) return mesh; twin[h] = o; }
  if (E.size !== I.length) return mesh; // an edge used twice the same way: leave it alone
  // 1. flat faces, grown from the biggest triangles
  const reg = new Int32Array(nT).fill(-1), R = [];
  for (const t0 of Array.from({ length: nT }, (_, i) => i).sort((a, b) => area[b] - area[a])) {
    if (reg[t0] >= 0) continue;
    const g = R.length, list = [t0], n = N[t0], d = dot(n, at(I[3 * t0])); reg[t0] = g;
    if (!thin[t0]) for (let q = 0; q < list.length; q++) for (let e = 0; e < 3; e++) {
      const w = (twin[3 * list[q] + e] / 3) | 0; if (reg[w] >= 0 || (!thin[w] && dot(n, N[w]) < 1 - 1e-7)) continue;
      if ([0, 1, 2].every(k => Math.abs(dot(n, at(I[3 * w + k])) - d) < 2e-4)) { reg[w] = g; list.push(w); }
    }
    R.push({ tris: list, n, keep: list.length === 1 });
  }
  const isEdge = h => reg[(h / 3) | 0] !== reg[(twin[h] / 3) | 0], nextH = h => h - h % 3 + (h + 1) % 3;
  for (let pass = 0; pass < 8; pass++) {
    // 2. points that only sit along a straight edge between two faces
    const nb = new Map(), fixed = new Set();
    for (let h = 0; h < I.length; h++) if (isEdge(h)) { const a = I[h], b = I[nextH(h)]; let l = nb.get(a); if (!l) nb.set(a, l = []); l.push(b); if (R[reg[(h / 3) | 0]].keep) { fixed.add(a); fixed.add(b); } }
    const drop = new Set();
    for (const [v, l] of nb) {
      if (l.length !== 2 || fixed.has(v)) continue;
      const p = at(v), u = sub(p, at(l[0])), w = sub(at(l[1]), p), lu = Math.hypot(...u), lw = Math.hypot(...w);
      if (dot(u, w) > 0 && Math.hypot(...cross(u, w)) < 1e-4 * Math.min(lu, lw) && Math.hypot(...cross(u, w)) / (lu + lw) < 1e-5) drop.add(v);
    }
    // 3. fill each face again
    const out = []; let bad = false;
    for (let g = 0; g < R.length; g++) {
      const r = R[g], own = () => { for (const t of r.tris) out.push(I[3 * t], I[3 * t + 1], I[3 * t + 2]); };
      if (r.keep) { own(); continue; }
      const seen = new Set(), loops = [];
      for (const t of r.tris) for (let e = 0; e < 3; e++) {
        let h = 3 * t + e; if (!isEdge(h) || seen.has(h)) continue;
        const L = [];
        do { seen.add(h); if (!drop.has(I[h])) L.push(I[h]); h = nextH(h); while (!isEdge(h)) h = nextH(twin[h]); } while (!seen.has(h));
        loops.push(L);
      }
      const tri = shFill(loops, r.n, at);
      if (tri) for (const i of tri) out.push(i); else { r.keep = true; bad = true; }
    }
    if (bad) continue;
    const id = new Map(), P = [], idx = Uint32Array.from(out, i => { let j = id.get(i); if (j === undefined) { id.set(i, j = P.length); P.push(at(i)); } return j; });
    return shK().checkWatertight(idx, P.length).open ? mesh : { pos: Float64Array.from(P.flat()), idx };
  }
  return mesh;
}
/* triangles for one flat face (loops of point numbers, material on the left). null when a loop edge would be lost */
function shFill(loops, n, at) {
  const K = 4194304, k = Math.abs(n[0]) > Math.abs(n[1]) ? (Math.abs(n[0]) > Math.abs(n[2]) ? 0 : 2) : (Math.abs(n[1]) > Math.abs(n[2]) ? 1 : 2);
  const ia = (k + 1) % 3, ib = (k + 2) % 3, sg = n[k] > 0 ? 1 : -1, flatPt = i => { const p = at(i); return sg > 0 ? [p[ia], p[ib]] : [p[ib], p[ia]]; };
  const need = [], runs = [], simple = [];
  for (const L of loops) {
    if (L.length < 3 || new Set(L).size !== L.length) return null; // the face touches itself: leave it as it was
    for (let i = 0; i < L.length; i++) need.push(L[i] * K + L[(i + 1) % L.length]);
    const S = L.slice(), after = new Map(), Q = new Map(L.map(i => [i, flatPt(i)]));
    for (let ch = true; ch && S.length > 3;) { // earcut drops points on a straight run: take them out and put them back after
      ch = false;
      for (let i = 0; i < S.length && S.length > 3; i++) {
        const pr = S[(i + S.length - 1) % S.length], a = Q.get(pr), v = Q.get(S[i]), b = Q.get(S[(i + 1) % S.length]);
        const u = [v[0] - a[0], v[1] - a[1]], w = [b[0] - v[0], b[1] - v[1]], lu = Math.hypot(...u), lw = Math.hypot(...w);
        if (Math.abs(u[0] * w[1] - u[1] * w[0]) <= 1e-4 * Math.min(lu, lw) && u[0] * w[0] + u[1] * w[1] > 0) { after.set(pr, (after.get(pr) || []).concat([S[i]], after.get(S[i]) || [])); after.delete(S[i]); S.splice(i, 1); i--; ch = true; }
      }
    }
    if (S.length < 3) return null;
    S.forEach((a, i) => { if (after.has(a)) runs.push([a, S[(i + 1) % S.length], after.get(a)]); });
    simple.push({ S, A: polyArea(S.map(i => Q.get(i))), Q });
  }
  simple.sort((a, b) => b.A - a.A);
  if (!(simple[0].A > 0) || simple.slice(1).some(l => l.A > 0)) return null;
  const flat = [], holes = [], map = [];
  simple.forEach((l, i) => { if (i) holes.push(map.length); l.S.forEach(v => { const q = l.Q.get(v); flat.push(q[0], q[1]); map.push(v); }); });
  const t = self.__ACC["earcut.js"].default(flat, holes.length ? holes : null), T = [], own = new Map();
  const put = (i, a, b, c) => { T[i] = [a, b, c]; own.set(a * K + b, i); own.set(b * K + c, i); own.set(c * K + a, i); };
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [t[i], t[i + 1], t[i + 2]], cr = (flat[2 * b] - flat[2 * a]) * (flat[2 * c + 1] - flat[2 * a + 1]) - (flat[2 * b + 1] - flat[2 * a + 1]) * (flat[2 * c] - flat[2 * a]);
    if (Math.abs(cr) < 1e-9) return null;
    if (cr > 0) put(T.length, map[a], map[b], map[c]); else put(T.length, map[a], map[c], map[b]);
  }
  for (const [a, b, run] of runs) {
    const i = own.get(a * K + b); if (i === undefined) return null;
    own.delete(a * K + b);
    const c = T[i].find(v => v !== a && v !== b), ch = [a].concat(run, b);
    put(i, ch[0], ch[1], c); for (let q = 1; q < ch.length - 1; q++) put(T.length, ch[q], ch[q + 1], c);
  }
  // every loop edge once, every inner edge both ways
  const needs = new Set(need); let used = 0;
  for (const tr of T) for (let e = 0; e < 3; e++) { const a = tr[e], b = tr[(e + 1) % 3]; if (needs.has(a * K + b)) used++; else if (!own.has(b * K + a)) return null; }
  return used === needs.size && T.length * 3 === own.size ? T.flat() : null;
}

/* ---------- the transmission mounts ---------- */
/* one hull per belly thickness, kept: { solid, mesh, depth(a, l) } where depth = how far the belly surface sits above the
   belly face at a point (0 on the flat, more on the slopes, Infinity over an opening) */
const SHELL_CACHE = new Map();
function shellBase(thick) {
  const key = thick.toFixed(3); let b = SHELL_CACHE.get(key); if (b) return b;
  const { Solid, polysToMesh } = shK(), m = shTidy(polysToMesh(shellHull(thick).polys)), X = m.pos, I = m.idx, at = i => [X[3 * i], X[3 * i + 1], X[3 * i + 2]];
  const faces = []; for (let t = 0; t < I.length; t += 3) faces.push([at(I[t]), at(I[t + 1]), at(I[t + 2])]);
  const cell = 2, bins = new Map();
  faces.forEach(f => { const [p, q, r] = f, d = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); if (d < 1e-9) return; // faces that look at the belly side
    const lo = k => Math.floor(Math.min(p[k], q[k], r[k]) / cell), hi = k => Math.floor(Math.max(p[k], q[k], r[k]) / cell);
    for (let i = lo(0); i <= hi(0); i++) for (let j = lo(1); j <= hi(1); j++) { const k = i * 1000 + j; if (!bins.has(k)) bins.set(k, []); bins.get(k).push([p, q, r, d]); } });
  const depth = (a, l) => { let h = -Infinity;
    for (const [p, q, r, d] of bins.get(Math.floor(a / cell) * 1000 + Math.floor(l / cell)) || []) {
      const u = ((a - p[0]) * (r[1] - p[1]) - (l - p[1]) * (r[0] - p[0])) / d, v = ((q[0] - p[0]) * (l - p[1]) - (q[1] - p[1]) * (a - p[0])) / d;
      if (u >= -1e-7 && v >= -1e-7 && u + v <= 1 + 1e-7) h = Math.max(h, p[2] + u * (q[2] - p[2]) + v * (r[2] - p[2]));
    }
    return Math.max(0, SHELL.top - h); };
  const outline = shellOutline();
  b = { solid: Solid.fromFaces(faces), mesh: m, depth, outline, room: shellEnvelope().intersect(shAL(outline, -10, 40)), bores: shellBores().concat(shellShaft()), keep: shellKeep() };
  if (SHELL_CACHE.size > 5) SHELL_CACHE.delete(SHELL_CACHE.keys().next().value);
  SHELL_CACHE.set(key, b); return b;
}
/* the numbers the rest of the app reads while the shell is on: the same settings as a Block with the shell's fixed sizes */
const SHELL_FIXED = { presetBody: "shell", lenX: SHELL.railL, widY: SHELL_W, thkZ: SHELL.top, bSame: true, aStyle: "square", aTongue: false, aBoltOn: true, aBoltX: +(SHELL.railL / 2 - SHELL.frameL).toFixed(4), aBoltZ: +(SHELL.top - SHELL.frameH).toFixed(4),
  boltD: 2 * SHELL.frameR, aPockOn: false, aTopKickH: 0, aSideIn: 0, towOn: false, rhOn: false, matchOn: false, bellyMode: "flat", seatMode: "flat" };
const shellP = P => shellOn(P) ? Object.assign({}, P, SHELL_FIXED) : P;
const shThick = P => Math.max(SHELL_T_MIN, Math.min(SHELL_T_MAX, +P.shThk || DEFAULTS.shThk));
/* distance from the segment p-q to a rectangle, in plan */
function shRectGap(p, q, r) {
  const inR = c => c[0] > r[0] && c[0] < r[1] && c[1] > r[2] && c[1] < r[3]; if (inR(p) || inR(q)) return 0;
  const c = [[r[0], r[2]], [r[1], r[2]], [r[1], r[3]], [r[0], r[3]]], side = (a, b, z) => (b[0] - a[0]) * (z[1] - a[1]) - (b[1] - a[1]) * (z[0] - a[0]);
  let d = Infinity;
  for (let i = 0; i < 4; i++) { const u = c[i], v = c[(i + 1) % 4]; if (side(p, q, u) * side(p, q, v) < 0 && side(u, v, p) * side(u, v, q) < 0) return 0; d = Math.min(d, segSegDist(p, q, u, v)); }
  return d;
}
/* where every mount goes: the level all posts end on, and for each hole how deep its screw head sits. All heights are
   measured up from the belly face. holes = floorHoles(P) unless given */
function shellPlan(P, holes) {
  const S = SHELL, T = shThick(P), B = shellBase(T), f = P.frontEnd === "B" ? -1 : 1, top = Math.max(5, +P.shPostD || DEFAULTS.shPostD);
  const want = +P.shTrans || DEFAULTS.shTrans, H = holes || floorHoles(P), rows = H.map(h => {
    const a = f * h.y, l = f * h.x, e = [h.uy || 0, h.ux === undefined ? 1 : h.ux].map(v => f * v * h.hl), p = [a - e[0], l - e[1]], q = [a + e[0], l + e[1]];
    const R = h.csk ? h.csk.R : h.r, head = h.csk ? h.csk.depth : 0;
    let low = 0, high = Infinity;
    for (const c of h.hl > 1e-9 ? [p, [a, l], q] : [[a, l]]) for (const k of [1, 0.7]) for (let j = 0; j < 48; j++) { const t = Math.PI * j / 24, d = B.depth(c[0] + k * R * Math.cos(t), c[1] + k * R * Math.sin(t)); low = Math.max(low, d); high = Math.min(high, d); }
    return { h, i: h.i, a, l, p, q, R, low, uneven: low - high, off: !isFinite(low), need: low + (h.csk ? SHELL_SINK : 0) + head + SHELL_GRIP };
  });
  const good = rows.filter(r => !r.off), needAt = good.reduce((m, r) => !m || r.need > m.need ? r : m, null);
  const need = Math.max(T, needAt ? needAt.need : 0), level = Math.max(want, T);
  good.forEach(r => { const h = r.h.csk ? r.h.csk.depth : 0;
    r.grip = Math.max(Math.min(0.4, level), Math.min(level, level - r.low - (h ? SHELL_SINK : 0) - h)); });
  if (P.shSame !== false && good.length) { const g = Math.min(...good.map(r => r.grip)); good.forEach(r => { if (r.h.csk) r.grip = g; }); }
  good.forEach(r => { r.sink = level - r.grip; r.seat = r.sink - (r.h.csk ? r.h.csk.depth : 0); }); // sink = belly to the top of the head recess; seat = where the recess starts
  // what a post must stay clear of: [what, radius to keep, a0, a1, l0, l1]
  const zs = S.top - level, rise = (h, r) => zs > h - r ? (zs >= h ? r : Math.sqrt(r * r - (h - zs) * (h - zs))) : 0, hits = [];
  good.forEach(r => {
    const near = (box, rad) => shRectGap(r.p, r.q, box) < rad - 1e-6, both = (a0, a1, l0, w) => [1, -1].flatMap(x => [1, -1].map(y => [x > 0 ? a0 : -a1, x > 0 ? a1 : -a0, y * l0 - w, y * l0 + w]));
    const say = what => { if (!hits.some(q => q.r === r)) hits.push({ r, what }); };
    const wall = r.R + SHELL_WALL / 2;
    if ([[S.inL, S.headR, S.headA, 50], [S.inL, S.clearR, S.tongueA, 25], [S.inL, S.tapR, S.tongueA - S.inThread, S.tongueA]].some(([l0, w, a0, a1]) => both(a0, a1, l0, w).some(b => near(b, wall)))) say("an inner link bolt");
    if ([[S.outL, S.clearR, 30, 50], [S.outL, S.tapR, 15, 30]].some(([l0, w, a0, a1]) => both(a0, a1, l0, w).some(b => near(b, wall)))) say("an outer link bolt");
    if (both(29.9, 50, S.frameL, S.frameR).some(b => near(b, wall))) say("a frame bolt");
    if (near([-4.8, 5.8, -30, -17.8], wall)) say("the driveshaft clearance");
    if (Math.max(Math.abs(r.p[0]), Math.abs(r.q[0])) + top / 2 > S.railIn) say("a rail");
    [[S.inL, rise(S.inH, 4.4), S.notchA, S.railIn], [S.inL, rise(S.inH, 3.1), S.tongueA - 4.9, S.tongueA], [S.frameL, rise(S.frameH, 3.3), 30.4, S.railIn]].forEach(([l0, w, a0, a1], k) => { if (w > 0 && both(a0, a1, l0, w).some(b => near(b, top / 2))) say(k < 2 ? "a link mount" : "a frame mount"); });
  });
  return { thick: T, want, level, need, needAt, low: need <= T + 1e-9 ? T : Math.ceil(need * 10 - 1e-6) / 10, rows, good, hits, top, f, base: B };
}
const shStadium = (p, q, r, n) => { // round ended slot (or circle) outline, CCW
  const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < 1e-6) return circlePts(p[0], p[1], r, n);
  const g = Math.atan2(q[1] - p[1], q[0] - p[0]), o = [];
  for (const [c, s] of [[q, g - Math.PI / 2], [p, g + Math.PI / 2]]) for (let i = 0; i <= n / 2; i++) { const t = s + 2 * Math.PI * i / n; o.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]); }
  return o; };
function shHull2(pts) { // convex hull, CCW
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = l => { const h = []; for (const q of l) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], q) <= 1e-6) h.pop(); h.push(q); } h.pop(); return h; };
  return half(p).concat(half(p.slice().reverse()));
}
/* the link and frame mounts and the rails: the cut that levels the area between the holes leaves them alone */
function shellKeep() {
  const S = SHELL, r = shBoth(shBox(S.railIn, 60, -60, 60, -10, 40));
  for (const s of [1, -1]) r.push(...shBoth(shCylA(s * S.inL, S.inH, 4.4, S.notchA, S.railIn)), ...shBoth(shCylA(s * S.inL, S.inH, 3.1, S.tongueA - 4.9, S.tongueA)), ...shBoth(shCylA(s * S.frameL, S.frameH, 3.3, 30.4, S.railIn)));
  return r;
}
/* the hull with its mounts, still in frame H */
function shellSolid(D) {
  const { Solid } = shK(), S = SHELL, zs = S.top - D.level, hull = D.base.solid; let grown = null;
  if (!D.good.length) return hull;
  const posts = [], cuts = [];
  D.good.forEach(r => {
    const n = 32, hc = Math.min(D.level, r.sink + SHELL_WALL), zc = hc > D.level - 0.4 ? zs : S.top - hc;
    if (D.level > D.thick + 1e-6 || r.low > 1e-6) { posts.push(shAL(shStadium(r.p, r.q, D.top / 2, n), zs, 30)); if (r.h.csk) posts.push(shAL(shStadium(r.p, r.q, r.R + SHELL_WALL, n), zc, 30)); }
    // screw hole, head recess and the bore below it as one solid: [radius, height] from the transmission down to the belly
    const c = r.h.csk, hs = S.top - r.sink, ring = [[r.h.r, -6]].concat(!c ? [[r.h.r, 30]] : c.type === "cone" ? [[r.h.r, hs], [r.R, S.top - r.seat], [r.R, 30]] : [[r.h.r, hs], [r.R, hs], [r.R, 30]])
      .map(([q, h]) => shStadium(r.p, r.q, q, n).map(p => [p[0], p[1], h])), N = ring[0].length, faces = [ring[0].slice().reverse(), ring[ring.length - 1]];
    for (let k = 0; k + 1 < ring.length; k++) for (let i = 0; i < N; i++) { const o = (i + 1) % N; faces.push([ring[k][i], ring[k][o], ring[k + 1][o], ring[k + 1][i]]); }
    cuts.push(Solid.fromFaces(faces));
  });
  if (posts.length) grown = Solid.subtractAll(Solid.unionAll(posts).intersect(D.base.room), D.base.bores);
  const pad = shAL(shHull2(D.good.flatMap(r => shStadium(r.p, r.q, D.top / 2 + 0.4, 36))), -5, zs);
  return hull.recut(grown, Solid.unionAll([Solid.subtractAll(pad, D.base.keep)].concat(cuts)));
}
/* v0.69.0: a separate flat plate on top of the posts, under the transmission. Same holes, always free for the screw; its
   thickness lifts the motor and the driveshafts without printing the skid again. M = the built shell's model */
const SHELL_PLATE_MIN = 1, SHELL_PLATE_MAX = 10;
function shellPlate(P, M) {
  const D = M.shell, { Solid, polysToMesh } = shK(); if (!D || !D.good.length) return null;
  const T = Math.max(SHELL_PLATE_MIN, Math.min(SHELL_PLATE_MAX, +P.shPlateT || DEFAULTS.shPlateT)), z0 = D.level, issues = [];
  const H = D.good.map(({ h }) => { const e = [h.ux === undefined ? 1 : h.ux, h.uy || 0].map(v => v * h.hl); return { p: [h.x - e[0], h.y - e[1]], q: [h.x + e[0], h.y + e[1]], r: Math.max(h.r, SHELL.clearR) }; });
  const outline = shHull2(H.flatMap(h => shStadium(h.p, h.q, Math.max(D.top / 2, h.r + 1.5), 48)));
  const m = shTidy(polysToMesh(Solid.subtractAll(shAL(outline, 0, T), H.map(h => shAL(shStadium(h.p, h.q, h.r, 32), -1, T + 1))).polys));
  const put = (dx, dy, dz) => { const o = new Float32Array(m.idx.length * 3); m.idx.forEach((v, i) => o.set([m.pos[3 * v] + dx, m.pos[3 * v + 1] + dy, m.pos[3 * v + 2] + dz], 3 * i)); return o; };
  const xs = outline.map(p => p[0]), ys = outline.map(p => p[1]), lo = [Math.min(...xs), Math.min(...ys)], hi = [Math.max(...xs), Math.max(...ys)];
  // the plate reaches past the posts only between them: what stands higher than the posts there
  const S = SHELL, tall = [[S.inL, S.inH, 4.4, S.notchA, S.railIn, "a link mount"], [S.inL, S.inH, 3.1, S.tongueA - 4.9, S.tongueA, "a link mount"], [S.frameL, S.frameH, 3.3, 30.4, S.railIn, "a frame mount"], [0, 0, S.railL / 2, S.railIn, S.railOut, "a rail"]];
  for (const [l, h, r, a0, a1, what] of tall) {
    if (what !== "a rail" && S.top - h + r <= z0 + 1e-6) continue;
    const near = [1, -1].some(sx => [1, -1].some(sy => { const b = [sx * l - r, sx * l + r, sy > 0 ? a0 : -a1, sy > 0 ? a1 : -a0]; return outline.some((p, i) => shRectGap(p, outline[(i + 1) % outline.length], b) <= 0); }));
    if (near) { issues.push({ lvl: "warn", msg: `The transmission plate meets ${what}: raise the posts or move the pattern`, id: "shTrans", pr: 6 }); break; }
  }
  return { ok: true, truck: put(0, 0, z0), print: put(-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, 0), info: { T, z0, top: z0 + T, size: [hi[0] - lo[0], hi[1] - lo[1], T], outlinePlan: outline, holes: H, issues, normal: [0, 0, 1] } };
}
/* the shell in place of buildMesh(P): same shape of answer. M.shell holds the mounts' numbers */
function buildShell(P0) {
  const P = shellP(P0), S = SHELL, D = shellPlan(P), { polysToMesh } = shK();
  const m = D.good.length ? shTidy(polysToMesh(shellSolid(D).polys)) : D.base.mesh, f = D.f;
  const G = (a, l, h) => [f * l || 0, f * a || 0, S.top - h || 0];
  const n = m.pos.length / 3, verts = new Array(n); for (let i = 0; i < n; i++) verts[i] = G(m.pos[3 * i], m.pos[3 * i + 1], m.pos[3 * i + 2]);
  const idx = Array.from(m.idx), pos = new Float32Array(idx.length * 3); idx.forEach((v, i) => pos.set(verts[v], 3 * i));
  const EA = endParams(P, "A"), EB = endParams(P, "B"), xe = S.railL / 2, W = SHELL_W, r = P.boltD / 2;
  const rail = orient(shellRailSide().map(p => [p[0], S.top - p[1]]), 1), plan = [D.base.outline.map(p => [f * p[1], f * p[0]])].concat([[-W / 2, -S.railIn], [S.railIn, W / 2]].map(([a, b]) => [[-xe, a], [xe, a], [xe, b], [-xe, b]])).map(p => orient(p, 1));
  // what a matched slider's tab copies: the rail's side carried down to the belly and its sloped ends, so a slider set flush is flush with the belly
  // It stops short of the outer link mounts' bolts, whose heads (up to 3.2 round) sit on the outside of the frame rail
  const xs = S.outL - 3.7, sliderFace = orient([1, -1].flatMap(k => [[k * S.flatL, 0], [k * xs, S.top - shSlopeL(xs)], [k * xs, S.top - 1], [k * (xs - 1), S.top]]).sort((a, b) => Math.atan2(a[1] - 7, a[0]) - Math.atan2(b[1] - 7, b[0])), 1);
  D.rows.forEach(q => { if (q.h && !q.off) q.h.base = q.seat; }); // how far up the head recess starts (headSeatAt)
  const bolts = [["A", 1], ["B", -1]].map(([end, s]) => ({ end, x: s * S.frameL, z: S.top - S.frameH, r }));
  const flat = { active: false, theta: 0, m: 0, fn: () => S.top, xo: 0, zo: S.top, frame: false };
  const M = { L: S.railL, W, T: S.top, xe, xmin: -xe, xmax: xe, zmax: S.top, EA, EB, chA: { pts: [] }, chB: { pts: [] }, Aouter: rail, sliderFace, boltEngage: S.railOut - 30.4, linkGaps: [2 * S.inL, 2 * S.outL], Apolys: [rail], plan, planM: plan, pockets: [], bolts, tower: null, tHoles: [], fHoles: D.rows.map(q => q.h),
    bounds: [], levels: [], bands: null, seat: flat, belly: { active: false, fn: () => 0, theta: 0 }, ref: [0, 0], frame: null, selfX: false, railHoles: [], railErrors: [], blind: [], faceAt: () => W / 2, tapered: false, match: null, matchErrors: [], warns: [], bellyAt: () => 0, shell: D };
  return { M, pos, verts, idx };
}
/* the shell's own link mounts, for the readouts, the bolt lengths and the link export. y = middle of the gap a rod end sits
   in, gap = its width, z above the belly. L = the screw: the inner one runs from its head pocket in the shell's wall into the
   middle block (blind, so no longer than L), the outer one from outside the frame rail into the arm */
function shellLinks(P) {
  const S = SHELL, e = +P.engage || 6, up = S.headA - S.tongueA, dn = +P.railThk + S.railOut - S.armOut;
  const fit = (max, L) => { let r = null; for (const s of M3_STOCK) if (max ? s <= L + 1e-9 : r === null && s >= L - 0.5) r = s; return r; };
  const a = up + Math.min(e, S.inThread), b = dn + Math.min(e, S.armOut - S.lugIn);
  return [{ id: "inner", x: S.inL, y: (S.tongueA + S.notchA) / 2, gap: S.notchA - S.tongueA, z: S.top - S.inH, L: a, stock: fit(true, up + S.inThread) },
    { id: "outer", x: S.outL, y: (S.armOut + S.railIn) / 2, gap: S.railIn - S.armOut, z: S.top - S.outH, L: b, stock: fit(false, b) }];
}
/* measure() for the shell: the same answers, from the mounts' plan instead of the Block's profile */
function measureShell(P, M, st) {
  const D = M.shell, f2 = v => (+v).toFixed(2), f1 = v => String(+(+v).toFixed(2)), lw = Math.max(0.2, P.lineW), minLand = 2 * lw, T = r => "T" + (r.i + 1);
  const out = { minBoltWall: Infinity, minBoltWho: null, minLand: Infinity, minLandWho: null, minThick: D.thick, minThickX: 0, joins: [], issues: [], minGrip: D.good.length ? Math.min(...D.good.map(r => r.grip)) : null };
  const issue = (lvl, msg, id, pr) => out.issues.push({ lvl, msg, id, pr: pr || 5 });
  M.bolts.forEach(b => { const w = yHoleWall({ x: b.x, z: b.z, r: b.r }, M.Aouter, []); if (w < out.minBoltWall) { out.minBoltWall = w; out.minBoltWho = { who: "End " + b.end + " frame bolt", id: "skidBody" }; } });
  const edges = M.shell.base.outline.map((p, i, a) => [p, a[(i + 1) % a.length]]);
  const lands = (D, o) => D.good.forEach((r, i) => {
    let d = Infinity; edges.forEach(([a, b]) => { d = Math.min(d, segSegDist(r.p, r.q, a, b) - r.R); });
    if (d < o.minLand) { o.minLand = d; o.minLandWho = T(r); }
    D.good.slice(i + 1).forEach(g => { const cc = segSegDist(r.p, r.q, g.p, g.q); let w = cc - r.R - g.R;
      const cb = q => q.h.csk && q.h.csk.type === "cb"; // two flat-bottom recesses at one depth that overlap make one pocket, as on the Block
      if (w < 0 && cb(r) && cb(g) && Math.abs(r.sink - g.sink) < 1e-6 && cc - r.h.r - g.h.r >= minLand) { o.joins.push(T(r) + "\u2013" + T(g)); w = cc - r.h.r - g.h.r; }
      if (w < o.minLand) { o.minLand = w; o.minLandWho = T(r) + "\u2013" + T(g); } });
  });
  lands(D, out);
  D.rows.filter(r => r.off).forEach(r => issue("bad", `Transmission hole ${T(r)} is off the shell or over an opening in it, so it gets no post. Move the pattern.`, "patY", 1));
  D.hits.forEach(h => issue("bad", `The post for transmission hole ${T(h.r)} runs into ${h.what}. Move or turn the pattern.`, "patX", 2));
  if (D.needAt && D.level < D.need - 1e-6) issue("bad", `Hole ${T(D.needAt)} needs a post height of ${f1(D.low)} or more: the skid slopes away there and the screw head has to stay inside it. It is ${f1(D.level)} now.`, "shTrans", 1);
  if (D.good.length && D.want < D.thick - 1e-6) issue("warn", `The transmission can't sit lower than the belly is thick: it is at ${f1(D.thick)}, not ${f1(D.want)}.`, "shTrans", 6);
  D.good.filter(r => !r.h.csk && r.uneven > 0.3).forEach(r => issue("warn", `Hole ${T(r)} comes out on the sloped side with no recess, so the screw head sits crooked. Pick a recess.`, "patCsk", 6));
  const base = D.level + (M.lift || 0); // v0.69.0: the plate on the posts
  if (D.good.length && base < SHELL.top - (SHELL.inH - 4.4) - 1e-6) { const z = SHELL.top - (SHELL.inH - 4.4); issue("warn", `The inner link mounts stand ${f1(z)} above the belly, higher than the transmission's base at ${f1(base)}. Check that the case clears them.`, "shTrans", 7); }
  if (D.good.length && out.minLand < minLand) issue("bad", `Hole land ${f2(Math.max(0, out.minLand))} mm at ${out.minLandWho}: below two line widths (${minLand.toFixed(1)}).`, "patX", 1);
  if (out.joins.length) issue("warn", `${out.joins.join(", ")}: the counterbores join into one pocket. The heads still slide; there is less skid under them.`, "patSlot", 7);
  if (st && st.parts > 1) issue("bad", `${st.parts - 1} loose piece(s): something is cut off from the skid.`, "patX", 5);
  if (D.good.length && P.patCsk === "cbore") {
    if (P.cbDia < 6) issue("warn", `Counterbore \u00d8${f1(P.cbDia)} may not clear an M3 socket-cap head (\u00d85.5): use 6.0 or more.`, "cbDia", 6);
    else if (P.cbDepth < 3) issue("warn", `Counterbore ${f1(P.cbDepth)} deep: an M3 socket-cap head (3.0 tall) will stand proud of the belly.`, "cbDepth", 6);
  }
  const narrow = D.good.filter(r => r.h.hl > 1e-9 && 2 * r.h.r < 3.1 - 1e-9);
  if (narrow.length) issue("warn", `Slots are only \u00d8${f1(2 * Math.min(...narrow.map(r => r.h.r)))} wide: an M3 screw can't slide in them. Use Hole size: Clearance \u00d83.3.`, "patHole", 6);
  out.slotMax = lim => { // longest slot travel that still builds at this position and height
    lim = lim || 12; let last = null;
    for (let t = 0; t <= lim + 1e-9; t += 0.25) {
      const E = shellPlan(P, M.fHoles.map(h => h.own ? h : Object.assign({}, h, { hl: t / 2 }))), o = { minLand: Infinity, joins: [] }; lands(E, o);
      const off = E.rows.find(r => r.off), why = off ? `${T(off)} leaves the skid` : E.hits.length ? `${T(E.hits[0].r)} meets ${E.hits[0].what}` : E.level < E.need - 1e-6 ? `${T(E.needAt)} needs ${f1(E.low)} of height` : o.minLand < minLand ? `land at ${o.minLandWho}` : null;
      if (why) return { max: last, limit: why }; last = t;
    }
    return { max: last, limit: "slider limit" };
  };
  return out;
}
/*SHELL-END*/
