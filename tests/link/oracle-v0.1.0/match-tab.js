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
   height axis. Placement (spec §4):
       x_s = skidAtX - sigma * I.x          sigma = +-1 (front/rear sense)
       v   = I.z - bodyTopZ + vRef           vRef  = v of the body's flat face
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
    const toL = (x, z) => [plc.skidAtX - plc.sigma * x, z - plc.bodyTopZ + plc.vRef];
    const notes = [];
    let contactsI = RI.contacts.slice();
    if (o.margin > 0) contactsI = contactsI.map(c => IF.chains(c).monotone ? offsetMonotone(c, o.margin) : c);
    const outlines = contactsI.map(c => SK.orient(c.map(p => toL(p[0], p[1])), 1));
    const holes = holeSpecs(RI, o).map(hs => { const q = toL(hs.src.x, hs.src.z); return Object.assign(hs, { x: q[0], v: q[1] }); });
    // bond web: the outline's lower chain is dropped onto (and into) the body
    const L = P.sliderLength, uMax = P.sliderWidth;
    let xlo = Infinity, xhi = -Infinity; outlines.forEach(c => c.forEach(p => { xlo = Math.min(xlo, p[0]); xhi = Math.max(xhi, p[0]); }));
    const top = x => SL.bodyTopAtX(P, SL.clamp(x, 0, L), uMax);
    let minThk = Infinity;
    for (let i = 0; i <= 24; i++) { const x = SL.clamp(xlo + (xhi - xlo) * i / 24, 0, L); minThk = Math.min(minThk, SL.taperedRailThicknessAt(P, x, 0, uMax)); }
    const ovl = Math.max(0.3, Math.min(2, 0.45 * minThk));
    const base = x => top(x) - ovl;
    const exts = [], monoAll = outlines.every(c => IF.chains(c).monotone);
    let bonded = 0, span = xhi - xlo;
    if (o.relief < o.thick) {
      outlines.forEach(c => {
        const ch = IF.chains(c);
        if (!ch.monotone) { exts.push(c); return; }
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
          for (let k = 0; k < n; k++) { const x = a[0] + dx * (k + 0.5) / n, z = a[1] + (b[1] - a[1]) * (k + 0.5) / n; if (z <= top(x) + 0.05) bonded += dx / n; }
        }
        exts.push(SK.orient(low.concat(ch.upper.slice(1, -1)), 1));
      });
    }
    if (!monoAll) notes.push("The skid's rail-face outline is not x-monotone: the bond web was left off (fallback path).");
    return { outlines, exts, holes, ovl, bonded, span, xlo, xhi, monotone: monoAll, notes };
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
    return lay;
  }
  return { holeSpecs, layout, buildTab, offsetMonotone };
}
if (typeof module !== "undefined") module.exports = { makeMatchTab };
