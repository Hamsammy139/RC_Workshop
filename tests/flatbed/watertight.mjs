// Fuzz: random recipes across every range; every exported part must be watertight with positive volume.
// Run: node test/watertight.mjs [seed] [count]
import { buildModel } from '../../src/flatbed/assemble.js';
import { defaultRecipe, applyStyle, applyChassis, defaultTab, randomizeCage, setMeasured, defaultSlider } from '../../src/flatbed/kernel.js';
import { CAGE_STYLES } from '../../src/flatbed/cage.js';
let seed = +(process.argv[2] || 1); const N = +(process.argv[3] || 40);
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const rr = (a, b, st = 0.5) => Math.round((a + rnd() * (b - a)) / st) * st;
let fails = 0, worst = 0, weldN = 0, cageN = 0, sliderN = 0, adjN = 0, shkN = 0, frmN = 0, frmShell = 0; const styleCount = {};
const V03 = process.env.V02 !== '1'; // V02=1 runs the v0.2 option mix only
for (let i = 0; i < N; i++) {
  let r = defaultRecipe();
  r.veh.wb = rr(280, 340); r.veh.track = rr(200, 240); r.veh.tireDia = rr(100, 140, 0.1); r.veh.tireW = rr(35, 55, 0.5);
  r.veh.bump = rr(5, 25, 1); r.veh.artic = rr(10, 35, 1); r.veh.rearSteer = rnd() < 0.15;
  r.rail.inside = rr(60, 90); r.rail.t = rr(2, 4, 0.1); r.rail.top = rr(55, 75);
  r.cab.backX = rr(-175, -120); r.cab.gap = rr(2, 10); r.cab.preset = pick(['late60s', 'mid50s', 'late80s']);
  r.deck.w = rr(160, 230); r.deck.rearOH = rr(20, 90); r.deck.heightMode = pick(['low', 'low', 'clear', 'manual']); r.deck.topZ = rr(70, 160);
  r.deck.plateT = rr(2, 4, 0.1); r.deck.surface = pick(['diamond', 'planks', 'smooth']); r.deck.cornerR = rr(0, 8); r.deck.detailScale = rr(0.7, 1.5, 0.05);
  r.clr.mode = pick(['tubs', 'tubs', 'tubs', 'flat', 'flat', 'notch', 'fenders', 'none']); r.clr.flatHeight = pick(['notch', 'notch', 'clear']);
  r.clr.boxFwd = pick(['length', 'toRack', 'toRack', 'none']); r.clr.boxAft = pick(['length', 'toRear', 'none']); r.clr.boxLenFwd = rr(10, 60, 1); r.clr.boxLenAft = rr(10, 40, 1);
  if (rnd() < 0.3) r.clr.boxH = rr(40, 90); if (rnd() < 0.3) r.clr.boxDoors = Math.ceil(rnd() * 4);
  r.frm.edge.lip = pick(['auto', 'auto', 'on', 'off']); r.frm.edge.lipH = rr(2, 9); r.frm.edge.lipW = rr(1.2, 4, 0.1); r.frm.edge.lipFront = pick(['auto', 'on', 'off']); r.frm.edge.skirtTaper = rnd() < 0.4; r.frm.edge.notchFrame = rnd() < 0.85; r.clr.tubShape = pick(['box', 'box', 'round']); r.clr.tubAsBox = rnd() < 0.7; r.clr.gap = rr(2, 8);
  r.frm.xmemPitch = rr(25, 60, 1); r.frm.perimT = rr(1.2, 3, 0.1);
  r.mnt.style = pick(['saddle', 'saddle', 'saddle+magnets', 'posts', 'magnets']); r.mnt.x = [rr(110, 160, 1), rr(40, 90, 1)];
  r.rack.on = rnd() < 0.85; r.rack.print = pick(['separate', 'separate', 'integral']); r.rack.attach = pick(['bolts', 'pegs']);
  r.rack.style = pick(['slats', 'window', 'mesh', 'ladder', 'solid']); r.rack.lean = pick([0, 0, 6, 12]); r.rack.topBar = pick(['none', 'rect17', 'rect22', '5mm4']); r.rack.detailScale = rr(0.7, 1.6, 0.05);
  r.rack.corner = pick(['square', 'angled', 'rounded', 'angled', 'rounded']); r.rack.cornerAngle = rr(15, 75, 1); r.rack.cornerSize = rr(4, 60); r.rack.cornerR = rr(4, 70);
  r.boxes = [];
  if (rnd() < 0.6) r.boxes.push({ type: 'crossbox', x: null, len: rr(25, 50), h: rr(20, 40), w: null, side: 'both', door: 'panel', diamond: rnd() < 0.6, hollow: rnd() < 0.3, attach: pick(['integral', 'separate']) });
  if (rnd() < 0.4) r.boxes.push({ type: 'lowside', x: null, len: rr(30, 60), h: rr(12, 25), w: rr(15, 30), side: pick(['both', 'left']), door: 'panel', diamond: rnd() < 0.5, hollow: rnd() < 0.3, attach: pick(['integral', 'separate']) });
  if (rnd() < 0.4) r.boxes.push({ type: 'underbody', x: null, len: rr(30, 60), h: rr(15, 30), w: null, side: 'both', door: 'panel', diamond: false, hollow: false, attach: 'separate' });
  r.stakes.pockets = rnd() < 0.8; r.stakes.sides = pick(['none', 'stake']); r.stakes.rubRail = rnd() < 0.8; r.stakes.tiedowns = pick(['none', 'hooks']);
  r.rear.bumper = pick(['step', 'tube', 'none']); r.rear.receiver = rnd() < 0.7; r.rear.lights = pick(['5mm2', '3mm2', 'rect17', 'rect22', 'none']); r.rear.plate = rnd() < 0.6; r.rear.flapL.on = rnd() < 0.4; r.rear.flapLink = rnd() < 0.6; r.rear.flapR.on = rnd() < 0.7;
  for (const f of [r.rear.flapL, r.rear.flapR]) { f.ground = rr(5, 60); f.t = rr(0.8, 2.5, 0.1); f.gap = rr(2, 20); f.yOff = rr(-20, 20); f.cornerR = rr(0, 10); if (rnd() < 0.3) f.w = rr(20, 90); if (rnd() < 0.2) f.h = rr(10, 60); }
  r.print.printer = pick(['P2S', 'S1']); r.print.shrink = pick([null, 0.5, 0.2, 0.6]); // v0.24.0: was the material (its shrink)
  if (rnd() < 0.3) r.keepouts = [{ name: 'hoop', pos: [-r.veh.wb + rr(20, 60), rr(30, 50), rr(100, 140)], size: [30, 30, 60], mirror: true }];
  if (V03) {
    // v0.3: step 0 (per-side over-wheel boxes, hidden rack bolts) and the shared abilities on any style
    r.clr.overWheelL = pick(['auto', 'auto', 'box', 'none']); r.clr.overWheelLink = rnd() < 0.6; r.clr.overWheelR = pick(['auto', 'box', 'none']); r.clr.offClear = pick(['notch', 'notch', 'fender']);
    r.rack.attach = pick(['bolts', 'hidden', 'hidden', 'both', 'pegs']); r.rack.hiddenFix = pick(['selfTap', 'insert']); r.rack.hiddenHead = pick(['button', 'socket']); r.rack.hiddenPad = rnd() < 0.8; r.rack.hiddenDowel = rnd() < 0.4;
    r.rack.lights = pick(['none', 'none', 'round2', 'oval2', 'marker']);
    const fills = ['perforated', 'mesh', 'slots', 'louver', 'slats', 'solid', 'open'];
    if (rnd() < 0.3) { r.rack.style = 'bands'; const n = 1 + Math.floor(rnd() * 3); const hs = Array.from({ length: n }, () => 0.2 + rnd()); const t = hs.reduce((a, b) => a + b, 0); r.rack.bands = hs.map((h) => ({ h: h / t, fill: pick(fills) })); }
    if (rnd() < 0.3) r.rear.lights = pick(['oval', 'round', 'vertical']); r.rear.markers = rnd() < 0.3;
    if (rnd() < 0.25) { r.rear.gooseneck = pick(['ball', 'stowed']); r.rear.gnFwd = rr(-10, 20); }
    r.clr.archStyle = pick(['radius', 'radius', 'square', 'flared']);
    const style = pick(['flatbed', 'flatbed', 'service', 'skirted', 'open', 'dump', 'stake']);
    if (style !== 'flatbed') r = applyStyle(r, style).recipe;
    styleCount[style] = (styleCount[style] || 0) + 1;
    if (style === 'flatbed' && rnd() < 0.2) r.skirt.on = true;
    if (style === 'flatbed' && rnd() < 0.15) r.ladder.on = true;
    if (r.skirt.on) { r.skirt.wMode = pick(['cab', 'cab', 'tires']); if (rnd() < 0.3) r.skirt.depth = rr(8, 60); if (rnd() < 0.3) r.skirt.rearDepth = rr(10, 50); r.skirt.boxes = pick(['auto', 'off']); r.skirt.steps = rnd() < 0.7; r.skirt.print = pick(['separate', 'separate', 'integral']); if (r.skirt.print === 'integral' && r.deck.surface === 'diamond') r.deck.surface = 'planks'; r.deck.rearOH = rr(30, 110); }
    if (style === 'service') { r.deck.rearOH = rr(30, 110); r.svc.tailgate = rnd() < 0.8; if (rnd() < 0.3) r.svc.depth = rr(30, 50); if (rnd() < 0.3) r.svc.topZ = rr(140, 175); r.ladder.on = rnd() < 0.7; }
    if (r.ladder.on) { r.ladder.overCab = rnd() < 0.4; r.ladder.overCabLen = rr(20, 90, 1); if (rnd() < 0.3) r.ladder.tube = rr(3, 6, 0.1); }
    if (style === 'stake') { r.stakeBody.slats = 2 + Math.floor(rnd() * 5); if (r.stakeBody.slats % 2) r.stakeBody.sides = 'sections'; /* v0.37.0: both kinds of side */ r.stakeBody.rear = pick(['gates', 'none']); if (rnd() < 0.3) r.stakeBody.h = rr(40, 130); r.deck.rearOH = rr(20, 100); }
    if (style === 'dump') { r.dump.upper = pick(['mesh', 'solid']); r.dump.ribs = rnd() < 0.8; r.dump.shield = rnd() < 0.8; r.dump.rearDoor = pick(['barn', 'none']); if (rnd() < 0.3) r.dump.sideH = rr(40, 130); r.deck.rearOH = rr(20, 100); }
  }
  let full = false;
  if (process.env.V03 !== '1') {
    // v0.4: rear skirt corners, and welds on in half the builds with every option
    r.skirt.rearCorners = pick(['wrap', 'wrap', 'lap', 'separate']); r.skirt.wrapMax = pick([80, 80, 40, 150]);
    if (rnd() < 0.5) {
      const w = r.weld; w.on = true; w.skill = rr(0, 1, 0.05); w.seed = 1 + Math.floor(rnd() * 999); w.process = pick(['tig', 'mig', 'stick']);
      w.pattern = pick(['auto', 'auto', 'continuous', 'stitch', 'tack', 'stackedTacks']); w.leg = rr(1, 2.5, 0.05); w.rippleDepth = pick([0, 0.2, 0.2, 0.4]);
      for (const c of Object.keys(w.classes)) w.classes[c] = rnd() < 0.8; w.decorative = rnd() < 0.7; w.plug = rnd() < 0.4; w.export = pick(['merged', 'separate']);
      if (rnd() < 0.3) w.groups.rack.skill = rr(0, 1, 0.1); if (rnd() < 0.3) w.groups.deck.process = pick(['tig', 'stick']);
      full = rnd() < 0.35; weldN++;
    }
  }
  if (process.env.V03 !== '1' && process.env.V04 !== '1') {
    // v0.5: flat-plate presets, between-rail tabs / cross brace, and bed cages (random styles and seeds)
    if (rnd() < 0.35) {
      applyChassis(r, pick(['fp73', 'fp71l', 'fp71s', 'fp71']), { bed: rnd() < 0.5 });
      if (rnd() < 0.4) r.tab.at = rr(60, 180); r.tab.locators = rnd() < 0.7; pick(['flat', 'arch']); /* v0.6.4: was the brace relief; still drawn so later seeds keep their recipes */
      if (rnd() < 0.3) r.tab.reliefs = [[rr(-20, 0), rr(2, 10)]];
    } else if (rnd() < 0.2) { pick([0, 0]); r.mnt.style = 'inboard'; /* v0.6.4: cross brace removed (pick kept for the stream) */ r.tab = { ...defaultTab(r.mnt.style), at: rnd() < 0.5 ? null : rr(80, 170) }; }
    if (rnd() < 0.45) {
      if (rnd() < 0.5) r.cage = randomizeCage(r, 1 + Math.floor(rnd() * 99998));
      else { r.cage.on = true; r.cage.style = pick(CAGE_STYLES); r.cage.hoopTop = pick(['flat', 'arch', 'notch']); r.cage.hoopBrace = pick(['X', '/', 'V', 'none']); r.cage.lean = rr(-6, 12); r.cage.planX = rnd() < 0.6; r.cage.lightTab = rnd() < 0.3; if (rnd() < 0.3) r.cage.od = rr(5, 9, 0.5); }
      r.cage.asRack = pick(['behind', 'behind', 'replace']);
      cageN++;
    }
  }
  if (process.env.V03 !== '1' && process.env.V04 !== '1' && process.env.V05 !== '1') {
    // v0.6: measured frame values, body rocker line, slider envelope, competition checks. A separate random stream, so
    // every earlier seed still builds the exact recipe it did before (repro.mjs case numbers stay valid).
    let s6 = (seed ^ 0x9e3779b9) >>> 0; const r6 = () => { s6 = (s6 * 1664525 + 1013904223) >>> 0; return s6 / 4294967296; };
    const q6 = (a, b, st = 0.5) => Math.round((a + r6() * (b - a)) / st) * st;
    if (r.veh.preset in { fp73: 1, fp71: 1, fp71l: 1, fp71s: 1 } && r6() < 0.6) { for (const k of ['tabAt', 'railT', 'track', 'railH', 'frameTop', 'braceOff']) if (r6() < 0.5) setMeasured(r, k, k === 'tabAt' ? q6(60, 200) : k === 'railT' ? q6(2, 4, 0.1) : k === 'track' ? q6(180, 240) : k === 'railH' ? q6(18, 30) : k === 'frameTop' ? q6(52, 70) : q6(-1, 1, 0.1)); }
    if (r6() < 0.3) r.body.rockerZ = q6(35, 70);
    if (r6() < 0.35) { r.slider = { ...defaultSlider(), on: true, len: q6(60, 260), w: q6(10, 45), ref: r6() < 0.2 ? 'body' : 'chassis', chassisW: q6(70, 90), gap: q6(0, 15), thk: q6(4, 16), at: r6() < 0.5 ? null : q6(100, 220) }; sliderN++; }
    if (r6() < 0.3) { r.comp.on = true; r.comp.tireInsideBed = r6() < 0.5; if (r6() < 0.5) r.comp.minBreakover = q6(20, 60); }
  }
  if (process.env.V03 !== '1' && process.env.V04 !== '1' && process.env.V05 !== '1' && process.env.V06 !== '1') {
    // v0.6.2: extra rail-hole positions on the brackets, on their own random stream (earlier seeds keep their recipes)
    let s7 = (seed ^ 0x85ebca6b) >>> 0; const r7 = () => { s7 = (s7 * 1664525 + 1013904223) >>> 0; return s7 / 4294967296; };
    if (['saddle', 'saddle+magnets', 'inboard'].includes(r.mnt.style) && r7() < 0.4) {
      r.mnt.adj = { mode: r7() < 0.5 ? 'inline' : 'grid', fwd: Math.floor(r7() * 3), aft: Math.floor(r7() * 4), pitchX: [4, 5, 5, 6, 8][Math.floor(r7() * 5)], rows: 2 + Math.floor(r7() * 2), pitchZ: [4, 5, 6][Math.floor(r7() * 3)], shims: r7() < 0.8 };
      adjN++;
    }
    // v0.6.3: rear shock clearance, on its own random stream too
    let s8 = (seed ^ 0xc2b2ae35) >>> 0; const r8 = () => { s8 = (s8 * 1664525 + 1013904223) >>> 0; return s8 / 4294967296; };
    if (r8() < 0.35) {
      const pick = (a) => a[Math.floor(r8() * a.length)], q8 = (a, b) => Math.round((a + r8() * (b - a)) * 2) / 2;
      r.shk = { on: true, kind: r8() < 0.3 ? 'hoop' : 'tower', x: q8(20, 110), y: q8(42, 58), z: q8(-10, 70), od: q8(12, 20), loDx: q8(-12, 10), loY: q8(45, 60), loDz: q8(-10, 8), towerLen: q8(0, 24), towerAbove: q8(0, 12), gap: q8(0.5, 4), span: pick(['auto', 'auto', 'side', 'across']), cover: pick(['open', 'open', 'hood']), frame: r8() < 0.8 };
      if (r8() < 0.3) Object.assign(r.shk, { size: 'manual', cutL: q8(10, 70), cutW: q8(10, 50), cutX: q8(0, 100), cutY: q8(20, 70), hoodH: q8(5, 25) }); // v0.25.1 Length × width
      shkN++;
    }
    // v0.6.6: under-deck clear zone and click-removed members, on their own random stream
    let s9 = (seed ^ 0x27d4eb2f) >>> 0; const r9 = () => { s9 = (s9 * 1664525 + 1013904223) >>> 0; return s9 / 4294967296; };
    if (r9() < 0.3) {
      const pick = (a) => a[Math.floor(r9() * a.length)];
      if (r9() < 0.7) r.frm.clear = { on: true, len: r9() < 0.5 ? null : Math.round(10 + r9() * 70), band: pick(['outboard', 'outboard', 'rails', 'full']), side: pick(['both', 'both', 'L', 'R']), frontWall: r9() < 0.4 };
      if (r9() < 0.5) { const n = 1 + Math.floor(r9() * 3); r.frm.off = []; for (let k = 0; k < n; k++) r.frm.off.push(pick(['perim.front.L', 'perim.front.C', 'perim.rear.R', 'perim.L.0', 'perim.R.1', 'sill.L.0', 'sill.R.1', 'xmem.0', 'xmem.1', 'loc.L', 'shk.R', 'shk.C'])); }
      frmN++;
    }
  }
  const t = Date.now();
  let m;
  try { m = buildModel(r, { clearance: false, fullWelds: full }); } catch (e) { fails++; console.log(`#${i} THROW ${e.stack.split('\n').slice(0, 3).join(' | ')}`); continue; }
  const dt = Date.now() - t; worst = Math.max(worst, dt);
  const bad = m.parts.filter((p) => !p.watertight || p.props.volume <= 0);
  // v0.6.6: with under-frame members removed, nothing may be left floating: no deck piece has more separate shells than
  // the same build without the clearing (some decks carry a separate shell anyway, e.g. a flap hanger)
  if (m.ctx.frmClear && m.ctx.frmClear.on) {
    const shells = (p) => { const I = p.plain.idx, par = new Map(), f = (a) => { while (par.get(a) !== a) { par.set(a, par.get(par.get(a))); a = par.get(a); } return a; }; for (const v of I) if (!par.has(v)) par.set(v, v); for (let k = 0; k < I.length; k += 3) { const a = f(I[k]); par.set(f(I[k + 1]), a); par.set(f(I[k + 2]), a); } return new Set([...par.keys()].map(f)).size; };
    const decks = m.parts.filter((q) => q.part === 'deck'), n = decks.reduce((t, p) => t + shells(p), 0);
    if (n > decks.length) {
      const q = JSON.parse(JSON.stringify(r)); q.frm.clear.on = false; q.frm.off = [];
      const m0 = buildModel(q, { clearance: false }), d0 = m0.parts.filter((x) => x.part === 'deck'), n0 = d0.reduce((t, p) => t + shells(p), 0);
      if (n - decks.length > n0 - d0.length) { frmShell++; bad.push({ ...decks[0], name: `deck (${n} shells in ${decks.length} pieces, ${n0} in ${d0.length} without the clearing; frame clear ${JSON.stringify(r.frm.clear)} off ${JSON.stringify(r.frm.off)})` }); }
    }
  }
  const mod = m.checks.filter((c) => c.id.startsWith('module_'));
  if (bad.length || mod.length) { fails++; console.log(`#${i} FAIL ${bad.map((p) => `${p.name}(open ${p.watertight ? 0 : '>0'}, vol ${p.props.volume.toFixed(0)})`).join(', ')} ${mod.map((c) => c.msg).join('; ')} :: ${JSON.stringify({ surf: r.deck.surface, clr: r.clr.mode, flat: r.clr.flatHeight, shape: r.clr.tubShape, fwd: r.clr.boxFwd, aft: r.clr.boxAft, lip: r.frm.edge.lip, hm: r.deck.heightMode, rack: r.rack.on && r.rack.style, corner: r.rack.corner, flaps: [r.rear.flapL.on, r.rear.flapLink, r.rear.flapR.on], boxes: r.boxes.map((b) => b.type), style: r.body.style, ow: [r.clr.overWheelL, r.clr.overWheelLink, r.clr.overWheelR], attach: r.rack.attach, skirt: r.skirt.on && r.skirt.wMode, ladder: r.ladder.on, mnt: r.mnt.style, adj: r.mnt.adj && r.mnt.adj.mode, shk: r.shk && r.shk.on && `${r.shk.kind}/${r.shk.span}/${r.shk.cover}/${r.shk.size}`, cage: r.cage.on && r.cage.style })}`); }
  else process.stdout.write(m.checks.some((c) => c.id.startsWith('tex_')) ? 't' : '.');
}
console.log(`\n${N - fails}/${N} watertight; slowest build ${worst} ms; ${weldN} with welds; ${cageN} with cages; ${sliderN} with sliders; ${adjN} with extra bracket holes; ${shkN} with shock clearance; ${frmN} with frame clearing (${frmShell} left a loose piece); styles ${JSON.stringify(styleCount)}`);
process.exit(fails ? 1 : 0);
