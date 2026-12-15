// Quick build of the default recipe with JSON overrides: node test/try.mjs '{"rack.attach":"hidden"}' [style]
// CHASSIS=fp73 applies a chassis preset first (BED=1 also takes its reference bed size).
import { buildModel } from '../../src/flatbed/assemble.js';
import { defaultRecipe, applyStyle, applyChassis } from '../../src/flatbed/kernel.js';
let r = defaultRecipe();
if (process.env.CHASSIS) applyChassis(r, process.env.CHASSIS, { bed: process.env.BED === '1' });
if (process.argv[3]) r = applyStyle(r, process.argv[3]).recipe;
const ov = JSON.parse(process.argv[2] || '{}');
for (const [k, v] of Object.entries(ov)) { const ks = k.split('.'); let a = r; for (let i = 0; i < ks.length - 1; i++) a = a[ks[i]]; a[ks[ks.length - 1]] = v; }
const t = Date.now(); const m = buildModel(r, { clearance: process.env.CLR === '1' });
console.log(`${Date.now() - t} ms`);
for (const p of m.parts) console.log(`  ${p.name.padEnd(22)} ${p.watertight ? 'wt' : 'OPEN'} vol ${p.props.volume.toFixed(0)} size ${p.printSize.map((v) => v.toFixed(0)).join('x')} ${p.ori} ${p.grams.toFixed(0)}g`);
for (const c of m.checks) if (c.level !== 'ok' || /hidden|Tire|Depart/.test(c.msg)) console.log(`  [${c.level}] ${c.msg}`);
if (process.env.BOM) for (const b of m.bom) console.log('  bom', JSON.stringify(b));
