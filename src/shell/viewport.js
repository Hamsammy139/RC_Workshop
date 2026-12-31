/* ============================================================================
   SHARED VIEWPORT (spec §8) -- one Three.js r128 renderer for every part.
   Parts are handed over in the truck frame T (= the skid's G frame: X fore-aft,
   +X toward End A, Z = 0 at the skid belly). Tabs change visibility and
   materials only: the active part is solid, the others are ghosts.
   ========================================================================== */
function makeViewport(viewEl) {
  const V = { ok: false };
  let renderer = null, scene = null, camera = null;
  let tab = "skid", explode = 0, showRails = true, showScrews = true, ghosts = true, inSet = { skid: true, slider: true };
  const cams = {
    skid: { yaw: -0.6, pitch: 0.95, dist: 170, tgt: [0, 0, 0], fit: false },
    slider: { yaw: -0.5, pitch: 1.15, dist: 300, tgt: [0, 0, 0], fit: false },
    assembly: { yaw: -0.75, pitch: 1.05, dist: 320, tgt: [0, 0, 0], fit: false }
  };
  const D = { skid: null, sliders: null, rails: null, screws: null, front: null, adaptor: null };
  let showAdaptor = true;
  let G = {};
  const COL = { skid: 0x2E9BD6, slider: 0xC98A3A, rail: 0x5FAF7A, screw: 0xE9A13B, adaptor: 0xB48CE6 };
  const tc = c => (typeof Theme !== "undefined" ? Theme.tc(c) : c); // v0.7.0: Classic colours follow the theme
  function mat(color, ghost, raw) {
    if (!raw) color = tc(color);
    return ghost ? new THREE.MeshStandardMaterial({ color, roughness: .7, metalness: 0, transparent: true, opacity: .14, depthWrite: false, side: THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ color, roughness: .62, metalness: .06, side: THREE.DoubleSide });
  }
  function clear(g) { while (g.children.length) { const c = g.children.pop(); c.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); } }
  function geo(pos) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.computeVertexNormals(); g.computeBoundingBox(); return g; }
  /* v0.3.8 Smooth shading (display only): neighbouring faces less than 30 degrees apart share an averaged
     normal, so a finely lofted curve reads as a curve; real edges stay sharp. The STL is untouched. */
  let smoothShade = true;
  function geoSmooth(pos) {
    const g = geo(pos); if (!smoothShade) return g;
    const n = pos.length / 9, nv = n * 3, fn = new Float32Array(n * 3);
    for (let f = 0; f < n; f++) { const o = f * 9, ax = pos[o + 3] - pos[o], ay = pos[o + 4] - pos[o + 1], az = pos[o + 5] - pos[o + 2], bx = pos[o + 6] - pos[o], by = pos[o + 7] - pos[o + 1], bz = pos[o + 8] - pos[o + 2];
      let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const l = Math.hypot(x, y, z) || 1; fn[f * 3] = x / l; fn[f * 3 + 1] = y / l; fn[f * 3 + 2] = z / l; }
    /* v0.12.0 (Release A): corners are grouped by their position rounded to 0.001 mm, as before, but with numeric keys in an
       open-addressing table instead of a "x,y,z" string per corner (twice). Each group lists its faces in corner order, so
       the normals are summed in the same order and come out the same, bit for bit. */
    const q = new Float64Array(nv * 3); for (let i = 0; i < nv * 3; i++) q[i] = Math.round(pos[i] * 1e3);
    let cap = 1; while (cap < nv * 2) cap <<= 1;
    const slot = new Int32Array(cap).fill(-1), gid = new Int32Array(nv), first = []; // slot -> group, group -> its first corner
    for (let v = 0; v < nv; v++) {
      const x = q[v * 3], y = q[v * 3 + 1], z = q[v * 3 + 2];
      let h = (Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(z | 0, 83492791)) & (cap - 1);
      for (;;) { const s = slot[h]; if (s < 0) { slot[h] = first.length; gid[v] = first.length; first.push(v); break; }
        const w = first[s]; if (q[w * 3] === x && q[w * 3 + 1] === y && q[w * 3 + 2] === z) { gid[v] = s; break; } h = (h + 1) & (cap - 1); }
    }
    const ng = first.length, start = new Int32Array(ng + 1); for (let v = 0; v < nv; v++) start[gid[v] + 1]++;
    for (let k = 0; k < ng; k++) start[k + 1] += start[k];
    const fill = start.slice(0, ng), faces = new Int32Array(nv); for (let v = 0; v < nv; v++) faces[fill[gid[v]]++] = v / 3 | 0;
    const nor = new Float32Array(pos.length), cosLim = Math.cos(30 * Math.PI / 180);
    for (let v = 0; v < nv; v++) { const f = v / 3 | 0, fx = fn[f * 3], fy = fn[f * 3 + 1], fz = fn[f * 3 + 2]; let x = 0, y = 0, z = 0;
      for (let j = start[gid[v]], e = start[gid[v] + 1]; j < e; j++) { const h = faces[j], hx = fn[h * 3], hy = fn[h * 3 + 1], hz = fn[h * 3 + 2]; if (hx * fx + hy * fy + hz * fz >= cosLim) { x += hx; y += hy; z += hz; } }
      const l = Math.hypot(x, y, z) || 1; nor[v * 3] = x / l; nor[v * 3 + 1] = y / l; nor[v * 3 + 2] = z / l; }
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); return g;
  }

  function init() {
    if (typeof THREE === "undefined") throw new Error("Three.js not loaded");
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    viewEl.insertBefore(renderer.domElement, viewEl.firstChild);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(42, 1, 1, 6000);
    const hemi = new THREE.HemisphereLight(tc(0x9FD4F0), tc(0x0A1015), 1.05); scene.add(hemi);
    const d1 = new THREE.DirectionalLight(0xffffff, 1.05); d1.position.set(120, -160, 220); scene.add(d1);
    const d2 = new THREE.DirectionalLight(tc(0x35A7E0), .5); d2.position.set(-160, 120, -90); scene.add(d2);
    ["skid", "sliders", "rails", "screws", "front", "frontSl", "adaptor"].forEach(k => { G[k] = new THREE.Group(); scene.add(G[k]); });
    const cv = renderer.domElement; let drag = null;
    cv.style.cursor = "grab"; cv.setAttribute("aria-label", "3D preview. Drag to orbit, wheel to zoom, Shift-drag to pan.");
    cv.addEventListener("pointerdown", e => { drag = { x: e.clientX, y: e.clientY, pan: e.shiftKey || e.button === 2 }; cv.style.cursor = "grabbing"; try { cv.setPointerCapture(e.pointerId); } catch (_) {} });
    cv.addEventListener("pointermove", e => {
      if (!drag) return; const c = cams[tab], dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (drag.pan) { // pan in the view plane
        const k = c.dist * 0.0016, rx = -Math.sin(c.yaw), ry = Math.cos(c.yaw); // screen-right in the ground plane
        c.tgt[0] -= rx * dx * k; c.tgt[1] -= ry * dx * k; c.tgt[2] += dy * k;
      } else { c.yaw -= dx * 0.008; c.pitch = Math.max(0.05, Math.min(Math.PI - 0.05, c.pitch - dy * 0.008)); }
      drag.x = e.clientX; drag.y = e.clientY; invalidate();
    });
    const end = () => { drag = null; cv.style.cursor = "grab"; };
    cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
    cv.addEventListener("contextmenu", e => e.preventDefault());
    cv.addEventListener("wheel", e => { e.preventDefault(); const c = cams[tab]; c.dist = Math.max(30, Math.min(2500, c.dist * (e.deltaY > 0 ? 1.1 : 1 / 1.1))); invalidate(); }, { passive: false });
    window.addEventListener("resize", resize); resize();
    // v0.12.0: the view also changes size without a window resize (the dock's height, a panel); keep the canvas matched to it
    if (typeof ResizeObserver === "function") new ResizeObserver(() => resize()).observe(viewEl);
    V.ok = true; Object.keys(X).forEach(k => setExtra(k, X[k].list, X[k].opts)); invalidate();
    window.addEventListener("themechange", () => { hemi.color.set(tc(0x9FD4F0)); hemi.groundColor.set(tc(0x0A1015)); d2.color.set(tc(0x35A7E0)); retheme3d(); });
  }
  function resize() {
    if (!renderer) return;
    const w = Math.max(10, viewEl.clientWidth), h = Math.max(10, viewEl.clientHeight);
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); invalidate();
  }
  /* v0.12.0 (Release A): render on demand. The scene is drawn (and the dimension labels laid out) in the next frame after
     something changes (a part, the tab, the camera, the size, the theme, the dimensions), not 60 times a second. */
  let raf = 0;
  function invalidate() { if (!raf && renderer) raf = requestAnimationFrame(frame); }
  function frame() {
    raf = 0;
    const c = cams[tab];
    camera.position.set(c.tgt[0] + c.dist * Math.sin(c.pitch) * Math.cos(c.yaw), c.tgt[1] + c.dist * Math.sin(c.pitch) * Math.sin(c.yaw), c.tgt[2] + c.dist * Math.cos(c.pitch));
    camera.up.set(0, 0, 1); camera.lookAt(c.tgt[0], c.tgt[1], c.tgt[2]);
    // the labels first (they hide a dimension seen end-on or crowded out), so this frame already draws the lines they leave
    scene.updateMatrixWorld(); camera.updateMatrixWorld(); layoutDims();
    onFrames.forEach(f => f()); // v0.39.0: the slider's handles lie over the canvas, laid out like the labels
    renderer.render(scene, camera);
  }
  const onFrames = [];
  /* ---- data in ---- */
  function setSkid(pos, M, P) { D.skid = { pos, M, P }; rebuild("skid"); }
  function setAdaptor(a) { D.adaptor = a; rebuild("adaptor"); } // v0.3.9: { pos, normal } in the truck frame, or null
  function setSliders(s) { D.sliders = s; rebuild("sliders"); } // { mode:"T"|"world", R, L, sR, sL }
  /* v0.4.0: extra parts (Bumper, Accessories). setExtra(key, list, opts): list = [{ pos, color, part? }] in that part's own
     frame; opts = { place: { x, y, z, rz, ex } | null (Assembly position in the truck frame; null = not on Assembly), smooth } .
     Each extra shows solid on its own tab and, when placed and in the set, on Assembly. */
  const X = {}; // key -> { list, opts }
  function setExtra(key, list, opts) {
    X[key] = { list: list || [], opts: opts || {} };
    if (!cams[key]) cams[key] = { yaw: -0.7, pitch: 1.0, dist: 200, tgt: [0, 0, 0], fit: false };
    if (!V.ok) return;
    if (!G["x_" + key]) { G["x_" + key] = new THREE.Group(); scene.add(G["x_" + key]); }
    const g = G["x_" + key]; clear(g);
    // v0.5.4: an item may be a see-through ghost (ghost: true), shown on its own tab only (tabOnly: true), e.g. the bumper's panel slot and frame rails
    // (v0.7.0: the accessory's own paint colours stay as they are)
    X[key].list.forEach(it => { if (!it || !it.pos || !it.pos.length) return; const m = new THREE.Mesh(it.smooth ? geoSmooth(it.pos) : geo(it.pos), mat(it.color || 0x9AA5B1, !!it.ghost, key === "accessories" || key === "plate")); m.userData.part = it.part || ""; m.userData.tabOnly = !!it.tabOnly; g.add(m); });
    if (tab === key && !cams[key].fit) fit(key);
    applyTab();
  }
  function setAssembly(a) { D.rails = a ? a.rails : null; D.screws = a ? a.screws : null; rebuild("rails"); rebuild("screws"); }
  function bboxOf(list) {
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    list.forEach(pos => { if (!pos) return; for (let i = 0; i < pos.length; i += 3) { for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], pos[i + k]); b[k + 3] = Math.max(b[k + 3], pos[i + k]); } } });
    return isFinite(b[0]) ? b : null;
  }
  function rebuild(which) {
    if (!V.ok) return;
    if (which === "skid") {
      clear(G.skid); clear(G.front);
      if (D.skid && D.skid.show !== false) {
        G.skid.add(new THREE.Mesh(geo(D.skid.pos), mat(COL.skid, false)));
        const M = D.skid.M, P = D.skid.P, s = P.frontEnd === "B" ? -1 : 1, x0 = (s > 0 ? M.xmax : M.xmin) + s * 4;
        G.front.add(new THREE.ArrowHelper(new THREE.Vector3(s, 0, 0), new THREE.Vector3(x0, 0, 0), 14, tc(0xE9A13B), 4, 3));
      }
    }
    if (which === "adaptor") {
      clear(G.adaptor);
      if (D.adaptor && D.adaptor.pos) { const m = new THREE.Mesh(geo(D.adaptor.pos), mat(COL.adaptor, false)); G.adaptor.add(m); }
    }
    if (which === "sliders") {
      clear(G.sliders);
      const S = D.sliders;
      if (S) ["R", "L"].forEach(k => { if (!S[k]) return; const m = new THREE.Mesh(geoSmooth(S[k]), mat(COL.slider, false)); m.userData.side = k; G.sliders.add(m); });
      // v0.3.6: the Slider tab's own front arrow, built from the sliders (the skid's is hidden there)
      clear(G.frontSl);
      const b = S ? bboxOf([S.R, S.L]) : null;
      if (b && S.front) {
        const s = S.front > 0 ? 1 : -1, x0 = (s > 0 ? b[3] : b[0]) + s * 4, z0 = (b[2] + b[5]) / 2;
        G.frontSl.add(new THREE.ArrowHelper(new THREE.Vector3(s, 0, 0), new THREE.Vector3(x0, 0, z0), 14, tc(0xE9A13B), 4, 3));
      }
    }
    if (which === "rails") {
      clear(G.rails);
      (D.rails || []).forEach(r => {
        const g = new THREE.BoxGeometry(r.x1 - r.x0, Math.abs(r.y1 - r.y0), r.z1 - r.z0);
        const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: tc(COL.rail), transparent: true, opacity: .22, depthWrite: false, side: THREE.DoubleSide }));
        m.position.set((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, (r.z0 + r.z1) / 2); G.rails.add(m);
      });
    }
    if (which === "screws") {
      clear(G.screws);
      (D.screws || []).forEach(s => {
        const len = Math.abs(s.y1 - s.y0), g = new THREE.CylinderGeometry(s.r, s.r, len, 16); // along Y by default
        const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: tc(COL.screw), roughness: .4, metalness: .5 }));
        m.position.set(s.x, (s.y0 + s.y1) / 2, s.z); G.screws.add(m);
        if (s.headR) {
          const hg = new THREE.CylinderGeometry(s.headR, s.headR, s.headH, 20), hm = new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ color: tc(COL.screw), roughness: .4, metalness: .5 }));
          hm.position.set(s.x, s.y0 + Math.sign(s.y0 - s.y1) * s.headH / 2, s.z); G.screws.add(hm);
        }
      });
    }
    applyTab();
  }
  /* ---- tabs: visibility + ghosting ---- */
  function applyTab() {
    if (!V.ok) return;
    invalidate();
    const ghostOf = (grp, color, solid) => grp.children.forEach(m => { if (!m.isMesh) return; const want = solid ? "solid" : "ghost"; if (m.userData.look !== want) { m.material.dispose(); m.material = mat(color, !solid); m.userData.look = want; } });
    const hasSkid = !!(D.skid && D.skid.show !== false), hasSl = !!(D.sliders && (D.sliders.R || D.sliders.L));
    const linked = hasSkid && hasSl && D.sliders.mode === "T";
    // a part left out of the set (Assembly → Parts) still shows on its own tab, nowhere else
    G.skid.visible = hasSkid && (tab === "skid" || (inSet.skid && (tab === "assembly" || (ghosts && linked && tab === "slider"))));
    ghostOf(G.skid, COL.skid, tab !== "slider");
    G.sliders.visible = hasSl && (tab === "slider" || (inSet.slider && (tab === "assembly" || (ghosts && linked && tab === "skid"))));
    ghostOf(G.sliders, COL.slider, tab !== "skid");
    // v0.3.9 adaptor plate: with the skid; on the Skid tab half see-through so the skid's holes show under it
    const hasAd = hasSkid && !!(D.adaptor && D.adaptor.pos) && showAdaptor;
    G.adaptor.visible = hasAd && (tab === "skid" || (inSet.skid && (tab === "assembly" || (ghosts && linked && tab === "slider"))));
    G.adaptor.children.forEach(m => { const want = tab === "skid" ? "half" : tab === "slider" ? "ghost" : "solid";
      if (m.userData.look !== want) { m.material.dispose(); m.material = want === "ghost" ? mat(COL.adaptor, true) : mat(COL.adaptor, false);
        if (want === "half") { m.material.transparent = true; m.material.opacity = .55; m.material.depthWrite = false; } m.userData.look = want; } });
    { const n = (D.adaptor && D.adaptor.normal) || [0, 0, 1], e = tab === "assembly" ? explode : 0; G.adaptor.position.set(n[0] * e, n[1] * e, n[2] * e); }
    G.front.visible = hasSkid && (tab === "skid" || tab === "assembly");
    G.frontSl.visible = hasSl && tab === "slider";
    G.rails.visible = linked && tab === "assembly" && showRails;
    G.screws.visible = linked && tab === "assembly" && showScrews;
    // exploded view: sliders move out along their own side, the skid stays put
    G.sliders.children.forEach(m => { const s = m.userData.side === "R" ? (D.sliders.sR || 1) : (D.sliders.sL || -1); m.position.set(0, tab === "assembly" && linked ? s * explode : 0, 0); });
    // v0.4.0 extras: their own tab, and Assembly when placed and in the set
    Object.keys(X).forEach(k => { const g = G["x_" + k]; if (!g) return; const pl = X[k].opts.place;
      g.visible = tab === k || (tab === "assembly" && !!pl && inSet[k] !== false && X[k].list.length > 0);
      if (tab === "assembly" && pl) { g.position.set(pl.x + (pl.ex ? pl.ex * explode : 0), pl.y || 0, pl.z || 0); g.rotation.z = pl.rz || 0; } else { g.position.set(0, 0, 0); g.rotation.z = 0; }
      g.children.forEach(m => { if (m.userData.tabOnly) m.visible = tab === k; }); });
  }
  function fit(t) {
    const c = cams[t];
    const list = X[t] ? X[t].list.filter(it => it && !it.ghost).map(it => it.pos) : t === "skid" ? [D.skid && D.skid.pos] : t === "slider" ? [D.sliders && D.sliders.R, D.sliders && D.sliders.L] : [D.skid && D.skid.pos, inSet.slider && D.sliders && D.sliders.R, inSet.slider && D.sliders && D.sliders.L];
    const b = bboxOf(list); if (!b) return false;
    c.tgt = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2];
    const diag = Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]);
    c.dist = Math.max(60, diag * 1.55); c.fit = true; invalidate(); return true;
  }
  function setTab(t) { tab = t; if (!cams[t]) cams[t] = { yaw: -0.7, pitch: 1.0, dist: 200, tgt: [0, 0, 0], fit: false }; if (!cams[t].fit) fit(t); applyTab(); if (typeof showDims === "function") showDims(); }
  function resetView(t) {
    const d = { skid: [-0.6, 0.95], slider: [-0.5, 1.15], assembly: [-0.75, 1.05] }[t] || [-0.7, 1.0]; if (!cams[t]) cams[t] = { yaw: d[0], pitch: d[1], dist: 200, tgt: [0, 0, 0], fit: false };
    const c = cams[t]; c.yaw = d[0]; c.pitch = d[1]; fit(t); invalidate();
  }
  function refit() { Object.keys(cams).forEach(t => { cams[t].fit = false; }); if (V.ok) fit(tab); }
  function setOptions(o) { if ("showAdaptor" in o) showAdaptor = !!o.showAdaptor; if (o.parts) inSet = Object.assign({}, o.parts); if ("explode" in o) explode = +o.explode || 0; if ("showRails" in o) showRails = !!o.showRails; if ("showScrews" in o) showScrews = !!o.showScrews; if ("ghosts" in o) ghosts = !!o.ghosts; if ("smoothShade" in o && !!o.smoothShade !== smoothShade) { smoothShade = !!o.smoothShade; rebuild("sliders"); } applyTab(); }
  /* ---- v0.7.0 dimensions (UI pass §5, after the Flatbed Generator): per tab, in that tab's own frame. Each dim is one
     LineSegments (line + extension lines + end ticks, drawn over the parts: depthTest off) and one HTML label, projected every
     frame. Labels are placed by priority; one that would overlap a placed label is hidden (a priority-1 label first slides
     along its line), and a dim seen nearly end-on is hidden. Display only: nothing here touches a part. ---- */
  const DM = {}; // key -> { list, objs:[{d, line, el}], on }
  let dimEl = null, dimCol = null, dimHot = null;
  function dimColors() { const cs = getComputedStyle(document.documentElement), g = (n, f) => (cs.getPropertyValue(n) || "").trim() || f;
    dimCol = { line: g("--dim-line", "#B9C9D1"), key: g("--signal", "#35A7E0"), warn: g("--amber", "#E9A13B"), bad: g("--bad", "#E0604B"), hot: g("--text", "#FFFFFF") }; }
  function dimColor(d) { return d.id === dimHot ? dimCol.hot : d.cls === "key" ? dimCol.key : d.cls === "warn" ? dimCol.warn : d.cls === "bad" ? dimCol.bad : dimCol.line; }
  function dimSegs(d) {
    const P = [], push = (p, q) => P.push(p[0], p[1], p[2], q[0], q[1], q[2]);
    const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]], add = (p, q, k) => [p[0] + q[0] * k, p[1] + q[1] * k, p[2] + q[2] * k];
    const n = d.n || [0, 0, 1], tk = d.tick || 2.2;
    if (d.arc) { // angular: centre c, from unit u through angle a (rad) in the plane (u, w)
      const { c, u, w, r, a0, a1 } = d.arc, N = 18; let prev = null;
      for (let i = 0; i <= N; i++) { const t = a0 + (a1 - a0) * i / N, p = add(add(c, u, r * Math.cos(t)), w, r * Math.sin(t)); if (prev) push(prev, p); prev = p; }
      push(c, add(add(c, u, (r + 3) * Math.cos(a0)), w, (r + 3) * Math.sin(a0))); push(c, add(add(c, u, (r + 3) * Math.cos(a1)), w, (r + 3) * Math.sin(a1)));
      return P;
    }
    push(d.a, d.b);
    (d.ext || []).forEach(([p, q]) => push(p, q));
    [d.a, d.b].forEach(p => push(add(p, n, -tk), add(p, n, tk)));
    return P;
  }
  function setDims(key, list) {
    if (!V.ok) { DM[key] = { list, objs: [], on: DM[key] ? DM[key].on : false }; return; }
    if (!dimCol) dimColors();
    if (!dimEl) { dimEl = document.createElement("div"); dimEl.id = "dimLabels"; viewEl.appendChild(dimEl); }
    const old = DM[key]; if (old) old.objs.forEach(o => { if (o.line) { G.dims.remove(o.line); o.line.geometry.dispose(); o.line.material.dispose(); } if (o.el) o.el.remove(); });
    if (!G.dims) { G.dims = new THREE.Group(); scene.add(G.dims); }
    const objs = (list || []).map(d => {
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(dimSegs(d), 3));
      const line = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: new THREE.Color(dimColor(d)), transparent: true, opacity: .9, depthTest: false, depthWrite: false }));
      line.renderOrder = 999; line.userData.key = key; G.dims.add(line);
      const el = document.createElement("div"); el.className = "dimLbl" + (d.cls ? " " + d.cls : "") + (d.key ? " has" : ""); el.dataset.dim = d.id; el.dataset.tab = key;
      el.textContent = d.text; el.title = d.name + (d.key ? " · click to edit" : ""); el.style.display = "none"; dimEl.appendChild(el);
      return { d, line, el };
    });
    DM[key] = { list, objs, on: old ? old.on : false, names: old ? old.names : false };
    showDims();
  }
  function showDims() { invalidate(); Object.keys(DM).forEach(k => { const m = DM[k], vis = m.on && k === tab; m.objs.forEach(o => { if (o.line) o.line.visible = vis && !o.d.hidden; if (!vis && o.el) o.el.style.display = "none"; }); }); }
  function setDimsState(key, on, names) { if (!DM[key]) DM[key] = { list: [], objs: [], on: false }; DM[key].on = !!on; DM[key].names = !!names;
    DM[key].objs.forEach(o => { o.el.textContent = names ? `${o.d.name} ${o.d.text}` : o.d.tag ? `${o.d.text} ${o.d.tag}` : o.d.text; }); showDims(); }
  function setDimHot(id) { dimHot = id; invalidate(); Object.values(DM).forEach(m => m.objs.forEach(o => { o.line.material.color.set(dimColor(o.d)); o.el.classList.toggle("hot", o.d.id === id); })); }
  // v0.7.0: a theme change re-colours every part (new materials; the meshes are not rebuilt) and the dims
  function retheme3d() { ["skid", "adaptor", "sliders", "rails", "screws"].forEach(rebuild); Object.keys(X).forEach(k => setExtra(k, X[k].list, X[k].opts)); retheme(); }
  function retheme() { dimColors(); invalidate(); Object.values(DM).forEach(m => m.objs.forEach(o => o.line.material.color.set(dimColor(o.d)))); }
  let _v = null;
  function proj(p, w, h) { if (!_v) _v = new THREE.Vector3(); _v.set(p[0], p[1], p[2]); const grp = X[tab] && G["x_" + tab]; if (grp) _v.applyMatrix4(grp.matrixWorld); _v.project(camera); if (_v.z > 1) return null; return [(_v.x + 1) / 2 * w, (1 - _v.y) / 2 * h]; }
  // v0.62.0: a label is measured once, not in every frame. Its size holds until its words or class change, a font arrives, or the window or theme does
  let labGen = 0; const relabel = () => { labGen++; invalidate(); };
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", relabel);
  window.addEventListener("resize", relabel); window.addEventListener("themechange", relabel);
  function layoutDims() {
    const m = DM[tab]; if (!m || !m.on || !dimEl) return;
    const w = viewEl.clientWidth, h = viewEl.clientHeight, placed = [];
    const hit = r => placed.some(q => r.x < q.x + q.w && r.x + r.w > q.x && r.y < q.y + q.h && r.y + r.h > q.y);
    const order = m.objs.slice().sort((a, b) => (a.d.prio || 2) - (b.d.prio || 2));
    for (const o of order) {
      const d = o.d; if (d.hidden) { o.el.style.display = "none"; continue; }
      const A = proj(d.lab ? d.lab : d.a, w, h), B = proj(d.lab ? d.lab : d.b, w, h), pa = proj(d.a, w, h), pb = proj(d.b, w, h);
      if (!A || !B || !pa || !pb) { o.el.style.display = "none"; o.line.visible = false; continue; }
      const len = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
      if (!d.arc && len < 16) { o.el.style.display = "none"; o.line.visible = false; continue; } // seen end-on
      o.line.visible = true;
      o.el.style.display = ""; const sk = labGen + "|" + o.el.textContent + "|" + o.el.className; if (o.sk !== sk || !o.bw) { o.sk = sk; o.bw = o.el.offsetWidth; o.bh = o.el.offsetHeight; }
      const bw = o.bw || 40, bh = o.bh || 16;
      let cx = (A[0] + B[0]) / 2, cy = (A[1] + B[1]) / 2;
      const box = (x, y) => ({ x: x - bw / 2 - 2, y: y - bh / 2 - 2, w: bw + 4, h: bh + 4 });
      let r = box(cx, cy), ok = !hit(r);
      if (!ok && (d.prio || 2) === 1 && len > 0) { const ux = (pb[0] - pa[0]) / len, uy = (pb[1] - pa[1]) / len;
        for (const s of [14, -14, 28, -28, 40, -40]) { const rr = box(cx + ux * s, cy + uy * s); if (!hit(rr)) { cx += ux * s; cy += uy * s; r = rr; ok = true; break; } } }
      if (!ok) { o.el.style.display = "none"; continue; }
      placed.push(r); o.el.style.left = cx + "px"; o.el.style.top = cy + "px";
    }
  }
  // v0.39.0: a point of the open tab's scene in view pixels (null = behind the camera), the view's size, the camera's place
  V.project = p => proj(p, viewEl.clientWidth, viewEl.clientHeight); V.size = () => [viewEl.clientWidth, viewEl.clientHeight]; V.eye = () => camera.position.toArray(); V.onFrame = f => { onFrames.push(f); invalidate(); };
  Object.assign(V, { init, invalidate, frames: () => (renderer ? renderer.info.render.frame : 0), resize, setSkid, setAdaptor, setSliders, setAssembly, setExtra, extras: X, setTab, resetView, refit, setOptions, fit, getTab: () => tab, data: D, cams, groups: G,
    setDims, setDimsState, setDimHot, retheme, dims: DM });
  return V;
}
