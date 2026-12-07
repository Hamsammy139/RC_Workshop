// Golden values from the spec (§15). Run: node test/golden.mjs
import { derive, departureAngle, defaultRecipe } from '../../src/flatbed/kernel.js';
let fail = 0;
const eq = (name, got, want, tol = 0.05) => { const ok = Math.abs(got - want) <= tol; if (!ok) fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${typeof got === 'number' ? got.toFixed(2) : got} (want ${want})`); };
const R = 60.35;
for (const [a, h, want] of [[100, 30, 18.39], [120, 45, 22.63], [80, 40, 32.71], [70, 62, 60.88], [40, 60, 90]]) eq(`departure a=${a} h=${h}`, departureAngle(a, h, R), want, 0.02);
const ctx = derive(defaultRecipe());
let zmax = -1e9, zUnder = -1e9, ymin = 1e9;
for (const { p, pts } of ctx.sweepPts.rear) for (const q of pts) { zmax = Math.max(zmax, q[2]); if (Math.abs(q[1]) < 98) zUnder = Math.max(zUnder, q[2]); if (p.side === 1) ymin = Math.min(ymin, q[1]); }
eq('sweep max z', zmax, 139.6, 0.2);
eq('sweep max z under 196 deck', zUnder, 135.8, 0.3);
eq('sweep innermost y', ymin, 65.1, 0.3);
eq('deck top (low)', ctx.deck.topZ, 76);
eq('deck length', ctx.deck.len, 200);
eq('rail centreline', ctx.rail.cl, 40.25);
const asa = derive({ ...defaultRecipe(), print: { ...defaultRecipe().print, material: 'ASA' } });
eq('saddle inner width (ASA)', asa.rail.outside + 2 * asa.fit, 83.7);
const z = ctx.zones[0]; console.log('zone', JSON.stringify(Object.fromEntries(Object.entries(z).map(([k, v]) => [k, typeof v === 'number' ? +v.toFixed(2) : v]))));
const clr = derive({ ...defaultRecipe(), deck: { ...defaultRecipe().deck, heightMode: 'clear' } });
console.log('clear-mode deck top', clr.deck.topZ.toFixed(1));
// ---- v0.2 ----
const { rackProfile } = await import('../../src/flatbed/kernel.js');
const area = (L) => { let t = 0; for (let i = 0; i < L.length; i++) { const p = L[i], q = L[(i + 1) % L.length]; t += p[0] * q[1] - q[0] * p[1]; } return t / 2; };
const g = { w: 196, z0: 76, zTop: 191, P: 6, corner: 'square' };
const sq = area(rackProfile(g, {}).outer);
eq('rack square outline area', sq, 196 * 115, 0.01);
eq('rack angled 45°/20 area', area(rackProfile({ ...g, corner: 'angled' }, { cornerAngle: 45, cornerSize: 20 }).outer), sq - 2 * (0.5 * 20 * 20), 0.01);
eq('rack rounded R20 area', area(rackProfile({ ...g, corner: 'rounded' }, { cornerR: 20 }).outer), sq - 2 * (400 - 15 * 0.5 * 400 * Math.sin(Math.PI / 30)), 0.01); // arc drawn as 15 chords per quarter
for (const [h, want] of [[10, 9.1], [15, 14.0], [20, 19.2], [30, 30.4], [40, 42.0], [50, 53.2]]) eq(`flap departure ground ${h}`, departureAngle(67.6, h, R), want, 0.06);
const r250 = defaultRecipe(); r250.deck.len = 250; r250.clr.boxFwd = 'toRack';
const { buildModel } = await import('../../src/flatbed/assemble.js');
const m250 = buildModel(r250, { clearance: false, texture: false });
const fwd = m250.features.filter((f) => f.name === 'compartment' && f.bb[2] > 0).sort((a, b) => b.bb[1] - a.bb[1])[0];
eq('forward box to rack on 250 deck', fwd.bb[1] - fwd.bb[0], 83.0, 0.2);
const rf = defaultRecipe(); rf.clr.mode = 'flat'; rf.clr.flatHeight = 'clear';
eq('flat deck clear height', derive(rf).deck.topZ, 151.3, 0.1);
const rn = defaultRecipe(); rn.clr.mode = 'flat';
eq('flat deck notched height', derive(rn).deck.topZ, 76, 0.01);
const rfl = defaultRecipe(); rfl.rear.flapL.on = true; const fl = derive(rfl).flaps;
eq('flaps: both sides from the left settings', fl.length, 2, 0);
eq('flap auto width (tire + 6)', fl[0].w, 51, 0.01);
// ---- v0.3 (body-styles spec §8, with the as-built numbers from its status block) ----
const { applyStyle } = await import('../../src/flatbed/kernel.js');
const styled = (s, f) => { const r = applyStyle(defaultRecipe(), s).recipe; if (f) f(r); return r; };
const quick = (r) => buildModel(r, { clearance: false, texture: false });
eq('inch(24) at 1/10', ctx.inch(24), 60.96, 0.001);
eq('inch(24) at 1/8', derive({ ...defaultRecipe(), veh: { ...defaultRecipe().veh, scale: 8 } }).inch(24), 76.2, 0.001);
const cs = derive(styled('service')), sv = cs.svc;
eq('service: compartment inner wall y (tire sweep − gap)', sv.innerY, 58.9, 0.1);
eq('service: compartment depth', sv.depth, 39.1, 0.1);
eq('service: top = max(beltline, tub top)', sv.topZ, Math.max(cs.cab.winBot, sv.autoTop), 0.001);
eq('service: top z', sv.topZ, 142.1, 0.1);
eq('service: front bottom = top − 36 in', sv.frontBottom, sv.topZ - cs.inch(36), 0.001);
eq('service: rear bottom = top − 27 in', sv.rearBottom, sv.topZ - cs.inch(27), 0.001);
eq('service: floor width', 2 * cs.deck.fHalf, 117.4, 0.1);
const nRear = (oh) => quick(styled('service', (r) => { r.deck.rearOH = oh; })).features.filter((f) => f.name === 'rear compartment').length;
eq('service: no rear compartments at rearOH 40', nRear(40), 0, 0);
eq('service: rear compartments at rearOH 100', nRear(100), 2, 0);
const ck = derive(styled('skirted'));
eq('skirted: side skirt 20 in', ck.skirt.depth, ck.inch(20), 0.001);
eq('skirted: rear skirt 14 in', ck.skirt.rearDepth, ck.inch(14), 0.001);
eq('skirted: skirt bottom z', ck.skirt.zB, 97.5, 0.05);
eq('skirted: cab width (default)', ck.deck.w, 196, 0.001);
eq('skirted: tire-covering width (track + tire + 2 × gap)', derive(styled('skirted', (r) => { r.skirt.wMode = 'tires'; })).deck.w, 275, 0.001);
const mk = quick(styled('skirted'));
const gn = mk.features.find((f) => /goose/i.test(f.name));
eq('gooseneck ball x (5 mm ahead of the axle)', (gn.bb[0] + gn.bb[1]) / 2, -308, 0.01);
const box = mk.features.find((f) => f.name === 'skirt toolbox' && f.bb[2] > 0), arch = mk.features.find((f) => f.name === 'wheel arch' && f.bb[2] > 0);
eq('skirted: toolbox ahead of the arch (deck front → arch front)', box.bb[1] - arch.bb[1], 94.5, 0.2);
eq('skirted: no rear skirt box at rearOH 40', mk.features.filter((f) => f.name === 'skirt toolbox').length, 2, 0);
eq('skirted: rear skirt box at rearOH 100', quick(styled('skirted', (r) => { r.deck.rearOH = 100; })).features.filter((f) => f.name === 'skirt toolbox').length, 4, 0);
const sideH = (m) => { const f = m.features.find((q) => q.name === 'stake side'); return f.bb[5] - f.bb[4]; };
eq('stake: side height on the low deck (≈ 43 in)', sideH(quick(styled('stake'))), 110.1, 0.2);
const mStakeClear = quick(styled('stake', (r) => { r.deck.heightMode = 'clear'; }));
eq('stake: clear deck reports the short-side trade-off', mStakeClear.checks.filter((c) => /only 35 mm/.test(c.msg)).length, 1, 0);
const lad = quick(styled('service')).dims.find((d) => d.id === 'ladderH');
eq('ladder rack on service body: rails 5 mm over the roof, within 21–31 in', +lad.label.split(' ')[1], 63, 0.5);
const screws = (attach, fix) => { const r = defaultRecipe(); r.rack.attach = attach; r.rack.hiddenFix = fix; const m = quick(r); return { m, b: m.bom.filter((b) => /rack/.test(b.what) && b.kind === 'screw') }; };
eq('hidden bolts, self-tapping: M3×12', screws('hidden', 'selfTap').b[0].len, 12, 0);
eq('hidden bolts, heat-set inserts: M3×8', screws('hidden', 'insert').b[0].len, 8, 0);
eq('hidden bolts: no tab screws', screws('hidden', 'selfTap').b.filter((b) => /tabs/.test(b.what)).length, 0, 0);
eq('tabs + hidden bolts: both sets', screws('both', 'selfTap').b.length, 2, 0);
const vol = (m, n) => m.parts.find((p) => p.name === n).props.volume;
const vTab = vol(screws('bolts', 'selfTap').m, 'rack'), vHid = vol(screws('hidden', 'selfTap').m, 'rack'), vIns = vol(screws('hidden', 'insert').m, 'rack');
eq('self-tapping keeps the post size (rack loses only the tabs and pilot)', vHid < vTab ? 1 : 0, 1, 0);
eq('heat-set inserts: post foot grows only with inserts', screws('hidden', 'insert').m.checks.filter((c) => c.id === 'hiddenFoot').length, 1, 0);
const ow = (L, R, link) => { const r = defaultRecipe(); r.clr.overWheelL = L; r.clr.overWheelR = R; r.clr.overWheelLink = link; return derive(r).clr.side; };
const s1 = ow('box', 'none', false);
eq('over-wheel: left box, right cut-out', (s1[1].kind === 'box' ? 1 : 0) + (s1[-1].kind !== 'box' ? 1 : 0), 2, 0);
const s2 = ow('none', 'box', true);
eq('over-wheel: linked right follows left', (s2[1].kind !== 'box' ? 1 : 0) + (s2[-1].kind !== 'box' ? 1 : 0), 2, 0);
// ---- v0.4: rear skirt corners, wheel position, welds ----
{
  const fs = await import('fs');
  const { decodeRecipe, normalizeRecipe } = await import('../../src/flatbed/kernel.js');
  const W = await import('../../src/flatbed/weld.js');
  const { buildCoupon } = await import('../../src/flatbed/assemble.js');
  const { checkWatertight, meshProps } = await import('../../src/flatbed/csg.js');
  const user = () => normalizeRecipe(decodeRecipe(fs.readFileSync(new URL('./fixtures/work-flatbed-313.link.txt', import.meta.url), 'utf8').trim()));
  // rear skirt corners on the attached design link (skirted hauler, 250 deck, low notched deck)
  const mu = buildModel(user(), { clearance: false });
  const sk = mu.parts.filter((p) => p.part.startsWith('skirt_'));
  eq('wrap: side pieces behind the arches join the rear skirt (3 skirt parts)', sk.length, 3, 0);
  eq('wrap: rear skirt is one watertight part reaching the arch', sk.find((p) => p.name === 'skirt_rear').props.bbox.mx[0], -378.16, 0.05);
  const ms = buildModel({ ...user(), skirt: { ...user().skirt, rearCorners: 'separate' } }, { clearance: false });
  eq('separate: v0.3 parts come back (5 skirt parts)', ms.parts.filter((p) => p.part.startsWith('skirt_')).length, 5, 0);
  eq('separate: sliver warning', ms.checks.filter((c) => c.id === 'skirtSliver' && c.level === 'warn').length, 1, 0);
  eq('wrap: departure not worse than v0.3', mu.metrics.departure - ms.metrics.departure >= -0.01 ? 1 : 0, 1, 0);
  const ml = buildModel({ ...user(), deck: { ...user().deck, len: 330 } }, { clearance: false });
  eq('wrap falls back to lap past 80 mm', ml.checks.filter((c) => c.id === 'skirtWrapLap').length, 1, 0);
  // wheel position
  const w = mu.metrics.wheelPos;
  eq('wheel: bed front → rear tire', w.bedToTire, 99.65, 0.01);
  eq('wheel: bed front → wheel opening', w.bedToOpening, 94.84, 0.02);
  eq('wheel: rear tire → deck end', w.tireToDeck, 29.65, 0.01);
  eq('wheel: rear tire → receiver', w.tireToRear, 42.45, 0.02);
  eq('wheel: wheel opening → deck end', w.openingToDeck, 24.84, 0.02);
  eq('wheel: sum = deck length', w.bedToTire + w.tireLen + w.tireToDeck, 250, 0.001);
  const wd = buildModel(defaultRecipe(), { clearance: false, texture: false }).metrics.wheelPos;
  eq('wheel: default deck ends 20.35 ahead of the tire back', wd.tireToDeck, -20.35, 0.01);
  eq('wheel: default sum = deck length', wd.bedToTire + wd.tireLen + wd.tireToDeck, 200, 0.001);
  // weld scale and stitching
  const c0 = derive(defaultRecipe());
  eq('inch(2) at 1/10', c0.inch(2), 5.08, 0.001);
  eq('inch(6) at 1/10', c0.inch(6), 15.24, 0.001);
  const cfg = W.weldConfig({ ...c0, r: { ...c0.r, weld: { ...c0.r.weld, on: true } } });
  const seam = { id: 't', kind: 'fillet', cls: 'edge', path: [[0, 0, 0], [200, 0, 0]], n: [[0, 0, 1], [0, -1, 0]], group: 'deck' };
  const look = W.seamLook(cfg, seam), pt = W.patternIntervals(seam, { ...look, d: 0 }, cfg, 200, 1);
  eq('stitch 2-6 on a 200 mm seam: count', pt.count, 14, 0);
  eq('stitch 2-6 on a 200 mm seam: evened pitch', pt.pitchEven, 14.99, 0.01);
  // fillet section: polygon area of one ring vs. the exact shape (triangle + parabolic crown)
  const acc = new W.MeshAcc(), cfg1 = { ...cfg, full: false, rippleDepth: 0 }, lk = { ...look, skill: 1, d: 0 };
  W.beadRun(acc, seam, lk, cfg1, { s0: 0, s1: 200, e0: 'flat', e1: 'flat' }, 7, null);
  const vol = meshProps(acc.mesh()).volume / 200;
  const leg = lk.width, chord = leg * Math.SQRT2, crown = lk.crown * leg, sink = 0.05 * (leg + leg) + 0.05 * 0.05 * 1.5;
  const exact = leg * leg / 2 + (2 / 3) * chord * crown;
  console.log(`     fillet leg ${leg.toFixed(2)}: section ${vol.toFixed(3)} mm² (exact ${exact.toFixed(3)} + sink ≈ ${(sink).toFixed(3)})`);
  eq('fillet section within 2 % of exact (+ sink)', Math.abs(vol - (exact + sink)) / exact < 0.02 ? 1 : 0, 1, 0);
  // determinism and isolation
  const rw = defaultRecipe(); rw.weld.on = true;
  const hm = (m) => { let h = 2166136261 >>> 0; for (const v of m.pos) { h ^= Math.round(v * 1000) | 0; h = Math.imul(h, 16777619) >>> 0; } return h; };
  const w1 = buildModel(rw, { clearance: false, fullWelds: true }), w2 = buildModel(rw, { clearance: false, fullWelds: true });
  const deckW = (m) => hm(m.parts.find((p) => p.name === 'deck').weld), rackW = (m) => hm(m.parts.find((p) => p.name === 'rack').weld);
  eq('welds: same recipe + seed → identical beads', deckW(w1) === deckW(w2) ? 1 : 0, 1, 0);
  const rs = JSON.parse(JSON.stringify(rw)); rs.weld.groups.rack.skill = 0.2;
  const w3 = buildModel(rs, { clearance: false, fullWelds: true });
  eq('welds: rack skill leaves the deck beads alone', deckW(w3) === deckW(w1) ? 1 : 0, 1, 0);
  eq('welds: rack skill changes the rack beads', rackW(w3) !== rackW(w1) ? 1 : 0, 1, 0);
  const rd = JSON.parse(JSON.stringify(rw)); rd.weld.seed = 2;
  eq('welds: a new seed changes the look', deckW(buildModel(rd, { clearance: false, fullWelds: true })) !== deckW(w1) ? 1 : 0, 1, 0);
  const plainOff = buildModel(defaultRecipe(), { clearance: false }).parts.map((p) => hm(p.plain)).join(), plainOn = w1.parts.map((p) => hm(p.plain)).join();
  eq('welds never touch the part solids (plain meshes identical)', plainOff === plainOn ? 1 : 0, 1, 0);
  eq('welds: every part watertight with beads', w1.parts.every((p) => p.watertight) ? 1 : 0, 1, 0);
  const grams = w1.metrics.welds.grams; console.log(`     default flatbed, Production: ${(w1.metrics.welds.len / 1000).toFixed(2)} m of bead, ${w1.metrics.welds.tris} triangles, ${grams.toFixed(2)} g`);
  eq('welds: default flatbed bead mass under 4 g', grams < 4 ? 1 : 0, 1, 0);
  // split halves meet at the cut plane (user design: deck splits at a cross-member)
  const ru = user(); ru.weld.on = true; const mw = buildModel(ru, { clearance: false });
  const cut = mw.parts.find((p) => p.name === 'deck_1of2').cuts.find((c) => c.axis === 'x').at;
  const ends = mw.parts.filter((p) => p.part === 'deck').map((p) => { let best = Infinity; const P = p.weld.pos; for (let i = 0; i < P.length; i += 3) best = Math.min(best, Math.abs(P[i] - cut)); return best; });
  console.log(`     split at x ${cut.toFixed(2)}: nearest bead ${ends.map((e) => e.toFixed(2)).join(' / ')} mm from the cut`);
  eq('split: no bead crosses or touches the cut plane', ends.every((e) => e >= 0.09) ? 1 : 0, 1, 0);
  const ru2 = user(); ru2.weld.on = true; ru2.weld.pattern = 'continuous'; ru2.weld.look = 'custom';
  const ends2 = buildModel(ru2, { clearance: false }).parts.filter((p) => p.part === 'deck').map((p) => { let best = Infinity; const P = p.weld.pos; for (let i = 0; i < P.length; i += 3) best = Math.min(best, Math.abs(P[i] - cut)); return best; });
  eq('split, continuous beads: both halves stop 0.1–0.7 mm short of the cut', ends2.every((e) => e >= 0.09 && e <= 0.7) ? 1 : 0, 1, 0);
  // test coupon
  const cp = buildCoupon(defaultRecipe()), co = cp.parts[0];
  eq('coupon: 60 × 34 plate', co.props.bbox.mx[0] - co.props.bbox.mn[0], 60, 0.001);
  eq('coupon: watertight', co.watertight ? 1 : 0, 1, 0);
  eq('coupon: 3 strips × (2 fillets + flat + outside + tube + plug)', co.weld && checkWatertight(co.weld.idx, co.weld.pos.length / 3).open === 0 ? 1 : 0, 1, 0);
}
// ---- v0.5: flat-plate presets, between-rail tabs, bed cage (v0.6.4: cross brace removed) ----
{
  const K = await import('../../src/flatbed/kernel.js'), { buildModel } = await import('../../src/flatbed/assemble.js'), { setId } = await import('../../src/flatbed/export.js');
  const { CAGE_STYLES } = await import('../../src/flatbed/cage.js');
  const a = K.defaultRecipe(); K.applyChassis(a, 'fp73', { bed: true });
  const ca = K.derive(a);
  eq('fp73: rails 73 / 3', ca.rail.inside + ca.rail.t / 100, 73.03, 1e-9);
  eq('fp73: mount style inboard', a.mnt.style === 'inboard' ? 1 : 0, 1, 0);
  eq('fp73: deck seated on the rails (62 + 3.5)', ca.deck.topZ, 65.5, 1e-9);
  eq('fp73: frame grows to the tab depth (under = rail top − 10.4)', ca.deck.under, 51.6, 1e-9);
  eq('fp73: tab faces at rail inside − fit (PLA)', ca.tab.face, 36.25, 1e-9);
  eq('fp73: sills just inboard of the rails', ca.rail.sillY, 33.25, 1e-9);
  eq('fp73: hole pitch 45', ca.tab.holes[0] - ca.tab.holes[1], 45, 1e-9);
  eq('fp73: auto pattern 34.8 behind the deck front', ca.deck.xF - ca.tab.x1, 34.8, 1e-9);
  eq('fp73: M3×12 through 3 mm rails', ca.tab.screw.L, 12, 0);
  const ma = buildModel(a, { clearance: false });
  eq('fp73: every part watertight', ma.parts.every((p) => p.watertight) ? 1 : 0, 1, 0);
  eq('fp73: 4 side screws in the BOM', ma.bom.filter((b) => /between-rail/.test(b.what)).reduce((t, b) => t + b.qty, 0), 4, 0);
  const b = K.defaultRecipe(); K.applyChassis(b, 'fp71l', { bed: true });
  const cb = K.derive(b), mb = buildModel(b, { clearance: false });
  eq('fp71l: rails 71, wheelbase 322', cb.rail.inside + cb.wb / 1000, 71.322, 1e-9);
  eq('fp71l: between-rail tabs (v0.6.4, cross brace removed)', b.mnt.style === 'inboard' && !mb.parts.some((p) => p.name === 'brace') ? 1 : 0, 1, 0);
  eq('fp71l: tab pitch 45, 6.4 below the top', (cb.tab.holes[0] - cb.tab.holes[1]) + cb.tab.drop / 100, 45.064, 1e-9);
  eq('fp71l: tab faces at rail inside − fit (PLA)', cb.tab.face, 35.25, 1e-9);
  eq('fp71l: every part watertight', mb.parts.every((p) => p.watertight) ? 1 : 0, 1, 0);
  // v0.6.4: a recipe saved with the cross brace loads with between-rail tabs and says so
  const old = K.defaultRecipe(); K.applyChassis(old, 'fp71l'); old.mnt.style = 'brace'; Object.assign(old.tab, { pitch: 24, drop: 4, braceLen: 40 });
  const on = K.normalizeRecipe(JSON.parse(JSON.stringify(old)));
  eq('old brace recipe → between-rail tabs at the tab defaults', on.mnt.style === 'inboard' && on.tab.pitch === 45 && on.tab.drop === 6.4 && !('braceLen' in on.tab) ? 1 : 0, 1, 0);
  eq('…with a migration note', K.lastMigrations.some((q) => q.id === 'braceRemoved') ? 1 : 0, 1, 0);
  eq('…and builds watertight', buildModel(on, { clearance: false }).parts.every((p) => p.watertight) ? 1 : 0, 1, 0);
  K.normalizeRecipe(K.defaultRecipe()); eq('a normal recipe has no migration note', K.lastMigrations.length, 0, 0);
  // v0.6.4: the default long tab-frame build (the owner's design link) loads when a 71 mm tab frame is picked with { build }
  { const fs = await import('fs');
    const link = K.normalizeRecipe(K.decodeRecipe(fs.readFileSync(new URL('./fixtures/tabframe-long-default.link.txt', import.meta.url), 'utf8').trim()));
    for (const k of ['fp71', 'fp71l', 'fp71s']) {
      const v = K.defaultRecipe(); v.print.printer = 'S1'; K.applyChassis(v, k, { build: true });
      const same = Object.keys(K.BUILDS.vr.recipe).filter((q) => q !== 'shk' && q !== 'tab').every((q) => JSON.stringify(v[q]) === JSON.stringify(link[q]));
      eq(`${k}: default long tab-frame build = the design link (all but chassis)`, same ? 1 : 0, 1, 0);
      eq(`${k}: chassis from the preset, print kept`, v.veh.wb === K.PRESETS.chassis[k].wb && v.rail.h === K.PRESETS.chassis[k].h && v.print.printer === 'S1' ? 1 : 0, 1, 0);
      eq(`${k}: shock geometry follows the frame, cut-outs on`, v.shk.on && v.shk.x === K.PRESETS.shocks[k].x ? 1 : 0, 1, 0);
    }
    const v = K.defaultRecipe(); K.applyChassis(v, 'fp71l', { build: true }); const mv = buildModel(v, { clearance: false });
    eq('long tab-frame build: every part watertight', mv.parts.every((p) => p.watertight) ? 1 : 0, 1, 0);
    eq('long tab-frame build: no bad check', mv.checks.filter((c) => c.level === 'bad').length, 0, 0);
    const lr = JSON.parse(JSON.stringify(link)); K.applyChassis(lr, 'fp71l'); lr.rail.t = 3.3; lr.rail.h = 15; lr.veh.preset = 'custom';
    eq('link with its own rails keeps its set ID', setId(K.normalizeRecipe(lr)) === setId(link) ? 1 : 0, 1, 0);
    const p3 = K.defaultRecipe(); K.applyChassis(p3, 'fp73', { build: true });
    eq('frames without a build ignore { build }', p3.body.style === 'flatbed' ? 1 : 0, 1, 0);
  }
  const o = K.defaultRecipe(); K.applyChassis(o, '324');
  eq('older presets keep rail saddles', o.mnt.style === 'saddle' ? 1 : 0, 1, 0);
  const v4 = K.defaultRecipe(); const v4id = setId(v4); const v4b = K.normalizeRecipe(JSON.parse(JSON.stringify(v4))); delete v4b.cage; delete v4b.tab;
  eq('v0.4 recipes keep their set id', setId(K.normalizeRecipe(v4b)) === v4id ? 1 : 0, 1, 0);
  // every cage style builds closed on the reference flat deck
  for (const st of CAGE_STYLES) {
    const r = K.defaultRecipe(); K.applyChassis(r, 'fp73', { bed: true }); r.rack.on = false; r.clr.mode = 'flat'; r.boxes = []; r.cage.on = true; r.cage.style = st; r.cage.lightTab = true;
    const m = buildModel(r, { clearance: false }), cg = m.parts.find((p) => p.name === 'cage');
    eq(`cage ${st}: watertight, no bad checks`, cg && cg.watertight && !m.checks.some((c) => c.level === 'bad') ? 1 : 0, 1, 0);
  }
  const rr = K.defaultRecipe(); K.applyChassis(rr, 'fp73', { bed: true });
  eq('randomizer: same seed, same cage', JSON.stringify(K.randomizeCage(rr, 4242)) === JSON.stringify(K.randomizeCage(rr, 4242)) ? 1 : 0, 1, 0);
  let okAll = 1; for (let sd = 1; sd <= 25; sd++) { const c = K.randomizeCage(rr, sd); if (K.cageIssues(K.derive({ ...rr, cage: c })).some((q) => q.level === 'bad')) okAll = 0; }
  eq('randomizer: 25 seeds, none with a bad check', okAll, 1, 0);
  rr.cage.style = 'double'; rr.cage.H = 80; rr.cage.locks = ['style', 'H'];
  const lk = K.randomizeCage(rr, 77); eq('randomizer: locked style and height kept', lk.style === 'double' && lk.H === 80 ? 1 : 0, 1, 0);
  const cx = K.defaultRecipe(); K.applyChassis(cx, 'fp73', { bed: true }); cx.cage.on = true;
  const mx = buildModel(cx, { clearance: false }), box = mx.features.find((f) => f.name === 'crossbox'), cgp = mx.parts.find((p) => p.name === 'cage');
  eq('cage stands behind the crossbox', cgp.props.bbox.mx[0] < box.bb[0] ? 1 : 0, 1, 0);
  const rp = K.defaultRecipe(); rp.cage.on = true; rp.cage.asRack = 'replace';
  eq('hoop replaces the rack: no rack part', buildModel(rp, { clearance: false }).parts.some((p) => p.name === 'rack') ? 0 : 1, 1, 0);
}
// ---- v0.5.1: cage feet land where a screw can go (notched decks, side rail, rails, reliefs) ----
{
  const fs = await import('fs');
  const K = await import('../../src/flatbed/kernel.js');
  const { cageGraph, cageFeet, CAGE_STYLES, rng, CAGE_FOOT } = await import('../../src/flatbed/cage.js');
  const { buildModel } = await import('../../src/flatbed/assemble.js');
  const link = () => K.normalizeRecipe(K.decodeRecipe(fs.readFileSync(new URL('./fixtures/cage-notch-tower.link.txt', import.meta.url), 'utf8').trim()));
  // the reported recipe: notched deck (framed cut-outs, both sides), side rail on, randomized spare-tower cage (seed 63148)
  const u = link(), cu = K.derive(u).cage;
  eq('reported link: rear feet were in the wheel cut-out', cu.snap.before[2].some((q) => q.id === 'wheel') && cu.snap.before[3].some((q) => q.id === 'wheel') ? 1 : 0, 1, 0);
  eq('reported link: every foot on a screwable spot', cu.footFaults.every((q) => !q.length) ? 1 : 0, 1, 0);
  eq('reported link: rear feet width 129 → 106', cu.p.Wr, 106, 0.01);
  eq('reported link: front feet clear of the side rail (|y| + boss ≤ deck half − rail)', Math.abs(cu.feetW[0][1]) + cu.bosses.fr[0] + CAGE_FOOT.gap <= K.derive(u).deck.fHalf - 2.4 + 1e-6 ? 1 : 0, 1, 0);
  const u0 = link(); u0.cage.footSnap = false; const iss = K.cageIssues(K.derive(u0));
  eq('snap off: the cut-out feet are reported bad', iss.filter((q) => q.id === 'cageFootSite' && q.level === 'bad').length, 2, 0);
  const mu = buildModel(u, { clearance: false });
  eq('reported link: no bad cage check, cage watertight', !mu.checks.some((c) => c.level === 'bad') && mu.parts.find((p) => p.name === 'cage').watertight ? 1 : 0, 1, 0);
  // site map basics on the reported deck
  const ctx = K.derive(u), mp = ctx.cage.map, z = ctx.zones[0];
  eq('site: middle of the deck is good', mp.faults(-300, 0, 5).length, 0, 0);
  eq('site: inside the wheel cut-out is bad', mp.faults(z.axleX, z.yIn + 3, 5).some((q) => q.id === 'wheel') ? 1 : 0, 1, 0);
  eq('site: on the raised side rail is bad', mp.faults(-200, ctx.deck.fHalf - 3, 5).some((q) => q.id === 'lip' || q.id === 'edge') ? 1 : 0, 1, 0);
  eq('site: over a frame rail is bad', mp.faults(-300, ctx.rail.cl, 5).some((q) => q.id === 'rail') ? 1 : 0, 1, 0);
  eq('site: over a saddle is bad', mp.faults(ctx.mnt.stations[0], 10, 5).some((q) => q.id === 'saddle') ? 1 : 0, 1, 0);
  // the fast foot list matches the graph's
  let same = 1;
  for (let sd = 1; sd <= 120; sd++) {
    const r = K.defaultRecipe(); if (rng(sd)() < 0.5) K.applyChassis(r, 'fp73', { bed: true });
    r.cage = K.randomizeCage(r, sd); r.cage.style = CAGE_STYLES[sd % 7]; r.cage.hoopBrace = ['X', '/', 'V', 'none'][sd % 4];
    const p = K.derive(r).cage.p, a = cageGraph(p).feet, b = cageFeet(p);
    if (a.length !== b.length || a.some((q, i) => Math.hypot(q[0] - b[i][0], q[1] - b[i][1]) > 1e-6)) same = 0; // v0.6.6: the graph's feet sit at the ball centre (z), cageFeet on the deck
  }
  eq('cageFeet matches cageGraph feet (120 cages)', same, 1, 0);
  // randomized cages on notched and tubbed decks: every foot screwable
  let good = 1;
  for (let sd = 1; sd <= 30; sd++) {
    const r = link(); r.clr.mode = ['notch', 'tubs', 'flat'][sd % 3]; r.clr.overWheelL = ['none', 'auto', 'box'][sd % 3];
    r.cage = K.randomizeCage(r, sd * 31); r.cage.on = true;
    if (K.derive(r).cage.footFaults.some((q) => q.length)) good = 0;
  }
  eq('randomizer on notched / tubbed decks: 30 seeds, every foot screwable', good, 1, 0);
  // the randomizer writes snapped widths back, so the panel shows what is built
  const rz = link(); rz.cage = K.randomizeCage(rz, 63148); const cz = K.derive(rz).cage;
  eq('randomizer: settled cage needs no snap or keeps a whole-cage move', !cz.snap || cz.snap.moves.every((m) => m.k === 'shift' || !(m.k in rz.cage)) ? 1 : 0, 1, 0);
  // stake pockets give way to a foot
  const sp = K.defaultRecipe(); sp.stakes.pockets = true; sp.cage.on = true; sp.cage.style = 'chase'; sp.cage.L = 120;
  const ms = buildModel(sp, { clearance: false }), pk = ms.anchors.pockets || [], fw = ms.ctx.cage.feetW;
  eq('stake pockets clear of the feet', pk.every((q) => fw.every((f) => Math.hypot(Math.max(q.x - 3 - f[0], 0, f[0] - q.x - 3), Math.max(Math.min(q.y0, q.y1) - f[1], 0, f[1] - Math.max(q.y0, q.y1))) >= 5)) ? 1 : 0, 1, 0);
}
// ---- v0.6: frame labels and measured values, rocker line, sliders, breakover, competition, open-frame printer ----
{
  const fs = await import('fs');
  const K = await import('../../src/flatbed/kernel.js');
  const { buildModel } = await import('../../src/flatbed/assemble.js');
  const { setId, bomText } = await import('../../src/flatbed/export.js');
  const has = (m, id, lvl) => m.checks.some((c) => c.id === id && (!lvl || c.level === lvl)) ? 1 : 0;
  // E6: labels changed, keys and file names didn't
  eq('fp73 label', K.PRESETS.chassis.fp73.label === 'Tab frame 73 · 317.5' ? 1 : 0, 1, 0);
  eq('fp71 / fp71l / fp71s labels', [K.PRESETS.chassis.fp71.label, K.PRESETS.chassis.fp71l.label, K.PRESETS.chassis.fp71s.label].join('|') === 'Tab frame 71 · 318|Tab frame 71 · 322|Tab frame 71 · 322 (stamped)' ? 1 : 0, 1, 0);
  const ids = ['fp73', 'fp71', 'fp71l', 'fp71s'].map((k) => { const r = K.defaultRecipe(); K.applyChassis(r, k); return setId(K.normalizeRecipe(r)); });
  const keep = { fp73: K.PRESETS.chassis.fp73.label }; K.PRESETS.chassis.fp73.label = 'something else';
  { const r = K.defaultRecipe(); K.applyChassis(r, 'fp73'); eq('labels never feed the set ID', setId(K.normalizeRecipe(r)) === ids[0] ? 1 : 0, 1, 0); }
  K.PRESETS.chassis.fp73.label = keep.fp73;
  // E7: measured values
  const rm = K.defaultRecipe(); K.applyChassis(rm, 'fp73');
  eq('fp73 estimates 5 values', K.estimatedItems(rm).length, 5, 0);
  eq('frameEstimated info on a fresh fp73', has(buildModel(rm, { clearance: false }), 'frameEstimated', 'info'), 1, 0);
  const auto = K.derive(rm).tab.holes[0];
  K.setMeasured(rm, 'tabAt', 190); K.setMeasured(rm, 'railT', 2.9); K.setMeasured(rm, 'track', 196); K.setMeasured(rm, 'railH', 24); K.setMeasured(rm, 'frameTop', 58);
  const cm = K.derive(rm);
  eq('measured tab position moves hole 1 to −WB + 190', cm.tab.holes[0], -317.5 + 190, 1e-9);
  eq('…and away from the auto spot', Math.abs(cm.tab.holes[0] - auto) > 1 ? 1 : 0, 1, 0);
  eq('measured rail thickness / track / rail height / frame top', [cm.rail.t, cm.tire.trackHalf * 2, cm.rail.h, cm.rail.top].join(',') === '2.9,196,24,58' ? 1 : 0, 1, 0);
  eq('nothing left estimated', K.estimatedItems(rm).length, 0, 0);
  const re = K.defaultRecipe(); K.applyChassis(re, 'fp73'); re.frame = JSON.parse(JSON.stringify(rm.frame)); K.applyChassis(re, 'fp73');
  eq('re-picking the preset re-applies the measurements', K.derive(re).tab.at, 190, 1e-9);
  const rb = K.defaultRecipe(); K.applyChassis(rb, 'fp71l'); rb.frame.meas.fp71l = { braceOff: 0.5, railT: 3.1 };
  const rbn = K.normalizeRecipe(JSON.parse(JSON.stringify(rb)));
  eq('v0.6.4: an old measured brace offset is dropped, other values kept', !('braceOff' in rbn.frame.meas.fp71l) && rbn.frame.meas.fp71l.railT === 3.1 ? 1 : 0, 1, 0);
  eq('measured values survive normalize', JSON.stringify(K.normalizeRecipe(JSON.parse(JSON.stringify(rm))).frame) === JSON.stringify(rm.frame) ? 1 : 0, 1, 0);
  eq('BOM lists the measured frame', /measured tab position 190/.test(bomText(buildModel(rm, { clearance: false }), 'FBtest', '')) ? 1 : 0, 1, 0);
  // A4: body rocker line
  const sv = K.applyStyle(K.defaultRecipe(), 'service').recipe; const svBase = K.derive(sv).svc.frontBottom;
  sv.body.rockerZ = 52; const sv52 = K.derive(sv).svc.frontBottom;
  eq('rocker 52 lifts the service front bottom to max(52, top − 36 in)', sv52, Math.max(52, svBase), 1e-9);
  eq('rocker unset = cab rocker', K.derive(K.defaultRecipe()).body.rockerZ, 45, 0);
  // A3: slider link + envelope
  const linkS = fs.readFileSync(new URL('./fixtures/slider-S7ea3f9.cfg', import.meta.url), 'utf8').trim();
  const rs = K.fromSliderLink('file:///x.html#' + linkS, K.defaultRecipe());
  eq('slider link: rocker 45, slider 55 × 38 on', rs.body.rockerZ === 45 && rs.slider.on && rs.slider.len === 55 && rs.slider.w === 38 ? 1 : 0, 1, 0);
  const sg = K.derive(rs).slider;
  eq('slider centred between the axles', sg.at, 156.5, 1e-9);
  eq('slider envelope from the rail outside face', sg.yIn, 41.5, 1e-9);
  const legacy = 'file:///x.html#cfg=' + Buffer.from(JSON.stringify({ sliderLength: 200, sliderWidth: 30, railSpacing: 76, bodyRockerHeight: 50, taperSide: 'under' })).toString('base64');
  const rl2 = K.fromSliderLink(legacy, K.defaultRecipe());
  eq('old single-app slider link still imports', rl2.rail.inside === 76 && rl2.body.rockerZ === 50 && rl2.slider.len === 200 ? 1 : 0, 1, 0);
  const ru = K.defaultRecipe(); ru.slider = { ...K.defaultSlider(), on: true, len: 200 }; ru.boxes.push({ type: 'underbody', x: 156.5, len: 40, h: 32, w: null, side: 'both', door: 'panel', diamond: false, hollow: false, attach: 'separate' });
  const mu = buildModel(ru, { clearance: false });
  eq('sliderClash fires for a hand-placed underbody box in the slider', has(mu, 'sliderClash', 'bad'), 1, 0);
  eq('…and offers the fix', mu.checks.find((c) => c.id === 'sliderClash').fix ? 1 : 0, 1, 0);
  ru.boxes[ru.boxes.length - 1].x = null;
  const mu2 = buildModel(ru, { clearance: false });
  eq('an auto-placed underbody box moves clear of the slider', has(mu2, 'sliderClash'), 0, 0);
  // A2: breakover
  eq('breakover: symmetric point mid-wheelbase', K.breakoverAngle(-156.5, 45, 313, 60.35).total, 2 * K.departureAngle(156.5, 45, 60.35), 1e-9);
  eq('breakover golden 33.9°', K.breakoverAngle(-156.5, 45, 313, 60.35).total, 33.93, 0.01);
  const md = buildModel(K.defaultRecipe(), { clearance: false });
  console.log(`     default flatbed breakover ${md.metrics.breakover.angle.toFixed(2)}° (${md.metrics.breakover.part})`);
  eq('default flatbed breakover recorded (saddle cheeks at z 44)', md.metrics.breakover.angle, 33.32, 0.05);
  const mbs = buildModel(ru, { clearance: false });
  eq('sliders count for breakover', mbs.metrics.breakover.withSliders && mbs.metrics.breakover.part === 'slider' ? 1 : 0, 1, 0);
  const svm = buildModel(K.applyStyle(K.defaultRecipe(), 'service').recipe, { clearance: false });
  console.log(`     service body breakover ${svm.metrics.breakover.angle.toFixed(2)}° (${svm.metrics.breakover.part})`);
  eq('service body: breakover no better than the plain flatbed (it hangs lower)', svm.metrics.breakover.angle <= md.metrics.breakover.angle + 1e-9 ? 1 : 0, 1, 0);
  // A1: competition
  const rc = K.defaultRecipe(); rc.comp.on = true;
  let mc = buildModel(rc, { clearance: false });
  eq('120.7 tire with Class 2 on: info, not red', has(mc, 'compTire', 'info'), 1, 0);
  rc.veh.tireDia = 121; mc = buildModel(rc, { clearance: false });
  eq('121.0 tire: red', has(mc, 'compTire', 'bad'), 1, 0);
  rc.veh.tireDia = 120.7; rc.veh.rearSteer = true; mc = buildModel(rc, { clearance: false });
  eq('rear steer in Class 2: red with a fix', has(mc, 'compRearSteer', 'bad') && mc.checks.find((c) => c.id === 'compRearSteer').fix ? 1 : 0, 1, 0);
  rc.veh.rearSteer = false; rc.comp.tireInsideBed = true; rc.rear.bumper = 'none'; rc.rear.receiver = false; rc.rear.plate = false; mc = buildModel(rc, { clearance: false });
  const cb = mc.checks.find((c) => c.id === 'compBedRear');
  eq('tire past the bed on the 200 deck: warn', cb && cb.level === 'warn' ? 1 : 0, 1, 0);
  eq('…naming how far (the rub rail counts as the rearmost part)', cb ? +cb.msg.match(/sticks out ([\d.]+)/)[1] : 0, -mc.metrics.wheelPos.tireToRear, 0.051);
  const roff = K.defaultRecipe(); roff.veh.tireDia = 130;
  eq('competition off: no comp checks', buildModel(roff, { clearance: false }).checks.some((c) => /^comp/.test(c.id)) ? 0 : 1, 1, 0);
  // A7: open-frame printer
  const rp = K.defaultRecipe(); rp.print.printer = 'S1'; rp.print.material = 'ASA';
  eq('S1 + ASA: warn', has(buildModel(rp, { clearance: false }), 'openFrameMaterial', 'warn'), 1, 0);
  rp.print.printer = 'P2S'; eq('P2S + ASA: none', has(buildModel(rp, { clearance: false }), 'openFrameMaterial'), 0, 0);
  rp.print.printer = 'S1'; rp.print.material = 'PLA'; rp.rack.material = 'PC';
  eq('S1 + a PC rack (deck PLA): warn', has(buildModel(rp, { clearance: false }), 'openFrameMaterial', 'warn'), 1, 0);
  rp.rack.material = 'inherit'; eq('S1 + PLA: none', has(buildModel(rp, { clearance: false }), 'openFrameMaterial'), 0, 0);
  // new blocks at their defaults don't touch file names
  eq('v0.6 defaults keep the default set ID', setId(K.defaultRecipe()) === setId(K.normalizeRecipe({ ...K.defaultRecipe(), frame: undefined, slider: undefined, comp: undefined })) ? 1 : 0, 1, 0);
}
console.log(fail ? `${fail} FAILED` : 'all golden values pass');
process.exit(fail ? 1 : 0);
