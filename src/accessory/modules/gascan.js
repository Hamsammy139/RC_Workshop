// ---- modules/gascan.js ----
self.__ACC['modules/gascan.js'] = (function () {
'use strict';
// modules/gascan.js — Module 3: gas cans, vintage and modern (next-steps §5).
// Built at real size (mm), then scaled; mounts that take screws are at MODEL size. Frame: base at z = 0, can
// centred in x/y; +X is the front (spout side), the broad faces of slab-shaped cans face ±Y.
// Styles: g1 20 L military steel · g2 round safety can · g3 rectangular utility can · m1 plastic spill-proof ·
//         m2 flat pack · m3 modern 20 L steel.
const { Solid } = self.__ACC['csg.js'];
const { IN, UNITS, SCREWS, fmtU, f2, clone } = self.__ACC['kernel.js'];
const { mlen, sel, int } = self.__ACC['fields.js'];
const { lathe, arcPts, rbox, rrectPrism, rrect2, stadium2, rot2, loft, place, scaleSolid, sweepTube, filletPath, stretchSolid, partsBox } = self.__ACC['shapes.js'];
const i = (v) => +(v * IN).toFixed(3);
const GAL = 3.785411784; // litres
const PAINT = { red: '#C62828', yellow: '#F2C230', blue: '#2F6FB5', green: '#3E8E41', black: '#30363B', olive: '#4B5320', sand: '#C2A878', galvanized: '#9DA3A6' };
const FUEL_COLOR = { gasoline: 'red', diesel: 'yellow', kerosene: 'blue', oil: 'green' };
const STYLE_LABEL = { g1: '20 L military steel', g2: 'Round safety can', g3: 'Rectangular utility can', m1: 'Plastic spill-proof', m2: 'Flat pack', m3: 'Modern 20 L steel' };

const base = (style, o) => {
  const b = {
    style, fuel: 'gasoline', paint: 'red', nominal: 20,
    body: { l: 345, w: 165, h: 470, r: 15 },
    g1: { handleD: 19, xWidth: 42, xDepth: 0.4, seam: true, cap: 'cam', },
    g2: { coneH: i(1.4), beads: true, handle: 'trigger', funnel: false, lid: 'closed' },
    g3: { handle: 'strap', spout: 'stowed', seams: true },
    m1: { spout: 'stowed', ribs: 3, window: true },
    m2: { holeD: i(4.5), packs: 1 },
    mount: { type: 'none', screw: 'M2', fit: 0.25 },
    colors: { cap: '#2A2E31', mount: '#2F353A' },
  };
  for (const [k, v] of Object.entries(o)) b[k] = v && typeof v === 'object' && !Array.isArray(v) ? { ...b[k], ...v } : v;
  return clone(b);
};
// Full-size references (next-steps §5.1). "est." = scaled from the bigger can of the same family.
const PRESETS = {
  g1: { label: '20 L military steel can', units: 'mm', data: base('g1', { fuel: 'none', paint: 'olive', mount: { type: 'holder' } }) },
  g2: { label: 'Round safety can, 5 gal', units: 'in', data: base('g2', { nominal: 5 * GAL, body: { l: i(12.5), w: i(12.5), h: i(9.4), r: 0 } }) },
  g2s: { label: 'Round safety can, 2.5 gal (est.)', units: 'in', data: base('g2', { nominal: 2.5 * GAL, body: { l: i(9.5), w: i(9.5), h: i(8.0), r: 0 }, g2: { coneH: i(1.1), handle: 'bail' } }) },
  g3: { label: 'Vintage utility can with flex spout', units: 'in', data: base('g3', { nominal: 2 * GAL, body: { l: i(8), w: i(7.25), h: i(12), r: i(0.9) } }) },
  m1: { label: 'Plastic 5 gal spill-proof', units: 'in', data: base('m1', { nominal: 5 * GAL, body: { l: i(15), w: i(10), h: i(15), r: i(1.6) } }) },
  m1s: { label: 'Plastic 2 gal spill-proof (est.)', units: 'in', data: base('m1', { nominal: 2 * GAL, body: { l: i(12), w: i(8), h: i(11), r: i(1.3) } }) },
  m2: { label: 'Flat pack 2 gal', units: 'in', data: base('m2', { fuel: 'none', paint: 'black', nominal: 2 * GAL, body: { l: i(14), w: i(3), h: i(18), r: i(1.35) }, mount: { type: 'post' } }) },
  m2s: { label: 'Flat pack 1 gal (est.)', units: 'in', data: base('m2', { fuel: 'none', paint: 'black', nominal: 1 * GAL, body: { l: i(11), w: i(3), h: i(14), r: i(1.35) }, m2: { holeD: i(3.6) }, mount: { type: 'post' } }) },
  m3: { label: 'Modern 20 L steel can', units: 'mm', data: base('m3', { g1: { cap: 'flex' } }) },
};

// ---------- body builders (real mm). Each returns { parts:[{id, paint, solid}], span, sideSpan, body } ----------
function g1Body(m, s, W) {
  const { l: L, w: Wd, r } = m.body, g = m.g1, P = [], add = (id, paint, solid) => P.push({ id, paint, solid });
  const hr0 = W(g.handleD, 'Handle tube') / 2, H = (m.body.h - hr0) / 1.075; // published height is overall, handles included
  let body = rbox(L, Wd, H, r, 5).translate(0, 0, H / 2);
  // X recesses on both broad faces: two crossed stadium bars, 45° walls
  const dep = g.xDepth / s;
  if (dep > 0) {
    const Lx = L * 0.7, Hz = H * 0.6, dl = Math.hypot(Lx, Hz), ang = (Math.atan2(Hz, Lx) * 180) / Math.PI, bw = g.xWidth;
    for (const side of [1, -1]) for (const a of [ang, -ang]) {
      const outer = rot2(stadium2(dl, bw + 2 * dep, 10), a), inner = rot2(stadium2(dl - 2 * dep, bw, 10), a);
      const cut = place(loft(outer, inner, 0, dep + 0.5), [0, -side, 0], [0, side * (Wd / 2 + 0.5), H * 0.47]);
      body = body.subtract(cut);
    }
  }
  add('body', 'body', body);
  // seam bead over the front, top and back (not the base, so the can stands flat)
  if (g.seam) {
    const rb = Math.max(2.5, 0.25 / s), pts = [[L / 2, 0, r], [L / 2, 0, H - r], ...arcPts(L / 2 - r, H - r, r, 0, 90, 5).map(([x, z]) => [x, 0, z]).slice(1), ...arcPts(-L / 2 + r, H - r, r, 90, 180, 5).map(([x, z]) => [x, 0, z]), [-L / 2, 0, r]];
    add('seam', 'body', sweepTube(pts, rb, 8));
  }
  // three tubular handles across the top, behind the spout
  const hr = W(g.handleD, 'Handle tube') / 2, x0 = -L / 2 + 0.12 * L, x1 = x0 + 0.44 * L, hh = 0.075 * H;
  for (const [k, y] of [[1, -0.31 * Wd], [2, 0], [3, 0.31 * Wd]]) add(`handle-${k}`, 'body', sweepTube(filletPath([[x0, y, H - r * 0.5], [x0, y, H + hh], [x1, y, H + hh], [x1, y, H - r * 0.5]], hh * 0.45, 5), hr, 12));
  // spout neck at 45° on the front, cap or fitted flex spout
  const nr = 0.07 * L, nl = 0.1 * L, at = [L / 2 - 0.2 * L, 0, H - 0.02 * H], dir = [1, 0, 1];
  add('neck', 'body', place(lathe([[0, 0], [nr, 0], [nr, nl], [0, nl]], 28), dir, at));
  const tipC = [at[0] + nl / Math.SQRT2, 0, at[2] + nl / Math.SQRT2];
  let span = (x1 - x0) * s; // handle bars bridge between their posts when upright
  if (g.cap === 'cam') {
    add('cap', 'cap', place(lathe([[0, 0], [nr * 1.12, 0], [nr * 1.12, nr * 0.35], [nr * 0.7, nr * 0.6], [0, nr * 0.6]], 28), dir, tipC));
    add('cap-lever', 'cap', Solid.prism([[tipC[0] - nr * 0.9, tipC[2] + nr * 0.3], [tipC[0] - nr * 1.6, tipC[2] - nr * 0.6], [tipC[0] - nr * 1.25, tipC[2] - nr * 0.85], [tipC[0] - nr * 0.45, tipC[2] + nr * 0.05]].map(([x, z]) => [z, x]), [], -nr * 0.3, nr * 0.3, 'y'));
  } else {
    const fr = Math.max(0.03 * L, W(0.4 * IN, 'Flex spout') / 2), q = [tipC[0] + 0.02 * L, 0, tipC[2] + 0.02 * L];
    const path = filletPath([[at[0] + nl * 0.5 / Math.SQRT2, 0, at[2] + nl * 0.5 / Math.SQRT2], q, [q[0] + 0.12 * L, 0, q[2] + 0.03 * L], [q[0] + 0.2 * L, 0, q[2] - 0.05 * L]], 0.05 * L, 6);
    add('flex-spout', 'cap', sweepTube(path, fr, 14));
    add('spout-nut', 'cap', place(lathe([[0, 0], [nr * 1.15, 0], [nr * 1.15, nr * 0.5], [0, nr * 0.5]], 24), dir, tipC));
    span = Math.max(span, 0.2 * L * s);
  }
  // on its side the X face lands on the bed and the handles become cantilevers: always worse than upright
  return { parts: P, span, sideSpan: Math.max((hh + 2 * hr) * s * 2, span + 1) };
}
function g2Body(m, s, W) {
  const R = m.body.l / 2, Hb = m.body.h, g = m.g2, P = [], add = (id, paint, solid) => P.push({ id, paint, solid });
  const rb = Math.max(0.018 * R, 0.25 / s), cR = 0.14 * R, ch = g.coneH, zt = Hb + ch;
  const bead = (z) => arcPts(R, z, rb, -90, 90, 6);
  const pr = [[0, 0], [R, 0]];
  if (g.beads) pr.push(...bead(rb).slice(1), [R, Hb * 0.5 - rb], ...bead(Hb * 0.5), [R, Hb - 2 * rb], ...bead(Hb - rb));
  else pr.push([R, Hb]);
  pr.push([cR, zt], [cR, zt + 0.05 * R], [0, zt + 0.05 * R]);
  add('body', 'body', lathe(pr.filter((p, k) => k === 0 || p[1] >= pr[k - 1][1] - 1e-6), 56));
  // spring lid on the centre opening
  const lidR = cR * 1.12, lz = zt + 0.05 * R;
  add('lid', 'body', lathe([[0, 0], [lidR, 0], [lidR, 0.05 * R], [lidR * 0.6, 0.09 * R], [0, 0.09 * R]], 32).translate(0, 0, lz));
  let span = 0;
  if (g.funnel) { add('funnel', 'body', lathe([[0, 0], [cR * 0.5, 0], [cR * 1.6, 0.2 * R], [0, 0.2 * R]], 32).translate(cR * 0.2, 0, lz + 0.09 * R)); span = Math.max(span, cR * 0.6 * s); }
  const coneZ = (x) => Hb + ch * (1 - Math.min(1, Math.abs(x) / R));
  if (g.handle === 'trigger') {
    const hr = Math.max(0.05 * R, W(0.6 * IN, 'Handle') / 2), hh = 0.34 * R, xa = -0.78 * R, xb = -lidR * 0.6;
    add('handle', 'body', sweepTube(filletPath([[xa, 0, coneZ(xa) - hr], [xa * 0.92, 0, lz + hh], [xb - 0.1 * R, 0, lz + hh], [xb, 0, lz + 0.06 * R]], hh * 0.4, 5), hr, 12));
    add('trigger', 'cap', Solid.box(xb - 0.32 * R, xb - 0.08 * R, -hr * 0.8, hr * 0.8, lz + hh - 3 * hr, lz + hh - hr * 0.6));
    span = Math.max(span, (xb - xa) * s * 0.5);
  } else {
    const wr = Math.max(0.19 * IN, m.print.minWall / (m._sw || s)) / 2, zb = Hb - 0.05 * R, rr = R * 1.03, top = lz + 0.35 * R;
    const path = []; for (let k = 0; k <= 16; k++) { const a = (Math.PI * k) / 16; path.push([0, rr * Math.cos(a), zb + (top - zb) * Math.sin(a)]); }
    add('bail', 'body', sweepTube(path, wr, 10));
    for (const y of [rr, -rr]) add('lug', 'body', Solid.box(-0.05 * R, 0.05 * R, y > 0 ? R - 0.02 * R : -R - 0.06 * R, y > 0 ? R + 0.06 * R : -R + 0.02 * R, zb - 0.08 * R, zb + 0.06 * R));
    add('grip', 'cap', place(lathe([[0, 0], [0.07 * R, 0], [0.07 * R, 0.5 * R], [0, 0.5 * R]], 18), [0, 1, 0], [0, -0.25 * R, top]));
    span = Math.max(span, rr * 2 * s * 0.5);
  }
  return { parts: P, span, sideSpan: null };
}
function g3Body(m, s, W) {
  const { l: L, w: Wd, r } = m.body, g = m.g3, P = [], add = (id, paint, solid) => P.push({ id, paint, solid });
  const H = m.body.h / (g.handle === 'strap' ? 1.16 : 1.2 + Math.max(0.15 * IN, m.print.minWall / (m._sw || s)) / 2 / m.body.h); // overall height, handle included
  add('body', 'body', rrectPrism(L, Wd, r, 0, H, 8));
  if (g.seams) { const rs = Math.max(0.012 * Wd, 0.2 / s), loop = rrect2(L, Wd, r, 8); for (const z of [0.03 * H, H - 0.02 * H]) add('seam', 'body', sweepTube(loop.map(([x, y]) => [x, y, z]), rs, 8, { closed: true })); }
  let span = 0;
  if (g.handle === 'strap') {
    const t = Math.max(0.03 * H, W(0.2 * IN, 'Handle') ), hh = 0.16 * H, xa = -0.32 * L, xb = 0.08 * L, hw = 0.13 * Wd;
    add('handle', 'body', Solid.prism([[xa, H - 1], [xa, H + hh], [xb, H + hh], [xb, H - 1], [xb - t, H - 1], [xb - t, H + hh - t], [xa + t, H + hh - t], [xa + t, H - 1]].map(([x, z]) => [z, x]), [], -hw / 2, hw / 2, 'y'));
    span = (xb - xa) * s;
  } else {
    const wr = Math.max(0.15 * IN, m.print.minWall / (m._sw || s)) / 2, hh = 0.2 * H, xa = -0.3 * L, xb = 0.1 * L;
    add('handle', 'body', sweepTube(filletPath([[xa, 0, H - wr], [xa, 0, H + hh], [xb, 0, H + hh], [xb, 0, H - wr]], hh * 0.3, 5), wr, 10));
    add('grip', 'cap', place(lathe([[0, 0], [0.06 * Wd, 0], [0.06 * Wd, (xb - xa) * 0.55], [0, (xb - xa) * 0.55]], 18), [1, 0, 0], [xa + (xb - xa) * 0.22, 0, H + hh]));
    span = (xb - xa) * s;
  }
  // screw cap front-right, vent cap back-left
  const cr = 0.09 * Wd;
  add('cap', 'cap', lathe([[0, 0], [cr, 0], [cr, 0.06 * H], [cr * 0.8, 0.07 * H], [0, 0.07 * H]], 24).translate(0.3 * L, 0.22 * Wd, H - 0.5));
  add('vent', 'cap', lathe([[0, 0], [cr * 0.45, 0], [cr * 0.45, 0.03 * H], [0, 0.03 * H]], 16).translate(-0.36 * L, -0.25 * Wd, H - 0.5));
  if (g.spout !== 'none') {
    const fr = Math.max(0.035 * Wd, W(0.4 * IN, 'Flex spout') / 2);
    let path;
    if (g.spout === 'stowed') { const y = -(Wd / 2 + fr * 0.6); path = [[-0.36 * L, y, 0.62 * H], [0.36 * L, y, 0.62 * H]]; add('clip', 'body', Solid.box(-0.05 * L, 0.05 * L, y - fr * 1.2, -Wd / 2 + 0.5, 0.62 * H - fr * 1.4, 0.62 * H + fr * 1.4)); }
    else { const b = [0.3 * L, 0.22 * Wd, H + 0.06 * H]; path = filletPath([b, [b[0], b[1], b[2] + 0.1 * H], [b[0] + 0.2 * L, b[1], b[2] + 0.12 * H], [b[0] + 0.32 * L, b[1], b[2] + 0.02 * H]], 0.05 * H, 6); span = Math.max(span, 0.32 * L * s); }
    add('flex-spout', 'cap', sweepTube(path, fr, 12));
    const end = path[path.length - 1], prev = path[path.length - 2], d = [end[0] - prev[0], end[1] - prev[1], end[2] - prev[2]];
    add('spout-tip', 'cap', place(lathe([[0, 0], [fr * 1.25, 0], [fr * 0.6, 0.06 * L], [0, 0.06 * L]], 16), d, end));
    for (const t of [0.15, 0.85]) { const k = Math.min(path.length - 2, Math.floor(t * (path.length - 1))), p = path[k], q = path[k + 1]; add('spout-ring', 'cap', place(lathe([[0, 0], [fr * 1.25, 0], [fr * 1.25, fr * 0.8], [0, fr * 0.8]], 16), [q[0] - p[0], q[1] - p[1], q[2] - p[2]], p)); }
  }
  return { parts: P, span, sideSpan: null }; // rolled seams and the stowed spout stand proud on every side: upright only
}
function m1Body(m, s, W) {
  const { l: L, w: Wd, h: H, r } = m.body, g = m.m1, P = [], add = (id, paint, solid) => P.push({ id, paint, solid });
  const Hb = 0.8 * H;
  // ribs and the fill window are grooves, so the side faces stay flat (it can lie on its side)
  let body = rbox(L, Wd, Hb, r, 5).translate(0, 0, Hb / 2);
  const gd = Math.max(0.2 / s, 0.006 * Wd);
  for (let k = 0; k < g.ribs; k++) { const z = g.ribs === 1 ? Hb * 0.5 : Hb * (0.25 + (0.5 * k) / (g.ribs - 1)); for (const y of [1, -1]) body = body.subtract(rbox(L * 0.62, gd * 2, 0.018 * H, 0.009 * H, 2).translate(-0.04 * L, y * (Wd / 2), z)); }
  if (g.window) { body = body.subtract(rbox(0.035 * L, gd * 2, 0.55 * Hb, 0.01 * L, 2).translate(0.38 * L, -Wd / 2, 0.42 * Hb)); add('window', 'window', rbox(0.035 * L - 0.1 / s, gd * 1.08, 0.55 * Hb - 0.1 / s, 0.01 * L, 2).translate(0.38 * L, -Wd / 2 + gd * 0.56, 0.42 * Hb)); } // the window fills the groove, flush with the face
  add('body', 'body', body);
  // top carry handle: a molded hump with a slot through it
  const Lh = 0.55 * L, Wh = 0.3 * Wd, z0 = Hb - 0.05 * H, Hh = H - z0, xh = -0.12 * L;
  let hump = rbox(Lh, Wh, Hh, Math.min(Wh, Hh) * 0.3, 4).translate(xh, 0, z0 + Hh / 2);
  const slotW = 0.11 * H, slotL = 0.42 * L, zs = Hb + 0.012 * H + slotW / 2;
  hump = hump.subtract(place(Solid.prism(stadium2(slotL, slotW, 10), [], 0, Wd * 2, 'z'), [0, 1, 0], [xh, -Wd, zs]));
  add('top-handle', 'body', hump);
  // rear pour grip
  const gl = 0.13 * L, gh = 0.3 * H, gz = 0.32 * H;
  let grip = rbox(gl * 2, Wh, gh, Math.min(Wh, gl) * 0.35, 4).translate(-L / 2 + gl * 0.15, 0, gz);
  grip = grip.subtract(place(Solid.prism(rot2(stadium2(gh * 0.62, gl * 0.55, 10), 90), [], 0, Wd * 2, 'z'), [0, 1, 0], [-L / 2 - gl * 0.25, -Wd, gz]));
  add('rear-grip', 'body', grip);
  // neck + cap / spout at the front shoulder
  const nr = 0.075 * L, nl = 0.08 * L, at = [0.3 * L, 0, Hb - 0.05 * H], dir = [1, 0, 1.3];
  add('neck', 'body', place(lathe([[0, 0], [nr, 0], [nr, nl], [0, nl]], 28), dir, at));
  const dn = Math.hypot(1, 1.3), tip = [at[0] + (nl * 1) / dn, 0, at[2] + (nl * 1.3) / dn];
  let span = slotL * s;
  if (g.spout === 'stowed') add('cap', 'cap', place(lathe([[0, 0], [nr * 1.15, 0], [nr * 1.15, nr * 0.55], [0, nr * 0.55]], 28), dir, tip));
  else {
    add('spout', 'cap', place(lathe([[0, 0], [nr * 1.15, 0], [nr * 1.15, nr * 0.5], [nr * 0.55, nr * 0.8], [nr * 0.45, nr * 2.6], [0, nr * 2.6]], 24), dir, tip));
    add('spout-button', 'cap', Solid.box(tip[0], tip[0] + nr * 0.9, -nr * 0.35, nr * 0.35, tip[2] + nr * 0.4, tip[2] + nr * 1.1));
    span = Math.max(span, nr * 2.6 * s * 0.6);
  }
  return { parts: P, span, sideSpan: Math.max(0.3 * Wd * s * 2, span + 1) }; // grips become cantilevers on the side
}
function m2Body(m, s, k = 0) {
  const { l: Wx, w: D, h: H, r } = m.body, g = m.m2, P = [], add = (id, paint, solid) => P.push({ id, paint, solid });
  const y0 = k * (D + 0.02 * D);
  let slab = rbox(Wx, D, H, Math.min(r, D * 0.48), 5).translate(0, y0, H / 2);
  const hR = g.holeD / 2, zc = H * 0.45;
  slab = slab.subtract(Solid.cylinder('y', [0, y0, zc], hR, D * 2, 40));
  for (const x of [-0.3 * Wx, 0.3 * Wx]) slab = slab.subtract(place(Solid.prism(stadium2(0.2 * Wx, 0.055 * H, 10), [], 0, D * 2, 'z'), [0, 1, 0], [x, y0 - D, 0.9 * H]));
  add(k ? `pack-${k + 1}` : 'body', 'body', slab);
  add(k ? `cap-${k + 1}` : 'cap', 'cap', lathe([[0, 0], [0.07 * Wx, 0], [0.07 * Wx, 0.045 * H], [0.05 * Wx, 0.055 * H], [0, 0.055 * H]], 28).translate(0.33 * Wx, y0, H - 0.04 * H));
  return { parts: P, span: 0.2 * Wx * s, sideSpan: 0.035 * H * s, zc };
}

// ---------- mounts ----------
function buildMount(m, s, info) {
  const mt = m.mount, sc = SCREWS[mt.screw], fit = mt.fit, out = [], notes = {};
  const add = (id, solid) => out.push({ id, paint: 'mount', solid, group: 'mount', merge: 'shell' });
  const L = m.body.l * s, Wd = (m.style === 'g2' ? m.body.l : m.body.w) * s, H = m.body.h * s;
  const holesY = (plate, y0, y1, xs, z) => { let p = plate; for (const x of xs) { p = p.subtract(Solid.cylinder('y', [x, (y0 + y1) / 2, z], sc.hole / 2, y1 - y0 + 2, 20)).subtract(Solid.cylinder('y', [x, y1 - sc.cb / 2 + 0.5, z], sc.head / 2, sc.cb + 1, 24)); } return p; };
  if (mt.type === 'holder') {
    const t = 1.2, tp = sc.cb + 1.2, x0 = -L / 2 - fit, x1 = L / 2 + fit, y0 = -Wd / 2 - fit, y1 = Wd / 2 + fit;
    add('tray', Solid.box(x0 - t, x1 + t, y0 - t, y1 + t, -1.2, 0));
    for (const [a, b] of [[x0 - t, x0], [x1, x1 + t]]) add('lip', Solid.box(a, b, y0 - t, y1 + t, -0.5, H * 0.12));
    add('back-plate', holesY(Solid.box(x0 - t, x1 + t, y0 - tp, y0, -1.2, H * 0.8), y0 - tp, y0, [x0 + L * 0.25, x1 - L * 0.25], H * 0.42));
    const zs = H * 0.72, sh = 2.4;
    add('strap', Solid.box(x0 - t, x1 + t, y0 - t, y1 + t, zs - sh / 2, zs + sh / 2).subtract(Solid.box(x0, x1, y0, y1, zs - sh, zs + sh)));
    add('buckle', Solid.box(-2, 2, y1 + t - 0.2, y1 + t + 1.2, zs - sh * 0.8, zs + sh * 0.8));
    notes.plateW = L * 0.5;
    return { parts: out, notes, print: (p) => [p[0], -p[2], p[1]] };
  }
  if (mt.type === 'tray') {
    const t = 1.2, x0 = -L / 2 - fit, x1 = L / 2 + fit, y0 = -Wd / 2 - fit, y1 = Wd / 2 + fit;
    let tray = Solid.box(x0 - t - 6, x1 + t + 6, y0 - t, y1 + t, -2.4, 0);
    for (const x of [x0 - t - 3, x1 + t + 3]) tray = tray.subtract(Solid.box(x - 1, x + 1, y0 + Wd * 0.15, y1 - Wd * 0.15, -5, 5)); // strap slots
    tray = tray.subtract(Solid.cylinder('z', [0, y0 + Wd * 0.25, -1.2], sc.hole / 2, 6, 20)).subtract(Solid.cylinder('z', [0, y1 - Wd * 0.25, -1.2], sc.hole / 2, 6, 20));
    add('tray', tray);
    add('lip', Solid.box(x0 - t, x1 + t, y0 - t, y1 + t, -0.5, Math.min(3, H * 0.06)).subtract(Solid.box(x0, x1, y0, y1, -1, 10)));
    notes.plateW = Math.min(Wd, L) * 0.5;
    return { parts: out, notes, print: (p) => p };
  }
  if (mt.type === 'post') {
    const D = m.body.w * s, n = m.m2.packs, hR = (m.m2.holeD / 2) * s - fit, zc = info.zc * s, pt = 1.4;
    const pw = Math.max(L * 0.55, 10), ph = Math.max(H * 0.45, 10);
    add('plate', Solid.box(-pw / 2, pw / 2, -D / 2 - pt, -D / 2, zc - ph / 2, zc + ph / 2));
    add('post', place(lathe([[0, 0], [hR, 0], [hR, n * (D * 1.02) + 1.5], [0, n * (D * 1.02) + 1.5]], 32), [0, 1, 0], [0, -D / 2 - 0.2, zc]));
    add('lock-knob', place(lathe([[0, 0], [hR * 1.35, 0], [hR * 1.35, 1.6], [hR * 0.7, 2.6], [0, 2.6]], 24), [0, 1, 0], [0, -D / 2 + n * D * 1.02 + 1.2, zc]));
    return { parts: out, notes, print: (p) => [p[0], -p[2], p[1]] };
  }
  return { parts: out, notes };
}

const wallFn = (m, s, thick) => (real, label) => { if (m.print.thicken && real * s < m.print.minWall) { thick.push(`${label} ${(real * s).toFixed(2)} → ${m.print.minWall.toFixed(2)} mm`); return m.print.minWall / s; } return real; };

const MOUNTS = (style) => [['none', 'None'], ...(['g1', 'm3'].includes(style) ? [['holder', 'Holder with strap']] : []), ...(style === 'm2' ? [['post', 'Mount plate + post']] : [['tray', 'Tray with strap slots']])];
const MOUNT_ROWS = [
  sel('mount.type', 'Mount', (c) => MOUNTS(c.m.data.style), { tip: 'Printed as a separate piece, laid flat beside the can.' }),
  sel('mount.screw', 'Screws', [['M2', 'M2'], ['M3', 'M3']], { show: (c) => c.m.mount.type === 'holder' || c.m.mount.type === 'tray' }),
  int('m2packs', 'Packs on the post', 1, 3, { show: (c) => c.m.mount.type === 'post', key: 'mount.packs', tip: 'Shown stacked on the mount; each pack prints as one copy.' }),
  mlen('mount.fit', 'Fit clearance', 0, 0.8, 0.05, { show: (c) => c.m.mount.type !== 'none' }),
].map((r) => (r.key ? { ...r, k: r.key } : r));

function bodyParts(m, s, W) {
  const style = m.style;
  return style === 'g1' || style === 'm3' ? g1Body(m, s, W) : style === 'g2' ? g2Body(m, s, W) : style === 'g3' ? g3Body(m, s, W) : style === 'm1' ? m1Body(m, s, W) : m2Body(m, s);
}

const MODULE = {
  key: 'gascan', label: 'Gas can', presets: PRESETS, defaultPreset: 'g1',
  orientations: [['upright', 'Upright'], ['side', 'Lying on its side']],
  viewYaw: 35,
  axes: (d) => (d.style === 'g2' && (d.g2 || {}).handle === 'bail' ? { x: 'X Ø', y: 'Y width (bail)', z: 'Z overall height', links: [] } // the bail stands proud of the can
    : d.style === 'g2' ? { x: 'X Ø', y: 'Y Ø', z: 'Z overall height', links: [['x', 'y']] } : { x: 'X length (spout side)', y: 'Y width', z: 'Z overall height', links: [] }),
  mountRows: MOUNT_ROWS,
  mountDefault: (d) => ({ ...clone(d.mount), packs: d.m2.packs }),
  paints: (m) => ({ body: { label: 'Body', color: PAINT[m.data.paint] || PAINT.red }, cap: { label: 'Cap / spout / grips', color: m.data.colors.cap }, window: { label: 'Fill window', color: '#3A4A52' }, mount: { label: 'Mount', color: m.data.colors.mount } }),
  build(m0, { s }) {
    const m = { ...clone(m0.data), units: m0.units, print: m0.print };
    m.mount = { ...m.mount, ...(m0.mount || {}) }; if (m0.mount && m0.mount.packs) m.m2.packs = m0.mount.packs;
    if (!MOUNTS(m.style).some((q) => q[0] === m.mount.type)) m.mount.type = 'none';
    const u = m.units, Ul = UNITS[u].label, thick = [], style = m.style;
    // A size below the preset shrinks wires and tubes after they are built: build them for the smallest stretch
    // (from a quick first pass) so min-wall wires and "Thicken" still land on the min wall once stretched.
    if (m0.size) {
      const bb = partsBox(bodyParts({ ...m, print: { ...m.print, thicken: false } }, s, (r) => r).parts.map((p) => ({ ...p, solid: scaleSolid(p.solid, s) })));
      const fPre = Math.min(m0.size.x / (bb.size[0] / s), m0.size.y / (bb.size[1] / s), m0.size.z / (bb.size[2] / s));
      if (fPre < 1) m._sw = s * fPre * 0.99;
    }
    const W = wallFn(m, m._sw || s, thick);
    const B = bodyParts(m, s, W);
    let parts = B.parts.map((p) => ({ ...p, solid: scaleSolid(p.solid, s), group: 'main', merge: 'shell' }));
    // natural size = the built can's box (handles and spout included); the size stretch scales it about the base
    const bb0 = partsBox(parts), n0 = bb0.size.map((v) => v / s);
    const size = m0.size || { x: n0[0], y: n0[1], z: n0[2] }, f = [size.x / n0[0], size.y / n0[1], size.z / n0[2]];
    parts = parts.map((p) => ({ ...p, solid: stretchSolid(p.solid, f[0], f[1], f[2]) }));
    if (style === 'm2') for (let k = 1; k < m.m2.packs; k++) parts.push(...m2Body(m, s, k).parts.map((p) => ({ ...p, solid: stretchSolid(scaleSolid(p.solid, s), f[0], f[1], f[2]), group: 'main', merge: 'shell', printed: false })));
    // mount: rebuilt around the stretched can (screw holes and clearance never stretch)
    const ms = clone(m); ms.body.l *= f[0]; ms.body.w *= style === 'g2' ? f[0] : f[1]; ms.body.h *= f[2]; ms.m2.holeD *= Math.min(f[0], f[2]);
    const MT = buildMount(ms, s, { ...B, zc: (B.zc || 0) * f[2] });
    parts = [...parts, ...MT.parts];
    // capacity: gross volume of the body at full size
    const bodyMesh = parts.find((p) => p.id === 'body').solid.toMesh();
    let vol = 0; { const P = bodyMesh.pos, I = bodyMesh.idx; for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3; vol += (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6; } }
    const grossL = vol / s ** 3 / 1e6, ratio = grossL / m.nominal;
    const lit = (L) => (u === 'in' ? `${(L / GAL).toFixed(1)} gal` : `${L.toFixed(1)} L`);
    const checks = [], add = (lvl, msg, fix, ids) => checks.push({ lvl, msg, fix, parts: ids });
    const fix = (label, fn) => ({ label, apply: (x) => { const y = clone(x); fn(y); return y; } });
    if (ratio < 0.9) add('info', `At this size the can holds about ${lit(grossL)} at full size, less than the ${lit(m.nominal)} it's rated for.`);
    if (m.mount.type === 'holder' || m.mount.type === 'tray') {
      const sc = SCREWS[m.mount.screw], wall = (MT.notes.plateW - sc.head) / 2;
      if (wall < 1) add('bad', `${m.mount.screw} screws leave ${wall.toFixed(2)} mm beside the counterbore at this scale.`, m.mount.screw === 'M3' ? fix('Use M2', (y) => { y.mount.screw = 'M2'; }) : fix('No mount', (y) => { y.mount.type = 'none'; }));
    }
    if (m.mount.type !== 'none') add('info', { holder: 'The holder prints as a separate piece: the can drops in from the top, the strap keeps it in.', tray: 'The tray prints as a separate piece: run a strap through the slots.', post: `The mount plate and post print as a separate piece; ${m.m2.packs > 1 ? `the ${m.m2.packs} packs print as copies` : 'the pack slides over the post'}.` }[m.mount.type]);
    const fmin = Math.min(...f), thin = [];
    if (style === 'g1' || style === 'm3') thin.push(['Handle tube', W(m.g1.handleD, 'Handle tube') * s * fmin]);
    if (style === 'g2' && m.g2.handle === 'bail') thin.push(['Bail wire', Math.max(0.19 * IN, m.print.minWall / (m._sw || s)) * s * fmin]);
    if (style === 'g3' && m.g3.handle === 'wire') thin.push(['Handle wire', Math.max(0.15 * IN, m.print.minWall / (m._sw || s)) * s * fmin]);
    const Hm = size.z * s, Wm = size.y * s;
    const orients = { upright: { label: 'Upright', span: B.span * f[0], fn: (p) => p } };
    if (B.sideSpan != null) orients.side = { label: 'Lying on its side', span: B.sideSpan * Math.max(f[0], f[2]), fn: (p) => [p[0], -p[2] + Hm / 2, p[1] + Wm / 2] };
    const tiles = [
      { k: 'Style', v: STYLE_LABEL[style], cls: 'small' },
      { k: 'Capacity', v: lit(m.nominal), u: '', s: `${lit(grossL)} gross at full size` },
      { k: 'Mount', v: { none: 'None', holder: 'Holder + strap', tray: 'Tray', post: `Plate + post (${m.m2.packs})` }[m.mount.type], cls: 'small', s: ['holder', 'tray'].includes(m.mount.type) ? `${m.mount.screw} screws` : null },
    ];
    const measured = [size.x, size.y, size.z];
    return {
      parts, orients, groupPrint: MT.print ? { mount: MT.print } : {}, thin, thick: [...new Set(thick)], checks, tiles, natural: n0, measured, real: measured, capText: `${lit(m.nominal)} rated · ${lit(grossL)} gross`,
      fileStem: `gas-can-${STYLE_LABEL[style].toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${fmtU(size.z, u, u === 'in' ? 1 : 0)}${u}`,
      info: (id) => `${id.replace(/-/g, ' ')}`,
    };
  },
};

return { PAINT, MODULE };
})();

