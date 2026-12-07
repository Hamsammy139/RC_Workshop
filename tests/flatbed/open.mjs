// List open edges of non-watertight parts for the saved repro recipe + overrides
import fs from 'fs'; import os from 'os'; import path from 'path';
import { buildModel } from '../../src/flatbed/assemble.js';
const r = JSON.parse(fs.readFileSync(path.join(os.tmpdir(), 'flatbed-repro.json'), 'utf8'));
for (const [k, v] of Object.entries(JSON.parse(process.argv[2] || '{}'))) { const ks = k.split('.'); let a = r; for (let i = 0; i < ks.length - 1; i++) a = a[ks[i]]; a[ks[ks.length - 1]] = v; }
const m = buildModel(r, { clearance: false, texture: false });
for (const p of m.parts) if (!p.watertight) {
  const { pos, idx } = p.mesh; const E = new Map(); const K = 4194304;
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = idx[t + e], b = idx[t + (e + 1) % 3]; E.set(a * K + b, (E.get(a * K + b) || 0) + 1); }
  const P = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]].map((v) => v.toFixed(3)).join(',');
  let n = 0; console.log(p.name);
  for (const [k, c] of E) { const a = Math.floor(k / K), b = k % K; if ((E.get(b * K + a) || 0) !== c && n++ < 12) console.log('  ', c, E.get(b * K + a) || 0, P(a), '->', P(b)); }
}
console.log(JSON.stringify(m.ctx.rack && { x0: m.ctx.rack.x0, x1: m.ctx.rack.x1, z0: m.ctx.rack.z0, zTop: m.ctx.rack.zTop, P: m.ctx.rack.P, w: m.ctx.rack.w }));
