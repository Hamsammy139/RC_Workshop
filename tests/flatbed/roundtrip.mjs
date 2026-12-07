// Round-trips: design link, recipe normalisation, 3MF recipe embed, Body Fitter + slider imports.
// Run: node test/roundtrip.mjs
import fs from 'fs';
import { defaultRecipe, normalizeRecipe, encodeRecipe, decodeRecipe, fromBodyFitter, fromSliderLink, derive, fromVehicleProfile, toVehicleProfile, setMeasured, applyChassis } from '../../src/flatbed/kernel.js';
import { make3MF, unzipFind, zipStore } from '../../src/flatbed/export.js';
let fail = 0; const ok = (name, cond, extra = '') => { if (!cond) fail++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${name} ${extra}`); };
const r = defaultRecipe(); r.name = 'test ünïcode ×'; r.boxes.push({ type: 'lowside', x: 120, len: 50, h: 18, w: 22, side: 'left', door: 'panel', diamond: true, hollow: true, attach: 'separate' });
ok('design link round-trip', JSON.stringify(decodeRecipe(encodeRecipe(r))) === JSON.stringify(r));
ok('normalize is idempotent', JSON.stringify(normalizeRecipe(normalizeRecipe(r))) === JSON.stringify(normalizeRecipe(r)));
ok('normalize drops unknown keys', !('bogus' in normalizeRecipe({ ...r, bogus: 1 })));
const z = make3MF([{ name: 'cube', mesh: { pos: Float64Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]), idx: Uint32Array.from([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]) }, color: '#35A7E0', offset: [0, 0] }], r);
const f = await unzipFind(z, (n) => /recipe\.json$/.test(n));
ok('3MF embeds the recipe', f && JSON.parse(new TextDecoder().decode(f.data)).name === r.name);
const z2 = zipStore([{ name: 'a.txt', data: 'hello' }]); const g = await unzipFind(z2, (n) => n === 'a.txt');
ok('zip store round-trip', new TextDecoder().decode(g.data) === 'hello');
const bf = JSON.parse(fs.readFileSync(new URL('./fixtures/body-fitter.recipe.json', import.meta.url)));
const r2 = fromBodyFitter(bf, defaultRecipe());
ok('Body Fitter import: WB 313', r2.veh.wb === 313); ok('Body Fitter import: track 222', r2.veh.track === 222); ok('Body Fitter import: tire 120.7', r2.veh.tireDia === 120.7);
ok('Body Fitter import keeps rails 78/2.5', r2.rail.inside === 78 && r2.rail.t === 2.5);
ok('Body Fitter cut → keep-out', r2.keepouts.length === 1 && r2.keepouts[0].mirror === true, JSON.stringify(r2.keepouts[0]));
const c2 = derive(r2); ok('keep-out mirrored into 2 boxes', c2.keepouts.length === 2);
const link = 'file:///x/rock_slider_skid_designer.html#cfg=' + Buffer.from(JSON.stringify({ v: 1, skid: { railThk: '2.5' }, slider: { railSpacing: '78', wheelbase: '313', rearOverhang: '40' } })).toString('base64');
const r3 = fromSliderLink(link, { ...defaultRecipe(), rail: { ...defaultRecipe().rail, inside: 70, t: 4 } });
ok('slider link import sets 78 / 2.5', r3.rail.inside === 78 && r3.rail.t === 2.5);
// v0.1 recipes map onto v0.2 keys
const old = JSON.parse(JSON.stringify(defaultRecipe())); delete old.clr.boxLenFwd; delete old.clr.boxLenAft; old.clr.boxLen = 32; delete old.rear.flapL; delete old.rear.flapR; delete old.rear.flapLink; old.rear.mudflaps = true;
const n1 = normalizeRecipe(old);
ok('v0.1 boxLen → both box lengths', n1.clr.boxLenFwd === 32 && n1.clr.boxLenAft === 32);
ok('v0.1 mudflaps → left flap on, linked', n1.rear.flapL.on === true && n1.rear.flapLink === true);
ok('v0.2 recipe link round-trip', JSON.stringify(decodeRecipe(encodeRecipe(n1))) === JSON.stringify(n1));
// v0.3: style, per-side boxes and hidden bolts survive the design link; a v0.2 recipe loads as a plain flatbed
const { applyStyle } = await import('../../src/flatbed/kernel.js');
const v3 = applyStyle(defaultRecipe(), 'skirted').recipe; v3.skirt.wMode = 'tires'; v3.clr.overWheelL = 'box'; v3.clr.overWheelLink = false; v3.clr.overWheelR = 'none'; v3.rack.attach = 'both'; v3.rack.hiddenFix = 'insert';
ok('v0.3 recipe link round-trip', JSON.stringify(decodeRecipe(encodeRecipe(v3))) === JSON.stringify(normalizeRecipe(v3)));
const v2r = JSON.parse(JSON.stringify(defaultRecipe())); for (const k of ['body', 'skirt', 'svc', 'ladder', 'stakeBody', 'dump']) delete v2r[k];
const n2 = normalizeRecipe(v2r);
ok('v0.2 recipe loads as a flatbed with v0.2 behaviour', n2.body.style === 'flatbed' && n2.clr.overWheelL === 'auto' && n2.rack.attach === 'bolts' && n2.skirt.on === false && n2.ladder.on === false);
// v0.4: weld settings and rear-corner choice survive the design link; a v0.3 recipe loads with welds off, wrapped corners
const v4 = JSON.parse(JSON.stringify(v3)); v4.weld.on = true; v4.weld.look = 'custom'; v4.weld.skill = 0.35; v4.weld.seed = 77; v4.weld.process = 'stick'; v4.weld.groups.rack.skill = 0.9; v4.weld.off = ['deck.lip']; v4.weld.export = 'separate'; v4.skirt.rearCorners = 'lap';
ok('v0.4 recipe link round-trip', JSON.stringify(decodeRecipe(encodeRecipe(normalizeRecipe(v4)))) === JSON.stringify(normalizeRecipe(v4)));
const v3r = JSON.parse(JSON.stringify(v3)); delete v3r.weld; delete v3r.skirt.rearCorners; delete v3r.skirt.wrapMax;
const n3 = normalizeRecipe(v3r);
ok('v0.3 recipe loads with welds off and wrapped rear corners', n3.weld.on === false && n3.skirt.rearCorners === 'wrap' && n3.skirt.wrapMax === 80);
const { setId } = await import('../../src/flatbed/export.js');
ok('v0.3 recipes keep their file-name set id', setId(normalizeRecipe(v3r)) === setId(v3r));
// separate weld export: 3MF component objects, beads in their own STL
const { buildModel } = await import('../../src/flatbed/assemble.js');
const { printItems } = await import('../../src/flatbed/export.js');
const rw = defaultRecipe(); rw.weld.on = true; rw.weld.export = 'separate';
const mw = buildModel(rw, { clearance: false, fullWelds: true });
const items = printItems(mw), withW = items.filter((it) => it.welds);
ok('separate export: beads come out as their own meshes', withW.length >= 2 && withW.every((it) => it.welds.idx.length > 0));
const z3 = make3MF(items.map((it, k) => ({ name: 'p' + k, mesh: it.mesh, welds: it.welds, color: it.color, offset: [k * 300, 0] })), rw);
const model = new TextDecoder().decode((await unzipFind(z3, (n) => n === '3D/3dmodel.model')).data);
ok('separate export: 3MF has component objects', (model.match(/<components>/g) || []).length === withW.length);
// ---- v0.6: vehicle profile, measured frame values, new blocks in the design link ----
{
  const pf = JSON.parse(fs.readFileSync(new URL('./fixtures/vehicle-profile.json', import.meta.url)));
  const rv = fromVehicleProfile(pf, defaultRecipe()), cv = derive(rv);
  ok('profile → WB 317.5, rails 73 / 3, frame fp73', rv.veh.wb === 317.5 && rv.rail.inside === 73 && rv.rail.t === 3 && rv.veh.preset === 'fp73');
  ok('profile → measured tab position 190, tabs seated', cv.tab && cv.tab.at === 190 && rv.mnt.style === 'inboard');
  ok('profile → track, frame top, rail height, rocker', rv.veh.track === 196 && rv.rail.top === 58 && rv.rail.h === 24 && rv.body.rockerZ === 47);
  ok('profile → keep-out kept and mirrored', rv.keepouts.length === 1 && cv.keepouts.length === 2);
  ok('profile import leaves deck, body style and print alone', rv.deck.w === 196 && rv.body.style === 'flatbed' && rv.print.printer === 'P2S');
  const back = toVehicleProfile(rv, { mass: 150, cg: [-250, 0, 98] }, pf);
  ok('profile round-trip: owned blocks identical', JSON.stringify([back.chassis, back.rails, back.tires, back.susp, back.body]) === JSON.stringify([pf.chassis, pf.rails, pf.tires, pf.susp, pf.body]));
  ok('profile round-trip: measured values identical', JSON.stringify(back.frame.meas) === JSON.stringify(pf.frame.meas));
  ok('profile round-trip: unknown block survives', back.linkCalc && back.linkCalc.antiSquat === 60);
  ok('profile: other apps\' loads kept, the bed\'s load added', back.loads.length === 2 && back.loads.some((l) => l.src === 'battery') && back.loads.some((l) => l.src === 'flatbed' && l.mass === 150 && l.cg[0] === 67.5));
  ok('profile: rails owned by the frame preset', back.owners.rails === 'frame');
  const r6 = defaultRecipe(); applyChassis(r6, 'fp71l'); setMeasured(r6, 'railT', 3.1); r6.comp.on = true; r6.comp.notes = 'club rules'; r6.slider.on = true; r6.body.rockerZ = 50;
  const r6n = normalizeRecipe(r6);
  ok('v0.6 design link round-trip', JSON.stringify(normalizeRecipe(decodeRecipe(encodeRecipe(r6n)))) === JSON.stringify(r6n));
  ok('v0.5 recipe (no v0.6 blocks) loads with them off', (() => { const o = JSON.parse(JSON.stringify(defaultRecipe())); delete o.frame; delete o.slider; delete o.comp; delete o.body.rockerZ; const n = normalizeRecipe(o); return !n.slider.on && !n.comp.on && n.body.rockerZ === null && Object.keys(n.frame.meas).length === 0; })());
}
console.log(fail ? `${fail} FAILED` : 'all round-trips pass'); process.exit(fail ? 1 : 0);
