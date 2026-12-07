// weld.js — cosmetic weld beads (v0.4). Pure: no DOM, no CSG. Beads are swept closed shells built straight
// into an indexed mesh and sunk 0.05 mm into the part, never booleaned (slicers merge overlapping shells).
// Seams come from the modules (api.seam); assemble.js plans them per printed piece (clip, mask, pattern),
// hands keep-off lines to the diamond-plate texture, then builds the shells here.

// ---------------- presets ----------------
export const WELD_LOOKS = {
  'Show quality': { skill: 1.0, process: 'tig', pattern: 'continuous' },
  Production: { skill: 0.8, process: 'mig', pattern: 'auto' },
  'Farm repair': { skill: 0.4, process: 'stick', pattern: 'continuous' },
  'First try': { skill: 0.1, process: 'mig', pattern: 'stackedTacks' },
};
export const WELD_PROCESSES = { // after print clamps (spec §5.4)
  tig: { pitch: 1.2, crown: 0.18, width: 0.85, spatter: 0 },
  mig: { pitch: 1.4, crown: 0.25, width: 1.0, spatter: 1 },
  stick: { pitch: 1.8, crown: 0.30, width: 1.15, spatter: 2 },
};
export const WELD_PATTERNS = ['auto', 'continuous', 'stitch', 'tack', 'stackedTacks'];
export const WELD_CLASSES = ['edge', 'box', 'rack', 'rear', 'frame', 'hidden'];
export const WELD_GROUPS = ['deck', 'rack', 'boxes', 'rear', 'mounts', 'body', 'stakes'];
export const SINK = 0.05;

export function defaultWeld() {
  return {
    on: false, look: 'Production', skill: 0.8, seed: 1, process: 'mig', pattern: 'auto',
    stitchLen: null, stitchPitch: null, leg: 1.2, ripplePitch: null, rippleDepth: 0.2,
    classes: { edge: true, box: true, rack: true, rear: true, frame: false, hidden: false },
    decorative: true, plug: false, spatter: 'auto', pores: 'auto', skips: 'auto',
    groups: Object.fromEntries(WELD_GROUPS.map((g) => [g, { skill: null, process: null, pattern: null }])),
    export: 'merged', preview: 'smooth', tint: false, draw: false, off: [],
  };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = (v, d) => (v === null || v === undefined || v === '' || !Number.isFinite(+v) ? d : +v);

// Resolved weld settings for a build (ctx from kernel.derive). full = build ripples (export / full preview).
export function weldConfig(ctx, opt = {}) {
  const w = ctx.r.weld || defaultWeld();
  const lineW = ctx.lineW || 0.4, layer = num(ctx.r.print.layer, 0.2);
  const base = { skill: clamp(num(w.skill, 0.8), 0, 1), process: WELD_PROCESSES[w.process] ? w.process : 'mig', pattern: WELD_PATTERNS.includes(w.pattern) ? w.pattern : 'auto' };
  const groups = {};
  for (const g of WELD_GROUPS) {
    const o = (w.groups && w.groups[g]) || {};
    groups[g] = {
      skill: o.skill == null || o.skill === '' ? base.skill : clamp(+o.skill, 0, 1),
      process: o.process && WELD_PROCESSES[o.process] ? o.process : base.process,
      pattern: o.pattern && WELD_PATTERNS.includes(o.pattern) ? o.pattern : base.pattern,
    };
  }
  let depth = clamp(num(w.rippleDepth, 0.2), 0, 0.4);
  if (depth > 0) depth = Math.max(layer, Math.round(depth / layer) * layer); // ripples snap to whole layers
  const classes = {}; for (const c of WELD_CLASSES) classes[c] = !!(w.classes && w.classes[c]);
  return {
    on: !!w.on, seed: Math.round(num(w.seed, 1)), base, groups, classes,
    leg: clamp(num(w.leg, 1.2), 1.0, 2.5), minW: 3 * lineW,
    stitchLen: w.stitchLen == null ? ctx.inch(2) : clamp(+w.stitchLen, 2, 30),
    stitchPitch: w.stitchPitch == null ? ctx.inch(6) : clamp(+w.stitchPitch, 4, 60),
    ripplePitch: w.ripplePitch == null ? null : clamp(+w.ripplePitch, 1.2, 3), rippleDepth: depth,
    decorative: w.decorative !== false, plug: !!w.plug,
    spatter: w.spatter !== 'off', pores: w.pores !== 'off', skips: w.skips !== 'off',
    exportMode: w.export === 'separate' ? 'separate' : 'merged', full: !!opt.full || w.preview === 'full',
    tint: !!w.tint, draw: !!w.draw, off: new Set(Array.isArray(w.off) ? w.off : []), layer, lineW,
    ds: { deck: num(ctx.r.deck.detailScale, 1), rack: num(ctx.r.rack.detailScale, 1) },
  };
}

// Bead size and look for one seam (process + skill + detail scale, clamped to print minimums).
export function seamLook(cfg, seam) {
  const g0 = cfg.groups[seam.group] || cfg.groups.deck || { skill: cfg.base.skill, process: cfg.base.process, pattern: cfg.base.pattern };
  const g = seam.skill == null ? g0 : { ...g0, skill: clamp(+seam.skill, 0, 1) }; // the test coupon sets skill per strip
  const pr = WELD_PROCESSES[g.process];
  const ds = clamp(seam.group === 'rack' ? cfg.ds.rack : cfg.ds.deck, 0.5, 2);
  const legWant = cfg.leg * ds * pr.width;
  const leg = Math.max(legWant, cfg.minW);
  const kindW = seam.kind === 'flat' || seam.kind === 'outside' ? 1.15 : 1;
  const width = Math.max(leg * kindW, cfg.minW);
  const pitch = Math.max(1.2, cfg.ripplePitch || pr.pitch);
  return { skill: g.skill, d: 1 - g.skill, process: g.process, pattern: g.pattern, pr, leg, width, pitch, crown: pr.crown, clamped: legWant < cfg.minW - 1e-9 };
}

// ---------------- vectors ----------------
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const vec = { add, sub, mul, dot, cross, len, norm, lerp };

// ---------------- deterministic noise ----------------
export function hashStr(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
function hashInt(a, b) { let h = (a ^ Math.imul(b + 0x9e3779b9, 0x85ebca6b)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d) >>> 0; h ^= h >>> 12; h = Math.imul(h, 0x297a2d39) >>> 0; h ^= h >>> 15; return h >>> 0; }
const u01 = (h) => (h >>> 8) / 16777216;
// 1-D value noise in [-1, 1] along arc length s with wavelength lam, keyed by (key, channel)
export function noise1(key, ch, s, lam) {
  const k = hashInt(key, ch * 7919 + 13), x = s / lam, i = Math.floor(x), f = x - i, t = f * f * (3 - 2 * f);
  const a = u01(hashInt(k, i)) * 2 - 1, b = u01(hashInt(k, i + 1)) * 2 - 1;
  return a + (b - a) * t;
}
export function rng(key) { let st = key >>> 0 || 1; return () => { st = (st + 0x6d2b79f5) >>> 0; let t = st; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------- path helpers ----------------
export function pathLength(path, closed) { let L = 0; const n = path.length; for (let i = 0; i < (closed ? n : n - 1); i++) L += len(sub(path[(i + 1) % n], path[i])); return L; }
// cumulative arc length at each vertex (closed: extra entry for the closing vertex)
function cumul(path, closed) { const c = [0]; const n = path.length; for (let i = 0; i < (closed ? n : n - 1); i++) c.push(c[c.length - 1] + len(sub(path[(i + 1) % n], path[i]))); return c; }
// point, segment index and segment parameter at arc length s
function at(path, cum, closed, s) {
  const n = path.length, segs = closed ? n : n - 1;
  let i = 0; while (i < segs - 1 && cum[i + 1] < s) i++;
  const L = cum[i + 1] - cum[i] || 1, t = clamp((s - cum[i]) / L, 0, 1);
  return { p: lerp(path[i], path[(i + 1) % n], t), i, t };
}
// face normals at a path position (constant or per-vertex, interpolated)
function normalsAt(seam, i, t) {
  if (seam.nSeg && seam.nSeg[i]) return seam.nSeg[i]; // polyline of flat faces: each segment keeps its own normals
  if (!seam.nAt) return seam.n;
  const n = seam.path.length, A = seam.nAt[i], B = seam.nAt[(i + 1) % n];
  return [norm(lerp(A[0], B[0], t)), A[1] && B[1] ? norm(lerp(A[1], B[1], t)) : null];
}

// ---------------- planning (masks, runs, pattern) ----------------
// Sample the seam every `step` mm; ok(s, p, frame) decides if a sample can carry bead. Returns ok intervals.
export function maskRuns(seam, L, step, ok) {
  const cum = cumul(seam.path, seam.closed), n = Math.max(2, Math.ceil(L / step) + 1);
  const runs = []; let cur = null;
  for (let k = 0; k < n; k++) {
    const s = (L * k) / (n - 1), q = at(seam.path, cum, seam.closed, s);
    const good = ok(s, q.p, q);
    if (good && !cur) cur = [s, s]; else if (good) cur[1] = s;
    if (!good && cur) { runs.push(cur); cur = null; }
  }
  if (cur) runs.push(cur);
  return runs.filter(([a, b]) => b - a > 0.3);
}
// Pattern intervals on the whole seam [0, L] (independent of clipping, so split halves line up).
export function patternIntervals(seam, look, cfg, L, key) {
  let pat = look.pattern;
  if (pat === 'auto') pat = seam.kind !== 'around' && seam.kind !== 'plug' && seam.cls === 'edge' && L >= 60 ? 'stitch' : 'continuous';
  if (seam.kind === 'around' && pat !== 'stackedTacks' && pat !== 'tack') pat = 'continuous';
  if (seam.closed && pat === 'continuous') return { pat, iv: [[0, L, 'closed']] };
  if (pat === 'continuous') return { pat, iv: [[0, L]] };
  const jit = 0.05 + 0.35 * look.d;
  if (pat === 'stitch' || pat === 'tack') {
    const sl = pat === 'tack' ? 1.5 * look.width : Math.min(cfg.stitchLen, L), sp = Math.max(cfg.stitchPitch, sl + 0.5);
    if (L <= sl + 0.5) return { pat, iv: [[0, L]] };
    let n = Math.round((L - sl) / sp) + 1; if (n < 2) n = 2;
    let pe = (L - sl) / (n - 1); if (pe > sp + 1e-9) { n++; pe = (L - sl) / (n - 1); }
    const iv = [];
    for (let k = 0; k < n; k++) {
      const c = k * pe + sl / 2 + (k > 0 && k < n - 1 ? noise1(key, 31, k, 1) * jit * 0.5 * (pe - sl) : 0);
      const half = (sl / 2) * (1 + noise1(key, 32, k, 1) * jit * 0.6);
      iv.push([clamp(c - half, 0, L), clamp(c + half, 0, L), pat === 'tack' ? 'tack' : null]);
    }
    return { pat, iv, pitchEven: pe, count: n };
  }
  // stacked tacks: a continuous run of overlapping domed tacks, each with a centre dimple
  const tl = 1.5 * look.width, step = 0.55 * tl, iv = [];
  for (let s = 0, k = 0; s < L - 0.2; s += step * (1 + noise1(key, 33, k, 1) * jit * 0.5), k++) iv.push([s, Math.min(L, s + tl), 'tack']);
  return { pat, iv };
}
// intersect pattern intervals with mask runs; ends that land on a split plane are 'flat'
export function combine(patIv, runs, flatAt) {
  const out = [];
  for (const [a, b, tag] of patIv) for (const [c, d] of runs) {
    const lo = Math.max(a, c), hi = Math.min(b, d);
    if (hi - lo < 0.4) continue;
    const e0 = lo > a + 1e-6 && flatAt(lo) ? 'flat' : tag === 'tack' ? 'tack' : 'taper';
    const e1 = hi < b - 1e-6 && flatAt(hi) ? 'flat' : tag === 'tack' ? 'tack' : 'taper';
    out.push({ s0: lo, s1: hi, e0, e1, tack: tag === 'tack', closed: tag === 'closed' && lo <= a + 1e-6 && hi >= b - 1e-6 });
  }
  return out;
}

// ---------------- geometry ----------------
// Mesh accumulator: closed shells appended into one indexed mesh.
export class MeshAcc {
  constructor() { this.p = []; this.i = []; this.t = []; this.shells = 0; }
  v(q, t = 1) { this.p.push(q[0], q[1], q[2]); this.t.push(t); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  get tris() { return this.i.length / 3; }
  mesh() { return { pos: Float64Array.from(this.p), idx: Uint32Array.from(this.i), tint: Float32Array.from(this.t) }; }
}
// Stitch rings (each an array of 3-D points, same count) into a closed tube; caps fan to the ring centroid.
function tube(acc, rings, closed) {
  const K = rings[0].length, base = acc.p.length / 3;
  for (const r of rings) r.forEach((q, k) => acc.v(q, r.tv ? r.tv[k] : 1));
  const N = rings.length;
  const id = (j, k) => base + j * K + (k % K);
  for (let j = 0; j < (closed ? N : N - 1); j++) {
    const j2 = (j + 1) % N;
    for (let k = 0; k < K; k++) { acc.tri(id(j, k), id(j2, k), id(j2, k + 1)); acc.tri(id(j, k), id(j2, k + 1), id(j, k + 1)); }
  }
  if (!closed) {
    const cen = (r) => r.reduce((a, q) => add(a, q), [0, 0, 0]).map((v) => v / K);
    const c0 = acc.v(cen(rings[0]), 0.5), c1 = acc.v(cen(rings[N - 1]), 0.5);
    for (let k = 0; k < K; k++) { acc.tri(c0, id(0, k), id(0, k + 1)); acc.tri(c1, id(N - 1, k + 1), id(N - 1, k)); }
  }
  acc.shells++;
  return { base, count: acc.p.length / 3 - base };
}
// signed volume of the triangles added since index start (to fix orientation)
function volSince(acc, i0) {
  let V = 0; const p = acc.p;
  for (let t = i0; t < acc.i.length; t += 3) {
    const a = acc.i[t] * 3, b = acc.i[t + 1] * 3, c = acc.i[t + 2] * 3;
    V += (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6;
  }
  return V;
}
function flipSince(acc, i0) { for (let t = i0; t < acc.i.length; t += 3) { const x = acc.i[t + 1]; acc.i[t + 1] = acc.i[t + 2]; acc.i[t + 2] = x; } }

// sawtooth ripple crest: sharp leading edge, gentle trailing slope, in [-0.5, 0.5]
const ripple = (ph) => { const f = ph - Math.floor(ph); return (f < 0.2 ? f / 0.2 : 1 - (f - 0.2) / 0.8) - 0.5; };

// Build one bead run along seam from s0 to s1. look: from seamLook. Returns triangle count.
export function beadRun(acc, seam, look, cfg, run, key, stats) {
  const path = seam.path, closed = run.closed, cum = cumul(path, seam.closed);
  const Lrun = run.s1 - run.s0;
  const W = look.width, pitch = look.pitch, d = look.d, full = cfg.full;
  const depth = full ? cfg.rippleDepth * (look.skill >= 0.999 ? 1 : 1) : 0;
  // stations: spacing, plus path vertices; skip stations too close to a mitred corner (rings would fold)
  const step = full ? Math.max(0.35, pitch / 3) : Math.max(0.6, Math.min(2, Lrun / 6));
  const corners = [];
  const nv = path.length;
  for (let i = closed || seam.closed ? 0 : 1; i < (seam.closed ? nv : nv - 1); i++) {
    const s = cum[i]; if (s <= run.s0 + 1e-6 || s >= run.s1 - 1e-6) continue;
    const tp = norm(sub(path[i], path[(i - 1 + nv) % nv])), tn = norm(sub(path[(i + 1) % nv], path[i]));
    const th = Math.acos(clamp(dot(tp, tn), -1, 1));
    if (th > 0.02) corners.push({ s, th, i });
  }
  const sts = [];
  const nS = Math.max(2, Math.ceil(Lrun / step) + 1);
  for (let k = 0; k < nS; k++) sts.push(run.s0 + (Lrun * k) / (nS - 1));
  if (closed) sts.pop();
  let list = sts.filter((s) => !corners.some((c) => Math.abs(s - c.s) < (W / 2) * Math.tan(Math.min(c.th, 2.2) / 2) + 0.08 && Math.abs(s - c.s) > 1e-6));
  for (const c of corners) list.push(c.s);
  list = [...new Set(list.map((s) => Math.round(s * 1e6) / 1e6))].sort((a, b) => a - b);
  if (list.length < 2) return 0;
  const cornerAt = new Map(corners.map((c) => [Math.round(c.s * 1e6) / 1e6, c]));
  const i0 = acc.i.length, rings = [];
  const K = 6; // cap points between the toes
  // skill noise channels
  const amp = { w: 0.03 + 0.32 * d, h: 0.03 + 0.37 * d, wander: 0.25 * d, pj: 0.05 + 0.40 * d, rd: 0.75 * d };
  const crown0 = look.crown + 0.20 * d;
  // ripple phase with pitch jitter (integrated so crests never run backwards)
  const phaseAt = (s) => (s + amp.pj * pitch * 1.6 * noise1(key, 5, s, pitch * 3)) / pitch;
  for (const s of list) {
    const q = at(path, cum, seam.closed, s);
    let [nA, nB] = normalsAt(seam, q.i, q.t);
    // tangent (bisector at a corner) and mitre scale
    let t, mit = 1, axis = null;
    const c = cornerAt.get(Math.round(s * 1e6) / 1e6);
    if (c) {
      const i = c.i, tp = norm(sub(path[i], path[(i - 1 + nv) % nv])), tn = norm(sub(path[(i + 1) % nv], path[i]));
      t = norm(add(tp, tn)); mit = 1 / Math.max(0.35, Math.cos(Math.min(c.th, 2.2) / 2)); axis = norm(cross(tp, tn));
      if (seam.nAt) { const A = seam.nAt[i]; nA = A[0]; nB = A[1]; }
    } else t = norm(sub(path[(q.i + 1) % nv], path[q.i]));
    // envelope: ends ramp (taper / tack dome), split ends stay full
    const u0 = s - run.s0, u1 = run.s1 - s;
    const rampL = run.tack ? Lrun / 2 : Math.min(pitch, Lrun / 2.2);
    const ramp = (u, e) => (e === 'flat' || closed ? 1 : e === 'tack' ? Math.pow(Math.sin(Math.PI / 2 * clamp(u / rampL, 0, 1)), 0.6) : Math.sin(Math.PI / 2 * clamp(u / rampL, 0, 1)));
    const env = Math.min(ramp(u0, run.e0), ramp(u1, run.e1));
    let wf = 1 + amp.w * noise1(key, 1, s, 10), hf = 1 + amp.h * noise1(key, 2, s, 8);
    // underfilled (concave) stretches at low skill, ropey crown otherwise
    let crown = crown0 * (1 + 0.6 * d * noise1(key, 3, s, 6));
    if (d > 0.5) { const uf = noise1(key, 4, s, 12); if (uf > 0.55) crown *= 1 - 3 * (uf - 0.55) * d; }
    // cold-start blob and unfilled crater (poor welders)
    if (run.e0 === 'taper' && d > 0.5 && !run.tack) { if (u0 < 1.5) hf *= 1 + 0.5 * (d - 0.5) * 2 * Math.sin(Math.PI * u0 / 1.5); else if (u0 < 2.5) hf *= 1 - 0.15 * (d - 0.5) * 2; }
    let crater = 0;
    if (run.e1 === 'taper' && d > 0.4 && !run.tack && u1 < pitch) crater = 0.25 * ((d - 0.4) / 0.6) * Math.sin(Math.PI * u1 / pitch);
    const wEnv = run.tack ? Math.max(0.45, env) : Math.max(0.6, Math.sqrt(env)), hEnv = run.tack ? env : Math.pow(env, 0.7); // blunt, rounded ends
    const Wst = W * wf * wEnv, Hst = crown * W * hf * hEnv;
    const wander = amp.wander * noise1(key, 6, s, 14); // fillet: unequal legs; flat: sideways drift
    const ph = phaseAt(s), rdep = depth * (1 + amp.rd * noise1(key, 7, s, 5)) * (d > 0.5 && noise1(key, 8, s, pitch * 2.5) > 0.6 ? 0.2 : 1); // skipped ripples
    // tack centre dimple
    const dimple = run.tack && run.pat === 'stackedTacks' ? Math.max(0, 1 - Math.abs(s - (run.s0 + run.s1) / 2) / 0.45) * 0.3 : 0;
    // pores (crown pits), from the stats key so they stay put
    let pore = 0;
    if (cfg.pores && d > 0.05 && W >= 1.2 && full) { const ps = 15 / Math.max(0.05, d); const kk = Math.floor(s / ps); const pc = (kk + 0.2 + 0.6 * u01(hashInt(key ^ 0x51, kk))) * ps; pore = Math.max(0, 1 - Math.abs(s - pc) / 0.4) * 0.2; }
    const coldLap = d > 0.6 && noise1(key, 9, s, 9) > 0.5 ? 0.15 : 0;
    const ring = profileRing(seam.kind, { P: q.p, t, nA, nB, W: Wst, H: Hst, wander, crown, ph, rdep, crater, dimple, pore, coldLap, mit, axis, K, kSweep: 0.35, pitch, sOff: s });
    if (ring) { const pre = ring.length - K - 2; ring.tv = ring.map((_, k) => { const j = k - (pre - 1); return j <= 0 || j > K + 1 ? 0 : 1 - Math.abs(2 * j / (K + 1) - 1); }); rings.push(ring); }
  }
  if (rings.length < 2) return 0;
  tube(acc, rings, closed);
  if (volSince(acc, i0) < 0) flipSince(acc, i0);
  if (stats) { stats.len += Lrun; stats.runs++; }
  return (acc.i.length - i0) / 3;
}

// Cross-section ring for one station. Returns an array of 3-D points (a simple polygon in the station plane).
function profileRing(kind, o) {
  const { P, t, nA, nB, W, H, wander, ph, rdep, crater, dimple, pore, coldLap, mit, axis, K } = o;
  const sk = SINK;
  // in-plane directions away from the joint along each face
  const pick = (n, other, sign) => { let v = cross(t, n); if (len(v) < 1e-9) return null; v = norm(v); if (sign * dot(v, other) < 0) v = mul(v, -1); return v; };
  // mitre: stretch the component lying in the turn plane, across the bisector tangent
  const M = (v) => { if (!axis || mit === 1) return v; const ax = mul(axis, dot(v, axis)); return add(ax, mul(sub(v, ax), mit)); };
  const cap = (u) => 4 * u * (1 - u);
  const shift = (u) => o.kSweep * o.pitch * (1 - (2 * u - 1) * (2 * u - 1)); // crescent ripples
  const ridge = (u) => rdep * ripple(ph - shift(u) / o.pitch) * Math.sqrt(Math.max(0, cap(u)));
  const pts = [];
  if (kind === 'fillet' || kind === 'around') {
    if (!nB) return null;
    const a = pick(nA, nB, 1), b = pick(nB, nA, 1); if (!a || !b) return null;
    const m = norm(add(nA, nB));
    const La = W * (1 + wander), Lb = W * (1 - wander); // fillet: W is the leg
    const toeA = add(P, M(mul(a, La + coldLap))), toeB = add(P, M(mul(b, Lb + coldLap)));
    pts.push(sub(P, mul(m, sk * 1.5)));
    pts.push(sub(toeA, mul(nA, sk)));
    pts.push(add(toeA, mul(nA, coldLap ? 0.06 : 0)));
    for (let k = 1; k <= K; k++) {
      const u = k / (K + 1);
      const base = add(P, M(add(mul(a, La * (1 - u)), mul(b, Lb * u))));
      const h = H * cap(u) + ridge(u) - crater * cap(u) - dimple * cap(u) - (k === 3 || k === 4 ? pore : 0);
      pts.push(add(base, mul(m, h)));
    }
    pts.push(add(toeB, mul(nB, coldLap ? 0.06 : 0)));
    pts.push(sub(toeB, mul(nB, sk)));
    return pts;
  }
  if (kind === 'outside') {
    if (!nB) return null;
    const a = pick(nA, nB, -1), b = pick(nB, nA, -1); if (!a || !b) return null; // into each face, away from the edge
    const m = norm(add(nA, nB));
    const ha = (W / 2) * (1 + wander), hb = (W / 2) * (1 - wander);
    const toeA = add(P, M(mul(a, ha))), toeB = add(P, M(mul(b, hb)));
    const mid = mul(add(toeA, toeB), 0.5), tgt = add(P, mul(m, H));
    const C = sub(mul(tgt, 2), mid); // quadratic Bezier control so the cap passes H over the edge
    pts.push(sub(P, mul(m, Math.min(0.4 * W, 0.6))));
    pts.push(sub(toeA, mul(nA, sk)));
    pts.push(toeA);
    for (let k = 1; k <= K; k++) {
      const u = k / (K + 1), w0 = (1 - u) * (1 - u), w1 = 2 * u * (1 - u), w2 = u * u;
      const q = add(add(mul(toeA, w0), mul(C, w1)), mul(toeB, w2));
      const h = ridge(u) - crater * cap(u) - dimple * cap(u) - (k === 3 || k === 4 ? pore : 0);
      pts.push(add(q, mul(m, h)));
    }
    pts.push(toeB);
    pts.push(sub(toeB, mul(nB, sk)));
    return pts;
  }
  if (kind === 'flat') {
    let u = cross(t, nA); if (len(u) < 1e-9) return null; u = norm(u);
    const off = mul(u, wander * W * 0.5);
    const c = add(P, off);
    pts.push(add(c, add(mul(u, -W / 2), mul(nA, -sk))));
    pts.push(add(c, mul(u, -W / 2)));
    for (let k = 1; k <= K; k++) {
      const v = k / (K + 1), h = H * cap(v) + ridge(v) - crater * cap(v) - dimple * cap(v) - (k === 3 || k === 4 ? pore : 0);
      pts.push(add(add(c, M(mul(u, -W / 2 + W * v))), mul(nA, h)));
    }
    pts.push(add(c, mul(u, W / 2)));
    pts.push(add(c, add(mul(u, W / 2), mul(nA, -sk))));
    return pts;
  }
  return null;
}

// Solid of revolution about axis n at centre c: profile [[rho, h], …] from the outer rim to the axis.
export function latheShell(acc, c, n, prof, seg = 16) {
  n = norm(n); let e1 = cross(n, Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]); e1 = norm(e1); const e2 = cross(n, e1);
  const i0 = acc.i.length, base = acc.p.length / 3;
  const ringPts = prof.filter((q) => q[0] > 1e-6);
  for (const [rho, h] of ringPts) for (let k = 0; k < seg; k++) { const a = (k / seg) * Math.PI * 2; acc.v(add(add(c, mul(n, h)), add(mul(e1, rho * Math.cos(a)), mul(e2, rho * Math.sin(a))))); }
  const R = ringPts.length, id = (j, k) => base + j * seg + (k % seg);
  for (let j = 0; j < R - 1; j++) for (let k = 0; k < seg; k++) { acc.tri(id(j, k), id(j + 1, k), id(j + 1, k + 1)); acc.tri(id(j, k), id(j + 1, k + 1), id(j, k + 1)); }
  const top = acc.v(add(c, mul(n, prof[prof.length - 1][1]))), bot = acc.v(add(c, mul(n, prof[0][1])));
  for (let k = 0; k < seg; k++) { acc.tri(top, id(R - 1, k + 1), id(R - 1, k)); acc.tri(bot, id(0, k), id(0, k + 1)); }
  acc.shells++;
  if (volSince(acc, i0) < 0) flipSince(acc, i0);
}
export function plugWeld(acc, c, n, look, cfg, key) {
  const r = Math.max(1.25, look.width * 0.9), H = 0.4 * (1 + 0.3 * look.d * noise1(key, 11, 0, 1)), sk = SINK;
  const prof = [[r, -sk], [r, 0]];
  const rings = cfg.full ? 4 : 2;
  for (let k = 1; k <= rings; k++) { const f = k / (rings + 1), rr = r * (1 - f); prof.push([rr, H * Math.sqrt(1 - (rr / r) * (rr / r)) + (cfg.full && k % 2 ? -0.05 : 0)]); }
  prof.push([0, H]);
  latheShell(acc, sub(c, [0, 0, 0]), n, prof, cfg.full ? 20 : 12);
}
export function spatterBall(acc, c, n, dia) {
  const R = dia / 2, prof = [[R, -SINK], [R * 0.92, R * 0.4], [R * 0.6, R * 0.8], [0, R]];
  latheShell(acc, c, n, prof, 8);
}

// ---------------- per-piece planning and building ----------------
// seam: { id, part, group, kind, path, closed, n:[nA,nB] | nAt, cls, real, spread }
// piece: { ori: (v)=>v' (direction map world→print), minZ (print-frame lowest z of the piece, from ori(point)),
//          lo/hi: {x:[a,b], y:[a,b]} bounds of this split piece (null = unbounded), cuts:[{axis, at}] }
// env: { zones: [[x0,x1,y0,y1,z0,z1]…] no-weld boxes, sweepSD: (x,y,z)=>mm or null, gap }
export function seamOK(cfg, seam, reasons) {
  if (cfg.off.has(seam.id)) { reasons.removed = (reasons.removed || 0) + 1; return false; }
  if (seam.kind === 'plug' ? !cfg.plug : !cfg.classes[seam.cls]) { reasons.cls = (reasons.cls || 0) + 1; return false; }
  if (seam.real === false && !cfg.decorative) { reasons.cls = (reasons.cls || 0) + 1; return false; }
  return true;
}
export function planPiece(cfg, seams, piece, env, stats) {
  const plan = [];
  const R = stats.reasons;
  for (const seam of seams) {
    if (!seamOK(cfg, seam, R)) continue;
    const look = seamLook(cfg, seam);
    if (look.clamped) stats.thin = true;
    const key = hashInt(cfg.seed >>> 0, hashStr(seam.id));
    if (seam.kind === 'plug') {
      const c = seam.path[0], n = seam.n[0];
      if (!inPiece(piece, c, 0.1 + look.width)) continue;
      if (env.zones.some((z) => inBox(z, c, look.width))) { R.mating = (R.mating || 0) + 1; continue; }
      const nz = piece.ori(n)[2]; if (nz < -0.5) { R.down = (R.down || 0) + 1; continue; }
      plan.push({ seam, look, key, plug: true, runs: [], L: 0 });
      continue;
    }
    const L = pathLength(seam.path, seam.closed);
    if (L < 0.5) continue;
    const reach = (seam.kind === 'fillet' || seam.kind === 'around' ? look.width : look.width / 2) + 0.2;
    const why = {};
    const extra = typeof seam.clip === 'function' ? seam.clip() : seam.clip || [];
    const zones = extra.length ? env.zones.concat(extra) : env.zones;
    const runs = maskRuns(seam, L, 0.5, (s, p, q) => {
      if (!inPiece(piece, p, 0.1)) { why.piece = 1; return false; }
      const fp = footprint(seam, q, look.width), m = fp.m;
      if (fp.pts.some((x) => zones.some((z) => inBox(z, x, 0.3)))) { why.mating = 1; return false; }
      if (piece.ori(m)[2] < -0.5) { why.down = 1; return false; }
      if (Math.min(...fp.pts.map((x) => piece.ori(x)[2])) - piece.minZ < 0.25) { why.plate = 1; return false; }
      if (env.sweepSD) { const c = fp.pts[fp.pts.length - 1]; if (env.sweepSD(c[0], c[1], c[2]) < env.gap / 2) { why.sweep = 1; stats.sweepTrim = (stats.sweepTrim || 0) + 1; return false; } }
      return true;
    });
    if (!runs.length) { for (const k of ['down', 'plate', 'mating']) if (why[k]) { R[k] = (R[k] || 0) + 1; break; } continue; }
    const pt = patternIntervals(seam, look, cfg, L, key);
    // a run end on a split plane is cut square, 0.1 short of the plane (handled by inPiece's 0.1 margin)
    const flatAt = (s) => { const q = at(seam.path, cumul(seam.path, seam.closed), seam.closed, s).p; return piece.cuts.some((c) => Math.abs(q[c.axis === 'x' ? 0 : 1] - c.at) < 0.75); };
    let iv = combine(pt.iv, runs, flatAt).map((r) => ({ ...r, pat: pt.pat }));
    // skips at low skill: short gaps in continuous beads
    if (cfg.skips && look.d > 0.3 && pt.pat !== 'stackedTacks') {
      const rate = (look.d - 0.3) / 0.7 / 40, out = [];
      for (const r of iv) {
        let a = r.s0; const pr = rng(key ^ 0xabc ^ Math.floor(r.s0 * 10));
        let s = r.s0 + 6 / Math.max(rate * 40, 0.05) * pr();
        while (s < r.s1 - 3) {
          if (pr() < rate * 40 * 0.6) { const g = 1 + 2 * pr(); if (s - a > 1) out.push({ ...r, s0: a, s1: s, e1: 'taper' }); a = s + g; }
          s += 12 + 30 * pr();
        }
        if (r.s1 - a > 0.8) out.push({ ...r, s0: a });
      }
      iv = out;
    }
    plan.push({ seam, look, key, runs: iv, L, pattern: pt });
  }
  return plan;
}
// the bead's footprint at a path sample: joint point, both toes and the crown (world), and the outward bisector
function footprint(seam, q, W) {
  const n = seam.path.length, [nA, nB] = normalsAt(seam, q.i, q.t), P = q.p;
  const t = norm(sub(seam.path[(q.i + 1) % n], seam.path[q.i]));
  if (!nB || seam.kind === 'flat') { let u = cross(t, nA); u = len(u) < 1e-9 ? [0, 0, 0] : norm(u); return { m: nA, pts: [P, add(P, mul(u, W / 2)), add(P, mul(u, -W / 2)), add(P, mul(nA, 0.3 * W))] }; }
  const m = norm(add(nA, nB)), sgn = seam.kind === 'outside' ? -1 : 1, L = seam.kind === 'outside' ? W / 2 : W;
  let a = cross(t, nA); a = len(a) < 1e-9 ? [0, 0, 0] : norm(a); if (sgn * dot(a, nB) < 0) a = mul(a, -1);
  let b = cross(t, nB); b = len(b) < 1e-9 ? [0, 0, 0] : norm(b); if (sgn * dot(b, nA) < 0) b = mul(b, -1);
  return { m, pts: [P, add(P, mul(a, L)), add(P, mul(b, L)), add(P, mul(m, 0.75 * W))] };
}
const inBox = (z, p, r) => p[0] > z[0] - r && p[0] < z[1] + r && p[1] > z[2] - r && p[1] < z[3] + r && p[2] > z[4] - r && p[2] < z[5] + r;
function inPiece(piece, p, m) {
  for (const c of piece.cuts) { const v = p[c.axis === 'x' ? 0 : 1]; if (Math.abs(v - c.at) < m) return false; }
  if (piece.lo) { if (piece.lo.x && (p[0] < piece.lo.x[0] || p[0] > piece.lo.x[1])) return false; if (piece.lo.y && (p[1] < piece.lo.y[0] || p[1] > piece.lo.y[1])) return false; }
  return true;
}
// texture keep-off polylines for the face at height z (beads whose face A or B is that up-facing face)
export function keepOffLines(plan, z) {
  const out = [];
  for (const e of plan) {
    const s = e.seam; if (e.plug) { const c = s.path[0]; if (Math.abs(c[2] - z) < 0.3) out.push({ pts: [[c[0] - 0.01, c[1]], [c[0] + 0.01, c[1]]], r: e.look.width + 0.3 }); continue; }
    const upA = s.n && s.n[0] && s.n[0][2] > 0.95, upB = s.n && s.n[1] && s.n[1][2] > 0.95;
    if (!s.nAt && !upA && !upB) continue;
    const reach = (s.kind === 'fillet' || s.kind === 'around' ? e.look.width * 1.15 : e.look.width / 2) + 0.3;
    const cum = cumul(s.path, s.closed);
    for (const r of e.runs) {
      const pts = []; const n = Math.max(2, Math.ceil((r.s1 - r.s0) / 1.5) + 1);
      for (let k = 0; k < n; k++) { const p = at(s.path, cum, s.closed, r.s0 + (r.s1 - r.s0) * k / (n - 1)).p; if (Math.abs(p[2] - z) < 0.4) pts.push([p[0], p[1]]); }
      if (pts.length >= 2) out.push({ pts, r: reach });
    }
  }
  return out;
}
// Build all beads (and spatter) of a piece plan. Returns { mesh, tris, len, count, spatter } or null.
export function buildPiece(cfg, plan, env, stats) {
  const acc = new MeshAcc();
  const st = { len: 0, runs: 0 };
  let spat = 0;
  for (const e of plan) {
    if (e.plug) { plugWeld(acc, e.seam.path[0], e.seam.n[0], e.look, cfg, e.key); st.runs++; continue; }
    for (const r of e.runs) beadRun(acc, e.seam, e.look, cfg, r, e.key, st);
    // spatter: balls on face A beyond the toe, up-facing in print only
    if (cfg.spatter && e.look.d > 0.05 && e.look.pr.spatter > 0 && e.seam.kind !== 'flat' && e.seam.kind !== 'outside') {
      const per10 = 3 * Math.pow(e.look.d, 1.5) * e.look.pr.spatter;
      const cum = cumul(e.seam.path, e.seam.closed), pr = rng(e.key ^ 0x5a7);
      const spread = Math.min(3, e.seam.spread ?? 2);
      for (const r of e.runs) {
        const n = Math.floor((r.s1 - r.s0) / 10 * per10 + pr());
        for (let k = 0; k < n; k++) {
          const s = r.s0 + pr() * (r.s1 - r.s0), q = at(e.seam.path, cum, e.seam.closed, s);
          const [nA, nB] = normalsAt(e.seam, q.i, q.t); if (!nA || !nB || env.ori(nA)[2] < 0.7) continue; // up-facing face A only
          const t = norm(sub(e.seam.path[(q.i + 1) % e.seam.path.length], e.seam.path[q.i]));
          let a = cross(t, nA); if (len(a) < 1e-9) continue; a = norm(a); if (dot(a, nB) < 0) a = mul(a, -1);
          const toe = e.look.width;
          const dist = toe + 0.4 + pr() * Math.max(0.2, spread - 0.4);
          const c = add(q.p, mul(a, dist));
          if (env.zones.some((z) => inBox(z, c, 0.8)) || (env.piece && !inPiece(env.piece, c, 1))) continue;
          spatterBall(acc, c, nA, 0.8 + 0.4 * pr()); spat++;
        }
      }
    }
  }
  if (!acc.tris) return null;
  stats.len += st.len; stats.runs += st.runs; stats.spatter = (stats.spatter || 0) + spat;
  return { mesh: acc.mesh(), tris: acc.tris, shells: acc.shells };
}
