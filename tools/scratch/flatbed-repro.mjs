// Rebuild one fuzz case and list its open edges: node test/repro.mjs <seed> <index>
import fs from 'fs';
import os from 'os';
import path from 'path';
import { buildModel } from '../../src/flatbed/assemble.js';
import { defaultRecipe, applyStyle, applyChassis, defaultTab, randomizeCage, setMeasured, defaultSlider } from '../../src/flatbed/kernel.js';
import { CAGE_STYLES } from '../../src/flatbed/cage.js';
const [seedv, target] = [+process.argv[2], +process.argv[3]];
const src = fs.readFileSync(new URL('../../tests/flatbed/watertight.mjs', import.meta.url), 'utf8');
let body = src.slice(src.indexOf('let seed'), src.indexOf('  const t = Date.now();'));
body = body.replace("let seed = +(process.argv[2] || 1); const N = +(process.argv[3] || 40);", `let seed = ${seedv}; const N = 999;`);
const fn = new Function('defaultRecipe', 'applyStyle', 'applyChassis', 'defaultTab', 'randomizeCage', 'CAGE_STYLES', 'setMeasured', 'defaultSlider', body.replace('for (let i = 0; i < N; i++) {', `const out = []; for (let i = 0; i <= ${target}; i++) {`) + '\n out.push(r); }\n return out;');
const r = fn(defaultRecipe, applyStyle, applyChassis, defaultTab, randomizeCage, CAGE_STYLES, setMeasured, defaultSlider)[target];
fs.writeFileSync(path.join(os.tmpdir(), 'flatbed-repro.json'), JSON.stringify(r)); // the failing recipe, for loading into the app
for (const tex of [false, true]) {
  const m = buildModel(r, { clearance: false, texture: tex });
  for (const p of m.parts) if (!p.watertight) {
    const { pos, idx } = p.mesh; const E = new Map(); const K = 4194304;
    for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = idx[t + e], b = idx[t + (e + 1) % 3]; E.set(a * K + b, (E.get(a * K + b) || 0) + 1); }
    const P = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]].map((v) => v.toFixed(3)).join(',');
    let n = 0; console.log(`texture ${tex}: ${p.name} open`);
    for (const [k, c] of E) { const a = Math.floor(k / K), b = k % K; if ((E.get(b * K + a) || 0) !== c && n++ < 8) console.log('  ', c, E.get(b * K + a) || 0, P(a), '->', P(b)); }
  }
}
