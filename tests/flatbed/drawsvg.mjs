// v0.6.4: the Drawing tab SVG is byte-identical after the display-list refactor (hashes recorded from v0.6.3).
// `node test/drawsvg.mjs` compares; the recipes are fixed below.
// v0.20.0: svc re-recorded (its ladder rack's rear crossbar now sits between the rails; Service_Body_Enclosed_Tailgate_Ladder_Spec.md §3.5).
// v0.36.0: weldDraw re-recorded (the headache rack's bars, and their weld lines, sit flush with its front face; Headache_Rack_Prints_Flat_Spec.md H1).
// v0.41.0: fp73 re-recorded (its rail is 12 tall and its shock tower ends 31 above it; Rail_Measurements_and_Presets_Spec.md R3).
// v0.47.0: fp73 re-recorded (its wheel tub roof is 2.8 taller, so the tire clears it by the full gap, and its bumper's ends are raised; Flatbed_On_Rails_and_Bed_Sizes_Spec.md).
// v0.58.0: link re-recorded (its rail channels start 2 mm further forward, behind the closed rear wall; compared line by line with v0.57.0).
import fs from 'fs'; import crypto from 'crypto';
import { K } from './oldmount.mjs'; // v0.56.0: recorded on rail saddles
import { buildModel } from '../../src/flatbed/assemble.js';
import { drawingSVG } from '../../src/flatbed/drawing.js';
const recs = {};
recs.default = K.defaultRecipe();
const a = K.defaultRecipe(); a.clr.mode = 'notch'; a.weld.on = true; a.weld.draw = true; a.rack.style = 'window'; recs.weldDraw = a;
const b = K.defaultRecipe(); K.applyChassis(b, 'fp73', { bed: true }); b.cage.on = true; b.shk.on = true; b.mnt.adj.mode = 'grid'; recs.fp73 = b;
recs.link = K.normalizeRecipe(K.decodeRecipe(fs.readFileSync(new URL('./fixtures/tabframe-long-default.link.txt', import.meta.url), 'utf8').trim()));
const d = K.defaultRecipe(); d.body.style = 'service'; d.slider.on = true; d.keepouts.push({ name: 'k', pos: [-300, 30, 80], size: [20, 20, 20], mirror: true }); recs.svc = K.applyStyle(d, 'service').recipe; Object.assign(recs.svc.deck, { rearOH: 40 }); recs.svc.ladder.on = true; /* v0.36.1: as the card was when this was recorded */
const e = K.defaultRecipe(); e.deck.len = 250; e.mnt.adj.mode = 'inline'; e.rear.flapL.on = true; recs.long = e;
const want = JSON.parse(fs.readFileSync(new URL('./fixtures/drawsvg.json', import.meta.url), 'utf8')); let bad = 0;
for (const [k, r] of Object.entries(recs)) {
  const svg = drawingSVG(buildModel(r, { clearance: false }), { title: 'T' }).svg;
  const h = crypto.createHash('sha256').update(svg).digest('hex').slice(0, 16) + ':' + svg.length;
  if (h !== want[k]) { bad++; console.log(`DIFF ${k}: ${want[k]} → ${h}`); } else console.log(`ok   ${k}`);
}
console.log(bad ? `${bad} drawing(s) changed` : 'Drawing tab SVG unchanged');
process.exit(bad ? 1 : 0);
