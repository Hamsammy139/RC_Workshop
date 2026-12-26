/* ============================================================================
   DRAG HANDLES (v0.39.0, Slider_Underside_and_Drag_Spec.md part B): dots on the Sliders tab's 3D view that set the same
   numbers as the panel's boxes. A handle knows one value v and where its dot is for any v (at(v), in the truck frame), so
   a drag is "which v puts the dot nearest the pointer", whatever the camera, the pitch or the side. Values go in through
   the boxes themselves, so the limits, the rebuild and the saved design are the panel's. One drag is one undo step.
   The dots are buttons over the canvas: anywhere else still orbits. Display and input only: nothing here builds a part.
   ========================================================================== */
const Handles = (() => {
  const A = {};
  const $s = id => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const KEY = "rssd.handles", SIZE = 26, NS = "http://www.w3.org/2000/svg";
  let on = true, box = null, svg = null, bub = null, btn = null, dirty = true, specs = [], drag = null, hot = null, side = 1;
  try { on = localStorage.getItem(KEY) !== "0"; } catch (_) {}
  const VP = () => { const v = Shell._test.vp(); return v && v.ok ? v : null; };
  const shown = () => on && Shell._test.getTab() === "slider" && !!VP();
  const num = v => String(+(+v).toFixed(2));
  const el = id => $s("sl-" + id);
  const put = (id, v) => { const e = el(id); e.value = String(+(+v).toFixed(3)); e.dispatchEvent(new Event("input", { bubbles: true })); };

  /* ---------- where the slider is: local (x along, u out, v up the mesh) to the view, for a built or a just-read design ---------- */
  function frameOf(P, lb) {
    const C = SliderApp.core, ctx = P._sk, W = +P.sliderWidth, L = +P.sliderLength, flip = C.bodyFlipped(P);
    const vFlat = flip ? C.bodyTopAtX(P, L / 2, W) : 0, depth = (x, u) => C.taperedRailThicknessAt(P, clamp(x, 0, L), clamp(u, 0, W), W);
    const rock = (x, u) => flip ? vFlat - depth(x, u) : depth(x, u), dn = flip ? -1 : 1; // dn: the way the depth grows in v
    let pt;
    if (ctx) pt = (s, x, u, v) => ctx.plc.toT(s, x, u, v);
    else { // no skid in the set: the pair as src/slider/slider-core.js mapToWorld lays it out (lowest point at 0)
      let lo = Infinity; const pos = lb.built.pos; for (let i = 2; i < pos.length; i += 3) if (pos[i] < lo) lo = pos[i];
      const Y = u => P.refMode === "body" ? P.bodyWidth / 2 - (W - u) : P.chassisWidth / 2 + u;
      pt = (s, x, u, v) => [x, s * Y(u), v - lo];
    }
    return { P, C, ctx, W, L, vFlat, depth, rock, dn, pt, uF: P.taperOrientation === "toward" ? W : 0 };
  }

  /* ---------- the handles of the design as built ---------- */
  function build() {
    const lb = SliderApp.last(); if (!lb || !(+lb.P.sliderLength > 20)) return [];
    const P = lb.P, F = frameOf(P, lb), { C, ctx, W, L, vFlat, depth, rock, dn, pt, uF } = F, plc = ctx && ctx.plc, S = side, st = Link.st, out = [];
    if (!ctx && P.lipEnabled && P.lipDir === "down" && !(P.mountTabEnabled && P.frameMountStyle !== "integrated")) return []; // shown upside down, as it prints
    const lims = (id, lo, hi) => { const e = el(id), r = e.parentNode.querySelector("input.nrRange"), a = e.min !== "" ? +e.min : lo, b = e.max !== "" ? +e.max : hi !== undefined ? hi : r ? +r.max : Infinity; return [a, b]; };
    const add = (id, name, o) => { if (o.box && el(o.box).disabled) return;
      const e = o.box && el(o.box), rs = e && e.type === "range"; // a range takes no value between its steps
      out.push(Object.assign({ id, name, unit: "mm", step: 0.5, fine: 0.1, prio: 2, set: v => put(o.box, v) }, o, rs ? { fine: +e.step || 0.5 } : null)); };
    const line = (p, d) => v0 => v => [p[0] + d[0] * (v - v0), p[1] + d[1] * (v - v0), p[2] + d[2] * (v - v0)];
    const dirX = (() => { const a = pt(S, 0, 0, vFlat), b = pt(S, 1, 0, vFlat); return [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; })(), neg = d => d.map(x => -x);
    const [l0, l1] = lims("sliderLength", 40), H0 = SliderApp.holes();
    /* length: the other end stays put. Linked, the slider is placed by its skid centre, so that number moves with the front end;
       what the slider measures from its own front end or middle (its holes, tab, lip zones and cut-outs) stays on the truck too */
    const own = !(ctx && (ctx.mode === "skid" || st.matchHoles)), sk0 = plc && plc.skidAtX, tabOn = own && P.mountTabEnabled && P.frameMountStyle !== "integrated", tabMid = tabOn && P.mountTabLengthMode === "custom";
    const pat = own && !!P.railPattern && C.railPatternOn(P), anchor = +P.railPatternAnchorX || 0, tabOff = +P.mountTabOffsetX || 0;
    const mv = { body: !!P.bodyMountHolesEnabled || (tabOn && !H0.tab.length), int: own, tab: tabOn && !tabMid };
    const bend0 = P._twoAngle ? P._twoAngle.bend : 0;
    const setLen = (v, fromFront) => {
      const d = v - L; let sk = sk0 + (fromFront ? d : 0);
      if (fromFront) { SliderApp.setHoles(shift(H0, d, mv)); if (pat && P.railPatternAlign === "fixed") put("railPatternAnchorX", anchor + d); }
      if (tabMid) put("mountTabOffsetX", tabOff + (fromFront ? d : -d) / 2);
      if (plc && plc.pitch && plc.pivot !== "skid") { // turned about an end: when that end is the one dragged, its new place keeps the other end still
        const fs = plc.f * plc.sigma, xP = plc.pivot === "front" ? plc.xFrontL : plc.xRearL, t = plc.pitch * Math.PI / 180;
        if ((xP === 0) === fromFront) { const D = -fs * ((xP ? 0 : L) - xP), dD = D - D * v / L; sk = (xP ? v : 0) + fs * (-fs * (xP - sk0) + dD * Math.cos(t));
          const z = plc.levelZ + dD * Math.sin(t), hh = plc.height, zl = Link.lowestZ(ctx.I);
          if (hh && hh.top) put("topZ", z - zl - fs * (xP ? v - sk : -sk) * -Math.tan(t)); else put("bottomZ", z - zl - (hh ? hh.depth : Link.sliderDepth(P))); }
      }
      if (fromFront && P._twoAngle) put("edgeBendAt", Math.max(5, bend0 + d)); // v0.50.0: the bend is measured from the front end too
      if (plc) put("skidAtX", sk); put("sliderLength", v);
    };
    add("rear", "Length, rear end", { box: "sliderLength", value: L, step: 1, min: l0, max: Math.max(l1, L), prio: 1, at: line(pt(S, L + 7, W / 2, vFlat), dirX)(L), set: v => setLen(v, false) });
    if (plc) add("front", "Length, front end", { box: "sliderLength", value: L, step: 1, min: l0, max: Math.max(l1, L), prio: 1, at: line(pt(S, -7, W / 2, vFlat), neg(dirX))(L), set: v => setLen(v, true) });
    { const [a, b] = lims("sliderWidth", 10); add("width", "Width", { box: "sliderWidth", value: W, min: a, max: Math.max(b, W), prio: 1, at: !ctx && P.refMode === "body" ? line(pt(S, L / 2, -5, vFlat), [0, -S, 0])(W) : line(pt(S, L / 2, W + 5, vFlat), [0, S, 0])(W) }); } // fitted to the body with no skid, the outboard side stays and the inboard one moves
    if (plc) {
      const hh = plc.height, top = Link.topSet() && hh && hh.top, id = top ? "topZ" : "bottomZ", v = top ? hh.top.want : hh ? hh.want : plc.bodyTopZ - Link.sliderDepth(P) - Link.lowestZ(ctx.I);
      const hi = !top && hh && hh.limit !== null && isFinite(hh.limit) ? hh.limit : 80;
      add("height", top ? "Top of the slider" : "Slider height", { box: id, value: v, min: top ? hh.top.min : -30, max: Math.max(hi, v), prio: 1, at: line(pt(S, L / 2, W / 2, vFlat), [0, 0, 1])(v) });
      add("place", "Position along the skid", { box: "skidAtX", value: sk0, min: 0, max: L, prio: 3, at: line(pt(S, L * 0.2, W / 2, vFlat), [plc.sigma, 0, 0])(sk0) });
      // pitch: the front end's arc about the point it turns on (that point itself doesn't move: then the rear end's)
      const fs = plc.f * plc.sigma, xE = plc.pivot === "front" ? plc.xRearL : plc.xFrontL, xP = plc.pivot === "front" ? plc.xFrontL : plc.pivot === "skid" ? sk0 : plc.xRearL;
      const dp = -fs * (xP - sk0), d0 = -fs * (xE - sk0) - dp, dd = d0 + Math.sign(d0 || 1) * 22, y = pt(S, xE, W / 2, vFlat)[1];
      add("pitch", "Pitch", { box: "pitch", value: +st.pitch || 0, unit: "°", step: 0.1, fine: 0.05, min: -30, max: 30, at: v => { const t = v * Math.PI / 180; return [plc.f * (dp + dd * Math.cos(t)), y, plc.levelZ + dd * Math.sin(t)]; } });
    }
    // v0.50.0: the bend of a two-angle edge slides along the edge; the lip's top edge moves up and down
    if (P._twoAngle) { const q = P._twoAngle, m = Math.max(6, L - 5);
      add("bend", "Bend, from the front", { box: "edgeBendAt", value: q.bend, step: 1, fine: 0.5, min: 5, max: m, at: v => pt(S, v, W - q.rear * (L - v), vFlat) }); }
    const lipHere = P.lipEnabled && (P.lipSide === "both" || (P.lipSide === "right") === (S === (ctx ? ctx.sm.R : 1)));
    if (lipHere && P.lipAngleMode !== "heights") { const q = C.lipLine(P, L), x = q.flat ? L * 0.62 : clamp(q.xp, 0, L), [lo, hi] = C.bodyFootprintAt(P, x, W), u = P.lipEdge === "inboard" ? lo : hi, down = P.lipDir === "down";
      add("lip", "Lip height", { box: "lipHeight", value: +P.lipHeight, min: +el("lipHeight").min, max: +el("lipHeight").max, at: v => pt(S, x, u, down ? rock(x, u) + dn * v : vFlat - dn * v) }); }
    const flatS = C.flatSidedOn(P), copy = !!ctx && Link.copyOn();
    if (!P.flatBody && !copy) {
      // the slope of the rock face, turned about the outboard edge
      const uE = uF ? 0 : W, inw = uF ? 1 : -1, r = W * 0.62, dE = depth(L / 2, uE), slope = flatS ? "sideAngle" : "edgeSlope";
      add("slope", flatS ? "Side angle" : "Edge slope", { box: slope, value: +P[slope] || 0, unit: "°", min: +el(slope).min, max: +el(slope).max,
        at: v => { const t = v * Math.PI / 180; return pt(S, L / 2, uE + inw * r * Math.cos(t), (dn < 0 ? vFlat : 0) + dn * (dE + r * Math.sin(t))); } });
      const tip = (id, nm, key, x) => { const v0 = +P[key]; add(id, nm, { box: key, value: v0, min: +el(key).min, max: +el(key).max, prio: 3, at: v => pt(S, x, uF, rock(x, uF) + dn * (v - v0)) }); };
      tip("tipF", "Front tip thickness", "thicknessFront", 0); tip("tipR", "Rear tip thickness", "thicknessRear", L);
      if (C.rampsOn(P)) {
        const q = C.rampLengths(P), vD = rock(clamp((q.f + L - q.r) / 2, 0, L), uF), mx = Math.min(L, 400);
        add("rampF", P.rampSame ? "Ramps, both ends" : "Front ramp", { box: "rampFront", value: +P.rampFront, step: 1, min: 10, max: mx, at: v => pt(S, v, uF, vD) });
        const rb = P.rampSame ? "rampFront" : "rampRear"; add("rampR", P.rampSame ? "Ramps, both ends" : "Rear ramp", { box: rb, value: +P[rb], step: 1, min: 10, max: mx, at: v => pt(S, L - v, uF, vD) });
        if (flatS) { // the ridge between the rear ramp and the side face, half way out: its rounding reaches this far
          const dS = (+P.thicknessOutboard) + W / 2 * Math.tan(P.sideAngle * Math.PI / 180), dF = dE < dS ? depth(L / 2, uF) : dS, slopeR = Math.max(1e-6, (dF - P.thicknessRear) / q.r), xc = clamp(L - (dS - P.thicknessRear) / slopeR, 0, L);
          add("ridge", "Ridge rounding", { box: "ridgeRound", value: +P.ridgeRound || 0, min: 0, max: 12, prio: 3, at: v => pt(S, xc - v, W / 2, (dn < 0 ? vFlat : 0) + dn * dS) });
        }
      }
    }
    holes(F, lb, H0, out, own);
    return out;
  }
  function shift(H, d, on) { // every list measured from the front end, moved by d
    const r3 = q => +(+q + d).toFixed(3), mv = m => m && typeof m === "object" ? Object.assign({}, m, { x: r3(m.x) }) : r3(m), rng = z => Object.assign({}, z, { start: r3(z.start), end: r3(z.end) });
    return { body: on.body ? H.body.map(mv) : H.body, int: on.int ? H.int.map(mv) : H.int, tab: on.tab ? H.tab.map(mv) : H.tab, lip: H.lip.map(rng), cut: H.cut.map(rng) };
  }
  /* the bolts: the skid's (locked: they say why) or the slider's own, one handle each */
  function holes(F, lb, H0, out, own) {
    const { P, C, ctx, W, L, vFlat, pt } = F, S = side;
    const push = (kind, i, x, o) => out.push(Object.assign({ id: kind + i, unit: "mm", step: 0.5, fine: 0.1, prio: 2, value: x, min: 0, max: L }, o));
    if (!own) { const RI = ctx.sm.R === S ? ctx.RI.R : ctx.RI.L, y = S * (ctx.plc.W / 2 + ctx.plc.railThk + (ctx.mode === "integrated" ? W : ctx.o.thick));
      RI.holes.filter(h => h.onFace).forEach((h, i) => push("skidHole", i, h.x, { name: `Hole ${h.id}`, locked: "From the skid. Drag Position along the skid, or move the hole on the Skid tab.", at: () => [h.x, y, h.z] })); }
    const hole = (kind, name, i, e, x0, u, v, span) => push(kind + "Hole", i, e.x, { name: `${name} ${i + 1}`, max: span, at: q => pt(S, x0 + q, u, v),
      set: q => { const H = SliderApp.holes(), l = (H0[kind].length ? H0[kind] : []).slice(); l[i] = l[i] && typeof l[i] === "object" ? Object.assign({}, l[i], { x: q }) : q; H[kind] = l; SliderApp.setHoles(H); } });
    const ent = m => m && typeof m === "object" ? +m.x || 0 : +m || 0, pat = !!(P.railPattern && C.railPatternOn(P));
    if (own && P.frameMountStyle === "integrated") {
      const sp = C.integratedBoltSpecs(P, W);
      if (pat || !H0.int.length) sp.forEach((b, i) => push("intHole", i, b.mx, { name: `Frame bolt ${i + 1}`, locked: pat ? "From the hole set. Move it with Position on the slider." : "Spaced evenly. Add a bolt in Frame mount to place them yourself.", at: () => pt(S, b.mx, b.uFrame ? 0 : W, b.vc) }));
      else H0.int.forEach((m, i) => { const x = ent(m), b = sp.reduce((a, c) => !a || Math.abs(c.mx - x) < Math.abs(a.mx - x) ? c : a, null); if (b) hole("int", "Frame bolt", i, { x }, 0, b.uFrame ? 0 : W, b.vc, L); });
    } else if (own && P.mountTabEnabled && P.frameMountStyle !== "integrated" && lb.built.cs) {
      try { const [x0, x1] = C.mountTabSpan(P), es = C.tabMountEntriesFor(P, lb.built.mounts || [], x0, x1), prof = C.mountTabEdgeProfile(P, lb.built.cs, x0, x1, es.map(e => e.x), (P.mountHoleDia || 3) / 2), u = P.wallPosition === "outboard" ? W : 0;
        const vOf = (x, h) => prof.bottomAt(x) - (h == null ? P.mountTabHoleInset : h);
        if (pat || !H0.tab.length) es.forEach((e, i) => push("tabHole", i, e.x, { name: `Tab hole ${i + 1}`, locked: pat ? "From the hole set. Move it with Position on the slider." : "Follows the slider's own holes. Add a tab hole to place it yourself.", at: () => pt(S, e.x, u, vOf(e.x, e.h)) }));
        else H0.tab.forEach((m, i) => { const x = ent(m); hole("tab", "Tab hole", i, { x }, x0, u, vOf(x0 + x, m && m.h), x1 - x0); }); } catch (e) { console.warn("handles: tab holes", e); }
    }
    if (P.bodyMountHolesEnabled) H0.body.forEach((m, i) => hole("body", "Body hole", i, { x: ent(m) }, 0, W / 2, vFlat, L));
  }

  /* ---------- the outline while a slow build waits: the new shape's own edges ---------- */
  function outline(P) {
    if (!drag || !drag.moved) return; const v = VP(); if (!v) return;
    let F; try { F = frameOf(P, SliderApp.last()); } catch (_) { return; }
    const N = 28, lines = [], S = side, run = f => { const a = []; for (let i = 0; i <= N; i++) a.push(f(F.L * i / N)); return a; };
    [0, F.W].forEach(u => { lines.push(run(x => F.pt(S, x, u, F.vFlat)), run(x => F.pt(S, x, u, F.rock(x, u)))); [0, F.L].forEach(x => lines.push([F.pt(S, x, u, F.vFlat), F.pt(S, x, u, F.rock(x, u))])); });
    [0, F.L].forEach(x => { lines.push([F.pt(S, x, 0, F.vFlat), F.pt(S, x, F.W, F.vFlat)], [F.pt(S, x, 0, F.rock(x, 0)), F.pt(S, x, F.W, F.rock(x, F.W))]); });
    svg.innerHTML = ""; lines.forEach(l => { const p = l.map(q => v.project(q)); if (p.some(q => !q)) return; const e = document.createElementNS(NS, "polyline"); e.setAttribute("points", p.map(q => q[0].toFixed(1) + "," + q[1].toFixed(1)).join(" ")); svg.appendChild(e); });
    A.outlines = (A.outlines || 0) + 1;
  }
  const clearOutline = () => { if (svg && svg.firstChild) svg.innerHTML = ""; };

  /* ---------- layout (each drawn frame) ---------- */
  function sync() { // one button per handle, kept by id so the keyboard focus stays on it through a rebuild
    if (!dirty) return; dirty = false; specs = build(); const have = {};
    [...box.querySelectorAll(".hdl")].forEach(b => { have[b.dataset.h] = b; });
    specs.forEach((h, i) => { let b = have[h.id]; delete have[h.id];
      if (!b) { b = document.createElement("button"); b.type = "button"; b.className = "hdl"; b.dataset.h = h.id; b.setAttribute("role", "slider"); wire(b); }
      if (box.children[i] !== b) { const f = document.activeElement === b; box.insertBefore(b, box.children[i] || null); if (f) b.focus({ preventScroll: true }); }
      h.b = b; b.classList.toggle("locked", !!h.locked); b.classList.toggle("ang", h.unit === "°"); b.setAttribute("aria-label", h.name + (h.locked ? ", locked" : ""));
      b.setAttribute("aria-valuemin", num(h.min)); b.setAttribute("aria-valuemax", num(h.max)); b.setAttribute("aria-valuenow", num(h.value)); b.setAttribute("aria-valuetext", num(h.value) + " " + h.unit);
      if (h.locked) { b.setAttribute("aria-disabled", "true"); b.setAttribute("aria-description", h.locked); } else { b.removeAttribute("aria-disabled"); b.removeAttribute("aria-description"); } });
    Object.values(have).forEach(b => { if (hot === b.dataset.h) hot = null; b.remove(); });
  }
  function layout() {
    if (!box) return; const vis = shown(); box.hidden = !vis; if (!vis) { bub.hidden = true; clearOutline(); return; }
    const v = VP(); if (!drag) { const s = v.eye()[1] >= 0 ? 1 : -1; if (s !== side) { side = s; dirty = true; } } // the slider whose outboard side faces the viewer
    sync(); const W = v.size(), placed = [];
    const free = p => !placed.some(q => Math.abs(q[0] - p[0]) < SIZE && Math.abs(q[1] - p[1]) < SIZE);
    const act = drag && drag.h.id;
    specs.slice().sort((a, b) => (b.id === act) - (a.id === act) || a.prio - b.prio).forEach(h => {
      const val = h.id === act ? drag.v : h.value, s = h.id === act ? drag.h : h; let p = v.project(s.at(val)), off = h.id === act ? drag.off : [0, 0];
      // a handle seen along the way it moves can't be dragged: it goes until the view is turned
      if (p && !h.locked && h.id !== act) { const q = v.project(s.at(val + 5)), r = v.project(s.at(val - 5)), len = q && r ? Math.hypot(q[0] - r[0], q[1] - r[1]) : 0; if (len < (h.unit === "°" ? 9 : 4)) p = null; }
      if (p && (p[0] < 4 || p[1] < 4 || p[0] > W[0] - 4 || p[1] > W[1] - 4)) p = null;
      // two dots in one place: the later one steps aside by its own width, and keeps that while it is dragged
      if (p && h.id !== act && !free(p)) { off = [[0, -SIZE], [0, SIZE], [SIZE, 0], [-SIZE, 0]].find(d => free([p[0] + d[0], p[1] + d[1]])); if (!off) p = null; }
      if (p) p = [p[0] + off[0], p[1] + off[1]];
      h.b.style.display = p ? "" : "none"; if (!p) return; placed.push(p); h.p = p; h.off = off; h.b.style.left = p[0] + "px"; h.b.style.top = p[1] + "px"; h.b.classList.toggle("on", h.id === act);
    });
    box.classList.toggle("busy", !!drag);
    const h = specs.find(q => q.id === (act || hot)); bub.hidden = !h || !h.p || h.b.style.display === "none";
    if (!bub.hidden) { const val = act ? drag.v : h.value, t = h.locked ? `${h.name}: ${h.locked}` : `${h.name} ${num(val)}${h.unit === "°" ? "°" : " " + h.unit}`; if (bub.textContent !== t) bub.textContent = t; bub.classList.toggle("wide", !!h.locked);
      bub.style.left = clamp(h.p[0] + 18, 4, Math.max(4, W[0] - bub.offsetWidth - 6)) + "px"; bub.style.top = clamp(h.p[1] - 30, 4, W[1] - bub.offsetHeight - 6) + "px"; }
  }

  /* ---------- a drag ---------- */
  // the value whose dot is nearest the pointer: a few Newton steps along the handle's own path on the screen
  function solve(h, x, y, v0) {
    const V = VP(); let v = v0; const e = 0.2;
    for (let i = 0; i < 12; i++) { const p = V.project(h.at(v)), a = V.project(h.at(v + e)), b = V.project(h.at(v - e)); if (!p || !a || !b) return v0;
      const dx = (a[0] - b[0]) / (2 * e), dy = (a[1] - b[1]) / (2 * e), d2 = dx * dx + dy * dy; if (d2 < 1e-6) return v; const dv = clamp(((x - p[0]) * dx + (y - p[1]) * dy) / d2, -60, 60); v = clamp(v + dv, h.min - 50, h.max + 50); if (Math.abs(dv) < 1e-3) break; }
    return isFinite(v) ? v : v0;
  }
  const snap = (h, v, fine) => { const s = fine ? h.fine : h.step; return +clamp(Math.round(v / s) * s, h.min, h.max).toFixed(3); };
  function start(e, b) {
    if (e.button || drag) return; const specs0 = specs; dirty = dirty || SliderApp.busy(); sync(); const h = specs.find(q => q.id === b.dataset.h); if (!h) return; hot = h.id;
    e.preventDefault(); b.focus({ preventScroll: true }); if (h.locked) { VP().invalidate(); return; }
    const r = $s("view").getBoundingClientRect(), p = VP().project(h.at(h.value)) || [0, 0];
    drag = { h, b, id: e.pointerId, v: h.value, x0: e.clientX, y0: e.clientY, dx: p[0] - (e.clientX - r.left), dy: p[1] - (e.clientY - r.top), off: (specs0.find(q => q.id === h.id) || h).off || [0, 0], moved: false };
    try { b.setPointerCapture(e.pointerId); } catch (_) {}
    VP().invalidate();
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.id) return; drag.last = { x: e.clientX, y: e.clientY, fine: e.shiftKey };
    if (!drag.moved) { if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 2) return; drag.moved = true; Shell.step.begin(); SliderApp.setDrag(outline); }
    if (!drag.raf) drag.raf = requestAnimationFrame(() => { if (drag) { drag.raf = 0; apply(); } });
  }
  function apply() {
    if (!drag || !drag.last) return; const r = $s("view").getBoundingClientRect(), l = drag.last;
    const v = snap(drag.h, solve(drag.h, l.x - r.left + drag.dx, l.y - r.top + drag.dy, drag.v), l.fine);
    if (Math.abs(v - drag.v) > 1e-9) { drag.v = v; drag.h.set(v); } VP().invalidate();
  }
  function finish(ok) {
    if (!drag) return; const d = drag; if (d.moved && ok) { if (d.raf) cancelAnimationFrame(d.raf); apply(); }
    drag = null; clearOutline(); dirty = true; if (d.raf) cancelAnimationFrame(d.raf);
    try { d.b.releasePointerCapture(d.id); } catch (_) {}
    if (d.moved) { const same = Math.abs(d.v - d.h.value) < 1e-9; SliderApp.setDrag(null, ok || same); // what still waits is built, also when the value came back to where it was
      if (ok && !same) Shell.step.end(`${d.h.name} ${num(d.v)}${d.h.unit === "°" ? "°" : " mm"}`, "slider"); else Shell.step.cancel(); }
    const v = VP(); if (v) v.invalidate();
  }
  let kb = null; // the arrow keys: from the last typed value while its rebuild is still on its way
  function key(e, b) {
    if (e.key === "Escape") return; const dir = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!dir || e.ctrlKey || e.metaKey || e.altKey || drag) return; e.preventDefault();
    if (!(kb && kb.id === b.dataset.h && SliderApp.busy())) { dirty = true; sync(); const h = specs.find(q => q.id === b.dataset.h); kb = h && { id: h.id, h, v: h.value }; }
    if (!kb || kb.h.locked) return; const s = e.shiftKey ? kb.h.fine : kb.h.step, v = snap(Object.assign({}, kb.h, { step: s }), (dir > 0 ? Math.floor(kb.v / s + 1e-6) + 1 : Math.ceil(kb.v / s - 1e-6) - 1) * s);
    if (Math.abs(v - kb.v) < 1e-9) return; kb.v = v; kb.h.set(v); Shell.step.key(`${kb.h.name} ${num(v)}${kb.h.unit === "°" ? "°" : " mm"}`, "slider", b); hot = kb.id; VP().invalidate();
  }
  function wire(b) {
    const heat = id => { hot = id; const v = VP(); if (v) v.invalidate(); };
    b.addEventListener("pointerdown", e => start(e, b)); b.addEventListener("pointermove", move);
    b.addEventListener("pointerup", e => { if (drag && e.pointerId === drag.id) finish(true); }); b.addEventListener("pointercancel", () => finish(false));
    b.addEventListener("lostpointercapture", () => finish(true)); b.addEventListener("keydown", e => key(e, b)); b.addEventListener("contextmenu", e => e.preventDefault());
    b.addEventListener("wheel", e => { e.preventDefault(); const c = $s("view").querySelector("canvas"); if (c) c.dispatchEvent(new WheelEvent("wheel", { deltaY: e.deltaY, cancelable: true })); }, { passive: false }); // still zooms
    b.addEventListener("pointerenter", () => { if (!drag) heat(b.dataset.h); }); b.addEventListener("pointerleave", () => { if (!drag && hot === b.dataset.h) heat(document.activeElement && document.activeElement.classList.contains("hdl") ? document.activeElement.dataset.h : null); });
    b.addEventListener("focus", () => heat(b.dataset.h)); b.addEventListener("blur", () => { if (!drag) heat(null); });
  }

  /* ---------- the switch, beside Dimensions ---------- */
  A.setOn = v => { finish(false); on = !!v; try { localStorage.setItem(KEY, on ? "1" : "0"); } catch (_) {} dirty = true; A.tabShown(); };
  A.tabShown = () => { if (!btn) return; if (drag && !shown()) finish(false); btn.hidden = Shell._test.getTab() !== "slider" || !VP(); btn.setAttribute("aria-pressed", String(on)); btn.classList.toggle("on", on); layout(); const v = VP(); if (v) v.invalidate(); };
  A.refresh = () => { dirty = true; if (!drag || !drag.moved) return; clearOutline(); }; // after every slider build
  A.dragging = () => !!(drag && drag.moved);
  A.list = () => { sync(); return specs; };
  A.init = () => {
    const view = $s("view"), v = VP(), ctl = $s("dimCtl"); if (!view || !v || !ctl) return;
    svg = document.createElementNS(NS, "svg"); svg.id = "handleSvg"; svg.setAttribute("aria-hidden", "true"); box = document.createElement("div"); box.id = "handleBox"; box.setAttribute("role", "group"); box.setAttribute("aria-label", "Slider handles");
    bub = document.createElement("div"); bub.id = "handleTip"; bub.hidden = true; view.append(svg, box, bub);
    btn = document.createElement("button"); btn.type = "button"; btn.id = "handleBtn"; btn.title = "Drag dots on the slider to size it. Shift for fine steps, Esc to cancel."; btn.innerHTML = '<span class="dimDot"></span>Handles';
    ctl.insertBefore(btn, ctl.firstChild); btn.addEventListener("click", () => A.setOn(!on));
    document.addEventListener("keydown", e => { if (e.key === "Escape" && drag) { e.preventDefault(); e.stopPropagation(); finish(false); } else if (e.key === "Shift" && drag && drag.last) { drag.last.fine = true; } }, true);
    window.addEventListener("blur", () => finish(true)); v.onFrame(layout); A.tabShown();
  };
  return A;
})();
