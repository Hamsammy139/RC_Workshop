/* ============================================================
   GEAR CORE -- pure geometry, no DOM.
   params -> {mesh, outline, metrics}. Shared by the page and the
   node test harness (module.exports at the bottom).

   Tooth profiles are generated the way a hob cuts them: a straight-
   sided rack cutter (with a rounded tip corner) rolls on the pitch
   circle, and every point of the cutter outline is mapped to the one
   gear position where its normal passes through the pitch point.
   That single rule yields the involute flank, the trochoid root
   fillet and any undercut in one pass; the loop the undercut makes
   is then trimmed away.

   Unlike the older tools (additive overlapping solids), everything
   here is built as ONE watertight manifold with shared vertices, so
   the STEP writer can turn it into a valid solid B-rep.
   ============================================================ */
"use strict";
const GearCore = (function () {
  const TAU = Math.PI * 2;
  const inv = a => Math.tan(a) - a;
  function invInverse(v) {
    if (v <= 0) return 0;
    let a = Math.cbrt(3 * v);
    for (let i = 0; i < 50; i++) {
      const t = Math.tan(a), f = t - a - v, df = t * t;
      if (df < 1e-15) break;
      const da = f / df; a -= da; if (a <= 0) a = 1e-6;
      if (Math.abs(da) < 1e-15) break;
    }
    return a;
  }

  /* ---------- tooth system ---------- */
  function toothSystem(p) {
    const mn = p.m, an = p.alpha * Math.PI / 180, beta = (p.beta || 0) * Math.PI / 180;
    const at = Math.atan(Math.tan(an) / Math.cos(beta));
    return { mn, an, beta, at, mt: mn / Math.cos(beta), ha: p.ha, hf: p.hf, rho: p.rho };
  }
  function xMin(sys, z) { return sys.ha - z * Math.sin(sys.at) ** 2 / (2 * Math.cos(sys.beta)); }

  /* analytic transverse arc tooth thickness of an external, rack-generated tooth at radius r */
  function thicknessAt(sys, z, x, j, r) {
    const R = z * sys.mt / 2, rb = R * Math.cos(sys.at);
    const s0 = sys.mt * Math.PI / 2 + 2 * x * sys.mn * Math.tan(sys.at) - 2 * j;
    const rr = Math.max(r, rb);
    const ar = Math.acos(Math.min(1, rb / rr));
    return 2 * rr * (s0 / (2 * R) + inv(sys.at) - inv(ar));
  }

  function meshCalc(sys, z1, x1, z2, x2, internal) {
    const A = sys.at, tn = Math.tan(sys.an);
    let invw, a0;
    if (!internal) { invw = inv(A) + 2 * tn * (x1 + x2) / (z1 + z2); a0 = sys.mt * (z1 + z2) / 2; }
    else { invw = inv(A) + 2 * tn * (x2 - x1) / (z2 - z1); a0 = sys.mt * (z2 - z1) / 2; }
    const aw_ang = invInverse(invw);
    const aw = a0 * Math.cos(A) / Math.cos(aw_ang);
    const k = internal ? 0 : Math.max(0, (x1 + x2) - (aw - a0) / sys.mn);
    return { alphaW: aw_ang, aw, a0, k, ratio: z2 / z1 };
  }
  function contactRatio(sys, ra1, rb1, ra2, rb2, aw, alphaW, internal) {
    const pb = Math.PI * sys.mt * Math.cos(sys.at);
    const t1 = Math.sqrt(Math.max(0, ra1 * ra1 - rb1 * rb1)), t2 = Math.sqrt(Math.max(0, ra2 * ra2 - rb2 * rb2));
    return internal ? (t1 - t2 + aw * Math.sin(alphaW)) / pb : (t1 + t2 - aw * Math.sin(alphaW)) / pb;
  }

  /* ---------- 2D helpers ---------- */
  function segInt(p, q, r, s) {
    const d1x = q[0] - p[0], d1y = q[1] - p[1], d2x = s[0] - r[0], d2y = s[1] - r[1];
    const den = d1x * d2y - d1y * d2x;
    if (Math.abs(den) < 1e-18) return null;
    const t = ((r[0] - p[0]) * d2y - (r[1] - p[1]) * d2x) / den;
    const u = ((r[0] - p[0]) * d1y - (r[1] - p[1]) * d1x) / den;
    if (t > 1e-9 && t < 1 - 1e-9 && u > 1e-9 && u < 1 - 1e-9) return [p[0] + t * d1x, p[1] + t * d1y];
    return null;
  }
  function removeLoops(P) {
    for (let guard = 0; guard < 50; guard++) {
      let hit = null;
      outer: for (let i = 0; i < P.length - 3; i++) {
        for (let j = P.length - 2; j >= i + 2; j--) {
          const q = segInt(P[i], P[i + 1], P[j], P[j + 1]);
          if (q) { hit = [i, j, q]; break outer; }
        }
      }
      if (!hit) break;
      const [i, j, q] = hit;
      P = P.slice(0, i + 1).concat([q], P.slice(j + 1));
    }
    return P;
  }
  function dedupe(P, eps) {
    const out = [P[0]];
    for (let i = 1; i < P.length; i++) {
      const a = out[out.length - 1], b = P[i];
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) > eps) out.push(b);
    }
    return out;
  }
  function polyArea(P) { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }

  /* ---------- rack generation of one half tooth-space ----------
     Returns points in a frame where the tooth space is centred on +y;
     this half lies at x >= 0, running from the root centre to rTip. */
  function halfSpace(sys, z, x, j, haC, hfC, rhoC, rTip, res) {
    const R = z * sys.mt / 2, A = sys.at, tA = Math.tan(A), cA = Math.cos(A), sA = Math.sin(A), mn = sys.mn;
    const c = Math.PI * sys.mt / 4 + j;            // cutter half-width at its reference line
    const hCut = hfC * mn;                          // cutter tip depth below reference line
    const rhoMax = Math.max(0, (c - hCut * tA) / (1 / cA - tA));
    let rho = Math.min(rhoC * mn, rhoMax * 0.999);
    rho = Math.max(rho, Math.min(0.03 * mn, rhoMax * 0.999));
    const wc = hCut - rho, uc = Math.max(0, c - wc * tA - rho / cA);
    const pts = [];
    const nTip = Math.max(1, res.tip | 0);
    if (uc > 1e-7) for (let i = 0; i < nTip; i++) pts.push([uc * i / nTip, hCut, 0, 1]);
    const nF = Math.max(2, res.fillet | 0);
    for (let i = 0; i <= nF; i++) {
      const t = Math.PI / 2 - (Math.PI / 2 - A) * i / nF;
      pts.push([uc + rho * Math.cos(t), wc + rho * Math.sin(t), Math.cos(t), Math.sin(t)]);
    }
    const wT = wc + rho * sA, wEnd = -(haC + 2.5 + Math.abs(x)) * mn;
    const nFl = Math.max(6, (res.flank | 0) * 3);
    for (let i = 1; i <= nFl; i++) { const w = wT + (wEnd - wT) * i / nFl; pts.push([c - w * tA, w, cA, sA]); }

    let out = [];
    for (const [u, w, nu, nw] of pts) {
      const Y = R + x * mn - w;
      const phi = (-(Y - R) * nu / nw - u) / R;
      const X = u + R * phi, cp = Math.cos(phi), sp = Math.sin(phi);
      out.push([cp * X - sp * Y, sp * X + cp * Y]);
    }
    // gear-frame: space centred on +y, this half at x>0
    out = dedupe(out, 1e-7 * mn);
    out = removeLoops(out);
    // clip at tip radius
    const clipped = [out[0]];
    for (let i = 1; i < out.length; i++) {
      const a = out[i - 1], b = out[i], rb_ = Math.hypot(b[0], b[1]);
      if (rb_ >= rTip) {
        let lo = 0, hi = 1;
        for (let k = 0; k < 50; k++) { const mid = (lo + hi) / 2; const px = a[0] + (b[0] - a[0]) * mid, py = a[1] + (b[1] - a[1]) * mid; if (Math.hypot(px, py) < rTip) lo = mid; else hi = mid; }
        const t = (lo + hi) / 2, px = a[0] + (b[0] - a[0]) * t, py = a[1] + (b[1] - a[1]) * t, s = rTip / Math.hypot(px, py);
        clipped.push([px * s, py * s]);
        break;
      }
      clipped.push(b);
    }
    return dedupe(clipped, 2e-4 * mn);
  }

  /* space half-angle delta(r): max over crossings (widest space = thinnest tooth) */
  function spaceHalfAngle(H, r) {
    let best = null;
    for (let i = 1; i < H.length; i++) {
      const a = H[i - 1], b = H[i], ra = Math.hypot(a[0], a[1]), rb = Math.hypot(b[0], b[1]);
      if ((ra - r) * (rb - r) <= 0 && ra !== rb) {
        const t = (r - ra) / (rb - ra), px = a[0] + (b[0] - a[0]) * t, py = a[1] + (b[1] - a[1]) * t;
        const d = Math.atan2(px, py);
        if (best === null || d > best) best = d;
      }
    }
    return best;
  }

  /* full CCW outline from the half space (space k centred at pi/2 + k*2pi/z) */
  function assembleOutline(H, z, rTip, nLand) {
    const pa = TAU / z;
    const pol = H.map(p => [Math.hypot(p[0], p[1]), Math.atan2(p[0], p[1])]);
    const dT = pol[pol.length - 1][1];
    const land = pa - 2 * dT;
    const nL = land > 1e-4 ? nLand : 0;
    const pts = [], rootIdx = [];
    for (let k = 0; k < z; k++) {
      const psi = Math.PI / 2 + k * pa;
      for (let i = pol.length - 1; i >= 0; i--) {
        if (i === 0) rootIdx.push(pts.length);
        const [r, d] = pol[i]; pts.push([r * Math.cos(psi - d), r * Math.sin(psi - d)]);
      }
      for (let i = 1; i < pol.length; i++) { const [r, d] = pol[i]; pts.push([r * Math.cos(psi + d), r * Math.sin(psi + d)]); }
      for (let l = 1; l <= nL; l++) { const a = psi + dT + land * l / (nL + 1); pts.push([rTip * Math.cos(a), rTip * Math.sin(a)]); }
    }
    return { pts, rootIdx, perTooth: pts.length / z };
  }

  /* vertex-normal offset of a CCW polygon; d>0 = outward */
  function offsetPoly(P, d) {
    if (!d) return P.map(p => [p[0], p[1]]);
    const n = P.length, out = new Array(n);
    for (let i = 0; i < n; i++) {
      const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n];
      let e1x = b[0] - a[0], e1y = b[1] - a[1], e2x = c[0] - b[0], e2y = c[1] - b[1];
      const l1 = Math.hypot(e1x, e1y) || 1, l2 = Math.hypot(e2x, e2y) || 1;
      const n1x = e1y / l1, n1y = -e1x / l1, n2x = e2y / l2, n2y = -e2x / l2;
      let den = 1 + n1x * n2x + n1y * n2y; if (den < 0.25) den = 0.25; // miter limit ~2x
      out[i] = [b[0] + d * (n1x + n2x) / den, b[1] + d * (n1y + n2y) / den];
    }
    return out;
  }
  function selfIntersectsWindow(P, i0, i1) {
    const n = P.length, idx = [];
    for (let i = i0; i <= i1; i++) idx.push(((i % n) + n) % n);
    for (let a = 0; a < idx.length - 1; a++) for (let b = a + 2; b < idx.length - 1; b++) {
      if (segInt(P[idx[a]], P[idx[a + 1]], P[idx[b]], P[idx[b + 1]])) return true;
    }
    return false;
  }
  /* a big chamfer can fold a narrow tooth tip over itself (a "swallowtail").
     Collapse each fold to its crossing point -- same vertex count, so layers
     still stitch 1:1; the duplicate points just drop degenerate triangles. */
  function collapseFolds(P, O) {
    const n = P.length, z = O.rootIdx.length;
    for (let k = 0; k < z; k++) {
      const s = O.rootIdx[k], e = O.rootIdx[(k + 1) % z] + (k === z - 1 ? n : 0);
      for (let guard = 0; guard < 8; guard++) {
        let hit = null;
        search: for (let a = s; a < e - 2; a++) for (let b = e - 1; b >= a + 2; b--) {
          const q = segInt(P[a % n], P[(a + 1) % n], P[b % n], P[(b + 1) % n]);
          if (q) { hit = [a, b, q]; break search; }
        }
        if (!hit) break;
        const [a, b, q] = hit;
        for (let i = a + 1; i <= b; i++) P[i % n] = [q[0], q[1]];
      }
    }
    return P;
  }
  function safeOffset(O, d) {
    let dd = d;
    for (let k = 0; k < 6 && Math.abs(dd) > 1e-4; k++) {
      const P = collapseFolds(offsetPoly(O.pts, dd), O);
      const i0 = O.rootIdx[0] - 4, i1 = O.rootIdx[Math.min(2, O.rootIdx.length - 1)] + 4 + (O.rootIdx.length < 3 ? O.perTooth : 0);
      if (!selfIntersectsWindow(P, i0, i1)) return { pts: P, d: dd };
      dd /= 2;
    }
    return { pts: O.pts.map(p => [p[0], p[1]]), d: 0 };
  }

  /* ---------- triangulation (ear clipping with hole bridging) ---------- */
  function cross(a, b, c) { return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); }
  function same(a, b) { return Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9; }
  function inTri(p, a, b, c) {
    const e = -1e-12;
    return cross(a, b, p) >= e && cross(b, c, p) >= e && cross(c, a, p) >= e;
  }
  function properCross(p, q, r, s) {
    const d1 = cross(r, s, p), d2 = cross(r, s, q), d3 = cross(p, q, r), d4 = cross(p, q, s);
    return ((d1 > 1e-12 && d2 < -1e-12) || (d1 < -1e-12 && d2 > 1e-12)) && ((d3 > 1e-12 && d4 < -1e-12) || (d3 < -1e-12 && d4 > 1e-12));
  }
  function triangulate(outer, holes) {
    let poly = outer.slice(); if (polyArea(poly) < 0) poly.reverse();
    const hs = (holes || []).map(h => { const hh = h.slice(); if (polyArea(hh) > 0) hh.reverse(); return hh; });
    hs.sort((a, b) => Math.max(...b.map(p => p[0])) - Math.max(...a.map(p => p[0])));
    for (let hi = 0; hi < hs.length; hi++) {
      const h = hs[hi];
      let mi = 0; for (let i = 1; i < h.length; i++) if (h[i][0] > h[mi][0]) mi = i;
      const hm = h[mi];
      const order = poly.map((p, i) => [i, (p[0] - hm[0]) ** 2 + (p[1] - hm[1]) ** 2]).sort((a, b) => a[1] - b[1]);
      let vi = -1;
      for (const [i] of order) {
        const v = poly[i]; let ok = true;
        for (let k = 0; k < poly.length && ok; k++) { const a = poly[k], b = poly[(k + 1) % poly.length]; if (a === v || b === v) continue; if (properCross(hm, v, a, b)) ok = false; }
        for (let r = hi; r < hs.length && ok; r++) { const H2 = hs[r]; for (let k = 0; k < H2.length && ok; k++) { const a = H2[k], b = H2[(k + 1) % H2.length]; if (a === hm || b === hm) continue; if (properCross(hm, v, a, b)) ok = false; } }
        if (ok) { vi = i; break; }
      }
      if (vi < 0) vi = order[0][0];
      const ring = h.slice(mi).concat(h.slice(0, mi));
      poly = poly.slice(0, vi + 1).concat(ring, [hm, poly[vi]], poly.slice(vi + 1));
    }
    const res = []; let V = poly.slice(); let i = 0, stall = 0;
    while (V.length > 3) {
      const n = V.length; if (i >= n) i = 0;
      const a = V[(i + n - 1) % n], b = V[i], c = V[(i + 1) % n];
      let ear = cross(a, b, c) > 1e-14;
      if (ear) for (let k = 0; k < n; k++) { const p = V[k]; if (p === a || p === b || p === c || same(p, a) || same(p, b) || same(p, c)) continue; if (inTri(p, a, b, c)) { ear = false; break; } }
      if (ear) { res.push([a, b, c]); V.splice(i, 1); stall = 0; if (i > 0) i--; continue; }
      i++; stall++;
      if (stall > n) { // no ear: drop a degenerate vertex
        let best = 0, bv = Infinity;
        for (let k = 0; k < n; k++) { const cr = Math.abs(cross(V[(k + n - 1) % n], V[k], V[(k + 1) % n])); if (cr < bv) { bv = cr; best = k; } }
        V.splice(best, 1); stall = 0;
      }
    }
    if (V.length === 3 && cross(V[0], V[1], V[2]) > 1e-14) res.push(V);
    return res;
  }
  function unwrapAngles(R) {
    const a = R.map(p => Math.atan2(p[1], p[0]));
    const out = [a[0]];
    for (let i = 1; i < a.length; i++) { let v = a[i]; while (v < out[i - 1] - 1e-9) v += TAU; out.push(v); }
    return out;
  }
  /* annulus between two concentric closed CCW rings -> CCW triangles */
  function annulus(O, I) {
    const res = [], nO = O.length, nI = I.length;
    const norm = v => ((v % TAU) + TAU) % TAU;
    let i0 = 0, j0 = 0;
    for (let i = 1; i < nO; i++) if (norm(Math.atan2(O[i][1], O[i][0])) < norm(Math.atan2(O[i0][1], O[i0][0]))) i0 = i;
    for (let j = 1; j < nI; j++) if (norm(Math.atan2(I[j][1], I[j][0])) < norm(Math.atan2(I[j0][1], I[j0][0]))) j0 = j;
    const Os = O.slice(i0).concat(O.slice(0, i0)), Is = I.slice(j0).concat(I.slice(0, j0));
    const aO = unwrapAngles(Os), aI = unwrapAngles(Is);
    const base = Math.min(norm(aO[0]), norm(aI[0]));
    const shiftO = norm(aO[0]) - aO[0], shiftI = norm(aI[0]) - aI[0];
    const AO = k => (k < nO ? aO[k] + shiftO : aO[0] + shiftO + TAU);
    const AI = k => (k < nI ? aI[k] + shiftI : aI[0] + shiftI + TAU);
    void base;
    let i = 0, j = 0;
    while (i < nO || j < nI) {
      const oi = Os[i % nO], oi1 = Os[(i + 1) % nO], ij = Is[j % nI], ij1 = Is[(j + 1) % nI];
      if (j >= nI || (i < nO && AO(i + 1) <= AI(j + 1))) { res.push([oi, oi1, ij]); i++; }
      else { res.push([oi, ij1, ij]); j++; }
    }
    return res;
  }
  function ringPts(r, n, a0) { const P = []; for (let i = 0; i < n; i++) { const a = (a0 || 0) + TAU * i / n; P.push([r * Math.cos(a), r * Math.sin(a)]); } return P; }
  function rot2(P, th) { if (!th) return P; const c = Math.cos(th), s = Math.sin(th); return P.map(p => [c * p[0] - s * p[1], s * p[0] + c * p[1]]); }

  /* ---------- indexed mesh builder ---------- */
  class MeshB {
    constructor() { this.V = []; this.T = []; this.map = new Map(); }
    v(x, y, z) {
      const k = Math.round(x * 1e6) + "," + Math.round(y * 1e6) + "," + Math.round(z * 1e6);
      let i = this.map.get(k);
      if (i === undefined) { i = this.V.length; this.V.push([x, y, z]); this.map.set(k, i); }
      return i;
    }
    tri(a, b, c) { if (a === b || b === c || a === c) return; this.T.push(a, b, c); }
    /* orient so the normal agrees with hint direction h (evaluated at centroid) */
    triH(a, b, c, hintFn) {
      const A = this.V[a], B = this.V[b], C = this.V[c];
      const n = [(B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])];
      const ce = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3, (A[2] + B[2] + C[2]) / 3];
      const h = hintFn(ce);
      if (n[0] * h[0] + n[1] * h[1] + n[2] * h[2] < 0) this.tri(a, c, b); else this.tri(a, b, c);
    }
    cap(tris2D, z, up) { for (const [a, b, c] of tris2D) { const ia = this.v(a[0], a[1], z), ib = this.v(b[0], b[1], z), ic = this.v(c[0], c[1], z); if (up) this.tri(ia, ib, ic); else this.tri(ia, ic, ib); } }
    band(L0, z0, L1, z1, outward) { // two closed loops, equal count
      const n = L0.length;
      for (let i = 0; i < n; i++) {
        const i1 = (i + 1) % n;
        const a = this.v(L0[i][0], L0[i][1], z0), b = this.v(L0[i1][0], L0[i1][1], z0), c = this.v(L1[i1][0], L1[i1][1], z1), d = this.v(L1[i][0], L1[i][1], z1);
        if (outward) { this.tri(a, b, c); this.tri(a, c, d); } else { this.tri(a, c, b); this.tri(a, d, c); }
      }
    }
    positions() {
      const out = new Float32Array(this.T.length * 3);
      for (let t = 0; t < this.T.length; t++) { const v = this.V[this.T[t]]; out[t * 3] = v[0]; out[t * 3 + 1] = v[1]; out[t * 3 + 2] = v[2]; }
      return out;
    }
  }

  /* cylinder wall between two rings (same 2D ring at z0 and z1), optional radial
     hole along +x centred at height zc, radius rs. Returns hole loop vertex ids. */
  function cylWall(M, ring, R, z0, z1, outward, hole, step) {
    const n = ring.length;
    const hint = ce => outward ? [ce[0], ce[1], 0] : [-ce[0], -ce[1], 0];
    if (!hole) {
      for (let i = 0; i < n; i++) {
        const i1 = (i + 1) % n;
        const a = M.v(ring[i][0], ring[i][1], z0), b = M.v(ring[i1][0], ring[i1][1], z0), c = M.v(ring[i1][0], ring[i1][1], z1), d = M.v(ring[i][0], ring[i][1], z1);
        M.triH(a, b, c, hint); M.triH(a, c, d, hint);
      }
      return null;
    }
    const W = Math.asin(Math.min(0.999, hole.rs / R));
    const q = Math.min(Math.floor(n / 2) - 1, Math.ceil(W / (step || TAU / n)) + 1);
    // quads outside the window
    for (let i = q; i < n - q; i++) {
      const i1 = i + 1;
      const r0 = ring[i % n], r1 = ring[i1 % n];
      const a = M.v(r0[0], r0[1], z0), b = M.v(r1[0], r1[1], z0), c = M.v(r1[0], r1[1], z1), d = M.v(r0[0], r0[1], z1);
      M.triH(a, b, c, hint); M.triH(a, c, d, hint);
    }
    // window polygon in (s,z) param space, carrying 3D ids
    const win = [];
    for (let k = -q; k <= q; k++) { const p = ring[((k % n) + n) % n]; const s = R * Math.atan2(p[1], p[0]); const pt = [s, z0]; pt.id = M.v(p[0], p[1], z0); win.push(pt); }
    for (let k = q; k >= -q; k--) { const p = ring[((k % n) + n) % n]; const s = R * Math.atan2(p[1], p[0]); const pt = [s, z1]; pt.id = M.v(p[0], p[1], z1); win.push(pt); }
    const hl = [], ids = [];
    for (let i = 0; i < hole.ns; i++) {
      const ps = TAU * i / hole.ns, y = hole.rs * Math.cos(ps), zz = hole.zc + hole.rs * Math.sin(ps);
      const x = Math.sqrt(R * R - y * y);
      const pt = [R * Math.asin(y / R), zz]; pt.id = M.v(x, y, zz); hl.push(pt); ids.push(pt.id);
    }
    for (const [a, b, c] of triangulate(win, [hl])) M.triH(a.id, b.id, c.id, hint);
    return ids;
  }

  /* ---------- shaped bores ----------
     Bore polygon for round, D (one flat), double-D and keyway bores. The
     polygon is CCW and star-shaped about the axis. D / DD flats sit on +X,
     where the set screw goes; a keyway sits on +Y (90 deg from the screw) and
     keeps index 0 at angle 0 with uniform arc spacing around it, so cylWall's
     screw window on the round part works unchanged. Bore compensation c is
     added to the diameter, the across-flat and the key width alike. */
  function borePoly(d, c, shape, nC) {
    const r = (d + c) / 2, step = TAU / nC, kind = (shape && shape.kind) || "round";
    const gridBetween = (a0, a1) => { // grid angles strictly inside (a0, a1), not too close to the ends
      const out = [];
      for (let i = Math.ceil(a0 / step); i * step < a1; i++) { const a = i * step; if (a - a0 > 0.25 * step && a1 - a > 0.25 * step) out.push([r * Math.cos(a), r * Math.sin(a)]); }
      return out;
    };
    if (kind === "d") {
      const sx = Math.min(r - 0.02, shape.F + c - r), h = Math.sqrt(r * r - sx * sx), phi = Math.acos(sx / r);
      const pts = [[sx, h]].concat(gridBetween(phi, TAU - phi), [[sx, -h]]);
      return { kind, pts, r, rMax: r, step, flat: { x: sx, h, i0: pts.length - 1 }, depth: d - shape.F };
    }
    if (kind === "dd") {
      const t = Math.min(r - 0.02, (shape.F + c) / 2), h = Math.sqrt(r * r - t * t), phi = Math.acos(t / r);
      const pts = [[t, h]].concat(gridBetween(phi, Math.PI - phi), [[-t, h], [-t, -h]], gridBetween(Math.PI + phi, TAU - phi), [[t, -h]]);
      return { kind, pts, r, rMax: r, step, flat: { x: t, h, i0: pts.length - 1 }, depth: (d - shape.F) / 2 };
    }
    if (kind === "key") {
      const w = Math.min(r * 0.9, (shape.b + c) / 2), k = Math.max(r + 0.05, d / 2 + shape.t2 + c / 2);
      const y0 = Math.sqrt(r * r - w * w), a1 = Math.atan2(y0, w), a2 = Math.PI - a1;
      const pts = [[r, 0]].concat(gridBetween(0, a1), [[w, y0], [w, k], [-w, k], [-w, y0]], gridBetween(a2, TAU));
      return { kind, pts, r, rMax: Math.hypot(w, k), step, key: { w, k, a1 }, flat: null };
    }
    return { kind: "round", pts: ringPts(r, nC, 0), r, rMax: r, step, flat: null };
  }
  /* Flat bore face on the plane x = s, spanning y0..y1 and z0..z1, with a radial
     screw hole centred at (y = 0, z = hole.zc). Returns the hole loop ids in the
     same order cylWall uses, so tube() joins them to the hub's outer hole. */
  function planeWall(M, s, y0, y1, z0, z1, hole) {
    const hint = () => [-1, 0, 0];
    const rect = [[y0, z0], [y1, z0], [y1, z1], [y0, z1]].map(([y, z]) => { const p = [y, z]; p.id = M.v(s, y, z); return p; });
    const hl = [], ids = [];
    for (let i = 0; i < hole.ns; i++) {
      const ps = TAU * i / hole.ns, y = hole.rs * Math.cos(ps), zz = hole.zc + hole.rs * Math.sin(ps);
      const p = [y, zz]; p.id = M.v(s, y, zz); hl.push(p); ids.push(p.id);
    }
    for (const [a, b, c] of triangulate(rect, [hl])) M.triH(a.id, b.id, c.id, hint);
    return ids;
  }
  /* Bore wall for any bore shape. Returns the screw-hole loop ids (or null). */
  function boreWall(M, BP, z0, z1, screw) {
    if (!screw || !BP.flat) return cylWall(M, BP.pts, BP.r, z0, z1, false, screw, BP.step);
    const P = BP.pts, n = P.length, hint = ce => [-ce[0], -ce[1], 0];
    for (let i = 0; i < n; i++) {
      if (i === BP.flat.i0) continue; // the +X flat, built below with the hole
      const p = P[i], q = P[(i + 1) % n];
      const a = M.v(p[0], p[1], z0), b = M.v(q[0], q[1], z0), c = M.v(q[0], q[1], z1), d = M.v(p[0], p[1], z1);
      M.triH(a, b, c, hint); M.triH(a, c, d, hint);
    }
    return planeWall(M, BP.flat.x, -BP.flat.h, BP.flat.h, z0, z1, screw);
  }
  const capRing = (O, BP) => (BP.kind === "round" ? annulus(O, BP.pts) : triangulate(O, [BP.pts]));

  /* ---------- gear solids ---------- */
  function twistFn(G, sys, R) {
    if (!sys.beta) return () => 0;
    const k = Math.tan(sys.beta) / R * (G.hand === "L" ? -1 : 1);
    if (G.herring) return z => k * Math.min(z, G.b - z);
    return z => k * z;
  }
  function layerList(G, sys, R) {
    const b = G.b, c0 = Math.min(G.chamB || 0, b * 0.3), c1 = Math.min(G.chamT || 0, b * 0.3);
    let S = 1;
    if (sys.beta) {
      const twistDeg = Math.abs(Math.tan(sys.beta) / R * (G.herring ? b / 2 : b)) * 180 / Math.PI;
      S = G.slices > 0 ? G.slices : Math.min(64, Math.max(4, Math.ceil(twistDeg / 3)));
      if (G.herring && S % 2) S++;
    }
    const zs = new Set([0, b]);
    for (let i = 1; i < S; i++) { const z = b * i / S; if (z > c0 + 1e-6 && z < b - c1 - 1e-6) zs.add(+z.toFixed(9)); }
    if (c0 > 0) zs.add(c0); if (c1 > 0) zs.add(b - c1);
    return { zs: [...zs].sort((a, b) => a - b), c0, c1 };
  }

  function buildExternal(sys, G, res) {
    const mn = sys.mn, z = G.z, R = z * sys.mt / 2, rb = R * Math.cos(sys.at);
    let ra = R + (sys.ha + G.x - (G.k || 0)) * mn - (G.trunc || 0);
    const rf = R - (sys.hf - G.x) * mn;
    const j = G.j || 0;
    let pointed = false;
    if (thicknessAt(sys, z, G.x, j, ra) < 0.04 * mn) {
      pointed = true;
      let lo = Math.max(rb, rf), hi = ra;
      for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2; if (thicknessAt(sys, z, G.x, j, mid) > 0.04 * mn) lo = mid; else hi = mid; }
      ra = lo;
    }
    if (ra <= rf + 0.05 * mn) throw new Error("degenerate");
    const H = halfSpace(sys, z, G.x, j, sys.ha, sys.hf, sys.rho, ra, res);
    const O = assembleOutline(H, z, ra, res.land);
    const tw = twistFn(G, sys, R);
    const L = layerList(G, sys, R);
    const off0 = L.c0 ? safeOffset(O, -L.c0) : { pts: O.pts, d: 0 };
    const off1 = L.c1 ? safeOffset(O, -L.c1) : { pts: O.pts, d: 0 };
    const outlineAt = zz => (zz === 0 && L.c0 ? off0.pts : (Math.abs(zz - G.b) < 1e-9 && L.c1 ? off1.pts : O.pts));
    const M = new MeshB();
    // toothed side wall
    for (let i = 0; i < L.zs.length - 1; i++) {
      const za = L.zs[i], zb = L.zs[i + 1];
      M.band(rot2(outlineAt(za), tw(za)), za, rot2(outlineAt(zb), tw(zb)), zb, true);
    }
    // radii of inner structure
    const cMax = Math.max(Math.abs(off0.d), Math.abs(off1.d));
    const rInB = rf - Math.abs(off0.d) - 0.1 * mn - 0.05, rInT = rf - Math.abs(off1.d) - 0.1 * mn - 0.05;
    const rBore = (G.bore + (G.boreComp || 0)) / 2;
    const nC = Math.max(32, Math.min(96, Math.round(rBore * 2 * Math.PI / 0.35)));
    const BP = borePoly(G.bore, G.boreComp || 0, G.shape, nC);
    const rBoreMax = BP.rMax;
    if (Math.min(rInB, rInT) < rBoreMax + 0.25) { const e = new Error("bore"); e.code = "bore"; throw e; }
    let hub = G.hub && G.hub.on ? G.hub : null;
    const rHub = hub ? Math.min(hub.D / 2, rInT - 0.2) : 0;
    const hubClamped = !!hub && rHub < hub.D / 2 - 1e-9;
    let hubDropped = false;
    if (hub && rHub < rBoreMax + 0.5) { hubDropped = hub.D / 2 < rBoreMax + 0.5 ? "bore" : "roots"; hub = null; }
    const zTop = G.b + (hub ? hub.L : 0);
    const M_ = res.seam || 3;
    const pa = TAU / z;
    const seam = (th, rIn) => { const S = []; for (let k = 0; k < z; k++) for (let i = 0; i < M_; i++) { const a = Math.PI / 2 + k * pa + i * pa / M_ + th; S.push([rIn * Math.cos(a), rIn * Math.sin(a)]); } return S; };
    function sectors(pts, S) {
      const tris = [], n = pts.length;
      for (let k = 0; k < z; k++) {
        const s = O.rootIdx[k], e = O.rootIdx[(k + 1) % z] + (k === z - 1 ? n : 0);
        const poly = [];
        for (let i = s; i <= e; i++) poly.push(pts[i % n]);
        for (let i = M_; i >= 0; i--) poly.push(S[((k * M_ + i) % (z * M_))]);
        for (const t of triangulate(poly, [])) tris.push(t);
      }
      return tris;
    }
    const pBot = rot2(outlineAt(0), tw(0)), pTop = rot2(outlineAt(G.b), tw(G.b));
    const sBot = seam(tw(0), rInB), sTop = seam(tw(G.b), rInT);
    M.cap(sectors(pBot, sBot), 0, false);
    M.cap(sectors(pTop, sTop), G.b, true);
    const bore = BP.pts;
    let webInfo = null;
    let screw = hub && hub.screw > 0 && hub.L >= hub.screw + 1.2 ? { zc: G.b + hub.L / 2, rs: hub.screw / 2, ns: 20 } : null;
    let screwDropped = null;
    if (screw && BP.flat && screw.rs > BP.flat.h - 0.15) { screw = null; screwDropped = "flat"; }
    if (screw && BP.key) {
      const q = Math.ceil(Math.asin(Math.min(0.999, screw.rs / BP.r)) / BP.step) + 1;
      if ((q + 1) * BP.step >= BP.key.a1) { screw = null; screwDropped = "key"; }
    }
    const web = G.web && G.web.on;
    let rCore = hub ? rHub : rBoreMax + Math.max(2.2, 1.5 * mn);
    let rRim = rf - Math.max(2.5 * mn, 2) - cMax;
    const webOK = web && rRim - rCore >= 3.5 && G.web.t < G.b - 0.4;
    if (!webOK) {
      M.cap(capRing(sBot, BP), 0, false);
      if (hub) {
        const hr = ringPts(rHub, Math.max(48, nC), 0);
        M.cap(annulus(sTop, hr), G.b, true);
        const hid = cylWall(M, hr, rHub, G.b, zTop, true, screw);
        M.cap(capRing(hr, BP), zTop, true);
        const bid = boreWall(M, BP, 0, zTop, screw);
        if (hid && bid) tube(M, hid, bid, screw);
      } else {
        M.cap(capRing(sTop, BP), G.b, true);
        boreWall(M, BP, 0, zTop, null);
      }
    } else {
      const tw_ = Math.max(1.2, Math.min(G.web.t, G.b - 0.4));
      const nRim = Math.max(64, z * 2), rimR = ringPts(rRim, nRim, 0);
      const coreR = ringPts(rCore, Math.max(48, nC), 0);
      // lightening holes
      const nh = G.web.n, rc = (rCore + rRim) / 2;
      const rh = Math.min((rRim - rCore) / 2 - 1.2, rc * Math.sin(Math.PI / nh) - 1.2);
      const holes = [];
      if (rh >= 1.2) for (let h = 0; h < nh; h++) { const a = TAU * h / nh + Math.PI / nh; const cx = rc * Math.cos(a), cy = rc * Math.sin(a); const n = Math.max(16, Math.round(rh * 2 * Math.PI / 0.5)); holes.push({ cx, cy, r: rh, pts: ringPts(rh, n, 0).map(p => [p[0] + cx, p[1] + cy]) }); }
      // bottom: seam ring minus bore and holes
      M.cap(triangulate(sBot, [bore].concat(holes.map(h => h.pts))), 0, false);
      // rim top + rim inner wall
      M.cap(annulus(sTop, rimR), G.b, true);
      cylWall(M, rimR, rRim, tw_, G.b, false, null);
      // web top
      M.cap(triangulate(rimR, [coreR].concat(holes.map(h => h.pts))), tw_, true);
      // hole walls (face toward each hole's axis)
      for (const h of holes) {
        const n = h.pts.length;
        for (let i = 0; i < n; i++) {
          const p = h.pts[i], q = h.pts[(i + 1) % n];
          const a = M.v(p[0], p[1], 0), b = M.v(q[0], q[1], 0), c = M.v(q[0], q[1], tw_), d = M.v(p[0], p[1], tw_);
          const hint = ce => [h.cx - ce[0], h.cy - ce[1], 0];
          M.triH(a, b, c, hint); M.triH(a, c, d, hint);
        }
      }
      const hid = cylWall(M, coreR, rCore, tw_, zTop, true, screw);
      M.cap(capRing(coreR, BP), zTop, true);
      const bid = boreWall(M, BP, 0, zTop, screw);
      if (hid && bid) tube(M, hid, bid, screw);
      webInfo = { rim: rRim, core: rCore, holes: holes.length, t: tw_ };
    }
    return {
      M, O, H, twist: tw, R, rb, ra, rf, pointed, rBore, rBoreMax, borePoly: bore, boreKind: BP.kind, flatH: BP.flat ? BP.flat.h : 0, flatDepth: BP.depth || 0, screwDropped,
      rIn: Math.min(rInB, rInT), rHub: hub ? rHub : 0, rCore, hubClamped, hubDropped, zTop, webInfo, screw: !!screw,
      chamferUsed: [Math.abs(off0.d), Math.abs(off1.d)], layers: L.zs.length,
    };
  }
  function tube(M, outerIds, innerIds, s) {
    const n = outerIds.length;
    const hint = ce => [0, -ce[1], s.zc - ce[2]];
    for (let i = 0; i < n; i++) {
      const i1 = (i + 1) % n;
      M.triH(outerIds[i], outerIds[i1], innerIds[i1], hint);
      M.triH(outerIds[i], innerIds[i1], innerIds[i], hint);
    }
  }

  function buildInternal(sys, G, res) {
    const mn = sys.mn, z = G.z, R = z * sys.mt / 2, rb = R * Math.cos(sys.at);
    const j = G.j || 0;
    let raV = R + sys.hf * mn;                         // ring root (major) radius
    if (thicknessAt(sys, z, 0, -j, raV) < 0.04 * mn) {
      let lo = rb, hi = raV;
      for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2; if (thicknessAt(sys, z, 0, -j, mid) > 0.04 * mn) lo = mid; else hi = mid; }
      raV = lo;
    }
    const rMin = Math.max(R - sys.ha * mn, rb + 0.2 * mn);  // ring tip (minor) radius
    let H = halfSpace(sys, z, 0, -j, sys.hf, sys.ha, 0.1, raV, res);
    H = dedupe(H.map(p => { const r = Math.hypot(p[0], p[1]); return r < rMin ? [p[0] * rMin / r, p[1] * rMin / r] : p; }), 2e-4 * mn);
    const O = assembleOutline(H, z, raV, res.land);
    const tw = twistFn(G, sys, R);
    const L = layerList(G, sys, R);
    const off0 = L.c0 ? safeOffset(O, +L.c0) : { pts: O.pts, d: 0 };
    const off1 = L.c1 ? safeOffset(O, +L.c1) : { pts: O.pts, d: 0 };
    const outlineAt = zz => (zz === 0 && L.c0 ? off0.pts : (Math.abs(zz - G.b) < 1e-9 && L.c1 ? off1.pts : O.pts));
    const M = new MeshB();
    for (let i = 0; i < L.zs.length - 1; i++) {
      const za = L.zs[i], zb = L.zs[i + 1];
      M.band(rot2(outlineAt(za), tw(za)), za, rot2(outlineAt(zb), tw(zb)), zb, false);
    }
    const Rout = raV + Math.max(1.2, G.wall || 3);
    const M_ = res.seam || 3, pa = TAU / z;
    const outer = []; for (let k = 0; k < z; k++) for (let i = 0; i < M_; i++) { const a = Math.PI / 2 + k * pa + i * pa / M_; outer.push([Rout * Math.cos(a), Rout * Math.sin(a)]); }
    function sectors(pts) {
      const tris = [], n = pts.length;
      for (let k = 0; k < z; k++) {
        const s = O.rootIdx[k], e = O.rootIdx[(k + 1) % z] + (k === z - 1 ? n : 0);
        const poly = [];
        for (let i = 0; i <= M_; i++) poly.push(outer[(k * M_ + i) % (z * M_)]);
        for (let i = e; i >= s; i--) poly.push(pts[i % n]);
        for (const t of triangulate(poly, [])) tris.push(t);
      }
      return tris;
    }
    // caps: outer ring is not twisted, so the sector seam uses a straight ring;
    // for helical rings the sectors are built on an untwisted outline then rotated -- keep it simple:
    // rotate the outer ring with the twist too (it's a circle, so the solid is unchanged).
    const capAt = (zz, up) => { const th = tw(zz); const pts = rot2(outlineAt(zz), th); const saved = outer.slice(); const ro = rot2(outer, th); for (let i = 0; i < outer.length; i++) outer[i] = ro[i]; M.cap(sectors(pts), zz, up); for (let i = 0; i < outer.length; i++) outer[i] = saved[i]; return ro; };
    const ob = capAt(0, false), ot = capAt(G.b, true);
    // outer wall: connect ob (z=0) to ot (z=b) -- rotated copies of the same circle
    if (!sys.beta || G.herring && Math.abs(tw(G.b)) < 1e-12) cylWall(M, ob, Rout, 0, G.b, true, null);
    else {
      // bottom ring and top ring differ by rotation: stitch with annulus-like merge on the cylinder
      const n = ob.length, hint = ce => [ce[0], ce[1], 0];
      // top ring points are the bottom ring rotated by tw(b); walk both by angle
      const aB = unwrapAngles(ob), aT0 = Math.atan2(ot[0][1], ot[0][0]);
      let off = aT0 - aB[0]; while (off > Math.PI) off -= TAU; while (off < -Math.PI) off += TAU;
      // vertical-ish quads between ob[i] and ot[i] (same index = rotated by off); triangles stay valid for |off| < half a segment... general case:
      for (let i = 0; i < n; i++) {
        const i1 = (i + 1) % n;
        const a = M.v(ob[i][0], ob[i][1], 0), b = M.v(ob[i1][0], ob[i1][1], 0), c = M.v(ot[i1][0], ot[i1][1], G.b), d = M.v(ot[i][0], ot[i][1], G.b);
        M.triH(a, b, c, hint); M.triH(a, c, d, hint);
      }
    }
    return { M, O, H, twist: tw, R, rb, ra: rMin, rf: raV, rMin, rMajor: raV, Rout, pointed: false, chamferUsed: [Math.abs(off0.d), Math.abs(off1.d)], layers: L.zs.length };
  }

  /* ---------- metrics ---------- */
  function volumeArea(M) {
    let v = 0, A = 0; const V = M.V, T = M.T;
    for (let t = 0; t < T.length; t += 3) {
      const a = V[T[t]], b = V[T[t + 1]], c = V[T[t + 2]];
      v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
      A += Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2;
    }
    return { volume: v, area: A };
  }
  function checkManifold(M) {
    const E = new Map(); const T = M.T;
    for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) {
      const a = T[t + e], b = T[t + (e + 1) % 3];
      const k = a < b ? a + "_" + b : b + "_" + a;
      const s = a < b ? 1 : -1;
      const r = E.get(k) || [0, 0]; r[0]++; r[1] += s; E.set(k, r);
    }
    let bad = 0; for (const [, r] of E) if (r[0] !== 2 || r[1] !== 0) bad++;
    return { edges: E.size, badEdges: bad, ok: bad === 0 };
  }

  /* ---------- STL ---------- */
  function buildSTL(pos, header) {
    const tri = pos.length / 9, buf = new ArrayBuffer(84 + tri * 50), dv = new DataView(buf);
    const hdr = (header || "gear-designer binary STL").padEnd(80).slice(0, 80);
    for (let i = 0; i < 80; i++) dv.setUint8(i, hdr.charCodeAt(i) & 0x7f);
    dv.setUint32(80, tri, true);
    let o = 84;
    for (let i = 0; i < tri; i++) {
      const b = i * 9;
      const ax = pos[b], ay = pos[b + 1], az = pos[b + 2], bx = pos[b + 3], by = pos[b + 4], bz = pos[b + 5], cx = pos[b + 6], cy = pos[b + 7], cz = pos[b + 8];
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const Ln = Math.hypot(nx, ny, nz) || 1; nx /= Ln; ny /= Ln; nz /= Ln;
      dv.setFloat32(o, nx, true); dv.setFloat32(o + 4, ny, true); dv.setFloat32(o + 8, nz, true);
      dv.setFloat32(o + 12, ax, true); dv.setFloat32(o + 16, ay, true); dv.setFloat32(o + 20, az, true);
      dv.setFloat32(o + 24, bx, true); dv.setFloat32(o + 28, by, true); dv.setFloat32(o + 32, bz, true);
      dv.setFloat32(o + 36, cx, true); dv.setFloat32(o + 40, cy, true); dv.setFloat32(o + 44, cz, true);
      dv.setUint16(o + 48, 0, true); o += 50;
    }
    return buf;
  }

  /* ---------- STEP (AP214), faceted solid B-rep with coplanar faces merged ---------- */
  const APP_NAME = "HamSammy's Gear Designer";
  // ISO 10303-21 strings: single-quoted, with any apostrophe inside written doubled.
  const stepStr = s => "'" + String(s).replace(/'/g, "''") + "'";
  function buildSTEP(M, name) {
    const V = M.V, T = M.T, nT = T.length / 3;
    const N = new Array(nT), D = new Array(nT);
    for (let t = 0; t < nT; t++) {
      const a = V[T[3 * t]], b = V[T[3 * t + 1]], c = V[T[3 * t + 2]];
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
      let n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx]; const l = Math.hypot(n[0], n[1], n[2]) || 1; n = [n[0] / l, n[1] / l, n[2] / l];
      N[t] = n; D[t] = n[0] * a[0] + n[1] * a[1] + n[2] * a[2];
    }
    const edgeTris = new Map();
    for (let t = 0; t < nT; t++) for (let e = 0; e < 3; e++) {
      const a = T[3 * t + e], b = T[3 * t + (e + 1) % 3]; const k = a < b ? a + "_" + b : b + "_" + a;
      let l = edgeTris.get(k); if (!l) { l = []; edgeTris.set(k, l); } l.push(t);
    }
    // group coplanar connected triangles
    const grp = new Int32Array(nT).fill(-1); const groups = [];
    for (let t = 0; t < nT; t++) {
      if (grp[t] >= 0) continue;
      const g = groups.length, list = [t]; grp[t] = g;
      for (let q = 0; q < list.length; q++) {
        const u = list[q];
        for (let e = 0; e < 3; e++) {
          const a = T[3 * u + e], b = T[3 * u + (e + 1) % 3]; const k = a < b ? a + "_" + b : b + "_" + a;
          for (const w of edgeTris.get(k)) {
            if (grp[w] >= 0) continue;
            const n1 = N[t], n2 = N[w];
            if (n1[0] * n2[0] + n1[1] * n2[1] + n1[2] * n2[2] > 1 - 1e-10) {
              const pw = V[T[3 * w]]; // coplanar check against seed plane
              let ok = true;
              for (let vv = 0; vv < 3; vv++) { const p = V[T[3 * w + vv]]; if (Math.abs(n1[0] * p[0] + n1[1] * p[1] + n1[2] * p[2] - D[t]) > 1e-6) ok = false; }
              void pw;
              if (ok) { grp[w] = g; list.push(w); }
            }
          }
        }
      }
      groups.push({ tris: list, n: N[t] });
    }
    // boundary loops per group
    const lines = []; let id = 0; const E = s => { id++; lines.push("#" + id + "=" + s + ";"); return id; };
    const f = v => { const s = (Math.abs(v) < 5e-7 ? 0 : v).toFixed(6); return s === "-0.000000" ? "0.000000" : s; };
    const ptId = new Map(), vxId = new Map();
    const cp = i => { let r = ptId.get(i); if (!r) { const p = V[i]; r = E(`CARTESIAN_POINT('',(${f(p[0])},${f(p[1])},${f(p[2])}))`); ptId.set(i, r); } return r; };
    const vp = i => { let r = vxId.get(i); if (!r) { r = E(`VERTEX_POINT('',#${cp(i)})`); vxId.set(i, r); } return r; };
    const dir = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return E(`DIRECTION('',(${f(x / l)},${f(y / l)},${f(z / l)}))`); };
    const ecMap = new Map();
    const edgeCurve = (a, b) => {
      const k = a < b ? a + "_" + b : b + "_" + a;
      let r = ecMap.get(k);
      if (!r) {
        const A = V[a], B = V[b], dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], L = Math.hypot(dx, dy, dz);
        const ln = E(`LINE('',#${cp(a)},#${E(`VECTOR('',#${dir(dx, dy, dz)},${f(L)})`)})`);
        r = { id: E(`EDGE_CURVE('',#${vp(a)},#${vp(b)},#${ln},.T.)`), a, b, uses: 0 };
        ecMap.set(k, r);
      }
      r.uses++;
      return r;
    };
    // header entities first
    const ctxLines = [];
    const faceIds = [];
    let loopsTotal = 0;
    for (const g of groups) {
      const inG = new Set(g.tris);
      const out = new Map(); // start vertex -> list of end vertices
      for (const t of g.tris) for (let e = 0; e < 3; e++) {
        const a = T[3 * t + e], b = T[3 * t + (e + 1) % 3]; const k = a < b ? a + "_" + b : b + "_" + a;
        const other = edgeTris.get(k).filter(w => w !== t);
        if (other.length && other.every(w => inG.has(w))) continue;
        let l = out.get(a); if (!l) { l = []; out.set(a, l); } l.push(b);
      }
      const loops = [];
      for (const [s0] of out) {
        while (out.get(s0) && out.get(s0).length) {
          const loop = [s0]; let cur = out.get(s0).shift();
          for (let guard = 0; cur !== s0 && guard < 1e6; guard++) { loop.push(cur); const l = out.get(cur); if (!l || !l.length) break; cur = l.shift(); }
          if (loop.length >= 3) loops.push(loop);
        }
      }
      if (!loops.length) continue;
      // classify loops by signed area in the plane
      const n = g.n; const ref = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      let ux = [ref[1] * n[2] - ref[2] * n[1], ref[2] * n[0] - ref[0] * n[2], ref[0] * n[1] - ref[1] * n[0]]; const ul = Math.hypot(...ux); ux = ux.map(q => q / ul);
      const uy = [n[1] * ux[2] - n[2] * ux[1], n[2] * ux[0] - n[0] * ux[2], n[0] * ux[1] - n[1] * ux[0]];
      const area = L => { let s = 0; for (let i = 0; i < L.length; i++) { const p = V[L[i]], q = V[L[(i + 1) % L.length]]; const px = p[0] * ux[0] + p[1] * ux[1] + p[2] * ux[2], py = p[0] * uy[0] + p[1] * uy[1] + p[2] * uy[2], qx = q[0] * ux[0] + q[1] * ux[1] + q[2] * ux[2], qy = q[0] * uy[0] + q[1] * uy[1] + q[2] * uy[2]; s += px * qy - qx * py; } return s / 2; };
      let oi = 0, best = -Infinity; loops.forEach((L, i) => { const a = area(L); if (a > best) { best = a; oi = i; } });
      const bounds = [];
      loops.forEach((L, i) => {
        const oes = [];
        for (let k = 0; k < L.length; k++) { const a = L[k], b = L[(k + 1) % L.length]; const ec = edgeCurve(a, b); oes.push(E(`ORIENTED_EDGE('',*,*,#${ec.id},${ec.a === a ? ".T." : ".F."})`)); }
        const lp = E(`EDGE_LOOP('',(${oes.map(x => "#" + x).join(",")}))`);
        bounds.push(E(`${i === oi ? "FACE_OUTER_BOUND" : "FACE_BOUND"}('',#${lp},.T.)`));
      });
      loopsTotal += loops.length;
      const o = V[loops[oi][0]];
      const ax = E(`AXIS2_PLACEMENT_3D('',#${E(`CARTESIAN_POINT('',(${f(o[0])},${f(o[1])},${f(o[2])}))`)},#${dir(n[0], n[1], n[2])},#${dir(ux[0], ux[1], ux[2])})`);
      const pl = E(`PLANE('',#${ax})`);
      faceIds.push(E(`ADVANCED_FACE('',(${bounds.map(x => "#" + x).join(",")}),#${pl},.T.)`));
    }
    const shell = E(`CLOSED_SHELL('',(${faceIds.map(x => "#" + x).join(",")}))`);
    const brep = E(`MANIFOLD_SOLID_BREP(${stepStr(name)},#${shell})`);
    // product structure + units
    const appCtx = E(`APPLICATION_CONTEXT('core data for automotive mechanical design processes')`);
    E(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,#${appCtx})`);
    const prodCtx = E(`PRODUCT_CONTEXT('',#${appCtx},'mechanical')`);
    const prod = E(`PRODUCT(${stepStr(name)},${stepStr(name)},'',(#${prodCtx}))`);
    E(`PRODUCT_RELATED_PRODUCT_CATEGORY('part',$,(#${prod}))`);
    const pdf = E(`PRODUCT_DEFINITION_FORMATION('','',#${prod})`);
    const pdc = E(`PRODUCT_DEFINITION_CONTEXT('part definition',#${appCtx},'design')`);
    const pd = E(`PRODUCT_DEFINITION('design','',#${pdf},#${pdc})`);
    const pds = E(`PRODUCT_DEFINITION_SHAPE('','',#${pd})`);
    const mm = E(`( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.) )`);
    const rad = E(`( NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.) )`);
    const sr = E(`( NAMED_UNIT(*) SI_UNIT($,.STERADIAN.) SOLID_ANGLE_UNIT() )`);
    const unc = E(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-06),#${mm},'distance_accuracy_value','confusion accuracy')`);
    const ctx = E(`( GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#${unc})) GLOBAL_UNIT_ASSIGNED_CONTEXT((#${mm},#${rad},#${sr})) REPRESENTATION_CONTEXT('Context #1','3D Context with UNIT and UNCERTAINTY') )`);
    const origin = E(`AXIS2_PLACEMENT_3D('',#${E(`CARTESIAN_POINT('',(0.,0.,0.))`)},#${dir(0, 0, 1)},#${dir(1, 0, 0)})`);
    const absr = E(`ADVANCED_BREP_SHAPE_REPRESENTATION(${stepStr(name)},(#${origin},#${brep}),#${ctx})`);
    E(`SHAPE_DEFINITION_REPRESENTATION(#${pds},#${absr})`);
    void ctxLines;
    const now = new Date().toISOString().slice(0, 19);
    const text = [
      "ISO-10303-21;", "HEADER;",
      `FILE_DESCRIPTION((${stepStr(APP_NAME + " faceted solid")}),'2;1');`,
      `FILE_NAME(${stepStr(name + ".step")},'${now}',(${stepStr(APP_NAME)}),(''),${stepStr(APP_NAME)},${stepStr(APP_NAME)},'');`,
      "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));", "ENDSEC;", "DATA;",
    ].concat(lines, ["ENDSEC;", "END-ISO-10303-21;", ""]).join("\n");
    let badEdgeUse = 0; for (const [, r] of ecMap) if (r.uses !== 2) badEdgeUse++;
    return { text, faces: faceIds.length, edges: ecMap.size, vertices: vxId.size, loops: loopsTotal, badEdgeUse };
  }

  return {
    TAU, inv, invInverse, toothSystem, xMin, thicknessAt, meshCalc, contactRatio, spaceHalfAngle,
    halfSpace, assembleOutline, buildExternal, buildInternal, volumeArea, checkManifold, buildSTL, buildSTEP,
    triangulate, annulus, borePoly,
  };
})();
if (typeof module !== "undefined") module.exports = GearCore;
