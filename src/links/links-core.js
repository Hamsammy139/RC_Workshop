/* ============================================================================
   src/links/links-core.js — v0.10.0: the Links tab's geometry, VERBATIM from the standalone Link Designer (from
   "const TAU" up to its APP LAYER). tests/links/links-tests.js builds every case through this file and through the frozen
   standalone (oracles/link_designer_frozen-2026-11-29.html): same bytes.
   ========================================================================== */
const TAU = Math.PI * 2;

/* ---------- vector helpers (plain [x,y,z] arrays) ---------- */
const v3 = (x, y, z) => [x, y, z];
const add = (a, b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const scale = (a, s) => [a[0]*s, a[1]*s, a[2]*s];
const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const len3 = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const L = len3(a) || 1; return [a[0]/L, a[1]/L, a[2]/L]; };

/* Rodrigues rotation: rotate vector v about unit axis k by angle (rad) */
function rodrigues(v, k, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const kv = dot(k, v);
  const kxv = cross(k, v);
  return [
    v[0]*c + kxv[0]*s + k[0]*kv*(1-c),
    v[1]*c + kxv[1]*s + k[1]*kv*(1-c),
    v[2]*c + kxv[2]*s + k[2]*kv*(1-c)
  ];
}

/* ---------- shape library: every shape defined as r(theta) ----------
   theta measured from local +x ("right"); shapes fit within a circle of
   diameter D (the UI's "size" control), so all shapes are visually
   comparable at the same nominal diameter. Every shape is sampled at a
   fixed point count N at EQUAL ANGLE STEPS so any two shapes can be
   lofted/morphed into each other point-for-point (used by the head/shaft
   transition taper). */

function rPolygon(theta, verts) {
  // ray from origin at `theta` intersected against a closed polygon
  const dx = Math.cos(theta), dy = Math.sin(theta);
  let best = 0;
  const n = verts.length;
  for (let i = 0; i < n; i++) {
    const a = verts[i], b = verts[(i+1)%n];
    const ex = b[0]-a[0], ey = b[1]-a[1];
    // solve  a + t*e = s*(dx,dy),  t in [0,1], s >= 0
    const denom = dx*ey - dy*ex;
    if (Math.abs(denom) < 1e-12) continue;
    const t = (dx*(-a[1]) - dy*(-a[0])) / denom;
    if (t < -1e-9 || t > 1+1e-9) continue;
    const px = a[0]+t*ex, py = a[1]+t*ey;
    // recover s from whichever axis is better-conditioned — dividing by
    // whichever of dx/dy happens to be merely non-zero (rather than the
    // larger of the two) blows up near an angle where that axis's ray
    // component is only a floating-point hair off zero (e.g. theta=270°,
    // where Math.cos(3*Math.PI/2) isn't exactly 0) and produces a bogus,
    // wildly-oversized radius at that single sample
    const s = Math.abs(dx) > Math.abs(dy) ? px/dx : py/dy;
    if (s > best) best = s;
  }
  return best;
}

/* rescale a polygon's vertices so its farthest vertex sits exactly at
   radius R — every shape here promises "Diameter" as a true maximum
   extent, and a polygon built from independent fractions (a flange
   half-width and a flange height, say) generally overshoots that unless
   its corner distance is normalized back down after the fact */
function capVertsToRadius(verts, R) {
  let maxR = 0;
  for (const [x,y] of verts) maxR = Math.max(maxR, Math.hypot(x,y));
  const k = maxR > 1e-9 ? R/maxR : 1;
  return verts.map(([x,y]) => [x*k, y*k]);
}

function hexVerts(D) {
  const R = D/2, verts = [];
  for (let i = 0; i < 6; i++) { const a = TAU*i/6 + Math.PI/6; verts.push([R*Math.cos(a), R*Math.sin(a)]); }
  return verts; // regular hexagon's vertices already sit exactly on R — capVertsToRadius would be a no-op
}
function ibeamVerts(D, flangeFrac, webFrac, flangeTFrac) {
  const R = D/2;
  const fh = R*flangeFrac, wh = R*webFrac, ft = R*flangeTFrac;
  const verts = [
    [wh, R-ft], [fh, R-ft], [fh, R], [-fh, R], [-fh, R-ft], [-wh, R-ft],
    [-wh, -(R-ft)], [-fh, -(R-ft)], [-fh, -R], [fh, -R], [fh, -(R-ft)], [wh, -(R-ft)]
  ];
  return capVertsToRadius(verts, R); // the flange's outer corner, not R itself, was the true extremity
}

const SHAPES = {
  round: { label: "Round", desc: "Classic round rod. Strongest for a given diameter, no orientation to worry about.",
    r: (theta, D) => D/2 },

  hex: { label: "Hex", desc: "Wrench flats all the way down the shaft. Good grip for hand-tightening, distinct rock-crawler look.",
    r: (theta, D) => rPolygon(theta, hexVerts(D)) },

  square_round: { label: "Rounded square", desc: "Flat-faced with soft corners — prints clean on any face, efficient use of material.",
    r: (theta, D, P) => {
      const R=D/2, n=(P&&P.sqN)||4.2, c=Math.abs(Math.cos(theta)), s=Math.abs(Math.sin(theta));
      // this superellipse's own diagonal (45°) is its farthest point once n>2,
      // not its flat face — normalize by that diagonal so Diameter still caps
      // the shape's true extent instead of just its flat-side width
      const diag = 1 / Math.pow(2*Math.pow(Math.SQRT1_2, n), 1/n);
      return (R/diag) / Math.pow(Math.pow(c,n)+Math.pow(s,n), 1/n);
    } },

  d_flat: { label: "D-flat", desc: "One wrench flat on the underside. Lower profile toward the flat, round everywhere else.",
    r: (theta, D, P) => { const R=D/2, flatFrac=(P&&P.flatFrac)||0.22, flatY=R*(1-flatFrac);
      const s = Math.sin(theta);
      if (s < -1e-9) { const rr = flatY/(-s); return Math.min(R, rr); }
      return R; } },

  double_d: { label: "Double-D", desc: "Wrench flats on both top and bottom — grip it from either side.",
    r: (theta, D, P) => { const R=D/2, flatFrac=(P&&P.flatFrac)||0.22, flatY=R*(1-flatFrac);
      const s = Math.sin(theta);
      if (Math.abs(s) > 1e-9) { const rr = flatY/Math.abs(s); return Math.min(R, rr); }
      return R; } },

  teardrop: { label: "Teardrop (experimental)", desc: "Rounded trailing edge tapering to a point. Aim the point with Point direction — into oncoming rock strikes, it sheds contact like a hull rather than snagging square-on.",
    r: (theta, D, P) => { const R=D/2, p=(P&&P.sharp)||1.7, phase=((P&&P.pointDeg)||0)*Math.PI/180;
      let t = theta - phase; t = Math.atan2(Math.sin(t), Math.cos(t)); // wrap to [-pi,pi]
      const c = Math.cos(t/2);
      return R * Math.pow(Math.max(0,c), p); } },

  ellipse: { label: "Ellipse / aero", desc: "Flattened oval. Lower swept frontal area than round at the same width — a shape borrowed from wing-strut and pushrod fairings.",
    r: (theta, D, P) => { const a=D/2, b=a*((P&&P.aspect)||0.62);
      const cs=Math.cos(theta), sn=Math.sin(theta);
      return (a*b)/Math.hypot(b*cs, a*sn); } },

  trilobe: { label: "Tri-lobe", desc: "Rounded-triangle relief, like a tri-lobular fastener shank. Trims material and weight while keeping most of the round shape's stiffness.",
    r: (theta, D, P) => { const R=D/2, amp=(P&&P.amp)||0.16, phase=((P&&P.phaseDeg)||90)*Math.PI/180;
      return R*(1-amp+amp*Math.cos(3*(theta-phase))); } },

  ibeam: { label: "I-beam", desc: "Flanged channel section. The lightest option for the 12mm size — most of a round bar's bending stiffness for noticeably less mass and filament.",
    r: (theta, D) => rPolygon(theta, ibeamVerts(D, 0.95, 0.30, 0.22)) }
};

function sampleShape(shapeId, D, params, N) {
  const s = SHAPES[shapeId] || SHAPES.round;
  const pts = new Array(N);
  for (let i = 0; i < N; i++) {
    const th = TAU*i/N;
    const r = Math.max(0.05, s.r(th, D, params));
    pts[i] = [r*Math.cos(th), r*Math.sin(th)];
  }
  return pts;
}

/* hole (bore) profile: plain circle, or circle + one small relief flute
   (a shallow inward notch run the full hole depth) so trapped air/epoxy
   has somewhere to go past the rod as it's pushed into a blind hole */
function sampleHole(D, flute, N) {
  const R = D/2, pts = new Array(N);
  const fluteHalf = flute ? 0.35 : 0; // radians half-width
  const fluteDepth = flute ? Math.min(R*0.28, 0.6) : 0;
  for (let i = 0; i < N; i++) {
    const th = TAU*i/N;
    let r = R;
    if (flute) {
      let d = Math.abs(th - Math.PI); d = Math.min(d, TAU-d); // centered at theta=PI
      if (d < fluteHalf) r = R - fluteDepth*Math.cos((d/fluteHalf)*(Math.PI/2));
    }
    pts[i] = [r*Math.cos(th), r*Math.sin(th)];
  }
  return pts;
}

/* ---------- path builder: straight segments joined by 3D bends ----------
   segLen[i]  length of straight segment i        (i = 0..nSeg-1)
   bendDeg[i] deflection angle at the joint AFTER segment i (i = 0..nSeg-2)
   bendAz[i]  azimuth (deg, rotation of the bend axis about the incoming
              tangent) — 0 keeps every bend in one plane ("flat" link),
              90/180/270 kick a bend sideways/opposite for a true 3D dogleg
   Returns { pts[], frames[] } where frames[k] = {t,r,u} is the RIGID frame
   for the straight run of segment k (constant along that whole segment),
   plus a special frames[] entry per interior joint carrying the *bisected*
   miter frame (see buildStations). */
function buildPath(segLen, bendDeg, bendAz) {
  const nSeg = segLen.length;
  const dirs = [[1,0,0]];
  const rights = [], ups = [];
  const worldUp = Math.abs(dirs[0][2]) > 0.99 ? [0,1,0] : [0,0,1];
  let up0 = norm(sub(worldUp, scale(dirs[0], dot(worldUp, dirs[0]))));
  let right0 = norm(cross(up0, dirs[0]));
  up0 = norm(cross(dirs[0], right0));
  rights.push(right0); ups.push(up0);

  const axes = [], halfAngles = [];
  for (let i = 0; i < nSeg-1; i++) {
    const az = (bendAz[i]||0) * Math.PI/180;
    const ang = (bendDeg[i]||0) * Math.PI/180;
    const t = dirs[i], r = rights[i], u = ups[i];
    // bend axis: the current "up" rotated by azimuth about the tangent
    const axis = norm(rodrigues(u, t, az));
    const nt = norm(rodrigues(t, axis, ang));
    const nr = norm(rodrigues(r, axis, ang));
    const nu = norm(rodrigues(u, axis, ang));
    dirs.push(nt); rights.push(nr); ups.push(nu);
    axes.push(axis); halfAngles.push(ang/2);
  }

  const pts = [[0,0,0]];
  for (let i = 0; i < nSeg; i++) pts.push(add(pts[i], scale(dirs[i], segLen[i])));

  return { pts, dirs, rights, ups, axes, halfAngles };
}

/* ---------- generic ring / loft / cap builders ---------- */
function ring(prof2d, frame, pos) {
  // prof2d: N [x,y] pairs in the LOCAL right/up plane -> world 3D points
  const { r, u } = frame;
  return prof2d.map(([x, y]) => add(pos, add(scale(r, x), scale(u, y))));
}

function pushTri(out, a, b, c) {
  out.push(a[0],a[1],a[2], b[0],b[1],b[2], c[0],c[1],c[2]);
}

/* connect two same-length rings with a quad strip (2 tris per edge) */
function loftRings(ringA, ringB, out, flip) {
  const n = ringA.length;
  for (let i = 0; i < n; i++) {
    const j = (i+1) % n;
    const a0=ringA[i], a1=ringA[j], b0=ringB[i], b1=ringB[j];
    if (!flip) { pushTri(out,a0,b0,b1); pushTri(out,a0,b1,a1); }
    else       { pushTri(out,a0,b1,b0); pushTri(out,a0,a1,b1); }
  }
}

/* fan-triangulate a flat disk (single ring, e.g. the floor of a blind hole) */
function capDisk(ringPts, out, flip) {
  const n = ringPts.length;
  let c = [0,0,0]; for (const p of ringPts) c = add(c, p); c = scale(c, 1/n);
  for (let i = 0; i < n; i++) {
    const j = (i+1) % n;
    if (!flip) pushTri(out, c, ringPts[i], ringPts[j]);
    else       pushTri(out, c, ringPts[j], ringPts[i]);
  }
}

/* ---------- top-level assembly ---------- */
/* P = {
     shaftD, shaftShape, shaftParams,
     headShape ('round'|'hex'|'match'), headD_A, headD_B,
     headLen_A, headLen_B, transLen_A, transLen_B,
     holeD_A, holeD_B, holeDepth_A, holeDepth_B, holeFlute,
     segLen[], bendDeg[], bendAz[],
     N (point count, default 48)
   } */
function buildLinkMesh(P) {
  const N = P.N || 48;
  const path = buildPath(P.segLen, P.bendDeg, P.bendAz);
  const nSeg = P.segLen.length;

  const shaftProf = sampleShape(P.shaftShape, P.shaftD, P.shaftParams, N);
  const headShapeA = P.headShape === "match" ? P.shaftShape : P.headShape;
  const headShapeB = headShapeA;
  const headProfA = sampleShape(headShapeA, P.headD_A, P.headShape === "match" ? P.shaftParams : null, N);
  const headProfB = sampleShape(headShapeB, P.headD_B, P.headShape === "match" ? P.shaftParams : null, N);

  // defensive clamp: a bore can never be asked to reach past the head's own
  // silhouette (matters most for a hex/shaped head, whose inscribed radius
  // is well under its circumscribed diameter) — independent of whatever the
  // caller passed in, so a bad UI combination can't produce broken geometry
  const minRadius = (prof) => prof.reduce((m,p) => Math.min(m, Math.hypot(p[0],p[1])), Infinity);
  const headMinRA = minRadius(headProfA), headMinRB = minRadius(headProfB);
  const holeD_A_eff = Math.min(P.holeD_A, headMinRA*2*0.88);
  const holeD_B_eff = Math.min(P.holeD_B, headMinRB*2*0.88);
  const holeProfA = sampleHole(holeD_A_eff, P.holeFlute, N);
  const holeProfB = sampleHole(holeD_B_eff, P.holeFlute, N);

  const frame0 = { t: path.dirs[0], r: path.rights[0], u: path.ups[0] };
  const frameLast = { t: path.dirs[nSeg-1], r: path.rights[nSeg-1], u: path.ups[nSeg-1] };

  // outward-pointing head axes (tip is OUTSIDE the shaft, i.e. behind seg0 / ahead of segLast)
  const tipA_pos = sub(path.pts[0], scale(frame0.t, P.transLen_A + P.headLen_A));
  const shoulderA_pos = sub(path.pts[0], scale(frame0.t, P.transLen_A));
  const tipB_pos = add(path.pts[nSeg], scale(frameLast.t, P.transLen_B + P.headLen_B));
  const shoulderB_pos = add(path.pts[nSeg], scale(frameLast.t, P.transLen_B));

  // ---- outer skin: one continuous station list from tip A to tip B ----
  const stations = [];
  stations.push({ pos: tipA_pos, frame: frame0, prof: headProfA });
  stations.push({ pos: shoulderA_pos, frame: frame0, prof: headProfA });
  stations.push({ pos: path.pts[0], frame: frame0, prof: shaftProf });
  for (let k = 1; k < nSeg; k++) {
    const axis = path.axes[k-1], half = path.halfAngles[k-1];
    const jf = {
      t: norm(rodrigues(path.dirs[k-1], axis, half)),
      r: norm(rodrigues(path.rights[k-1], axis, half)),
      u: norm(rodrigues(path.ups[k-1], axis, half))
    };
    stations.push({ pos: path.pts[k], frame: jf, prof: shaftProf });
  }
  stations.push({ pos: path.pts[nSeg], frame: frameLast, prof: shaftProf });
  stations.push({ pos: shoulderB_pos, frame: frameLast, prof: headProfB });
  stations.push({ pos: tipB_pos, frame: frameLast, prof: headProfB });

  const out = [];
  const rings = stations.map(s => ring(s.prof, s.frame, s.pos));
  for (let i = 0; i < rings.length-1; i++) loftRings(rings[i], rings[i+1], out, false);

  // ---- end caps (flat tip faces, annulus around the hole) ----
  const tipA_outer = rings[0], tipB_outer = rings[rings.length-1];
  const tipA_inner = ring(holeProfA, frame0, tipA_pos);
  const tipB_inner = ring(holeProfB, frameLast, tipB_pos);
  loftRings(tipA_outer, tipA_inner, out, true);
  loftRings(tipB_outer, tipB_inner, out, false);

  // ---- bore walls + blind-hole floors ----
  // depth is likewise clamped to stay inside the constant-section boss, never
  // reaching into the taper (where the outer surface is already shrinking
  // toward the shaft and could end up thinner than the hole itself)
  const holeDepth_A_eff = Math.max(0.8, Math.min(P.holeDepth_A, P.headLen_A - 0.8));
  const holeDepth_B_eff = Math.max(0.8, Math.min(P.holeDepth_B, P.headLen_B - 0.8));
  const holeBottomA_pos = add(tipA_pos, scale(frame0.t, holeDepth_A_eff));
  const holeBottomB_pos = sub(tipB_pos, scale(frameLast.t, holeDepth_B_eff));
  const holeBottomA = ring(holeProfA, frame0, holeBottomA_pos);
  const holeBottomB = ring(holeProfB, frameLast, holeBottomB_pos);
  loftRings(tipA_inner, holeBottomA, out, false);
  loftRings(tipB_inner, holeBottomB, out, true);
  capDisk(holeBottomA, out, true);
  capDisk(holeBottomB, out, false);

  // Several sub-pieces above were stitched from independently-built rings;
  // rather than hand-deriving the right "flip" at every seam, run a general
  // orientation pass: propagate consistent winding across every shared edge
  // (flood fill over triangle adjacency), then use signed volume to choose
  // outward vs. inward for the whole connected result.
  let pos = fixWinding(new Float32Array(out));
  if (signedVolume(pos) < 0) pos = flipWinding(pos);

  return {
    pos,
    meta: {
      path, tipA_pos, tipB_pos, headProfA, headProfB,
      headMinRA, headMinRB,
      holeD_A_eff, holeD_B_eff,
      holeDepth_A_eff, holeDepth_B_eff
    }
  };
}

/* Propagate consistent triangle winding across the whole mesh: two triangles
   sharing an edge are "consistent" iff they traverse that shared edge in
   opposite directions (the standard half-edge orientation rule). BFS from
   triangle 0, flipping any neighbor found traversing a shared edge the same
   way. Assumes (and the caller has verified via signedVolume/edge counts)
   the mesh is a closed 2-manifold, so every edge has exactly one neighbor. */
function fixWinding(pos) {
  const tri = pos.length/9;
  const key = (i) => `${Math.round(pos[i]*1000)},${Math.round(pos[i+1]*1000)},${Math.round(pos[i+2]*1000)}`;
  const verts = new Array(tri*3);
  for (let t = 0; t < tri; t++) for (let c = 0; c < 3; c++) verts[t*3+c] = key(t*9+c*3);

  const edgeMap = new Map(); // "k1|k2" -> [{tri, slot}]
  const addEdge = (a, b, t, slot) => {
    const k = a+">"+b;
    if (!edgeMap.has(k)) edgeMap.set(k, []);
    edgeMap.get(k).push({ t, slot });
  };
  for (let t = 0; t < tri; t++) {
    const a = verts[t*3], b = verts[t*3+1], c = verts[t*3+2];
    addEdge(a, b, t, 0); addEdge(b, c, t, 1); addEdge(c, a, t, 2);
  }

  const flipped = new Uint8Array(tri);
  const visited = new Uint8Array(tri);
  const order = [0]; visited[0] = 1;
  const flip3 = (t) => { // swap vertex 1 & 2 of triangle t in-place
    const b = t*9;
    for (let k = 0; k < 3; k++) { const tmp = pos[b+3+k]; pos[b+3+k] = pos[b+6+k]; pos[b+6+k] = tmp; }
    const tmp = verts[t*3+1]; verts[t*3+1] = verts[t*3+2]; verts[t*3+2] = tmp;
  };

  for (let head = 0; head < order.length; head++) {
    const t = order[head];
    const a = verts[t*3], b = verts[t*3+1], c = verts[t*3+2];
    const edges = [[a,b],[b,c],[c,a]];
    for (const [x, y] of edges) {
      // same-direction neighbor = inconsistent; opposite-direction = consistent
      const same = edgeMap.get(x+">"+y) || [];
      const opp = edgeMap.get(y+">"+x) || [];
      for (const {t:nt} of same) if (nt !== t && !visited[nt]) { flip3(nt); visited[nt]=1; order.push(nt); }
      for (const {t:nt} of opp) if (nt !== t && !visited[nt]) { visited[nt]=1; order.push(nt); }
    }
  }
  return pos;
}

function signedVolume(pos) {
  let v = 0;
  for (let i = 0; i < pos.length; i += 9) {
    const ax=pos[i],ay=pos[i+1],az=pos[i+2], bx=pos[i+3],by=pos[i+4],bz=pos[i+5], cx=pos[i+6],cy=pos[i+7],cz=pos[i+8];
    v += (ax*(by*cz-bz*cy) - ay*(bx*cz-bz*cx) + az*(bx*cy-by*cx));
  }
  return v/6;
}
function flipWinding(pos) {
  const out = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 9) {
    out[i]=pos[i]; out[i+1]=pos[i+1]; out[i+2]=pos[i+2];
    out[i+3]=pos[i+6]; out[i+4]=pos[i+7]; out[i+5]=pos[i+8];
    out[i+6]=pos[i+3]; out[i+7]=pos[i+4]; out[i+8]=pos[i+5];
  }
  return out;
}


