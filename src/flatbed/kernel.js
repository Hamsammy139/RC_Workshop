// kernel.js — presets, defaults, derived geometry, tire sweep and pure formulas.
// No DOM, no geometry booleans. World frame: front axle centre on the ground,
// +X forward, +Y left, +Z up, rear axle at x = −WB (same as the Body Fitter).

export const APP_NAME = "HamSammy's Flatbed Generator";
export const APP_ID = 'HamSammy Flatbed Generator';
export const APP_VERSION = '0.6.9';
export const RECIPE_VERSION = 1;

import { defaultWeld } from './weld.js';
import { cageGraph, cageFeet, resolveCage, graphChecks, drawCage, scoreCage, footBosses, CAGE_FOOT, CAGE_KNOBS, CAGE_JOINT } from './cage.js';

// ---------------- presets (generic names only — no brands anywhere) ----------------
export const PRESETS = {
  chassis: {
    '313': { label: '313 Class 2', wb: 313, track: 222, tireDia: 120.7, tireW: 45, bump: 15, artic: 25, steer: 35, inside: 78, t: 2.5, h: 26, top: 62 },
    '324': { label: '324 long wheelbase', wb: 324, track: 222, tireDia: 120.7, tireW: 45, bump: 15, artic: 25, steer: 35, inside: 78, t: 2.5, h: 26, top: 62 },
    // v0.34.0 (Wheelbase_and_Shock_Length_Presets_Spec.md §3.3): 330 long wheelbase. Only the wheelbase is from data; the rest is
    // the 313's (a narrower track over-sizes the wheel tubs, never under-sizes them), so the Measured panel asks for them.
    '330': { label: '330 long wheelbase', wb: 330, track: 222, tireDia: 120.7, tireW: 45, bump: 15, artic: 25, steer: 35, inside: 78, t: 2.5, h: 26, top: 62, est: ['track', 'railH', 'frameTop'], estLead: 'Wheelbase from common 1/10 listings; the rest is the 313 preset\'s.' }, // v0.34.0 estLead: the note's first words
    '290': { label: '290 short wheelbase', wb: 290, track: 216, tireDia: 114, tireW: 43, bump: 15, artic: 25, steer: 35, inside: 78, t: 2.5, h: 26, top: 60 },
    // v0.5 flat-plate frames: measured from the owner's reference bed/cage files (see Frame_Presets_and_Cage_Styles.md).
    // v0.6: generic "Tab frame" labels (keys unchanged, so old recipes and file names keep working; `was` = the v0.5 label).
    // est = values still estimated until calipered on the truck (keys of MEAS_FIELDS); the Measured panel fills them in.
    fp73: { label: 'Tab frame 73 · 317.5', was: 'Flat-plate 73 · 317', wb: 317.5, track: 190, tireDia: 120.7, tireW: 45, bump: 15, artic: 25, steer: 35, inside: 73, t: 3, h: 12, hKnown: true, top: 62, est: ['tabAt', 'track', 'railH', 'frameTop', 'railT'], // v0.41.0 (Rail_Measurements_and_Presets_Spec.md R3): the rail is 12 tall at the bed (was a guess of 26); hKnown: an estimate only while a design holds another height
      mount: 'inboard', tab: { reliefs: [[-13.5, 4.5], [47.5, 64.5]] }, bed: { len: 145, w: 125, plateT: 3.5 }, cage: { L: 122, Wf: 121, Wr: 61, H: 80, od: 7 } },
    // v0.64.0: the forward skid rails, measured from the same photos as the Tab frame 73 (about 0.3 mm). The tabs go on two of the level
    // holes under the rear tower, 46.5 apart; the tower is one solid plate, so its relief is one long stretch. A side photo can't show the
    // rail spacing or the wheelbase: the spacing is the Tab frame 73's (both take the same skid), the wheelbase the common 313
    fskid: { label: 'Forward skid rails', wb: 313, track: 190, tireDia: 120.7, tireW: 45, bump: 15, artic: 25, steer: 35, inside: 73, t: 3, h: 12, hKnown: true, top: 62, est: ['tabAt', 'wb', 'inside', 'railT', 'railH', 'frameTop', 'track'], estLead: 'Holes, rail height and tower measured from photos of these rails.',
      mount: 'inboard', tab: { pitch: 46.5, drop: 6.2, reliefs: [[-11.5, 51.5]] }, bed: { len: 145, w: 125, plateT: 3.5 }, cage: { L: 122, Wf: 121, Wr: 61, H: 80, od: 7 } },
    fp71l: { label: 'Tab frame 71 · 322', was: 'Flat-plate 71 · 322', wb: 322, track: 220, tireDia: 120.7, tireW: 45, bump: 15, artic: 25, steer: 35, inside: 71, t: 3, h: 26, top: 62, est: ['tabAt', 'track', 'railH', 'frameTop'],
      mount: 'inboard', build: 'vr', bed: { len: 130, w: 160, plateT: 3.5 }, cage: { L: 118, Wf: 150, Wr: 96, Habove: 39, od: 8 } },
    fp71s: { label: 'Tab frame 71 · 322 (stamped)', was: 'Flat-plate 71 · 322 (stamped)', wb: 322, track: 220, tireDia: 120.7, tireW: 45, bump: 15, artic: 25, steer: 35, inside: 71, t: 3, h: 26, top: 62, est: ['tabAt', 'track', 'railH', 'frameTop', 'railT'],
      mount: 'inboard', build: 'vr', bed: { len: 130, w: 160, plateT: 3.5 }, cage: { L: 118, Wf: 150, Wr: 96, Habove: 39, od: 8 } },
    fp71: { label: 'Tab frame 71 · 318', was: 'Flat-plate 71 · 318', wb: 318, track: 220, tireDia: 120.7, tireW: 45, bump: 15, artic: 25, steer: 35, inside: 71, t: 3, h: 26, top: 62, est: ['tabAt', 'track', 'railH', 'frameTop'],
      mount: 'inboard', build: 'vr', bed: { len: 130, w: 160, plateT: 3.5 }, cage: { L: 118, Wf: 150, Wr: 96, Habove: 39, od: 8 } },
  },
  // v0.6.3 rear shock tops per frame (see flatbed-v0.6.3-shock-cutouts.md §3). x = top eye ahead of the rear axle,
  // y = top eye out from the centreline, z = top eye above the rail top; lo* = lower eye from the axle centre.
  // All estimates until calipered (the Shock clearance panel marks them); never copied from a reference design, only measured.
  shocks: {
    '313': { kind: 'hoop', x: 45, y: 50, z: 68, od: 16, loDx: -4, loY: 52, loDz: -4, towerLen: 16, towerAbove: 10 },
    '324': { kind: 'hoop', x: 45, y: 50, z: 68, od: 16, loDx: -4, loY: 52, loDz: -4, towerLen: 16, towerAbove: 10 },
    '330': { kind: 'hoop', x: 45, y: 50, z: 68, od: 16, loDx: -4, loY: 52, loDz: -4, towerLen: 16, towerAbove: 10 }, // v0.34.0: the 324's
    '290': { kind: 'hoop', x: 42, y: 50, z: 64, od: 16, loDx: -4, loY: 50, loDz: -4, towerLen: 16, towerAbove: 10 },
    fp73: { kind: 'tower', x: 73.5, y: 48, z: 20, od: 16, loDx: -4, loY: 52, loDz: -4, towerLen: 17, towerAbove: 11 }, // v0.41.0: the tower ends 31 above the rail top (was 25)
    fskid: { kind: 'tower', x: 76.4, y: 48, z: 20.5, od: 16, loDx: -4, loY: 52, loDz: -4, towerLen: 17, towerAbove: 9.5 }, // v0.64.0: 30 tall; the middle hole of the lower row
    fp71l: { kind: 'tower', x: 60, y: 47, z: 22, od: 16, loDx: -4, loY: 52, loDz: -4, towerLen: 18, towerAbove: 5 },
    fp71s: { kind: 'tower', x: 60, y: 47, z: 22, od: 16, loDx: -4, loY: 52, loDz: -4, towerLen: 18, towerAbove: 5 },
    fp71: { kind: 'tower', x: 60, y: 47, z: 22, od: 16, loDx: -4, loY: 52, loDz: -4, towerLen: 18, towerAbove: 5 },
  },
  // v0.41.0: the holes in a frame's rear shock tower, measured from a photo: [mm behind the front bed tab hole, mm above the rail
  // top]; top = the tower's top edge above the rail top
  shockHoles: {
    fp73: { top: 31, holes: [[44.1, 25.8], [37.6, 25.8], [31.4, 24.3], [25.2, 22.4], [19.3, 20.1], [13.4, 17.2], [7.7, 13.8], [2.6, 9.9], [-2.2, 5.8]] },
    fskid: { top: 30, holes: [[29.1, 25.5], [22.8, 25.5], [16.4, 25.5], [10.1, 25.5], [3.8, 25.5], [29.1, 20.5], [22.8, 20.5], [16.4, 20.5], [10.1, 20.5], [3.8, 20.5]] }, // v0.64.0: the upper row, then the lower
  },
  // frame-tab pattern (v0.5): between-rail tabs screwed through the rail from outside. (v0.6.4: the cross-brace
  // mount style was removed; recipes that used it load with between-rail tabs, see normalizeRecipe.)
  tabs: {
    inboard: { pitch: 45, count: 2, drop: 6.4, pilot: 2.6, depth: 16.5, blockLen: 8, reach: 20.5, hang: 10.4, bridgeDrop: 3, locators: true, locLen: 19.3, locT: 8.4, locAhead: 25.2, reliefs: [], autoBack: 34.8 },
  },
  // v0.34.0: shock sizes as sold (extended eye to eye) and their compressed length, from common 1/10 listings (spec §1.2)
  shockSizes: [[70, 53], [80, 60], [90, 67], [95, 69], [100, 78], [110, 77]],
  tires: [ // generic size classes (diameter × width, mm)
    { id: '155s', label: '1.55 · 95 × 35', dia: 95, w: 35 },
    { id: '155l', label: '1.55 · 106 × 38', dia: 106, w: 38 },
    { id: '19s', label: '1.9 · 108 × 40', dia: 108, w: 40 },
    { id: '19m', label: '1.9 · 4.75in 120.7 × 45', dia: 120.7, w: 45 },
    { id: '19l', label: '1.9 · 5.0in 127 × 48', dia: 127, w: 48 },
    { id: '22m', label: '2.2 · 135 × 52', dia: 135, w: 52 },
    { id: '22l', label: '2.2 · 150 × 58', dia: 150, w: 58 },
  ],
  // stock 1/10 cab sizes measured from cab sections (W × L × H); see spec §17
  cabs: {
    late60s: { label: 'Late-60s full-size cab', w: 191.5, len: 157.6, h: 151.1 },
    mid50s: { label: 'Mid-50s heavy-duty cab', w: 194.5, len: 142.2, h: 132.5 },
    late80s: { label: 'Late-80s compact cab', w: 193.6, len: 142.4, h: 151.5 },
    custom: { label: 'Custom', w: 190, len: 150, h: 145 },
  },
  printers: { // enclosed: true / false / null (unknown); kept in the table, unused since v0.24.0
    P2S: { label: '256 mm cube (enclosed)', bed: [256, 256, 256], enclosed: true },
    S1: { label: '220 × 220 × 270 (open frame)', bed: [220, 220, 270], enclosed: false },
    custom: { label: 'Custom', bed: null, enclosed: null },
  },
  screws: [6, 8, 10, 12, 14, 16, 18, 20, 25, 30, 35, 40],
};

// ---------------- v0.6 measured frame values ----------------
// What a flat-plate preset still estimates, and where a calipered value goes in the recipe. The panel stores what was
// measured in frame.meas[presetKey] and writes the same number into the recipe field, so derive() needs nothing new.
// v0.24.0 (Remove_Colour_and_Material_Options_Spec.md §7.4): the material choice is gone. Only the loader reads this table,
// so a recipe saved with a material keeps that material's shrink and saddle fit (as plain numbers) and builds the same parts.
const LEGACY_MATERIALS = Object.freeze({
  PLA: { shrink: 0.0, fit: 0.25 }, PETG: { shrink: 0.2, fit: 0.3 }, ASA: { shrink: 0.5, fit: 0.35 }, ABS: { shrink: 0.7, fit: 0.35 },
  PC: { shrink: 0.6, fit: 0.4 }, 'PA6-CF': { shrink: 0.3, fit: 0.3 }, 'TPU 95A': { shrink: 0.0, fit: 0.3 },
});
export const MEAS_FIELDS = {
  tabAt: { label: 'Rear axle → tab hole 1', short: 'tab position', path: 'tab.at', min: -100, max: 700, tip: 'Along the rail, mm forward of the rear axle centre: the front tab hole. The one number that places the tabs.' },
  railT: { label: 'Rail thickness', short: 'rail thickness', path: 'rail.t', min: 1.5, max: 6, tip: 'Calipers on the rail at the tab holes.' },
  railH: { label: 'Rail height', short: 'rail height', path: 'rail.h', min: 10, max: 40, tip: 'Top edge to bottom edge of the rail at the tab station.' },
  frameTop: { label: 'Ground → rail top', short: 'frame top', path: 'rail.top', min: 30, max: 120, tip: 'At ride height, battery and body on, at the tab station.' },
  wb: { label: 'Wheelbase', short: 'wheelbase', path: 'veh.wb', min: 200, max: 500, tip: 'Front axle centre to rear axle centre.' }, // v0.64.0, with inside: only the forward skid rails ask for them
  inside: { label: 'Rail spacing, inside', short: 'rail spacing', path: 'rail.inside', min: 40, max: 120, tip: 'Between the inside faces of the two rails, at the tab holes. The tabs hang in this gap, so measure it before printing a bed.' },
  track: { label: 'Track', short: 'track', path: 'veh.track', min: 120, max: 400, tip: 'Rear tire centre to tire centre.' },
};
// Apply one measured value to the recipe (and remember it under the current preset).
export function setMeasured(r, key, v) {
  const f = MEAS_FIELDS[key]; if (!f) return r;
  const pk = r.veh.preset; r.frame = r.frame || { meas: {} }; r.frame.meas = r.frame.meas || {};
  const m = (r.frame.meas[pk] = r.frame.meas[pk] || {});
  if (v == null || v === '' || !Number.isFinite(+v)) { delete m[key]; if (!Object.keys(m).some((k) => k in MEAS_FIELDS)) delete r.frame.meas[pk]; return r; }
  m[key] = clamp(+v, f.min, f.max);
  applyMeasured(r, pk, [key]);
  return r;
}
function applyMeasured(r, pk, keys) {
  const m = r.frame && r.frame.meas && r.frame.meas[pk]; if (!m) return r;
  for (const k of keys || Object.keys(m)) {
    const f = MEAS_FIELDS[k]; if (!f || !Number.isFinite(+m[k])) continue;
    if (f.path) setPath(r, f.path, +m[k]);
  }
  return r;
}
// Still-estimated items for the recipe's preset ([] when everything is measured, or the preset has none).
export function estimatedItems(r) {
  const p = PRESETS.chassis[r.veh && r.veh.preset]; if (!p || !p.est) return [];
  const m = (r.frame && r.frame.meas && r.frame.meas[r.veh.preset]) || {};
  // the tab position also counts as known when it was typed straight into Pattern position
  return p.est.filter((k) => (m[k] == null || m[k] === '' || !Number.isFinite(+m[k])) && !(k === 'tabAt' && r.tab && r.tab.at != null) && !(k === 'railH' && p.hKnown && +r.rail.h === p.h)); // v0.41.0 hKnown
}

// ---------------- body styles (v0.3) ----------------
// A style preset is a recipe fragment over body/deck/clr/frm/rack/stakes/rear/skirt/ladder/svc/boxes.
// It never touches vehicle, rails, cab, keep-outs or print, so a builder's chassis survives switching.
// v0.36.1 (Flatbed_Body_Defaults_and_Standoff_Spec.md): service, skirted, dump and stake start from the owner's saved designs
// (75 mm rear overhang; no ladder rack on the service body; the skirted deck low, with notched edges).
// v0.47.0: the open deck is low too, so every style's deck sits on the frame rails (its tag changes; saved designs don't).
export const STYLES = ['flatbed', 'service', 'skirted', 'open', 'dump', 'stake', 'camper'];
export const STYLE_LABELS = { flatbed: 'Flatbed', service: 'Service body', skirted: 'Skirted hauler', open: 'Open deck', dump: 'Landscape dump', dumpFull: 'Dump + toolboxes', stake: 'Stake body', camper: 'Cab-over camper',
  plain: 'Plain deck', plainRack: 'Plain deck + rack' };
// v0.57.0: the cards on the strip. Landscape dump starts plain; Dump + toolboxes is the same body with a cab shield and underbody boxes (the dump card until v0.56.0), not a body style of its own.
// v0.63.0: Plain deck and Plain deck + rack are the Flatbed style too: a planked deck with nothing on or under it but the frame.
export const STYLE_CARDS = ['flatbed', 'plain', 'plainRack', 'service', 'skirted', 'open', 'dump', 'dumpFull', 'stake', 'camper'];
export const styleCard = (r) => { const s = (r.body && r.body.style) || 'flatbed';
  if (s === 'dump') return r.dump.shield !== false || r.boxes.length ? 'dumpFull' : s;
  if (s !== 'flatbed' || !r.clr || r.clr.mode !== 'none' || r.boxes.length || r.stakes.pockets || r.rear.bumper !== 'none' || r.deck.surface !== 'planks') return s;
  return !r.rack.on ? 'plain' : r.rack.style === 'ladder' ? 'plainRack' : s; };
export const STYLE_PATHS = ['body.style', 'deck.rearOH', 'deck.heightMode', 'deck.surface', 'clr.mode', 'clr.flatHeight', 'clr.tubShape', 'clr.tubAsBox', 'clr.boxFwd', 'clr.boxAft', 'clr.overWheelL', 'clr.overWheelR', 'clr.overWheelLink',
  'frm.edge.lip', 'frm.edge.lipH', 'frm.edge.skirtTaper', 'rack.on', 'rack.style', 'rack.bands', 'rack.lights', 'rack.corner', 'stakes.pockets', 'stakes.pitch', 'stakes.sides', 'stakes.rubRail', 'stakes.tiedowns',
  'rear.bumper', 'rear.receiver', 'rear.lights', 'rear.gooseneck', 'stakeBody.sides', 'skirt.on', 'skirt.depth', 'skirt.rearDepth', 'ladder.on', 'svc.tailgate', 'dump.shield', 'boxes', 'dump.hinge', 'stakeBody.hinge']; // v0.61.0: the hinges
const ub = () => ({ type: 'underbody', x: null, len: 50, h: 22, w: null, side: 'both', door: 'panel', diamond: false, hollow: false, attach: 'separate' });
// v0.37.0 (Stake_Body_One_Piece_Sides_Spec.md D1): the stake card starts with one-piece sides
export const STYLE_PRESETS = {
  flatbed: {},
  service: { 'body.style': 'service', 'deck.rearOH': 75, 'deck.heightMode': 'low', 'deck.surface': 'diamond', 'clr.mode': 'tubs', 'clr.tubShape': 'box', 'clr.tubAsBox': true, 'clr.boxFwd': 'toRack', 'clr.boxAft': 'toRear', 'rack.on': false, 'stakes.pockets': false, 'stakes.rubRail': false, 'stakes.tiedowns': 'none', 'rear.bumper': 'step', 'rear.receiver': true, 'rear.lights': 'vertical', 'ladder.on': false, 'svc.tailgate': true, boxes: [] },
  skirted: { 'body.style': 'skirted', 'deck.rearOH': 75, 'deck.surface': 'diamond', 'clr.mode': 'flat', 'clr.flatHeight': 'notch', 'frm.edge.lip': 'on', 'stakes.pockets': true, 'stakes.pitch': 61, 'stakes.rubRail': true, 'stakes.tiedowns': 'none', 'rack.style': 'bands', 'rack.bands': [{ h: 1, fill: 'mesh' }], 'rack.lights': 'round2', 'rack.corner': 'square', 'rear.bumper': 'none', 'rear.lights': 'oval', 'rear.gooseneck': 'ball', 'skirt.on': true, boxes: [] },
  open: { 'body.style': 'open', 'deck.surface': 'planks', 'clr.mode': 'flat', 'clr.flatHeight': 'notch', 'frm.edge.lip': 'on', 'frm.edge.lipH': 3, 'frm.edge.skirtTaper': true, 'stakes.pockets': true, 'stakes.pitch': 61, 'stakes.tiedowns': 'none', 'rack.style': 'bands', 'rack.bands': [{ h: 0.45, fill: 'perforated' }, { h: 0.55, fill: 'open' }], 'rack.lights': 'oval2', 'rear.bumper': 'none', 'rear.lights': 'oval', 'skirt.on': true, boxes: [] },
  dump: { 'body.style': 'dump', 'deck.rearOH': 75, 'deck.heightMode': 'low', 'deck.surface': 'smooth', 'clr.mode': 'tubs', 'clr.tubShape': 'round', 'rack.on': false, 'stakes.pockets': false, 'stakes.tiedowns': 'none', 'rear.bumper': 'step', 'rear.lights': 'oval', 'dump.shield': false, boxes: [] },
  stake: { 'body.style': 'stake', 'stakeBody.sides': 'one', 'deck.rearOH': 75, 'deck.heightMode': 'low', 'deck.surface': 'planks', 'clr.mode': 'tubs', 'clr.tubShape': 'round', 'rack.on': true, 'rack.style': 'bands', 'rack.bands': [{ h: 0.25, fill: 'slots' }, { h: 0.75, fill: 'slats' }], 'rack.corner': 'square', 'stakes.pockets': false, 'stakes.tiedowns': 'none', 'rear.bumper': 'step', 'rear.lights': 'oval', boxes: [] },
};
STYLE_PRESETS.camper = { ...STYLE_PRESETS.dump, 'body.style': 'camper' }; // v0.73.0
const PLAIN = { 'deck.surface': 'planks', 'clr.mode': 'none', 'rack.on': false, 'stakes.pockets': false, 'stakes.rubRail': false, 'stakes.tiedowns': 'none', 'rear.bumper': 'none', 'rear.receiver': false, 'rear.lights': 'none', boxes: [], 'deck.w': 150, 'shk.on': true, 'rear.plate': false, 'deck.plateT': 4, 'frm.perimT': 4 };
STYLE_PRESETS.plain = PLAIN;
STYLE_PRESETS.plainRack = { ...PLAIN, 'rack.on': true, 'rack.style': 'ladder', 'rack.slats': 2, 'rack.h': 45 };
// v0.63.0: settings only the plain decks set. The design remembers what the card gave and what was there before
// (body.card = { gave, had }), so the next card can put the old value back, unless it was changed by hand since
export const CARD_PATHS = ['deck.w', 'shk.on', 'rack.slats', 'rack.h', 'rear.plate', 'deck.plateT', 'frm.perimT'];
// a plain deck is only as wide as the tires let it be (track - 50: 4 mm of room or more on every frame preset)
const cardValue = (p, r, pre = PLAIN) => (p === 'deck.w' ? Math.min(pre[p], Math.floor(+r.veh.track - 50)) : pre[p]);
STYLE_PRESETS.dumpFull = { ...STYLE_PRESETS.dump, 'dump.shield': true, boxes: [ub()] };
const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const setPath = (o, p, v) => { const ks = p.split('.'); let a = o; for (let i = 0; i < ks.length - 1; i++) a = a[ks[i]]; a[ks[ks.length - 1]] = v; };
// v0.36.1: the rear overhangs the styles set themselves. Any other value was typed (or came with a build), and stays.
export const STYLE_OVERHANGS = [40, 75];
// Apply a style preset. Returns { recipe, changed } (changed = settings that actually moved).
export function applyStyle(recipeIn, style) {
  const r = normalizeRecipe(JSON.parse(JSON.stringify(recipeIn)));
  const base = defaultRecipe(), pre = STYLE_PRESETS[style] || {}, card = r.body.card, next = { gave: {}, had: {} };
  let changed = 0;
  for (const p of CARD_PATHS) {
    const cur = getPath(r, p), ours = !!card && p in card.gave && card.gave[p] === cur, old = ours ? card.had[p] : cur;
    if (p === 'deck.w' && r.deck.len != null) continue; // a bed size was picked or typed: it stays
    const v = p in pre ? cardValue(p, r, pre) : old;
    if (p in pre) { next.gave[p] = v; next.had[p] = old; }
    if (cur !== v) { setPath(r, p, v); changed++; }
  }
  if (Object.keys(next.gave).length) r.body.card = next; else delete r.body.card;
  for (const p of STYLE_PATHS) {
    const v = p in pre ? pre[p] : getPath(base, p);
    if (p === 'deck.rearOH' && !STYLE_OVERHANGS.includes(+r.deck.rearOH)) continue; // v0.36.1
    if (JSON.stringify(getPath(r, p)) !== JSON.stringify(v)) { setPath(r, p, JSON.parse(JSON.stringify(v))); changed++; }
  }
  return { recipe: r, changed };
}

// ---------------- defaults (null = derived) ----------------
// One mud flap (L = +y, R = −y). w/h null = derived (tire width + 6 / mount height − ground).
export function defaultFlap() { return { on: false, w: null, h: null, ground: 15, t: 1.2, gap: 6, yOff: 0, cornerR: 2 }; }

export function defaultRecipe() {
  return {
    app: APP_ID, version: RECIPE_VERSION, name: 'work-flatbed-313', saved: null,
    body: { style: 'flatbed', rockerZ: null }, // v0.6 rockerZ: body rocker line for parts hung below the deck (null = cab rocker)
    veh: { preset: '313', wb: 313, track: 222, tire: '19m', tireDia: 120.7, tireW: 45, bump: 15, artic: 25, steer: 35, rearSteer: false, scale: 10 },
    rail: { inside: 78, t: 2.5, h: 26, top: 62, holes: [] },
    keepouts: [],
    ko: { mode: 'cut', gap: 2 },
    cab: { source: 'block', preset: 'late60s', backX: -148, w: null, len: null, h: null, rockerZ: 45, winBot: null, winTop: null, gap: 5, show: true, file: null, fileRot: [] },
    deck: { len: null, rearOH: 40, w: 196, heightMode: 'low', topZ: null, plateT: 3, surface: 'diamond', diaPitch: 3, diaH: 0.4, plankW: 10, grooveW: 0.6, grooveD: 0.4, cornerR: 2, detailScale: 1 },
    clr: { mode: 'tubs', gap: 4, tubWall: 1.6, tubShape: 'box', tubAsBox: true, boxFwd: 'length', boxLenFwd: 24, boxAft: 'length', boxLenAft: 24, boxH: null, boxDoors: null, flatHeight: 'notch', articLimit: null, overWheelL: 'auto', overWheelR: 'auto', overWheelLink: true, offClear: 'notch', archStyle: 'radius' },
    frm: { sillW: 6, sillH: 8, xmemPitch: 40, xmemW: 6, xmemH: 8, perimH: 8, perimT: 2, edge: { lip: 'auto', lipH: 5, lipW: 2.4, lipFront: 'auto', skirtTaper: false, notchFrame: true },
      clear: { on: false, len: null, band: 'outboard', side: 'both', frontWall: false }, off: [] }, // v0.6.6 under-deck clear zone + removed members (v0.6.7 frontWall)
    mnt: { style: 'inboard', x: [140, 70], fit: null, wall: 3, len: 14, cheek: 18, bolt: 3, postD: 6.5, magD: 10, magT: 3, adj: defaultAdj() },
    rack: { on: true, print: 'separate', attach: 'bolts', pegD: 4, pegL: 6, w: null, h: null, d: 10, post: 6, style: 'slats', slats: 4, slatT: 3, mesh: 4, lean: 0, topBar: 'none', detailScale: 1, corner: 'square', cornerAngle: 45, cornerSize: 20, cornerR: 20, hiddenFix: 'selfTap', hiddenHead: 'button', hiddenPad: true, hiddenDowel: false, bands: [{ h: 0.45, fill: 'perforated' }, { h: 0.55, fill: 'open' }], lights: 'none' },
    boxes: [{ type: 'crossbox', x: null, len: 40, h: 34, w: null, side: 'both', door: 'panel', diamond: true, hollow: false, attach: 'integral' }],
    stakes: { pockets: true, pitch: 40, sides: 'none', sideH: 30, rubRail: true, tiedowns: 'hooks' },
    rear: { bumper: 'step', bumperW: null, receiver: true, lights: '5mm2', plate: true, plateW: 30, plateH: 15, flapLink: true, flapL: defaultFlap(), flapR: defaultFlap(), gooseneck: 'off', gnFwd: 5, markers: false },
    skirt: { on: false, depth: null, rearDepth: null, boxes: 'auto', boxDepth: null, steps: true, wMode: 'cab', print: 'separate', rearCorners: 'wrap', wrapMax: 80 },
    svc: { topZ: null, depth: null, frontBottomZ: null, rearBottomZ: null, tailgate: true, gateH: null, gateT: null }, // v0.20.0: gateH / gateT (null = Auto)
    ladder: { on: false, h: null, tube: null, overCab: false, overCabLen: 60, rearBar: 'fixed' }, // v0.20.0: rearBar fixed / removable / none
    stakeBody: { h: null, slats: 4, rear: 'gates', sides: 'sections', front: 'panel', gateT: null, gateW: null, hinge: 'screw' }, // v0.61.0: hinge 'screw' (M2) / 'screw25' (M2.5) / 'pin' (filament); // v0.48.0: the rear gates' thickness and upright width (null = Auto); v0.37.0: sides one / sections (older designs have none = sections); v0.44.0: front panel / none, with no headache rack
    dump: { sideH: null, upper: 'mesh', ribs: true, bulkheadH: null, shield: true, shieldLen: null, rearDoor: 'barn', doorT: null, hinge: 'screw' }, // v0.61.0: hinge as on the stake body; // v0.49.0: the rear doors' thickness (null = Auto)
    camper: { over: true, bunkL: null, bunkH: null, roofGap: 6, slats: 'louvered', wall: 1.2, rib: 0.8, pitch: null, floorOpen: true }, // v0.73.0: null = Auto
    print: { printer: 'P2S', bedX: 256, bedY: 256, bedZ: 256, nozzle: 0.4, layer: 0.2, holeComp: 0.2, shrink: null, split: 'auto', joint: 'pins', infill: 15 }, // split, joint: unused since v0.45.0 (kept so older designs keep their set ID)
    weld: defaultWeld(),
    tab: defaultTab('inboard'),
    cage: defaultCage(),
    // v0.6: calipered frame values per chassis preset, the slider envelope from the slider/skid app, competition checks
    frame: { meas: {} },
    slider: defaultSlider(),
    comp: defaultComp(),
    shk: { ...defaultShk(), ...PRESETS.shocks['313'] },
    // v0.6.4 measurement PDF in the STL zip (export settings only: never part of the set ID)
    exp: defaultExp(),
  };
}
export function defaultExp() { return { pdf: true, paper: 'letter', oneToOne: true, appendix: true }; }
// v0.6.3 rear shock clearance. Off by default (a recipe without it builds exactly as before).
// kind: 'tower' (a plate on the rail's outside face) or 'hoop' (both towers joined by a bar over the frame).
// span: 'auto' (hoop → across, towers → each side unless the web between them is too thin), 'side', 'across';
// v0.6.8 'none' = no openings: the deck stays solid over the shocks (the shocks are still placed and checked).
// cover: 'open' (cut through the deck, framed), 'hood' (a raised cover over the shock top, or a blind pocket when the top stays under the deck top).
// v0.25.1 size: 'auto' (sized from the shock, above) or 'manual' (a typed length × width: cutL along the truck, cutW across,
// centred cutX ahead of the rear axle and cutY out from the centreline, mirrored; hoodH = hood top above the deck top).
// null sizes = not set yet (the UI fills them from the auto openings when you switch). Left out of the set ID at 'auto'.
export const SHK_MANUAL_KEYS = ['size', 'cutL', 'cutW', 'cutX', 'cutY', 'hoodH'];
export function defaultShk() { return { on: false, kind: 'tower', x: 60, y: 47, z: 20, od: 16, loDx: -4, loY: 52, loDz: -4, towerLen: 18, towerAbove: 5, gap: 2, span: 'auto', cover: 'open', frame: true, size: 'auto', cutL: null, cutW: null, cutX: null, cutY: null, hoodH: 15, shockSize: '', hole: '' }; } // v0.41.0 hole: a shock tower hole by number ('' = the typed top eye) // v0.34.0 shockSize: a check only
export const SHK_LABEL = { x: 'top eye fore/aft', y: 'top eye out', z: 'top eye height', loDx: 'lower eye fore/aft', loY: 'lower eye out', loDz: 'lower eye height' };
export const SHK_GEOM = ['kind', 'x', 'y', 'z', 'od', 'loDx', 'loY', 'loDz', 'towerLen', 'towerAbove'];
// v0.41.0: the top eye at a numbered tower hole: { x ahead of the rear axle, z above the rail top, towerAbove }, or null when typed.
// The holes are placed from the front bed tab hole, so one measurement (rear axle to that hole) places the tabs and the shocks.
export function shockHole(ctx, r, n = r.shk && r.shk.hole) {
  const P = PRESETS.shockHoles[r.veh && r.veh.preset], h = P && P.holes[+n - 1]; if (!h || !ctx || !ctx.tab) return null;
  const tenth = (v) => Math.round(v * 10) / 10;
  return { x: tenth(ctx.tab.at - h[0]), z: h[1], towerAbove: tenth(P.top - h[1]) };
}
// shock fields still at the frame preset's estimate (none when the preset has no shock data)
export function shockEstimated(r) {
  const p = PRESETS.shocks[r.veh && r.veh.preset]; if (!p || !r.shk) return [];
  const picked = !!(PRESETS.shockHoles[r.veh.preset] && r.shk.hole); // v0.41.0: a numbered hole's height is measured; its place is as good as the front tab hole's
  return ['x', 'y', 'z', 'loDx', 'loY', 'loDz'].filter((k) => (picked && k === 'z' ? false : picked && k === 'x' ? !(r.tab && r.tab.at != null) : Math.abs(num(r.shk[k], NaN) - p[k]) < 1e-9));
}
// v0.6.2 extra rail-hole positions on the mount brackets (saddles, between-rail tabs). fwd / aft = steps
// the BED can move forward / back on the same rail holes; rows (grid) = lift steps, nominal row included.
export function defaultAdj() { return { mode: 'off', fwd: 1, aft: 1, pitchX: 5, rows: 2, pitchZ: 5, shims: true }; }
export const ADJ_STYLES = ['saddle', 'saddle+magnets', 'inboard'];
export function defaultSlider() { return { on: false, len: 230, w: 38, ref: 'chassis', chassisW: 83, bodyW: 150, gap: 8, thk: 12, at: null }; }
export function defaultComp() { return { on: false, cls: 'class2', maxTireOD: 120.65, noRearSteer: true, tireInsideBed: false, minBreakover: null, notes: '' }; }
export const COMP_CLASSES = { class1: { label: 'Class 1', maxTireOD: 106.4, noRearSteer: true }, class2: { label: 'Class 2', maxTireOD: 120.65, noRearSteer: true }, custom: { label: 'Custom', maxTireOD: null, noRearSteer: null } };

// v0.5 frame-tab pattern (used by mnt.style 'inboard'). at = the front hole in mm forward of the rear axle;
// null = derived from the deck front.
export function defaultTab(style = 'inboard') {
  const t = PRESETS.tabs[style] || PRESETS.tabs.inboard;
  const base = { at: null, pitch: 45, count: 2, drop: 6.4, pilot: 2.6, depth: 16.5, blockLen: 8, reach: 20.5, hang: 10.4, bridgeDrop: 3, locators: true, locLen: 19.3, locT: 8.4, locAhead: 25.2, reliefs: [], reliefOut: null, through: true }; // v0.56.0 through: the rails run on past the bed, through slots in the step bumper
  const out = { ...base };
  for (const k of Object.keys(t)) if (k in base) out[k] = Array.isArray(t[k]) ? t[k].map((v) => (Array.isArray(v) ? v.slice() : v)) : t[k];
  return out;
}
// v0.56.0: the width the licence plate bracket takes under the rear edge, right of the receiver. With the rails running on past
// the bed it hangs between them (as far right as fits); crosses = it is too wide for that and stays where it was.
export function plateSpan(ctx) {
  const w = (+ctx.r.rear.plateW || 30) + 4, t = ctx.tab && ctx.tab.through ? ctx.tab : null, room = t ? 2 * (t.face - 0.5) : Infinity;
  let yc = -(w / 2 + 10 * ctx.deck.ds);
  if (w <= room && t) yc = Math.max(yc, w / 2 + 0.5 - t.face);
  return { w, yc, y0: yc - w / 2, y1: yc + w / 2, crosses: w > room, maxW: Math.floor(room - 4) };
}
// v0.5 bed cage (null = derived from the chassis preset envelope or the deck)
export function defaultCage() {
  return { on: false, style: 'chase', seed: null, locks: [], L: null, Wf: null, Wt: null, Wr: null, H: null, lean: 0, od: null, od2: null, bendR: null,
    hoopTop: 'flat', notch: 12, hoopBrace: 'X', planX: true, rearBar: true, rearBarH: 12, H2: null, towerSet: 14, spareD: 72, bays: 3, rearFrac: 0.55, roof: 'X',
    Wout: null, barH: 14, midU: 0.55, Wmid: null, tailH: null, kickU: 0.45, asRack: 'behind', lightTab: false, print: 'auto', footSnap: true };
}

// Deep-merge a loaded recipe over the defaults (unknown keys dropped, arrays replaced).
// Notes from the last normalizeRecipe call (old features mapped onto current ones), for the app to show once.
export const lastMigrations = [];
export function normalizeRecipe(r) {
  const d = defaultRecipe();
  const merge = (base, src) => {
    if (!src || typeof src !== 'object') return base;
    for (const k of Object.keys(base)) {
      if (!(k in src)) continue;
      const bv = base[k], sv = src[k];
      if (Array.isArray(bv) || bv === null || typeof bv !== 'object') base[k] = sv === undefined ? bv : sv;
      else base[k] = merge(bv, sv);
    }
    return base;
  };
  const raw = r || {};
  const out = merge(d, raw);
  // v0.56.0: between-rail tabs became the default, with rail channels that run through the step bumper. A design saved
  // without either keeps what it had: rail saddles, and channels that stop at the deck's rear edge
  if (!(raw.mnt && raw.mnt.style)) out.mnt.style = 'saddle';
  out.tab.through = !!(raw.tab && raw.tab.through);
  for (const k of ['dump', 'stakeBody']) if (!['screw', 'screw25'].includes(raw[k] && raw[k].hinge)) out[k].hinge = 'pin'; // v0.61.0: a design saved before keeps its filament hinges
  const cd = raw.body && raw.body.card, isObj = (o) => !!o && typeof o === 'object'; // v0.63.0: only a design made from a plain deck has it
  if (cd && isObj(cd.gave) && isObj(cd.had)) { const pick = (o) => Object.fromEntries(CARD_PATHS.filter((p) => p in cd.gave && p in cd.had).map((p) => [p, o[p]])); out.body.card = { gave: pick(cd.gave), had: pick(cd.had) }; }
  out.app = APP_ID; out.version = RECIPE_VERSION;
  // v0.1 keys → v0.2
  if (raw.clr && raw.clr.boxLen != null) {
    if (raw.clr.boxLenFwd == null) out.clr.boxLenFwd = +raw.clr.boxLen;
    if (raw.clr.boxLenAft == null) out.clr.boxLenAft = +raw.clr.boxLen;
  }
  if (raw.rear && raw.rear.mudflaps === true && !raw.rear.flapL) out.rear.flapL.on = true;
  // v0.24.0: a saved material becomes its shrink and saddle fit (only where those were left on auto); the material keys
  // and weld.tint are not in the defaults any more, so the merge above already dropped them
  const lm = raw.print && LEGACY_MATERIALS[raw.print.material];
  if (lm) {
    if (out.print.shrink == null && lm.shrink !== 0) out.print.shrink = lm.shrink;
    if (out.mnt.fit == null && lm.fit !== 0.25) out.mnt.fit = lm.fit;
  }
  if (!Array.isArray(out.boxes)) out.boxes = [];
  if (!Array.isArray(out.keepouts)) out.keepouts = [];
  if (!Array.isArray(out.mnt.x) || !out.mnt.x.length) out.mnt.x = [140, 70];
  if (!Array.isArray(out.rail.holes)) out.rail.holes = [];
  if (!Array.isArray(out.weld.off)) out.weld.off = [];
  if (!Array.isArray(out.frm.off)) out.frm.off = [];
  out.frm.off = [...new Set(out.frm.off.filter((q) => typeof q === 'string'))];
  if (!Array.isArray(out.tab.reliefs)) out.tab.reliefs = [];
  out.tab.reliefs = out.tab.reliefs.filter((q) => Array.isArray(q) && q.length === 2 && q.every((v) => Number.isFinite(+v))).map((q) => [+q[0], +q[1]]);
  if (!Array.isArray(out.cage.locks)) out.cage.locks = [];
  if (!out.shk || typeof out.shk !== 'object') out.shk = defaultShk();
  if (out.shk.size !== 'manual') out.shk.size = 'auto'; // v0.25.1
  if (!(+out.shk.hole >= 1 && +out.shk.hole <= 9)) out.shk.hole = ''; else out.shk.hole = String(out.shk.hole); // v0.41.0
  // v0.6.4: the cross-brace mount style was removed. A recipe that used it loads with between-rail tabs at the
  // tab defaults (the brace's hole pitch and drop don't carry over); the app tells the user once (lastMigrations).
  lastMigrations.length = 0;
  if (out.mnt.style === 'brace') {
    out.mnt.style = 'inboard';
    out.tab = { ...defaultTab('inboard'), through: false }; // v0.56.0: its bumper stays whole
    lastMigrations.push({ id: 'braceRemoved', msg: 'This design used the cross-brace mount, which was removed in v0.6.4. It now uses between-rail tabs: check the tab position and hole pitch under Frame & mounts.' });
  }
  // v0.6: frame.meas is keyed by preset (the merge above only keeps keys the defaults have)
  out.frame = { meas: {} };
  const rm = raw.frame && raw.frame.meas;
  if (rm && typeof rm === 'object') for (const [pk, m] of Object.entries(rm)) {
    if (!m || typeof m !== 'object') continue; const o = {};
    for (const k of Object.keys(m)) if (k in MEAS_FIELDS && m[k] != null && m[k] !== '' && Number.isFinite(+m[k])) o[k] = +m[k];
    if (Object.keys(o).length) { if (m.date) o.date = String(m.date).slice(0, 40); if (m.note) o.note = String(m.note).slice(0, 200); out.frame.meas[pk] = o; }
  }
  return out;
}

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = (v, d) => (v === null || v === undefined || v === '' || !Number.isFinite(+v) ? d : +v);

// ---------------- tire sweep ----------------
// Pose: { cx, cy, cz, roll (deg, + = top leans to −y), yaw (deg) } for a tire of radius R, width W.
function poseSet(axleX, side, R, W, trackHalf, bump, artic, steer) {
  const cy = side * trackHalf, out = [];
  const yaws = steer ? [0, steer, -steer] : [0];
  for (const yaw of yaws) {
    out.push({ cx: axleX, cy, cz: R, roll: 0, yaw, name: 'static' });
    out.push({ cx: axleX, cy, cz: R + bump, roll: 0, yaw, name: 'bump' });
    // rising tire capped at full bump, tilted so its top leans inboard (Body Fitter rule)
    if (artic) out.push({ cx: axleX, cy, cz: R + bump, roll: side * artic, yaw, name: 'artic' });
  }
  return out;
}
export function tirePoses(ctx) {
  const { R, W, trackHalf, bump, articUse, steer, wb } = ctx.tire;
  const rear = [], front = [];
  for (const s of [1, -1]) {
    rear.push(...poseSet(-wb, s, R, W, trackHalf, bump, articUse, ctx.veh.rearSteer ? steer : 0).map((p) => ({ ...p, side: s })));
    front.push(...poseSet(0, s, R, W, trackHalf, bump, articUse, steer).map((p) => ({ ...p, side: s })));
  }
  return { rear, front };
}
// local→world for a tire pose
export function poseXform(p) {
  const r = (p.roll * Math.PI) / 180, y = (p.yaw * Math.PI) / 180;
  const cr = Math.cos(r), sr = Math.sin(r), cyw = Math.cos(y), syw = Math.sin(y);
  return (q) => {
    // roll about x
    const x1 = q[0], y1 = q[1] * cr - q[2] * sr, z1 = q[1] * sr + q[2] * cr;
    // yaw about z
    return [p.cx + x1 * cyw - y1 * syw, p.cy + x1 * syw + y1 * cyw, p.cz + z1];
  };
}
// world→local inverse
export function poseInv(p) {
  const r = (p.roll * Math.PI) / 180, y = (p.yaw * Math.PI) / 180;
  const cr = Math.cos(r), sr = Math.sin(r), cyw = Math.cos(y), syw = Math.sin(y);
  return (x, yy, z) => {
    const dx = x - p.cx, dy = yy - p.cy, dz = z - p.cz;
    const x1 = dx * cyw + dy * syw, y1 = -dx * syw + dy * cyw;
    return [x1, y1 * cr + dz * sr, -y1 * sr + dz * cr];
  };
}
// Signed distance from a world point to a tire (finite cylinder, axis = local y).
export function tireSD(p, R, W, x, y, z) {
  const inv = p._inv || (p._inv = poseInv(p));
  const l = inv(x, y, z);
  const dr = Math.hypot(l[0], l[2]) - R, da = Math.abs(l[1]) - W / 2;
  const ox = Math.max(dr, 0), oy = Math.max(da, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(dr, da), 0);
}
// Surface sample points of a tire pose (rims + tread lines), world frame.
export function tirePoints(p, R, W, n = 72) {
  const f = poseXform(p), pts = [];
  for (const a of [-W / 2, -W / 4, 0, W / 4, W / 2]) for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; pts.push(f([R * Math.cos(t), a, R * Math.sin(t)])); }
  return pts;
}

// ---------------- departure angle ----------------
// Point P at horizontal distance a behind the rear axle and height h; tire radius R.
// α solves (h − R)cosα − a·sinα + R = 0; tire-limited (90°) when f(90°) ≥ 0.
export function departureAngle(a, h, R) {
  const f = (al) => (h - R) * Math.cos(al) - a * Math.sin(al) + R;
  if (f(Math.PI / 2) >= 0) return 90;
  if (f(0) <= 0) return 0;
  let lo = 0, hi = Math.PI / 2;
  for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m; }
  return (lo * 180) / Math.PI;
}

// v0.6 breakover at a point x (world, between the axles) and height h: the two tangent lines to the tires through
// the point, each measured from the ground. Breakover = front + rear (the ramp angle the rig can crest).
export function breakoverAngle(x, h, wb, R) {
  const rear = departureAngle(x + wb, h, R), front = departureAngle(-x, h, R);
  return { rear, front, total: rear + front };
}

export function stockScrew(len) {
  for (const s of PRESETS.screws) if (s >= len - 0.25) return s;
  return null;
}

// ---------------- derived context ----------------
export function derive(rIn) {
  const r = normalizeRecipe(rIn);
  if (r.cage.on && r.cage.asRack === 'replace') r.rack.on = false; // the cage hoop is the headache rack (ctx.r only)
  const veh = r.veh, rail = r.rail, deck = r.deck, cab = r.cab, frm = r.frm, mnt = r.mnt, clr = r.clr, pr = r.print;
  const ctx = { r, veh, warnings: [] };
  const wb = num(veh.wb, 313);
  const R = num(veh.tireDia, 120.7) / 2, W = num(veh.tireW, 45);
  ctx.wb = wb;
  ctx.scaleDen = num(veh.scale, 10);
  ctx.inch = (x) => (x * 25.4) / ctx.scaleDen; // real inches → model mm (scale-true sizes)
  const style = STYLES.includes(r.body && r.body.style) ? r.body.style : 'flatbed';
  ctx.style = style;
  ctx.tire = { R, W, wb, trackHalf: num(veh.track, 222) / 2, bump: num(veh.bump, 15), artic: num(veh.artic, 25), articUse: clr.articLimit == null ? num(veh.artic, 25) : num(clr.articLimit, 25), steer: num(veh.steer, 35) };
  // rails
  const inside = num(rail.inside, 78), rt = num(rail.t, 2.5);
  ctx.rail = { inside, t: rt, outside: inside + 2 * rt, cl: inside / 2 + rt / 2, top: num(rail.top, 62), h: num(rail.h, 26) };
  ctx.rail.bot = ctx.rail.top - ctx.rail.h;
  // print calibration (v0.24.0: no material; shrink 0 % and fit 0.25 mm unless set)
  const holeComp = num(pr.holeComp, 0.2);
  ctx.mat = { shrink: pr.shrink == null ? 0 : num(pr.shrink, 0), holeComp };
  ctx.fit = mnt.fit == null ? 0.25 : num(mnt.fit, 0.25);
  ctx.bed = PRESETS.printers[pr.printer]?.bed || [num(pr.bedX, 256), num(pr.bedY, 256), num(pr.bedZ, 256)];
  ctx.lineW = num(pr.nozzle, 0.4);
  // cab
  const cp = PRESETS.cabs[cab.preset] || PRESETS.cabs.late60s;
  const cabW = cab.w == null ? cp.w : num(cab.w, cp.w), cabLen = cab.len == null ? cp.len : num(cab.len, cp.len), cabH = cab.h == null ? cp.h : num(cab.h, cp.h);
  const rockerZ = num(cab.rockerZ, 45);
  ctx.cab = {
    backX: num(cab.backX, -148), w: cabW, len: cabLen, h: cabH, rockerZ, roofZ: rockerZ + cabH,
    winBot: cab.winBot == null ? rockerZ + 0.62 * cabH : num(cab.winBot, 0), winTop: cab.winTop == null ? rockerZ + 0.9 * cabH : num(cab.winTop, 0),
    gap: num(cab.gap, 5), show: cab.show !== false, source: cab.source,
  };
  // v0.6: body rocker line (anything hung below the deck between the axles stops here) and the slider envelope
  ctx.body = { rockerZ: r.body.rockerZ == null || !Number.isFinite(+r.body.rockerZ) ? rockerZ : clamp(+r.body.rockerZ, 5, 200), rockerSet: r.body.rockerZ != null };
  ctx.slider = sliderGeom(ctx, r.slider);
  // deck extents
  const xF = ctx.cab.backX - ctx.cab.gap;
  let xR = deck.len == null ? -wb - num(deck.rearOH, 40) : xF - num(deck.len, 200);
  if (xR > xF - 40) xR = xF - 40;
  const skirtOn = !!r.skirt.on && !['service', 'dump', 'stake', 'camper'].includes(style);
  let w = num(deck.w, 196);
  if (skirtOn && r.skirt.wMode === 'tires') w = Math.round((num(veh.track, 222) + num(veh.tireW, 45) + 2 * num(clr.gap, 4)) * 2) / 2; // skirt covers the tires
  const ds = clamp(num(deck.detailScale, 1), 0.5, 2);
  ctx.deck = { xF, xR, len: xF - xR, w, half: w / 2, plateT: num(deck.plateT, 3), cornerR: num(deck.cornerR, 2), surface: deck.surface, ds, rearOH: -wb - xR, fHalf: w / 2 };
  ctx.frm = { sillW: num(frm.sillW, 6) * 1, sillH: num(frm.sillH, 8), xmemPitch: Math.max(15, num(frm.xmemPitch, 40)), xmemW: num(frm.xmemW, 6), xmemH: num(frm.xmemH, 8), perimH: num(frm.perimH, 8), perimT: num(frm.perimT, 2) };
  const underDepth = Math.max(ctx.frm.sillH, ctx.frm.xmemH, ctx.frm.perimH);
  ctx.mnt = { style: mnt.style, wall: num(mnt.wall, 3), len: num(mnt.len, 14), cheek: num(mnt.cheek, 18), bolt: num(mnt.bolt, 3), postD: num(mnt.postD, 6.5), magD: num(mnt.magD, 10), magT: num(mnt.magT, 3) };
  ctx.adj = adjGeom(ctx, r);
  { // v0.6.2 saddle extent: grows along the rail to hold the extra holes, and its cheeks reach down for grid rows
    const m = ctx.mnt, aj = ctx.adj, rl = ctx.rail, clearD = m.bolt + 0.2 + ctx.mat.holeComp, edge = Math.max(m.wall, 3 * ctx.lineW);
    m.clearD = clearD; m.boltZ = rl.top - Math.min(rl.h / 2, m.cheek - 4);
    m.x0 = -m.len / 2; m.x1 = m.len / 2; m.cheekBot = rl.top - m.cheek;
    if (aj.on && m.style !== 'inboard') {
      m.x0 = Math.min(m.x0, Math.min(...aj.dxs) - clearD / 2 - edge); m.x1 = Math.max(m.x1, Math.max(...aj.dxs) + clearD / 2 + edge);
      m.cheekBot = Math.min(m.cheekBot, m.boltZ - aj.lifts[aj.lifts.length - 1] - clearD / 2 - edge);
    }
    m.lenEff = m.x1 - m.x0; m.cheekEff = rl.top - m.cheekBot;
  }
  // stations: x measured from rear axle (+ forward); snap to rail holes when given. v0.6.2: with extra bracket holes,
  // the station goes where one of the bracket's holes lines up with a rail hole, nearest the nominal station
  let stations = (mnt.x || []).map((v) => -wb + num(v, 0)), use = stations.map(() => null);
  if (rail.holes && rail.holes.length) stations = stations.map((sx, i) => { const q = snapToHole(sx, rail.holes, wb, ctx.adj); use[i] = q.use; return q.x; });
  const keep = stations.map((sx) => sx < xF - 4 && sx > xR + 4);
  ctx.mnt.stations = stations.filter((_, i) => keep[i]); ctx.mnt.use = use.filter((_, i) => keep[i]);
  // v0.5 between-rail mounts: the deck sits on the rail tops; sills move just inboard of the rails
  const seated = mnt.style === 'inboard';
  ctx.mnt.seated = seated;
  ctx.rail.sillY = seated ? inside / 2 - ctx.fit - ctx.frm.sillW / 2 : ctx.rail.cl;
  ctx.tab = seated ? tabGeom(ctx, r, mnt.style) : null;
  // tire sweep
  ctx.poses = tirePoses(ctx);
  // v0.6.2: every bed position the bracket holes allow (the chassis moves −b under the bed); wheelPosition uses only b = 0
  if (ctx.adj.on && ctx.adj.bs.length > 1) for (const k of ['rear', 'front']) { const base = ctx.poses[k].slice(); for (const b of ctx.adj.bs) if (b !== 0) for (const p of base) ctx.poses[k].push({ ...p, cx: p.cx - b, name: `${p.name}@${b}`, shift: b }); }
  ctx.sweepPts = { rear: ctx.poses.rear.map((p) => ({ p, pts: tirePoints(p, R, W, 48) })), front: ctx.poses.front.map((p) => ({ p, pts: tirePoints(p, R, W, 48) })) };
  // deck height
  const lowTop = seated ? ctx.rail.top + ctx.deck.plateT : ctx.rail.top + ctx.mnt.wall + ctx.frm.sillH + ctx.deck.plateT;
  let topZ;
  // flat deck: 'clear' rides over the sweep; 'notch' stays low (or manual) with framed cut-outs
  const hm = clr.mode === 'flat' ? (clr.flatHeight === 'clear' ? 'clear' : deck.heightMode === 'manual' ? 'manual' : 'low') : deck.heightMode;
  ctx.heightMode = hm;
  if (hm === 'clear') {
    const zU = sweepMaxZ(ctx, xR, xF, -w / 2, w / 2) + num(clr.gap, 4) + 0.6; // +0.6: sampled-sweep margin
    topZ = Math.max(lowTop, zU + underDepth + ctx.deck.plateT);
  } else if (hm === 'manual') topZ = num(deck.topZ, lowTop);
  else topZ = lowTop;
  ctx.deck.topZ = topZ; ctx.deck.lowTop = lowTop;
  ctx.deck.plateBot = topZ - ctx.deck.plateT;
  // inboard tabs hang below the rail top: on a deck seated on the rails, the frame grows to the tab depth so the
  // underside stays one flat plane (the deck still prints top-up with no supports)
  let uDepth = underDepth;
  if (ctx.tab && ctx.tab.kind === 'inboard') {
    const need = ctx.deck.plateBot - (ctx.rail.top - ctx.tab.hang);
    if (need > uDepth + 1e-9 && need <= underDepth + ctx.tab.hang + 0.01) { uDepth = need; ctx.frm.sillH = Math.max(ctx.frm.sillH, need); ctx.frm.xmemH = Math.max(ctx.frm.xmemH, need); ctx.frm.perimH = Math.max(ctx.frm.perimH, need); ctx.frm.grown = need; }
  }
  ctx.deck.under = ctx.deck.plateBot - uDepth; // common underside plane (flat for printing)
  ctx.deck.underDepth = uDepth;
  ctx.deck.sillBot = ctx.deck.plateBot - ctx.frm.sillH;
  if (topZ < lowTop - 0.01) ctx.warnings.push({ id: 'deckLow', step: 'deck', level: 'bad', msg: `Deck top ${topZ.toFixed(1)} is below the frame stack (${lowTop.toFixed(1)}). Raise it or thin the sills.` });
  ctx.frmClear = frameClearGeom(ctx, r); // v0.6.6
  // clearance zones (rear axle) — computed from the sweep
  const boxShape = clr.mode === 'tubs' && clr.tubShape !== 'round' && !!clr.tubAsBox;
  ctx.clr = {
    mode: clr.mode, gap: num(clr.gap, 4), wall: num(clr.tubWall, 1.6), shape: clr.tubShape, asBox: !!clr.tubAsBox,
    boxFwd: clr.boxFwd || 'length', boxAft: clr.boxAft || 'length', boxLenFwd: clamp(num(clr.boxLenFwd, 24), 0, 400), boxLenAft: clamp(num(clr.boxLenAft, 24), 0, 400),
    boxH: clr.boxH == null ? null : num(clr.boxH, null), boxDoors: clr.boxDoors == null ? null : clamp(Math.round(num(clr.boxDoors, 1)), 1, 12),
    boxToRack: boxShape && clr.boxFwd === 'toRack', flatHeight: clr.flatHeight === 'clear' ? 'clear' : 'notch',
  };
  // edge frame (raised side rail, tapered skirt, framed wheel cut-outs)
  const eg = frm.edge || {};
  const lipRoom = style !== 'stake' && style !== 'camper'; // v0.44.0: Auto leaves it off a stake body, whose sides, posts and gates stand on that edge
  const lipOn = eg.lip === 'on' || ((eg.lip === 'auto' || eg.lip == null) && clr.mode === 'flat' && lipRoom);
  ctx.edge = {
    lip: lipOn, lipH: clamp(num(eg.lipH, 5), 0.5, 30), lipW: clamp(num(eg.lipW, 2.4), 0.8, 12),
    lipFront: eg.lipFront === 'on' ? true : eg.lipFront === 'off' ? false : !r.rack.on,
    skirtTaper: !!eg.skirtTaper, notchFrame: eg.notchFrame !== false && (clr.mode === 'flat' || (clr.mode === 'notch' && lipOn)),
  };
  ctx.zones = clr.mode === 'none' ? [] : wheelZones(ctx);
  // per-side over-wheel state (v0.3): auto follows the mode; box / none override it on that side
  const owSt = (s) => { const v = s > 0 || clr.overWheelLink !== false ? clr.overWheelL : clr.overWheelR; return v === 'box' || v === 'none' ? v : 'auto'; };
  ctx.clr.side = {};
  const lipAuto = (eg.lip === 'auto' || eg.lip == null) && lipRoom, lipSide = {};
  for (const s of [1, -1]) {
    const st = owSt(s); let kind;
    if (st === 'box') kind = 'box';
    else if (st === 'none') kind = clr.offClear === 'fender' ? 'fender' : (eg.notchFrame !== false ? 'frame' : 'notch');
    else if (clr.mode === 'tubs') kind = clr.tubShape === 'round' ? 'round' : 'box';
    else if (clr.mode === 'fenders') kind = 'fender';
    else if (clr.mode === 'flat' || clr.mode === 'notch') kind = ctx.edge.notchFrame ? 'frame' : 'notch';
    else kind = 'none';
    const comps = !!clr.tubAsBox && (kind === 'box' || (st === 'none' && clr.mode === 'tubs' && clr.tubShape !== 'round' && style !== 'camper')); // v0.73.0: the camper's walls stand where those boxes would go
    ctx.clr.side[s] = { state: st, kind, comps, toRack: comps && clr.boxFwd === 'toRack' };
    lipSide[s] = eg.lip === 'on' || (lipAuto && (clr.mode === 'flat' || st === 'none'));
  }
  ctx.clr.boxToRack = ctx.clr.side[1].toRack || ctx.clr.side[-1].toRack;
  ctx.edge.lipSide = lipSide; ctx.edge.lip = lipSide[1] || lipSide[-1];
  // service body: the floor narrows to the compartments' inner walls (tire-driven)
  ctx.svc = null;
  if (style === 'service') ctx.svc = serviceGeom(ctx, r);
  ctx.bumperAutoW = bumperAutoW(ctx); // v0.47.0
  // skirts (skirted hauler, open deck, or a plain flatbed with skirts on)
  ctx.skirt = null;
  if (skirtOn) {
    const sk = r.skirt, inch = ctx.inch;
    const depth = sk.depth == null ? inch(style === 'open' ? 6 : 20) : clamp(+sk.depth, 4, 150);
    const rearDepth = sk.rearDepth == null ? inch(14) : clamp(+sk.rearDepth, 4, 150);
    const zB = Math.max(ctx.body.rockerZ, ctx.deck.plateBot - depth), zBR = Math.max(ctx.body.rockerZ, ctx.deck.plateBot - rearDepth);
    ctx.skirt = { depth, rearDepth, zB, zBR, boxD: sk.boxDepth == null ? inch(16) : clamp(+sk.boxDepth, 8, 80), boxes: sk.boxes !== 'off', steps: sk.steps !== false, wMode: sk.wMode === 'tires' ? 'tires' : 'cab', integral: sk.print === 'integral' && deck.surface !== 'diamond', wantIntegral: sk.print === 'integral',
      rearCorners: ['wrap', 'lap', 'separate'].includes(sk.rearCorners) ? sk.rearCorners : 'wrap', wrapMax: clamp(num(sk.wrapMax, 80), 20, 300) };
  }
  ctx.shk = shockGeom(ctx, r); // v0.6.3, before the cage so the foot-site map sees the cut-outs
  if (!ctx.shk && PRESETS.shocks[r.veh.preset] && r.shk) {
    const probe = shockGeom(ctx, { ...r, shk: { ...r.shk, on: true } });
    if (probe && probe.need) ctx.warnings.push({ id: 'shkHint', step: 'clearance', level: 'info', msg: `The rear shock tops${shockEstimated(r).length ? ' (this frame\'s estimate)' : ''} reach z ${probe.zTop.toFixed(0)}, above the deck underside at ${ctx.deck.under.toFixed(1)}. Turn on Shock clearance (Tire clearance → Rear shocks) to cut the deck around them.` });
  }
  ctx.rack = rackGeom(ctx, r.rack);
  ctx.cageEnv = cageEnv(ctx, r);
  ctx.cage = r.cage && r.cage.on ? cageGeom(ctx, r) : null;
  ctx.keepouts = expandKeepouts(r.keepouts, num(r.ko.gap, 2));
  ctx.koMode = r.ko.mode;
  ctx.scaleDen = num(veh.scale, 10);
  ctx.flaps = flapLayout(ctx, r.rear);
  // v0.6: values the chosen frame preset still estimates
  const est = estimatedItems(r);
  ctx.frameEst = est;
  if (est.length) ctx.warnings.push({ id: 'frameEstimated', step: 'vehicle', level: 'info', msg: `Frame values still estimated (caliper them under Measured on my truck): ${est.map((k) => MEAS_FIELDS[k].short).join(', ')}.${est.includes('tabAt') && r.tab.at == null && ctx.tab ? ` The tabs are placed ${PRESETS.tabs[ctx.tab.kind].autoBack} mm behind the deck front until the tab position is measured.` : ''}` });
  // v0.6: printer enclosure (v0.24.0: unused since the open-frame material check went; kept for the report)
  const prn = PRESETS.printers[pr.printer] || {};
  ctx.enclosed = prn.enclosed == null ? null : !!prn.enclosed; ctx.printerLabel = prn.label || pr.printer;
  return ctx;
}

// ---------------- v0.6 slider envelope ----------------
// The slider/skid app doesn't place its sliders fore and aft, so they are centred between the axles unless `at` (mm
// forward of the rear axle) is set. Across: from the rail outside face (ref 'chassis') or in from the body edge ('body').
// Up: the slider body hangs `gap` below the body rocker line and is `thk` thick. One box per side (a keep-out).
export function sliderGeom(ctx, sl) {
  if (!sl || !sl.on) return null;
  const wb = ctx.wb, len = clamp(num(sl.len, 230), 10, 600), w = clamp(num(sl.w, 38), 2, 120), gap = clamp(num(sl.gap, 8), 0, 60), thk = clamp(num(sl.thk, 12), 1, 60);
  const yIn = sl.ref === 'body' ? Math.max(0, num(sl.bodyW, 150) / 2 - w) : num(sl.chassisW, 83) / 2, yOut = yIn + w;
  const at = sl.at == null || !Number.isFinite(+sl.at) ? wb / 2 : +sl.at, xc = -wb + at;
  const zTop = ctx.body.rockerZ, z0 = Math.max(0, zTop - gap - thk);
  const g = { len, w, gap, thk, at, auto: sl.at == null, x0: xc - len / 2, x1: xc + len / 2, yIn, yOut, z0, zTop, zBody: zTop - gap };
  // the keep-out is the slider body itself (the gap above it, up to the rocker line, is body clearance, not slider)
  g.boxes = [1, -1].map((s) => ({ s, bb: [g.x0, g.x1, s > 0 ? yIn : -yOut, s > 0 ? yOut : -yIn, z0, g.zBody] }));
  return g;
}

// ---------------- v0.6.4 default builds per frame family ----------------
// A whole bed design (everything but the vehicle, rails, calipered frame values and print settings) that loads when the
// user switches to a frame of that family, and from the "Default … build" button. The chassis numbers, the tab position
// a calipered frame gives, and the shock geometry still come from the chosen frame preset.
// vr: the owner's long tab-frame work-flatbed design link (2026-10-15): skirted hauler, late-60s cab block, 160 × 130 planks deck,
// between-rail tabs, slatted hidden-bolt rack, tube bumper with oval lights and gooseneck ball, rear shock cut-outs.
export const BUILDS = {
  vr: { label: 'Default long tab-frame build', recipe: {"body":{"style":"skirted","rockerZ":null},"keepouts":[],"ko":{"mode":"cut","gap":2},"cab":{"source":"block","preset":"late60s","backX":-223,"w":null,"len":null,"h":null,"rockerZ":45,"winBot":null,"winTop":null,"gap":5,"show":true,"file":null,"fileRot":[]},"deck":{"len":160,"rearOH":90,"w":130,"heightMode":"low","topZ":null,"plateT":3.5,"surface":"planks","diaPitch":3,"diaH":0.4,"plankW":10,"grooveW":0.6,"grooveD":0.4,"cornerR":2,"detailScale":1.25},"clr":{"mode":"none","gap":4,"tubWall":1.6,"tubShape":"box","tubAsBox":true,"boxFwd":"length","boxLenFwd":24,"boxAft":"length","boxLenAft":24,"boxH":null,"boxDoors":null,"flatHeight":"notch","articLimit":null,"overWheelL":"none","overWheelR":"auto","overWheelLink":true,"offClear":"notch","archStyle":"radius"},"frm":{"sillW":6,"sillH":8,"xmemPitch":40,"xmemW":6,"xmemH":8,"perimH":8,"perimT":2,"edge":{"lip":"on","lipH":5,"lipW":2.7,"lipFront":"auto","skirtTaper":false,"notchFrame":true}},"mnt":{"style":"inboard","x":[140,70],"fit":null,"wall":3,"len":14,"cheek":11,"bolt":3,"postD":6.5,"magD":10,"magT":3,"adj":{"mode":"off","fwd":1,"aft":1,"pitchX":5,"rows":2,"pitchZ":5,"shims":true}},"rack":{"on":true,"print":"separate","attach":"hidden","pegD":4,"pegL":6,"w":null,"h":70,"d":10,"post":6,"style":"slats","slats":4,"slatT":3,"mesh":4,"lean":0,"topBar":"none","detailScale":1,"corner":"rounded","cornerAngle":58,"cornerSize":39,"cornerR":12.5,"hiddenFix":"selfTap","hiddenHead":"socket","hiddenPad":true,"hiddenDowel":true,"bands":[{"h":1,"fill":"mesh"}],"lights":"none"},"boxes":[],"stakes":{"pockets":false,"pitch":61,"sides":"none","sideH":30,"rubRail":true,"tiedowns":"none"},"rear":{"bumper":"tube","bumperW":130,"receiver":false,"lights":"oval","plate":true,"plateW":30,"plateH":15,"flapLink":true,"flapL":{"on":false,"w":null,"h":null,"ground":15,"t":1.2,"gap":6,"yOff":0,"cornerR":2},"flapR":{"on":false,"w":null,"h":null,"ground":15,"t":1.2,"gap":6,"yOff":0,"cornerR":2},"gooseneck":"ball","gnFwd":-30,"markers":true},"skirt":{"on":false,"depth":null,"rearDepth":null,"boxes":"off","boxDepth":null,"steps":false,"wMode":"cab","print":"separate","rearCorners":"wrap","wrapMax":80},"svc":{"topZ":null,"depth":null,"frontBottomZ":null,"rearBottomZ":null,"tailgate":true},"ladder":{"on":false,"h":null,"tube":null,"overCab":false,"overCabLen":60},"stakeBody":{"h":null,"slats":4,"rear":"gates"},"dump":{"sideH":15,"upper":"mesh","ribs":true,"bulkheadH":null,"shield":true,"shieldLen":null,"rearDoor":"barn"},"weld":{"on":false,"look":"custom","skill":0.2,"seed":1,"process":"tig","pattern":"continuous","stitchLen":null,"stitchPitch":null,"leg":1.2,"ripplePitch":null,"rippleDepth":0.2,"classes":{"edge":true,"box":true,"rack":true,"rear":true,"frame":true,"hidden":false},"decorative":true,"plug":true,"spatter":"auto","pores":"auto","skips":"auto","groups":{"deck":{"skill":null,"process":null,"pattern":null},"rack":{"skill":null,"process":"stick","pattern":"stitch"},"boxes":{"skill":null,"process":null,"pattern":null},"rear":{"skill":null,"process":null,"pattern":null},"mounts":{"skill":null,"process":null,"pattern":null},"body":{"skill":null,"process":null,"pattern":null},"stakes":{"skill":null,"process":null,"pattern":null}},"export":"merged","preview":"smooth","tint":false,"draw":false,"off":["clr.frame.L","clr.frame.R"]},"tab":{"at":null,"pitch":45,"count":2,"drop":6.4,"pilot":2.6,"depth":16.5,"blockLen":8,"reach":20.5,"hang":10.4,"bridgeDrop":3,"locators":true,"locLen":19.3,"locT":8.4,"locAhead":25.2,"reliefs":[],"reliefOut":null,"through":true},"cage":{"on":false,"style":"chase","seed":90824,"locks":["H","width"],"L":null,"Wf":null,"Wt":127,"Wr":105,"H":75,"lean":0,"od":null,"od2":null,"bendR":13.5,"hoopTop":"flat","notch":15,"hoopBrace":"X","planX":true,"rearBar":true,"rearBarH":12,"H2":52,"towerSet":14,"spareD":72,"bays":4,"rearFrac":0.52,"roof":"spine","Wout":null,"barH":13,"midU":0.58,"Wmid":91,"tailH":34,"kickU":0.37,"asRack":"replace","lightTab":false,"print":"auto","footSnap":true},"slider":{"on":false,"len":230,"w":38,"ref":"chassis","chassisW":83,"bodyW":150,"gap":8,"thk":12,"at":null},"comp":{"on":false,"cls":"class2","maxTireOD":120.65,"noRearSteer":true,"tireInsideBed":false,"minBreakover":null,"notes":""},"shk":{"on":true,"kind":"tower","x":60,"y":47,"z":22,"od":16,"loDx":-4,"loY":52,"loDz":-4,"towerLen":18,"towerAbove":5,"gap":2,"span":"side","cover":"open","frame":true}} },
};
export function applyBuild(r, key) {
  const b = BUILDS[key]; if (!b) return r;
  const n = normalizeRecipe(JSON.parse(JSON.stringify(b.recipe)));
  for (const k of Object.keys(b.recipe)) if (k in n) r[k] = JSON.parse(JSON.stringify(n[k]));
  const pk = r.veh && r.veh.preset;
  if (PRESETS.chassis[pk]) { applyShockPreset(r, pk); applyMeasured(r, pk); }
  return r;
}

// ---------------- chassis presets (app + tests) ----------------
// Vehicle + rails; flat-plate presets also set their frame-tab mount. opt.bed also applies the reference bed size;
// opt.build (v0.6.4) loads the frame family's default build instead (BUILDS).
export function applyChassis(r, key, opt = {}) {
  const p = PRESETS.chassis[key]; if (!p) return r;
  r.veh.preset = key;
  Object.assign(r.veh, { wb: p.wb, track: p.track, tireDia: p.tireDia, tireW: p.tireW, bump: p.bump, artic: p.artic, steer: p.steer });
  Object.assign(r.rail, { inside: p.inside, t: p.t, h: p.h, top: p.top });
  r.veh.tire = (PRESETS.tires.find((t) => Math.abs(t.dia - p.tireDia) < 0.05 && Math.abs(t.w - p.tireW) < 0.05) || {}).id || '';
  if (p.mount) {
    const at = r.mnt.style === p.mount && r.tab ? r.tab.at : null;
    r.mnt.style = p.mount; r.tab = { ...defaultTab(p.mount), ...(p.tab ? JSON.parse(JSON.stringify(p.tab)) : {}), at };
  }
  else if (r.tab && r.tab.reliefs) { const own = JSON.stringify(r.tab.reliefs); if (Object.values(PRESETS.chassis).some((q) => q.tab && JSON.stringify(q.tab.reliefs) === own)) r.tab.reliefs = []; // v0.56.0: another frame's reliefs stay with that frame
    for (const k of ['pitch', 'drop']) if (Object.values(PRESETS.chassis).some((q) => q.tab && k in q.tab && +r.tab[k] === q.tab[k])) r.tab[k] = defaultTab()[k]; } // v0.64.0: nor its hole spacing
  if (opt.build && p.build && BUILDS[p.build]) applyBuild(r, p.build); // v0.6.4: the frame family's default bed design
  else if (opt.bed && p.bed) applyRefBed(r, key);
  applyShockPreset(r, key); // v0.6.3: geometry only (on / span / cover / gap stay the user's)
  applyMeasured(r, key); // v0.6: calipered values for this frame win over the preset's estimates
  // v0.63.0: a width that came from a plain deck's card follows the new frame's tires
  const g = r.body && r.body.card && r.body.card.gave;
  if (g && 'deck.w' in g && r.deck.len == null && r.deck.w === g['deck.w']) r.deck.w = g['deck.w'] = cardValue('deck.w', r);
  return r;
}
export function applyShockPreset(r, key) {
  const q = PRESETS.shocks[key]; if (!q) return r;
  r.shk = { ...defaultShk(), ...(r.shk || {}) };
  for (const k of SHK_GEOM) if (k in q) r.shk[k] = q[k];
  r.shk.hole = ''; // v0.41.0: the holes belong to the frame
  return r;
}
export function applyRefBed(r, key) {
  const p = PRESETS.chassis[key]; if (!p || !p.bed) return r;
  r.deck.len = p.bed.len; r.deck.w = p.bed.w; r.deck.plateT = p.bed.plateT;
  return r;
}

// ---------------- v0.47.0 bed sizes (Flatbed_On_Rails_and_Bed_Sizes_Spec.md) ----------------
// inches = a real bed's length × width (made to the model scale); mm = a crawler bed, the same at any scale. styles: the body
// styles that list it. Nothing about the choice is saved: a design is on a size when its length and width match.
export const BED_SIZES = [
  { id: 'c130', label: 'Crawler bed', mm: [160, 130], styles: ['flatbed'] },
  { id: 'c157', label: 'Crawler bed', mm: [160, 157], styles: ['flatbed', 'open'] },
  { id: 'ft7', label: '7 ft bed', inches: [84, 84], styles: ['flatbed', 'skirted', 'open', 'stake'] },
  { id: 'svc7', label: '7 ft service body', inches: [80, 79], styles: ['service'] },
];
export function bedSizes(r) {
  const den = num(r.veh && r.veh.scale, 10), style = (r.body && r.body.style) || 'flatbed';
  return BED_SIZES.filter((q) => q.styles.includes(style)).map((q) => { const [len, w] = q.mm || q.inches.map((v) => Math.round((v * 25.4) / den)); return { id: q.id, len, w, label: `${q.label} · ${len} × ${w}` }; });
}
// 'auto' = length from the cab and the overhang; 'custom' = typed and on no size
const tireWide = (r) => !!(r.skirt && r.skirt.wMode === 'tires' && (r.body.style === 'skirted' || r.skirt.on));
export function bedSizeOf(r) {
  if (r.deck.len == null) return 'auto';
  if (tireWide(r)) return 'custom'; // the width comes from the tires there
  const q = bedSizes(r).find((b) => b.len === +r.deck.len && b.w === +r.deck.w); return q ? q.id : 'custom';
}
// Sets length, width and (where the style has stake pockets) 24 in stake spacing. 'auto' takes the length from the cab again, and leaving a size, the style's own width and spacing; typed ones stay.
export function applyBedSize(r, id) {
  const base = defaultRecipe(), pre = STYLE_PRESETS[r.body.style] || {}, q = bedSizes(r).find((b) => b.id === id);
  if (q) { if (tireWide(r)) r.skirt.wMode = 'cab'; r.deck.len = q.len; r.deck.w = q.w; if (r.stakes.pockets) r.stakes.pitch = 61; }
  else if (id === 'auto') { const on = bedSizeOf(r); r.deck.len = null; if (on === 'auto' || on === 'custom') return r; r.deck.w = r.body.card ? cardValue('deck.w', r) : base.deck.w; if (r.body.card) { r.body.card.gave['deck.w'] = r.deck.w; r.body.card.had['deck.w'] ??= base.deck.w; } r.stakes.pitch = pre['stakes.pitch'] ?? base.stakes.pitch; }
  return r;
}

// ---------------- v0.6.2 extra rail-hole positions ----------------
// bs: bed positions (mm, + forward) the holes allow; dxs: matching hole offsets on the bracket (dx = −b);
// lifts: grid row lifts (row k: the bed sits k·pitchZ higher on the hole k·pitchZ lower on the bracket).
// The step can't be smaller than the hole plus 3 lines of plastic.
export function adjGeom(ctx, r) {
  const a = { ...defaultAdj(), ...((r.mnt && r.mnt.adj) || {}) }, style = r.mnt.style, seated = style === 'inboard';
  const mode = ['inline', 'grid'].includes(a.mode) && ADJ_STYLES.includes(style) ? a.mode : 'off';
  const P = seated ? PRESETS.tabs[style] : null;
  const holeD = seated ? clamp(num(r.tab.pilot, P.pilot), 1.6, 5) : num(r.mnt.bolt, 3) + 0.2 + ctx.mat.holeComp;
  const minStep = Math.round((holeD + 3 * ctx.lineW) * 100) / 100;
  const fwd = mode === 'off' ? 0 : clamp(Math.round(num(a.fwd, 1)), 0, 4), aft = mode === 'off' ? 0 : clamp(Math.round(num(a.aft, 1)), 0, 4);
  const rows = mode === 'grid' ? clamp(Math.round(num(a.rows, 2)), 2, 4) : 1;
  const pX = Math.max(minStep, clamp(num(a.pitchX, 5), 1, 30)), pZ = Math.max(minStep, clamp(num(a.pitchZ, 5), 1, 30));
  const bs = []; for (let i = -aft; i <= fwd; i++) bs.push(Math.round(i * pX * 1000) / 1000);
  const lifts = []; for (let k = 0; k < rows; k++) lifts.push(Math.round(k * pZ * 1000) / 1000);
  return { on: mode !== 'off' && (fwd + aft > 0 || rows > 1), mode, fwd, aft, rows, pitchX: pX, pitchZ: pZ, raisedX: num(a.pitchX, 5) < minStep - 1e-9, raisedZ: mode === 'grid' && num(a.pitchZ, 5) < minStep - 1e-9,
    minStep, holeD, shims: a.shims !== false, bs, dxs: bs.map((b) => (b === 0 ? 0 : -b)), lifts, n: bs.length * rows };
}
// The bracket position nearest x where one of its holes lines up with a listed rail hole (mm from the rear axle).
function snapToHole(x, holes, wb, aj) {
  const dxs = aj && aj.on ? aj.dxs : [0];
  let best = { x, d: Infinity, use: null };
  for (const h of holes) { const hx = -wb + num(h, 0); for (const dx of dxs) { const X = hx - dx, d = Math.abs(X - x); if (d < best.d - 1e-9) best = { x: X, d, use: { hole: hx + wb, dx, b: -dx } }; } }
  return best;
}

// ---------------- v0.5 frame-tab pattern ----------------
// Hole x positions (world) for the between-rail tabs; `at` snaps to the nearest rail hole.
function tabGeom(ctx, r, kind) {
  const t = r.tab || {}, P = PRESETS.tabs[kind], d = ctx.deck, wb = ctx.wb;
  const g = {
    kind, pitch: clamp(num(t.pitch, P.pitch), 4, 200), count: clamp(Math.round(num(t.count, P.count)), 1, 4), drop: clamp(num(t.drop, P.drop), 1.5, 30),
    pilot: clamp(num(t.pilot, P.pilot), 1.6, 5), depth: clamp(num(t.depth, P.depth), 3, 40),
    blockLen: clamp(num(t.blockLen, 8), 4, 40), reach: clamp(num(t.reach, 20.5), 6, 60), hang: clamp(num(t.hang, 10.4), 4, 40), bridgeDrop: clamp(num(t.bridgeDrop, 3), 0, 30),
    through: !!t.through, locators: t.locators !== false, locLen: clamp(num(t.locLen, 19.3), 4, 60), locT: clamp(num(t.locT, 8.4), 1.2, 20), locAhead: clamp(num(t.locAhead, 25.2), -200, 200),
    reliefs: (t.reliefs || []).map((q) => [Math.min(q[0], q[1]), Math.max(q[0], q[1])]), reliefOut: t.reliefOut == null ? null : clamp(+t.reliefOut, 0, 200),
  };
  const autoX = d.xF - P.autoBack;
  let x1 = t.at == null ? autoX : -wb + num(t.at, 0);
  g.use = null;
  if (r.rail.holes && r.rail.holes.length && t.at != null) { const q = snapToHole(x1, r.rail.holes, wb, ctx.adj); x1 = q.x; g.use = q.use; }
  g.x1 = x1; g.atAuto = autoX + wb; g.at = x1 + wb;
  g.holes = Array.from({ length: g.count }, (_, i) => x1 - i * g.pitch);
  g.face = ctx.rail.inside / 2 - ctx.fit; // block end face (rail inside face minus the side fit)
  // v0.6.2: extra rail-hole positions. Tab blocks grow to hold every pilot (3 lines of plastic past the outermost);
  // grid rows hang the tabs deeper. Overlapping grown tab blocks merge into one.
  const aj = ctx.adj, l3 = 3 * ctx.lineW;
  g.grownLen = null; g.grownH = null; g.grownHang = null;
  if (aj && aj.on) {
    const dz = (aj.rows - 1) * aj.pitchZ, ext = [Math.min(...aj.dxs) - g.pilot / 2 - l3, Math.max(...aj.dxs) + g.pilot / 2 + l3];
    const iv = g.holes.map((X) => [X + Math.min(-g.blockLen / 2, ext[0]), X + Math.max(g.blockLen / 2, ext[1])]).sort((a, b) => a[0] - b[0]);
    const blocks = []; for (const q of iv) { const lb = blocks[blocks.length - 1]; if (lb && q[0] <= lb[1] + 0.5) lb[1] = Math.max(lb[1], q[1]); else blocks.push(q.slice()); }
    g.blocks = blocks; g.merged = blocks.length < g.holes.length;
    if (ext[1] - ext[0] > g.blockLen + 1e-9) g.grownLen = ext[1] - ext[0];
    const hang = g.drop + dz + g.pilot / 2 + l3; if (dz > 0 && hang > g.hang + 1e-9) { g.grownHang = hang; g.hang = hang; }
  }
  if (!g.blocks) g.blocks = g.holes.map((X) => [X - g.blockLen / 2, X + g.blockLen / 2]);
  g.span = [Math.min(...g.blocks.map((b) => b[0])), Math.max(...g.blocks.map((b) => b[1]))];
  // screw: rail + engagement (≥ 2.5 d = 7.5, ≤ pilot depth − 0.5)
  const want = ctx.rail.t + 9, L = stockScrew(want), eng = (L ?? want) - ctx.rail.t;
  g.screw = { L, need: want, eng, okEng: eng >= 7.5 - 1e-9 && eng <= g.depth - 0.5 + 1e-9 };
  return g;
}

// ---------------- v0.5 bed cage ----------------
// Envelope the cage defaults come from: the chassis preset's reference cage, else the deck and cab.
export function cageEnv(ctx, r) {
  const d = ctx.deck, pre = (PRESETS.chassis[r.veh.preset] || {}).cage || null, c = r.cage || {};
  const od = num(c.od, pre && pre.od ? pre.od : 7);
  const footR = od / 2 + 1.5, margin = footR + 1, eg = ctx.edge, lipY = eg.lip ? Math.max(eg.lipSide[1] ? eg.lipW : 0, eg.lipSide[-1] ? eg.lipW : 0) : 0;
  let maxW = Math.max(30, 2 * (d.fHalf - lipY - margin)); // v0.5.1: feet stay off the raised side rail
  // wheel tubs and the boxes beside them stand on the deck: keep the cage between their inner walls
  for (const z of ctx.zones || []) { const sd = ctx.clr.side && ctx.clr.side[z.side]; if (z.needed && sd && (sd.kind === 'box' || sd.kind === 'round')) maxW = Math.max(30, Math.min(maxW, 2 * (z.yIn - ctx.clr.wall - margin - 0.5))); }
  let xFront = d.xF - margin;
  if (eg.lip && eg.lipFront) xFront = Math.min(xFront, (ctx.rack ? ctx.rack.backAt(d.topZ + eg.lipH) - (ctx.rack.integral ? -0.05 : 0.5) : d.xF) - eg.lipW - margin);
  if (ctx.rack) xFront = Math.min(xFront, Math.min(ctx.rack.backAt(d.topZ), ctx.rack.backAt(ctx.rack.zTop)) - margin);
  // auto-placed crossboxes stack behind the rack (or the deck front): the cage stands behind them
  // (v0.5.1: from where the toolbox module actually starts them: the rack's front edge less its bolt tabs, so the
  // feet are final before the stake pockets and boxes give way to them)
  let cross = 0; for (const b of r.boxes || []) if (b && b.type === 'crossbox' && b.x == null) cross += clamp(+b.len || 40, 8, 400) + 1;
  if (cross) {
    const rk = ctx.rack, tabsOn = rk && !rk.integral && (r.rack.attach === 'bolts' || r.rack.attach === 'both');
    const start = rk ? rk.x0 - (tabsOn ? 10 * rk.rds : 0) : d.xF;
    xFront = Math.min(xFront - cross - 1, start - cross - margin);
  }
  const xRear = d.xR + margin + (eg.lip ? eg.lipW : 0), maxL = Math.max(30, xFront - xRear);
  const roofH = clamp(ctx.cab.roofZ - d.topZ - 5, 30, 200);
  let H = roofH;
  if (pre && pre.H != null) H = pre.H; else if (pre && pre.Habove != null) H = pre.Habove - (d.topZ - ctx.rail.top);
  const Wf = pre && pre.Wf ? Math.min(pre.Wf, maxW) : maxW;
  return { railBand: [ctx.rail.inside / 2 - 3.2, ctx.rail.outside / 2 + 3.2], xFront, xRear, maxL, L: pre && pre.L ? Math.min(pre.L, maxL) : maxL, maxW, Wf, Wr: pre && pre.Wr ? Math.min(pre.Wr, maxW) : Math.round(0.5 * Wf), H: clamp(H, Math.max(30, 4 * od), 250), od, Wd: 2 * d.fHalf, footR, fromPreset: !!pre };
}
export function cageGeom(ctx, r) {
  const env = ctx.cageEnv || cageEnv(ctx, r), p0 = resolveCage(r.cage, env);
  if (p0.style === 'tripod' && p0.hoopTop !== 'flat') p0.hoopTop = 'flat'; // the spine starts on a straight top bar
  const z0 = ctx.deck.topZ, footR = p0.od / 2 + 1.5, map = footSiteMap(ctx);
  const lay = (p, x0) => {
    const G = cageGraph(p), W = (q) => [x0 - q[0], q[1], z0 + q[2]], bo = footBosses(G, p, footR);
    const feetW = G.feet.map(W), faults = feetW.map((f, k) => map.faults(f[0], f[1], bo.fr[k]));
    return { p, x0, G, W, bo, feetW, faults, nBad: faults.filter((q) => q.length).length, nAll: faults.reduce((t, q) => t + q.length, 0) };
  };
  const L0 = lay(p0, env.xFront); let L = L0, snap = null;
  const quick = (p, x0) => {
    const F = cageFeet(p), fr = L0.bo.fr, same = F.length === fr.length, Rmax = Math.max(...fr);
    if (SNAP_FAST) { let nBad = 0, nAll = 0; for (let k = 0; k < F.length; k++) { const c = map.count(x0 - F[k][0], F[k][1], same ? fr[k] : Rmax); if (c) nBad++; nAll += c; } return { nBad, nAll }; }
    const faults = F.map((q, k) => map.faults(x0 - q[0], q[1], same ? fr[k] : Rmax)); // boss sizes of the unsnapped cage
    return { nBad: faults.filter((q) => q.length).length, nAll: faults.reduce((t, q) => t + q.length, 0) };
  };
  if (L.nBad && r.cage.footSnap !== false) { snap = snapFeet(L, env, lay, quick); L = snap.best; }
  return { p: L.p, env, G: L.G, x0: L.x0, z0, W: L.W, footR, bosses: L.bo, feetW: L.feetW, footFaults: L.faults, snap, map, chk: graphChecks(L.G) };
}

// ---------------- v0.5.1 cage foot sites ----------------
// Where a cage foot may stand. A foot is a boss on the deck top with one M3 driven UP through the deck from below
// (the deck is spot-faced for the head), so it needs (a) deck under the whole boss, clear of the raised side rail,
// wheel cut-outs and their frames/tubs, and anything else standing on the deck there, and (b) nothing under the
// deck in the way of the screw head and driver: frame rails, saddles, frame tabs and locators,
// flap hangers, the plate bracket. Under-frame sills and cross-members don't count: the spot-face cuts through them.
// faults(x, y, R) → [{ id, msg }] for a foot at (x, y) whose boss has radius R (empty = a good site).
export function footSiteMap(ctx) {
  const d = ctx.deck, rl = ctx.rail, eg = ctx.edge, gap = CAGE_FOOT.gap, hR = CAGE_FOOT.headR, r = ctx.r;
  const boss = [], head = []; // plan rectangles [x0, x1, y0, y1, id, what]: boss = must clear the boss, head = must clear the screw head
  const big = 1e4;
  // deck extent and the raised side rail
  const lipEnd = ctx.rack ? ctx.rack.backAt(d.topZ + eg.lipH) - (ctx.rack.integral ? -0.05 : 0.5) : d.xF;
  const edge = { x0: d.xR, x1: d.xF, y: { 1: d.fHalf, '-1': d.fHalf } }, lip = { x0: 0, x1: 0, y: { 1: 0, '-1': 0 } };
  if (eg.lip) { lip.x0 = eg.lipW; if (eg.lipFront) { edge.x1 = Math.min(d.xF, lipEnd); lip.x1 = eg.lipW; } for (const s of [1, -1]) if (eg.lipSide[s]) lip.y[s] = eg.lipW; }
  // wheel cut-outs (notch / framed notch / tub / fender) and side boxes beside them
  const clrOn = ctx.clr.mode !== 'none' && ctx.style !== 'service';
  if (clrOn) for (const z of ctx.zones || []) {
    if (!z.needed) continue;
    const s = z.side, sd = ctx.clr.side[s], kind = sd.kind, round = kind === 'fender' || kind === 'round';
    const hx0 = round ? z.axleX - z.rHoop : z.x0, hx1 = round ? z.axleX + z.rHoop : z.x1;
    const w = kind === 'frame' ? ctx.frm.perimT : kind === 'notch' ? 0 : ctx.clr.wall;
    const what = kind === 'frame' || kind === 'notch' ? 'the wheel cut-out' : kind === 'fender' ? 'the fender' : 'the wheel tub';
    boss.push([hx0 - w, hx1 + w, ...(s > 0 ? [z.yIn - w, big] : [-big, -(z.yIn - w)]), 'wheel', what]);
    if (sd.comps) boss.push([-big, big, ...(s > 0 ? [z.yIn - ctx.clr.wall, big] : [-big, -(z.yIn - ctx.clr.wall)]), 'box', 'the side boxes']);
  }
  // stake sides stand along the deck edges (plain stake pockets yield to a foot instead; see modules/stakes.js)
  const ds = d.ds, inch = ctx.inch;
  if (ctx.style === 'stake') { const band = d.fHalf - ctx.frm.perimT - 0.6 - inch(1.5) * ds - inch(1) * ds; for (const s of [1, -1]) boss.push([-big, big, ...(s > 0 ? [band, big] : [-big, -band]), 'stakes', 'the stake side']); }
  else if (r.stakes.pockets && r.stakes.sides === 'stake') {
    const pd = 5 * ds;
    for (const s of [1, -1]) { const wallIn = eg.lipSide[s] ? Math.max(ctx.frm.perimT, eg.lipW) : ctx.frm.perimT, band = d.fHalf - wallIn - 0.6 - pd; boss.push([-big, big, ...(s > 0 ? [band, big] : [-big, -band]), 'stakes', 'the stake side']); }
  }
  // under the deck: frame rails (the screw can't be driven from below over a rail)
  const rb = [rl.inside / 2 - 3.2, rl.outside / 2 + 3.2];
  for (const s of [1, -1]) head.push([-big, big, ...(s > 0 ? rb : [-rb[1], -rb[0]]), 'rail', 'the frame rail']);
  // skirts hang below the deck edges and glue to a tab just inside the perimeter: keep the screw head off the tab
  if (ctx.skirt) {
    const tabIn = ctx.frm.perimT + ctx.fit + 1.6 + 0.5;
    for (const s of [1, -1]) head.push([-big, big, ...(s > 0 ? [d.fHalf - tabIn, big] : [-big, -(d.fHalf - tabIn)]), 'skirt', 'the skirt glue tab']);
    head.push([-big, d.xR + tabIn, -big, big, 'skirt', 'the skirt glue tab']);
  }
  const m = ctx.mnt, t = ctx.tab;
  if (!m.seated) {
    const outer = rl.outside / 2 + ctx.fit + m.wall;
    m.stations.forEach((X, i) => {
      if (m.style === 'saddle' || m.style === 'saddle+magnets') head.push([X + m.x0, X + m.x1, -outer, outer, 'saddle', `rail saddle ${i + 1}`]); // v0.6.2: grown for extra holes
      if (m.style === 'posts') for (const s of [1, -1]) boss.push([X - m.postD / 2, X + m.postD / 2, s * rl.cl - m.postD / 2, s * rl.cl + m.postD / 2, 'post', `body post ${i + 1}`]);
      if (m.style === 'magnets' || m.style === 'saddle+magnets') for (const s of [1, -1]) {
        const y = m.style === 'saddle+magnets' ? s * (rl.cl - m.magD / 2 - 1) : s * rl.cl, x = m.style === 'saddle+magnets' ? X + m.x1 + m.magD / 2 + 2 : X, q = (m.magD + 4) / 2;
        head.push([x - q, x + q, y - q, y + q, 'magnet', `magnet pad ${i + 1}`]);
      }
    });
    for (const f of ctx.flaps || []) {
      if (!f.ok) continue;
      const s = f.side, sy = (a, b) => [Math.min(s * a, s * b), Math.max(s * a, s * b)], nm = `the ${f.name} flap hanger`;
      head.push([f.padX0, f.padX1, ...sy(f.padY0, f.padY1), 'flap', nm], [f.padX0, f.padX0 + f.armW, ...sy(f.padY0 + 0.5, f.runY1), 'flap', nm], [f.x0, Math.max(f.padX0 + f.armW, f.bX1), ...sy(f.runY0, f.runY1), 'flap', nm], [f.bX0, f.bX1, ...sy(f.barY0, f.barY1), 'flap', nm]);
    }
  } else if (t) {
    t.blocks.forEach((b, i) => head.push([b[0], b[1], -t.face, t.face, 'tab', `frame tab ${i + 1}`]));
    const outF = rl.outside / 2 + ctx.fit;
    if (t.locators) {
      const xc = Math.min(t.x1 + t.locAhead, d.xF - 0.2 - t.locLen / 2), x0 = xc - t.locLen / 2, x1 = xc + t.locLen / 2;
      if (!(outF + t.locT > d.fHalf - 0.2 || x0 < d.xR + 0.2)) for (const s of [1, -1]) head.push([x0, x1, ...(s > 0 ? [outF, outF + t.locT] : [-(outF + t.locT), -outF]), 'locator', 'a frame locator']);
    }
    for (const [a, b] of t.reliefs) for (const s of [1, -1]) boss.push([t.x1 - b, t.x1 - a, ...(s > 0 ? [rl.inside / 2 - 0.5, big] : [-big, -(rl.inside / 2 - 0.5)]), 'relief', 'a rail-top relief (no deck there)']);
  }
  if (r.rear.plate && !ctx.skirt) { const p = plateSpan(ctx); head.push([d.xR, d.xR + 10, p.y0, p.y1, 'plate', 'the plate bracket']); }
  if (ctx.shk && ctx.shk.need) for (const o of ctx.shk.openings) { const w = ctx.shk.wall; boss.push([o.cut[0] - w, o.cut[1] + w, o.cut[2] - w, o.cut[3] + w, ctx.shk.mode === 'hood' ? 'box' : 'keepout', ctx.shk.mode === 'hood' ? 'the shock hood' : ctx.shk.mode === 'pocket' ? 'the shock pocket (thin skin)' : 'the shock cut-out']); }
  if (ctx.koMode === 'cut') for (const k of ctx.keepouts || []) if (k.c[2] - k.s[2] / 2 < d.topZ + CAGE_FOOT.bossH && k.c[2] + k.s[2] / 2 > d.under) boss.push([k.c[0] - k.s[0] / 2, k.c[0] + k.s[0] / 2, k.c[1] - k.s[1] / 2, k.c[1] + k.s[1] / 2, 'keepout', `keep-out "${k.name}"`]);
  const near = (x, y, q, R) => { const dx = Math.max(q[0] - x, 0, x - q[1]), dy = Math.max(q[2] - y, 0, y - q[3]); return Math.hypot(dx, dy) < R; };
  const MSG = {
    edge: 'hangs off the deck', lip: 'sits on the raised side rail', wheel: 'lands in or on', box: 'lands on', stakes: 'lands on', relief: 'sits over', keepout: 'lands in', post: 'lands on',
    rail: 'sits over', skirt: 'sits over', saddle: 'sits over', magnet: 'sits over', tab: 'sits over', locator: 'sits over', flap: 'sits over', plate: 'sits over',
  };
  const faults = (x, y, R) => {
    const out = [], s = y >= 0 ? 1 : -1, ay = Math.abs(y);
    // key: one per constraint (the snap counts them, so fixing one side of a foot is progress)
    const ext = { x0: edge.x0 - (x - R - gap), x1: x + R + gap - edge.x1, y: ay + R + gap - edge.y[s] }; // > 0: past the deck edge
    for (const k of ['x0', 'x1', 'y']) {
      const lw = k === 'y' ? lip.y[s] : lip[k];
      if (ext[k] > 1e-9) out.push({ id: 'edge', key: 'edge:' + k, what: 'the deck edge' });
      else if (ext[k] + lw > 1e-9) out.push({ id: 'lip', key: 'lip:' + k, what: 'the side rail' });
    }
    boss.forEach((q, i) => { if (near(x, y, q, R + gap)) out.push({ id: q[4], key: 'b' + i, what: q[5] }); });
    head.forEach((q, i) => { if (near(x, y, q, hR + gap)) out.push({ id: q[4], key: 'h' + i, what: q[5] }); });
    for (const f of out) f.msg = f.id === 'edge' || f.id === 'lip' ? MSG[f.id] : `${MSG[f.id]} ${f.what}${head.some((q) => q[4] === f.id) ? ', so its screw can\'t be driven from below' : ''}`;
    return out;
  };
  // v0.6 (O4): the same tests as faults(), counted without building any objects (the snap screens thousands of cages)
  const nB = boss.length, nH = head.length, BB = new Float64Array(nB * 4), HB = new Float64Array(nH * 4);
  boss.forEach((q, i) => BB.set([q[0], q[1], q[2], q[3]], i * 4)); head.forEach((q, i) => HB.set([q[0], q[1], q[2], q[3]], i * 4));
  const nearF = (x, y, A, i, R) => {
    const a = A[i] - x, b = x - A[i + 1], dx = a > b ? (a > 0 ? a : 0) : (b > 0 ? b : 0); if (dx >= R) return false; // hypot ≥ either leg: exact reject
    const c = A[i + 2] - y, e = y - A[i + 3], dy = c > e ? (c > 0 ? c : 0) : (e > 0 ? e : 0); if (dy >= R) return false;
    return dx === 0 ? dy < R : dy === 0 ? dx < R : Math.hypot(dx, dy) < R;
  };
  const count = (x, y, R) => {
    let n = 0; const s = y >= 0 ? 1 : -1, ay = Math.abs(y), ly = lip.y[s];
    const e0 = edge.x0 - (x - R - gap), e1 = x + R + gap - edge.x1, ey = ay + R + gap - edge.y[s];
    if (e0 > 1e-9 || e0 + lip.x0 > 1e-9) n++; if (e1 > 1e-9 || e1 + lip.x1 > 1e-9) n++; if (ey > 1e-9 || ey + ly > 1e-9) n++;
    for (let i = 0; i < nB; i++) if (nearF(x, y, BB, i * 4, R + gap)) n++;
    for (let i = 0; i < nH; i++) if (nearF(x, y, HB, i * 4, hR + gap)) n++;
    return n;
  };
  return { boss, head, edge, lip, faults, count };
}
// Move the feet to good sites with the smallest change to the cage, over the style's knobs (CAGE_KNOBS).
// Cost: 1 per mm of width or length, 1.5 per mm the cage moves back, 10 per web bay, length × Δu for kickU/midU.
//  1. every single knob over its whole range: the cheapest value that clears every foot;
//  2. else every pair of knobs on a 1 mm (0.01) grid, then refined to 0.5 mm: the cheapest pair that clears every foot;
//  3. else greedy: the cheapest move that leaves fewer bad feet, repeated (a partial fix; cageFootSite stays bad).
// Candidates are screened with the foot positions only (cage.cageFeet, the unsnapped boss sizes); the full layout
// (graph + real boss sizes) confirms each pick before it is taken.
// v0.6 (O4): the search is unchanged, but the screen counts faults without building objects (footSiteMap.count), and
// the one-knob pass stops screening a knob once it holds 40 clear candidates (confirm() never looks past the 40
// cheapest). Same picks, checked by test/snap.mjs; snapFast(false) restores the plain search.
let SNAP_FAST = true;
export function snapFast(on) { SNAP_FAST = !!on; }
function snapFeet(L0, env, lay, quick) {
  const knobs = CAGE_KNOBS[L0.p.style] || CAGE_KNOBS.chase;
  const before = L0.faults.map((q) => q.slice());
  const lim = { Wf: [30, env.maxW], Wr: [16, env.maxW], Wmid: [20, env.maxW], Wq: [16, env.maxW], kickU: [0.2, 0.9], midU: [0.3, 0.8], bays: [2, 5] };
  const range = (k, sh) => (k === 'L' ? [30, Math.max(30, env.maxL - sh)] : k === 'shift' ? [0, Math.max(0, env.maxL - 30)] : lim[k]);
  const step = (k, fine) => (k === 'bays' ? 1 : k === 'kickU' || k === 'midU' ? (fine ? 0.005 : 0.01) : fine ? 0.5 : 1);
  const base = (k, st) => (k === 'shift' ? st.sh : st.p[k]);
  const costOf = (k, from, to) => (k === 'shift' ? 1.5 : k === 'bays' ? 10 : k === 'kickU' || k === 'midU' ? L0.p.L : 1) * Math.abs(to - from);
  const set = (st, k, v) => {
    const p = { ...st.p }; let sh = st.sh;
    if (k === 'Wf') { p.Wf = v; if (p.style === 'warren') p.Wd = v; }
    else if (k === 'shift') { sh = v; p.L = Math.min(p.L, Math.max(30, env.maxL - v)); }
    else if (k === 'L') p.L = Math.min(v, Math.max(30, env.maxL - sh));
    else p[k] = v;
    return { p, sh };
  };
  const values = (k, st, fine, around) => {
    const [a, b] = around ? [Math.max(range(k, st.sh)[0], around - step(k)), Math.min(range(k, st.sh)[1], around + step(k))] : range(k, st.sh), d = step(k, fine), out = [];
    for (let v = a; v <= b + 1e-9; v += d) out.push(Math.round(v * 1000) / 1000);
    return out;
  };
  const S0 = { p: L0.p, sh: 0 }, x0 = (st) => env.xFront - st.sh;
  const clears = (st) => quick(st.p, x0(st)).nBad === 0;
  const confirm = (list) => { // list of [cost, st, moves] → first one whose full layout is clear
    list.sort((a, b) => a[0] - b[0]);
    for (const [, st, mv] of list.slice(0, 40)) { const L = lay(st.p, x0(st)); if (!L.nBad) return { best: L, moves: mv, before, shift: st.sh }; }
    return null;
  };
  // 1. one knob
  const one = [];
  if (!SNAP_FAST) { for (const k of knobs) for (const v of values(k, S0, true)) { if (Math.abs(v - base(k, S0)) < 1e-9) continue; const st = set(S0, k, v); if (clears(st)) one.push([costOf(k, base(k, S0), v), st, [{ k, from: base(k, S0), to: v }]]); } }
  else {
    // cheapest first per knob; ties keep the plain search's order (knob, then value), so confirm() sees the same list
    const tagged = [];
    knobs.forEach((k, ki) => {
      const vs = values(k, S0, true).map((v, vi) => [costOf(k, base(k, S0), v), vi, v]).filter((q) => Math.abs(q[2] - base(k, S0)) >= 1e-9).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      let n = 0;
      for (const [c, vi, v] of vs) { const st = set(S0, k, v); if (clears(st)) { tagged.push([c, ki * 1e6 + vi, st, [{ k, from: base(k, S0), to: v }]]); if (++n >= 40) break; } }
    });
    tagged.sort((a, b) => a[1] - b[1]);
    for (const q of tagged) one.push([q[0], q[2], q[3]]);
  }
  let res = confirm(one); if (res) return res;
  // 2. two knobs: coarse grid, then refine the best few on the fine step
  const two = [];
  for (let i = 0; i < knobs.length; i++) for (let j = i + 1; j < knobs.length; j++) {
    const k1 = knobs[i], k2 = knobs[j];
    for (const v1 of values(k1, S0, false)) {
      const s1 = set(S0, k1, v1), c1 = costOf(k1, base(k1, S0), v1);
      for (const v2 of values(k2, s1, false)) { const st = set(s1, k2, v2); if (clears(st)) two.push([c1 + costOf(k2, base(k2, s1), v2), st, [{ k: k1, from: base(k1, S0), to: v1 }, { k: k2, from: base(k2, s1), to: v2 }]]); }
    }
  }
  two.sort((a, b) => a[0] - b[0]);
  const fine = [];
  for (const [, , mv] of two.slice(0, 6)) {
    const [m1, m2] = mv;
    for (const v1 of values(m1.k, S0, true, m1.to)) { const s1 = set(S0, m1.k, v1); for (const v2 of values(m2.k, s1, true, m2.to)) { const st = set(s1, m2.k, v2); if (clears(st)) fine.push([costOf(m1.k, m1.from, v1) + costOf(m2.k, base(m2.k, s1), v2), st, [{ k: m1.k, from: m1.from, to: v1 }, { k: m2.k, from: base(m2.k, s1), to: v2 }]]); } }
  }
  res = confirm([...fine, ...two.slice(0, 20)]); if (res) return res;
  // 3. greedy partial fix
  let cur = L0, st = S0; const moves = [];
  const better = (A, B) => A.nBad < B.nBad || (A.nBad === B.nBad && A.nAll < B.nAll);
  for (let it = 0; it < 6 && cur.nBad; it++) {
    const c = [];
    for (const k of knobs) for (const v of values(k, st, true)) { if (Math.abs(v - base(k, st)) < 1e-9) continue; const s2 = set(st, k, v); const Q = quick(s2.p, x0(s2)); if (better(Q, cur)) c.push([costOf(k, base(k, st), v) + 1000 * Q.nBad, s2, k, v]); }
    c.sort((a, b) => a[0] - b[0]);
    let took = false;
    for (const [, s2, k, v] of c.slice(0, 20)) { const L = lay(s2.p, x0(s2)); if (better(L, cur)) { const o = moves.find((m) => m.k === k); if (o) o.to = v; else moves.push({ k, from: base(k, st), to: v }); st = s2; cur = L; took = true; break; } }
    if (!took) break;
  }
  return { best: cur, moves, before, shift: st.sh };
}
const KNOB_LABEL = { Wf: 'front feet width', Wr: 'rear feet width', Wmid: 'side feet width', Wq: 'rear feet width', L: 'foot to foot', kickU: 'kickers land at', midU: 'side feet along the bed', bays: 'web bays', shift: 'cage moved back' };
export function snapMsg(cg) {
  const f1 = (v) => (Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1)), why = new Set();
  cg.snap.before.forEach((fl) => fl.forEach((q) => why.add(q.id === 'edge' || q.id === 'lip' ? q.msg.replace(/^sits on |^hangs off /, '') : q.what)));
  const mv = cg.snap.moves.map((m) => (m.k === 'shift' ? `${KNOB_LABEL.shift} ${f1(m.to)} mm` : m.k === 'kickU' || m.k === 'midU' ? `${KNOB_LABEL[m.k]} ${m.from.toFixed(2)} → ${m.to.toFixed(2)}` : `${KNOB_LABEL[m.k]} ${f1(m.from)} → ${f1(m.to)}${m.k === 'bays' ? '' : ' mm'}`));
  return `Cage feet moved to screwable spots (${[...why].join(', ')} was in the way): ${mv.join(', ')}.`;
}
// Problems a cage has before any solid is built (used by the module's checks and by the randomizer).
export function cageIssues(ctx) {
  const cg = ctx.cage; if (!cg) return [];
  const out = [], d = ctx.deck, G = cg.G;
  // feet: every foot needs deck under its boss and a clear path for its screw from below (footSiteMap)
  cg.feetW.forEach((w, k) => {
    const fl = cg.footFaults[k]; if (!fl.length) return;
    const why = [...new Set(fl.map((q) => q.msg))].join('; ');
    out.push({ id: 'cageFootSite', level: 'bad', msg: `A cage foot at x ${w[0].toFixed(0)}, y ${w[1].toFixed(0)} ${why}.${ctx.r.cage.footSnap === false ? ' Turn on "Move feet to screwable spots", or move the feet.' : ' No small move of the feet clears it: change the widths or length, or move the part in the way.'}` });
  });
  if (cg.snap && cg.snap.moves.length) out.push({ id: 'cageFootSnap', level: 'info', msg: snapMsg(cg) });
  if (cg.chk.minAngle < 25) out.push({ id: 'cageAngle', level: 'warn', msg: `Two cage tubes meet at only ${cg.chk.minAngle.toFixed(0)}° (${cg.chk.minAt}); under 25° the joint is a thin sliver. Change the width or height.` });
  if (cg.chk.endGap > 0.25) out.push({ id: 'cageEndGap', level: 'bad', msg: `A cage tube (${cg.chk.endGapAt}) stops ${cg.chk.endGap.toFixed(1)} mm short of the tube it should join.` });
  if (cg.chk.nodeAngle < 25) out.push({ id: 'cageNode', level: 'warn', msg: `Two cage tubes (${cg.chk.nodeAt}) leave one joint only ${cg.chk.nodeAngle.toFixed(0)}° apart; the gap between them prints as a thin sliver.` });
  if (cg.chk.nearMiss < CAGE_JOINT.keep) out.push({ id: 'cageNearMiss', level: 'warn', msg: `Two cage tubes (${cg.chk.nearAt}) pass ${cg.chk.nearMiss.toFixed(1)} mm from touching without being joined; that prints as a thin slit or a thin web.` });
  if (cg.chk.shadow > cg.chk.shadowLim) out.push({ id: 'cageShadow', level: 'warn', msg: `A cage tube (${cg.chk.shadowAt.split('/')[0]}) runs alongside ${cg.chk.shadowAt.split('/')[1]} for ${cg.chk.shadow.toFixed(0)} mm before it joins, so it looks hung under it rather than joined to it.` });
  if (cg.chk.crowd < CAGE_JOINT.gap - 0.5) out.push({ id: 'cageCrowd', level: 'warn', msg: `Two cage tube ends (${cg.chk.crowdAt}) land ${Math.max(0, cg.chk.crowd).toFixed(1)} mm apart (surface to surface), so their welds run together.` });
  if (cg.chk.longSpan > 70) out.push({ id: 'cageSpan', level: 'info', msg: `Longest unbraced main tube: ${cg.chk.longSpan.toFixed(0)} mm. Add a brace (plan X, rear bar) if it flexes.` });
  if (cg.chk.open) out.push({ id: 'cageTri', level: 'info', msg: 'The hoop is more than twice as wide as it is tall and has no diagonal; it will rack sideways. Pick a hoop brace.' });
  // tire sweep along the tube centrelines (coarse; the full surface check runs on the built part)
  const poses = [...ctx.poses.rear, ...ctx.poses.front], R = ctx.tire.R, TW = ctx.tire.W;
  let minD = Infinity;
  for (const t of G.tubes) for (let i = 0; i < t.pts.length - 1; i++) {
    const a = cg.W(t.pts[i]), b = cg.W(t.pts[i + 1]), n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 3));
    for (let k = 0; k <= n; k++) { const q = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, a[2] + (b[2] - a[2]) * k / n]; for (const p of poses) { if (Math.abs(q[0] - p.cx) > R + TW + 20 || Math.abs(q[1] - p.cy) > R + TW + 20) continue; const v = tireSD(p, R, TW, q[0], q[1], q[2]) - t.od / 2; if (v < minD) minD = v; } }
  }
  if (minD < 0) out.push({ id: 'cageSweep', level: 'bad', msg: `A cage tube runs into the tire sweep (${(-minD).toFixed(1)} mm). Pull the side bars in or raise them.` });
  // cab and rack
  let maxX = -Infinity, hoopTop = -Infinity; for (const t of G.tubes) for (const q of t.pts) { const w = cg.W(q); maxX = Math.max(maxX, w[0] + t.od / 2); hoopTop = Math.max(hoopTop, w[2]); }
  if (maxX > ctx.cab.backX - 1) out.push({ id: 'cageCab', level: 'bad', msg: `The cage reaches ${(maxX - ctx.cab.backX).toFixed(1)} mm into the cab. Lean the hoop back or move the cage rearward.` });
  if (ctx.rack && maxX > Math.min(ctx.rack.backAt(d.topZ), ctx.rack.backAt(Math.min(ctx.rack.zTop, hoopTop))) + 0.05) out.push({ id: 'cageRack', level: 'bad', msg: 'The cage leans into the headache rack. Lean it back, or let the hoop replace the rack.' });
  return out;
}
// v0.5.1: when the foot snap moved a drawn cage, write the moved widths/length back into the cage block, so the
// panel shows the sizes that are built. Kept only if the written cage then needs no snap at all (a move of the
// whole cage has no recipe field, so a cage that was shifted back stays as drawn and is snapped on every build).
function settleCage(base, c) {
  const cg = derive({ ...base, cage: c }).cage;
  if (!cg || !cg.snap || !cg.snap.moves.length || cg.snap.moves.some((m) => !(m.k in c))) return c;
  const c2 = { ...c }; for (const m of cg.snap.moves) c2[m.k] = Math.round(m.to * 1000) / 1000;
  const cg2 = derive({ ...base, cage: c2 }).cage;
  return cg2 && !cg2.snap && cg2.footFaults.every((q) => !q.length) ? c2 : c;
}
// Seeded random cage: up to 20 draws, keep the best of the first 3 that pass. Returns a new cage block.
export function randomizeCage(recipe, seed, opt = {}) {
  const base = normalizeRecipe(JSON.parse(JSON.stringify(recipe)));
  base.cage.on = true;
  const env = derive(base).cageEnv;
  let best = null, ok = 0, near = null;
  for (let k = 0; k < (opt.tries || 20) && ok < 3; k++) {
    const c = drawCage(base.cage, env, (seed + k * 7919) >>> 0, base.cage.locks);
    c.on = true; c.seed = seed;
    const ctx = derive({ ...base, cage: c });
    const issues = cageIssues(ctx);
    if (issues.some((q) => q.level === 'bad')) continue;
    if (issues.some((q) => q.id === 'cageNode' || q.id === 'cageNearMiss' || q.id === 'cageShadow')) { const sc = scoreCage(ctx.cage.chk); if (!near || sc > near.sc) near = { c, sc }; continue; } // v0.6.2: thin wedges only if nothing else passes
    ok++;
    const sc = scoreCage(ctx.cage.chk) - issues.filter((q) => q.level === 'warn').length * 0.3;
    if (!best || sc > best.sc) best = { c, sc };
  }
  if (best) return settleCage(base, best.c);
  if (near) return settleCage(base, near.c); // shown with its cageNode warning
  const fb = { ...defaultCage(), on: true, style: base.cage.style, seed, locks: base.cage.locks };
  return fb;
}

export function sweepMaxZ(ctx, x0, x1, y0, y1) {
  let m = -Infinity;
  for (const set of [ctx.sweepPts.rear, ctx.sweepPts.front]) for (const { pts } of set) for (const q of pts) if (q[0] >= x0 && q[0] <= x1 && q[1] >= y0 && q[1] <= y1 && q[2] > m) m = q[2];
  return m;
}

// Service body: compartment inner wall, top, bottoms (spec v0.3 §5A). Arch = tub hoop.
function serviceGeom(ctx, r) {
  const sv = r.svc || {}, d = ctx.deck, wl = ctx.clr.wall, inch = ctx.inch;
  const zs = ctx.zones.filter((z) => z.needed);
  const tireIn = zs.length ? Math.min(...zs.map((z) => z.yIn)) - wl : d.half - inch(14.5);
  let innerY = tireIn;
  if (sv.depth != null) innerY = Math.min(innerY, d.half - clamp(+sv.depth, 10, d.half - 10));
  const saddleOut = ctx.rail.outside / 2 + ctx.fit + (ctx.mnt.seated ? 0 : ctx.mnt.wall); // v0.47.0: between-rail tabs have no saddle outside the rail
  d.fHalf = innerY - 0.2; // floor stops just inside the compartment inner walls
  let tubTop = d.topZ + 10;
  for (const z of zs) tubTop = Math.max(tubTop, z.zTop + wl, z.cz + z.rHoop + wl);
  const autoTop = Math.max(ctx.cab.winBot, tubTop);
  const topZ = sv.topZ == null ? autoTop : Math.max(autoTop, +sv.topZ);
  const frontBottom = sv.frontBottomZ == null ? Math.max(ctx.body.rockerZ, topZ - inch(36)) : clamp(+sv.frontBottomZ, 2, topZ - 10);
  const rearBottom = sv.rearBottomZ == null ? Math.min(d.topZ - 1, topZ - inch(27)) : clamp(+sv.rearBottomZ, 2, topZ - 10);
  return { innerY, tireIn, saddleOut, topZ, autoTop, frontBottom, rearBottom, tailgate: sv.tailgate !== false, depth: d.half - innerY, clipped: sv.topZ != null && +sv.topZ < autoTop - 0.01, gate: gateGeom(ctx, sv, topZ) };
}
// v0.20.0 (Service_Body_Enclosed_Tailgate_Ladder_Spec.md §3.4): the tailgate's height and thickness. Heights are the gate's top
// above the floor (the hinge axis sits rK + 0.35 above it). Auto is the v0.6.9 gate exactly: 11 in scale × the detail scale,
// stopping 2 mm under the compartment tops; typed, it runs from 2 mm over the hinge to 20 mm above the compartment tops (D8).
function gateGeom(ctx, sv, topZ) {
  const d = ctx.deck, ds = d.ds, rK = 2.2 * ds, base = rK + 0.35, room = topZ - d.topZ;
  const autoH = Math.min(ctx.inch(11) * ds, topZ - d.topZ - 2);
  const min = Math.max(4, Math.ceil((base + 2) * 10) / 10), max = Math.max(min, room + 20);
  const typed = sv.gateH != null && Number.isFinite(+sv.gateH);
  const top = typed ? clamp(+sv.gateH, min, max) : base + autoH;
  const H = typed ? top - base : autoH;
  const autoT = 1.6 * ds, tMax = Math.min(5, 2 * rK - 0.4);
  const tTyped = sv.gateT != null && Number.isFinite(+sv.gateT);
  const T = tTyped ? clamp(+sv.gateT, 1.2, tMax) : autoT;
  return { base, rK, room, autoTop: base + autoH, top, H, min, max, typed, clamped: typed && Math.abs(top - +sv.gateH) > 1e-9, half: tTyped ? T / 2 : 0.8 * ds, T, autoT, tTyped, tMax, tClamped: tTyped && Math.abs(T - +sv.gateT) > 1e-9, scaleIn: top / ctx.inch(1) };
}

// Radius wheel arch for a face in the y band [yLo, yHi] (|y|, side s): centre on the axle at bump
// height, radius covering every swept point in the band (+ gap + sampling margin). null = tire not there.
export function archProfile(ctx, s, yLo, yHi) {
  const g = ctx.clr.gap, cx = -ctx.wb, cz = ctx.tire.R + ctx.tire.bump;
  let rr = 0, any = false;
  for (const { p, pts } of ctx.sweepPts.rear) {
    if (p.side !== s) continue;
    for (const q of pts) {
      const ay = s * q[1]; if (ay < yLo - g || ay > yHi + g) continue;
      any = true; const dx = q[0] - cx;
      rr = Math.max(rr, q[2] >= cz ? Math.hypot(dx, q[2] - cz) : Math.abs(dx));
    }
  }
  return any ? { side: s, cx, cz, r: rr + g + 0.6 } : null;
}
// half-width of an arch at height z (0 above the arch top)
export function archHalfAt(a, z) { if (!a) return 0; const dz = z - a.cz; if (dz <= 0) return a.r; return dz >= a.r ? 0 : Math.sqrt(a.r * a.r - dz * dz); }

// v0.47.0: the rear bumper's Auto width, 32 mm in from each deck edge. A bumper right behind the tire on a narrow track would sit
// in the tire sweep, so there it narrows until it clears by the gap; one that already clears (over half the gap) keeps its width.
function bumperAutoW(ctx) {
  const d = ctx.deck, g = ctx.clr.gap, w = Math.max(30, 2 * d.fHalf - 64), x0 = d.xR - 12 * d.ds - g - 1, x1 = d.xR + g + 1;
  let yIn = Infinity;
  for (const { p, pts } of ctx.sweepPts.rear) for (const q of pts) if (q[0] > x0 && q[0] < x1 && q[2] > d.under - g && q[2] < d.topZ + g) yIn = Math.min(yIn, p.side * q[1]);
  return yIn - w / 2 < g * 0.5 ? Math.max(30, Math.min(w, 2 * (yIn - g - 0.6))) : w;
}

// Per rear-wheel clearance zone: the box (in the deck's footprint) the tire sweeps through above the deck underside.
function wheelZones(ctx) {
  const out = [], g = ctx.clr.gap, d = ctx.deck;
  for (const s of [1, -1]) {
    const pts = []; for (const { p, pts: P } of ctx.sweepPts.rear) if (p.side === s) for (const q of P) pts.push(q);
    // points that reach above the lowest deck structure and lie under the deck footprint
    const zFloor = d.under - g;
    const sel = pts.filter((q) => q[2] > zFloor && s * q[1] < d.half + g && q[0] > d.xR - g - 1 && q[0] < d.xF + g + 1);
    if (!sel.length) continue;
    let x0 = Infinity, x1 = -Infinity, yIn = Infinity, zTop = -Infinity;
    for (const q of sel) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); yIn = Math.min(yIn, s * q[1]); if (s * q[1] <= d.half + g) zTop = Math.max(zTop, q[2]); }
    // all of the tire within the x-range counts toward width/height (articulated tire spans y)
    for (const q of pts) if (q[0] >= x0 && q[0] <= x1 && s * q[1] <= d.half + g) zTop = Math.max(zTop, q[2]);
    const sf = 0.6; // margin for the sampled sweep (the exact tire surface lies slightly outside the samples)
    const zone = { side: s, axleX: -ctx.wb, x0: x0 - g - sf, x1: x1 + g + sf, yIn: Math.max(ctx.rail.outside / 2 + 1, yIn - g - sf), zTop: zTop + g + sf };
    // round-top hoop: centre at bump height
    const cz = ctx.tire.R + ctx.tire.bump; let rr = 0;
    for (const q of pts) if (s * q[1] <= d.half + g && q[2] >= cz) rr = Math.max(rr, Math.hypot(q[0] - zone.axleX, q[2] - cz));
    zone.cz = cz; zone.rHoop = rr + g + sf;
    // v0.47.0: the samples are rings across the tread, so on a deck edge between two rings the roof can end up low. Where the tire
    // at the edge would come within half the gap (the tireNear warning), lift the roof to the full gap; every other roof stays.
    let zE = -Infinity;
    for (const { p, pts: P } of ctx.sweepPts.rear) if (p.side === s) for (let i = 0, n = P.length / 5; i + n < P.length; i++) {
      const a = P[i], b = P[i + n], ya = s * a[1] - d.half, yb = s * b[1] - d.half; if (ya * yb > 0 || ya === yb) continue;
      const t = ya / (ya - yb), x = a[0] + t * (b[0] - a[0]); if (x > zone.x0 && x < zone.x1) zE = Math.max(zE, a[2] + t * (b[2] - a[2]));
    }
    if (zone.zTop - zE < g * 0.5) { const up = zE + g + sf - zone.zTop; zone.zTop += up; zone.rHoop += up; }
    zone.needed = zone.zTop > d.under;
    out.push(zone);
  }
  return out;
}

// ---------------- v0.6.3 rear shock clearance ----------------
// The shock and its tower (or hoop) as simple solids, in every pose the tire sweep uses (droop / ride / bump at the
// lower eye) and every bed position the bracket holes allow. The deck drops on from above, so anything standing above
// the deck underside needs an opening: the opening is the plan outline of all of it, plus the gap.
// caps: shock bodies (segment a→b, radius r); boxes: tower plates, the top-eye hardware, the hoop bar (bb, no gap).
export function shockGeom(ctx, r) {
  const q = { ...defaultShk(), ...(r.shk || {}) };
  if (!q.on) return null;
  if (q.size === 'manual') return shockGeomManual(ctx, q);
  Object.assign(q, shockHole(ctx, r) || {}); // v0.41.0
  const d = ctx.deck, rl = ctx.rail, T = ctx.tire, half = d.fHalf, t = ctx.frm.perimT;
  const kind = q.kind === 'hoop' ? 'hoop' : 'tower';
  const x = clamp(num(q.x, 60), -150, 400), y = clamp(num(q.y, 47), 0, 150), z = clamp(num(q.z, 20), -60, 250), od = clamp(num(q.od, 16), 4, 40);
  const loDx = clamp(num(q.loDx, -4), -150, 150), loY = clamp(num(q.loY, 52), 0, 150), loDz = clamp(num(q.loDz, -4), -80, 80);
  const tLen = clamp(num(q.towerLen, 18), 0, 80), tAbove = clamp(num(q.towerAbove, 5), 0, 80), gap = clamp(num(q.gap, 2), 0, 15);
  const span = ['side', 'across', 'none'].includes(q.span) ? q.span : 'auto', cover = q.cover === 'hood' ? 'hood' : 'open';
  const eyeD = 10, eyeW = 10, head = 3, barH = 6; // rod end / body cap, bolt head; hoop bar depth
  const bs = ctx.adj && ctx.adj.on ? ctx.adj.bs : [0];
  const caps = [], boxes = [];
  const yA = rl.outside / 2, yB = Math.max(yA + 3, y - eyeW / 2); // tower plate: rail outside face → inner face of the eye
  for (const s of [1, -1]) for (const b of bs) {
    const ax = -ctx.wb - b, E = [ax + x, s * y, rl.top + z];
    for (const dz of [-T.bump, 0, T.bump]) caps.push({ side: s, shift: b, pose: dz, a: E, b: [ax + loDx, s * loY, T.R + loDz + dz], r: od / 2 });
    const sy = (u, v) => [Math.min(s * u, s * v), Math.max(s * u, s * v)];
    if (tLen > 0) boxes.push({ side: s, what: kind === 'hoop' ? 'hoop leg' : 'shock tower', bb: [E[0] - tLen / 2, E[0] + tLen / 2, ...sy(yA, yB), rl.top - rl.h, E[2] + tAbove] });
    boxes.push({ side: s, what: 'shock top', bb: [E[0] - eyeD / 2, E[0] + eyeD / 2, ...sy(y - eyeW / 2, y + eyeW / 2 + head), E[2] - eyeD / 2, E[2] + eyeD / 2] });
    if (kind === 'hoop' && s > 0) boxes.push({ side: 0, what: 'hoop bar', bb: [E[0] - Math.max(tLen, 6) / 2, E[0] + Math.max(tLen, 6) / 2, -yB, yB, E[2] + tAbove - barH, E[2] + tAbove] });
  }
  // plan outline above the deck underside, per side (0 = the hoop bar)
  const zU = d.under, bbs = { 1: null, '-1': null, 0: null };
  let zMax = -Infinity, zTopAll = -Infinity;
  const grow = (k, x0, x1, y0, y1) => { const o = bbs[k]; bbs[k] = o ? [Math.min(o[0], x0), Math.max(o[1], x1), Math.min(o[2], y0), Math.max(o[3], y1)] : [x0, x1, y0, y1]; };
  for (const c of boxes) {
    zTopAll = Math.max(zTopAll, c.bb[5]);
    if (c.bb[5] + gap <= zU) continue;
    grow(c.side, c.bb[0] - gap, c.bb[1] + gap, c.bb[2] - gap, c.bb[3] + gap); zMax = Math.max(zMax, c.bb[5] + gap);
  }
  for (const c of caps) {
    const L = Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1], c.b[2] - c.a[2]), n = Math.max(2, Math.ceil(L / 0.5)), R = c.r + gap;
    for (let k = 0; k <= n; k++) {
      const u = k / n, p = [c.a[0] + (c.b[0] - c.a[0]) * u, c.a[1] + (c.b[1] - c.a[1]) * u, c.a[2] + (c.b[2] - c.a[2]) * u];
      zTopAll = Math.max(zTopAll, p[2] + c.r);
      if (p[2] + R <= zU) continue;
      grow(c.side, p[0] - R, p[0] + R, p[1] - R, p[1] + R); zMax = Math.max(zMax, p[2] + R);
    }
  }
  const eye = (dz) => { const c = caps.find((k) => k.side === 1 && k.shift === bs[0] && k.pose === dz); return Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1], c.b[2] - c.a[2]); };
  const len = { droop: eye(-T.bump), ride: eye(0), bump: eye(T.bump) }; // eye to eye: compare with the shock's own extended / compressed lengths
  const g = { on: true, kind, span, cover, len, frame: q.frame !== false, x, y, z, od, loDx, loY, loDz, tLen, tAbove, gap, caps, boxes, zMax, zTop: zTopAll, wall: t, est: shockEstimated(r), openings: [], need: false, clearBelow: zU - (Number.isFinite(zMax) ? zMax : zTopAll + gap) };
  // clip to the deck, then merge across when asked (or a hoop, or the web between the sides is too thin)
  const clip = (b) => shkClip(d, b);
  let L = clip(bbs[1]), R = clip(bbs[-1]); const bar = clip(bbs[0]);
  // v0.6.8: openings off. Nothing is cut and nothing is added: the deck, rails and under-frame build as if no shock
  // crossed the deck, at the height the user set (never raised, no stands). assemble only warns when the shock + gap
  // reaches the deck. wouldCut: the openings the shocks would have needed.
  if (span === 'none') { g.solid = true; g.wouldCut = !!(L || R || bar); return g; }
  if (!L && !R && !bar) return g;
  g.need = true;
  shkOpenings(ctx, g, L, R, bar, span === 'across' || (span === 'auto' && (kind === 'hoop' || !!bar)));
  // cover: hood = a raised cover when the shock stands above the deck top, else a blind pocket under the deck skin
  const skin = Math.max(1.2, 3 * ctx.lineW);
  g.mode = cover === 'open' ? 'through' : zMax <= d.topZ - skin ? 'pocket' : 'hood';
  g.hoodTop = g.mode === 'hood' ? zMax + d.plateT : null;
  return g;
}
// plan box clipped to the deck (null when nothing of it is left)
function shkClip(d, b) { if (!b) return null; const half = d.fHalf, o = [Math.max(b[0], d.xR), Math.min(b[1], d.xF), Math.max(b[2], -half), Math.min(b[3], half)]; return o[1] - o[0] > 0.2 && o[3] - o[2] > 0.2 ? o : null; }
// the openings from the per-side boxes: merged across when asked (or a hoop bar, or the web between the sides is too
// thin), then an opening that comes within a wall + 2 mm of a deck edge opens onto that edge (no sliver of deck left)
function shkOpenings(ctx, g, L, R, bar, wantAcross) {
  const d = ctx.deck, half = d.fHalf, t = ctx.frm.perimT;
  const web = L && R ? L[2] - R[3] : Infinity;
  const across = wantAcross || (g.span === 'auto' && web < 2 * t + 6) || !!bar;
  g.across = across;
  const list = [];
  if (across) {
    const all = [L, R, bar].filter(Boolean), ym = Math.max(...all.map((b) => Math.max(Math.abs(b[2]), Math.abs(b[3]))));
    list.push({ side: 0, bb: [Math.min(...all.map((b) => b[0])), Math.max(...all.map((b) => b[1])), -ym, ym] });
  } else { if (L) list.push({ side: 1, bb: L }); if (R) list.push({ side: -1, bb: R }); }
  const m = t + 2;
  for (const o of list) {
    const [x0, x1, y0, y1] = o.bb;
    o.open = { rear: x0 < d.xR + m, front: x1 > d.xF - m, out: o.side >= 0 && y1 > half - m, outR: o.side <= 0 && y0 < -half + m };
    o.cut = [o.open.rear ? d.xR - 1 : x0, o.open.front ? d.xF + 1 : x1, o.open.outR ? -half - 1 : y0, o.open.out ? half + 1 : y1];
  }
  g.openings = list;
}
// v0.25.1 Cut-out size = Length × width: the opening is the rectangle typed, at the nominal bed position. No shock solids
// (caps / boxes empty), so nothing checks the shock itself; everything that reads ctx.shk.openings works as before.
export function shkManualSize(q) {
  const kind = q.kind === 'hoop' ? 'hoop' : 'tower';
  const L = clamp(num(q.cutL, 40), 5, 200), W = clamp(num(q.cutW, 30), 5, 160);
  const X = clamp(num(q.cutX, num(q.x, 60)), -150, 400), Y = clamp(num(q.cutY, num(q.y, 47)), 0, 150);
  return { kind, L, W, X, Y, hoodH: clamp(num(q.hoodH, 15), 3, 60) };
}
function shockGeomManual(ctx, q) {
  const d = ctx.deck, half = d.fHalf, t = ctx.frm.perimT, eg = ctx.edge || {};
  const { kind, L, W, X, Y, hoodH } = shkManualSize(q);
  const span = ['side', 'across', 'none'].includes(q.span) ? q.span : 'auto', cover = q.cover === 'hood' ? 'hood' : 'open';
  const ax = -ctx.wb, x0 = ax + X - L / 2, x1 = ax + X + L / 2;
  const across = span === 'across' || (span === 'auto' && kind === 'hoop');
  const g = { on: true, manual: true, kind, span, cover, frame: q.frame !== false, cutL: L, cutW: W, cutX: X, cutY: Y, hoodH, x: num(q.x, 60), y: num(q.y, 47), gap: 0, caps: [], boxes: [], wall: t, est: [], openings: [], need: false, len: null, typed: across ? [x0, x1, -W / 2, W / 2] : [x0, x1, Y - W / 2, Y + W / 2] };
  g.zMax = cover === 'hood' ? d.topZ + hoodH : d.topZ + (eg.lip ? eg.lipH : 0);
  g.zTop = g.zMax; g.clearBelow = 0;
  if (span === 'none') { g.solid = true; g.wouldCut = false; return g; }
  let Lb = null, Rb = null;
  if (across) Lb = shkClip(d, [x0, x1, -W / 2, W / 2]);
  else { Lb = shkClip(d, [x0, x1, Y - W / 2, Y + W / 2]); Rb = shkClip(d, [x0, x1, -Y - W / 2, -Y + W / 2]); }
  // a hole that straddles the centreline: one opening, not two overlapping
  if (!across && Lb && Rb && Lb[2] < Rb[3]) { Lb = shkClip(d, [x0, x1, -(Y + W / 2), Y + W / 2]); Rb = null; g.span = 'across'; }
  if (!Lb && !Rb) { g.offDeck = true; return g; }
  g.need = true;
  shkOpenings(ctx, g, Lb, Rb, null, across || g.span === 'across');
  g.mode = cover === 'open' ? 'through' : 'hood';
  g.hoodTop = g.mode === 'hood' ? d.topZ + hoodH : null;
  return g;
}
// Distance from a point to the shocks (bodies, towers, eye hardware; no gap): < 0 inside.
export function shockSD(g, x, y, z) {
  let m = Infinity;
  for (const c of g.caps) {
    const ab = [c.b[0] - c.a[0], c.b[1] - c.a[1], c.b[2] - c.a[2]], L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1;
    const u = clamp(((x - c.a[0]) * ab[0] + (y - c.a[1]) * ab[1] + (z - c.a[2]) * ab[2]) / L2, 0, 1);
    m = Math.min(m, Math.hypot(x - c.a[0] - ab[0] * u, y - c.a[1] - ab[1] * u, z - c.a[2] - ab[2] * u) - c.r);
  }
  for (const c of g.boxes) {
    const [x0, x1, y0, y1, z0, z1] = c.bb, dx = Math.max(x0 - x, 0, x - x1), dy = Math.max(y0 - y, 0, y - y1), dz = Math.max(z0 - z, 0, z - z1);
    m = Math.min(m, dx || dy || dz ? Math.hypot(dx, dy, dz) : -Math.min(x - x0, x1 - x, y - y0, y1 - y, z - z0, z1 - z));
  }
  return m;
}

// ---------------- v0.6.6 under-deck clear zone ----------------
// Trucks often carry parts bolted to the frame rails right behind the cab (body mounts, brackets, tower tops) that
// the deck's under-frame lands on. frm.clear opens a zone under the deck front: every under-frame member inside it
// (perimeter, sills, cross-members, shock cut-out walls, tab locators) is left out; frm.off removes single members
// picked in the 3D view. The mounts (tab blocks, saddles, magnet pads) and the deck plate are never removed.
// Each removal is a box clipped from that member alone before it joins the deck, so nothing is cut after the union
// (no raw faces left on the plate, no coplanar cuts). Bay boundaries sit at cross-member centres, so a removed bay
// ends inside the cross-member next to it.
export const FRM_BANDS = { outboard: 'Outside the rails (and the sill ends)', rails: 'Rails and outboard', full: 'Full width' };
export function frameXmems(d, f) {
  const n = Math.max(0, Math.ceil(d.len / f.xmemPitch) - 1), xs = [];
  for (let k = 1; k <= n; k++) xs.push(d.xR + (d.len * k) / (n + 1));
  return xs;
}
export function frameClearGeom(ctx, r) {
  const d = ctx.deck, f = ctx.frm, rl = ctx.rail, half = d.fHalf, fc = (r.frm && r.frm.clear) || {}, off = new Set((r.frm && r.frm.off) || []);
  const xs = frameXmems(d, f), desc = [d.xF, ...xs.slice().reverse(), d.xR]; // bay k runs desc[k] → desc[k + 1], front first
  const zA = d.under - 1, zB = d.plateBot + 1, yS = Math.max(4, rl.inside / 2 - 1); // front / rear wall split between the rails
  const S = (s) => (s > 0 ? 'L' : 'R'), yr = (s, a, b) => [Math.min(s * a, s * b), Math.max(s * a, s * b)];
  const members = [];
  // perimeter: front and rear walls in three pieces, side walls per bay (the corners stay with the end walls)
  for (const [nm, x0, x1, lab] of [['front', d.xF - f.perimT - 1, d.xF + 1, 'front'], ['rear', d.xR - 1, d.xR + f.perimT + 1, 'rear']]) {
    members.push({ id: `perim.${nm}.C`, of: 'perim', label: `${lab} wall, between the rails`, bb: [x0, x1, -yS, yS] });
    for (const s of [1, -1]) members.push({ id: `perim.${nm}.${S(s)}`, of: 'perim', label: `${lab} wall, ${s > 0 ? 'left' : 'right'}`, bb: [x0, x1, ...yr(s, yS, half + 1)] });
  }
  for (let k = 0; k < desc.length - 1; k++) {
    const x1 = k === 0 ? d.xF - f.perimT - 0.5 : desc[k], x0 = k === desc.length - 2 ? d.xR + f.perimT + 0.5 : desc[k + 1];
    for (const s of [1, -1]) {
      members.push({ id: `perim.${S(s)}.${k}`, of: 'perim', label: `${s > 0 ? 'left' : 'right'} side wall, bay ${k + 1}`, bb: [x0, x1, ...yr(s, half - f.perimT - 0.5, half + 1)] });
      const sx1 = k === 0 ? d.xF + 1 : desc[k], sx0 = k === desc.length - 2 ? d.xR - 1 : desc[k + 1], y = s * rl.sillY;
      members.push({ id: `sill.${S(s)}.${k}`, of: 'sill', label: `${s > 0 ? 'left' : 'right'} sill, bay ${k + 1}`, bb: [sx0, sx1, y - f.sillW / 2 - 0.5, y + f.sillW / 2 + 0.5] });
    }
  }
  xs.slice().reverse().forEach((x, i) => members.push({ id: `xmem.${i}`, of: 'xmem', label: `cross-member ${i + 1}`, bb: [x - f.xmemW / 2 - 0.5, x + f.xmemW / 2 + 0.5, -half - 1, half + 1], x }));
  const tb = ctx.tab;
  if (tb && tb.locators) for (const s of [1, -1]) members.push({ id: `loc.${S(s)}`, of: 'loc', label: `${s > 0 ? 'left' : 'right'} tab locator`, bb: null });
  for (const s of [1, -1, 0]) members.push({ id: `shk.${s > 0 ? 'L' : s < 0 ? 'R' : 'C'}`, of: 'shk', label: `${s > 0 ? 'left' : s < 0 ? 'right' : 'centre'} shock cut-out walls`, bb: null });
  // the zone
  let zone = null;
  if (fc.on) {
    const xEnd = fc.len != null && Number.isFinite(+fc.len) && +fc.len > 0 ? Math.max(d.xR, d.xF - +fc.len) : xs.length ? xs[xs.length - 1] : Math.max(d.xR, d.xF - 30);
    const band = FRM_BANDS[fc.band] ? fc.band : 'outboard';
    const y0 = band === 'full' ? 0 : band === 'rails' ? Math.min(rl.inside / 2 - 1, rl.sillY - f.sillW / 2 - 0.5) : rl.outside / 2 + ctx.fit - 0.5;
    const sides = fc.side === 'L' ? [1] : fc.side === 'R' ? [-1] : [1, -1];
    const boxes = band === 'full' && sides.length === 2 ? [[xEnd, d.xF + 1, -half - 1, half + 1]] : sides.map((s) => [xEnd, d.xF + 1, ...yr(s, band === 'full' ? 0 : y0, half + 1)]);
    // v0.6.7: the zone always takes the sill front ends (owner: mandatory), whatever the band; and, when asked, the
    // front wall between the rails (one box across when both sides, else the centreline out to that side)
    const sillBoxes = sides.map((s) => [xEnd, d.xF + 1, ...yr(s, rl.sillY - f.sillW / 2 - 0.5, rl.sillY + f.sillW / 2 + 0.5)]);
    const frontWall = !!fc.frontWall;
    const fwBoxes = !frontWall ? [] : sides.length === 2 ? [[d.xF - f.perimT - 1, d.xF + 1, -half - 1, half + 1]] : sides.map((s) => [d.xF - f.perimT - 1, d.xF + 1, ...yr(s, 0, half + 1)]);
    zone = { x0: xEnd, x1: d.xF, len: d.xF - xEnd, band, y0, sides, boxes, sillBoxes, frontWall, fwBoxes };
  }
  const offM = members.filter((m) => off.has(m.id));
  const solidBox = (b) => [b[0], b[1], b[2], b[3], zA, zB];
  // boxes to clip from a member family (zone + that family's removed members); `whole` = ids removed outright
  // a skirt printed with the deck hangs from the perimeter's side and rear walls: those stay (read when the modules
  // run, since ctx.skirt is derived after this)
  const skirtKeeps = () => !!(ctx.skirt && ctx.skirt.integral);
  // v0.6.7: on an unseated deck the sills carry the mounts (saddle roof screws, post and magnet stations), so sill
  // boxes leave a station's footprint in place (read at module time: ctx.mnt is complete by then)
  const stationKeep = () => {
    const m = ctx.mnt; if (!m || m.seated || !m.stations) return [];
    const st = m.style, r0 = Math.min(m.x0, -m.postD / 2 - m.wall, -m.magD / 2 - 2) - 2, r1 = Math.max(m.x1 + (st === 'saddle+magnets' ? m.magD + 4 : 0), m.postD / 2 + m.wall, m.magD / 2 + 2) + 2;
    return m.stations.map((X, i) => ({ i, x0: X + r0, x1: X + r1 }));
  };
  const splitX = (b, keepR) => {
    let out = [b];
    for (const k of keepR) out = out.flatMap((q) => (k.x1 <= q[0] || k.x0 >= q[1] ? [q] : [[q[0], k.x0, ...q.slice(2)], [k.x1, q[1], ...q.slice(2)]].filter((w) => w[1] - w[0] > 0.3)));
    return out;
  };
  const clipFor = (of) => {
    const keep = of === 'perim' && skirtKeeps(), yIn = half - f.perimT - 1;
    let bs = [...(zone ? zone.boxes.map(solidBox) : []), ...offM.filter((m) => m.of === of && m.bb && !(keep && !m.id.startsWith('perim.front'))).map((m) => solidBox(m.bb))];
    if (zone && of === 'sill') bs.push(...zone.sillBoxes.map(solidBox));
    if (zone && of === 'perim') bs.push(...zone.fwBoxes.map(solidBox)); // with an integral skirt the trim below keeps the corners
    if (of === 'sill') { const kr = stationKeep(); if (kr.length) bs = bs.flatMap((b) => splitX(b, kr)); }
    return keep ? bs.map((b) => [b[0], b[1], Math.max(b[2], -yIn), Math.min(b[3], yIn), b[4], b[5]]).filter((b) => b[3] > b[2] + 0.5) : bs;
  };
  const isOff = (id) => off.has(id);
  const on = !!zone || offM.length > 0;
  // unsupported plate left behind (coarse: the zone's and each removed piece's plan box), for the print and strength checks
  const regions = [];
  if (zone) for (const b of zone.boxes) regions.push({ what: 'the clear zone', x0: b[0], x1: Math.min(b[1], d.xF), y0: Math.max(b[2], -half), y1: Math.min(b[3], half), edge: true });
  if (zone) for (const b of zone.fwBoxes) regions.push({ what: 'the front wall', x0: d.xF - f.perimT, x1: d.xF, y0: Math.max(b[2], -half), y1: Math.min(b[3], half), edge: true });
  for (const m of offM) if (m.bb && m.of === 'perim') regions.push({ what: m.label, x0: Math.max(m.bb[0], d.xR), x1: Math.min(m.bb[1], d.xF), y0: Math.max(m.bb[2], -half), y1: Math.min(m.bb[3], half), edge: true });
  // a removed cross-member: the plate bridges from the next one (or the deck end) on either side
  const kept = [d.xR, ...xs.filter((x, i) => !off.has(`xmem.${xs.length - 1 - i}`)), d.xF];
  // (the sills and side walls still run along the deck, so a bridge spans the shorter way: along x, or across the
  // widest gap between those long members)
  const yGap = Math.max(2 * rl.sillY - f.sillW, half - f.perimT - rl.sillY - f.sillW / 2);
  for (const m of offM) if (m.of === 'xmem') {
    const lo = Math.max(...kept.filter((x) => x < m.x)), hi = Math.min(...kept.filter((x) => x > m.x)), ex = regions.find((q) => q.bridge && q.x0 === lo && q.x1 === hi);
    if (ex) ex.what += ` and ${m.label}`; else regions.push({ what: m.label, x0: lo, x1: hi, y0: -half, y1: half, edge: false, span: Math.min(hi - lo - f.xmemW, yGap), bridge: true });
  }
  return { on, zone, members, off: [...off], offM, clipFor, skirtKeeps, stationKeep, isOff, xs, regions, zA, zB, unknown: [...off].filter((id) => !members.some((m) => m.id === id)) };
}
function expandKeepouts(list, gap) {
  const out = [];
  for (const k of list || []) {
    if (!k || !Array.isArray(k.pos) || !Array.isArray(k.size)) continue;
    const b = { name: k.name || 'keep-out', c: k.pos.map(Number), s: k.size.map((v) => Number(v) + 2 * gap) };
    out.push(b);
    if (k.mirror) out.push({ ...b, c: [b.c[0], -b.c[1], b.c[2]], name: b.name + ' (mirror)' });
  }
  return out;
}

// ---------------- headache rack geometry (shared by modules and UI) ----------------
// Rack back face x, height, corner profile. Corner sizes are overall shape (not detail-scaled).
export function rackGeom(ctx, rk) {
  if (!rk || !rk.on) return null;
  const d = ctx.deck;
  const rds = clamp(num(rk.detailScale, 1), 0.5, 2);
  const integral = rk.print === 'integral' || rk.attach === 'integral';
  const w = rk.w == null ? 2 * d.fHalf : clamp(+rk.w, 40, 400);
  const h = rk.h == null ? clamp(ctx.cab.roofZ - d.topZ - 5, 20, 200) : clamp(+rk.h, 20, 250);
  const dep = clamp(num(rk.d, 10), 4, 40);
  const P = clamp(num(rk.post, 6) * rds, 2, 30);
  const lean = clamp(num(rk.lean, 0), 0, 20);
  const z0 = d.topZ - (integral ? 0.05 : 0), x0 = d.xF - dep;
  const g = { integral, w, h, dep, P, lean, rds, x0, x1: d.xF, z0, zTop: d.topZ + h, corner: rk.corner || 'square' };
  // rack back face at world height Z (lean tips the top rearward about the bottom-rear edge)
  g.backAt = (Z) => x0 - Math.max(0, Z - z0) * Math.tan((lean * Math.PI) / 180);
  g.profile = rackProfile(g, rk);
  return g;
}
// Outer and inner outlines of the rack frame in (y, z), CCW. Returns notes about any clamping.
export function rackProfile(g, rk) {
  const W = g.w / 2, z0 = g.z0, zT = g.zTop, P = g.P, bb = 0.8 * P;
  const notes = [];
  const out = { corner: g.corner, notes, flatHalf: W, cornerZ: zT, outer: null, inner: null };
  if (g.corner === 'angled') {
    const ang = clamp(num(rk.cornerAngle, 45), 15, 75) * Math.PI / 180;
    let cx = clamp(num(rk.cornerSize, 20), 2, 60);
    const cxMax = W - P - 2, czMax = (zT - z0) - 1.8 * P - 2;
    let cz = cx * Math.tan(ang);
    if (cx > cxMax) { cx = cxMax; cz = cx * Math.tan(ang); notes.push(`corner size limited to ${cx.toFixed(1)} mm by the rack width`); }
    if (cz > czMax) { cz = czMax; cx = cz / Math.tan(ang); notes.push(`corner size limited to ${cx.toFixed(1)} mm by the rack height`); }
    if (cx < 0.5 || cz < 0.5) { out.corner = 'square'; notes.push('rack too small for an angled corner; corners left square'); }
    else {
      out.outer = [[-W, z0], [W, z0], [W, zT - cz], [W - cx, zT], [-(W - cx), zT], [-W, zT - cz]];
      // inner: offset every edge inward (sides/top by P, bottom by 0.8P), intersect neighbours
      const inner = offsetConvex(out.outer, [bb, P, P, P, P, P]);
      out.inner = inner;
      out.flatHalf = W - cx; out.cornerZ = zT - cz; out.cx = cx; out.cz = cz;
      if (!inner) { out.corner = 'square'; notes.push('angled corner too small for the post size; corners left square'); }
    }
  } else if (g.corner === 'rounded') {
    let R = clamp(num(rk.cornerR, 20), 2, 80);
    const Rmax = Math.min(W, (zT - z0) - bb) - 1;
    if (R > Rmax) { R = Rmax; notes.push(`corner radius limited to ${R.toFixed(1)} mm by the rack size`); }
    const segs = Math.max(4, Math.ceil(90 / 6));
    const arc = (cy, cz, r, a0, a1, pts) => { for (let i = 0; i <= segs; i++) { const a = a0 + (a1 - a0) * i / segs; pts.push([cy + r * Math.cos(a), cz + r * Math.sin(a)]); } };
    const o = [[-W, z0], [W, z0]];
    arc(W - R, zT - R, R, 0, Math.PI / 2, o); arc(-(W - R), zT - R, R, Math.PI / 2, Math.PI, o);
    out.outer = o;
    const ri = R - P, Wi = W - P, zi0 = z0 + bb, ziT = zT - P;
    const i = [[-Wi, zi0], [Wi, zi0]];
    if (ri >= 1) { arc(W - R, zT - R, ri, 0, Math.PI / 2, i); arc(-(W - R), zT - R, ri, Math.PI / 2, Math.PI, i); }
    else { i.push([Wi, ziT], [-Wi, ziT]); notes.push('inner corner is square; raise the radius above post size + 1 for a rounded inside'); }
    out.inner = i; out.flatHalf = W - R; out.cornerZ = zT - R; out.R = R;
  }
  if (out.corner === 'square') {
    out.outer = [[-W, z0], [W, z0], [W, zT], [-W, zT]];
    out.inner = [[-(W - P), z0 + bb], [W - P, z0 + bb], [W - P, zT - P], [-(W - P), zT - P]];
    out.flatHalf = W; out.cornerZ = zT;
  }
  return out;
}
// Inset a convex CCW polygon: edge i (p[i]→p[i+1]) moves inward by d[i]. Returns null if it collapses.
export function offsetConvex(p, d) {
  const n = p.length, lines = [];
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n]; const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    const nx = -dy / L, ny = dx / L; // left normal = inward for CCW
    lines.push({ px: a[0] + nx * d[i], py: a[1] + ny * d[i], dx, dy });
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const A = lines[(i - 1 + n) % n], B = lines[i];
    const den = A.dx * B.dy - A.dy * B.dx; if (Math.abs(den) < 1e-12) return null;
    const t = ((B.px - A.px) * B.dy - (B.py - A.py) * B.dx) / den;
    out.push([A.px + A.dx * t, A.py + A.dy * t]);
  }
  // collapsed if orientation flips or any edge reverses
  let area = 0; for (let i = 0; i < n; i++) { const a = out[i], b = out[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  if (area <= 0) return null;
  for (let i = 0; i < n; i++) { const a = out[i], b = out[(i + 1) % n], q = p[i], r2 = p[(i + 1) % n]; if ((b[0] - a[0]) * (r2[0] - q[0]) + (b[1] - a[1]) * (r2[1] - q[1]) <= 0) return null; }
  return out;
}

// ---------------- mud flaps (per side) ----------------
// Each flap: TPU panel behind the rear tire with a rearward top tab that slides into a slot in a
// separate hanger. The hanger bolts under the deck sill and runs inboard of the tire to behind it.
export function flapLayout(ctx, rear) {
  const out = [];
  const d = ctx.deck, ds = d.ds, fitFlap = 0.25;
  for (const s of [1, -1]) {
    const cfg = s > 0 || rear.flapLink !== false ? rear.flapL : rear.flapR;
    if (!cfg || !cfg.on) continue;
    if (ctx.mnt && ctx.mnt.seated) { out.push({ side: s, name: s > 0 ? 'L' : 'R', ok: false, msg: `Mud flap ${s > 0 ? 'L' : 'R'}: the flap hanger bolts to a sill over the frame rail, which a deck seated between the rails doesn't have. Use rail saddles for mud flaps.` }); continue; }
    const t = clamp(num(cfg.t, 1.2), 0.8, 3), gap = clamp(num(cfg.gap, 6), 1, 40);
    const w = cfg.w == null ? ctx.tire.W + 6 : clamp(+cfg.w, 10, 160);
    const yOff = clamp(num(cfg.yOff, 0), -60, 60);
    const yc = s * (ctx.tire.trackHalf + yOff);
    const yIn = Math.abs(yc) - w / 2, yOut = Math.abs(yc) + w / 2; // |y|
    const hh = Math.max(5 * ds, t + 2 * fitFlap + 2.6), zH0 = d.under - hh;
    const zSlot = d.under - hh / 2, zP = zSlot + t / 2; // panel top = tab top
    let ground = cfg.h == null ? clamp(num(cfg.ground, 15), 2, 200) : zP - clamp(+cfg.h, 5, 200);
    ground = Math.max(1, ground);
    const h = zP - ground;
    const f = { side: s, name: s > 0 ? 'L' : 'R', t, gap, w, h, ground, yc, yIn, yOut, hh, zH0, zSlot, zP, tabL: 8, fit: fitFlap, cornerR: clamp(num(cfg.cornerR, 2), 0, Math.min(w / 2 - 0.5, h / 2 - 0.5)), ok: true, msg: null };
    if (h < 5) { f.ok = false; f.msg = `Mud flap ${f.name}: ground clearance ${ground.toFixed(0)} mm leaves no flap (mount is at ${zP.toFixed(0)} mm).`; out.push(f); continue; }
    // front face: behind the swept tire over the flap's y/z band
    let minX = Infinity;
    for (const { p, pts } of ctx.sweepPts.rear) {
      if (p.side !== s) continue;
      for (const q of pts) { const ay = s * q[1]; if (ay >= yIn - gap && ay <= yOut + gap && q[2] >= ground - gap && q[2] <= d.under + gap && q[0] < minX) minX = q[0]; }
    }
    if (!Number.isFinite(minX)) minX = -ctx.wb - ctx.tire.R;
    f.xf = minX - gap - 0.6; // 0.6: sampled-sweep margin
    f.bX1 = f.xf - t; f.bX0 = f.bX1 - f.tabL - 1.6;
    // hanger: pad under the sill near the rear (forward of the plate bracket flange), jog to a run
    // inboard of the tire, run back to a cross bar behind the tire that holds the slot
    const armW = 6 * ds;
    f.padX0 = d.xR + (ctx.r.rear.plate ? 12 : 3) * Math.max(1, ds); f.padX1 = f.padX0 + 12;
    f.armW = armW; f.padY0 = ctx.rail.cl - 4; f.padY1 = ctx.rail.cl + 4;
    const plateOuter = ctx.r.rear.plate ? (num(ctx.r.rear.plateW, 30) + 4 + 10 * ds) : 0;
    f.runY0 = Math.max(f.padY1 - 0.01, plateOuter + 2); f.runY1 = f.runY0 + armW;
    f.barY0 = Math.min(f.runY0, yIn - 1.6); f.barY1 = yOut + 1.6;
    f.x0 = Math.min(f.padX0, f.bX0); f.x1 = Math.max(f.padX1, f.bX1);
    // the run must stay clear of the sweep
    const g = ctx.clr.gap;
    for (const { p, pts } of ctx.sweepPts.rear) {
      if (p.side !== s) continue;
      for (const q of pts) {
        const ay = s * q[1];
        if (ay > f.runY0 - g && ay < f.runY1 + g && q[2] > zH0 - g && q[2] < d.under + g && q[0] > f.x0 - g && q[0] < f.x1 + g) { f.ok = false; f.msg = `Mud flap ${f.name}: the hanger can't get past the tire inboard (tire reaches y ${Math.abs(q[1]).toFixed(0)} at z ${q[2].toFixed(0)}).`; break; }
      }
      if (!f.ok) break;
    }
    if (f.bX0 < d.xR - 80) { f.ok = false; f.msg = `Mud flap ${f.name}: the hanger would reach ${(d.xR - f.bX0).toFixed(0)} mm past the deck; lengthen the rear overhang.`; }
    out.push(f);
  }
  return out;
}

// ---------------- wheel position (v0.4) ----------------
// Fore-aft distances between the bed and the rear tire (left side). The tire extent is the swept tire's
// (= axle ± R unless rear steer is on). opening: [x0, x1] of the wheel opening, or null. rearMost: {x, part}.
export function wheelPosition(ctx, opening, rearMost) {
  const d = ctx.deck;
  let tireF = -Infinity, tireR = Infinity;
  for (const { p, pts } of ctx.sweepPts.rear) if (p.side === 1 && !p.shift) for (const q of pts) { if (q[0] > tireF) tireF = q[0]; if (q[0] < tireR) tireR = q[0]; }
  const bedFront = Math.max(d.xF, ctx.rack ? ctx.rack.x1 : -Infinity);
  const w = { axle: -ctx.wb, bedFront, deckEnd: d.xR, tireF, tireR, tireLen: tireF - tireR,
    bedToTire: bedFront - tireF, tireToDeck: tireR - d.xR, axleToFront: bedFront + ctx.wb, axleToEnd: -ctx.wb - d.xR,
    openF: null, openR: null, bedToOpening: null, openingToDeck: null, rearMost: null, rearMostPart: null, tireToRear: null };
  if (opening && opening[1] > opening[0] && opening[0] < bedFront) {
    w.openF = Math.min(opening[1], bedFront); w.openR = Math.max(opening[0], d.xR);
    w.bedToOpening = bedFront - w.openF; w.openingToDeck = w.openR - d.xR;
  }
  if (rearMost && Number.isFinite(rearMost.x)) { w.rearMost = rearMost.x; w.rearMostPart = rearMost.part; w.tireToRear = tireR - rearMost.x; }
  return w;
}
// "29.7" or, when negative (the deck ends over the tire), "ends 20.4 ahead of"
export const r1 = (v) => (Math.round(v * 10 + 1e-9) / 10).toFixed(1);
export function signedGap(v, what = 'the tire back') { return v >= 0 ? r1(v) : `ends ${r1(-v)} ahead of ${what}`; }

export function fullScale(mm, den) {
  const m = (mm * den) / 1000; const inches = (mm * den) / 25.4; const ft = Math.floor(inches / 12); const inch = Math.round(inches - ft * 12);
  return `${m.toFixed(2)} m (${ft}′${inch}″)`;
}

// short stable hash for file names
export function hash6(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(36).padStart(6, '0').slice(-6);
}

// UTF-8 safe base64 for design links
export function encodeRecipe(r) {
  const json = JSON.stringify(r); const bytes = new TextEncoder().encode(json);
  let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}
export function decodeRecipe(b64) {
  const bin = atob(b64.replace(/-/g, '+').replace(/_/g, '/')); const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return JSON.parse(new TextDecoder().decode(bytes));
}

// ---------------- imports from sister apps ----------------
// Body Fitter recipe → partial flatbed recipe (rail block deliberately NOT taken, see spec §3)
export function fromBodyFitter(bf, cur) {
  const r = normalizeRecipe(cur);
  const s = bf && bf.settings; if (!s) throw new Error('Not a Body Fitter recipe (no settings block).');
  const ch = s.chassis || {}, ti = s.tires || {}, su = s.susp || {}, pr = s.print || {};
  if (ch.wb) r.veh.wb = +ch.wb; if (ch.track) r.veh.track = +ch.track;
  if (ti.dia) { r.veh.tireDia = +ti.dia; r.veh.tire = ''; } if (ti.w) r.veh.tireW = +ti.w;
  if (su.bump != null) r.veh.bump = +su.bump; if (su.artic != null) r.veh.artic = +su.artic; if (su.steer != null) r.veh.steer = +su.steer;
  if (ch.rearSteer != null) r.veh.rearSteer = !!ch.rearSteer;
  if (ch.frameTop) r.rail.top = +ch.frameTop; if (ch.railH) r.rail.h = +ch.railH;
  if (Array.isArray(s.cuts)) r.keepouts = s.cuts.map((c) => ({ name: c.name || 'cut', pos: c.pos, size: c.size, mirror: !!c.mirror }));
  if (pr.printer && PRESETS.printers[pr.printer]) r.print.printer = pr.printer;
  r.veh.preset = 'custom';
  return r;
}
// Slider + Skid Designer design link (…#cfg=base64) → partial recipe. Reads the combined link ({v:1, slider, skid, link})
// and the older single-app links. v0.6 also takes the body rocker height and the slider envelope (keep-out + breakover).
export function decodeSliderLink(url) {
  const m = String(url).match(/cfg=([^&\s#]+)/); if (!m) throw new Error('No #cfg= block in that link.');
  let raw = m[1]; try { raw = decodeURIComponent(raw); } catch (e) { /* already plain */ }
  const cfg = decodeRecipe(raw);
  if (!cfg || typeof cfg !== 'object') throw new Error('That link has no design in it.');
  if (cfg.v === 1 && (cfg.slider || cfg.skid)) return { slider: cfg.slider || {}, skid: cfg.skid || {} };
  if ('sliderLength' in cfg || 'taperSide' in cfg) return { slider: cfg, skid: {} };
  if ('lenX' in cfg || 'widY' in cfg) return { slider: {}, skid: cfg };
  if (cfg.slider || cfg.skid) return { slider: cfg.slider || {}, skid: cfg.skid || {} };
  throw new Error("That link isn't from the slider/skid app.");
}
export function fromSliderLink(url, cur) {
  const r = normalizeRecipe(cur);
  const { slider: sl, skid: sk } = decodeSliderLink(url);
  const n = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(+v) ? null : +v);
  if (n(sl.railSpacing)) r.rail.inside = n(sl.railSpacing);
  if (n(sk.railThk)) r.rail.t = n(sk.railThk);
  if (n(sl.wheelbase)) r.veh.wb = n(sl.wheelbase);
  if (n(sl.rearOverhang)) r.deck.rearOH = n(sl.rearOverhang);
  if (n(sl.bodyRockerHeight)) r.body.rockerZ = n(sl.bodyRockerHeight);
  if (n(sl.sliderLength)) {
    const thk = Math.max(...['thicknessPeak', 'thicknessInboard', 'thicknessOutboard', 'thicknessFront', 'thicknessRear'].map((k) => n(sl[k]) || 0)) || 12;
    // v0.38.0: a flat-sided slider's depth is its edge plus the width times the side angle's slope; its thickness fields are unused
    const deep = sl.undersideShape === 'flat' && !sl.flatBody ? (n(sl.thicknessOutboard) || 4) + (n(sl.sliderWidth) ?? 38) * Math.tan(((n(sl.sideAngle) || 17) * Math.PI) / 180) : thk;
    r.slider = { ...defaultSlider(), on: true, len: n(sl.sliderLength), w: n(sl.sliderWidth) ?? 38, ref: sl.refMode === 'body' ? 'body' : 'chassis',
      chassisW: n(sl.chassisWidth) ?? (r.rail.inside + 2 * r.rail.t), bodyW: n(sl.bodyWidth) ?? 150, gap: n(sl.groundClearanceGap) ?? 8, thk: deep, at: r.slider && r.slider.at != null ? r.slider.at : null };
  }
  return r;
}

// ---------------- v0.6 vehicle-profile.json (shared with the Body Fitter, slider/skid app, link calculator) ----------------
// One owner per block; other apps read it and write back with override:true. keepouts and loads are shared lists tagged by src.
export const PROFILE_SCHEMA = 'rc-vehicle-profile';
export function toVehicleProfile(r, metrics, prev) {
  const p = prev && prev.schema === PROFILE_SCHEMA ? JSON.parse(JSON.stringify(prev)) : {};
  const seated = r.mnt.style === 'inboard';
  const own = (prev && prev.owners) || {};
  const out = {
    ...p, schema: PROFILE_SCHEMA, version: 1, name: r.name || 'vehicle', scale: +r.veh.scale || 10, saved: new Date().toISOString().slice(0, 19) + 'Z',
    chassis: { wb: +r.veh.wb, track: +r.veh.track, frameTop: +r.rail.top, railH: +r.rail.h },
    rails: { inside: +r.rail.inside, t: +r.rail.t, holes: (r.rail.holes || []).map(Number) },
    tires: { dia: +r.veh.tireDia, w: +r.veh.tireW },
    susp: { bump: +r.veh.bump, artic: +r.veh.artic, steer: +r.veh.steer, rearSteer: !!r.veh.rearSteer },
    body: { rockerZ: r.body.rockerZ == null ? +r.cab.rockerZ : +r.body.rockerZ, rearOverhang: +r.deck.rearOH },
    frame: { preset: r.veh.preset, meas: JSON.parse(JSON.stringify((r.frame && r.frame.meas) || {})) },
    tab: seated ? { style: r.mnt.style, at: r.tab.at, pitch: +r.tab.pitch, count: +r.tab.count, drop: +r.tab.drop } : null,
    mountAdj: r.mnt.adj && r.mnt.adj.mode !== 'off' ? { ...r.mnt.adj } : null, // v0.6.2 extra rail-hole positions on the brackets
    shocks: r.shk && r.shk.on ? { ...r.shk } : null, // v0.6.3 rear shock position (top / lower eye) and the deck cut-out settings
    comp: r.comp && r.comp.on ? { class: r.comp.cls, maxTireOD: +r.comp.maxTireOD, noRearSteer: r.comp.noRearSteer !== false } : (p.comp || null),
    keepouts: [...(p.keepouts || []).filter((k) => k.src && k.src !== 'flatbed'), ...(r.keepouts || []).map((k) => ({ ...k, src: k.src || 'flatbed' })),
      // v0.6.6: the under-deck clear zone is room kept free for parts on the frame rails
      ...(metrics && metrics.frameClear ? metrics.frameClear.boxes.map((b, i) => ({ name: `frame access ${i + 1} (under the bed front)`, kind: 'frameAccess', pos: [(b[0] + b[1]) / 2, (b[2] + b[3]) / 2, (metrics.frameClear.z0 + metrics.frameClear.z1) / 2], size: [b[1] - b[0], b[3] - b[2], metrics.frameClear.z1 - metrics.frameClear.z0], mirror: false, src: 'flatbed' })) : [])],
    loads: [...(p.loads || []).filter((l) => l.src !== 'flatbed')],
  };
  if (metrics && metrics.mass > 0) out.loads.push({ src: 'flatbed', name: r.name || 'flatbed', mass: Math.round(metrics.mass * 10) / 10, cg: [Math.round((metrics.cg[0] + +r.veh.wb) * 10) / 10, Math.round(metrics.cg[2] * 10) / 10], cgFrame: 'x mm forward of the rear axle, z mm above the ground' });
  out.owners = { chassis: own.chassis || 'bodyFitter', tires: own.tires || 'bodyFitter', susp: own.susp || 'linkCalc', body: own.body || 'slider', rails: PRESETS.chassis[r.veh.preset] && PRESETS.chassis[r.veh.preset].mount ? 'frame' : own.rails || 'slider', frame: 'flatbed', tab: 'flatbed', keepouts: '*', loads: '*' };
  return out;
}
export function fromVehicleProfile(pf, cur) {
  if (!pf || pf.schema !== PROFILE_SCHEMA) throw new Error("That file isn't a vehicle profile.");
  const r = normalizeRecipe(cur), n = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(+v) ? null : +v);
  const fr = pf.frame || {};
  if (fr.preset && PRESETS.chassis[fr.preset]) applyChassis(r, fr.preset);
  else if (fr.preset) r.veh.preset = 'custom';
  const c = pf.chassis || {}, rl = pf.rails || {}, t = pf.tires || {}, su = pf.susp || {}, b = pf.body || {};
  if (n(c.wb)) r.veh.wb = n(c.wb); if (n(c.track)) r.veh.track = n(c.track); if (n(c.frameTop)) r.rail.top = n(c.frameTop); if (n(c.railH)) r.rail.h = n(c.railH);
  if (n(rl.inside)) r.rail.inside = n(rl.inside); if (n(rl.t)) r.rail.t = n(rl.t); if (Array.isArray(rl.holes)) r.rail.holes = rl.holes.map(Number).filter(Number.isFinite);
  if (n(t.dia)) { r.veh.tireDia = n(t.dia); r.veh.tire = (PRESETS.tires.find((q) => Math.abs(q.dia - n(t.dia)) < 0.05 && Math.abs(q.w - (n(t.w) ?? q.w)) < 0.05) || {}).id || ''; } if (n(t.w)) r.veh.tireW = n(t.w);
  if (n(su.bump) != null) r.veh.bump = n(su.bump); if (n(su.artic) != null) r.veh.artic = n(su.artic); if (n(su.steer) != null) r.veh.steer = n(su.steer); if (su.rearSteer != null) r.veh.rearSteer = !!su.rearSteer;
  if (n(b.rockerZ)) r.body.rockerZ = n(b.rockerZ); if (n(b.rearOverhang)) r.deck.rearOH = n(b.rearOverhang);
  if (fr.meas && typeof fr.meas === 'object') { r.frame = normalizeRecipe({ frame: { meas: fr.meas } }).frame; if (PRESETS.chassis[r.veh.preset]) applyMeasured(r, r.veh.preset); }
  if (pf.tab && (pf.tab.style === 'inboard' || pf.tab.style === 'brace')) { // v0.6.4: a 'brace' profile maps to between-rail tabs (only the position carries over)
    if (r.mnt.style !== 'inboard') { r.mnt.style = 'inboard'; r.tab = defaultTab('inboard'); }
    if (pf.tab.at != null && n(pf.tab.at) != null) r.tab.at = n(pf.tab.at);
    if (pf.tab.style === 'inboard') for (const k of ['pitch', 'count', 'drop']) if (n(pf.tab[k])) r.tab[k] = n(pf.tab[k]);
  }
  if (pf.mountAdj && typeof pf.mountAdj === 'object') r.mnt.adj = { ...defaultAdj(), ...normalizeRecipe({ mnt: { adj: pf.mountAdj } }).mnt.adj };
  if (pf.shocks && typeof pf.shocks === 'object') r.shk = { ...defaultShk(), ...normalizeRecipe({ shk: pf.shocks }).shk };
  if (pf.comp && pf.comp.class) { r.comp.cls = COMP_CLASSES[pf.comp.class] ? pf.comp.class : 'custom'; if (n(pf.comp.maxTireOD)) r.comp.maxTireOD = n(pf.comp.maxTireOD); if (pf.comp.noRearSteer != null) r.comp.noRearSteer = !!pf.comp.noRearSteer; }
  if (Array.isArray(pf.keepouts)) r.keepouts = pf.keepouts.filter((k) => k && Array.isArray(k.pos) && Array.isArray(k.size)).map((k) => ({ name: k.name || 'keep-out', pos: k.pos.map(Number), size: k.size.map(Number), mirror: !!k.mirror, src: k.src || 'profile' }));
  return r;
}
