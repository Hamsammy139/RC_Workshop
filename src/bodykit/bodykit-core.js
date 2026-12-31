/* ============================================================================
   src/bodykit/bodykit-core.js, v0.70.0 (Body_Mounts_Bar_Post_and_Bumper_Mount_Spec.md): the body kit tab's parts, pure, on the
   shared CSG kernel. Units mm.
     Top clip      a bar that screws across the frame with a post for body clips. x along the bar (0 = middle), y front + / rear -,
                   z up; the screw line is y = 0
     Lower mount   a channel that bolts to the frame, with a magnet bar hung under it. x along the frame, y across, z up from the
                   magnet bar's underside
     The rest      side vents, rear mount: ready-made meshes (bodykit-files.js)
   Frame side (widths, bolt holes, spacers) and body side (post, magnet bar) never move each other: a new frame width leaves the
   magnets where the body needs them. At the fresh page's settings the clip and the mount are the ready-made meshes too, exactly
   as drawn; any other setting redraws the part.
   ========================================================================== */
self.__BK = (function () {
'use strict';
const { Solid, polysToMesh } = self.__ACC['csg.js'], { lathe } = self.__ACC['shapes.js'], FILES = self.__BKF;

const CLIP = { barS: 71.28, barHole: 3.8, barEnd: 2.41, barT: 3.5, barSlot: 0, barCut: true,
  postD: 9.56, postH: null, postX: 0, postY: -5, clipDir: 'side', clipN: 4, clipP: 4.3, clipW: 4, clipHt: 3.2, clipZ: 7.4, padD: 16, padT: 1.7 };
const CLIP_SLIM = { postD: 7.56, clipDir: 'front' };
const MOUNT = { side: 'around', frameW: 61, gap: 0, spacer: 0, holeBy: 'rows', rows: 2, r1n: 4, r1z: 2.5, r1x: 12.5, r2n: 6, r2z: 17.5, r2x: 2.5, r3n: 4, r3z: 10, r3x: 7.5,
  pitch: 5, typed: '', holeMode: 'tap', slot: 0, wallH: 20, wallLo: 5.25, wallUp: 7.5, len: 32,
  boreD: null, boreX: 13, drop: 22, magW: 82, magS: 67.04, magD: 2.1, magX: 26.5, magT: 4, tongueW: 61, tongueT: 7.5 };
const HOLE = { tap: { d: 2.7, label: 'M3 threads into the plastic' }, clear: { d: 3.3, label: 'M3 clearance' }, insert: { d: 4, label: 'M3 heat-set insert' } };
const FRONT = 5, REAR_END = 6, REAR_MID = 9.24, FLOOR = 4, STEP = 9.5, BORE_GAP = 1.44, PER_CLIP = 4.3, EPS = 1e-6;

// 2.5 above the top clip hole: 24.4 with four holes, 28.7 with five
const autoPostH = P => +Math.max(P.barT + P.padT + 6, P.clipZ + (Math.max(1, P.clipN) - 1) * P.clipP + P.clipHt / 2 + 2.5).toFixed(2);
const autoBore = C => +(C.postD + BORE_GAP).toFixed(2);
const same = (a, b) => Object.keys(b).every(k => a[k] === b[k] || (typeof b[k] === 'number' && Math.abs(a[k] - b[k]) < EPS));

/* ---------- ready-made meshes ---------- */
const cache = {};
function fileMesh(id) { // id: clip, mount, ventL, ventR, rear -> { pos, tris }
  if (cache[id]) return cache[id];
  const mir = id === 'ventR', f = FILES[/^vent/.test(id) ? 'vent' : id], bin = atob(f.d), b = new Uint8Array(bin.length);
  for (let i = 0; i < b.length; i++) b[i] = bin.charCodeAt(i);
  const dv = new DataView(b.buffer), pos = new Float32Array(f.m * 9), at = f.n * 6;
  for (let t = 0; t < f.m; t++) for (let k = 0; k < 3; k++) {
    const v = dv.getUint16(at + (t * 3 + (mir ? 2 - k : k)) * 2, true), o = (t * 3 + k) * 3;
    for (let a = 0; a < 3; a++) pos[o + a] = dv.getInt16(v * 6 + a * 2, true) * f.u * (mir && a === 0 ? -1 : 1);
  }
  return cache[id] = { pos };
}
function soup(solid) {
  const m = polysToMesh(solid.polys), o = new Float32Array(m.idx.length * 3);
  for (let t = 0; t < m.idx.length; t++) for (let a = 0; a < 3; a++) o[3 * t + a] = m.pos[3 * m.idx[t] + a];
  return { pos: o, watertight: m.watertight };
}
function sizeOf(pos) { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], pos[i + k]); b[k] = Math.max(b[k], pos[i + k]); } return b.map((v, k) => v - a[k]); }

/* ---------- top clip ---------- */
const cutIns = P => P.barCut && P.barS / 2 + P.barEnd - 1.9 - 16.33 > 9.99 - P.barEnd; // screws 60 or more apart
// how far back the bar reaches over a stretch along it, where it reaches least
function rearOver(P, x0, x1) {
  if (!cutIns(P)) return REAR_MID;
  const L = P.barS / 2 + P.barEnd - 1.9, run = L - 16.33, d = REAR_MID - REAR_END, R = (run * run + d * d) / (2 * d), u = Math.max(0, L - Math.max(Math.abs(x0), Math.abs(x1)));
  return REAR_END + (u >= run ? d : R - Math.sqrt(R * R - u * u));
}
function barOutline(P) {
  const L = P.barS / 2 + P.barEnd, o = [[-L, FRONT], [-L, -REAR_END]], f = 16.33, d = REAR_MID - REAR_END, run = L - 1.9 - f, n = 24;
  if (cutIns(P)) { // a round cut-in each side, level at the screw end
    const R = (run * run + d * d) / (2 * d), p = [];
    for (let k = 0; k <= n; k++) { const u = run * k / n; p.push([u, R - Math.sqrt(R * R - u * u)]); }
    for (const [u, v] of p) o.push([-(L - 1.9) + u, -(REAR_END + v)]);
    for (const [u, v] of p.slice().reverse()) o.push([(L - 1.9) - u, -(REAR_END + v)]);
    o.push([L, -REAR_END]);
  } else { o[1][1] = -REAR_MID; o.push([L, -REAR_MID]); }
  o.push([L, FRONT]); return o;
}
// a long hole's outline: w along u, h along v, round ends
function pill(w, h, n = 12) {
  const r = Math.min(w, h) / 2, eu = w / 2 - r, ev = h / 2 - r, o = [];
  for (let q = 0; q < 4; q++) for (let k = 0; k <= n / 2; k++) { const a = Math.PI / 2 * (q + k / (n / 2)), su = q === 0 || q === 3 ? 1 : -1, sv = q < 2 ? 1 : -1; o.push([su * eu + r * Math.cos(a), sv * ev + r * Math.sin(a)]); }
  return o.filter((p, i) => { const z = o[(i + o.length - 1) % o.length]; return Math.hypot(p[0] - z[0], p[1] - z[1]) > 1e-6; });
}
function buildClip(P0) {
  const P = { ...CLIP, ...P0 }, H = P.postH ?? autoPostH(P), r = P.postD / 2, dome = Math.min(2.5, H / 4), rt = Math.max(0.4, r - dome), prof = [[r, 0]];
  for (let k = 0; k <= 10; k++) { const a = Math.PI / 2 * k / 10; prof.push([rt + (r - rt) * Math.cos(a), H - dome + dome * Math.sin(a)]); }
  const post = lathe(prof, 64).translate(P.postX, P.postY, 0), list = [Solid.prism(barOutline(P), [], 0, P.barT, 'z')];
  if (P.padT > 0 && P.padD > P.postD) { // the pad stops level with the bar's rear edge, so the clip can sit against a flat face
    const pad = Solid.cylinder('z', [P.postX, P.postY, (P.barT + P.padT) / 2], P.padD / 2, P.barT + P.padT, 64);
    list.push(pad.intersect(Solid.box(-300, 300, -REAR_MID, 60, -1, 60)));
  }
  list.push(post);
  const cut = [], w = P.barHole + P.barSlot, rc = Math.max(r, P.padT > 0 ? P.padD / 2 : 0) + 1; // a clip hole that meets the pad goes on through it
  for (const s of [-1, 1]) cut.push(Solid.prism(pill(w, P.barHole, 16), [], -2, P.barT + P.padT + 2, 'z').translate(s * P.barS / 2, 0, 0));
  for (let i = 0; i < P.clipN; i++) { const p = pill(P.clipHt, P.clipW), z = P.clipZ + i * P.clipP; // prism 'y': (u,v) = (z,x); 'x': (u,v) = (y,z)
    cut.push(P.clipDir === 'side' ? Solid.prism(pill(P.clipW, P.clipHt), [], -rc, rc, 'x').translate(P.postX, P.postY, z) : Solid.prism(p, [], -rc, rc, 'y').translate(P.postX, P.postY, z)); }
  return Solid.subtractAll(Solid.unionAll(list), cut);
}
function clipChecks(P) {
  const c = [], add = (lvl, t, fix) => c.push({ lvl, t, fix }), n = v => String(+v.toFixed(2)), H = P.postH ?? autoPostH(P);
  const end = P.barEnd - (P.barHole + P.barSlot) / 2, side = (P.postD - P.clipW) / 2, top = P.clipZ + (P.clipN - 1) * P.clipP + P.clipHt / 2, front = FRONT - P.barHole / 2;
  if (end < 0.4) add('bad', `The screw holes break out of the bar's ends (${n(end)} mm left)`, 'end'); else if (end < 2) add('warn', `Only ${n(end)} mm of plastic past each screw hole`, 'end');
  if (front < 1.2) add('bad', `The screw holes are ${n(front)} mm from the bar's front edge: use a smaller hole`);
  if (P.clipN) {
    if (side < 1.5) add('bad', `The post is only ${n(side)} mm thick beside the clip holes`); else if (side < 2) add('warn', `The post is ${n(side)} mm thick beside the clip holes: handle it gently`);
    if (P.clipN > 1 && P.clipP - P.clipHt < 0.8) add('bad', 'The clip holes run into each other: space them further apart');
    if (top > H - 1.5) add('bad', 'The top clip hole breaks out of the post: make the post taller or use fewer holes', 'post');
    const low = P.clipZ - P.clipHt / 2;
    if (low < P.barT - EPS) add('bad', 'The lowest clip hole is inside the bar: raise it'); else if (low < P.barT + (P.padD > P.postD ? P.padT : 0) - EPS) add('warn', 'The lowest clip hole cuts through the pad');
  }
  if (H < P.barT + P.padT + 4) add('bad', 'The post is too short to stand above the bar');
  if (Math.abs(P.postX) + Math.max(P.postD, P.padT > 0 ? P.padD : 0) / 2 > P.barS / 2 - (P.barHole + P.barSlot) / 2 - 0.5) add('bad', 'The pad or the post covers a screw hole');
  const r = P.postD / 2, pad = P.padT > 0 && P.padD > P.postD ? P.padD / 2 : r, rear = q => -rearOver(P, P.postX - q, P.postX + q) + 1;
  if (P.postY + r < -REAR_MID + 1 || P.postY + pad < rear(r) || P.postY - r > FRONT - 1) add('bad', 'The post is off the bar');
  return c;
}

/* ---------- lower mount ---------- */
// typed bolt holes: "along, up" pairs, one per hole, split by ; or new lines
function parseTyped(t) {
  const out = [], bad = [];
  String(t || '').split(/[;\n]+/).map(s => s.trim()).filter(Boolean).forEach(s => { const m = /^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/.exec(s); if (m) out.push([+m[1], +m[2]]); else bad.push(s); });
  return { holes: out.slice(0, 40), bad, extra: Math.max(0, out.length - 40) };
}
function mountHoles(P) { // [along the frame, up from the channel floor]
  if (P.holeBy === 'typed') return parseTyped(P.typed).holes;
  const o = []; for (let r = 1; r <= P.rows; r++) for (let i = 0; i < P[`r${r}n`]; i++) o.push([P[`r${r}x`] + i * P.pitch, P[`r${r}z`]]);
  return o;
}
function rounded(x0, x1, y0, y1, r) { // plan outline, only the corners at y1 (the outer side) rounded
  const s = Math.sign(y1 - y0), o = [[x0, y0], [x1, y0]], n = 6;
  r = Math.min(r, (x1 - x0) / 2 - 0.1, Math.abs(y1 - y0) - 0.1); if (!(r > 0.05)) return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  for (let k = 0; k <= n; k++) { const a = Math.PI / 2 * k / n; o.push([x1 - r + r * Math.cos(a), y1 - s * r + s * r * Math.sin(a)]); }
  for (let k = 0; k <= n; k++) { const a = Math.PI / 2 * k / n; o.push([x0 + r - r * Math.sin(a), y1 - s * r + s * r * Math.cos(a)]); }
  return o;
}
function faces(P) { // the walls: inner and outer faces from the middle, lower part and the thicker upper part
  const f = P.frameW / 2;
  if (P.side === 'around') { const i = f + P.gap + P.spacer; return { inLo: i, inUp: i, outLo: i + P.wallLo, outUp: i + P.wallUp, frame: i, dir: -1 }; }
  const o = f - P.gap - P.spacer; return { inLo: o - P.wallLo, inUp: o - P.wallUp, outLo: o, outUp: o, frame: o, dir: 1 };
}
// around the frame the floor and the lower wall stop 1 mm short of the thicker upper wall, as drawn
const hasUpper = P => P.wallH > STEP + 1 && P.wallUp > P.wallLo + 0.05;
const inset = P => P.side === 'around' && P.len > 20 && hasUpper(P) ? 1 : 0;
function buildMount(P0, C) {
  const P = { ...MOUNT, ...P0 }, F = faces(P), L = P.len, zf = P.drop + FLOOR, zt = zf + P.wallH, step = Math.min(STEP, P.wallH), bore = P.boreD ?? autoBore(C || CLIP), list = [];
  const ch = Math.max(F.outLo, F.outUp) + 5, bot = [], rb = Math.min(2.5, P.wallLo - 0.5), rf = Math.min(2.2, F.inLo / 3), n = 6;
  // the channel's section (across, up): rounded outside under the floor, filleted inside
  for (let k = 0; k <= n; k++) { const a = Math.PI / 2 * k / n; bot.push([F.outLo - rb + rb * Math.sin(a), P.drop + rb - rb * Math.cos(a)]); }
  const slim = P.wallH > step + 1 && P.wallUp < P.wallLo - 0.05, zs = zf + step; // an upper wall thinner than the lower one: a step in the section
  const half = bot.concat(!slim ? [[F.outLo, zt], [F.inLo, zt]] : P.side === 'around' ? [[F.outLo, zs], [F.outUp, zs], [F.outUp, zt], [F.inLo, zt]] : [[F.outLo, zt], [F.inUp, zt], [F.inUp, zs], [F.inLo, zs]]);
  for (let k = 0; k <= n; k++) { const a = Math.PI / 2 * k / n; half.push([F.inLo - rf + rf * Math.cos(a), zf + rf - rf * Math.sin(a)]); }
  const sec = half.concat(half.slice().reverse().map(([y, z]) => [-y, z]));
  const x0 = inset(P), x1 = L - x0, plan = (a, b, y, r) => rounded(a, b, 0, y, r).slice(2);
  const ch1 = Solid.prism(sec, [], -1, L + 1, 'x').intersect(Solid.prism(plan(x0, x1, F.outLo, 3).concat(plan(x0, x1, -F.outLo, 3).reverse()), [], P.drop - 1, zt + 1, 'z'));
  list.push(ch1);
  const thick = P.side === 'around' ? F.outUp - F.outLo : F.inLo - F.inUp;
  if (hasUpper(P)) for (const s of [1, -1]) { // the thicker upper wall, its long edges chamfered
    const c = Math.max(0, Math.min(0.9, thick / 2, (P.wallH - step) / 3)), a = P.side === 'around' ? F.outUp : F.inUp, b = P.side === 'around' ? F.inUp : F.outUp, d = Math.sign(b - a);
    const q = c > 0.05 ? [[b, zf + step], [a + d * c, zf + step], [a, zf + step + c], [a, zt - c], [a + d * c, zt], [b, zt]] : [[b, zf + step], [a, zf + step], [a, zt], [b, zt]];
    const w = Solid.prism(q.map(([y, z]) => [s * y, z]), [], -1, L + 1, 'x');
    list.push(P.side === 'around' ? w.intersect(Solid.prism(rounded(0, L, 0, s * a, 2.5), [], zf, zt + 1, 'z')) : w.intersect(Solid.box(x0, x1, -ch, ch, zf, zt + 1)));
  }
  const tw = P.tongueW / 2, t0 = P.magX - P.tongueT / 2, t1 = P.magX + P.tongueT / 2;
  list.push(Solid.box(t0, t1, -tw, tw, 0, P.drop + 0.5), Solid.box(t0, t1, -P.magW / 2, P.magW / 2, 0, P.magT));
  const holes = mountHoles(P), d = HOLE[P.holeMode].d;
  if (P.spacer > 0) spacerPads(P, holes, d).forEach(([a, b, z0, z1]) => { for (const s of [1, -1]) { // the frame sits against these
    const y0 = s * (F.frame - F.dir * 0.5), y1 = s * (F.frame + F.dir * P.spacer); list.push(Solid.box(a, b, y0, y1, zf + z0, zf + z1)); } });
  const body = Solid.unionAll(list); const cut = [];
  if (bore > 0) cut.push(Solid.cylinder('z', [P.boreX, 0, P.drop + FLOOR / 2], bore / 2, FLOOR + 4, 48));
  for (const s of [1, -1]) cut.push(Solid.cylinder('z', [P.magX, s * P.magS / 2, P.magT / 2], P.magD / 2, P.magT + 3, 24));
  const y0 = Math.min(F.inUp, F.inLo, F.frame - (F.dir < 0 ? P.spacer : 0)) - 1, y1 = Math.max(F.outUp, F.outLo, F.frame + (F.dir > 0 ? P.spacer : 0)) + 1;
  holes.forEach(([x, z]) => { for (const s of [1, -1]) cut.push(Solid.prism(pill(d, d + P.slot, 12), [], s * y0, s * y1, 'y').translate(x, 0, zf + z)); });
  return Solid.subtractAll(body, cut);
}
// the printed spacers: one block round each run of bolt holes, blocks that would touch joined into one
function spacerPads(P, holes, d) {
  const m = d / 2 + 2.6, e = P.slot / 2, L = P.len, a0 = inset(P);
  let r = holes.map(([x, z]) => [Math.max(a0, x - m - e), Math.min(L - a0, x + m + e), Math.max(-0.5, z - m), Math.min(P.wallH, z + m)]).filter(q => q[1] - q[0] > 0.5 && q[3] - q[2] > 0.5);
  for (let hit = true; hit;) { hit = false;
    for (let i = 0; i < r.length && !hit; i++) for (let j = i + 1; j < r.length; j++) { const a = r[i], b = r[j];
      if (a[0] <= b[1] + 0.4 && b[0] <= a[1] + 0.4 && a[2] <= b[3] + 0.4 && b[2] <= a[3] + 0.4) { r[i] = [Math.min(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3])]; r.splice(j, 1); hit = true; break; } } }
  return r;
}
function mountChecks(P, C) {
  const c = [], add = (lvl, t, fix) => c.push({ lvl, t, fix }), n = v => String(+v.toFixed(2)), F = faces(P), holes = mountHoles(P), d = HOLE[P.holeMode].d, bore = P.boreD ?? autoBore(C), fl = P.magX;
  if (P.holeBy === 'typed') { const t = parseTyped(P.typed); if (t.bad.length) add('bad', `Typed holes: can't read "${t.bad[0].slice(0, 20)}" (write along, up; along, up)`); if (t.extra) add('warn', `Typed holes: only the first 40 are used`); }
  if (!holes.length) add('bad', 'No bolt holes: nothing holds the mount to the frame');
  const e0 = z => z - d / 2 < STEP ? inset(P) : 0; // the lower wall stops short of the ends
  const out = holes.filter(([x, z]) => x - (d + P.slot) / 2 < e0(z) || x + (d + P.slot) / 2 > P.len - e0(z) || z - d / 2 < -0.01 || z + d / 2 > P.wallH);
  const thin = holes.map(([x, z]) => Math.min(x - (d + P.slot) / 2 - e0(z), P.len - x - (d + P.slot) / 2 - e0(z), P.wallH - z - d / 2)).filter(v => v >= 0);
  if (out.length) add('bad', `${out.length} bolt hole${out.length > 1 ? 's run' : ' runs'} off the wall or into the floor`); else if (thin.length && Math.min(...thin) < 1) add('warn', `A bolt hole is only ${n(Math.min(...thin))} mm from the wall's edge`);
  let near = 1e9; for (let i = 0; i < holes.length; i++) for (let j = i + 1; j < holes.length; j++) { const dx = Math.abs(holes[i][0] - holes[j][0]), dz = Math.abs(holes[i][1] - holes[j][1]); near = Math.min(near, Math.hypot(Math.max(0, dx - P.slot), dz) - d); }
  if (near < 0.8) add('bad', near < 0.05 ? 'The bolt holes run into each other' : `Only ${n(near)} mm between two bolt holes`); else if (near < 1.2) add('warn', `Only ${n(near)} mm between two bolt holes`);
  if (P.holeMode === 'insert' && Math.min(P.wallLo, P.wallUp) < 5) add('warn', 'The wall is thin for a heat-set insert: 5 mm or more');
  if (bore > 0) {
    if (bore < C.postD + 0.4) add('bad', `The post hole (Ø${n(bore)}) is too tight for the top clip's post (Ø${n(C.postD)})`, 'bore');
    const e = Math.min(P.boreX, P.len - P.boreX) - bore / 2 - inset(P), s = Math.min(F.inLo, F.inUp) - bore / 2;
    if (P.boreX + bore / 2 > P.magX - P.tongueT / 2 && P.boreX - bore / 2 < P.magX + P.tongueT / 2) add('bad', 'The post hole is over the upright, so the post would hit it: move one of them');
    if (e < 1.5) add('bad', `Only ${n(Math.max(0, e))} mm of floor beside the post hole`); else if (e < 3) add('warn', `Only ${n(e)} mm of floor beside the post hole`);
    if (s < 0.5) add('bad', 'The post hole reaches the walls: the mount is too narrow for this post'); else if (s < 6 && P.side === 'between') add('warn', `${n(s)} mm between the post hole and the walls: little room for a screwdriver`);
  } else add('warn', "No post hole: the top clip's post can't pass through");
  if (P.magS / 2 + P.magD / 2 + 1.2 > P.magW / 2) add('bad', 'The magnet screws are too close to the ends of the magnet bar');
  if (P.magS / 2 - P.magD / 2 < P.tongueW / 2 - 0.01) add('warn', "The magnet screws run up into the upright: a screw longer than the bar is thick can't go in from above");
  if (P.magW < P.tongueW) add('info', 'The upright is wider than the magnet bar');
  if (P.tongueW > 2 * F.outLo + 0.01) add('warn', 'The upright is wider than the channel above it');
  if (P.tongueW < 25) add('warn', 'A narrow upright bends easily: 25 mm or more');
  if (fl - P.tongueT / 2 < -0.01 || fl + P.tongueT / 2 > P.len + 0.01) add('bad', 'The magnet bar sticks out past the channel');
  if (P.tongueT < P.magD + 2.4) add('bad', 'The magnet bar is too thin front to back for its screws');
  if (F.inUp < 6 || F.inLo < 6) add('bad', 'The channel is too narrow');
  return c;
}
const isFileClip = P => same(P, CLIP), isFileMount = (P, C) => same({ ...P, boreD: P.boreD ?? autoBore(C) }, { ...MOUNT, boreD: 11 });
function clipPart(P) { return isFileClip(P) ? { ...fileMesh('clip'), watertight: true, file: true } : soup(buildClip(P)); }
function mountPart(P, C) { return isFileMount(P, C) ? { ...fileMesh('mount'), watertight: true, file: true } : soup(buildMount(P, C)); }
return { CLIP, CLIP_SLIM, MOUNT, HOLE, FLOOR, buildClip, buildMount, clipPart, mountPart, clipChecks, mountChecks, isFileClip, isFileMount, fileMesh, mountHoles, parseTyped, autoPostH, autoBore, faces, spacerPads, sizeOf, soup, cutIns };
})();
