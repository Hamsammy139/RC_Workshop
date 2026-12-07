// v0.5.1 foot check on the built meshes. Run: node test/feetmesh.mjs [count] [seed]
// Geometric proof on built meshes: each cage foot stands on flat deck (nothing else under/around its boss), and the
// column under it for the M3 head is empty (spot-faced), and it is not over a frame rail.
import * as K from '../../src/flatbed/kernel.js';
import { buildModel } from '../../src/flatbed/assemble.js';
import { rng, CAGE_FOOT } from '../../src/flatbed/cage.js';
import fs from 'fs';
function hitsZ(mesh, x, y) {
  const P = mesh.pos, I = mesh.idx, out = [];
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const ax = P[a], ay = P[a + 1], bx = P[b], by = P[b + 1], cx = P[c], cy = P[c + 1];
    if (x < Math.min(ax, bx, cx) || x > Math.max(ax, bx, cx) || y < Math.min(ay, by, cy) || y > Math.max(ay, by, cy)) continue;
    const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(d) < 1e-12) continue;
    const l1 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, l2 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d, l3 = 1 - l1 - l2;
    if (l1 < -1e-9 || l2 < -1e-9 || l3 < -1e-9) continue;
    out.push(l1 * P[a + 2] + l2 * P[b + 2] + l3 * P[c + 2]);
  }
  return out;
}
export function geoCheck(m) {
  const ctx = m.ctx, d = ctx.deck, cg = ctx.cage, probs = [];
  const parts = m.parts.filter((p) => p.part !== 'cage');
  cg.feetW.forEach((f, k) => {
    const R = cg.bosses.fr[k], hR = CAGE_FOOT.headR;
    const pts = [[0, 0]]; for (const rr of [0.5, 1]) for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * Math.PI + rr; pts.push([rr * Math.cos(a), rr * Math.sin(a)]); }
    for (const [u, v] of pts.slice(1)) { // (the centre is the clearance hole)
      const x = f[0] + u * (R - 0.15), y = f[1] + v * (R - 0.15);
      let deckTop = -Infinity, above = null;
      for (const p of parts) for (const z of hitsZ(p.plain, x, y)) { if (p.part === 'deck') deckTop = Math.max(deckTop, z); if (z > d.topZ + 0.7) above = p.part + '@' + z.toFixed(1); }
      if (deckTop < d.topZ - 0.6) { probs.push(`foot ${k}: no deck top under boss at (${x.toFixed(1)},${y.toFixed(1)}) top=${deckTop.toFixed(2)}`); break; }
      if (above) { probs.push(`foot ${k}: ${above} stands over the boss at (${x.toFixed(1)},${y.toFixed(1)})`); break; }
    }
    for (const [u, v] of pts) {
      const x = f[0] + u * (hR - 0.3), y = f[1] + v * (hR - 0.3);
      let low = null;
      for (const p of parts) for (const z of hitsZ(p.plain, x, y)) if (z < d.plateBot + 0.2) low = p.part + '@' + z.toFixed(2);
      if (low) { probs.push(`foot ${k}: ${low} blocks the screw column at (${x.toFixed(1)},${y.toFixed(1)})`); break; }
    }
    const ay = Math.abs(f[1]); if (ay + hR > ctx.rail.inside / 2 - 0.01 && ay - hR < ctx.rail.outside / 2 + 0.01) probs.push(`foot ${k}: head over the frame rail`);
  });
  return probs;
}
if (process.argv[1].endsWith('feetmesh.mjs')) {
  const N = +process.argv[2] || 20, s0 = +process.argv[3] || 7; let nbad = 0;
  const user = [K.normalizeRecipe(K.decodeRecipe(fs.readFileSync(new URL('./fixtures/cage-notch-tower.link.txt', import.meta.url), 'utf8').trim()))]; // the reported link first
  const recipes = [...user];
  for (let i = 0; i < N; i++) {
    const R = rng(s0 * 1000 + i), pick = (a) => a[Math.floor(R() * a.length)], r = K.defaultRecipe();
    const ch = pick(['313', 'fp73', 'fp71l', null]); if (ch) K.applyChassis(r, ch, { bed: R() < 0.5 });
    r.clr.mode = pick(['notch', 'notch', 'tubs', 'flat', 'fenders']); r.clr.overWheelL = pick(['auto', 'none', 'box']);
    r.deck.len = 140 + Math.round(R() * 140); r.deck.rearOH = Math.round(R() * 90); r.deck.surface = pick(['planks', 'smooth', 'diamond']);
    r.stakes.pockets = R() < 0.5; r.cage.asRack = pick(['behind', 'replace']);
    r.cage = K.randomizeCage(r, Math.floor(R() * 1e5)); r.cage.on = true; recipes.push(r);
  }
  for (const [i, r] of recipes.entries()) {
    const m = buildModel(r, { clearance: false });
    const pr = geoCheck(m), cBad = m.checks.filter((c) => c.level === 'bad' && /cage/i.test(c.id));
    if (pr.length || cBad.length) { nbad++; console.log(i, r.veh.preset, r.clr.mode, r.cage.style, pr.slice(0, 3), cBad.map((c) => c.msg)); }
  }
  console.log(`${recipes.length} builds, ${nbad} with a foot problem`);
  process.exit(nbad ? 1 : 0);
}
