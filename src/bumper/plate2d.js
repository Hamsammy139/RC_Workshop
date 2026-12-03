/* ============================================================================
   src/bumper/plate2d.js — 2D plate helpers (rounded outlines, slots, lands, prism mesher, DXF/SVG)
   Ported VERBATIM from the standalone RC Skid Plate Designer v0.5.0 (index.html lines 2019–2143).
   Runs inside the BumperApp scope (build.js), after src/bumper/deps.js; tests/bumper/bumper-tests.js proves the
   meshes, checks and exports byte-identical to the frozen standalone app (oracles/skid_plate_designer_v0.5.0_*.html).
   ========================================================================== */
/* ============================================================================
   v0.5 PARTS: the other mount plate (E12) and Front bumper (E13) — pure geometry, no DOM.
   Both are flat plates: a closed outline (rounded with exact tangent arcs) minus holes, extruded to a thickness.
   They reuse the slab mesher with ONE z-level (a prism), so the same weld and manifold checks apply.
   ========================================================================== */
/* round the corners of a CCW polygon. V: [{ p:[x,y], rc (radius if convex), rv (radius if concave), arcOut (arc id of the edge leaving it) }]
   returns sampled points (<= 7.5 deg per arc step), the arc id of every edge (null = straight line) and the arc table (for true-arc DXF) */
function roundPoly(V, arcs) {
  arcs = arcs || [];
  const n = V.length, info = V.map((v, i) => {
    const a = V[(i - 1 + n) % n].p, b = v.p, c = V[(i + 1) % n].p;
    const e1 = [b[0] - a[0], b[1] - a[1]], e2 = [c[0] - b[0], c[1] - b[1]], l1 = Math.hypot(e1[0], e1[1]), l2 = Math.hypot(e2[0], e2[1]);
    if (l1 < 1e-9 || l2 < 1e-9) return null;
    const u1 = [e1[0] / l1, e1[1] / l1], u2 = [e2[0] / l2, e2[1] / l2], cr = u1[0] * u2[1] - u1[1] * u2[0], dot = u1[0] * u2[0] + u1[1] * u2[1];
    const phi = Math.atan2(Math.abs(cr), dot), r = cr > 0 ? (v.rc || 0) : (v.rv || 0);
    if (!(r > 0) || phi < 1e-3) return null;
    return { u1, u2, l1, l2, cr, phi, r, t: r * Math.tan(phi / 2) };
  });
  const clamped = [];
  info.forEach((I, i) => {
    if (!I) return;
    const prev = info[(i - 1 + n) % n], next = info[(i + 1) % n];
    const tMax = Math.min(I.l1 * (prev ? 0.49 : 0.98), I.l2 * (next ? 0.49 : 0.98));
    if (I.t > tMax) { I.t = tMax; I.r = tMax / Math.tan(I.phi / 2); clamped.push(i); }
  });
  const pts = [], eArc = [];
  V.forEach((v, i) => {
    const I = info[i], out = v.arcOut === undefined ? null : v.arcOut;
    if (!I) { pts.push([v.p[0], v.p[1]]); eArc.push(out); return; }
    const A = [v.p[0] - I.u1[0] * I.t, v.p[1] - I.u1[1] * I.t], B = [v.p[0] + I.u2[0] * I.t, v.p[1] + I.u2[1] * I.t];
    const left = I.cr > 0, nr = left ? [-I.u1[1], I.u1[0]] : [I.u1[1], -I.u1[0]], C = [A[0] + nr[0] * I.r, A[1] + nr[1] * I.r];
    const a0 = Math.atan2(A[1] - C[1], A[0] - C[0]), sw = left ? I.phi : -I.phi, ns = Math.max(1, Math.ceil(I.phi / (7.5 * Math.PI / 180) - 1e-9));
    const id = arcs.length; arcs.push({ cx: C[0], cy: C[1], r: I.r, ccw: left });
    for (let k = 0; k <= ns; k++) {
      const q = k === 0 ? A : k === ns ? B : [C[0] + I.r * Math.cos(a0 + sw * k / ns), C[1] + I.r * Math.sin(a0 + sw * k / ns)];
      pts.push(q); eArc.push(k < ns ? id : out);
    }
  });
  return { pts, eArc, arcs, clamped };
}
/* stadium (slot) along X: centre-to-centre half length hl, radius r; n segments per half circle */
function slotPts(x, y, hl, r, n) {
  n = n || 24; const o = [];
  for (let k = 0; k <= n; k++) { const t = -Math.PI / 2 + Math.PI * k / n; o.push([x + hl + r * Math.cos(t), y + r * Math.sin(t)]); }
  for (let k = 0; k <= n; k++) { const t = Math.PI / 2 + Math.PI * k / n; o.push([x - hl + r * Math.cos(t), y + r * Math.sin(t)]); }
  return o;
}
function holePolyOf(h) { return orient(h.hl > 0 ? slotPts(h.x, h.y, h.hl, h.r, 24) : circlePts(h.x, h.y, h.r, 48), -1); }
function segsCross(a, b, c, d) {
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d);
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0)) && d1 !== 0 && d2 !== 0 && d3 !== 0 && d4 !== 0;
}
/* flat land from a hole (round or X slot) to the outline; negative when it breaks out or the centre is outside */
function holeLand(h, outline) {
  const a = [h.x - h.hl, h.y], b = [h.x + h.hl, h.y]; let d = Infinity, cross = false;
  for (let i = 0, n = outline.length; i < n; i++) { const p = outline[i], q = outline[(i + 1) % n]; if (h.hl > 0 && segsCross(a, b, p, q)) cross = true; d = Math.min(d, h.hl > 0 ? segSegDist(a, b, p, q) : segDist(p[0], p[1], q[0], q[1], h.x, h.y)); }
  if (cross || windingAt([outline], h.x, h.y) <= 0) return -h.r - (cross ? 0 : d);
  return d - h.r;
}
/* a flat prism: outline (CCW) minus holes, z 0..T, through the slab mesher with one level */
function prismMesh(outline, holes, T) {
  let x0 = Infinity, x1 = -Infinity; outline.forEach(q => { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); });
  const A = orient([[x0 - 1, 0], [x1 + 1, 0], [x1 + 1, T], [x0 - 1, T]], 1);
  const R = meshModel({ Apolys: [A], bands: null, bounds: [], levels: [{ lo: -1e9, hi: 1e9, zm: T / 2, polys: [orient(outline, 1)].concat(holes.map(holePolyOf)) }] });
  return R;
}
/* ---------- DXF (R12, mm) and SVG writers shared by the plate parts ---------- */
function outlineEntities(O) { // O: { pts, eArc, arcs } -> [{ type: "line" | "arc", ... }] with consecutive arc chords merged into one true arc
  const n = O.pts.length, ents = []; let i0 = 0;
  for (let i = 0; i < n; i++) { const pa = O.eArc[(i - 1 + n) % n], ca = O.eArc[i]; if (ca === null || ca !== pa) { i0 = i; break; } }
  for (let k = 0; k < n;) {
    const i = (i0 + k) % n, id = O.eArc[i], p = O.pts[i];
    if (id === null) { ents.push({ type: "line", a: p, b: O.pts[(i + 1) % n] }); k++; continue; }
    let m = 1; while (k + m < n && O.eArc[(i0 + k + m) % n] === id) m++;
    const q = O.pts[(i + m) % n], A = O.arcs[id], ang = r => (Math.atan2(r[1] - A.cy, r[0] - A.cx) * 180 / Math.PI + 360) % 360;
    ents.push(A.ccw ? { type: "arc", cx: A.cx, cy: A.cy, r: A.r, a0: ang(p), a1: ang(q) } : { type: "arc", cx: A.cx, cy: A.cy, r: A.r, a0: ang(q), a1: ang(p) });
    k += m;
  }
  return ents;
}
function holeEntities(h) {
  if (!(h.hl > 0)) return [{ type: "circle", cx: h.x, cy: h.y, r: h.r }];
  return [{ type: "line", a: [h.x - h.hl, h.y - h.r], b: [h.x + h.hl, h.y - h.r] }, { type: "arc", cx: h.x + h.hl, cy: h.y, r: h.r, a0: 270, a1: 90 },
    { type: "line", a: [h.x + h.hl, h.y + h.r], b: [h.x - h.hl, h.y + h.r] }, { type: "arc", cx: h.x - h.hl, cy: h.y, r: h.r, a0: 90, a1: 270 }];
}
function dxfText(outline, holes) {
  const f = v => (+v).toFixed(6), L = [];
  const put = (...a) => { for (let i = 0; i < a.length; i += 2) L.push(String(a[i]), String(a[i + 1])); };
  put(0, "SECTION", 2, "HEADER", 9, "$ACADVER", 1, "AC1009", 9, "$INSUNITS", 70, 4, 0, "ENDSEC");
  put(0, "SECTION", 2, "TABLES", 0, "TABLE", 2, "LAYER", 70, 2, 0, "LAYER", 2, "OUTLINE", 70, 0, 62, 7, 6, "CONTINUOUS", 0, "LAYER", 2, "HOLES", 70, 0, 62, 1, 6, "CONTINUOUS", 0, "ENDTAB", 0, "ENDSEC");
  put(0, "SECTION", 2, "ENTITIES");
  const ent = (e, layer) => {
    if (e.type === "line") put(0, "LINE", 8, layer, 10, f(e.a[0]), 20, f(e.a[1]), 30, f(0), 11, f(e.b[0]), 21, f(e.b[1]), 31, f(0));
    else if (e.type === "arc") put(0, "ARC", 8, layer, 10, f(e.cx), 20, f(e.cy), 30, f(0), 40, f(e.r), 50, f(e.a0), 51, f(e.a1));
    else put(0, "CIRCLE", 8, layer, 10, f(e.cx), 20, f(e.cy), 30, f(0), 40, f(e.r));
  };
  outlineEntities(outline).forEach(e => ent(e, "OUTLINE"));
  holes.forEach(h => holeEntities(h).forEach(e => ent(e, "HOLES")));
  put(0, "ENDSEC", 0, "EOF");
  return L.join("\n") + "\n";
}
function svgText(outline, holes, opts) { // 1:1 template in mm: outline, holes, crosshairs, labels, 10 mm scale bars
  opts = opts || {};
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; outline.pts.forEach(q => { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); });
  const m = 12, W = Math.max(x1 - x0 + 2 * m + 16, 120), H = y1 - y0 + 2 * m + 14, X = x => (x - x0 + m).toFixed(4), Y = y => (y1 - y + m + 10).toFixed(4);
  const o = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W.toFixed(3)}mm" height="${H.toFixed(3)}mm" viewBox="0 0 ${W.toFixed(3)} ${H.toFixed(3)}" font-family="monospace">`,
    `<rect x="0" y="0" width="${W.toFixed(3)}" height="${H.toFixed(3)}" fill="#fff"/>`,
    `<text x="${m}" y="5" font-size="3">${(opts.title || "").replace(/[&<>]/g, "")}</text>`, `<text x="${m}" y="9" font-size="2.4">Print at 100 % (no fit-to-page). Check both 10 mm bars with a ruler before trusting it.</text>`,
    `<path d="M ${outline.pts.map(q => X(q[0]) + " " + Y(q[1])).join(" L ")} Z" fill="none" stroke="#000" stroke-width="0.25"/>`];
  holes.forEach(h => {
    if (h.hl > 0) o.push(`<path d="M ${X(h.x - h.hl)} ${Y(h.y + h.r)} L ${X(h.x + h.hl)} ${Y(h.y + h.r)} A ${h.r} ${h.r} 0 0 1 ${X(h.x + h.hl)} ${Y(h.y - h.r)} L ${X(h.x - h.hl)} ${Y(h.y - h.r)} A ${h.r} ${h.r} 0 0 1 ${X(h.x - h.hl)} ${Y(h.y + h.r)} Z" fill="none" stroke="#c00" stroke-width="0.2"/>`);
    else o.push(`<circle cx="${X(h.x)}" cy="${Y(h.y)}" r="${h.r}" fill="none" stroke="#c00" stroke-width="0.2"/>`);
    const c = h.r + h.hl + 2.5;
    o.push(`<path d="M ${X(h.x - c)} ${Y(h.y)} L ${X(h.x + c)} ${Y(h.y)} M ${X(h.x)} ${Y(h.y - h.r - 2.5)} L ${X(h.x)} ${Y(h.y + h.r + 2.5)}" stroke="#06c" stroke-width="0.12"/>`);
    if (h.id) o.push(`<text x="${X(h.x + h.hl + h.r + 0.8)}" y="${Y(h.y + h.r + 0.6)}" font-size="2.2" fill="#06c">${h.id}</text>`);
  });
  const bx = m, by = H - 4;
  o.push(`<path d="M ${bx} ${by} L ${bx + 10} ${by} M ${bx} ${by - 1.5} L ${bx} ${by + 1.5} M ${bx + 10} ${by - 1.5} L ${bx + 10} ${by + 1.5}" stroke="#000" stroke-width="0.3"/><text x="${bx + 11.5}" y="${by + 1}" font-size="2.4">10 mm</text>`);
  o.push(`<path d="M ${W - 4} ${H - 4} L ${W - 4} ${H - 14} M ${W - 5.5} ${H - 4} L ${W - 2.5} ${H - 4} M ${W - 5.5} ${H - 14} L ${W - 2.5} ${H - 14}" stroke="#000" stroke-width="0.3"/><text x="${W - 7}" y="${H - 9}" font-size="2.4" text-anchor="end">10 mm</text>`);
  if (opts.front) o.push(`<text x="${opts.front < 0 ? m : W - 12}" y="${(m + 6).toFixed(2)}" font-size="2.6" fill="#c60">${opts.front < 0 ? "◂ FRONT (−X)" : "FRONT ▸"}</text>`);
  o.push("</svg>");
  return o.join("\n");
}

