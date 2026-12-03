/* ============================================================================
   MATCH SKID (spec §5) -- the slider's frame-side tab, generated from the
   skid's rail interface RI_s.

   Geometry is built with the skid's own exact slab mesher (SkidCore.meshModel)
   rather than the slider's lofts: the tab is literally "the skid's rail-face
   outline extruded outboard by the tab thickness, minus the screw holes", which
   is exactly the S = {(x,z) in A} ∩ {(x,y) in B} solid that mesher builds. The
   rail-facing outline therefore IS the skid's contact polygon (same vertices),
   and every bore is a circle on the same centre as the skid's -- the mirror is
   exact by construction, for any outline the skid can make.

   Slider local frame (x, u, v): x along the slider (0 = front), u outboard from
   the rail's outside face (u = 0 is the rail-facing plane), v the slider's own
   height axis. Placement (spec §4, v0.2.0 flat face up):
       x_s = skidAtX - sigma * I.x          sigma = +-1 (front/rear sense)
       v   = vFlat + up * (I.z - bodyTopZ)  vFlat = v of the flat face, up = +1 ("under") or -1 ("top")
   The layout is worked out in a truck-up copy of v, w = up * v (w = v exactly for
   "under", so those tabs are byte-identical to v0.1.0), where the flat face is the
   plane w = up * vFlat and the body lies below it; it is turned back into v at the end.
   Bands across the tab thickness (u):
       [0, relief)            the mirrored outline only (only this touches the rail)
       [relief, thick - cb)   outline + bond web down into the body
       [thick - cb, thick]    as above, with the counterbores opened up
   ========================================================================== */
function makeMatchTab(SK, SL, IF) {
  const SEG = 40; // same facet count the skid uses for its Y holes

  /* per-hole slider-side bore: the clearance size for the screw the skid hole implies */
  function holeSpecs(RI, o) {
    const thick = o.thick;
    return RI.holes.map(h => {
      const nom = IF.holeNominal(h.d);
      let d = o.boltDia, cbD = o.cbDia, cbDepth = o.cbDepth;
      if (nom.size !== "M3") {
        const pr = nom.key && SL.SCREW_PRESETS[nom.key];
        d = pr ? pr.mountHoleDia : nom.clear; cbD = pr ? pr.counterboreDiameter : nom.cbD; cbDepth = pr ? Math.min(pr.counterboreDepth, o.cbDepth + 1) : nom.cbDepth;
      }
      if (o.overrides && o.overrides[h.id] > 0) d = +o.overrides[h.id];
      const r = d / 2;
      const cbOn = !!o.cbOn && cbD / 2 > r + 0.05;
      const minWall = Math.max(0.6, r * 0.3);
      const depth = cbOn ? SL.clamp(cbDepth, 0.2, Math.max(0.2, thick - minWall)) : 0;
      return { id: h.id, src: h, nominal: nom.size, tap: nom.tap, d, r, cbOn, rCB: cbOn ? cbD / 2 : r, cbD: cbOn ? cbD : 0, cbDepth: depth, onFace: h.onFace };
    });
  }

  /* even offset of an x-monotone polygon (disc envelope), for the bearing margin */
  function offsetMonotone(poly, m) {
    if (!(m > 0)) return poly;
    const ch = IF.chains(poly), xs0 = poly.map(p => p[0]);
    const xmin = Math.min(...xs0), xmax = Math.max(...xs0);
    const evalChain = (chain, x, pick) => { // value(s) of a chain at x (vertical steps -> extreme)
      let best = null;
      for (let i = 0; i < chain.length - 1; i++) {
        const a = chain[i], b = chain[i + 1], lo = Math.min(a[0], b[0]), hi = Math.max(a[0], b[0]);
        if (x < lo - 1e-12 || x > hi + 1e-12) continue;
        const vals = Math.abs(b[0] - a[0]) < 1e-12 ? [a[1], b[1]] : [a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])];
        vals.forEach(v => { best = best === null ? v : pick(best, v); });
      }
      return best;
    };
    const top = x => evalChain(ch.upper, x, Math.max), bot = x => evalChain(ch.lower, x, Math.min);
    const N = 32, xs = [];
    const step = Math.min(0.25, m / 4);
    for (let x = xmin - m; x <= xmax + m + 1e-9; x += step) xs.push(Math.min(x, xmax + m));
    const T = [], B = [];
    xs.forEach(x => {
      let t = -Infinity, b = Infinity;
      for (let k = -N; k <= N; k++) {
        const dx = m * k / N, xx = x + dx, hgt = Math.sqrt(Math.max(0, m * m - dx * dx));
        if (xx < xmin - 1e-12 || xx > xmax + 1e-12) continue;
        const tv = top(xx), bv = bot(xx);
        if (tv !== null) t = Math.max(t, tv + hgt);
        if (bv !== null) b = Math.min(b, bv - hgt);
      }
      if (isFinite(t) && isFinite(b) && t > b) { T.push([x, t]); B.push([x, b]); }
    });
    return SK.orient(B.concat(T.reverse()), 1);
  }

  /* the tab's layout in slider-local (x, v): outline(s), bond-web outline, holes */
  function layout(P, RI, plc, o) {
    const up = plc.up || 1, toL = plc.toLocal;
    const toW = (x, z) => { const q = toL(x, z); return up > 0 ? q : [q[0], -q[1]]; }; // truck-up local
    const back = up > 0 ? (c => c) : (c => SK.orient(c.map(p => [p[0], -p[1]]), 1));     // w -> v (re-wound)
    const notes = [];
    let contactsI = RI.contacts.slice();
    if (o.margin > 0) contactsI = contactsI.map(c => IF.chains(c).monotone ? offsetMonotone(c, o.margin) : c);
    const outlinesW = contactsI.map(c => SK.orient(c.map(p => toW(p[0], p[1])), 1));
    const holes = holeSpecs(RI, o).map(hs => { const q = toL(hs.src.x, hs.src.z); return Object.assign(hs, { x: q[0], v: q[1] }); });
    // bond web: the outline's lower chain is dropped onto (and into) the body
    const L = P.sliderLength, uMax = P.sliderWidth;
    let xlo = Infinity, xhi = -Infinity; outlinesW.forEach(c => c.forEach(p => { xlo = Math.min(xlo, p[0]); xhi = Math.max(xhi, p[0]); }));
    const flatW = up > 0 ? null : -plc.vFlat;                       // the flat face in w ("top": the bed face)
    const top = flatW === null ? (x => SL.bodyTopAtX(P, SL.clamp(x, 0, L), uMax)) : (() => flatW);
    let minThk = Infinity;
    for (let i = 0; i <= 24; i++) { const x = SL.clamp(xlo + (xhi - xlo) * i / 24, 0, L); minThk = Math.min(minThk, SL.taperedRailThicknessAt(P, x, 0, uMax)); }
    let ovl = Math.max(0.3, Math.min(2, 0.45 * minThk));
    // tab reinforcement (default off): a deeper foot wraps more of the plate
    const rp0 = SL.tabReinfParams ? SL.tabReinfParams(P, o.thick, 10) : null;
    if (rp0 && rp0.deep) ovl = Math.max(ovl, Math.min(3, minThk - 0.6));
    const base = x => top(x) - ovl;
    /* v0.3.4: the body occupies [top - thk, top] in w (thk = its thickness at
       the tab's rail-face edge). An outline point is on the body only inside
       that band, and where the outline's upper chain sits below the body the
       web is raised up into it (the riser), so a slider set high stays one part. */
    const thkAt = x => SL.taperedRailThicknessAt(P, SL.clamp(x, 0, L), 0, uMax);
    const floorW = x => top(x) - thkAt(x);
    const exts = [], monoAll = outlinesW.every(c => IF.chains(c).monotone);
    let bonded = 0, span = xhi - xlo, riser = 0, gap = Infinity;
    if (o.relief < o.thick) {
      outlinesW.forEach(c => {
        const ch = IF.chains(c);
        if (!ch.monotone) { exts.push(c); c.forEach(p => { gap = Math.min(gap, floorW(p[0]) - p[1]); }); return; }
        const low = [];
        const emit = (x, z) => { const b = base(x); low.push([x, Math.min(z, b)]); };
        for (let i = 0; i < ch.lower.length - 1; i++) {
          const a = ch.lower[i], b = ch.lower[i + 1];
          emit(a[0], a[1]);
          if (Math.abs(b[0] - a[0]) < 1e-12) continue;
          // split at a fine x grid (the body top can curve) and at the base crossings
          const n = Math.max(1, Math.ceil(Math.abs(b[0] - a[0]) / 1.0));
          let pz = a[1] - base(a[0]), px = a[0];
          for (let k = 1; k <= n; k++) {
            const t = k / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, d = z - base(x);
            if ((pz < 0) !== (d < 0) && Math.abs(d - pz) > 1e-15) { // crossing between px and x
              let lo = px, hi = x;
              for (let it = 0; it < 60; it++) { const mx = (lo + hi) / 2, mz = a[1] + (b[1] - a[1]) * (mx - a[0]) / (b[0] - a[0]); if (((mz - base(mx)) < 0) === (pz < 0)) lo = mx; else hi = mx; }
              const cx = (lo + hi) / 2; low.push([cx, base(cx)]);
            }
            if (k < n) emit(x, z);
            pz = d; px = x;
          }
        }
        const last = ch.lower[ch.lower.length - 1]; emit(last[0], last[1]);
        // direct-contact run: where the outline itself sits on (or in) the body
        for (let i = 0; i < ch.lower.length - 1; i++) {
          const a = ch.lower[i], b = ch.lower[i + 1], dx = b[0] - a[0]; if (dx <= 0) continue;
          const n = Math.max(1, Math.ceil(dx / 0.25));
          for (let k = 0; k < n; k++) { const x = a[0] + dx * (k + 0.5) / n, z = a[1] + (b[1] - a[1]) * (k + 0.5) / n; if (z <= top(x) + 0.05 && z >= floorW(x) - 0.05) bonded += dx / n; }
        }
        exts.push(SK.orient(low.concat(raiseUpper(ch.upper).slice(1, -1)), 1));
      });
    }
    if (!monoAll) notes.push("The skid's rail-face outline is not x-monotone: the bond web was left off (fallback path).");
    if (o.relief >= o.thick) outlinesW.forEach(c => c.forEach(p => { gap = Math.min(gap, floorW(p[0]) - p[1]); }));
    const outlines = outlinesW.map(back);
    return { outlines, exts: exts.map(back), holes, ovl, bonded, span, xlo, xhi, monotone: monoAll, notes, up,
             riser, gap: isFinite(gap) && gap > 0.05 && bonded <= 0 && !(riser > 0) ? gap : 0 };
    /* the upper chain raised to (body bottom + overlap) wherever it is below it;
       an untouched chain is returned as is, so every build that doesn't need
       the riser is byte-identical */
    function raiseUpper(up) {
      const f = x => floorW(x) + ovl;
      let need = false;
      for (let i = 0; i < up.length && !need; i++) if (up[i][1] < f(up[i][0]) - 1e-9) need = true;
      for (let i = 0; i < up.length - 1 && !need; i++) { const a = up[i], b = up[i + 1], n = Math.max(1, Math.ceil(Math.abs(b[0] - a[0]))); for (let k = 1; k < n; k++) { const t = k / n; if (a[1] + (b[1] - a[1]) * t < f(a[0] + (b[0] - a[0]) * t) - 1e-9) { need = true; break; } } }
      if (!need) return up;
      const outp = [];
      const emit = (x, z) => { const ff = f(x); if (z < ff) riser = Math.max(riser, floorW(x) - z); outp.push([x, Math.max(z, ff)]); };
      for (let i = 0; i < up.length - 1; i++) {
        const a = up[i], b = up[i + 1];
        emit(a[0], a[1]);
        if (Math.abs(b[0] - a[0]) < 1e-12) continue;
        const n = Math.max(1, Math.ceil(Math.abs(b[0] - a[0]) / 1.0));
        let pd = a[1] - f(a[0]), px = a[0];
        for (let k = 1; k <= n; k++) {
          const t = k / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, d = z - f(x);
          if ((pd < 0) !== (d < 0) && Math.abs(d - pd) > 1e-15) {
            let lo = px, hi = x;
            for (let it = 0; it < 60; it++) { const mx = (lo + hi) / 2, mz = a[1] + (b[1] - a[1]) * (mx - a[0]) / (b[0] - a[0]); if (((mz - f(mx)) < 0) === (pd < 0)) lo = mx; else hi = mx; }
            const cx = (lo + hi) / 2; outp.push([cx, f(cx)]);
          }
          if (k < n) emit(x, z);
          pd = d; px = x;
        }
      }
      const last = up[up.length - 1]; emit(last[0], last[1]);
      return outp;
    }
  }

  /* exact slab mesh of the tab, in slider-local (x, u, v), appended to out */
  function buildTab(P, RI, plc, o, out) {
    const lay = layout(P, RI, plc, o), thick = o.thick;
    if (!lay.outlines.length) return lay;
    // bores: SEG-gons rotated half a facet, so no vertex sits exactly on a horizontal or
    // vertical tangent -- a bore tangent to a straight outline edge stays a clean slab cut
    const circ = (h, r) => { const p = []; for (let i = 0; i < SEG; i++) { const t = 2 * Math.PI * (i + 0.5) / SEG; p.push([h.x + r * Math.cos(t), h.v + r * Math.sin(t)]); } return SK.orient(p, -1); };
    const edges = new Set([o.relief]); lay.holes.forEach(h => { if (h.cbOn) edges.add(thick - h.cbDepth); });
    const planes = [...edges].filter(y => y > 1e-6 && y < thick - 1e-6).sort((a, b) => a - b);
    const ys = [-Infinity].concat(planes, [Infinity]);
    const holePolys = new Map(); // cache identical circles so the mesher sees shared polygons
    const hp = (h, big) => { const k = h.id + (big ? "#cb" : ""); if (!holePolys.has(k)) holePolys.set(k, circ(h, big ? h.rCB : h.r)); return holePolys.get(k); };
    const bands = [];
    for (let j = 0; j < ys.length - 1; j++) {
      const y0 = ys[j], y1 = ys[j + 1], yc = !isFinite(y0) ? y1 - 1 : !isFinite(y1) ? y0 + 1 : (y0 + y1) / 2;
      const web = yc > o.relief && lay.exts.length;
      const polys = (web ? lay.exts : lay.outlines).slice();
      lay.holes.forEach(h => polys.push(hp(h, h.cbOn && yc > thick - h.cbDepth)));
      bands.push({ y0, y1, polys });
    }
    let xmin = Infinity, xmax = -Infinity;
    bands.forEach(b => b.polys.forEach(p => p.forEach(q => { xmin = Math.min(xmin, q[0]); xmax = Math.max(xmax, q[0]); })));
    const rect = SK.orient([[xmin - 1, 0], [xmax + 1, 0], [xmax + 1, thick], [xmin - 1, thick]], 1);
    const M = { Apolys: bands[0].polys, bands: bands.length > 1 ? bands : null, levels: [{ lo: -1e9, hi: 1e9, zm: 0, polys: [rect] }], bounds: [] };
    const R = SK.meshModel(M);
    for (let i = 0; i < R.pos.length; i++) out.push(R.pos[i]);
    lay.mesh = R;
    lay.reinf = reinforce(P, lay, plc, o, out);
    return lay;
  }

  /* Tab reinforcement (default off): the same fillet + gussets the standoff tab gets, built by the
     slider core's shared helper on the plate side (u = thick) of the tab. Only along the run where
     the tab actually stands proud of the flat face. */
  function reinforce(P, lay, plc, o, out) {
    if (!SL.tabReinfParams || !SL.buildTabReinforcement) return null;
    if (!SL.tabReinfParams(P, o.thick, 10)) return null;
    const up = lay.up || 1, L = P.sliderLength, uMax = P.sliderWidth, clamp = SL.clamp;
    const faceAt = x => up > 0 ? SL.bodyTopAtX(P, clamp(x, 0, L), uMax) : plc.vFlat;
    const extremeAt = x => { // outermost v of the tab outline at x, away from the face
      let best = null;
      lay.outlines.forEach(c => {
        for (let i = 0; i < c.length; i++) {
          const a = c[i], b = c[(i + 1) % c.length];
          if ((a[0] <= x && b[0] > x) || (b[0] <= x && a[0] > x)) {
            const v = a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
            best = best === null ? v : (up > 0 ? Math.max(best, v) : Math.min(best, v));
          }
        }
      });
      return best;
    };
    const reachAt = x => { const v = extremeAt(x); return v === null ? 0 : (v - faceAt(x)) * up; };
    // longest run where the tab stands at least 3 mm proud
    let run = null, cur = null;
    for (let x = lay.xlo; x <= lay.xhi + 1e-9; x += 0.5) {
      if (reachAt(x) >= 3) { if (!cur) cur = [x, x]; cur[1] = x; } else if (cur) { if (!run || cur[1] - cur[0] > run[1] - run[0]) run = cur; cur = null; }
    }
    if (cur && (!run || cur[1] - cur[0] > run[1] - run[0])) run = cur;
    if (!run || run[1] - run[0] < 4) return { fillet: 0, gussets: 0, skipped: 0, notes: ["Tab reinforcement skipped: the skid's rail face stands too little above the slider's flat face."] };
    const xa = run[0] + 0.5, xb = run[1] - 0.5;
    let reachMin = Infinity, minThick = Infinity;
    for (let i = 0; i <= 12; i++) {
      const x = xa + (xb - xa) * i / 12;
      reachMin = Math.min(reachMin, reachAt(x));
      minThick = Math.min(minThick, SL.taperedRailThicknessAt(P, clamp(x, 0, L), 0, uMax));
    }
    return SL.buildTabReinforcement(P, {
      x0: lay.xlo, x1: lay.xhi, xa, xb, thick: o.thick, uw: o.thick, dir: up >= 0 ? 1 : -1,
      params: SL.tabReinfParams(P, o.thick, Math.max(1, reachMin)),
      faceAt, surfaceAt: faceAt, reachAt,
      holes: lay.holes.map(h => ({ x: h.x, v: h.v, rCB: h.cbOn ? h.rCB : h.r })),
      // v0.8.1: stays clear of a lip on the far edge (rimReinfXRange in the core keeps it off the end wall / end tab)
      edgeU: x => SL.reinfFarEdgeU ? SL.reinfFarEdgeU(P, uMax, L, x, false) : SL.bodyFootprintAt(P, clamp(x, 0, L), uMax)[1],
      minThick
    }, out);
  }
  return { holeSpecs, layout, buildTab, offsetMonotone };
}
if (typeof module !== "undefined") module.exports = { makeMatchTab };
