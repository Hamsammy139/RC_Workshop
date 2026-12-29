// v0.6.6: under-deck clear zone, click-removed members, and the cage braces that land on the tubes as built.
// node test/frameclear.mjs
import fs from 'fs';
import { buildModel } from '../../src/flatbed/assemble.js';
import { normalizeRecipe, decodeRecipe, derive, randomizeCage, cageIssues, toVehicleProfile } from '../../src/flatbed/kernel.js';
import { defaultRecipe, applyChassis } from './oldmount.mjs'; // v0.56.0: written for a deck on rail saddles
import { cageGraph, footBosses, CAGE_STYLES, CAGE_FOOT } from '../../src/flatbed/cage.js';
import { setId, designLink } from '../../src/flatbed/export.js';

let bad = 0;
const yes = (name, ok, info = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info !== '' ? ` — ${info}` : ''}`); };
const link = () => normalizeRecipe(decodeRecipe(fs.readFileSync(new URL('./fixtures/cage-brace-313.link.txt', import.meta.url), 'utf8').trim()));
const inside = (P, I, q) => {
  const x = q[0] + 1.3e-4, y = q[1] + 0.7e-4; let n = 0;
  for (let f = 0; f < I.length; f += 3) {
    const a = 3 * I[f], b = 3 * I[f + 1], c = 3 * I[f + 2];
    const d = (P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[c] - P[a]) * (P[b + 1] - P[a + 1]); if (Math.abs(d) < 1e-12) continue;
    const u = ((x - P[a]) * (P[c + 1] - P[a + 1]) - (P[c] - P[a]) * (y - P[a + 1])) / d, v = ((P[b] - P[a]) * (y - P[a + 1]) - (x - P[a]) * (P[b + 1] - P[a + 1])) / d;
    if (u < 0 || v < 0 || u + v > 1) continue;
    if (P[a + 2] + u * (P[b + 2] - P[a + 2]) + v * (P[c + 2] - P[a + 2]) > q[2]) n++;
  }
  return n % 2 === 1;
};
const deckOf = (m) => m.parts.filter((p) => p.part === 'deck');
const solidAt = (m, q) => deckOf(m).some((p) => inside(p.plain.pos, p.plain.idx, q));
const shells = (p) => { const I = p.plain.idx, par = new Map(), f = (a) => { while (par.get(a) !== a) { par.set(a, par.get(par.get(a))); a = par.get(a); } return a; }; for (const v of I) if (!par.has(v)) par.set(v, v); for (let k = 0; k < I.length; k += 3) { const a = f(I[k]); par.set(f(I[k + 1]), a); par.set(f(I[k + 2]), a); } return new Set([...par.keys()].map(f)).size; };
const tight = (m) => m.parts.every((p) => p.watertight);
const ids = (m) => m.checks.map((c) => c.id);
const build = (r) => buildModel(r, { clearance: false });

// ---------------- Part B: clear zone ----------------
{
  const r0 = link(), m0 = build(r0), d = m0.ctx.deck, rl = m0.ctx.rail, zU = (d.under + d.plateBot) / 2;
  const front = [d.xF - 1, 64, zU], locQ = (() => { const f = m0.features.find((q) => q.name === 'locator' && q.bb[2] > 0); return f ? [(f.bb[0] + f.bb[1]) / 2, (f.bb[2] + f.bb[3]) / 2, zU] : null; })();
  yes('off: the front wall and the locator are there', solidAt(m0, front) && locQ && solidAt(m0, locQ));
  yes('off: no clear-zone checks', !ids(m0).some((i) => i.startsWith('frmClear')));
  yes('off: set ID ignores the new keys', setId(r0) === setId((() => { const q = JSON.parse(JSON.stringify(r0)); delete q.frm.clear; delete q.frm.off; return q; })()));

  const r = link(); r.frm.clear.on = true; const m = build(r), z = m.ctx.frmClear.zone;
  yes('zone: auto length runs to the first cross-member centre', Math.abs(z.x0 - Math.max(...m.ctx.frmClear.xs)) < 1e-6, `${(d.xF - z.x0).toFixed(1)} mm`);
  yes('zone: front wall outboard gone', !solidAt(m, front));
  yes('zone: locators gone', !m.features.some((q) => q.name === 'locator'));
  yes('zone: front wall between the rails stays', solidAt(m, [d.xF - 1, 0, zU]));
  yes('zone: tab blocks stay', m.features.filter((q) => q.name === 'frame tab').length === m0.features.filter((q) => q.name === 'frame tab').length);
  // v0.6.7: the sill front ends always go with the zone; the sill behind the zone stays
  yes('zone: sill front ends gone (v0.6.7)', !solidAt(m, [d.xF - 10, rl.sillY, zU]) && !solidAt(m, [d.xF - 10, -rl.sillY, zU]) && !solidAt(m, [d.xF - 25, rl.sillY, zU]));
  yes('zone: sill stays behind the zone', solidAt(m, [z.x0 - 8, rl.sillY, zU]) && solidAt(m, [z.x0 - 8, -rl.sillY, zU]));
  yes('zone: front wall between the rails stays by default', solidAt(m, [d.xF - 1, 20, zU]) && !ids(m).includes('frmClearFront'));
  yes('zone: nothing left in the sill / rail band inside the zone except that wall', ![...Array(10).keys()].some((i) => { const x = z.x0 + 5 + ((d.xF - 8 - z.x0) * i) / 9; return [rl.sillY - 2.5, rl.sillY, rl.sillY + 2.5, rl.inside / 2 - 0.3].some((y) => solidAt(m, [x, y, zU]) || solidAt(m, [x, -y, zU])); }));
  yes('zone: nothing under the plate in the zone', ![...Array(12).keys()].some((i) => { const x = z.x0 + 0.5 + ((d.xF - z.x0 - 1) * i) / 11; return [z.y0 + 0.6, (z.y0 + d.fHalf) / 2, d.fHalf - 0.6].some((y) => solidAt(m, [x, y, zU]) || solidAt(m, [x, -y, zU])); }));
  yes('zone: the plate stays', solidAt(m, [d.xF - 5, 60, (d.plateBot + d.topZ) / 2]));
  yes('zone: the shock walls above the deck stay (rail wrap)', m.features.some((q) => q.name === 'shock-cut frame'));
  yes('zone: watertight, one deck shell', tight(m) && deckOf(m).every((p) => shells(p) === 1), deckOf(m).map(shells).join(','));
  yes('zone: frmClearOk + frmClearPrint', ids(m).includes('frmClearOk') && ids(m).includes('frmClearPrint'), ids(m).filter((i) => i.startsWith('frm')).join(','));
  yes('zone: drawn as a clear-zone feature', m.features.filter((q) => q.name === 'frame clear zone').length === 2);

  for (const [band, side] of [['rails', 'both'], ['full', 'both'], ['outboard', 'L'], ['rails', 'R']]) {
    const q = link(); Object.assign(q.frm.clear, { on: true, band, side }); const mq = build(q);
    const L = side !== 'R', R = side !== 'L';
    const ok = tight(mq) && deckOf(mq).every((p) => shells(p) === 1) && solidAt(mq, [d.xF - 1, 64, zU]) === !L && solidAt(mq, [d.xF - 1, -64, zU]) === !R
      && solidAt(mq, [d.xF - 10, rl.sillY, zU]) === !L && solidAt(mq, [d.xF - 10, -rl.sillY, zU]) === !R;
    yes(`zone ${band} / ${side}: right members gone, watertight, one shell`, ok, ids(mq).filter((i) => i.startsWith('frm')).join(','));
  }
  { const q = link(); Object.assign(q.frm.clear, { on: true, band: 'full', len: 60 }); const mq = build(q);
    yes('full 60 mm: span warning with a fix', mq.checks.some((c) => c.id === 'frmClearSpan' && c.fix && c.fix.set['frm.clear.len'] === 40));
    yes('full 60 mm: tab block kept, said so', ids(mq).includes('frmClearMount') && mq.features.some((f) => f.name === 'frame tab')); }
  // v0.6.7: the front wall between the rails, optional
  { const q = link(); Object.assign(q.frm.clear, { on: true, frontWall: true }); const mq = build(q);
    yes('frontWall: the whole front wall gone, open-front note, one shell', !solidAt(mq, [d.xF - 1, 0, zU]) && !solidAt(mq, [d.xF - 1, 20, zU]) && !solidAt(mq, [d.xF - 1, -20, zU]) && ids(mq).includes('frmClearFront') && tight(mq) && deckOf(mq).every((p) => shells(p) === 1)); }
  { const q = link(); Object.assign(q.frm.clear, { on: true, frontWall: true, side: 'R' }); const mq = build(q);
    yes('frontWall, right only: gone on the right, stays on the left, no open-front note', !solidAt(mq, [d.xF - 1, -20, zU]) && solidAt(mq, [d.xF - 1, 20, zU]) && !ids(mq).includes('frmClearFront') && tight(mq) && deckOf(mq).every((p) => shells(p) === 1)); }
  { const q = link(); q.frm.clear.frontWall = true; const mq = build(q), q0 = link(), m0b = build(q0);
    yes('frontWall with the zone off: deck unchanged', deckOf(mq).map((p) => p.plain.pos.length).join() === deckOf(m0b).map((p) => p.plain.pos.length).join() && !ids(mq).some((i) => i.startsWith('frmClear'))); }
  { const q = link(); Object.assign(q.frm.clear, { on: true, len: 20 }); const mq = build(q); // ends part-way along a bay
    yes('20 mm zone: the sill ends square at the zone end', !solidAt(mq, [d.xF - 15, rl.sillY, zU]) && solidAt(mq, [d.xF - 22, rl.sillY, zU]));
    yes('20 mm zone: cut ends close, one shell', tight(mq) && deckOf(mq).every((p) => shells(p) === 1) && solidAt(mq, [d.xF - 22, 64, zU]) && !solidAt(mq, [d.xF - 10, 64, zU])); }

  // click removal: every member family, one at a time
  for (const id of ['perim.front.L', 'perim.front.C', 'perim.L.0', 'perim.R.2', 'sill.L.0', 'sill.R.1', 'xmem.0', 'xmem.1', 'loc.L', 'shk.R', 'perim.rear.R']) {
    const q = link(); q.frm.off = [id]; const mq = build(q), mem = mq.ctx.frmClear.members.find((x) => x.id === id);
    let gone = true;
    if (mem && mem.bb && !id.startsWith('perim')) { const c = [(Math.max(mem.bb[0], d.xR) + Math.min(mem.bb[1], d.xF)) / 2, (mem.bb[2] + mem.bb[3]) / 2, zU]; gone = !solidAt(mq, c); }
    if (id.startsWith('perim.front')) gone = !solidAt(mq, [d.xF - 1, id.endsWith('C') ? 0 : 50, zU]);
    if (id === 'loc.L') gone = !mq.features.some((f) => f.name === 'locator' && f.bb[2] > 0) && mq.features.some((f) => f.name === 'locator' && f.bb[2] < 0);
    yes(`click ${id}: gone, watertight, one shell`, !!mem && gone && tight(mq) && deckOf(mq).every((p) => shells(p) === 1), deckOf(mq).map(shells).join(','));
  }
  { const q = link(); q.frm.off = ['xmem.1']; const mq = build(q); yes('removed cross-member: bridge info', ids(mq).includes('frmClearBridge')); }
  { const q = link(); q.frm.off = ['xmem.0', 'gone.9']; const mq = build(q), c = mq.checks.find((x) => x.id === 'frmClearGone'); yes('unknown id: reported with a fix that forgets it', !!c && JSON.stringify(c.fix.set['frm.off']) === '["xmem.0"]'); }
  { const q = normalizeRecipe({ ...link(), frm: { ...link().frm, off: ['xmem.0', 'xmem.0', 3, null] } }); yes('normalize: removed list deduped, strings only', JSON.stringify(q.frm.off) === '["xmem.0"]'); }
  // skirt glue tabs
  // v0.58.0: separate side skirts end where the zone starts; a wall removed by click still warns
  for (const [style, side, band] of [['skirted', 'both', 'outboard'], ['open', 'both', 'full'], ['open', 'L', 'full'], ['skirted', 'R', 'rails']]) {
    const mk = (on) => { const q = defaultRecipe(); q.body.style = style; q.skirt.on = true; Object.assign(q.frm.clear, { on, band, side, frontWall: band === 'full' }); return build(q); };
    const mq = mk(true), m9 = mk(false), z2 = mq.ctx.frmClear.zone, xMax = (m, s) => Math.max(...m.parts.filter((p) => p.part.startsWith(`skirt_${s}`)).flatMap((p) => { let v = -1e9; for (let i = 0; i < p.plain.pos.length; i += 3) v = Math.max(v, p.plain.pos[i]); return [v]; }));
    const ok = ['L', 'R'].every((s) => (side === 'both' || side === s ? xMax(mq, s) <= z2.x0 + 0.01 : Math.abs(xMax(mq, s) - xMax(m9, s)) < 0.01));
    yes(`skirts, ${style} ${band} / ${side}: side skirts end at the zone, said so`, ok && tight(mq) && ids(mq).includes('frmClearSkirtEnd') && !ids(mq).includes('frmClearSkirt'), ['L', 'R'].map((s) => xMax(mq, s).toFixed(1)).join(',') + ` zone ${z2.x0.toFixed(1)}`); }
  { const q = defaultRecipe(); q.body.style = 'skirted'; q.skirt.on = true; q.frm.off = ['perim.L.0']; const mq = build(q); yes('skirted deck, side wall clicked away: glue-tab warning', ids(mq).includes('frmClearSkirt') && tight(mq)); }
  { const q = link(); q.deck.plateT = 3; Object.assign(q.frm.clear, { on: true, band: 'full', frontWall: true }); const c = build(q).checks.find((x) => x.id === 'frmClearPlate'), q6 = JSON.parse(JSON.stringify(q)); q6.deck.plateT = 7;
    yes('thin plate over a cleared front: warning with a 7 mm fix, gone at 7 mm', !!c && c.fix.set['deck.plateT'] === 7 && !ids(build(q6)).includes('frmClearPlate')); }
  // a skirt printed with the deck hangs from the side and rear walls: those stay, and nothing floats
  { const q = defaultRecipe(); q.body.style = 'skirted'; q.skirt.on = true; q.skirt.print = 'integral'; q.deck.surface = 'planks'; Object.assign(q.frm.clear, { on: true, band: 'full' }); q.frm.off = ['perim.L.1', 'perim.rear.R'];
    const mq = build(q), dq = mq.ctx.deck, zq = (dq.under + dq.plateBot) / 2, q0 = JSON.parse(JSON.stringify(q)); q0.frm.clear.on = false; q0.frm.off = [];
    const n0 = deckOf(build(q0)).map(shells).join(','), n1 = deckOf(mq).map(shells).join(','); // this body already has a separate tailgate shell
    yes('integral skirt: side and rear walls kept, no new loose shell, said so', mq.ctx.skirt.integral && ids(mq).includes('frmClearSkirtWalls') && solidAt(mq, [dq.xF - 5, dq.fHalf - 1, zq]) && tight(mq) && n0 === n1, `${n1} (without the clearing ${n0})`); }
  // v0.6.7: on a saddle deck the sill carries the saddle roof screws: a station inside the zone keeps its sill
  { const q = defaultRecipe(); q.frm.clear.on = true; q.frm.clear.len = 60; const c0 = derive(q), xF0 = c0.deck.xF, wb = c0.wb;
    q.mnt.x = [+(xF0 + wb - 25).toFixed(1), ...(q.mnt.x || []).slice(1)]; const mq = build(q), dd = mq.ctx.deck, X = mq.ctx.mnt.stations[0], cl = mq.ctx.rail.sillY, zq = (dd.under + dd.plateBot) / 2;
    yes('saddle deck: the sill over a saddle in the zone stays, said so', !mq.ctx.mnt.seated && X > dd.xF - 60 && solidAt(mq, [X + 4, cl, zq]) && solidAt(mq, [X + 4, -cl, zq]) && !solidAt(mq, [dd.xF - 5, cl, zq]) && mq.checks.some((c) => c.id === 'frmClearMount' && /saddle station 1/.test(c.msg)) && tight(mq), `station at ${(X - dd.xF).toFixed(1)}`); }
  // v0.58.0: the rail slots in the rear wall are closed where a rear skirt or a tube bumper stands behind them, else open
  for (const [skirt, bumper, open] of [[false, 'none', true], [false, 'tube', false], [true, 'none', false]]) {
    const q = defaultRecipe(); q.body.style = 'open'; q.mnt.style = 'inboard'; q.skirt.on = skirt; q.rear.bumper = bumper; const mq = build(q), dd = mq.ctx.deck, f = mq.features.find((x) => x.name === 'rail channel' && x.bb[2] > 0);
    const solid = !!f && solidAt(mq, [dd.xR + 1, (f.bb[2] + f.bb[3]) / 2, (dd.under + dd.plateBot) / 2]);
    yes(`rail slots, skirt ${skirt}, bumper ${bumper}: ${open ? 'open' : 'closed, rail end given'}`, !!f && solid === !open && ids(mq).includes('railEnd') === !open && tight(mq)); }
  // found in review: nothing at rail height on a raised deck, a tube between the rails, forward bracket holes, a typed deck top, a skirt cleared away
  { const mk = (f) => { const q = defaultRecipe(); q.mnt.style = 'inboard'; q.rear.bumper = 'tube'; f(q); return build(q); }, end = (m) => m.checks.find((c) => c.id === 'railEnd');
    const m0 = mk(() => {}), hi = mk((q) => { q.deck.heightMode = 'clear'; }), narrow = mk((q) => { q.rear.bumperW = 40; }), fwd = mk((q) => { Object.assign(q.mnt.adj, { mode: 'inline', fwd: 2, pitchX: 5 }); });
    yes('rail end: only for something at rail height, across the rails', !!end(m0) && !end(hi) && !end(narrow));
    const at = (m) => +/at least ([\d.]+) mm/.exec(end(m).msg)[1], b = Math.max(0, ...fwd.ctx.adj.bs);
    yes('rail end: covers the forward bed positions', b > 0 && Math.abs(at(fwd) - at(m0) - b) < 0.11 && /every bed position/.test(end(fwd).msg), `${at(m0)} ${at(fwd)} ${b}`); }
  { const q = defaultRecipe(); q.mnt.style = 'inboard'; q.deck.heightMode = 'manual'; q.deck.topZ = build(q).ctx.rail.top + 3; q.deck.plateT = 3; Object.assign(q.frm.clear, { on: true, band: 'full', frontWall: true });
    const c = build(q).checks.find((x) => x.id === 'frmClearPlate'); for (const [k, v] of Object.entries(c.fix.set)) q.deck[k.split('.')[1]] = v;
    const mq = build(q); yes('7 mm plate on a typed deck top: the top goes up, the rails stay clear', q.deck.plateT === 7 && !ids(mq).includes('deckLow') && Math.abs(mq.ctx.deck.plateBot - mq.ctx.rail.top) < 0.01); }
  { const q = defaultRecipe(); q.body.style = 'skirted'; q.skirt.on = true; Object.assign(q.frm.clear, { on: true, band: 'full', len: 100 }); const mq = build(q);
    yes('zone back to the wheel: the skirts it takes are named, not said to end there', ids(mq).includes('frmClearSkirtGone') && !ids(mq).includes('frmClearSkirtEnd') && !mq.parts.some((p) => /^skirt_[LR]f?$/.test(p.part)), mq.parts.map((p) => p.part).join()); }
  { const q = defaultRecipe(); q.body.style = 'skirted'; q.skirt.on = true; q.skirt.print = 'integral'; q.deck.surface = 'planks'; Object.assign(q.frm.clear, { on: true, band: 'full' }); yes('integral skirt: no plate warning, its walls stay', !ids(build(q)).includes('frmClearPlate')); }
  // underbody boxes glue to the frame: auto ones move behind the zone, typed ones in it get a warning with a fix
  { const q = defaultRecipe(); q.frm.clear.on = true; q.frm.clear.len = 50; q.deck.len = 280; q.boxes = [{ type: 'underbody', side: 'both', len: 20, h: 20 }]; const mq = build(q), z2 = mq.ctx.frmClear.zone;
    const bx = mq.features.filter((f) => f.name === 'underbody');
    yes('underbody box (auto): placed behind the zone', bx.length > 0 && bx.every((f) => f.bb[1] <= z2.x0 + 0.01), bx.map((f) => f.bb[1].toFixed(1)).join(','));
    const q2 = JSON.parse(JSON.stringify(q)); q2.boxes[0].x = +(mq.ctx.deck.xF + mq.ctx.wb - 15).toFixed(1); const m2 = build(q2), c2 = m2.checks.find((c) => c.id === 'frmClearBox0');
    yes('underbody box (typed, in the zone): warning with a fix that moves it clear', !!c2 && c2.fix && -mq.ctx.wb + c2.fix.set['boxes.0.x'] + 10 <= z2.x0 + 0.01); }
  // a long deck on a small bed: still one closed part (v0.45.0)
  { const q = defaultRecipe(); q.deck.len = 300; q.print.printer = 'S1'; Object.assign(q.frm.clear, { on: true, band: 'full', len: 70 }); const mq = build(q);
    yes('long deck with a cleared frame: one watertight part', tight(mq) && deckOf(mq).length === 1, `${deckOf(mq).length} part`); }
  // round trips
  { const q = link(); Object.assign(q.frm.clear, { on: true, band: 'rails', side: 'L', len: 42 }); q.frm.off = ['xmem.1'];
    const back = normalizeRecipe(decodeRecipe(designLink('x.html', q).split('#cfg=')[1]));
    yes('design link keeps the zone and the removed list', JSON.stringify(back.frm.clear) === JSON.stringify(q.frm.clear) && JSON.stringify(back.frm.off) === '["xmem.1"]');
    const mq = build(q), pf = toVehicleProfile(q, mq.metrics, null), ko = pf.keepouts.filter((k) => k.kind === 'frameAccess');
    yes('vehicle profile: the zone is a frame-access keep-out', ko.length === 1 && ko[0].src === 'flatbed' && ko[0].pos[1] > 0, JSON.stringify(ko[0] || null)); }
}

// ---------------- Part A: cage braces on the tubes as built ----------------
{
  const r = link(), ctx = derive(r), G = ctx.cage.G, p = ctx.cage.p;
  const T = (id) => G.tubes.find((t) => t.id === id);
  const onAxis = (q, t) => { let bd = Infinity; for (let i = 0; i < t.pts.length - 1; i++) { const a = t.pts[i], b = t.pts[i + 1], ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1, u = Math.max(0, Math.min(1, ((q[0] - a[0]) * ab[0] + (q[1] - a[1]) * ab[1] + (q[2] - a[2]) * ab[2]) / L2)); bd = Math.min(bd, Math.hypot(q[0] - a[0] - ab[0] * u, q[1] - a[1] - ab[1] * u, q[2] - a[2] - ab[2] * u)); } return bd; };
  const pl = T('planL'), pr = T('planR'), sL = T('stayL'), sR = T('stayR'), rb = T('rearBar');
  yes('reported cage: plan X runs stay to stay', onAxis(pl.pts[0], sL) < 0.25 && onAxis(pl.pts[1], sR) < 0.25 && onAxis(pr.pts[0], sR) < 0.25 && onAxis(pr.pts[1], sL) < 0.25);
  // the stays' plane: through stayL's two ends and stayR's far end
  const A = sL.pts[0], B = sL.pts[1], C = sR.pts[1], n = (() => { const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...c); return c.map((x) => x / l); })();
  const off = (q) => Math.abs((q[0] - A[0]) * n[0] + (q[1] - A[1]) * n[1] + (q[2] - A[2]) * n[2]);
  yes('reported cage: plan X lies in the stays\' plane', [pl, pr, rb].every((t) => t.pts.every((q) => off(q) < 0.25)), [pl, pr, rb].map((t) => off(t.pts[0]).toFixed(2)).join(','));
  yes('reported cage: rear bar ends on the stays', onAxis(rb.pts[0], sL) < 0.25 && onAxis(rb.pts[1], sR) < 0.25);
  yes('reported cage: rear bar at its typed height above the deck', Math.abs(rb.pts[0][2] - Math.min(Math.max(Math.min(p.rearBarH, p.H * 0.5), p.ballTop + p.od2), p.H * 0.6)) < 0.05, rb.pts[0][2].toFixed(2));
  const iss = cageIssues(ctx).map((q) => q.id);
  yes('reported cage: no cageEndGap / cageNode / cageNearMiss / cageShadow', !iss.some((i) => ['cageEndGap', 'cageNode', 'cageNearMiss', 'cageShadow'].includes(i)), iss.join(','));
  const q = link(); q.cage.planX = 'hoop'; const Gh = derive(q).cage.G, ph = Gh.tubes.find((t) => t.id === 'planL'), hoop = Gh.tubes.find((t) => t.id === 'Hhoop');
  yes('planX "hoop": the X starts on the hoop top bar', onAxis(ph.pts[0], hoop) < 0.25 && ph.pts[0][2] > p.H - 0.5);
  const q2 = link(); q2.cage.planX = false; yes('planX off: no plan X', !derive(q2).cage.G.tubes.some((t) => t.id.startsWith('plan')));
  const m = build(r); yes('reported cage builds watertight', tight(m));
}
// every style: tube ends on a foot sit at that foot's ball centre in the graph itself (what the solids build), so a
// brace placed along such a tube lands on the tube as built
{
  let worst = 0, n = 0, at = '';
  for (const style of CAGE_STYLES) for (let s = 1; s <= 12; s++) {
    const r = defaultRecipe(); if (s % 2) applyChassis(r, 'fp71l', { bed: true }); r.cage.on = true; r.cage.style = style; r.cage.locks = ['style'];
    r.cage = randomizeCage(r, s * 31); const cg = derive(r).cage, G = cg.G, { zb, footOf } = footBosses(G, cg.p, cg.footR);
    for (const t of G.tubes) for (const e of [t.pts[0], t.pts[t.pts.length - 1]]) { const k = footOf(e); if (k < 0) continue; n++; const dz = Math.abs(e[2] - zb[k]); if (dz > worst) { worst = dz; at = `${style} ${t.id}`; } }
    if (G.feet.some((f) => f[2] < CAGE_FOOT.bossH - CAGE_FOOT.dip)) { worst = 99; at = `${style}: a foot below its ball`; }
  }
  yes(`every foot end sits at its ball centre (${n} ends, 84 cages)`, worst < 0.02, `${worst.toFixed(3)} mm ${at}`);
  const gp = cageGraph; void gp;
}
console.log(bad ? `${bad} frame-clear / cage-brace checks FAILED` : 'all frame-clear and cage-brace checks pass');
process.exit(bad ? 1 : 0);
