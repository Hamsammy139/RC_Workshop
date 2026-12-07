// assemble.js — runs the part modules, resolves booleans per part (in stages), splits parts
// that don't fit the printer, applies surface textures, and computes checks and metrics.
import { Solid, meshProps, transformMesh, checkWatertight } from './csg.js';
import { derive, departureAngle, tireSD, PRESETS, wheelPosition, r1, breakoverAngle, shockSD } from './kernel.js';
import { diamondPlate } from './texture.js';
import { weldConfig, planPiece, keepOffLines, buildPiece } from './weld.js';
import { shockModule } from './modules/shocks.js';
import { deckModule } from './modules/deck.js';
import { clearanceModule } from './modules/clearance.js';
import { mountsModule } from './modules/mounts.js';
import { headacheModule } from './modules/headache.js';
import { toolboxModule } from './modules/toolbox.js';
import { stakesModule } from './modules/stakes.js';
import { rearModule } from './modules/rear.js';
import { skirtModule, skirtFitModule } from './modules/skirt.js';
import { serviceModule } from './modules/service.js';
import { ladderModule } from './modules/ladder.js';
import { stakeBodyModule } from './modules/stakebody.js';
import { dumpModule } from './modules/dump.js';
import { cageModule } from './modules/cage.js';

// Build order matters: later modules read anchors from earlier ones.
export const MODULES = [deckModule, clearanceModule, shockModule, serviceModule, skirtModule, mountsModule, headacheModule, toolboxModule, stakesModule, stakeBodyModule, dumpModule, ladderModule, cageModule, rearModule, skirtFitModule];

export const GROUPS = {
  deck: { label: 'Deck', color: '#35A7E0' },
  rack: { label: 'Headache rack', color: '#E9A13B' },
  boxes: { label: 'Toolboxes', color: '#5BC08A' },
  mounts: { label: 'Mounts', color: '#8FA6B2' },
  stakes: { label: 'Stake sides', color: '#C9A46B' },
  rear: { label: 'Rear', color: '#B48EDB' },
  tpu: { label: 'TPU', color: '#4B5A63' },
  body: { label: 'Body panels', color: '#5FC1C9' },
  cage: { label: 'Bed cage', color: '#D9645A' },
};

const STEP_IDS = ['vehicle', 'cab', 'deck', 'clearance', 'mounts', 'rack', 'cage', 'extras', 'print'];
export { STEP_IDS };

function makePart(name, init) {
  const p = { name, ops: [], textures: [], holes: [], group: 'deck', material: 'PLA', ori: 'up', split: 'none', label: name, ...init };
  p.add = (stage, s) => { if (s && !s.empty) p.ops.push({ stage, kind: 'add', s, mod: makePart.cur }); };
  p.sub = (stage, s) => { if (s && !s.empty) { p.ops.push({ stage, kind: 'sub', s }); if (s.cyl && 2 * s.cyl.r <= 16) p.holes.push({ ...s.cyl, d: 2 * s.cyl.r, stage, info: s.holeInfo || null, mod: makePart.cur }); } };
  p.texture = (t) => p.textures.push(t);
  return p;
}

// ---------------- v0.6 incremental rebuild (O1) ----------------
// A part's solid, its bed split and its meshes are a pure function of its staged ops (plus the split settings), so a
// rebuild reuses them whenever the ops hash the same: editing the rack doesn't re-mesh the deck. The hash covers every
// vertex and plane bit exactly, so a reused result is byte-identical to a fresh one. Texture results are reused the
// same way per (mesh, texture zones) when no weld plan touches them. Cache-owned arrays are copied, never transferred.
const PART_CACHE = new Map(), TEX_CACHE = new WeakMap(), CACHE_OWNED = new WeakSet(), CACHE_MAX = 32;
const f64 = new Float64Array(1), u32 = new Uint32Array(f64.buffer);
function hashOps(p, extra) {
  let h1 = 2166136261 >>> 0, h2 = 0x9747b28c >>> 0;
  const mixU = (v) => { h1 = Math.imul(h1 ^ v, 16777619) >>> 0; h2 = Math.imul(h2 ^ v, 0x5bd1e995) >>> 0; h2 ^= h2 >>> 13; };
  const mixF = (x) => { f64[0] = x; mixU(u32[0]); mixU(u32[1]); };
  const str = (t) => { for (let i = 0; i < t.length; i++) mixU(t.charCodeAt(i)); mixU(0xffff); };
  str(extra);
  for (const o of p.ops) {
    mixU(o.stage); mixU(o.kind === 'add' ? 1 : 2); mixU(o.s.polys.length);
    for (const q of o.s.polys) { mixU(q.v.length); for (const v of q.v) { mixF(v[0]); mixF(v[1]); mixF(v[2]); } if (q.p) { mixF(q.p.n[0]); mixF(q.p.n[1]); mixF(q.p.n[2]); mixF(q.p.w); } }
  }
  return h1.toString(36) + '.' + h2.toString(36) + '.' + p.ops.length;
}
function own(mesh) { if (mesh) { CACHE_OWNED.add(mesh.pos.buffer); CACHE_OWNED.add(mesh.idx.buffer); } return mesh; }
export function clearBuildCache() { PART_CACHE.clear(); }
export const cacheStats = { hits: 0, misses: 0, texHits: 0 };

function resolvePart(p) {
  const stages = [...new Set(p.ops.map((o) => o.stage))].sort((a, b) => a - b);
  let s = new Solid();
  for (const st of stages) {
    const adds = p.ops.filter((o) => o.stage === st && o.kind === 'add').map((o) => o.s);
    const subs = p.ops.filter((o) => o.stage === st && o.kind === 'sub').map((o) => o.s);
    if (adds.length) s = Solid.unionAll([s, ...adds]);
    if (subs.length) s = Solid.subtractAll(s, subs);
  }
  return s;
}

// ---------------- print orientation ----------------
export const ORIENTATIONS = {
  up: (q) => q,
  faceDown: (q) => [q[2], q[1], -q[0]], // front face (+x) onto the plate
  roofDown: (q) => [q[0], -q[1], -q[2]], // flip about x
  side: (q) => [q[0], -q[2], q[1]], // thin-in-y panel lies flat
  lidDown: (q) => [q[0], -q[1], -q[2]],
  plateFlat: (q) => [q[2], q[1], -q[0]],
  sideR: (q) => [q[0], q[2], -q[1]], // thin-in-y panel, +y face onto the plate
};
export function toPrintFrame(mesh, ori, shrinkPct = 0) {
  const f = ORIENTATIONS[ori] || ORIENTATIONS.up;
  let m = transformMesh(mesh, f);
  const p = meshProps(m), bb = p.bbox;
  const cx = (bb.mn[0] + bb.mx[0]) / 2, cy = (bb.mn[1] + bb.mx[1]) / 2, z0 = bb.mn[2];
  const k = 1 + (shrinkPct || 0) / 100;
  m = transformMesh(m, (q) => [(q[0] - cx) * k, (q[1] - cy) * k, q[2] - z0]);
  return m;
}
function fitsBed(sz, bed, margin = 4) {
  const [bx, by, bz] = bed;
  return sz[2] <= bz && ((sz[0] <= bx - margin && sz[1] <= by - margin) || (sz[1] <= bx - margin && sz[0] <= by - margin));
}
function printSize(mesh, ori) {
  const f = ORIENTATIONS[ori] || ORIENTATIONS.up;
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < mesh.pos.length; i += 3) { const q = f([mesh.pos[i], mesh.pos[i + 1], mesh.pos[i + 2]]); for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], q[k]); mx[k] = Math.max(mx[k], q[k]); } }
  return [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]];
}

// Split a part solid so every piece fits the bed. Deck: along X at cross-member centres.
function splitPart(p, solid, ctx, anchors) {
  const mesh0 = solid.toMesh();
  const sz = printSize(mesh0, p.ori);
  if (fitsBed(sz, ctx.bed) || p.split === 'none' || ctx.r.print.split === 'off') return { pieces: [{ solid, mesh: mesh0 }], cuts: [], oversize: !fitsBed(sz, ctx.bed) };
  const cuts = [];
  let pieces = [solid];
  if (p.split === 'x') {
    const bb = solid.bbox; const span = Math.max(ctx.bed[0], ctx.bed[1]) - 8;
    const cand = (p.name === 'deck' ? (anchors.deckSplit || anchors.xmems || []) : (p.splitAt || [])).slice().sort((a, b) => a - b);
    let start = bb.mn[0]; const end = bb.mx[0];
    const xs = [];
    while (end - start > span) {
      // balance the pieces: aim for equal lengths, cutting at a cross-member centre when one fits
      const rem = end - start, n = Math.ceil(rem / span), ideal = start + rem / n;
      const ok = cand.filter((x) => x > start + 10 && x - start <= span);
      const good = ok.filter((x) => end - x <= span * (n - 1));
      const pool = good.length ? good : ok;
      const cut = pool.length ? pool.reduce((a, b) => (Math.abs(b - ideal) < Math.abs(a - ideal) ? b : a)) : ideal;
      xs.push(cut); start = cut;
    }
    for (const x of xs) {
      const nxt = [];
      for (const pc of pieces) { const [a, b] = pc.splitByPlane('x', x); if (!a.empty) nxt.push(a); if (!b.empty) nxt.push(b); }
      pieces = nxt; cuts.push({ axis: 'x', at: x });
    }
  }
  // still too wide → split in half across y
  const still = pieces.some((pc) => !fitsBed(printSize(pc.toMesh(), p.ori), ctx.bed));
  if (still && (p.split === 'x' || p.split === 'y')) {
    const nxt = [];
    for (const pc of pieces) { const [a, b] = pc.splitByPlane('y', 0); if (!a.empty) nxt.push(a); if (!b.empty) nxt.push(b); }
    pieces = nxt; cuts.push({ axis: 'y', at: 0 });
  }
  return { pieces: pieces.map((s) => ({ solid: s, mesh: s.toMesh() })), cuts, oversize: false };
}

// joint pins: holes in the sills either side of an X cut (dowels supplied separately)
function jointHoles(ctx, cut) {
  const d = ctx.deck, f = ctx.frm, out = [];
  const zc = d.plateBot - f.sillH / 2, dia = 3 + 2 * ctx.fit + ctx.mat.holeComp;
  for (const s of [1, -1]) out.push(Solid.cylinder('x', [cut.at, s * ctx.rail.sillY, zc], dia / 2, 9.0, 18));
  return out;
}

// ---------------- interference sampling ----------------
function sampleClearance(meshes, ctx) {
  const poses = [...ctx.poses.rear, ...ctx.poses.front];
  const R = ctx.tire.R, W = ctx.tire.W, g = ctx.clr.gap;
  const pb = poses.map((p) => ({ p, x0: p.cx - R - W - g, x1: p.cx + R + W + g, y0: p.cy - R - W - g, y1: p.cy + R + W + g, z0: p.cz - R - W - g, z1: p.cz + R + W + g }));
  let minD = Infinity, minAt = null; const hits = [], near = [];
  const sd = (x, y, z) => { let m = Infinity; for (const b of pb) { if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1 || z < b.z0 || z > b.z1) continue; const v = tireSD(b.p, R, W, x, y, z); if (v < m) m = v; } return m; };
  const vcol = [];
  for (const { mesh } of meshes) {
    const { pos, idx } = mesh; const vd = new Float32Array(pos.length / 3).fill(Infinity);
    for (let i = 0; i < pos.length / 3; i++) vd[i] = sd(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const tx0 = Math.min(pos[a], pos[b], pos[c]), tx1 = Math.max(pos[a], pos[b], pos[c]);
      const ty0 = Math.min(pos[a + 1], pos[b + 1], pos[c + 1]), ty1 = Math.max(pos[a + 1], pos[b + 1], pos[c + 1]);
      const tz0 = Math.min(pos[a + 2], pos[b + 2], pos[c + 2]), tz1 = Math.max(pos[a + 2], pos[b + 2], pos[c + 2]);
      if (!pb.some((q) => tx1 >= q.x0 && tx0 <= q.x1 && ty1 >= q.y0 && ty0 <= q.y1 && tz1 >= q.z0 && tz0 <= q.z1)) continue;
      const L = Math.max(tx1 - tx0, ty1 - ty0, tz1 - tz0); const k = Math.min(60, Math.max(1, Math.ceil(L / 2.5)));
      for (let i = 0; i <= k; i++) for (let j = 0; j <= k - i; j++) {
        const u = i / k, v = j / k, w = 1 - u - v;
        const x = pos[a] * w + pos[b] * u + pos[c] * v, y = pos[a + 1] * w + pos[b + 1] * u + pos[c + 1] * v, z = pos[a + 2] * w + pos[b + 2] * u + pos[c + 2] * v;
        const dd = sd(x, y, z);
        if (dd < minD) { minD = dd; minAt = [x, y, z]; }
        if (dd < 0 && hits.length < 4000) hits.push(x, y, z);
        else if (dd < g * 0.5 && near.length < 4000) near.push(x, y, z);
      }
    }
    vcol.push(vd);
  }
  return { minD, minAt, hits, near, vdist: vcol };
}

// ---------------- main ----------------
export function buildModel(recipe, opt = {}) {
  const t0 = Date.now();
  const ctx = derive(recipe);
  const parts = new Map(), bom = [], dims = [], features = [], checks = [...ctx.warnings], anchors = {}, seams = [], noWeld = [];
  const api = {
    ctx, anchors, features,
    part: (name, init) => { if (!parts.has(name)) parts.set(name, makePart(name, init)); return parts.get(name); },
    bom: (b) => bom.push(b), dim: (d) => dims.push(d), feature: (f) => features.push(f), check: (c) => checks.push(c),
    // v0.4 welds: modules describe their joints; with welds off these are just a list (no geometry is touched)
    seam: (sm) => {
      if (!sm || !sm.path || !sm.path.length) return;
      if (sm.nAt && sm.nAt.length !== sm.path.length) throw new Error(`seam ${sm.id}: ${sm.nAt.length} normals for ${sm.path.length} points`);
      if (sm.nAt && sm.nAt.seg && !sm.nSeg) sm.nSeg = sm.nAt.seg;
      seams.push(sm);
    }, noWeld: (bb) => noWeld.push(bb),
  };
  api.part('deck', { group: 'deck', material: ctx.mat.name, ori: 'up', split: 'x', label: 'Deck' });
  const errors = [];
  for (const m of MODULES) {
    makePart.cur = m.id;
    try { if (m.enabled(ctx)) m.build(api); } catch (e) { errors.push(`${m.label}: ${e.message}`); checks.push({ id: 'module_' + m.id, step: 'print', level: 'bad', msg: `${m.label} failed to build: ${e.message}` }); }
  }
  const t1 = Date.now();
  // welds (v0.4): settings, no-weld zones, tire sweep distance
  const wcfg = weldConfig(ctx, { full: !!opt.fullWelds });
  const wstats = { reasons: {}, len: 0, runs: 0, spatter: 0, tris: 0, texDrop: { n: 0 }, sweepTrim: 0, thin: false };
  let wenv = null;
  if (wcfg.on) {
    const zones = [...noWeld];
    for (const f of features) if (f.kind === 'hole' || f.name === 'wheel notch') zones.push(f.bb);
    for (const k of ctx.keepouts) zones.push([k.c[0] - k.s[0] / 2, k.c[0] + k.s[0] / 2, k.c[1] - k.s[1] / 2, k.c[1] + k.s[1] / 2, k.c[2] - k.s[2] / 2, k.c[2] + k.s[2] / 2]);
    const poses = [...ctx.poses.rear, ...ctx.poses.front], R = ctx.tire.R, W = ctx.tire.W, g = ctx.clr.gap;
    const sweepSD = (x, y, z) => { let m = Infinity; for (const p of poses) { if (Math.abs(x - p.cx) > R + W + g || Math.abs(y - p.cy) > R + W + g || Math.abs(z - p.cz) > R + W + g) continue; const v = tireSD(p, R, W, x, y, z); if (v < m) m = v; } return m; };
    wenv = { zones, sweepSD, gap: g };
    for (const sm of seams) { const pt = parts.get(sm.part); sm.group = sm.group || (pt ? pt.group : 'deck'); }
  }
  // resolve each part, split for the bed, texture
  const out = [];
  const useCache = opt.cache !== false;
  for (const p of parts.values()) {
    const key = useCache ? hashOps(p, JSON.stringify([p.name, p.ori, p.split, p.splitAt || null, ctx.bed, ctx.r.print.split, p.name === 'deck' ? anchors.deckSplit || anchors.xmems || null : null])) : null;
    let hit = key ? PART_CACHE.get(key) : null, solid, sp;
    if (hit) { cacheStats.hits++; PART_CACHE.delete(key); PART_CACHE.set(key, hit); solid = hit.solid; sp = hit.sp; }
    else {
      solid = resolvePart(p);
      if (solid.empty) continue;
      sp = splitPart(p, solid, ctx, anchors);
      if (key) { cacheStats.misses++; for (const pc of sp.pieces) own(pc.mesh); PART_CACHE.set(key, { solid, sp }); if (PART_CACHE.size > CACHE_MAX) PART_CACHE.delete(PART_CACHE.keys().next().value); }
    }
    if (solid.empty) continue;
    let pieces = sp.pieces;
    if (sp.cuts.some((c) => c.axis === 'x') && p.name === 'deck' && ctx.r.print.joint === 'pins') {
      const holes = sp.cuts.filter((c) => c.axis === 'x').flatMap((c) => jointHoles(ctx, c));
      for (const hs of holes) if (hs.cyl) p.holes.push({ ...hs.cyl, d: 2 * hs.cyl.r, stage: 5, info: { name: 'split joint dowel hole', type: 'dowel', fastener: 'Ø3×8 dowel pin, glue' }, mod: 'split' });
      pieces = pieces.map((pc) => { const s2 = Solid.subtractAll(pc.solid, holes); return { solid: s2, mesh: s2.toMesh() }; });
      bom.push({ kind: 'part', qty: holes.length, size: 'Ø3×8 dowel pin', what: 'deck split joints (3 mm steel dowel or cut 3 mm rod), glue' });
    }
    if (sp.cuts.length) checks.push({ id: 'split_' + p.name, step: 'print', level: 'info', msg: `${p.label} split into ${pieces.length} pieces to fit the ${ctx.bed.join('×')} bed${sp.cuts.some((c) => c.axis === 'y') ? ' (centre seam is a glued butt joint)' : ''}.${p.name === 'deck' && ctx.edge.lip ? ' Glue the side rail across the joint.' : ''}` });
    if (sp.oversize) checks.push({ id: 'bedFit_' + p.name, step: 'print', level: 'bad', msg: `${p.label} doesn't fit the ${ctx.bed.join('×')} bed and can't be split. Pick a bigger printer or shrink it.` });
    const pSeams = wcfg.on ? seams.filter((sm) => sm.part === p.name) : [];
    pieces.forEach((pc, i) => {
      const plain = pc.mesh;
      let mesh = plain;
      // weld plan for this piece (before the texture, which keeps its cells off the beads)
      let plan = null, pcEnv = null;
      if (pSeams.length) {
        const ori = ORIENTATIONS[p.ori] || ORIENTATIONS.up;
        let minZ = Infinity, mn = [Infinity, Infinity], mx = [-Infinity, -Infinity];
        for (let k = 0; k < plain.pos.length; k += 3) { const q = [plain.pos[k], plain.pos[k + 1], plain.pos[k + 2]]; minZ = Math.min(minZ, ori(q)[2]); mn[0] = Math.min(mn[0], q[0]); mx[0] = Math.max(mx[0], q[0]); mn[1] = Math.min(mn[1], q[1]); mx[1] = Math.max(mx[1], q[1]); }
        const cuts = sp.cuts.filter((c) => { const k = c.axis === 'x' ? 0 : 1; return c.at > mn[k] - 0.5 && c.at < mx[k] + 0.5; });
        const lo = pieces.length > 1 ? { x: [mn[0] - 0.05, mx[0] + 0.05], y: [mn[1] - 0.05, mx[1] + 0.05] } : null;
        pcEnv = { ...wenv, ori, piece: { lo, cuts } };
        plan = planPiece(wcfg, pSeams, { ori, minZ, lo, cuts }, pcEnv, wstats);
      }
      if (opt.texture !== false && p.textures.length) {
        // reuse the textured mesh when this piece and its zones are unchanged and no weld beads steer the cells
        const tk = useCache && !plan ? JSON.stringify(p.textures) : null, tm = tk ? TEX_CACHE.get(plain) : null, th = tm ? tm.get(tk) : null;
        if (th) { cacheStats.texHits++; mesh = th.mesh; for (const z of th.smooth) checks.push({ id: 'tex_' + p.name, step: 'deck', level: 'info', msg: `Diamond plate left smooth on one ${p.label.toLowerCase()} face at z ${z.toFixed(1)} (its outline was too awkward to tile).` }); }
        else {
          const smooth = [];
          for (const t of p.textures) { const rep = []; mesh = diamondPlate(mesh, t.z, { ...t, report: rep, keepOff: plan ? keepOffLines(plan, t.z) : null, keepOffReport: wstats.texDrop }); if (rep.length) { smooth.push(t.z); checks.push({ id: 'tex_' + p.name, step: 'deck', level: 'info', msg: `Diamond plate left smooth on one ${p.label.toLowerCase()} face at z ${t.z.toFixed(1)} (its outline was too awkward to tile).` }); } }
          if (tk && CACHE_OWNED.has(plain.pos.buffer)) { own(mesh); let m2 = TEX_CACHE.get(plain); if (!m2) TEX_CACHE.set(plain, (m2 = new Map())); m2.set(tk, { mesh, smooth }); }
        }
      }
      const name = pieces.length > 1 ? `${p.name}_${i + 1}of${pieces.length}` : p.name;
      const o = { name, part: p.name, label: pieces.length > 1 ? `${p.label} ${i + 1}/${pieces.length}` : p.label, group: p.group, material: p.material, ori: p.ori, mesh, plain, cuts: sp.cuts, overCab: !!p.overCab };
      if (plan && plan.length) {
        const wb = buildPiece(wcfg, plan, pcEnv, wstats);
        if (wb) {
          o.weld = wb.mesh; o.weldTris = wb.tris; o.weldShells = wb.shells; wstats.tris += wb.tris;
          o.meshNoWeld = mesh; o.weldV0 = mesh.pos.length / 3;
          o.mesh = concatMesh(mesh, wb.mesh);
        }
        o.seams = plan.map((e) => e.seam.id);
      }
      out.push(o);
    });
  }
  const t2 = Date.now();
  // metrics
  const R = ctx.tire.R;
  let dep = 90, depAt = null, depPart = '';           // rigid parts only
  let depF = 90, depFAt = null, depFPart = '';         // including TPU mud flaps (they fold)
  let mass = 0, cg = [0, 0, 0];
  // v0.6 breakover: lowest rigid point per 0.5 mm of x between the axles (the angle only grows with height)
  const boBin = new Map(), boKey = (x) => Math.round(x * 2);
  const boAdd = (x, y, z, part) => { const k = boKey(x), q = boBin.get(k); if (!q || z < q[2]) boBin.set(k, [x, y, z, part]); };
  for (const o of out) {
    const pr = meshProps(o.plain);
    o.props = pr;
    const wt = checkWatertight(o.mesh.idx, o.mesh.pos.length / 3);
    o.watertight = wt.open === 0;
    if (!o.watertight) checks.push({ id: 'wt_' + o.name, step: 'print', level: 'bad', msg: `${o.label} is not watertight (${wt.open} open edges).` });
    const md = (PRESETS.materials[o.material] || PRESETS.materials.PLA).density;
    // shell (3 perimeters) + infill estimate
    const shellT = 3 * ctx.lineW, shellV = Math.min(pr.volume, pr.area * shellT);
    o.grams = ((shellV + Math.max(0, pr.volume - shellV) * ((+ctx.r.print.infill || 15) / 100)) / 1000) * md;
    if (o.weld) { const wp = meshProps(o.weld); o.weldGrams = (wp.volume / 1000) * md; o.grams += o.weldGrams; } // beads are all perimeter: solid
    mass += o.grams; for (let k = 0; k < 3; k++) cg[k] += pr.centroid[k] * o.grams;
    for (const pos of o.weld ? [o.plain.pos, o.weld.pos] : [o.plain.pos]) for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i], z = pos[i + 2];
      if (x >= -ctx.wb) { if (x < 0 && o.group !== 'tpu') boAdd(x, pos[i + 1], z, o.label); continue; }
      const a = -ctx.wb - x; const al = departureAngle(a, z, R);
      if (o.group !== 'tpu' && al < dep) { dep = al; depAt = [x, pos[i + 1], z]; depPart = o.label; }
      if (al < depF) { depF = al; depFAt = [x, pos[i + 1], z]; depFPart = o.label; }
    }
    o.printSize = printSize(o.weld ? o.mesh : o.plain, o.ori);
    o.fits = fitsBed(o.printSize, ctx.bed);
    if (!o.fits && !checks.some((c) => c.id === 'bedFit_' + o.part)) checks.push({ id: 'bedFit_' + o.name, step: 'print', level: 'bad', msg: `${o.label} (${o.printSize.map((v) => v.toFixed(0)).join('×')}) doesn't fit the bed.` });
  }
  if (mass > 0) cg = cg.map((v) => v / mass);
  const holes = collectHoles(parts, out);
  // sliders count for breakover too (the bottom of their envelope)
  if (ctx.slider) for (let x = ctx.slider.x0; x <= ctx.slider.x1 + 1e-9; x += 0.5) if (x > -ctx.wb && x < 0) boAdd(x, ctx.slider.yOut, ctx.slider.z0, 'slider');
  let bo = 180, boAt = null, boPart = '', boA = null;
  for (const [x, y, z, part] of boBin.values()) { const b = breakoverAngle(x, z, ctx.wb, R); if (b.total < bo) { bo = b.total; boAt = [x, y, z]; boPart = part; boA = b; } }
  const breakover = { angle: bo, at: boAt, part: boPart, rear: boA ? boA.rear : null, front: boA ? boA.front : null, withSliders: !!ctx.slider };
  const clr = opt.clearance === false ? null : sampleClearance(out.map((o) => ({ mesh: o.plain })), ctx);
  if (clr) {
    out.forEach((o, i) => { o.vdist = clr.vdist[i]; });
    if (clr.minD < 0) checks.push({ id: 'tireHit', step: 'clearance', level: 'bad', msg: `Tire sweep hits the bed (${(-clr.minD).toFixed(1)} mm deep at x ${clr.minAt[0].toFixed(0)}, y ${clr.minAt[1].toFixed(0)}, z ${clr.minAt[2].toFixed(0)}). Use tubs/notch, raise the deck or reduce the articulation allowance.` });
    else if (clr.minD < ctx.clr.gap * 0.5) checks.push({ id: 'tireNear', step: 'clearance', level: 'warn', msg: `Tire passes within ${clr.minD.toFixed(1)} mm of the bed (target ${ctx.clr.gap} mm).` });
    else checks.push({ id: 'tireOk', step: 'clearance', level: 'ok', msg: `Tire sweep clears everything by ${Number.isFinite(clr.minD) ? clr.minD.toFixed(1) : '> 50'} mm (bump ${ctx.tire.bump}, articulation ${ctx.tire.articUse}°).` });
  }
  // keep-outs (flag mode, or anything not cut)
  for (const k of ctx.keepouts) {
    const box = Solid.boxC(k.c[0], k.c[1], k.c[2], k.s[0], k.s[1], k.s[2]);
    for (const o of out) {
      if (o.part === 'deck' && ctx.koMode === 'cut') continue;
      const bb = o.props.bbox; const kb = box.bbox;
      if (bb.mx[0] < kb.mn[0] || bb.mn[0] > kb.mx[0] || bb.mx[1] < kb.mn[1] || bb.mn[1] > kb.mx[1] || bb.mx[2] < kb.mn[2] || bb.mn[2] > kb.mx[2]) continue;
      // precise: any vertex inside, or CSG intersection
      const inter = Solid.box(kb.mn[0], kb.mx[0], kb.mn[1], kb.mx[1], kb.mn[2], kb.mx[2]);
      const pieceSolid = new Solid(); // cheap test on vertices first
      let hit = false; const pos = o.plain.pos;
      for (let i = 0; i < pos.length && !hit; i += 3) if (pos[i] > kb.mn[0] && pos[i] < kb.mx[0] && pos[i + 1] > kb.mn[1] && pos[i + 1] < kb.mx[1] && pos[i + 2] > kb.mn[2] && pos[i + 2] < kb.mx[2]) hit = true;
      void inter; void pieceSolid;
      if (hit) checks.push({ id: 'keepout', step: 'mounts', level: 'bad', msg: `${o.label} runs into keep-out "${k.name}". ${o.part === 'deck' ? 'Set keep-outs to "cut through".' : 'Move it.'}` });
    }
  }
  // v0.6.3 shocks: every part against the shock bodies, towers and top hardware (vertices plus points across the faces)
  if (ctx.shk && ctx.shk.on) {
    const g = ctx.shk, reach = 30; let minD = Infinity, minAt = null, minPart = '', minDeck = false;
    // v0.6.8 openings off: the deck (and its under-frame) and everything else are tracked apart, so a deck warning
    // never hides another part that runs into the shocks
    let dkD = Infinity, dkAt = null, dkPart = '', otD = Infinity, otAt = null, otPart = '';
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const c of g.caps) for (const q of [c.a, c.b]) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k] - c.r - reach); hi[k] = Math.max(hi[k], q[k] + c.r + reach); }
    for (const c of g.boxes) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], c.bb[2 * k] - reach); hi[k] = Math.max(hi[k], c.bb[2 * k + 1] + reach); }
    const inBox = (p) => p[0] > lo[0] && p[0] < hi[0] && p[1] > lo[1] && p[1] < hi[1] && p[2] > lo[2] && p[2] < hi[2];
    for (const o of out) {
      const bb = o.props.bbox; if (bb.mx[0] < lo[0] || bb.mn[0] > hi[0] || bb.mx[1] < lo[1] || bb.mn[1] > hi[1] || bb.mx[2] < lo[2] || bb.mn[2] > hi[2]) continue;
      const P = o.plain.pos, I = o.plain.idx, V = (i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
      const isDk = o.part === 'deck';
      const test = (p) => { const v = shockSD(g, p[0], p[1], p[2]); if (v < minD) { minD = v; minAt = p; minPart = o.label; minDeck = isDk; } if (g.solid) { if (isDk && v < dkD) { dkD = v; dkAt = p; dkPart = o.label; } else if (!isDk && v < otD) { otD = v; otAt = p; otPart = o.label; } } };
      // the skip compares with the best of its own track (with openings on that is the overall best, as before)
      // v0.6.5: a triangle is skipped when no point of it can beat the best so far (shockSD is a distance, and every
      // point lies within the circumradius of the centroid). Same order, same result, 2–3× fewer samples.
      for (let f = 0; f < I.length; f += 3) {
        const a = V(I[f]), b = V(I[f + 1]), c = V(I[f + 2]), m = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
        if (!inBox(a) && !inBox(b) && !inBox(c) && !inBox(m)) continue;
        const rho = Math.max(Math.hypot(a[0] - m[0], a[1] - m[1], a[2] - m[2]), Math.hypot(b[0] - m[0], b[1] - m[1], b[2] - m[2]), Math.hypot(c[0] - m[0], c[1] - m[1], c[2] - m[2]));
        if (shockSD(g, m[0], m[1], m[2]) - rho >= (g.solid ? (isDk ? dkD : otD) : minD)) continue;
        const e = Math.max(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2])), n = Math.min(40, Math.max(1, Math.ceil(e / 1.5)));
        for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v; test([a[0] * w + b[0] * u + c[0] * v, a[1] * w + b[1] * u + c[1] * v, a[2] * w + b[2] * u + c[2] * v]); }
      }
    }
    // v0.6.8 openings off: the shock + its gap (the keep-out) against the deck and under-frame. A warning only: it never
    // blocks export, and nothing is raised or added under the deck to make it fit
    let solidWarn = false;
    if (g.solid && dkAt) {
      const over = g.gap - dkD;
      if (over > 0.05) {
        solidWarn = true;
        // which pose (droop / ride / bump) or which tower part is nearest that point; the shock top is the same in every pose
        const pd = { '-1': Infinity, 0: Infinity, 1: Infinity }; let bx = Infinity, bxWhat = '';
        for (const c of g.caps) { const ab = [c.b[0] - c.a[0], c.b[1] - c.a[1], c.b[2] - c.a[2]], L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1, u = Math.max(0, Math.min(1, ((dkAt[0] - c.a[0]) * ab[0] + (dkAt[1] - c.a[1]) * ab[1] + (dkAt[2] - c.a[2]) * ab[2]) / L2)), v = Math.hypot(dkAt[0] - c.a[0] - ab[0] * u, dkAt[1] - c.a[1] - ab[1] * u, dkAt[2] - c.a[2] - ab[2] * u) - c.r, k = Math.sign(c.pose); pd[k] = Math.min(pd[k], v); }
        for (const c of g.boxes) { const [x0, x1, y0, y1, z0, z1] = c.bb, dx = Math.max(x0 - dkAt[0], 0, dkAt[0] - x1), dy = Math.max(y0 - dkAt[1], 0, dkAt[1] - y1), dz = Math.max(z0 - dkAt[2], 0, dkAt[2] - z1), v = dx || dy || dz ? Math.hypot(dx, dy, dz) : -Math.min(dkAt[0] - x0, x1 - dkAt[0], dkAt[1] - y0, y1 - dkAt[1], dkAt[2] - z0, z1 - dkAt[2]); if (v < bx) { bx = v; bxWhat = c.what; } }
        const pBest = Math.min(pd[-1], pd[0], pd[1]), near = [1, 0, -1].filter((k) => pd[k] <= pBest + 0.05);
        const when = bx < pBest - 0.05 ? `at the ${bxWhat}` : near.length === 3 ? 'at the shock top (every pose)' : near[0] > 0 ? 'at bump' : near[0] < 0 ? 'at droop' : 'at ride';
        const at = `x ${(dkAt[0] + ctx.wb).toFixed(0)} from the rear axle, y ${dkAt[1].toFixed(0)}, z ${dkAt[2].toFixed(0)}`;
        checks.push({ id: 'shkSolidHit', step: 'clearance', level: 'warn', over, msg: `Shock hits the deck ${when} by ${over.toFixed(1)} mm (shock + ${g.gap} mm gap${dkD < -0.05 ? `, ${(-dkD).toFixed(1)} mm into the ${dkPart.toLowerCase()} itself` : ''}, at ${at}). Raise the deck, move the top eye, or turn openings back on.` });
      }
    }
    // with the deck warned about, the usual check below looks at the other parts only
    if (solidWarn) { minD = otD; minAt = otAt; minPart = otPart; minDeck = false; }
    if (minAt) {
      const at = `x ${(minAt[0] + ctx.wb).toFixed(0)} from the rear axle, y ${minAt[1].toFixed(0)}, z ${minAt[2].toFixed(0)}`;
      const ft = minDeck && features.find((f) => minAt[0] >= f.bb[0] - 0.5 && minAt[0] <= f.bb[1] + 0.5 && minAt[1] >= f.bb[2] - 0.5 && minAt[1] <= f.bb[3] + 0.5 && minAt[2] >= f.bb[4] - 0.5 && minAt[2] <= f.bb[5] + 0.5 && f.kind !== 'hole' && f.kind !== 'cut');
      if (ft && !minPart.toLowerCase().includes(ft.name)) minPart += ` (${ft.name})`;
      if (minD < -0.05) checks.push({ id: 'shkHit', step: 'clearance', level: 'bad', msg: `${minPart} runs into a rear shock or its tower (${(-minD).toFixed(1)} mm deep at ${at}). Turn on the shock cut-out, move the part, or check the shock numbers.` });
      else if (minD < g.gap * 0.5) checks.push({ id: 'shkNear', step: 'clearance', level: 'warn', msg: `${minPart} passes within ${minD.toFixed(1)} mm of a rear shock (target ${g.gap} mm) at ${at}.` });
      else checks.push({ id: 'shkOk', step: 'clearance', level: 'ok', msg: `Rear shocks clear the bed by ${minD.toFixed(1)} mm (droop to bump${ctx.adj && ctx.adj.on ? ', every bed position' : ''}).` });
    }
  }
  // cab gap
  let maxX = -Infinity; for (const o of out) if (o.group !== 'tpu' && !o.overCab) maxX = Math.max(maxX, o.props.bbox.mx[0]); // cab shield / over-cab ladder rack are meant to reach over
  const gap = ctx.cab.backX - maxX;
  if (gap < 0) checks.push({ id: 'cabGap', step: 'cab', level: 'bad', msg: `Bed overlaps the cab back by ${(-gap).toFixed(1)} mm.` });
  else if (gap < 3) checks.push({ id: 'cabGap', step: 'cab', level: 'warn', msg: `Only ${gap.toFixed(1)} mm between the cab and the bed; body flex may make them touch.` });
  else checks.push({ id: 'cabGap', step: 'cab', level: 'ok', msg: `Cab gap ${gap.toFixed(1)} mm.` });
  // walls vs nozzle
  const lw3 = 3 * ctx.lineW;
  const thin = [['plate', ctx.deck.plateT], ['perimeter', ctx.frm.perimT], ['tub wall', ctx.clr.wall], ['saddle wall', ctx.mnt.wall], ['sill', ctx.frm.sillW], ['cross-member', ctx.frm.xmemW]].filter(([, v]) => v < lw3 - 1e-6);
  if (thin.length) checks.push({ id: 'wall', step: 'print', level: 'warn', msg: `Thinner than 3 lines (${lw3.toFixed(1)} mm): ${thin.map(([n, v]) => `${n} ${v}`).join(', ')}.` });
  // screws
  for (const b of bom) if (b.kind === 'screw' && !b.len) checks.push({ id: 'screw', step: 'mounts', level: 'warn', msg: `No stock screw for ${b.what} (needs ${b.need.toFixed(1)} mm).` });
  // departure
  checks.push({ id: 'departure', step: 'clearance', level: 'ok', msg: dep >= 89.99 ? 'Departure angle 90° (tire-limited: nothing hangs behind the tire profile).' : `Departure angle ${dep.toFixed(1)}° (limited by ${depPart}).` });
  if (depF < dep - 0.05) checks.push({ id: 'departureFlaps', step: 'clearance', level: 'info', msg: `With the TPU mud flaps it is ${depF.toFixed(1)}° (limited by ${depFPart}); they fold on contact. Raise their ground clearance for more.` });
  // breakover (v0.6)
  const boLbl = breakover.withSliders ? 'flatbed parts + sliders' : 'flatbed parts only';
  if (breakover.at) checks.push({ id: 'breakover', step: 'clearance', level: 'info', msg: `Breakover ${breakover.angle.toFixed(1)}° (${boLbl}; limited by ${breakover.part} at ${r1(breakover.at[0] + ctx.wb)} mm forward of the rear axle, ${r1(breakover.at[2])} mm up).` });
  // slider envelope (v0.6): nothing rigid may hang into the slider's space
  if (ctx.slider) for (const o of out) {
    if (o.group === 'tpu') continue;
    const bb = o.props.bbox; let hit = null;
    for (const { bb: k } of ctx.slider.boxes) {
      if (bb.mx[0] < k[0] || bb.mn[0] > k[1] || bb.mx[1] < k[2] || bb.mn[1] > k[3] || bb.mx[2] < k[4] || bb.mn[2] > k[5]) continue;
      const pos = o.plain.pos;
      for (let i = 0; i < pos.length && !hit; i += 3) if (pos[i] > k[0] && pos[i] < k[1] && pos[i + 1] > k[2] && pos[i + 1] < k[3] && pos[i + 2] > k[4] + 1e-6 && pos[i + 2] < k[5] - 1e-6) hit = [pos[i], pos[i + 1], pos[i + 2]];
      if (hit) break;
    }
    if (!hit) continue;
    const c = { id: 'sliderClash', step: 'mounts', level: 'bad', msg: `${o.label} hangs into the rock slider (at ${r1(hit[0] + ctx.wb)} mm forward of the rear axle, z ${r1(hit[2])}; the slider body runs z ${r1(ctx.slider.z0)}–${r1(ctx.slider.zBody)}).` };
    if (o.part.startsWith('svc')) c.fix = { label: 'Raise the compartment bottoms', set: { 'svc.frontBottomZ': Math.round((ctx.slider.zBody + 2) * 10) / 10 } };
    else { const bi = (ctx.r.boxes || []).findIndex((b, i) => o.part.startsWith(`box${i + 1}`) && b.x != null); if (bi >= 0) c.fix = { label: 'Let the app place this box', set: { [`boxes.${bi}.x`]: null } }; }
    if (!c.fix) c.msg += ' Shorten or raise the part, or move the slider (Slider centre).';
    checks.push(c);
  }
  // open-frame printer with a warping material (v0.6), over the parts actually built
  const warp = [...new Set(out.filter((o) => o.group !== 'tpu').map((o) => o.material))].filter((m) => ['ASA', 'ABS', 'PC'].includes(m));
  if (warp.length && ctx.enclosed === false) checks.push({ id: 'openFrameMaterial', step: 'print', level: 'warn', msg: `${warp.join(' / ')} warps and lifts on an open-frame printer (${ctx.printerLabel}). Print ${warp.length > 1 ? 'those parts' : 'it'} on an enclosed printer, or in PLA / PETG.` });
  else if (warp.length && ctx.enclosed == null) checks.push({ id: 'openFrameMaterial', step: 'print', level: 'info', msg: `${warp.join(' / ')} needs an enclosed printer; this printer's enclosure isn't known.` });
  // weld checks (v0.4)
  let weldInfo = null;
  if (wcfg.on) {
    const R2 = wstats.reasons, nB = out.reduce((a, o) => a + (o.weldShells || 0), 0);
    const why = [['down', 'face down in print'], ['plate', 'on the print plate'], ['mating', 'on a mating face or hole'], ['removed', 'removed by hand']].filter(([k]) => R2[k]).map(([k, t]) => `${R2[k]} ${t}`);
    weldInfo = { seams: seams.length, beads: nB, len: wstats.len, tris: wstats.tris, spatter: wstats.spatter, grams: out.reduce((a, o) => a + (o.weldGrams || 0), 0) };
    checks.push({ id: 'weldOk', step: 'print', level: 'ok', msg: `Welds: ${nB} bead shells, ${(wstats.len / 1000).toFixed(2)} m of bead, about ${weldInfo.grams.toFixed(1)} g${wcfg.full ? '' : ' (smooth preview; ripples are built on export)'}.` });
    if (why.length) checks.push({ id: 'weldSkipped', step: 'print', level: 'info', msg: `Welds skipped: ${why.join(', ')}.` });
    if (wstats.sweepTrim) checks.push({ id: 'weldSweep', step: 'clearance', level: 'info', msg: 'Weld beads were trimmed where they came within half the tire gap of the sweep.' });
    if (wstats.texDrop.n) checks.push({ id: 'weldTexture', step: 'deck', level: 'info', msg: `Diamond plate: ${wstats.texDrop.n} cells dropped along weld beads.` });
    if (wstats.thin) checks.push({ id: 'weldThin', step: 'print', level: 'info', msg: `Some beads were sized up to the print minimum (${wcfg.minW.toFixed(1)} mm, 3 lines).` });
    const totT = out.reduce((a, o) => a + o.mesh.idx.length / 3, 0);
    if (totT > 400000) checks.push({ id: 'weldTris', step: 'print', level: 'info', msg: `Export is ${(totT / 1000).toFixed(0)}k triangles with welds; stitch the long seams or switch some classes off if your slicer struggles.` });
  }
  // wheel position (v0.4): bed ahead of / behind the rear tire, the wheel opening and the rearmost rigid point
  const wpos = wheelPos(ctx, features, out);
  for (const dm of wheelDims(ctx, wpos)) dims.push(dm);
  // competition checks (v0.6)
  const cp = ctx.r.comp;
  if (cp && cp.on) {
    const cls = (cp.cls || 'class2').replace('class', 'Class '), od = +ctx.r.veh.tireDia, mx = +cp.maxTireOD;
    if (Number.isFinite(mx) && mx > 0) {
      if (od > mx + 0.1) checks.push({ id: 'compTire', step: 'vehicle', level: 'bad', msg: `${cls}: tire ${r1(od)} mm is over the ${r1(mx)} mm limit (${(mx / 25.4).toFixed(2)} in).` });
      else if (od > mx + 1e-9) checks.push({ id: 'compTire', step: 'vehicle', level: 'info', msg: `${cls}: tire ${od} mm is ${(od - mx).toFixed(2)} mm over the ${mx} mm limit, inside the 0.1 mm measuring tolerance. Check the size printed on the sidewall.` });
      else checks.push({ id: 'compTire', step: 'vehicle', level: 'ok', msg: `${cls}: tire ${r1(od)} mm is within the ${r1(mx)} mm limit.` });
    }
    if (cp.noRearSteer !== false && ctx.r.veh.rearSteer) checks.push({ id: 'compRearSteer', step: 'vehicle', level: 'bad', msg: `${cls}: rear steer isn't allowed.`, fix: { label: 'Turn rear steer off', set: { 'veh.rearSteer': false } } });
    if (cp.tireInsideBed && wpos.tireToRear != null && wpos.tireToRear < 0) checks.push({ id: 'compBedRear', step: 'clearance', level: 'warn', msg: `${cls}: the rear tire sticks out ${r1(-wpos.tireToRear)} mm past the back of the bed (${wpos.rearMostPart}). Lengthen the deck or the rear overhang by at least that much, or add a bumper past the tire.` });
    if (cp.minBreakover != null && Number.isFinite(+cp.minBreakover) && breakover.at && breakover.angle < +cp.minBreakover) checks.push({ id: 'compBreakover', step: 'clearance', level: 'warn', msg: `Breakover ${breakover.angle.toFixed(1)}° is under your ${(+cp.minBreakover).toFixed(1)}° target (limited by ${breakover.part}).` });
  }
  if (errors.length === 0 && !checks.some((c) => c.level === 'bad')) checks.push({ id: 'export', step: 'print', level: 'ok', msg: `${out.length} part${out.length === 1 ? '' : 's'}, all watertight.` });
  // de-duplicate checks raised once per side
  const seenC = new Set(); const checksU = checks.filter((c) => { const k = c.id + '|' + c.msg.replace(/\b[LR]\b/g, ''); if (seenC.has(k)) return false; seenC.add(k); return true; });
  checks.length = 0; checks.push(...checksU);
  const t3 = Date.now();
  return { ctx, parts: out, bom, dims, features, checks, anchors, holes, seams: wcfg.on ? seams.map((q) => ({ id: q.id, part: q.part, kind: q.kind, cls: q.cls, path: q.path, closed: !!q.closed, group: q.group })) : [], metrics: { frameClear: ctx.frmClear && ctx.frmClear.zone ? { x0: ctx.frmClear.zone.x0, x1: ctx.frmClear.zone.x1, boxes: ctx.frmClear.zone.boxes.map((b) => [b[0], Math.min(b[1], ctx.deck.xF), Math.max(b[2], -ctx.deck.fHalf), Math.min(b[3], ctx.deck.fHalf)]), z0: ctx.rail.top - ctx.rail.h, z1: ctx.deck.under, band: ctx.frmClear.zone.band } : null, wheelPos: wpos, breakover, welds: weldInfo, cabGap: gap, departure: dep, depAt, depPart, departureFlaps: depF, depFAt, depFPart, mass, cg, minClear: clr ? clr.minD : null, clr, timing: { modules: t1 - t0, solids: t2 - t1, checks: t3 - t2, total: t3 - t0 } } };
}

// v0.6.4: every hole cylinder a module cut (Ø ≤ 16), in world mm, matched to the built piece it lands in, duplicates
// merged. Feeds the measurement PDF's hole table and drill template; nothing here touches geometry.
function collectHoles(parts, out) {
  const res = [], seen = new Set(), k2 = (v) => Math.round(v * 100) / 100;
  for (const p of parts.values()) {
    if (!p.holes.length) continue;
    const pcs = out.filter((o) => o.part === p.name);
    for (const h of p.holes) {
      const key = [p.name, h.axis, k2(h.c[0]), k2(h.c[1]), k2(h.c[2]), k2(h.d), k2(h.h)].join('|');
      if (seen.has(key)) continue; seen.add(key);
      const ax = h.axis === 'x' ? 0 : h.axis === 'y' ? 1 : 2, e = 0.5;
      const pc = pcs.find((o) => { const b = o.props.bbox; for (let k = 0; k < 3; k++) { const lo = k === ax ? h.c[k] - h.h / 2 : h.c[k]; const hi = k === ax ? h.c[k] + h.h / 2 : h.c[k]; if (hi < b.mn[k] - e || lo > b.mx[k] + e) return false; } return true; });
      if (!pc) continue; // cut where this part has no material
      res.push({ part: p.name, piece: pc.name, label: pc.label, axis: h.axis, c: h.c.map((v) => Math.round(v * 1000) / 1000), d: Math.round(h.d * 1000) / 1000, h: Math.round(h.h * 1000) / 1000, stage: h.stage, mod: h.mod || null, ...(h.info ? { name: h.info.name, type: h.info.type, fastener: h.info.fastener || null } : {}) });
    }
  }
  return res;
}

function wheelPos(ctx, features, out) {
  const left = (f) => f.bb[3] > 0.01;
  const arch = features.find((f) => f.name === 'wheel arch' && left(f));
  const tub = features.find((f) => f.name === 'wheel tub' && f.round && left(f));
  const notch = features.find((f) => f.name === 'wheel notch' && left(f));
  const fender = features.find((f) => f.name === 'fender' && left(f));
  const op = arch || tub || notch || fender;
  const opening = op ? [op.bb[0], op.bb[1]] : null;
  let rm = { x: Infinity, part: null };
  for (const o of out) if (o.group !== 'tpu') { const x = o.props.bbox.mn[0]; if (x < rm.x - 1e-6) rm = { x, part: o.label }; }
  // name the feature at the rearmost point when it is a known one (receiver, bumper, skirt)
  const f = features.filter((q) => Math.abs(q.bb[0] - rm.x) < 0.6 && q.kind !== 'cut' && q.kind !== 'hole').sort((a, b) => (a.bb[1] - a.bb[0]) - (b.bb[1] - b.bb[0]))[0];
  if (f) rm.part = f.name;
  return wheelPosition(ctx, opening, rm.part ? rm : null);
}
function wheelDims(ctx, w) {
  const z = 2, y = ctx.tire.trackHalf + ctx.tire.W / 2 + 10, zd = ctx.deck.topZ + 2, yd = ctx.deck.fHalf + 24;
  const out = [{ id: 'bedToTire', label: `bed → tire ${r1(w.bedToTire)}`, a: [w.bedFront, y, z], b: [w.tireF, y, z], cls: 'sig' }];
  out.push({ id: 'tireToDeck', label: w.tireToDeck >= 0 ? `tire → deck end ${r1(w.tireToDeck)}` : `deck ends ${r1(-w.tireToDeck)} ahead of the tire back`, a: [w.tireR, y, z], b: [w.deckEnd, y, z], cls: 'sig' });
  if (w.rearMost != null && w.rearMost < w.deckEnd - 0.5) out.push({ id: 'tireToRear', label: w.tireToRear >= 0 ? `tire → ${w.rearMostPart} ${r1(w.tireToRear)}` : `${w.rearMostPart} ends ${r1(-w.tireToRear)} ahead of the tire back`, a: [w.tireR, y + 10, z], b: [w.rearMost, y + 10, z], cls: 'sig' });
  if (w.openF != null) {
    out.push({ id: 'bedToOpening', label: `bed → opening ${r1(w.bedToOpening)}`, a: [w.bedFront, yd, zd], b: [w.openF, yd, zd], cls: 'amb' });
    if (w.openingToDeck > 0.5) out.push({ id: 'openingToDeck', label: `opening → end ${r1(w.openingToDeck)}`, a: [w.openR, yd, zd], b: [w.deckEnd, yd, zd], cls: 'amb' });
  }
  return out;
}

// ---------------- weld test coupon (v0.4 §8) ----------------
// 60 × 34 × 3 plate: upright wall (fillet both sides), flat seam, outside-corner block, Ø6 tube stubs, plug welds;
// every bead in three strips at skill 1.0 / 0.5 / 0.1 with the current process, pattern and size. Always full detail.
export function buildCoupon(recipe) {
  const ctx = derive(recipe);
  const r = ctx.r; r.weld = { ...r.weld, on: true, preview: 'full', classes: { edge: true, box: true, rack: true, rear: true, frame: true, hidden: true }, plug: true, off: [] };
  const cfg = weldConfig(ctx, { full: true });
  const plate = Solid.box(0, 60, 0, 34, 0, 3), wall = Solid.box(3, 57, 6, 8, 2.95, 13), block = Solid.box(3, 57, 17, 23, 2.95, 7);
  const tubes = [10, 30, 50].map((x) => Solid.cylinder('z', [x, 29, 6 - 0.025], 3, 6.05, 32));
  const mesh0 = Solid.unionAll([plate, wall, block, ...tubes]).toMesh();
  const U = [0, 0, 1], seams = [], skills = [1, 0.5, 0.1], segs = [[3.6, 19.6], [21.2, 38.8], [40.4, 56.4]];
  segs.forEach(([a, b], i) => {
    const sk = skills[i], tag = ['a', 'b', 'c'][i];
    seams.push({ id: `coupon.wall.f.${tag}`, kind: 'fillet', cls: 'edge', path: [[a, 6, 3], [b, 6, 3]], n: [U, [0, -1, 0]], skill: sk, group: 'deck' });
    seams.push({ id: `coupon.wall.b.${tag}`, kind: 'fillet', cls: 'edge', path: [[a, 8, 3], [b, 8, 3]], n: [U, [0, 1, 0]], skill: sk, group: 'deck' });
    seams.push({ id: `coupon.flat.${tag}`, kind: 'flat', cls: 'edge', path: [[a, 13, 3], [b, 13, 3]], n: [U, null], skill: sk, group: 'deck' });
    seams.push({ id: `coupon.block.${tag}`, kind: 'outside', cls: 'edge', path: [[a, 23, 7], [b, 23, 7]], n: [U, [0, 1, 0]], skill: sk, group: 'deck' });
    const x = [10, 30, 50][i], ring = [], nat = [];
    for (let k = 0; k < 32; k++) { const t = (k / 32) * Math.PI * 2; ring.push([x + 3 * Math.cos(t), 29 + 3 * Math.sin(t), 3]); nat.push([U, [Math.cos(t), Math.sin(t), 0]]); }
    seams.push({ id: `coupon.tube.${tag}`, kind: 'around', cls: 'edge', path: ring, closed: true, nAt: nat, n: [U, null], skill: sk, group: 'deck' });
    seams.push({ id: `coupon.plug.${tag}`, kind: 'plug', cls: 'edge', path: [[x, 3, 3]], n: [U, null], skill: sk, group: 'deck' });
  });
  const stats = { reasons: {}, len: 0, runs: 0, spatter: 0, tris: 0, texDrop: { n: 0 } };
  const env = { zones: [], sweepSD: null, gap: 4, ori: ORIENTATIONS.up };
  const plan = planPiece(cfg, seams, { ori: ORIENTATIONS.up, minZ: -10, lo: null, cuts: [] }, env, stats);
  const wb = buildPiece(cfg, plan, env, stats);
  const o = { name: 'weld_coupon', part: 'weld_coupon', label: 'Weld test coupon', group: 'deck', material: ctx.mat.name, ori: 'up', plain: mesh0, meshNoWeld: mesh0, cuts: [] };
  o.weld = wb ? wb.mesh : null; o.mesh = wb ? concatMesh(mesh0, wb.mesh) : mesh0; o.weldV0 = mesh0.pos.length / 3; o.weldTris = wb ? wb.tris : 0;
  o.props = meshProps(o.plain); o.printSize = printSize(o.mesh, 'up'); o.fits = true;
  o.watertight = checkWatertight(o.mesh.idx, o.mesh.pos.length / 3).open === 0;
  const md = (PRESETS.materials[o.material] || PRESETS.materials.PLA).density; o.grams = (meshProps(o.mesh).volume / 1000) * md;
  return { ctx, parts: [o], process: cfg.base.process, pattern: cfg.base.pattern, stats };
}

export function concatMesh(a, b) {
  const na = a.pos.length / 3, pos = new Float64Array(a.pos.length + b.pos.length), idx = new Uint32Array(a.idx.length + b.idx.length);
  pos.set(a.pos, 0); pos.set(b.pos, a.pos.length); idx.set(a.idx, 0);
  for (let i = 0; i < b.idx.length; i++) idx[a.idx.length + i] = b.idx[i] + na;
  return { pos, idx };
}

export function stepState(checks) {
  const st = {}; for (const s of STEP_IDS) st[s] = 'ok';
  const rank = { ok: 0, info: 0, warn: 1, bad: 2 };
  for (const c of checks) { const cur = st[c.step] || 'ok'; if ((rank[c.level] || 0) > (rank[cur] || 0)) st[c.step] = c.level; }
  return st;
}

// Make a model safe to post between threads (no functions); mesh arrays are transferred.
export function serializeModel(m) {
  const transfer = [];
  const ctx = JSON.parse(JSON.stringify(m.ctx, (k, v) => (k === '_inv' || typeof v === 'function' ? undefined : v)));
  const cp = (a) => (CACHE_OWNED.has(a.buffer) ? a.slice() : a); // cached meshes stay in the worker for the next build
  const parts = m.parts.map((p) => {
    const o = { ...p };
    o.mesh = { pos: cp(p.mesh.pos), idx: cp(p.mesh.idx) };
    o.plain = p.plain === p.mesh ? o.mesh : { pos: cp(p.plain.pos), idx: cp(p.plain.idx) };
    if (o.mesh.pos !== o.plain.pos) transfer.push(o.mesh.pos.buffer, o.mesh.idx.buffer);
    transfer.push(o.plain.pos.buffer, o.plain.idx.buffer);
    if (p.vdist) { o.vdist = p.vdist; transfer.push(p.vdist.buffer); }
    if (p.weld) { o.weld = { pos: p.weld.pos, idx: p.weld.idx, tint: p.weld.tint }; transfer.push(p.weld.pos.buffer, p.weld.idx.buffer, p.weld.tint.buffer); }
    if (p.meshNoWeld) { const nw = p.meshNoWeld === p.plain ? o.plain : { pos: cp(p.meshNoWeld.pos), idx: cp(p.meshNoWeld.idx) }; o.meshNoWeld = nw; if (nw.pos !== o.plain.pos) transfer.push(nw.pos.buffer, nw.idx.buffer); }
    return o;
  });
  const metrics = { ...m.metrics, clr: m.metrics.clr ? { minD: m.metrics.clr.minD, minAt: m.metrics.clr.minAt, hits: Float32Array.from(m.metrics.clr.hits), near: Float32Array.from(m.metrics.clr.near) } : null };
  if (metrics.clr) transfer.push(metrics.clr.hits.buffer, metrics.clr.near.buffer);
  const seams = (m.seams || []).map((q) => ({ id: q.id, part: q.part, kind: q.kind, cls: q.cls, closed: !!q.closed, group: q.group, path: q.path.map((v) => [v[0], v[1], v[2]]) }));
  return { msg: { ctx, parts, bom: m.bom, dims: m.dims, features: m.features, checks: m.checks, anchors: m.anchors, holes: m.holes || [], metrics, seams }, transfer: [...new Set(transfer)] };
}
