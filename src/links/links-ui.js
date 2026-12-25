/* ============================================================================
   src/links/links-ui.js, v0.10.0: the Links tab. The app layer of the standalone Link Designer (RC link Designer/
   link-designer.html, frozen in oracles/link_designer_frozen-2026-11-29.html) from "APP LAYER" to its end, verbatim but
   for the fold-in edits marked "v0.10.0": the shared viewport, the set's link, the tab's tag on the file names, Reset with
   Undo, Basic / Advanced on the tab's pane, and boot() inside the shell (src/shell/foldkit.js). Its geometry is
   links-core.js (verbatim). Inside LinksApp ($ adds "lk-").
   ========================================================================== */
const K = foldKit({ key: "links", pre: "lk", letter: "L", $, design: () => designState(), tag: () => "L" + setTag(Object.assign({}, TAG_LEGACY, designState())).slice(1), files: n => files(n), exportFile: k => exportFile(k), setMode: adv => setMode(!adv) });
/* ============================================================
   APP LAYER, presets, viewport, plan chart, metrics, STL export,
   state persistence. Built on the geometry core above.
   ============================================================ */

/* ---------- data: shapes are already in SHAPES (geometry core) ---------- */
const THREAD_SIZES = [
  { label: "M3 all-thread", d: 3.4 },
  { label: "M4 all-thread", d: 4.4 },
  { label: "M5 all-thread", d: 5.4 },
  { label: "M6 all-thread", d: 6.5 },
  { label: "M8 all-thread", d: 8.5 },
  { label: "4-40 UNC", d: 3.2 },
  { label: "6-32 UNC", d: 3.9 },
  { label: "8-32 UNC", d: 4.6 },
  { label: "10-32 UNF", d: 5.2 },
  { label: "3/16\"-24", d: 5.1 },
  { label: "1/4\"-28", d: 6.8 },
  { label: "— custom —", d: null }
];

// v0.24.0 (Remove_Colour_and_Material_Options_Spec.md §5): no material or filament choice. The tag still hashes them at their
// v0.23.0 defaults (as the page read them), so every link keeps its tag.
const TAG_LEGACY = { material: "0", filaDiam: "1.75" };

/* rod stock: diameter + a matched head/bore starting point */
const ROD_PRESETS = [
  { name: "6 mm rod (steering / tie-rod)", set: { shaftD: 6, headD: 10, headLen: 9, transLen: 4, holeD: 4.4, holeDepth: 7 } },
  { name: "12 mm rod (high-clearance / heavy duty)", set: { shaftD: 12, headD: 18, headLen: 13, transLen: 5.5, holeD: 6.5, holeDepth: 12 } },
  { name: "1/4\" (6.35mm) round stock", set: { shaftD: 6.35, headD: 10.5, headLen: 9, transLen: 4, holeD: 4.4, holeDepth: 7.5 } },
  { name: "5/16\" (7.94mm) round stock", set: { shaftD: 7.94, headD: 12.5, headLen: 10, transLen: 4.5, holeD: 5.4, holeDepth: 9 } },
  { name: "3/8\" (9.53mm) round stock", set: { shaftD: 9.53, headD: 15, headLen: 11, transLen: 5, holeD: 6.5, holeDepth: 10 } },
  { name: "— custom (leave as-is) —", set: null }
];

/* full link templates: length/bends/shape combos, in the spirit of the
   Insert Designer's Build presets, every field they touch is listed
   explicitly so applying one is fully reproducible */
const LINK_TEMPLATES = [
  { name: "Straight tie-rod", desc: "No bends, the simplest, strongest link. Good default for a steering tie-rod with clear travel.",
    set: { rodPreset: 0, lenMode: "total", totalLen: 85, bendCount: 0, shaftShape: "round", headShape: "round" } },

  { name: "Single-bend, chassis clearance", desc: "One gentle bend to duck a frame rail or skid plate.",
    set: { rodPreset: 0, lenMode: "total", totalLen: 100, bendCount: 1, bends: [{ deg: 22, az: 0 }], shaftShape: "round", headShape: "round" } },

  { name: "S-bend, double offset", desc: "Two opposed bends that jog sideways and come back parallel, routes around an obstacle while keeping both ends on the original line.",
    set: { rodPreset: 0, lenMode: "total", totalLen: 120, bendCount: 2, bends: [{ deg: 32, az: 0 }, { deg: 32, az: 180 }], shaftShape: "round", headShape: "round" } },

  { name: "90° shock-hoop link", desc: "A sharp right-angle jog for tight shock-hoop or link-mount clearance. Uses a wider shaft so the miter stays clean at 90°.",
    set: { rodPreset: 0, lenMode: "explicit", segLens: [35, 40], bendCount: 1, bends: [{ deg: 90, az: 0 }], shaftShape: "round", headShape: "round", shaftD: 7 } },

  { name: "Panhard bar, long offset", desc: "A long, gentle single bend for a lateral-locating bar that needs to clear a diff or fuel cell.",
    set: { rodPreset: 0, lenMode: "total", totalLen: 190, bendCount: 1, bends: [{ deg: 14, az: 0 }], shaftShape: "round", headShape: "round" } },

  { name: "Rock-slider low-profile (teardrop)", desc: "Experimental: a teardrop shaft with the point aimed outward, meant to shed rock contact along its length instead of catching square-on. Try it next to a round link on the same chassis and see which actually slides better for your rig.",
    set: { rodPreset: 0, lenMode: "total", totalLen: 95, bendCount: 1, bends: [{ deg: 18, az: 0 }], shaftShape: "teardrop", shapeParams: { sharp: 1.9, pointDeg: 0 }, headShape: "round" } },

  { name: "Wrench-friendly (hex everything)", desc: "Hex shaft and hex heads so the whole link can be held and turned with the same wrench, useful when you're threading rod ends on in the field.",
    set: { rodPreset: 0, lenMode: "total", totalLen: 90, bendCount: 0, shaftShape: "hex", headShape: "hex" } },

  { name: "Featherweight 12mm (I-beam)", desc: "The 12mm size in an I-beam section, most of a round 12mm bar's stiffness for noticeably less mass, filament, and print time.",
    set: { rodPreset: 1, lenMode: "total", totalLen: 130, bendCount: 0, shaftShape: "ibeam", headShape: "round" } },

  { name: "Triple-bend 3D dogleg", desc: "Showcase: three bends with different directions, so the link genuinely leaves the plane, for a mount that's offset in two axes at once.",
    set: { rodPreset: 0, lenMode: "total", totalLen: 150, bendCount: 3, bends: [{ deg: 25, az: 0 }, { deg: 35, az: 90 }, { deg: 20, az: 200 }], shaftShape: "round", headShape: "round" } },

  { name: "Double-D steering link", desc: "Flats on both top and bottom so it can be gripped from either side, handy in a cramped steering linkage where you can only get a wrench in from one direction on some builds and the other on others.",
    set: { rodPreset: 0, lenMode: "total", totalLen: 88, bendCount: 1, bends: [{ deg: 20, az: 0 }], shaftShape: "double_d", headShape: "round" } }
];

/* ---------- small helpers ---------- */
function getAz(prefix) {
  const sel = $(prefix+"Az").value;
  return sel === "custom" ? (+$(prefix+"AzCustom").value || 0) : +sel;
}
function bboxOf(pos) {
  const min = [Infinity,Infinity,Infinity], max = [-Infinity,-Infinity,-Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) {
    const v = pos[i+k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v;
  }
  return { min, max };
}
function len3v(a,b){ return Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]); }

/* ---------- shape-specific control visibility ---------- */
function updateShapeRows(shape) {
  $("rowFlat").style.display = (shape==="d_flat"||shape==="double_d") ? "" : "none";
  $("rowTearSharp").style.display = $("rowTearPoint").style.display = (shape==="teardrop") ? "" : "none";
  $("rowEllipse").style.display = (shape==="ellipse") ? "" : "none";
  $("rowTriAmp").style.display = $("rowTriPhase").style.display = (shape==="trilobe") ? "" : "none";
  $("rowSqN").style.display = (shape==="square_round") ? "" : "none";
  $("shapeDesc").textContent = (SHAPES[shape]||{}).desc || "";
}

/* ---------- bend-block / segment-row visibility ---------- */
function renderBendVisibility() {
  const n = +$("bendCount").value;
  for (let i = 1; i <= 4; i++) $("bendBlock"+i).style.display = (i<=n) ? "" : "none";
  $("rowSeg0").style.display = (n>=1) ? "" : "none";
  $("rowSeg1").style.display = (n>=2) ? "" : "none";
  $("rowSeg2").style.display = (n>=3) ? "" : "none";
  $("rowSeg3").style.display = (n>=4) ? "" : "none";
  $("rowSegLast").querySelector("label").firstChild.textContent = (n===0) ? "Length" : "Length after last bend";
}

/* ---------- segment lengths: total-mode auto-split, or explicit read ---------- */
function explicitSegLens(n) {
  if (n === 0) return [ +$("segLastLen").value || 0 ];
  const segs = [ +$("seg0Len").value || 0 ];
  if (n >= 2) segs.push(+$("seg1Len").value || 0);
  if (n >= 3) segs.push(+$("seg2Len").value || 0);
  if (n >= 4) segs.push(+$("seg3Len").value || 0);
  segs.push(+$("segLastLen").value || 0);
  return segs;
}
function writeSegLens(n, segs) {
  if (n === 0) { $("segLastLen").value = segs[0].toFixed(1); return; }
  $("seg0Len").value = segs[0].toFixed(1);
  if (n >= 2) $("seg1Len").value = segs[1].toFixed(1);
  if (n >= 3) $("seg2Len").value = segs[2].toFixed(1);
  if (n >= 4) $("seg3Len").value = segs[3].toFixed(1);
  $("segLastLen").value = segs[n].toFixed(1);
}

/* ---------- asymmetric ends ---------- */
function endsParams() {
  const asym = $("asymEnds").checked;
  $("endsShared").style.display = asym ? "none" : "";
  $("endsA").style.display = asym ? "" : "none";
  $("endsB").style.display = asym ? "" : "none";
  if (!asym) {
    const maxDepth = $("holeDeepMax").checked;
    if (maxDepth) $("holeDepth").value = Math.max(2, (+$("headLen").value)-1.2).toFixed(1);
    $("holeDepth").disabled = maxDepth;
    const v = { headD:+$("headD").value, headLen:+$("headLen").value, transLen:+$("transLen").value,
      holeD:+$("holeD").value, holeDepth:+$("holeDepth").value };
    return { A: v, B: v };
  }
  return {
    A: { headD:+$("headDA").value, headLen:+$("headLenA").value, transLen:+$("transLenA").value, holeD:+$("holeDA").value, holeDepth:+$("holeDepthA").value },
    B: { headD:+$("headDB").value, headLen:+$("headLenB").value, transLen:+$("transLenB").value, holeD:+$("holeDB").value, holeDepth:+$("holeDepthB").value }
  };
}

function shaftParamsFromUI() {
  return {
    flatFrac: +$("flatFrac").value,
    sharp: +$("tearSharp").value, pointDeg: +$("tearPoint").value,
    aspect: +$("ellipseAspect").value,
    amp: +$("triAmp").value, phaseDeg: +$("triPhase").value,
    sqN: +$("sqRoundN").value
  };
}

/* ---------- v0.43.0: centre to centre, with the rod ends on ----------
   The two balls sit rodAllow beyond the printed ends, along each end's own direction, so their distance is a straight line: on a
   bent link the shaft is longer than it. ccPath gives that distance as |s·a + b| for equal runs of length s between the bends. */
function ccPath(nSeg, bendDeg, bendAz, endA, endB) {
  const D = buildPath(new Array(nSeg).fill(1), bendDeg, bendAz).dirs, a = [0,1,2].map(i => D.reduce((t, d) => t + d[i], 0));
  const b = [0,1,2].map(i => D[0][i]*endA + D[nSeg-1][i]*endB), dot3 = (p, q) => p[0]*q[0] + p[1]*q[1] + p[2]*q[2];
  return { at: s => Math.hypot(...[0,1,2].map(i => a[i]*s + b[i])),
    solve: cc => { const A = dot3(a,a), B = 2*dot3(a,b), C = dot3(b,b) - cc*cc, d = B*B - 4*A*C; return A > 1e-9 && d >= 0 ? (-B + Math.sqrt(d))/(2*A) : 0; } };
}
const allowOf = () => Math.max(0, Math.min(60, +$("rodAllow").value || 0));
function ballSpan(P) { // the finished link's ball-to-ball distance, any length mode
  const al = allowOf(), D = buildPath(P.segLen, P.bendDeg, P.bendAz), n = P.segLen.length, eA = P.transLen_A + P.headLen_A + al, eB = P.transLen_B + P.headLen_B + al;
  return Math.hypot(...[0,1,2].map(i => D.pts[n][i] + D.dirs[n-1][i]*eB + D.dirs[0][i]*eA));
}
/* ---------- main read: gather every control into a buildLinkMesh() P ---------- */
function readP() {
  const bendCount = +$("bendCount").value;
  const bendDeg = [], bendAz = [];
  for (let i = 1; i <= bendCount; i++) { bendDeg.push(+$("bend"+i+"Deg").value); bendAz.push(getAz("bend"+i)); }

  const ends = endsParams();
  const headTotalA = ends.A.transLen + ends.A.headLen, headTotalB = ends.B.transLen + ends.B.headLen;
  const nSeg = bendCount + 1;
  const lenMode = $("lenMode").value;
  let segLen, requestedTotal = null, requestedCC = null;
  if (lenMode === "total") {
    const total = Math.max(20, +$("totalLen").value || 0);
    requestedTotal = total;
    const minSeg = 3;
    const avail = Math.max(minSeg*nSeg, total-headTotalA-headTotalB);
    segLen = new Array(nSeg).fill(avail/nSeg);
    writeSegLens(bendCount, segLen);
    $("totalLen").disabled = false;
  } else if (lenMode === "cc") { // v0.43.0
    requestedCC = Math.max(20, +$("ccLen").value || 0);
    const al = allowOf(), s = ccPath(nSeg, bendDeg, bendAz, headTotalA + al, headTotalB + al).solve(requestedCC);
    segLen = new Array(nSeg).fill(Math.max(3, s));
    writeSegLens(bendCount, segLen);
    $("totalLen").value = (headTotalA + segLen.reduce((a,b)=>a+b,0) + headTotalB).toFixed(1);
    $("totalLen").disabled = true;
  } else {
    segLen = explicitSegLens(bendCount);
    const total = headTotalA + segLen.reduce((a,b)=>a+b,0) + headTotalB;
    $("totalLen").value = total.toFixed(1);
    $("totalLen").disabled = true;
  }
  for (let i = 0; i <= 3; i++) { const el = $("seg"+i+"Len"); /* v0.10.0: the tab's own ids */ if (el) el.disabled = (lenMode!=="explicit"); }
  $("segLastLen").disabled = (lenMode !== "explicit");

  return {
    shaftD: +$("shaftD").value, shaftShape: $("shaftShape").value, shaftParams: shaftParamsFromUI(),
    headShape: $("headShape").value,
    headD_A: ends.A.headD, headD_B: ends.B.headD,
    headLen_A: ends.A.headLen, headLen_B: ends.B.headLen,
    transLen_A: ends.A.transLen, transLen_B: ends.B.transLen,
    holeD_A: ends.A.holeD, holeD_B: ends.B.holeD,
    holeDepth_A: ends.A.holeDepth, holeDepth_B: ends.B.holeDepth,
    holeFlute: $("holeFlute").checked,
    segLen, bendDeg, bendAz, N: 48,
    _bendCount: bendCount, _lenMode: lenMode, _requestedTotal: requestedTotal, _requestedCC: requestedCC
  };
}

/* ---------- STL export: the page's one writer (Shell / foldkit K.stl); v0.13.0 removed the standalone's writeSTLBuffer ---------- */
function mirrorX(pos) {
  const out = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 9) {
    out[i]=-pos[i]; out[i+1]=pos[i+1]; out[i+2]=pos[i+2];
    out[i+3]=-pos[i+6]; out[i+4]=pos[i+7]; out[i+5]=pos[i+8];
    out[i+6]=-pos[i+3]; out[i+7]=pos[i+4]; out[i+8]=pos[i+5];
  }
  return out;
}
function translateXY(pos, dx, dy) {
  const out = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) { out[i]=pos[i]+dx; out[i+1]=pos[i+1]+dy; out[i+2]=pos[i+2]; }
  return out;
}
function exportPos() { // v0.10.0: the standalone's exportSTL(), returning the copies and the name
  if (!lastPos) return null;
  const P = lastP;
  const qty = +$("qty").value, mirror = $("mirrorCopy").checked;
  const bedW = Math.max(30,+$("bedW").value||220), bedD = Math.max(30,+$("bedD").value||220);
  const bb = bboxOf(lastPos);
  const sizeX = (bb.max[0]-bb.min[0])+8, sizeY = (bb.max[1]-bb.min[1])+8;
  const cols = Math.max(1, Math.floor(bedW/sizeX));
  const copies = [];
  for (let i = 0; i < qty; i++) copies.push({ idx:i, mirror:false });
  if (mirror) for (let i = 0; i < qty; i++) copies.push({ idx:i, mirror:true });
  const parts = copies.map((c,k) => {
    let p = c.mirror ? mirrorX(lastPos) : lastPos;
    const col = k % cols, row = Math.floor(k/cols);
    const b2 = bboxOf(p);
    return translateXY(p, col*sizeX - b2.min[0], row*sizeY - b2.min[1]);
  });
  const rows = Math.ceil(copies.length/cols);
  if (rows*sizeY > bedD*3) { /* informational only, still exports, just may not all fit one plate */ }
  const total = new Float32Array(parts.reduce((s,p)=>s+p.length,0));
  let off = 0; for (const p of parts) { total.set(p, off); off += p.length; }
  const shapeTag = P.shaftShape;
  const name = `link_${shapeTag}_${Math.round(P.shaftD*10)/10}mm_${Math.round(readLength(P))}mm${qty>1?"_x"+copies.length:""}.stl`;
  return { pos: total, name };
}
function exportSTL() { const r = exportPos(); if (!r) return; const nm = K.name(r.name); K.download(K.stl(r.pos, nm), nm, "model/stl"); } // v0.10.0
function readLength(P) {
  const headTotalA = P.transLen_A+P.headLen_A, headTotalB = P.transLen_B+P.headLen_B;
  return headTotalA + P.segLen.reduce((a,b)=>a+b,0) + headTotalB;
}

/* ---------- viewport: v0.10.0 (fold-in), the shared viewport replaces the standalone's own Three.js view ---------- */
let lastCenter = [0,0,0];
function setMesh(pos) {
  const bb = bboxOf(pos);
  const center = [(bb.min[0]+bb.max[0])/2, (bb.min[1]+bb.max[1])/2, (bb.min[2]+bb.max[2])/2];
  lastCenter = center;
  const radius = Math.max(5, Math.hypot(bb.max[0]-center[0], bb.max[1]-center[1], bb.max[2]-center[2]));
  K.show([{ pos, color: 0x2E9BD6, part: "link" }]);
  return radius;
}

/* ---------- plan / bend chart ---------- */
function drawPlan(P) {
  const c = $("planc"), x = c.getContext("2d"), W = c.width, H = c.height;
  x.clearRect(0,0,W,H);
  const headTotalA = P.transLen_A+P.headLen_A, headTotalB = P.transLen_B+P.headLen_B;
  let heading = 0, px = 0, py = 0;
  const pts = [{ x:px, y:py }];
  const segs = [{ len: headTotalA, head:true }];
  for (let i = 0; i < P.segLen.length; i++) {
    segs.push({ len: P.segLen[i], head:false, bendAfter: (i < P._bendCount) ? P.bendDeg[i] : null, azAfter: (i < P._bendCount) ? P.bendAz[i] : null });
  }
  segs.push({ len: headTotalB, head:true });
  const marks = [];
  for (const s of segs) {
    px += s.len*Math.cos(heading); py += s.len*Math.sin(heading);
    pts.push({ x:px, y:py, head:s.head, len:s.len });
    if (s.bendAfter != null) {
      const az = s.azAfter;
      const sign = (az > 45 && az < 315) ? (az < 180 ? 1 : -1) : 1;
      marks.push({ x:px, y:py, deg:s.bendAfter });
      heading += sign*s.bendAfter*Math.PI/180;
    }
  }
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  for (const p of pts) { minX=Math.min(minX,p.x); maxX=Math.max(maxX,p.x); minY=Math.min(minY,p.y); maxY=Math.max(maxY,p.y); }
  const pad = 46;
  const sx = (W-2*pad)/Math.max(1,maxX-minX), sy = (H-2*pad-18)/Math.max(1,maxY-minY);
  const s = Math.min(sx, sy, 3.2);
  const ox = W/2 - (minX+maxX)/2*s, oy = H/2 - (minY+maxY)/2*s - 6;
  const X = p => ox + p.x*s, Y = p => oy - p.y*s;

  x.lineWidth = 1;
  x.strokeStyle = "#22323C";
  x.beginPath(); x.moveTo(20,H-16); x.lineTo(W-20,H-16); x.stroke();

  x.lineWidth = 3; x.lineCap = "round";
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i-1], b = pts[i];
    x.strokeStyle = b.head ? "#7A929E" : "#35A7E0";
    x.beginPath(); x.moveTo(X(a),Y(a)); x.lineTo(X(b),Y(b)); x.stroke();
    if (!b.head && b.len > 0) {
      x.fillStyle = "#7A929E"; x.font = "9.5px IBM Plex Mono,monospace"; x.textAlign="center";
      const mx=(X(a)+X(b))/2, my=(Y(a)+Y(b))/2;
      x.fillText(b.len.toFixed(0)+"mm", mx, my-7);
    }
  }
  x.fillStyle = "#E9A13B";
  for (const m of marks) {
    x.beginPath(); x.arc(X(m), Y(m), 3, 0, Math.PI*2); x.fill();
    x.fillStyle = "#E9A13B"; x.font = "9.5px IBM Plex Mono,monospace"; x.textAlign="center";
    x.fillText(m.deg.toFixed(0)+"°", X(m), Y(m)-9);
    x.fillStyle = "#E9A13B";
  }
  x.fillStyle = "#DEE9EF"; x.font="10px IBM Plex Mono,monospace"; x.textAlign="left";
  x.fillText("A", X(pts[0])-3, Y(pts[0])+16);
  x.textAlign = "right";
  x.fillText("B", X(pts[pts.length-1])+3, Y(pts[pts.length-1])+16);
}

/* ---------- validation + metrics + master update ---------- */
let lastPos = null, lastP = null, lastRadius = 0, hasFit = false;

function update() {
  // shape-dependent rows / bend visibility / az-custom visibility first
  updateShapeRows($("shaftShape").value);
  renderBendVisibility();
  for (let i = 1; i <= 4; i++) {
    const show = $("bend"+i+"Az").value === "custom";
    $("bend"+i+"AzCustom").style.display = show ? "" : "none";
  }

  const P = readP();
  lastP = P;
  $("rowCC").style.display = $("rowAllow").style.display = P._lenMode === "cc" ? "" : "none"; // v0.43.0

  // live value readouts
  $("bend1DegV").textContent = $("bend1Deg").value; $("bend2DegV").textContent = $("bend2Deg").value;
  $("bend3DegV").textContent = $("bend3Deg").value; $("bend4DegV").textContent = $("bend4Deg").value;
  $("shaftDV").textContent = (+$("shaftD").value).toFixed(1);
  $("flatFracV").textContent = Math.round(+$("flatFrac").value*100)+"%";
  $("tearSharpV").textContent = (+$("tearSharp").value).toFixed(1);
  $("tearPointV").textContent = $("tearPoint").value+"°";
  $("ellipseAspectV").textContent = (+$("ellipseAspect").value).toFixed(2);
  $("triAmpV").textContent = Math.round(+$("triAmp").value*100)+"%";
  $("triPhaseV").textContent = $("triPhase").value+"°";
  $("sqRoundNV").textContent = (+$("sqRoundN").value).toFixed(1);
  $("headDV").textContent=(+$("headD").value).toFixed(1); $("headLenV").textContent=(+$("headLen").value).toFixed(1); $("transLenV").textContent=(+$("transLen").value).toFixed(1);
  $("holeDV").textContent=(+$("holeD").value).toFixed(1); $("holeDepthV").textContent=(+$("holeDepth").value).toFixed(1);
  $("headDAV").textContent=(+$("headDA").value).toFixed(1); $("headLenAV").textContent=(+$("headLenA").value).toFixed(1); $("transLenAV").textContent=(+$("transLenA").value).toFixed(1);
  $("holeDAV").textContent=(+$("holeDA").value).toFixed(1); $("holeDepthAV").textContent=(+$("holeDepthA").value).toFixed(1);
  $("headDBV").textContent=(+$("headDB").value).toFixed(1); $("headLenBV").textContent=(+$("headLenB").value).toFixed(1); $("transLenBV").textContent=(+$("transLenB").value).toFixed(1);
  $("holeDBV").textContent=(+$("holeDB").value).toFixed(1); $("holeDepthBV").textContent=(+$("holeDepthB").value).toFixed(1);
  $("qtyV").textContent = $("qty").value;
  $("hudpat").textContent = (SHAPES[P.shaftShape]||{}).label || P.shaftShape;

  $("holeD").disabled = false;

  let pos, meta;
  try {
    const built = buildLinkMesh(P);
    pos = built.pos; meta = built.meta;
  } catch (e) {
    $("note").className = "bad";
    $("note").textContent = "Couldn't build this geometry, " + e.message + ". Adjust a value above.";
    console.error(e);
    return;
  }
  lastPos = pos;

  // 3D preview is best-effort — a blocked/offline CDN load (initGL already
  // failed and logged once) must never take the metrics/plan/export pipeline
  // down with it, since none of that actually depends on THREE.
  { // v0.10.0: the shared viewport (it handles a failed WebGL itself)
    try {
      const radius = setMesh(pos);
      lastRadius = radius;
      if (!hasFit) { K.refit(); hasFit = true; }
    } catch (e) { console.error("preview update failed:", e); }
  }
  drawPlan(P);

  // ---- metrics ----
  const overallLen = readLength(P);
  const chord = len3v(meta.tipA_pos, meta.tipB_pos);
  const wallA = meta.headMinRA - meta.holeD_A_eff/2, wallB = meta.headMinRB - meta.holeD_B_eff/2;
  const minWall = Math.min(wallA, wallB);

  $("mLen").innerHTML = overallLen.toFixed(1)+'<span class="u">mm</span>';
  $("mChord").innerHTML = chord.toFixed(1)+'<span class="u">mm</span>';
  $("mWall").innerHTML = minWall.toFixed(2)+'<span class="u">mm</span>';
  $("mTri").textContent = (pos.length/9).toLocaleString();

  // bend clearance heuristic: does each segment give the miter enough room?
  const shaftR = P.shaftD/2;
  let tight = false;
  for (let i = 0; i < P._bendCount; i++) {
    const req = shaftR*Math.tan(P.bendDeg[i]*Math.PI/360)*1.15;
    const a = P.segLen[i], b = P.segLen[i+1];
    if (a < req || b < req) tight = true;
  }
  $("mBend").textContent = P._bendCount===0 ? "N/A" : (tight ? "TIGHT" : "OK");
  $("mBend").parentElement.className = "m" + (tight ? " warn" : (P._bendCount>0 ? " ok" : ""));
  $("mWall").parentElement.className = "m" + (minWall<1.0 ? " bad" : minWall<1.6 ? " warn" : " ok");

  // ---- status note (worst first) ----
  let note = "", cls = "ok";
  const depthClampedA = Math.abs(meta.holeDepth_A_eff - P.holeDepth_A) > 0.05;
  const depthClampedB = Math.abs(meta.holeDepth_B_eff - P.holeDepth_B) > 0.05;
  const holeClampedA = Math.abs(meta.holeD_A_eff - P.holeD_A) > 0.05;
  const holeClampedB = Math.abs(meta.holeD_B_eff - P.holeD_B) > 0.05;

  const totalClamped = P._requestedTotal != null && Math.abs(P._requestedTotal - overallLen) > 1;

  const span = P._requestedCC != null ? ballSpan(P) : null; // v0.43.0
  if (minWall < 1.0) {
    cls = "bad";
    note = `Bore wall is only ${minWall.toFixed(2)}mm, raise head diameter or drop bore diameter, or it'll blow through the wall.`;
  } else if (totalClamped) {
    cls = "warn";
    note = `${P._requestedTotal}mm requested is too short for these head sizes, built at the minimum feasible ${overallLen.toFixed(0)}mm instead. Raise Overall length or shrink the heads.`;
  } else if (span != null && Math.abs(P._requestedCC - span) > 0.5) {
    cls = "warn";
    note = `${P._requestedCC} mm centre to centre is too short for these head sizes and rod ends; this link comes out at ${span.toFixed(1)} mm. Raise it or shrink the heads.`;
  } else if (holeClampedA || holeClampedB) {
    cls = "warn";
    note = `Bore diameter was trimmed to fit inside the head at ${holeClampedA&&holeClampedB?"both ends":holeClampedA?"end A":"end B"}, widen the head or shrink the bore to match what you asked for.`;
  } else if (depthClampedA || depthClampedB) {
    cls = "warn";
    note = `Bore depth was capped by head length at ${depthClampedA&&depthClampedB?"both ends":depthClampedA?"end A":"end B"}, grow that head length for more thread engagement.`;
  } else if (tight) {
    cls = "warn";
    note = `At least one segment is short for its bend angle, the miter may pinch or self-intersect there. Lengthen the segment or ease the angle.`;
  } else if (minWall < 1.6) {
    cls = "warn";
    note = `Bore wall is ${minWall.toFixed(2)}mm, a bit thin for repeated flex, consider a bigger head or smaller bore.`;
  } else {
    note = dockNote([`${(SHAPES[P.shaftShape]||{}).label||P.shaftShape} shaft`, `${P._bendCount} bend${P._bendCount!==1?"s":""}`, `${overallLen.toFixed(0)} mm overall`, span != null ? `${span.toFixed(1)} mm centre to centre` : null, `bore wall ${minWall.toFixed(1)} mm`]); // v0.31.0 (Unslop D1)
  }
  $("note").className = cls; $("note").textContent = note;
}

/* ---------- presets ---------- */
function applyRodPreset(i) {
  const r = ROD_PRESETS[i]; if (!r || !r.set) return;
  const s = r.set;
  $("shaftD").value = s.shaftD;
  $("headD").value = s.headD; $("headLen").value = s.headLen; $("transLen").value = s.transLen;
  $("holeD").value = s.holeD; $("holeDepth").value = s.holeDepth;
  update();
}
function applyLinkTemplate(i) {
  const t = LINK_TEMPLATES[i-1]; if (!t) return;
  const s = t.set;
  if (s.rodPreset != null) { $("rodPreset").value = s.rodPreset; applyRodPreset(s.rodPreset); }
  $("lenMode").value = s.lenMode;
  if (s.lenMode === "total") { $("totalLen").value = s.totalLen; }
  $("bendCount").value = s.bendCount;
  for (let i = 1; i <= 4; i++) {
    const b = s.bends && s.bends[i-1];
    if (b) { $("bend"+i+"Deg").value = b.deg;
      const azOpt = [0,90,180,270].includes(b.az) ? String(b.az) : "custom";
      $("bend"+i+"Az").value = azOpt; if (azOpt==="custom") $("bend"+i+"AzCustom").value = b.az;
    }
  }
  if (s.lenMode === "explicit" && s.segLens) {
    const n = s.bendCount;
    if (n===0) $("segLastLen").value = s.segLens[0];
    else {
      $("seg0Len").value = s.segLens[0];
      if (n>=2) $("seg1Len").value = s.segLens[1];
      if (n>=3) $("seg2Len").value = s.segLens[2];
      if (n>=4) $("seg3Len").value = s.segLens[3];
      $("segLastLen").value = s.segLens[n];
    }
  }
  $("shaftShape").value = s.shaftShape;
  if (s.shapeParams) for (const k in s.shapeParams) {
    const map = { sharp:"tearSharp", pointDeg:"tearPoint", aspect:"ellipseAspect", amp:"triAmp", phaseDeg:"triPhase", flatFrac:"flatFrac", sqN:"sqRoundN" };
    if (map[k] && $(map[k])) $(map[k]).value = s.shapeParams[k];
  }
  $("headShape").value = s.headShape;
  if (s.shaftD) $("shaftD").value = s.shaftD;
  hasFit = false;
  update();
  if (lastRadius) K.refit();
}

function initPresets() {
  const rp = $("rodPreset");
  ROD_PRESETS.forEach((r,i)=>rp.appendChild(new Option(r.name, i)));
  const lt = $("linkTemplate");
  lt.appendChild(new Option("— pick a template —", 0));
  LINK_TEMPLATES.forEach((t,i)=>{ const o = new Option(t.name, i+1); o.title = t.desc; lt.appendChild(o); });

  const ss = $("shaftShape");
  Object.keys(SHAPES).forEach(k=>ss.appendChild(new Option(SHAPES[k].label, k)));

  ["holePreset","holePresetA","holePresetB"].forEach(id=>{
    const sel = $(id);
    THREAD_SIZES.forEach((t,i)=>{ const o=new Option(t.label,i); if(t.d==null) o.title="Leaves the bore diameter as-is"; sel.appendChild(o); });
    sel.value = 1; // M4 default
  });

  rp.addEventListener("change", ()=>{ applyRodPreset(+rp.value); K.persist(); });
  lt.addEventListener("change", ()=>{ applyLinkTemplate(+lt.value); K.persist(); });
  $("holePreset").addEventListener("change", ()=>{ const t=THREAD_SIZES[+$("holePreset").value]; if(t&&t.d!=null){$("holeD").value=t.d; update();} });
  $("holePresetA").addEventListener("change", ()=>{ const t=THREAD_SIZES[+$("holePresetA").value]; if(t&&t.d!=null){$("holeDA").value=t.d; update();} });
  $("holePresetB").addEventListener("change", ()=>{ const t=THREAD_SIZES[+$("holePresetB").value]; if(t&&t.d!=null){$("holeDB").value=t.d; update();} });
}

/* ---------- event wiring ---------- */
const LIVE_IDS = [
  "rodPreset","linkTemplate","lenMode","totalLen","ccLen","rodAllow","bendCount",
  "seg0Len","seg1Len","seg2Len","seg3Len","segLastLen",
  "bend1Deg","bend1Az","bend1AzCustom","bend2Deg","bend2Az","bend2AzCustom",
  "bend3Deg","bend3Az","bend3AzCustom","bend4Deg","bend4Az","bend4AzCustom",
  "shaftShape","shaftD","flatFrac","tearSharp","tearPoint","ellipseAspect","triAmp","triPhase","sqRoundN",
  "asymEnds","headShape","headD","headLen","transLen","holePreset","holeD","holeDepth","holeDeepMax",
  "headDA","headLenA","transLenA","holePresetA","holeDA","holeDepthA",
  "headDB","headLenB","transLenB","holePresetB","holeDB","holeDepthB",
  "holeFlute","nozzle","qty","mirrorCopy","bedW","bedD"
];
const CHECKBOX_IDS = new Set(["asymEnds","holeDeepMax","holeFlute","mirrorCopy"]);

function wireLive() {
  // v0.43.0: switching to centre to centre starts from the link as it is (this runs before the update below)
  const enter = () => { if ($("lenMode").value === "cc" && lastP && lastP._lenMode !== "cc") $("ccLen").value = +ballSpan(lastP).toFixed(1); };
  $("lenMode").addEventListener("input", enter); $("lenMode").addEventListener("change", enter);
  LIVE_IDS.forEach(id=>{
    const el = $(id); if (!el) return;
    el.addEventListener("input", ()=>{ update(); K.persist(); });
    el.addEventListener("change", ()=>{ update(); K.persist(); });
  });
}

/* ---------- unit converter (verbatim pattern) ---------- */
let cvBusy = false;
$("cvMM").addEventListener("input", ()=>{ if(cvBusy)return; cvBusy=true; const v=+$("cvMM").value; $("cvIN").value=isFinite(v)?+(v/25.4).toFixed(4):""; cvBusy=false; });
$("cvIN").addEventListener("input", ()=>{ if(cvBusy)return; cvBusy=true; const v=+$("cvIN").value; $("cvMM").value=isFinite(v)?+(v*25.4).toFixed(2):""; cvBusy=false; });

/* ---------- reset ---------- */
const DEFAULTS = {
  rodPreset:0, lenMode:"total", totalLen:90, ccLen:117.9, rodAllow:19.6, bendCount:1,
  seg0Len:45, seg1Len:45, seg2Len:30, seg3Len:30, segLastLen:45,
  bend1Deg:30, bend1Az:"0", bend1AzCustom:0,
  bend2Deg:30, bend2Az:"180", bend2AzCustom:0,
  bend3Deg:30, bend3Az:"0", bend3AzCustom:0,
  bend4Deg:30, bend4Az:"270", bend4AzCustom:0,
  shaftShape:"round", shaftD:6, flatFrac:0.22, tearSharp:1.7, tearPoint:0, ellipseAspect:0.62, triAmp:0.16, triPhase:90, sqRoundN:4.2,
  asymEnds:false, headShape:"round", headD:10, headLen:9, transLen:4, holeD:4.4, holeDepth:7, holeDeepMax:false,
  headDA:10, headLenA:9, transLenA:4, holeDA:4.4, holeDepthA:7,
  headDB:10, headLenB:9, transLenB:4, holeDB:4.4, holeDepthB:7,
  holeFlute:true, nozzle:"0.8", qty:1, mirrorCopy:false, bedW:220, bedD:220
};
function applyDefaults() {
  for (const k in DEFAULTS) {
    const el = $(k); if (!el) continue;
    if (CHECKBOX_IDS.has(k)) el.checked = !!DEFAULTS[k]; else el.value = DEFAULTS[k];
  }
  $("rodPreset").value = 0; $("linkTemplate").value = 0;
}
function doReset() { K.undoable("Reset the link to the fresh page's (6 mm round, 90 long, one 30° bend).", ()=>{ applyDefaults(); }); hasFit=false; update(); K.persist(); } // v0.10.0: with Undo
$("reset").addEventListener("click", doReset);
$("dl").addEventListener("click", exportSTL);

/* ---------- Basic / Advanced ---------- */
let basicMode = false;
function setMode(basic) {
  basicMode = basic;
  K.setMode(!basic); // v0.10.0: the tab's own pane, not the page
}
$("modeBasicBtn").addEventListener("click", ()=>{ setMode(true); K.persist(); });
$("modeAdvBtn").addEventListener("click", ()=>{ setMode(false); K.persist(); });

/* ---------- state hash persistence (no localStorage — see Insert Designer) ---------- */
const PERSIST_IDS = LIVE_IDS.slice();
function serializeConfig() {
  const o = {};
  for (const id of PERSIST_IDS) { const el=$(id); if(!el) continue;
    if ((id === "ccLen" || id === "rodAllow") && $("lenMode").value !== "cc") continue; // v0.43.0: only when used, so earlier links keep their tag
    o[id] = CHECKBOX_IDS.has(id)?el.checked:el.value; }
  o._mode = basicMode ? "basic" : "advanced";
  return o;
}
function applyConfig(o) {
  for (const id of PERSIST_IDS) {
    if (!(id in o)) continue;
    const el = $(id); if (!el) continue;
    if (CHECKBOX_IDS.has(id)) el.checked = !!o[id]; else el.value = o[id];
  }
  setMode(o._mode === "basic");
}
// v0.10.0: the set's link keeps these settings (Shell); the tooltips are the shell's

/* ---------- boot: v0.10.0, inside the shell ---------- */
const looksLike = o => !!o && typeof o === "object" && !Array.isArray(o) && "shaftD" in o && ("bendCount" in o || "linkTemplate" in o);
function getState() { return serializeConfig(); }
function designState() { const o = serializeConfig(); delete o._mode; return o; }
function applyState(o) {
  if (!looksLike(o)) return false;
  applyDefaults(); applyConfig(o);
  if (K.booted()) { K.quiet(); hasFit = false; update(); K.persist(); }
  return true;
}
/* v0.43.0: a length from the Link geometry tab. The shape stays as it is, except that a link nobody has touched becomes straight */
function receive(o) {
  K.undoable(() => `${o.name} link from Link geometry: ${o.cc} mm centre to centre, ${readLength(lastP).toFixed(1)} mm printed${lastP._bendCount ? `, ${lastP._bendCount} bend${lastP._bendCount > 1 ? "s" : ""} kept` : ", straight"}.`, () => {
    const d = designState(), untouched = Object.keys(d).every(k => /^seg/.test(k) || String(d[k]) === String(DEFAULTS[k]) || (k === "linkTemplate" && +d[k] === 0) || /^holePreset/.test(k));
    if (untouched) $("bendCount").value = 0;
    $("lenMode").value = "cc"; $("ccLen").value = o.cc; $("rodAllow").value = o.allow;
    hasFit = false; update();
  });
  K.persist();
}
function files(namesOnly) { const r = exportPos(); if (!r) return []; const nm = K.name(r.name); return [{ name: nm, data: namesOnly ? null : K.stl(r.pos, nm), part: "links", kind: "link" }]; }
function bomLines() {
  if (!lastP) return []; const P = lastP, f = files(true)[0], qty = +$("qty").value, n = qty * ($("mirrorCopy").checked ? 2 : 1);
  return [`  Link ${K.tag()}: ${(SHAPES[P.shaftShape]||{}).label||P.shaftShape} Ø${P.shaftD} shaft, ${P._bendCount} bend${P._bendCount!==1?"s":""}, ${Math.round(readLength(P))} mm overall${n > 1 ? ` × ${n}` : ""}`,
    `      ${f.name}  (laid flat on the bed as exported)`,
    `      Rod ends: Ø${P.holeD_A} × ${P.holeDepth_A} (end A), Ø${P.holeD_B} × ${P.holeDepth_B} (end B)`].concat(P._requestedCC != null ? [`      ${ballSpan(P).toFixed(1)} mm rod-end center to center, with ${allowOf()} mm from each printed end to its ball`] : []); // file text
}
function exportFile(kind) { const fs = files(false); if (!fs.length) return null; if (kind === "zip") return K.zip(fs, bomLines(), "Links"); return K.download(fs[0].data, fs[0].name, "model/stl"); }
// v0.10.0: for the tests (the same P built here and in the frozen standalone)
function testBuild(P) { return buildLinkMesh(P).pos; }
function boot(state) {
  K.wire();
  // v0.10.0: no Fit view button: the shared viewport frames the link on each change of tab (and Dimensions / the view keys)
  initPresets();
  wireLive();
  applyDefaults();
  if (!(state && looksLike(state))) setMode(false); else applyConfig(state);
  renderBendVisibility();
  update(); K.boot(); K.after();
}
