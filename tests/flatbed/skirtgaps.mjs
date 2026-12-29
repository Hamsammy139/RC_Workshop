// Skirt gaps: nothing may show through between the deck frame and a skirt that hangs from it.
// Looks at each outer face (left, right, rear) straight on and counts only material within 1 mm of that face, so a glue
// tab or a bumper behind or ahead of an opening can't hide it. An opening is a run of empty height with parts both above
// and below it. Wheel cut-outs and the slots the frame rails run through are left out,
// and so are seams up to 0.6 mm (glue seam 0.2, joint between skirt pieces 0.3).
// node tests/flatbed/skirtgaps.mjs [count] [seed]   — the reported design and fixed cases, then `count` random beds.
import fs from 'fs';
import { buildModel } from '../../src/flatbed/assemble.js';
import { derive, normalizeRecipe, defaultRecipe, applyStyle } from '../../src/flatbed/kernel.js';

const STEP = 0.4, MAX_SEAM = 0.6, SKIN = 1;
export function skirtGaps(r) {
  const ctx = derive(r), d = ctx.deck, m = buildModel(r, { clearance: false, texture: false });
  const parts = m.parts.filter((p) => p.name === 'deck' || /^skirt_/.test(p.name)), out = [];
  if (!ctx.skirt) return { out, parts, ctx };
  const cuts = m.features.filter((f) => f.kind === 'cut' && /^wheel (notch|arch)$/.test(f.name)).map((f) => f.bb);
  const rails = m.features.filter((f) => f.name === 'rail channel').map((f) => f.bb).filter((b) => b[0] < d.xR + 0.5); // v0.58.0: only where the rails run on past the bed; a rear skirt closes them
  const rc = Math.max(d.cornerR, SKIN) + 0.5, z0 = Math.min(ctx.skirt.zB, ctx.skirt.zBR) - 1, z1 = d.topZ;
  for (const face of ['L', 'R', 'rear']) {
    const rear = face === 'rear', s = face === 'R' ? -1 : 1, u = rear ? 1 : 0, u0 = rear ? -d.fHalf : d.xR, u1 = rear ? d.fHalf : d.xF;
    // rays straight into the face; a cell is filled when a part has material within SKIN of the face
    const depth = (p) => (rear ? p[0] - d.xR : d.fHalf - s * p[1]), JU = 0.137, JZ = 0.219;
    const nu = Math.floor((u1 - u0) / STEP), nz = Math.floor((z1 - z0) / STEP), g = new Uint8Array(nu * nz);
    for (const { mesh: { pos, idx } } of parts) {
      const hits = new Map();
      for (let t = 0; t < idx.length; t += 3) {
        const v = [0, 1, 2].map((k) => { const i = idx[t + k] * 3; return [pos[i], pos[i + 1], pos[i + 2]]; });
        const [a, b, c] = v.map((p) => [(p[u] - u0) / STEP - 0.5 - JU, (p[2] - z0) / STEP - 0.5 - JZ, depth(p)]);
        const D = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
        if (Math.abs(D) < 1e-9) continue;
        const lo = (k) => Math.max(0, Math.ceil(Math.min(a[k], b[k], c[k]))), hi = (k, m1) => Math.min(m1 - 1, Math.floor(Math.max(a[k], b[k], c[k])));
        for (let i = lo(0); i <= hi(0, nu); i++) for (let j = lo(1); j <= hi(1, nz); j++) {
          const e = (p, q) => ((q[0] - p[0]) * (j - p[1]) - (i - p[0]) * (q[1] - p[1])) / D, wa = e(b, c), wb = e(c, a), wc = e(a, b);
          if (wa < 0 || wb < 0 || wc < 0) continue;
          const key = i * nz + j; if (!hits.has(key)) hits.set(key, []); hits.get(key).push(wa * a[2] + wb * b[2] + wc * c[2]);
        }
      }
      for (const [key, h] of hits) {
        if (h.length % 2) { g[key] = 1; continue; } // a ray through an edge: no verdict
        h.sort((p, q) => p - q);
        for (let k = 0; k < h.length; k += 2) if (h[k] < SKIN && h[k + 1] > 0.01) g[key] = 1;
      }
    }
    let area = 0; const bb = [1e9, -1e9, 1e9, -1e9];
    for (let i = 0; i < nu; i++) {
      const q = u0 + (i + 0.5) * STEP;
      if (rear && rails.some((c) => q > c[2] - 3 && q < c[3] + 3)) continue;
      if (cuts.some((c) => (rear ? c[0] < d.xR + 3 && q > c[2] - 3 && q < c[3] + 3 : s * (c[2] + c[3]) > 0 && q > c[0] - 3 && q < c[1] + 3))) continue;
      const end = q < u0 + rc || q > u1 - rc ? Math.floor((d.under - 0.4 - z0) / STEP) : nz; // at the deck's rounded corners: the skirt only
      let last = -1;
      for (let j = 0; j < end; j++) if (g[i * nz + j]) {
        if (last >= 0 && (j - last - 1) * STEP > MAX_SEAM) { area += (j - last - 1) * STEP * STEP; bb[0] = Math.min(bb[0], q); bb[1] = Math.max(bb[1], q); bb[2] = Math.min(bb[2], z0 + (last + 1) * STEP); bb[3] = Math.max(bb[3], z0 + j * STEP); }
        last = j;
      }
    }
    if (area > 0.5 && bb[1] - bb[0] > MAX_SEAM) out.push({ face, area, bb: bb.map((n) => +n.toFixed(1)) });
  }
  return { out, parts, ctx };
}

let bad = 0, n = 0;
const show = (tag, r) => {
  const { out, parts } = skirtGaps(normalizeRecipe(r)); n++;
  const open = parts.filter((p) => !p.watertight).map((p) => p.name);
  if (out.length || open.length) { bad++; console.log(`FAIL ${tag}: ${[...out.map((o) => `${o.face} ${o.area.toFixed(1)} mm² at ${o.bb.join(' ')}`), ...open.map((q) => q + ' has open edges')].join('; ')}`); } else console.log(`ok   ${tag}`);
};
const base = () => JSON.parse(fs.readFileSync(new URL('./fixtures/skirt-taper-313.recipe.json', import.meta.url), 'utf8'));
const vary = (f) => { const r = base(); f(r); return r; };
show('reported design', base());
for (const c of ['lap', 'separate']) show('rear corners ' + c, vary((r) => { r.skirt.rearCorners = c; }));
show('skirts printed with the deck', vary((r) => { r.skirt.print = 'integral'; }));
show('deep skirts', vary((r) => { r.skirt.depth = 30; r.skirt.rearDepth = 40; r.cab.rockerZ = 25; }));
show('rear skirt lower than a boxed side skirt', vary((r) => { r.skirt.depth = 26; r.skirt.rearDepth = 40; r.cab.rockerZ = 15; r.veh.track = 222; r.deck.rearOH = 90; r.deck.len = 250; r.deck.w = 170; }));
show('side skirt lower than the rear, lap-jointed', vary((r) => { r.skirt.depth = 40; r.skirt.rearDepth = 25; r.cab.rockerZ = 15; r.skirt.rearCorners = 'lap'; }));
show('tire-width track, wheel arches', vary((r) => { r.veh.track = 222; }));
{ // with no skirt under it the deck keeps its tapered corners, and the switch still does something
  const vol = (t, f) => { const r = base(); r.frm.edge.skirtTaper = t; f(r); return buildModel(normalizeRecipe(r), { clearance: false, texture: false }).parts.find((p) => p.name === 'deck').props.volume; };
  const chk = (name, ok) => { n++; if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`); };
  const off = (r) => { r.skirt.on = false; }, low = (r) => { r.cab.rockerZ = 51; };
  chk('no skirts: the taper is cut', vol(true, off) < vol(false, off) - 50);
  chk('skirts left off (rocker line too high): the taper is cut', vol(true, low) < vol(false, low) - 50);
  chk('skirts on: the taper leaves the deck alone', Math.abs(vol(true, () => {}) - vol(false, () => {})) < 0.01);
}
const N = +(process.argv[2] || 0); let seed = +(process.argv[3] || 1);
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
for (let i = 0; i < N; i++) {
  const r = applyStyle(defaultRecipe(), pick(['skirted', 'open', 'flatbed'])).recipe;
  r.skirt.on = true; r.rear.lights = 'none'; r.rear.receiver = false; /* real openings */ r.frm.edge.skirtTaper = rnd() < 0.7;
  r.deck.len = pick([125, 150, 160, 200, 250]); r.deck.rearOH = pick([40, 60, 90]); r.deck.w = pick([null, 135, 150, 170]);
  r.deck.heightMode = pick(['low', 'low', 'clear']); r.clr.mode = pick(['flat', 'notch', 'none']); r.clr.flatHeight = pick(['notch', 'clear']);
  r.deck.detailScale = pick([1, 1.25, 1.5, 2]); r.cab.rockerZ = pick([20, 30, 45, 55]); r.frm.edge.lip = pick(['auto', 'on', 'off']);
  r.skirt.depth = pick([null, 20, 30, 40, 60]); r.skirt.rearDepth = pick([null, 15, 30]); r.skirt.steps = false; r.skirt.boxes = pick(['auto', 'off']);
  r.skirt.rearCorners = pick(['wrap', 'lap', 'separate']); r.skirt.print = rnd() < 0.2 ? 'integral' : 'separate';
  const tag = `#${i} ${r.body.style} ${r.deck.len}x${r.deck.w} ${r.skirt.rearCorners} ${r.skirt.print} taper ${r.frm.edge.skirtTaper} clr ${r.clr.mode}`;
  try { show(tag, r); } catch (e) { bad++; console.log(`FAIL ${tag}: build error ${e.message}`); }
}
console.log(bad ? `${bad} of ${n} FAILED` : `all ${n} checks pass: no openings between the deck and its skirts`);
process.exitCode = bad ? 1 : 0;
