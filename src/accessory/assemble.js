// ---- assemble.js ----
self.__ACC['assemble.js'] = (function () {
'use strict';
// assemble.js — recipe → model, for any module: part meshes, printable shells, print-frame layout (orientation,
// separate pieces, copies), shared checks and metrics. Pure (no DOM).
//
// A module's build() returns parts { id, paint, solid, group, merge }:
//   merge 'union' — booleaned together into one solid per group (pallet boards)
//   merge 'shell' — kept as its own closed shell; overlapping shells are merged by the slicer (flatbed weld rule)
// group 'main' is printed in the chosen orientation; any other group (mounts, loose handles) is laid flat beside it.
const { Solid, checkWatertight, meshProps } = self.__ACC['csg.js'];
const DENSITY = 1.24; // v0.24.0: no materials; one fixed density for the (unshown) weight
const { UNITS, scaleFactor, scaleLabel, PRINTERS, fmtU, f2, clone } = self.__ACC['kernel.js'];
const { MODULES } = self.__ACC['modules/index.js'];
const { view, naturalSize } = self.__ACC['recipe.js']; // v0.11.1: atLimit is no longer used (no size limits)
const AUTO = ['auto', 'Auto (least bridging)'];
const orientOptions = (mod) => [AUTO, ...MODULES[mod].orientations];

function meshBox(meshes) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const m of meshes) for (let i = 0; i < m.pos.length; i += 3) for (let k = 0; k < 3; k++) { const v = m.pos[i + k]; if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v; }
  return { mn, mx };
}
const xformMesh = (m, fn) => { const pos = new Float64Array(m.pos.length); for (let i = 0; i < pos.length; i += 3) { const q = fn([m.pos[i], m.pos[i + 1], m.pos[i + 2]]); pos[i] = q[0]; pos[i + 1] = q[1]; pos[i + 2] = q[2]; } return { pos, idx: m.idx }; };
const moveMesh = (m, d) => xformMesh(m, (p) => [p[0] + d[0], p[1] + d[1], p[2] + d[2]]);
function concatMeshes(list) {
  let nv = 0, nt = 0; for (const m of list) { nv += m.pos.length; nt += m.idx.length; }
  const pos = new Float64Array(nv), idx = new Uint32Array(nt); let pv = 0, pt = 0;
  for (const m of list) { pos.set(m.pos, pv); for (let k = 0; k < m.idx.length; k++) idx[pt + k] = m.idx[k] + pv / 3; pv += m.pos.length; pt += m.idx.length; }
  return { pos, idx };
}

// Volume of the union of closed (possibly overlapping) shells: vertical rays on an xy grid, intervals unioned.
function unionVolume(meshes, cells = 140) {
  if (meshes.length === 1) return meshProps(meshes[0]).volume;
  const bb = meshBox(meshes), w = bb.mx[0] - bb.mn[0], h = bb.mx[1] - bb.mn[1], step = Math.max(w, h) / cells;
  const nx = Math.max(1, Math.ceil(w / step)), ny = Math.max(1, Math.ceil(h / step));
  const bins = meshes.map((m) => {
    const B = new Map();
    for (let t = 0; t < m.idx.length; t += 3) {
      const a = m.idx[t] * 3, b = m.idx[t + 1] * 3, c = m.idx[t + 2] * 3, P = m.pos;
      const x0 = Math.floor((Math.min(P[a], P[b], P[c]) - bb.mn[0]) / step), x1 = Math.floor((Math.max(P[a], P[b], P[c]) - bb.mn[0]) / step);
      const y0 = Math.floor((Math.min(P[a + 1], P[b + 1], P[c + 1]) - bb.mn[1]) / step), y1 = Math.floor((Math.max(P[a + 1], P[b + 1], P[c + 1]) - bb.mn[1]) / step);
      for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) { const k = i * 100003 + j; let L = B.get(k); if (!L) B.set(k, (L = [])); L.push(t); }
    }
    return B;
  });
  let total = 0;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const x = bb.mn[0] + (i + 0.5) * step + 1.3e-5, y = bb.mn[1] + (j + 0.5) * step + 0.7e-5, iv = [];
    meshes.forEach((m, si) => {
      const L = bins[si].get(i * 100003 + j); if (!L) return; const P = m.pos, zs = [];
      for (const t of L) {
        const a = m.idx[t] * 3, b = m.idx[t + 1] * 3, c = m.idx[t + 2] * 3;
        const d = (P[b + 1] - P[c + 1]) * (P[a] - P[c]) + (P[c] - P[b]) * (P[a + 1] - P[c + 1]); if (Math.abs(d) < 1e-14) continue;
        const l1 = ((P[b + 1] - P[c + 1]) * (x - P[c]) + (P[c] - P[b]) * (y - P[c + 1])) / d, l2 = ((P[c + 1] - P[a + 1]) * (x - P[c]) + (P[a] - P[c]) * (y - P[c + 1])) / d, l3 = 1 - l1 - l2;
        if (l1 < 0 || l2 < 0 || l3 < 0) continue;
        zs.push(l1 * P[a + 2] + l2 * P[b + 2] + l3 * P[c + 2]);
      }
      zs.sort((p, q) => p - q); for (let k = 0; k + 1 < zs.length; k += 2) iv.push([zs[k], zs[k + 1]]);
    });
    if (!iv.length) continue;
    iv.sort((p, q) => p[0] - q[0]); let [a0, a1] = iv[0];
    for (let k = 1; k < iv.length; k++) { if (iv[k][0] <= a1) a1 = Math.max(a1, iv[k][1]); else { total += a1 - a0; [a0, a1] = iv[k]; } }
    total += a1 - a0;
  }
  return total * step * step;
}

function gridFor(n, fp, gap) { const cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols); return { cols, rows, w: cols * fp[0] + (cols - 1) * gap, h: rows * fp[1] + (rows - 1) * gap }; }
function fitsBed(n, fp, gap, bed) { const g = gridFor(n, fp, gap); return fp[2] <= bed[2] && ((g.w <= bed[0] && g.h <= bed[1]) || (g.h <= bed[0] && g.w <= bed[1])); }

// v0.65.0: pieces in rows, 4 mm apart, tallest first: each goes in the first row with room. Of several row widths, the one that needs
// the smallest square is kept, so a basket and its four sides fit a common bed (in one line they are over half a metre).
function packRows(pieces, gap = 4) {
  const order = pieces.map((p, i) => i).sort((a, b) => pieces[b].h - pieces[a].h || a - b), widest = Math.max(...pieces.map((p) => p.w)); let best = null;
  for (const W of new Set([widest, ...pieces.map((p) => widest + gap + p.w)])) {
    const rows = [], at = []; let h = 0, w = 0;
    for (const i of order) { const p = pieces[i]; let r = rows.find((q) => q.x + p.w <= W + 1e-6 && p.h <= q.h + 1e-6); if (!r) { r = { x: 0, y: rows.length ? h + gap : 0, h: p.h }; rows.push(r); h = r.y + r.h; }
      at[i] = [r.x, r.y]; w = Math.max(w, r.x + p.w); r.x += p.w + gap; }
    if (!best || Math.max(w, h) < Math.max(best.w, best.h) - 1e-6) best = { at, w, h };
  }
  return best;
}

// ---------- model ----------
function buildModel(R) {
  const t0 = Date.now();
  const mod = R.module, M = MODULES[mod], m = view(R), pr = R.print, s = M.modelSize ? 1 : scaleFactor(pr), u = R.units; // v0.11.0: a model-size item (the gate dome) is built as typed
  const B = M.build(m, { s });
  const paints = M.paints(m);
  const parts = B.parts.map((p) => ({ id: p.id, paint: p.paint, group: p.group || 'main', merge: p.merge || 'shell', printed: p.printed, solid: p.solid, mesh: p.solid.toMesh(), body: p.body, ...(p.loose ? { loose: true } : {}) })); // v0.65.0: loose: on the plate only (washer plates)

  // printable shells per group (assembled frame)
  const groups = {};
  for (const p of parts) if (p.printed !== false) (groups[p.group] = groups[p.group] || { union: [], shells: [] })[p.merge === 'union' ? 'union' : 'shells'].push(p);
  const shells = []; // { group, paints:[…], mesh }
  for (const [g, G] of Object.entries(groups)) {
    if (G.union.length) shells.push({ group: g, paint: G.union[0].paint, mesh: G.union.length === 1 ? G.union[0].mesh : Solid.unionAll(G.union.map((p) => p.solid)).toMesh(), body: G.union[0].body });
    for (const p of G.shells) shells.push({ group: g, paint: p.paint, mesh: p.mesh, id: p.id, body: p.body }); // v0.22.0: + body (split STLs by part)
  }
  let open = 0; for (const sh of shells) open += checkWatertight(sh.mesh.idx, sh.mesh.pos.length / 3).open;

  // orientation of the main group
  const orients = B.orients;
  let orient = pr.orient in orients ? pr.orient : 'auto';
  if (orient === 'auto') orient = Object.keys(orients).reduce((best, o) => (orients[o].span < orients[best].span - 1e-6 ? o : best), Object.keys(orients)[0]);
  const span = orients[orient].span;

  // print layout: each group oriented, set on z = 0, packed along x; then copies on a grid, centred on the bed
  const order = ['main', ...Object.keys(groups).filter((g) => g !== 'main')];
  const placed = []; let x = 0, depth = 0, height = 0;
  const pieces = []; // v0.65.0: with packRows (the roof rack), each piece's box, to lay them in rows below
  for (const g of order) {
    if (!groups[g]) continue;
    const fn = g === 'main' ? orients[orient].fn : (B.groupPrint && B.groupPrint[g]) || ((p) => p);
    const list = shells.filter((sh) => sh.group === g).map((sh) => ({ ...sh, mesh: xformMesh(sh.mesh, fn) }));
    const bb = meshBox(list.map((q) => q.mesh));
    const d = [x - bb.mn[0], -(bb.mn[1] + bb.mx[1]) / 2, -bb.mn[2]];
    if (B.packRows) { pieces.push({ list, bb, w: bb.mx[0] - bb.mn[0], h: bb.mx[1] - bb.mn[1] }); height = Math.max(height, bb.mx[2] - bb.mn[2]); continue; }
    for (const q of list) placed.push({ ...q, mesh: moveMesh(q.mesh, d) });
    x += bb.mx[0] - bb.mn[0] + 4; depth = Math.max(depth, bb.mx[1] - bb.mn[1]); height = Math.max(height, bb.mx[2] - bb.mn[2]);
  }
  if (B.packRows) { const P = packRows(pieces); x = P.w + 4; depth = P.h;
    pieces.forEach((p, i) => { const [px, py] = P.at[i]; for (const q of p.list) placed.push({ ...q, mesh: moveMesh(q.mesh, [px - p.bb.mn[0], py - depth / 2 - p.bb.mn[1], -p.bb.mn[2]]) }); }); }
  const fp = [x - 4, depth, height];
  const bed = PRINTERS[pr.printer].bed, copies = Math.max(1, Math.min(64, pr.copies | 0)), grid = gridFor(copies, fp, pr.gapCopies);
  const printShells = [];
  for (let c = 0; c < copies; c++) {
    const cx = (c % grid.cols) * (fp[0] + pr.gapCopies) - grid.w / 2, cy = Math.floor(c / grid.cols) * (fp[1] + pr.gapCopies) - grid.h / 2 + fp[1] / 2;
    for (const q of placed) printShells.push({ ...q, copy: c, mesh: moveMesh(q.mesh, [cx, cy, 0]) });
  }
  const printMesh = concatMeshes(printShells.map((q) => q.mesh));
  const print = { ...printMesh, shells: printShells, orient, fp, grid, bed };

  // ---------- checks ----------
  const checks = B.checks.slice();
  const add = (lvl, msg, fix, ids) => checks.push({ lvl, msg, fix, parts: ids });
  const fixP = (label, f) => ({ label, apply: (v) => { const y = clone(v); f(y); return y; } });
  const thin = (B.thin || []).reduce((a, f) => (f[1] < a[1] ? f : a), ['', Infinity]);
  const thickenFix = fixP('Thicken to min wall', (y) => { y.print.thicken = true; });
  if (thin[1] < pr.nozzle - 1e-3) add('bad', `${thin[0]} ${f2(thin[1])} mm${M.modelSize ? '' : ` at ${scaleLabel(pr)}`}: thinner than the ${pr.nozzle} mm nozzle, the slicer will drop it.`, !pr.thicken ? thickenFix : null);
  else if (thin[1] < pr.minWall - 1e-3) add('warn', `${thin[0]} ${f2(thin[1])} mm: under the ${pr.minWall} mm min wall.`, !pr.thicken ? thickenFix : null);
  else if (Number.isFinite(thin[1])) add('ok', `Thinnest feature ${f2(thin[1])} mm (${thin[0].toLowerCase()}).`);
  if (B.thick && B.thick.length) add('info', `Thickened for print: ${B.thick.join('; ')}.`);
  const olabel = orients[orient].label;
  if (span > 30) add('warn', `Longest bridge or overhang ${span.toFixed(1)} mm printing ${olabel.toLowerCase()}.`, pr.orient !== 'auto' ? fixP('Use least bridging', (y) => { y.print.orient = 'auto'; }) : null);
  else add('ok', `Prints ${olabel.toLowerCase()} without supports (longest bridge ${span.toFixed(1)} mm).`);
  if (!fitsBed(copies, fp, pr.gapCopies, bed)) {
    let n = copies; while (n > 1 && !fitsBed(n, fp, pr.gapCopies, bed)) n--;
    add('bad', `${copies > 1 ? `${copies} copies don't` : "Doesn't"} fit the ${PRINTERS[pr.printer].label} bed.`, n < copies && fitsBed(n, fp, pr.gapCopies, bed) ? fixP(`${n} cop${n > 1 ? 'ies' : 'y'}`, (y) => { y.print.copies = n; }) : null);
  }
  if (open) add('bad', `Mesh has ${open} open edges (please report this build).`);
  // v0.11.1 (Accessory_Printed_Size_Spec.md D5): no size limits, so no "at its limit" line; each item's own checks still apply

  // ---------- metrics ----------
  const volOf = {}; for (const g of Object.keys(groups)) volOf[g] = unionVolume(shells.filter((q) => q.group === g).map((q) => q.mesh));
  const volEach = Object.keys(groups).reduce((a, g) => a + volOf[g], 0);
  if (B.weigh) { const g = (B.weigh.groups.reduce((a, k) => a + (volOf[k] || 0), 0) * B.weigh.rho) / 1000; // v0.65.0: what the roof carries (solid PETG)
    B.tiles.push({ k: B.weigh.tile, v: `≈${Math.round(g)}`, u: 'g', s: 'solid PETG' });
    if (g > B.weigh.over) add('info', `About ${Math.round(g)} g on the roof. A heavy rack makes the truck tip sooner.`); }
  const exact = shells.length === Object.keys(groups).length;
  const vol = (volEach * copies) / 1000;
  const bbA = meshBox(parts.filter((p) => (B.sizeGroups || ['main']).includes(p.group)).map((p) => p.mesh)); // v0.65.0: a basket's sides count
  const size = [0, 1, 2].map((k) => bbA.mx[k] - bbA.mn[k]);
  const U = UNITS[u].label;
  const tiles = [
    { k: 'Size', v: `${f2(size[0])} × ${f2(size[1])}`, u: 'mm', s: `${f2(size[2])} mm high · ${M.modelSize ? 'model size' : scaleLabel(pr)}` },
    ...(M.modelSize ? [] : [{ k: 'Real size', v: B.realText || `${fmtU(B.real[0], u, u === 'in' ? 1 : 0)} × ${fmtU(B.real[1], u, u === 'in' ? 1 : 0)}`, u: B.realText ? '' : U, s: B.realSub || `${fmtU(B.real[2], u, 2)} ${U} high` }]), // v0.11.0: no real size for course gear
    ...B.tiles,
    { k: 'Thinnest', v: Number.isFinite(thin[1]) ? f2(thin[1]) : '—', u: 'mm', s: thin[0].toLowerCase(), cls: thin[1] < pr.nozzle - 1e-3 ? 'bad' : thin[1] < pr.minWall - 1e-3 ? 'warn' : '' },
    { k: 'Max bridge', v: span.toFixed(1), u: 'mm', s: olabel.toLowerCase(), cls: span > 30 ? 'warn' : '' },
    { k: 'Volume', v: (exact ? '' : '≈') + vol.toFixed(2), u: 'cm³', s: `${shells.length} shell${shells.length > 1 ? 's' : ''}` },
    { k: 'Triangles', v: (printMesh.idx.length / 3).toLocaleString(), u: '' },
    { k: 'Copies', v: String(copies), u: '', s: Object.keys(groups).length > 1 ? `${Object.keys(groups).length} pieces each` : null },
  ];
  const metrics = { thin, span, orient, volume: vol, grams: vol * DENSITY, tris: printMesh.idx.length / 3, copies, ms: Date.now() - t0, watertight: !open, shells: shells.length, size };
  return { recipe: R, module: mod, units: u, s, mod: B, paints, parts, shells, print, checks, metrics, tiles };
}

// Per-paint meshes in the print frame (for split-by-color STLs and the colored 3MF).
function paintMeshes(model) {
  const out = {};
  for (const sh of model.print.shells) (out[sh.paint] = out[sh.paint] || []).push(sh.mesh);
  return Object.entries(out).map(([paint, list]) => ({ paint, mesh: concatMeshes(list), color: (model.paints[paint] || {}).color || '#999999', label: (model.paints[paint] || {}).label || paint }));
}
// v0.22.0 (Bed_Gear_Accessories_Spec.md B6, B5): per-body meshes in the print frame, for items built in more than one body (the
// two-part spare tire, a hollow item and its lid). Parts without a body (every older item) give one entry.
function bodyMeshes(model) {
  const out = {};
  for (const sh of model.print.shells) (out[sh.body || 'body'] = out[sh.body || 'body'] || []).push(sh.mesh);
  return Object.entries(out).map(([body, list]) => ({ body, mesh: concatMeshes(list) }));
}
function fileName(model, ext = 'stl') {
  const r = model.recipe, d = r.print.scale === 'custom' ? r.print.scaleCustom : r.print.scale;
  const c = r.print.copies > 1 ? `-x${r.print.copies}` : '';
  const gear = MODULES[r.module] && MODULES[r.module].modelSize;
  const sc = gear ? '' : `-1to${+(+d).toFixed(2)}`; // v0.11.0: no scale on course gear
  // v0.11.1 (D6): a size changed from the preset's adds the printed size (mm, 1 decimal); course gear's stem already has its size
  let ps = ''; const b = r[r.module];
  if (!gear && b && b.size) { const n = naturalSize(r.module, b.preset, b.mount), k = scaleFactor(r.print);
    if (['x', 'y', 'z'].some((a) => Math.abs(b.size[a] - n[a]) > 0.01)) ps = '-' + ['x', 'y', 'z'].map((a) => String(+(b.size[a] * k).toFixed(1))).join('x') + 'mm'; }
  return `${model.mod.fileStem}${sc}${ps}${c}.${ext}`.replace(/[^a-z0-9.\-x]/gi, '-');
}

return { concatMeshes, unionVolume, buildModel, paintMeshes, bodyMeshes, fileName, AUTO, orientOptions };
})();

