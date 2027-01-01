/* ============================================================================
   src/flatbed/flatbed-ui.js, v0.18.0: the Flatbed tab. The app layer (src/app.js) of the RC Crawler Flatbed Generator
   v0.6.9 (frozen as oracles/flatbed_generator_v0.6.9_frozen-2026-12-04.html), verbatim except for the fold-in edits marked
   "v0.18.0": its ids go through $ (the tab's prefix, fb-), the design lives in the set's link (K.persist), the "?" are the
   shell's, its toasts are the tab's message line, Reset / presets / styles / fixes / imports are undoable (the shell's Undo),
   Basic / Advanced is the app's switch, and boot(state) runs it inside the shell (FlatbedApp, flatbed-app.js). Its own
   WebGL viewer stays (on the tab's stage, over the shared 3D view), in the theme's colours. The geometry (every other file
   in src/flatbed/) is the standalone's, character for character, and builds in its own Web Worker as before.
   The tab never changes the set tag: its own set ID (FB + 6) leads its file names.
   ========================================================================== */
// app.js — UI, build orchestration (worker), 3D scene, drawing + print-plate tabs, import/export.
import { Viewer, featureEdges, hexToRgb } from './viewer.js';
import { drawingSVG } from './drawing.js';
import { buildReport } from './report.js';
import { measurementPDF } from './pdf.js';
import { APP_NAME, APP_VERSION, APP_ID, PRESETS, defaultRecipe, normalizeRecipe, derive, decodeRecipe, encodeRecipe, fromBodyFitter, fromSliderLink, fullScale, clamp, STYLES, STYLE_CARDS, STYLE_LABELS, styleCard, applyStyle, applyChassis, applyRefBed, applyBuild, bedSizes, bedSizeOf, applyBedSize, BUILDS, lastMigrations, defaultTab, randomizeCage, MEAS_FIELDS, setMeasured, estimatedItems, COMP_CLASSES, fromVehicleProfile, toVehicleProfile, PROFILE_SCHEMA, shockEstimated, applyShockPreset, SHK_LABEL, shockGeom, shockHole } from './kernel.js';
import { CAGE_STYLES, CAGE_LABELS, CAGE_USES, CAGE_LOCKABLE } from './cage.js';
import { Solid } from './csg.js';
import { GROUPS, oriLabel, toPrintFrame, STEP_IDS, stepState, buildModel, buildCoupon } from './assemble.js';
import { printItems, layoutPlates, make3MF, zipStore, stlBinary, bomText, setId, partFileName, designLink, unzipFind, couponFileName, WELD_COLOR } from './export.js';
import { WELD_LOOKS, WELD_PROCESSES, WELD_PATTERNS, WELD_GROUPS } from './weld.js';

// v0.18.0: the shell's adapter (src/shell/foldkit.js): the tab's tag is the flatbed's own set ID (FB + 6), never the set's
const K = foldKit({ key: 'flatbed', pre: 'fb', letter: 'F', tag: () => setId(state.recipe), $: (id) => document.getElementById('fb-' + id), design: () => designState(), files: (n) => files(n), exportFile: (k) => exportFile(k), setMode: (adv) => setMode(!adv) });

const $ = (s, r = document) => r.querySelector(s.replace(/#([A-Za-z_][\w-]*)/g, '#fb-$1')); // v0.18.0: the tab's ids (fb-)
const $$ = (s) => [...document.querySelectorAll(s.replace(/#([A-Za-z_][\w-]*)/g, '#fb-$1'))]; // v0.18.0
const TC = (c) => (typeof Theme !== 'undefined' && Theme.tc ? Theme.tc(c) : c); // v0.18.0: a Classic colour in this theme
// v0.27.0 (D7): the deck's Classic blue is the accent role, so it drew in the accent orange; on screen it takes the steel
// role instead (the 3MF keeps GROUPS' own colours)
const PC = (c) => TC(String(c).toUpperCase() === '#35A7E0' ? '#8FA3AE' : c);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); // v0.65.0
const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === 'class') e.className = v; else if (k === 'html') e.innerHTML = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? '' : v); } for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c)); return e; };
const getP = (o, path) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const setP = (o, path, v) => { const ks = path.split('.'); let a = o; for (let i = 0; i < ks.length - 1; i++) a = a[ks[i]]; a[ks[ks.length - 1]] = v; };
const f1 = (v) => (v == null || !Number.isFinite(v) ? '—' : Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : (Math.round(v * 10 + 1e-9) / 10).toFixed(1));

// ---------------- state ----------------
const LS = 'fbg:recipe:v1';
const state = { recipe: null, ctx: null, model: null, building: false, pending: false, buildId: 0, sel: null, tab: '3d', cabMesh: null, layers: { chassis: true, tires: true, sweep: false, cab: true, keepouts: true, dims: true, hits: true, edges: true }, explode: 0, artic: 0, clipOn: false, clipX: -250 };

// v0.18.0: the shell hands the design in (boot / applyState); a fresh tab opens at the standalone's default recipe. The
// standalone's own browser copy (LS) is read only by "Open your last flatbed from the standalone" (Vehicle, D10).
// v0.56.0: a browser check that compares the fresh flatbed with an older page asks for the mount it had then (tests/browser/helpers.js)
const freshRecipe = () => { const r = defaultRecipe(); if (window.__rssdOldMountFresh) { r.mnt.style = 'saddle'; r.tab.through = false; r.dump.hinge = r.stakeBody.hinge = 'pin'; } return r; };
function loadInitial(st) {
  if (st && typeof st === 'object') { try { return migrated(normalizeRecipe(st)); } catch (e) { console.warn('bad flatbed design', e); } }
  return freshRecipe();
}
// v0.6.4: tell the user once when a loaded design used something that was removed (e.g. the cross-brace mount)
function migrated(r) { const notes = lastMigrations.map((q) => q.msg); if (notes.length) setTimeout(() => toast(notes.join(' '), 'warn'), 600); return r; }
function persist() { if (fbBooted) K.persist(); } // v0.18.0: the design lives in the set's link (K.persist)
let fbBooted = false; // v0.18.0

// ---------------- field schema ----------------
const num = (k, label, unit, min, max, step, o = {}) => ({ type: 'num', k, label, unit, min, max, step, ...o });
const sel = (k, label, options, o = {}) => ({ type: 'sel', k, label, options, ...o });
const bool = (k, label, o = {}) => ({ type: 'bool', k, label, ...o });
const list = (k, label, o = {}) => ({ type: 'list', k, label, ...o });
const ro = (label, fn, o = {}) => ({ type: 'ro', label, fn, ...o });
const hdr = (label, o = {}) => ({ type: 'hdr', label, ...o });
const custom = (render, o = {}) => ({ type: 'custom', render, ...o });

const lipOn = (r) => r.frm.edge.lip === 'on' || (r.frm.edge.lip === 'auto' && !['stake', 'camper'].includes(sty(r)) && (r.clr.mode === 'flat' || r.clr.overWheelL === 'none' || (!r.clr.overWheelLink && r.clr.overWheelR === 'none')));
const sty = (r) => (r.body && r.body.style) || 'flatbed';
const HINGES = [['screw', 'M2 screws'], ['screw25', 'M2.5 screws'], ['pin', '1.75 mm filament']], HINGE_TIP = 'Two screws per door, 10 mm long (8 on a low body). The lower one goes in from below before the body or post goes on the deck; the door turns on its tip. The upper one goes in from above, and the door lifts off without it. Changing this changes the doors and what they hang on, so print both.'; // v0.61.0
const stakeGates = (r) => sty(r) === 'stake' && r.stakeBody.rear !== 'none' && r.stakeBody.rear !== 'fixed';
const skirtOn = (r) => !!r.skirt.on && !['service', 'dump', 'stake', 'camper'].includes(sty(r));
const owNone = (r) => r.clr.overWheelL === 'none' || (!r.clr.overWheelLink && r.clr.overWheelR === 'none');
const seatedR = (r) => r.mnt.style === 'inboard';
const inbR = seatedR;
const cOn = (r) => !!r.cage.on;
const shkOn = (r) => !!(r.shk && r.shk.on);
const shkCutOn = (r) => shkOn(r) && r.shk.span !== 'none'; // v0.6.8: Openings = None hides the cut-out options (their values are kept)
const shkMan = (r) => shkOn(r) && r.shk.size === 'manual'; // v0.25.1 Cut-out size = Length × width
const shkAuto = (r) => shkOn(r) && r.shk.size !== 'manual';
// v0.41.0: the frame's numbered shock tower holes; the typed top eye rows step aside while one is picked
const shkHoles = (r) => { const P = PRESETS.shockHoles[r.veh.preset]; return P && r.mnt.style === 'inboard' ? P.holes : null; };
const shkTyped = (r) => shkAuto(r) && !(shkHoles(r) && r.shk.hole);
// the frame stops being the one with the holes (or its tabs go): the shock stays where the hole had it, as typed numbers
function dropShockHole() { const q = state.recipe.shk; if (!q || !q.hole) return; setShockHole(''); q.hole = ''; }
function customFrame() { dropShockHole(); state.recipe.veh.preset = 'custom'; }
function setShockHole(v) { // the typed boxes take the hole's place too, so Typed carries on from there
  const r = state.recipe, h = state.ctx ? shockHole(state.ctx, r, v || r.shk.hole) : null; if (h) Object.assign(r.shk, h);
}
const halfUp = (v) => Math.round(v * 100) / 100; // keeps the auto hole exactly (no shift on switching)
// v0.25.1: switching to Length × width the first time fills the size from the openings the shock gives now (so nothing
// moves); with none (shocks under the deck), 40 × 30 on the top eye. Typed numbers are kept when switching back and forth.
function seedShockManual(v) {
  const r = state.recipe, q = r.shk, c = state.ctx;
  if (v !== 'manual' || q.cutL != null) return;
  let o = null; const wb = c ? c.wb : r.veh.wb;
  try { const g = c && shockGeom(c, { ...r, shk: { ...q, size: 'auto', span: q.span === 'none' ? 'auto' : q.span } }); if (g && g.openings.length) o = g.openings.find((k) => k.side >= 0) || g.openings[0]; } catch (_) { o = null; }
  if (o) {
    // the hole as it shows (the cut, clipped to the deck), so the size matches the summary it replaces
    const d = c.deck, x0 = Math.max(o.cut[0], d.xR), x1 = Math.min(o.cut[1], d.xF), y0 = Math.max(o.cut[2], -d.fHalf), y1 = Math.min(o.cut[3], d.fHalf);
    Object.assign(q, { cutL: halfUp(x1 - x0), cutW: halfUp(y1 - y0), cutX: halfUp((x0 + x1) / 2 + wb), cutY: o.side === 0 ? halfUp(+q.y || 47) : halfUp((y0 + y1) / 2) });
  } else Object.assign(q, { cutL: 40, cutW: 30, cutX: halfUp(+q.x || 60), cutY: halfUp(+q.y || 47) });
}
const adjR = (r) => ['saddle', 'saddle+magnets', 'inboard'].includes(r.mnt.style);
const adjOn = (r) => adjR(r) && r.mnt.adj && r.mnt.adj.mode !== 'off', adjGrid = (r) => adjOn(r) && r.mnt.adj.mode === 'grid';
const cUse = (k) => (r) => !!r.cage.on && (CAGE_USES[r.cage.style] || []).includes(k);
// v0.20.0 (Service_Body_Enclosed_Tailgate_Ladder_Spec.md §3.4): the tailgate rows, their quick heights (undoable) and readout
const gateOn = (r) => sty(r) === 'service' && r.svc.tailgate !== false;
function gateTools() {
  const g = () => state.ctx && state.ctx.svc && state.ctx.svc.gate;
  const tool = (label, title, val, msg) => el('button', { type: 'button', class: 'mini', title, onclick: () => { const q = g(); if (!q) return; const v = val(q); K.undoable(msg(v), () => setP(state.recipe, 'svc.gateH', v)); changed(); } }, label);
  return el('span', { class: 'miniGroup' },
    tool('Flush', 'Flush with the compartment tops', (q) => +(q.room - 0.5).toFixed(1), (v) => `Tailgate flush with the compartment tops (${f1(v)} mm).`),
    tool('Half', 'Half the compartment height', (q) => +Math.max(q.min, q.room / 2).toFixed(1), (v) => `Tailgate at half the compartment height (${f1(v)} mm).`),
    tool('11 in', 'Back to Auto: 11 in scale', () => null, () => 'Tailgate back to Auto (11 in scale).'));
}
function gateInfo(c) {
  const q = c.svc && c.svc.gate; if (!q) return '—';
  const d = q.room - q.top;
  return `${f1(q.top)} mm above the floor (${f1(q.scaleIn)} in scale), ${Math.abs(d) < 0.05 ? 'level with' : `${f1(Math.abs(d))} mm ${d > 0 ? 'under' : 'above'}`} the compartment tops, ${f1(q.T)} mm thick. Open, it reaches ${f1(q.top)} mm past the deck.`;
}
const hiddenOn = (r) => r.rack.on && r.rack.print === 'separate' && (r.rack.attach === 'hidden' || r.rack.attach === 'both');
const tubHeight = (c) => { const z = c.zones.find((q) => q.side === 1 && q.needed); return z ? z.zTop + c.clr.wall - c.deck.topZ : null; };
function flapRows(side) {
  const k = (n) => `rear.flap${side}.${n}`, sd = side === 'L' ? 1 : -1;
  const on = side === 'L' ? (r) => r.rear.flapL.on : (r) => !r.rear.flapLink && r.rear.flapR.on;
  const fl = (c) => c.flaps.find((f) => f.side === sd);
  const lab = (t) => (side === 'R' ? `R ${t.toLowerCase()}` : t);
  return [
    num(k('ground'), lab('Ground clearance'), 'mm', 2, 80, 0.5, { slider: true, show: on, tip: 'Height of the flap bottom. About 15 mm is scale (5–7 in); 35 mm or more keeps a crawler-friendly departure angle. Typing a height overrides this.' }),
    num(k('w'), lab('Width'), 'mm', 10, 160, 0.5, { nullable: true, derived: (c) => fl(c)?.w, show: on, tip: 'Auto is tire width + 6 mm, centred on the tire.' }),
    num(k('h'), lab('Height'), 'mm', 5, 200, 0.5, { nullable: true, derived: (c) => fl(c)?.h, show: on, tip: 'Auto runs from the hanger down to the ground clearance.' }),
    num(k('t'), lab('Thickness'), 'mm', 0.8, 3, 0.1, { show: on }),
    num(k('gap'), lab('Gap behind tire'), 'mm', 1, 40, 0.5, { show: on, tip: 'Measured from the swept tire (bump + articulation), not the parked tire.' }),
    num(k('yOff'), lab('Side offset'), 'mm', -60, 60, 0.5, { show: on, tip: '+ moves the flap outboard.' }),
    num(k('cornerR'), lab('Bottom corner radius'), 'mm', 0, 15, 0.5, { show: on }),
  ];
}

const FIELDSETS = [
  { id: 'vehicle', legend: 'Vehicle & chassis', rows: [
    sel('veh.preset', 'Chassis preset', () => [...Object.entries(PRESETS.chassis).map(([k, v]) => [k, v.label]), ['custom', 'Custom']], { onSet: applyChassisPreset }),
    custom(renderPresetNote, { show: (r) => !!(PRESETS.chassis[r.veh.preset] || {}).est }),
    custom(renderMeasured, { show: (r) => !!(PRESETS.chassis[r.veh.preset] || {}).est }),
    num('veh.wb', 'Wheelbase', 'mm', 150, 600, 0.5, { tip: 'Axle centre to axle centre at ride height. Measure your rig; link changes move it.', custom: true }),
    num('veh.track', 'Track width', 'mm', 120, 400, 1, { tip: 'Tire centre to tire centre, measured across an axle.', custom: true }),
    sel('veh.tire', 'Tire size', () => [['', 'Custom'], ...PRESETS.tires.map((t) => [t.id, t.label])], { onSet: applyTirePreset }),
    num('veh.tireDia', 'Tire diameter', 'mm', 60, 220, 0.1, { tireCustom: true }),
    num('veh.tireW', 'Tire width', 'mm', 20, 120, 0.1, { tireCustom: true }),
    num('veh.bump', 'Up-travel (bump)', 'mm', 0, 60, 1, { slider: true, tip: 'How far the rear axle moves up toward the bed from ride height.' }),
    num('veh.artic', 'Articulation', '°', 0, 45, 1, { slider: true, tip: 'Axle roll. The rising tire is capped at full bump and tilted inboard (same rule as the Body Fitter).' }),
    num('veh.steer', 'Steer', '°', 0, 45, 1, { slider: true }),
    bool('veh.rearSteer', 'Rear steer'),
    hdr('Frame rails'),
    num('rail.inside', 'Rail inside spacing', 'mm', 50, 120, 0.1, { tip: 'Default 78 mm, the same as the slider and skid designer.' }),
    num('rail.t', 'Rail thickness', 'mm', 1.5, 6, 0.1),
    ro('Rail outside width', (c) => `${f1(c.rail.outside)} mm`),
    num('rail.h', 'Rail height', 'mm', 10, 40, 0.5),
    num('rail.top', 'Frame top height', 'mm', 30, 120, 0.5, { tip: 'Height of the rail tops above the ground at ride height.' }),
    num('body.rockerZ', 'Body rocker line', 'mm', 5, 200, 0.5, { nullable: true, derived: (c) => c.body.rockerZ, tip: 'Height above the ground that nothing hung under the deck between the axles may go below: service compartments, skirts and skirt boxes stop here. Auto = the cab rocker. A slider/skid link sets it from that app.' }),
    list('rail.holes', 'Rail holes (from rear axle)', { tip: 'Existing rail holes, in mm forward of the rear axle, comma separated. Saddles snap to the nearest hole. Leave empty and the app tells you where to drill.' }),
    sel('veh.scale', 'Model scale', [[10, '1/10'], [8, '1/8'], [12, '1/12'], [18, '1/18'], [24, '1/24']], { tip: 'Only used for the full-scale size readouts.' }),
    hdr('Competition'),
    bool('comp.on', 'Competition checks', { tip: 'Checks the build against a class: tire size, rear steer, tire past the bed, breakover target. They only report; nothing in the geometry changes.' }),
    sel('comp.cls', 'Class', () => Object.entries(COMP_CLASSES).map(([k, v]) => [k, v.label]), { show: (r) => r.comp.on, onSet: applyCompClass, tip: 'Fills the limits below from common Class 1 / Class 2 rules (Class 1: 4.19 in tires, Class 2: 4.75 in, no rear steer). Your club may differ: edit them.' }),
    num('comp.maxTireOD', 'Max tire diameter', 'mm', 40, 250, 0.05, { show: (r) => r.comp.on, tip: '4.75 in = 120.65 mm. A tire up to 0.1 mm over shows as information, not a fail.' }),
    bool('comp.noRearSteer', 'No rear steer', { show: (r) => r.comp.on }),
    bool('comp.tireInsideBed', 'Tire may not stick out past the bed', { show: (r) => r.comp.on, tip: 'Some clubs read the "tires never past the rear of a truck bed" rule into Class 2. Uses the rearmost rigid part, so a bumper behind the tire counts.' }),
    num('comp.minBreakover', 'Breakover target', '°', 0, 120, 0.5, { nullable: true, derived: () => null, show: (r) => r.comp.on, tip: 'Optional: warn when the breakover angle is under this.' }),
    { type: 'text', k: 'comp.notes', label: 'Club / ruleset', show: (r) => r.comp.on },
    custom(renderImports),
  ] },
  { id: 'cab', legend: 'Cab', rows: [
    sel('cab.source', 'Cab ghost', [['block', 'Parametric block'], ['file', 'From STL / 3MF file'], ['none', 'None']]),
    sel('cab.preset', 'Cab shape', () => Object.entries(PRESETS.cabs).map(([k, v]) => [k, v.label]), { show: (r) => r.cab.source !== 'none' }),
    num('cab.backX', 'Cab back x', 'mm', -400, 100, 0.5, { tip: 'Where the back of the cab sits, measured from the front axle (negative = behind it).' }),
    num('cab.gap', 'Cab-to-bed gap', 'mm', 0, 30, 0.5, { slider: true, tip: 'Too small and body flex makes the cab and bed hit.' }),
    num('cab.w', 'Cab width', 'mm', 80, 300, 0.5, { nullable: true, derived: (c) => c.cab.w }),
    num('cab.len', 'Cab length', 'mm', 60, 300, 0.5, { nullable: true, derived: (c) => c.cab.len }),
    num('cab.h', 'Cab height', 'mm', 60, 260, 0.5, { nullable: true, derived: (c) => c.cab.h }),
    num('cab.rockerZ', 'Cab bottom z', 'mm', 10, 150, 0.5),
    ro('Roof top z', (c) => `${f1(c.cab.roofZ)} mm`),
    num('cab.winBot', 'Rear window bottom z', 'mm', 20, 300, 0.5, { nullable: true, derived: (c) => c.cab.winBot, tip: 'Used by the "window" headache-rack style.' }),
    num('cab.winTop', 'Rear window top z', 'mm', 20, 320, 0.5, { nullable: true, derived: (c) => c.cab.winTop }),
    custom(renderCabFile, { show: (r) => r.cab.source === 'file' }),
  ] },
  { id: 'deck', legend: 'Deck', rows: [
    custom(renderStyleStrip),
    custom(renderBedSize, { show: (r) => bedSizes(r).length > 0 }), // v0.47.0
    num('deck.len', 'Length', 'mm', 60, 450, 0.5, { nullable: true, derived: (c) => c.deck.len, tip: 'Derived from the cab gap and the rear overhang until you type a value.' }),
    num('deck.rearOH', 'Rear overhang', 'mm', -60, 150, 0.5, { tip: 'Deck rear behind the rear axle. Flatbed and Open deck start at 40 mm, the other bodies at 75.', show: (r) => r.deck.len == null }),
    num('deck.w', 'Width', 'mm', 100, 320, 0.5, { show: (r) => !(skirtOn(r) && r.skirt.wMode === 'tires'), after: () => el('button', { type: 'button', class: 'mini', onclick: () => { set('deck.w', Math.round(state.ctx.cab.w * 2) / 2); } }, 'Match cab') }),
    ro('Width', (c) => `${f1(c.deck.w)} mm (skirts cover the tires)`, { show: (r) => skirtOn(r) && r.skirt.wMode === 'tires' }),
    sel('deck.heightMode', 'Height mode', [['low', 'Low: on the frame'], ['clear', 'Clear the tires'], ['manual', 'Manual']], { show: (r) => r.clr.mode !== 'flat', tip: 'Low keeps the CG down and needs tubs or a notch over the rear tires. Clear lifts the deck above the full tire sweep.' }),
    ro('Height mode', (c) => (c.clr.flatHeight === 'clear' ? 'set by Flat deck: clear the tires' : 'set by Flat deck: low, notched'), { show: (r) => r.clr.mode === 'flat' }),
    num('deck.topZ', 'Deck top z', 'mm', 40, 260, 0.5, { nullable: true, derived: (c) => c.deck.topZ, show: (r) => r.deck.heightMode === 'manual' && !(r.clr.mode === 'flat' && r.clr.flatHeight === 'clear') }),
    ro('Deck top z', (c) => `${f1(c.deck.topZ)} mm`, { show: (r) => r.deck.heightMode !== 'manual' || (r.clr.mode === 'flat' && r.clr.flatHeight === 'clear') }),
    num('deck.plateT', 'Plate thickness', 'mm', 1.2, 8, 0.1),
    sel('deck.surface', 'Surface', [['diamond', 'Diamond plate'], ['planks', 'Wood planks'], ['smooth', 'Smooth']]),
    num('deck.diaPitch', 'Diamond pitch', 'mm', 2, 6, 0.1, { show: (r) => r.deck.surface === 'diamond' }),
    num('deck.diaH', 'Diamond height', 'mm', 0.2, 0.8, 0.05, { show: (r) => r.deck.surface === 'diamond', tip: '0.4 mm = two 0.2 mm layers.' }),
    num('deck.plankW', 'Plank width', 'mm', 4, 20, 0.5, { show: (r) => r.deck.surface === 'planks' }),
    num('deck.grooveW', 'Groove width', 'mm', 0.3, 2, 0.1, { show: (r) => r.deck.surface === 'planks' }),
    num('deck.grooveD', 'Groove depth', 'mm', 0.2, 1.5, 0.1, { show: (r) => r.deck.surface === 'planks' }),
    num('deck.cornerR', 'Corner radius', 'mm', 0, 15, 0.5),
    num('deck.detailScale', 'Deck detail scale', '×', 0.5, 2, 0.05, { slider: true, tip: 'Scales pockets, rub rail, bumper and hitch details. Independent of the rack.' }),
    hdr('Service body', { show: (r) => sty(r) === 'service' }),
    ro('Floor width', (c) => (c.svc ? `${f1(2 * c.deck.fHalf)} mm between the compartments` : '—'), { show: (r) => sty(r) === 'service' }),
    num('svc.topZ', 'Compartment top z', 'mm', 60, 260, 0.5, { nullable: true, derived: (c) => c.svc && c.svc.autoTop, show: (r) => sty(r) === 'service', tip: 'Auto lines up with the cab beltline, or the tub top if the tire needs more. You can only raise it.' }),
    num('svc.depth', 'Compartment depth', 'mm', 10, 80, 0.5, { nullable: true, derived: (c) => c.svc && c.svc.depth, show: (r) => sty(r) === 'service', tip: 'Auto is set by the tire (about 14.5 in scale). Deeper moves the inner wall inboard; it must stay clear of the rail saddles.' }),
    num('svc.frontBottomZ', 'Front compartment bottom', 'mm', 2, 200, 0.5, { nullable: true, derived: (c) => c.svc && c.svc.frontBottom, show: (r) => sty(r) === 'service', tip: 'Auto drops the tall front compartment 36 in (scale) below the top, but no lower than the cab bottom.' }),
    num('svc.rearBottomZ', 'Rear compartment bottom', 'mm', 2, 200, 0.5, { nullable: true, derived: (c) => c.svc && c.svc.rearBottom, show: (r) => sty(r) === 'service', tip: 'Rear compartments are built only when the rear overhang leaves room behind the wheel arch.' }),
    bool('svc.tailgate', 'Tailgate (filament-pin hinges)', { show: (r) => sty(r) === 'service' }),
    // v0.20.0 (Service_Body_Enclosed_Tailgate_Ladder_Spec.md §3.4): the tailgate's height and thickness
    num('svc.gateH', 'Tailgate height', 'mm', 4, 280, 0.5, { nullable: true, derived: (c) => c.svc && c.svc.gate.autoTop, show: gateOn, after: gateTools, tip: 'The tailgate\'s top, measured up from the floor. Auto is 11 in scale (× the deck\'s detail scale), stopping just under the compartment tops; typed, it can go up to 20 mm above them.' }),
    ro('Tailgate', gateInfo, { show: gateOn }),
    num('svc.gateT', 'Tailgate thickness', 'mm', 1.2, 5, 0.1, { nullable: true, derived: (c) => c.svc && c.svc.gate.autoT, show: gateOn, tip: 'Auto is 1.6 mm × the deck\'s detail scale. It stays thinner than the hinge knuckles; thicken a tall gate so it doesn\'t flex.' }),
    hdr('Skirts', { show: (r) => !['service', 'dump', 'stake', 'camper'].includes(sty(r)) }),
    bool('skirt.on', 'Skirts', { show: (r) => !['service', 'dump', 'stake', 'camper'].includes(sty(r)), tip: 'Side skirts with radius wheel arches and a deep rear skirt. They print as separate parts and glue behind the deck perimeter.' }),
    sel('skirt.wMode', 'Body width', [['cab', 'Cab width'], ['tires', 'Cover the tires (wider)']], { show: skirtOn, tip: 'Cab width leaves the tires half outside. Covering the tires is the true hauler look; the deck is wider and rides a little higher.' }),
    num('skirt.depth', 'Side skirt depth', 'mm', 4, 150, 0.5, { nullable: true, derived: (c) => c.skirt && c.skirt.depth, show: skirtOn, tip: 'Auto is 20 in scale (skirted hauler) or 6 in (open deck), measured from the plate underside; never below the cab bottom.' }),
    num('skirt.rearDepth', 'Rear skirt depth', 'mm', 4, 150, 0.5, { nullable: true, derived: (c) => c.skirt && c.skirt.rearDepth, show: skirtOn, tip: 'Auto is 14 in scale. Carries the tail lights, markers and plate.' }),
    sel('skirt.boxes', 'Skirt toolboxes', [['auto', 'Where they fit'], ['off', 'Off']], { show: skirtOn, tip: 'A toolbox in the skirt ahead of the wheel; one behind it too when the overhang leaves room.' }),
    num('skirt.boxDepth', 'Toolbox depth', 'mm', 8, 80, 0.5, { nullable: true, derived: (c) => c.skirt && c.skirt.boxD, show: (r) => skirtOn(r) && r.skirt.boxes !== 'off' }),
    bool('skirt.steps', 'Side steps', { show: skirtOn }),
    sel('skirt.print', 'Skirts print', [['separate', 'Separate parts'], ['integral', 'With the deck (prints top-down)']], { show: skirtOn, tip: 'Integral needs a planks or smooth deck (diamond plate can\'t print face-down).' }),
    sel('skirt.rearCorners', 'Rear corners', [['wrap', 'Wrap around the corners'], ['lap', 'Separate, lap-jointed'], ['separate', 'Separate (v0.3)']], { show: (r) => skirtOn(r) && r.skirt.print !== 'integral', tip: 'The short side pieces behind the wheels join the rear skirt so the corners can\'t snap off. Lap-jointed keeps them separate with an overlapping glued joint.' }),
    num('skirt.wrapMax', 'Longest wrapped return', 'mm', 20, 300, 1, { show: (r) => skirtOn(r) && r.skirt.rearCorners === 'wrap' && r.skirt.print !== 'integral', tip: 'Side pieces longer than this behind the wheel stay separate with a lap joint.' }),
    hdr('Stake body', { show: (r) => sty(r) === 'stake' }),
    num('stakeBody.h', 'Side height', 'mm', 15, 200, 0.5, { nullable: true, derived: (c) => clamp(c.cab.roofZ - 10 - c.deck.topZ, 20, 200), show: (r) => sty(r) === 'stake', tip: 'Auto runs to 10 mm under the cab roof: about 42 in scale on the low deck.' }),
    num('stakeBody.slats', 'Slats per side', '', 2, 8, 1, { show: (r) => sty(r) === 'stake' }),
    sel('stakeBody.sides', 'Sides', [['one', 'One piece'], ['sections', 'Sections']], { show: (r) => sty(r) === 'stake' }), // v0.37.0
    sel('stakeBody.front', 'Front', [['panel', 'Panel'], ['none', 'Open']], { show: (r) => sty(r) === 'stake' && !r.rack.on }), // v0.44.0
    sel('stakeBody.rear', 'Rear', [['gates', 'Swing gates'], ['none', 'Open']], { show: (r) => sty(r) === 'stake' }),
    sel('stakeBody.hinge', 'Gate hinges', HINGES, { show: stakeGates, tip: HINGE_TIP }), // v0.61.0
    num('stakeBody.gateT', 'Gate thickness', 'mm', 2, 8, 0.1, { nullable: true, derived: (c) => clamp(4 * c.deck.ds, 3, 6), show: stakeGates }), // v0.48.0
    num('stakeBody.gateW', 'Gate upright width', 'mm', 3, 15, 0.5, { nullable: true, derived: (c) => clamp(5 * c.deck.ds, 4, 10), show: stakeGates }),
    hdr('Dump body', { show: (r) => sty(r) === 'dump' }),
    num('dump.sideH', 'Side height', 'mm', 15, 220, 0.5, { nullable: true, derived: (c) => clamp(c.cab.roofZ - 10 - c.deck.topZ, 20, 200), show: (r) => sty(r) === 'dump' }),
    sel('dump.upper', 'Upper band', [['mesh', 'Expanded metal'], ['solid', 'Solid']], { show: (r) => sty(r) === 'dump' }),
    bool('dump.ribs', 'Side ribs', { show: (r) => sty(r) === 'dump' }),
    num('dump.bulkheadH', 'Bulkhead height', 'mm', 15, 280, 0.5, { nullable: true, derived: (c) => clamp(c.cab.roofZ + 5 - c.deck.topZ, 20, 260), show: (r) => sty(r) === 'dump' }),
    bool('dump.shield', 'Cab shield', { show: (r) => sty(r) === 'dump' }),
    num('dump.shieldLen', 'Shield reach', 'mm', 5, 120, 0.5, { nullable: true, derived: (c) => 12 * 25.4 / c.scaleDen * c.deck.ds, show: (r) => sty(r) === 'dump' && r.dump.shield }),
    sel('dump.rearDoor', 'Rear', [['barn', 'Barn doors'], ['none', 'Open']], { show: (r) => sty(r) === 'dump' }),
    sel('dump.hinge', 'Door hinges', HINGES, { show: (r) => sty(r) === 'dump' && r.dump.rearDoor !== 'none', tip: HINGE_TIP }), // v0.61.0
    num('dump.doorT', 'Door thickness', 'mm', 2, 8, 0.1, { nullable: true, derived: (c) => clamp(4 * c.deck.ds, 3, 6), show: (r) => sty(r) === 'dump' && r.dump.rearDoor !== 'none' }), // v0.49.0
    hdr('Camper', { show: (r) => sty(r) === 'camper' }), // v0.73.0
    bool('camper.over', 'Bunk over the cab', { show: (r) => sty(r) === 'camper' }),
    num('camper.roofGap', 'Gap over the cab roof', 'mm', 2, 30, 0.5, { show: (r) => sty(r) === 'camper', tip: 'The camper\'s height is the cab roof, plus this gap, plus the bunk height. Measure from the ground to the top of your body\'s roof first and check it under Cab.' }),
    num('camper.bunkL', 'Bunk reach', 'mm', 40, 220, 0.5, { nullable: true, derived: (c) => clamp(Math.min(c.inch(50), 0.8 * c.cab.len), 40, 220), show: (r) => sty(r) === 'camper' && r.camper.over }),
    num('camper.bunkH', 'Bunk height', 'mm', 35, 120, 0.5, { nullable: true, derived: (c) => clamp(c.inch(24), 35, 120), show: (r) => sty(r) === 'camper' }),
    sel('camper.slats', 'Side windows', [['louvered', 'Louvered'], ['open', 'Open']], { show: (r) => sty(r) === 'camper' }),
    num('camper.wall', 'Wall', 'mm', 0.8, 3, 0.1, { show: (r) => sty(r) === 'camper' }),
    num('camper.rib', 'Siding depth', 'mm', 0, 2, 0.1, { show: (r) => sty(r) === 'camper' }),
    num('camper.pitch', 'Siding repeat', 'mm', 4, 20, 0.1, { nullable: true, derived: (c) => clamp(c.inch(3) * c.deck.ds, 4, 20), show: (r) => sty(r) === 'camper' && r.camper.rib > 0 }),
    bool('camper.floorOpen', 'Opening in the bunk floor', { show: (r) => sty(r) === 'camper' && r.camper.over }),
  ] },
  { id: 'clearance', legend: 'Tire clearance', rows: [
    sel('clr.mode', 'Mode', [['tubs', 'Wheel tubs'], ['flat', 'Flat deck (no boxes)'], ['notch', 'Notch only'], ['fenders', 'Round fenders'], ['none', 'None']], { tip: 'Flat deck drops the tubs and boxes for one continuous deck with a raised side rail; it either notches the edges over the tires (low) or rides over them (high).' }),
    sel('clr.overWheelL', 'Over-wheel box', [['auto', 'Follow the mode'], ['box', 'On'], ['none', 'Off']], { show: (r) => r.clr.mode !== 'none' && sty(r) !== 'service', tip: 'Turn the box over the rear wheel on or off on its own. Off keeps the deck low and clears the tire with a framed cut-out (or a fender). You can also click the box in the 3D view.' }),
    bool('clr.overWheelLink', 'Right same as left', { show: (r) => r.clr.mode !== 'none' && sty(r) !== 'service' }),
    sel('clr.overWheelR', 'Right over-wheel box', [['auto', 'Follow the mode'], ['box', 'On'], ['none', 'Off']], { show: (r) => r.clr.mode !== 'none' && sty(r) !== 'service' && !r.clr.overWheelLink }),
    sel('clr.offClear', 'Without a box, clear the tire with', [['notch', 'Framed cut-out'], ['fender', 'Fender']], { show: (r) => r.clr.mode !== 'none' && owNone(r) }),
    sel('clr.archStyle', 'Wheel arch', [['radius', 'Radius'], ['square', 'Square'], ['flared', 'Radius + flared lip']], { show: (r) => skirtOn(r) || sty(r) === 'service', tip: 'Shape of the wheel openings in skirts and service-body sides.' }),
    sel('clr.flatHeight', 'Flat deck height', [['notch', 'Low, notched edges'], ['clear', 'Clear the tires (high)']], { show: (r) => r.clr.mode === 'flat', tip: 'Low keeps the deck on the frame with framed wheel cut-outs. Clear lifts the whole deck above the tire sweep: perfectly flat, but much higher.' }),
    num('clr.gap', 'Clearance', 'mm', 0, 15, 0.5, { slider: true }),
    num('clr.tubWall', 'Tub wall', 'mm', 0.8, 4, 0.1, { show: (r) => r.clr.mode === 'tubs' || r.clr.mode === 'fenders' }),
    sel('clr.tubShape', 'Tub shape', [['box', 'Box'], ['round', 'Round top']], { show: (r) => r.clr.mode === 'tubs' }),
    bool('clr.tubAsBox', 'Compartments beside tubs', { show: (r) => r.clr.mode === 'tubs' && r.clr.tubShape === 'box', tip: 'Adds toolbox compartments fore and aft of each tub for a service-body look.' }),
    sel('clr.boxFwd', 'Forward box', [['length', 'Set length'], ['toRack', 'Run to the headache rack'], ['none', 'None']], { show: (r) => r.clr.mode === 'tubs' && r.clr.tubAsBox && r.clr.tubShape === 'box', tip: 'Run to the rack closes the gap between the tub and the rack. The rack bolt tabs move inboard of the boxes.' }),
    num('clr.boxLenFwd', 'Forward length', 'mm', 8, 200, 1, { show: (r) => ((r) => r.clr.mode === 'tubs' && r.clr.tubAsBox && r.clr.tubShape === 'box')(r) && r.clr.boxFwd === 'length' }),
    sel('clr.boxAft', 'Aft box', [['length', 'Set length'], ['toRear', 'Run to the deck end'], ['none', 'None']], { show: (r) => r.clr.mode === 'tubs' && r.clr.tubAsBox && r.clr.tubShape === 'box' }),
    num('clr.boxLenAft', 'Aft length', 'mm', 8, 200, 1, { show: (r) => ((r) => r.clr.mode === 'tubs' && r.clr.tubAsBox && r.clr.tubShape === 'box')(r) && r.clr.boxAft === 'length' }),
    num('clr.boxH', 'Box height above deck', 'mm', 10, 150, 0.5, { nullable: true, derived: (c) => tubHeight(c), show: (r) => r.clr.mode === 'tubs' && r.clr.tubAsBox && r.clr.tubShape === 'box', tip: 'Auto is the tub top. You can only raise it (a taller service body); the tub rises with it.' }),
    num('clr.boxDoors', 'Doors per box', '', 1, 12, 1, { nullable: true, derived: () => null, show: (r) => r.clr.mode === 'tubs' && r.clr.tubAsBox && r.clr.tubShape === 'box', tip: 'Auto is one door per ~40 mm of box length.' }),
    num('clr.articLimit', 'Articulation allowance', '°', 0, 45, 1, { nullable: true, derived: (c) => c.tire.articUse, tip: 'Design for less articulation than the vehicle has (limit straps) to shrink the tubs.' }),
    custom(renderTubChart, { show: (r) => r.clr.mode !== 'none' && r.clr.mode !== 'flat' }),
    custom(renderFlatChart, { show: (r) => r.clr.mode === 'flat' }),
    // v0.6.3 rear shock clearance
    hdr('Rear shocks'),
    bool('shk.on', 'Shock clearance', { tip: 'Rear shock towers or a shock hoop that stand above the deck underside need an opening in the deck (the deck drops on from above). Turn this on to cut the deck around them: sized from the shock, droop to bump, or a length and width you type.' }),
    custom(renderShockNote),
    sel('shk.kind', 'Shock mount', [['tower', 'Towers on the rails'], ['hoop', 'Hoop over the frame']], { show: shkOn, tip: 'Towers: a plate on each rail\'s outside face. Hoop: the two towers joined by a bar over the frame, so the deck needs one opening across the frame to drop over it.' }),
    sel('shk.size', 'Cut-out size', [['auto', 'From the shock'], ['manual', 'Length × width']], { show: shkOn, onSet: seedShockManual, tip: 'From the shock: the app sizes the holes from the shock eye positions, droop to bump. Length × width: you type the hole size and position, and the shock numbers aren\'t used.' }),
    num('shk.cutL', 'Cut-out length', 'mm', 5, 200, 0.5, { nullable: true, derived: (c) => c.shk && c.shk.cutL, show: shkMan, tip: 'The hole\'s length along the truck.' }),
    num('shk.cutW', 'Cut-out width', 'mm', 5, 160, 0.5, { nullable: true, derived: (c) => c.shk && c.shk.cutW, show: shkMan, tip: 'Across the truck. With one opening across the frame this is the full width, centred on the centreline.' }),
    num('shk.cutX', 'Centre ahead of rear axle', 'mm', -150, 400, 0.5, { nullable: true, derived: (c) => c.shk && c.shk.cutX, show: shkMan, tip: 'Measure from the rear axle centre to the middle of the hole you want, along the truck.' }),
    num('shk.cutY', 'Centre from centreline', 'mm', 0, 150, 0.5, { nullable: true, derived: (c) => c.shk && c.shk.cutY, show: (r) => shkMan(r) && !(r.shk.span === 'across' || (r.shk.span === 'auto' && r.shk.kind === 'hoop')), tip: 'Truck centreline to the middle of each hole. Both sides get the same hole, mirrored.' }),
    sel('shk.hole', 'Top bolt hole', () => [['', 'Typed'], ...(shkHoles(state.recipe) || []).map((h, i) => [String(i + 1), `Hole ${i + 1} (${f1(h[1])} above the rail)`])], { show: (r) => shkAuto(r) && !!shkHoles(r), onSet: setShockHole, tip: 'The holes along the rear shock tower, counted from the back (two rows on the forward skid rails: the upper one first). Placed from the front bed tab hole, so typing where that hole is places the tabs and the shocks.' }), // v0.41.0
    num('shk.x', 'Top eye ahead of rear axle', 'mm', -150, 400, 0.5, { show: shkTyped, tip: 'Along the rail, rear axle centre to the shock top bolt.' }),
    num('shk.y', 'Top eye from centreline', 'mm', 0, 150, 0.5, { show: shkAuto, tip: 'Truck centreline to the middle of the shock top eye.' }),
    num('shk.z', 'Top eye above rail top', 'mm', -60, 250, 0.5, { show: shkTyped, tip: 'Rail top edge to the shock top bolt, at ride height. Negative when the shock top is below the rail top.' }),
    num('shk.od', 'Shock / spring Ø', 'mm', 4, 40, 0.5, { show: shkAuto, tip: 'The widest part: spring OD on a coilover (about 15–19 mm on 1/10 crawler shocks), body Ø otherwise.' }),
    num('shk.loDx', 'Lower eye ahead of rear axle', 'mm', -150, 150, 0.5, { show: shkAuto, tip: 'Rear axle centre to the lower shock bolt, along the truck (+ = forward).' }),
    num('shk.loY', 'Lower eye from centreline', 'mm', 0, 150, 0.5, { show: shkAuto }),
    num('shk.loDz', 'Lower eye above rear axle', 'mm', -80, 80, 0.5, { show: shkAuto, tip: 'At ride height. The shock is checked from droop to bump (the bump allowance either way).' }),
    sel('shk.shockSize', 'Shock size', () => [['', 'Not set'], ...PRESETS.shockSizes.map(([x, n]) => [String(x), `${x} mm (${n} to ${x})`])], { show: shkAuto, tip: 'Optional. The size a shock is sold by (its extended length, eye to eye). The app checks it against the eye to eye it works out from droop to bump. A check only: nothing on the deck changes. 90 and 100 are from common listings, the others are estimates. Measure yours.' }), // v0.34.0
    num('shk.towerLen', 'Tower length along the rail', 'mm', 0, 80, 0.5, { show: shkAuto, tip: '0 = no tower (the shock bolts straight to the rail).' }),
    num('shk.towerAbove', 'Tower above the top eye', 'mm', 0, 80, 0.5, { show: shkTyped }),
    num('shk.gap', 'Gap around the shock', 'mm', 0, 15, 0.5, { show: shkAuto }),
    sel('shk.span', 'Openings', [['none', 'None (solid deck)'], ['auto', 'Auto'], ['side', 'One per shock'], ['across', 'One across the frame']], { show: shkOn, tip: 'Where the deck opens over the shocks. None keeps the deck solid over them. The shocks are still checked from droop to bump: if the shock keep-out hits the deck it turns red in the 3D view and you\'ll see a warning. The deck is never raised and nothing is added under it. Auto: one per shock on towers (one across when the deck left between them would be too thin), one across for a hoop.' }),
    custom(renderShockSolidNote, { show: (r) => shkAuto(r) && r.shk.span === 'none' }),
    sel('shk.cover', 'Over the shock', () => [['open', 'Open cut-out'], ['hood', shkMan(state.recipe) ? 'Hood' : 'Hood (or pocket)']], { show: shkCutOn, tip: 'Hood: a raised cover over the shock top, so cargo cannot drop through. When the shock top stays under the deck top it becomes a pocket under the deck skin instead.' }),
    num('shk.hoodH', 'Hood height', 'mm', 3, 60, 0.5, { show: (r) => shkMan(r) && shkCutOn(r) && r.shk.cover === 'hood', tip: 'The hood top above the deck top.' }),
    bool('shk.frame', 'Frame the shock cut-outs', { show: (r) => shkCutOn(r) && r.shk.cover === 'open', tip: 'C-channel walls around each opening, like the wheel cut-outs.' }),
  ] },
  { id: 'mounts', legend: 'Frame & mounts', rows: [
    sel('mnt.style', 'Mount style', [['inboard', 'Between-rail tabs'], ['saddle', 'Rail saddles'], ['saddle+magnets', 'Saddles + magnets'], ['posts', 'Body posts'], ['magnets', 'Magnets']], { onSet: applyMountStyle, tip: 'Between-rail tabs hang from the deck between the rails and take M3 screws from outside through the rails; the deck sits right on the rail tops. Rail saddles hold the deck 11 mm higher, with room for deeper skirts and mud flaps.' }),
    list('mnt.x', 'Mount stations (from rear axle)', { show: (r) => !seatedR(r), tip: 'mm forward of the rear axle, comma separated. One saddle per station.' }),
    num('tab.at', 'Pattern position', 'mm', -100, 700, 0.1, { nullable: true, derived: (c) => c.tab && c.tab.atAuto, show: seatedR, tip: 'mm forward of the rear axle: the front tab hole. Auto places it from the deck front like the reference bed; caliper your frame and type the real value. Snaps to the nearest rail hole when you list them.' }),
    num('tab.pitch', 'Hole pitch', 'mm', 4, 200, 0.1, { show: seatedR, tip: 'Between-rail tabs: 45 mm apart.' }),
    num('tab.count', 'Holes per side', '', 1, 4, 1, { show: seatedR }),
    num('tab.drop', 'Screw below rail top', 'mm', 1.5, 30, 0.1, { show: seatedR }),
    num('tab.pilot', 'Pilot hole Ø', 'mm', 1.6, 5, 0.05, { show: seatedR, tip: 'M3 self-tapping into plastic: 2.5–2.75 mm. No hole compensation (the thread has to bite).' }),
    num('tab.depth', 'Pilot depth', 'mm', 3, 40, 0.5, { show: seatedR }),
    ro('Frame screws', (c) => (c.tab ? `M3×${c.tab.screw.L ?? '?'}: ${f1(c.r.rail.t)} rail + ${f1(c.tab.screw.eng)} thread` : '—'), { show: seatedR }),
    num('tab.blockLen', 'Tab length', 'mm', 4, 40, 0.5, { show: inbR }),
    num('tab.reach', 'Tab reach from the rail', 'mm', 6, 60, 0.5, { show: inbR }),
    num('tab.hang', 'Tab hang below rail top', 'mm', 4, 40, 0.1, { show: inbR, tip: 'On a low deck the sills, cross-members and perimeter grow to this depth so the underside stays flat.' }),
    num('tab.bridgeDrop', 'Centre bridge depth', 'mm', 0, 30, 0.1, { show: inbR, tip: 'The middle between the tabs rises to this depth below the rail top (45° chamfers): driveshaft room.' }),
    bool('tab.through', 'Rails run past the bed', { show: seatedR, tip: 'The step bumper and the plate bracket hang at the height of the rails. On: gaps in the bumper let the rails run on through it, and the plate hangs between them. Off: a whole bumper, for rails that end under the bed.' }), // v0.56.0
    bool('tab.locators', 'Outboard locators', { show: inbR, tip: 'Fingers outside the rails at the front of the deck (no screw). They centre the deck on the frame.' }),
    num('tab.locAhead', 'Locators ahead of hole 1', 'mm', -200, 200, 0.5, { show: (r) => inbR(r) && r.tab.locators }),
    num('tab.locLen', 'Locator length', 'mm', 4, 60, 0.5, { show: (r) => inbR(r) && r.tab.locators }),
    num('tab.locT', 'Locator thickness', 'mm', 1.2, 20, 0.1, { show: (r) => inbR(r) && r.tab.locators }),
    custom(renderReliefs, { show: seatedR }),
    num('mnt.wall', 'Saddle wall', 'mm', 1.2, 6, 0.1, { show: (r) => r.mnt.style.includes('saddle') }),
    num('mnt.len', 'Saddle length', 'mm', 6, 40, 0.5, { show: (r) => r.mnt.style.includes('saddle') }),
    num('mnt.cheek', 'Cheek drop', 'mm', 6, 40, 0.5, { show: (r) => r.mnt.style.includes('saddle'), tip: 'How far the saddle cheeks reach down the rails from the frame top.' }),
    sel('mnt.bolt', 'Bolt', [[2, 'M2'], [2.5, 'M2.5'], [3, 'M3']], { show: (r) => r.mnt.style.includes('saddle') }),
    num('mnt.fit', 'Side fit clearance', 'mm', 0, 1, 0.05, { nullable: true, derived: () => 0.25, show: (r) => r.mnt.style.includes('saddle') }),
    num('mnt.postD', 'Body-post hole Ø', 'mm', 3, 12, 0.1, { show: (r) => r.mnt.style === 'posts' }),
    num('mnt.magD', 'Magnet Ø', 'mm', 4, 20, 0.5, { show: (r) => r.mnt.style.includes('magnets') }),
    num('mnt.magT', 'Magnet thickness', 'mm', 1, 6, 0.5, { show: (r) => r.mnt.style.includes('magnets') }),
    // v0.6.2 extra rail-hole positions on the brackets
    sel('mnt.adj.mode', 'Extra rail-hole positions', [['off', 'Off'], ['inline', 'In line (fore / aft)'], ['grid', 'Grid (fore / aft + lift)']], { show: adjR, tip: 'Extra holes in the saddles or frame tabs, so the printed bed can bolt up a step forward or back (and, with a grid, a step higher) on the same rail holes. Handy when the bed needs a small move to sit right beside the cab. The brackets grow to hold the holes, and the wheel cut-outs cover every position.' }),
    num('mnt.adj.fwd', 'Steps the bed can move forward', '', 0, 4, 1, { show: adjOn, tip: 'Toward the cab. More than the cab gap allows is flagged.' }),
    num('mnt.adj.aft', 'Steps the bed can move back', '', 0, 4, 1, { show: adjOn }),
    num('mnt.adj.pitchX', 'Step along the rail', 'mm', 1, 30, 0.5, { show: adjOn, tip: 'Never less than the hole plus 3 lines of plastic (about 4.6 mm for M3 bolts, 3.8 mm for the tab pilots); a smaller value is raised.' }),
    num('mnt.adj.rows', 'Lift rows (incl. nominal)', '', 2, 4, 1, { show: adjGrid }),
    num('mnt.adj.pitchZ', 'Lift step', 'mm', 1, 30, 0.5, { show: adjGrid, tip: 'Row k sits the bed k steps higher: the bracket hole k steps lower lines up with the rail hole.' }),
    bool('mnt.adj.shims', 'Print lift shims', { show: adjGrid, tip: 'One strip per rail under each saddle roof (or tab), one set per lift row, so a lifted bed still rests on the rails.' }),
    hdr('Under-frame'),
    num('frm.sillW', 'Sill width', 'mm', 3, 14, 0.5),
    num('frm.sillH', 'Sill depth', 'mm', 3, 20, 0.5),
    num('frm.xmemPitch', 'Cross-member pitch (max)', 'mm', 15, 100, 1),
    num('frm.xmemW', 'Cross-member width', 'mm', 2, 12, 0.5),
    num('frm.xmemH', 'Cross-member depth', 'mm', 2, 20, 0.5),
    num('frm.perimH', 'Perimeter / skirt depth', 'mm', 2, 20, 0.5),
    num('frm.perimT', 'Perimeter wall', 'mm', 0.8, 5, 0.1),
    // v0.6.6 under-deck clear zone
    // v0.58.0: in Basic too. Switched on from its starting values it clears everything at the front, front wall included
    bool('frm.clear.on', 'Clear under the deck front', { onSet: onClear, tip: 'Leaves out the lower frame and the rail supports at the front of the deck, where trucks often carry parts bolted to the frame rails (body mounts, brackets, tower tops). The screw tabs or saddles and the deck plate stay, and side skirts end where the cleared area starts. In Advanced you can clear only the outside, or click any under-frame member in the 3D view to remove just that one.' }),
    num('frm.clear.len', 'Zone length from the deck front', 'mm', 2, 400, 0.5, { nullable: true, derived: (c) => c.frmClear && c.frmClear.zone && c.frmClear.zone.len, show: (r) => r.frm.clear.on, tip: 'Auto runs back to the middle of the first cross-member, so the frame left behind ends inside it.' }),
    sel('frm.clear.band', 'Zone width', [['outboard', 'Outside the rails (and the sill ends)'], ['rails', 'Over the rails and outboard'], ['full', 'Full width']], { show: (r) => r.frm.clear.on, tip: 'The sill front ends always go with the zone. Outside the rails: for parts bolted to the outside of the frame. Over the rails: also clears the front wall and cross-member ends over and beside the rails. Full width also takes the members between the rails (the tab blocks or saddles always stay).' }),
    sel('frm.clear.side', 'Sides', [['both', 'Both'], ['L', 'Left only'], ['R', 'Right only']], { show: (r) => r.frm.clear.on }),
    bool('frm.clear.frontWall', 'Also clear the front wall between the rails', { show: (r) => r.frm.clear.on, tip: "Takes the deck's front wall out between the rails as well, so nothing hangs below the plate across the deck front. The front edge then rests on the first cross-member and the frame tab or saddle behind it." }),
    custom(renderFrameOff, { show: (r) => (r.frm.off || []).length > 0 }),
    hdr('Edge frame'),
    sel('frm.edge.lip', 'Raised side rail', [['auto', 'Auto (on for flat deck, not stake body)'], ['on', 'On'], ['off', 'Off']], { tip: 'A rail standing up from the deck around the sides and rear, like a real flatbed side rail. Stiffens the deck edge.' }),
    num('frm.edge.lipH', 'Rail height', 'mm', 0.5, 30, 0.5, { show: (r) => lipOn(r) }),
    num('frm.edge.lipW', 'Rail width', 'mm', 0.8, 12, 0.1, { show: (r) => lipOn(r), tip: 'At least 3 extrusion lines (1.2 mm at 0.4).' }),
    sel('frm.edge.lipFront', 'Close the front', [['auto', 'Auto (when there is no rack)'], ['on', 'On'], ['off', 'Off']], { show: (r) => lipOn(r) }),
    bool('frm.edge.skirtTaper', 'Tapered rear skirt corners'),
    bool('frm.edge.notchFrame', 'Frame the wheel cut-outs', { show: (r) => r.clr.mode === 'flat' || (r.clr.mode === 'notch' && lipOn(r)), tip: 'C-channel walls around each cut-out restore the stiffness the notch removes.' }),
    hdr('Rock sliders'),
    bool('slider.on', 'Slider envelope', { tip: 'The space your rock sliders take up beside the frame, below the body rocker line. Parts may not hang into it, auto underbody boxes move clear of it, and it counts for breakover. A slider/skid link fills this in.' }),
    num('slider.at', 'Slider centre', 'mm', -100, 700, 0.5, { nullable: true, derived: (c) => c.slider && c.slider.at, show: (r) => r.slider.on, tip: 'mm forward of the rear axle. The slider designer doesn\'t place its sliders fore and aft, so auto centres them between the axles.' }),
    num('slider.len', 'Slider length', 'mm', 10, 600, 0.5, { show: (r) => r.slider.on }),
    num('slider.w', 'Slider width', 'mm', 2, 120, 0.5, { show: (r) => r.slider.on }),
    sel('slider.ref', 'Measured from', [['chassis', 'Rail outside face'], ['body', 'Body edge (inward)']], { show: (r) => r.slider.on }),
    num('slider.chassisW', 'Frame outside width', 'mm', 30, 200, 0.5, { show: (r) => r.slider.on && r.slider.ref !== 'body' }),
    num('slider.bodyW', 'Body width', 'mm', 50, 300, 0.5, { show: (r) => r.slider.on && r.slider.ref === 'body' }),
    num('slider.gap', 'Gap under the body', 'mm', 0, 60, 0.5, { show: (r) => r.slider.on }),
    num('slider.thk', 'Slider thickness', 'mm', 1, 60, 0.5, { show: (r) => r.slider.on }),
    hdr('Keep-outs'),
    sel('ko.mode', 'Keep-outs', [['cut', 'Cut through the deck'], ['flag', 'Flag only']]),
    num('ko.gap', 'Keep-out margin', 'mm', 0, 10, 0.5),
    custom(renderKeepouts),
  ] },
  { id: 'rack', legend: 'Headache rack', rows: [
    bool('rack.on', 'Headache rack'),
    sel('rack.print', 'Print as', [['separate', 'Separate part'], ['integral', 'Part of the deck']], { show: (r) => r.rack.on }),
    sel('rack.attach', 'Attachment', [['bolts', 'M3 bolt tabs'], ['hidden', 'Hidden bolts (from under the deck)'], ['both', 'Tabs + hidden bolts'], ['pegs', 'Pegs + sockets']], { show: (r) => r.rack.on && r.rack.print === 'separate', tip: 'Hidden bolts come up through the deck plate into each post, so nothing shows from above or the side and the tabs go away.' }),
    sel('rack.hiddenFix', 'Hidden bolts thread into', [['selfTap', 'The post (self-tapping)'], ['insert', 'Heat-set inserts']], { show: hiddenOn, tip: 'Self-tapping needs no hardware and keeps the post as it is. Inserts are stronger for ASA/PC; only then does the bottom of each post grow to fit them.' }),
    sel('rack.hiddenHead', 'Screw head', [['button', 'Button head'], ['socket', 'Socket head']], { show: hiddenOn }),
    bool('rack.hiddenPad', 'Pad under the deck plate', { show: hiddenOn, tip: 'A ring under the plate so the screw head bears on 4.2 mm instead of 3.' }),
    bool('rack.hiddenDowel', 'Centre locating peg', { show: hiddenOn, tip: 'A peg under the middle of the rack drops into a socket, so the rack sits in place before the screws go in.' }),
    num('rack.pegD', 'Peg Ø', 'mm', 2, 10, 0.1, { show: (r) => r.rack.on && r.rack.print === 'separate' && r.rack.attach === 'pegs' }),
    num('rack.pegL', 'Peg length', 'mm', 2, 12, 0.5, { show: (r) => r.rack.on && r.rack.print === 'separate' && r.rack.attach === 'pegs' }),
    num('rack.w', 'Width', 'mm', 40, 400, 0.5, { nullable: true, derived: (c) => c.deck.w, show: (r) => r.rack.on, tip: 'Locked to the deck width until you type a value.' }),
    num('rack.h', 'Height above deck', 'mm', 20, 250, 0.5, { nullable: true, derived: (c) => clamp(c.cab.roofZ - c.deck.topZ - 5, 20, 200), show: (r) => r.rack.on, tip: 'Defaults to 5 mm below the cab roof.' }),
    num('rack.d', 'Depth', 'mm', 4, 40, 0.5, { show: (r) => r.rack.on }),
    num('rack.post', 'Post size', 'mm', 2, 20, 0.5, { show: (r) => r.rack.on }),
    sel('rack.style', 'Style', [['slats', 'Slats'], ['window', 'Window (follows cab)'], ['mesh', 'Mesh'], ['ladder', 'Ladder'], ['solid', 'Solid'], ['bands', 'Bands (mixed fills)']], { show: (r) => r.rack.on }),
    custom(renderBands, { show: (r) => r.rack.on && r.rack.style === 'bands' }),
    sel('rack.lights', 'Rack lights', [['none', 'None'], ['round2', '2 round (pods)'], ['oval2', '2 oval (pods)'], ['marker', '3 marker dimples']], { show: (r) => r.rack.on }),
    num('rack.slats', 'Slat / rung count', '', 1, 20, 1, { show: (r) => r.rack.on && (r.rack.style === 'slats' || r.rack.style === 'ladder') }),
    num('rack.slatT', 'Slat thickness', 'mm', 1, 10, 0.1, { show: (r) => r.rack.on && (r.rack.style === 'slats' || r.rack.style === 'ladder' || (r.rack.style === 'bands' && (r.rack.bands || []).some((b) => b.fill === 'slats'))) }),
    num('rack.mesh', 'Mesh hole', 'mm', 1.5, 20, 0.5, { show: (r) => r.rack.on && (r.rack.style === 'mesh' || (r.rack.style === 'bands' && (r.rack.bands || []).some((b) => b.fill === 'mesh'))) }),
    sel('rack.corner', 'Top corners', [['square', 'Square'], ['angled', 'Angled'], ['rounded', 'Rounded']], { show: (r) => r.rack.on, tip: 'Shape the top corners to follow the cab roofline. Slats, window and mesh follow the shape.' }),
    num('rack.cornerAngle', 'Corner angle', '°', 15, 75, 1, { slider: true, show: (r) => r.rack.on && r.rack.corner === 'angled', tip: 'Angle of the cut from horizontal. 45° is a plain chamfer; steeper runs further down the post.' }),
    num('rack.cornerSize', 'Corner size', 'mm', 2, 60, 0.5, { slider: true, show: (r) => r.rack.on && r.rack.corner === 'angled', tip: 'How far the cut runs in along the top bar.' }),
    num('rack.cornerR', 'Corner radius', 'mm', 2, 80, 0.5, { slider: true, show: (r) => r.rack.on && r.rack.corner === 'rounded' }),
    num('rack.lean', 'Lean back', '°', 0, 20, 0.5, { show: (r) => r.rack.on }),
    sel('rack.topBar', 'Top light bar', [['none', 'None'], ['rect17', '17 mm bar'], ['rect22', '22 mm bar'], ['5mm4', '4 × 5 mm LEDs']], { show: (r) => r.rack.on }),
    num('rack.detailScale', 'Rack detail scale', '×', 0.5, 2, 0.05, { slider: true, show: (r) => r.rack.on, tip: 'Scales posts, slats, tabs and the light bar. Independent of the deck.' }),
  ] },
  { id: 'cage', legend: 'Bed cage', rows: [
    bool('cage.on', 'Bed cage', { tip: 'A round-tube cage bolted to the deck: seven original styles, or let the randomizer pick one. Each foot takes one M3 up through the deck.' }),
    custom(renderCageTools, { show: cOn }),
    sel('cage.style', 'Style', CAGE_STYLES.map((k) => [k, CAGE_LABELS[k]]), { show: cOn }),
    sel('cage.asRack', 'Headache rack', [['behind', 'Cage stands behind the rack'], ['replace', 'The hoop replaces the rack']], { show: cOn }),
    bool('cage.footSnap', 'Move feet to screwable spots', { show: cOn, tip: 'Each foot needs whole deck under it and a clear path for its screw from below. When a foot would land in a wheel cut-out, on the side rail, over a frame rail, saddle or frame tab, the cage changes its widths, length or position by the smallest amount that clears every foot. The checks list what moved.' }),
    num('cage.H', 'Height above deck (to tube centre)', 'mm', 15, 250, 0.5, { nullable: true, derived: (c) => (c.cage ? c.cage.p.H : c.cageEnv.H), show: cOn, tip: 'Measured to the centre of the hoop tube. The tube top (the "cage top" dimension) is half a tube higher.' }),
    num('cage.L', 'Foot to foot', 'mm', 30, 450, 0.5, { nullable: true, derived: (c) => (c.cage ? c.cage.p.L : c.cageEnv.L), show: cOn, tip: 'Front feet to rear feet. Auto fills the deck behind the rack and any crossbox.' }),
    num('cage.Wf', 'Front feet width', 'mm', 30, 400, 0.5, { nullable: true, derived: (c) => (c.cage ? c.cage.p.Wf : c.cageEnv.Wf), show: cOn }),
    num('cage.Wt', 'Hoop top width', 'mm', 20, 400, 0.5, { nullable: true, derived: (c) => c.cage && c.cage.p.Wt, show: cOn }),
    num('cage.Wr', 'Rear feet width', 'mm', 16, 400, 0.5, { nullable: true, derived: (c) => c.cage && c.cage.p.Wr, show: cUse('Wr'), tip: 'Auto steps the feet off the frame rails, so their screws can be driven from below.' }),
    num('cage.lean', 'Hoop lean', '°', -15, 20, 0.5, { show: cUse('lean'), tip: '+ leans the hoop top rearward.' }),
    sel('cage.hoopTop', 'Hoop top', [['flat', 'Flat'], ['arch', 'Arched'], ['notch', 'Notched (window view)']], { show: cUse('hoopTop') }),
    num('cage.notch', 'Arch / notch depth', 'mm', 2, 60, 0.5, { show: (r) => cUse('hoopTop')(r) && r.cage.hoopTop !== 'flat' }),
    sel('cage.hoopBrace', 'Hoop brace', [['X', 'X'], ['/', 'Single diagonal'], ['V', 'V to a centre foot'], ['none', 'None']], { show: cUse('hoopBrace') }),
    sel('cage.planX', 'Plan X (top diagonals)', [['true', 'Between the stays'], ['hoop', 'From the hoop top'], ['false', 'Off']], { show: cUse('planX'), parse: (v) => (v === 'true' ? true : v === 'false' ? false : v), tip: 'Between the stays: both ends land on the stays, so the X lies in their plane and joins them. From the hoop top: the front ends start on the hoop\'s top bar instead (the look before v0.6.6).' }),
    bool('cage.rearBar', 'Rear bar', { show: cUse('rearBar') }),
    num('cage.H2', 'Tower / rear hoop height', 'mm', 10, 290, 0.5, { nullable: true, derived: (c) => c.cage && c.cage.p.H2, show: cUse('H2') }),
    num('cage.towerSet', 'Tower set-in from the rear feet', 'mm', 0, 60, 0.5, { show: cUse('towerSet') }),
    num('cage.spareD', 'Spare tire Ø', 'mm', 20, 160, 0.5, { show: cUse('spareD') }),
    sel('cage.roof', 'Roof', [['X', 'X'], ['spine', 'Centre spine']], { show: cUse('roof') }),
    num('cage.bays', 'Web bays per side', '', 2, 5, 1, { show: cUse('bays') }),
    num('cage.rearFrac', 'Rear height (fraction)', '×', 0.25, 1, 0.05, { slider: true, show: cUse('rearFrac') }),
    num('cage.Wout', 'Side bar width', 'mm', 30, 500, 0.5, { nullable: true, derived: (c) => c.cage && c.cage.p.Wout, show: cUse('Wout'), tip: 'Wider than the deck steps the low bars out over the tires; the tire-sweep check tells you if they hit.' }),
    num('cage.barH', 'Side bar height', 'mm', 4, 60, 0.5, { show: cUse('barH') }),
    num('cage.midU', 'Side feet along the bed', '×', 0.3, 0.8, 0.05, { slider: true, show: cUse('midU') }),
    num('cage.Wmid', 'Side feet width', 'mm', 20, 400, 0.5, { nullable: true, derived: (c) => c.cage && c.cage.p.Wmid, show: cUse('Wmid') }),
    num('cage.tailH', 'Tail post height', 'mm', 6, 290, 0.5, { nullable: true, derived: (c) => c.cage && c.cage.p.tailH, show: cUse('tailH') }),
    num('cage.kickU', 'Kickers land at', '×', 0.2, 0.9, 0.05, { slider: true, show: cUse('kickU') }),
    bool('cage.lightTab', 'Light-bar tab', { show: cOn }),
    hdr('Tube', { show: cOn }),
    num('cage.od', 'Main tube Ø', 'mm', 3, 16, 0.1, { nullable: true, derived: (c) => (c.cage ? c.cage.p.od : c.cageEnv.od), show: cOn }),
    num('cage.od2', 'Brace tube Ø', 'mm', 2.4, 16, 0.1, { nullable: true, derived: (c) => c.cage && c.cage.p.od2, show: cOn }),
    num('cage.bendR', 'Bend radius', 'mm', 0, 96, 0.5, { nullable: true, derived: (c) => c.cage && c.cage.p.bendR, show: cOn, tip: 'Auto is 2 × the tube Ø, a real tube-bender ratio.' }),
  ] },
  { id: 'extras', legend: 'Toolboxes, sides & rear', rows: [
    hdr('Toolboxes'), custom(renderBoxes),
    hdr('Sides & tie-downs'),
    bool('stakes.pockets', 'Stake pockets'),
    num('stakes.pitch', 'Pocket pitch', 'mm', 12, 120, 1, { show: (r) => r.stakes.pockets }),
    sel('stakes.sides', 'Sides', [['none', 'None'], ['stake', 'Removable stake sides']]),
    num('stakes.sideH', 'Side height', 'mm', 10, 80, 1, { show: (r) => r.stakes.sides === 'stake' }),
    bool('stakes.rubRail', 'Rub rail'),
    sel('stakes.tiedowns', 'Tie-downs', [['none', 'None'], ['hooks', 'Rope hooks']]),
    hdr('Rear'),
    sel('rear.bumper', 'Bumper', [['step', 'Step bumper'], ['tube', 'Tube bumper'], ['none', 'None']]),
    num('rear.bumperW', 'Bumper width', 'mm', 30, 320, 0.5, { nullable: true, derived: (c) => c.bumperAutoW, show: (r) => r.rear.bumper !== 'none' }),
    bool('rear.receiver', 'Receiver hitch'),
    sel('rear.lights', 'Tail lights', [['5mm2', '2 × 5 mm LEDs per side'], ['3mm2', '2 × 3 mm LEDs per side'], ['rect17', '17 mm light'], ['rect22', '22 mm light'], ['oval', 'Oval (6.5 in scale)'], ['round', 'Round (4 in scale)'], ['vertical', 'Vertical oval + round'], ['none', 'None']], { tip: 'Oval and round lights are scale-true sizes. Round needs a rear skirt (the plain perimeter is too thin); vertical sets go in service-body rear compartments.' }),
    bool('rear.markers', 'Marker light dimples'),
    sel('rear.gooseneck', 'Gooseneck ball', [['off', 'None'], ['ball', 'Raised ball'], ['stowed', 'Stowed (flush plate)']]),
    num('rear.gnFwd', 'Ball ahead of the rear axle', 'mm', -30, 40, 0.5, { show: (r) => r.rear.gooseneck !== 'off', tip: 'Real hitches sit over the axle or a little ahead (2 in = 5 mm), never behind.' }),
    bool('rear.plate', 'Plate bracket'),
    num('rear.plateW', 'Plate width', 'mm', 10, 60, 0.5, { show: (r) => r.rear.plate }),
    num('rear.plateH', 'Plate height', 'mm', 5, 40, 0.5, { show: (r) => r.rear.plate }),
    hdr('Ladder rack'),
    bool('ladder.on', 'Overhead ladder rack', { tip: 'Side rails on uprights with a removable rear crossbar. Stands on service-body compartment tops, else on the deck edge. Prints upside down.' }),
    num('ladder.h', 'Upright height', 'mm', 15, 200, 0.5, { nullable: true, derived: () => null, show: (r) => r.ladder.on, tip: 'Auto puts the rails 5 mm over the cab roof (21–31 in scale on a service body).' }),
    num('ladder.tube', 'Tube size', 'mm', 2.4, 10, 0.1, { nullable: true, derived: (c) => Math.max(3.2, 1.5 * 25.4 / c.scaleDen * c.deck.ds), show: (r) => r.ladder.on }),
    sel('ladder.rearBar', 'Rear crossbar', [['fixed', 'Fixed (welded)'], ['removable', 'Removable (drop-in)'], ['none', 'None']], { show: (r) => r.ladder.on, tip: 'The crossbar at the rails\' rear end. Fixed sits between the rails, level with them, welded like the front bar. Removable is its own part: its ends drop into slots in the rails, so it lifts out for long loads. None ties the rails at the front only.' }), // v0.20.0 (spec §3.5)
    bool('ladder.overCab', 'Over-cab extension', { show: (r) => r.ladder.on }),
    num('ladder.overCabLen', 'Extension length', 'mm', 10, 200, 1, { show: (r) => r.ladder.on && r.ladder.overCab }),
    hdr('Mud flaps'),
    bool('rear.flapL.on', 'Mud flaps (TPU)'),
    bool('rear.flapLink', 'Right same as left', { show: (r) => r.rear.flapL.on || r.rear.flapR.on }),
    ...flapRows('L'),
    bool('rear.flapR.on', 'Right mud flap', { show: (r) => !r.rear.flapLink }),
    ...flapRows('R'),
    custom(renderFlapSketch, { show: (r) => r.rear.flapL.on || (!r.rear.flapLink && r.rear.flapR.on) }),
  ] },
  { id: 'welds', legend: 'Welds', rows: [
    bool('weld.on', 'Welds', { tip: 'Cosmetic weld beads along the seams, from show-quality "stack of dimes" to a first-timer\'s lumpy, spattered stitches. Decoration only: nothing in fit, clearance or mounts depends on them.' }),
    sel('weld.look', 'Look', [...Object.keys(WELD_LOOKS).map((k) => [k, k]), ['custom', 'Custom']], { show: wOn, onSet: (v) => { const L = WELD_LOOKS[v]; if (L) Object.assign(state.recipe.weld, L); } }),
    num('weld.skill', 'Welder skill', '', 0, 1, 0.05, { slider: true, show: wOn, onSet: custom1, tip: '0 = first try, 1 = show quality. Sets width and height wander, ripple evenness, starts and craters, skips, spatter and pores.' }),
    num('weld.seed', 'Seed', '', 1, 99999, 1, { show: wOn, after: () => el('button', { type: 'button', class: 'mini', title: 'New random seed', onclick: () => set('weld.seed', 1 + Math.floor(Math.random() * 99998)) }, '⚄'), tip: 'Same recipe + same seed gives exactly the same beads. Editing one seam never reshuffles the others.' }),
    custom(renderWeldMore, { show: wOn }),
    sel('weld.process', 'Process', [['tig', 'TIG (crisp, tight dimes)'], ['mig', 'MIG (even ripples)'], ['stick', 'Stick (coarse, spatter)']], { show: wMore, onSet: custom1 }),
    sel('weld.pattern', 'Pattern', [['auto', 'Auto (stitch long edge seams)'], ['continuous', 'Continuous'], ['stitch', 'Stitch'], ['tack', 'Tacks only'], ['stackedTacks', 'Stacked tacks ("fake dimes")']], { show: wMore, onSet: custom1 }),
    num('weld.stitchLen', 'Stitch length', 'mm', 2, 30, 0.1, { nullable: true, derived: (c) => c.inch(2), show: wMore, tip: 'Auto is 2 in at the model scale (the "2-6" stitch).' }),
    num('weld.stitchPitch', 'Stitch pitch', 'mm', 4, 60, 0.1, { nullable: true, derived: (c) => c.inch(6), show: wMore }),
    num('weld.leg', 'Bead size', 'mm', 1.0, 2.5, 0.05, { show: wMore, tip: 'Fillet leg. True scale is about 0.6 mm, which prints as a fat corner, so beads are sized from print minimums (3 lines) and the detail scale.' }),
    num('weld.ripplePitch', 'Ripple pitch', 'mm', 1.2, 3, 0.05, { nullable: true, derived: (c) => WELD_PROCESSES[c.r.weld.process]?.pitch, show: wMore }),
    num('weld.rippleDepth', 'Ripple depth', 'mm', 0, 0.4, 0.05, { show: wMore, tip: 'Snaps to whole layers.' }),
    hdr('Where', { show: wMore }),
    bool('weld.classes.edge', 'Deck edges, rails, frames', { show: wMore }),
    bool('weld.classes.box', 'Boxes and tubs', { show: wMore }),
    bool('weld.classes.rack', 'Racks', { show: wMore }),
    bool('weld.classes.rear', 'Rear end', { show: wMore }),
    bool('weld.classes.frame', 'Hidden frame joints (saddles)', { show: wMore }),
    bool('weld.classes.hidden', 'Mud-flap hangers', { show: wMore }),
    bool('weld.decorative', 'Weld one-piece corners', { show: wMore, tip: 'Mitre beads on square and angled rack corners. Rounded (bent-tube) corners never get one.' }),
    bool('weld.plug', 'Plug welds', { show: wMore, tip: 'Rows of rosette welds over the sills and cross-members. Smooth decks only, never on diamond plate.' }),
    sel('weld.spatter', 'Spatter', [['auto', 'From skill'], ['off', 'Off']], { show: wMore }),
    sel('weld.pores', 'Porosity', [['auto', 'From skill'], ['off', 'Off']], { show: wMore }),
    sel('weld.skips', 'Skips', [['auto', 'From skill'], ['off', 'Off']], { show: wMore }),
    custom(renderWeldGroups, { show: wMore }),
    sel('weld.export', 'Export welds as', [['merged', 'Merged into each part'], ['separate', 'Separate bead objects (second colour)']], { show: wMore, tip: 'Separate puts the beads in their own object (3MF component, or _welds.stl beside each part) so a multi-material printer can give them their own filament.' }),
    sel('weld.preview', 'Preview', [['smooth', 'Smooth (fast)'], ['full', 'Full detail']], { show: wOn, tip: 'Ripples are always built on export.' }),
    bool('weld.draw', 'Show on Drawing', { show: wOn }),
    custom(renderWeldTools, { show: wOn }),
  ] },
  { id: 'print', legend: 'Printer', rows: [ // v0.18.0: the one tab that keeps them (they change the parts: shrink, holes); v0.24.0: no material; v0.45.0: no splitting
    sel('print.printer', 'Printer', () => Object.entries(PRESETS.printers).map(([k, v]) => [k, v.label])),
    num('print.bedX', 'Bed X', 'mm', 100, 600, 1, { show: (r) => r.print.printer === 'custom' }),
    num('print.bedY', 'Bed Y', 'mm', 100, 600, 1, { show: (r) => r.print.printer === 'custom' }),
    num('print.bedZ', 'Bed Z', 'mm', 50, 600, 1, { show: (r) => r.print.printer === 'custom' }),
    num('print.nozzle', 'Nozzle', 'mm', 0.2, 1.0, 0.05, { hiddenPrint: true }), // v0.18.0: hidden, kept in effect (the v0.7.0 rule)
    num('print.holeComp', 'Hole compensation', 'mm', 0, 0.6, 0.05, { tip: 'Added to every hole diameter.' }),
    num('print.shrink', 'Shrink compensation', '%', 0, 2, 0.05, { nullable: true, derived: () => 0, tip: 'XY scale-up applied on export. Calibrate for your printer; 0 = none.' }),
    num('print.infill', 'Infill (weight estimate)', '%', 0, 100, 1, { hiddenPrint: true }), // v0.18.0
    { type: 'text', k: 'name', label: 'Build name' },
  ] },
  // v0.6.4 measurement PDF (v0.18.0: its own section; the exports moved to the dock)
  { id: 'pdf', legend: 'Measurement PDF', rows: [
    bool('exp.pdf', 'Add it to the STL zip', { tip: 'A printable build sheet in the zip: every dimension and position, 1:1 drawings and drill templates, the hole, part and hardware tables, the checks and the recipe. Off = the zip is exactly as before.' }),
    sel('exp.paper', 'Paper', [['letter', 'Letter'], ['a4', 'A4']]),
    bool('exp.oneToOne', '1:1 bed views and drill templates', { tip: 'Full-size deck top, deck underside and rail templates, split over several pages with crop marks when they don\'t fit one. Print them at 100 % (Actual size).' }),
    bool('exp.appendix', 'Recipe appendix', { tip: 'Every recipe value and the design link, so the PDF alone can rebuild the set.' }),
  ] },
];

// ---------------- welds (v0.4) ----------------
function wOn(r) { return !!r.weld.on; }
function wMore(r) { return !!r.weld.on && !!state.weldMore; }
function custom1() { state.recipe.weld.look = 'custom'; }
function renderWeldMore(node) {
  node.innerHTML = '';
  node.append(el('div', { class: 'row btnrow' }, el('button', { type: 'button', class: 'mini', onclick: () => { state.weldMore = !state.weldMore; refreshPanel(); } }, state.weldMore ? 'Less ▴' : 'More ▾')));
}
function renderWeldGroups(node) {
  const r = state.recipe; node.innerHTML = '';
  const t = el('div', { class: 'wgroups' }, el('div', { class: 'subhdr' }, 'Per group (blank = same as above)'));
  for (const g of WELD_GROUPS) {
    const o = r.weld.groups[g] || (r.weld.groups[g] = { skill: null, process: null, pattern: null });
    const sk = el('input', { type: 'number', min: 0, max: 1, step: 0.05, placeholder: 'skill', value: o.skill ?? '' });
    sk.addEventListener('change', () => set(`weld.groups.${g}.skill`, sk.value === '' ? null : clamp(+sk.value, 0, 1)));
    const pr = el('select', {}, el('option', { value: '' }, 'process'), ...Object.keys(WELD_PROCESSES).map((k) => el('option', { value: k }, k)));
    pr.value = o.process || ''; pr.addEventListener('change', () => set(`weld.groups.${g}.process`, pr.value || null));
    const pa = el('select', {}, el('option', { value: '' }, 'pattern'), ...WELD_PATTERNS.map((k) => el('option', { value: k }, k)));
    pa.value = o.pattern || ''; pa.addEventListener('change', () => set(`weld.groups.${g}.pattern`, pa.value || null));
    t.append(el('div', { class: 'row wg' }, el('label', {}, GROUPS[g]?.label || g), el('div', { class: 'ctl' }, sk, pr, pa)));
  }
  node.append(t);
}
function renderWeldTools(node) {
  const r = state.recipe, m = state.model; node.innerHTML = '';
  const wi = m && m.metrics && m.metrics.welds;
  node.append(el('div', { class: 'hint' }, wi ? `${wi.beads} beads · ${(wi.len / 1000).toFixed(2)} m · about ${wi.grams.toFixed(1)} g${r.weld.preview === 'full' ? '' : ' · smooth preview'}. Click a bead in the 3D view to remove it.` : 'Building…'));
  node.append(el('div', { class: 'row btnrow' },
    el('button', { type: 'button', onclick: () => exportCoupon('stl') }, 'Test coupon STL'),
    el('button', { type: 'button', onclick: () => exportCoupon('3mf') }, 'Test coupon 3MF'),
    (r.weld.off || []).length ? el('button', { type: 'button', class: 'mini', onclick: () => set('weld.off', []) }, `Restore ${r.weld.off.length} removed`) : null));
}
function exportCoupon(kind) {
  const r = JSON.parse(JSON.stringify(state.recipe));
  const c = buildCoupon(r), o = c.parts[0], name = couponFileName(state.recipe, c.process);
  const items = printItems({ ...c, ctx: { ...c.ctx, r: { ...c.ctx.r, weld: { ...c.ctx.r.weld, export: kind === '3mf' ? state.recipe.weld.export : 'merged' } } } });
  if (kind === 'stl') download(name, stlBinary(items[0].mesh, 'weld coupon'), 'model/stl');
  else download(name.replace(/\.stl$/, '.3mf'), make3MF([{ name: name.replace(/\.stl$/, ''), mesh: items[0].mesh, welds: items[0].welds, color: items[0].color, offset: [0, 0] }], r), 'model/3mf');
  toast(`Weld test coupon: 60 × 34 mm, strips at skill 1.0 / 0.5 / 0.1 (${c.process}). Turn ironing off; about 15 minutes to print.`);
}
// nearest seam to a picked point (3D view): offer to remove that weld
function weldToggle(id) {
  const btn = $('#weldBtn'); if (!btn) return; btn.hidden = true;
  const m = state.model, hit = viewer && viewer.lastHit;
  if (!m || !hit || !id || !m.seams || !m.seams.length || !state.recipe.weld.on) return;
  const part = id.slice(2).replace(/_\d+of\d+$/, '');
  let best = 2.5, seam = null;
  for (const sm of m.seams) {
    if (sm.part !== part) continue;
    const P = sm.path, n = P.length;
    for (let i = 0; i < (sm.closed ? n : n - 1); i++) {
      const a = P[i], b = P[(i + 1) % n], ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1;
      const t = clamp(((hit[0] - a[0]) * ab[0] + (hit[1] - a[1]) * ab[1] + (hit[2] - a[2]) * ab[2]) / L2, 0, 1);
      const d = Math.hypot(hit[0] - a[0] - ab[0] * t, hit[1] - a[1] - ab[1] * t, hit[2] - a[2] - ab[2] * t);
      if (d < best) { best = d; seam = sm; }
    }
  }
  if (!seam) return;
  btn.textContent = 'Remove this weld';
  const px = viewer.lastPx || [80, 80];
  btn.style.left = `${Math.round(px[0] + 12)}px`; btn.style.top = `${Math.round(px[1] + 14)}px`;
  btn.onclick = () => { btn.hidden = true; set('weld.off', [...new Set([...(state.recipe.weld.off || []), seam.id])]); toast('Weld removed. Welds → Restore brings it back.'); };
  btn.hidden = false;
}

// ---------------- presets ----------------
function applyChassisPreset(v) {
  const p = PRESETS.chassis[v]; if (!p) { dropShockHole(); return; }
  const was = state.recipe.mnt.style, prev = PRESETS.chassis[state.recipe.veh.preset];
  // v0.6.4: switching into a frame family that has a default build (from another family) loads that build
  const build = p.build && BUILDS[p.build] && !(prev && prev.build === p.build);
  applyChassis(state.recipe, v, { build });
  if (build) toast(`${BUILDS[p.build].label} loaded for ${p.label}. "${BUILDS[p.build].label}" under the preset brings it back any time.`);
  else if (p.mount && p.mount !== was) toast('Mounts set to between-rail tabs for this frame.');
}
function applyMountStyle(v) {
  const r = state.recipe; if (v !== 'inboard') dropShockHole();
  if (v === 'inboard' && v !== r.mnt.style) { const { pitch, drop } = { ...defaultTab(v), ...((PRESETS.chassis[r.veh.preset] || {}).tab || {}) }; r.tab = { ...defaultTab(v), pitch, drop, at: r.tab.at, reliefs: r.tab.reliefs }; } // v0.64.0: the frame's own holes
}
function renderPresetNote(node) {
  const r = state.recipe, p = PRESETS.chassis[r.veh.preset]; node.innerHTML = '';
  if (!p || !p.est) return;
  const left = estimatedItems(r);
  node.append(el('div', { class: 'hint' }, left.length ? `${p.estLead || 'Measured from reference parts.'} Still estimates until you caliper them: ${left.map((k) => MEAS_FIELDS[k].short).join(', ')}.${p.mount && left.includes('railH') && r.rail.h !== PRESETS.chassis.fp73.h ? ` The ${f1(r.rail.h)} rail height is doubtful: the rail on the Tab frame 73 measured ${f1(PRESETS.chassis.fp73.h)}.` : ''}` : 'Every value for this frame is calipered on your truck.', p.was ? el('span', { class: 'muted' }, ` (Called "${p.was}" before v0.6.)`) : null));
  const btns = [];
  if (p.build && BUILDS[p.build]) btns.push(el('button', { type: 'button', class: 'mini', title: 'Replaces the whole bed design (deck, body, mounts, rack, rear, shocks…) with the default build for this frame. Vehicle, rails, measured values and print settings stay.', onclick: () => { K.undoable(`${BUILDS[p.build].label} loaded.`, () => applyBuild(state.recipe, p.build)); changed(); toast(`${BUILDS[p.build].label} loaded.`); } }, BUILDS[p.build].label));
  if (p.bed) btns.push(el('button', { type: 'button', class: 'mini', onclick: () => { K.undoable(`Deck set to the reference bed ${p.bed.len} × ${p.bed.w}.`, () => applyRefBed(state.recipe, r.veh.preset)); changed(); toast(`Deck set to the reference bed: ${p.bed.len} × ${p.bed.w}, ${p.bed.plateT} mm plate.`); } }, `Reference bed ${p.bed.len} × ${p.bed.w}`));
  if (btns.length) node.append(el('div', { class: 'row btnrow' }, ...btns));
}
// v0.6.3: what the shock clearance made, and which shock numbers are still the frame preset's estimates
function renderShockNote(node) {
  const r = state.recipe, c = state.ctx, pk = r.veh.preset, p = PRESETS.shocks[pk]; node.innerHTML = '';
  if (!shkOn(r)) { node.append(el('div', { class: 'hint' }, p ? 'This frame has estimated rear shock positions: turn shock clearance on to cut the deck around them.' : 'Turn on to cut the deck around the rear shock tops (towers or a hoop).')); return; }
  const g = c && c.shk, left = shockEstimated(r);
  if (g && g.manual) { // v0.25.1 Cut-out size = Length × width
    const f = (v) => (Math.round(v * 10) / 10).toString(), nominal = c.adj && c.adj.on ? ' (at the nominal bed position)' : '';
    let msg;
    if (g.solid) msg = 'Openings off: the deck stays solid. The cut-out is sized by hand, so the shocks are not checked.';
    else if (!g.need) msg = `The cut-out is off the deck (${f(g.typed[0] + c.wb)} to ${f(g.typed[1] + c.wb)} mm ahead of the rear axle), so nothing is cut. Check Centre ahead of rear axle.`; // v0.29.0 (UX copy)
    else {
      const sz = g.openings.map((o) => `${f(Math.min(o.cut[1], c.deck.xF) - Math.max(o.cut[0], c.deck.xR))} × ${f(Math.min(o.cut[3], c.deck.fHalf) - Math.max(o.cut[2], -c.deck.fHalf))}`);
      const edge = g.openings.some((o) => o.open.rear || o.open.front || o.open.out || o.open.outR);
      const n = g.openings.length, what = g.across ? 'One opening across the frame' : `${n} opening${n > 1 ? 's' : ''}`;
      msg = `${what}, ${[...new Set(sz)].join(', ')} mm, centre ${f(g.cutX)} ahead of the rear axle${g.across ? '' : `, ${f(g.cutY)} out`}${nominal}. ${edge ? `${n > 1 ? 'They run' : 'It runs'} off the deck edge, so ${n > 1 ? 'each opens' : 'it opens'} onto it.` : g.mode === 'hood' ? `Hooded ${f(g.hoodH)} mm above the deck.` : 'Through the deck.'} The shock numbers aren't used and the shocks aren't checked.`;
    }
    node.append(el('div', { class: 'hint' }, msg));
    return;
  }
  if (g && g.solid) node.append(el('div', { class: 'hint' }, `Openings off: the deck stays solid over the shocks, at the height you set. ${g.wouldCut ? `With the ${g.gap} mm gap they reach ${(-g.clearBelow).toFixed(1)} mm above the deck underside.` : `They stay ${g.clearBelow.toFixed(1)} mm under the deck.`} Eye to eye ${g.len.bump.toFixed(0)} at bump, ${g.len.ride.toFixed(0)} at ride, ${g.len.droop.toFixed(0)} at droop. The shocks show in the 3D view with the keep-outs.`));
  else if (g) node.append(el('div', { class: 'hint' }, !g.need ? `The shocks stay ${g.clearBelow.toFixed(1)} mm under the deck: nothing to cut. Eye to eye ${g.len.bump.toFixed(0)}–${g.len.droop.toFixed(0)} mm.` : `${g.across ? 'One opening across the frame' : `${g.openings.length} opening${g.openings.length > 1 ? 's' : ''}`}, ${g.mode === 'hood' ? `hooded ${(g.hoodTop - c.deck.topZ).toFixed(0)} mm above the deck` : g.mode === 'pocket' ? 'a pocket under the deck skin' : 'through the deck'}: ${g.openings.map((o) => `${(Math.min(o.cut[1], c.deck.xF) - Math.max(o.cut[0], c.deck.xR)).toFixed(0)} × ${(Math.min(o.cut[3], c.deck.fHalf) - Math.max(o.cut[2], -c.deck.fHalf)).toFixed(0)}`).join(', ')} mm. Eye to eye ${g.len.bump.toFixed(0)} at bump, ${g.len.ride.toFixed(0)} at ride, ${g.len.droop.toFixed(0)} at droop: check against your shock. The shocks show in the 3D view with the keep-outs.`));
  if (p) node.append(el('div', { class: 'row' }, el('span', { class: 'chip ' + (left.length ? 'warn' : 'good') }, left.length ? `estimated: ${left.map((k) => SHK_LABEL[k]).join(', ')}` : 'your numbers'), el('button', { type: 'button', class: 'mini', onclick: () => { K.undoable('Shock positions back to the frame\'s estimates.', () => applyShockPreset(state.recipe, pk)); changed(); toast('Shock position set to this frame\'s estimate. Caliper the top and lower eyes to firm it up.'); } }, 'Use frame estimate')));
}
// v0.6.8: Openings = None: the inline warning under the field (from the build's shock check; a warning, never a block)
function renderShockSolidNote(node) {
  const m = state.model, c = m && m.checks ? m.checks.find((q) => q.id === 'shkSolidHit') : null, ok = m && m.checks ? m.checks.find((q) => q.id === 'shkOk') : null;
  const key = c ? c.msg : ok ? 'ok' : m ? 'none' : 'wait';
  if (node.dataset.key === key) return; node.dataset.key = key; node.innerHTML = '';
  if (c) node.append(el('div', { class: 'hint warnNote' }, el('span', { class: 'chip warn' }, 'hits the deck'), ' ', c.msg));
  else if (m) node.append(el('div', { class: 'hint' }, el('span', { class: 'chip good' }, 'clear'), ` The shocks clear the solid deck${ok ? ` (${ok.msg.replace(/^Rear shocks clear the bed by /, '').replace(/\.$/, '')})` : ''}.`));
}
function renderReliefs(node) {
  const r = state.recipe; node.innerHTML = '';
  const inp = el('input', { type: 'text', class: 'listIn', placeholder: 'e.g. -13.5..4.5, 47.5..64.5', value: (r.tab.reliefs || []).map((q) => `${q[0]}..${q[1]}`).join(', ') });
  inp.addEventListener('change', () => { const out = []; for (const m of inp.value.matchAll(/(-?\d+(?:\.\d+)?)\s*(?:\.\.|to|–)\s*(-?\d+(?:\.\d+)?)/g)) out.push([+m[1], +m[2]]); set('tab.reliefs', out); });
  node.append(el('div', { class: 'row' }, el('label', {}, 'Rail-top reliefs', qtip('Stretches where parts stand up from the rail tops, in mm from the pattern position (+ = rearward), e.g. "-13.5..4.5". The deck narrows to the rails there. Empty = none.')), el('div', { class: 'ctl' }, inp, el('span', { class: 'unit' }, 'mm'))));
}
// v0.6: calipered values for the chosen frame. Each typed value is kept per preset (frame.meas) and written into
// the matching field, so the build uses it straight away; the chip turns from estimated to measured.
function renderMeasured(node) {
  const r = state.recipe, pk = r.veh.preset, p = PRESETS.chassis[pk]; node.innerHTML = '';
  if (!p || !p.est) return;
  const m = (r.frame && r.frame.meas && r.frame.meas[pk]) || {}, left = new Set(estimatedItems(r));
  node.append(el('div', { class: 'subhdr' }, 'Measured on my truck'));
  for (const k of p.est) {
    const f = MEAS_FIELDS[k]; if (!f) continue;
    const cur = m[k] != null ? m[k] : k === 'tabAt' ? r.tab.at : getP(r, f.path);
    const inp = el('input', { type: 'number', step: 0.05, min: f.min, max: f.max, value: cur ?? '', placeholder: k === 'tabAt' && state.ctx && state.ctx.tab ? f1(state.ctx.tab.atAuto) : '' });
    inp.addEventListener('change', () => { setMeasured(state.recipe, k, inp.value === '' ? null : +inp.value); const mm = state.recipe.frame.meas[pk]; if (mm) mm.date = new Date().toISOString().slice(0, 10); changed(); });
    const done = !left.has(k);
    node.append(el('div', { class: 'row' }, el('label', {}, f.label, qtip(f.tip)), el('div', { class: 'ctl' }, inp, el('span', { class: 'unit' }, 'mm'), el('span', { class: 'chip ' + (done ? 'good' : 'warn'), title: done && k === 'railH' && m[k] == null ? 'Measured on a set of these rails' : done ? 'Calipered on your truck' : 'Still the reference estimate' }, done ? 'measured' : 'estimated'))));
  }
  if (m.date) node.append(el('div', { class: 'hint' }, `Last measured ${m.date}. Saved with the recipe and the vehicle profile.`));
}
function applyCompClass(v) {
  const c = COMP_CLASSES[v]; if (!c) return;
  if (c.maxTireOD != null) state.recipe.comp.maxTireOD = c.maxTireOD;
  if (c.noRearSteer != null) state.recipe.comp.noRearSteer = c.noRearSteer;
}
function exportProfile() {
  const r = JSON.parse(JSON.stringify(state.recipe)); if (r.shk && state.ctx) Object.assign(r.shk, shockHole(state.ctx, r) || {}); // v0.41.0: a picked hole's position, for the apps that read x and z
  const pf = toVehicleProfile(r, state.model ? state.model.metrics : null, state.lastProfile || null);
  download(`${(state.recipe.name || 'vehicle').replace(/[^\w.-]+/g, '-')}.vehicle-profile.json`, JSON.stringify(pf, null, 1), 'application/json');
  toast('Vehicle profile saved: chassis, rails, measured frame values, tabs, keep-outs and this bed\'s weight and CG.');
}
// ---------------- cage (v0.5) ----------------
const LOCK_LABEL = { style: 'Style', H: 'Height', width: 'Widths', lean: 'Lean', bracing: 'Bracing', tube: 'Bends' };
function renderCageTools(node) {
  const r = state.recipe; node.innerHTML = '';
  state.cageHist = state.cageHist || [];
  const roll = () => {
    const seed = 1 + Math.floor(Math.random() * 99998);
    state.cageHist.push(JSON.parse(JSON.stringify(r.cage)));
    state.recipe.cage = randomizeCage(state.recipe, seed);
    changed();
    toast(`${CAGE_LABELS[state.recipe.cage.style]}, seed ${seed}.`);
  };
  const prev = () => { const c = state.cageHist.pop(); if (c) { state.recipe.cage = c; changed(); } };
  const reroll = () => { const s = r.cage.seed; if (s == null) return; state.recipe.cage = randomizeCage(state.recipe, s); changed(); };
  node.append(el('div', { class: 'row btnrow' },
    el('button', { type: 'button', onclick: roll, title: 'A new random cage that passes the checks (feet on the deck, clear of the rails, the tires and the cab)' }, '⚄ Randomize'),
    el('button', { type: 'button', class: 'mini', onclick: prev, disabled: state.cageHist.length ? null : true }, 'Previous'),
    r.cage.seed != null ? el('button', { type: 'button', class: 'mini', onclick: reroll, title: 'Rebuild this seed with the current locks and chassis' }, `Seed ${r.cage.seed}`) : null,
    el('button', { type: 'button', class: 'mini', onclick: () => { const on = r.cage.on; state.recipe.cage = { ...defaultRecipe().cage, on, style: r.cage.style }; changed(); } }, 'Defaults')));
  const locks = el('div', { class: 'row locks' }, el('label', {}, 'Keep when randomizing', qtip('Ticked settings stay as they are; the randomizer only varies the rest.')));
  const ctl = el('div', { class: 'ctl' });
  for (const k of CAGE_LOCKABLE) {
    const c = el('input', { type: 'checkbox' }); c.checked = (r.cage.locks || []).includes(k);
    c.addEventListener('change', () => { const s = new Set(state.recipe.cage.locks || []); if (c.checked) s.add(k); else s.delete(k); set('cage.locks', [...s]); });
    ctl.append(el('label', { class: 'lock' }, c, ' ' + LOCK_LABEL[k]));
  }
  locks.append(ctl); node.append(locks);
}
function applyTirePreset(v) { const t = PRESETS.tires.find((x) => x.id === v); if (t) { state.recipe.veh.tireDia = t.dia; state.recipe.veh.tireW = t.w; } }

// ---------------- panel rendering ----------------
// v0.58.0: "Clear under the deck front" switched on from its starting values clears the full width, front wall included. Those values
// can also be a choice made in Advanced, so a zone switched off keeps them when it is switched on again
let clearLeft = null;
function onClear(on) {
  const c = state.recipe.frm.clear, now = JSON.stringify([c.band, c.side, c.len, c.frontWall]);
  if (!on) { clearLeft = now; return; }
  if (now !== clearLeft && c.band === 'outboard' && !c.frontWall && c.len == null && c.side === 'both') { c.band = 'full'; c.frontWall = true; }
}
const rowsRef = [];
// v0.18.0 (D6): Basic shows what picks the truck and the kind of bed; everything else is Advanced (hidden rows keep their values)
const BASIC = new Set(['veh.preset', 'veh.wb', 'veh.tire', 'rail.inside', 'rail.t', 'rail.top', 'cab.source', 'cab.preset', 'cab.backX', 'cab.gap',
  'deck.len', 'deck.rearOH', 'deck.w', 'deck.heightMode', 'deck.surface', 'clr.mode', 'shk.on', 'shk.span', 'mnt.style', 'mnt.x', 'tab.at', 'frm.clear.on', 'frm.clear.len',
  'rack.on', 'rack.style', 'rack.print', 'rack.attach', 'cage.on', 'cage.style', 'stakes.pockets', 'stakes.sides', 'stakes.rubRail', 'rear.bumper', 'rear.lights',
  'rear.gooseneck', 'rear.plate', 'ladder.on', 'rear.flapL.on', 'rear.flapLink', 'rear.flapR.on', 'weld.on', 'weld.look', 'exp.pdf', 'skirt.on', 'svc.tailgate',
  'svc.gateH', 'camper.over', 'camper.roofGap']); // v0.20.0: the tailgate height is Basic
const BASIC_CUSTOM = new Set(['renderPresetNote', 'renderMeasured', 'renderImports', 'renderStyleStrip', 'renderBedSize', 'renderCageTools', 'renderCabFile']);
const fid = (k) => 'fb-f-' + String(k).replace(/\./g, '-'); // v0.18.0: a control's id
function qtip(text) { return el('button', { type: 'button', class: 'qtip', 'data-tip': text, tabindex: -1 }, '?'); }
function buildPanel() {
  const body = $('#pbody'); body.innerHTML = '';
  for (const fs of FIELDSETS) {
    const f = el('fieldset', { id: 'fb-fs-' + fs.id, class: fs.id === 'vehicle' || fs.id === 'deck' ? '' : 'collapsed' }); // v0.18.0: the tab's prefix
    if (!fs.rows.some((q) => (q.k && BASIC.has(q.k)) || (q.type === 'custom' && BASIC_CUSTOM.has(q.render.name)))) f.classList.add('adv'); // v0.18.0: a section with no Basic row
    const lg = el('legend', { onclick: () => f.classList.toggle('collapsed') }, fs.legend);
    f.append(lg);
    for (const row of fs.rows) {
      const node = renderRow(row, fs.id); if (!node) continue;
      f.append(node);
    }
    body.append(f);
  }
}
function renderRow(row, fsId) {
  if (row.type === 'hdr') { const n = el('div', { class: 'subhdr adv' }, row.label); if (row.show) rowsRef.push({ row, node: n, fsId }); return n; } // v0.18.0: headers are Advanced
  if (row.type === 'custom') { const holder = el('div', { class: 'customRow' + (BASIC_CUSTOM.has(row.render.name) ? '' : ' adv') }); const ref = { row, node: holder, fsId }; rowsRef.push(ref); return holder; } // v0.18.0: Basic / Advanced
  const lab = el('label', {}, row.label, row.tip ? qtip(row.tip) : null);
  const ctl = el('div', { class: 'ctl' });
  const node = el('div', { class: 'row' + (row.k && BASIC.has(row.k) ? '' : ' adv'), 'data-k': row.k || '' }, lab, ctl); // v0.18.0: Basic / Advanced
  if (row.hiddenPrint) node.setAttribute('data-hidden', 'print'); // v0.18.0: the v0.7.0 rule (nozzle, infill)
  const ref = { row, node, fsId };
  if (row.type === 'num') {
    const inp = el('input', { type: 'number', step: row.step, min: row.min, max: row.max, id: fid(row.k) }); // v0.18.0: an id
    let rng = null;
    if (row.slider) { rng = el('input', { type: 'range', step: row.step, min: row.min, max: row.max }); ctl.append(rng); rng.addEventListener('input', () => { inp.value = rng.value; if (row.onSet) row.onSet(+rng.value); set(row.k, +rng.value, { quiet: true }); }); rng.addEventListener('change', () => set(row.k, +rng.value)); }
    ctl.append(inp);
    if (row.unit) ctl.append(el('span', { class: 'unit' }, row.unit));
    if (row.nullable) ctl.append(el('button', { type: 'button', class: 'reset', title: 'Back to the derived value', 'aria-label': 'Back to the derived value', onclick: () => set(row.k, null) }, '↺'));
    if (row.after) ctl.append(row.after());
    inp.addEventListener('change', () => { const v = inp.value === '' ? (row.nullable ? null : getP(state.recipe, row.k)) : clamp(+inp.value, row.min ?? -1e9, row.max ?? 1e9); if (row.onSet) row.onSet(v); set(row.k, v); if (row.custom) customFrame(); if (row.tireCustom) state.recipe.veh.tire = ''; });
    ref.inp = inp; ref.rng = rng;
  } else if (row.type === 'sel') {
    const s = el('select', { id: fid(row.k) }); ctl.append(s); // v0.18.0: an id
    s.addEventListener('change', () => { let v = s.value; const cur = getP(state.recipe, row.k); if (row.parse) v = row.parse(v); else if (typeof cur === 'number') v = +v;
      if (row.onSet) { const txt = s.selectedOptions[0] ? s.selectedOptions[0].textContent : String(v); K.undoable(`${row.label}: ${txt}.`, () => { row.onSet(v); setP(state.recipe, row.k, v); }); changed(); return; } // v0.18.0: a preset is undoable
      set(row.k, v); });
    ref.sel = s;
  } else if (row.type === 'bool') {
    const c = el('input', { type: 'checkbox', id: fid(row.k) }); ctl.append(el('label', { class: 'sw' }, c)); // v0.18.0: an id
    c.addEventListener('change', () => { if (row.onSet) row.onSet(c.checked); set(row.k, c.checked); }); ref.chk = c;
  } else if (row.type === 'list') {
    const inp = el('input', { type: 'text', class: 'listIn', placeholder: 'e.g. 140, 70', id: fid(row.k) }); ctl.append(inp, el('span', { class: 'unit' }, 'mm')); // v0.18.0: an id
    inp.addEventListener('change', () => set(row.k, inp.value.split(/[,\s;]+/).map((x) => x.trim()).filter((x) => x !== '' && Number.isFinite(+x)).map(Number)));
    ref.inp = inp;
  } else if (row.type === 'ro') {
    const v = el('span', { class: 'val' }); ctl.append(v); ref.val = v;
  } else if (row.type === 'text') {
    const inp = el('input', { type: 'text', class: 'listIn wide', id: fid(row.k) }); ctl.append(inp); inp.addEventListener('change', () => set(row.k, inp.value.replace(/[^\w .-]/g, '').slice(0, 60))); ref.inp = inp; // v0.18.0: an id
  }
  node.addEventListener('mouseenter', () => pulse(row.k));
  rowsRef.push(ref);
  return node;
}
function refreshPanel() {
  const r = state.recipe, c = state.ctx;
  for (const ref of rowsRef) {
    const { row, node } = ref;
    const vis = row.show ? !!row.show(r) : true;
    node.hidden = !vis;
    if (!vis && row.type !== 'sel') continue; // v0.18.0: a hidden select still holds its options and value (as on every tab)
    if (row.type === 'hdr') continue;
    if (row.type === 'custom') { row.render(node); continue; }
    if (row.type === 'ro') { try { ref.val.textContent = row.fn(c); } catch (e) { ref.val.textContent = '—'; } continue; }
    const v = getP(r, row.k);
    if (row.type === 'num') {
      if (document.activeElement !== ref.inp) {
        if (v == null && row.nullable) { ref.inp.value = ''; let dv = null; try { dv = row.derived(c); } catch (e) { /* */ } ref.inp.placeholder = dv == null ? 'auto' : f1(dv); node.classList.add('derived'); }
        else { ref.inp.value = v; node.classList.remove('derived'); }
      }
      if (ref.rng && document.activeElement !== ref.rng) ref.rng.value = v ?? (row.derived ? row.derived(c) : 0);
    } else if (row.type === 'sel') {
      let opts; try { opts = typeof row.options === 'function' ? row.options() : row.options; } catch (e) { if (!vis) continue; throw e; } // v0.18.0
      const sig = JSON.stringify(opts);
      if (ref.sig !== sig) { ref.sel.innerHTML = ''; for (const [ov, ol] of opts) ref.sel.append(el('option', { value: ov }, ol)); ref.sig = sig; }
      ref.sel.value = String(v);
    } else if (row.type === 'bool') ref.chk.checked = !!v;
    else if (row.type === 'list') { if (document.activeElement !== ref.inp) ref.inp.value = (v || []).join(', '); }
    else if (row.type === 'text') { if (document.activeElement !== ref.inp) ref.inp.value = v || ''; }
  }
}

// v0.55.0: what a hidden row is waiting for, for the settings search: the first change, of the fewest that show it (up to three,
// each one a setting that shows by then), tried on a copy of the recipe. { id or sel, label, to }, or null when none does.
let gates = { sig: '', by: new Map() };
function gateOf(id) {
  const sig = JSON.stringify(state.recipe) + !!state.weldMore; if (gates.sig !== sig) gates = { sig, by: new Map() };
  if (!gates.by.has(id)) gates.by.set(id, firstChange(id));
  return gates.by.get(id);
}
function firstChange(id) {
  const ref = rowsRef.find((x) => x.row.k && fid(x.row.k) === id), own = rowsRef.indexOf(ref); if (!ref || !ref.row.show || ref.row.show(state.recipe)) return null;
  const r = JSON.parse(JSON.stringify(state.recipe)), more = state.weldMore;
  const shows = (row) => { try { return !row.show || !!row.show(r); } catch (_) { return false; } };
  // a row's other values: [value, its words]
  const others = (row) => { const cur = getP(r, row.k); if (row.type === 'bool') return [[!cur, cur ? 'off' : 'on']];
    let o = []; try { o = typeof row.options === 'function' ? row.options() : row.options; } catch (_) { /* its options need the row shown */ }
    return o.filter(([v]) => v !== '' && String(v) !== String(cur)).map(([v, l]) => [typeof cur === 'number' ? +v : v, l]); };
  const switches = rowsRef.map((x, i) => ({ row: x.row, fsId: x.fsId, far: (x.fsId === ref.fsId ? 0 : 1e4) + Math.abs(i - own) })).filter(({ row }) => (row.type === 'bool' || row.type === 'sel') && row.k !== 'veh.preset' && row !== ref.row).sort((a, b) => a.far - b.far);
  const near = switches.filter((s) => s.fsId === ref.fsId);
  function search(list, left) {
    for (const { row } of list) { const was = getP(r, row.k);
      for (const [v, to] of others(row)) { setP(r, row.k, v); const hit = then(left); setP(r, row.k, was); if (hit) return { id: fid(row.k), label: row.label, to }; } }
    return null;
  }
  const then = (left) => shows(ref.row) || (left > 1 && !!search(near.filter((s) => shows(s.row)), left - 1));
  const first = (left) => { const hit = search(switches.filter((s) => shows(s.row)), left); if (hit) return hit;
    if (r.body) { const was = { ...r }; for (const s of STYLES) { if (s === sty(was)) continue; Object.assign(r, applyStyle(was, s).recipe); const ok = then(left) || (left > 1 && !!search(switches.filter((x) => shows(x.row)), 1)); Object.assign(r, was); if (ok) return { sel: '.styleStrip button', label: 'Body style', to: STYLE_LABELS[s] }; } }
    return null; };
  try {
    if (r.weld.on && !more) { state.weldMore = true; if (shows(ref.row)) return { sel: '#fb-fs-welds .btnrow button', label: 'More', to: 'open' }; }
    if (ref.fsId === 'welds') state.weldMore = true; // the switch first, then More
    return first(1) || first(2) || (near.length < 20 || /^(shk|rear)\./.test(ref.row.k) ? first(3) : null);
  } finally { state.weldMore = more; }
}

// ---------------- custom rows ----------------
// body-style strip: generic side-view pictograms (drawn here, no photos) with Apply + Undo
const PICTO = {
  flatbed: '<rect x="4" y="15" width="34" height="3"/><rect x="34" y="7" width="2" height="8"/>',
  plain: '<rect x="4" y="15" width="32" height="3"/><path d="M10 15v1M16 15v1M22 15v1M28 15v1" class="gap"/>', // v0.63.0
  plainRack: '<rect x="4" y="15" width="32" height="3"/><path d="M10 15v1M16 15v1M22 15v1M28 15v1" class="gap"/><rect x="34" y="9" width="2" height="6"/>',
  service: '<rect x="4" y="9" width="32" height="10"/><path d="M14 19a6 6 0 0 1 12 0z" class="cut"/><path d="M6 6h28" class="ln"/><path d="M8 6v3M32 6v3" class="ln"/>',
  skirted: '<rect x="4" y="11" width="34" height="2"/><rect x="4" y="13" width="34" height="6"/><path d="M14 19a6 6 0 0 1 12 0z" class="cut"/><rect x="34" y="3" width="2" height="8"/>',
  open: '<rect x="4" y="12" width="34" height="2"/><rect x="4" y="14" width="34" height="2"/><path d="M14 16a5 5 0 0 1 10 0z" class="cut"/><rect x="34" y="4" width="2" height="8"/><path d="M34 6h2" class="ln"/>',
  dump: '<rect x="4" y="5" width="32" height="13"/><path d="M14 18a6 6 0 0 1 12 0z" class="cut"/>',
  dumpFull: '<rect x="4" y="5" width="32" height="13"/><path d="M14 18a6 6 0 0 1 12 0z" class="cut"/><path d="M36 3h6v2h-6z"/>', // v0.57.0
  camper: '<path d="M4 4h37l3 3v2H36v9H4z"/><path d="M14 18a6 6 0 0 1 12 0z" class="cut"/><path d="M4 7h30M4 10h30" class="gap"/>', // v0.73.0
  stake: '<rect x="4" y="15" width="32" height="3"/><path d="M6 5v10M14 5v10M22 5v10M30 5v10M4 7h32M4 11h32" class="ln"/><rect x="34" y="4" width="2" height="11"/>',
};
function renderStyleStrip(node) {
  const r = state.recipe, cur = styleCard(r);
  const key = cur + '|' + (state.styleUndo ? 'u' : '');
  if (node.dataset.key === key) return; node.dataset.key = key;
  node.innerHTML = '';
  const grid = el('div', { class: 'styleStrip' });
  for (const st of STYLE_CARDS) {
    const svg = `<svg viewBox="0 0 44 26" aria-hidden="true"><g class="pic">${PICTO[st]}</g><circle cx="12" cy="21" r="4" class="wh"/><circle cx="28" cy="21" r="4" class="wh"/><rect x="38" y="6" width="6" height="12" class="cab"/></svg>`;
    grid.append(el('button', { type: 'button', class: 'styleCard' + (st === cur ? ' on' : ''), title: `Apply the ${STYLE_LABELS[st]} preset`, html: svg + `<span>${STYLE_LABELS[st]}</span>`, onclick: () => {
      if (st === cur && !(st.startsWith('plain') && applyStyle(state.recipe, st).changed)) return; // v0.63.0: the lit plain deck puts its own settings back
      let n = 0, oh = ''; // v0.18.0: the shell's Undo (the message line) in place of the strip's own
      K.undoable(() => `${STYLE_LABELS[st]}: ${n} setting${n === 1 ? '' : 's'} changed.${oh} Vehicle, rails, cab and print settings are untouched.`, () => { const was = state.recipe.deck.rearOH, res = applyStyle(state.recipe, st); state.recipe = res.recipe; n = res.changed; if (was !== res.recipe.deck.rearOH) oh = ` Rear overhang ${was} → ${res.recipe.deck.rearOH} mm.`; });
      changed();
    } }));
  }
  node.append(el('div', { class: 'hint' }, 'Body style: a starting point in the theme of a real work body (generic, no brands). Everything stays editable below.'), grid);
}
// v0.47.0: true-scale and crawler bed sizes for the body style on screen (the select is kept between refreshes, so it keeps the focus)
function renderBedSize(node) {
  const c = state.ctx, list = bedSizes(state.recipe), cur = bedSizeOf(state.recipe);
  const opts = [['auto', 'Auto: cab to rear overhang'], ...list.map((b) => [b.id, b.label]), ...(cur === 'custom' ? [['custom', 'Custom']] : [])], sig = JSON.stringify(opts);
  let s = node.querySelector('select');
  if (!s) {
    s = el('select', { id: fid('bedSize') });
    s.addEventListener('change', () => { const v = s.value, t = s.selectedOptions[0].textContent; if (v === 'custom') return; K.undoable(`Bed size: ${t}.`, () => applyBedSize(state.recipe, v)); changed(); });
    node.append(el('div', { class: 'row' }, el('label', { for: s.id }, 'Bed size', qtip('Sets the length, the width and, with stake pockets, 24 in stake spacing. The 7 ft sizes are real truck beds at your model scale.')), el('div', { class: 'ctl' }, s)), el('div', { class: 'hint' }));
  }
  if (s.dataset.sig !== sig) { s.innerHTML = ''; for (const [v, t] of opts) s.append(el('option', { value: v }, t)); s.dataset.sig = sig; }
  s.value = cur;
  const hint = node.querySelector('.hint'), on = !!c && list.some((b) => b.id === cur); hint.hidden = !on; if (!on) return;
  const m = state.model, d = m && m.ctx.deck, dep = d && d.len === c.deck.len && d.w === c.deck.w ? m.metrics.departure : null; // the last build's, once it is this size
  const ft = (v) => +((v * c.scaleDen) / 304.8).toFixed(1), oh = c.deck.rearOH;
  hint.textContent = `Full scale ${ft(c.deck.len)} × ${ft(c.deck.w)} ft. Ends ${f1(Math.abs(oh))} mm ${oh < 0 ? 'ahead of' : 'behind'} the rear axle.${dep == null ? '' : ` Departure angle ${dep >= 89.99 ? '90' : dep.toFixed(0)}°.`}`;
}
const BAND_OPTS = [['perforated', 'Perforated'], ['mesh', 'Mesh'], ['slots', 'Slots'], ['louver', 'Louvers'], ['slats', 'Slats'], ['solid', 'Solid'], ['open', 'Open']];
function renderBands(node) {
  const r = state.recipe; node.innerHTML = '';
  if (!Array.isArray(r.rack.bands) || !r.rack.bands.length) r.rack.bands = [{ h: 1, fill: 'mesh' }];
  const tot = r.rack.bands.reduce((a, b) => a + (+b.h || 0), 0) || 1;
  node.append(el('div', { class: 'hint' }, 'Bands run top to bottom, split by crossbars. Share = each band\'s part of the height.'));
  r.rack.bands.forEach((b, i) => {
    const s = el('select', {}); for (const [v, l] of BAND_OPTS) s.append(el('option', { value: v }, l)); s.value = b.fill;
    s.addEventListener('change', () => { b.fill = s.value; changed(); });
    const h = el('input', { type: 'number', min: 0.05, max: 10, step: 0.05, value: b.h }); h.addEventListener('change', () => { b.h = clamp(+h.value || 0.05, 0.05, 10); changed(); });
    node.append(el('div', { class: 'row' }, el('label', {}, `${i + 1}. ${Math.round((100 * (+b.h || 0)) / tot)}%`), el('div', { class: 'ctl' }, s, h,
      el('button', { type: 'button', class: 'mini', disabled: r.rack.bands.length < 2, onclick: () => { r.rack.bands.splice(i, 1); changed(); } }, '×'))));
  });
  if (r.rack.bands.length < 6) node.append(el('div', { class: 'row btnrow' }, el('button', { type: 'button', class: 'mini', onclick: () => { r.rack.bands.push({ h: 0.5, fill: 'solid' }); changed(); } }, '+ Band')));
}
function renderImports(node) {
  if (node.dataset.built) return; node.dataset.built = '1';
  const linkIn = el('input', { type: 'text', class: 'listIn wide', placeholder: 'Paste a slider and skid design link' }); // v0.18.0
  node.append(el('div', { class: 'hint' }, 'Bring in the truck from the other tabs (with Undo), or from your other tools. A Body Fitter recipe sets wheelbase, track, tire, travel, frame height, keep-outs and printer; it keeps this tab\'s rail spacing.'), // v0.18.0
    el('div', { class: 'row btnrow' }, el('button', { type: 'button', onclick: () => $('#importInput').click() }, 'Import Body Fitter recipe or vehicle profile…'), el('button', { type: 'button', class: 'mini', onclick: exportProfile, title: 'Save a vehicle-profile.json the other tools can read' }, 'Save vehicle profile')),
    el('div', { class: 'row btnrow adv' }, linkIn, el('button', { type: 'button', class: 'mini', onclick: () => useSliderLink(linkIn.value).then((ok) => { if (ok) linkIn.value = ''; }) }, 'Use link')), // v0.18.0: also a #z= link
    ...[bridgeRow(), lastStandaloneRow()].filter(Boolean)); // v0.18.0 (D7, D10); v0.27.0: no stray "null" when there is no last standalone file
}
function renderCabFile(node) {
  const r = state.recipe; node.innerHTML = '';
  const meas = state.cabMesh ? state.cabMesh.size : null;
  node.append(
    el('div', { class: 'hint' }, state.cabMesh ? el('span', {}, 'Loaded ', el('b', {}, r.cab.file || 'cab'), ` · ${meas.map((v) => v.toFixed(1)).join(' × ')} mm (L × W × H). The rear face sits at the cab back x.`) : (r.cab.file ? `"${r.cab.file}" isn't loaded in this session. Load it again to see it.` : 'Load the fitted cab (e.g. a Body Fitter export). It is shown as a ghost only and never exported. If it comes in the wrong way round, use the turn buttons.')),
    el('div', { class: 'row btnrow' },
      el('button', { type: 'button', onclick: () => $('#cabInput').click() }, 'Load cab file…'),
      state.cabMesh ? el('button', { type: 'button', class: 'mini', onclick: () => { r.cab.w = +meas[1].toFixed(1); r.cab.len = +meas[0].toFixed(1); r.cab.h = +meas[2].toFixed(1); r.cab.preset = 'custom'; changed(); } }, 'Use its size') : null),
    state.cabMesh ? el('div', { class: 'obGrid' }, ...[['x', 'Roll 90°'], ['y', 'Pitch 90°'], ['z', 'Yaw 90°'], ['flip', 'Flip front/back'], ['reset', 'Reset']].map(([k, l]) => el('button', { type: 'button', onclick: () => { r.cab.fileRot = k === 'reset' ? [] : [...(r.cab.fileRot || []), k]; prepCabMesh(); changed(); } }, l))) : null,
  );
}
function renderKeepouts(node) {
  const r = state.recipe; node.innerHTML = '';
  node.append(el('div', { class: 'hint' }, 'Boxes the bed must stay out of (shock hoops, battery, servo). Centre and size in mm, world frame. Imported from a Body Fitter recipe\'s cut-outs.'));
  r.keepouts.forEach((k, i) => {
    const numIn = (arr, j, ph) => { const inp = el('input', { type: 'number', step: 0.5, value: arr[j], title: ph }); inp.addEventListener('change', () => { arr[j] = +inp.value; changed(); }); return inp; };
    const nm = el('input', { type: 'text', class: 'listIn', value: k.name || '' }); nm.addEventListener('change', () => { k.name = nm.value; changed(); });
    const mir = el('input', { type: 'checkbox' }); mir.checked = !!k.mirror; mir.addEventListener('change', () => { k.mirror = mir.checked; changed(); });
    node.append(el('div', { class: 'cutItem' },
      el('div', { class: 'row' }, nm, el('label', { class: 'sw' }, mir, 'mirror'), el('button', { type: 'button', class: 'mini', onclick: () => { r.keepouts.splice(i, 1); changed(); } }, 'Remove')),
      el('div', { class: 'row' }, el('label', {}, 'Centre x y z'), el('div', { class: 'ctl' }, numIn(k.pos, 0, 'x'), numIn(k.pos, 1, 'y'), numIn(k.pos, 2, 'z'))),
      el('div', { class: 'row' }, el('label', {}, 'Size x y z'), el('div', { class: 'ctl' }, numIn(k.size, 0, 'x'), numIn(k.size, 1, 'y'), numIn(k.size, 2, 'z')))));
  });
  node.append(el('div', { class: 'row btnrow' }, el('button', { type: 'button', class: 'mini', onclick: () => { r.keepouts.push({ name: 'Keep-out', pos: [-268, 45, 130], size: [30, 30, 60], mirror: true }); changed(); } }, '+ Add keep-out')));
}
function renderBoxes(node) {
  const r = state.recipe; node.innerHTML = '';
  r.boxes.forEach((b, i) => {
    const fld = (label, key, o = {}) => {
      const inp = el('input', { type: 'number', step: o.step || 0.5, value: b[key] ?? '', placeholder: o.ph || 'auto' });
      inp.addEventListener('change', () => { b[key] = inp.value === '' ? (o.nullable ? null : b[key]) : +inp.value; changed(); });
      return el('div', { class: 'row' }, el('label', {}, label, o.tip ? qtip(o.tip) : null), el('div', { class: 'ctl' }, inp, el('span', { class: 'unit' }, 'mm')));
    };
    const pick = (label, key, opts) => { const s = el('select', {}); for (const [v, l] of opts) s.append(el('option', { value: v }, l)); s.value = String(b[key]); s.addEventListener('change', () => { b[key] = s.value === 'true' ? true : s.value === 'false' ? false : s.value; changed(); }); return el('div', { class: 'row' }, el('label', {}, label), el('div', { class: 'ctl' }, s)); };
    const tg = (label, key) => { const c = el('input', { type: 'checkbox' }); c.checked = !!b[key]; c.addEventListener('change', () => { b[key] = c.checked; changed(); }); return el('label', { class: 'sw' }, c, label); };
    const title = { crossbox: 'Crossbox', lowside: 'Low-side boxes', underbody: 'Underbody boxes' }[b.type] || b.type;
    node.append(el('div', { class: 'cutItem' },
      el('div', { class: 'row' }, el('b', { class: 'itemTitle' }, `${i + 1}. ${title}`), el('button', { type: 'button', class: 'mini', onclick: () => { r.boxes.splice(i, 1); changed(); } }, 'Remove')),
      fld('Length', 'len'), fld('Height', 'h'),
      fld(b.type === 'crossbox' ? 'Width' : 'Depth', 'w', { nullable: true }),
      fld('Centre x (from rear axle)', 'x', { nullable: true, tip: 'Leave empty to place it automatically.' }),
      b.type !== 'crossbox' ? pick('Side', 'side', [['both', 'Both'], ['left', 'Left'], ['right', 'Right']]) : null,
      b.type !== 'underbody' ? pick('Print', 'attach', [['integral', 'Part of the deck'], ['separate', 'Separate']]) : null,
      el('div', { class: 'row btnrow' }, b.type !== 'underbody' ? tg('Diamond lid', 'diamond') : null, tg('Plain doors', 'plainDoor'), b.type !== 'underbody' ? tg('Hollow + lid', 'hollow') : null)));
    // map the plain-door toggle onto door
    b.door = b.plainDoor ? 'plain' : 'panel';
  });
  node.append(el('div', { class: 'row btnrow' },
    el('button', { type: 'button', class: 'mini', onclick: () => { r.boxes.push({ type: 'crossbox', x: null, len: 40, h: 34, w: null, side: 'both', door: 'panel', diamond: true, hollow: false, attach: 'integral' }); changed(); } }, '+ Add crossbox'),
    el('button', { type: 'button', class: 'mini', onclick: () => { r.boxes.push({ type: 'lowside', x: null, len: 50, h: 18, w: 22, side: 'both', door: 'panel', diamond: true, hollow: false, attach: 'integral' }); changed(); } }, '+ Add low side'),
    el('button', { type: 'button', class: 'mini', onclick: () => { r.boxes.push({ type: 'underbody', x: null, len: 50, h: 22, w: null, side: 'both', door: 'panel', diamond: false, hollow: false, attach: 'separate' }); changed(); } }, '+ Underbody')));
}
let tubChartKey = '';
function renderTubChart(node) {
  // tub height above the deck vs articulation allowance (rear left wheel)
  const r = state.recipe; const key = JSON.stringify([r.veh, r.rail, r.deck, r.clr.gap, r.clr.tubWall, r.mnt.wall, r.frm, r.cab.backX, r.cab.gap]);
  if (key === tubChartKey && node.firstChild) { markTub(node); return; }
  tubChartKey = key;
  const pts = [];
  for (let a = 0; a <= 45; a += 5) {
    const rr = JSON.parse(JSON.stringify(r)); rr.clr.articLimit = a; const c = derive(rr); const z = c.zones.find((q) => q.side === 1);
    pts.push([a, z && z.needed ? Math.max(0, z.zTop + c.clr.wall - c.deck.topZ) : 0]);
  }
  const W = 300, H = 92, l = 34, b = 18, t = 8, rg = 8;
  const maxY = Math.max(10, ...pts.map((p) => p[1])) * 1.1;
  const X = (a) => l + (a / 45) * (W - l - rg), Y = (v) => H - b - (v / maxY) * (H - b - t);
  let s = `<svg viewBox="0 0 ${W} ${H}" class="mini-chart" role="img" aria-label="Tub height versus articulation">`;
  for (const g of [0, maxY / 2, maxY]) s += `<line x1="${l}" x2="${W - rg}" y1="${Y(g)}" y2="${Y(g)}" class="gl"/><text x="${l - 4}" y="${Y(g) + 3}" text-anchor="end">${g.toFixed(0)}</text>`;
  for (const a of [0, 15, 30, 45]) s += `<text x="${X(a)}" y="${H - 4}" text-anchor="middle">${a}°</text>`;
  s += `<polyline points="${pts.map((p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(' ')}" class="ln"/>`;
  s += `<circle class="mk" r="3.5" cx="0" cy="0"/><text class="mkt" x="0" y="0"></text></svg>`;
  node.innerHTML = `<div class="hint">Tub height above the deck vs. the articulation you design for:</div>${s}`;
  node._pts = pts; node._X = X; node._Y = Y;
  markTub(node);
}
function markTub(node) {
  const c = state.ctx; if (!c || !node._pts) return; const a = c.tire.articUse; const z = c.zones.find((q) => q.side === 1);
  const v = z && z.needed ? Math.max(0, z.zTop + c.clr.wall - c.deck.topZ) : 0;
  const mk = node.querySelector('.mk'), mt = node.querySelector('.mkt'); if (!mk) return;
  mk.setAttribute('cx', node._X(a)); mk.setAttribute('cy', node._Y(v)); mt.setAttribute('x', node._X(a) + 6); mt.setAttribute('y', node._Y(v) - 6); mt.textContent = `${v.toFixed(0)} mm @ ${a}°`;
}
let flatChartKey = '';
function renderFlatChart(node) {
  // clear-deck height vs deck width for the current travel, plus what the notched option costs
  const r = state.recipe; const key = JSON.stringify([r.veh, r.rail, r.deck, r.clr, r.mnt.wall, r.frm]);
  if (key === flatChartKey && node.firstChild) return;
  flatChartKey = key;
  const series = [];
  for (const art of [r.clr.articLimit ?? r.veh.artic, 0]) {
    const pts = [];
    for (let w = 140; w <= 240; w += 5) { const rr = JSON.parse(JSON.stringify(r)); rr.clr.mode = 'flat'; rr.clr.flatHeight = 'clear'; rr.deck.w = w; rr.clr.articLimit = art; pts.push([w, derive(rr).deck.topZ]); }
    series.push({ art, pts });
  }
  const c = state.ctx, low = c.deck.lowTop;
  const W = 300, H = 104, l = 34, b = 18, t = 10, rg = 8;
  const all = series.flatMap((q) => q.pts.map((p) => p[1])).concat([low]);
  const y0 = Math.floor(Math.min(...all) / 10) * 10, y1 = Math.ceil(Math.max(...all) / 10) * 10 + 5;
  const X = (w) => l + ((w - 140) / 100) * (W - l - rg), Y = (v) => H - b - ((v - y0) / (y1 - y0)) * (H - b - t);
  let svg = `<svg viewBox="0 0 ${W} ${H}" class="mini-chart" role="img" aria-label="Clear-deck height versus deck width">`;
  for (const g of [y0, (y0 + y1) / 2, y1]) svg += `<line x1="${l}" x2="${W - rg}" y1="${Y(g)}" y2="${Y(g)}" class="gl"/><text x="${l - 4}" y="${Y(g) + 3}" text-anchor="end">${g.toFixed(0)}</text>`;
  for (const w of [140, 170, 200, 240]) svg += `<text x="${X(w)}" y="${H - 4}" text-anchor="middle">${w}</text>`;
  svg += `<line x1="${l}" x2="${W - rg}" y1="${Y(low)}" y2="${Y(low)}" class="ln2"/><text x="${W - rg}" y="${Y(low) - 3}" text-anchor="end" class="lt">notched: ${low.toFixed(0)}</text>`;
  series.forEach((q, i) => { svg += `<polyline points="${q.pts.map((p) => `${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(' ')}" class="${i ? 'ln3' : 'ln'}"/>`; });
  const cw = clamp(c.deck.w, 140, 240), cur = series[0].pts.reduce((a, p) => (Math.abs(p[0] - cw) < Math.abs(a[0] - cw) ? p : a));
  svg += `<circle class="mk" r="3.5" cx="${X(cw)}" cy="${Y(cur[1])}"/><text class="mkt" x="${X(cw) + 6}" y="${Y(cur[1]) - 6}">${cur[1].toFixed(0)} mm @ ${c.deck.w}</text></svg>`;
  node.innerHTML = `<div class="hint">Deck top if it clears the tires, by deck width (amber: ${series[0].art}° articulation, blue: none). The flat line is the notched deck.</div>${svg}`;
}
function renderFlapSketch(node) {
  // side view behind the rear axle: tire, flap, hanger, both departure lines
  const c = state.ctx, m = state.model; if (!c) return;
  const f = c.flaps.find((q) => q.side === 1) || c.flaps[0];
  const head = m ? `<div class="hint">Departure <b>${m.metrics.departure >= 89.99 ? '90' : m.metrics.departure.toFixed(1)}°</b> rigid · <b>${(m.metrics.departureFlaps ?? m.metrics.departure).toFixed(1)}°</b> counting the flaps (TPU folds). Quick ground clearance:</div>` : '';
  node.innerHTML = head;
  const btns = el('div', { class: 'row btnrow' });
  for (const [lbl, v] of [['Scale 15', 15], ['Trail 25', 25], ['Crawler 35', 35], ['High 50', 50]]) btns.append(el('button', { type: 'button', class: 'mini', onclick: () => { state.recipe.rear.flapL.ground = v; state.recipe.rear.flapL.h = null; if (!state.recipe.rear.flapLink) { state.recipe.rear.flapR.ground = v; state.recipe.rear.flapR.h = null; } changed(); } }, lbl));
  node.append(btns);
  if (!f) return;
  if (!f.ok) { node.append(el('div', { class: 'hint warnc' }, f.msg)); return; }
  const R = c.tire.R, ax = -c.wb, x0 = Math.min(f.bX0, c.deck.xR) - 8, x1 = ax + R + 4, zMax = Math.max(2 * R + c.tire.bump, c.deck.topZ) + 6;
  const sc = Math.min(300 / (x1 - x0), 170 / zMax), W = Math.round((x1 - x0) * sc), H = Math.round(zMax * sc) + 10;
  const X = (x) => (x - x0) * sc, Z = (z) => H - 8 - z * sc;
  let svg = `<svg viewBox="0 0 ${W} ${H}" class="mini-chart flapsk" style="max-width:${W}px" role="img" aria-label="Mud flap side view">`;
  svg += `<line x1="0" x2="${W}" y1="${Z(0)}" y2="${Z(0)}" class="gl"/>`;
  svg += `<circle cx="${X(ax)}" cy="${Z(R)}" r="${R * sc}" class="tire"/><circle cx="${X(ax)}" cy="${Z(R + c.tire.bump)}" r="${R * sc}" class="tireB"/>`;
  svg += `<rect x="${X(c.deck.xR)}" y="${Z(c.deck.topZ)}" width="${W}" height="${(c.deck.topZ - c.deck.under) * sc}" class="dk"/>`;
  svg += `<rect x="${X(f.x0)}" y="${Z(c.deck.under)}" width="${(f.x1 - f.x0) * sc}" height="${f.hh * sc}" class="hg"/>`;
  svg += `<rect x="${X(f.xf - f.t)}" y="${Z(f.zP)}" width="${Math.max(1.5, f.t * sc)}" height="${f.h * sc}" class="fl"/>`;
  const depLine = (a, P, cls) => { if (!P || a >= 89.99) return ''; const tA = Math.tan(a * Math.PI / 180), xg = P[0] + P[2] / tA; return `<line x1="${X(P[0])}" y1="${Z(P[2])}" x2="${X(xg)}" y2="${Z(0)}" class="${cls}"/>`; };
  if (m) svg += depLine(m.metrics.departureFlaps, m.metrics.depFAt, 'dp2') + depLine(m.metrics.departure, m.metrics.depAt, 'dp');
  svg += `<text x="${X(f.xf) + 4}" y="${Z(f.ground / 2) + 3}" class="lt">${f.ground.toFixed(0)} mm</text></svg>`;
  node.insertAdjacentHTML('beforeend', svg);
}
// v0.28.0 (X2): the standalone generator's own export pane (renderExport, Export folder, Copy design link, Save recipe, Reset all) was never shown in this app; the Flatbed tab exports through the page's Files menu.

// ---------------- state changes ----------------
function set(k, v, o = {}) { setP(state.recipe, k, v); if (!o.quiet) changed(); else { state.ctx = derive(state.recipe); refreshPanel(); scheduleBuild(); } }
function changed() { state.recipe = normalizeRecipe(state.recipe); state.ctx = derive(state.recipe); persist(); refreshPanel(); scheduleBuild(); refreshGhosts(); }

// ---------------- worker ----------------
let worker = null, buildTimer = null;
function makeWorker() {
  try {
    const src = $('#coreSrc').textContent + '\n' + $('#workerSrc').textContent;
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    const w = new Worker(url);
    w.onmessage = onBuilt; w.onerror = (e) => { console.error('worker', e); worker = null; state.building = false; toast('Background builder failed; building on the main thread.', 'warn'); runBuild(); };
    return w;
  } catch (e) { console.warn('no worker', e); return null; }
}
function scheduleBuild() { clearTimeout(buildTimer); state.queued = true; buildTimer = setTimeout(runBuild, 180); } // v0.18.0: queued counts as busy
function runBuild() {
  state.queued = false; // v0.18.0
  if (state.building) { state.pending = true; return; }
  state.building = true; state.pending = false; $('#busy').hidden = false;
  const id = ++state.buildId; const recipe = JSON.parse(JSON.stringify(state.recipe)); state.buildingKey = JSON.stringify(recipe); // v0.18.0: which design this build is
  if (worker) worker.postMessage({ id, recipe, opts: {} });
  else setTimeout(() => { try { const m = buildModel(recipe); onBuilt({ data: { id, ok: true, model: m } }); } catch (e) { onBuilt({ data: { id, ok: false, error: e.stack } }); } }, 10);
}
function onBuilt(e) {
  const { ok, model, error, id } = e.data;
  if (exportWaiters.has(id)) { const w = exportWaiters.get(id); exportWaiters.delete(id); if (ok) w(model); else { console.error(error); toast('Export build failed: ' + String(error).split('\n')[0], 'bad'); } return; }
  state.building = false; $('#busy').hidden = true;
  if (!ok) { console.error(error); toast('Build failed: ' + String(error).split('\n')[0], 'bad'); }
  else { state.model = model; state.modelKey = state.buildingKey; showModel(); afterBuild(); } // v0.18.0: the shell's dock and files follow each build
  if (state.pending) runBuild();
}

// ---------------- scene ----------------
let viewer = null;
const RED = [0.88, 0.38, 0.29], AMBER = [0.91, 0.63, 0.23];
function M4(f) { // column-major matrix from an affine point map f
  const o = f([0, 0, 0]), x = f([1, 0, 0]), y = f([0, 1, 0]), z = f([0, 0, 1]);
  return [x[0] - o[0], x[1] - o[1], x[2] - o[2], 0, y[0] - o[0], y[1] - o[1], y[2] - o[2], 0, z[0] - o[0], z[1] - o[1], z[2] - o[2], 0, o[0], o[1], o[2], 1];
}
function poseMatrix(cx, cy, cz, rollDeg, yawDeg) {
  const r = (rollDeg * Math.PI) / 180, y = (yawDeg * Math.PI) / 180;
  return M4((q) => { const x1 = q[0], y1 = q[1] * Math.cos(r) - q[2] * Math.sin(r), z1 = q[1] * Math.sin(r) + q[2] * Math.cos(r); return [cx + x1 * Math.cos(y) - y1 * Math.sin(y), cy + x1 * Math.sin(y) + y1 * Math.cos(y), cz + z1]; });
}
let tireMesh = null, tireKey = '';
// v0.6.3 rear shocks (ride height, nominal bed position): bodies, towers, top hardware. Redrawn after each build too, so
// the v0.6.8 colour follows the shock check (red when the keep-out hits a solid deck).
function drawShocks(c) {
  if (!viewer) return;
  viewer.remove('g:shk');
  if (c.shk && c.shk.manual) { // v0.25.1: the typed hole as a column (deck underside to 40 mm above the deck top), no shock bodies
    const d = c.deck, bs = c.shk.openings.map((o) => Solid.box(Math.max(o.cut[0], d.xR), Math.min(o.cut[1], d.xF), Math.max(o.cut[2], -d.fHalf), Math.min(o.cut[3], d.fHalf), d.under, Math.max(d.topZ + 40, c.shk.hoodTop || 0)));
    if (bs.length) viewer.setMesh('g:shk', Solid.unionAll(bs).toMesh(), { color: '#D98E3B', alpha: 0.35, group: 'keepouts' });
  } else if (c.shk) {
    const P = [], I = [], tube = (a, b, rad, n = 14) => {
      const ax = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...ax) || 1, w = ax.map((v) => v / L);
      const h = Math.abs(w[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], u0 = [w[1] * h[2] - w[2] * h[1], w[2] * h[0] - w[0] * h[2], w[0] * h[1] - w[1] * h[0]], ul = Math.hypot(...u0), u = u0.map((v) => v / ul);
      const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]], o = P.length / 3;
      for (const q of [a, b]) for (let k = 0; k < n; k++) { const t = (2 * Math.PI * k) / n, cs = Math.cos(t) * rad, sn = Math.sin(t) * rad; P.push(q[0] + u[0] * cs + v[0] * sn, q[1] + u[1] * cs + v[1] * sn, q[2] + u[2] * cs + v[2] * sn); }
      P.push(...a, ...b); const ca = o + 2 * n, cb = ca + 1;
      for (let k = 0; k < n; k++) { const k1 = (k + 1) % n; I.push(o + k, o + k1, o + n + k1, o + k, o + n + k1, o + n + k, ca, o + k1, o + k, cb, o + n + k, o + n + k1); }
    };
    for (const q of c.shk.caps) if (q.pose === 0 && q.shift === 0) tube(q.a, q.b, q.r);
    const bm = Solid.unionAll(c.shk.boxes.filter((q) => true).map((q) => Solid.box(...q.bb))).toMesh(), o = P.length / 3;
    for (let k = 0; k < bm.pos.length; k++) P.push(bm.pos[k]); for (let k = 0; k < bm.idx.length; k++) I.push(bm.idx[k] + o);
    const hitDeck = state.model && state.model.checks && state.model.checks.some((q) => q.id === 'shkSolidHit'); // v0.6.8: red when it hits the solid deck
    viewer.setMesh('g:shk', { pos: P, idx: I }, { color: hitDeck ? '#E0604B' : '#D98E3B', alpha: hitDeck ? 0.5 : 0.35, group: 'keepouts' });
  }
}
function refreshGhosts() {
  if (!viewer || !state.ctx) return;
  const c = state.ctx, T = c.tire, rl = c.rail;
  // rails + axles
  const rails = Solid.unionAll([1, -1].map((s) => Solid.box(-c.wb - 45, 75, s * rl.inside / 2, s * (rl.inside / 2 + rl.t), rl.bot, rl.top)));
  const axles = Solid.unionAll([0, -c.wb].map((x) => Solid.cylinder('y', [x, 0, T.R], 6, T.trackHalf * 2 - T.W, 16)).concat([0, -c.wb].map((x) => Solid.box(x - 14, x + 14, -16, 16, T.R - 13, T.R + 13))));
  viewer.setMesh('g:rails', rails.toMesh(), { color: '#6B7E89', alpha: 0.55, group: 'chassis' });
  viewer.setMesh('g:axles', axles.toMesh(), { color: '#55656E', alpha: 0.7, group: 'chassis' });
  // tires
  const key = `${T.R}|${T.W}`;
  if (key !== tireKey) {
    tireKey = key;
    const tire = Solid.cylinder('y', [0, 0, 0], T.R, T.W, 56).subtract(Solid.cylinder('y', [0, 0, 0], T.R * 0.55, T.W + 2, 40).subtract(Solid.cylinder('y', [0, 0, 0], T.R * 0.5, T.W - 6, 40)));
    tireMesh = tire.toMesh();
  }
  for (const [i, x, s] of [[0, 0, 1], [1, 0, -1], [2, -c.wb, 1], [3, -c.wb, -1]]) viewer.setMesh('g:tire' + i, tireMesh, { color: '#20292F', group: 'tires', M: poseMatrix(x, s * T.trackHalf, T.R, 0, 0) });
  applyArtic();
  // sweep ghosts (rear bump + articulated poses)
  viewer.removePrefix('g:sweep');
  c.poses.rear.forEach((p, i) => { if (p.name === 'static' || p.yaw) return; viewer.setMesh('g:sweep' + i, tireMesh, { color: '#E0604B', alpha: 0.13, group: 'sweep', M: poseMatrix(p.cx, p.cy, p.cz, p.roll, p.yaw), lit: true }); });
  // cab
  viewer.remove('g:cab');
  if (c.cab.source !== 'none' && c.cab.show) {
    if (c.cab.source === 'file' && state.cabMesh) {
      const cm = state.cabMesh; const off = [c.cab.backX - cm.mn[0], -(cm.mn[1] + cm.mx[1]) / 2, c.cab.rockerZ - cm.mn[2]];
      viewer.setMesh('g:cab', cm.mesh, { color: '#C9D6DD', alpha: 0.2, group: 'cab', M: M4((q) => [q[0] + off[0], q[1] + off[1], q[2] + off[2]]) });
    } else {
      const cb = c.cab, belt = cb.winBot - 4;
      const lower = Solid.box(cb.backX, cb.backX + cb.len, -cb.w / 2, cb.w / 2, cb.rockerZ, belt);
      const gh = Solid.box(cb.backX, cb.backX + cb.len * 0.62, -cb.w / 2 + 9, cb.w / 2 - 9, belt - 0.5, cb.roofZ);
      const win = Solid.box(cb.backX - 1, cb.backX + 3, -cb.w * 0.3, cb.w * 0.3, cb.winBot, cb.winTop);
      const hood = Solid.box(cb.backX + cb.len - 1, cb.backX + cb.len + 110, -cb.w / 2 + 6, cb.w / 2 - 6, cb.rockerZ + 25, belt - 6);
      viewer.setMesh('g:cab', Solid.unionAll([lower, gh, hood]).subtract(win).toMesh(), { color: '#C9D6DD', alpha: 0.16, group: 'cab' });
    }
  }
  // keep-outs
  viewer.remove('g:ko');
  if (c.keepouts.length) viewer.setMesh('g:ko', Solid.unionAll(c.keepouts.map((k) => Solid.boxC(k.c[0], k.c[1], k.c[2], k.s[0], k.s[1], k.s[2]))).toMesh(), { color: '#E0604B', alpha: 0.22, group: 'keepouts' });
  drawShocks(c);
  // ground grid
  const g = []; const x0 = -c.wb - 140, x1 = 140, y0 = -170, y1 = 170;
  for (let x = Math.ceil(x0 / 10) * 10; x <= x1; x += 10) g.push(x, y0, 0, x, y1, 0);
  for (let y = Math.ceil(y0 / 10) * 10; y <= y1; y += 10) g.push(x0, y, 0, x1, y, 0);
  viewer.setLines('g:grid', g, { color: '#1C2A33', alpha: 1, order: -5, group: 'grid' });
  const g5 = []; for (let x = Math.ceil(x0 / 50) * 50; x <= x1; x += 50) g5.push(x, y0, 0.05, x, y1, 0.05); for (let y = -150; y <= 150; y += 50) g5.push(x0, y, 0.05, x1, y, 0.05);
  viewer.setLines('g:grid5', g5, { color: '#2A3D49', alpha: 1, order: -4, group: 'grid' });
  applyLayers();
}
function applyArtic() {
  if (!viewer || !state.ctx) return;
  const c = state.ctx, T = c.tire, t = state.artic; const th = t * T.articUse; const rise = T.trackHalf * Math.sin(Math.abs(th) * Math.PI / 180);
  const hc = T.R + T.bump * Math.abs(t) - rise;
  for (const [i, s] of [[2, 1], [3, -1]]) viewer.setMatrix('g:tire' + i, poseMatrix(-c.wb, s * T.trackHalf * Math.cos(th * Math.PI / 180), hc + s * rise * Math.sign(th || 1) * (th ? 1 : 0), th, 0));
  viewer.setMatrix('g:axles', M4((q) => q));
}
function showModel() {
  const m = state.model, c = m.ctx; state.ctx = derive(state.recipe);
  if (!viewer) { updateMetrics(); updateChecks(); updateSteps(); if (state.tab === 'drawing') renderDrawing(); if (state.tab === 'plate') renderPlate(); return; }
  viewer.removePrefix('p:'); viewer.removePrefix('e:');
  for (const p of m.parts) {
    const color = GROUPS[p.group]?.color || '#999';
    const base = hexToRgb(PC(color)); /* v0.18.0: the theme's colour */ const nv = p.mesh.pos.length / 3; const cols = new Float32Array(nv * 3);
    const wv0 = p.weld && p.weldV0 != null ? p.weldV0 : Infinity, steel = hexToRgb(WELD_COLOR);
    const beadCol = base.map((v, k) => v * 0.35 + steel[k] * 0.65);
    for (let i = 0; i < nv; i++) {
      if (i >= wv0) { // weld beads: steel (v0.24.0: the heat-tint option is gone)
        cols[i * 3] = beadCol[0]; cols[i * 3 + 1] = beadCol[1]; cols[i * 3 + 2] = beadCol[2]; continue;
      }
      let col = base; const dd = p.vdist && i < p.vdist.length ? p.vdist[i] : Infinity;
      if (dd < 0) col = RED; else if (dd < c.clr.gap * 0.5) col = AMBER;
      cols[i * 3] = col[0]; cols[i * 3 + 1] = col[1]; cols[i * 3 + 2] = col[2];
    }
    viewer.setMesh('p:' + p.name, p.mesh, { colors: cols, group: 'part:' + p.group, pickable: true });
    const ed = featureEdges(p.plain);
    viewer.setLines('e:' + p.name, ed, { color: '#0C1216', alpha: 0.55, group: 'edges', order: 5 });
  }
  const clr = m.metrics.clr;
  viewer.setPoints('p:hits', clr ? clr.hits : null, { color: '#FF5A44', size: 4, group: 'hits', order: 30, depthTest: false });
  viewer.setPoints('p:near', clr ? clr.near : null, { color: '#E9A13B', size: 3, group: 'hits', order: 29 });
  applyExplode(); applySel(); applyLayers(); updateDims(); updateMetrics(); updateChecks(); updateSteps();
  for (const ref of rowsRef) if (ref.row.render === renderBedSize && !ref.node.hidden) renderBedSize(ref.node); // v0.47.0: its departure angle
  for (const ref of rowsRef) if (ref.row.render === renderFlapSketch && !ref.node.hidden) renderFlapSketch(ref.node); // departure numbers come from the build
  for (const ref of rowsRef) if (ref.row.render === renderWeldTools && !ref.node.hidden) renderWeldTools(ref.node); // bead count comes from the build
  drawShocks(state.ctx); applyLayers(); // v0.6.8: the shock colour follows this build's check
  for (const ref of rowsRef) if (ref.row.render === renderShockSolidNote && !ref.node.hidden) renderShockSolidNote(ref.node); // v0.6.8 the shock check comes from the build
  if (state.tab === 'drawing') renderDrawing();
  if (state.tab === 'plate') renderPlate();
  if (!state.framed) { state.framed = true; const d = c.deck; viewer.view('iso', viewer.frameBox([Math.min(d.xR - 30, -c.wb - c.tire.R), -c.deck.half - 40, 0], [c.cab.backX + 30, c.deck.half + 40, c.cab.roofZ])); }
}
function explodeOffset(p, k) {
  const e = state.explode; if (!e) return [0, 0, 0];
  const g = p.group;
  if (g === 'rack') return [0, 0, (p.part === 'ladder_bar' ? 95 : p.part === 'ladder' ? 80 : 60) * e];
  if (g === 'body') {
    const n = p.part;
    if (n.startsWith('svc_')) return [0, (n.endsWith('L') ? 1 : -1) * 40 * e, 8 * e];
    if (n === 'skirt_rear') return [-30 * e, 0, -18 * e];
    if (n.startsWith('skirt_')) return [0, (n.includes('_L') ? 1 : -1) * 30 * e, -18 * e];
    if (n === 'dump_body') return [0, 0, 45 * e];
    if (n === 'dump_shield') return [15 * e, 0, 85 * e];
    if (n === 'camper_roof') return [0, 0, 90 * e]; // v0.73.0
    if (n === 'camper_bunk') return [60 * e, 0, 45 * e];
    if (n === 'camper_door') return [-40 * e, 0, 45 * e];
    if (n === 'camper_body') return [0, 0, 45 * e];
    if (n.startsWith('door_') || n === 'tailgate') return [-40 * e, 0, 12 * e];
    return [0, 0, 30 * e];
  }
  if (g === 'stakes' && (p.part.startsWith('gate_') || p.part.startsWith('rear_post_'))) return [-35 * e, 0, 15 * e];
  if (p.part === 'stake_front') return [35 * e, 0, 20 * e]; // v0.44.0
  if (g === 'boxes') return [0, 0, (p.part.includes('lid') ? 55 : 30) * e];
  if (g === 'mounts') return [0, 0, -45 * e];
  if (g === 'stakes') return [0, (p.part.endsWith('L') ? 1 : -1) * 40 * e, 20 * e];
  if (g === 'rear') return [-30 * e, 0, -20 * e];
  if (g === 'tpu') return [-25 * e, 0, -25 * e];
  if (g === 'deck' && p.name !== p.part) return [(k - 0.5) * 30 * e, 0, 0];
  return [0, 0, 0];
}
function applyExplode() {
  if (!state.model) return;
  const deckPieces = state.model.parts.filter((p) => p.part === 'deck');
  for (const p of state.model.parts) {
    const k = p.part === 'deck' && deckPieces.length > 1 ? deckPieces.indexOf(p) / (deckPieces.length - 1) : 0;
    const off = explodeOffset(p, k);
    viewer.setOffset('p:' + p.name, off); viewer.setOffset('e:' + p.name, off);
  }
}
function applyLayers() {
  const L = state.layers;
  for (const g of ['chassis', 'tires', 'sweep', 'cab', 'keepouts', 'hits', 'edges']) viewer.setGroupVisible(g, !!L[g]);
  $('#labels').style.display = L.dims ? '' : 'none';
}
function applySel() {
  if (!state.model) return;
  for (const p of state.model.parts) viewer.setTint('p:' + p.name, state.sel === p.name ? [1, 1, 1] : null, 0.28);
  const p = state.model.parts.find((q) => q.name === state.sel);
  const note = $('#note');
  if (p) { note.className = ''; note.innerHTML = `<b>${p.label}</b> · ${p.printSize.map((v) => v.toFixed(1)).join(' × ')} mm as printed (${oriLabel(p.ori)}) · ≈ ${p.grams.toFixed(0)} g · ${p.watertight ? 'watertight' : '<span class="badc">not watertight</span>'}`; }
}
function pulse(k) {
  if (!viewer || !state.model || !k) return;
  const pre = k.split('.')[0];
  const map = { deck: 'deck', frm: 'deck', clr: 'deck', rack: 'rack', mnt: 'mounts', stakes: 'deck', rear: 'deck', svc: 'body', skirt: 'body', dump: 'body', camper: 'body', stakeBody: 'stakes', ladder: 'rack' };
  const g = map[pre]; if (!g) return;
  for (const p of state.model.parts) if (p.group === g || (pre === 'stakes' && p.group === 'stakes')) viewer.setTint('p:' + p.name, [1, 1, 1], 0.22);
  clearTimeout(pulse.t); pulse.t = setTimeout(applySel, 650);
}
function updateDims() {
  const m = state.model, c = m.ctx; const lines = [], labels = [];
  const add = (a, b, text, cls, tick = [0, 0, 4]) => {
    lines.push(...a, ...b, a[0], a[1], a[2] - tick[2], a[0] + tick[0], a[1] + tick[1], a[2] + tick[2], b[0], b[1], b[2] - tick[2], b[0] + tick[0], b[1] + tick[1], b[2] + tick[2]);
    labels.push({ pos: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], text, cls });
  };
  for (const d of m.dims) add(d.a, d.b, d.label, d.cls);
  const d = c.deck;
  add([d.xR - 6, -d.half, 0], [d.xR - 6, -d.half, d.topZ], `top z ${f1(d.topZ)}`, 'sig', [3, 0, 0]);
  add([0, c.tire.trackHalf + c.tire.W, 2], [-c.wb, c.tire.trackHalf + c.tire.W, 2], `WB ${f1(c.wb)}`, '');
  viewer.setLines('p:dims', lines, { color: '#B9C9D1', alpha: 0.85, group: 'dims', order: 25, depthTest: false });
  viewer.setGroupVisible('dims', state.layers.dims);
  viewer.setLabels(labels);
}

// ---------------- dock ----------------
// v0.31.0 (Unslop spec D1): the dock note is the part summary, as on every tab
function flatbedNote() {
  const m = state.model; if (!m) return '';
  const d = m.ctx.deck, n = m.parts.length;
  return dockNote([`Deck ${f1(d.len)} × ${f1(d.w)} mm`, `${n} part${n === 1 ? '' : 's'}`]);
}
function updateMetrics() {
  const m = state.model, c = m.ctx, mt = m.metrics, d = c.deck;
  const screws = {}; for (const b of m.bom) if (b.kind === 'screw') { const k = `${b.size}×${b.len ?? '?'}`; screws[k] = (screws[k] || 0) + b.qty; }
  const fits = m.parts.every((p) => p.fits);
  const pieces = m.parts.length;
  const cl = mt.minClear;
  const items = [
    ['Deck', `${f1(d.len)}×${f1(d.w)}`, 'mm', `≈ ${fullScale(d.len, c.scaleDen).split(' ')[0]} × ${fullScale(d.w, c.scaleDen).split(' ')[0]} m full size`, ''],
    ...(mt.wheelPos ? [['Wheel position', `${f1(mt.wheelPos.bedToTire)} / ${mt.wheelPos.tireToDeck >= 0 ? f1(mt.wheelPos.tireToDeck) : '−' + f1(-mt.wheelPos.tireToDeck)}`, 'mm', `bed ahead of / behind the rear tire${mt.wheelPos.rearMost != null && mt.wheelPos.rearMost < d.xR - 0.5 ? ` · ${f1(mt.wheelPos.tireToRear)} to ${mt.wheelPos.rearMostPart}` : ''}`, '']] : []),
    ['Deck top', f1(d.topZ), 'mm', `${c.heightMode || c.r.deck.heightMode} · ${f1(d.topZ - c.rail.top)} above the frame`, ''],
    ['Tire clear', cl == null ? '—' : !Number.isFinite(cl) ? '> 50' : f1(cl), 'mm', `target ${c.clr.gap} · ${c.tire.articUse}° allowance`, cl == null ? '' : cl < 0 ? 'bad' : cl < c.clr.gap * 0.5 ? 'warn' : 'good'],
    ['Departure', mt.departure >= 89.99 ? '90' : f1(mt.departure), '°', (mt.departure >= 89.99 ? 'tire-limited' : `limited by ${mt.depPart}`) + (mt.departureFlaps != null && mt.departureFlaps < mt.departure - 0.05 ? ` · ${f1(mt.departureFlaps)}° with flaps` : ''), ''],
    ...(mt.breakover && mt.breakover.at ? [['Breakover', f1(mt.breakover.angle), '°', `limited by ${mt.breakover.part}${mt.breakover.withSliders ? ' · incl. sliders' : ''}`, c.r.comp.on && c.r.comp.minBreakover != null && mt.breakover.angle < +c.r.comp.minBreakover ? 'warn' : '']] : []),
    ['Cab gap', f1(c.cab.backX - Math.max(...m.parts.filter((p) => p.group !== 'tpu' && !p.overCab).map((p) => p.props.bbox.mx[0]))), 'mm', 'cab back to bed', ''],
    ['Weight', f1(mt.mass), 'g', `CG ${f1(mt.cg[0] + c.wb)} fwd of axle · z ${f1(mt.cg[2])}`, ''],
    ['Parts', String(pieces), '', fits ? `all fit the ${c.bed.join('×')}` : 'some larger than the bed', fits ? 'good' : ''],
    ['Screws', Object.entries(screws).map(([k, v]) => `${v}×${k}`).join(' · ') || '—', '', 'see BOM for the math', 'small'],
  ];
  $('#grid').innerHTML = items.map(([k, v, u, s, cls]) => `<div class="m ${cls}"><div class="k">${k}</div><div class="v">${v}<span class="u">${u}</span></div><div class="s">${s}</div></div>`).join('');
  $('#buildTime').textContent = ''; // v0.31.0 (Unslop D1): no build time on screen
}
// v0.36.0 (Next_Level_Roadmap_Spec.md R1.5): each part, turned as it is exported, measured for flat undersides that start in mid-air
const supCache = new WeakMap();
function partSupports(p) {
  let r = supCache.get(p.mesh); if (r) return r;
  const m = toPrintFrame(p.mesh, p.ori), tri = new Float64Array(m.idx.length * 3);
  for (let i = 0; i < m.idx.length; i++) { const o = m.idx[i] * 3; tri[i * 3] = m.pos[o]; tri[i * 3 + 1] = m.pos[o + 1]; tri[i * 3 + 2] = m.pos[o + 2]; }
  r = SupportCheck.find(tri); supCache.set(p.mesh, r); return r;
}
function supportList() { // [{ label, area, z }], one line a part
  return state.model ? state.model.parts.map((p) => { const r = partSupports(p); return r.length ? { label: p.label, area: r.reduce((s, q) => s + q.area, 0), z: Math.min(...r.map((q) => q.z)) } : null; }).filter(Boolean) : [];
}
function supports() {
  const said = supportList(), own = state.model ? state.model.checks.filter((c) => c.level !== 'ok' && /\bneeds? supports?\b/i.test(c.msg)).map((c) => c.msg.replace(/\.$/, '')) : [];
  return said.length ? said.map((q) => `${q.label.toLowerCase()} (${Math.round(q.area)} mm², from ${f1(q.z)} mm up)`) : own;
}
function updateChecks() {
  const ic = { ok: '✓', info: 'i', warn: '!', bad: '✕' };
  const order = { bad: 0, warn: 1, info: 2, ok: 3 };
  const cs = state.model.checks.concat(supportList().map((q) => ({ level: 'info', msg: `${q.label} needs supports as exported: ${Math.round(q.area)} mm² of it starts ${f1(q.z)} mm or more off the bed.` }))).sort((a, b) => order[a.level] - order[b.level]);
  $('#checks').innerHTML = cs.map((c, i) => `<div class="chk ${c.level}"><span class="ic">${ic[c.level] || '·'}</span><span>${esc(c.msg)}${c.fix ? ` <button type="button" class="mini fix" data-i="${i}">${c.fix.label}</button>` : ''}</span></div>`).join('');
  for (const b of $('#checks').querySelectorAll('button.fix')) b.addEventListener('click', () => { const c = cs[+b.dataset.i]; if (!c || !c.fix) return; K.undoable(`${c.fix.label}: done.`, () => { for (const [k, v] of Object.entries(c.fix.set)) setP(state.recipe, k, v); }); changed(); }); // v0.18.0: undoable
  const bad = cs.filter((c) => c.level === 'bad');
  const note = $('#note');
  if (!state.sel) { note.className = bad.length ? 'bad' : ''; note.textContent = flatbedNote(); } // v0.31.0 (Unslop D1, D2): the summary; "click a part" moved to the purpose line
}
const STEP_LABEL = { vehicle: 'Vehicle', cab: 'Cab', deck: 'Deck', clearance: 'Clear', mounts: 'Mounts', rack: 'Rack', cage: 'Cage', extras: 'Extras', print: 'Print' };
function buildSteps() {
  const nav = $('#steps'); nav.innerHTML = '';
  STEP_IDS.forEach((s, i) => {
    if (i) nav.append(el('span', { class: 'sep' }));
    nav.append(el('button', { type: 'button', class: 'step', 'data-step': s, onclick: () => openFs(s) }, el('span', { class: 'dot' }, String(i + 1)), el('span', { class: 'lb' }, STEP_LABEL[s])));
  });
}
function updateSteps() {
  const st = stepState(state.model.checks);
  for (const b of $$('#steps .step')) { const s = st[b.dataset.step]; /* v0.18.0: this tab's steps */ b.classList.remove('ok', 'warn', 'bad'); b.classList.add(s === 'bad' ? 'bad' : s === 'warn' ? 'warn' : 'ok'); }
}
function openFs(id) { for (const f of $$('#pbody fieldset')) f.classList.toggle('collapsed', f.id !== 'fb-fs-' + id); /* v0.18.0 */ const f = $('#fs-' + id); if (f) f.scrollIntoView({ behavior: 'smooth', block: 'start' }); }

// ---------------- tabs: drawing + plate ----------------
function setTab(t) {
  state.tab = t;
  for (const b of $$('#tabs .tab')) b.classList.toggle('active', b.dataset.tab === t); // v0.18.0
  $('#view3d').hidden = t !== '3d'; $('#viewDraw').hidden = t !== 'drawing'; $('#viewPlate').hidden = t !== 'plate';
  if (t === 'drawing') renderDrawing(); if (t === 'plate') renderPlate();
  if (t === '3d' && viewer) viewer.dirty = true;
}
function renderDrawing() {
  if (!state.model) return;
  const { svg } = drawingSVG(state.model, { title: `${APP_NAME} · ${state.recipe.name || ''} · ${setId(state.recipe)}` });
  $('#drawHost').innerHTML = svg;
}
function printDrawing() {
  const { svg, W, H } = drawingSVG(state.model, { title: `${APP_NAME} · ${state.recipe.name || ''} · ${setId(state.recipe)}`, bg: '#0C1216' });
  const w = window.open('', '_blank'); if (!w) { toast('Allow pop-ups to print the drawing.', 'warn'); return; }
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Flatbed drawing</title><style>@page{size:${Math.ceil(W)}mm ${Math.ceil(H)}mm;margin:0}html,body{margin:0;background:#0C1216;-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body>${svg}<script>setTimeout(()=>print(),300)<\/script></body></html>`);
  w.document.close();
}
function renderPlate() {
  if (!state.model) return;
  const c = state.model.ctx; const items = state.model.parts.map((p) => ({ part: p, size: p.printSize }));
  const plates = layoutPlates(items, c.bed);
  const [bx, by] = c.bed; const pad = 14, gap = 26;
  const W = plates.reduce((a, pl) => a + pl.w + gap, 0) - gap + 2 * pad, H = Math.max(...plates.map((pl) => pl.h)) + 2 * pad + 22;
  let s = `<svg viewBox="0 0 ${W} ${H}" class="plateSvg">`;
  let left = pad;
  plates.forEach((pl, i) => {
    const ox = left, oy = pad + 14; left += pl.w + gap;
    s += `<text x="${ox}" y="${oy - 5}" class="pt">PLATE ${i + 1}${pl.flex ? ' · mud flaps (flexible)' : ''}</text><rect x="${ox}" y="${oy}" width="${bx}" height="${by}" class="bed"/>`;
    for (const it of pl.items) {
      const p = it.item.part, col = GROUPS[p.group]?.color || '#999';
      s += `<rect x="${ox + it.x + 4}" y="${oy + it.y + 4}" width="${it.w}" height="${it.h}" fill="${col}" fill-opacity=".22" stroke="${col}" stroke-width="1.2" rx="2"/>`;
      const cx = ox + it.x + 4 + it.w / 2, cy = oy + it.y + 4 + it.h / 2;
      if (it.w >= 60) s += `<text x="${cx}" y="${cy}" class="pl" text-anchor="middle">${p.label}</text><text x="${cx}" y="${cy + 9}" class="ps" text-anchor="middle">${it.item.size[0].toFixed(0)}×${it.item.size[1].toFixed(0)}×${it.item.size[2].toFixed(0)} · ${p.grams.toFixed(0)} g</text>`;
      else s += `<text x="${cx}" y="${cy}" class="pl" text-anchor="middle" transform="rotate(-90 ${cx} ${cy})">${p.label}</text>`;
    }
  });
  s += '</svg>';
  const rows = state.model.parts.map((p) => `<tr><td><span class="swatch" style="background:${GROUPS[p.group]?.color}"></span>${p.label}</td><td>${p.printSize.map((v) => v.toFixed(1)).join(' × ')}</td><td>${oriLabel(p.ori)}</td><td>${p.grams.toFixed(0)} g</td><td class="${p.fits ? 'okc' : ''}">${p.fits ? 'fits' : 'larger'}</td><td class="${p.watertight ? 'okc' : 'badc'}">${p.watertight ? 'yes' : 'no'}</td></tr>`).join('');
  $('#plateHost').innerHTML = s + `<table class="ptab"><thead><tr><th>Part</th><th>Print size (mm)</th><th>Orientation</th><th>Weight</th><th>Bed</th><th>Watertight</th></tr></thead><tbody>${rows}</tbody></table>`;
}

// ---------------- export ----------------
function download(name, data, type = 'application/octet-stream') { // v0.18.0: the page's one download (Shell.download)
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  return K.download(blob, name, type);
}
// Export needs full weld detail (ripples); a smooth preview is rebuilt once in full first.
function fullModel() {
  const m = state.model;
  if (!m || !state.recipe.weld.on || state.recipe.weld.preview === 'full' || m.fullWelds) return Promise.resolve(m);
  const recipe = JSON.parse(JSON.stringify(state.recipe));
  if (!worker) { const f = buildModel(recipe, { fullWelds: true }); f.fullWelds = true; return Promise.resolve(f); }
  return new Promise((res) => { const id = ++state.buildId; exportWaiters.set(id, (mm) => { mm.fullWelds = true; res(mm); }); worker.postMessage({ id, recipe, opts: { fullWelds: true } }); });
}
const exportWaiters = new Map();
async function doExport(kind) {
  if (state.recipe.weld.on && kind !== 'bom' && state.model && !state.model.fullWelds && state.recipe.weld.preview !== 'full') toast('Building the weld ripples for export…');
  const m = kind === 'bom' ? state.model : await fullModel(); if (!m) return;
  const bad = m.checks.filter((c) => c.level === 'bad');
  if (bad.length && kind !== 'bom') { toast(`Fix first: ${bad[0].msg}`, 'bad'); openFs(bad[0].step); return; }
  const recipe = { ...state.recipe, saved: new Date().toISOString() };
  const id = setId(state.recipe); const link = designLink(location.href, state.recipe);
  const base = `${id}_${(state.recipe.name || 'flatbed').replace(/[^\w.-]+/g, '-')}`;
  if (kind === 'bom') { download(`${base}_BOM.txt`, bomText(m, id, link), 'text/plain'); return; }
  if (kind === 'pdf') { const t = performance.now(); const pdf = await makePDF(m, id, link); download(`${id}_measurements.pdf`, pdf.bytes, 'application/pdf'); toast(`Measurement PDF: ${pdf.pages} pages${pdf.tiles > pdf.oneToOne.length ? `, 1:1 views over ${pdf.tiles} pages (tape at the crop marks)` : ''}. Print the 1:1 pages at 100 %.`); console.info('pdf', Math.round(performance.now() - t), 'ms'); return; }
  const items = printItems(m);
  if (kind === '3mf') {
    const plates = layoutPlates(items, m.ctx.bed); const placed = []; let left = 0;
    plates.forEach((pl) => { for (const it of pl.items) placed.push({ name: partFileName(id, it.item.part, m).replace(/\.stl$/, ''), mesh: it.rot ? rotZ(it.item.mesh) : it.item.mesh, welds: it.item.welds ? (it.rot ? rotZ(it.item.welds) : it.item.welds) : null, color: it.item.color, offset: [left + it.x + it.w / 2, it.y + it.h / 2] }); left += pl.w + 20; });
    const tn = download(`${base}.3mf`, make3MF(placed, recipe), 'model/3mf');
    toast(`Exported ${placed.length} parts as 3MF.`);
    return tn; // v0.18.0
  } else {
    const files = items.map((it) => ({ name: partFileName(id, it.part, m), data: stlBinary(it.mesh, it.part.label) }));
    for (const it of items) if (it.welds) files.push({ name: partFileName(id, it.part, m).replace(/\.stl$/, '_welds.stl'), data: stlBinary(it.welds, it.part.label + ' welds') });
    files.push({ name: 'BOM.txt', data: bomText(m, id, link) }, { name: `${base}.recipe.json`, data: JSON.stringify(recipe, null, 1) });
    let pdf = null;
    if (state.recipe.exp.pdf !== false) { try { pdf = await makePDF(m, id, link); files.push({ name: `${id}_measurements.pdf`, data: pdf.bytes }); } catch (e) { console.error(e); toast('The measurement PDF failed; the zip has everything else.', 'warn'); } }
    if (typeof Shell !== 'undefined' && Shell.designFile) files.push({ name: 'flatbed.json', data: Shell.designFile('flatbed').text }); // v0.18.0: Import JSON loads it back
    const zn = download(`${id}_flatbed.zip`, zipStore(files), 'application/zip'); // v0.18.0: the tab ZIP's name (its tag leads it)
    toast(`Exported ${items.length} STL files + BOM + recipe${pdf ? ` + measurement PDF (${pdf.pages} pages)` : ''}.`);
    return zn;
  }
}
// v0.6.4: the measurement PDF from the built model (main thread: it needs the drawing code)
async function makePDF(m, id, link) {
  const date = new Date().toISOString().slice(0, 19) + 'Z';
  const rep = buildReport(m, state.recipe, { appVersion: APP_VERSION, date, setId: id, link });
  return measurementPDF(m, rep, { date });
}
function rotZ(m) { const pos = new Float64Array(m.pos.length); for (let i = 0; i < pos.length; i += 3) { pos[i] = -m.pos[i + 1]; pos[i + 1] = m.pos[i]; pos[i + 2] = m.pos[i + 2]; } return { pos, idx: m.idx }; }
async function importFile(file) {
  try {
    const buf = new Uint8Array(await file.arrayBuffer()); let json;
    if (/\.3mf$/i.test(file.name)) {
      const f = await unzipFind(buf, (n) => /recipe\.json$/i.test(n)); if (!f) throw new Error('No recipe inside that 3MF.');
      json = readDesign(new TextDecoder().decode(f.data));
    } else json = readDesign(new TextDecoder().decode(buf));
    const prevR = state.recipe; // v0.18.0
    if (json.app === APP_ID) { K.undoable(`Loaded recipe "${json.name || file.name}".`, () => {}); state.recipe = normalizeRecipe(json); const notes = lastMigrations.map((q) => q.msg); toast(`Loaded recipe "${json.name || file.name}".${notes.length ? ' ' + notes.join(' ') : ''}`, notes.length ? 'warn' : ''); }
    else if (json.schema === PROFILE_SCHEMA) { K.undoable('Vehicle profile loaded.', () => {}); state.lastProfile = json; state.recipe = fromVehicleProfile(json, prevR); toast(`Vehicle profile "${json.name || file.name}" loaded: chassis, rails, frame, tabs and keep-outs (deck, body, cage and print kept).`); }
    else if (json.settings && json.sections) { K.undoable('Body Fitter recipe imported.', () => {}); state.recipe = fromBodyFitter(json, prevR); toast('Body Fitter recipe imported (rail spacing kept from this app).'); }
    else throw new Error('That file isn\'t a Flatbed Generator recipe, Body Fitter recipe or vehicle profile.');
    changed();
  } catch (e) { toast(e.message, 'bad'); }
}
// cab ghost file
async function loadCabFile(file) {
  try {
    const buf = new Uint8Array(await file.arrayBuffer()); let mesh;
    if (/\.3mf$/i.test(file.name)) mesh = await parse3MF(buf); else mesh = parseSTL(buf);
    state.cabRaw = mesh; state.recipe.cab.file = file.name; state.recipe.cab.source = 'file';
    // guess the width axis: a cab is mirror-symmetric across its width, so that axis has ~zero skew
    const skew = (k) => { const v = mesh.pos; let n = 0, m = 0; for (let i = k; i < v.length; i += 3 * 7) { m += v[i]; n++; } m /= n; let m2 = 0, m3 = 0; for (let i = k; i < v.length; i += 3 * 7) { const d = v[i] - m; m2 += d * d; m3 += d * d * d; } m2 /= n; m3 /= n; return Math.abs(m3) / Math.pow(m2 || 1, 1.5); };
    state.recipe.cab.fileRot = skew(0) < skew(1) ? ['z'] : [];
    prepCabMesh(); changed();
  } catch (e) { toast('Could not read that file: ' + e.message, 'bad'); }
}
function prepCabMesh() {
  if (!state.cabRaw) return;
  const rots = state.recipe.cab.fileRot || [];
  const R = (q) => { let p = q; for (const k of rots) { if (k === 'x') p = [p[0], -p[2], p[1]]; else if (k === 'y') p = [p[2], p[1], -p[0]]; else if (k === 'z') p = [-p[1], p[0], p[2]]; else if (k === 'flip') p = [-p[0], -p[1], p[2]]; } return p; };
  const src = state.cabRaw.pos, pos = new Float64Array(src.length); const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < src.length; i += 3) { const p = R([src[i], src[i + 1], src[i + 2]]); for (let k = 0; k < 3; k++) { pos[i + k] = p[k]; mn[k] = Math.min(mn[k], p[k]); mx[k] = Math.max(mx[k], p[k]); } }
  state.cabMesh = { mesh: { pos, idx: state.cabRaw.idx }, mn, mx, size: [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]] };
}
function parseSTL(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const n = u8.length >= 84 ? dv.getUint32(80, true) : 0;
  if (u8.length >= 84 && 84 + n * 50 === u8.length) {
    const pos = new Float64Array(n * 9), idx = new Uint32Array(n * 3);
    for (let t = 0; t < n; t++) { for (let v = 0; v < 3; v++) for (let k = 0; k < 3; k++) pos[t * 9 + v * 3 + k] = dv.getFloat32(84 + t * 50 + 12 + v * 12 + k * 4, true); idx[t * 3] = t * 3; idx[t * 3 + 1] = t * 3 + 1; idx[t * 3 + 2] = t * 3 + 2; }
    return { pos, idx };
  }
  const txt = new TextDecoder().decode(u8); const v = [...txt.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].flatMap((m) => [+m[1], +m[2], +m[3]]);
  if (!v.length) throw new Error('not an STL');
  return { pos: Float64Array.from(v), idx: Uint32Array.from({ length: v.length / 3 }, (_, i) => i) };
}
async function parse3MF(u8) {
  const f = await unzipFind(u8, (n) => /\.model$/i.test(n)); if (!f) throw new Error('no 3D model inside');
  const xml = new TextDecoder().decode(f.data); const pos = [], idx = [];
  const objs = xml.split(/<object\b/).slice(1);
  for (const o of objs) {
    const base = pos.length / 3;
    for (const m of o.matchAll(/<vertex\s+x="([^"]+)"\s+y="([^"]+)"\s+z="([^"]+)"/g)) pos.push(+m[1], +m[2], +m[3]);
    for (const m of o.matchAll(/<triangle\s+v1="(\d+)"\s+v2="(\d+)"\s+v3="(\d+)"/g)) idx.push(base + +m[1], base + +m[2], base + +m[3]);
  }
  if (!idx.length) throw new Error('3MF has no mesh triangles');
  return { pos: Float64Array.from(pos), idx: Uint32Array.from(idx) };
}

// ---------------- misc UI ----------------
// v0.18.0: the tab's message line (under the dock) in place of the standalone's toast
function toast(msg, cls = '') { const t = $('#ioMsg'); if (!t) return; t.textContent = msg; t.className = 'hint ' + (cls === 'bad' ? 'warnTxt' : cls === 'warn' ? 'warnTxt' : 'okTxt'); }
function bindTips() { /* v0.18.0: the shell's "?" (src/shell/ui.js) reads each data-tip */ }
function bindView() {
  for (const b of $$('#viewBtns button[data-v]')) b.addEventListener('click', () => { viewer.view(b.dataset.v); for (const x of $$('#viewBtns button[data-v]')) x.classList.toggle('active', x === b); }); // v0.18.0
  $('#orthoBtn').addEventListener('click', () => { viewer.setOrtho(!viewer.cam.ortho); $('#orthoBtn').textContent = viewer.cam.ortho ? 'Ortho' : 'Persp'; });
  for (const [k] of Object.entries(state.layers)) { const c = $(`#ly-${k}`); if (!c) continue; c.checked = state.layers[k]; c.addEventListener('change', () => { state.layers[k] = c.checked; applyLayers(); }); }
  $('#explode').addEventListener('input', (e) => { state.explode = +e.target.value; applyExplode(); });
  $('#artic').addEventListener('input', (e) => { state.artic = +e.target.value; applyArtic(); $('#articV').textContent = `${(state.artic * (state.ctx?.tire.articUse || 0)).toFixed(0)}°`; });
  $('#clipOn').addEventListener('change', (e) => { state.clipOn = e.target.checked; viewer.setClip(state.clipOn ? state.clipX : null); });
  $('#clipX').addEventListener('input', (e) => { const c = state.ctx; const t = +e.target.value; state.clipX = c.deck.xR - 10 + t * (c.deck.len + 20); if (state.clipOn) viewer.setClip(state.clipX); });
  for (const b of $$('#tabs .tab')) b.addEventListener('click', () => setTab(b.dataset.tab)); // v0.18.0
  $('#printDrawBtn').addEventListener('click', printDrawing);
  $('#dlSvgBtn').addEventListener('click', () => { const { svg } = drawingSVG(state.model, { title: `${APP_NAME} · ${setId(state.recipe)}`, bg: '#0C1216' }); download(`${setId(state.recipe)}_drawing.svg`, svg, 'image/svg+xml'); });
  viewer.onPick = (id) => { state.sel = id && id.startsWith('p:') && id !== 'p:hits' ? id.slice(2) : null; applySel(); boxToggle(id); weldToggle(id); frameToggle(id); if (!state.sel) updateChecks(); else { const p = state.model.parts.find((q) => q.name === state.sel); const fsMap = { deck: 'deck', rack: 'rack', mounts: 'mounts', boxes: 'extras', stakes: 'extras', rear: 'extras', tpu: 'extras', body: 'deck', cage: 'cage' }; if (p) openFs(fsMap[p.group] || 'deck'); } };
}
// clicking an over-wheel box (or the cut-out where one was) offers Remove / Add right there
function boxToggle(id) {
  const btn = $('#boxBtn'); if (!btn) return;
  btn.hidden = true;
  const m = state.model, r = state.recipe, hit = viewer && viewer.lastHit;
  if (!m || !hit || !id || !id.startsWith('p:deck') || sty(r) === 'service' || r.clr.mode === 'none') return;
  const f = m.features.find((q) => (q.overWheel || q.notch || q.name === 'wheel notch') && hit[0] > q.bb[0] - 2 && hit[0] < q.bb[1] + 2 && hit[1] > Math.min(q.bb[2], q.bb[3]) - 2 && hit[1] < Math.max(q.bb[2], q.bb[3]) + 2);
  if (!f || f.side == null) return;
  const s = f.side, sd = m.ctx.clr.side[s], hasBox = sd.kind === 'box';
  const linked = r.clr.overWheelLink !== false, k = linked || s > 0 ? 'clr.overWheelL' : 'clr.overWheelR';
  btn.textContent = `${hasBox ? 'Remove' : 'Add'} over-wheel box${linked ? 'es' : s > 0 ? ' (left)' : ' (right)'}`;
  const px = viewer.lastPx || [80, 80];
  btn.style.left = `${Math.round(px[0] + 12)}px`; btn.style.top = `${Math.round(px[1] - 14)}px`;
  btn.onclick = () => { btn.hidden = true; set(k, hasBox ? 'none' : 'box'); toast(`${hasBox ? 'Removed' : 'Added'} the over-wheel box${linked ? 'es' : ''}. Undo with Tire clearance → Over-wheel box.`); };
  btn.hidden = false;
}
// v0.6.6: click an under-frame member (deck underside) to remove just that one
function frameMemberAt(m, hit) {
  const c = m.ctx, d = c.deck, fc = c.frmClear; if (!fc || hit[2] > d.plateBot - 0.05 || hit[2] < d.under - 0.5) return null;
  const inB = (bb, x, y, e = 0) => x > bb[0] - e && x < bb[1] + e && y > bb[2] - e && y < bb[3] + e;
  const [x, y] = hit;
  const loc = m.features.find((f) => f.name === 'locator' && inB(f.bb, x, y, 0.3));
  if (loc) return fc.members.find((q) => q.id === `loc.${loc.bb[2] > 0 ? 'L' : 'R'}`);
  const t = c.shk && c.shk.need ? c.shk.wall : 0;
  if (t) for (const o of c.shk.openings) { const [x0, x1, y0, y1] = o.cut; if (inB([x0 - t, x1 + t, y0 - t, y1 + t], x, y, 0.3) && !inB([x0, x1, y0, y1], x, y, -0.3)) return fc.members.find((q) => q.id === `shk.${o.side > 0 ? 'L' : o.side < 0 ? 'R' : 'C'}`); }
  const f = c.frm, sill = Math.abs(Math.abs(y) - c.rail.sillY) < f.sillW / 2 + 0.3;
  const xm = fc.members.find((q) => q.of === 'xmem' && Math.abs(x - q.x) < f.xmemW / 2 + 0.3);
  if (xm && !sill) return xm;
  for (const of of ['sill', 'perim']) { const q = fc.members.find((mm) => mm.of === of && mm.bb && inB(mm.bb, x, y)); if (q && (of !== 'sill' || sill)) return q; }
  return xm || null;
}
function frameToggle(id) {
  const btn = $('#frmBtn'); if (!btn) return; btn.hidden = true;
  const m = state.model, hit = viewer && viewer.lastHit;
  if (!m || !hit || !id || !id.startsWith('p:deck') || ($('#boxBtn') && !$('#boxBtn').hidden) || ($('#weldBtn') && !$('#weldBtn').hidden)) return;
  const mem = frameMemberAt(m, hit); if (!mem) return;
  btn.textContent = `Remove this support (${mem.label})`;
  const px = viewer.lastPx || [80, 80];
  btn.style.left = `${Math.round(px[0] + 12)}px`; btn.style.top = `${Math.round(px[1] + 14)}px`;
  btn.onclick = () => { btn.hidden = true; set('frm.off', [...new Set([...(state.recipe.frm.off || []), mem.id])]); toast(`Removed the ${mem.label}. Frame & mounts → Under-frame lists it, with Restore.`); };
  btn.hidden = false;
}
function renderFrameOff(node) {
  const r = state.recipe, c = state.ctx, list = r.frm.off || [];
  const key = list.join('|'); if (node.dataset.key === key) return; node.dataset.key = key;
  node.innerHTML = '';
  const lab = (id) => { const q = c && c.frmClear && c.frmClear.members.find((mm) => mm.id === id); return q ? q.label : `${id} (not on this deck)`; };
  const box = el('div', { class: 'row' }, el('label', {}, 'Removed supports', qtip('Under-frame members you removed by clicking them in the 3D view (deck underside).')));
  const ctl = el('div', { class: 'ctl', style: 'flex-wrap:wrap;gap:4px' });
  for (const id of list) ctl.append(el('button', { type: 'button', class: 'mini', title: 'Put this one back', onclick: () => set('frm.off', (state.recipe.frm.off || []).filter((q) => q !== id)) }, `↺ ${lab(id)}`));
  ctl.append(el('button', { type: 'button', class: 'mini', onclick: () => set('frm.off', []) }, 'Restore all'));
  box.append(ctl); node.append(box);
}
function bindFiles() {
  $('#importInput').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) importFile(f); e.target.value = ''; });
  $('#cabInput').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) loadCabFile(f); e.target.value = ''; });
  // v0.18.0: the flatbed's guide is a section of the app's Guide (shell header)
  $('#expandAll').addEventListener('click', () => $$('#pbody fieldset').forEach((f) => f.classList.remove('collapsed'))); // v0.18.0
  $('#collapseAll').addEventListener('click', () => $$('#pbody fieldset').forEach((f) => f.classList.add('collapsed')));
  // drag & drop: recipes / 3MF / cab STL
  const view = $('#stage');
  view.addEventListener('dragover', (e) => { e.preventDefault(); $('#drop').hidden = false; });
  view.addEventListener('dragleave', (e) => { if (e.target === view || e.target.id === 'fb-drop') $('#drop').hidden = true; }); // v0.18.0
  view.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); $('#drop').hidden = true; // v0.18.0: not the page's own drop as well
    const f = e.dataTransfer.files[0]; if (!f) return; if (/\.stl$/i.test(f.name)) loadCabFile(f); else importFile(f); });
}

// ---------------- boot ----------------
function boot(st) { // v0.18.0: run by FlatbedApp with the set's flatbed (or none: the default recipe)
  K.wire();
  state.recipe = loadInitial(st); state.ctx = derive(state.recipe);
  buildSteps(); buildPanel(); bindTips(); bindFiles();
  try { viewer = new Viewer($('#gl'), $('#labels')); themeViewer(); /* v0.18.0 */ $('#view3d').append(el('button', { type: 'button', id: 'fb-boxBtn', class: 'floatBtn', hidden: true }), el('button', { type: 'button', id: 'fb-weldBtn', class: 'floatBtn', hidden: true }), el('button', { type: 'button', id: 'fb-frmBtn', class: 'floatBtn', hidden: true })); } catch (e) { $('#view3d').innerHTML = `<div class="nogl">3D view unavailable: ${e.message}. The Drawing and Print plate tabs still work.</div>`; }
  if (viewer) bindView(); else { for (const b of $$('#tabs .tab')) b.addEventListener('click', () => setTab(b.dataset.tab)); } // v0.18.0
  worker = makeWorker();
  refreshPanel(); refreshGhosts(); runBuild();
  window.FBG = { state, viewer, set, setTab, buildModel }; // handy in the console
  fbBooted = true; wireDock(); K.boot(); renderLegend(); refreshBridges(); // v0.18.0
}
// v0.18.0: no self-start; FlatbedApp (flatbed-app.js) calls boot(state)

/* ==================== v0.18.0: the Flatbed tab inside the shell ==================== */
// the design: the recipe as normalizeRecipe gives it (no save time); the view (layers, pose, view tab) is UI state, kept out
function designState() { const r = JSON.parse(JSON.stringify(state.recipe)); r.saved = null; return r; }
function getState() { return designState(); }
const looksLike = (o) => !!o && typeof o === 'object' && !Array.isArray(o) && (o.app === APP_ID || (!!o.veh && !!o.deck && !!o.rack && !!o.mnt));
function applyState(o) {
  if (!looksLike(o)) return false;
  state.recipe = migrated(normalizeRecipe(JSON.parse(JSON.stringify(o))));
  if (fbBooted) { K.quiet(); state.ctx = derive(state.recipe); changed(); }
  return true;
}
function setMode(basic) { K.setMode(!basic); }
function busy() { return !!(state.building || state.pending || state.queued || pdfBusy); }
function shown() { if (!fbBooted) return; if (viewer) viewer.dirty = true; refreshPanel(); refreshBridges(); if (!state.model && !state.building) runBuild(); }

/* the 3D view in the theme's colours (Classic colours go through Theme.tc; exports never change) */
function themeViewer() {
  if (!viewer) return;
  viewer.bg = hexToRgb(TC('#0C1216'));
  for (const f of ['setMesh', 'setLines', 'setPoints']) {
    if (viewer['_fb_' + f]) continue; const g = viewer[f].bind(viewer); viewer['_fb_' + f] = g;
    viewer[f] = (id, m, o = {}) => g(id, m, o && typeof o.color === 'string' ? { ...o, color: TC(o.color) } : o);
  }
  viewer.dirty = true;
}
function renderLegend() {
  const L = $('#legend'); if (!L) return;
  const items = [['deck', 'Deck'], ['rack', 'Rack'], ['boxes', 'Boxes'], ['mounts', 'Mounts'], ['body', 'Body'], ['stakes', 'Stakes'], ['rear', 'Rear'], ['cage', 'Cage']];
  L.innerHTML = items.map(([g, n]) => `<span><i style="background:${PC((GROUPS[g] || {}).color || '#999')}"></i>${n}</span>`).join('') + `<span><i style="background:${TC('#E0604B')}"></i>Hits tire</span>`;
}
window.addEventListener('themechange', () => { if (!fbBooted) return; renderLegend(); if (!viewer) return; viewer.bg = hexToRgb(TC('#0C1216')); refreshGhosts(); if (state.model) showModel(); viewer.dirty = true; });

/* after each build: the file names, the dock, the PDF for the set's ZIP (made ahead, so the ZIP can be put together at once) */
let pdfBusy = false, pdfCache = null;
function afterBuild() { K.after(); refreshBridges(); if ($('#inZip') && $('#inZip').checked && state.recipe.exp.pdf !== false) preparePdf(); }
async function preparePdf() {
  const key = state.modelKey; if (!state.model || pdfBusy || (pdfCache && pdfCache.key === key)) return;
  pdfBusy = true;
  try { const m = exportModel(), id = setId(state.recipe); const pdf = await makePDF(m, id, linkOf()); pdfCache = { key, name: `${id}_measurements.pdf`, bytes: pdf.bytes }; }
  catch (e) { console.warn('flatbed PDF', e); pdfCache = null; }
  finally { pdfBusy = false; if (pdfCache && pdfCache.key !== state.modelKey) preparePdf(); }
}
const linkOf = () => designLink(String(location.href), state.recipe);
// the parts as exported: the current build (rebuilt here when the design moved on since), with full weld ripples
function exportModel() {
  const key = JSON.stringify(state.recipe);
  let m = state.model && state.modelKey === key ? state.model : null;
  if (!m) { m = buildModel(JSON.parse(key)); }
  if (state.recipe.weld.on && state.recipe.weld.preview !== 'full' && !m.fullWelds) { m = buildModel(JSON.parse(key), { fullWelds: true }); m.fullWelds = true; }
  return m;
}
const enc = (t) => new TextEncoder().encode(t);
// the set's ZIP: every STL (and weld STL), the measurement PDF when it is on and made; namesOnly: the names alone
function files(namesOnly) {
  const m = namesOnly ? state.model : exportModel(); if (!m) return [];
  const id = setId(state.recipe), out = [];
  for (const it of printItems(m)) {
    const n = partFileName(id, it.part, m);
    out.push({ name: n, data: namesOnly ? null : stlBinary(it.mesh, it.part.label), part: 'flatbed', kind: 'stl' });
    if (it.welds) out.push({ name: n.replace(/\.stl$/, '_welds.stl'), data: namesOnly ? null : stlBinary(it.welds, it.part.label + ' welds'), part: 'flatbed', kind: 'stl' });
  }
  if (state.recipe.exp.pdf !== false) {
    if (namesOnly) out.push({ name: `${id}_measurements.pdf`, part: 'flatbed', kind: 'pdf' });
    else if (pdfCache && pdfCache.key === state.modelKey && state.modelKey === JSON.stringify(state.recipe)) out.push({ name: pdfCache.name, data: pdfCache.bytes, part: 'flatbed', kind: 'pdf' });
  }
  return out;
}
function bomLines() {
  const m = exportModel(), id = setId(state.recipe), d = m.ctx.deck;
  const bad = m.checks.filter((c) => c.level === 'bad');
  const L = [`  Flatbed ${id} (${STYLE_LABELS[sty(state.recipe)] || 'Flatbed'}): deck ${f1(d.len)} × ${f1(d.w)} mm, top ${f1(d.topZ)} mm above the ground, ${m.parts.length} part${m.parts.length === 1 ? '' : 's'}, about ${f1(m.metrics.mass)} g`];
  if (bad.length) L.push(`  Fix before printing: ${bad.map((c) => c.msg.replace(/<[^>]+>/g, '')).join(' · ')}`);
  bomText(m, id, linkOf()).split('\n').forEach((t) => { if (t.trim()) L.push('    ' + t); });
  return L;
}
function exportFile(kind) {
  if (kind === 'svg') { const { svg } = drawingSVG(state.model, { title: `${APP_NAME} · ${setId(state.recipe)}`, bg: '#0C1216' }); return download(`${setId(state.recipe)}_drawing.svg`, svg, 'image/svg+xml'); }
  if (kind === 'print') return printDrawing();
  if (kind === 'profile') return exportProfile();
  return doExport(kind || 'zip');
}
// a .3mf this tab (or the standalone) wrote: its recipe
async function recipeFrom3mf(buf) {
  const f = await unzipFind(buf instanceof Uint8Array ? buf : new Uint8Array(buf), (n) => /recipe\.json$/i.test(n));
  if (!f) throw new Error('No flatbed recipe inside that 3MF.');
  return readDesign(new TextDecoder().decode(f.data));
}
function rearBumperOn(r) { r = r || state.recipe; return !!(r && r.rear && r.rear.bumper && r.rear.bumper !== 'none'); }

/* the dock: Reset with Undo, the main export (the STL ZIP) */
function doReset() {
  K.undoable('Reset the flatbed to the default work flatbed (313).', () => { state.recipe = freshRecipe(); });
  changed();
}

/* bridges (D7): the other tabs' truck numbers, as tools with Undo; the tabs don't share them on their own */
const num0 = (f) => { try { const v = +f(); return v > 0 ? v : null; } catch (_) { return null; } };
const skidRails = () => { try { const s = SkidApp.readP(); return +s.widY > 0 && +s.railThk > 0 ? { inside: +s.widY, t: +s.railThk } : null; } catch (_) { return null; } };
const frontWb = () => num0(() => BumperApp.getState().bpWheelbase);
// v0.64.0: the chassis preset for the rails the bumpers sit on
const FRAME_OF = { std73: 'fp73', fwd: 'fskid' };
const frontFrameKey = () => { try { return FRAME_OF[BumperApp.getState().bpRails] || null; } catch (_) { return null; } };
function useFrame() { const k = frontFrameKey(); if (!k) return; K.undoable(`Chassis from the Front bumper tab: ${PRESETS.chassis[k].label}.`, () => applyChassisPreset(k)); changed(); refreshBridges(); }
const rearTire = () => num0(() => RearBumperApp.getState().rbTireD);
function bridgeRow() {
  const b = (id, label, title, fn) => el('button', { type: 'button', class: 'mini', id: 'fb-' + id, title, onclick: fn }, label);
  return el('div', { class: 'row btnrow fbBridges' },
    b('useRails', 'Use the Skid tab\'s rails', 'Copies the Skid tab\'s rail spacing and thickness here (with Undo).', useRails),
    b('useFrame', 'Use the Front bumper tab\'s rails', 'Picks the chassis preset for the rails on the Front bumper tab, with its tab holes, reliefs and shock tower holes (with Undo).', useFrame), // v0.64.0
    b('useWb', 'Use the Front bumper tab\'s wheelbase', 'Copies the Front bumper tab\'s wheelbase here (with Undo).', useWb),
    b('useTire', 'Use the Rear bumper tab\'s tire Ø', 'Copies the Rear bumper tab\'s tire diameter here (with Undo).', useTire),
    b('useSliders', 'Use the Sliders tab', 'Takes the rails, wheelbase, rear overhang, body rocker line and the slider envelope from the Skid and Sliders tabs (with Undo).', useSliders));
}
function refreshBridges() {
  const r = state.recipe; if (!r) return;
  const rl = skidRails(), w = frontWb(), set1 = (id, txt, off) => { const e = $('#' + id); if (e) { e.textContent = txt; e.disabled = !!off; } };
  set1('useRails', `Use the Skid tab's rails${rl ? ` (${+rl.inside.toFixed(2)} / ${+rl.t.toFixed(2)})` : ''}`, !rl || (Math.abs(rl.inside - r.rail.inside) < 1e-9 && Math.abs(rl.t - r.rail.t) < 1e-9));
  { const fk = frontFrameKey(); set1('useFrame', `Use the Front bumper tab's rails${fk ? ` (${PRESETS.chassis[fk].label})` : ''}`, !fk || fk === r.veh.preset); } // v0.64.0
  set1('useWb', `Use the Front bumper tab's wheelbase${w ? ` (${+w.toFixed(1)})` : ''}`, !w || Math.abs(w - r.veh.wb) < 1e-9);
}
function useNumbers(msg, fn) { K.undoable(msg, () => { fn(state.recipe); customFrame(); }); changed(); refreshBridges(); }
function useRails() { const rl = skidRails(); if (!rl) return; useNumbers(`Rails from the Skid tab: ${rl.inside} mm inside, ${rl.t} mm thick.`, (r) => { r.rail.inside = rl.inside; r.rail.t = rl.t; }); }
function useWb() { const w = frontWb(); if (!w) return; useNumbers(`Wheelbase from the Front bumper tab: ${state.recipe.veh.wb} → ${w} mm.`, (r) => { r.veh.wb = w; }); }
function useTire() { const d = rearTire(); if (!d) return; K.undoable(`Tire diameter from the Rear bumper tab: ${state.recipe.veh.tireDia} → ${d} mm.`, () => { state.recipe.veh.tireDia = d; state.recipe.veh.tire = ''; }); changed(); }
function useSliders() {
  let link = null; try { link = '#cfg=' + encodeRecipe({ v: 1, slider: SliderApp.getState(), skid: SkidApp.getState() }); } catch (e) { toast('The Skid and Sliders tabs can\'t be read: ' + e.message, 'bad'); return; }
  takeSliderLink(link, 'the Skid and Sliders tabs');
}
function takeSliderLink(link, from) {
  let next; try { next = fromSliderLink(link, state.recipe); } catch (e) { toast(e.message, 'bad'); return false; }
  K.undoable(`Rails, wheelbase, rear overhang and body rocker line taken from ${from}${next.slider && next.slider.on ? ', and the slider envelope is on (Frame & mounts → Rock sliders)' : ''}.`, () => { state.recipe = next; });
  changed(); return true;
}
// F1: a pasted link may be the app's own compressed one (#z=); it is unpacked here, then read by the core as before
async function useSliderLink(text) {
  let t = String(text || '').trim();
  if (/[#&]?z=[A-Za-z0-9_-]+/.test(t) && !/cfg=/.test(t) && typeof Shell !== 'undefined' && Shell.decodeAnyAsync) {
    const d = await Shell.decodeAnyAsync(t);
    if (!d || d.kind !== 'combined' || !(d.o.slider || d.o.skid)) { toast('That link has no slider or skid in it.', 'bad'); return false; }
    t = '#cfg=' + encodeRecipe({ v: 1, slider: d.o.slider || {}, skid: d.o.skid || {} });
  }
  return takeSliderLink(t, 'the link');
}
// D10: the standalone's last design in this browser (the same origin only: a page opened from disk)
function lastStandaloneRow() {
  let has = false; try { has = !!K.store.get(LS); } catch (_) {}
  if (!has) return null;
  return el('div', { class: 'row btnrow' }, el('button', { type: 'button', class: 'mini', id: 'fb-openLast', title: 'The flatbed the standalone Flatbed Generator last showed in this browser (with Undo).', onclick: () => {
    let r = null; try { r = normalizeRecipe(readDesign(K.store.get(LS))); } catch (e) { toast('The standalone\'s last flatbed can\'t be read.', 'bad'); return; }
    K.undoable(`Opened "${r.name || 'flatbed'}", the standalone's last flatbed in this browser.`, () => { state.recipe = r; }); changed();
  } }, 'Open your last flatbed from the standalone'));
}

/* the dock's buttons */
function wireDock() {
  const rb = $('#reset'); if (rb) rb.addEventListener('click', doReset);
  const dl = $('#dl'); if (dl) dl.addEventListener('click', () => exportFile('zip'));
}
// for the tests: build a recipe here exactly as the standalone does (no worker, no UI)
const _test = { state, buildModel, setId, partFileName, stlBinary, printItems, bomText, normalizeRecipe, defaultRecipe, files, exportModel, recipeFrom3mf,
  set: (k, v) => set(k, v), setRecipe: (r) => { state.recipe = normalizeRecipe(r); changed(); }, viewer: () => viewer };

export const FB_UI = { boot, getState, designState, applyState, looksLike, files, bomLines, exportFile, setMode, shown, busy, supports, wireDock,
  tag: () => K.tag(), K, focusControl: (id) => K.focusControl(id), setInZipBox: (v) => { K.setInZipBox(v); if (v) afterBuild(); }, recipeFrom3mf, rearBumperOn, gateOf, refresh: () => { refreshPanel(); refreshBridges(); }, _test };
