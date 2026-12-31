

/* ============================================================================
   VIEWPORT -- combined app: one shared renderer owned by the shell
   (src/shell/viewport.js). The skid hands its mesh over in its own G frame,
   which is also the assembly (truck) frame T: X fore-aft, Y across, Z = 0 belly.
   ========================================================================== */
let glOK = true;
function setMesh(pos, M, P) { Shell.viewport.setSkid(pos, M, P); }

/* ============================================================================
   PLAN CANVAS (top view, +X right, +Y up) with draggable pattern origin
   ========================================================================== */
const PLAN = { s: 1, cx: 0, cy: 0, drag: false, view: "plan", side: null, sel: null };
const vehX = (M, x) => M.frame ? M.frame.toVeh(x, M.T)[0] : x;            // seat-frame x -> vehicle x (at the seat)
const seatX = (M, x) => M.frame ? M.frame.toSeat(x, M.seat.fn(x))[0] : x;  // inverse, for dragging
function drawView(P, M) { if (PLAN.view === "side") drawSide(P, M); else drawPlan(P, M); }
function drawSide(P, M) {
  const cv = $("planCv"), dpr = Math.min(window.devicePixelRatio || 1, 2), W = 184, H = 184;
  if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
  const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  let zmin = 0, zmax = 0; M.Aouter.forEach(p => { zmin = Math.min(zmin, p[1]); zmax = Math.max(zmax, p[1]); });
  const x0 = M.xmin, x1 = M.xmax, pad = 12, s = Math.min((W - 2 * pad) / (x1 - x0), (H - 2 * pad - 24) / Math.max(1, zmax - zmin));
  const cx = W / 2 - (x0 + x1) / 2 * s, cz = (H - 12) / 2 + (zmin + zmax) / 2 * s, X = x => cx + x * s, Z = z => cz - z * s;
  PLAN.side = { s, cx, cz };
  g.strokeStyle = "rgba(122,146,158,.35)"; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(4, Z(0)); g.lineTo(W - 4, Z(0)); g.stroke(); g.setLineDash([]);
  g.beginPath(); M.Aouter.forEach((p, i) => i ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1]))); g.closePath();
  g.fillStyle = "#1B2C36"; g.fill(); g.strokeStyle = "#35A7E0"; g.lineWidth = 1; g.stroke();
  const circ = (x, z, r, fill, stroke, dash) => { g.beginPath(); g.arc(X(x), Z(z), Math.max(1, r * s), 0, 2 * Math.PI); if (fill) { g.fillStyle = fill; g.fill(); } g.setLineDash(dash || []); g.strokeStyle = stroke; g.lineWidth = 1.1; g.stroke(); g.setLineDash([]); };
  M.bolts.forEach(b => circ(b.x, b.z, b.r, "#0F171C", "#E0604B"));
  M.tHoles.forEach(h => circ(h.x, h.z, h.r, "#0F171C", "#E9A13B"));
  (M.railHoles || []).forEach(h => {
    if (h.nut) { const Rn = P.rhNutAF / Math.sqrt(3); g.beginPath(); for (let k = 0; k <= 6; k++) { const a = Math.PI / 2 + k * Math.PI / 3; const px = X(h.x + Rn * Math.cos(a)), pz = Z(h.z + Rn * Math.sin(a)); k ? g.lineTo(px, pz) : g.moveTo(px, pz); } g.strokeStyle = "#E9A13B"; g.setLineDash([2, 2]); g.stroke(); g.setLineDash([]); }
    circ(h.x, h.z, h.r, h.thru ? "#E9A13B" : "#0F171C", "#E9A13B", h.thru ? null : [2, 1.5]);
  });
  g.font = "600 9px 'IBM Plex Mono', monospace"; g.textBaseline = "middle";
  if (M.seat.active) {
    g.strokeStyle = "#35A7E0"; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(X(-M.xe), Z(M.seat.fn(-M.xe)) - 3); g.lineTo(X(M.xe), Z(M.seat.fn(M.xe)) - 3); g.stroke(); g.setLineDash([]);
    g.fillStyle = "#35A7E0"; g.textAlign = "center"; g.fillText(`seat ${(M.seat.theta * 180 / Math.PI).toFixed(1)}°`, W / 2, 18);
    const px = X(M.seat.xo), pz = Z(M.seat.zo); g.fillStyle = "#E9A13B"; g.beginPath(); g.moveTo(px, pz - 2); g.lineTo(px - 5, pz - 10); g.lineTo(px + 5, pz - 10); g.closePath(); g.fill();
  }
  if (M.belly.active) {
    g.strokeStyle = "#E9A13B"; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(X(-M.xe), Z(M.belly.fn(-M.xe)) + 3); g.lineTo(X(M.xe), Z(M.belly.fn(M.xe)) + 3); g.stroke(); g.setLineDash([]);
    g.fillStyle = "#E9A13B"; g.textAlign = "center"; g.fillText(`belly ${(M.belly.theta * 180 / Math.PI).toFixed(1)}°`, W / 2, H - 22);
  }
  { const h = railHead(); if (h && (typeof Dims === "undefined" || Dims.dock("skid"))) { // v0.3.3: rail-bolt C-C dimension, offset below the pair (v0.7.0: follows Dimensions → dock view)
    const a = [X(h.ha.x), Z(h.ha.z)], b = [X(h.hb.x), Z(h.hb.z)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L; if (ny < 0) { nx = -nx; ny = -ny; }   // offset downward on screen
    const off = 9, p = [a[0] + nx * off, a[1] + ny * off], q = [b[0] + nx * off, b[1] + ny * off];
    g.strokeStyle = "#35A7E0"; g.lineWidth = 1; g.setLineDash([]);
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(p[0] + nx * 2, p[1] + ny * 2); g.moveTo(b[0], b[1]); g.lineTo(q[0] + nx * 2, q[1] + ny * 2); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke();
    const tick = (c, d) => { g.beginPath(); g.moveTo(c[0], c[1]); g.lineTo(c[0] + d[0] * 5 + nx * 2, c[1] + d[1] * 5 + ny * 2); g.moveTo(c[0], c[1]); g.lineTo(c[0] + d[0] * 5 - nx * 2, c[1] + d[1] * 5 - ny * 2); g.stroke(); };
    const ux = (q[0] - p[0]) / L, uy = (q[1] - p[1]) / L; tick(p, [ux, uy]); tick(q, [-ux, -uy]);
    g.fillStyle = "#35A7E0"; g.textAlign = "center"; g.textBaseline = "top";
    g.fillText(`${f2(h.cc)} C-C`, (p[0] + q[0]) / 2 + nx * 3, (p[1] + q[1]) / 2 + ny * 3); g.textBaseline = "middle";
    if (Math.abs(h.dz) > 0.005) { g.fillStyle = "#7A929E"; g.fillText(`Δx ${f2(h.dx)} · Δz ${h.dz >= 0 ? "+" : "−"}${f2(Math.abs(h.dz))}`, (p[0] + q[0]) / 2, Math.max(p[1], q[1]) + 20); }
  } }
  g.fillStyle = "#E9A13B"; const fA = P.frontEnd !== "B"; g.textAlign = fA ? "right" : "left"; g.fillText(fA ? "FRONT ▸" : "◂ FRONT", fA ? W - 4 : 4, 7);
  g.fillStyle = "#7A929E"; g.textAlign = "left"; g.fillText("A", Math.min(W - 9, X(x1) + 2), Z(zmax / 2)); g.textAlign = "right"; g.fillText("B", Math.max(9, X(x0) - 2), Z(zmax / 2));
  const bar = 10 * s; g.strokeStyle = "#7A929E"; g.lineWidth = 1; g.beginPath(); g.moveTo(6, H - 6); g.lineTo(6 + bar, H - 6); g.moveTo(6, H - 9); g.lineTo(6, H - 3); g.moveTo(6 + bar, H - 9); g.lineTo(6 + bar, H - 3); g.stroke();
  g.textAlign = "left"; g.fillText("10 mm", 10 + bar, H - 6);
}
function drawPlan(P, M) {
  const cv = $("planCv"), dpr = Math.min(window.devicePixelRatio || 1, 2), W = 184, H = 184;
  if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
  const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const x0 = M.xmin, x1 = M.xmax, y0 = -M.W / 2, y1 = M.W / 2, pad = 12;
  const s = Math.min((W - 2 * pad) / (x1 - x0), (H - 2 * pad - 12) / (y1 - y0));
  const cx = W / 2 - (x0 + x1) / 2 * s, cy = (H - 12) / 2 + (y0 + y1) / 2 * s;
  Object.assign(PLAN, { s, cx, cy });
  const X = x => cx + x * s, Y = y => cy - y * s;
  g.save(); g.beginPath(); g.rect(X(x0), Y(y1), (x1 - x0) * s, (y1 - y0) * s); g.clip();
  g.beginPath(); M.plan.forEach(p => { p.forEach((q, i) => i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1]))); g.closePath(); });
  g.fillStyle = "#1B2C36"; g.fill("nonzero"); g.strokeStyle = "#35A7E0"; g.lineWidth = 1; g.stroke();
  // belly flats (where the ramps start)
  g.setLineDash([3, 3]); g.strokeStyle = "rgba(122,146,158,.7)";
  if (M.shell) { g.strokeRect(X(-SHELL.flatL), Y(SHELL.flatA), 2 * SHELL.flatL * s, 2 * SHELL.flatA * s); } // the flat of the belly
  else [M.chA[0][0], M.chB[0][0]].forEach(x => { g.beginPath(); g.moveTo(X(x), Y(y0)); g.lineTo(X(x), Y(y1)); g.stroke(); });
  // rail/link bolt axes
  g.setLineDash([6, 2, 1, 2]); g.strokeStyle = "rgba(224,96,75,.85)";
  M.bolts.forEach(b => { g.beginPath(); g.moveTo(X(b.x), Y(y0)); g.lineTo(X(b.x), Y(y1)); g.stroke(); });
  (M.railHoles || []).forEach(h => {
    g.strokeStyle = "rgba(233,161,59,.9)"; g.lineWidth = 1.4;
    if (h.thru) { g.setLineDash([3, 2]); g.beginPath(); g.moveTo(X(h.x), Y(y0)); g.lineTo(X(h.x), Y(y1)); g.stroke(); }
    else (h.side === "both" ? [1, -1] : h.side === "-Y" ? [-1] : [1]).forEach(sy => { const f = M.faceAt(h.x, sy); g.setLineDash([]); g.beginPath(); g.moveTo(X(h.x), Y(sy * f)); g.lineTo(X(h.x), Y(sy * (f - h.depth))); g.stroke(); });
    if (h.nut) { const f = M.faceAt(h.x, h.nut); g.setLineDash([]); g.lineWidth = 3; g.beginPath(); g.moveTo(X(h.x), Y(h.nut * f)); g.lineTo(X(h.x), Y(h.nut * (f - P.rhNutDepth))); g.stroke(); }
    g.lineWidth = 1;
  });
  g.restore(); g.setLineDash([]);
  // tower footprint
  if (M.tower) { const t = M.tower; g.setLineDash([4, 2]); g.strokeStyle = "#E9A13B"; g.fillStyle = "rgba(233,161,59,.18)"; g.fillRect(X(t.tx0), Y(t.y1), (t.tx1 - t.tx0) * s, (t.y1 - t.y0) * s); g.strokeRect(X(t.tx0), Y(t.y1), (t.tx1 - t.tx0) * s, (t.y1 - t.y0) * s); g.setLineDash([]); }
  // transmission holes
  const stad = (h, r) => { g.beginPath();
    if (h.hl > 0) { const ux = h.ux === undefined ? 1 : h.ux, uy = h.uy || 0, a = Math.atan2(uy, ux); let first = true;
      [[1, a - Math.PI / 2], [-1, a + Math.PI / 2]].forEach(([sg, t0]) => { for (let k = 0; k <= 16; k++) { const t = t0 + Math.PI * k / 16, px = X(h.x + sg * h.hl * ux + r * Math.cos(t)), py = Y(h.y + sg * h.hl * uy + r * Math.sin(t)); if (first) { g.moveTo(px, py); first = false; } else g.lineTo(px, py); } });
      g.closePath(); }
    else g.arc(X(h.x), Y(h.y), r * s, 0, 2 * Math.PI); g.stroke(); };
  g.strokeStyle = "#E9A13B"; g.lineWidth = 1.2;
  M.fHoles.forEach((h0, i) => { const h = Object.assign({}, h0, { x: vehX(M, h0.x) }); g.strokeStyle = PLAN.sel === i ? "#FFFFFF" : "#E9A13B"; g.lineWidth = PLAN.sel === i ? 1.8 : 1.2; stad(h, h.r); if (h.csk) { g.setLineDash([2, 2]); stad(h, h.csk.R); g.setLineDash([]); } });
  g.strokeStyle = "#E9A13B"; g.lineWidth = 1.2;
  if (CUR && CUR.plate && CUR.M === M) { // v0.69.0 transmission plate: its outline
    g.strokeStyle = "#B48CE6"; g.lineWidth = 1; g.setLineDash([3, 2]); g.beginPath();
    CUR.plate.info.outlinePlan.forEach((p, k) => k ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.closePath(); g.stroke(); g.setLineDash([]); g.strokeStyle = "#E9A13B"; g.lineWidth = 1.2;
  }
  // v0.3.9 adaptor plate: outline, slots (through + countersink) and the slot C-C, in violet
  if (CUR && CUR.ad && CUR.ad.ok && CUR.M === M) {
    const i = CUR.ad.info, VX = p => X(vehX(M, p[0]));
    g.strokeStyle = "#B48CE6"; g.lineWidth = 1; g.setLineDash([3, 2]);
    g.beginPath(); i.outlinePlan.forEach((p, k) => k ? g.lineTo(VX(p), Y(p[1])) : g.moveTo(VX(p), Y(p[1]))); g.closePath(); g.stroke(); g.setLineDash([]);
    const ax = i.slotAxisPlan, L = Math.hypot(ax[0], ax[1]) || 1;
    i.slotsPlan.forEach(sp => {
      const c = [(sp[0][0] + sp[1][0]) / 2, (sp[0][1] + sp[1][1]) / 2], h = { x: vehX(M, c[0]), y: c[1], hl: Math.hypot(sp[1][0] - sp[0][0], sp[1][1] - sp[0][1]) / 2, ux: ax[0] / L, uy: ax[1] / L };
      g.lineWidth = 1.2; stad(h, i.A.adSlotW / 2); g.setLineDash([2, 2]); stad(h, i.A.adCskD / 2); g.setLineDash([]);
    });
    const a = i.slotsPlan[0], b = i.slotsPlan[1], ca = [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2], cb = [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2];
    // the slot C-C label sits just outside the plate's outline, beside the midpoint between the slots
    let ex = -Infinity; i.outlinePlan.forEach(p => { ex = Math.max(ex, VX(p)); });
    g.font = "600 9px 'IBM Plex Mono', monospace"; g.fillStyle = "#B48CE6"; g.textAlign = "left"; g.textBaseline = "middle";
    g.fillText(`${f2(i.A.adSlotCC)} C-C`, Math.min(W - 52, ex + 3), Y((ca[1] + cb[1]) / 2));
    g.strokeStyle = "#E9A13B";
  }
  // pattern origin handle
  if (M.fHoles.length) {
    const ox = X(vehX(M, P.patX)), oy = Y(P.patY);
    g.strokeStyle = "#E9A13B"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(ox - 6, oy); g.lineTo(ox + 6, oy); g.moveTo(ox, oy - 6); g.lineTo(ox, oy + 6); g.stroke();
    g.beginPath(); g.arc(ox, oy, 4, 0, 2 * Math.PI); g.stroke();
  }
  // front marker + scale bar
  g.font = "600 9px 'IBM Plex Mono', monospace"; g.fillStyle = "#E9A13B"; g.textBaseline = "middle";
  const fA = P.frontEnd !== "B";
  g.textAlign = fA ? "right" : "left"; g.fillText(fA ? "FRONT ▸" : "◂ FRONT", fA ? W - 4 : 4, 7);
  g.fillStyle = "#7A929E"; g.textAlign = "left";
  g.fillText("A", Math.min(W - 9, X(x1) + 2), Y(0)); g.textAlign = "right"; g.fillText("B", Math.max(9, X(x0) - 2), Y(0));
  const bar = 10 * s; g.strokeStyle = "#7A929E"; g.lineWidth = 1; g.beginPath(); g.moveTo(6, H - 6); g.lineTo(6 + bar, H - 6); g.moveTo(6, H - 9); g.lineTo(6, H - 3); g.moveTo(6 + bar, H - 9); g.lineTo(6 + bar, H - 3); g.stroke();
  g.textAlign = "left"; g.fillText("10 mm", 10 + bar, H - 6);
}
function planToModel(ev) { const r = $("planCv").getBoundingClientRect(); const px = (ev.clientX - r.left) * 184 / r.width, py = (ev.clientY - r.top) * 184 / r.height; return [(px - PLAN.cx) / PLAN.s, (PLAN.cy - py) / PLAN.s, px, py]; }
function initPlan() {
  const cv = $("planCv");
  const px_ = ev => { const r = cv.getBoundingClientRect(); return [(ev.clientX - r.left) * 184 / r.width, (ev.clientY - r.top) * 184 / r.height]; };
  const nearPivot = ev => { if (PLAN.view !== "side" || !CUR || !CUR.M.seat.active || CUR.P.seatMode !== "angle" || !PLAN.side) return false; const [px, py] = px_(ev), S = PLAN.side; return Math.hypot(px - (S.cx + CUR.M.seat.xo * S.s), py - (S.cz - CUR.M.seat.zo * S.s + 6)) < 10; };
  const near = ev => { if (PLAN.view !== "plan" || !CUR || !CUR.M.fHoles.length) return false; const [, , px, py] = planToModel(ev); return Math.hypot(px - (PLAN.cx + vehX(CUR.M, CUR.P.patX) * PLAN.s), py - (PLAN.cy - CUR.P.patY * PLAN.s)) < 12; };
  const custom = () => CUR && CUR.P.patId === "custom" && PLAN.view === "plan" && !$("patX").disabled;
  const nearHole = ev => { // index of the custom hole under the pointer (its recess or hole outline), or null
    if (!custom()) return null; const [, , px, py] = planToModel(ev); let best = null, bd = Infinity;
    CUR.M.fHoles.forEach((h, i) => { const [a, b] = slotEnds(Object.assign({}, h, { x: vehX(CUR.M, h.x) })), R = Math.max(h.r, h.csk ? h.csk.R : 0) * PLAN.s + 3;
      const d = segDist(PLAN.cx + a[0] * PLAN.s, PLAN.cy - a[1] * PLAN.s, PLAN.cx + b[0] * PLAN.s, PLAN.cy - b[1] * PLAN.s, px, py); if (d < R && d < bd) { bd = d; best = i; } });
    return best; };
  const nearCross = ev => { if (!near(ev)) return false; const [, , px, py] = planToModel(ev); return Math.hypot(px - (PLAN.cx + vehX(CUR.M, CUR.P.patX) * PLAN.s), py - (PLAN.cy - CUR.P.patY * PLAN.s)) < 7; };
  cv.addEventListener("pointerdown", ev => {
    const hi = nearCross(ev) ? null : nearHole(ev);
    if (hi !== null) { PLAN.sel = hi; PLAN.drag = "hole"; drawView(CUR.P, CUR.M); holeTable(CUR.P); }
    else if (near(ev)) PLAN.drag = "pat"; else if (nearPivot(ev)) PLAN.drag = "pivot";
    else { if (PLAN.sel !== null) { PLAN.sel = null; if (CUR) { drawView(CUR.P, CUR.M); holeTable(CUR.P); } } return; }
    try { cv.setPointerCapture(ev.pointerId); } catch (_) {} ev.preventDefault();
  });
  cv.addEventListener("pointermove", ev => {
    if (!PLAN.drag) { cv.style.cursor = (near(ev) || nearPivot(ev) || nearHole(ev) !== null) ? "grab" : "default"; return; }
    cv.style.cursor = "grabbing";
    const q = ev.shiftKey ? 0.05 : 0.25;
    if (PLAN.drag === "hole") { const [mx, my] = planToModel(ev); applyHoleEdit(PLAN.sel, { x: Math.round(seatX(CUR.M, mx) / q) * q, y: Math.round(my / q) * q }); scheduleUpdate(true); return; }
    if (PLAN.drag === "pivot") { const [px] = px_(ev), x = (px - PLAN.side.cx) / PLAN.side.s; $("seatPivot").value = "custom"; $("seatPivotX").value = +(Math.round(x / q) * q).toFixed(3); scheduleUpdate(true); return; }
    const [mx, my] = planToModel(ev);
    $("patX").value = +(Math.round(seatX(CUR.M, mx) / q) * q).toFixed(3); $("patY").value = +(Math.round(my / q) * q).toFixed(3);
    scheduleUpdate(true);
  });
  $("viewSw").addEventListener("click", e => {
    const b = e.target.closest("button[data-v]"); if (!b) return; PLAN.view = b.dataset.v;
    $("viewSw").querySelectorAll("button").forEach(x => x.classList.toggle("active", x === b));
    $("planCap").textContent = PLAN.view === "side" ? "Side view, from +Y" : "Plan view, from above";
    if (CUR) drawView(CUR.P, CUR.M);
  });
  const up = () => { if (PLAN.drag) { PLAN.drag = false; scheduleUpdate(false); } };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  cv.addEventListener("keydown", ev => {
    if (ev.key === "Escape" && PLAN.sel !== null) { PLAN.sel = null; if (CUR) { drawView(CUR.P, CUR.M); holeTable(CUR.P); } ev.preventDefault(); return; }
    const k = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[ev.key];
    if (!k || $("patX").disabled) return; ev.preventDefault();
    const q = ev.shiftKey ? 0.05 : 0.25;
    if (PLAN.sel !== null && CUR && CUR.P.patId === "custom" && CUR.M.fHoles[PLAN.sel]) { const h = floorHoles(Object.assign({}, CUR.P, { towOn: false }))[PLAN.sel]; applyHoleEdit(PLAN.sel, { x: +(h.x + k[0] * q).toFixed(6), y: +(h.y + k[1] * q).toFixed(6) }); scheduleUpdate(false); return; }
    $("patX").value = +(parseFloat($("patX").value) + k[0] * q).toFixed(3); $("patY").value = +(parseFloat($("patY").value) + k[1] * q).toFixed(3);
    scheduleUpdate(false);
  });
}

/* ============================================================================
   BINARY STL EXPORT
   ========================================================================== */
function exportSTL(pos, name) { return Shell.saveSTL(pos, name); }

/* ============================================================================
   STATE: id lists, tips, readP
   ========================================================================== */
const FS_KEYS = { "Presets": "presets", "Shell skid": "shell", "Plate": "plate", "Rail": "rail", "End A profile": "endA", "End B profile": "endB", "Rail / link bolts": "bolts", "Link pockets": "pockets",
  "Rail-side holes": "railholes", "Transmission pattern": "pattern", "Seat & belly angle": "angles", "Sideways tower": "tower", "Match rail (points)": "match",
  "Printing": "material", // v0.24.0: was "Material & printing" (the section id stays)
  "Unit converter": "units", "Measurements": "measure" };
const CONTROL_IDS = ["presetBody", "patId", "lenX", "widY", "thkZ", "frontEnd",
  "aStyle", "aRampH", "aRampAng", "aNoseR", "aNoseX", "aNoseZ", "aTongue", "aTongueD", "aTongueL",
  "bSame", "bStyle", "bRampH", "bRampAng", "bNoseR", "bNoseX", "bNoseZ", "bTongue", "bTongueD", "bTongueL",
  "aBoltOn", "aBoltX", "aBoltZ", "bBoltOn", "bBoltX", "bBoltZ", "boltD",
  "aPockOn", "aPockY", "aPockW", "aPockD", "aLeadOut", "aLeadIn", "bPockOn", "bPockY", "bPockW", "bPockD", "bLeadOut", "bLeadIn",
  "aPockAngOut", "aPockAngSame", "aPockAngIn", "aPockFlareFrom", "aPockFlareLen", "aPockFlareR", "bPockAngOut", "bPockAngSame", "bPockAngIn", "bPockFlareFrom", "bPockFlareLen", "bPockFlareR",
  "patX", "patY", "patRot", "patMirL", "patMirF", "patHole", "patCsk", "cbDia", "cbDepth", "patSlot", "patSlotAx", "patSlotAng", "stepZ", "patCustom",
  "towOn", "towSide", "towYin", "towT", "towX0", "towX1", "towH", "towPatX", "towPatZ", "towHoleD", "towFillet", "floorPat",
  "aBendR", "aTipR", "aTopKickH", "aTopKickAng", "aTopKickR", "aSideIn", "aSideRun", "aSideR", "aSideAsym",
  "bBendR", "bTipR", "bTopKickH", "bTopKickAng", "bTopKickR", "bSideIn", "bSideRun", "bSideR", "bSideAsym",
  "rhOn", "railRef", "rhTable", "rhDepth", "rhMirror", "rhOffX", "rhOffZ", "rhNutAF", "rhNutDepth",
  "seatMode", "seatDA", "seatDB", "seatAng", "seatPivot", "seatPivotX", "seatHoleAxis", "bellyMode", "bellyDA", "bellyDB", "bellyAng", "bellyPivot", "bellyPivotX",
  "matchOn", "matchEnd", "matchTable", "matchGapB", "matchGapT", "matchFit",
  "skidBody", ...SHELL_KEYS, // v0.68.0 the shell skid: saved only while it is on (getState)
  "lineW", "railThk", "engage", "exportOrient", "ucMm", "ucIn", "railPreset", "ccTarget", "ccAnchor"].concat(AD_IDS);
/* v0.3.9 adaptor plate: its ad* keys are saved only while the plate is on (getState), so every older design keeps its tag,
   and they never reach the skid core (readP reads PERSIST_IDS only), so the skid build is byte-identical either way */
const AD_SET = new Set(AD_IDS);
/* v0.33.0: pockets 7.8 and counterbore boxes 6.2 × 3.4 on a fresh page. The older browser checks compare the fresh page with
   earlier pages, so helpers.js offline() opens them with the earlier values ({ oldM3Fresh: false } opens with the real ones). */
if (typeof window !== "undefined" && window.__rssdOldM3Fresh) { const o = { aPockW: 7.4, bPockW: 7.4, cbDia: 5.8, cbDepth: 3 }; Object.assign(DEFAULTS, o);
  Object.keys(o).forEach(k => { if (k in BODY_PRESETS.default.set) BODY_PRESETS.default.set[k] = o[k]; }); }
const TOOL_IDS = ["ucMm", "ucIn", "railPreset", "ccTarget", "ccAnchor"]; // railPreset only fills widY + railThk; it is never saved itself
// Measured flat-plate frames (generic names). value = "inside spacing,rail thickness"; see Frame_Presets_and_Cage_Styles.md §3.2
const RAIL_PRESETS = [["73,3", "Flat-plate 73 · 3 mm rails"], ["71,3", "Flat-plate 71 · 3 mm rails"]];
const PERSIST_IDS = CONTROL_IDS.filter(id => !TOOL_IDS.includes(id) && !AD_SET.has(id));
const RESET_CHECKS = PERSIST_IDS.filter(id => typeof DEFAULTS[id] === "boolean");
const RESET_CHECKS_ON = RESET_CHECKS.filter(id => DEFAULTS[id]);
const RESET_DEFAULTS = Object.fromEntries(PERSIST_IDS.filter(id => typeof DEFAULTS[id] !== "boolean").map(id => [id, DEFAULTS[id]]));
const NEVER_GREY = new Set(["skidBody", "presetBody", "patId", "bellyMode", "ucMm", "ucIn", "ccTarget", "ccAnchor"]);
const RANGE_FMT = { aRampAng: v => v.toFixed(0) + "°", bRampAng: v => v.toFixed(0) + "°", patRot: v => v.toFixed(1) + "°", patSlot: v => v.toFixed(2),
  aPockAngOut: v => v.toFixed(1) + "°", aPockAngIn: v => v.toFixed(1) + "°", bPockAngOut: v => v.toFixed(1) + "°", bPockAngIn: v => v.toFixed(1) + "°", stepZ: v => v.toFixed(2), towFillet: v => v.toFixed(1),
  aTopKickAng: v => v.toFixed(0) + "°", bTopKickAng: v => v.toFixed(0) + "°", seatAng: v => (v > 0 ? "+" : "") + v.toFixed(1) + "°", bellyAng: v => (v > 0 ? "+" : "") + v.toFixed(1) + "°" };
const KIND = { len: "length", pos: "position", dia: "diameter", ang: "angle", chk: "on / off", opt: "choice", text: "text table", count: "count" };
const f2 = v => (+v).toFixed(2), fT = v => String(+(+v).toFixed(2));
const READ_LOG = new Set();
let CUR = null, REL = {}, lastPatId = null, prevCustom = null;

const TIPS = {
  presetBody: { m: "Which reference skid to start from", u: "—", k: "opt", a: "every body key it lists: shape, bolts, pockets, pattern, tower",
    opts: { default: "52.5 × 78 × 9.65, 40° ramps, standard 4-hole pattern", custom: "Leaves your values alone" },
    about: "Applies immediately; no confirmation. Material and print settings are never touched." },
  skidBody: { m: "Which kind of skid to build", u: "—", k: "opt", a: "the whole skid, and what the other tabs read from it",
    opts: { block: "a solid block you shape yourself", shell: "a thin test-printed skid with sloped sides, its own rails and link mounts" },
    about: "Each body keeps its own transmission holes while the page is open, and the Block's settings are kept while the shell is on. The driveshaft room is at the rear, under the end opposite Front of truck." },
  shPlate: { m: "A separate flat plate between the posts and the transmission, with the same holes", u: "—", k: "chk", a: "a second printed part, the screw length and the transmission's height", on: "lifts the motor and driveshafts by its thickness", off: "the transmission sits on the posts",
    about: "Print a thicker or thinner plate to change the height without printing the skid again." },
  shPlateT: { m: "Thickness of the transmission plate", u: "mm", k: "len", a: "how far the motor and driveshafts are lifted, and the screw length", live: (P, M) => CUR && CUR.plate ? `transmission ${f2(CUR.plate.info.top)} mm above the belly` : "" },
  shTrans: { m: "Belly face to the top of the posts, where the transmission or its plate sits", u: "mm", k: "len", a: "the height of every post", live: (P, M) => M.shell && M.shell.needAt ? `lowest that works here ${f2(M.shell.low)} mm (hole T${M.shell.needAt.i + 1})` : "",
    about: "Holes on the sloped sides need more height, because the screw head has to stay inside the skid with 1.6 mm of plastic over it." },
  shThk: { m: "Thickness of the flat belly", u: "mm", k: "len", a: "the inside floor", about: "It grows inward, so the outside never changes. 4.75 is the test-printed one." },
  shSame: { m: "Sink the screw heads so one screw length fits every hole", u: "—", k: "chk", a: "depth of the head recesses", on: "same grip in every hole", off: "each head just below the skid's surface, so holes on the flat belly take longer screws" },
  shPostD: { m: "Width of each post where the transmission sits on it", u: "mm", k: "dia", a: "the posts" },
  patId: { m: "Which rigid hole set the transmission bolts to", u: "—", k: "opt", a: "transmission holes on the floor and the tower",
    opts: { none: "No transmission holes", std4: "pairs 11.0 / 16.5 apart, rows 21.75 apart, belly countersinks",
      lcg4s: "4 slots across the skid: pairs 29.5 apart, slots 7.5 apart fore-aft, 1.33 stagger, start 2.75 toward the rear and 13 to one side, 6.75 slot travel, Ø6.2 × 3.5 counterbores for M3 × 10", custom: "Your own table" },
    about: "Changing it re-centres the pattern on that pattern's reference position and clears rotation and mirrors. LCG 4-slot starts 2.75 toward the rear of the rail-bolt midpoint and 13 off the centreline (the pair nearer the middle sits 1.75 off it), and sets its own slot travel (6.75) and recess." },
  lenX: { m: "Length of the top face, end face to end face (a bullnose sticks out beyond it)", u: "mm", k: "len", a: "ramps, bolts, pockets, all measured from the ends",
    live: (P, M) => `flat belly ${f2(M.chA[0][0] - M.chB[0][0])} mm · overall ${f2(M.xmax - M.xmin)} mm` },
  widY: { m: "Rail face to rail face (inside spacing of your frame rails)", u: "mm", k: "len", a: "plate width, bolt length, pocket limits",
    about: "Outside rail widths vary by chassis (roughly 74–79 mm), subtract both rail thicknesses. Measure your truck." },
  thkZ: { m: "Belly to top face", u: "mm", k: "len", a: "ramp height limit, bolt wall above", live: P => `wall above End A bolt ${f2(P.thkZ - P.aBoltZ - P.boltD / 2)} mm` },
  frontEnd: { m: "Which end faces the front of the truck", u: "—", k: "opt", a: "labels only (plan, 3D arrow, link-mount export)", opts: { A: "+X end is the front", B: "−X end is the front" } },
  aStyle: { m: "Shape of the belly edge at this end", u: "—", k: "opt", a: "end profile", opts: { square: "vertical end face", ramp: "planar ramp (default: 5.52 tall at 40°)", nose: "small tangent ramp into a round nose" } },
  aRampH: { m: "How high the ramp climbs up the end face", u: "mm", k: "len", a: "ramp", live: P => `ramp run ${f2(Math.min(P.aRampH, P.thkZ) / Math.tan(P.aRampAng * Math.PI / 180))} mm` },
  aRampAng: { m: "Ramp angle from the ground", u: "°", k: "ang", a: "ramp (and the tangent ramp under a bullnose)" },
  aNoseR: { m: "Radius of the bullnose", u: "mm", k: "len", a: "nose shape" },
  aNoseX: { m: "How far the nose sticks out past the end face", u: "mm", k: "len", a: "nose shape, overall length", about: "Must not exceed the radius (clamped)." },
  aNoseZ: { m: "Height of the nose centre above the belly", u: "mm", k: "pos", a: "nose shape" },
  aTongue: { m: "Cut back the end next to each rail", u: "—", k: "chk", a: "plan outline", on: "notch at both rail corners (v8 End B: 3 × 5)", off: "straight end" },
  aTongueD: { m: "How far the corner relief cuts back (X)", u: "mm", k: "len", a: "plan outline" },
  aTongueL: { m: "How far the relief runs in from the rail face (Y)", u: "mm", k: "len", a: "plan outline" },
  bSame: { m: "Make End B a mirror of End A", u: "—", k: "chk", a: "End B profile, bolt and pockets", on: "symmetric skid; End B controls locked", off: "End B uses its own settings" },
  aBoltOn: { m: "Horizontal rail/link bolt hole at this end", u: "—", k: "chk", a: "bolt hole", on: "full-width hole", off: "no hole" },
  aBoltX: { m: "Bolt axis inset from the end of the top face", u: "mm", k: "pos", a: "bolt hole, link pivot", live: P => `axis at X = ${f2(P.lenX / 2 - P.aBoltX)}` },
  aBoltZ: { m: "Bolt axis height above the belly", u: "mm", k: "pos", a: "bolt hole, link pivot", live: P => `wall below ${f2(P.aBoltZ - P.boltD / 2)} · above ${f2(P.thkZ - P.aBoltZ - P.boltD / 2)} mm` },
  boltD: { m: "Diameter of the rail/link bolt holes", u: "mm", k: "dia", a: "both ends' bolt holes" },
  aPockOn: { m: "Link pockets at this end", u: "—", k: "chk", a: "plan outline", on: "two notches, mirrored ±Y", off: "solid end (rail bolt only)" },
  aPockY: { m: "Pocket centre distance from the centreline", u: "mm", k: "pos", a: "lower-link spacing", live: P => `link spacing ${f2(2 * P.aPockY)} mm` },
  aPockW: { m: "Pocket width (rod end + side clearance)", u: "mm", k: "len", a: "pocket", about: "Gap for the lower-link rod end. What counts is the width at the bolt, shown under this box. Common rod ends are 7.0 and 7.5 mm wide: Fit 7.0 or Fit 7.5 sets the pocket to that width at the bolt." },
  aPockD: { m: "Pocket depth, measured in from the end of the top face", u: "mm", k: "len", a: "pocket", live: P => `${f2(P.aPockD - P.aBoltX)} mm from bolt axis to pocket floor` },
  aLeadOut: { m: "45° chamfer on the outboard pocket wall at the opening", u: "mm", k: "len", a: "pocket", about: "Lets a splayed (triangulated) link swing without binding. v8 uses 3.3." },
  aLeadIn: { m: "45° chamfer on the inboard pocket wall at the opening", u: "mm", k: "len", a: "pocket" },
  aPockAngOut: { m: "Splay of the outboard pocket wall toward the end face (0 = straight wall)", u: "°", k: "ang", a: "pocket outline, link-bolt length",
    live: P => { const i = pocketFlareInfo(P, "a"); return i.f.on ? `mouth ${f2(i.mouth)} · centre web ${f2(i.web)} at the mouth, ${f2(i.boltWeb)} at the bolt · pocket ${f2(i.widthAtBolt)} wide at the bolt` : "straight walls"; },
    about: "Lets a splayed (triangulated) lower link swing without binding. An angle replaces the 45° lead-in chamfer on that wall. Measured from the pocket's own axis." },
  aPockAngIn: { m: "Splay of the inboard pocket wall toward the end face (0 = straight wall)", u: "°", k: "ang", a: "pocket outline, centre web",
    live: P => { const i = pocketFlareInfo(P, "a"); return `centre web ${f2(i.web)} mm at the mouth, ${f2(i.boltWeb)} mm at the bolt`; } },
  aPockAngSame: { m: "Use the outboard angle for both walls", u: "—", k: "chk", a: "pocket outline", on: "one angle for both walls", off: "separate inboard angle" },
  aPockFlareFrom: { m: "Where the angled wall starts", u: "—", k: "opt", a: "pocket outline",
    opts: { floor: "at the pocket floor (whole depth)", bolt: "at the bolt axis (straight pocket behind it, so the rod end stays held at the bolt)", custom: "a custom length in from the end face" } },
  aPockFlareLen: { m: "Length of the angled part, measured in from the end face", u: "mm", k: "len", a: "pocket outline" },
  aPockFlareR: { m: "Radius where the straight wall turns into the angled wall", u: "mm", k: "len", a: "pocket outline", about: "0 = sharp corner. Larger values give the curved wall. Limited (with a note) if it does not fit." },
  patX: { m: "Pattern origin, fore-aft", u: "mm", k: "pos", a: "all transmission holes together" },
  patY: { m: "Pattern origin, lateral", u: "mm", k: "pos", a: "all transmission holes together" },
  patRot: { m: "Rotation of the whole pattern about its origin", u: "°", k: "ang", a: "all transmission holes together (also on the tower)" },
  patMirL: { m: "Mirror the pattern across its own fore-aft axis", u: "—", k: "chk", a: "pattern handedness", on: "mirrored left/right", off: "as defined" },
  patMirF: { m: "Mirror the pattern across its own lateral axis", u: "—", k: "chk", a: "pattern handedness", on: "mirrored front/back", off: "as defined" },
  patHole: { m: "Through-hole diameter", u: "—", k: "opt", a: "transmission holes", opts: { measured: "pattern's own sizes (Ø2.6/2.5 standard)", clear: "Ø3.3, screw passes freely", tap: "Ø2.5, screw threads into the skid" } },
  patCsk: { m: "Recess for screw heads on the belly", u: "—", k: "opt", a: "transmission holes", opts: { off: "none", measured: "as in the reference (≈73° cone, Ø7.1/6.86 × 3.05)", fhcs: "90° for M3 flat-head, Ø6.3", cbore: "flat-bottom recess (inset) for button or socket heads, as on the LCG 4-slot preset; it runs the whole slot" } },
  cbDia: { m: "Counterbore diameter", u: "mm", k: "dia", a: "belly recess" },
  cbDepth: { m: "Counterbore depth from the belly", u: "mm", k: "len", a: "belly recess" },
  patSlot: { m: "Slot travel: each hole becomes a slot this much longer, centred on its locked position", u: "mm", k: "len", a: "transmission holes and their recesses",
    live: () => { const m = CUR && CUR.me && CUR.me.slotMax ? CUR.me.slotMax() : null; return m ? (m.max === null ? "no travel fits here" : `max travel here ${fT(m.max)} mm (${m.limit})`) + (m.again ? `, and ${fT(m.again[0])} to ${fT(m.again[1])} mm with the counterbores joined` : "") : ""; },
    about: "Lets you slide the transmission to tune its position or driveshaft angles. The spacing between hole centres never changes." },
  patSlotAx: { m: "Which way the slots run", u: "—", k: "opt", a: "transmission holes",
    opts: { auto: "the pattern's own (Standard and Custom: fore-aft on the plate)", plate: "a fixed plate axis: X, Y or the angle below, measured on the plate (ignores Rotate)", fa: "fore-aft in the pattern's frame (turns with Rotate)", across: "across in the pattern's frame (turns with Rotate)", angle: "the angle below, in the pattern's frame" },
    about: "The X / Y / Angle buttons under Slot travel set this to a plate axis. Holes with their own slot in the custom table ignore this." },
  patSlotAng: { m: "Slot angle, measured from fore-aft (X): 0 = X, 90 = Y. With a plate axis it is measured on the plate; otherwise in the pattern's frame", u: "°", k: "ang", a: "transmission holes using the global slot" },
  adPlate: { m: "Print an adaptor plate with this skid: 4 outer holes on the skid's standard 4-hole pattern, 2 centre slots for a 2-bolt inline transmission", u: "—", k: "chk", a: "a separate part: preview, Assembly, exports, BOM, mounts file",
    on: "plate built and exported with the skid", off: "no plate (nothing is saved for it)",
    about: "All screws go in from the bottom: 4 up through the skid into the plate (flat heads, or button / socket heads when Belly recess is Counterbore), 2 flat heads up through the plate slots into the transmission. Fit the transmission to the plate first, then the plate to the skid. Only for the standard 4-hole pattern." },
  adThk: { m: "Adaptor plate thickness", u: "mm", k: "len", a: "plate, screw lengths", live: () => CUR && CUR.ad && CUR.ad.ok ? `countersink ${f2(CUR.ad.info.cskDepth)} deep · skid → plate ${CUR.ad.info.screws.skid.stock ? "M3×" + CUR.ad.info.screws.skid.stock : "—"}` : "" },
  adSlotCC: { m: "Centre-to-centre of the two slots = the transmission's bolt spacing", u: "mm", k: "len", a: "slot positions" },
  adSlotOff: { m: "Midpoint of the two slots from the pattern centre, along the plate (+ = toward the narrow hole pair, the tongue end)", u: "mm", k: "pos", a: "slot positions, tongue length" },
  adTravel: { m: "How far each slot lets the transmission slide (centre to centre of the slot's end arcs); 0 = round countersunk holes", u: "mm", k: "len", a: "slots and their countersinks",
    live: () => CUR && CUR.ad && CUR.ad.ok ? `transmission midpoint ${sgn2(CUR.ad.info.transRange[0])} … ${sgn2(CUR.ad.info.transRange[1])} from the pattern centre` + (CUR.ad.info.clamped ? ` (clamped to ${f2(CUR.ad.info.travel)})` : "") : "" },
  adSlotW: { m: "Through width of the slots (M3 clearance)", u: "mm", k: "dia", a: "slots" },
  adCskD: { m: "Countersink width at the bottom face, the whole length of each slot", u: "mm", k: "dia", a: "slot countersinks, tongue width" },
  adCskAng: { m: "Countersink included angle", u: "°", k: "opt", a: "slot countersinks", opts: { 82: "imperial flat heads", 90: "metric flat heads (ISO 10642 / DIN 7991)", 100: "aircraft-style heads" } },
  adHole: { m: "How the skid → plate screws hold in the plate", u: "—", k: "opt", a: "the 4 outer holes", opts: { tap: "the screw cuts its own thread in a pilot hole", insert: "Ø4.1 for an M3 heat-set insert, pressed in from the top face" } },
  adPilotD: { m: "Pilot hole for a self-tapping M3", u: "mm", k: "dia", a: "the 4 outer holes" },
  adLobeR: { m: "Radius of the round lobe round each outer hole", u: "mm", k: "len", a: "outline" },
  adNeckW: { m: "Width of the body between the hole rows", u: "mm", k: "len", a: "outline" },
  adMinWall: { m: "Least plastic kept round every hole and countersink (the outline grows locally to keep it)", u: "mm", k: "len", a: "outline, travel limit" },
  adEngage: { m: "Thread wanted in the transmission, for the screw length into it (skid → transmission, or plate → transmission with the adaptor)", u: "mm", k: "len", a: "screw length hints and BOM.txt only" },
  adOrient: { m: "Which face is up in the exported STL", u: "—", k: "opt", a: "adaptor STL only", opts: { csk: "the cones print with no overhang (default)", flat: "the skid face prints on the bed (45° cone overhang)" } },
  stepZ: { m: "Step height for countersink cones and the tower fillet", u: "mm", k: "len", a: "stepped features", about: "At 0.2 mm (one layer) a stepped cone prints the same as a true cone." },
  patCustom: { m: "One hole per line: x, y, Ø, optionally recess Ø, depth, optionally its own slot: travel, X | Y | angle°", u: "mm", k: "text", a: "custom pattern",
    about: "Example: -6, 14.4, 3.3, 4.5, Y = a 4.5 mm slot across. Lines without their own slot use Slot travel and Slot direction. Edit holes here, in the hole table, or click a hole on the plan and nudge it with the arrow keys. Pattern X/Y and Rotate still move all of them together." },
  towOn: { m: "Vertical wall that carries the pattern sideways", u: "—", k: "chk", a: "tower body and holes", on: "tower on the top face", off: "flat skid" },
  towSide: { m: "Which side of the centreline the tower stands", u: "—", k: "opt", a: "tower", opts: { "+Y": "+Y side", "-Y": "−Y side" } },
  towYin: { m: "Tower inner face distance from the centreline", u: "mm", k: "pos", a: "tower" },
  towT: { m: "Tower wall thickness", u: "mm", k: "len", a: "tower" },
  towX0: { m: "Tower span start (fore-aft)", u: "mm", k: "pos", a: "tower" },
  towX1: { m: "Tower span end (fore-aft)", u: "mm", k: "pos", a: "tower" },
  towH: { m: "Tower top height above the belly", u: "mm", k: "len", a: "tower" },
  towPatX: { m: "Pattern origin on the tower, fore-aft", u: "mm", k: "pos", a: "tower holes" },
  towPatZ: { m: "Pattern origin on the tower, height above belly", u: "mm", k: "pos", a: "tower holes" },
  towHoleD: { m: "Tower hole diameter", u: "mm", k: "dia", a: "tower holes" },
  towFillet: { m: "Fillet where the tower meets the plate", u: "mm", k: "len", a: "tower root", about: "v8 has none; ≥3 mm is recommended." },
  floorPat: { m: "Also cut the pattern through the floor", u: "—", k: "chk", a: "floor holes", on: "holes on floor and tower", off: "tower only (v8)" },
  lineW: { m: "Extrusion line width", u: "mm", k: "len", a: "min wall (4×) and min land (2×) warnings" },
  railThk: { m: "Frame rail thickness (the rail sits between the skid and the slider)", u: "mm", k: "len", a: "link-bolt length, the slider's distance from the centreline (width / 2 + rail), screw lengths on the Assembly tab",
    about: "Shared by both parts. Real 1/10 rails are usually 2.5–3.0 mm." },
  engage: { m: "Thread length wanted in the centre block", u: "mm", k: "len", a: "suggested link-bolt length" },
  exportOrient: { m: "How the STL sits on the bed", u: "—", k: "opt", a: "export only", opts: { auto: "belly up; as mounted when a tower is on; belly down for the shell skid", bellyup: "transmission face on the bed", mounted: "belly on the bed (as on the truck)" } },
  ucMm: { m: "Millimetres", u: "mm", k: "len", a: "nothing, scratch converter" },
  ccTarget: { m: "Type the centre-to-centre distance you want between the two rail bolts, then Apply (or Enter)", u: "mm", k: "len", a: "End A / End B bolt insets",
    about: "Moves the End A / End B bolts along the rail; their heights stay as they are. Use it to match holes already drilled in a frame rail. It is a tool: the number itself isn't saved, only the bolt positions it sets." },
  ccAnchor: { m: "What stays put when Set C-C moves the bolts", u: "—", k: "opt", a: "which bolt moves",
    opts: { mid: "the point midway between the bolts: both bolts move the same amount", front: "the front bolt (front of truck): only the rear bolt moves, for when the front hole is already drilled" } },
  railPreset: { m: "A measured frame: fills in the inside spacing and the rail thickness", u: "—", k: "opt", a: "Width (rail to rail, inside) and Frame rail thickness; nothing else, and the choice itself isn't saved", opts: { "": "type your own values", "73,3": "73 mm inside, 3 mm rails (thickness inferred; caliper yours)", "71,3": "71 mm inside, 3 mm rails" } },
  ucIn: { m: "Inches", u: "in", k: "len", a: "nothing, scratch converter" },
  aBendR: { m: "Radius where the flat belly bends into the ramp", u: "mm", k: "len", a: "end profile (side view)", about: "Set the ramp height/angle to the rail's kick and this to the rail's bend radius to follow a kicked-up rail. 0 = sharp." },
  aTipR: { m: "Radius where the ramp meets the vertical end face", u: "mm", k: "len", a: "end profile (side view)" },
  aTopKickH: { m: "How far the top face rises at the end face", u: "mm", k: "len", a: "top edge near this end", about: "Keeps material behind rail holes on a rail that kicks up. 0 = off.", live: (P, M) => `top at this end ${fT(Math.max(...M.Aouter.filter(p => p[0] > M.xe - 0.01).map(p => p[1])))} mm` },
  aTopKickAng: { m: "Angle of the top rise", u: "°", k: "ang", a: "top edge near this end" },
  aTopKickR: { m: "Bend radius where the top face turns up", u: "mm", k: "len", a: "top edge near this end" },
  aSideIn: { m: "Rail faces pulled in at the end face (each side), seen from above", u: "mm", k: "len", a: "plan outline", about: "+ = narrower at the end, for rails that converge. − = wider." },
  aSideRun: { m: "Length over which the faces taper, from the end face inward", u: "mm", k: "len", a: "plan outline" },
  aSideR: { m: "Bend radius into the taper", u: "mm", k: "len", a: "plan outline" },
  aSideAsym: { m: "Which rail face tapers", u: "—", k: "opt", a: "plan outline", opts: { both: "both faces", "+Y": "+Y face only", "-Y": "−Y face only" } },
  rhOn: { m: "Extra horizontal holes in the rail faces", u: "—", k: "chk", a: "rail-side holes", on: "holes from the table", off: "none" },
  railRef: { m: "Datum for rail measurements (rail-side holes and rail points)", u: "—", k: "opt", a: "where table coordinates land", opts: { front: "centre of the front-end rail/link bolt", A: "End A bolt centre", B: "End B bolt centre", plate: "plate frame: x from the top-face centre, z from the belly" }, about: "x is + toward End A, z is + up, both in mm." },
  rhTable: { m: "One hole per line: x, z, Ø [, depth | thru] [, side] [, nut] [, count, pitch]", u: "mm", k: "text", a: "rail-side holes", about: "Example: “-19, 0, 3.3, thru, nut+Y” = through hole 19 mm behind the reference bolt with a nut trap on the +Y rail." },
  rhDepth: { m: "Blind depth for lines without one", u: "mm", k: "len", a: "rail-side holes" },
  rhMirror: { m: "Which rail(s) a line without a side gets", u: "—", k: "opt", a: "rail-side holes", opts: { both: "both rails", "+Y": "+Y rail", "-Y": "−Y rail" } },
  rhOffX: { m: "Move every rail-side hole fore-aft", u: "mm", k: "pos", a: "rail-side holes as a set" },
  rhOffZ: { m: "Move every rail-side hole up/down", u: "mm", k: "pos", a: "rail-side holes as a set" },
  rhNutAF: { m: "Nut trap size across flats", u: "mm", k: "len", a: "nut traps", about: "M3 nut = 5.5 AF; 5.7 leaves 0.1 mm a side." },
  rhNutDepth: { m: "Nut trap depth from the rail face", u: "mm", k: "len", a: "nut traps", about: "M3 nut = 2.4 thick." },
  seatMode: { m: "How the transmission seat (top face) is set", u: "—", k: "opt", a: "top face, transmission holes", opts: { flat: "flat", ends: "thickness change at each end", angle: "angle about a pivot" } },
  seatDA: { m: "Extra thickness at the End A end of the top", u: "mm", k: "len", a: "seat plane", live: (P, M) => `seat ${(M.seat.theta * 180 / Math.PI).toFixed(2)}°` },
  seatDB: { m: "Extra thickness at the End B end of the top", u: "mm", k: "len", a: "seat plane", live: (P, M) => `seat ${(M.seat.theta * 180 / Math.PI).toFixed(2)}°` },
  seatAng: { m: "Seat angle; + raises End A", u: "°", k: "ang", a: "seat plane", about: "Transmission and motor tilt together. Degree shims are sold up to 13°.", live: (P, M) => `ΔA ${fT(M.seat.fn(M.xe) - P.thkZ)} · ΔB ${fT(M.seat.fn(-M.xe) - P.thkZ)} mm` },
  seatPivot: { m: "Where the seat thickness does not change", u: "—", k: "opt", a: "seat plane", opts: { pattern: "transmission pattern origin, the output shafts stay at the same height", centre: "plate centre", A: "End A", B: "End B", custom: "Custom X" } },
  seatPivotX: { m: "Custom pivot position", u: "mm", k: "pos", a: "seat plane" },
  seatHoleAxis: { m: "Direction of the transmission holes", u: "—", k: "opt", a: "transmission holes", opts: { square: "perpendicular to the tilted seat (screws go in straight)", vertical: "vertical (drifts across a tilted seat)" } },
  bellyMode: { m: "How the belly (bottom) is set", u: "—", k: "opt", a: "belly line", opts: { flat: "flat", ends: "drop at each end", angle: "angle about a pivot" }, about: "Angled bellies help break-over. Works alone or with the seat angle." },
  bellyDA: { m: "How far the belly drops at End A (+ = thicker)", u: "mm", k: "len", a: "belly line" },
  bellyDB: { m: "How far the belly drops at End B (+ = thicker)", u: "mm", k: "len", a: "belly line" },
  bellyAng: { m: "Belly angle; + = End A lower", u: "°", k: "ang", a: "belly line" },
  bellyPivot: { m: "Where the belly does not move", u: "—", k: "opt", a: "belly line", opts: { centre: "plate centre", A: "End A", B: "End B", custom: "Custom X" } },
  bellyPivotX: { m: "Custom belly pivot", u: "mm", k: "pos", a: "belly line" },
  matchOn: { m: "Shape an end from measured rail points", u: "—", k: "chk", a: "end profile (overrides that end's ramp/nose/rise)", on: "rail-point curve", off: "normal end profile" },
  matchEnd: { m: "Which end follows the rail points", u: "—", k: "opt", a: "end profile", opts: { front: "the front end", A: "End A", B: "End B", both: "both ends" } },
  matchTable: { m: "Rail edge points: x, z_bottom [, z_top]", u: "mm", k: "text", a: "end profile", about: "Measured from the rail reference (Rail-side holes). x must increase line by line." },
  matchGapB: { m: "Gap between the belly and the rail's lower edge", u: "mm", k: "len", a: "end profile" },
  matchGapT: { m: "Gap between the top and the rail's upper edge", u: "mm", k: "len", a: "end profile" },
  matchFit: { m: "How the points are joined", u: "—", k: "opt", a: "end profile", opts: { mono: "smooth monotone curve (never overshoots)", linear: "straight segments" } }
};
END_KEYS.forEach(k => { // End B tips mirror End A
  const a = TIPS["a" + k]; if (!a) return;
  const b = Object.assign({}, a); b.m = a.m.replace("this end", "End B"); b.live = null;
  if (a.live) b.live = (P, M) => a.live(Object.assign({}, P, Object.fromEntries(END_KEYS.map(q => ["a" + q, P["b" + q]]))), M);
  TIPS["b" + k] = b;
});

function readAd() { // the adaptor plate's settings (never part of P)
  const o = {};
  AD_IDS.forEach(id => { const el = $(id); if (!el) return; o[id] = el.type === "checkbox" ? el.checked : el.value; });
  return adNormalize(o);
}
let AD_CACHE = { key: null, r: null };
function skidThkAt(M) { if (M.shell) return M.fHoles.map(() => M.shell.level); return M.fHoles.map(h => { const r = polyZRange(M.Aouter, vehX(M, h.x)); return isFinite(r[0]) ? r[1] - r[0] : M.T; }); }
function adaptorBuild(P, M) {
  const A = readAd(); if (!A.adPlate) { AD_CACHE = { key: null, r: null }; return null; }
  const thk = skidThkAt(M), sk = M.seat || {}, seat = M.fHoles.map((h, i) => h.csk && h.csk.type === "cb" ? Math.max(0, Math.min((h.base || 0) + h.csk.depth, thk[i] - 0.4)) : h.base || 0); // v0.30.0: cap heads sit in a counterbore
  const key = JSON.stringify([A, P.patId, P.patX, P.patY, P.patRot, P.patMirL, P.patMirF, M.shell ? M.shell.level : M.T, M.fHoles.length, sk.active ? [sk.theta, sk.xo, sk.zo] : 0, thk, seat]);
  if (AD_CACHE.key === key) return AD_CACHE.r;
  let r; try { r = buildAdaptorPlate(A, { pat: PATTERNS.std4, P, M, skidThk: thk, headSeat: seat, headCap: M.shell ? M.fHoles.map(h => !!h.csk && h.csk.type === "cb") : undefined }); } catch (e) { console.error(e); r = { ok: false, reason: "Adaptor plate error: " + e.message, info: { issues: [] } }; }
  r.A = A; AD_CACHE = { key, r }; return r;
}
function readP() {
  const P = {};
  for (const id of PERSIST_IDS) {
    READ_LOG.add(id); const el = $(id); if (!el) continue;
    if (el.type === "checkbox") P[id] = el.checked;
    else if (el.type === "number" || el.type === "range") {
      let v = parseFloat(el.value); if (!isFinite(v)) v = DEFAULTS[id];
      if (el.min !== "") v = Math.max(+el.min, v); if (el.max !== "") v = Math.min(+el.max, v);
      P[id] = v;
    } else P[id] = el.value;
  }
  return shellP(P); // v0.68.0: with the shell on, the sizes it fixes replace the Block's (which stay in their boxes)
}
function setValues(obj) { for (const [k, v] of Object.entries(obj)) { const el = $(k); if (!el) continue; if (el.type === "checkbox") el.checked = !!v; else el.value = v; } }

/* ============================================================================
   UI: tips, collapse, mode, presets
   ========================================================================== */
let tipOpen = null, tipPinned = false;
function tipHTML(btn) {
  const id = btn.dataset.for, esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); // v0.28.0 (R5): quotes too
  if (!id) return `<div>${esc(btn.dataset.tip || "")}</div>`;
  const t = TIPS[id], el = $(id), rows = [];
  rows.push(["Measures", t.m]); if (t.u && t.u !== "—") rows.push(["Unit", t.u]); rows.push(["Kind", KIND[t.k] || t.k]);
  if (el && (el.type === "number" || el.type === "range") && el.step) rows.push(["Per step", `${el.step} ${t.u === "—" ? "" : t.u}` + (el.min !== "" ? ` (range ${el.min}…${el.max})` : "")]);
  rows.push(["Affects", t.a]);
  if (t.opts && el && el.tagName === "SELECT") [...el.options].forEach(o => { if (t.opts[o.value]) rows.push([o.textContent, t.opts[o.value]]); });
  if (t.on) rows.push(["On", t.on]); if (t.off) rows.push(["Off", t.off]);
  let h = `<div class="tipGrid">${rows.map(r => `<b>${esc(r[0])}</b><span>${esc(r[1])}</span>`).join("")}</div>`;
  if (t.live && CUR) { try { h += `<div class="tipLive">At these settings: ${esc(t.live(CUR.P, CUR.M))}</div>`; } catch (_) {} }
  if (REL[id]) h += `<div class="tipOff">${REL[id].kind === "lock" ? "Locked: " : "Not used because: "}${esc(REL[id].why)}</div>`;
  if (t.about) h += `<div class="tipAbout">${esc(t.about)}</div>`;
  return h;
}
function placeTip(btn) {
  const pop = $("qtipPop"), r = btn.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
  let x = r.right + 8, y = r.top - 6;
  if (x + pw > innerWidth - 8) x = Math.max(8, r.left - pw - 8);
  if (y + ph > innerHeight - 8) y = Math.max(8, innerHeight - ph - 8);
  pop.style.left = x + "px"; pop.style.top = y + "px";
}
function openTip(btn, pin) {
  if (tipOpen && tipOpen !== btn) tipOpen.setAttribute("aria-expanded", "false");
  const pop = $("qtipPop"); pop.innerHTML = tipHTML(btn); pop.classList.add("show");
  tipOpen = btn; tipPinned = !!pin; btn.setAttribute("aria-expanded", "true"); placeTip(btn);
}
function closeTip() { if (tipOpen) tipOpen.setAttribute("aria-expanded", "false"); tipOpen = null; tipPinned = false; $("qtipPop").classList.remove("show"); }
function initTips() {
  CONTROL_IDS.forEach(id => {
    const el = $(id); if (!el) return;
    let lab = document.querySelector(`label[for="sk-${id}"]`) || el.closest("label");
    if (!lab) return;
    const b = document.createElement("button"); b.type = "button"; b.className = "qtip"; b.textContent = "?"; b.dataset.for = id;
    b.setAttribute("aria-label", "About this control"); b.setAttribute("aria-expanded", "false"); b.setAttribute("aria-describedby", "qtipPop");
    const wrap = document.createElement("span"); wrap.className = "lblWrap"; lab.replaceWith(wrap); wrap.append(lab, b);
  });
  document.querySelectorAll("#sk-app .qtip").forEach(b => {
    b.setAttribute("aria-expanded", "false");
    b.addEventListener("mouseenter", () => { if (!tipPinned) openTip(b, false); });
    b.addEventListener("mouseleave", () => { if (!tipPinned && tipOpen === b) closeTip(); });
    b.addEventListener("focus", () => { if (!tipPinned) openTip(b, false); });
    b.addEventListener("blur", () => { if (!tipPinned && tipOpen === b) closeTip(); });
    b.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); if (tipOpen === b && tipPinned) closeTip(); else openTip(b, true); });
  });
  document.addEventListener("click", e => { if (tipOpen && !$("qtipPop").contains(e.target)) closeTip(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") { closeTip(); closeGuide(); } });
  $("pbody").addEventListener("scroll", () => { if (tipOpen) placeTip(tipOpen); });
  window.addEventListener("resize", () => { if (tipOpen) placeTip(tipOpen); });
}
const COLLAPSE_KEY = "skidplate.collapsed.v1";
function setCollapsed(fs, c) { fs.classList.toggle("collapsed", c); const b = fs.querySelector(".fsToggle"); if (b) b.setAttribute("aria-expanded", c ? "false" : "true"); }
function saveCollapse() { try { localStorage.setItem(COLLAPSE_KEY, JSON.stringify([...document.querySelectorAll("#sk-pbody fieldset.collapsed")].map(f => f.dataset.fs))); } catch (_) {} }
function initCollapse() {
  let saved = null; try { saved = JSON.parse(localStorage.getItem(COLLAPSE_KEY)); } catch (_) {}
  document.querySelectorAll("#sk-pbody fieldset").forEach((fs, i) => {
    const lg = fs.querySelector("legend"), name = lg.firstChild.textContent.trim(), key = FS_KEYS[name] || ("fs" + i), tip = lg.querySelector(".qtip");
    fs.dataset.fs = key; fs.id = fs.id || "sk-fs_" + key;
    const btn = document.createElement("button"); btn.type = "button"; btn.className = "fsToggle"; btn.setAttribute("aria-controls", fs.id);
    btn.innerHTML = '<span class="chev"></span><span class="fsName"></span><span class="fsSum"></span>'; btn.querySelector(".fsName").textContent = name;
    lg.textContent = ""; lg.appendChild(btn); if (tip) lg.appendChild(tip);
    btn.addEventListener("click", () => { setCollapsed(fs, !fs.classList.contains("collapsed")); saveCollapse(); });
    setCollapsed(fs, Array.isArray(saved) ? saved.includes(key) : name !== "Presets"); // v0.63.0: the end shape cards show on a first visit
  });
  $("expandAll").addEventListener("click", () => { document.querySelectorAll("#sk-pbody fieldset").forEach(f => setCollapsed(f, false)); saveCollapse(); });
  $("collapseAll").addEventListener("click", () => { document.querySelectorAll("#sk-pbody fieldset").forEach(f => setCollapsed(f, true)); saveCollapse(); });
}
const SUMMARY = {
  shell: P => `posts ${fT(P.shTrans)}${CUR && CUR.plate ? ` + plate ${fT(CUR.plate.info.T)}` : ""} · belly ${fT(P.shThk)}`,
  presets: P => shellOn(P) ? `Shell skid · ${P.patId}` : `${BODY_PRESETS[P.presetBody] ? BODY_PRESETS[P.presetBody].name : "Custom"} · ${P.patId}`,
  plate: P => `${fT(P.lenX)} × ${fT(P.widY)} × ${fT(P.thkZ)}`,
  rail: P => `${fT(P.widY)} inside · ${fT(P.railThk)} rail · ${fT(P.widY + 2 * P.railThk)} outside`,
  endA: P => P.aStyle === "ramp" ? `ramp ${fT(P.aRampH)} @ ${P.aRampAng}°` : P.aStyle === "nose" ? `bullnose R${fT(P.aNoseR)}` : "square",
  endB: P => P.bSame ? "same as A" : (P.bStyle === "ramp" ? `ramp ${fT(P.bRampH)} @ ${P.bRampAng}°` : P.bStyle === "nose" ? `bullnose R${fT(P.bNoseR)}` : "square") + (P.bTongue ? " · relief" : ""),
  measure: () => { const h = railHead(); return h ? `rail bolts ${f2(h.cc)} C-C` : "rail bolts —"; },
  bolts: P => shellOn(P) ? `frame bolts ${fT(2 * SHELL.frameL)} C-C` : (railHead() ? `C-C ${fT(railHead().cc)} · ` : "") + `Ø${fT(P.boltD)} · A ${P.aBoltOn ? fT(P.aBoltX) + "/" + fT(P.aBoltZ) : "off"} · B ${P.bSame ? "=A" : P.bBoltOn ? fT(P.bBoltX) + "/" + fT(P.bBoltZ) : "off"}`,
  pockets: P => { const an = e => (P[e + "PockAngOut"] > 0 || (!P[e + "PockAngSame"] && P[e + "PockAngIn"] > 0)) ? " ∠" + fT(P[e + "PockAngOut"]) + (!P[e + "PockAngSame"] && P[e + "PockAngIn"] !== P[e + "PockAngOut"] ? "/" + fT(P[e + "PockAngIn"]) : "") + "°" : "";
    return `A ${P.aPockOn ? fT(P.aPockW) + "w ±" + fT(P.aPockY) + an("a") : "off"} · B ${P.bSame ? "=A" : P.bPockOn ? fT(P.bPockW) + "w ±" + fT(P.bPockY) + an("b") : "off"}`; },
  pattern: P => P.patId === "none" ? "none" : `${P.patId} @ (${fT(P.patX)}, ${fT(P.patY)}) r${fT(P.patRot)}${P.patMirL ? " mL" : ""}${P.patMirF ? " mF" : ""}${P.patSlot > 0 ? " s" + fT(P.patSlot) : ""}${$("adPlate").checked ? " · adaptor" : ""}`,
  tower: P => P.towOn ? `${fT(P.towH - P.thkZ)} tall · ${P.towSide}${P.towFillet ? " · fillet " + fT(P.towFillet) : ""}` : "off",
  material: P => `${fT(P.lineW)} line`,
  units: () => "mm ↔ in",
  railholes: P => P.rhOn ? `${CUR ? CUR.M.railHoles.length : "?"} holes · from ${P.railRef}` : "off",
  angles: P => `seat ${P.seatMode === "flat" ? "flat" : CUR ? (CUR.M.seat.theta * 180 / Math.PI).toFixed(1) + "°" : P.seatMode} · belly ${P.bellyMode === "flat" ? "flat" : CUR ? (CUR.M.belly.theta * 180 / Math.PI).toFixed(1) + "°" : P.bellyMode}`,
  match: P => P.matchOn ? `${P.matchEnd} · ${parseMatch(P.matchTable).rows.length} pts` : "off"
};
function updSummaries(P) { document.querySelectorAll("#sk-pbody fieldset").forEach(fs => { const f = SUMMARY[fs.dataset.fs], el = fs.querySelector(".fsSum"); if (f && el) { try { el.textContent = f(P); } catch (_) {} } }); }
const skBasic = () => document.getElementById("sk-app").classList.contains("basic-mode");
function setMode(adv) {
  document.querySelectorAll(".sk-scope").forEach(el => el.classList.toggle("basic-mode", !adv));
  $("modeBasic").classList.toggle("active", !adv); $("modeAdv").classList.toggle("active", !!adv);
  $("modeBasic").setAttribute("aria-pressed", String(!adv)); $("modeAdv").setAttribute("aria-pressed", String(!!adv));
}
/* v0.68.0: changing the skid body. The two bodies want different transmission holes (the shell starts at the stock spot with
   flat heads), so each keeps its own set; the first time, it gets its starting set. The Block's set is saved with a shell design
   (_blockPat), so undo, a reload or a file bring it back; it isn't part of the design, so it stays out of the set tag. */
const PAT_KEYS = ["patId", "patX", "patY", "patRot", "patMirL", "patMirF", "patHole", "patCsk", "cbDia", "cbDepth", "patSlot", "patSlotAx", "patSlotAng", "patCustom"];
let bodyWas = "block", patOf = {};
const SHELL_PAT = { patHole: "clear", patCsk: "fhcs" };
function startAt(P, id, mirL) { // where a pattern starts on this body
  if (!shellOn(P)) return [patStartX(P, id), patStartY(mirL, id)];
  const q = shellStart(P, id); return [q.x, mirL ? -q.y : q.y];
}
function bodyChanged() {
  const to = $("skidBody").value; if (to === bodyWas) return;
  const now = Object.fromEntries(PAT_KEYS.map(k => [k, $(k).type === "checkbox" ? $(k).checked : $(k).value]));
  patOf[bodyWas] = now; bodyWas = to;
  if (patOf[to]) setValues(patOf[to]);
  else if (PATTERNS[now.patId]) {
    const P = readP(), pat = PATTERNS[now.patId], q = to === "shell" || pat.defaults ? startAt(P, now.patId, P.patMirL) : pat.origin;
    setValues({ patX: +q[0].toFixed(3), patY: q[1], patRot: 0 });
    if (now.patId === "std4") setValues(to === "shell" ? SHELL_PAT : { patHole: DEFAULTS.patHole, patCsk: DEFAULTS.patCsk });
  }
  lastPatId = $("patId").value; PLAN.sel = null; prevCustom = null;
}
function initPresets() {
  $("skidBody").addEventListener("change", bodyChanged); // before wireControls' own listener, which rebuilds
  $("shPlateX").addEventListener("click", () => Shell.exportPart("transplate"));
  $("shLow").addEventListener("click", () => { const D = CUR && CUR.M.shell; if (!D || !D.good.length) return; $("shTrans").value = D.low; scheduleUpdate(false); });
  const s = $("presetBody");
  Object.entries(BODY_PRESETS).forEach(([k, p]) => { const o = document.createElement("option"); o.value = k; o.textContent = p.name; o.title = p.desc; s.appendChild(o); });
  const c = document.createElement("option"); c.value = "custom"; c.textContent = "Custom (keep my values)"; c.title = "Leaves every value as it is."; s.appendChild(c);
  s.addEventListener("change", () => { const p = BODY_PRESETS[s.value]; if (p) setValues(p.set); scheduleUpdate(false); });
  // v0.63.0: the end shapes, as picture cards
  const same = (id, v) => { const el = $(id); return el.type === "checkbox" ? el.checked === v : typeof v === "number" ? Math.abs(parseFloat(el.value) - v) < 1e-6 : el.value === String(v); };
  StyleCards.mount($("endShapes"), Object.entries(END_SHAPES).map(([key, p]) => ({ key, name: p.name, desc: p.desc, pic: StyleCards.skidPic(p.set),
    on: () => Object.entries(p.set).every(([k, v]) => (k === "bSame" ? v || same(k, v) : (p.set.bSame && $("bSame").checked && k[0] === "b") || same(k, v))),
    apply: () => Shell.withUndo("skid", `End shape: ${p.name}. Length, width, link pockets and hole pattern are untouched.`, () => { setValues(shapeValues(p.set, readP())); update(false); }) })), { label: "End shape" });
  // v0.30.0 (D2): picking Counterbore fills the LCG preset's Ø6.2 × 3.5 while both boxes are still at the untouched defaults
  $("patCsk").addEventListener("change", () => {
    const at = d => Math.abs(parseFloat($("cbDia").value) - d.cbDia) < 1e-9 && Math.abs(parseFloat($("cbDepth").value) - d.cbDepth) < 1e-9;
    if ($("patCsk").value === "cbore" && (at(DEFAULTS) || at(CBORE_OLD_DEFAULT))) setValues(CBORE_PICK); // v0.33.0: also the older designs' untouched 5.8 × 3
  });
  $("patId").addEventListener("change", () => {
    const id = $("patId").value;
    PLAN.sel = null; prevCustom = null;
    if (id === "custom") {
      // v0.4 (E8): coming from a named pattern, copy it exactly (positions, Ø, recess, slots) and keep every other setting
      const from = Object.assign(readP(), { patId: lastPatId }), cp = PATTERNS[lastPatId] ? customFromPreset(from) : null;
      if (cp) {
        const old = $("patCustom").value;
        if (old.trim() && old !== cp.text) prevCustom = old;
        $("patCustom").value = cp.text; setValues(cp.set);
        lastPatId = id; scheduleUpdate(false); return;
      }
      if (!$("patCustom").value.trim()) $("patCustom").value = "0, 0, 3";
    }
    let o = [0, 0];
    if (PATTERNS[id]) o = PATTERNS[id].origin; else if (id === "custom") { const pc = parseCustom($("patCustom").value); if (pc.pat) o = pc.pat.origin; }
    const pd = PATTERNS[id] && PATTERNS[id].defaults, prevPd = PATTERNS[lastPatId] && PATTERNS[lastPatId].defaults;
    if (pd || (PATTERNS[id] && shellOn(readP()))) o = startAt(readP(), id, false); // patterns with their own defaults start at the bolt midpoint (+ their start offset, v0.4.2; + a side offset, v0.21.0)
    setValues({ patX: o[0], patY: o[1], patRot: 0, patMirL: false, patMirF: !!pd && $("frontEnd").value === "B" });
    if (pd) setValues(pd);
    else if (prevPd) setValues(Object.fromEntries(Object.keys(prevPd).map(k => [k, DEFAULTS[k]]))); // leaving a pattern with its own slot / recess values: restore the defaults
    if (id === "std4" && shellOn(readP())) setValues(SHELL_PAT); // v0.68.0
    lastPatId = id; scheduleUpdate(false);
  });
  $("restoreCustom").addEventListener("click", () => {
    if (prevCustom === null) return;
    const t = prevCustom; prevCustom = null; $("patCustom").value = t;
    const pc = parseCustom(t); if (pc.pat) setValues({ patX: pc.pat.origin[0], patY: pc.pat.origin[1], patRot: 0, patMirL: false, patMirF: false });
    PLAN.sel = null; scheduleUpdate(false);
  });
  $("patCentre").addEventListener("click", () => { if ($("patCentre").disabled) return; { const P = readP(), q = startAt(P, P.patId, P.patMirL); setValues({ patX: +q[0].toFixed(3), patY: q[1] }); } scheduleUpdate(false); });
  $("slotAxBtns").addEventListener("click", e => {
    const b = e.target.closest("button[data-ax]"); if (!b || b.disabled) return;
    const P = readP(), cur = slotAxisKind(P);
    let ang = b.dataset.ax === "x" ? 0 : b.dataset.ax === "y" ? 90 : (cur.kind === "ang" ? cur.deg : 45);
    setValues({ patSlotAx: "plate", patSlotAng: ang });
    SLOT_ANG_OPEN = b.dataset.ax === "ang";
    scheduleUpdate(false);
    if (b.dataset.ax === "ang") setTimeout(() => { const el = $("patSlotAng"); if (el && !el.disabled) { el.focus(); el.select(); } }, 0);
  });
  ["a", "b"].forEach(k => $(k + "PockFitQ").addEventListener("click", e => { const b = e.target.closest("button[data-fit]"); if (!b || b.disabled) return; // v0.33.0 (C2)
    // v0.35.0 (P2): solve so the width AT THE BOLT is the rod end's (angled walls or a long chamfer can widen it there)
    const P = readP(), ab = pocketAtBolt(P, k, CUR && CUR.M), want = +b.dataset.fit + POCK_CLEAR, w = +(want - (ab && ab.w !== null ? ab.extra : 0)).toFixed(2);
    if (w < +$(k + "PockW").min) { FIT_MSG[k] = { msg: ab.why === "chamfer" ? `the lead-in chamfers alone open the pocket past ${fT(want)} at the bolt: shorten them` : `the angled walls alone open the pocket past ${fT(want)} at the bolt: start the flare at the bolt axis`, key: fitKey(P, k) }; pocketInfo(P); return; }
    FIT_MSG[k] = null; $(k + "PockW").value = w; scheduleUpdate(false); }));
  $("rotQuick").addEventListener("click", e => { const b = e.target.closest("button[data-rot]"); if (!b || $("patRot").disabled) return; $("patRot").value = b.dataset.rot; scheduleUpdate(false); });
}
function applyRelevance(P) {
  REL = relevanceOf(P);
  CONTROL_IDS.forEach(id => {
    if (NEVER_GREY.has(id)) return;
    const el = $(id); if (!el) return; const r = REL[id];
    el.disabled = !!r; el.setAttribute("aria-disabled", r ? "true" : "false");
    const row = el.closest(".row"); if (row) row.classList.toggle("idle", !!r);
  });
  $("rotQuick").querySelectorAll("button").forEach(b => { b.disabled = !!REL.patRot; });
  $("patCentre").disabled = !!REL.patX;
  document.querySelectorAll("#sk-pbody fieldset").forEach(fs => {
    const ids = [...fs.querySelectorAll("input,select,textarea")].filter(e => !e.classList.contains("cell")).map(e => uid(e)).filter(id => !NEVER_GREY.has(id));
    fs.classList.toggle("fsIdle", ids.length > 0 && ids.every(id => REL[id]));
  });
}

/* ============================================================================
   UPDATE: mesh, plan, readouts, status
   ========================================================================== */
let pendDraft = null, rafId = 0, lastFull = null;
function scheduleUpdate(draft) {
  pendDraft = pendDraft === null ? !!draft : (pendDraft && !!draft);
  if (!rafId) rafId = requestAnimationFrame(() => { rafId = 0; const d = pendDraft; pendDraft = null; update(d); });
}
const TILES = [["rFoot", "Footprint"], ["rHeight", "Height"], ["rWall", "Min bolt wall"], ["rLand", "Min hole land"], ["rLink", "Link spacing"], ["rPock", "Pocket at bolt"], ["rRailCC", "Rail bolt C-C"], ["rBolt", "Link bolt"], ["rSeat", "Seat / belly"], ["rTops", "Top A / B"], ["rLoose", "Loose pieces"], ["rTris", "Triangles"]];
function initTiles() { $("grid").innerHTML = TILES.map(([id, k]) => `<div class="m" id="sk-${id}"><div class="k">${k}</div><div class="v"></div></div>`).join(""); fitTiles.watch(); }
/* v0.35.1: the tiles share the rows evenly (12 tiles = 2 rows of 6) and every column is at least as wide as its widest value,
   so long values (A · B pockets, two rail bolt sizes) never run into the next tile. More rows only when the rows can't fit. */
const fitTiles = (() => {
  let queued = false;
  function fit() {
    queued = false; const g = $("grid"); if (!g || !g.offsetParent) return;
    const n = [...g.children].filter(m => getComputedStyle(m).display !== "none").length; if (!n) return;
    for (let rows = n > 6 ? 2 : 1; rows <= n; rows++) {
      g.style.gridTemplateColumns = `repeat(${Math.ceil(n / rows)}, minmax(max-content, 1fr))`;
      if (g.scrollWidth <= g.clientWidth + 1) return;
    }
  }
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(fit); } };
  return { fit, later, watch() {
    const g = $("grid");
    new MutationObserver(later).observe(g, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["class"] });
    new MutationObserver(later).observe(document.body, { attributes: true, attributeFilter: ["class"] }); // Advanced shows Triangles
    if (window.ResizeObserver) new ResizeObserver(later).observe(g.parentElement);
    later();
  } };
})();
function tile(id, v, u, cls) { const t = $(id); t.className = "m" + (cls ? " " + cls : ""); t.querySelector(".v").innerHTML = v + (u ? `<span class="u">${u}</span>` : ""); }
function boltSuggest(P, end) {
  if (shellOn(P)) { const l = shellLinks(P); return end === "A" ? { L: l[0].L, txt: `M3×${l[0].stock} / ${l[1].stock}` } : null; } // inner / outer link bolts
  const k = (end === "B" && !P.bSame) ? "b" : "a";
  if (!P[k + "PockOn"] || !P[k + "BoltOn"]) return null;
  const xb = (end === "B" ? -1 : 1) * (P.lenX / 2 - P[k + "BoltX"]), half = (CUR && CUR.M.faceAt) ? Math.min(CUR.M.faceAt(xb, 1), CUR.M.faceAt(xb, -1)) : P.widY / 2;
  const fi = pocketFlareInfo(P, k);
  const L = fi.f.on ? P.railThk + (half - fi.outAtBolt) + fi.widthAtBolt + P.engage : P.railThk + (half - (P[k + "PockY"] + P[k + "PockW"] / 2)) + P[k + "PockW"] + P.engage;
  // v0.33.0 (C9): the Assembly tab's rule (link.js stockFor: the first stock length within 0.5 of it or longer), so both name the same screw
  const stock = M3_STOCK.find(v => v >= L - 0.5);
  return { L, txt: stock === undefined ? "M3×" + M3_STOCK[M3_STOCK.length - 1] + "+" : "M3×" + stock };
}
function shellTiles(P, M, me) { // the tiles that mean something else on the shell
  const D = M.shell, k = (id, t) => { $(id).querySelector(".k").textContent = t; }, l = shellLinks(P);
  Object.entries(D ? { rSeat: "Transmission height", rTops: "Least grip" } : { rSeat: "Seat / belly", rTops: "Top A / B" }).forEach(([id, t]) => k(id, t));
  if (!D) return;
  $("rWall").className = "m"; $("rWall").title = "Plastic above the frame bolt holes, as on the test-printed part.";
  tile("rLink", l.map(q => fT(2 * q.y)).join(" / "), "mm"); tile("rPock", l.map(q => fT(q.gap)).join(" / "), "mm");
  $("rLink").title = "Inner link pair / outer link pair, centre to centre."; $("rPock").title = "The gap a rod end sits in: inner / outer link mounts.";
  $("rBolt").title = `Inner link bolts M3×${l[0].stock} (no longer than ${f2(l[0].L)}: the hole is blind) / outer link bolts M3×${l[1].stock} (through the frame rail)`;
  tile("rSeat", D.good.length ? fT(CUR.plate ? CUR.plate.info.top : D.level) : "—", D.good.length ? "mm" : "", D.good.length && D.level < D.need - 1e-6 ? "bad" : ""); $("rSeat").title = "Belly face to the bottom of the transmission." + (CUR.plate ? ` Posts ${fT(D.level)} + plate ${fT(CUR.plate.info.T)}.` : "");
  tile("rTops", me.minGrip === null ? "—" : f2(me.minGrip), me.minGrip === null ? "" : "mm", me.minGrip !== null && me.minGrip < SHELL_GRIP - 1e-6 ? "bad" : ""); $("rTops").title = "Plastic between a screw head and the transmission, at the thinnest hole.";
}
function readouts(P, M, st, me) {
  const lw = Math.max(0.2, P.lineW), minWall = Math.max(1.6, 4 * lw);
  tile("rFoot", `${+(M.xmax - M.xmin).toFixed(1)}×${+M.W.toFixed(1)}`, "mm");
  tile("rHeight", fT(M.zmax), "mm");
  if (M.bolts.length || M.tHoles.length) tile("rWall", f2(Math.max(0, me.minBoltWall)), "mm", me.minBoltWall < minWall ? "bad" : me.minBoltWall < minWall + 0.4 ? "warn" : "");
  else tile("rWall", "—", "");
  if (M.fHoles.length) tile("rLand", f2(Math.max(0, me.minLand)), "mm", me.minLand < 2 * lw ? "bad" : me.minLand < 4 * lw ? "warn" : ""); else tile("rLand", "—", "");
  const la = M.EA.pockOn ? 2 * M.EA.pockY : null, lb = (!P.bSame && M.EB.pockOn) ? 2 * M.EB.pockY : null;
  tile("rLink", la !== null && lb !== null && Math.abs(la - lb) > 1e-9 ? `${fT(la)}/${fT(lb)}` : (la !== null ? fT(la) : lb !== null ? fT(lb) : "—"), la !== null || lb !== null ? "mm" : "");
  { // v0.35.0 (P5): the pocket's width at the rail / link bolt axis, the gap the rod end sits in
    const ws = ["a", "b"].filter(e => !(e === "b" && P.bSame)).map(e => pocketAtBolt(P, e, M)).filter(ab => ab && ab.w !== null), tl = $("rPock");
    const vs = ws.map(ab => ab.w), same = vs.length === 2 && Math.abs(vs[0] - vs[1]) < 1e-9;
    tile("rPock", !vs.length ? "—" : vs.length === 1 || same ? f2(vs[0]) : `A ${f2(vs[0])} · B ${f2(vs[1])}`, vs.length && (vs.length === 1 || same) ? "mm" : "", ws.length && ws.every(ab => pocketFit(ab.w).neither) ? "warn" : "");
    tl.title = "Pocket width at the rail / link bolt axis (the bolt inset from the end face): the gap the rod end sits in."; }
  { const sp = RAILSP, h = railHead(), tl = $("rRailCC");
    if (!h) { tile("rRailCC", "—", ""); tl.title = "Needs two holes on the rail face (End A and End B bolts, or rail-side table holes)."; }
    else {
      const both = sp && !sp.same && sp.L.head && sp.R.head;
      tile("rRailCC", both ? `L ${f2(sp.L.head.cc)} · R ${f2(sp.R.head.cc)}` : f2(h.cc), both ? "" : "mm", railThin(h) ? "warn" : "");
      tl.title = railPairTip(h) + (sp && sp.L.front ? ` · front hole ${sp.L.front.id} ${f2(sp.L.fromFront)} mm from the front end` : "");
    }
  }
  const bs = boltSuggest(P, "A") || boltSuggest(P, "B");
  tile("rBolt", bs ? bs.txt : "—", ""); $("rBolt").title = bs ? `calculated ${bs.L.toFixed(1)} mm = rail ${fT(P.railThk)} + outer block + pocket (at the bolt axis) + ${fT(P.engage)} engagement. With sliders, add the slider tab: see Assembly.` : "";
  const sd = M.seat.theta * 180 / Math.PI, bd = M.belly.theta * 180 / Math.PI;
  tile("rSeat", `${M.seat.active ? (sd > 0 ? "+" : "") + sd.toFixed(1) : "0"}/${M.belly.active ? (bd > 0 ? "+" : "") + bd.toFixed(1) : "0"}`, "°", Math.abs(sd) > 12 ? "warn" : "");
  const zr = x => polyZRange(M.Aouter, x);
  tile("rTops", `${zr(M.xe - 0.01)[1].toFixed(1)}/${zr(-M.xe + 0.01)[1].toFixed(1)}`, "", me.minThick < 3 * lw ? "bad" : ""); $("rTops").title = "Height of the top at the End A / End B end faces (mm)";
  tile("rLoose", String(Math.max(0, st.parts - 1)), "", st.parts > 1 ? "bad" : "");
  tile("rTris", st.tris.toLocaleString(), "");
  if (!M.shell) { $("rWall").title = $("rLink").title = $("rSeat").title = ""; }
  shellTiles(P, M, me);
}
let noteTarget = null;
function setNote(cls, msg, id) { const n = $("note"); n.textContent = msg; n.className = (cls || "") + (id ? " link" : ""); noteTarget = id || null; n.title = id ? "Click to jump to the control" : ""; }
function statusNote(P, M, st, me) {
  const list = me.issues.slice();
  if (removedSkidNote) list.push({ lvl: "warn", pr: 6, msg: "This design used a hole pattern that is no longer built in. The transmission holes are off, enter them as a Custom table.", id: "patId" });
  const pr = BODY_PRESETS[P.presetBody];
  if (pr) {
    const moved = ["aBoltX", "aBoltZ", "aPockY", "bBoltX", "bBoltZ", "bPockY"].filter(k => {
      if (k[0] === "b" && P.bSame) return false;
      if (!P[k[0] + (k.includes("Pock") ? "PockOn" : "BoltOn")]) return false;
      return pr.set[k] !== undefined && Math.abs(P[k] - pr.set[k]) > 1e-9;
    });
    if (moved.length) list.push({ lvl: "warn", pr: 6, msg: `Lower-link mount moved from the ${pr.name} preset, re-check link geometry (Copy link mounts).`, id: moved[0] });
  }
  if (P.patId === "custom" && parseCustom(P.patCustom).axisErrors.length) list.push({ lvl: "warn", pr: 6, msg: `Custom table: line ${parseCustom(P.patCustom).axisErrors.join(", ")}, slot axis must be X, Y or an angle like 30°.`, id: "patCustom" });
  if (P.patId === "custom") { const pc = parseCustom(P.patCustom); if (pc.errors.length) list.push({ lvl: "warn", pr: 6, msg: `Custom table: line ${pc.errors.join(", ")} not understood (x, y, Ø [, recess Ø, depth] [, travel, X|Y|angle°]).`, id: "patCustom" }); else if (!pc.pat) list.push({ lvl: "warn", pr: 6, msg: "Custom table is empty, no transmission holes.", id: "patCustom" }); }
  ["a", "b"].forEach(e => { if (e === "b" && P.bSame) return; if (P[e + "Style"] === "nose" && P[e + "NoseX"] > P[e + "NoseR"]) list.push({ lvl: "warn", pr: 6, msg: `End ${e.toUpperCase()} nose protrusion exceeds its radius, clamped to the radius.`, id: e + "NoseX" }); });
  if (M.railErrors && M.railErrors.length) list.push({ lvl: "warn", pr: 6, msg: `Rail-hole table: line ${M.railErrors.join(", ")} not understood (x, z, Ø [, depth|thru] [, side] [, nut] [, count, pitch]; nut needs thru).`, id: "rhTable" });
  if (P.rhOn && !M.railHoles.length && !(M.railErrors || []).length) list.push({ lvl: "warn", pr: 6, msg: "Rail-side holes are on but the table is empty.", id: "rhTable" });
  if (P.matchOn && M.matchErrors && M.matchErrors.length) list.push({ lvl: "warn", pr: 6, msg: `Rail-point table: line ${M.matchErrors.join(", ")} not understood (x, z_bottom [, z_top]; x must increase).`, id: "matchTable" });
  if (P.matchOn && !M.match) list.push({ lvl: "warn", pr: 6, msg: "Rail-point matching needs at least 2 points.", id: "matchTable" });
  if (P.towOn && !M.tower) list.push({ lvl: "bad", pr: 4, msg: "Tower span lies outside the top face, no tower was built.", id: "towX0" });
  if (M.tower && P.towFillet <= 0) list.push({ lvl: "warn", pr: 7, msg: "Tower has no root fillet, add 3 mm or more; a sharp root is the obvious crack point.", id: "towFillet" });
  if (CUR && CUR.ad && CUR.ad.ok) CUR.ad.info.issues.forEach(x => list.push(x)); // v0.3.9 adaptor plate warnings
  if (CUR && CUR.plate) CUR.plate.info.issues.forEach(x => list.push(x)); // v0.69.0
  list.sort((a, b) => (a.lvl === "bad" ? 0 : 1) - (b.lvl === "bad" ? 0 : 1) || (a.pr || 5) - (b.pr || 5));
  if (list.length) { setNote(list[0].lvl, list[0].msg + (list.length > 1 ? `  (+${list.length - 1} more)` : ""), list[0].id); return; }
  const pat = activePattern(P), bs = boltSuggest(P, "A") || boltSuggest(P, "B");
  const extra = (M.seat.active ? ` · seat ${(M.seat.theta * 180 / Math.PI).toFixed(1)}°` : "") + (M.belly.active ? ` · belly ${(M.belly.theta * 180 / Math.PI).toFixed(1)}°` : "") + (M.railHoles.length ? ` · ${M.railHoles.length} rail holes` : "");
  setNote("", `${M.shell ? "Shell skid" + (M.fHoles.length ? `, transmission at ${fT(CUR.plate ? CUR.plate.info.top : M.shell.level)}` : "") : pr ? pr.name : "Custom"}${extra} · ${pat ? pat.name.replace(/ \(.*\)/, "") + (M.fHoles.length ? ` @ (${fT(P.patX)}, ${fT(P.patY)})` + (P.patSlot > 0 ? ` slots ${fT(P.patSlot)}` : "") : " on tower") : "no transmission holes"}${bs ? " · " + bs.txt + " link bolts" : ""}`, null); // v0.7.0: no mass (UI pass §3)
}
function holeTable(P) {
  const box = $("holeTbl"); if (!CUR) { box.innerHTML = ""; return; }
  const M = CUR.M, pat = activePattern(P);
  if (!pat) { box.innerHTML = ""; return; }
  if (P.patId === "custom" && M.fHoles.length) { customTable(P, M, pat, box); return; }
  let h = "";
  const sl = M.fHoles.some(q => q.hl > 0);
  if (M.fHoles.length) h += `<table><tr><th>Hole</th><th>X</th><th>Y</th><th>Ø</th>${sl ? "<th>Slot</th>" : ""}<th>Recess</th></tr>${M.fHoles.map((q, i) => `<tr><td>T${i + 1}</td><td>${f2(q.x)}</td><td>${f2(q.y)}</td><td>${f2(2 * q.r)}</td>${sl ? `<td>${f2(2 * q.hl)}${q.uy ? (q.ux ? " ∠" + (Math.atan2(q.uy, q.ux) * 180 / Math.PI).toFixed(0) + "°" : " Y") : " X"}</td>` : ""}<td>${q.csk ? (q.csk.type === "cb" ? "cb " : "") + f2(2 * q.csk.R) + "×" + f2(q.csk.depth) : "—"}</td></tr>`).join("")}</table>`;
  if (M.tHoles.length) h += `<table style="margin-top:6px"><tr><th>Tower</th><th>X</th><th>Z</th><th>Ø</th><th></th></tr>${M.tHoles.map((q, i) => `<tr><td>W${i + 1}</td><td>${f2(q.x)}</td><td>${f2(q.z)}</td><td>${f2(2 * q.r)}</td><td></td></tr>`).join("")}</table>`;
  const d = []; for (let a = 0; a < pat.holes.length; a++) for (let b = a + 1; b < pat.holes.length; b++) d.push(Math.hypot(pat.holes[a].dx - pat.holes[b].dx, pat.holes[a].dy - pat.holes[b].dy));
  const u = [...new Set(d.map(v => v.toFixed(2)))].sort((p, q) => p - q);
  h += `<div class="lock">${pat.lock ? "Locked: " + pat.lock : "Locked spacing: " + u.slice(0, 6).join(" · ") + (u.length > 6 ? " …" : "")}${P.patId !== "custom" ? '<button type="button" data-act="unlock" title="Copy this pattern into a custom table you can edit hole by hole">Unlock (edit holes)</button>' : ""}</div>`;
  box.innerHTML = h;
}
/* v0.4 (E7): Custom = unlocked. X/Y are plate positions; Ø, slot and direction are the table values. Editing rewrites that line. */
function customTable(P, M, pat, box) {
  const af = document.activeElement, keep = af && box.contains(af) && af.dataset ? [af.dataset.i, af.dataset.k] : null;
  const dirOpts = q => { const v = q.sl === undefined ? "" : q.sa === 0 ? "X" : q.sa === 90 ? "Y" : "A";
    return `<select class="cell" data-i="${q.i}" data-k="sa" aria-label="T${q.i + 1} slot direction"><option value=""${v === "" ? " selected" : ""}>—</option><option value="X"${v === "X" ? " selected" : ""}>X</option><option value="Y"${v === "Y" ? " selected" : ""}>Y</option>${v === "A" ? `<option value="A" selected>${fT(q.sa)}°</option>` : ""}</select>`; };
  const num = (q, k, v, lbl) => `<input class="cell${k === "d" || k === "sl" ? " n" : ""}" type="number" step="0.05" data-i="${q.i}" data-k="${k}" value="${v === "" ? "" : String(+(+v).toFixed(4))}" placeholder="${k === "sl" ? "—" : ""}" aria-label="T${q.i + 1} ${lbl}">`;
  const FH = floorHoles(Object.assign({}, P, { towOn: false })); // pattern-frame positions (what the table edits)
  const rows = FH.map((f, i) => { const q = Object.assign({ i }, pat.holes[i]);
    return `<tr${PLAN.sel === i ? ' class="sel"' : ""}><td>T${i + 1}</td><td class="c">${num(q, "x", f.x, "X")}</td><td class="c">${num(q, "y", f.y, "Y")}</td><td class="c">${num(q, "d", q.d, "diameter")}</td><td class="c">${num(q, "sl", q.sl === undefined ? "" : q.sl, "own slot travel")}</td><td class="c">${dirOpts(q)}</td></tr>`; }).join("");
  box.innerHTML = `<table><tr><th>Hole</th><th>X</th><th>Y</th><th>Ø</th><th>Slot</th><th>Dir</th></tr>${rows}</table>` +
    `<div class="lock">Unlocked, edit any hole in this table or the text box, or click it on the plan and drag it or use the arrow keys (Esc lets go). Pattern X / Y / Rotate still move all of them together. A blank Slot uses Slot travel.</div>`;
  if (keep) { const el = box.querySelector(`[data-i="${keep[0]}"][data-k="${keep[1]}"]`); if (el) el.focus(); }
}
function applyHoleEdit(i, w) {
  const P = readP(), r = editCustomHole(P, i, w); if (!r) return;
  $("patCustom").value = r.text; setValues({ patX: +r.patX.toFixed(6), patY: +r.patY.toFixed(6) });
}
function initHoleTable() {
  const box = $("holeTbl");
  box.addEventListener("click", e => {
    const b = e.target.closest("button[data-act=unlock]"); if (!b) return;
    $("patId").value = "custom"; $("patId").dispatchEvent(new Event("change"));
  });
  box.addEventListener("change", e => {
    const el = e.target; if (!el.dataset || el.dataset.i === undefined) return;
    const i = +el.dataset.i, k = el.dataset.k, P = readP(), pc = parseCustom(P.patCustom), h = pc.pat && pc.pat.holes[i]; if (!h) return;
    const v = parseFloat(el.value);
    if (k === "x" || k === "y") { if (!isFinite(v)) return; const w = {}; w[k] = v; applyHoleEdit(i, w); }
    else if (k === "d") { if (!(v > 0)) return; applyHoleEdit(i, { d: v }); }
    else if (k === "sl") applyHoleEdit(i, isFinite(v) && v >= 0 ? { sl: v, sa: h.sa === undefined ? globalSlotPatAng(P) : h.sa } : { sl: null });
    else if (k === "sa") { if (el.value === "") applyHoleEdit(i, { sl: null }); else if (el.value !== "A") applyHoleEdit(i, { sl: h.sl !== undefined ? h.sl : P.patSlot, sa: el.value === "X" ? 0 : 90 }); }
    PLAN.sel = i; scheduleUpdate(false);
  });
}
/* ============================================================================
   v0.3.3 RAIL-BOLT C-C + MEASUREMENTS (Skid_Measurements_Spec.md)
   The headline pair is the two holes on the rail face furthest apart; drill Ø is the
   screw's clearance hole in the rail (same rule and numbers as the Assembly tab).
   ========================================================================== */
let RAILSP = null, CC_MSG = null;
function railSpacingOf(P, M) {
  const sp = (typeof Shell !== "undefined" && Shell.railSpacing) ? Shell.railSpacing(P, M) : null;
  if (sp) return sp;
  // fallback (no link module): the A–B bolts with the skid hole Ø
  const f = P.frontEnd === "B" ? -1 : 1, bs = M.bolts.slice().sort((a, b) => f * (b.x - a.x));
  const hole = b => ({ id: b.end, x: b.x, z: b.z }), d = 2 * (bs[0] ? bs[0].r : P.boltD / 2);
  const mk = () => {
    if (bs.length < 2) return { head: null, adjacent: [], n: bs.length, front: bs[0] ? hole(bs[0]) : null, fromFront: null };
    const a = hole(bs[0]), b = hole(bs[1]), dx = Math.abs(a.x - b.x), dz = b.z - a.z, cc = Math.hypot(dx, dz);
    const head = { a: a.id, b: b.id, ha: a, hb: b, dx, dz, cc, web: cc - d, drillA: d, drillB: d };
    return { head, adjacent: [head], n: 2, front: a, fromFront: f > 0 ? M.xmax - a.x : a.x - M.xmin };
  };
  const L = mk(); return { f, L, R: mk(), same: true };
}
/* the pair shown in the readout: the left rail's (the side view's), else the right's */
function railHead() { return RAILSP ? (RAILSP.L.head || RAILSP.R.head) : null; }
const railThin = p => !!p && p.web < Math.max(2, 0.5 * Math.max(p.drillA, p.drillB));
const sgn2 = v => (v >= 0 ? "+" : "−") + f2(Math.abs(v));
function railPairTip(p) {
  return `${p.a}–${p.b}: ${f2(p.cc)} centre to centre · ${f2(p.dx)} along the rail · ${sgn2(p.dz)} up (front → rear) · ${f2(Math.max(0, p.web))} mm of rail left between the Ø${fT(Math.max(p.drillA, p.drillB))} drill holes`;
}
function boltInfo(P) {
  const el = $("boltInfo"), h = railHead();
  el.innerHTML = h ? `Rail bolts <b>${f2(h.cc)} mm</b> centre to centre (${h.a}–${h.b}) · ${f2(h.dx)} along the rail · Δz ${sgn2(h.dz)} · ${f2(Math.max(0, h.web))} mm of rail left between the Ø${fT(Math.max(h.drillA, h.drillB))} drill holes${railThin(h) ? ", <b>thin: the rail may crack when drilled</b>" : ""}`
    : "Rail bolts: needs two holes on the rail face.";
  const tgt = $("ccTarget"), ok = ccPairOK();
  if (document.activeElement !== tgt && h) tgt.value = f2(h.cc);
  tgt.disabled = !ok.ok; $("ccApply").disabled = !ok.ok; $("ccAnchor").disabled = !ok.ok;
  const row = tgt.closest(".row"); if (row) row.classList.toggle("idle", !ok.ok);
  $("ccMsg").textContent = CC_MSG || (ok.ok ? "" : ok.why);
}
/* Set C-C works on the End A / End B bolts only, and only when they are the headline pair */
function ccPairOK() {
  const sp = RAILSP; if (!sp) return { ok: false, why: "" };
  const hs = ["L", "R"].map(k => sp[k].head).filter(Boolean);
  if (!hs.length) return { ok: false, why: "Set C-C needs both End A and End B bolts on." };
  if (hs.some(p => !((p.a === "A" && p.b === "B") || (p.a === "B" && p.b === "A")))) {
    const o = hs.find(p => p.a[0] === "R" || p.b[0] === "R");
    return { ok: false, why: `Set C-C moves the End A / B bolts, but the furthest-apart holes are ${o ? o.a + "–" + o.b : "not A–B"} (a rail-side table hole). Edit that hole in the Rail-side holes table.` };
  }
  return { ok: true, h: hs[0] };
}
function applyCC() {
  CC_MSG = null;
  const ok = ccPairOK(); if (!ok.ok) { CC_MSG = ok.why; boltInfo(readP()); return; }
  const P = readP(), h = ok.h, T = parseFloat($("ccTarget").value), anchor = $("ccAnchor").value;
  const say = m => { CC_MSG = m; boltInfo(P); };
  if (!(T > 0)) return say("Type a C-C distance first.");
  if (T <= Math.abs(h.dz) + 1e-6) return say(`Can't reach ${f2(T)}: the bolts are ${f2(Math.abs(h.dz))} apart in height alone.`);
  const dxT = Math.sqrt(T * T - h.dz * h.dz), delta = h.dx - dxT;    // + = bolts move closer together = insets grow
  const lo = +$("aBoltX").min, hi = +$("aBoltX").max, cc = d => Math.hypot(h.dx - d, h.dz);
  const clampD = (d, ins) => { let a = -Infinity, b = Infinity; ins.forEach(([v, k]) => { a = Math.max(a, (lo - v) * k); b = Math.min(b, (hi - v) * k); }); return Math.max(a, Math.min(b, d)); };
  const r4 = v => +v.toFixed(4);
  if (anchor === "front") {
    if (P.bSame) return say("Keeping the front bolt fixed needs End B's own bolt: turn off \u201cSame as End A\u201d (End B profile) first, or keep the midpoint fixed.");
    const rk = P.frontEnd === "B" ? "aBoltX" : "bBoltX", d = clampD(delta, [[P[rk], 1]]);
    if (Math.abs(d - delta) > 1e-9) return say(`Can't reach ${f2(T)} with the front bolt fixed: the rear inset would leave ${fT(lo)}–${fT(hi)}. Closest: ${f2(cc(d))}.`);
    setValues({ [rk]: r4(P[rk] + delta) });
  } else {
    const ins = P.bSame ? [[P.aBoltX, 2]] : [[P.aBoltX, 2], [P.bBoltX, 2]], d = clampD(delta, ins);
    if (Math.abs(d - delta) > 1e-9) return say(`Can't reach ${f2(T)}: a bolt inset would leave ${fT(lo)}–${fT(hi)}. Closest: ${f2(cc(d))}.`);
    const set = { aBoltX: r4(P.aBoltX + delta / 2) }; if (!P.bSame) set.bBoltX = r4(P.bBoltX + delta / 2);
    setValues(set);
  }
  CC_MSG = `Set to ${f2(T)} (${anchor === "front" ? "front bolt fixed" : "midpoint fixed"}).`;
  $("ccTarget").blur(); scheduleUpdate(false);
}
/* phase 2: the read-only measurements table (rows: [section] or [label, value, unit, cls]) */
let MEAS_ROWS = [];
function measRows(P, M) {
  const R = [], sp = RAILSP, zr = x => polyZRange(M.Aouter, x), num = v => f2(v);
  const endDist = x => Math.min(M.xmax - x, x - M.xmin);
  R.push(["Rail bolts (headline: furthest apart)"]);
  const sides = sp ? (sp.same ? [["L", "Both rails"]] : [["L", "Left rail"], ["R", "Right rail"]]) : [];
  sides.forEach(([k, lbl]) => {
    const s = sp[k], h = s.head, pre = sides.length > 1 ? lbl + ": " : "";
    if (!h) { R.push([pre + "C-C", "—", "", ""]); return; }
    R.push([pre + `C-C ${h.a}–${h.b}`, num(h.cc), "mm", railThin(h) ? "warn" : "", true]);
    R.push([pre + "Δx along the rail", num(h.dx), "mm"]);
    R.push([pre + "Δz front → rear", sgn2(h.dz), "mm"]);
    if (Math.abs(h.dz) > 0.005) R.push([pre + "Line angle", (Math.atan2(h.dz, h.dx) * 180 / Math.PI).toFixed(1), "°"]);
    R.push([pre + `Rail left between holes (Ø${fT(Math.max(h.drillA, h.drillB))} drill)`, num(Math.max(0, h.web)), "mm", railThin(h) ? "warn" : ""]);
    if (s.front) R.push([pre + `Front hole ${s.front.id} from the front end`, num(s.fromFront), "mm"]);
    if (s.adjacent.length > 1) s.adjacent.forEach(p => R.push([pre + `  ${p.a}–${p.b} (neighbours)`, num(p.cc), "mm", railThin(p) ? "warn" : ""]));
  });
  R.push(["Rail-face holes"]);
  M.bolts.forEach(b => { const t = zr(b.x)[1]; R.push([`End ${b.end} bolt: from its end face`, num(endDist(b.x)), "mm"]); R.push([`End ${b.end} bolt: above belly / below top`, `${num(b.z)} / ${num(t - b.z)}`, "mm"]); });
  (M.railHoles || []).forEach((h, i) => R.push([`R${i + 1}: from nearest end / above belly`, `${num(endDist(h.x))} / ${num(h.z)}`, "mm"]));
  if (!M.bolts.length && !(M.railHoles || []).length) R.push(["(no rail-face holes)", "—", ""]);
  const pat = activePattern(P);
  if (pat && M.fHoles.length) {
    R.push(["Transmission pattern"]);
    if (M.bolts.length === 2) R.push(["Origin from the rail-bolt midpoint (X)", sgn2(P.patX - (M.bolts[0].x + M.bolts[1].x) / 2), "mm"]);
    R.push(["Origin X / Y on the plate", `${num(P.patX)} / ${num(P.patY)}`, "mm"]);
    if (P.patSlot > 0) { const k = slotAxisKind(P), a = k.deg * Math.PI / 180, hl = P.patSlot / 2;
      R.push([`Slot travel, along ${k.kind === "x" ? "X" : k.kind === "y" ? "Y" : fT(k.deg) + "°"}`, `±${num(hl)}`, "mm"]);
      if (k.kind !== "y") R.push(["Origin X range over the slot", `${num(P.patX - hl * Math.abs(Math.cos(a)))} … ${num(P.patX + hl * Math.abs(Math.cos(a)))}`, "mm"]);
      if (k.kind !== "x") R.push(["Origin Y range over the slot", `${num(P.patY - hl * Math.abs(Math.sin(a)))} … ${num(P.patY + hl * Math.abs(Math.sin(a)))}`, "mm"]); }
    if (M.shell) {
      if (CUR.plate) R.push(["Transmission height (belly to plate top)", num(CUR.plate.info.top), "mm", "", true], ["Transmission plate thickness", num(CUR.plate.info.T), "mm"]);
      R.push(["Post height (belly to post tops)", num(M.shell.level), "mm", M.shell.level < M.shell.need - 1e-6 ? "warn" : "", true], ["Lowest height that works here", num(M.shell.low), "mm"]);
      M.shell.rows.forEach(r => R.push(r.off ? [`T${r.i + 1}`, "off the skid", "", "warn"] : [`T${r.i + 1}: grip / head recess ends above the belly`, `${num(r.grip)} / ${num(r.sink)}`, "mm"]));
    } else { const r = zr(P.patX); R.push(["Plate thickness at the origin", num(r[1] - r[0]), "mm"]); }
  }
  adMeasRows(R);
  R.push(["Link mounts"]);
  if (M.shell) shellLinks(P).forEach(l => { const t = l.id === "inner" ? "Inner" : "Outer";
    R.push([`${t} pair: bolts end to end`, num(2 * l.x), "mm"], [`${t} pair: rod ends across (centres)`, num(2 * l.y), "mm"], [`${t} pair: gap for the rod end`, num(l.gap), "mm"], [`${t} pair: bolt above the belly`, num(l.z), "mm"], [`${t} pair: bolt`, `M3×${l.stock}`, ""]); });
  else [["A", M.EA], ["B", M.EB]].forEach(([e, E]) => {
    if (e === "B" && P.bSame) return; const tag = P.bSame ? "Ends A & B" : "End " + e;
    if (!E.pockOn) { R.push([`${tag}: pockets`, "off", ""]); return; }
    R.push([`${tag}: pocket spacing (centres)`, num(2 * E.pockY), "mm"]);
    R.push([`${tag}: pocket width × depth`, `${num(E.pockW)} × ${num(E.pockD)}`, "mm"]);
    { const ab = pocketAtBolt(P, e === "B" ? "b" : "a", M); if (ab && ab.w !== null) R.push([`${tag}: pocket width at the bolt axis`, num(ab.w), "mm"]); } // v0.35.0 (P5)
  });
  R.push(["Envelope"]);
  R.push(["Length × width × height", `${num(M.xmax - M.xmin)} × ${num(M.W)} × ${num(M.zmax)}`, "mm"]);
  if (M.shell) R.push(["Width over the locating pins", num(M.W + 2 * SHELL.pinOut), "mm"], ["Belly thickness", num(M.shell.thick), "mm"]);
  else R.push(["Top at End A / End B", `${num(zr(M.xe - 0.01)[1])} / ${num(zr(-M.xe + 0.01)[1])}`, "mm"]);
  return R;
}
function measTable(P) {
  if (!CUR) return;
  MEAS_ROWS = measRows(P, CUR.M);
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); // v0.28.0 (R5): it escaped only & and <
  $("measTbl").innerHTML = "<table>" + MEAS_ROWS.map((r, i) => r.length === 1 ? `<tr><th colspan="2">${esc(r[0])}</th></tr>`
    : `<tr class="${r[4] ? "head" : ""}"><td>${esc(r[0])}</td><td class="v${r[3] ? " " + r[3] : ""}" data-i="${i}" title="Click to copy">${esc(r[1])}${r[2] ? " " + esc(r[2]) : ""}</td></tr>`).join("") + "</table>";
}
function measCsv() {
  let sec = ""; const q = t => /[",\n]/.test(t) ? '"' + String(t).replace(/"/g, '""') + '"' : String(t);
  return ["section,measurement,value,unit"].concat(MEAS_ROWS.filter(r => { if (r.length === 1) { sec = r[0]; return false; } r._s = sec; return true; })
    .map(r => [r._s, r[0].trim(), r[1], r[2]].map(q).join(","))).join("\r\n");
}
/* which way the global slot runs on the plate: { kind: "x" | "y" | "ang", deg } (deg from plate X, -90..90) */
let SLOT_ANG_OPEN = false;
function slotAxisKind(P) {
  const pat = activePattern(P); if (!pat) return { kind: "x", deg: 0 };
  const ax = slotAxis(pat, P);
  let deg = Math.atan2(ax[1], ax[0]) * 180 / Math.PI; if (deg > 90) deg -= 180; if (deg <= -90) deg += 180; deg = +deg.toFixed(4);
  return { kind: Math.abs(ax[1]) < 1e-9 ? "x" : Math.abs(ax[0]) < 1e-9 ? "y" : "ang", deg };
}
/* the global slot axis expressed in the pattern's own frame (for a custom hole's own slot) */
function globalSlotPatAng(P) {
  const k = slotAxisKind(P); let a = k.deg - (P.patRot || 0);
  if (!!P.patMirL !== !!P.patMirF) a = -a;
  a = ((a % 180) + 180) % 180; if (a > 90) a -= 180;
  return Math.abs(a) < 1e-9 ? 0 : Math.abs(Math.abs(a) - 90) < 1e-9 ? 90 : +a.toFixed(4);
}
function slotAxisUI(P) {
  const k = slotAxisKind(P), mode = P.patSlotAx || "auto";
  const off = !!REL.patSlot; // no pattern / tower-only / every hole has its own slot
  if (mode !== "plate") SLOT_ANG_OPEN = false; else if (k.kind === "ang") SLOT_ANG_OPEN = true;
  const sel = SLOT_ANG_OPEN ? "ang" : k.kind;
  $("slotAxBtns").querySelectorAll("button").forEach(b => {
    const on = b.dataset.ax === sel; b.disabled = off;
    b.classList.toggle("active", on); b.setAttribute("aria-pressed", on ? "true" : "false");
  });
  const showAng = mode === "angle" || (mode === "plate" && (k.kind === "ang" || SLOT_ANG_OPEN));
  $("slotAngRow").classList.toggle("adv", !showAng);
  $("slotAngLbl").textContent = mode === "plate" ? "Slot angle on the plate (0 = X, 90 = Y)" : mode === "angle" ? "Slot angle in pattern frame (0 = X, 90 = Y)" : "Slot angle (0 = X, 90 = Y)";
}
function updVals(P) { Object.entries(RANGE_FMT).forEach(([id, f]) => { const v = $(id + "V"); if (v) v.textContent = f(P[id]); }); }
function showRows(P) { $("customRow").style.display = P.patId === "custom" ? "" : "none"; }
function railTable(P) {
  const box = $("rhTbl"); if (!CUR || !P.rhOn || !CUR.M.railHoles.length) { box.innerHTML = ""; return; }
  const M = CUR.M, lw = Math.max(0.2, P.lineW), minWall = Math.max(1.6, 4 * lw);
  const shapes = M.bolts.map(b => ({ x: b.x, z: b.z, r: b.r })).concat(M.railHoles.map(h => ({ x: h.x, z: h.z, r: h.r, src: h })), M.railHoles.filter(h => h.nut).map(h => ({ x: h.x, z: h.z, r: P.rhNutAF / 2, hex: nutHex(h, P), src: h })));
  const wall = h => Math.min(...shapes.filter(q => q.src === h).map(q => yHoleWall(q, M.Aouter, shapes.filter(o => o.src !== h))));
  box.innerHTML = `<table><tr><th>Hole</th><th>X</th><th>Z</th><th>Ø</th><th>Depth</th><th>Side</th><th>Wall</th></tr>${M.railHoles.map((h, i) => { const w = wall(h); return `<tr><td>R${i + 1}</td><td>${f2(h.x)}</td><td>${f2(h.z)}</td><td>${f2(2 * h.r)}</td><td>${h.thru ? "THRU" : f2(h.depth)}</td><td>${h.thru ? (h.nut ? "nut " + (h.nut > 0 ? "+Y" : "−Y") : "both") : h.side}</td><td class="${w < minWall ? "bad" : w < minWall + 0.4 ? "warn" : ""}">${f2(Math.max(0, w))}</td></tr>`; }).join("")}</table><div class="lock">Plate frame: X from top-face centre, Z from belly datum.</div>`;
}
const FIT_MSG = { a: null, b: null }; // v0.35.0: a Fit button that could not reach its width says why, until that end's pocket changes
const fitKey = (P, k) => JSON.stringify(END_KEYS.filter(q => /^Pock|^Lead|^Bolt/.test(q)).map(q => P[k + q]));
/* v0.35.0 (P4): the width at the bolt and which common rod end fits there */
function pocketFitText(ab) {
  if (!ab) return "";
  if (ab.w === null) return "No bolt at this end: the width at the bolt has no meaning here.";
  const f = pocketFit(ab.w), head = `At the bolt: ${f2(ab.w)} mm wide` + (ab.why ? ` (the ${{ walls: "angled walls", chamfer: "lead-in chamfers", bend: "flare bend radius" }[ab.why]} open${ab.why === "bend" ? "s" : ""} it ${f2(ab.extra)} past the ${fT(ab.base)} setting)` : "");
  if (f.neither) return `${head} · narrower than both common rod ends (7.0, 7.5)`;
  const fits = f.balls.filter(b => b.ok), tight = fits.find(b => b.play < 0.05);
  return [head].concat(f.balls.slice().reverse().map(b => !b.ok ? `${b.w.toFixed(1)}: too wide` : b === tight ? `${b.w.toFixed(1)} rod end fits, no play` : `${b.w.toFixed(1)}: ${f2(b.play)} side play`)).join(" · ");
}
function pocketInfo(P) {
  // v0.33.0 (C1): what rod end each pocket takes; B's line and buttons rest while End B mirrors A (v0.35.0: measured at the bolt)
  ["a", "b"].forEach(e => {
    const el = $(e + "PockFit"), on = !(e === "b" && P.bSame) && P[e + "PockOn"];
    $(e + "PockFitQ").querySelectorAll("button").forEach(b => { b.disabled = !on; });
    if (!el) return;
    if (!on) { el.textContent = ""; el.classList.remove("warnTxt"); return; }
    const ab = pocketAtBolt(P, e, CUR && CUR.M), f = ab && ab.w !== null ? pocketFit(ab.w) : null;
    if (FIT_MSG[e] && FIT_MSG[e].key !== fitKey(P, e)) FIT_MSG[e] = null;
    el.textContent = pocketFitText(ab) + (FIT_MSG[e] ? ` · ${FIT_MSG[e].msg}` : "");
    el.classList.toggle("warnTxt", !!(f && f.neither) || !!FIT_MSG[e]);
  });
  ["a", "b"].forEach(e => {
    const el = $(e + "PockInfo"); if (!el) return;
    if ((e === "b" && P.bSame) || !P[e + "PockOn"]) { el.textContent = ""; return; }
    const i = pocketFlareInfo(P, e);
    if (!i.f.on) { el.textContent = ""; return; }
    el.textContent = `mouth ${f2(i.mouth)} · centre web ${f2(i.web)} (${f2(i.boltWeb)} at the bolt)` + // v0.35.0: the width at the bolt is on the line under Pocket width
      (i.E.boltOn && i.widthAtBolt > i.E.pockW + 2 ? ", the rod end is no longer held side to side: use washers / a spacer, or start the flare at the bolt axis." : "");
  });
}
/* v0.21.0: a pattern's own side offset (start.dy, plan +Y) for its start position; Mirror L/R puts it on the other side, so the
   pair that belongs near the middle stays there. 0 for patterns without one (Y on the centreline, as before). */
function patStartY(mirL, id) { const pat = PATTERNS[id], dy = pat && pat.start && pat.start.dy ? pat.start.dy : 0; return dy ? (mirL ? -dy : dy) : 0; }
/* v0.68.0: what the shell's posts came out as */
let PLATE_CACHE = { key: null, r: null };
function plateBuild(P, M) {
  const key = JSON.stringify([P.shPlateT, M.shell.level, M.shell.top, M.shell.good.map(r => [r.h.x, r.h.y, r.h.hl, r.h.ux, r.h.uy, r.h.r])]);
  if (PLATE_CACHE.key !== key) { let r = null; try { r = shellPlate(P, M); } catch (e) { console.error(e); } PLATE_CACHE = { key, r }; }
  return PLATE_CACHE.r;
}
function plateInfo(P) {
  const pl = CUR && CUR.plate, el = $("shPlateInfo"), i = pl && pl.info; $("shPlateX").disabled = !pl;
  el.textContent = i ? `The transmission sits ${fT(i.top)} above the belly: posts ${fT(i.z0)} + plate ${fT(i.T)}. A separate ${f2(i.size[0])} × ${f2(i.size[1])} part, printed flat.`
    : CUR && CUR.ad && CUR.ad.ok && P.shPlate ? "Left out while the adaptor plate is on: that one sits on the posts." : "";
}
function shellInfo(P) {
  plateInfo(P);
  const D = CUR && CUR.M.shell, el = $("shInfo"); $("shLow").disabled = !(D && D.good.length); if (!D) { el.textContent = ""; return; }
  if (!D.good.length) { el.textContent = P.patId === "none" ? "No transmission holes, so no posts." : "No hole lands on the shell."; return; }
  const g = D.good.map(r => r.grip), a = Math.min(...g), b = Math.max(...g);
  el.textContent = `Lowest that works here: ${fT(D.low)} (set by hole T${D.needAt.i + 1}). Plastic under the transmission at each screw: ${b - a < 0.005 ? f2(a) : `${f2(a)} to ${f2(b)}`} mm.`;
}
function slotInfo(P) {
  const el = $("slotInfo"); if (!el) return;
  const M = CUR && CUR.M, pat = activePattern(P), parts = [];
  if (!M || !pat || (!M.fHoles.length && !M.tHoles.length)) { el.textContent = ""; return; }
  if (!M.fHoles.length) { el.textContent = transScrewText(transScrewInfo(P)); return; }
  if (P.patSlot > 0 || pat.slotAx !== undefined) {
    const rec = M.fHoles[0].csk ? 2 * M.fHoles[0].csk.R : 2 * M.fHoles[0].r;
    const m = CUR.me.slotMax ? CUR.me.slotMax() : null;
    const k = slotAxisKind(P);
    parts.push(`grows along ${k.kind === "x" ? "X (fore-aft)" : k.kind === "y" ? "Y (across)" : fT(k.deg) + "° from X"} · slot ${f2(P.patSlot + 2 * M.fHoles[0].r)} long, recess ${f2(P.patSlot + rec)}` + (m ? ` · max travel here ${m.max === null ? "none" : fT(m.max) + " mm"} (${m.limit})` + (m.again ? `, and ${fT(m.again[0])} to ${fT(m.again[1])} mm with the counterbores joined` : "") : ""));
  }
  if (PATTERNS[P.patId] && PATTERNS[P.patId].start && PATTERNS[P.patId].lock) {
    const st = PATTERNS[P.patId].start; if (st && st.dx && !shellOn(P)) parts.push(`start: ${fT(Math.abs(st.dx))} toward the ${st.dx < 0 ? "rear" : "front"} of the bolt midpoint` + (st.dy ? `, Y ${fT(patStartY(P.patMirL, P.patId))}` : ""));
    const H = floorHoles(Object.assign({}, P, { towOn: false })), fs = P.frontEnd === "B" ? -1 : 1;
    if (H.length === 4) {
      const cP = [(H[0].x + H[1].x) / 2, (H[0].y + H[1].y) / 2], cN = [(H[2].x + H[3].x) / 2, (H[2].y + H[3].y) / 2], d = (cN[0] - cP[0]) * fs;
      if (Math.abs(d) < 0.01) parts.push("pairs level fore-aft (pattern turned)");
      else {
        const fw = d > 0 ? cN : cP, bk = d > 0 ? cP : cN;
        let t = `stagger ${fT(Math.abs(d))} mm · forward pair at Y ${fT(fw[1])}`;
        if (Math.abs(Math.abs(fw[1]) - Math.abs(bk[1])) > 0.01) t += Math.abs(fw[1]) < Math.abs(bk[1]) ? " (toward the middle ✓)" : " (away from the middle: use Mirror L/R)";
        parts.push(t);
      }
    }
  }
  // v0.33.0 (C5): the screw length into the transmission (replaces v0.30.0's fixed M3×10 line)
  { const s = transScrewText(transScrewInfo(P)); if (s) parts.push(s); }
  el.textContent = parts.join(" · ");
}
/* v0.33.0 (Skid_Pocket_Width_and_Screw_Hint_Spec.md C5): skid → transmission M3 screws when the skid bolts straight to the
   transmission. null with the adaptor plate on (its own block lists both screw sets). Floor holes, or the tower's holes. */
function transScrewInfo(P) {
  const M = CUR && CUR.M; if (!M || (CUR.ad && !CUR.plate)) return null;
  const E = readAd().adEngage, out = [];
  if (M.fHoles.length) {
    const lift = CUR.plate ? CUR.plate.info.T : 0, thk = skidThkAt(M).map(t => t + lift), st = M.fHoles.map(headSeatAt), s = transScrewSuggest(thk.map((t, i) => t - st[i].sink), E, st.some(q => q.head === "flat") ? "flat" : "cap");
    if (s) out.push(Object.assign(s, { n: M.fHoles.length, where: "floor", tap: M.fHoles.some(h => 2 * h.r < 3.0 - 1e-9) }));
  }
  if (M.tHoles.length) { const s = transScrewSuggest(M.tHoles.map(() => +P.towT), E, "cap"); if (s) out.push(Object.assign(s, { n: M.tHoles.length, where: "tower", tap: M.tHoles.some(h => 2 * h.r < 3.0 - 1e-9) })); }
  return out.length ? { E, rows: out } : null;
}
const TS_HEAD = { flat: "flat head", cap: "button / socket head" };
function transScrewText(I) {
  if (!I) return "";
  return I.rows.map(s => {
    const who = s.where === "tower" ? " through the tower" : "";
    if (s.stock === null) return `no stock M3 is short enough${who} for ${f2(I.E)} mm of thread: lower Thread into the transmission`;
    if (s.thread <= 0) return `${s.n}× M3${who}: the grip differs by ${f2(s.spread)} mm between holes, more than one length can serve: M3×${s.stock} at the thinnest, M3×${s.thick} at the thickest (${TS_HEAD[s.head]})`;
    let t = `${s.n}× M3×${s.stock} ${TS_HEAD[s.head]}${who}, ${f2(s.thread)} mm into the transmission` + (s.next ? ` (M3×${s.next} gives ${f2(s.nextThread)}: only if the holes are that deep)` : "");
    if (s.thread < 3.0 - 1e-9) t += `, short: check the holes take an M3×${s.next || s.stock}`;
    if (s.spread > 1) t += `, grip differs by ${f2(s.spread)} mm between holes`;
    if (s.tap) t += " · tip: Hole size Clearance Ø3.3 lets the screw pull the skid tight";
    return t;
  }).join(" · ");
}
/* v0.3.9 adaptor plate: show / hide the block, and the hint line under it (info lines never take the headline) */
const adScrewTxt = sc => ({ skid: sc.skid.stock ? `M3×${sc.skid.stock}` : "none fits", trans: sc.trans.stock ? `M3×${sc.trans.stock}` : "none fits",
  skidHead: sc.skid.head === "cap" ? "button / socket head" : "flat head" }); // v0.30.0: counterbored skid holes take cap heads
function adInfo(P) {
  const on = $("adPlate").checked, ad = CUR && CUR.ad, el = $("adInfo");
  $("adBlock").style.display = P.patId === "std4" || on ? "" : "none";
  $("adBox").style.display = on ? "" : "none";
  { const A = readAd(); $("adTravelV").textContent = f2(A.adTravel); $("adPilotD").disabled = A.adHole !== "tap"; const row = $("adPilotD").closest(".row"); if (row) row.classList.toggle("idle", A.adHole !== "tap"); }
  if (!on) { el.textContent = ""; el.className = "hint"; return; }
  if (!ad || !ad.ok) { el.textContent = (ad && ad.reason) || "Adaptor plate needs the standard 4-hole pattern"; el.className = "hint warnTxt"; return; }
  const i = ad.info, sc = adScrewTxt(i.screws), parts = [];
  parts.push(`slots ${f2(i.A.adSlotCC)} C-C · travel ${f2(i.travel)}${i.clamped ? " (clamped)" : ""} · transmission midpoint ${sgn2(i.transRange[0])} … ${sgn2(i.transRange[1])} from the pattern centre`);
  parts.push(`4× ${sc.skid} ${sc.skidHead} skid → plate (${f2(i.screws.skid.thread)} mm thread in the plate) · 2× ${sc.trans} flat head plate → transmission (${f2(i.screws.trans.engage)} mm)`);
  parts.push(`${f2(i.size[0])} × ${f2(i.size[1])} × ${f2(i.T)} · countersink ${f2(i.cskDepth)} deep · smallest wall ${f2(i.minWall)} (${i.minWho})`);
  if (P.patHole !== "clear") parts.push("tip: set Hole size to Clearance Ø3.3 so the skid → plate screws clamp the plate instead of threading into the skid too");
  el.textContent = parts.join(" · "); el.className = "hint";
}
function adMeasRows(R) {
  const ad = CUR && CUR.ad; if (!ad || !ad.ok) return;
  const i = ad.info, num = v => f2(v), sc = adScrewTxt(i.screws);
  R.push(["Adaptor plate"]);
  R.push(["Slot C-C", num(i.A.adSlotCC), "mm", "", true]);
  R.push(["Slot pair offset from the pattern centre", sgn2(i.A.adSlotOff), "mm"]);
  R.push([`Slot travel${i.clamped ? " (clamped)" : ""}`, num(i.travel), "mm", i.clamped ? "warn" : ""]);
  R.push(["Transmission midpoint along the slots", `${sgn2(i.transRange[0])} … ${sgn2(i.transRange[1])}`, "mm"]);
  R.push(["Transmission midpoint X range on the skid", `${num(Math.min(i.transRangePlan[0][0], i.transRangePlan[1][0]))} … ${num(Math.max(i.transRangePlan[0][0], i.transRangePlan[1][0]))}`, "mm"]);
  R.push(["Transmission midpoint Y range on the skid", `${num(Math.min(i.transRangePlan[0][1], i.transRangePlan[1][1]))} … ${num(Math.max(i.transRangePlan[0][1], i.transRangePlan[1][1]))}`, "mm"]);
  R.push(["Plate thickness / countersink depth", `${num(i.T)} / ${num(i.cskDepth)}`, "mm"]);
  R.push(["Smallest wall", num(i.minWall), "mm", i.minWall < i.A.adMinWall - 0.02 ? "warn" : ""]);
  R.push(["Skid → plate screws", `4× ${sc.skid} ${sc.skidHead}, ${num(i.screws.skid.thread)} in the plate`, ""]);
  R.push(["Plate → transmission screws", `2× ${sc.trans} flat head, ${num(i.screws.trans.engage)} thread`, ""]);
}
function adMountsJSON() {
  const ad = CUR && CUR.ad; if (!ad || !ad.ok) return undefined;
  const i = ad.info, r3 = v => +(+v).toFixed(3), pt = (x, y, z) => i.place(x, y, z).map(r3);
  const ax = (() => { const a = i.place(0, 0, 0), b = i.place(0, 1, 0), L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L, (b[2] - a[2]) / L].map(r3); })();
  return { thickness: r3(i.T), note: "centres on the plate's bottom face (= the skid's top); the transmission sits on the top face, thickness above",
    outerHoles: i.holesPlate.map(h => { const q = pt(h[0], h[1], 0); return { x: q[0], y: q[1], z: q[2], d: r3(i.holeD) }; }),
    slots: i.slotCentres.map(y => ({ centre: pt(0, y, 0), axis: ax, travel: r3(i.travel), w: r3(i.A.adSlotW), cskD: r3(i.A.adCskD), cskAngleDeg: i.A.adCskAng })),
    transRange: [r3(i.transRange[0]), r3(i.transRange[1])], transRangeAlong: "transmission midpoint along the slot axis, from the pattern centre",
    screws: { skidToPlate: { n: 4, size: "M3", length: i.screws.skid.stock, head: i.screws.skid.head === "cap" ? "button or socket" : "flat" }, plateToTransmission: { n: 2, size: "M3", length: i.screws.trans.stock, head: "flat" } } };
}
function seatEq(P) {
  const el = $("seatEq"); if (!CUR) return; const M = CUR.M;
  if (!M.seat.active) { el.textContent = P.towOn ? "Seat tilt is off while the tower is on." : ""; return; }
  el.textContent = P.seatMode === "ends" ? `≙ ${(M.seat.theta * 180 / Math.PI).toFixed(2)}° about x = ${fT(M.seat.xo)}` : `≙ ΔA ${fT(M.seat.fn(M.xe) - P.thkZ)} · ΔB ${fT(M.seat.fn(-M.xe) - P.thkZ)} mm`;
}
function update(draft) {
  const P = readP();
  showRows(P); bodyWas = P.skidBody;
  document.querySelectorAll(".sk-scope").forEach(el => el.classList.toggle("shell-mode", shellOn(P)));
  const Pm = draft ? Object.assign({}, P, { stepZ: Math.max(P.stepZ, 0.5) }) : P;
  let R;
  try { R = buildMesh(Pm); } catch (err) { console.error(err); setNote("bad", "Geometry error: " + err.message, null); return; }
  const ad = adaptorBuild(P, R.M), adOk = !!(ad && ad.ok), plate = R.M.shell && P.shPlate && !adOk ? plateBuild(P, R.M) : null;
  R.M.lift = adOk ? ad.info.T : plate ? plate.info.T : 0;
  const st = meshStats(R), me = measure(P, R.M, st);
  CUR = { P, M: R.M, st, me, ad, plate }; // v0.69.0: the adaptor plate takes its place
  RAILSP = railSpacingOf(P, R.M);
  if (!draft) lastFull = { key: JSON.stringify(P), R };
  if (glOK) { try { setMesh(R.pos, R.M, P); Shell.viewport.setAdaptor(CUR.ad && CUR.ad.ok ? { pos: CUR.ad.truck, normal: CUR.ad.info.normal } : CUR.plate ? { pos: CUR.plate.truck, normal: CUR.plate.info.normal } : null); } catch (e) { console.warn(e); } }
  $("hud").innerHTML = `Drag to orbit · Shift-drag to pan · scroll to zoom · amber arrow = front${draft ? " · <b>preview</b>" : ""}`;
  drawView(P, R.M);
  readouts(P, R.M, st, me);
  statusNote(P, R.M, st, me);
  applyRelevance(P);
  updVals(P);
  holeTable(P);
  railTable(P); seatEq(P); pocketInfo(P); shellInfo(P); slotInfo(P); boltInfo(P); adInfo(P); measTable(P);
  $("railInfo").textContent = `Outside of the rails: ${fT(P.widY + 2 * P.railThk)} mm, the sliders' frame-side faces sit here.`;
  { const m = RAIL_PRESETS.find(([v]) => { const [w, t] = v.split(",").map(Number); return Math.abs(P.widY - w) < 1e-9 && Math.abs(P.railThk - t) < 1e-9; }); $("railPreset").value = m ? m[0] : ""; }
  $("restoreRow").style.display = P.patId === "custom" && prevCustom !== null ? "" : "none";
  { const o = $("patSlotAx").querySelector('option[value="auto"]'); o.textContent = P.patId === "custom" ? "Auto (X, plate)" : "Auto"; }
  slotAxisUI(P);
  if (PLAN.sel !== null && (P.patId !== "custom" || !CUR.M.fHoles[PLAN.sel])) PLAN.sel = null;
  lastPatId = P.patId;
  updSummaries(P);
  if (tipOpen) $("qtipPop").innerHTML = tipHTML(tipOpen);
  scheduleSaveHash(); StyleCards.sync($("endShapes"));
  Shell.onSkidUpdate(CUR, R, draft);
}

/* ============================================================================
   RESET, HASH, COPY, EXPORT, GUIDE, COVERAGE
   ========================================================================== */
function doReset() {
  setValues(RESET_DEFAULTS);
  RESET_CHECKS.forEach(id => { $(id).checked = RESET_CHECKS_ON.includes(id); });
  setAdValues({});
  $("presetBody").value = "default"; $("patId").value = DEFAULTS.patId; patOf = {}; // (the reset put the Block back)
  Shell.viewport.resetView("skid");
  update(false); scheduleSaveHash();
}
const b64e = s => btoa(unescape(encodeURIComponent(s))), b64d = s => decodeURIComponent(escape(atob(s)));
function getState() { // exactly the object the standalone app put in its #cfg= link
  const o = {}; PERSIST_IDS.forEach(id => { const el = $(id); o[id] = el.type === "checkbox" ? el.checked : el.value; });
  // v0.3.9: the adaptor plate's keys only while it is on, and then only those away from their defaults
  if ($("adPlate").checked) { o.adPlate = true; AD_IDS.forEach(id => { if (id === "adPlate") return; const v = $(id).value, d = AD_DEFAULTS[id];
    if (typeof d === "number" ? Math.abs(parseFloat(v) - d) > 1e-9 : String(v) !== String(d)) o[id] = v; }); }
  // v0.33.0 (C6): Thread into the transmission also sizes the skid → transmission screws, so it is kept with the plate off too (only off its default, so older tags stay)
  else if (Math.abs(parseFloat($("adEngage").value) - AD_DEFAULTS.adEngage) > 1e-9) o.adEngage = $("adEngage").value;
  if (o.skidBody !== "shell") ["skidBody", ...SHELL_KEYS].forEach(id => { delete o[id]; }); // v0.68.0: Block designs save as they always did
  else if (patOf.block) o._blockPat = patOf.block;
  o._mode = skBasic() ? "basic" : "advanced";
  return o;
}
function serializeConfig() { return "cfg=" + b64e(JSON.stringify(getState())); }
/* Designs saved before the outside-product presets were removed: a removed body preset becomes "custom" (every value is kept), and a removed hole pattern is switched off with a note. */
let removedSkidNote = false;
const skFnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i) & 0xff; h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); };
function legacySkid(o) {
  const r = Object.assign({}, o); removedSkidNote = false;
  if (r.presetBody && !BODY_PRESETS[r.presetBody] && r.presetBody !== "custom") r.presetBody = "custom";
  // v0.21.0: the standalone skid generator's slotted 4-slot pattern is lcg4s now (same holes): its old id (kept as a hash, so the source doesn't spell it) opens as lcg4s
  if (r.patId && !PATTERNS[r.patId] && skFnv(String(r.patId)) === "aae6d937") r.patId = "lcg4s";
  if (r.patId && r.patId !== "none" && r.patId !== "custom" && !PATTERNS[r.patId]) { r.patId = "none"; removedSkidNote = true; }
  return r;
}
function setAdValues(o) { AD_IDS.forEach(id => { const el = $(id); if (!el) return; const v = id in o ? o[id] : AD_DEFAULTS[id]; if (el.type === "checkbox") el.checked = v === true || v === "true"; else el.value = v; }); }
function applyState(o) {
  if (!o || typeof o !== "object") return false;
  try {
    o = legacySkid(o);
    { const b = o._blockPat, keep = o.skidBody === "shell" ? (b && typeof b === "object" ? { block: Object.fromEntries(PAT_KEYS.filter(k => k in b && typeof b[k] !== "object").map(k => [k, b[k]])) } : {}) : patOf.shell ? { shell: patOf.shell } : {}; patOf = keep; }
    ["skidBody", ...SHELL_KEYS].forEach(id => { const v = id in o ? o[id] : DEFAULTS[id], el = $(id); if (el.type === "checkbox") el.checked = v === true || v === "true"; else el.value = id === "skidBody" && v !== "shell" ? "block" : v; }); // absent = the Block
    PERSIST_IDS.forEach(id => { if (!(id in o) || id === "skidBody" || SHELL_KEYS.includes(id)) return; const el = $(id); if (el.type === "checkbox") el.checked = !!o[id]; else el.value = o[id]; });
    setAdValues(o.adPlate === true || o.adPlate === "true" ? o : ("adEngage" in o ? { adEngage: o.adEngage } : {})); // a design without the plate's keys has it off (v0.33.0: its thread setting is kept)
    setMode(o._mode === "advanced"); return true;
  } catch (e) { console.warn("Could not read the skid design:", e); return false; }
}
function scheduleSaveHash() { Shell.persistSoon(); }
function copyText(txt, btn, label) {
  const done = () => { btn.textContent = "Copied!"; setTimeout(() => { btn.textContent = label; }, 1800); };
  const fallback = () => { const ta = document.createElement("textarea"); ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); done(); } catch (_) {} ta.remove(); };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(txt).then(done, fallback); else fallback();
}
function railSpacingJSON() {
  const sp = RAILSP; if (!sp) return undefined; const r3 = v => +(+v).toFixed(3);
  const one = s => s.head ? { pair: [s.head.a, s.head.b], cc: r3(s.head.cc), dx: r3(s.head.dx), dz: r3(s.head.dz), railLeftBetweenHoles: r3(s.head.web), drillD: r3(Math.max(s.head.drillA, s.head.drillB)),
    frontHole: s.front ? s.front.id : undefined, frontFromEnd: s.fromFront !== null ? r3(s.fromFront) : undefined } : null;
  if (!sp.L.head && !sp.R.head) return undefined;
  return sp.same ? Object.assign({ rails: "both", rule: "furthest-apart holes on the rail face" }, one(sp.L)) : { rule: "furthest-apart holes on the rail face", left: one(sp.L), right: one(sp.R) };
}
function linkMounts() {
  if (!CUR) return "{}";
  const { P, M } = CUR, out = [];
  [["A", M.EA], ["B", M.EB]].forEach(([end, E]) => {
    const b = M.bolts.find(q => q.end === end); if (!b || !E.pockOn) return;
    const fl = pocketFlare(E);
    out.push({ end, front: P.frontEnd === end, pivots: [[+b.x.toFixed(3), +E.pockY.toFixed(3), +b.z.toFixed(3)], [+b.x.toFixed(3), -E.pockY.toFixed(3), +b.z.toFixed(3)]], boltD: P.boltD,
      pocketFlare: fl.on ? { outDeg: E.angOut, inDeg: E.angIn, from: E.flareFrom, lengthFromEnd: +fl.Lf.toFixed(3), radius: E.flareR } : undefined });
  });
  if (M.shell) shellLinks(P).forEach(l => [["A", 1], ["B", -1]].forEach(([end, s]) => out.push({ end, front: P.frontEnd === end, pair: l.id, pivots: [1, -1].map(y => [+(s * l.x).toFixed(3), +(y * l.y).toFixed(3), +l.z.toFixed(3)]), boltD: 3, gap: +l.gap.toFixed(3) })));
  const railHoles = M.railHoles.map(h => ({ x: +h.x.toFixed(3), z: +h.z.toFixed(3), d: +(2 * h.r).toFixed(3), depth: h.thru ? "thru" : +h.depth.toFixed(3), side: h.thru ? "both" : h.side, nut: h.nut ? (h.nut > 0 ? "+Y" : "-Y") : undefined }));
  return JSON.stringify({ app: "RC Skid Plate Designer v" + APP_VERSION, frame: "X fore-aft (+X = End A), Y lateral, Z up from belly datum; origin = centre of top face", units: "mm", plateThickness: P.thkZ, shell: M.shell ? { bellyThickness: M.shell.thick, postHeight: M.shell.level, transmissionPlate: CUR.plate ? CUR.plate.info.T : 0, transmissionHeight: CUR.plate ? CUR.plate.info.top : M.shell.level } : undefined,
    seatAngleDeg: +(M.seat.theta * 180 / Math.PI).toFixed(3), bellyAngleDeg: +(M.belly.theta * 180 / Math.PI).toFixed(3), lowerLinkMounts: out, railHoles,
    railBoltSpacing: railSpacingJSON(), adaptorPlate: adMountsJSON() }, null, 2);
}
/* v0.28.0 (D4): the name is strung together from exportTokens(), so the two can't drift apart (they did: B3) */
function exportName(P) {
  const t = exportTokens(P);
  return `skid_${t.style}_${t.dims.join("x")}_${t.pat}${t.link ? "_" + t.link : ""}${t.flare ? "_" + t.flare : ""}${t.seat ? "_seat" + t.seat : ""}${t.belly ? "_belly" + t.belly : ""}${t.rh ? "_rh" + t.rh : ""}${t.tower ? "_tower" : ""}.stl`; // v0.24.0: no material token
}
/* Combined app (spec §9.2): the same pieces exportName() strings together, as
   separate tokens, so the size-identifier name keeps the skid's existing name
   intact as its middle (tests assert the two never disagree). */
function exportTokens(P) { // v0.28.0 (B3): the tower pattern's name says mF too (Mirror front/back moves its holes)
  const style = shellOn(P) ? "shell" : { default: "std" }[P.presetBody] || "custom";
  const pat = P.patId === "none" ? "notrans" : (P.towOn && !P.floorPat) ? `${P.patId}-tower@${fT(P.towPatX)},${fT(P.towPatZ)}r${fT(P.patRot)}${P.patMirL ? "mL" : ""}${P.patMirF ? "mF" : ""}` : `${P.patId}@${fT(P.patX)},${fT(P.patY)}r${fT(P.patRot)}${P.patMirL ? "mL" : ""}${P.patMirF ? "mF" : ""}${P.patSlot && !REL.patSlot ? "s" + fT(P.patSlot) : ""}`;
  const link = shellOn(P) ? (P.patId === "none" ? "" : "h" + fT(CUR && CUR.M.shell ? CUR.M.shell.level : P.shTrans)) + (Math.abs(P.shThk - DEFAULTS.shThk) > 1e-9 ? "b" + fT(P.shThk) : "") : P.aPockOn ? `link${fT(2 * P.aPockY)}z${fT(P.aBoltZ)}` : "";
  const pa = k => { const E = endParams(Object.assign({}, P, { bSame: false }), k === "b" ? "B" : "A"); if (!E.pockOn || !(E.angOut > 0 || E.angIn > 0)) return ""; return `p${k}${fT(E.angOut)}${Math.abs(E.angOut - E.angIn) > 1e-9 ? "-" + fT(E.angIn) : ""}`; };
  const flare = [pa("a"), P.bSame ? "" : pa("b")].filter(Boolean).join("_");
  const M = CUR ? CUR.M : null, sd = M && M.seat.active ? M.seat.theta * 180 / Math.PI : 0, bd = M && M.belly.active ? M.belly.theta * 180 / Math.PI : 0;
  return { style, dims: [fT(P.lenX), fT(P.widY), fT(P.thkZ)], pat, link, flare, seat: sd ? `${sd > 0 ? "+" : ""}${sd.toFixed(1)}` : "", belly: bd ? `${bd > 0 ? "+" : ""}${bd.toFixed(1)}` : "",
    rh: M && M.railHoles.length ? String(M.railHoles.length) : "", tower: !!P.towOn };
}
function exportMesh(P) {
  const key = JSON.stringify(P), R = (lastFull && lastFull.key === key) ? lastFull.R : buildMesh(P);
  const mode = P.exportOrient === "auto" ? (R.M.tower || R.M.shell ? "mounted" : "bellyup") : P.exportOrient;
  const pos = new Float32Array(R.pos.length);
  if (mode === "bellyup") for (let i = 0; i < pos.length; i += 3) { pos[i] = R.pos[i]; pos[i + 1] = -R.pos[i + 1]; pos[i + 2] = R.M.zmax - R.pos[i + 2]; }
  else pos.set(R.pos);
  let zmin = Infinity; for (let i = 2; i < pos.length; i += 3) zmin = Math.min(zmin, pos[i]);
  if (zmin !== 0 && isFinite(zmin)) for (let i = 2; i < pos.length; i += 3) pos[i] -= zmin; // sit on the bed
  return { pos, mode };
}
function doExport() { Shell.exportPart("skid"); }
function openGuide() { const w = $("guideWrap"); w.hidden = false; $("guideClose").focus(); }
function closeGuide() { const w = $("guideWrap"); if (!w.hidden) { w.hidden = true; $("guideBtn").focus(); } }
function initGuide() {
  const tpl = $("guideTpl"); $("guideBody").appendChild(tpl.content.cloneNode(true));
  $("guideBtn").addEventListener("click", openGuide); $("guideClose").addEventListener("click", closeGuide);
  $("guideWrap").addEventListener("click", e => { if (e.target === $("guideWrap")) closeGuide(); });
  $("guideBody").addEventListener("click", e => { const a = e.target.closest('a[href^="#"]'); if (!a) return; e.preventDefault(); const t = $("guideBody").querySelector(a.getAttribute("href")); if (t) t.scrollIntoView({ block: "start", behavior: "smooth" }); });
}
function focusControl(id) {
  const el = $(id); if (!el) return;
  const fs = el.closest("fieldset"); if (fs && fs.classList.contains("collapsed")) { setCollapsed(fs, false); saveCollapse(); }
  if (el.closest(".adv") && skBasic()) { if (typeof TabKit !== "undefined") TabKit.setMode("advanced"); else setMode(true); scheduleSaveHash(); } // v0.13.0: one switch for the app
  const row = el.closest(".row") || el;
  row.scrollIntoView({ block: "center", behavior: "smooth" });
  setTimeout(() => { if (!el.disabled) el.focus({ preventScroll: true }); }, 250);
  row.classList.add("flash"); setTimeout(() => row.classList.remove("flash"), 1400);
}
const uid = el => (el.id || "").replace(/^sk-/, "");
function checkCoverage() {
  const probs = [], els = [...document.querySelectorAll("#sk-pbody input, #sk-pbody select, #sk-pbody textarea")].filter(el => !el.classList.contains("cell"));
  els.forEach(el => {
    const id = uid(el); if (!id) { probs.push("control without id"); return; }
    if (!CONTROL_IDS.includes(id)) probs.push(id + ": not in CONTROL_IDS");
    if (!TIPS[id]) probs.push(id + ": no TIPS entry");
    const fs = el.closest("fieldset"); if (!fs || !Object.values(FS_KEYS).includes(fs.dataset.fs)) probs.push(id + ": fieldset legend not in FS_KEYS");
    if (TOOL_IDS.includes(id)) return;
    if (AD_SET.has(id)) { // adaptor plate: saved by getState while on, defaults in AD_DEFAULTS
      const d = AD_DEFAULTS[id]; if (d === undefined) probs.push(id + ": no adaptor default");
      if ((el.type === "range" || el.type === "number") && el.min !== "" && (+d < +el.min || +d > +el.max)) probs.push(id + ": default outside min/max");
      if (el.type === "range") { const q = (+d - +el.min) / +el.step; if (Math.abs(q - Math.round(q)) > 1e-6) probs.push(id + ": default not on the step grid"); }
      if (el.tagName === "SELECT" && ![...el.options].some(o => o.value === String(d))) probs.push(id + ": default is not an option");
      return;
    }
    if (!PERSIST_IDS.includes(id)) probs.push(id + ": not persisted");
    if (!(id in DEFAULTS)) probs.push(id + ": no reset default");
    if (!READ_LOG.has(id)) probs.push(id + ": never read by readP");
    if (el.type === "range" || el.type === "number") {
      const v = +DEFAULTS[id];
      if (el.min !== "" && (v < +el.min || v > +el.max)) probs.push(id + ": default outside min/max");
      if (el.type === "range") { const q = (v - +el.min) / +el.step; if (Math.abs(q - Math.round(q)) > 1e-6) probs.push(id + ": default not on the step grid"); }
    }
    if (el.tagName === "SELECT" && ![...el.options].some(o => o.value === String(DEFAULTS[id]))) probs.push(id + ": default is not an option");
  });
  CONTROL_IDS.forEach(id => { if (!$(id)) probs.push(id + ": listed but missing from the page"); });
  Object.values(BODY_PRESETS).forEach(p => Object.keys(p.set).forEach(k => { if (!PERSIST_IDS.includes(k)) probs.push("preset key " + k + " is not a control"); }));
  window.__coverage = probs;
  if (probs.length) console.warn("checkCoverage:", probs); else console.info(`checkCoverage: OK (${els.length} controls)`);
  return probs;
}
function wireControls() {
  CONTROL_IDS.forEach(id => {
    const el = $(id); if (!el || id === "presetBody" || id === "patId" || TOOL_IDS.includes(id)) return;
    if (el.type === "range") { el.addEventListener("input", () => scheduleUpdate(true)); el.addEventListener("change", () => scheduleUpdate(false)); }
    else if (el.type === "checkbox" || el.tagName === "SELECT") el.addEventListener("change", () => scheduleUpdate(false));
    else el.addEventListener("input", () => scheduleUpdate(false));
  });
  { const sel = $("railPreset"); for (const [v, t] of RAIL_PRESETS) { const o = document.createElement("option"); o.value = v; o.textContent = t; sel.append(o); }
    sel.addEventListener("change", () => { if (!sel.value) return; const [w, t] = sel.value.split(",").map(Number); $("widY").value = w; $("railThk").value = t; scheduleUpdate(false); }); }
  $("ucMm").addEventListener("input", () => { const v = parseFloat($("ucMm").value); if (isFinite(v)) $("ucIn").value = +(v / 25.4).toFixed(4); });
  $("ucIn").addEventListener("input", () => { const v = parseFloat($("ucIn").value); if (isFinite(v)) $("ucMm").value = +(v * 25.4).toFixed(3); });
  $("modeBasic").addEventListener("click", () => { setMode(false); scheduleSaveHash(); });
  $("modeAdv").addEventListener("click", () => { setMode(true); scheduleSaveHash(); });
  $("resetBtn").addEventListener("click", doReset);
  $("dl").addEventListener("click", doExport);
  $("note").addEventListener("click", () => { if (noteTarget) focusControl(noteTarget); });
  $("saveLink").addEventListener("click", () => Shell.copyLink($("saveLink"), "Copy link to this build"));
  $("mountLink").addEventListener("click", () => copyText(linkMounts(), $("mountLink"), "Copy link mounts (JSON)"));
  $("ccApply").addEventListener("click", applyCC);
  $("ccTarget").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); applyCC(); } });
  $("ccTarget").addEventListener("input", () => { CC_MSG = null; $("ccMsg").textContent = ""; });
  $("measTbl").addEventListener("click", e => { const td = e.target.closest("td.v"); if (!td) return; const r = MEAS_ROWS[+td.dataset.i]; if (!r) return;
    copyText(r[1], td, td.textContent); });
  $("measCsv").addEventListener("click", () => copyText(measCsv(), $("measCsv"), "Copy table (CSV)"));
  $("adExport").addEventListener("click", () => Shell.exportPart("adaptor"));
}

/* ============================================================================
   BOOT -- called by the shell (src/shell/main.js) with the skid half of the
   combined link (or of an old standalone link), or null for a fresh page.
   ========================================================================== */
function boot(state) {
  $("verTag").textContent = "core v" + APP_VERSION;
  initPresets(); initTiles();
  setValues(DEFAULTS); setAdValues({});
  initTips(); initCollapse(); wireControls(); initPlan(); initGuide(); initHoleTable();
  if (!(state && applyState(state))) setMode(false);
  update(false);
  checkCoverage();
}
