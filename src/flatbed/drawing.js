// drawing.js — dimensioned orthographic drawings (side, top, rear) in true mm.
// v0.6.4: the views are built once as a display list (drawViews: rect / line / tube / circle / poly / text / dim items in
// a view frame, u right, v up, mm). drawingSVG serialises it for the Drawing tab (same SVG as before, byte for byte) and
// the measurement PDF (pdf.js) draws the same list on paper. bedViews adds the 1:1 deck views for the PDF.
import { GROUPS } from './assemble.js';

function hull2(pts) { // Andrew monotone chain
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (p.length < 3) return p;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
const f1 = (v) => (Math.abs(v - Math.round(v)) < 0.05 ? Math.round(v).toString() : v.toFixed(1));

// A dimension's geometry (shared by the SVG and the PDF): extension lines, the dimension line and the label anchor.
export function dimGeom(o) {
  const { a0, b0, a1, b1, off } = o;
  const dx = a1 - a0, dy = b1 - b0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  const A = [a0 + nx * off, b0 + ny * off], B = [a1 + nx * off, b1 + ny * off];
  const mx = (A[0] + B[0]) / 2 + nx * 3.5, my = (A[1] + B[1]) / 2 + ny * 3.5;
  const ang = (Math.atan2(-dy, dx) * 180) / Math.PI; const rot = Math.abs(ang) > 90 ? ang + 180 : ang;
  return { nx, ny, A, B, mx, my, rot, len: L };
}
// One display-list item as SVG element strings (exactly what drawingSVG wrote before v0.6.4).
function svgEls(o) {
  switch (o.t) {
    case 'rect': return [`<rect x="${Math.min(o.a0, o.a1)}" y="${-Math.max(o.b0, o.b1)}" width="${Math.abs(o.a1 - o.a0)}" height="${Math.abs(o.b1 - o.b0)}" class="${o.cls}"/>`];
    case 'line': return [`<line x1="${o.a0}" y1="${-o.b0}" x2="${o.a1}" y2="${-o.b1}" class="${o.cls}"/>`];
    case 'tube': return [`<line x1="${o.a0}" y1="${-o.b0}" x2="${o.a1}" y2="${-o.b1}" class="${o.cls}" stroke-width="${o.w}"/>`];
    case 'circle': return [`<circle cx="${o.a}" cy="${-o.b}" r="${o.r}" class="${o.cls}"/>`];
    case 'poly': return [`<polygon points="${o.pts.map((p) => `${p[0].toFixed(2)},${(-p[1]).toFixed(2)}`).join(' ')}" class="${o.cls}"/>`];
    case 'text': return [`<text x="${o.a}" y="${-o.b}" class="${o.cls}" text-anchor="${o.anchor}">${o.s}</text>`];
    case 'dim': {
      const { a0, b0, a1, b1, cls, label } = o, { nx, ny, A, B, mx, my, rot } = dimGeom(o);
      return [`<line x1="${a0}" y1="${-b0}" x2="${A[0] + nx * 2}" y2="${-(A[1] + ny * 2)}" class="ext"/>`,
        `<line x1="${a1}" y1="${-b1}" x2="${B[0] + nx * 2}" y2="${-(B[1] + ny * 2)}" class="ext"/>`,
        `<line x1="${A[0]}" y1="${-A[1]}" x2="${B[0]}" y2="${-B[1]}" class="dim ${cls}" marker-start="url(#ar)" marker-end="url(#ar)"/>`,
        `<text x="${mx}" y="${-my}" class="dimt ${cls}" text-anchor="middle" transform="rotate(${rot} ${mx} ${-my})">${label}</text>`];
    }
    default: return [];
  }
}
// The drawing API a view's draw function gets: every call appends one display-list item.
function viewApi(items) {
  return {
    rect: (a0, a1, b0, b1, cls) => items.push({ t: 'rect', a0, a1, b0, b1, cls }),
    line: (a0, b0, a1, b1, cls) => items.push({ t: 'line', a0, b0, a1, b1, cls }),
    tube: (a0, b0, a1, b1, w, cls) => items.push({ t: 'tube', a0, b0, a1, b1, w, cls }),
    circle: (a, b, r, cls) => items.push({ t: 'circle', a, b, r, cls }),
    poly: (pts, cls) => items.push({ t: 'poly', pts, cls }),
    text: (a, b, s, cls = 'lbl', anchor = 'middle') => items.push({ t: 'text', a, b, s, cls, anchor }),
    dim: (a0, b0, a1, b1, off, label, cls = '') => items.push({ t: 'dim', a0, b0, a1, b1, off, label, cls }), // linear dimension with extension lines, offset perpendicular
  };
}

export function drawingSVG(model, opt = {}) {
  const views = drawViews(model).map((v) => ({ ...v, els: v.items.flatMap(svgEls) }));
  const pad = 26;
  return layoutSVG(views, pad, opt);
}

// The three dimensioned views (SIDE, TOP, REAR) as display lists.
export function drawViews(model) {
  const ctx = model.ctx, d = ctx.deck, T = ctx.tire, rl = ctx.rail, cab = ctx.cab;
  const views = [];
  function view(title, u0, u1, v0, v1, draw) {
    const items = [];
    draw(viewApi(items));
    views.push({ title, u0, u1, v0, v1, items });
  }
  const groupCls = (g) => `g-${g}`;
  // weld runs as hatch marks along the joint (the drafting convention), when Welds → Show on Drawing is on
  const built = new Set(model.parts.flatMap((p) => p.seams || []));
  const weldSeams = ctx.r.weld && ctx.r.weld.on && ctx.r.weld.draw ? (model.seams || []).filter((sm) => built.has(sm.id)) : [];
  const hatch = (g, proj) => {
    for (const sm of weldSeams) {
      const P = sm.path.map(proj), n = P.length;
      if (sm.kind === 'plug') { g.circle(P[0][0], P[0][1], 1.25, 'weld'); continue; }
      for (let i = 0; i < (sm.closed ? n : n - 1); i++) {
        const a = P[i], b = P[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L < 0.4) continue;
        const k = Math.max(1, Math.round(L / 1.5)), nx = -dy / L * 0.7, ny = dx / L * 0.7;
        for (let j = 0; j <= k; j++) { const t = j / k, x = a[0] + dx * t, y = a[1] + dy * t; g.line(x - nx + dx / L * 0.35, y - ny + dy / L * 0.35, x + nx - dx / L * 0.35, y + ny - dy / L * 0.35, 'weld'); }
      }
    }
  };
  // ---------- SIDE (x right = forward, z up) ----------
  const sx0 = Math.min(d.xR - 30, -ctx.wb - T.R - 20), sx1 = Math.max(cab.backX + cab.len + 10, T.R + 20);
  const zTopAll = Math.max(cab.roofZ, ...model.features.map((f) => f.bb[5])) + 20;
  const wp = model.metrics && model.metrics.wheelPos;
  view('SIDE', sx0, sx1, wp ? -54 : -12, zTopAll, (g) => {
    g.line(sx0, 0, sx1, 0, 'ground');
    // sweep envelope (rear, left side)
    const sw = []; for (const { p, pts } of ctx.sweepPts.rear) if (p.side === 1) for (const q of pts) sw.push([q[0], q[2]]);
    g.poly(hull2(sw), 'sweep');
    for (const ax of [0, -ctx.wb]) { g.circle(ax, T.R, T.R, 'tire'); g.circle(ax, T.R + T.bump, T.R, 'tireB'); g.circle(ax, T.R, 3, 'axle'); }
    g.rect(-ctx.wb - 40, 70, rl.bot, rl.top, 'rail');
    if (cab.show) { g.rect(cab.backX, cab.backX + cab.len, cab.rockerZ, cab.roofZ, 'cab'); g.rect(cab.backX + 4, cab.backX + Math.min(40, cab.len / 3), cab.winBot, cab.winTop, 'cabwin'); g.text(cab.backX + cab.len / 2, cab.rockerZ + 8, 'cab', 'lbl muted'); }
    for (const f of model.features) {
      const [x0, x1, , , z0, z1] = f.bb;
      if (f.kind === 'hole' || f.kind === 'cut') continue;
      if (f.kind === 'tube') { g.tube(f.seg[0][0], f.seg[0][2], f.seg[1][0], f.seg[1][2], f.od, 'cageT'); continue; }
      if (f.round && f.round.cz != null && f.round.r) { g.circle(f.round.cx, f.round.cz, f.round.r, groupCls(f.group) + ' round'); continue; }
      g.rect(x0, x1, z0, z1, groupCls(f.group) + (f.kind === 'under' ? ' under' : ''));
    }
    // v0.6.2: every bracket hole position (saddle cheeks, frame tabs)
    if (ctx.adj && ctx.adj.on) {
      const aj = ctx.adj, seated = ctx.mnt.seated && ctx.tab, xs = seated ? ctx.tab.holes : ctx.mnt.stations, z0 = seated ? rl.top - ctx.tab.drop : ctx.mnt.boltZ, hr = (seated ? ctx.tab.pilot : ctx.mnt.clearD) / 2;
      for (const X of xs) { for (const dx of aj.dxs) for (const lf of aj.lifts) g.circle(X + dx, z0 - lf, hr, 'axle'); }
      if (xs.length) { const X = Math.max(...xs); g.dim(X + Math.min(...aj.dxs), z0 + 6, X + Math.max(...aj.dxs), z0 + 6, 8, `${aj.n} holes · ${f1(aj.pitchX)} step${aj.mode === 'grid' ? ` · ${aj.rows} rows ${f1(aj.pitchZ)}` : ''}`, 'amb'); }
    }
    for (const k of ctx.keepouts) g.rect(k.c[0] - k.s[0] / 2, k.c[0] + k.s[0] / 2, k.c[2] - k.s[2] / 2, k.c[2] + k.s[2] / 2, 'ko');
    if (ctx.shk) { for (const q of ctx.shk.caps) if (q.pose === 0 && q.shift === 0 && q.side === 1) g.tube(q.a[0], q.a[2], q.b[0], q.b[2], 2 * q.r, 'shkT'); for (const q of ctx.shk.boxes) if (q.side >= 0) g.rect(q.bb[0], q.bb[1], q.bb[4], q.bb[5], 'shk'); }
    if (ctx.slider) { const sl = ctx.slider; g.rect(sl.x0, sl.x1, sl.z0, sl.zBody, 'slider'); g.text((sl.x0 + sl.x1) / 2, sl.z0 + 2, 'slider', 'lbl sl', 'middle'); }
    // breakover (v0.6): both tire tangents through the limiting point
    const bo = model.metrics.breakover;
    if (bo && bo.at && bo.angle < 179.9) {
      const P = bo.at;
      if (bo.rear < 89.99) g.line(P[0], P[2], P[0] - P[2] / Math.tan((bo.rear * Math.PI) / 180), 0, 'bo');
      if (bo.front < 89.99) g.line(P[0], P[2], P[0] + P[2] / Math.tan((bo.front * Math.PI) / 180), 0, 'bo');
      g.text(P[0], P[2] + 4, `breakover ${bo.angle.toFixed(1)}°`, 'lbl bo', 'middle');
    }
    // departure line
    const dep = model.metrics.departure, P = model.metrics.depAt;
    if (P && dep < 89.99) { const t = (dep * Math.PI) / 180; const xg = P[0] + P[2] / Math.tan(t); g.line(P[0], P[2], xg, 0, 'dep'); g.text(xg + 3, 3, `departure ${dep.toFixed(1)}°`, 'lbl dep', 'start'); }
    else g.text(-ctx.wb, 2 * T.R + T.bump + 6, 'departure 90° (tire-limited)', 'lbl dep', 'middle');
    // dims
    hatch(g, (q) => [q[0], q[2]]);
    g.dim(-ctx.wb, 0, 0, 0, -9, `WB ${f1(ctx.wb)}`);
    g.dim(d.xR, d.topZ, d.xF, d.topZ, zTopAll - d.topZ - 12, `deck ${f1(d.len)}`, 'sig');
    g.dim(d.xR, 0, d.xR, d.topZ, d.xR - sx0 - 8, `top z ${f1(d.topZ)}`, 'sig');
    g.dim(-ctx.wb, 2, d.xR, 2, 14, `overhang ${f1(-ctx.wb - d.xR)}`);
    const rack = model.features.find((f) => f.name === 'headache rack');
    if (rack) g.dim(rack.bb[1], d.topZ, rack.bb[1], rack.bb[5], -10, `rack ${f1(rack.bb[5] - d.topZ)}`, 'amb');
    g.dim(d.xF, cab.rockerZ - 6, cab.backX, cab.rockerZ - 6, 0, `gap ${f1(cab.gap)}`);
    // wheel position chains (v0.4): bed front | tire front | tire back | deck end | rearmost point, then the opening
    if (wp) {
      const r1 = (v) => (Math.round(v * 10 + 1e-9) / 10).toFixed(1);
      g.dim(wp.tireF, 0, wp.bedFront, 0, -26, `bed → tire ${r1(wp.bedToTire)}`, 'sig');
      g.dim(wp.tireR, 0, wp.tireF, 0, -26, `tire ${r1(wp.tireLen)}`);
      if (Math.abs(wp.tireToDeck) > 0.05) g.dim(Math.min(wp.deckEnd, wp.tireR), 0, Math.max(wp.deckEnd, wp.tireR), 0, -26, wp.tireToDeck >= 0 ? `→ deck end ${r1(wp.tireToDeck)}` : `deck ends ${r1(-wp.tireToDeck)} ahead`, 'sig');
      if (wp.rearMost != null && wp.rearMost < wp.deckEnd - 0.5) g.dim(Math.min(wp.rearMost, wp.tireR), 0, Math.max(wp.rearMost, wp.tireR), 0, -48, wp.tireToRear >= 0 ? `tire → ${wp.rearMostPart} ${r1(wp.tireToRear)}` : `${wp.rearMostPart} ${r1(-wp.tireToRear)} ahead of tire back`, 'sig');
      if (wp.openF != null) {
        g.dim(wp.openF, 0, wp.bedFront, 0, -37, `bed → opening ${r1(wp.bedToOpening)}`, 'amb');
        if (wp.openingToDeck > 0.5) g.dim(wp.deckEnd, 0, wp.openR, 0, -37, `opening → end ${r1(wp.openingToDeck)}`, 'amb');
      }
    }
  });
  // ---------- TOP (x right, y up) ----------
  const yMax = Math.max(T.trackHalf + T.W / 2 + 10, d.half + 30);
  view('TOP', sx0, sx1, -yMax, yMax, (g) => {
    for (const s of [1, -1]) {
      g.rect(-ctx.wb - 40, 70, s * (rl.inside / 2), s * (rl.inside / 2 + rl.t), 'rail');
      for (const ax of [0, -ctx.wb]) g.rect(ax - T.R, ax + T.R, s * (T.trackHalf - T.W / 2), s * (T.trackHalf + T.W / 2), 'tire');
      const sw = []; for (const { p, pts } of ctx.sweepPts.rear) if (p.side === s) for (const q of pts) sw.push([q[0], q[1]]);
      g.poly(hull2(sw), 'sweep');
    }
    if (cab.show) g.rect(cab.backX, cab.backX + cab.len, -cab.w / 2, cab.w / 2, 'cab');
    const fs = model.features.slice().sort((a, b) => (a.kind === 'under' ? -1 : 0) - (b.kind === 'under' ? -1 : 0));
    for (const f of fs) {
      const [x0, x1, y0, y1] = f.bb;
      if (f.kind === 'rail') { g.rect(x0, x1, y0, y1, groupCls(f.group) + ' railo'); g.rect(x0 + f.w, x1, y0 + f.w, y1 - f.w, groupCls(f.group) + ' railo'); continue; }
      if (f.kind === 'tube') { g.tube(f.seg[0][0], f.seg[0][1], f.seg[1][0], f.seg[1][1], f.od, 'cageT'); continue; }
      g.rect(x0, x1, y0, y1, groupCls(f.group) + (f.kind === 'under' ? ' under' : '') + (f.kind === 'cut' ? ' cut' : '') + (f.kind === 'hole' ? ' hole' : ''));
    }
    for (const k of ctx.keepouts) g.rect(k.c[0] - k.s[0] / 2, k.c[0] + k.s[0] / 2, k.c[1] - k.s[1] / 2, k.c[1] + k.s[1] / 2, 'ko');
    if (ctx.shk) { for (const q of ctx.shk.caps) if (q.pose === 0 && q.shift === 0) g.tube(q.a[0], q.a[1], q.b[0], q.b[1], 2 * q.r, 'shkT'); for (const q of ctx.shk.boxes) g.rect(q.bb[0], q.bb[1], q.bb[2], q.bb[3], 'shk'); }
    if (ctx.slider) for (const b of ctx.slider.boxes) g.rect(b.bb[0], b.bb[1], b.bb[2], b.bb[3], 'slider');
    g.dim(d.xR, -d.half, d.xR, d.half, d.xR - sx0 - 10, `width ${f1(d.w)}`, 'sig');
    g.dim(cab.backX + 20, -rl.inside / 2, cab.backX + 20, rl.inside / 2, 0, `rails ${f1(rl.inside)} in / ${f1(rl.outside)} out`);
    g.dim(-ctx.wb, -T.trackHalf, -ctx.wb, T.trackHalf, -(T.R + 8), `track ${f1(T.trackHalf * 2)}`);
    hatch(g, (q) => [q[0], q[1]]);
  });
  // ---------- REAR (looking forward: u = −y, z up) ----------
  const rz1 = zTopAll;
  view('REAR', -yMax, yMax, -12, rz1, (g) => {
    g.line(-yMax, 0, yMax, 0, 'ground');
    for (const s of [1, -1]) {
      for (const { p, pts } of ctx.sweepPts.rear) { if (p.side !== s || p.yaw) continue; const pp = pts.map((q) => [-q[1], q[2]]); g.poly(hull2(pp), p.name === 'static' ? 'tire' : p.name === 'bump' ? 'tireB' : 'sweep'); }
      g.rect(-s * rl.inside / 2, -s * (rl.inside / 2 + rl.t), rl.bot, rl.top, 'rail');
    }
    const fs = model.features.filter((f) => f.kind !== 'hole');
    for (const f of fs) {
      const [, , y0, y1, z0, z1] = f.bb; if (f.kind === 'cut') continue;
      if (f.kind === 'tube') { g.tube(-f.seg[0][1], f.seg[0][2], -f.seg[1][1], f.seg[1][2], f.od, 'cageT'); continue; }
      if (f.poly) { g.poly(f.poly.map((q) => [-q[0], q[1]]), groupCls(f.group)); continue; } // shaped rack corners
      g.rect(-y1, -y0, z0, z1, groupCls(f.group) + (f.kind === 'under' ? ' under' : ''));
    }
    if (cab.show) g.rect(-cab.w / 2, cab.w / 2, cab.rockerZ, cab.roofZ, 'cab');
    g.dim(-d.half, d.topZ, d.half, d.topZ, rz1 - d.topZ - 14, `deck ${f1(d.w)}`, 'sig');
    for (const z of ctx.zones) if (z.needed && z.side === 1) g.dim(-z.yIn, d.topZ, -d.half, d.topZ, -(d.topZ - d.under) - 10, `tub ${f1(d.half - z.yIn)}`, 'amb');
    hatch(g, (q) => [-q[1], q[2]]);
  });
  return views;
}

function layoutSVG(views, pad, opt) {
  // ---------- layout: side on top, top + rear below ----------
  const gapV = 34; let y = pad; const blocks = [];
  const sv = views[0], tv = views[1], rv = views[2];
  const wS = sv.u1 - sv.u0, hS = sv.v1 - sv.v0, wT = tv.u1 - tv.u0, hT = tv.v1 - tv.v0, wR = rv.u1 - rv.u0, hR = rv.v1 - rv.v0;
  const W = Math.max(wS, wT + wR + gapV) + 2 * pad;
  blocks.push({ v: sv, x: pad, y }); y += hS + gapV;
  blocks.push({ v: tv, x: pad, y }); blocks.push({ v: rv, x: pad + wT + gapV, y }); y += Math.max(hT, hR) + pad;
  const H = y + 14;
  const css = `
  .ground{stroke:#7A929E;stroke-width:.6}.rail{fill:none;stroke:#7A929E;stroke-width:.5;stroke-dasharray:3 2}
  .tire{fill:rgba(122,146,158,.10);stroke:#9FB2BC;stroke-width:.6}.tireB{fill:none;stroke:#9FB2BC;stroke-width:.4;stroke-dasharray:2 2}
  .axle{fill:#9FB2BC}.sweep{fill:rgba(224,96,75,.10);stroke:rgba(224,96,75,.6);stroke-width:.4;stroke-dasharray:1.5 1.5}
  .cab{fill:rgba(222,233,239,.05);stroke:#5d717c;stroke-width:.5;stroke-dasharray:4 2}.cabwin{fill:none;stroke:#5d717c;stroke-width:.35}
  .ko{fill:rgba(224,96,75,.18);stroke:#E0604B;stroke-width:.4}
  .shk{fill:rgba(217,142,59,.16);stroke:#D98E3B;stroke-width:.4;stroke-dasharray:2 1}
  .shkT{stroke:rgba(217,142,59,.45);stroke-linecap:round}
  .g-deck{fill:rgba(53,167,224,.16);stroke:#35A7E0;stroke-width:.5}.g-rack{fill:rgba(233,161,59,.16);stroke:#E9A13B;stroke-width:.5}
  .g-boxes{fill:rgba(91,192,138,.16);stroke:#5BC08A;stroke-width:.5}.g-mounts{fill:rgba(143,166,178,.2);stroke:#8FA6B2;stroke-width:.5}
  .g-stakes{fill:rgba(201,164,107,.16);stroke:#C9A46B;stroke-width:.5}.g-rear{fill:rgba(180,142,219,.16);stroke:#B48EDB;stroke-width:.5}
  .g-tpu{fill:rgba(75,90,99,.4);stroke:#8a9aa3;stroke-width:.5}.g-body{fill:rgba(95,193,201,.16);stroke:#5FC1C9;stroke-width:.5}.g-cage{fill:rgba(217,100,90,.16);stroke:#D9645A;stroke-width:.5}.cageT{stroke:rgba(217,100,90,.55);stroke-linecap:round;fill:none}.g-clear{fill:none;stroke:#E9A13B;stroke-width:.35;stroke-dasharray:2 1.5}
  .under{fill:none;stroke-dasharray:2.5 1.5}.railo{fill:none}.cut{fill:none;stroke-dasharray:1 1.5}.hole{fill:#0C1216}.round{fill:none}
  .dep{stroke:#E0604B;stroke-width:.5;stroke-dasharray:5 2;fill:#E0604B}.bo{stroke:#E9A13B;stroke-width:.45;stroke-dasharray:3 2;fill:none}.slider{fill:rgba(233,161,59,.08);stroke:#E9A13B;stroke-width:.35;stroke-dasharray:1.5 1}.lbl.bo,.lbl.sl{fill:#E9A13B}
  .ext{stroke:#56707D;stroke-width:.25}.dim{stroke:#B9C9D1;stroke-width:.3;fill:none}.weld{stroke:#C8CDD2;stroke-width:.25;fill:none}.dim.sig{stroke:#35A7E0}.dim.amb{stroke:#E9A13B}
  text{font-family:'IBM Plex Mono',ui-monospace,monospace}.lbl{font-size:5px;fill:#B9C9D1}.lbl.muted{fill:#5d717c}.lbl.dep{fill:#E0604B}
  .dimt{font-size:5px;fill:#DEE9EF}.dimt.sig{fill:#35A7E0}.dimt.amb{fill:#E9A13B}.vt{font-size:7px;fill:#35A7E0;letter-spacing:.8px;font-weight:600}
  .ft{font-size:4.5px;fill:#7A929E}`;
  let body = '';
  for (const b of blocks) {
    const v = b.v; const tx = b.x - v.u0, ty = b.y + v.v1;
    body += `<g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)})">${v.els.join('')}</g>`;
    body += `<text x="${b.x}" y="${b.y - 6}" class="vt">${v.title}</text>`;
  }
  // scale bar 50 mm
  body += `<g transform="translate(${W - pad - 50} ${H - 10})"><rect x="0" y="0" width="50" height="2" fill="#DEE9EF"/><rect x="0" y="0" width="25" height="2" fill="#35A7E0"/><text x="25" y="-2" class="ft" text-anchor="middle">50 mm (prints 1:1)</text></g>`;
  body += `<text x="${pad}" y="${H - 6}" class="ft">${opt.title || ''}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(1)} ${H.toFixed(1)}" width="${W.toFixed(1)}mm" height="${H.toFixed(1)}mm"><defs><marker id="ar" viewBox="0 0 6 6" refX="3" refY="3" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0,0 L6,3 L0,6 z" fill="#B9C9D1"/></marker><style>${css}</style></defs><rect width="100%" height="100%" fill="${opt.bg || '#0C1216'}"/>${body}</svg>`;
  return { svg, W, H };
}
void GROUPS;

// ---------------- v0.6.4: 1:1 views for the measurement PDF ----------------
// BED TOP (the deck and everything on it, no chassis), DRILL (the deck underside seen from below, rails, every
// vertical hole) and RAIL L / RAIL R (each rail's outside face with the holes to drill). Same display-list items as
// drawViews; u right, v up, true mm. `rep` is the measurement report (hole IDs and rail holes).
export function bedViews(model, rep) {
  const ctx = model.ctx, d = ctx.deck, rl = ctx.rail, wb = ctx.wb, views = [];
  const view = (key, title, u0, u1, v0, v1, draw, note) => { const items = []; draw(viewApi(items)); views.push({ key, title, u0, u1, v0, v1, items, note: note || '' }); };
  const holes = (rep && rep.holes) || [];
  const onDeck = (f) => f.bb[1] > d.xR - 1 && f.bb[0] < d.xF + 1 && f.bb[3] > -d.fHalf - 1 && f.bb[2] < d.fHalf + 1;
  // ruler along v = vr: ticks every 5 mm from the rear axle, numbers every 10 (u = sgn · x)
  const ruler = (g, xa, xb, vr, sgn, up) => {
    const k0 = Math.ceil((xa + wb) / 5), k1 = Math.floor((xb + wb) / 5);
    g.line(sgn * xa, vr, sgn * xb, vr, 'ruler');
    for (let k = k0; k <= k1; k++) { const x = -wb + 5 * k, L = k % 2 === 0 ? 3 : 1.6; g.line(sgn * x, vr, sgn * x, vr + (up ? L : -L), 'ruler'); if (k % 2 === 0) g.text(sgn * x, vr + (up ? 4.4 : -5.6), String(5 * k), 'rulerT', 'middle'); }
    g.text(sgn * xa, vr + (up ? 8.4 : -9.6), 'ruler: mm from the rear axle', 'rulerT', sgn > 0 ? 'start' : 'end');
  };
  const cross = (g, u, v, r) => { g.circle(u, v, r, 'holeC'); g.line(u - r - 2.5, v, u + r + 2.5, v, 'ctr'); g.line(u, v - r - 2.5, u, v + r + 2.5, 'ctr'); };
  const axleLine = (g, u, va, vb) => { g.line(u, va, u, vb, 'axleL'); g.text(u + 1, va - 3.5, 'rear axle', 'lblK', 'start'); };
  const m = 12;
  // ---------- BED TOP ----------
  view('bedTop', 'BED TOP', d.xR - m, d.xF + m, -d.fHalf - 26, d.fHalf + 14, (g) => {
    g.rect(d.xR, d.xF, -d.fHalf, d.fHalf, 'tmpl');
    for (const f of model.features) {
      if (!onDeck(f) || f.kind === 'tube') continue;
      const [x0, x1, y0, y1] = f.bb;
      if (f.kind === 'rail') { g.rect(x0, x1, y0, y1, `g-${f.group} railo`); g.rect(x0 + f.w, x1, y0 + f.w, y1 - f.w, `g-${f.group} railo`); continue; }
      if (f.kind === 'under') continue;
      g.rect(x0, x1, y0, y1, `g-${f.group}${f.kind === 'cut' ? ' cut' : ''}${f.kind === 'hole' ? ' cut' : ''}`);
    }
    for (const f of model.features) if (f.kind === 'tube' && onDeck(f)) g.tube(f.seg[0][0], f.seg[0][1], f.seg[1][0], f.seg[1][1], f.od, 'cageT');
    for (const h of holes) { const X = h.x - wb; if (h.axis === 'z') { cross(g, X, h.y, h.d / 2); g.text(X + h.d / 2 + 1, h.y + h.d / 2 + 0.6, h.id, 'hl', 'start'); } }
    if (-wb > d.xR - m && -wb < d.xF + m) axleLine(g, -wb, -d.fHalf - 4, d.fHalf + 10);
    g.dim(d.xR, d.fHalf, d.xF, d.fHalf, 6, `deck ${f1(d.len)}`, 'sig');
    g.dim(d.xF, -d.fHalf, d.xF, d.fHalf, -8, `width ${f1(d.w)}`, 'sig');
    g.text(d.xF, -d.fHalf - 23, 'FRONT (cab end) →', 'lblK', 'end');
    ruler(g, d.xR, d.xF, -d.fHalf - 12, 1, false);
  }, 'Deck top, seen from above. Hole IDs match the hole table.');
  // ---------- DRILL TEMPLATE (seen from below: y mirrored) ----------
  const yo = rl.inside / 2 + rl.t;
  view('drill', 'DRILL TEMPLATE · DECK UNDERSIDE, SEEN FROM BELOW', d.xR - m, d.xF + m, -d.fHalf - 26, d.fHalf + 14, (g) => {
    g.rect(d.xR, d.xF, -d.fHalf, d.fHalf, 'tmpl');
    for (const f of model.features) if (onDeck(f) && f.kind === 'under') { const [x0, x1, y0, y1] = f.bb; g.rect(x0, x1, -y1, -y0, `g-${f.group} under`); }
    for (const s of [1, -1]) g.rect(d.xR - 6, d.xF + 6, -s * rl.inside / 2, -s * yo, 'railT');
    g.text(d.xR - 5, -yo - 2.5, `frame rail (${f1(rl.inside)} inside, ${f1(rl.t)} thick)`, 'lblK', 'start');
    for (const h of holes) {
      const X = h.x - wb;
      if (h.axis === 'z') { cross(g, X, -h.y, h.d / 2); g.text(X + h.d / 2 + 1, -h.y - h.d / 2 - 2.2, h.id, 'hl', 'start'); }
      else if (h.axis === 'y') { const yy = -h.y; g.line(X, yy - h.depth / 2, X, yy + h.depth / 2, 'ctr'); g.circle(X, -(h.y + Math.sign(h.y) * h.depth / 2), h.d / 2, 'holeC'); g.text(X + 1.5, yy, h.id, 'hl', 'start'); }
    }
    if (-wb > d.xR - m && -wb < d.xF + m) axleLine(g, -wb, -d.fHalf - 4, d.fHalf + 10);
    g.text(d.xF, -d.fHalf - 23, 'FRONT (cab end) →', 'lblK', 'end');
    g.text(d.xR + 2, d.fHalf + 3, 'left side of the truck is at the bottom (seen from below)', 'lblK', 'start');
    ruler(g, d.xR, d.xF, -d.fHalf - 12, 1, false);
  }, 'Hold the bed upside down: this is what you see. Crosshairs = holes through or into the deck (IDs = hole table).');
  // ---------- RAIL TEMPLATES ----------
  const rh = (rep && rep.railHoles) || [];
  if (rh.length) for (const s of [1, -1]) {
    const sg = s > 0 ? -1 : 1, xa = Math.min(d.xR, ...rh.map((q) => q.x - wb)) - 15, xb = Math.max(d.xF, ...rh.map((q) => q.x - wb)) + 15;
    const ua = Math.min(sg * xa, sg * xb), ub = Math.max(sg * xa, sg * xb);
    view(s > 0 ? 'railL' : 'railR', `RAIL TEMPLATE ${s > 0 ? 'LEFT' : 'RIGHT'} · OUTSIDE FACE`, ua - 10, ub + 10, rl.bot - 32, rl.top + 18, (g) => {
      g.rect(ua, ub, rl.bot, rl.top, 'tmpl');
      g.text(ua + 2, rl.top + 1.5, `rail top (z ${f1(rl.top)})`, 'lblK', 'start');
      g.text(ua + 2, rl.bot - 4, `rail bottom · rail ${f1(rl.h)} tall`, 'lblK', 'start');
      for (const [x, lab] of [[d.xF, 'deck front'], [d.xR, 'deck end']]) { g.line(sg * x, rl.top + 1, sg * x, rl.top + 12, 'axleL'); g.text(sg * x + 1, rl.top + 9, lab, 'lblK', 'start'); }
      if (-wb >= xa && -wb <= xb) axleLine(g, sg * -wb, rl.bot - 2, rl.top + 16);
      for (const [i, q] of rh.entries()) {
        const u = sg * (q.x - wb);
        cross(g, u, q.z, q.d / 2);
        if (q.main) { g.text(u, rl.bot - 18, q.id, 'hl', 'middle'); g.text(u, rl.bot - 22,  `${f1(q.x)} · ${f1(q.below)} down`, 'rulerT', 'middle'); }
      }
      g.text(s > 0 ? ua + 2 : ub - 2, rl.bot - 28.5, s > 0 ? '← FRONT' : 'FRONT →', 'lblK', s > 0 ? 'start' : 'end');
      ruler(g, xa + 5, xb - 5, rl.bot - 7, sg, false);
      g.dim(ua, rl.top, ua, rl.bot, 6, `${f1(rl.h)}`, 'sig');
    }, `Tape it to the ${s > 0 ? 'left' : 'right'} rail, rail top on the line, and line the rear axle mark up with the axle centre. Drill Ø${f1(rh[0].d)} at each crosshair (R numbers = the rail-hole table).`);
  }
  return views;
}
