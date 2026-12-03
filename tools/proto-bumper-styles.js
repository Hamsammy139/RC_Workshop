/* tools/proto-bumper-styles.js — investigation prototype for Bumper_Styles_Parametric_Spec.md (not part of the app).
   A full-width bumper on the measured mount plates: a swept body (one closed shell, built station by station, no booleans),
   two mount bosses between the plates (the anchor bores), and an optional planar tube guard (a separate part).
   Frame = the Bumper tab's assembly frame: X forward (B1 at 0), Y across (plates' inside faces at ±L/2), Z up. Units mm.
   Runs in Node (module.exports) and in the page (window.ProtoBumpers); needs the shared kernel registry (csg.js, shapes.js). */
(function (root) {
"use strict";
const DEG = Math.PI / 180;

// the measured mount, as the Bumper tab builds it (static): bar holes, plate thickness, gap between the plates
const MOUNT = { L: 75, T: 2.8, holes: [[0, 0], [1.154, 16.4596], [-0.9413, 32.2209]], earFront: 14.0, armFront: 6.6, plateZ: [-5.31, 37.22] };

// body parameters (one set per style); every length in mm
const BASE = {
  W: 200,          // overall width, tip to tip
  Wc: 104,         // straight centre section (≥ L + 2T + 2 clearance = 82.6, so the end caps start outboard of the plates)
  top: 22,         // height of the bumper's top above B1 (the height control)
  H: 28,           // face height (top to bottom at the centre)
  D: 22,           // depth, back face to front face
  xb: 15,          // back face, ahead of B1 (clears the hook ear at 14.0)
  ct: [4, 4],      // top-front chamfer: [back, down]
  cb: [8, 8],      // bottom-front chamfer (approach face): [back, up]
  sweep: 20,       // end caps swing back, degrees (the whole section moves back)
  kick: 6,         // the bottom edge rises this much by the tips (tyre clearance)
  kickFrom: 0,     // where the rise starts, as a share of the end cap (0 = at the cap's start)
  kickMode: "smooth", // "smooth": an S-curve over the cap · "bevel": a 45° corner at each tip (printable bottom-down, for lowered bumpers)
  tipD: 0.8,       // depth at the tip, share of D
  anchors: [0, 1], // bar holes the bosses use (B1, B2)
  boss: 10,        // boss width between the plates (along Y)
  guard: null,     // optional tube guard (planar, prints flat): see guardPaths
};

const STYLES = {
  stubby:     { label: "Stubby winch",           set: { W: 124, Wc: 92, H: 26, top: 21, D: 20, sweep: 40, kick: 5, ct: [3, 3], cb: [6, 6], tipD: 0.75 } },
  plate:      { label: "Full-width plate",       set: { W: 200, Wc: 108, H: 28, top: 22, D: 22, sweep: 22, kick: 6, ct: [4, 4], cb: [8, 8] } },
  baja:       { label: "High-clearance (baja)",  set: { W: 200, Wc: 96, H: 30, top: 23, D: 22, sweep: 18, kick: 17, kickFrom: 0.1, ct: [4, 4], cb: [10, 7], tipD: 0.7,
                guard: { kind: "hoop", od: 4.8, h: 20, span: 70, lean: 8, R: 6 } } },
  prerunner:  { label: "Prerunner",              set: { W: 200, Wc: 104, H: 24, top: 21, D: 20, sweep: 20, kick: 9, ct: [3, 3], cb: [8, 6],
                guard: { kind: "prerunner", od: 5.0, h: 34, span: 96, spanTop: 74, lean: 15, R: 7 } } },
  expedition: { label: "Expedition bull bar",    set: { W: 200, Wc: 112, H: 30, top: 23, D: 24, sweep: 14, kick: 5, ct: [5, 5], cb: [8, 8],
                guard: { kind: "bull", od: 5.0, h: 34, span: 62, side: [54, 90], sideH: 18, lean: 6, R: 6 } } },
  lowered:    { label: "Lowered plate",          set: { W: 200, Wc: 108, H: 26, top: 2, D: 22, sweep: 18, kick: 8, kickMode: "bevel", ct: [4, 4], cb: [6, 6] } },
  ranch:      { label: "Grille guard (ranch)",   set: { W: 200, Wc: 120, H: 28, top: 22, D: 22, sweep: 10, kick: 3, ct: [3, 3], cb: [6, 6],
                guard: { kind: "ranch", od: 4.5, h: 48, span: 150, inner: 60, mid: 0.5, lean: 4, R: 5 } } },
};
const params = key => Object.assign({}, BASE, STYLES[key] ? STYLES[key].set : {});

function make(ACC) {
  const { Solid } = ACC["csg.js"], SH = ACC["shapes.js"];

  // the section at station y: 6 points (x, z), counter-clockwise seen from +Y
  function section(S, y) {
    const a = Math.abs(y), cap = (S.W - S.Wc) / 2, u = cap > 0 ? Math.max(0, Math.min(1, (a - S.Wc / 2) / cap)) : 0;
    const shift = -Math.tan(S.sweep * DEG) * Math.max(0, a - S.Wc / 2);
    let kick;
    if (S.kickMode === "bevel") kick = Math.max(0, a - (S.W / 2 - S.kick)); // 45°: rises as fast as it goes out
    else { const k = S.kickFrom >= 1 ? 0 : Math.max(0, (u - S.kickFrom) / (1 - S.kickFrom)); kick = S.kick * k * k * (3 - 2 * k); } // smoothstep rise
    const zt = S.top, zb = S.top - S.H + kick, D = S.D * (1 - (1 - S.tipD) * u);
    const xb = S.xb + shift, xf = xb + D, h = zt - zb;
    const ctz = Math.min(S.ct[1], h * 0.35), cbz = Math.min(S.cb[1], h * 0.45), ctx = Math.min(S.ct[0], D * 0.4), cbx = Math.min(S.cb[0], D * 0.45);
    return [[xb, zb], [xf - cbx, zb], [xf, zb + cbz], [xf, zt - ctz], [xf - ctx, zt], [xb, zt]];
  }
  // the body: stations across the width, quads between them, flat ends — one closed shell by construction
  function body(S) {
    const cap = (S.W - S.Wc) / 2, n = 16, ys = [];
    for (let i = n; i >= 1; i--) ys.push(-(S.Wc / 2 + cap * i / n));
    ys.push(-S.Wc / 2, S.Wc / 2);
    for (let i = 1; i <= n; i++) ys.push(S.Wc / 2 + cap * i / n);
    if (S.kickMode === "bevel" && S.kick > 0 && S.kick < cap) { const yk = S.W / 2 - S.kick; ys.push(yk, -yk); } // a station at the knee
    ys.sort((p, q) => p - q); for (let i = ys.length - 1; i > 0; i--) if (ys[i] - ys[i - 1] < 1e-6) ys.splice(i, 1);
    const secs = ys.map(y => section(S, y).map(([x, z]) => [x, y, z])), tri = [];
    const T = (a, b, c) => tri.push(a, b, c);
    for (let i = 0; i + 1 < secs.length; i++) { const A = secs[i], B = secs[i + 1];
      for (let j = 0; j < 6; j++) { const j1 = (j + 1) % 6; T(A[j], B[j], B[j1]); T(A[j], B[j1], A[j1]); } }
    const e0 = secs[0], e1 = secs[secs.length - 1];
    for (let j = 1; j < 5; j++) { T(e0[0], e0[j], e0[j + 1]); T(e1[0], e1[j + 1], e1[j]); }
    let pos = new Float32Array(tri.length * 3); tri.forEach((p, i) => { pos[3 * i] = p[0]; pos[3 * i + 1] = p[1]; pos[3 * i + 2] = p[2]; });
    if (volume(pos) < 0) pos = flip(pos);
    return pos;
  }
  // mount bosses between the plates: from behind the anchor holes into the body's back, flush with the body's top
  // (pose "top": printed upside down) or bottom (pose "bottom": a lowered bumper) so the part lies flat on one face
  function bosses(S) {
    const { L, holes } = MOUNT, a = S.anchors.map(i => holes[i]), m = 4.5, bore = 2.75 / 2, depth = 9;
    const aLo = Math.min(...a.map(h => h[1])), aHi = Math.max(...a.map(h => h[1])), x0 = Math.min(...a.map(h => h[0])) - m, x1 = S.xb + 1.5;
    const zt = S.top, zb = S.top - S.H;
    let pose = "top", z0, z1;
    if (aHi + m <= zt) { z1 = zt; z0 = Math.min(aLo - m, zb); }
    else if (aLo - m >= zb) { pose = "bottom"; z0 = zb; z1 = Math.max(aHi + m, zt); }
    else { pose = "supports"; z0 = Math.min(aLo - m, zb); z1 = Math.max(aHi + m, zt); }
    let s = null;
    [-1, 1].forEach(sg => { let b = Solid.box(x0, x1, sg > 0 ? L / 2 - S.boss : -L / 2, sg > 0 ? L / 2 : -L / 2 + S.boss, z0, z1);
      a.forEach(h => { b = b.subtract(Solid.cylinder("y", [h[0], sg * (L / 2 - depth / 2 + 0.5), h[1]], bore, depth + 1, 24)); });
      s = s ? s.union(b) : b; });
    return { solid: s, pose, z: [z0, z1], x: [x0, x1] };
  }
  // the guard: one planar tube frame (in its own plane, flat underside 0.4 mm so it prints flat), legs 5 mm into sockets
  function guardPaths(S) {
    const g = S.guard, zt = S.top, pin = 5, P = [];
    if (!g) return P;
    const up = (y, h) => [y, zt - pin, y, zt + h]; // a straight leg
    if (g.kind === "hoop") P.push([[-g.span / 2, zt - pin], [-g.span / 2, zt + g.h], [g.span / 2, zt + g.h], [g.span / 2, zt - pin]]);
    if (g.kind === "prerunner") P.push([[-g.span / 2, zt - pin], [-g.span / 2, zt], [-g.spanTop / 2, zt + g.h], [g.spanTop / 2, zt + g.h], [g.span / 2, zt], [g.span / 2, zt - pin]]);
    if (g.kind === "bull") { P.push([[-g.span / 2, zt - pin], [-g.span / 2, zt + g.h], [g.span / 2, zt + g.h], [g.span / 2, zt - pin]]);
      [-1, 1].forEach(sg => P.push([[sg * g.side[0], zt - pin], [sg * g.side[0], zt + g.sideH], [sg * g.side[1], zt + g.sideH * 0.6], [sg * g.side[1], zt - pin]])); }
    if (g.kind === "ranch") { P.push([[-g.span / 2, zt - pin], [-g.span / 2, zt + g.h], [g.span / 2, zt + g.h], [g.span / 2, zt - pin]]);
      [-1, 1].forEach(sg => P.push([[sg * g.inner / 2, zt - pin], [sg * g.inner / 2, zt + g.h]]));
      P.push([[-g.span / 2, zt + g.h * g.mid], [g.span / 2, zt + g.h * g.mid]]); }
    void up;
    return P;
  }
  // the guard sits on the body's top at x = xg, its plane leaning back by `lean` about its foot line
  function guard(S) {
    const g = S.guard; if (!g) return null;
    const r = g.od / 2, xg = S.xb + S.D - S.ct[0] - r - 0.5, zt = S.top, lean = g.lean * DEG, shells = [];
    for (const p of guardPaths(S)) {
      // built flat: path in the local (u = y, v = up the plane) at w = 0, flat underside at w = -r + 0.4
      const loc = p.map(([y, z]) => [y, z - zt, 0]), path = loc.length > 2 ? SH.filletPath(loc, g.R, 6) : loc;
      const tube = SH.sweepOval(path, () => r, () => r, 16, -r + 0.4);
      // place: u → Y, v → up the leaning plane, w → toward the front
      shells.push(tube.map(q => [xg - q[1] * Math.sin(lean) + q[2] * Math.cos(lean), q[0], zt + q[1] * Math.cos(lean) + q[2] * Math.sin(lean)]));
    }
    return { shells, xg, r };
  }

  // ---- mesh helpers ----
  function soup(solid) { const m = solid.toMesh(), I = m.idx, V = m.pos, o = new Float32Array(I.length * 3);
    for (let t = 0; t < I.length; t++) { o[3 * t] = V[3 * I[t]]; o[3 * t + 1] = V[3 * I[t] + 1]; o[3 * t + 2] = V[3 * I[t] + 2]; } return { pos: o, watertight: !!m.watertight }; }
  function volume(p) { let v = 0; for (let i = 0; i < p.length; i += 9) v += (p[i] * (p[i + 4] * p[i + 8] - p[i + 5] * p[i + 7]) - p[i + 1] * (p[i + 3] * p[i + 8] - p[i + 5] * p[i + 6]) + p[i + 2] * (p[i + 3] * p[i + 7] - p[i + 4] * p[i + 6])) / 6; return v; }
  function flip(p) { const o = new Float32Array(p); for (let i = 0; i < o.length; i += 9) for (let k = 0; k < 3; k++) { const t = o[i + 3 + k]; o[i + 3 + k] = o[i + 6 + k]; o[i + 6 + k] = t; } return o; }
  function closed(p) { const E = new Map(), key = (a, b) => a + "|" + b, v = i => `${p[i].toFixed(5)},${p[i + 1].toFixed(5)},${p[i + 2].toFixed(5)}`;
    for (let i = 0; i < p.length; i += 9) { const a = v(i), b = v(i + 3), c = v(i + 6); [[a, b], [b, c], [c, a]].forEach(([s, t]) => E.set(key(s, t), (E.get(key(s, t)) || 0) + 1)); }
    let bad = 0; E.forEach((n, k) => { const [s, t] = k.split("|"); if (n !== 1 || E.get(key(t, s)) !== 1) bad++; }); return bad === 0; }
  function bbox(list) { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    list.forEach(p => { for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], p[i + k]); b[k + 3] = Math.max(b[k + 3], p[i + k]); } }); return b; }
  // area facing down by more than 45° in a print pose (pose maps z; the bed is the lowest point)
  // (the "top" pose is the part turned over about X: a rotation, so a face's print normal is its model normal with z negated)
  function overhang(pos, pose) { const sg = pose === "bottom" ? 1 : -1; let a = 0, zmin = Infinity;
    for (let i = 2; i < pos.length; i += 3) zmin = Math.min(zmin, sg * pos[i]);
    for (let i = 0; i < pos.length; i += 9) { const u = [pos[i + 3] - pos[i], pos[i + 4] - pos[i + 1], pos[i + 5] - pos[i + 2]], w = [pos[i + 6] - pos[i], pos[i + 7] - pos[i + 1], pos[i + 8] - pos[i + 2]];
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n); if (!l) continue;
      const onBed = Math.max(sg * pos[i + 2], sg * pos[i + 5], sg * pos[i + 8]) - zmin < 0.01;
      if (!onBed && sg * n[2] / l < -Math.cos(45 * DEG) - 1e-3) a += l / 2; }
    return a; }

  function build(key, over) {
    const S = Object.assign(params(key), over || {}), b = body(S), B = bosses(S), bs = soup(B.solid), G = guard(S);
    const gs = G ? G.shells.map(soup) : [], bodyBox = bbox([b]);
    const out = { S, pose: B.pose, parts: [{ id: "body", pos: b, closed: closed(b), vol: volume(b) }, { id: "bosses", pos: bs.pos, closed: bs.watertight, vol: volume(bs.pos) }] };
    if (gs.length) { const n = gs.reduce((a, s) => a + s.pos.length, 0), pos = new Float32Array(n); let k = 0; gs.forEach(s => { pos.set(s.pos, k); k += s.pos.length; });
      out.parts.push({ id: "guard", pos, closed: gs.every(s => s.watertight), vol: gs.reduce((a, s) => a + volume(s.pos), 0), shells: gs.length }); }
    out.box = bodyBox; out.overhang = overhang(b, B.pose === "bottom" ? "bottom" : "top"); out.bossZ = B.z; out.bossX = B.x;
    out.all = bbox(out.parts.map(p => p.pos));
    return out;
  }
  return { build, params, section, STYLES, MOUNT, BASE };
}
const api = { make, STYLES, BASE, MOUNT, params };
if (typeof module !== "undefined" && module.exports) module.exports = api; else root.ProtoBumpers = api;
})(typeof self !== "undefined" ? self : this);
