// Joint audit over randomized cages: node test/jointaudit.mjs <recipe.json|preset:fp73> <seed0> <count> [style]
import fs from 'fs';
import { derive, normalizeRecipe, randomizeCage, defaultRecipe, applyChassis } from '../../src/flatbed/kernel.js';
const [src, s0, cnt, forceStyle] = [process.argv[2], +process.argv[3] || 1, +process.argv[4] || 50, process.argv[5]];
let base;
if (src.startsWith('preset:')) { base = defaultRecipe(); applyChassis(base, src.slice(7), { bed: true }); base.cage.on = true; }
else base = normalizeRecipe(JSON.parse(fs.readFileSync(src, 'utf8')));
if (forceStyle) { base.cage.style = forceStyle; base.cage.locks = [...new Set([...(base.cage.locks || []), 'style'])]; }
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],len=a=>Math.hypot(...a),add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],mul=(a,k)=>a.map(v=>v*k);
function segPt(q,A,B){const ab=sub(B,A),L2=dot(ab,ab)||1,u=Math.max(0,Math.min(1,dot(sub(q,A),ab)/L2));return [len(sub(q,add(A,mul(ab,u)))),u];}
function segSeg(p1,q1,p2,q2){ // closest distance between segments
  const d1=sub(q1,p1),d2=sub(q2,p2),r=sub(p1,p2),a=dot(d1,d1),e=dot(d2,d2),f=dot(d2,r);let s,t;
  const c=dot(d1,r),b=dot(d1,d2),den=a*e-b*b; s=den>1e-12?Math.max(0,Math.min(1,(b*f-c*e)/den)):0; t=(b*s+f)/e;
  if(t<0){t=0;s=Math.max(0,Math.min(1,-c/a));}else if(t>1){t=1;s=Math.max(0,Math.min(1,(b-c)/a));}
  const c1=add(p1,mul(d1,s)),c2=add(p2,mul(d2,t));return [len(sub(c1,c2)),c1];}
const tag0 = (s) => 'seed ' + s; const tally = {}, ex = {}; let n = 0; const bump=(k,msg)=>{tally[k]=(tally[k]||0)+1; (ex[k]=ex[k]||[]).length<6 && ex[k].push(msg);};
const styles={}; const perStyle={};
for (let s = s0; s < s0 + cnt; s++) {
  const c = process.env.ASIS ? base.cage : randomizeCage(base, s); const ctx = derive({ ...base, cage: c }); const cg = ctx.cage; if (!cg) continue; n++;
  if (c.H2 == null) { bump('FALLBACK', tag0(s)); } const G = cg.G, p = cg.p; styles[p.style]=(styles[p.style]||0)+1; const tag = `seed ${s} ${p.style}`;
  const isFoot = (q) => G.feet.some((f) => len(sub(f, q)) < 1e-6);
  const found = new Set();
  // 1 floating / overhanging ends
  for (const t of G.tubes) for (const [e, nb] of [[t.pts[0], t.pts[1]], [t.pts.at(-1), t.pts.at(-2)]]) {
    if (isFoot(e)) continue;
    let bd = Infinity, host = null, hu = 0, hseg = 0;
    const shares = (h) => len(sub(h.pts[0], e)) < 0.5 || len(sub(h.pts.at(-1), e)) < 0.5; // a tube that only starts/ends here is a node partner, not a host
    for (const h of G.tubes) { if (h === t || (shares(h) && G.tubes.some((o) => o !== t && !shares(o)))) continue; for (let i = 0; i < h.pts.length - 1; i++) { const [d, u] = segPt(e, h.pts[i], h.pts[i + 1]); if (d < bd) { bd = d; host = h; hu = u; hseg = i; } } }
    if (bd > 0.5) { bump('FLOAT', `${tag} ${t.id} end ${bd.toFixed(2)} mm off ${host && host.id}`); found.add('FLOAT'); continue; } if (bd > 0.05) bump('FLOAT_TINY', `${tag} ${t.id} ${bd.toFixed(2)} off ${host.id}`);
    // distance from the end to the host's own ends along the host
    let cum = 0, at = 0; const L = host.pts.reduce((a, q, i) => i ? a + len(sub(q, host.pts[i - 1])) : 0, 0);
    for (let i = 0; i < host.pts.length - 1; i++) { const sl = len(sub(host.pts[i + 1], host.pts[i])); if (i === hseg) at = cum + hu * sl; cum += sl; }
    const toEnd = Math.min(at, L - at), hostEndFoot = isFoot(at < L - at ? host.pts[0] : host.pts.at(-1));
    if (toEnd < t.od / 2 + 0.5 && !hostEndFoot) { bump('OVERHANG', `${tag} ${t.id} lands ${toEnd.toFixed(1)} mm from the end of ${host.id}`); found.add('OVERHANG'); }
    if (t.od > host.od + 1e-6) { bump('FAT_ON_THIN', `${tag} ${t.id} Ø${t.od} ends on ${host.id} Ø${host.od}`); found.add('FAT_ON_THIN'); }
    if (Math.abs(t.od - host.od) < 1e-6 && t.kind !== 'main') { bump('EQUAL_NO_BALL', `${tag} ${t.id} Ø${t.od} = host ${host.id}, no ball`); found.add('EQUAL_NO_BALL'); }
  }
  // 2 crowding: two tube ends on one host whose tubes' surfaces overlap near the host
  const ends = G.joints.map((j) => ({ ...j }));
  for (let i = 0; i < ends.length; i++) for (let k = i + 1; k < ends.length; k++) {
    const a = ends[i], b = ends[k]; if (a.tube === b.tube) continue; const d = len(sub(a.at, b.at));
    if (d > 0.5 && d < a.r + b.r + 1) { bump('CROWD', `${tag} ${a.tube} & ${b.tube} ends ${d.toFixed(1)} mm apart`); found.add('CROWD'); }
  }
  // 2b node angles: tubes that meet at one node (joint or foot) must leave it at least 25° apart
  const nodes = [...G.joints.map((j) => j.at), ...G.feet];
  const dirsAt = (t, P) => { const out = []; for (let i = 0; i < t.pts.length - 1; i++) { const A = t.pts[i], B = t.pts[i + 1], [d, u] = segPt(P, A, B); if (d > t.od / 2) continue; const c = add(A, mul(sub(B, A), u)); for (const q of [A, B]) { const v = sub(q, c); if (len(v) > 0.3) out.push(mul(v, 1 / len(v))); } } return out; };
  const wedges = []; // {P, a, b, reach}: near a shared node two tubes overlap by design out to `reach`
  let worstNode = 180, worstPair = '';
  for (const P of nodes) {
    const ts = G.tubes.map((t) => [t, dirsAt(t, P)]).filter(([, d]) => d.length);
    for (let i = 0; i < ts.length; i++) for (let k = i + 1; k < ts.length; k++) {
      let th = 180; for (const u of ts[i][1]) for (const v of ts[k][1]) th = Math.min(th, Math.acos(Math.max(-1, Math.min(1, dot(u, v)))) * 180 / Math.PI);
      if (th < worstNode) { worstNode = th; worstPair = ts[i][0].id + '/' + ts[k][0].id; }
      const R = (ts[i][0].od + ts[k][0].od) / 2; wedges.push({ P, a: ts[i][0], b: ts[k][0], reach: (R + 1.0) / Math.max(0.05, Math.sin((th * Math.PI) / 360)) + 1 });
    }
  }
  if (worstNode < 25) { bump('NODE_ANGLE', `${tag} ${worstPair} leave a node ${worstNode.toFixed(0)}° apart`); found.add('NODE_ANGLE'); }
  // 3 near-misses: two tubes that pass within 0–1 mm of touching (a sliver gap) or barely touch (graze), away from their joints
  const segs = []; for (const t of G.tubes) for (let i = 0; i < t.pts.length - 1; i++) segs.push({ t, a: t.pts[i], b: t.pts[i + 1] });
  const pairs = new Set();
  for (let i = 0; i < segs.length; i++) for (let k = i + 1; k < segs.length; k++) {
    const A = segs[i], B = segs[k]; if (A.t === B.t) continue; const key = [A.t.id, B.t.id].sort().join('|'); if (pairs.has(key)) continue;
    const [d, c] = segSeg(A.a, A.b, B.a, B.b); const R = (A.t.od + B.t.od) / 2;
    const shareNode = wedges.some((w) => ((w.a === A.t && w.b === B.t) || (w.a === B.t && w.b === A.t)) && len(sub(c, w.P)) < w.reach); // inside a node's wedge: judged by NODE_ANGLE
    const nearJoint = shareNode || G.joints.some((j) => len(sub(j.at, c)) < R + 2) || G.feet.some((f) => len(sub(f, c)) < R + 2);
    if (nearJoint) continue;
    if (d >= R && d < R + 1.0) { pairs.add(key); bump('SLIVER_GAP', `${tag} ${A.t.id} / ${B.t.id} gap ${(d - R).toFixed(2)} mm`); found.add('SLIVER_GAP'); }
    else if (d < R && d > R - 1.0) { pairs.add(key); bump('GRAZE', `${tag} ${A.t.id} / ${B.t.id} overlap ${(R - d).toFixed(2)} mm`); found.add('GRAZE'); }
  }
  if (cg.chk.minAngle < 25) { bump('ANGLE<25', `${tag} ${cg.chk.minAngle.toFixed(0)}° at ${cg.chk.minAt}`); found.add('ANGLE'); }
  if (found.size) bump('ANY', tag); for (const k of found) { const key=p.style+':'+k; perStyle[key]=(perStyle[key]||0)+1; }
}
console.log(`${src} seeds ${s0}..${s0 + cnt - 1}: ${n} cages`, JSON.stringify(styles));
console.log('PERSTYLE', JSON.stringify(perStyle)); if (process.env.BRIEF) process.exit(0); for (const [k, v] of Object.entries(tally)) { console.log(`  ${k.padEnd(14)} ${v}`); for (const m of ex[k]) console.log('     ', m); }
