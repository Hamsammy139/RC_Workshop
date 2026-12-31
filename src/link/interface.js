/* ============================================================================
   RAIL INTERFACE (spec §3) -- the skid's rail face is the master.
   Pure: reads only the skid model M = SkidCore.buildModel(P) and P.

   Interface frame I = the skid's G frame projected onto the rail face:
     x = G.X (+ toward End A), z = G.Z (belly datum at z = 0).
   For each rail side s (+1 = the +Y face, -1 = the -Y face):
     RI_s = { side, contacts:[poly...], contact: poly (largest), holes:[...],
              railThk, widY, monotone, xRange:[xa,xb], zRange:[zlo,zhi], notes:[] }
   A contact polygon is CCW in (x, z). It is the part of the skid's XZ profile
   (M.Aouter) whose side face actually lies on the rail plane y = s*widY/2:
   the plan region M.plan is solid there (no plan taper pulling the face back,
   no link pocket or rail-corner relief breaking through it).
   ========================================================================== */
function makeInterface(SK) {
  const EPS = 1e-6;

  /* x where the face at side s is solid: the plan region B contains the point
     just inside the rail plane. B is applied in the mesh frame, which is the
     tilted seat's own frame when the seat is tilted (M.frame): there the face
     boundaries are vertical in seat coordinates, i.e. leaning in G. */
  function faceSolid(planM, W, s, x) { return SK.windingAt(planM, x, s * (W / 2 - EPS)) > 0; }
  function contactIntervals(planM, W, s, lo, hi) {
    const n = Math.max(200, Math.ceil((hi - lo) / 0.05));
    const xs = [];
    for (let i = 0; i <= n; i++) xs.push(lo + (hi - lo) * i / n);
    planM.forEach(p => p.forEach(q => { if (q[0] > lo && q[0] < hi) { xs.push(q[0] - 1e-7, q[0] + 1e-7); } }));
    xs.sort((a, b) => a - b);
    const refine = (a, b, sa) => { // a has state sa, b has !sa
      for (let k = 0; k < 64; k++) { const m = (a + b) / 2; if (faceSolid(planM, W, s, m) === sa) a = m; else b = m; }
      return sa ? a : b; // the solid side's end
    };
    const out = []; let cur = null, prevX = xs[0], prevS = faceSolid(planM, W, s, xs[0]);
    if (prevS) cur = [lo, null];
    for (let i = 1; i < xs.length; i++) {
      const x = xs[i], st = faceSolid(planM, W, s, x);
      if (st !== prevS) {
        const xb = refine(prevX, x, prevS);
        if (st) cur = [xb, null]; else { cur[1] = xb; out.push(cur); cur = null; }
      }
      prevX = x; prevS = st;
    }
    if (cur) { cur[1] = hi; out.push(cur); }
    return out.filter(iv => iv[1] - iv[0] > 1e-4);
  }
  /* Sutherland–Hodgman against one half-plane */
  function clipHalf(poly, axis, val, keepBelow) {
    const inside = p => keepBelow ? p[axis] <= val : p[axis] >= val;
    const out = [];
    for (let i = 0, n = poly.length; i < n; i++) {
      const a = poly[i], b = poly[(i + 1) % n], ia = inside(a), ib = inside(b);
      if (ia) out.push(a);
      if (ia !== ib) { const t = (val - a[axis]) / (b[axis] - a[axis]); const q = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]; q[axis] = val; out.push(q); }
    }
    return out;
  }
  function clipX(poly, xa, xb) {
    if (xa === -Infinity && xb === Infinity) return poly.slice();
    let p = poly;
    if (xa > -Infinity) p = clipHalf(p, 0, xa, false);
    if (p.length && xb < Infinity) p = clipHalf(p, 0, xb, true);
    return p.length >= 3 ? SK.orient(p, 1) : null;
  }
  /* lower / upper chains of a CCW polygon split at its leftmost-lowest and
     rightmost-lowest vertices; x-monotone when the lower chain never steps
     back in x and the upper chain never steps forward. */
  function chains(poly) {
    let iL = 0, iR = 0;
    poly.forEach((p, i) => {
      const L = poly[iL], R = poly[iR];
      if (p[0] < L[0] - 1e-12 || (Math.abs(p[0] - L[0]) <= 1e-12 && p[1] < L[1])) iL = i;
      if (p[0] > R[0] + 1e-12 || (Math.abs(p[0] - R[0]) <= 1e-12 && p[1] < R[1])) iR = i;
    });
    const n = poly.length, lower = [], upper = [];
    for (let i = iL; ; i = (i + 1) % n) { lower.push(poly[i]); if (i === iR) break; }
    for (let i = iR; ; i = (i + 1) % n) { upper.push(poly[i]); if (i === iL) break; }
    let mono = true;
    for (let i = 1; i < lower.length; i++) if (lower[i][0] < lower[i - 1][0] - 1e-9) mono = false;
    for (let i = 1; i < upper.length; i++) if (upper[i][0] > upper[i - 1][0] + 1e-9) mono = false;
    return { lower, upper, monotone: mono };
  }
  function pointInPoly(poly, x, z) { return SK.windingAt([poly], x, z) !== 0; }

  /* every Y-direction hole that opens on face s, centres read from the model */
  function facesHoles(M, P, s, contacts) {
    const H = [];
    const onFace = (x, z) => contacts.some(c => pointInPoly(c, x, z));
    (M.bolts || []).forEach(b => H.push({ id: b.end, end: b.end, role: "link", kind: "bolt", x: b.x, z: b.z, d: 2 * b.r, depth: null, nut: 0 }));
    (M.railHoles || []).forEach((h, i) => {
      const sides = h.thru ? [1, -1] : h.side === "both" ? [1, -1] : h.side === "-Y" ? [-1] : [1];
      if (!sides.includes(s)) return;
      H.push({ id: "R" + (i + 1), role: "rail", kind: h.thru ? "thru" : "blind", x: h.x, z: h.z, d: 2 * h.r,
        depth: h.thru ? null : h.depth, nut: h.thru && h.nut ? (h.nut === s ? 1 : -1) : 0, line: h.line });
    });
    H.forEach(h => { h.onFace = onFace(h.x, h.z); });
    return H;
  }

  function railInterface(M, P, s) {
    const notes = [];
    const F = M.frame, W = P.widY;
    // the profile in the mesh frame (seat coordinates when the seat is tilted)
    const A = F ? M.Aouter.map(p => F.toSeat(p[0], p[1])) : M.Aouter;
    let lo = Infinity, hi = -Infinity; A.forEach(p => { lo = Math.min(lo, p[0]); hi = Math.max(hi, p[0]); });
    const ivs = contactIntervals(M.planM || M.plan, W, s, lo, hi);
    let contacts = [];
    // an interval that runs to the profile's own end is not clipped there (keeps the skid's exact vertices)
    ivs.forEach(([xa, xb]) => {
      const full = xa <= lo + 1e-6 && xb >= hi - 1e-6;
      if (full) { contacts.push((M.sliderFace || M.Aouter).slice()); return; } // v0.68.0: the shell skid's rails stop short of its belly; its sliders don't
      let c = clipX(A, xa <= lo + 1e-6 ? -Infinity : xa, xb >= hi - 1e-6 ? Infinity : xb);
      if (c && F) c = SK.orient(c.map(q => F.toVeh(q[0], q[1])), 1);
      if (c) contacts.push(c);
    });
    // a sideways tower stands clear of the rail face unless it reaches it
    if (M.tower) {
      const reach = s > 0 ? M.tower.y1 >= P.widY / 2 - 1e-6 : M.tower.y0 <= -P.widY / 2 + 1e-6;
      if (!reach) contacts = contacts.map(c => { const q = clipHalf(c, 1, M.T, true); return q.length >= 3 ? SK.orient(q, 1) : null; }).filter(Boolean);
    }
    contacts.sort((a, b) => Math.abs(SK.polyArea(b)) - Math.abs(SK.polyArea(a)));
    if (contacts.length > 1) notes.push("The rail face is broken into " + contacts.length + " pieces (a pocket or relief cuts through it).");
    const contact = contacts[0] || null;
    let monotone = true, xa = Infinity, xb = -Infinity, zlo = Infinity, zhi = -Infinity;
    contacts.forEach(c => { if (!chains(c).monotone) monotone = false; c.forEach(p => { xa = Math.min(xa, p[0]); xb = Math.max(xb, p[0]); zlo = Math.min(zlo, p[1]); zhi = Math.max(zhi, p[1]); }); });
    let flare = 0; for (let x = M.xmin; x <= M.xmax; x += 0.25) flare = Math.max(flare, M.faceAt(x, s) - P.widY / 2);
    if (flare > 0.01) notes.push(`The skid's side flares ${flare.toFixed(2)} mm past the rail line — it will bind on the rail.`);
    const holes = facesHoles(M, P, s, contacts);
    return { side: s, contacts, contact, holes, railThk: P.railThk, widY: P.widY, monotone, xRange: [xa, xb], zRange: [zlo, zhi], notes };
  }

  /* exact comparison of two interfaces (polygons and holes) */
  function sameInterface(a, b) {
    if (!a || !b || a.contacts.length !== b.contacts.length || a.holes.length !== b.holes.length) return false;
    for (let k = 0; k < a.contacts.length; k++) {
      const p = a.contacts[k], q = b.contacts[k]; if (p.length !== q.length) return false;
      for (let i = 0; i < p.length; i++) if (p[i][0] !== q[i][0] || p[i][1] !== q[i][1]) return false;
    }
    for (let i = 0; i < a.holes.length; i++) { const h = a.holes[i], g = b.holes[i];
      if (h.id !== g.id || h.x !== g.x || h.z !== g.z || h.d !== g.d || h.kind !== g.kind || h.depth !== g.depth || h.nut !== g.nut || h.onFace !== g.onFace) return false; }
    return true;
  }
  function interfaces(M, P) {
    const plus = railInterface(M, P, 1), minus = railInterface(M, P, -1);
    return { plus, minus, same: sameInterface(plus, minus), bySide: s => (s > 0 ? plus : minus) };
  }
  /* screw size implied by a skid hole diameter (tap or clearance) */
  function holeNominal(d) {
    if (d < 2.45) return { size: "M2.5", key: null, tap: d < 2.4, clear: 2.9, cbD: 5.0, cbDepth: 1.8 };
    if (d < 3.6) return { size: "M3", key: "m3", tap: d < 3.1 };
    if (d < 4.6) return { size: "M4", key: "m4", tap: d < 4.2 };
    if (d < 5.6) return { size: "M5", key: "m5", tap: d < 5.2 };
    return { size: "M6", key: "m6", tap: d < 6.2 };
  }
  return { railInterface, interfaces, sameInterface, chains, clipX, clipHalf, contactIntervals, faceSolid, holeNominal, pointInPoly };
}
if (typeof module !== "undefined") module.exports = { makeInterface };
