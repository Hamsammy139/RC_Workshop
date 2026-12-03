// ---- drawing.js ----
self.__ACC['drawing.js'] = (function () {
'use strict';
// drawing.js — the Drawing tab (next-steps §3.3): front, side and top views of the assembled model at true model
// size, as one SVG in millimetres. Each view is rendered (flat-shaded, painter's order, paint colors) to a PNG
// embedded at exact size, with vector dimensions in real units and model mm. Browser only (needs a canvas).
const { UNITS, toUnit, scaleLabel, APP_NAME } = self.__ACC['kernel.js'];
const { hexToRgb } = self.__ACC['viewer.js'];
const VIEWS = [
  { key: 'front', label: 'FRONT', proj: (p) => [p[1], p[2], p[0]] },   // from +X: right = +Y, up = Z, nearer = +X
  { key: 'side', label: 'SIDE', proj: (p) => [p[0], p[2], -p[1]] },    // from −Y: right = +X, up = Z
  { key: 'top', label: 'TOP', proj: (p) => [p[0], p[1], p[2]] },       // from +Z: right = +X, up = +Y
];
const LIGHT = [0.42, 0.36, 0.83];

function renderView(parts, colors, V, pxmm) {
  const tris = []; let mn = [Infinity, Infinity], mx = [-Infinity, -Infinity];
  for (const p of parts) {
    const { pos, idx } = p.mesh, col = hexToRgb(colors[p.paint] || '#9AA4AA');
    for (let t = 0; t < idx.length; t += 3) {
      const A = V.proj([pos[idx[t] * 3], pos[idx[t] * 3 + 1], pos[idx[t] * 3 + 2]]), B = V.proj([pos[idx[t + 1] * 3], pos[idx[t + 1] * 3 + 1], pos[idx[t + 1] * 3 + 2]]), C = V.proj([pos[idx[t + 2] * 3], pos[idx[t + 2] * 3 + 1], pos[idx[t + 2] * 3 + 2]]);
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      if (nz <= 0) continue; // back face (projected frame keeps orientation: view direction is −depth)
      const sh = 0.45 + 0.55 * Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
      tris.push({ A, B, C, d: (A[2] + B[2] + C[2]) / 3, c: col.map((v) => Math.round(Math.min(1, v * sh) * 255)) });
      for (const q of [A, B, C]) { mn = [Math.min(mn[0], q[0]), Math.min(mn[1], q[1])]; mx = [Math.max(mx[0], q[0]), Math.max(mx[1], q[1])]; }
    }
  }
  tris.sort((a, b) => a.d - b.d);
  const w = mx[0] - mn[0], h = mx[1] - mn[1], cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.ceil(w * pxmm)); cv.height = Math.max(1, Math.ceil(h * pxmm));
  const g = cv.getContext('2d'); g.lineJoin = 'round';
  const X = (u) => (u - mn[0]) * pxmm, Y = (v) => (mx[1] - v) * pxmm;
  for (const t of tris) {
    const c = `rgb(${t.c[0]},${t.c[1]},${t.c[2]})`;
    g.fillStyle = c; g.strokeStyle = c; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(X(t.A[0]), Y(t.A[1])); g.lineTo(X(t.B[0]), Y(t.B[1])); g.lineTo(X(t.C[0]), Y(t.C[1])); g.closePath(); g.fill(); g.stroke();
  }
  return { url: cv.toDataURL('image/png'), w, h };
}

function drawingSVG(model, opt = {}) {
  const parts = model.parts.filter((p) => opt.mount !== false || p.group !== 'mount');
  const colors = Object.fromEntries(Object.entries(model.paints).map(([k, v]) => [k, v.color]));
  const maxDim = Math.max(...model.metrics.size, 10), pxmm = Math.min(24, 2400 / maxDim);
  const u = model.units, U = UNITS[u].label, s = model.s, gap = 16, pad = 14, dimOff = 7;
  const views = VIEWS.map((V) => ({ V, r: renderView(parts, colors, V, pxmm) }));
  let x = pad; const top = pad + 10; let H = 0;
  const out = [];
  const real = (mm) => `${(+toUnit(mm / s, u).toFixed(u === 'in' ? 2 : 0))} ${U}`;
  for (const { V, r } of views) {
    const y = top;
    out.push(`<text x="${x}" y="${y - 4}" class="vl">${V.label}</text>`);
    out.push(`<image x="${x}" y="${y}" width="${r.w.toFixed(3)}" height="${r.h.toFixed(3)}" href="${r.url}" preserveAspectRatio="none"/>`);
    // width dimension below, height dimension right
    const yb = y + r.h + dimOff, xr = x + r.w + dimOff;
    out.push(`<path d="M${x} ${yb}H${x + r.w}M${x} ${yb - 2}V${yb + 2}M${x + r.w} ${yb - 2}V${yb + 2}" class="dl"/>`);
    out.push(`<text x="${x + r.w / 2}" y="${yb + 5}" class="dt">${real(r.w)} · ${r.w.toFixed(1)} mm</text>`);
    out.push(`<path d="M${xr} ${y}V${y + r.h}M${xr - 2} ${y}H${xr + 2}M${xr - 2} ${y + r.h}H${xr + 2}" class="dl"/>`);
    out.push(`<text x="${xr + 2.5}" y="${y + r.h / 2}" class="dr">${real(r.h)} · ${r.h.toFixed(1)} mm</text>`);
    x = xr + 34 + gap; H = Math.max(H, r.h + dimOff + 10);
  }
  const W = x - gap - 20 + pad, Ht = top + H + 16;
  const title = `${APP_NAME} · ${opt.title || model.module} · ${scaleLabel(model.recipe.print)} · print at 100 % to check with calipers`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W.toFixed(1)}mm" height="${Ht.toFixed(1)}mm" viewBox="0 0 ${W.toFixed(2)} ${Ht.toFixed(2)}">
<style>.vl{font:600 3.2px "IBM Plex Mono",monospace;fill:#35A7E0;letter-spacing:.3px}.dt{font:2.6px "IBM Plex Mono",monospace;fill:#555;text-anchor:middle}.dr{font:2.6px "IBM Plex Mono",monospace;fill:#555;text-anchor:start;dominant-baseline:middle}.dl{stroke:#777;stroke-width:.25;fill:none}.tt{font:2.6px "IBM Plex Mono",monospace;fill:#888}</style>
<rect width="100%" height="100%" fill="#fff"/>
${out.join('\n')}
<text x="${pad}" y="${Ht - 5}" class="tt">${title.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>
</svg>`;
}

return { drawingSVG };
})();

