/* Ray casting against triangle soups, for inside/outside tests on closed meshes. */
function makeRayIndex(pos, axis, cell) {
  cell = cell || 1;
  const b = (axis + 1) % 3, c = (axis + 2) % 3, grid = new Map(), tris = pos.length / 9;
  for (let t = 0; t < tris; t++) {
    let b0 = Infinity, b1 = -Infinity, c0 = Infinity, c1 = -Infinity;
    for (let k = 0; k < 3; k++) { const o = t * 9 + k * 3; b0 = Math.min(b0, pos[o + b]); b1 = Math.max(b1, pos[o + b]); c0 = Math.min(c0, pos[o + c]); c1 = Math.max(c1, pos[o + c]); }
    for (let i = Math.floor(b0 / cell); i <= Math.floor(b1 / cell); i++) for (let j = Math.floor(c0 / cell); j <= Math.floor(c1 / cell); j++) {
      const key = i + "," + j; let a = grid.get(key); if (!a) grid.set(key, a = []); a.push(t);
    }
  }
  /* crossings of the ray from p toward +axis */
  function hits(p) {
    const pb = p[b] + 1.234567e-7, pc = p[c] + 2.345671e-7, pa = p[axis];
    const list = grid.get(Math.floor(pb / cell) + "," + Math.floor(pc / cell)) || [];
    const out = [];
    for (const t of list) {
      const o = t * 9;
      const B = [pos[o + b], pos[o + 3 + b], pos[o + 6 + b]], C = [pos[o + c], pos[o + 3 + c], pos[o + 6 + c]], A = [pos[o + axis], pos[o + 3 + axis], pos[o + 6 + axis]];
      const d = (B[1] - B[0]) * (C[2] - C[0]) - (B[2] - B[0]) * (C[1] - C[0]);
      if (Math.abs(d) < 1e-14) continue;
      const u = ((pb - B[0]) * (C[2] - C[0]) - (B[2] - B[0]) * (pc - C[0])) / d, v = ((B[1] - B[0]) * (pc - C[0]) - (pb - B[0]) * (C[1] - C[0])) / d;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const at = A[0] + u * (A[1] - A[0]) + v * (A[2] - A[0]);
      if (at > pa) out.push(at);
    }
    return out.sort((x, y) => x - y);
  }
  return { hits, inside: p => hits(p).length % 2 === 1 };
}
function segDist(ax, ay, bx, by, px, py) { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy; let t = L > 0 ? ((px - ax) * dx + (py - ay) * dy) / L : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(ax + t * dx - px, ay + t * dy - py); }
function polyEdgeDist(poly, x, y) { let d = Infinity; for (let i = 0; i < poly.length; i++) { const a = poly[i], q = poly[(i + 1) % poly.length]; d = Math.min(d, segDist(a[0], a[1], q[0], q[1], x, y)); } return d; }
function inPoly(poly, x, y) { let w = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], q = poly[j]; if ((a[1] > y) !== (q[1] > y) && x < (q[0] - a[0]) * (y - a[1]) / (q[1] - a[1]) + a[0]) w = !w; } return w; }
module.exports = { makeRayIndex, segDist, polyEdgeDist, inPoly };
