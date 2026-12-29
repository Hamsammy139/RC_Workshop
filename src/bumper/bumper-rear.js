/* ============================================================================
   src/bumper/bumper-rear.js — v0.6.0: the rear bumper's own features (Rear_Bumper_Designer_Spec.md §7, §8).
   Loaded in both bumper IIFEs, after bumper-body.js and before bumper-styles.js. build.js puts BP_END ("front" / "rear")
   before the files; with no BP_END (the Node tests' loader) the end is the front. Everything here is inert on the front:
   BR_DEFAULTS join the UI's keys only on the rear, and every hook in bumper-body.js returns the front's numbers unchanged
   unless BP_REAR, so the Front bumper tab builds byte-identically and keeps its tags.

   Frame: the bumper's own (X from B1 toward the face, Y across, Z up, B1 at 0). On the rear the whole bumper is turned
   180° about Z into the truck, so +X runs rearward. The parts never know which end they are on (spec §3.1).

   What is here:
     the HITCH        a decorative 2 in receiver at 1/10 (opening 5.1 square, collar 7.5, pin Ø1.6) in the body's centre
     FACES            pipe (a swept round top edge with a 45° chin, its own closed shell) and channel (a groove: one boolean)
     REAR DETAILS     step top (flat, no top chamfer), diamond plate (real geometry, printed facing up), corner steps,
                      reflective-tape band, plate lights, light pockets (with Ø2 wire channels), sensor dimples, the plate part
     READOUTS         the departure angle (the flatbed's solver, verbatim), the keep-outs (bed / body above, vehicle profile)
   ========================================================================== */
const BP_REAR = typeof BP_END !== "undefined" && BP_END === "rear";
const BR_DEFAULTS = {
  bfFace: "plain", bfPipeD: 11.4, bfPipeP: 2, bfChanD: 1.2, bfChanLip: 3,                     // face sections (§7.6)
  rhPos: "low", rhZ: "", rhIn: 5.1, rhLen: 8, rhCollar: true, rhPin: true,                     // the decorative receiver (§7.2)
  rsStep: false, rsTex: false, rsCorner: false, rsCornerW: 14, rsCornerD: 10, rsCornerH: 4,     // step, diamond plate, corner steps (§7.5)
  rsTape: false, rsTapeW: 5, rpLights: "none",                                                  // tape band, plate lights (§7.3)
  rlKind: "none", rlX: 70, rlZ: "", rlDepth: 2, rsSensors: 0, rsSensorD: 2.2,                   // light pockets, sensor dimples (§7.4)
  rbGroundZ: 49, rbTireD: 120.7,                                                                // ground (§7.1): readouts only
  rkOn: false, rkZ: 30, rkX: 60, rkKeep: ""                                                     // above the bumper (§7.9)
};
// the keys that shape a part (quick builds reset these); the ground and keep-out keys are the truck's, so they stay
const BR_PART_KEYS = Object.keys(BR_DEFAULTS).filter(k => !/^(rb|rk)[A-Z]/.test(k));
const BR_TEX = { pitch: 3, h: 0.4, a: 1.2, b: 0.45 }; // the flatbed's diamond plate: pitch 3, 0.4 high; each diamond 2.4 × 0.9
const BR_RECV = { collar: 7.5 / 5.1, collarL: 1.3, proud: 0.6, pin: 1.6, pinAt: 6.4, wall: 1.2 }; // the flatbed's receiver, scaled with the opening
const BR_WIRE = 2;
const BR_LIGHTS = {
  oval: { label: "Oval tail 16.5 × 5.7", w: 16.5, h: 5.7, shape: "stadium" },
  round: { label: "Round tail Ø10.2", w: 10.2, h: 10.2, shape: "circle" },
  led3: { label: "3 mm LED", w: 3.1, h: 3.1, shape: "circle" },
  led5: { label: "5 mm LED", w: 5.1, h: 5.1, shape: "circle" },
  rect17: { label: "17 × 5 rectangular", w: 17, h: 5, shape: "rect" },
  rect22: { label: "22 × 5 rectangular", w: 22, h: 5, shape: "rect" },
  cube: { label: "Cube 7.6", w: 7.6, h: 7.6, shape: "rect" }
};
const BR_FACE_LABEL = { plain: "plain", pipe: "pipe", channel: "channel" };
const BR_HITCH_LABEL = { low: "low, under the plate", plate: "set back under the plate", off: "off" };

/* ---------- the rear quick builds (spec §8; numbers from the prototype run, tools/proto-rear-bumper.js) ---------- */
const BR_STYLES = {
  step:      { label: "Rear step", set: { bfW: 200, bfWc: 130, bfH: 28, bfTop: 23.5, bfD: 16, bfSweep: 10, bfKick: 3, bfCbX: 5, bfCbZ: 5,
               rsStep: true, rsTex: true, bfPlateOn: true, rpLights: "1.6", rhPos: "low" } },
  ranchpipe: { label: "Ranch pipe", set: { bfW: 196, bfWc: 150, bfH: 32, bfTop: 27.5, bfD: 22, bfSweep: 0, bfKick: 0, bfTipD: 1, bfCbX: 4, bfCbZ: 4,
               bfFace: "pipe", bfPipeD: 11.4, bfPipeP: 2, rsStep: true, rsTex: true, bfPlateOn: true, bfPlatePos: "offset", bfPlateY: -50, rhPos: "low" } },
  ranchchan: { label: "Ranch channel", set: { bfW: 196, bfWc: 150, bfH: 28, bfTop: 23.5, bfD: 20, bfSweep: 0, bfKick: 0, bfTipD: 1, bfCbX: 4, bfCbZ: 4,
               bfFace: "channel", rsStep: true, rsTex: true, bfPlateOn: true, rhPos: "low" } },
  modular:   { label: "Modular plate", set: { bfW: 200, bfWc: 110, bfH: 30, bfTop: 25.5, bfD: 22, bfSweep: 20, bfKick: 6, bfKickMode: "bevel", bfCbX: 5, bfCbZ: 5, bfCtX: 2, bfCtZ: 2,
               bfPlateOn: true, rpLights: "1.6", rlKind: "cube", rlX: 47, rsSensors: 4, rsCorner: true, bkOn: true, rhPos: "low" } },
  highclear: { label: "High-clearance", set: { bfW: 190, bfWc: 96, bfH: 30, bfTop: 25.5, bfD: 20, bfSweep: 25, bfKick: 18, bfKickFrom: 0.05, bfCbX: 10, bfCbZ: 7, bfTipD: 0.7,
               bfPlateOn: true, rhPos: "plate", bkOn: true, bgKind: "corners", bgOD: 6.35, bgH: 18, bgSide1: 62, bgSide2: 82, bgLean: 10, bgR: 6 } },
  midclear:  { label: "Mid-width, lifted ends (160)", set: { bfW: 160, bfWc: 96, bfH: 30, bfTop: 25.5, bfD: 20, bfSweep: 25, bfKick: 18, bfKickFrom: 0.05, bfCbX: 10, bfCbZ: 7, bfTipD: 0.7,
               bfPlateOn: true, rhPos: "plate", bkOn: true } },
  stubby:    { label: "Stubby (124)", set: { bfW: 124, bfWc: 92, bfH: 28, bfTop: 23.5, bfD: 20, bfSweep: 40, bfKick: 0, bfCtX: 3, bfCtZ: 3, bfCbX: 3, bfCbZ: 3, bfTipD: 0.75,
               bfPlateOn: true, bkOn: true, rhPos: "low" } },
  workbody:  { label: "Work-body step (arm down)", set: { bpT: 3.2, bpArmDir: "down", bfW: 200, bfWc: 120, bfH: 26, bfTop: 5, bfD: 18, bfSweep: 0, bfKick: 0, bfTipD: 1, bfCbX: 3, bfCbZ: 3,
               rsStep: true, rsTex: true, rsTape: true, rhPos: "low" } }
};

/* ---------- the flatbed's departure solver (RC Crawler Flatbed Generator kernel.departureAngle, verbatim) ---------- */
// a: how far behind the rear axle, h: how high above the ground, R: the tyre's radius. The steepest ramp the point clears.
function departureAngle(a,h,R){const f=al=>(h-R)*Math.cos(al)-a*Math.sin(al)+R; if(f(Math.PI/2)>=0)return 90; if(f(0)<=0)return 0; let lo=0,hi=Math.PI/2; for(let i=0;i<80;i++){const m=(lo+hi)/2; if(f(m)>0)lo=m; else hi=m;} return lo*180/Math.PI;}
// every vertex of every rigid part (bumper frame), the slot's height zSlot (bumper frame), the ground's height above the slot,
// the rear reach (axle → B1) and the tyre Ø. Returns the minimum angle, the limiting part and point (spec §7.1.1)
function brDeparture(meshes, reach, zSlot, groundZ, tireD) {
  const R = Math.max(1, tireD / 2), zg = zSlot - groundZ; let best = { deg: Infinity, part: null, x: 0, z: 0, a: 0, h: 0 };
  meshes.forEach(m => { const p = m.pos; for (let i = 0; i < p.length; i += 3) { const a = reach + p[i], h = p[i + 2] - zg; if (a <= 0) continue;
    if (h > 0 && best.deg < 90 && (h - R) * Math.cos(best.al) - a * Math.sin(best.al) + R > 1e-9) continue; // still clear at the best angle so far: can't be lower
    const d = departureAngle(a, h, R); if (d < best.deg - 1e-9) best = { deg: d, al: d * Math.PI / 180, part: m.part, x: p[i], z: p[i + 2], a, h }; } });
  if (!best.part) best.deg = 90;
  best.axle = { x: -reach, z: zg + R }; best.R = R; best.zg = zg;
  return best;
}
const brPartName = id => /^mount/.test(id || "") ? "mount plate" : id === "bar" ? "crossing bar" : id === "body" ? "body" : id === "guard" ? "guard" : id === "licplate" ? "plate" : id || "—";

/* ---------- small geometry helpers ---------- */
function brHull(pts) { // convex hull, counter-clockwise (monotone chain)
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], up = [];
  p.forEach(q => { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 1e-12) lo.pop(); lo.push(q); });
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 1e-12) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
function brShape(kind, w, h) { // a pocket's outline (u across, v up), centred
  const L = BR_LIGHTS[kind]; w = w || L.w; h = h || L.h;
  if (L.shape === "circle") return circ(0, 0, w / 2, 24);
  if (L.shape === "stadium") { const r = h / 2, a = w / 2 - r, o = []; for (let k = 0; k <= 10; k++) { const t = -Math.PI / 2 + Math.PI * k / 10; o.push([a + r * Math.cos(t), r * Math.sin(t)]); }
    for (let k = 0; k <= 10; k++) { const t = Math.PI / 2 + Math.PI * k / 10; o.push([-a + r * Math.cos(t), r * Math.sin(t)]); } return o; }
  return bfRRect(w, h, Math.min(0.4, w / 4, h / 4), 0, 0, 3);
}
// a swept shell from a section function: closed by construction (the same as bfBodyTris, any number of points)
function brSweepTris(ys, secOf) {
  const secs = ys.map(y => secOf(y).map(([x, z]) => [x, y, z])), n = secs[0].length, tri = [];
  const T = (a, b, c) => tri.push([a, b, c]);
  for (let i = 0; i + 1 < secs.length; i++) { const A = secs[i], C = secs[i + 1]; for (let j = 0; j < n; j++) { const j1 = (j + 1) % n; T(A[j], C[j], C[j1]); T(A[j], C[j1], A[j1]); } }
  const e0 = secs[0], e1 = secs[secs.length - 1];
  for (let j = 1; j + 1 < n; j++) { T(e0[0], e0[j], e0[j + 1]); T(e1[0], e1[j + 1], e1[j]); }
  let v = 0; tri.forEach(([a, b, c]) => { v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; });
  return v < 0 ? tri.map(([a, b, c]) => [a, c, b]) : tri;
}
// diamond plate: rhombi on a 3 mm grid, turned ±45° in a checker, standing 0.4 on the plane z (raw triangles, closed shells)
function brDiamonds(x0, x1, y0, y1, z, keep) {
  const o = [], { pitch, h, a, b } = BR_TEX, nx = Math.floor((x1 - x0) / pitch), ny = Math.floor((y1 - y0) / pitch);
  if (nx < 1 || ny < 1) return o;
  const ox = x0 + (x1 - x0 - nx * pitch) / 2 + pitch / 2, oy = y0 + (y1 - y0 - ny * pitch) / 2 + pitch / 2, zb = z - 0.02, zt = z + h;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const cx = ox + i * pitch, cy = oy + j * pitch; if (keep && !keep(cx, cy)) continue;
    const s = (i + j) % 2 ? 1 : -1, u = [Math.SQRT1_2, s * Math.SQRT1_2], v = [-u[1], u[0]];
    const q = [[cx + a * u[0], cy + a * u[1]], [cx + b * v[0], cy + b * v[1]], [cx - a * u[0], cy - a * u[1]], [cx - b * v[0], cy - b * v[1]]];
    const P = (p, zz) => [p[0], p[1], zz];
    o.push(P(q[0], zt), P(q[1], zt), P(q[2], zt), P(q[0], zt), P(q[2], zt), P(q[3], zt));
    o.push(P(q[0], zb), P(q[2], zb), P(q[1], zb), P(q[0], zb), P(q[3], zb), P(q[2], zb));
    for (let k = 0; k < 4; k++) { const p = q[k], r = q[(k + 1) % 4]; o.push(P(p, zb), P(r, zb), P(r, zt), P(p, zb), P(r, zt), P(p, zt)); }
  }
  return o;
}
const brFlat = arr => { const f = new Float32Array(arr.length * 3); arr.forEach((p, i) => { f[3 * i] = p[0]; f[3 * i + 1] = p[1]; f[3 * i + 2] = p[2]; }); return f; };
const brOn = P => BP_REAR && P && P.bsStyle === "body";
const brR = P => Object.assign({}, BR_DEFAULTS, P); // headless callers may pass the style keys only

/* ---------- hooks called from bumper-body.js (each returns the front's value unchanged off the rear) ---------- */
// the step: no top chamfer. 0.02, not 0: a section with two coincident corners leaves degenerate faces in the swept shell
// (the same happens on the front with Top chamfer 0 and no booleans: noted in HANDOFF), so the step keeps a hair of a chamfer
function brSpec(P, B) { if (!brOn(P)) return B; const Q = brR(P); if (Q.rsStep) { B.ctx = 0.02; B.ctz = 0.02; } return B; }
// the textured step, the corner landings and the pipe face print best right way up (spec §7.5)
function brPreferBottom(P) { if (!brOn(P)) return false; const Q = brR(P); return !!(Q.rsTex || Q.rsCorner || Q.bfFace === "pipe"); }
// the pipe: its centre C, radius r, and the chin's foot on the face (Q); per section
function brPipe(P, S) { const Q = brR(P), r = Math.max(2, +Q.bfPipeD / 2), p = Math.max(0, +Q.bfPipeP), C = [S.xf - r + p, S.zt - r];
  const T = [C[0] + r * Math.SQRT1_2, C[1] - r * Math.SQRT1_2], t = (S.xf - 1) - T[0]; return { r, p, C, foot: [S.xf - 1, T[1] + t] }; }
// the top of the flat face at a section (the plate, the lights and the groove keep below it)
function brFaceHi(P, B, S) {
  const hi = S.zt - S.ctz; if (!brOn(P) || brR(P).bfFace !== "pipe") return hi;
  return Math.min(hi, brPipe(P, S).foot[1] - 0.5);
}
// the receiver: where it sits (null when off). sb: how far the mouth is set back (a notch under the plate)
function brHitch(P, B) {
  if (!brOn(P)) return null; const Q = brR(P); if (Q.rhPos === "off") return null;
  const S = bfSection(B, 0), ri = Math.max(2, +Q.rhIn || 5.1), co = ri * BR_RECV.collar, sb = Q.rhPos === "plate" ? Math.min(6, 0.3 * S.D) : 0;
  const zAuto = S.zb + BR_RECV.wall + ri / 2, zc = bfBlank(Q.rhZ) ? zAuto : +Q.rhZ, len = Math.max(2, +Q.rhLen || 8);
  const top = (Q.rhCollar ? zc + co / 2 : zc + ri / 2) + (sb > 0 ? 1 : 0); // what the plate must clear
  return { ri, co, sb, zc, zAuto, auto: bfBlank(Q.rhZ), len, xm: S.xf - sb, top, half: (Q.rhCollar ? co / 2 : ri / 2) + (sb > 0 ? 1 : 0), collar: !!Q.rhCollar, pin: !!Q.rhPin, S };
}
// the plate's Auto height on the rear: above the receiver when they share the centre (spec §7.3)
function brPlateZ(P, B, z, PL) {
  const H = brHitch(P, B); if (!H) return z;
  if (Math.abs(PL.y) > PL.Wp / 2 + H.half + 0.5) return z; // the plate is beside the receiver
  return Math.max(z, H.top + 1 + PL.Hp / 2);
}

/* ---------- the rear body's additions: cutters, shells, raw triangles, tokens, checks (called from bfBuild) ---------- */
function brBody(P, B, PO, L, T, BM, PL, G, chk) {
  if (!brOn(P)) return null;
  const Q = brR(P), { Solid } = csgK(), SH = shK(), S0 = bfSection(B, 0), out = { cutters: [], shells: [], raw: [], tokens: [], info: {}, parts: [], wires: [] };
  const lo0 = S0.zb + S0.cbz, hi0 = brFaceHi(P, B, S0), bw = Math.min(Math.max(2, +P.bfBoss), L / 2), keepY = []; // y-ranges on the centre's face already used
  const up = PO.pose === "bottom";
  // ---- the face: pipe (its own swept shell) or channel (a groove, cut later round the plate and the receiver) ----
  const face = Q.bfFace === "pipe" || Q.bfFace === "channel" ? Q.bfFace : "plain";
  if (face === "pipe") {
    const pp = brPipe(P, S0), n = 20, ys = bfStations(B);
    // the section: the chin foot on the face, the 45° chin up to the circle, the arc over the top to the back, straight down and
    // back along the bottom (both inside the body): convex, nothing facing down past 45° but the flat bottom
    const secOf = y => { const S = bfSection(B, y), f = brPipe(P, S), pts = [f.foot];
      for (let k = 0; k <= n; k++) { const t = -Math.PI / 4 + (5 * Math.PI / 4) * k / n; pts.push([f.C[0] + f.r * Math.cos(t), f.C[1] + f.r * Math.sin(t)]); }
      pts.push([f.C[0] - f.r, f.foot[1]]); return brHull(pts); };
    const counts = new Set(ys.map(y => secOf(y).length));
    if (counts.size === 1) out.raw.push(brSweepTris(ys, secOf)); else chk("warn", "The pipe face couldn't follow these wings: left off.", "bfFace");
    if (pp.foot[1] < lo0 + 2) chk("bad", `The Ø${fT(2 * pp.r)} pipe leaves no flat face under it (${f2(Math.max(0, pp.foot[1] - lo0))} mm): a smaller pipe or a taller face.`, "bfPipeD");
    if (!up) chk("info", "Printed upside down, the pipe's round top sits on the bed: it needs supports (Print pose: Right way up prints it clean).", "bfPose");
    out.tokens.push("pp" + fT(2 * pp.r)); out.info.pipe = { d: 2 * pp.r, proud: pp.p, chinZ: pp.foot[1] };
  }
  // ---- the receiver (decorative, in the body: decision 4, 10) ----
  const H = brHitch(P, B);
  if (H) {
    const ri = H.ri, co = H.co, zc = H.zc, xm = H.xm, S = H.S;
    if (H.sb > 0) out.cutters.push(Solid.box(xm, S.xf + 1, -co / 2 - 1, co / 2 + 1, S.zb - 1, zc + co / 2 + 1)); // the notch under the plate
    out.cutters.push(Solid.box(xm - H.len, xm + (H.collar ? BR_RECV.proud + 1 : 1), -ri / 2, ri / 2, zc - ri / 2, zc + ri / 2));
    if (H.pin && H.len >= BR_RECV.pinAt + 0.8) out.cutters.push(Solid.cylinder("z", [xm - BR_RECV.pinAt, 0, (S.zb - 1 + zc) / 2], BR_RECV.pin / 2, zc - S.zb + 1, 16));
    else if (H.pin) chk("info", `The receiver is ${fT(H.len)} deep: too short for the pin hole (${fT(BR_RECV.pinAt)} from the mouth).`, "rhLen");
    if (H.collar) { // the collar: a square tube on the face; back far enough to meet the body under a chamfer
      let back = xm - 0.7; if (H.sb === 0) for (let k = 0; k <= 8; k++) back = Math.min(back, bfFrontX(S, zc - co / 2 + co * k / 8) - 0.3);
      const sq = (w, cu, cv) => [[cu - w / 2, cv - w / 2], [cu + w / 2, cv - w / 2], [cu + w / 2, cv + w / 2], [cu - w / 2, cv + w / 2]];
      out.shells.push(Solid.prism(sq(co, 0, zc), [sq(ri, 0, zc)], back, xm + BR_RECV.proud, "x")); }
    const deep = xm - S.xb;
    if (deep < H.len + BR_RECV.wall - 1e-9) chk("warn", `The receiver (${fT(H.len)} deep) leaves ${f2(Math.max(0, deep - H.len))} mm behind it (want ${fT(BR_RECV.wall)}): shorten it to ${fT(Math.max(2, Math.floor((deep - BR_RECV.wall) * 2) / 2))}.`, "rhLen");
    if (zc - ri / 2 < S.zb + BR_RECV.wall - 1e-6) chk("bad", `The receiver's opening is ${f2(Math.max(0, zc - ri / 2 - S.zb))} above the body's bottom (want ${fT(BR_RECV.wall)}): move the hitch up (Height: Auto).`, "rhZ");
    if (zc + H.half > S0.zt - 1e-6) chk("bad", "The receiver runs out of the body's top: move the hitch down, or use a taller face.", "rhZ");
    if (H.half + 0.5 > L / 2 - bw) chk("bad", "The receiver runs into the mount bosses' bores: move the hitch, or use a wider frame.", "rhIn");
    if (P.bfGapOn && xm - H.len < B.xb + 0.5) chk("bad", "The receiver runs into the body-panel gap: shorten it.", "rhLen");
    if (PL && Math.abs(PL.y) < PL.Wp / 2 + H.half && PL.z - PL.Hp / 2 < H.top + 0.5) chk("bad", `The receiver runs into the plate recess: move the hitch down, the plate up or to one side (Position: Offset), or use a taller face.`, "rhZ");
    keepY.push([-H.half - 1, H.half + 1, zc - H.half, H.top]);
    out.tokens.push(H.sb > 0 ? "rhp" : "rh");
    out.info.hitch = { opening: ri, collar: H.collar ? co : null, depth: H.len, centreZ: zc, auto: H.auto, setBack: H.sb, pin: H.pin && H.len >= BR_RECV.pinAt + 0.8 ? { d: BR_RECV.pin, fromMouth: BR_RECV.pinAt } : null, pos: Q.rhPos };
  }
  if (PL) keepY.push([PL.y - PL.Wp / 2 - 1, PL.y + PL.Wp / 2 + 1, PL.z - PL.Hp / 2, PL.z + PL.Hp / 2]);
  // ---- plate lights: two holes over the plate, wired to the back face ----
  const wire = (y, z, xFace) => { out.cutters.push(Solid.box(B.xb - 1, xFace, y - BR_WIRE / 2, y + BR_WIRE / 2, z - BR_WIRE / 2, z + BR_WIRE / 2)); out.wires.push({ y, z, s: BR_WIRE }); }; // v0.8.2: a solid mount block carries them on
  if (PL && (Q.rpLights === "1.6" || Q.rpLights === "3.1")) {
    const d = +Q.rpLights, z = PL.z + PL.Hp / 2 + 1 + d / 2, ys = [PL.y - PL.Wp / 4, PL.y + PL.Wp / 4];
    if (z + d / 2 > hi0 - 0.4) chk("warn", `No room for the plate lights over the plate (${f2(hi0 - PL.z - PL.Hp / 2)} mm; they need ${f2(d + 1.4)}): not cut.`, "rpLights");
    else { ys.forEach(y => { out.cutters.push(Solid.cylinder("x", [S0.xf - 1, y, z], d / 2, 4.2, 16)); wire(y, z, S0.xf - 2); }); out.tokens.push("plt" + (d > 2 ? "3" : "")); out.info.plateLights = { d, n: 2, z }; keepY.push([ys[0] - d, ys[1] + d, z - d / 2, z + d / 2]); }
  }
  // ---- light pockets: a pair, on the centre's face or the wrapped ends, each with a wire channel to the back face ----
  if (BR_LIGHTS[Q.rlKind]) {
    const Lt = BR_LIGHTS[Q.rlKind], yA = Math.abs(+Q.rlX) || 0, depth = Math.max(0.6, +Q.rlDepth || 2), made = [];
    [-1, 1].forEach(sg => {
      const y = sg * yA, S = bfSection(B, y), lo = S.zb + S.cbz, hi = brFaceHi(P, B, S), zc = bfBlank(Q.rlZ) ? (lo + hi) / 2 : +Q.rlZ;
      if (yA + Lt.w / 2 > B.W / 2 - 1) { if (sg > 0) chk("warn", `The ${Lt.label} lights at ±${fT(yA)} run off the body's ends: not cut.`, "rlX"); return; }
      if (hi - lo < Lt.h + 1.6 - 1e-9) { if (sg > 0) chk("warn", `The face is ${f2(hi - lo)} mm tall at the ${Lt.label.toLowerCase()} lights; they need ${f2(Lt.h + 1.6)}. Not cut.`, "rlKind"); return; }
      if (zc - Lt.h / 2 < lo - 1e-6 || zc + Lt.h / 2 > hi + 1e-6) { if (sg > 0) chk("warn", `The lights at ${f2(zc)} run onto a chamfer: set their height between ${f2(lo + Lt.h / 2)} and ${f2(hi - Lt.h / 2)}, or Auto.`, "rlZ"); return; }
      const hit = keepY.find(k => y + Lt.w / 2 > k[0] && y - Lt.w / 2 < k[1] && zc + Lt.h / 2 > k[2] && zc - Lt.h / 2 < k[3]);
      if (hit) { if (sg > 0) chk("warn", `The lights at ±${fT(yA)} run into the plate or the receiver: move them out.`, "rlX"); return; }
      // the face's outward normal at y (the wrapped ends lean back)
      const g = (bfSection(B, yA + 0.25).xf - bfSection(B, Math.max(0, yA - 0.25)).xf) / (yA + 0.25 - Math.max(0, yA - 0.25)), nl = Math.hypot(1, g), n = [1 / nl, -sg * g / nl, 0];
      const at = [S.xf, y, zc], pocket = SH.place(Solid.prism(brShape(Q.rlKind), [], -1, depth, "z"), [-n[0], -n[1], 0], [at[0] + n[0] * 0, at[1], at[2]]);
      out.cutters.push(pocket); wire(y, zc, S.xf - depth + 0.5);
      if (Math.abs(y) + BR_WIRE / 2 > (P.bfBossSolid ? L / 2 : L / 2 - bw) - 0.5 && Math.abs(y) - BR_WIRE / 2 < L / 2 + T + 0.5) chk("warn", `The light's wire channel at ${fT(y)} runs through a mount boss or plate: move the lights.`, "rlX");
      made.push({ y, z: zc }); keepY.push([y - Lt.w / 2 - 1, y + Lt.w / 2 + 1, zc - Lt.h / 2, zc + Lt.h / 2]);
    });
    if (made.length) { out.tokens.push("lt" + Q.rlKind.replace(/^rect/, "r").replace(/^led/, "led")); out.info.lights = { kind: Q.rlKind, label: Lt.label, w: Lt.w, h: Lt.h, depth, at: made }; }
  }
  // ---- sensor dimples: on the centre's face, high up, clear of the rest ----
  const ns = Math.round(+Q.rsSensors || 0);
  if (ns === 2 || ns === 4) {
    const d = Math.max(0.8, +Q.rsSensorD || 2.2), z = hi0 - Math.max(d / 2 + 1, 0.22 * (hi0 - lo0)), f = ns === 2 ? [0.3] : [0.18, 0.3], made = [];
    f.forEach(k => [-1, 1].forEach(sg => { const y = sg * k * B.Wc;
      if (keepY.some(q => y + d / 2 + 0.6 > q[0] && y - d / 2 - 0.6 < q[1] && z + d / 2 > q[2] - 0.6 && z - d / 2 < q[3] + 0.6)) return;
      out.cutters.push(Solid.cylinder("x", [S0.xf + 0.2, y, z], d / 2, 1.6, 16)); made.push(y); keepY.push([y - d / 2 - 0.5, y + d / 2 + 0.5, z - d / 2, z + d / 2]); }));
    if (made.length < ns) chk("warn", `${ns - made.length} sensor dimple${ns - made.length === 1 ? "" : "s"} would run into the plate, the lights or the receiver: not cut.`, "rsSensors");
    if (made.length) { out.tokens.push("sn" + made.length); out.info.sensors = { n: made.length, d, z }; }
  }
  // ---- the channel and the tape band: grooves along the centre's face, broken round what is already there ----
  const groove = (zlo, zhi, dep, ymax) => {
    const cuts = keepY.filter(k => k[3] > zlo && k[2] < zhi).map(k => [k[0] - 1, k[1] + 1]).sort((a, b) => a[0] - b[0]); let y = -ymax, n = 0;
    cuts.concat([[ymax, ymax]]).forEach(([a, b]) => { if (a - y > 2) { out.cutters.push(Solid.box(S0.xf - dep, S0.xf + 1, y, Math.min(a, ymax), zlo, zhi)); n++; } y = Math.max(y, b); });
    return n; };
  const ends = B.sweep === 0 && B.tipD >= 1 && B.kick === 0 && B.drop === 0;
  if (face === "channel") {
    const lip = Math.max(1, +Q.bfChanLip || 3), dep = Math.max(0.4, +Q.bfChanD || 1.2), zlo = lo0 + lip, zhi = hi0 - lip, ymax = ends ? B.W / 2 - lip : B.Wc / 2;
    if (zhi - zlo < 3) chk("warn", `No room for the channel: the face is ${f2(hi0 - lo0)} tall with ${fT(lip)} lips.`, "bfChanLip");
    else { groove(zlo, zhi, dep, ymax); out.tokens.push("ch"); out.info.channel = { depth: dep, zlo, zhi, toEnds: ends };
      if (!ends) chk("info", "With wrapped or lifted ends the channel stops at the centre's ends.", "bfFace"); }
  }
  if (Q.rsTape) {
    const w = Math.max(1, +Q.rsTapeW || 5), zc = (lo0 + hi0) / 2, used = face === "channel" && out.info.channel;
    const z0 = used ? lo0 + 0.5 : zc - w / 2, z1 = z0 + w;
    if (z1 > hi0 || z0 < lo0) chk("warn", "No room for the tape band on the face.", "rsTapeW");
    else { groove(z0, z1, 0.4, ends ? B.W / 2 - 2 : B.Wc / 2 - 1); out.tokens.push("tb" + fT(w)); out.info.tape = { w, z: z0 }; }
  }
  // ---- corner steps: landings notched into the top of each wing ----
  if (Q.rsCorner) {
    const cw = Math.max(4, +Q.rsCornerW), cd = Math.max(3, +Q.rsCornerD), ch = Math.max(1, +Q.rsCornerH), St = bfSection(B, B.W / 2), Sm = bfSection(B, B.W / 2 - cw / 2);
    if (B.W / 2 - cw < B.Wc / 2) chk("warn", `The corner steps (${fT(cw)} wide) reach into the centre: make them narrower than the ends (${fT((B.W - B.Wc) / 2)}).`, "rsCornerW");
    if (ch > St.h - 6) chk("bad", `The corner steps (${fT(ch)} down) leave ${f2(Math.max(0, St.h - ch))} mm of the tips: make them shallower.`, "rsCornerH");
    else { const x0 = Math.min(St.xf, Sm.xf) - cd, z0 = Math.max(St.zt, Sm.zt) - ch;
      [-1, 1].forEach(sg => out.cutters.push(Solid.box(x0, Math.max(St.xf, Sm.xf) + 2, sg > 0 ? B.W / 2 - cw : -B.W / 2 - 1, sg > 0 ? B.W / 2 + 1 : -B.W / 2 + cw, z0, Math.max(St.zt, Sm.zt) + 1)));
      out.tokens.push("cs"); out.info.corners = { w: cw, d: cd, h: ch, x0, z: z0 };
      if (!up) chk("info", "Printed upside down, the corner steps need supports: Right way up prints them clean.", "rsCorner"); }
  }
  // ---- the diamond plate on the step (and the corner landings): only facing up in the print ----
  if (Q.rsTex) {
    if (!up) chk("info", "The diamond step would face the bed: left smooth. Lower the bumper so it prints facing up (bottom 4.5 below the lower anchor).", "rsTex");
    else {
      const ctx = B.straight && B.fixedCh ? B.fixedCh.ctx : S0.ctx, xa = S0.xb + 0.8, xb = S0.xf - ctx - 0.8 - (face === "pipe" ? 2 * brPipe(P, S0).r - brPipe(P, S0).p : 0);
      const yb = B.Wc / 2 - 1.2, guardOK = (x, y) => !(G && G.legs.some(Lg => Math.hypot(Lg.foot[0] - x, Lg.foot[1] - y) < G.r + BF_GAP + BF_INSET + 1.6));
      let n = 0;
      if (xb - xa >= BR_TEX.pitch) { const d = brDiamonds(xa, xb, -yb, yb, S0.zt, guardOK); out.raw.push(d); n += d.length / 36; }
      if (out.info.corners) { const c = out.info.corners; [-1, 1].forEach(sg => { const d = brDiamonds(c.x0 + 0.8, bfSection(B, B.W / 2).xf - 0.8, sg > 0 ? B.W / 2 - c.w + 0.8 : -B.W / 2 + 0.8, sg > 0 ? B.W / 2 - 0.8 : -B.W / 2 + c.w - 0.8, c.z, (x, y) => bfInside(B, [x, y, c.z - 0.1])); out.raw.push(d); n += d.length / 36; }); }
      if (n) { out.tokens.push(Q.rsStep ? "std" : "td"); out.info.texture = { n, pitch: BR_TEX.pitch, h: BR_TEX.h }; }
    }
  }
  if (Q.rsStep && !out.tokens.includes("std")) out.tokens.push("st");
  if (Q.rsStep) out.info.step = { depth: S0.D, flat: true };
  // ---- the plate part: print it flat, or use a sticker ----
  if (PL) {
    const pts = bfRRect(PL.W, PL.H, Math.max(0.05, PL.R), 0, 0), pos = brFlat(brSweepPlate(pts, PL.T));
    const st = bfSoupStats(pos);
    out.parts.push({ id: "licplate", kind: "plate", label: "License plate", pos: brPlateWorld(PL), print: pos, watertight: st.watertight, openEdges: st.openEdges, vol: st.vol, shells: 1,
      tokens: [PL.s ? `lp${PL.s}` : `lp${fT(PL.W)}x${fT(PL.H)}`, `th${fT(PL.T)}`] });
  }
  return out;
}
// a flat plate from an outline (u, v), T thick, on z = 0 (triangles)
function brSweepPlate(pts, T) {
  const o = [], n = pts.length, P3 = (p, z) => [p[0], p[1], z];
  for (let i = 1; i + 1 < n; i++) o.push(P3(pts[0], T), P3(pts[i], T), P3(pts[i + 1], T), P3(pts[0], 0), P3(pts[i + 1], 0), P3(pts[i], 0));
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; o.push(P3(a, 0), P3(b, 0), P3(b, T), P3(a, 0), P3(b, T), P3(a, T)); }
  return o;
}
// the plate in its recess (bumper frame): x through its thickness
function brPlateWorld(PL) {
  const pts = bfRRect(PL.W, PL.H, Math.max(0.05, PL.R), PL.y, PL.z), x0 = PL.xf - PL.depth, f = brSweepPlate(pts, PL.T), o = new Float32Array(f.length * 3);
  f.forEach((p, i) => { o[3 * i] = x0 + p[2]; o[3 * i + 1] = p[0]; o[3 * i + 2] = p[1]; });
  for (let i = 0; i < o.length; i += 9) for (let k = 0; k < 3; k++) { const t = o[i + 3 + k]; o[i + 3 + k] = o[i + 6 + k]; o[i + 6 + k] = t; } // (z, u, v) → (x, y, z) is a reflection: keep the faces outward
  return o;
}

/* ---------- relevance (greyed controls) on the rear ---------- */
function brRelevance(P) {
  const R = {}, un = (id, why) => { if (!R[id]) R[id] = { why, kind: "unused" }; };
  if (P.bsStyle !== "body") { BR_PART_KEYS.forEach(id => un(id, "The rear details and the hitch are built into the full-width body: pick the body style to add them.")); return R; }
  if (P.bfFace !== "pipe") ["bfPipeD", "bfPipeP"].forEach(id => un(id, "Only the pipe face."));
  if (P.bfFace !== "channel") ["bfChanD", "bfChanLip"].forEach(id => un(id, "Only the channel face."));
  if (P.rhPos === "off") ["rhZ", "rhIn", "rhLen", "rhCollar", "rhPin"].forEach(id => un(id, "No hitch."));
  if (!P.rsCorner) ["rsCornerW", "rsCornerD", "rsCornerH"].forEach(id => un(id, "The corner steps are off."));
  if (!P.rsTape) un("rsTapeW", "The tape band is off.");
  if (!P.bfPlateOn) un("rpLights", "The license-plate recess is off.");
  if (P.rlKind === "none") ["rlX", "rlZ", "rlDepth"].forEach(id => un(id, "No light pockets."));
  if (!(+P.rsSensors > 0)) un("rsSensorD", "No sensor dimples.");
  return R;
}
function brKeepRelevance(P) { const R = {}; if (!P.rkOn) ["rkZ", "rkX"].forEach(id => { R[id] = { why: "The keep-out is off.", kind: "unused" }; }); return R; }

/* ---------- keep-outs: the bed or body above, and the vehicle profile's (spec §7.9, §9) ---------- */
// meshes in the bumper frame; P: rkOn / rkZ / rkX; prof: the profile's keep-outs already in the bumper frame
function brKeepChecks(meshes, P, prof) {
  const out = { list: [], slab: null, clear: null, hits: [] };
  const solid = meshes.filter(m => !m.ghost && m.part !== "licplate"), upper = solid.filter(m => !/^mount/.test(m.part) && m.part !== "bar"); // the bed: the body, the guard, the corner tubes
  if (P.rkOn) {
    const zk = +P.rkZ, xk = +P.rkX; let deep = 0, gap = Infinity, who = null, ahead = Infinity;
    upper.forEach(m => { const p = m.pos; for (let i = 0; i < p.length; i += 3) { const x = p[i], z = p[i + 2]; if (x <= xk) { if (z - zk > deep) { deep = z - zk; who = m.part; } gap = Math.min(gap, zk - z); } else ahead = Math.min(ahead, x - xk); } });
    out.slab = { x1: xk, z0: zk }; out.clear = { gap, ahead, deep, who };
    if (deep > 1e-6) out.list.push({ lvl: "bad", msg: `The ${brPartName(who)} is ${f2(deep)} into the bed above: lower the top to ${fT(Math.floor((+P.bfTop - deep - 1) * 2) / 2)} (or raise the keep-out).`, id: "rkZ", fixTop: +(+P.bfTop - deep - 1).toFixed(2) });
    else if (gap < 1) out.list.push({ lvl: "warn", msg: `Only ${f2(Math.max(0, gap))} mm under the bed above: 1 mm or more.`, id: "rkZ" });
  }
  (prof || []).forEach(k => { let n = 0, who = null;
    solid.forEach(m => { const p = m.pos; for (let i = 0; i < p.length; i += 3) if (p[i] > k.x0 && p[i] < k.x1 && p[i + 1] > k.y0 && p[i + 1] < k.y1 && p[i + 2] > k.z0 && p[i + 2] < k.z1) { n++; who = m.part; } });
    if (n) { out.hits.push(k.name); out.list.push({ lvl: "bad", msg: `The ${brPartName(who)} runs into the vehicle profile's keep-out "${k.name}".`, id: "rkKeep" }); } });
  return out;
}
// rc-vehicle-profile v1, read only (spec §7.1.3): the numbers this tab uses, and the keep-outs in the truck frame
function brProfile(o) {
  if (!o || typeof o !== "object") return { err: "That isn't a vehicle profile." };
  if (o.format && o.format !== "rc-vehicle-profile") return { err: "That isn't an rc-vehicle-profile file." };
  if (o.formatVersion !== undefined && +o.formatVersion > 1) return { err: `Vehicle profile version ${o.formatVersion} is newer than this tab reads (1).` };
  const c = o.chassis || {}, t = o.tires || o.tyres || {}, b = o.body || {}, num = v => isFinite(+v) && v !== null && v !== "" ? +v : null;
  const r = { wb: num(c.wb), frameTop: num(c.frameTop), railH: num(c.railH), tireD: num(t.dia), rearOverhang: num(b.rearOverhang), keepouts: [] };
  if (r.frameTop !== null && r.railH !== null) r.groundZ = +(r.frameTop - r.railH / 2).toFixed(3);
  (Array.isArray(o.keepouts) ? o.keepouts : []).forEach((k, i) => { if (!k || !Array.isArray(k.pos) || !Array.isArray(k.size)) return;
    const e = { name: String(k.name || "keep-out " + (i + 1)).slice(0, 40), pos: k.pos.slice(0, 3).map(Number), size: k.size.slice(0, 3).map(Number), mirror: !!k.mirror };
    if (e.pos.concat(e.size).every(isFinite)) r.keepouts.push(e); });
  if (r.wb === null && r.groundZ === undefined && r.tireD === null && !r.keepouts.length) return { err: "The profile has none of the numbers this tab uses (chassis.wb, chassis.frameTop + railH, tires.dia, keepouts)." };
  return r;
}
// the profile's keep-outs (truck frame: x from the front axle, rear axle at −wb; z above the ground) in the bumper frame
function brKeepBoxes(list, wb, reach, zSlot, groundZ) {
  const out = [];
  (list || []).forEach(k => { const sides = k.mirror && Math.abs(k.pos[1]) > 1e-9 ? [1, -1] : [1];
    sides.forEach(s => { const cx = -k.pos[0] - wb - reach, cy = -s * k.pos[1], cz = k.pos[2] - groundZ + zSlot, h = k.size.map(v => Math.abs(v) / 2);
      out.push({ name: k.name, x0: cx - h[0], x1: cx + h[0], y0: cy - h[1], y1: cy + h[1], z0: cz - h[2], z1: cz + h[2] }); }); });
  return out;
}
