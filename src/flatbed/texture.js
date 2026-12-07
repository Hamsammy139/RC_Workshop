// texture.js — raised diamond-plate texture applied to flat, upward-facing faces of a
// watertight mesh, keeping the mesh watertight. The face region is re-tiled with square
// cells (one lozenge per cell, alternating ±45°); the leftover border is triangulated
// with earcut, and any boundary vertices earcut drops are re-inserted so seams stay closed.
import earcut from './earcut.js';

const K = 4194304;

// Earcut that keeps every input vertex. Collinear points are removed before earcut (it would
// otherwise emit zero-area fans along straight runs) and re-inserted afterwards by splitting the
// one triangle that owns each simplified boundary edge. loops: arrays of point indices into P
// (2D [x,y]); first is outer (CCW), rest holes (CW). Returns CCW index triples.
export function earcutKeep(P, loops) {
  const simp = []; const runs = new Map(); // key a*K+b -> removed vertices between a and b
  for (const L0 of loops) {
    let L = L0.slice(); const between = new Map(); // vertex -> list of removed vertices after it
    let changed = true;
    while (changed && L.length > 3) {
      changed = false;
      for (let i = 0; i < L.length && L.length > 3; i++) {
        const a = P[L[(i - 1 + L.length) % L.length]], v = P[L[i]], b = P[L[(i + 1) % L.length]];
        const ux = v[0] - a[0], uy = v[1] - a[1], wx = b[0] - v[0], wy = b[1] - v[1];
        const lu = Math.hypot(ux, uy), lw = Math.hypot(wx, wy);
        if (lu < 1e-12 || lw < 1e-12) continue;
        if (Math.abs(ux * wy - uy * wx) <= 1e-9 * lu * lw && ux * wx + uy * wy > 0) {
          const prev = L[(i - 1 + L.length) % L.length];
          const moved = [L[i], ...(between.get(L[i]) || [])];
          between.set(prev, [...(between.get(prev) || []), ...moved]); between.delete(L[i]);
          L.splice(i, 1); i--; changed = true;
        }
      }
    }
    for (let i = 0; i < L.length; i++) { const r = between.get(L[i]); if (r && r.length) runs.set(L[i] * K + L[(i + 1) % L.length], r); }
    simp.push(L);
  }
  const flat = [], holes = [], map = [];
  // a tiny deterministic jitter breaks exact collinearity between different loops (earcut's hole
  // bridging misbehaves on it); topology is what matters, so coordinates are not moved in the output
  const jit = (i, k) => { let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b) ^ (k * 0xc2b2ae35); h ^= h >>> 13; h = Math.imul(h, 0x27d4eb2f); h ^= h >>> 16; return ((h >>> 0) / 4294967296 - 0.5) * 4e-5; };
  for (let li = 0; li < simp.length; li++) { if (li) holes.push(map.length); for (const i of simp[li]) { flat.push(P[i][0] + jit(i, 1), P[i][1] + jit(i, 2)); map.push(i); } }
  const t = earcut(flat, holes.length ? holes : null);
  const tris = [];
  for (let k = 0; k < t.length; k += 3) {
    let a = map[t[k]], b = map[t[k + 1]], c = map[t[k + 2]];
    const fa = t[k] * 2, fb = t[k + 1] * 2, fc = t[k + 2] * 2;
    const cr = (flat[fb] - flat[fa]) * (flat[fc + 1] - flat[fa + 1]) - (flat[fb + 1] - flat[fa + 1]) * (flat[fc] - flat[fa]);
    if (cr === 0) continue;
    if (cr < 0) [b, c] = [c, b];
    tris.push([a, b, c]);
  }
  const E = new Map();
  const setE = (ti) => { const tr = tris[ti]; for (let e = 0; e < 3; e++) E.set(tr[e] * K + tr[(e + 1) % 3], ti); };
  tris.forEach((_, i) => setE(i));
  for (const [key, run] of runs) {
    const a = Math.floor(key / K), b = key % K;
    const ti = E.get(key); if (ti === undefined) continue;
    const tr = tris[ti]; const e = tr.findIndex((v, k) => v === a && tr[(k + 1) % 3] === b); if (e < 0) continue;
    const c = tr[(e + 2) % 3]; const chain = [a, ...run, b];
    tris[ti] = [chain[0], chain[1], c]; setE(ti);
    for (let q = 1; q < chain.length - 1; q++) { tris.push([chain[q], chain[q + 1], c]); setE(tris.length - 1); }
  }
  return tris;
}

function pointInLoop(pt, L) { // L: array of [x,y]
  let ins = false;
  for (let i = 0, j = L.length - 1; i < L.length; j = i++) {
    const a = L[i], b = L[j];
    if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < ((b[0] - a[0]) * (pt[1] - a[1])) / (b[1] - a[1]) + a[0]) ins = !ins;
  }
  return ins;
}
function loopArea(L) { let s = 0; for (let i = 0; i < L.length; i++) { const p = L[i], q = L[(i + 1) % L.length]; s += p[0] * q[1] - q[0] * p[1]; } return s / 2; }
function segDist2(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay; const l2 = dx * dx + dy * dy; let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t));
  const x = ax + t * dx - px, y = ay + t * dy - py; return x * x + y * y;
}

// Apply diamond plate to all +Z faces lying at height z (± tol) within an optional xy clip box.
// mesh: { pos: Float64Array, idx: Uint32Array }. Returns a new mesh (or the input if nothing to do).
// Every attempt is validated (all boundary edges must be reproduced); on failure it retries with
// only the largest cell island, then with other grid offsets, and finally leaves the face smooth.
export function diamondPlate(mesh, z, opt = {}) {
  const pitch = opt.pitch || 3, h = opt.height || 0.4, margin = opt.margin ?? 0.6, tol = 1e-5;
  const clip = opt.clip || null; // {x0,x1,y0,y1}
  // v0.4 weld keep-off polylines: [{pts: [[x, y], …], r}] — cells within r (+ half a cell) of a bead are dropped
  const keepOff = opt.keepOff && opt.keepOff.length ? opt.keepOff.map((k) => { const pad = k.r + pitch; let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const p of k.pts) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); d = Math.max(d, p[1]); } return { ...k, bb: [a - pad, b + pad, c - pad, d + pad] }; }) : null;
  let dropped = 0;
  const pos = mesh.pos, idx = mesh.idx;
  // 1. select faces
  const sel = new Uint8Array(idx.length / 3);
  for (let t = 0; t < idx.length / 3; t++) {
    const a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
    if (Math.abs(pos[a * 3 + 2] - z) > tol || Math.abs(pos[b * 3 + 2] - z) > tol || Math.abs(pos[c * 3 + 2] - z) > tol) continue;
    const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1];
    if (ux * vy - uy * vx <= 0) continue; // must face up
    if (clip) { const cx = (pos[a * 3] + pos[b * 3] + pos[c * 3]) / 3, cy = (pos[a * 3 + 1] + pos[b * 3 + 1] + pos[c * 3 + 1]) / 3; if (cx < clip.x0 || cx > clip.x1 || cy < clip.y0 || cy > clip.y1) continue; }
    sel[t] = 1;
  }
  // 2. boundary loops of the selected set
  const E = new Map();
  for (let t = 0; t < sel.length; t++) if (sel[t]) for (let e = 0; e < 3; e++) { const a = idx[t * 3 + e], b = idx[t * 3 + (e + 1) % 3]; E.set(a * K + b, 1); }
  const next = new Map();
  for (const k of E.keys()) { const a = Math.floor(k / K), b = k % K; if (!E.has(b * K + a)) { if (!next.has(a)) next.set(a, []); next.get(a).push(b); } }
  if (!next.size) return mesh;
  const loops = []; const usedE = new Set();
  for (const [a0, outs] of next) for (const b0 of outs) {
    if (usedE.has(a0 * K + b0)) continue;
    const loop = [a0]; let a = a0, b = b0; let guard = 0;
    while (guard++ < 1e6) {
      usedE.add(a * K + b); if (b === a0) break; loop.push(b);
      const cands = (next.get(b) || []).filter((c) => !usedE.has(b * K + c));
      if (!cands.length) break; a = b; b = cands[0];
    }
    if (loop.length >= 3) loops.push(loop);
  }
  // 3. 2D working set (region)
  const P0 = []; const vid2 = new Map();
  const gid = (vi) => { if (!vid2.has(vi)) { vid2.set(vi, P0.length); P0.push([pos[vi * 3], pos[vi * 3 + 1]]); } return vid2.get(vi); };
  const L2 = loops.map((l) => l.map(gid));
  const geo = L2.map((l) => l.map((i) => P0[i]));
  const outers = [], holes = [];
  L2.forEach((l, i) => (loopArea(geo[i]) > 0 ? outers : holes).push(i));
  const edges = []; for (const g of geo) for (let i = 0; i < g.length; i++) edges.push([g[i], g[(i + 1) % g.length]]);
  let mnx = Infinity, mny = Infinity, mxx = -Infinity, mxy = -Infinity;
  for (const p of P0) { mnx = Math.min(mnx, p[0]); mny = Math.min(mny, p[1]); mxx = Math.max(mxx, p[0]); mxy = Math.max(mxy, p[1]); }
  const insideRegion = (pt) => { let c = 0; for (const oi of outers) if (pointInLoop(pt, geo[oi])) c++; for (const hi of holes) if (pointInLoop(pt, geo[hi])) c--; return c > 0; };
  const B = pitch * 2, rows = new Map();
  for (const e of edges) { const y0 = Math.floor((Math.min(e[0][1], e[1][1]) - margin - pitch) / B), y1 = Math.floor((Math.max(e[0][1], e[1][1]) + margin + pitch) / B); for (let r = y0; r <= y1; r++) { if (!rows.has(r)) rows.set(r, []); rows.get(r).push(e); } }

  const attempt = (fx, fy, largestOnly) => {
    dropped = 0;
    const P = P0.slice();
    const ox = pitch * fx, oy = pitch * fy;
    const i0 = Math.floor((mnx - ox) / pitch), i1 = Math.ceil((mxx - ox) / pitch), j0 = Math.floor((mny - oy) / pitch), j1 = Math.ceil((mxy - oy) / pitch);
    const ck = (i, j) => i * 100003 + j, dec = (c) => { const i = Math.floor((c + 50001) / 100003); return [i, c - i * 100003]; };
    let cells = new Set();
    const reach2 = ((pitch / 2) * Math.SQRT2 + margin) ** 2;
    for (let j = j0; j < j1; j++) {
      const cy = oy + (j + 0.5) * pitch; const cand = rows.get(Math.floor(cy / B)) || [];
      for (let i = i0; i < i1; i++) {
        const cx = ox + (i + 0.5) * pitch;
        if (!insideRegion([cx, cy])) continue;
        let ok = true;
        for (const e of cand) if (segDist2(cx, cy, e[0][0], e[0][1], e[1][0], e[1][1]) < reach2) { ok = false; break; }
        if (ok && keepOff) for (const k of keepOff) { if (cx < k.bb[0] || cx > k.bb[1] || cy < k.bb[2] || cy > k.bb[3]) continue; const rr = (k.r + (pitch / 2) * Math.SQRT2) ** 2; for (let q = 0; q < k.pts.length - 1 && ok; q++) if (segDist2(cx, cy, k.pts[q][0], k.pts[q][1], k.pts[q + 1][0], k.pts[q + 1][1]) < rr) ok = false; if (!ok) { dropped++; break; } }
        if (ok) cells.add(ck(i, j));
      }
    }
    // remove diagonal pinches (two cells touching only at a corner) until none remain
    for (let pass = 0; pass < 10000; pass++) {
      let changed = false;
      for (const c of [...cells]) {
        const [i, j] = dec(c);
        for (const [di, dj] of [[1, 1], [1, -1]]) if (cells.has(ck(i + di, j + dj)) && !cells.has(ck(i + di, j)) && !cells.has(ck(i, j + dj))) { cells.delete(c); changed = true; break; }
      }
      if (!changed) break;
    }
    if (largestOnly && cells.size) { // keep the largest 4-connected island
      const seen = new Set(); let best = null;
      for (const c of cells) {
        if (seen.has(c)) continue; const comp = [c]; seen.add(c);
        for (let q = 0; q < comp.length; q++) { const [i, j] = dec(comp[q]); for (const n of [ck(i + 1, j), ck(i - 1, j), ck(i, j + 1), ck(i, j - 1)]) if (cells.has(n) && !seen.has(n)) { seen.add(n); comp.push(n); } }
        if (!best || comp.length > best.length) best = comp;
      }
      cells = new Set(best);
    }
    if (!cells.size) return null;
    // cell corners & boundary loops of the cell set
    const cornerId = new Map();
    const corner = (i, j) => { const k = ck(i, j); if (!cornerId.has(k)) { cornerId.set(k, P.length); P.push([ox + i * pitch, oy + j * pitch]); } return cornerId.get(k); };
    const cellList = [...cells].map(dec);
    const CE = new Set();
    for (const [i, j] of cellList) { const v = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)]; for (let e = 0; e < 4; e++) CE.add(v[e] * K + v[(e + 1) % 4]); }
    const cnext = new Map();
    for (const k of CE) { const a = Math.floor(k / K), b = k % K; if (!CE.has(b * K + a)) { if (cnext.has(a)) return null; cnext.set(a, b); } }
    const cLoops = []; const seen = new Set();
    for (const a0 of cnext.keys()) {
      if (seen.has(a0)) continue; const l = []; let a = a0, g = 0;
      while (!seen.has(a) && g++ < 1e7) { seen.add(a); l.push(a); a = cnext.get(a); }
      if (a !== a0) return null;
      if (l.length >= 3) cLoops.push(l);
    }
    // complement = region − cells
    const ccw = [], cw = [];
    for (const oi of outers) ccw.push(L2[oi]);
    for (const hi of holes) cw.push(L2[hi]);
    for (const l of cLoops) { const r = l.slice().reverse(); if (loopArea(l.map((i) => P[i])) > 0) cw.push(r); else ccw.push(r); }
    const ccwGeo = ccw.map((l) => l.map((i) => P[i]));
    const assign = ccw.map(() => []);
    for (const hl of cw) {
      const pt = P[hl[0]]; let best = -1, ba = Infinity;
      ccw.forEach((l, k) => { if (pointInLoop(pt, ccwGeo[k])) { const a = Math.abs(loopArea(ccwGeo[k])); if (a < ba) { ba = a; best = k; } } });
      if (best < 0) return null;
      assign[best].push(hl);
    }
    const tris2 = [];
    for (let k = 0; k < ccw.length; k++) {
      const polyLoops = [ccw[k], ...assign[k]];
      const tr = earcutKeep(P, polyLoops);
      const TE = new Set(); for (const t of tr) for (let e = 0; e < 3; e++) TE.add(t[e] * K + t[(e + 1) % 3]);
      for (const L of polyLoops) for (let i = 0; i < L.length; i++) if (!TE.has(L[i] * K + L[(i + 1) % L.length])) return null; // validation
      for (const t of tr) tris2.push(t);
    }
    return { P, cellList, corner, tris2, ox, oy };
  };
  const tries = [[0.1234567, 0.3141593, false], [0.1234567, 0.3141593, true], [0.6180339, 0.7071068, true], [0.2718282, 0.5772157, true], [0.4142136, 0.1732051, true], [0.8660254, 0.4472136, true]];
  let res = null;
  for (const [fx, fy, lo] of tries) { res = attempt(fx, fy, lo); if (res) break; }
  if (!res) { if (opt.report) opt.report.push({ z, failed: true }); return mesh; }
  const { P, cellList, corner, tris2, ox, oy } = res;
  // 4. assemble output mesh: keep unselected triangles, add flat tris (z) and lozenges
  const outPos = Array.from(pos); const outIdx = [];
  for (let t = 0; t < sel.length; t++) if (!sel[t]) outIdx.push(idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]);
  const vmap = new Map(); for (const [vi, pi] of vid2) vmap.set(pi, vi);
  const V = (pi) => { if (vmap.has(pi)) return vmap.get(pi); const id = outPos.length / 3; outPos.push(P[pi][0], P[pi][1], z); vmap.set(pi, id); return id; };
  for (const t of tris2) outIdx.push(V(t[0]), V(t[1]), V(t[2]));
  const addV = (x, y, zz) => { const id = outPos.length / 3; outPos.push(x, y, zz); return id; };
  const rL = pitch * 0.55, rS = pitch * 0.16;
  const dirs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map((d) => [d[0] / Math.SQRT2, d[1] / Math.SQRT2]);
  for (const [i, j] of cellList) {
    const S = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)].map(V);
    const cx = ox + (i + 0.5) * pitch, cy = oy + (j + 0.5) * pitch;
    const rr = ((i + j) & 1) === 0 ? [rL, rS, rL, rS] : [rS, rL, rS, rL]; // alternate lozenge direction
    const Rb = dirs.map((d, k) => addV(cx + d[0] * rr[k], cy + d[1] * rr[k], z));
    const Rt = dirs.map((d, k) => addV(cx + d[0] * rr[k], cy + d[1] * rr[k], z + h));
    for (let k = 0; k < 4; k++) {
      const k1 = (k + 1) % 4;
      outIdx.push(S[k], S[k1], Rb[k1]); outIdx.push(S[k], Rb[k1], Rb[k]);
      outIdx.push(Rb[k], Rb[k1], Rt[k1]); outIdx.push(Rb[k], Rt[k1], Rt[k]);
    }
    outIdx.push(Rt[0], Rt[1], Rt[2]); outIdx.push(Rt[0], Rt[2], Rt[3]);
  }
  if (opt.keepOffReport && dropped) opt.keepOffReport.n += dropped;
  return { pos: Float64Array.from(outPos), idx: Uint32Array.from(outIdx) };
}

// Plank texture is cut with CSG (grooves); see modules/deck.js.
