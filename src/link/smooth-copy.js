/* ============================================================================
   SMOOTH COPY (v0.3.8, Slider_Smooth_Copy_Spec.md) -- Copy the skid's bottom, smoothly.
   Pure: given the slider's P (without the copy hook), its placement and the skid's bottom
   line, it solves ONE smooth thickness line T(x) for the whole slider and returns the
   hook-4 scale, the extra loft stations and the readouts.

     target  for each slider-local x, how thick the slider may be before its rock face
             reaches the skid's line + d, measured ALONG the slider's own thickness
             direction (so a pitched slider is mapped exactly: v0.3.6 measured straight
             down from the flat-face point, which put a pitched copy up to 3 mm below the
             skid on one ramp and 0.5 mm above it on the belly);
     solve   min  bending + pull toward the skid (belly hard, ramps by Hug)
             s.t. never past the skid (T <= cap), min thickness and bolt walls (T >= lo),
                  every bend at least R (|T''| <= (1+T'^2)^1.5 / R),
                  one smooth rise from the skid to each tip (Taper to the tips),
                  the tips keep their own thickness;
             a small banded QP (half-bandwidth 2), solved by ADMM with a banded LDL^T.
             Fixed settings and iteration order, so the same inputs give the same bits.
   ========================================================================== */
const SMOOTH_COPY = { h: 0.4, Wbend: 1, Wbelly: 400, Wramp: 40, Wown: 40, slopeBelly: Math.tan(12 * Math.PI / 180), maxIter: 120, elastic: 2e4 };

function makeSmoothCopy(SL) {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smootherstep = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (t * 6 - 15) + 10);

  /* ---- symmetric pentadiagonal LDL^T: d0 main, d1 first off, d2 second off ---- */
  function bandFactor(d0, d1, d2) {
    const n = d0.length, D = new Float64Array(n), a = new Float64Array(n), b = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let Di = d0[i];
      if (i >= 2) { b[i] = d2[i - 2] / D[i - 2]; }
      if (i >= 1) { a[i] = (d1[i - 1] - (i >= 2 ? b[i] * D[i - 2] * a[i - 1] : 0)) / D[i - 1]; Di -= a[i] * a[i] * D[i - 1]; }
      if (i >= 2) Di -= b[i] * b[i] * D[i - 2];
      D[i] = Di;
    }
    return { n, D, a, b };
  }
  function bandSolve(F, rhs, out) {
    const { n, D, a, b } = F, y = out;
    for (let i = 0; i < n; i++) { let v = rhs[i]; if (i >= 1) v -= a[i] * y[i - 1]; if (i >= 2) v -= b[i] * y[i - 2]; y[i] = v; }
    for (let i = 0; i < n; i++) y[i] /= D[i];
    for (let i = n - 1; i >= 0; i--) { let v = y[i]; if (i + 1 < n) v -= a[i + 1] * y[i + 1]; if (i + 2 < n) v -= b[i + 2] * y[i + 2]; y[i] = v; }
    return y;
  }

  /* ---- the QP:  min  Wb/h^3 sum (D2 x)^2 + sum w h (x - r)^2  [+ E sum t]
       s.t.  lo <= x <= hi                       (hard: the skid is the bottom, bolts, min thickness)
             l1 - t1 <= D1 x / h <= u1 + t1       (the no-dip rule; elastic)
             l2 - t2 <= s2 D2 x <= u2 + t2        (the bend limit; elastic)
             t >= 0
     The elastic slacks t cost E each, so they are 0 whenever the hard bounds allow and show exactly
     where the radius (or the no-dip rule) had to give. Bounds with lo = hi become stiff penalties.
     Primal-dual interior point (Mehrotra). Each slack belongs to one stencil, so it is eliminated
     in the Newton step and every system stays pentadiagonal: one banded LDL^T per step. */
  function qp(n, h, w, r, lo, hi, l1, u1, l2, u2, s2, extra) {
    const Wb = SMOOTH_COPY.Wbend * 2 / (h * h * h), PIN = 1e6, E = SMOOTH_COPY.elastic;
    const p0 = new Float64Array(n), p1 = new Float64Array(n), p2 = new Float64Array(n), q = new Float64Array(n);
    for (let i = 0; i < n; i++) { p0[i] = 2 * w[i] * h; q[i] = -2 * w[i] * h * r[i]; }
    for (let j = 0; j < n - 2; j++) { p0[j] += Wb; p0[j + 1] += 4 * Wb; p0[j + 2] += Wb; p1[j] -= 2 * Wb; p1[j + 1] -= 2 * Wb; p2[j] += Wb; }
    const addPin = (k, c, v) => {
      for (let a = 0; a < 3; a++) { if (!c[a] || k + a >= n) continue; q[k + a] -= 2 * PIN * c[a] * v;
        for (let b2 = a; b2 < 3; b2++) { if (!c[b2] || k + b2 >= n) continue; const v2 = 2 * PIN * c[a] * c[b2], d = b2 - a; if (d === 0) p0[k + a] += v2; else if (d === 1) p1[k + a] += v2; else p2[k + a] += v2; } }
    };
    /* rows: g.x + ct * t[tj] <= b. Stored flat for speed. */
    const RK = [], RC = [], RB = [], RT = [], RS = []; // k, [c0,c1,c2], b, slack index (-1 none), sign of the stencil
    const TK = [], TC = [], TKIND = []; // per slack: stencil k, coefficients, kind (1 bend, 2 no-dip)
    const hard = (k, c, l, u) => {
      if (l > -Infinity && u < Infinity && u - l < 1e-9) { addPin(k, c, (l + u) / 2); return; }
      if (u < Infinity) { RK.push(k); RC.push(c); RB.push(u); RT.push(-1); RS.push(1); }
      if (l > -Infinity) { RK.push(k); RC.push(c.map(v => -v)); RB.push(-l); RT.push(-1); RS.push(-1); }
    };
    const elastic = (k, c, l, u, kind) => {
      if (l > -Infinity && u < Infinity && u - l < 1e-9) { addPin(k, c, (l + u) / 2); return; }
      if (!(l > -Infinity) && !(u < Infinity)) return;
      const tj = TK.length; TK.push(k); TC.push(c); TKIND.push(kind);
      if (u < Infinity) { RK.push(k); RC.push(c); RB.push(u); RT.push(tj); RS.push(1); }
      if (l > -Infinity) { RK.push(k); RC.push(c.map(v => -v)); RB.push(-l); RT.push(tj); RS.push(-1); }
    };
    for (let i = 0; i < n; i++) hard(i, [1, 0, 0], lo[i], hi[i]);
    if (extra) for (const e of extra) { RK.push(e[0]); RC.push([e[1], e[2], 0]); RB.push(e[3]); RT.push(-1); RS.push(1); } // the cap between samples
    for (let j = 0; j < n - 1; j++) elastic(j, [-1 / h, 1 / h, 0], l1[j], u1[j], 2);
    for (let j = 0; j < n - 2; j++) elastic(j, [s2, -2 * s2, s2], l2[j], u2[j], 1);
    const nt = TK.length, mx = RK.length, m = mx + nt; // + one "t >= 0" row per slack
    // scale the objective so the elastic cost is 10: the same minimiser, a well-centred interior-point start
    const sc = 10 / E; for (let i = 0; i < n; i++) { p0[i] *= sc; p1[i] *= sc; p2[i] *= sc; q[i] *= sc; }
    const Ee = 10;
    const x = new Float64Array(n), t = new Float64Array(nt), s = new Float64Array(m), z = new Float64Array(m);
    const gxOf = (row, xv) => { const k = RK[row], c = RC[row]; let v = c[0] * xv[k]; if (c[1]) v += c[1] * xv[k + 1]; if (c[2]) v += c[2] * xv[k + 2]; return v; };
    const Gv = (xv, tv, out) => { for (let rr = 0; rr < mx; rr++) out[rr] = gxOf(rr, xv) - (RT[rr] >= 0 ? tv[RT[rr]] : 0); for (let j = 0; j < nt; j++) out[mx + j] = -tv[j]; return out; };
    const GTu = (u, ox, ot) => { ox.fill(0); ot.fill(0);
      for (let rr = 0; rr < mx; rr++) { const k = RK[rr], c = RC[rr], v = u[rr]; ox[k] += c[0] * v; if (c[1]) ox[k + 1] += c[1] * v; if (c[2]) ox[k + 2] += c[2] * v; if (RT[rr] >= 0) ot[RT[rr]] -= v; }
      for (let j = 0; j < nt; j++) ot[j] -= u[mx + j]; };
    const bOf = rr => rr < mx ? RB[rr] : 0;
    const Pxv = (xv, out) => { for (let i = 0; i < n; i++) { let v = p0[i] * xv[i]; if (i + 1 < n) v += p1[i] * xv[i + 1]; if (i + 2 < n) v += p2[i] * xv[i + 2]; if (i >= 1) v += p1[i - 1] * xv[i - 1]; if (i >= 2) v += p2[i - 2] * xv[i - 2]; out[i] = v; } return out; };
    for (let i = 0; i < n; i++) x[i] = clamp(isFinite(r[i]) ? r[i] : 0, lo[i], hi[i]);
    const gv = new Float64Array(m);
    { const g0 = new Float64Array(m); Gv(x, t, g0); for (let rr = 0; rr < mx; rr++) if (RT[rr] >= 0) t[RT[rr]] = Math.max(t[RT[rr]], g0[rr] - RB[rr]); for (let j = 0; j < nt; j++) t[j] += 1; }
    Gv(x, t, gv); for (let rr = 0; rr < m; rr++) { s[rr] = Math.max(1, bOf(rr) - gv[rr]); z[rr] = 1; }
    const rdx = new Float64Array(n), rdt = new Float64Array(nt), rp = new Float64Array(m), rc = new Float64Array(m), u = new Float64Array(m);
    const ox = new Float64Array(n), ot = new Float64Array(nt), rhsx = new Float64Array(n), rhst = new Float64Array(nt), dx = new Float64Array(n), dt = new Float64Array(nt), ds = new Float64Array(m), dz = new Float64Array(m);
    const dxa = new Float64Array(n), dta = new Float64Array(nt), dsa = new Float64Array(m), dza = new Float64Array(m);
    const beta = new Float64Array(nt), ktt = new Float64Array(nt), du = new Float64Array(nt), dl = new Float64Array(nt), gd = new Float64Array(m);
    let F = null;
    const factorK = () => {
      const d0 = Float64Array.from(p0), d1 = Float64Array.from(p1), d2 = Float64Array.from(p2);
      const add = (k, c, f) => { for (let a = 0; a < 3; a++) { if (!c[a]) continue; for (let b2 = a; b2 < 3; b2++) { if (!c[b2]) continue; const v = f * c[a] * c[b2], d = b2 - a; if (d === 0) d0[k + a] += v; else if (d === 1) d1[k + a] += v; else d2[k + a] += v; } } };
      beta.fill(0); ktt.fill(0); du.fill(0); dl.fill(0);
      for (let rr = 0; rr < mx; rr++) { const D = z[rr] / s[rr];
        if (RT[rr] < 0) { add(RK[rr], RC[rr], D); continue; }
        const j = RT[rr]; beta[j] += -D * RS[rr]; ktt[j] += D; if (RS[rr] > 0) du[j] += D; else dl[j] += D; }
      // the slack eliminated in closed form (no cancellation): Du + Dl - (Dl - Du)^2 / Ktt = (4 Du Dl + Dn (Du + Dl)) / Ktt
      for (let j = 0; j < nt; j++) { const Dn = z[mx + j] / s[mx + j]; ktt[j] += Dn; add(TK[j], TC[j], (4 * du[j] * dl[j] + Dn * (du[j] + dl[j])) / ktt[j]); }
      F = bandFactor(d0, d1, d2);
    };
    // Newton direction: K [dx; dt] = -[rdx; rdt] - G' S^-1 (-rc + Z rp); then ds, dz
    const direction = (oX, oT, oS, oZ) => {
      for (let rr = 0; rr < m; rr++) u[rr] = (-rc[rr] + z[rr] * rp[rr]) / s[rr];
      GTu(u, ox, ot);
      for (let i = 0; i < n; i++) rhsx[i] = -rdx[i] - ox[i];
      for (let j = 0; j < nt; j++) rhst[j] = -rdt[j] - ot[j];
      // eliminate t: (Kxx - sum beta^2/ktt g g') dx = rhsx - sum g beta rhst / ktt
      for (let j = 0; j < nt; j++) { const f = beta[j] * rhst[j] / ktt[j], k = TK[j], c = TC[j]; rhsx[k] -= c[0] * f; if (c[1]) rhsx[k + 1] -= c[1] * f; if (c[2]) rhsx[k + 2] -= c[2] * f; }
      bandSolve(F, rhsx, oX);
      for (let j = 0; j < nt; j++) { const k = TK[j], c = TC[j]; let gx = c[0] * oX[k]; if (c[1]) gx += c[1] * oX[k + 1]; if (c[2]) gx += c[2] * oX[k + 2]; oT[j] = (rhst[j] - beta[j] * gx) / ktt[j]; }
      Gv(oX, oT, gd);
      for (let rr = 0; rr < m; rr++) { oS[rr] = -rp[rr] - gd[rr]; oZ[rr] = (-rc[rr] - z[rr] * oS[rr]) / s[rr]; }
    };
    const stepTo = (dS, dZ) => { let a = 1; for (let rr = 0; rr < m; rr++) { if (dS[rr] < 0) a = Math.min(a, -s[rr] / dS[rr]); if (dZ[rr] < 0) a = Math.min(a, -z[rr] / dZ[rr]); } return a; };
    let qn = 1; for (let i = 0; i < n; i++) qn = Math.max(qn, Math.abs(q[i]));
    let it = 0, resP = Infinity, resD = Infinity, mu = 0;
    const tmpT = new Float64Array(nt);
    for (; it < SMOOTH_COPY.maxIter; it++) {
      Pxv(x, rdx); GTu(z, ox, tmpT); for (let i = 0; i < n; i++) rdx[i] += q[i] + ox[i];
      for (let j = 0; j < nt; j++) rdt[j] = Ee + tmpT[j];
      Gv(x, t, gv); for (let rr = 0; rr < m; rr++) rp[rr] = gv[rr] + s[rr] - bOf(rr);
      mu = 0; for (let rr = 0; rr < m; rr++) mu += s[rr] * z[rr]; mu /= Math.max(1, m);
      resP = 0; for (let rr = 0; rr < m; rr++) resP = Math.max(resP, Math.abs(rp[rr]));
      resD = 0; for (let i = 0; i < n; i++) resD = Math.max(resD, Math.abs(rdx[i])); for (let j = 0; j < nt; j++) resD = Math.max(resD, Math.abs(rdt[j]));
      if (resP < 1e-7 && resD < 1e-7 * Math.max(qn, Ee) && mu < 1e-9) break;
      factorK();
      for (let rr = 0; rr < m; rr++) rc[rr] = s[rr] * z[rr];
      direction(dxa, dta, dsa, dza);
      const aa = stepTo(dsa, dza);
      let mua = 0; for (let rr = 0; rr < m; rr++) mua += (s[rr] + aa * dsa[rr]) * (z[rr] + aa * dza[rr]); mua /= Math.max(1, m);
      const sig = Math.pow(mua / Math.max(1e-300, mu), 3);
      for (let rr = 0; rr < m; rr++) rc[rr] = s[rr] * z[rr] + dsa[rr] * dza[rr] - sig * mu;
      direction(dx, dt, ds, dz);
      const al = Math.min(1, 0.99 * stepTo(ds, dz));
      for (let i = 0; i < n; i++) x[i] += al * dx[i];
      for (let j = 0; j < nt; j++) t[j] += al * dt[j];
      for (let rr = 0; rr < m; rr++) { s[rr] += al * ds[rr]; z[rr] += al * dz[rr]; }
    }
    // where the elastic rules had to give: bend rows (by centre index) and no-dip rows
    const bendGive = new Float64Array(n), dipGive = new Float64Array(n);
    for (let j = 0; j < nt; j++) { if (t[j] < 1e-6) continue; if (TKIND[j] === 1) bendGive[TK[j] + 1] = t[j]; else dipGive[TK[j]] = t[j] * h; }
    return { x, iters: it, rp: resP, rd: resD, bendGive, dipGive };
  }

  /* ---- natural cubic spline on a uniform grid ---- */
  function spline(x0, h, ys) {
    const n = ys.length, M = new Float64Array(n);
    if (n >= 3) { // tridiagonal for the interior second derivatives
      const c = new Float64Array(n), d = new Float64Array(n);
      for (let i = 1; i < n - 1; i++) {
        const rhs = 6 * (ys[i - 1] - 2 * ys[i] + ys[i + 1]) / (h * h), bb = 4 - (i > 1 ? c[i - 1] : 0);
        c[i] = 1 / bb; d[i] = (rhs - (i > 1 ? d[i - 1] : 0)) / bb;
      }
      for (let i = n - 2; i >= 1; i--) M[i] = d[i] - c[i] * (i + 1 < n - 1 ? M[i + 1] : 0);
    }
    return xx => {
      const f = (xx - x0) / h; let i = Math.floor(f); i = clamp(i, 0, n - 2); const t = f - i, s = 1 - t;
      return s * ys[i] + t * ys[i + 1] + h * h / 6 * ((s * s * s - s) * M[i] + (t * t * t - t) * M[i + 1]);
    };
  }

  /* ---- the skid line as a fast table (linear between 0.05 mm samples) ---- */
  function lineTable(line, d) {
    const x0 = line.x0, nn = Math.max(2, Math.ceil((line.x1 - x0) / 0.05) + 1), dx = (line.x1 - x0) / (nn - 1), z = new Float64Array(nn); // uniform, last sample exactly at the end
    for (let i = 0; i < nn; i++) { const v = line.at(i === nn - 1 ? line.x1 : x0 + i * dx); z[i] = (v === null ? NaN : v + d); }
    // the skid's end corners count too: the line runs on level for 2 samples' worth past each end, so the slider clears the corner
    const m = 2 * SMOOTH_COPY.h;
    const at = x => { if (x < x0 - m || x > line.x1 + m) return null; x = clamp(x, x0, line.x1); const f = (x - x0) / dx; let i = Math.floor(f); i = clamp(i, 0, nn - 2); const t = clamp(f - i, 0, 1), v = z[i] + (z[i + 1] - z[i]) * t; return isFinite(v) ? v : null; };
    return { at, x0, x1: line.x1, dx, z, n: nn };
  }

  /* ---- the cap: thickness at which the rock face, measured along the slider's own
     thickness direction from the flat face at local x, reaches the skid line + d ---- */
  function capAt(plc, tab, xl) {
    const F = plc.toI(xl, plc.vFlat), G = plc.toI(xl, plc.vFlat - plc.up), nx = G[0] - F[0], nz = G[1] - F[1];
    const g = t => { const x = F[0] + t * nx, zk = tab.at(x); return zk === null ? null : F[1] + t * nz - zk; };
    const g0 = g(0); if (g0 === null) { // the flat-face point is beyond the skid: does the ray still enter it?
      // with a pitch the ray leans; step along it until it is over the skid or too deep
      let t = 0, gg = null; for (; t <= 120; t += 0.5) { gg = g(t); if (gg !== null) break; }
      if (gg === null) return null;
      if (gg <= 0) { // it enters over the skid already below its line: the cap is the skid's end (where it enters)
        let a = Math.max(0, t - 0.5), b = t; for (let k = 0; k < 40; k++) { const mid = (a + b) / 2; if (g(mid) === null) a = mid; else b = mid; }
        return { t: b, x: F[0] + b * nx, entered: true };
      }
      const c = capFrom(g, t, gg, nx, F); if (c) c.entered = true; return c;
    }
    if (g0 <= 0) return { t: 0, x: F[0] };
    return capFrom(g, 0, g0, nx, F);
  }
  function capFrom(g, t0, g0, nx, F) {
    let a = t0, ga = g0, b = null;
    for (let t = t0 + 0.5; t <= 200; t += 0.5) { const gt = g(t); if (gt === null) return null; if (gt <= 0) { b = t; break; } a = t; ga = gt; }
    if (b === null) return null;
    for (let k = 0; k < 44; k++) { const mid = (a + b) / 2, gm = g(mid); if (gm === null) return null; if (gm > 0) a = mid; else b = mid; }
    const t = (a + b) / 2; return { t, x: F[0] + t * nx };
  }

  /* ---- main ---- */
  function solve(P, ctx, line, opt) {
    const plc = ctx.plc, L = +P.sliderLength || 0, U = +P.sliderWidth || 0;
    if (!(L > 1 && U > 0) || !line || !plc.height) return null;
    const d = plc.height.want, tab = lineTable(line, d);
    const own = Object.assign({}, P, { _bottomScale: null, _extraStations: null, _bottomScaleBase: false, _bottomEdges: null });
    const base = Object.assign({}, own, { intPadBoost: 0, endShapeEnabled: false });
    // the base field's deepest column (no pads): one u for the whole part
    let uStar = 0, best = -1; for (let j = 0; j <= 48; j++) { const u = U * j / 48, t = SL.taperedRailThicknessAt(base, L / 2, u, U); if (t > best + 1e-12) { best = t; uStar = u; } }
    /* v0.5.3 Top mode (opt.edges, Slider_Top_Height_Spec.md §5.5): the far edge keeps its own thickness */
    const edges = !!opt.edges, uFar = uStar < U / 2 ? U : 0;
    const farOwn = xl => SL.taperedRailThicknessAt(base, xl, uFar, U);
    const flatSection = Math.abs(SL.taperedRailThicknessAt(base, L / 2, uStar, U) - farOwn(L / 2)) < 0.05;
    const sminK = (a, b, k) => { const hh = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - hh * hh * k / 4; }; // C1 soft minimum
    const deepOwn = xl => { let m = 0; for (let j = 0; j <= 8; j++) m = Math.max(m, SL.taperedRailThicknessAt(own, xl, U * j / 8, U)); return Math.max(m, SL.taperedRailThicknessAt(own, xl, uStar, U)); };
    const baseDeep = xl => SL.taperedRailThicknessAt(base, xl, uStar, U);
    const radius = clamp(+opt.radius || 30, 2, 100), hug = clamp((opt.hug == null ? 40 : +opt.hug) / 100, 0, 1), outside = opt.outside === "own" ? "own" : "taper", blend = clamp(+opt.blend || 0, 0, 40);
    const tm = [Date.now()];
    const n = Math.max(9, Math.round(L / SMOOTH_COPY.h) + 1), h = L / (n - 1), xs = new Float64Array(n);
    for (let i = 0; i < n; i++) xs[i] = i * h;
    const entered = new Uint8Array(n), cap = new Float64Array(n), hitX = new Float64Array(n), has = new Uint8Array(n), nat = new Float64Array(n), bas = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const c = capAt(plc, tab, xs[i]); if (c) { has[i] = 1; cap[i] = c.t; hitX[i] = c.x; entered[i] = c.entered ? 1 : 0; } else { cap[i] = Infinity; hitX[i] = NaN; }
      nat[i] = deepOwn(xs[i]); bas[i] = baseDeep(xs[i]);
    }
    tm.push(Date.now());
    let i0 = -1, i1 = -1; for (let i = 0; i < n; i++) if (has[i]) { if (i0 < 0) i0 = i; i1 = i; }
    if (i0 < 0 || i1 - i0 < 2) return null;
    /* belly: the run of the skid line around its lowest point where it is (nearly) flat */
    const slopeAt = k => { const a = Math.max(0, k - 5), b = Math.min(tab.n - 1, k + 5); return (tab.z[b] - tab.z[a]) / ((b - a) * tab.dx); };
    let ka = -1, kb = -1; // the longest run where the skid line is (nearly) flat
    for (let k = 0, s0 = -1; k <= tab.n; k++) {
      const flat = k < tab.n && Math.abs(slopeAt(k)) <= SMOOTH_COPY.slopeBelly;
      if (flat && s0 < 0) s0 = k;
      if (!flat && s0 >= 0) { if (k - 1 - s0 > kb - ka) { ka = s0; kb = k - 1; } s0 = -1; }
    }
    const bxa = ka < 0 ? Infinity : tab.x0 + ka * tab.dx, bxb = ka < 0 ? -Infinity : tab.x0 + kb * tab.dx;
    const zone = new Uint8Array(n); // 0 outside, 1 ramp, 2 belly
    // a ray from beyond the skid's end that leans into it (a pitched slider) only limits: it isn't skid to follow
    for (let i = 0; i < n; i++) if (has[i] && !entered[i]) zone[i] = (hitX[i] >= bxa - 1e-9 && hitX[i] <= bxb + 1e-9) ? 2 : 1;
    let ia = -1, ib = -1; for (let i = 0; i < n; i++) if (zone[i] === 2) { if (ia < 0) ia = i; ib = i; }
    /* the cap between samples: (1-s) T_i + s T_i+1 <= cap(x_i + s h) -- at a skid corner the cap bends
       sharply, and a line that meets it only at the samples can slip under the corner between them */
    const extra = [];
    for (let i = 0; i < n - 1; i++) {
      if (!has[i] && !has[i + 1]) continue;
      const kink = (i > 0 && i < n - 2 && has[i - 1] && has[i + 2]) ? Math.abs(cap[i - 1] - cap[i] - cap[i + 1] + cap[i + 2]) : Infinity;
      for (const sf of (kink > 0.02 ? [0.25, 0.5, 0.75] : [0.5])) { const c = capAt(plc, tab, xs[i] + sf * h); if (c) extra.push([i, 1 - sf, sf, c.t]); }
    }
    if (ia < 0) { let im = i0; for (let i = i0; i <= i1; i++) if (cap[i] > cap[im]) im = i; ia = ib = im; }
    /* bounds */
    const lo = new Float64Array(n), hi = new Float64Array(n), w = new Float64Array(n), r = new Float64Array(n);
    const conflicts = [];
    for (let i = 0; i < n; i++) { lo[i] = Math.min(1.5, nat[i]); hi[i] = has[i] ? cap[i] : Infinity; }
    // through-body bolts win: wall under each bolt (want + r + 1.0 at its column) over its pocket
    const specs = SL.integratedBoltSpecs ? SL.integratedBoltSpecs(own, U) : [];
    const ratioAt = (xl, u) => { const bt = SL.taperedRailThicknessAt(base, xl, u, U); return bt > 1e-6 ? baseDeep(xl) / bt : 1; };
    const bolts = specs.map(b => ({ x: b.mx, span: (b.hasHead ? b.R + Math.max(0, +own.intPocketChamfer || 0) : b.r) }));
    specs.forEach(b => {
      /* the bore (r, wall 1.0 as the E.3a rule) and the head pocket (R + rim flare, wall 0.6) each need
         body below their circle: want + sqrt(rho^2 - dx^2) + wall at the bolt's column */
      const want = +b.want || 0, flare = b.hasHead ? Math.max(0, +own.intPocketChamfer || 0) : 0;
      const circles = [[b.r, 1.0]]; if (b.hasHead) circles.push([b.R + flare, 0.6]);
      for (let i = 0; i < n; i++) {
        const dx = Math.abs(xs[i] - b.mx); let need = 0;
        for (const [rho, wall] of circles) if (dx < rho) need = Math.max(need, want + Math.sqrt(rho * rho - dx * dx) + wall);
        if (need > 0) {
          if (edges && !flatSection) { // t'(uFrame) = tFar + (T - tFar) f  ->  T >= tFar + (need - tFar) / f
            const tF = farOwn(xs[i]), tR = baseDeep(xs[i]), f = tR - tF > 1e-6 ? (SL.taperedRailThicknessAt(base, xs[i], b.uFrame, U) - tF) / (tR - tF) : 1;
            lo[i] = Math.max(lo[i], f > 0.05 ? tF + (need - tF) / f : need);
          } else lo[i] = Math.max(lo[i], need * ratioAt(xs[i], b.uFrame));
        }
      }
    });
    /* v0.5.3 floor (opt.floor, a truck z): nothing below the skid's belly plane, over the whole length. At each station
       the rock face at thickness T sits at z0 - c T (c = cos of the pitch), so the cap is T <= (z0 - floor) / c */
    const hiSkid = Float64Array.from(hi), floorCap = new Float64Array(n).fill(Infinity);
    if (opt.floor != null && isFinite(opt.floor)) {
      const vAt = T => plc.vFlat - plc.up * T;
      for (let i = 0; i < n; i++) { const z0 = plc.toI(xs[i], vAt(0))[1], c = z0 - plc.toI(xs[i], vAt(1))[1]; if (c > 1e-6) { floorCap[i] = (z0 - opt.floor) / c; hi[i] = Math.min(hi[i], floorCap[i]); } }
    }
    // the bolt wins: no cap there (a clash of 0.05 mm or less is the height rule's rounding, not reported)
    const floorConf = [];
    for (let i = 0; i < n; i++) if (hi[i] < lo[i] - 1e-9) { if (lo[i] - hi[i] > 0.05) (hiSkid[i] >= lo[i] - 0.05 ? floorConf : conflicts).push(xs[i]); hi[i] = Infinity; }
    // tips keep their own thickness (or the cap, when the skid reaches past the tip). Tapering to the tips,
    // a tip can't be thicker than the thinnest the skid allows between it and the belly, or the rise would dip.
    const tipThin = [0, 0], floorThin = [0, 0], tipAim = [null, null];
    for (const [side, i] of [[0, 0], [1, n - 1]]) {
      let v = nat[i];
      if (outside === "taper") { let m = Infinity; if (side === 0) { for (let k = 0; k <= ia; k++) m = Math.min(m, hiSkid[k] < lo[k] - 1e-9 ? Infinity : hiSkid[k]); } else { for (let k = ib; k < n; k++) m = Math.min(m, hiSkid[k] < lo[k] - 1e-9 ? Infinity : hiSkid[k]); }
        if (v > m) { tipThin[side] = v - m; v = m; } }
      if (v > floorCap[i]) floorThin[side] = v - Math.max(floorCap[i], lo[i]);
      v = clamp(v, lo[i], hi[i]);
      /* v0.5.3 Top mode: a tip may come down from its own thickness (never up) where a smooth rise from the skid
         needs it -- with the top lowered, an R-limited curve off a steep ramp can't level out in time -- pulled
         toward it, and reported as thinned */
      if (edges && outside === "taper" && !has[i]) { hi[i] = v; tipAim[side] = v; } else { lo[i] = hi[i] = v; }
    }
    // between-sample caps never fight a hard lower bound (a bolt wall, a pinned tip): those win, as at the samples
    for (const e of extra) { const i = e[0]; if (hi[i] === Infinity && has[i] || hi[i + 1] === Infinity && has[i + 1]) { e[3] = Infinity; continue; } e[3] = Math.max(e[3], e[1] * lo[i] + e[2] * lo[i + 1]); }
    for (let k = extra.length - 1; k >= 0; k--) if (!isFinite(extra[k][3])) extra.splice(k, 1);
    /* targets and weights */
    for (let i = 0; i < n; i++) {
      if (zone[i] === 2) { r[i] = cap[i]; w[i] = SMOOTH_COPY.Wbelly; }
      else if (zone[i] === 1) { r[i] = cap[i]; w[i] = SMOOTH_COPY.Wramp * hug * hug; }
      else { r[i] = nat[i]; w[i] = 0; }
    }
    if (tipAim[0] !== null) { r[0] = tipAim[0]; w[0] = SMOOTH_COPY.Wbelly; }
    if (tipAim[1] !== null) { r[n - 1] = tipAim[1]; w[n - 1] = SMOOTH_COPY.Wbelly; }
    if (outside === "own") { // ease back to the slider's own shape over the blend, then hold it
      for (let i = 0; i < n; i++) if (!has[i]) {
        const dist = i < i0 ? (i0 - i) * h : (i - i1) * h;
        const s = blend > 0 ? smootherstep(dist / blend) : 1;
        // the pull to the slider's own shape grows smoothly (x 10^4 over the blend), so the curvature does too: no pin, no step
        w[i] = SMOOTH_COPY.Wown * s * Math.pow(10, 4 * s); r[i] = nat[i];
      }
    }
    /* monotone: one rise from each tip to the belly (Taper to the tips) */
    const l1 = new Float64Array(n - 1).fill(-Infinity), u1 = new Float64Array(n - 1).fill(Infinity);
    if (outside === "taper") { for (let j = 0; j < ia; j++) l1[j] = 0; for (let j = ib; j < n - 1; j++) u1[j] = 0; }
    // the tips keep their own slope too (where the skid doesn't reach them), so the taper leaves each tip as the slider's own does
    if (!has[0] && tipAim[0] === null) { const s0 = (nat[1] - nat[0]) / h; l1[0] = u1[0] = (outside === "taper" ? Math.max(0, s0) : s0); }
    if (!has[n - 1] && tipAim[1] === null) { const s1 = (nat[n - 1] - nat[n - 2]) / h; l1[n - 2] = u1[n - 2] = (outside === "taper" ? Math.min(0, s1) : s1); }
    /* curvature: |T''| <= (1 + T'^2)^1.5 / R, row-scaled by R so the bounds are ~1 */
    const s2 = radius / (h * h);
    /* v0.5.3 Top mode, decision 3: where a through-body bolt sits at a belly-to-ramp corner, that end of the skid
       (its ramp and the corner at the skid's end) bends as tightly as the skid's own corners (R 3); the full
       radius everywhere else */
    const relax = new Float64Array(Math.max(0, n - 2)).fill(1), relaxed = [];
    if (edges && outside === "taper" && radius > 3) {
      const rLoc = 3, k3 = Math.round(3 / h);
      const near = xc => bolts.some(b => Math.abs(b.x - xc) <= b.span + 3);
      const ends = [[Math.max(0, i0 - k3), Math.min(n - 1, ia + k3), xs[ia]], [Math.max(0, ib - k3), Math.min(n - 1, i1 + k3), xs[ib]]];
      for (const [a, b, xc] of ends) if (near(xc)) { for (let j = Math.max(0, a - 1); j <= Math.min(n - 3, b - 1); j++) relax[j] = radius / rLoc; relaxed.push([xs[a], xs[b]]); }
    }
    const curvBounds = slope => { const l2 = new Float64Array(n - 2), u2 = new Float64Array(n - 2);
      for (let j = 0; j < n - 2; j++) { let s = Infinity; if (slope) for (let k = Math.max(0, j - 1); k <= Math.min(n - 1, j + 3); k++) s = Math.min(s, Math.abs(slope[k])); else s = 0; const c = 0.9 * Math.pow(1 + s * s, 1.5) * relax[j]; l2[j] = -c; u2[j] = c; } return [l2, u2]; }; // 10 % to spare for the slope changing between passes
    // a first guess at the slope: the cap / own line
    const guess = new Float64Array(n); for (let i = 0; i < n; i++) guess[i] = has[i] ? cap[i] : nat[i];
    const slopeOf = v => { const s = new Float64Array(n); for (let i = 0; i < n; i++) { const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2); s[i] = (v[b] - v[a]) / ((b - a) * h); } return s; };
    let sol = null, slope = slopeOf(guess), iters = 0, failed = false; const trace = [];
    for (let pass = 0; pass < 2; pass++) { // pass 2 bounds the bends with the slopes of pass 1
      const [l2, u2] = curvBounds(slope);
      if (opt.dump) opt.dump.push({ n, h, w: Array.from(w), r: Array.from(r), lo: Array.from(lo), hi: Array.from(hi), l1: Array.from(l1), u1: Array.from(u1), l2: Array.from(l2), u2: Array.from(u2), s2, ia, ib, i0, i1 });
      let res = qp(n, h, w, r, lo, hi, l1, u1, l2, u2, s2, extra);
      const bad = q2 => !(q2.rp < 1e-3) || q2.x.some(v => !isFinite(v) || Math.abs(v) > 1e4);
      if (bad(res)) { iters += res.iters; res = qp(n, h, w, r, lo, hi, l1, u1, l2, u2, s2, null); trace.push({ retry: true }); } // without the between-sample caps
      if (bad(res)) { failed = true; break; }
      sol = res; iters += sol.iters; trace.push({ iters: sol.iters, rp: sol.rp, rd: sol.rd });
      slope = slopeOf(sol.x);
    }
    tm.push(Date.now());
    if (!sol) return null; // the solve failed: the caller falls back to the Exact copy and says so
    let viol = 0; for (let i = 0; i < n; i++) viol = Math.max(viol, sol.x[i] - hi[i], lo[i] - sol.x[i]);
    const feasible = viol <= 0.01;
    let gaveA = Infinity, gaveB = -Infinity, dipA = Infinity, dipB = -Infinity, dipDepth = 0;
    for (let i = 0; i < n; i++) { if (sol.bendGive[i] > 1e-3) { gaveA = Math.min(gaveA, xs[i]); gaveB = Math.max(gaveB, xs[i]); } }
    for (let i = 1; i < n; i++) { const up = i <= ia ? sol.x[i - 1] - sol.x[i] : i > ib ? sol.x[i] - sol.x[i - 1] : 0; if (outside === "taper" && up > 0) { dipDepth += up; if (up > 1e-3) { dipA = Math.min(dipA, xs[i]); dipB = Math.max(dipB, xs[i]); } } }
    const T = new Float64Array(n); for (let i = 0; i < n; i++) T[i] = clamp(sol.x[i], lo[i], hi[i]);
    if (tipAim[0] !== null && tipAim[0] - T[0] > tipThin[0]) tipThin[0] = tipAim[0] - T[0] + tipThin[0];
    if (tipAim[1] !== null && tipAim[1] - T[n - 1] > 0) tipThin[1] += tipAim[1] - T[n - 1];
    /* the hook: k(x) = T(x) / base deepest(x) */
    const Tf = spline(0, h, T), memo = new Map();
    const fn = x => { let k = memo.get(x); if (k !== undefined) return k; const bd = baseDeep(clamp(x, 0, L)); k = bd > 1e-6 ? Math.max(0, Tf(clamp(x, 0, L))) / bd : 1; memo.set(x, k); return k; };
    /* v0.5.3 Top mode: the hook's edges (core HOOK 4 "edges") and their readouts */
    let edgeOut = null;
    if (edges) {
      const Tx = x => Math.max(0, Tf(clamp(x, 0, L))), tOut = x => sminK(farOwn(clamp(x, 0, L)), Tx(x), 0.5);
      const hook = { T: Tx, tOut, uStar, uFar };
      // where the far edge meets the frame side (the section goes level across the width), and the thinnest column
      let meetA = Infinity, meetB = -Infinity, thin = Infinity, thinAt = null, thinU = null, thinOwn = Infinity;
      const Pe = Object.assign({}, own, { _bottomScaleBase: "edges", _bottomEdges: hook, _bottomScale: null, _extraStations: null, intPadBoost: 0 });
      for (let i = 0; i < n; i += 2) {
        const x = xs[i], tF = farOwn(x);
        if (!flatSection && T[i] < tF + 0.05) { meetA = Math.min(meetA, x); meetB = Math.max(meetB, x); }
        for (let j = 0; j <= 12; j++) { const u = U * j / 12, t = SL.taperedRailThicknessAt(Pe, x, u, U); if (t < thin) { thin = t; thinAt = x; thinU = u; thinOwn = SL.taperedRailThicknessAt(base, x, u, U); } }
      }
      let floorBelow = 0; for (let i = 0; i < n; i++) if (isFinite(floorCap[i])) floorBelow = Math.max(floorBelow, T[i] - floorCap[i]);
      edgeOut = { hook, uStar, uFar, flatSection, meet: isFinite(meetA) ? [meetA, meetB] : null, thin, thinAt, thinU, thinOwn, floorBelow };
    }
    /* stations: <= 1 deg of turn between them, 0.25 .. 1.5 mm apart, at most 400 */
    const ang = new Float64Array(n); for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); ang[i] = Math.atan2(T[b] - T[a], (b - a) * h); }
    let stations = [], acc = 0, last = 0;
    for (let i = 1; i < n - 1; i++) { acc += Math.abs(ang[i] - ang[i - 1]) * 180 / Math.PI; if (acc >= 0.9 || xs[i] - last >= 1.5) { stations.push(+xs[i].toFixed(4)); acc = 0; last = xs[i]; } }
    if (stations.length > 400) { const k = stations.length / 400; stations = Array.from({ length: 400 }, (_, j) => stations[Math.floor(j * k)]); }
    /* readouts */
    let minR = Infinity, rAt = null, belly = 0, bellyN = 0, lift = 0, liftAt = null, below = 0, infl = [0, 0], prevSg = [0, 0];
    const rA = outside === "own" ? xs[i0] - blend : -1, rB = outside === "own" ? xs[i1] + blend : L + 1; // own shape: the slider's own curves aren't the copy's
    for (let i = 1; i < n - 1; i++) {
      if (xs[i] < rA || xs[i] > rB) continue;
      const d1 = (T[i + 1] - T[i - 1]) / (2 * h), d2 = (T[i - 1] - 2 * T[i] + T[i + 1]) / (h * h), k = Math.abs(d2) / Math.pow(1 + d1 * d1, 1.5);
      if (k > 1e-9 && 1 / k < minR) { minR = 1 / k; rAt = xs[i]; }
      const side = i < (ia + ib) / 2 ? 0 : 1, sg = Math.abs(d2) < 0.1 / radius ? 0 : Math.sign(d2); // straight (R > 10 x the radius) carries no sign
      if (xs[i] < 1 || xs[i] > L - 1) continue; // the tips' own slope is held: their first sample isn't a wave
      if (sg && sg !== prevSg[side]) { if (prevSg[side]) infl[side]++; prevSg[side] = sg; }
    }
    for (let i = 0; i < n; i++) if (has[i]) below = Math.max(below, T[i] - cap[i]);
    for (let i = 0; i < n; i++) if (zone[i] > 0) { // lift and flush: only where the skid is followed
      if (zone[i] === 2) { bellyN++; const edge = Math.min(i - ia, ib - i) * h; if (edge > 0.5 * radius + 2) belly = Math.max(belly, cap[i] - T[i]); } // flush away from the rounded corners (that's the lift)
      else if (cap[i] - T[i] > lift) { lift = cap[i] - T[i]; liftAt = xs[i]; }
    }
    // how far rounding lifts the line off the belly-to-ramp corners (the readout that was asked for)
    let cornerLift = 0; for (let i = 0; i < n; i++) if (zone[i] > 0 && (Math.abs(i - ia) * h < 8 || Math.abs(i - ib) * h < 8)) cornerLift = Math.max(cornerLift, cap[i] - T[i]);
    const toL = i => xs[i];
    return {
      fn, stations, T, xs, cap, has, zone, h, n,
      la: toL(i0), lb: toL(i1), bellyA: toL(ia), bellyB: toL(ib),
      radius, reached: (isFinite(gaveA) || minR < 0.85 * radius) ? Math.min(radius, minR) : radius, gave: isFinite(gaveA) ? [gaveA, gaveB] : null, feasible, iters, trace, minR, rAt, inflections: infl,
      bellyGap: belly, bellyLen: bellyN * h, rampLift: lift, rampLiftAt: liftAt, cornerLift, below, conflicts: conflicts.length ? [Math.min(...conflicts), Math.max(...conflicts)] : null, floorConflicts: floorConf.length ? [Math.min(...floorConf), Math.max(...floorConf)] : null,
      mode: outside, hug: hug * 100, bolts, tipThin, floorThin, relaxed: relaxed.length ? relaxed : null, floor: opt.floor != null && isFinite(opt.floor) ? opt.floor : null, edges: edgeOut, dip: dipDepth > 0.05 ? { a: dipA, b: dipB, depth: dipDepth } : null, ms: tm.map((v, k) => k ? v - tm[k - 1] : 0).slice(1),
      nearBolt: isFinite(gaveA) ? (bolts.find(b => gaveB >= b.x - b.span - 3 && gaveA <= b.x + b.span + 3) || null) : (minR < 0.85 * radius ? (bolts.find(b => Math.abs(rAt - b.x) <= b.span + 3) || null) : null)
    };
  }
  return { solve, capAt, lineTable, spline, qp, bandFactor, bandSolve };
}
