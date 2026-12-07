// Rebuild the saved repro recipe with overrides: node test/rr.mjs '{"rack.attach":"bolts"}'
import fs from 'fs'; import os from 'os'; import path from 'path';
import { buildModel } from '../../src/flatbed/assemble.js';
const r = JSON.parse(fs.readFileSync(path.join(os.tmpdir(), 'flatbed-repro.json'), 'utf8'));
for (const [k, v] of Object.entries(JSON.parse(process.argv[2] || '{}'))) { const ks = k.split('.'); let a = r; for (let i = 0; i < ks.length - 1; i++) a = a[ks[i]]; a[ks[ks.length - 1]] = v; }
const m = buildModel(r, { clearance: false, texture: false });
console.log(m.parts.filter((p) => !p.watertight).map((p) => p.name).join(' ') || 'all watertight');
