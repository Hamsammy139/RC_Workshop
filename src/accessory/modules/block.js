// ---- modules/block.js ----
self.__ACC['modules/block.js'] = (function () {
'use strict';
// modules/block.js — concrete masonry units (simplify §4). Built at real size, then scaled.
// Units are named by nominal size (width × height × length, in) and built at the specified size, 3/8 in smaller
// on each dimension (one mortar joint). The cores are tapered like the mold (shells 1¼ in at the bottom, 1½ in at the top)
// and take up what the shells and webs leave.
// v0.5.0 of the combined designer (Bumper_Foldin_and_Test_Speedup_Spec.md §8.4): the shells, webs, joints and every other
// feature scale with the block, axis by axis (kx, ky, kz = the typed overall size / the preset's own size), so the cores
// keep the preset's proportions at every size. At the preset's size every factor is exactly 1 and the block is v0.7.0's.
// Frame: length along X, width along Y, height Z, base at z = 0.
const { Solid } = self.__ACC['csg.js'];
const { IN, UNITS, fmtU, clone, f2 } = self.__ACC['kernel.js'];
const { rbox, rrect2, loft, scaleSolid, partsBox } = self.__ACC['shapes.js'];
const i = (v) => +(v * IN).toFixed(3);
const SHELL_B = i(1.25), SHELL_T = i(1.5), WEB = i(1.0), CORE_R = i(1.0), CHAMFER = i(0.125), GROOVE_D = i(0.5), GROOVE_W = i(2), JOINT = i(0.375), RAKE = i(0.125);
const r2 = (v) => Math.round(v * 100) / 100; // as recipe.js stores a size (naturalSize), so the preset's own size gives factors of exactly 1
// the feature sizes for factors kx (along the length), ky (across), kz (up)
function featuresFor(kx, ky, kz) {
  const kmin = Math.min(kx, ky, kz);
  return { SHELL_B: SHELL_B * ky, SHELL_T: SHELL_T * ky, WEB: WEB * kx, CORE_R: CORE_R * Math.min(kx, ky), CHAMFER: CHAMFER * kmin, GROOVE_D: GROOVE_D * kx, GROOVE_W: GROOVE_W * ky,
    JX: JOINT * kx, JZ: JOINT * kz, RAKE: RAKE * kmin };
}
const F1 = featuresFor(1, 1, 1);
const unit = (kind, w, l = i(15.625), h = i(7.625)) => ({ kind, w: i(w), l, h, layout: 'single', n: 1, courses: 1 });
const PRESETS = {
  s8: { label: '8 in two-core stretcher (8 × 8 × 16)', units: 'in', data: unit('stretcher', 7.625) },
  c8: { label: '8 in corner, one flat end (8 × 8 × 16)', units: 'in', data: unit('corner', 7.625) },
  h8: { label: '8 in half block (8 × 8 × 8)', units: 'in', data: unit('half', 7.625, i(7.625)) },
  s6: { label: '6 in two-core stretcher (6 × 8 × 16)', units: 'in', data: unit('stretcher', 5.625) },
  s12: { label: '12 in two-core stretcher (12 × 8 × 16)', units: 'in', data: unit('stretcher', 11.625) },
  cap4: { label: '4 in solid cap (4 × 8 × 16)', units: 'in', data: unit('solid', 3.625) },
  stack3: { label: 'Stack of 3 stretchers (mortared)', units: 'in', data: { ...unit('stretcher', 7.625), layout: 'stack', n: 3, courses: 3 } },
  wall: { label: 'Wall, 3 blocks × 2 courses, running bond', units: 'in', data: { ...unit('stretcher', 7.625), layout: 'wall', n: 3, courses: 2 } },
};

// One unit, centred on (cx, 0), base at z0. ends: which ends get a mortar groove ([left, right]).
function buildUnit(kind, L, W, H, cx, z0, ends, F = F1) {
  const { SHELL_B, SHELL_T, WEB, CORE_R, CHAMFER, GROOVE_D, GROOVE_W } = F;
  let b = rbox(L, W, H, CHAMFER, 1).translate(cx, 0, z0 + H / 2);
  const cores = kind === 'solid' ? 0 : kind === 'half' ? 1 : 2;
  if (cores) {
    const cl = (L - (cores + 1) * WEB) / cores, wB = W - 2 * SHELL_B, wT = W - 2 * SHELL_T;
    if (cl > 0.2 && wT > 0.2) for (let k = 0; k < cores; k++) {
      const x = cx - L / 2 + WEB + cl / 2 + k * (cl + WEB), r = Math.min(CORE_R, 0.4 * cl, 0.4 * wT); // keep real straight runs: a near-full radius leaves sliver edges the CSG can't close
      const wAt = (t) => wB + (wT - wB) * t, k0 = -1 / H, k1 = 1 + 1 / H; // taper, extended 1 mm past both faces
      const A = rrect2(cl, wAt(k0), Math.max(0.01, r), 4).map(([u, v]) => [u + x, v]), Bt = rrect2(cl, wAt(k1), Math.max(0.01, r), 4).map(([u, v]) => [u + x, v]);
      b = b.subtract(loft(A, Bt, z0 - 1, z0 + H + 1));
    }
  }
  if (ends[0]) b = b.subtract(Solid.box(cx - L / 2 - 1, cx - L / 2 + GROOVE_D, -GROOVE_W / 2, GROOVE_W / 2, z0 - 1, z0 + H + 1));
  if (ends[1]) b = b.subtract(Solid.box(cx + L / 2 - GROOVE_D, cx + L / 2 + 1, -GROOVE_W / 2, GROOVE_W / 2, z0 - 1, z0 + H + 1));
  return b;
}
const endsFor = (kind, flatSide) => (kind === 'stretcher' ? [true, true] : kind === 'corner' ? [flatSide !== -1, flatSide !== 1] : [false, false]);

function natural(d) {
  if (d.layout === 'stack') return [d.l, d.w, d.n * d.h + (d.n - 1) * JOINT];
  if (d.layout === 'wall') return [d.n * d.l + (d.n - 1) * JOINT, d.w, d.courses * d.h + (d.courses - 1) * JOINT];
  return [d.l, d.w, d.h];
}
// Unit size for a target overall size: the joints (3/8 in, scaled: bed joints × kz, head joints × kx) and the units take the rest.
function unitFor(d, size, F = F1) {
  if (d.layout === 'stack') return { L: size.x, W: size.y, H: (size.z - (d.n - 1) * F.JZ) / d.n };
  if (d.layout === 'wall') return { L: (size.x - (d.n - 1) * F.JX) / d.n, W: size.y, H: (size.z - (d.courses - 1) * F.JZ) / d.courses };
  return { L: size.x, W: size.y, H: size.z };
}

const MODULE = {
  key: 'block', label: 'Block', presets: PRESETS, defaultPreset: 's8',
  orientations: [['upright', 'Upright (cores vertical)'], ['side', 'On its face']],
  viewYaw: 35,
  axes: (d) => ({ x: d.layout === 'wall' ? 'X wall length' : 'X length', y: 'Y width', z: d.layout === 'single' ? 'Z height' : 'Z overall height', links: [] }),
  paints: () => ({ block: { label: 'Block', color: '#9A9A96' }, mortar: { label: 'Mortar', color: '#C9C6BD' } }),
  natural: (d) => natural(d),
  build(m, { s }) {
    const d = m.data, u = m.units, Ul = UNITS[u].label, n0 = natural(d), size = m.size || { x: n0[0], y: n0[1], z: n0[2] };
    const kx = m.size ? size.x / r2(n0[0]) : 1, ky = m.size ? size.y / r2(n0[1]) : 1, kz = m.size ? size.z / r2(n0[2]) : 1, F = featuresFor(kx, ky, kz);
    // Thicken (print setting): a shell, web or joint under the min wall grows to it; the outside size stays, the cores give way
    const thick = [], mw = m.print && m.print.thicken ? m.print.minWall / s : 0;
    if (mw) { const up = (key, label) => { if (F[key] < mw - 1e-9) { thick.push(`${label} ${f2(F[key] * s)} → ${f2(mw * s)} mm`); F[key] = mw; } };
      const dT = F.SHELL_T - F.SHELL_B; up('SHELL_B', 'face shell'); F.SHELL_T = Math.max(F.SHELL_T, F.SHELL_B + dT); up('WEB', 'web');
      if (d.layout !== 'single') { up('JZ', 'bed joint'); if (d.layout === 'wall') up('JX', 'head joint'); } }
    const { JX, JZ, RAKE } = F, scaled = Math.abs(kx - 1) > 1e-12 || Math.abs(ky - 1) > 1e-12 || Math.abs(kz - 1) > 1e-12;
    const { L, W, H } = unitFor(d, size, F), parts = [];
    const add = (id, paint, solid) => parts.push({ id, paint, solid: scaleSolid(solid, s), group: 'main', merge: 'shell' });
    if (d.layout === 'single') add('block', 'block', buildUnit(d.kind, L, W, H, 0, 0, endsFor(d.kind, 1), F));
    else if (d.layout === 'stack') {
      for (let k = 0; k < d.n; k++) {
        const z0 = k * (H + JZ);
        add(`block-${k + 1}`, 'block', buildUnit(d.kind, L, W, H, 0, z0, endsFor(d.kind, 1), F));
        if (k) add('bed-joint', 'mortar', Solid.box(-L / 2 + RAKE, L / 2 - RAKE, -W / 2 + RAKE, W / 2 - RAKE, z0 - JZ - 0.4, z0 + 0.4));
      }
    } else { // running bond: course 1 = corner + stretchers + corner; course 2 = half + stretchers + half
      const X = size.x, x0 = -X / 2;
      for (let c = 0; c < d.courses; c++) {
        const z0 = c * (H + JZ), odd = c % 2 === 1, units = [];
        if (!odd) for (let k = 0; k < d.n; k++) units.push({ kind: k === 0 || k === d.n - 1 ? 'corner' : 'stretcher', len: L, flat: k === 0 ? -1 : k === d.n - 1 ? 1 : 0 });
        else { const half = (L - JX) / 2; units.push({ kind: 'half', len: half }); for (let k = 0; k < d.n - 1; k++) units.push({ kind: 'stretcher', len: L }); units.push({ kind: 'half', len: half }); }
        let x = x0;
        units.forEach((q, k) => {
          const cx = x + q.len / 2;
          add(`c${c + 1}-${k + 1}`, 'block', buildUnit(q.kind, q.len, W, H, cx, z0, q.kind === 'corner' ? endsFor('corner', q.flat) : endsFor(q.kind), F));
          if (k) add('head-joint', 'mortar', Solid.box(x - JX - 0.4, x + 0.4, -W / 2 + RAKE, W / 2 - RAKE, z0 + RAKE, z0 + H - RAKE));
          x += q.len + JX;
        });
        if (c) add('bed-joint', 'mortar', Solid.box(x0 + RAKE, x0 + X - RAKE, -W / 2 + RAKE, W / 2 - RAKE, z0 - JZ - 0.4, z0 + 0.4));
      }
    }
    const cores = d.kind === 'solid' ? 0 : d.kind === 'half' ? 1 : 2, cl = cores ? (L - (cores + 1) * F.WEB) / cores : Infinity, cw = W - 2 * F.SHELL_T;
    const checks = [];
    // (v0.7.0's "cores under 1 in" warning is gone: the cores scale with the block, so they can't shrink away)
    if (cores && scaled) checks.push({ lvl: 'info', msg: `Block cores now scale with the block (shells, webs and joints too), so they keep the preset's proportions; the older generator kept the shells and webs at full thickness, so its cores were ${kx * ky < 1 ? 'smaller' : 'larger'} at this size.` });
    if (d.layout !== 'single') checks.push({ lvl: 'info', msg: `Prints as one piece: ${parts.filter((p) => p.paint === 'block').length} blocks joined by 3/8 in mortar joints raked back 1/8 in${scaled ? ' (joints scaled with the blocks)' : ''}.` });
    const thin = [['Face shell', F.SHELL_B * s], ...(cores ? [['Web', F.WEB * s]] : []), ...(d.layout !== 'single' ? [['Mortar joint', F.JZ * s]] : [])];
    const bb = partsBox(parts);
    const orients = {
      upright: { label: 'Upright (cores vertical)', span: 0, fn: (p) => p },
      side: { label: 'On its face', span: cores ? Math.min(cl, cw) * s : 0, fn: (p) => [p[0], -p[2], p[1] - bb.mn[1]] },
    };
    const nominal = `${Math.round((W + JOINT) / IN)} × ${Math.round((H + JOINT) / IN)} × ${Math.round((L + JOINT) / IN)}`;
    const tiles = [
      { k: 'Unit', v: nominal, u: 'in', s: `nominal · ${fmtU(W, u, 2)} × ${fmtU(H, u, 2)} × ${fmtU(L, u, 2)} ${Ul} actual` },
      { k: 'Blocks', v: String(parts.filter((p) => p.paint === 'block').length), s: d.layout === 'single' ? d.kind : `${d.layout}, ${d.courses} course${d.courses > 1 ? 's' : ''}` },
      { k: 'Cores', v: cores ? `${cores}` : 'solid', s: cores ? `${fmtU(cl, u, 2)} × ${fmtU(cw, u, 2)} ${Ul} at the top · same proportions as the preset` : null },
    ];
    const measured = bb.size.map((v) => v / s);
    return { parts, orients, thin, thick, checks, tiles, natural: n0, measured, real: measured, fileStem: `cinder-block-${d.layout === 'single' ? d.kind : d.layout}-${nominal.replace(/ × /g, 'x')}`, info: (id) => id.replace(/-/g, ' ') };
  },
};

return { MODULE };
})();

