/* ============================================================================
   ADAPTOR PLATE (v0.3.9, Skid_Adaptor_Plate_Spec.md) -- pure, no DOM.
   A printed plate between the skid's standard 4-hole tab and a 2-bolt inline
   transmission. Its 4 outer holes are the skid's own std4 holes (read from the
   pattern data, never typed again); its 2 centre slots carry the transmission
   and are countersunk along their whole length on the BOTTOM (skid) face, so
   M3 flat heads sit flush and can slide. All screws go in from the bottom.

   Plate frame: origin = pattern centre, x across, +y toward the narrow hole
   pair (the tongue end), z up from the bottom (skid) face. For std4 this is the
   pattern frame itself (dx, dy). The plate is placed on the skid through the
   same mirror-then-rotate transform the skid core uses for the pattern.

   buildAdaptorPlate(A, ctx) -> { ok, reason, local, truck, print, info }
     A   : the ad* settings (AD_DEFAULTS keys)
     ctx : { pat, P, M, skidThk: [thickness of the skid at each hole], headSeat: [counterbore depth at each hole, v0.30.0; optional] }
   Uses THREE.ShapeUtils.triangulateShape for the two flat caps (the app and
   the tests both load Three.js r128).
   ========================================================================== */
const AD_DEFAULTS = { adPlate: false, adThk: 3.0, adSlotCC: 27.8, adSlotOff: 8.2, adTravel: 6.0, adSlotW: 3.3, adCskD: 6.4, adCskAng: 90,
  adHole: "tap", adPilotD: 2.7, adLobeR: 3.25, adNeckW: 15.7, adMinWall: 1.6, adEngage: 6.0, adOrient: "csk" };
const AD_IDS = Object.keys(AD_DEFAULTS);
const AD_RANGE = { adThk: [2.5, 6], adSlotCC: [15, 40], adSlotOff: [-15, 15], adTravel: [0, 12], adSlotW: [3.1, 3.6], adCskD: [5.8, 7],
  adPilotD: [2.2, 3.2], adLobeR: [2.75, 4], adNeckW: [12, 22], adMinWall: [1.2, 3], adEngage: [2, 15] };
const AD_CSK_ANGLES = [82, 90, 100];
const AD_INSERT_D = 4.1, AD_CHAMFER = 0.4, AD_FILLET = 1.0, AD_SEG = 48, AD_TONGUE_MIN = 10.0; // owner decision 2026-11-09: tongue 10 mm (sample 7.7)
const AD_STOCK = [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 30, 35, 40];

/* clamp / clean a settings object (missing keys take their defaults) */
function adNormalize(A) {
  const o = Object.assign({}, AD_DEFAULTS);
  for (const k of AD_IDS) if (A && A[k] !== undefined && A[k] !== null && A[k] !== "") o[k] = A[k];
  o.adPlate = o.adPlate === true || o.adPlate === "true";
  for (const k of Object.keys(AD_RANGE)) { let v = parseFloat(o[k]); if (!isFinite(v)) v = AD_DEFAULTS[k]; o[k] = Math.min(AD_RANGE[k][1], Math.max(AD_RANGE[k][0], v)); }
  o.adCskAng = AD_CSK_ANGLES.includes(+o.adCskAng) ? +o.adCskAng : 90;
  o.adHole = o.adHole === "insert" ? "insert" : "tap";
  o.adOrient = o.adOrient === "flat" ? "flat" : "csk";
  return o;
}
const adCskDepth = A => (A.adCskD - A.adSlotW) / (2 * Math.tan(A.adCskAng * Math.PI / 360));

/* ---------- small 2-D helpers ---------- */
function adSegDist(ax, ay, bx, by, px, py) { return adSD(ax, ay, bx, by, px, py); }
function adSegSeg(a, b, c, d) { // distance between segments ab and cd (no crossing case needed: they never cross here)
  return Math.min(adSegDist(a[0], a[1], b[0], b[1], c[0], c[1]), adSegDist(a[0], a[1], b[0], b[1], d[0], d[1]), adSegDist(c[0], c[1], d[0], d[1], a[0], a[1]), adSegDist(c[0], c[1], d[0], d[1], b[0], b[1]));
}
function adArea(R) { let s = 0; for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length]; s += p[0] * q[1] - q[0] * p[1]; } return s / 2; }
function adPolyDist(R, x, y) { let d = Infinity; for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length]; d = Math.min(d, adSegDist(p[0], p[1], q[0], q[1], x, y)); } return d; }
function adPolySegDist(R, a, b) { let d = Infinity; for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length]; d = Math.min(d, adSegSeg(p, q, a, b)); } return d; }

/* ---------- the plate's own frame from the pattern data ---------- */
function adPatternFrame(pat) {
  if (!pat || !pat.holes || pat.holes.length !== 4) return null;
  const H = pat.holes.map(h => [h.dx, h.dy]);
  const byY = H.slice().sort((p, q) => p[1] - q[1] || p[0] - q[0]);
  const lo = byY.slice(0, 2), hi = byY.slice(2);
  const span = r => Math.abs(r[0][0] - r[1][0]);
  const sY = span(hi) <= span(lo) ? 1 : -1; // +y toward the narrow pair
  const holes = H.map(p => [p[0], sY * p[1]]);
  const narrow = (sY > 0 ? hi : lo).map(p => [p[0], sY * p[1]]), wide = (sY > 0 ? lo : hi).map(p => [p[0], sY * p[1]]);
  return { sY, holes, narrow, wide, narrowY: (narrow[0][1] + narrow[1][1]) / 2, wideY: (wide[0][1] + wide[1][1]) / 2 };
}
/* plate frame -> skid plan (the core's patternOffsets: mirror, then rotate, then the origin) */
function adToPlanFn(P, sY) {
  const a = (+P.patRot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), mF = P.patMirF ? -1 : 1, mL = P.patMirL ? -1 : 1;
  return (x, y) => { const dx = mF * x, dy = mL * sY * y; return [+P.patX + dx * c - dy * s, +P.patY + dx * s + dy * c]; };
}

/* ---------- layout: hole, slot and wall numbers (no mesh) ---------- */
function adLayout(A, fr) {
  const T = A.adThk, cskDepth = adCskDepth(A), rb = A.adHole === "insert" ? AD_INSERT_D / 2 : A.adPilotD / 2;
  const cskR = A.adCskD / 2, slotR = A.adSlotW / 2, wall = A.adMinWall;
  const yc = [A.adSlotOff + A.adSlotCC / 2, A.adSlotOff - A.adSlotCC / 2]; // [tongue, body]
  const seg = t => yc.map(y => [[0, y - t / 2], [0, y + t / 2]]);
  const gaps = t => { // smallest wall between countersink edges and bore edges / the other countersink
    const S = seg(t); let g = Infinity, who = "";
    S.forEach((s, j) => fr.holes.forEach((h, i) => { const d = adSegDist(s[0][0], s[0][1], s[1][0], s[1][1], h[0], h[1]) - cskR - rb; if (d < g) { g = d; who = `slot ${j + 1} – hole ${i + 1}`; } }));
    const d = adSegSeg(S[0][0], S[0][1], S[1][0], S[1][1]) - 2 * cskR; if (d < g) { g = d; who = "slot 1 – slot 2"; }
    return { g, who };
  };
  let travel = A.adTravel, clamped = false;
  if (gaps(travel).g < wall - 1e-9 && gaps(0).g >= wall - 1e-9) { // the largest travel that keeps the wall (bisection: deterministic)
    let lo = 0, hi = travel; for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (gaps(m).g >= wall) lo = m; else hi = m; }
    travel = Math.floor(lo * 1000) / 1000; clamped = true;
  }
  const G = gaps(travel);
  const tongueW = Math.max(A.adCskD + 2 * wall, AD_TONGUE_MIN);
  return { T, cskDepth, rb, cskR, slotR, wall, yc, travel, clamped, gap: G.g, gapWho: G.who, slots: seg(travel), tongueW };
}

/* ---------- outline: hard union of the shapes, then a true closing of radius AD_FILLET (inside corners filleted) ----------
   f = min of exact signed distances (exact outside the union). The closing is traced as the set of points at least
   AD_FILLET from the outside of the union grown by AD_FILLET: the grown boundary is traced first, then the distance
   to it is evaluated in a band round the union's edge. Marching squares on a 0.08 mm grid, then Douglas-Peucker. */
const adLen = (x, y) => Math.sqrt(x * x + y * y);
function adSD(ax, ay, bx, by, px, py) { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy; let t = L > 0 ? ((px - ax) * dx + (py - ay) * dy) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = ax + t * dx - px, ey = ay + t * dy - py; return Math.sqrt(ex * ex + ey * ey); }
function adMarch(V, nx, ny, gx0, gy0, h) { // largest closed loop of V < 0, CCW
  const at = (i, j) => V[j * nx + i];
  const pts = new Map();
  const edgePt = (i, j, horiz) => {
    const key = (horiz ? "h" : "v") + i + "," + j; if (pts.has(key)) return key;
    const a = at(i, j), b = horiz ? at(i + 1, j) : at(i, j + 1), t = a / (a - b);
    pts.set(key, horiz ? [gx0 + (i + t) * h, gy0 + j * h] : [gx0 + i * h, gy0 + (j + t) * h]); return key;
  };
  const adj = new Map(), link = (p, q) => { (adj.get(p) || adj.set(p, []).get(p)).push(q); (adj.get(q) || adj.set(q, []).get(q)).push(p); };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = at(i, j) < 0, b = at(i + 1, j) < 0, c = at(i + 1, j + 1) < 0, d = at(i, j + 1) < 0; // corners a(0,0) b(1,0) c(1,1) d(0,1)
    const code = (a ? 1 : 0) | (b ? 2 : 0) | (c ? 4 : 0) | (d ? 8 : 0);
    if (code === 0 || code === 15) continue;
    const eB = () => edgePt(i, j, true), eT = () => edgePt(i, j + 1, true), eL = () => edgePt(i, j, false), eR = () => edgePt(i + 1, j, false);
    switch (code) {
      case 1: case 14: link(eL(), eB()); break;
      case 2: case 13: link(eB(), eR()); break;
      case 3: case 12: link(eL(), eR()); break;
      case 4: case 11: link(eR(), eT()); break;
      case 6: case 9: link(eB(), eT()); break;
      case 7: case 8: link(eL(), eT()); break;
      case 5: case 10: { const mid = (at(i, j) + at(i + 1, j) + at(i + 1, j + 1) + at(i, j + 1)) / 4 < 0; // saddle: the cell centre decides
        if ((code === 5) === mid) { link(eL(), eT()); link(eB(), eR()); } else { link(eL(), eB()); link(eR(), eT()); } break; }
    }
  }
  const seen = new Set(), loops = [];
  for (const k0 of [...adj.keys()].sort()) {
    if (seen.has(k0)) continue;
    const loop = []; let prev = null, cur = k0;
    while (cur && !seen.has(cur)) { seen.add(cur); loop.push(pts.get(cur)); const nb = adj.get(cur); const nxt = nb[0] !== prev ? nb[0] : nb[1]; prev = cur; cur = nxt; }
    if (loop.length > 2) loops.push(loop);
  }
  loops.sort((p, q) => Math.abs(adArea(q)) - Math.abs(adArea(p)));
  const O = loops[0] || []; if (adArea(O) < 0) O.reverse();
  return { ring: O, extra: Math.max(0, loops.length - 1) };
}
function adOutline(A, fr, L) {
  const R = A.adLobeR, prims = [], rf = AD_FILLET;
  const circ = (cx, cy, r) => (x, y) => adLen(x - cx, y - cy) - r;
  const caps = (a, b, r) => (x, y) => adSD(a[0], a[1], b[0], b[1], x, y) - r;
  const box = (x0, x1, y0, y1) => { const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hx = (x1 - x0) / 2, hy = (y1 - y0) / 2;
    return (x, y) => { const qx = Math.abs(x - cx) - hx, qy = Math.abs(y - cy) - hy; return adLen(qx > 0 ? qx : 0, qy > 0 ? qy : 0) + Math.min(Math.max(qx, qy), 0); }; };
  const ny = fr.narrowY, wy = fr.wideY, nxs = fr.narrow.map(p => p[0]), wxs = fr.wide.map(p => p[0]);
  const yBot = Math.min(wy, ny) - R, yTopRow = Math.max(wy, ny);
  fr.holes.forEach(h => prims.push(circ(h[0], h[1], R)));                                      // hole lobes
  prims.push(box(Math.min(...wxs), Math.max(...wxs), wy - R, wy));                             // flat edge between the wide lobes
  prims.push(box(Math.min(...nxs), Math.max(...nxs), ny, ny + R));                             // and between the narrow lobes
  prims.push(box(-A.adNeckW / 2, A.adNeckW / 2, yBot, yTopRow));                               // neck
  const yTongue = Math.max(...L.slots.map(s => s[1][1]));
  if (yTongue > ny) prims.push(caps([0, ny], [0, yTongue], L.tongueW / 2));                    // tongue with a full-round end
  const yLow = Math.min(...L.slots.map(s => s[0][1]));
  if (yLow < yBot + R) prims.push(caps([0, yBot + R], [0, Math.min(yLow, yBot + R)], L.tongueW / 2)); // a body slot past the wide row gets one too
  L.slots.forEach(s => prims.push(caps(s[0], s[1], L.cskR + L.wall)));                         // keep the wall round each countersink
  fr.holes.forEach(h => prims.push(circ(h[0], h[1], L.rb + L.wall)));                          // and round each bore
  const f = (x, y) => { let d = Infinity; for (let i = 0; i < prims.length; i++) { const v = prims[i](x, y); if (v < d) d = v; } return d; };
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const grow = (x, y, r) => { x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); };
  fr.holes.forEach(h => grow(h[0], h[1], Math.max(R, L.rb + L.wall))); grow(-A.adNeckW / 2, yBot, 0); grow(A.adNeckW / 2, yTopRow, 0);
  L.slots.forEach(s => { grow(s[0][0], s[0][1], Math.max(L.tongueW / 2, L.cskR + L.wall)); grow(s[1][0], s[1][1], Math.max(L.tongueW / 2, L.cskR + L.wall)); });
  const h = 0.08, pad = rf + 1.2, gx0 = Math.floor((x0 - pad) / h) * h, gy0 = Math.floor((y0 - pad) / h) * h;
  const nx = Math.ceil((x1 + pad - gx0) / h) + 1, nyN = Math.ceil((y1 + pad - gy0) / h) + 1, N = nx * nyN;
  // f is 1-Lipschitz, so a coarse pass (every 8th node) settles the far-inside / far-outside blocks without exact values
  const F = new Float64Array(N), K = 8, far = rf + 4 * h + K * h * 1.5;
  for (let jb = 0; jb < nyN; jb += K) for (let ib = 0; ib < nx; ib += K) {
    const i1 = Math.min(nx - 1, ib + K), j1 = Math.min(nyN - 1, jb + K);
    const c = f(gx0 + (ib + i1) / 2 * h, gy0 + (jb + j1) / 2 * h);
    const fill = c > far ? c - K * h : c < -far ? c + K * h : null;
    for (let j = jb; j <= j1; j++) for (let i = ib; i <= i1; i++) { const k = j * nx + i; if (fill !== null) { if (F[k] === 0) F[k] = fill; } else F[k] = f(gx0 + i * h, gy0 + j * h); }
  }
  // 1. the union grown by rf (exact: f is exact outside the union)
  const G = new Float64Array(N); for (let k = 0; k < N; k++) { const v = F[k] - rf; G[k] = v === 0 ? 1e-12 : v; }
  const grown = adSimplify(adMarch(G, nx, nyN, gx0, gy0, h).ring, 0.002);
  // 2. bucket its edges, then the distance to it in a band round the union's edge
  const cell = 1.0, band = AD_CHAMFER + 3 * h, reach = rf + band, bx0 = gx0, by0 = gy0, bnx = Math.ceil(nx * h / cell) + 1, bny = Math.ceil(nyN * h / cell) + 1;
  const buckets = new Array(bnx * bny);
  for (let s = 0; s < grown.length; s++) {
    const p = grown[s], q = grown[(s + 1) % grown.length];
    const i0 = Math.max(0, Math.floor((Math.min(p[0], q[0]) - reach - bx0) / cell)), i1 = Math.min(bnx - 1, Math.floor((Math.max(p[0], q[0]) + reach - bx0) / cell));
    const j0 = Math.max(0, Math.floor((Math.min(p[1], q[1]) - reach - by0) / cell)), j1 = Math.min(bny - 1, Math.floor((Math.max(p[1], q[1]) + reach - by0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * bnx + i; (buckets[k] || (buckets[k] = [])).push(s); }
  }
  const C = new Float64Array(N);
  for (let j = 0; j < nyN; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, fv = F[k];
    if (fv <= -band) { C[k] = -band; continue; }
    if (fv > rf + band) { C[k] = 1; continue; }
    const x = gx0 + i * h, y = gy0 + j * h, list = buckets[Math.floor((y - by0) / cell) * bnx + Math.floor((x - bx0) / cell)] || [];
    let g = reach; for (const s of list) { const p = grown[s], q = grown[(s + 1) % grown.length], d = adSD(p[0], p[1], q[0], q[1], x, y); if (d < g) g = d; }
    let v = fv > rf ? rf + g : rf - g; if (v === 0) v = 1e-12; C[k] = v;
  }
  const out = adMarch(C, nx, nyN, gx0, gy0, h);
  // the top chamfer's ring: AD_CHAMFER inside the outline, traced from the same distances (it can't fold over itself)
  const Ci = new Float64Array(N); for (let k = 0; k < N; k++) { const v = C[k] + AD_CHAMFER; Ci[k] = v === 0 ? 1e-12 : v; }
  const inner = adMarch(Ci, nx, nyN, gx0, gy0, h);
  return { ring: adSimplify(out.ring, 0.004), inner: adSimplify(inner.ring, 0.004), extraLoops: out.extra };
}
function adSimplify(R, tol) { // Douglas-Peucker on a closed ring, split at the two points furthest apart (deterministic)
  if (R.length < 8) return R;
  let a = 0, b = 0, best = -1;
  for (let i = 0; i < R.length; i++) { const d = Math.hypot(R[i][0] - R[0][0], R[i][1] - R[0][1]); if (d > best) { best = d; b = i; } }
  best = -1; for (let i = 0; i < R.length; i++) { const d = Math.hypot(R[i][0] - R[b][0], R[i][1] - R[b][1]); if (d > best) { best = d; a = i; } }
  if (a > b) { const t = a; a = b; b = t; }
  const keep = new Uint8Array(R.length); keep[a] = keep[b] = 1;
  const dp = (i, j, wrap) => { // points strictly between i and j (indices mod n when wrap)
    const n = R.length, idx = k => (k % n + n) % n, stack = [[i, j]];
    while (stack.length) {
      const [s, e] = stack.pop(); let md = -1, mk = -1;
      const S = R[idx(s)], E = R[idx(e)];
      for (let k = s + 1; k < e; k++) { const p = R[idx(k)], d = adSegDist(S[0], S[1], E[0], E[1], p[0], p[1]); if (d > md) { md = d; mk = k; } }
      if (md > tol) { keep[idx(mk)] = 1; stack.push([s, mk], [mk, e]); }
    }
    void wrap;
  };
  dp(a, b); dp(b, a + R.length);
  return R.filter((_, i) => keep[i]);
}
/* inset a CCW ring by c (mitred, limited) -- same vertex count, for the top chamfer */
function adInset(R, c) {
  const n = R.length;
  return R.map((p, i) => {
    const q0 = R[(i - 1 + n) % n], q1 = R[(i + 1) % n];
    let e0 = [p[0] - q0[0], p[1] - q0[1]], e1 = [q1[0] - p[0], q1[1] - p[1]];
    const l0 = Math.hypot(...e0) || 1, l1 = Math.hypot(...e1) || 1; e0 = [e0[0] / l0, e0[1] / l0]; e1 = [e1[0] / l1, e1[1] / l1];
    const n0 = [-e0[1], e0[0]], n1 = [-e1[1], e1[0]]; // inward normals of a CCW ring
    let m = [n0[0] + n1[0], n0[1] + n1[1]]; const lm = Math.hypot(...m) || 1; m = [m[0] / lm, m[1] / lm];
    const k = Math.min(2, 1 / Math.max(0.5, m[0] * n1[0] + m[1] * n1[1]));
    return [p[0] + m[0] * c * k, p[1] + m[1] * c * k];
  });
}

/* ---------- rings ---------- */
function adCircle(cx, cy, r) { const out = []; for (let k = 0; k < AD_SEG; k++) { const t = (k + 0.5) * 2 * Math.PI / AD_SEG; out.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); } return out; }
function adStadium(seg, r) { // CCW; same parametrisation for any r, so the through and countersink rings loft vertex to vertex
  const [a, b] = seg, t = Math.abs(b[1] - a[1]);
  if (t < 1e-6) { const out = []; for (let k = 0; k < AD_SEG; k++) { const u = k * 2 * Math.PI / AD_SEG; out.push([a[0] + r * Math.cos(u), (a[1] + b[1]) / 2 + r * Math.sin(u)]); } return out; }
  const top = a[1] > b[1] ? a : b, bot = a[1] > b[1] ? b : a, n = AD_SEG / 2, out = [];
  for (let k = 0; k <= n; k++) { const u = Math.PI * k / n; out.push([top[0] + r * Math.cos(u), top[1] + r * Math.sin(u)]); }
  for (let k = 0; k <= n; k++) { const u = Math.PI + Math.PI * k / n; out.push([bot[0] + r * Math.cos(u), bot[1] + r * Math.sin(u)]); }
  return out;
}

/* ---------- mesh ---------- */
function adMesh(O, O1, holes, slots, L) {
  const T = L.T, c = AD_CHAMFER, tris = [];
  const P3 = (p, z) => [p[0], p[1], z];
  const wall = (lo, zl, hi, zh, outward) => {
    const n = lo.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a0 = P3(lo[i], zl), a1 = P3(lo[j], zl), b0 = P3(hi[i], zh), b1 = P3(hi[j], zh);
      if (outward) { tris.push([a0, a1, b1], [a0, b1, b0]); } else { tris.push([a0, b1, a1], [a0, b0, b1]); }
    }
  };
  const cap = (outer, inner, z, up) => {
    if (typeof THREE === "undefined" || !THREE.ShapeUtils) throw new Error("Three.js is needed to triangulate the adaptor plate");
    const V = v => new THREE.Vector2(v[0], v[1]);
    const all = outer.concat(...inner);
    const faces = THREE.ShapeUtils.triangulateShape(outer.map(V), inner.map(r => r.map(V)));
    const used = new Uint8Array(all.length);
    faces.forEach(f => {
      const p = all[f[0]], q = all[f[1]], r = all[f[2]]; f.forEach(k => { used[k] = 1; });
      const s = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      if ((s > 0) === up) tris.push([P3(p, z), P3(q, z), P3(r, z)]); else tris.push([P3(p, z), P3(r, z), P3(q, z)]);
    });
    let missed = 0; for (let k = 0; k < all.length; k++) if (!used[k]) missed++;
    return missed;
  };
  const zip = (A, za, B, zb) => { // outward wall between two CCW rings of any counts, matched by arc length
    const frac = R => { const f = [0]; let t = 0; for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length]; t += Math.sqrt((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2); f.push(t); } return f.map(v => v / t); };
    let s0 = 0, bd = Infinity; B.forEach((p, k) => { const d = (p[0] - A[0][0]) ** 2 + (p[1] - A[0][1]) ** 2; if (d < bd) { bd = d; s0 = k; } });
    const Bs = B.slice(s0).concat(B.slice(0, s0)), fa = frac(A), fb = frac(Bs), n = A.length, m = Bs.length;
    let i = 0, j = 0;
    while (i < n || j < m) {
      const a0 = P3(A[i % n], za), b0 = P3(Bs[j % m], zb);
      if (j >= m || (i < n && fa[i + 1] <= fb[j + 1])) { tris.push([a0, P3(A[(i + 1) % n], za), b0]); i++; }
      else { tris.push([a0, P3(Bs[(j + 1) % m], zb), b0]); j++; }
    }
  };
  let missed = 0;
  missed += cap(O, holes.map(h => h.chamf).concat(slots.map(s => s.csk)), 0, false);
  missed += cap(O1, holes.map(h => h.bore).concat(slots.map(s => s.thru)), T, true);
  wall(O, 0, O, T - c, true); zip(O, T - c, O1, T);
  holes.forEach(h => { wall(h.chamf, 0, h.bore, AD_CHAMFER, false); wall(h.bore, AD_CHAMFER, h.bore, T, false); });
  slots.forEach(s => { wall(s.csk, 0, s.thru, L.cskDepth, false); wall(s.thru, L.cskDepth, s.thru, T, false); });
  return { tris, missed };
}
function adPack(tris, map, flip) {
  const pos = new Float32Array(tris.length * 9);
  tris.forEach((t, i) => { const o = flip ? [t[0], t[2], t[1]] : t; for (let k = 0; k < 3; k++) { const q = map ? map(o[k]) : o[k]; pos[i * 9 + k * 3] = q[0]; pos[i * 9 + k * 3 + 1] = q[1]; pos[i * 9 + k * 3 + 2] = q[2]; } });
  return pos;
}
function adVolume(pos) { let v = 0; for (let i = 0; i < pos.length; i += 9) { const a = [pos[i], pos[i + 1], pos[i + 2]], b = [pos[i + 3], pos[i + 4], pos[i + 5]], c = [pos[i + 6], pos[i + 7], pos[i + 8]];
  v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; } return v; }
function adOpenEdges(pos) { // directed edges without exactly one reverse partner
  const key = (i) => Math.round(pos[i] * 1e5) + "," + Math.round(pos[i + 1] * 1e5) + "," + Math.round(pos[i + 2] * 1e5);
  const m = new Map();
  for (let t = 0; t < pos.length; t += 9) for (let k = 0; k < 3; k++) { const a = key(t + k * 3), b = key(t + ((k + 1) % 3) * 3); if (a === b) continue; const e = a + ">" + b; m.set(e, (m.get(e) || 0) + 1); }
  let bad = 0; for (const [e, n] of m) { const [a, b] = e.split(">"); if (n !== 1 || (m.get(b + ">" + a) || 0) !== 1) bad++; }
  return bad;
}

/* ---------- screws (from the bottom: flat heads, or button / socket heads when the skid is counterbored) ---------- */
/* v0.30.0: headSeat[i] = depth of a flat-bottom counterbore under skid hole i (0 for a cone or no recess). A cap screw's length is
   measured under its head, so the skid it passes through is the thickness above the counterbore floor. */
function adScrews(A, L, skidThk, headSeat, headCap) { // headCap: a cap head sits there (left out: wherever headSeat is above 0; the shell's cones start above the belly too)
  const largest = lim => { let s = null; for (const v of AD_STOCK) if (v <= lim + 1e-9) s = v; return s; };
  const seat = skidThk.map((t, i) => (headSeat && headSeat[i]) || 0), eff = skidThk.map((t, i) => t - seat[i]);
  const tMin = Math.min(...eff), tMax = Math.max(...eff);
  const sLim = tMin + L.T - 0.3, sStock = largest(sLim);
  const skid = { limit: sLim, stock: sStock, thread: sStock === null ? 0 : sStock - tMax, skidThk: tMax, skidThkMin: tMin, head: (headCap || seat.map(v => v > 0)).some(Boolean) ? "cap" : "flat" };
  const tLim = L.T + A.adEngage, tStock = largest(tLim);
  const trans = { limit: tLim, stock: tStock, engage: tStock === null ? 0 : tStock - L.T };
  return { skid, trans };
}

/* ---------- top level ---------- */
function buildAdaptorPlate(Ain, ctx) {
  const A = adNormalize(Ain), P = ctx.P, M = ctx.M, issues = [];
  const issue = (lvl, msg, id, pr) => issues.push({ lvl, msg, id, pr: pr || 6 });
  const fail = reason => ({ ok: false, reason, info: { issues, reason } });
  if (!P || P.patId !== "std4") return fail("Adaptor plate needs the standard 4-hole pattern");
  if (!M || !M.fHoles || M.fHoles.length !== 4) return fail("Adaptor plate needs the 4-hole pattern on the skid floor (it is on the tower)");
  const fr = adPatternFrame(ctx.pat); if (!fr) return fail("The 4-hole pattern data can't be read");
  // thickness: at least the countersink + 1 mm of bore
  const cskDepth0 = adCskDepth(A);
  if (A.adThk < cskDepth0 + 1.0 - 1e-9) { issue("warn", `Adaptor thickness raised to ${(cskDepth0 + 1).toFixed(2)} mm to keep 1 mm under the countersinks`, "adThk"); A.adThk = Math.ceil((cskDepth0 + 1.0) * 100) / 100; }
  const L = adLayout(A, fr);
  if (L.clamped) issue("warn", `Slot travel clamped to ${L.travel.toFixed(2)} to keep the wall (${A.adMinWall} mm) at ${L.gapWho}`, "adTravel");
  if (L.gap - AD_CHAMFER < 0.2) return fail(`Adaptor slot runs into an outer hole (${L.gapWho}) — change the slot offset or C-C`);
  if (L.gap < A.adMinWall - 1e-6) issue("warn", `Adaptor wall ${L.gap.toFixed(2)} mm at ${L.gapWho} (min ${A.adMinWall})`, "adSlotOff");
  // rings
  const OL = adOutline(A, fr, L), O = OL.ring;
  if (O.length < 8) return fail("The adaptor outline could not be traced");
  const O1 = OL.inner;
  if (O1.length < 8 || adArea(O1) <= 0) return fail("The adaptor outline's top chamfer could not be traced");
  const holes = fr.holes.map(h => ({ c: h, bore: adCircle(h[0], h[1], L.rb), chamf: adCircle(h[0], h[1], L.rb + AD_CHAMFER) }));
  const slots = L.slots.map(s => ({ seg: s, thru: adStadium(s, L.slotR), csk: adStadium(s, L.cskR) }));
  // walls measured on the finished outline
  let minWall = L.gap, minWho = L.gapWho;
  holes.forEach((h, i) => { const d = adPolyDist(O, h.c[0], h.c[1]) - L.rb; if (d < minWall) { minWall = d; minWho = `hole ${i + 1} – edge`; } });
  slots.forEach((s, j) => { const d = adPolySegDist(O, s.seg[0], s.seg[1]) - L.cskR; if (d < minWall) { minWall = d; minWho = `slot ${j + 1} – edge`; } });
  if (minWall < A.adMinWall - 0.02 && !(L.gap < A.adMinWall - 1e-6)) issue("warn", `Adaptor wall ${minWall.toFixed(2)} mm at ${minWho} (min ${A.adMinWall})`, "adMinWall");
  // mesh in the plate frame
  const mm = adMesh(O, O1, holes, slots, L);
  const local = adPack(mm.tris, null, false);
  // placement on the skid: the pattern's transform, then onto the seat
  const toPlan = adToPlanFn(P, fr.sY);
  const flip = (fr.sY < 0) !== !!P.patMirF !== !!P.patMirL;
  const T0 = M.shell ? M.shell.level : M.T, seat = M.seat && M.seat.active && M.seat.toVeh ? M.seat : null;
  const place = (x, y, z) => { const q = toPlan(x, y); if (seat) { const v = seat.toVeh(q[0], T0 + z); return [v[0], q[1], v[1]]; } return [q[0], q[1], T0 + z]; };
  const truck = adPack(mm.tris, p => place(p[0], p[1], p[2]), flip);
  const normal = seat ? [-Math.sin(seat.theta), 0, Math.cos(seat.theta)] : [0, 0, 1];
  // print layout: countersunk (skid) face up by default -- a half turn about x, which keeps the winding
  const T = L.T;
  let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity; O.forEach(p => { bx0 = Math.min(bx0, p[0]); bx1 = Math.max(bx1, p[0]); by0 = Math.min(by0, p[1]); by1 = Math.max(by1, p[1]); });
  const mx = (bx0 + bx1) / 2, my = (by0 + by1) / 2;
  const print = A.adOrient === "csk" ? adPack(mm.tris, p => [p[0] - mx, -(p[1] - my), T - p[2]], false) : adPack(mm.tris, p => [p[0] - mx, p[1] - my, p[2]], false);
  // screws
  const sc = adScrews(A, L, ctx.skidThk && ctx.skidThk.length ? ctx.skidThk : [T0], ctx.headSeat, ctx.headCap);
  if (sc.skid.stock === null) issue("warn", "No stock M3 length is short enough for the skid → plate screws (the tip would reach the transmission)", "adThk");
  else if (A.adHole === "tap" && sc.skid.thread < 2.0 - 1e-9) issue("warn", `Skid → plate screws have only ${sc.skid.thread.toFixed(1)} mm of thread in the plate — thicken the plate or use inserts`, "adThk");
  if (sc.trans.stock === null) issue("warn", "No stock M3 length fits the plate → transmission screws", "adEngage");
  // readouts
  const vol = adVolume(local);
  const planOf = (x, y) => toPlan(x, y);
  const ax = (() => { const a = planOf(0, 0), b = planOf(0, 1); return [b[0] - a[0], b[1] - a[1]]; })();
  const transRange = [A.adSlotOff - L.travel / 2, A.adSlotOff + L.travel / 2];
  const info = {
    issues, A, T, cskDepth: L.cskDepth, travel: L.travel, travelAsked: A.adTravel, clamped: L.clamped, tongueW: L.tongueW, minWall, minWho,
    slotCentres: L.yc.slice(), slots: L.slots, holesPlate: fr.holes.map(h => [h[0], h[1]]), rb: L.rb, holeD: 2 * L.rb,
    holesPlan: fr.holes.map(h => planOf(h[0], h[1])), slotsPlan: L.slots.map(s => [planOf(s[0][0], s[0][1]), planOf(s[1][0], s[1][1])]),
    outline: O, outlinePlan: O.map(p => planOf(p[0], p[1])), slotAxisPlan: ax, transRange, transRangePlan: transRange.map(v => planOf(0, v)),
    size: [bx1 - bx0, by1 - by0, T], volume: vol, screws: sc, normal, flip, sY: fr.sY, openEdges: null, missedVerts: mm.missed, extraLoops: OL.extraLoops,
    place
  };
  return { ok: true, local, truck, print, info };
}

/* ---------- token for file names: thickness, travel, slot C-C ---------- */
function adToken(A) { const f = v => String(+(+v).toFixed(2)); return `ad${f(A.adThk)}t${f(A.adTravel)}c${f(A.adSlotCC)}`; }
if (typeof module !== "undefined") module.exports = { AD_DEFAULTS, AD_IDS, AD_RANGE, AD_STOCK, adNormalize, adCskDepth, adPatternFrame, adToPlanFn, adLayout, adOutline, buildAdaptorPlate, adOpenEdges, adVolume, adToken, adInset };
