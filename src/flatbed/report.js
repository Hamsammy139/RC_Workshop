// report.js — v0.6.4 measurement report: every number the build already worked out, gathered into plain JSON for the
// measurement PDF (pdf.js). Pure: nothing is recomputed from the geometry, values are copied from the model, so the PDF
// can never disagree with the app. Works on a live model or on the worker's serialised one (no functions needed).
import { APP_NAME, PRESETS, MEAS_FIELDS, STYLE_LABELS, SHK_LABEL, estimatedItems, shockEstimated, defaultExp } from './kernel.js';
import { partFileName } from './export.js';
// v0.36.0: + oriLabel
import { GROUPS, oriLabel } from './assemble.js';

const fin = (v) => typeof v === 'number' && Number.isFinite(v);
export const fmt1 = (v) => (fin(v) ? (Math.round(v * 10 + (v >= 0 ? 1e-9 : -1e-9)) / 10).toFixed(1).replace(/^-0\.0$/, '0.0') : '—');
const fmt2 = (v) => (fin(v) ? (Math.round(v * 100) / 100).toFixed(2) : '—');
const fmtAng = (v) => (fin(v) ? `${fmt1(v)}°` : '—');
// one value: v (number or text), unit, est (a preset estimate, not calipered), s (formatted)
function V(v, unit = 'mm', est = false, s = null) {
  const txt = s != null ? s : typeof v === 'number' ? (unit === '°' ? fmtAng(v) : unit === 'g' ? (fin(v) ? `${Math.round(v)}` : '—') : fmt1(v)) : v == null ? '—' : String(v);
  return { v, unit, est: !!est, s: txt };
}
const kv = (k, v, unit, est, s, note) => ({ k, ...V(v, unit, est, s), note: note || null });
const PRINTERS = [['P2S', [256, 256, 256]], ['S1', [220, 220, 270]]];
function fits(sz, bed, margin = 4) { // same rule as the build (assemble.fitsBed)
  const [bx, by, bz] = bed;
  if (sz[2] > bz) return null;
  if (sz[0] <= bx - margin && sz[1] <= by - margin) return 'as laid out';
  if (sz[1] <= bx - margin && sz[0] <= by - margin) return 'turned 90°';
  return null;
}
const LEVELS = ['bad', 'warn', 'info', 'ok'];
const STEP_LABEL = { vehicle: 'Vehicle', cab: 'Cab', deck: 'Deck', clearance: 'Clearance', mounts: 'Mounts', rack: 'Rack', cage: 'Cage', extras: 'Extras', print: 'Print' };

export function buildReport(model, recipe, opt = {}) {
  const ctx = model.ctx, r = recipe || ctx.r, d = ctx.deck, T = ctx.tire, rl = ctx.rail, wb = ctx.wb, m = model.metrics || {};
  const exp = { ...defaultExp(), ...(r.exp || {}) };
  const setId = opt.setId || 'FB';
  const pre = PRESETS.chassis[r.veh.preset];
  const frameEst = new Set(pre && pre.est ? estimatedItems(r) : []);
  const shkEst = new Set(r.shk && r.shk.on && r.shk.size !== 'manual' ? shockEstimated(r) : []); // v0.25.1: none when sized by hand
  const ax = (x) => x + wb; // world x → mm forward of the rear axle
  const meta = {
    app: APP_NAME, version: opt.appVersion || '', setId, name: r.name || '', date: opt.date || '', paper: exp.paper,
    style: STYLE_LABELS[(r.body && r.body.style) || 'flatbed'] || r.body.style, frame: pre ? pre.label : 'Custom chassis', frameKey: r.veh.preset,
    link: opt.link || '', title: `Flatbed measurements ${setId}`,
  };

  // ---------- summary ----------
  const screws = (model.bom || []).filter((b) => b.kind === 'screw').reduce((t, b) => t + (+b.qty || 0), 0);
  const parts = model.parts || [];
  const fitP = (k) => parts.every((p) => fits(p.printSize, PRINTERS.find((q) => q[0] === k)[1]));
  const clrAt = m.clr && m.clr.minAt;
  const key = [
    kv('Deck length × width', d.len, 'mm', false, `${fmt1(d.len)} × ${fmt1(d.w)}`),
    kv('Deck top (from the ground)', d.topZ),
    kv('Deck underside (frame bottom)', d.under),
    kv('Plate thickness', d.plateT),
    kv('Rear axle → deck front / deck end', ax(d.xF), 'mm', false, `${fmt1(ax(d.xF))} / ${fmt1(ax(d.xR))}`, 'x from the rear axle: − = behind it'),
    kv('Cab gap', fin(m.cabGap) ? m.cabGap : ctx.cab.gap, 'mm', false, null, fin(m.cabGap) ? 'measured on the built parts' : 'as set'),
    kv('Departure angle', m.departure, '°', false, m.departure >= 89.99 ? '90° (tire-limited)' : null, m.depPart ? `limited by ${m.depPart}` : null),
    kv('Breakover angle', m.breakover && m.breakover.at ? m.breakover.angle : null, '°', false, null, m.breakover && m.breakover.part ? `limited by ${m.breakover.part}` : null),
    kv('Tire clearance (minimum)', fin(m.minClear) ? m.minClear : null, 'mm', false, fin(m.minClear) ? null : 'not sampled', clrAt ? `at x ${fmt1(ax(clrAt[0]))}, y ${fmt1(clrAt[1])}, z ${fmt1(clrAt[2])}` : null),
    kv('Mass (estimate)', m.mass, 'g', false, null, `3 perimeters + ${r.print.infill}% infill`),
    kv('Centre of mass', m.cg ? ax(m.cg[0]) : null, 'mm', false, m.cg ? `${fmt1(ax(m.cg[0]))} fwd of the rear axle, z ${fmt1(m.cg[2])}` : null),
    kv('Fits a 256 / 220 bed', null, '', false, `${fitP('P2S') ? 'yes' : 'no'} / ${fitP('S1') ? 'yes' : 'no'}`, `${parts.length} part${parts.length === 1 ? '' : 's'}`),
    kv('Screws', screws, 'pcs', false, String(screws)),
  ];
  const estList = [];
  for (const k of frameEst) estList.push(MEAS_FIELDS[k] ? MEAS_FIELDS[k].short : k);
  for (const k of shkEst) estList.push(`shock ${SHK_LABEL[k] || k}`);
  const counts = Object.fromEntries(LEVELS.map((l) => [l, (model.checks || []).filter((c) => c.level === l).length]));
  const summary = { key, est: estList, counts, attention: (model.checks || []).filter((c) => c.level === 'bad' || c.level === 'warn').map((c) => ({ level: c.level, step: c.step, msg: c.msg })) };

  // ---------- vehicle and chassis ----------
  const fe = (k) => frameEst.has(k);
  const vehicle = [
    kv('Chassis preset', null, '', false, meta.frame),
    kv('Wheelbase', wb),
    kv('Track', T.trackHalf * 2, 'mm', fe('track')),
    kv('Tire Ø × width', T.R * 2, 'mm', false, `${fmt1(T.R * 2)} × ${fmt1(T.W)}`),
    kv('Bump allowance / articulation / steer', T.bump, 'mm', false, `${fmt1(T.bump)} mm / ${fmt1(T.articUse)}° / ${fmt1(T.steer)}°`),
    kv('Rail inside / outside', rl.inside, 'mm', false, `${fmt1(rl.inside)} / ${fmt1(rl.outside)}`),
    kv('Rail thickness', rl.t, 'mm', fe('railT')),
    kv('Rail height', rl.h, 'mm', fe('railH')),
    kv('Rail top / bottom (from the ground)', rl.top, 'mm', fe('frameTop'), `${fmt1(rl.top)} / ${fmt1(rl.bot)}`),
    kv('Rail centrelines', rl.cl, 'mm', false, `±${fmt1(rl.cl)}`),
  ];
  if (ctx.body && ctx.body.rockerSet) vehicle.push(kv('Body rocker line', ctx.body.rockerZ));
  if (ctx.slider) vehicle.push(kv('Rock sliders', ctx.slider.len, 'mm', false, `${fmt1(ctx.slider.len)} × ${fmt1(ctx.slider.w)}, centred ${fmt1(ctx.slider.at)} fwd of the rear axle, z ${fmt1(ctx.slider.z0)}–${fmt1(ctx.slider.zBody)}`));

  // ---------- mounts ----------
  const mounts = [], aj = ctx.adj || {};
  const mstyle = { saddle: 'Rail saddles', 'saddle+magnets': 'Saddles + magnets', posts: 'Body posts', magnets: 'Magnets', inboard: 'Between-rail tabs' }[ctx.mnt.style] || ctx.mnt.style;
  mounts.push(kv('Mount style', null, '', false, mstyle));
  if (ctx.tab) {
    const t = ctx.tab;
    mounts.push(kv('Tab hole positions (fwd of the rear axle)', t.holes[0], 'mm', fe('tabAt'), t.holes.map((x) => fmt1(ax(x))).join(', '), t.atAuto != null && r.tab.at == null ? 'placed from the deck front (auto)' : null));
    mounts.push(kv('Hole pitch / count per side', t.pitch, 'mm', false, `${fmt1(t.pitch)} / ${t.count}`));
    mounts.push(kv('Screw below the rail top', t.drop));
    mounts.push(kv('Pilot Ø × depth (in the tab)', t.pilot, 'mm', false, `${fmt2(t.pilot)} × ${fmt1(t.depth)}`));
    mounts.push(kv('Tab faces (between)', 2 * t.face, 'mm', false, null, `rail inside ${fmt1(rl.inside)} − 2 × ${fmt2(ctx.fit)} fit`));
    mounts.push(kv('Tab length / reach / hang', t.blockLen, 'mm', false, `${fmt1(t.blockLen)} / ${fmt1(t.reach)} / ${fmt1(t.hang)}`));
    if (t.locators) mounts.push(kv('Locators: ahead of hole 1 / length / thickness', t.locAhead, 'mm', false, `${fmt1(t.locAhead)} / ${fmt1(t.locLen)} / ${fmt1(t.locT)}`));
    if (t.reliefs && t.reliefs.length) mounts.push(kv('Rail-top reliefs (from the pattern, + rearward)', null, '', false, t.reliefs.map((q) => `${fmt1(q[0])}…${fmt1(q[1])}`).join(', ')));
    if (t.screw) mounts.push(kv('Frame screws', t.screw.L, 'mm', false, `M3 × ${t.screw.L ?? '?'} (${fmt1(rl.t)} rail + ${fmt1(t.screw.eng)} thread)`));
  } else if (ctx.mnt.stations && ctx.mnt.stations.length) {
    mounts.push(kv('Stations (fwd of the rear axle)', ax(ctx.mnt.stations[0]), 'mm', false, ctx.mnt.stations.map((x) => fmt1(ax(x))).join(', ')));
    if (ctx.mnt.style.includes('saddle')) {
      mounts.push(kv('Saddle length / wall / cheek drop', ctx.mnt.lenEff, 'mm', false, `${fmt1(ctx.mnt.lenEff)} / ${fmt1(ctx.mnt.wall)} / ${fmt1(ctx.mnt.cheekEff)}`));
      mounts.push(kv('Cheek bolt height (from the ground)', ctx.mnt.boltZ, 'mm', false, null, `${fmt1(rl.top - ctx.mnt.boltZ)} below the rail top, M${ctx.mnt.bolt}, Ø${fmt2(ctx.mnt.clearD)} in the saddle`));
      mounts.push(kv('Saddle inside width', rl.outside + 2 * ctx.fit));
    }
    if (ctx.mnt.style === 'posts') mounts.push(kv('Body-post hole Ø', ctx.mnt.postD));
    if (ctx.mnt.style.includes('magnets')) mounts.push(kv('Magnet Ø × thickness', ctx.mnt.magD, 'mm', false, `${fmt1(ctx.mnt.magD)} × ${fmt1(ctx.mnt.magT)}`));
  }
  if (aj.on) {
    mounts.push(kv('Extra rail-hole positions', null, '', false, `${aj.mode === 'grid' ? 'grid' : 'in line'}: bed moves ${aj.bs.map((b) => (b > 0 ? '+' : '') + fmt1(b)).join(', ')} mm${aj.mode === 'grid' ? `; rows lift ${aj.lifts.map(fmt1).join(', ')} mm` : ''}`, `${aj.n} hole positions per bracket hole`));
    if (aj.mode === 'grid' && aj.shims) mounts.push(kv('Lift shims', null, '', false, aj.lifts.slice(1).map((l) => `${fmt1(l)} mm`).join(', ')));
  }
  if (r.rail.holes && r.rail.holes.length) mounts.push(kv('Rail holes entered (fwd of the rear axle)', null, '', false, r.rail.holes.map((h) => fmt1(+h)).join(', ')));
  else mounts.push(kv('Rail holes entered', null, '', false, 'none: drill to the rail template'));

  // ---------- wheel position chain (v0.3.1) ----------
  const wp = m.wheelPos || null, wheel = [];
  if (wp) {
    wheel.push(kv('Bed front → front of the rear tire', wp.bedToTire));
    wheel.push(kv('Rear tire length (sweep)', wp.tireLen));
    wheel.push(kv('Rear tire back → deck end', wp.tireToDeck, 'mm', false, wp.tireToDeck >= 0 ? fmt1(wp.tireToDeck) : `deck ends ${fmt1(-wp.tireToDeck)} ahead of the tire back`));
    if (wp.rearMost != null) wheel.push(kv(`Rear tire back → rearmost point (${wp.rearMostPart})`, wp.tireToRear, 'mm', false, wp.tireToRear >= 0 ? fmt1(wp.tireToRear) : `it ends ${fmt1(-wp.tireToRear)} ahead of the tire back`));
    if (wp.bedToOpening != null) wheel.push(kv('Bed front → wheel opening', wp.bedToOpening));
    if (wp.openingToDeck != null) wheel.push(kv('Wheel opening → deck end', wp.openingToDeck));
    wheel.push(kv('Rear axle → deck front / deck end', wp.axleToFront, 'mm', false, `${fmt1(wp.axleToFront)} / ${fmt1(wp.axleToEnd)}`));
    const sum = wp.bedToTire + wp.tireLen + wp.tireToDeck;
    wheel.push(kv('Check: bed → tire + tire + tire → end', sum, 'mm', false, `${fmt1(wp.bedToTire)} + ${fmt1(wp.tireLen)} + ${fmt1(wp.tireToDeck)} = ${fmt1(sum)} (deck ${fmt1(d.len)})`));
  }

  // ---------- rear shocks (v0.6.3) ----------
  const shocks = [], g = ctx.shk;
  if (r.shk && r.shk.on && g) {
    const se = (k) => shkEst.has(k);
    shocks.push(kv('Kind', null, '', false, g.kind === 'hoop' ? 'hoop across the frame' : 'towers on the rails'));
    if (g.manual) {
      // v0.25.1 Cut-out size = Length × width: the typed hole; the shock eyes are not used
      shocks.push(kv('Cut-out size', null, '', false, 'length × width (by hand; the shocks are not checked)'));
      shocks.push(kv('Size', g.cutL, 'mm', false, `${fmt1(g.cutL)} × ${fmt1(g.cutW)}`));
      shocks.push(kv('Centre', g.cutX, 'mm', false, `${fmt1(g.cutX)} fwd of the rear axle${g.across ? ', on the centreline' : `, ${fmt1(g.cutY)} out (mirrored)`}`));
    } else {
      shocks.push(kv('Top eye: fwd of the rear axle', g.x, 'mm', se('x')));
      shocks.push(kv('Top eye: out from the centreline', g.y, 'mm', se('y')));
      shocks.push(kv('Top eye: above the rail top', g.z, 'mm', se('z')));
      shocks.push(kv('Lower eye: fore/aft of the axle', g.loDx, 'mm', se('loDx')));
      shocks.push(kv('Lower eye: out from the centreline', g.loY, 'mm', se('loY')));
      shocks.push(kv('Lower eye: above the axle', g.loDz, 'mm', se('loDz')));
      shocks.push(kv('Spring OD / gap', g.od, 'mm', false, `${fmt1(g.od)} / ${fmt1(g.gap)}`));
      if (g.len) shocks.push(kv('Eye to eye: bump / ride / droop', g.len.ride, 'mm', false, `${fmt1(g.len.bump)} / ${fmt1(g.len.ride)} / ${fmt1(g.len.droop)}`));
      shocks.push(kv('Shock tops reach (from the ground)', g.zTop, 'mm', false, null, `deck top ${fmt1(d.topZ)}`));
    }
    if (g.manual && g.solid) shocks.push(kv('Openings', null, '', false, 'None (solid deck)'));
    else if (g.manual && !g.need) shocks.push(kv('Openings', null, '', false, 'none: the cut-out is off the deck'));
    else if (g.solid) {
      // v0.6.8: openings off. No opening sizes; the interference warning when the keep-out reaches the deck
      shocks.push(kv('Openings', null, '', false, 'None (solid deck)'));
      const hit = (model.checks || []).find((c) => c.id === 'shkSolidHit');
      shocks.push(kv('Deck vs shocks', null, '', false, hit ? `WARNING: ${hit.msg}` : g.wouldCut ? 'the shocks reach above the deck underside but clear the deck by the gap' : `the shocks stay ${fmt1(g.clearBelow)} mm under the deck`));
    }
    else if (g.need) for (const [i, o] of (g.openings || []).entries()) {
      const x0 = Math.max(o.cut[0], d.xR), x1 = Math.min(o.cut[1], d.xF), y0 = Math.max(o.cut[2], -d.fHalf), y1 = Math.min(o.cut[3], d.fHalf);
      shocks.push(kv(`${g.mode === 'hood' ? 'Hood' : g.mode === 'pocket' ? 'Pocket' : 'Cut-out'} ${i + 1}`, x1 - x0, 'mm', false, `${fmt1(x1 - x0)} × ${fmt1(y1 - y0)}, x ${fmt1(ax(x0))}…${fmt1(ax(x1))} fwd of the rear axle, y ${fmt1(y0)}…${fmt1(y1)}`));
    }
    else shocks.push(kv('Openings', null, '', false, `none: the shocks stay ${fmt1(g.clearBelow)} mm under the deck`));
    if (g.mode === 'hood' && fin(g.hoodTop)) shocks.push(kv('Hood top (from the ground)', g.hoodTop));
  }

  // ---------- holes ----------
  const hc = ctx.mat.holeComp;
  const holes = (model.holes || []).map((h) => {
    const nominal = h.type === 'pilot' || h.type === 'dowel' || h.mod === 'split' ? null : Math.max(0, h.d - hc);
    return { part: h.label || h.piece, piece: h.piece, name: h.name || `Ø${fmt1(h.d)} hole`, x: ax(h.c[0]), y: h.c[1], z: h.c[2], axis: h.axis, d: h.d, dNom: nominal, type: h.type || (h.stage === 5 ? 'through' : h.h <= 1.2 ? 'recess' : 'hole'), depth: h.h, fastener: h.fastener || '' };
  }).sort((a, b) => (a.piece < b.piece ? -1 : a.piece > b.piece ? 1 : a.x - b.x || b.y - a.y || a.z - b.z));
  holes.forEach((h, i) => { h.id = `H${i + 1}`; });
  // rail holes to drill (through the frame rails): tab screws or saddle cheek bolts, every extra position
  const railHoles = [];
  const xs = ctx.tab ? ctx.tab.holes : ctx.mnt.style.includes('saddle') ? ctx.mnt.stations || [] : [];
  const z0 = ctx.tab ? rl.top - ctx.tab.drop : ctx.mnt.boltZ;
  const drill = ctx.tab ? 3.2 : (+ctx.mnt.bolt || 3) + 0.2;
  for (const X of xs) for (const dx of aj.on ? aj.dxs : [0]) for (const lf of aj.on ? aj.lifts : [0]) railHoles.push({ id: `R${railHoles.length + 1}`, x: ax(X + dx), z: z0 - lf, below: rl.top - (z0 - lf), d: drill, main: dx === 0 && lf === 0, what: ctx.tab ? 'frame tab screw' : 'saddle cheek bolt' });

  // ---------- parts ----------
  const partRows = parts.map((p) => {
    const fn = opt.fileName ? opt.fileName(p) : partFileName(setId, p, model);
    const fP = fits(p.printSize, PRINTERS[0][1]), fS = fits(p.printSize, PRINTERS[1][1]);
    const piece = /_(\d+)of(\d+)$/.exec(p.name);
    const tris = p.mesh && p.mesh.idx ? p.mesh.idx.length / 3 : null;
    return { file: fn, label: p.label, group: (GROUPS[p.group] || { label: p.group }).label, ori: oriLabel(p.ori), size: p.printSize, fitsP2S: fP, fitsS1: fS, piece: piece ? `${piece[1]} of ${piece[2]}` : '', joint: piece ? (r.print.joint || 'butt') : '', grams: p.grams, volume: p.props ? p.props.volume : null, tris, watertight: !!p.watertight, welds: p.weld ? (r.weld.export === 'separate' ? 'separate' : 'merged') : '' };
  });

  // ---------- fit and joints ----------
  const mat = ctx.mat, fit = [];
  fit.push(kv('XY shrink compensation', mat.shrink, '%', false, `${fmt2(mat.shrink)} %`));
  fit.push(kv('Side fit clearance', ctx.fit, 'mm', false, fmt2(ctx.fit)));
  fit.push(kv('Hole compensation', hc, 'mm', false, `+${fmt2(hc)} on clearance holes and sockets`));
  fit.push(kv('Nozzle / line width / layer', +r.print.nozzle, 'mm', false, `${r.print.nozzle} / ${fmt2(ctx.lineW)} / ${r.print.layer}`));
  const splits = parts.filter((p) => /_\d+of\d+$/.test(p.name));
  if (splits.length) {
    const j = r.print.joint || 'butt';
    fit.push(kv('Split joints', null, '', false, j === 'pins' ? `Ø3 dowel pins, holes Ø${fmt2(3 + 2 * ctx.fit + hc)} × 9 in the sills` : j === 'dovetail' ? 'dovetail 12 mm, 10°' : 'butt, glued'));
  }
  if (r.rack && r.rack.on && ctx.rack) {
    const rk = r.rack;
    fit.push(kv('Rack', ctx.rack.w, 'mm', false, `${fmt1(ctx.rack.w)} wide × ${fmt1(ctx.rack.h)} tall × ${fmt1(ctx.rack.dep)} deep, lean ${fmt1(+rk.lean || 0)}°, printed ${rk.print === 'separate' ? 'separately' : 'with the deck'}`));
    if (rk.print === 'separate') {
      if (rk.attach === 'pegs' || rk.attach === 'both') fit.push(kv('Rack pegs / sockets', +rk.pegD, 'mm', false, `Ø${fmt1(+rk.pegD)} × ${fmt1(+rk.pegL)} pegs into Ø${fmt2(+rk.pegD + hc)} sockets`));
      if (rk.attach === 'hidden' || rk.attach === 'both') fit.push(kv('Hidden rack bolts', null, '', false, `${rk.hiddenFix === 'insert' ? 'heat-set inserts' : 'self-tapping'} M3, ${rk.hiddenHead} head, ${rk.hiddenPad ? 'pad under the plate' : 'no pad'}${rk.hiddenDowel ? ', centre dowel' : ''}`));
      if (rk.attach === 'bolts') fit.push(kv('Rack bolts', null, '', false, 'M3 down through the rack feet into Ø2.7 pilots'));
    }
  }
  const cg = ctx.cage;
  if (r.cage && r.cage.on && cg && cg.feetW) fit.push(kv('Cage feet (fwd of the rear axle, y)', null, '', false, cg.feetW.map((f) => `${fmt1(ax(f[0]))}, ${fmt1(f[1])}`).join(' · '), `M3 through Ø${fmt2(3.2 + hc)} deck holes, ${cg.p ? `Ø${cg.p.od} tube` : ''}`));
  for (const k of ctx.keepouts || []) fit.push(kv(`Keep-out "${k.name}"`, null, '', false, `${fmt1(k.s[0])} × ${fmt1(k.s[1])} × ${fmt1(k.s[2])} at ${fmt1(ax(k.c[0]))} fwd, y ${fmt1(k.c[1])}, z ${fmt1(k.c[2])} (${ctx.koMode === 'cut' ? 'cut through' : 'flagged'})`));
  const clrChecks = (model.checks || []).filter((c) => /^(tireOk|tireNear|tireHit|shkOk|shkNear|shkHit|shkClear|shkCut|shkSolid|shkSolidHit|cabGap)$/.test(c.id));
  for (const c of clrChecks) fit.push(kv(c.id.startsWith('tire') ? 'Tire sweep' : c.id === 'cabGap' ? 'Cab gap' : 'Rear shocks', null, '', false, c.msg));
  for (const f of ctx.flaps || []) if (f.ok) fit.push(kv(`Mud flap ${f.name}`, f.w, 'mm', false, `${fmt1(f.w)} × ${fmt1(f.h)} × ${f.t}, ${fmt1(f.ground)} off the ground, tab slot ${fmt2(f.t + 2 * f.fit)}`));

  // ---------- BOM and checks ----------
  const bom = (model.bom || []).map((b) => ({ kind: b.kind, qty: b.qty, size: b.size, len: b.len ?? null, what: b.what, math: b.math || '' }));
  const checks = (model.checks || []).map((c) => ({ step: c.step, stepLabel: STEP_LABEL[c.step] || c.step, level: c.level, msg: c.msg, fix: c.fix ? c.fix.label : '' }))
    .sort((a, b) => (Object.keys(STEP_LABEL).indexOf(a.step) - Object.keys(STEP_LABEL).indexOf(b.step)) || (LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level)));

  // ---------- recipe appendix ----------
  const recipeLines = [];
  const walk = (o, pre2) => {
    if (o == null || typeof o !== 'object') { recipeLines.push(`${pre2} = ${JSON.stringify(o)}`); return; }
    if (Array.isArray(o)) { if (!o.length || o.every((v) => v == null || typeof v !== 'object')) { recipeLines.push(`${pre2} = ${JSON.stringify(o)}`); return; } o.forEach((v, i) => walk(v, `${pre2}[${i}]`)); return; }
    const ks = Object.keys(o); if (!ks.length) { recipeLines.push(`${pre2} = {}`); return; }
    for (const k of ks) walk(o[k], pre2 ? `${pre2}.${k}` : k);
  };
  walk(r, '');

  return { meta, exp, summary, vehicle, mounts, wheel, shocks, holes, railHoles, parts: partRows, fit, bom, checks, recipeLines, units: 'mm unless noted' };
}
