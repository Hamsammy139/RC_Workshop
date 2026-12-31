// csg.js — solid modelling kernel for the Flatbed Generator.
// BSP-tree booleans (after Evan Wallace's csg.js, MIT idea, rewritten), primitives,
// and a watertight mesher (vertex weld + T-junction repair + earcut triangulation).
// Pure JS, no DOM. Units: mm. World frame: +X forward, +Y left, +Z up.
import earcut from './earcut.js';

export const CSG_EPS = 1e-5;
const COPLANAR = 0, FRONT = 1, BACK = 2, SPANNING = 3;

// ---------- small vector helpers ----------
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function newellNormal(v) {
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0, n = v.length; i < n; i++) {
    const a = v[i], b = v[(i + 1) % n];
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const l = Math.hypot(nx, ny, nz);
  return l < 1e-14 ? null : [nx / l, ny / l, nz / l];
}

class Plane {
  constructor(n, w) { this.n = n; this.w = w; }
  static fromVerts(v) {
    const n = newellNormal(v);
    if (!n) return null;
    let w = 0; for (const p of v) w += dot3(n, p);
    return new Plane(n, w / v.length);
  }
  flipped() { return new Plane([-this.n[0], -this.n[1], -this.n[2]], -this.w); }
  // Classify polygon against this plane and push pieces.
  split(poly, cf, cb, f, b) {
    const n = this.n, w = this.w, v = poly.v, len = v.length;
    let ptype = 0; const types = new Array(len);
    for (let i = 0; i < len; i++) {
      const t = n[0] * v[i][0] + n[1] * v[i][1] + n[2] * v[i][2] - w;
      const ty = t < -CSG_EPS ? BACK : t > CSG_EPS ? FRONT : COPLANAR;
      ptype |= ty; types[i] = ty;
    }
    switch (ptype) {
      case COPLANAR: (dot3(n, poly.p.n) > 0 ? cf : cb).push(poly); break;
      case FRONT: f.push(poly); break;
      case BACK: b.push(poly); break;
      default: {
        const fv = [], bv = [];
        for (let i = 0; i < len; i++) {
          const j = (i + 1) % len, ti = types[i], tj = types[j], vi = v[i], vj = v[j];
          if (ti !== BACK) fv.push(vi);
          if (ti !== FRONT) bv.push(vi);
          if ((ti | tj) === SPANNING) {
            const d = sub3(vj, vi);
            const t = (w - dot3(n, vi)) / dot3(n, d);
            const p = lerp3(vi, vj, t);
            fv.push(p); bv.push(p);
          }
        }
        if (fv.length >= 3) f.push({ v: fv, p: poly.p });
        if (bv.length >= 3) b.push({ v: bv, p: poly.p });
      }
    }
  }
}

function flipPoly(p) { return { v: p.v.slice().reverse(), p: p.p.flipped() }; }

class Node {
  constructor(polys) { this.plane = null; this.front = null; this.back = null; this.polys = []; if (polys) this.build(polys); }
  invert() {
    // iterative to avoid deep recursion
    const stack = [this];
    while (stack.length) {
      const nd = stack.pop();
      nd.polys = nd.polys.map(flipPoly);
      if (nd.plane) nd.plane = nd.plane.flipped();
      const t = nd.front; nd.front = nd.back; nd.back = t;
      if (nd.front) stack.push(nd.front);
      if (nd.back) stack.push(nd.back);
    }
  }
  clipPolygons(polys) {
    // iterative traversal: (node, polys) work items; output collects survivors
    const out = [];
    const stack = [[this, polys]];
    while (stack.length) {
      const [nd, ps] = stack.pop();
      if (!nd.plane) { for (const p of ps) out.push(p); continue; }
      const f = [], b = [];
      for (const p of ps) nd.plane.split(p, f, b, f, b);
      if (f.length) { if (nd.front) stack.push([nd.front, f]); else for (const p of f) out.push(p); }
      if (b.length && nd.back) stack.push([nd.back, b]);
      // polygons in back with no back child are inside → removed
    }
    return out;
  }
  clipTo(bsp) {
    const stack = [this];
    while (stack.length) {
      const nd = stack.pop();
      nd.polys = bsp.clipPolygons(nd.polys);
      if (nd.front) stack.push(nd.front);
      if (nd.back) stack.push(nd.back);
    }
  }
  allPolygons() {
    const out = []; const stack = [this];
    while (stack.length) { const nd = stack.pop(); for (const p of nd.polys) out.push(p); if (nd.front) stack.push(nd.front); if (nd.back) stack.push(nd.back); }
    return out;
  }
  build(polys) {
    const stack = [[this, polys]];
    while (stack.length) {
      const [nd, ps] = stack.pop();
      if (!ps.length) continue;
      if (!nd.plane) nd.plane = pickPlane(ps);
      const f = [], b = [];
      for (const p of ps) nd.plane.split(p, nd.polys, nd.polys, f, b);
      if (f.length) { if (!nd.front) nd.front = new Node(); stack.push([nd.front, f]); }
      if (b.length) { if (!nd.back) nd.back = new Node(); stack.push([nd.back, b]); }
    }
  }
}

// Choose a splitting plane: sample a few candidates, prefer fewest splits / best balance.
function pickPlane(ps) {
  if (ps.length < 12) return ps[0].p;
  let best = ps[0].p, bestScore = Infinity;
  const step = Math.max(1, Math.floor(ps.length / 7));
  for (let k = 0; k < ps.length; k += step) {
    const pl = ps[k].p; let fr = 0, bk = 0, sp = 0;
    const sstep = Math.max(1, Math.floor(ps.length / 60));
    for (let i = 0; i < ps.length; i += sstep) {
      let ty = 0;
      for (const v of ps[i].v) { const t = dot3(pl.n, v) - pl.w; ty |= t < -CSG_EPS ? BACK : t > CSG_EPS ? FRONT : COPLANAR; }
      if (ty === SPANNING) sp++; else if (ty === FRONT) fr++; else if (ty === BACK) bk++;
    }
    const score = sp * 6 + Math.abs(fr - bk);
    if (score < bestScore) { bestScore = score; best = pl; }
  }
  return best;
}

function bboxOf(polys) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const p of polys) for (const v of p.v) for (let k = 0; k < 3; k++) { if (v[k] < mn[k]) mn[k] = v[k]; if (v[k] > mx[k]) mx[k] = v[k]; }
  return { mn, mx };
}
const boxesOverlap = (a, b, e = 1e-6) => a.mn[0] <= b.mx[0] + e && b.mn[0] <= a.mx[0] + e && a.mn[1] <= b.mx[1] + e && b.mn[1] <= a.mx[1] + e && a.mn[2] <= b.mx[2] + e && b.mn[2] <= a.mx[2] + e;
const boxesTouch = (a, b) => boxesOverlap(a, b, 1e-4);

export class Solid {
  constructor(polys = []) { this.polys = polys; this._bb = null; }
  get bbox() { return this._bb || (this._bb = bboxOf(this.polys)); }
  get empty() { return this.polys.length === 0; }
  clone() { return new Solid(this.polys.slice()); }

  static fromFaces(faces) { // faces: arrays of [x,y,z] in CCW order seen from outside
    const polys = [];
    for (const v of faces) { const p = Plane.fromVerts(v); if (p) polys.push({ v, p }); }
    return new Solid(polys);
  }

  // ----- primitives -----
  static box(x0, x1, y0, y1, z0, z1) {
    if (x0 > x1) [x0, x1] = [x1, x0];
    if (y0 > y1) [y0, y1] = [y1, y0];
    if (z0 > z1) [z0, z1] = [z1, z0];
    if (x1 - x0 < 1e-6 || y1 - y0 < 1e-6 || z1 - z0 < 1e-6) return new Solid();
    const P = (i) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
    return Solid.fromFaces([
      [P(0), P(4), P(6), P(2)], [P(1), P(3), P(7), P(5)], // -x, +x
      [P(0), P(1), P(5), P(4)], [P(2), P(6), P(7), P(3)], // -y, +y
      [P(0), P(2), P(3), P(1)], [P(4), P(5), P(7), P(6)], // -z, +z
    ]);
  }
  static boxC(cx, cy, cz, sx, sy, sz) { return Solid.box(cx - sx / 2, cx + sx / 2, cy - sy / 2, cy + sy / 2, cz - sz / 2, cz + sz / 2); }

  // Extrude a 2D region (outer loop CCW + optional hole loops) along `axis` from a0 to a1.
  // Loops are arrays of [u,v]. Axis 'z': (u,v)->(x,y); 'x': (u,v)->(y,z); 'y': (u,v)->(z,x).
  static prism(outer, holes = [], a0 = 0, a1 = 1, axis = 'z') {
    if (a0 > a1) [a0, a1] = [a1, a0];
    const map = axis === 'z' ? (u, v, a) => [u, v, a] : axis === 'x' ? (u, v, a) => [a, u, v] : (u, v, a) => [v, a, u];
    const loops = [ensureOrient(outer, true), ...holes.map((h) => ensureOrient(h, false))];
    const flat = [], holeIdx = [];
    for (let li = 0; li < loops.length; li++) { if (li) holeIdx.push(flat.length / 2); for (const p of loops[li]) flat.push(p[0], p[1]); }
    const pts = []; for (const l of loops) for (const p of l) pts.push(p);
    const tri = earcut(flat, holeIdx.length ? holeIdx : null, 2);
    const faces = [];
    for (let i = 0; i < tri.length; i += 3) {
      const a = pts[tri[i]], b = pts[tri[i + 1]], c = pts[tri[i + 2]];
      // earcut output orientation follows input; enforce CCW (top face normal +a)
      const cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (Math.abs(cr) < 1e-12) continue;
      const [A, B, C] = cr > 0 ? [a, b, c] : [a, c, b];
      faces.push([map(A[0], A[1], a1), map(B[0], B[1], a1), map(C[0], C[1], a1)]);
      faces.push([map(A[0], A[1], a0), map(C[0], C[1], a0), map(B[0], B[1], a0)]);
    }
    for (const l of loops) {
      for (let i = 0; i < l.length; i++) {
        const p = l[i], q = l[(i + 1) % l.length];
        faces.push([map(p[0], p[1], a0), map(q[0], q[1], a0), map(q[0], q[1], a1), map(p[0], p[1], a1)]);
      }
    }
    return Solid.fromFaces(faces);
  }

  // Cylinder along axis ('x','y','z') centred at c, radius r, length h (centred), n segments.
  static cylinder(axis, c, r, h, n = 24, r2 = r) {
    const ring = (rr) => { const o = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; o.push([rr * Math.cos(a), rr * Math.sin(a)]); } return o; };
    if (Math.abs(r2 - r) < 1e-9) {
      const s = Solid.prism(ring(r), [], -h / 2, h / 2, axis).translate(c[0], c[1], c[2]);
      s.cyl = { axis, c: [c[0], c[1], c[2]], r, h }; // v0.6.4: kept for the measurement PDF's hole table (not geometry)
      return s;
    }
    // frustum
    const lo = ring(r), hi = ring(r2), faces = [];
    const map = axis === 'z' ? (u, v, a) => [u, v, a] : axis === 'x' ? (u, v, a) => [a, u, v] : (u, v, a) => [v, a, u];
    faces.push(hi.map((p) => map(p[0], p[1], h / 2)));
    faces.push(lo.slice().reverse().map((p) => map(p[0], p[1], -h / 2)));
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push([map(lo[i][0], lo[i][1], -h / 2), map(lo[j][0], lo[j][1], -h / 2), map(hi[j][0], hi[j][1], h / 2), map(hi[i][0], hi[i][1], h / 2)]); }
    return Solid.fromFaces(faces).translate(c[0], c[1], c[2]);
  }

  // v0.6.4: label a hole cylinder for the measurement PDF (name, type, fastener). Geometry is untouched.
  tag(info) { this.holeInfo = info; return this; }

  // ----- transforms -----
  map(fn) {
    // fn maps a point; must be orientation-preserving (rotation/translation/positive scale)
    return new Solid(this.polys.map((p) => { const v = p.v.map(fn); return { v, p: Plane.fromVerts(v) || p.p }; }).filter((p) => p.p));
  }
  translate(dx, dy, dz) {
    if (!dx && !dy && !dz) return this;
    return new Solid(this.polys.map((p) => ({ v: p.v.map((q) => [q[0] + dx, q[1] + dy, q[2] + dz]), p: new Plane(p.p.n, p.p.w + dot3(p.p.n, [dx, dy, dz])) })));
  }
  // rotate about an axis through point o by deg degrees (right-hand rule)
  rotate(axis, deg, o = [0, 0, 0]) {
    if (!deg) return this;
    const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    const R = axis === 'x' ? (p) => [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]
      : axis === 'y' ? (p) => [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]
        : (p) => [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]];
    return this.map((p) => { const q = R([p[0] - o[0], p[1] - o[1], p[2] - o[2]]); return [q[0] + o[0], q[1] + o[1], q[2] + o[2]]; });
  }
  mirrorY() { // reflect across y=0 (flips orientation, so reverse loops)
    return new Solid(this.polys.map((p) => { const v = p.v.map((q) => [q[0], -q[1], q[2]]).reverse(); return { v, p: Plane.fromVerts(v) }; }).filter((p) => p.p));
  }

  // ----- booleans -----
  union(o) {
    if (!o || o.empty) return this; if (this.empty) return o;
    if (!boxesTouch(this.bbox, o.bbox)) return new Solid(this.polys.concat(o.polys));
    const a = new Node(this.polys), b = new Node(o.polys);
    a.clipTo(b); b.clipTo(a); b.invert(); b.clipTo(a); b.invert();
    a.build(b.allPolygons());
    return new Solid(a.allPolygons());
  }
  subtract(o) {
    if (!o || o.empty || this.empty) return this;
    if (!boxesOverlap(this.bbox, o.bbox)) return this;
    const a = new Node(this.polys), b = new Node(o.polys);
    a.invert(); a.clipTo(b); b.clipTo(a); b.invert(); b.clipTo(a); b.invert();
    a.build(b.allPolygons()); a.invert();
    return new Solid(a.allPolygons());
  }
  intersect(o) {
    if (!o || o.empty || this.empty) return new Solid();
    if (!boxesOverlap(this.bbox, o.bbox)) return new Solid();
    const a = new Node(this.polys), b = new Node(o.polys);
    a.invert(); b.clipTo(a); b.invert(); a.clipTo(b); b.clipTo(a);
    a.build(b.allPolygons()); a.invert();
    return new Solid(a.allPolygons());
  }
  // Union many solids. Disjoint clusters are concatenated; overlapping ones are merged pairwise.
  static unionAll(list) {
    const items = list.filter((s) => s && !s.empty);
    if (!items.length) return new Solid();
    // group into connected clusters by bbox contact, then fold each cluster
    const n = items.length, parent = items.map((_, i) => i);
    const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (boxesTouch(items[i].bbox, items[j].bbox)) parent[find(i)] = find(j);
    const groups = new Map();
    for (let i = 0; i < n; i++) { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(items[i]); }
    const outPolys = [];
    for (const g of groups.values()) {
      // sort by volume-ish so big pieces absorb small ones, then fold
      g.sort((a, b) => bbVol(b.bbox) - bbVol(a.bbox));
      let acc = g[0];
      for (let i = 1; i < g.length; i++) acc = acc.union(g[i]);
      for (const p of acc.polys) outPolys.push(p);
    }
    return new Solid(outPolys);
  }
  // Union of many overlapping closed solids with no coplanar faces between them (v0.5 cage tubes): each solid's
  // surface is clipped only by the trees of the solids it overlaps, so long faces aren't shredded by far-away planes.
  static unionLocal(list) {
    const items = list.filter((s) => s && !s.empty);
    if (items.length < 2) return items[0] || new Solid();
    const trees = new Array(items.length), out = [];
    const tree = (j) => trees[j] || (trees[j] = new Node(items[j].polys));
    for (let i = 0; i < items.length; i++) {
      let ps = items[i].polys;
      for (let j = 0; j < items.length && ps.length; j++) if (j !== i && boxesOverlap(items[i].bbox, items[j].bbox)) ps = tree(j).clipPolygons(ps);
      for (const p of ps) out.push(p);
    }
    return new Solid(out);
  }
  static subtractAll(base, cutters) {
    let acc = base;
    const cs = cutters.filter((c) => c && !c.empty && boxesOverlap(base.bbox, c.bbox));
    if (!cs.length) return base;
    // merge cutters first (fewer passes over the base)
    const cut = Solid.unionAll(cs);
    acc = acc.subtract(cut);
    return acc;
  }
  // v0.68.0: (this + add) - cut for a big solid that stays the same between calls. The solid's own trees are kept, its faces are
  // split only where add or cut reaches them, and nothing is rebuilt, so the time goes with the small parts.
  recut(add, cut) {
    const flip = (ps) => ps.map(flipPoly), polyHit = (p, bb) => { const b = bboxOf([p]); return boxesTouch(b, bb); };
    const clip = (ps, o) => { const t = new Node(o.polys), bb = o.bbox, near = [], out = []; for (const p of ps) (polyHit(p, bb) ? near : out).push(p); for (const p of t.clipPolygons(near)) out.push(p); return out; };
    const tree = this._tree || (this._tree = new Node(this.polys)), inv = this._inv || (this._inv = new Node(flip(this.polys)));
    let base = this.polys;
    if (cut && !cut.empty) base = flip(clip(flip(base), cut)).concat(inv.clipPolygons(flip(inv.clipPolygons(cut.polys))));
    if (!add || add.empty) return new Solid(base);
    const g = cut ? add.subtract(cut) : add; // cut out of the parts first, so the kept trees serve both steps
    return new Solid(clip(base, g).concat(flip(tree.clipPolygons(flip(tree.clipPolygons(g.polys))))));
  }
  splitByPlane(axis, at) { // returns [below, above]
    const k = { x: 0, y: 1, z: 2 }[axis], bb = this.bbox, pad = 10;
    const lo = [bb.mn[0] - pad, bb.mn[1] - pad, bb.mn[2] - pad], hi = [bb.mx[0] + pad, bb.mx[1] + pad, bb.mx[2] + pad];
    const loHi = hi.slice(); loHi[k] = at; const hiLo = lo.slice(); hiLo[k] = at;
    const A = Solid.box(lo[0], loHi[0], lo[1], loHi[1], lo[2], loHi[2]);
    const B = Solid.box(hiLo[0], hi[0], hiLo[1], hi[1], hiLo[2], hi[2]);
    return [this.intersect(A), this.intersect(B)];
  }

  toMesh() { return polysToMesh(this.polys); }
}
const bbVol = (b) => (b.mx[0] - b.mn[0]) * (b.mx[1] - b.mn[1]) * (b.mx[2] - b.mn[2]);

function signedArea2(l) { let a = 0; for (let i = 0; i < l.length; i++) { const p = l[i], q = l[(i + 1) % l.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
function ensureOrient(loop, ccw) { const a = signedArea2(loop); return (a > 0) === ccw ? loop : loop.slice().reverse(); }
export { signedArea2, ensureOrient };

// ---------- 2D helpers ----------
export function roundRect(x0, x1, y0, y1, r, seg = 6) {
  r = Math.max(0, Math.min(r, (x1 - x0) / 2 - 1e-3, (y1 - y0) / 2 - 1e-3));
  if (r < 0.05) return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const out = [];
  const corner = (cx, cy, a0) => { for (let i = 0; i <= seg; i++) { const a = a0 + (i / seg) * Math.PI / 2; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
  corner(x1 - r, y0 + r, -Math.PI / 2); corner(x1 - r, y1 - r, 0); corner(x0 + r, y1 - r, Math.PI / 2); corner(x0 + r, y0 + r, Math.PI);
  return out;
}

// ---------- watertight mesher ----------
// Returns { pos: Float64Array(3n), idx: Uint32Array(3t), watertight, openEdges }
export function polysToMesh(polys) {
  // 1. weld
  const verts = []; const grid = new Map(); const Q = 1e-3, TOL2 = 1e-8; // weld within 0.0001 mm
  const key = (i, j, k) => i * 73856093 ^ j * 19349663 ^ k * 83492791;
  function vid(p) {
    const i = Math.floor(p[0] / Q), j = Math.floor(p[1] / Q), k = Math.floor(p[2] / Q);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const L = grid.get(key(i + a, j + b, k + c)); if (!L) continue;
      for (const id of L) { const q = verts[id]; const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2]; if (dx * dx + dy * dy + dz * dz < TOL2) return id; }
    }
    const id = verts.length; verts.push(p); const kk = key(i, j, k); let L = grid.get(kk); if (!L) grid.set(kk, (L = [])); L.push(id); return id;
  }
  let loops = [];
  for (const p of polys) {
    const l = [];
    for (const v of p.v) { const id = vid(v); if (l.length === 0 || l[l.length - 1] !== id) l.push(id); }
    while (l.length > 1 && l[0] === l[l.length - 1]) l.pop();
    if (l.length < 3) continue;
    pushLoops(loops, l, verts);
  }
  // 2. T-junction repair (iterate); then merge near-duplicate vertices that sit on open edges
  // (BSP splits on slanted faces can leave twins ~1e-4 mm apart) and repair again.
  for (let round = 0; round < 3; round++) {
    for (let iter = 0; iter < 5; iter++) { if (!tjunctionPass(loops, verts)) break; }
    const E = new Map(); const K = 4194304; // edge → use count (a folded sliver shows up as 2 one way, 1 back)
    for (const L of loops) for (let i = 0; i < L.l.length; i++) { const k = L.l[i] * K + L.l[(i + 1) % L.l.length]; E.set(k, (E.get(k) || 0) + 1); }
    const open = new Set();
    for (const [k, c] of E) { const a = Math.floor(k / K), b = k % K; if ((E.get(b * K + a) || 0) !== c) { open.add(a); open.add(b); } }
    if (!open.size) break;
    const ids = [...open], remap = new Map();
    for (let i = 0; i < ids.length; i++) {
      if (remap.has(ids[i])) continue; const p = verts[ids[i]];
      for (let j = i + 1; j < ids.length; j++) { if (remap.has(ids[j])) continue; const q = verts[ids[j]]; if ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2 < 4e-6) remap.set(ids[j], ids[i]); }
    }
    if (!remap.size) break;
    const next = [];
    for (const L of loops) {
      const l = []; for (const v of L.l) { const w = remap.get(v) ?? v; if (!l.length || l[l.length - 1] !== w) l.push(w); }
      while (l.length > 1 && l[0] === l[l.length - 1]) l.pop();
      if (l.length >= 3) pushLoops(next, l, verts);
    }
    loops = next;
  }
  // T-repair can pinch a loop too: split any loop that revisits a vertex before triangulating
  { const fin = []; for (const L of loops) { if (new Set(L.l).size === L.l.length) fin.push(L); else pushLoops(fin, L.l, verts); } loops = fin; }
  // 3. triangulate. BSP pieces are convex; T-repair adds collinear points, which earcut would
  // drop (re-opening the seam), so use an ear-clipper that keeps every vertex.
  const idx = [];
  for (const { l, n } of loops) triangulateConvex(l, verts, n, idx);
  const pos = new Float64Array(verts.length * 3);
  verts.forEach((v, i) => { pos[i * 3] = v[0]; pos[i * 3 + 1] = v[1]; pos[i * 3 + 2] = v[2]; });
  let chk = checkWatertight(idx, verts.length);
  // 4. last resort (v0.3): close tiny sliver holes (≤ 6 edges, < 0.01 mm² of area) left by BSP round-off,
  // e.g. two vertices 0.001 mm apart plus a third a few mm away. Runs only on a mesh that is still open,
  // so meshes that were already closed are untouched.
  if (chk.open) {
    // 4a. weld twins (< 0.002 mm) that sit on open edges after triangulation, drop collapsed triangles
    const K = 4194304, E = new Map();
    for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const k = idx[t + e] * K + idx[t + (e + 1) % 3]; E.set(k, (E.get(k) || 0) + 1); }
    const open = new Set(); for (const [k, c] of E) { const a = Math.floor(k / K), b = k % K; if ((E.get(b * K + a) || 0) !== c) { open.add(a); open.add(b); } }
    const ids = [...open], remap = new Map();
    if (ids.length <= 400) for (let i = 0; i < ids.length; i++) {
      if (remap.has(ids[i])) continue; const p = verts[ids[i]];
      for (let j = i + 1; j < ids.length; j++) { if (remap.has(ids[j])) continue; const q = verts[ids[j]]; if ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2 < 4e-6) remap.set(ids[j], ids[i]); }
    }
    if (remap.size) {
      const out = [];
      for (let t = 0; t < idx.length; t += 3) { const a = remap.get(idx[t]) ?? idx[t], b = remap.get(idx[t + 1]) ?? idx[t + 1], c = remap.get(idx[t + 2]) ?? idx[t + 2]; if (a !== b && b !== c && a !== c) out.push(a, b, c); }
      const c2 = checkWatertight(out, verts.length);
      if (c2.open < chk.open) { idx.length = out.length; for (let i = 0; i < out.length; i++) idx[i] = out[i]; chk = c2; }
    }
    // 4b. close tiny sliver holes
    if (chk.open && closeSliverHoles(idx, verts)) chk = checkWatertight(idx, verts.length);
  }
  return { pos, idx: Uint32Array.from(idx), watertight: chk.open === 0, openEdges: chk.open };
}
function closeSliverHoles(idx, verts) {
  const K = 4194304, E = new Map();
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const k = idx[t + e] * K + idx[t + (e + 1) % 3]; E.set(k, (E.get(k) || 0) + 1); }
  const next = new Map(), bad = new Set();
  for (const [k, c] of E) {
    const a = Math.floor(k / K), b = k % K;
    if (c === 1 && !E.has(b * K + a)) { if (next.has(a)) bad.add(a); next.set(a, b); }
  }
  let added = false; const seen = new Set();
  for (const a0 of next.keys()) {
    if (seen.has(a0) || bad.has(a0)) continue;
    const loop = [a0]; let v = next.get(a0), ok = true;
    while (v !== a0) { if (v == null || bad.has(v) || loop.length > 6 || loop.includes(v)) { ok = false; break; } loop.push(v); v = next.get(v); }
    for (const q of loop) seen.add(q);
    if (!ok || loop.length < 3) continue;
    const n = newellAreaVec(loop.map((i) => verts[i]));
    if (Math.hypot(n[0], n[1], n[2]) >= 0.01) continue;
    for (let i = 1; i < loop.length - 1; i++) idx.push(loop[0], loop[i + 1], loop[i]);
    added = true;
  }
  return added;
}
function triangulateConvex(l0, verts, n, out) {
  const l = l0.slice();
  const nl = Math.hypot(n[0], n[1], n[2]); n = [n[0] / nl, n[1] / nl, n[2] / nl];
  const area = (a, b, c) => { const A = verts[a], B = verts[b], C = verts[c]; const u = sub3(B, A), v = sub3(C, A); return dot3(cross3(u, v), n); };
  let guard = l.length * l.length + 10;
  while (l.length > 3 && guard-- > 0) {
    // best ear = largest positive area (keeps triangles well shaped)
    let bi = -1, ba = 1e-12;
    for (let i = 0; i < l.length; i++) {
      const ip = (i - 1 + l.length) % l.length, inx = (i + 1) % l.length;
      const a = area(l[ip], l[i], l[inx]);
      if (a <= ba) continue;
      // reject ears whose triangle touches any other vertex (collinear points on the diagonal)
      let ok = true;
      for (let j = 0; j < l.length && ok; j++) {
        if (j === ip || j === i || j === inx) continue;
        const v = l[j];
        if (v === l[ip] || v === l[i] || v === l[inx]) continue;
        if (area(l[ip], l[i], v) >= -1e-9 && area(l[i], l[inx], v) >= -1e-9 && area(l[inx], l[ip], v) >= -1e-9) ok = false;
      }
      if (ok) { ba = a; bi = i; }
    }
    if (bi < 0) { // numerically awkward remainder: fan it so every boundary edge is kept (may add slivers)
      let best = 0, bd = -Infinity;
      for (let i = 0; i < l.length; i++) { const a = area(l[(i - 1 + l.length) % l.length], l[i], l[(i + 1) % l.length]); if (a > bd) { bd = a; best = i; } }
      const r0 = l.slice(best).concat(l.slice(0, best));
      if (r0.some((v, i) => i > 1 && Math.abs(area(r0[0], r0[i - 1], v)) > 1e-12)) for (let i = 1; i < r0.length - 1; i++) out.push(r0[0], r0[i], r0[i + 1]);
      return;
    }
    out.push(l[(bi - 1 + l.length) % l.length], l[bi], l[(bi + 1) % l.length]);
    l.splice(bi, 1);
  }
  if (l.length === 3 && area(l[0], l[1], l[2]) > 1e-12) out.push(l[0], l[1], l[2]);
}
// Split a loop at revisited vertices into simple sub-loops (a pinched "needle" A,B,A,C cancels out
// entirely), then keep the sub-loops that have area and aren't slivers.
function pushLoops(out, l, verts) {
  const subs = [], stack = [], at = new Map();
  for (const v of l) {
    if (at.has(v)) { const k = at.get(v); const tail = stack.splice(k + 1); for (const u of tail) at.delete(u); subs.push([v, ...tail]); }
    else { at.set(v, stack.length); stack.push(v); }
  }
  subs.push(stack);
  for (const sl of subs) {
    if (sl.length < 3) continue;
    const v = sl.map((i) => verts[i]); const n = newellAreaVec(v);
    if (Math.hypot(n[0], n[1], n[2]) < 1e-9 || isSliver(v)) continue; // T-junction repair closes the gap
    out.push({ l: sl, n });
  }
}
// A loop whose points all lie within 1e-5 mm of one line is a zero-width sliver from BSP splitting.
function isSliver(v) {
  let a = v[0], b = v[0], d = -1;
  for (const p of v) { const q = (p[0] - a[0]) ** 2 + (p[1] - a[1]) ** 2 + (p[2] - a[2]) ** 2; if (q > d) { d = q; b = p; } }
  let c = b; d = -1;
  for (const p of v) { const q = (p[0] - b[0]) ** 2 + (p[1] - b[1]) ** 2 + (p[2] - b[2]) ** 2; if (q > d) { d = q; c = p; } }
  const u = sub3(c, b), L = Math.hypot(u[0], u[1], u[2]); if (L < 1e-9) return true;
  for (const p of v) { const w = sub3(p, b); const cr = cross3(u, w); if (Math.hypot(cr[0], cr[1], cr[2]) / L > 1e-5) return false; }
  return true;
}
function newellAreaVec(v) {
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0, n = v.length; i < n; i++) { const a = v[i], b = v[(i + 1) % n]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
  return [nx / 2, ny / 2, nz / 2];
}
function tjunctionPass(loops, verts) {
  const K = 4194304; // 2^22
  // v0.6 (O2): "does the reverse edge exist" from a sorted typed array (same answers as the old Map, much faster)
  let ne = 0; for (const L of loops) ne += L.l.length;
  const keys = new Float64Array(ne); let w = 0;
  for (const L of loops) { const l = L.l; for (let i = 0; i < l.length; i++) keys[w++] = l[i] * K + l[(i + 1) % l.length]; }
  keys.sort();
  const has = (k) => { let lo = 0, hi = ne - 1; while (lo <= hi) { const mid = (lo + hi) >> 1, v = keys[mid]; if (v === k) return true; if (v < k) lo = mid + 1; else hi = mid - 1; } return false; };
  const unmatched = [];
  for (let li = 0; li < loops.length; li++) { const l = loops[li].l; for (let i = 0; i < l.length; i++) { const a = l[i], b = l[(i + 1) % l.length]; if (!has(b * K + a)) unmatched.push([li, i, a, b]); } }
  if (!unmatched.length) return 0;
  // candidate vertices: endpoints of unmatched edges
  const cand = new Set(); for (const u of unmatched) { cand.add(u[2]); cand.add(u[3]); }
  const cv = [...cand];
  // spatial grid of candidates
  const C = 2.0; const g = new Map(); // v0.6: small-integer cell keys (same cells, same order) instead of strings
  const gk = (i, j, k) => (i >= -511 && i <= 511 && j >= -511 && j <= 511 && k >= -511 && k <= 511 ? ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512) : `${i},${j},${k}`);
  for (const id of cv) { const p = verts[id]; const k = gk(Math.floor(p[0] / C), Math.floor(p[1] / C), Math.floor(p[2] / C)); let L = g.get(k); if (!L) g.set(k, (L = [])); L.push(id); }
  const inserts = new Map(); // loopIndex -> Map(edgeIndex -> [ids sorted])
  let count = 0;
  for (const [li, ei, a, b] of unmatched) {
    const A = verts[a], B = verts[b]; const d = sub3(B, A); const len2 = dot3(d, d); if (len2 < 1e-12) continue;
    const len = Math.sqrt(len2); const found = [];
    const steps = Math.ceil(len / C) + 1; const seen = new Set();
    for (let s = 0; s <= steps; s++) {
      const t = s / steps; const p = [A[0] + d[0] * t, A[1] + d[1] * t, A[2] + d[2] * t];
      const ci = Math.floor(p[0] / C), cj = Math.floor(p[1] / C), ck = Math.floor(p[2] / C);
      for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
        const k = gk(ci + x, cj + y, ck + z); if (seen.has(k)) continue; seen.add(k);
        const L = g.get(k); if (!L) continue;
        for (const id of L) {
          if (id === a || id === b) continue;
          const P = verts[id]; const ap = sub3(P, A); const tt = dot3(ap, d) / len2;
          if (tt <= 1e-7 || tt >= 1 - 1e-7) continue;
          const q = [A[0] + d[0] * tt - P[0], A[1] + d[1] * tt - P[1], A[2] + d[2] * tt - P[2]];
          if (dot3(q, q) < 1e-8) found.push([tt, id]);
        }
      }
    }
    if (found.length) {
      found.sort((x, y) => x[0] - y[0]);
      const ids = []; for (const f of found) if (!ids.includes(f[1])) ids.push(f[1]);
      if (!inserts.has(li)) inserts.set(li, new Map());
      inserts.get(li).set(ei, ids); count += ids.length;
    }
  }
  for (const [li, m] of inserts) {
    const l = loops[li].l, nl = [];
    for (let i = 0; i < l.length; i++) { nl.push(l[i]); const ins = m.get(i); if (ins) for (const id of ins) nl.push(id); }
    loops[li].l = nl;
  }
  return count;
}
// v0.6 (O2): counts the same thing as before (distinct directed edges whose use count differs from the reverse
// edge's) with a typed-array sort instead of a Map of heap-number keys: several times faster on big meshes.
// v0.63.0: how many pieces a mesh is in (triangles joined through shared vertices; slivers under 20 mm³ don't count)
export function meshPieces({ pos, idx }) {
  const p = new Int32Array(pos.length / 3).map((_, i) => i), top = (a) => { while (p[a] !== a) { p[a] = p[p[a]]; a = p[a]; } return a; };
  for (let i = 0; i < idx.length; i += 3) { const a = top(idx[i]); p[top(idx[i + 1])] = a; p[top(idx[i + 2])] = a; }
  const vol = new Map();
  for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], k = top(idx[i]);
    vol.set(k, (vol.get(k) || 0) + (pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c])) / 6); }
  return [...vol.values()].filter((v) => v > 20).length; // an inner void is negative
}
export function checkWatertight(idx, nv) {
  const K = 4194304, n = idx.length, key = new Float64Array(n);
  for (let t = 0, j = 0; t < n; t += 3) { const a = idx[t], b = idx[t + 1], c = idx[t + 2]; key[j++] = a * K + b; key[j++] = b * K + c; key[j++] = c * K + a; }
  key.sort();
  const uk = new Float64Array(n), uc = new Int32Array(n); let m = 0;
  for (let i = 0; i < n; i++) { if (m && uk[m - 1] === key[i]) uc[m - 1]++; else { uk[m] = key[i]; uc[m] = 1; m++; } }
  const find = (k) => { let lo = 0, hi = m - 1; while (lo <= hi) { const mid = (lo + hi) >> 1, v = uk[mid]; if (v === k) return uc[mid]; if (v < k) lo = mid + 1; else hi = mid - 1; } return 0; };
  let open = 0;
  for (let i = 0; i < m; i++) { const k = uk[i], a = Math.floor(k / K), b = k - a * K; if (find(b * K + a) !== uc[i]) open++; }
  return { open };
}

// ---------- mesh utilities ----------
export function meshProps(m) {
  const { pos, idx } = m; let V = 0, cx = 0, cy = 0, cz = 0, A = 0;
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { const v = pos[i + k]; if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v; }
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ax = pos[a], ay = pos[a + 1], az = pos[a + 2], bx = pos[b], by = pos[b + 1], bz = pos[b + 2], qx = pos[c], qy = pos[c + 1], qz = pos[c + 2];
    const v = (ax * (by * qz - bz * qy) - ay * (bx * qz - bz * qx) + az * (bx * qy - by * qx)) / 6;
    const ux = bx - ax, uy = by - ay, uz = bz - az, wx = qx - ax, wy = qy - ay, wz = qz - az;
    A += 0.5 * Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx);
    V += v; cx += v * (ax + bx + qx) / 4; cy += v * (ay + by + qy) / 4; cz += v * (az + bz + qz) / 4;
  }
  return { volume: V, area: A, centroid: V ? [cx / V, cy / V, cz / V] : [0, 0, 0], bbox: { mn, mx }, tris: idx.length / 3 };
}
export function transformMesh(m, fn) {
  const pos = new Float64Array(m.pos.length);
  for (let i = 0; i < pos.length; i += 3) { const q = fn([m.pos[i], m.pos[i + 1], m.pos[i + 2]]); pos[i] = q[0]; pos[i + 1] = q[1]; pos[i + 2] = q[2]; }
  return { ...m, pos };
}
