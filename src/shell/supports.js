/* ============================================================================
   src/shell/supports.js, v0.36.0 (Next_Level_Roadmap_Spec.md R1.5): does a part, as exported, start anywhere in mid-air?
   SupportCheck.find(tri) takes a print-pose triangle soup (9 numbers a face, z up) and returns the flat undersides that a
   printer can't lay down without supports: [{ area, z, width, share }], biggest first.
     - a flat underside: faces within 18° of level that start more than 0.45 mm above the bed, joined where they share an edge;
     - a bridge is fine: its edge rests on walls that go down from it on most of its outline, and it is no more than 50 mm across;
     - a short ledge is fine: under 2.5 mm out from the wall that carries it, or under 60 mm² in all.
   Measured on the mesh, so it also sees what the tab's own rules don't. It needs a mesh whose faces share their edges (the
   Flatbed's unions do; parts made of overlapping shells would read as unsupported).
   ========================================================================== */
const SupportCheck = (() => {
  const LEVEL = -0.951, LIFT = 0.45, BRIDGE = 50, LEDGE = 2.5, SMALL = 60, CARRIED = 0.6;
  function find(tri) {
    const n = tri.length / 9, V = new Int32Array(n * 3); let z0 = Infinity;
    for (let i = 2; i < tri.length; i += 3) if (tri[i] < z0) z0 = tri[i];
    const down = [];
    for (let f = 0; f < n; f++) { const o = f * 9, ux = tri[o + 3] - tri[o], uy = tri[o + 4] - tri[o + 1], uz = tri[o + 5] - tri[o + 2], vx = tri[o + 6] - tri[o], vy = tri[o + 7] - tri[o + 1], vz = tri[o + 8] - tri[o + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, L = Math.hypot(nx, ny, nz);
      if (L > 1e-9 && nz / L < LEVEL && Math.max(tri[o + 2], tri[o + 5], tri[o + 8]) - z0 > LIFT) down.push([f, L / 2]); }
    if (!down.length) return [];
    // corners welded at 5 µm; every edge remembers the faces on it
    { let cap = 1; while (cap < n * 6) cap <<= 1; const slot = new Int32Array(cap).fill(-1), K = new Float64Array(n * 9); let m = 0;
      for (let i = 0; i < n * 3; i++) { const o = i * 3, x = Math.round(tri[o] * 200), y = Math.round(tri[o + 1] * 200), z = Math.round(tri[o + 2] * 200);
        let h = (Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(z | 0, 83492791)) & (cap - 1);
        for (;;) { const t = slot[h]; if (t < 0) { slot[h] = m; K[m * 3] = x; K[m * 3 + 1] = y; K[m * 3 + 2] = z; V[i] = m++; break; }
          if (K[t * 3] === x && K[t * 3 + 1] === y && K[t * 3 + 2] === z) { V[i] = t; break; } h = (h + 1) & (cap - 1); } } }
    const isDown = new Uint8Array(n), own = new Map(), ek = (a, b) => a < b ? a * 16777216 + b : b * 16777216 + a;
    down.forEach(([f]) => { isDown[f] = 1; for (let j = 0; j < 3; j++) own.set(ek(V[f * 3 + j], V[f * 3 + (j + 1) % 3]), []); });
    for (let f = 0; f < n; f++) for (let j = 0; j < 3; j++) { const e = own.get(ek(V[f * 3 + j], V[f * 3 + (j + 1) % 3])); if (e) e.push(f); }
    const up = new Map(down.map(([f]) => [f, f])), root = f => { while (up.get(f) !== f) f = up.get(f); return f; };
    own.forEach(fs => { const d = fs.filter(f => isDown[f]); for (let i = 1; i < d.length; i++) up.set(root(d[i]), root(d[0])); });
    const G = new Map();
    down.forEach(([f, a]) => { const r = root(f); let g = G.get(r); if (!g) G.set(r, g = { area: 0, z: Infinity, held: 0, free: 0, pts: [], walls: [] }); g.area += a;
      for (let j = 0; j < 3; j++) { const o = f * 9 + j * 3, q = f * 9 + ((j + 1) % 3) * 3, z = tri[o + 2]; g.z = Math.min(g.z, z - z0); g.pts.push(tri[o], tri[o + 1]);
        const fs = own.get(ek(V[f * 3 + j], V[f * 3 + (j + 1) % 3])); if (fs.some(h => h !== f && isDown[h])) continue; // inside the region
        const len = Math.hypot(tri[q] - tri[o], tri[q + 1] - tri[o + 1]), zm = Math.min(z, tri[q + 2]);
        // carried when the face on the other side goes down from this edge
        const held = fs.some(h => h !== f && Math.min(tri[h * 9 + 2], tri[h * 9 + 5], tri[h * 9 + 8]) < zm - 0.05);
        if (held) { g.held += len; g.walls.push([tri[o], tri[o + 1], tri[q], tri[q + 1]]); } else g.free += len; } });
    const out = [];
    G.forEach(g => { if (g.area < SMALL) return;
      let w = Infinity; for (let d = 0; d < 180; d += 5) { const c = Math.cos(d * Math.PI / 180), s = Math.sin(d * Math.PI / 180); let lo = Infinity, hi = -Infinity; for (let i = 0; i < g.pts.length; i += 2) { const t = c * g.pts[i] + s * g.pts[i + 1]; if (t < lo) lo = t; if (t > hi) hi = t; } w = Math.min(w, hi - lo); }
      const share = g.held / Math.max(1e-9, g.held + g.free); if (share >= CARRIED && w <= BRIDGE) return;
      // how far it reaches out from the nearest wall that carries it
      let reach = 0; if (!g.walls.length) reach = Infinity; else for (let i = 0; i < g.pts.length && reach <= LEDGE; i += 2) { let best = Infinity; for (const [ax, ay, bx, by] of g.walls) { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((g.pts[i] - ax) * dx + (g.pts[i + 1] - ay) * dy) / Math.max(1e-9, dx * dx + dy * dy))); best = Math.min(best, Math.hypot(ax + t * dx - g.pts[i], ay + t * dy - g.pts[i + 1])); if (best < 0.01) break; } reach = Math.max(reach, best); }
      if (reach > LEDGE) out.push({ area: g.area, z: g.z, width: w, share }); });
    return out.sort((a, b) => b.area - a.area);
  }
  return { find };
})();
if (typeof module !== "undefined") module.exports = SupportCheck;
