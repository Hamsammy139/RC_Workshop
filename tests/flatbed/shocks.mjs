// v0.6.3 rear shock clearance: node test/shocks.mjs
import { buildModel } from '../../src/flatbed/assemble.js';
import { normalizeRecipe, derive, toVehicleProfile, fromVehicleProfile, shockSD, PRESETS, encodeRecipe, decodeRecipe } from '../../src/flatbed/kernel.js';
import { defaultRecipe, applyChassis } from './oldmount.mjs'; // v0.56.0: written for a deck on rail saddles
import { buildReport } from '../../src/flatbed/report.js';
import { setId } from '../../src/flatbed/export.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

let bad = 0;
const eq = (name, got, want, tol = 0.05) => { const ok = typeof want === 'number' ? Math.abs(got - want) <= tol : got === want; if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${typeof got === 'number' ? +got.toFixed(2) : got} (want ${want})`); };
const yes = (name, ok, info = '') => eq(name + (info ? ` [${info}]` : ''), ok ? 1 : 0, 1, 0);
const rec = (pk, o = {}) => { const r = defaultRecipe(); applyChassis(r, pk, { bed: pk.startsWith('fp') }); Object.assign(r.shk, { on: true }, o); return r; };
const ids = (m) => new Set(m.checks.map((c) => c.id));
// every deck vertex and face sample keeps the gap from the shocks (except deck hardware the check names, e.g. a bumper)
const deckClear = (m) => { const c = m.checks.find((q) => /^shk(Hit|Near|Ok)$/.test(q.id)); return c ? c : { id: 'none', msg: '' }; };

// 1. off: nothing changes (set ID ignores the block; no shock part, no opening)
{
  const a = defaultRecipe(), b = defaultRecipe(); b.shk.x = 99; b.shk.cover = 'hood';
  yes('off: set ID ignores the shk block', setId(a) === setId(b));
  yes('off: no shock geometry', derive(a).shk === null);
}
// 2. tab frame 73 towers: two side openings around the tower (65…82 from the axle), framed, all watertight, deck clears the shocks
{
  const r = rec('fp73'), m = buildModel(r, { clearance: false }), g = m.ctx.shk, wb = m.ctx.wb;
  eq('tab frame 73: openings', g.openings.length, 2, 0);
  yes('tab frame 73: one per side', g.openings.some((o) => o.side === 1) && g.openings.some((o) => o.side === -1));
  yes('tab frame 73: opening covers the tower + gap', g.openings.every((o) => o.cut[0] + wb <= 73.5 - 8.5 - 2 + 1e-6 && o.cut[1] + wb >= 73.5 + 8.5 + 2 - 1e-6), g.openings.map((o) => `${(o.cut[0] + wb).toFixed(1)}…${(o.cut[1] + wb).toFixed(1)}`).join(' '));
  yes('tab frame 73: every part watertight', m.parts.every((p) => p.watertight));
  const c = deckClear(m); yes('tab frame 73: the deck itself clears the shocks (anything flagged is deck hardware)', c.id === 'shkOk' || /Plate bracket|bumper|plate/i.test(c.msg), c.msg.slice(0, 90));
  yes('tab frame 73: info check says what was cut', ids(m).has('shkCut'));
  yes('tab frame 73: preset estimate flagged', g.est.length === 6, g.est.join(','));
  yes('tab frame 73: eye to eye droop > ride > bump', g.len.droop > g.len.ride && g.len.ride > g.len.bump, `${g.len.bump.toFixed(1)} ${g.len.ride.toFixed(1)} ${g.len.droop.toFixed(1)}`);
}
// 3. the deck mesh never comes inside the shocks (sampled, all presets × covers)
for (const pk of ['313', 'fp73', 'fp71l']) for (const cover of ['open', 'hood']) {
  const r = rec(pk, { cover }); r.rear.bumper = 'none'; r.rear.plate = false; r.rear.receiver = false;
  const m = buildModel(r, { clearance: false }), g = m.ctx.shk; let minD = Infinity;
  for (const p of m.parts) if (p.part === 'deck') { const P = p.plain.pos; for (let i = 0; i < P.length; i += 3) minD = Math.min(minD, shockSD(g, P[i], P[i + 1], P[i + 2])); }
  yes(`${pk} ${cover}: deck vertices keep the gap`, minD >= g.gap - 0.05, minD.toFixed(2));
  yes(`${pk} ${cover}: no shock hit or near-miss`, !ids(m).has('shkHit') && !ids(m).has('shkNear'), [...ids(m)].filter((i) => /^shk/.test(i)).join(','));
  yes(`${pk} ${cover}: watertight`, m.parts.every((p) => p.watertight));
}
// 4. a hoop: one opening across the frame, whatever the span setting (the deck has to drop over the bar)
for (const span of ['auto', 'side']) { const g = derive(rec('313', { span })).shk; yes(`hoop, span ${span}: one opening across`, g.across && g.openings.length === 1 && g.openings[0].side === 0); }
// 5. towers forced across
{ const g = derive(rec('fp73', { span: 'across' })).shk; yes('towers, span across: one opening', g.openings.length === 1 && g.openings[0].cut[2] < 0 && g.openings[0].cut[3] > 0); }
// 6. hood: top = highest shock point + plate; low shock top → pocket under the deck skin; very low → nothing to cut
{
  const r = rec('fp73', { cover: 'hood' }), c = derive(r), g = c.shk;
  eq('hood top = shock top + gap + plate', g.hoodTop, g.zMax + c.deck.plateT, 1e-6);
  const p = rec('fp73', { cover: 'hood', z: -8, towerAbove: 2, od: 10, loDz: -25 }), gp = derive(p).shk;
  yes('low shock top: pocket', gp.need && gp.mode === 'pocket', `${gp.mode} zMax ${gp.zMax.toFixed(1)} top ${derive(p).deck.topZ}`);
  const mp = buildModel(p, { clearance: false }); yes('pocket: watertight', mp.parts.every((q) => q.watertight));
  const n = rec('313', { kind: 'tower', z: -30, towerAbove: 0, od: 10, loDz: -30 }), gn = derive(n).shk;
  yes('shock under the deck: nothing to cut', !gn.need, gn.clearBelow.toFixed(1));
  yes('shock under the deck: ok check', ids(buildModel(n, { clearance: false })).has('shkClear'));
}
// 7. extra bracket positions: the opening covers every bed position
{
  const r0 = rec('fp73'), r1 = rec('fp73'); r1.mnt.adj = { mode: 'inline', fwd: 1, aft: 2, pitchX: 5, rows: 2, pitchZ: 5, shims: true };
  const a = derive(r0).shk.openings[0].cut, b = derive(r1).shk.openings[0].cut;
  yes('adj: opening grows forward by the back steps', b[1] - a[1] >= 10 - 0.6, (b[1] - a[1]).toFixed(2));
}
// 8. the cage foot-site map sees the openings
{
  const r = rec('fp73'); r.cage.on = true; const c = derive(r), o = c.shk.openings[0];
  const f = c.cage.map.faults((o.cut[0] + o.cut[1]) / 2, (Math.max(o.cut[2], -c.deck.fHalf) + Math.min(o.cut[3], c.deck.fHalf)) / 2, 3);
  yes('foot in the shock cut-out is a fault', f.some((q) => /shock/.test(q.what || q.msg || '')));
}
// 9. a mount station inside the opening is flagged
{ const r = rec('313'); r.mnt.x = [140, 30]; yes('saddle station in the opening: shkMount', ids(buildModel(r, { clearance: false })).has('shkMount')); }
// 10. not obvious → hint: off on a preset whose shocks stand above the deck underside
{
  const r = defaultRecipe(); applyChassis(r, 'fp73', { bed: true });
  yes('off on the tab frame 73: shkHint', ids(buildModel(r, { clearance: false })).has('shkHint'));
  r.shk.on = true; yes('on: no hint', !ids(buildModel(r, { clearance: false })).has('shkHint'));
}
// 11. round trips: recipe JSON and the vehicle profile
{
  const r = rec('fp71l', { cover: 'hood', span: 'across', x: 66.5 });
  const back = normalizeRecipe(JSON.parse(JSON.stringify(r)));
  yes('recipe JSON keeps shk', JSON.stringify(back.shk) === JSON.stringify(r.shk));
  const r2 = fromVehicleProfile(toVehicleProfile(r, null, null), defaultRecipe());
  yes('vehicle profile keeps shk', JSON.stringify(r2.shk) === JSON.stringify(r.shk));
  yes('older recipe without shk loads with it off', normalizeRecipe({ deck: { len: 150 } }).shk.on === false);
}
// 12. presets: every chassis preset has shock numbers
yes('every chassis preset has shock numbers', Object.keys(PRESETS.chassis).every((k) => PRESETS.shocks[k]));
// ---- v0.6.5: the side rail wraps round an opening that breaks the deck edge; nothing is left outboard in the gap ----
const here = path.dirname(fileURLToPath(import.meta.url));
const lipRec = () => normalizeRecipe(JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'shock-lip-313.recipe.json'), 'utf8')));
// point inside a closed mesh: crossings of a ray going +z (ray nudged off exact edges)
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
// rail-top probes on the three closed sides of each edge-breaking opening, 0.6 mm under the rail top, mid-wall
const railProbes = (m) => {
  const c = m.ctx, d = c.deck, g = c.shk, t = g.wall, z = d.topZ + c.edge.lipH - 0.6, out = [];
  for (const o of g.openings) {
    if (!(o.open.out || o.open.outR)) continue;
    const [x0, x1, y0, y1] = o.cut, ym = (Math.max(y0, -d.fHalf) + Math.min(y1, d.fHalf)) / 2;
    if (!o.open.front) out.push([x1 + t / 2, ym, z, 'front']);
    if (!o.open.rear) out.push([x0 - t / 2, ym, z, 'rear']);
    if (!o.open.outR) out.push([(x0 + x1) / 2, y0 - t / 2, z, 'inboard']);
    if (!o.open.out) out.push([(x0 + x1) / 2, y1 + t / 2, z, 'inboard']);
  }
  return out;
};
const outboard = (m) => { const c = m.ctx, d = c.deck; let n = 0; for (const o of c.shk.openings) for (const s of [1, -1]) { if (!(s > 0 ? o.open.out : o.open.outR)) continue; for (const p of deckOf(m)) { const P = p.plain.pos; for (let i = 0; i < P.length; i += 3) if (P[i] > o.cut[0] + 0.5 && P[i] < o.cut[1] - 0.5 && s * P[i + 1] > d.fHalf + 0.2 && P[i + 2] < d.topZ + 1) n++; } } return n; };
// 13. the reported recipe: two side openings break both edges; the rail wraps them at full height
{
  const r = lipRec(), m = buildModel(r, { clearance: false }), pr = railProbes(m);
  eq('lip repro: openings that break an edge', m.ctx.shk.openings.filter((o) => o.open.out || o.open.outR).length, 2, 0);
  yes('lip repro: rail-top probes on every closed side are solid', pr.length === 6 && pr.every((q) => solidAt(m, q)), pr.filter((q) => !solidAt(m, q)).map((q) => q[3]).join(','));
  yes('lip repro: nothing left outboard of the edge in the gap (rub rail)', outboard(m) === 0, String(outboard(m)));
  yes('lip repro: deck is one shell', deckOf(m).every((p) => shells(p) === 1), deckOf(m).map(shells).join(','));
  yes('lip repro: feature names the wrapped rail', m.features.filter((f) => f.name === 'shock-cut frame').length === 2);
  yes('lip repro: shocks still clear by the gap', ids(m).has('shkOk') && !ids(m).has('shkNear'));
  yes('lip repro: watertight', m.parts.every((p) => p.watertight));
}
// 14. frame off: the rail still wraps (rail-only walls), with no C-channel under the deck
{
  const r = lipRec(); r.shk.frame = false; const m = buildModel(r, { clearance: false }), pr = railProbes(m), c = m.ctx, d = c.deck, o = c.shk.openings[0];
  yes('frame off: rail wraps', pr.every((q) => solidAt(m, q)), pr.filter((q) => !solidAt(m, q)).map((q) => q[3]).join(','));
  yes('frame off: no wall below the deck plate', !solidAt(m, [o.cut[1] + c.shk.wall / 2, (o.cut[2] + Math.min(o.cut[3], d.fHalf)) / 2, d.plateBot - 2]));
  yes('frame off: watertight', m.parts.every((p) => p.watertight));
}
// 15. side rail off: walls stay flush with the deck top
{
  const r = lipRec(); r.frm.edge.lip = 'off'; const m = buildModel(r, { clearance: false }), c = m.ctx, d = c.deck, o = c.shk.openings[0];
  yes('rail off: wall flush', !c.edge.lip && solidAt(m, [o.cut[1] + c.shk.wall / 2, (o.cut[2] + Math.min(o.cut[3], d.fHalf)) / 2, d.topZ - 0.6]) && !solidAt(m, [o.cut[1] + c.shk.wall / 2, (o.cut[2] + Math.min(o.cut[3], d.fHalf)) / 2, d.topZ + 1.5]));
  yes('rail off: no shock-cut frame feature', !m.features.some((f) => f.name === 'shock-cut frame'));
}
// 16. hood: left as built (open on the outboard side), no rail walls added
{ const r = lipRec(); r.shk.cover = 'hood'; const m = buildModel(r, { clearance: false }); yes('hood: unchanged, no shock-cut frame', !m.features.some((f) => f.name === 'shock-cut frame') && m.parts.every((p) => p.watertight)); }
// 17. stake pockets and tie-down hooks give way to the openings; no fragments, nothing outboard in the gap
{
  const r = lipRec(); r.stakes.pockets = true; r.stakes.tiedowns = 'hooks';
  const m = buildModel(r, { clearance: false }), c = m.ctx, t = c.shk.wall;
  const pk = m.anchors.pockets || [];
  yes('pockets: none in an opening (plus its wall)', pk.length > 0 && !pk.some((p) => c.shk.openings.some((o) => (o.side === p.s || o.side === 0) && p.x > o.cut[0] - t - 3 && p.x < o.cut[1] + t + 3)), pk.map((p) => (p.x + c.wb).toFixed(0)).join(','));
  yes('hooks: nothing outboard of the edge in the gap', outboard(m) === 0, String(outboard(m)));
  yes('hooks: deck is one shell', deckOf(m).every((p) => shells(p) === 1), deckOf(m).map(shells).join(','));
  yes('pockets + hooks: watertight', m.parts.every((p) => p.watertight));
}
// 18. welds: the wrapped rail gets its own seams, and they can be switched off like clr.frame
{
  const r = lipRec(); r.weld.on = true; r.weld.off = []; const m = buildModel(r, { clearance: false }), sid = (m.seams || []).map((s) => s.id);
  yes('welds: shk.frame.L and .R seams', sid.includes('shk.frame.L') && sid.includes('shk.frame.R'), sid.filter((s) => /shk/.test(s)).join(','));
}
// 19. presets: every frame's default shock build with the rail on stays watertight and clear
for (const pk of ['313', 'fp73', 'fp71l']) {
  const r = rec(pk); r.frm.edge.lip = 'on'; r.stakes.rubRail = true; r.stakes.tiedowns = 'hooks'; r.stakes.pockets = true;
  r.rear.bumper = 'none'; r.rear.plate = false; r.rear.receiver = false; // the known preset-estimate clashes (v0.6.3 §4)
  const m = buildModel(r, { clearance: false }), pr = railProbes(m);
  yes(`${pk} rail on: wraps every edge-breaking opening`, pr.every((q) => solidAt(m, q)), `${pr.length} probes`);
  yes(`${pk} rail on: nothing outboard in the gap`, outboard(m) === 0, String(outboard(m)));
  yes(`${pk} rail on: watertight, no shock hit`, m.parts.every((p) => p.watertight) && !ids(m).has('shkHit'));
}
// 20. v0.6.8 Openings = None: the deck stays solid, is built exactly as with no shocks (no stands, no height change),
// and a shock that reaches the deck gives a warning (never a block)
{
  const deckSig = (m) => deckOf(m).map((p) => `${p.name}:${p.plain.pos.length}:${p.plain.idx.length}:${p.props.volume.toFixed(3)}:${[...p.plain.pos].reduce((a, v) => a + v, 0).toFixed(3)}`).join('|');
  const deckBB = (m) => { let lo = Infinity, hi = -Infinity; for (const p of deckOf(m)) { lo = Math.min(lo, p.props.bbox.mn[2]); hi = Math.max(hi, p.props.bbox.mx[2]); } return [lo, hi]; };
  for (const [name, mk] of [['tab frame 73 towers', () => rec('fp73')], ['313 hoop', () => rec('313')], ['313 rail-on lip', () => lipRec()], ['tab frame 73 hood + no frame', () => rec('fp73', { cover: 'hood', frame: false })]]) {
    const rN = mk(); rN.shk.span = 'none';
    const rOff = mk(); rOff.shk.on = false; // the same bed with no shocks at all
    const rOn = mk();
    const c = derive(rN), g = c.shk;
    yes(`none ${name}: solid, nothing to cut`, g.solid && !g.need && g.openings.length === 0, `wouldCut ${g.wouldCut}`);
    const mN = buildModel(rN, { clearance: false }), mOff = buildModel(rOff, { clearance: false }), mOn = buildModel(rOn, { clearance: false });
    yes(`none ${name}: deck identical to the no-shock deck (no notch, walls, hood, framing, stands)`, deckSig(mN) === deckSig(mOff));
    yes(`none ${name}: deck height unchanged`, derive(rN).deck.topZ === derive(rOff).deck.topZ && derive(rN).deck.topZ === derive(rOn).deck.topZ && deckBB(mN)[0] === deckBB(mOff)[0], `${deckBB(mN)} vs ${deckBB(mOff)}`);
    yes(`none ${name}: no shock features`, !(mN.features || []).some((f) => /^shock /.test(f.name)), (mN.features || []).filter((f) => /^shock /.test(f.name)).map((f) => f.name).join(','));
    yes(`none ${name}: same part list as no shocks`, mN.parts.map((p) => p.name).join() === mOff.parts.map((p) => p.name).join());
    yes(`none ${name}: watertight`, mN.parts.every((p) => p.watertight));
    const w = mN.checks.find((q) => q.id === 'shkSolidHit');
    yes(`none ${name}: warning (not bad) when the keep-out reaches the deck`, w && w.level === 'warn' && /Raise the deck, move the top eye, or turn openings back on\./.test(w.msg), w ? w.msg.slice(0, 110) : 'none');
    yes(`none ${name}: nothing blocks export because of the deck`, !mN.checks.some((q) => q.level === 'bad' && /^shk/.test(q.id) && /^Deck/.test(q.msg)), mN.checks.filter((q) => q.level === 'bad').map((q) => q.msg.slice(0, 40)).join(' | '));
    yes(`none ${name}: info check says openings are off`, ids(mN).has('shkSolid') && !ids(mN).has('shkCut'));
    // the PDF: openings row, no cut-out rows, the warning printed
    const rep = JSON.stringify(buildReport(mN, rN));
    yes(`none ${name}: PDF says None (solid deck), no cut-out sizes`, rep.includes('None (solid deck)') && !/"Cut-out 1"|"Hood 1"|"Pocket 1"/.test(rep));
    yes(`none ${name}: PDF prints the warning`, rep.includes('WARNING: Shock hits the deck'));
  }
  // the warning clears when the shock is moved so it fits
  const rLow = rec('313', { kind: 'tower', z: -30, towerAbove: 0, od: 10, loDz: -30, span: 'none' }), mLow = buildModel(rLow, { clearance: false });
  yes('none, low shock: no warning, shocks clear', !ids(mLow).has('shkSolidHit') && ids(mLow).has('shkOk'), [...ids(mLow)].filter((i) => /^shk/.test(i)).join(','));
  yes('none, low shock: PDF has no warning', !JSON.stringify(buildReport(mLow, rLow)).includes('WARNING: Shock'));
  // another part that hits a shock is still reported (the deck warning does not hide it)
  { const r = rec('fp73', { span: 'none' }); const m = buildModel(r, { clearance: false }); const on = buildModel(rec('fp73'), { clearance: false });
    const otherOn = on.checks.find((q) => q.id === 'shkHit' && !/^Deck/.test(q.msg));
    if (otherOn) yes('none: a non-deck part that hits is still a shock hit', ids(m).has('shkHit'), otherOn.msg.slice(0, 60)); }
  // switching back: Over the shock / framing choices are kept
  { const r = rec('fp73', { cover: 'hood', frame: false }); r.shk.span = 'none'; const n = normalizeRecipe(r); yes('none keeps cover/frame values', n.shk.cover === 'hood' && n.shk.frame === false);
    n.shk.span = 'side'; const g = derive(n).shk; yes('back to One per shock: hood again', g.need && g.mode === 'hood' && !g.across); }
  // saved settings and links: 'none' survives, old recipes without it open as before
  { const r = rec('fp73', { span: 'none' }); yes('design link keeps span none', decodeRecipe(encodeRecipe(r)).shk.span === 'none');
    yes('set ID changes with none', setId(r) !== setId(rec('fp73', { span: 'side' })));
    const old = JSON.parse(JSON.stringify(rec('fp73'))); delete old.shk.span; const g = derive(normalizeRecipe(old)).shk; yes('old recipe (no span): openings as before', g.need && !g.solid && g.span === 'auto'); }
}

// v0.25.1 Cut-out size = Length × width (Shock_Cutout_Length_Width_Spec.md)
{
  const fx = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'shock-cutout-313.recipe.json'), 'utf8'));
  const auto = normalizeRecipe(fx), ga = derive(auto).shk, wb = derive(auto).wb;
  yes('manual: a saved design loads as From the shock', auto.shk.size === 'auto' && !ga.manual);
  eq('manual: saved design keeps its set ID', setId(auto), 'FBb5t37r');
  const man = normalizeRecipe(fx); Object.assign(man.shk, { size: 'manual', cutL: 64, cutW: 40.5, cutX: 18, cutY: 58.25 });
  const gm = derive(man).shk;
  yes('manual: same openings as the auto ones it was filled from', gm.manual && gm.openings.length === 2 && gm.openings.every((o, i) => o.cut.every((v, k) => Math.abs(v - ga.openings[i].cut[k]) < 1e-6)), gm.openings.map((o) => o.cut.map((v) => v.toFixed(1)).join(' ')).join(' | '));
  yes('manual: no shock solids', gm.caps.length === 0 && gm.boxes.length === 0);
  yes('manual: set ID counts the typed hole', setId(man) !== setId(auto));
  const m = buildModel(man, { clearance: false });
  yes('manual: no shock checks against the shock', ![...ids(m)].some((i) => /^shk(Hit|Near|Ok|SolidHit)$/.test(i)), [...ids(m)].filter((i) => /^shk/.test(i)).join(','));
  yes('manual: info check says sized by hand', m.checks.some((q) => q.id === 'shkCut' && /sized by hand/.test(q.msg)));
  yes('manual: every part watertight', m.parts.every((p) => p.watertight));
  yes('manual: report shows the typed size', JSON.stringify(buildReport(m, man)).includes('64.0 × 40.5'));
  // placement: centre and size land where typed (away from the deck edges)
  const r2 = normalizeRecipe(fx); Object.assign(r2.shk, { size: 'manual', cutL: 30, cutW: 20, cutX: 20, cutY: 35, span: 'side' }); const g2 = derive(r2).shk;
  const L2 = g2.openings.find((o) => o.side === 1), R2 = g2.openings.find((o) => o.side === -1);
  yes('manual: left hole where typed', L2 && Math.abs(L2.cut[0] + wb - 5) < 1e-6 && Math.abs(L2.cut[1] + wb - 35) < 1e-6 && Math.abs(L2.cut[2] - 25) < 1e-6 && Math.abs(L2.cut[3] - 45) < 1e-6, L2 && L2.cut.join(' '));
  yes('manual: right hole mirrored', R2 && Math.abs(R2.cut[2] + 45) < 1e-6 && Math.abs(R2.cut[3] + 25) < 1e-6);
  // across: one opening centred on the centreline, full width
  Object.assign(r2.shk, { span: 'across', cutW: 60 }); const g3 = derive(r2).shk;
  yes('manual across: one opening, ±30', g3.openings.length === 1 && g3.across && Math.abs(g3.openings[0].cut[2] + 30) < 1e-6 && Math.abs(g3.openings[0].cut[3] - 30) < 1e-6);
  // auto on a hoop: across; on towers with a thin web between the holes: merged
  Object.assign(r2.shk, { span: 'auto', kind: 'hoop', cutW: 20 }); yes('manual auto, hoop: across', derive(r2).shk.across);
  Object.assign(r2.shk, { kind: 'tower', cutY: 12, cutW: 20 }); const g4 = derive(r2).shk; yes('manual auto, thin web: merged across', g4.across && g4.openings.length === 1);
  // deck-edge rule (D6): a hole near the side edge opens onto it
  Object.assign(r2.shk, { span: 'side', cutY: 70, cutW: 14 }); const g5 = derive(r2).shk; yes('manual: near the side edge opens onto it', g5.openings.every((o) => o.open.out || o.open.outR));
  // hood (D7): top = deck top + hood height
  Object.assign(r2.shk, { cutY: 35, cutW: 20, cover: 'hood', hoodH: 12 }); const c6 = derive(r2), g6 = c6.shk; eq('manual hood: top = deck top + 12', g6.hoodTop - c6.deck.topZ, 12, 1e-6); yes('manual hood: mode hood', g6.mode === 'hood');
  yes('manual hood: every part watertight', buildModel(r2, { clearance: false }).parts.every((p) => p.watertight));
  // off the deck: nothing cut, an info check
  Object.assign(r2.shk, { cover: 'open', cutX: -200 }); const m7 = buildModel(r2, { clearance: false }); yes('manual off the deck: nothing cut', !m7.ctx.shk.need && ids(m7).has('shkOff'));
  // none: solid, no shock checks
  Object.assign(r2.shk, { cutX: 20, span: 'none' }); const m8 = buildModel(r2, { clearance: false }); yes('manual none: solid, no shock check', m8.ctx.shk.solid && !ids(m8).has('shkSolidHit') && !ids(m8).has('shkOk'));
  // link round trip
  yes('manual: design link keeps the typed hole', (() => { const d = normalizeRecipe(decodeRecipe(encodeRecipe(man))).shk; return d.size === 'manual' && d.cutL === 64 && d.cutY === 58.25; })());
}
console.log(bad ? `${bad} shock checks FAILED` : 'all shock checks pass');
process.exit(bad ? 1 : 0);
