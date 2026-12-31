/* ============================================================================
   LINK -- ties the skid and the slider together (spec §4–§6, §8).
   Pure functions plus a small state object (the "link" half of the combined
   design link). Everything geometric goes through the interface (interface.js)
   and the Match-skid tab builder (match-tab.js); this file owns placement,
   the per-side context the slider build uses, the screw stack and the
   assembly status chain.
   ========================================================================== */
const LINK_DEFAULTS = {
  skidAtX: null,        // slider x of the skid centre (null = sliderLength / 2)
  bodyTopZ: null,       // slider flat face vs skid belly (null = lowest z of the contact outline, D2)
  skidFlip: false,      // slider fitted rear-first
  boltDia: 3.3,         // D3: M3 clearance (v0.33.0: 3.3, the skid's own, Skid_Pocket_Width_and_Screw_Hint_Spec.md C7)
  cbOn: true, cbScrew: "m3", cbDia: 6.2, cbDepth: 2.0, // v0.33.0 (C8): the shared M3 socket-head counterbore (was 6.0 × 2.0); v0.36.0: only as deep as leaves 3.0 mm of a 5 mm tab under the head (tabCbDepth())
  margin: 0,            // D4: strict mirror
  relief: 0.6,          // bond web set-back from the rail face
  overrides: {},        // per-hole slider Ø, by hole id
  matchHoles: true,     // standoff tab / through-body: take hole positions from the skid
  explode: 0, showRails: true, showScrews: true, ghosts: true, nameDetail: "standard", railSide: "L",
  orient: "flatUp",     // v0.2.0: sliders sit flat face up in T (a constant; hashed, so corrected sets get new tags)
  bottomZ: null,        // v0.3.5 Slider height: the slider's lowest point vs the skid's lowest point (mm), or "auto"; null = the older rule (D2 / D2')
  copySkidBottom: false,// v0.3.6: where they meet, the slider's bottom copies the skid's (offset by the Slider height)
  copyBlend: 6,         // v0.3.6: mm over which the copy eases back into the slider's own shape at each end of the overlap
  copyMode: "exact",   // v0.3.8: "exact" = the v0.3.6 copy (older links keep it) | "smooth" = Slider_Smooth_Copy_Spec.md (ticking the copy gives it)
  copyRadius: 30,       // v0.3.8 Smooth: round every bend of the rock face's lowest line to at least this radius (mm)
  copyHug: 40,          // v0.3.8 Smooth: how closely the line follows the skid's end ramps (%); the belly is always flush
  copyOutside: "taper", // v0.3.8 Smooth: outside the skid "taper" = one smooth rise to the slider's own tips | "own" = ease back to the slider's own shape over copyBlend
  pitch: 0,             // v0.3.7: degrees the slider is turned against the skid, + = the slider's truck-front end up
  pitchPivot: "skid",   // v0.3.7: the point on the flat face that stays put as the pitch changes: "skid" (above the skid centre) | "rear" | "front" (end)
  topZ: null,           // v0.5.3 Top (Smooth copy only): the flat face's height above the skid's lowest point, above the skid centre after the pitch (mm); null = Auto (the bottom + the slider's own depth)
  copyFloor: false      // v0.5.3 Keep the whole slider above the skid: nothing below the skid's belly plane, over the whole length (turned on with the Top)
};
// v0.33.0: the older browser checks open with the earlier fresh M3 sizes (see slider-ui.js SL_OLD_M3)
if (typeof window !== "undefined" && window.__rssdOldM3Fresh) Object.assign(LINK_DEFAULTS, { boltDia: 3.4, cbDia: 6.0, cbDepth: 2.0 });
/* link keys added after v0.3.3: left out of the set tag while at their default, so older sets keep their tags */
const LINK_UNHASHED_DEFAULTS = ["bottomZ", "copySkidBottom", "copyBlend", "pitch", "pitchPivot", "copyMode", "copyRadius", "copyHug", "copyOutside", "topZ", "copyFloor"];
/* v0.36.0 (Next_Level_Roadmap_Spec.md R1.3): how deep an M3 counterbore goes in a tab of this thickness: the skid's 3.4, but
   leaving 3 mm of tab under the bolt head. (A deliberate exception to "the slider's holes match the skid's".) */
const TAB_CB_SEAT = 3.0, TAB_CB_THIN = 2.5; // mm under the head: what a fresh slider keeps; below THIN the panel says so
const tabCbDepth = (thick, full) => +Math.max(0.2, Math.min(full || 3.4, thick - TAB_CB_SEAT)).toFixed(2);
const STOCK_LEN = [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80];

function makeLink(SK, SL) {
  const IF = makeInterface(SK), MT = makeMatchTab(SK, SL, IF);
  const SC = typeof makeSmoothCopy === "function" ? makeSmoothCopy(SL) : null; // v0.3.8 (absent in the frozen oracles)
  /* v0.38.0: a flat-sided underside or a flat run has its own bottom, so Copy the skid's bottom (and with it Top)
     is off while one is on; the setting is kept. Set from the slider's P at the start of prepSliderP. */
  let ownBottom = false;
  const copyOn = () => !!st.copySkidBottom && !ownBottom;
  const smoothOn = () => !!(copyOn() && st.copyMode === "smooth" && SC);
  /* v0.5.3 Top mode (Slider_Top_Height_Spec.md): the top set separately from the bottom; Smooth copy only */
  const topSet = () => st.topZ !== null && st.topZ !== undefined && st.topZ !== "" && st.topZ !== "auto" && isFinite(+st.topZ);
  const topOn = () => smoothOn() && topSet();
  const st = Object.assign({}, LINK_DEFAULTS, { overrides: {} });
  let getSkid = () => null;            // -> { P, M } of the skid's current build, or null
  let parts = { skid: true, slider: true };
  let ifCache = { M: null, val: null };

  function setSkidSource(fn) { getSkid = fn; }
  function setParts(p) { parts = Object.assign({}, parts, p); }
  function getParts() { return Object.assign({}, parts); }
  function getState() { const o = {}; Object.keys(LINK_DEFAULTS).forEach(k => { o[k] = k === "overrides" ? Object.assign({}, st.overrides) : st[k]; }); return o; }
  let legacyOrient = false; // the last loaded link came from v0.1.0 (no "orient": sliders were placed upside down)
  function setState(o) {
    legacyOrient = !!o && Object.keys(o).length > 0 && !("orient" in o);
    Object.keys(LINK_DEFAULTS).forEach(k => {
      if (o && k in o) st[k] = k === "overrides" ? Object.assign({}, o[k] || {}) : o[k];
      else st[k] = k === "overrides" ? {} : LINK_DEFAULTS[k];
    });
  }
  const PLACE_KEYS = ["skidAtX", "bodyTopZ", "skidFlip", "boltDia", "cbOn", "cbScrew", "cbDia", "cbDepth", "margin", "relief", "overrides", "matchHoles", "bottomZ", "copySkidBottom", "copyBlend", "pitch", "pitchPivot", "copyMode", "copyRadius", "copyHug", "copyOutside", "topZ", "copyFloor"];
  function resetPlacement() { PLACE_KEYS.forEach(k => { st[k] = k === "overrides" ? {} : LINK_DEFAULTS[k]; }); }
  const linked = () => parts.skid && parts.slider && !!getSkid();
  function ifaces() {
    const S = getSkid(); if (!S) return null;
    if (ifCache.M !== S.M) ifCache = { M: S.M, val: IF.interfaces(S.M, S.P) };
    return ifCache.val;
  }
  const frontSign = skP => (skP.frontEnd === "B" ? -1 : 1);
  /* which skid face each slider uses: the slider app's own built side is the
     right-hand one (+Y in its world frame, x running rearward) */
  function sideMap(skP) { const f = frontSign(skP); return { f, R: -f, L: f }; }

  function lowestZ(I) { let z = Infinity; [I.plus, I.minus].forEach(ri => ri.contacts.forEach(c => c.forEach(p => { z = Math.min(z, p[1]); }))); return isFinite(z) ? z : 0; }
  /* v0.3.5: how far the slider reaches below its flat face -- its deepest point,
     from the closed-form thickness field (plus a lip or end wall pointing down) */
  function sliderDepth(slP) {
    if (slP && typeof slP._bottomScale === "function") slP = Object.assign({}, slP, { _bottomScale: null, _extraStations: null, _bottomEdges: null }); // the slider's OWN depth
    const L = +slP.sliderLength || 0, U = +slP.sliderWidth || 0; if (!(L > 0 && U > 0)) return 0;
    const nx = Math.max(48, Math.ceil(L)), nu = 28, t = (x, u) => SL.taperedRailThicknessAt(slP, SL.clamp(x, 0, L), SL.clamp(u, 0, U), U);
    let m = 0;
    for (let i = 0; i <= nx; i++) { const x = L * i / nx; for (let j = 0; j <= nu; j++) m = Math.max(m, t(x, U * j / nu)); }
    if (slP.lipEnabled && slP.lipDir === "down" && SL.lipLine) {
      const line = SL.lipLine(slP, L), lt = Math.max(0.4, +slP.lipThickness || 0), inb = slP.lipEdge === "inboard";
      const foot = x => { let f = 0; for (const k of [0, 0.5, 1]) f = Math.max(f, t(x, inb ? lt * k : U - lt * k)); return f; };
      for (let i = 0; i <= nx; i++) { const x = L * i / nx; m = Math.max(m, foot(x) + Math.max(0, line.at(x))); }
      if (slP.endWallOn) {
        const rear = slP.endWallEnd === "rear", xe = rear ? L : 0, H = +slP.endWallHeight > 0 ? +slP.endWallHeight : Math.max(0.5, line.at(xe));
        for (let j = 0; j <= nu; j++) m = Math.max(m, t(xe, U * j / nu) + H);
      }
    }
    return m;
  }
  const skidAtXOf = slP => { const L = +slP.sliderLength || 0; return (st.skidAtX === null || st.skidAtX === "" || !isFinite(+st.skidAtX)) ? L / 2 : +st.skidAtX; };
  /* the slider's thickness beside the tab (u = tab thickness), the most of it at any on-face hole */
  function tabSideThickness(slP, I, skidAtX, sigma) {
    const L = +slP.sliderLength || 0, U = +slP.sliderWidth || 0, u = SL.clamp(Math.max(0.6, +slP.mountTabThickness || 5), 0, U);
    let t = 0;
    [I.plus, I.minus].forEach(ri => ri.holes.forEach(h => { if (!h.onFace) return; t = Math.max(t, SL.taperedRailThicknessAt(slP, SL.clamp(skidAtX - sigma * h.x, 0, L), u, U)); }));
    return t;
  }
  /* ---------------- v0.3.6 bottom curves (Slider_Arrow_and_JSON_IO_Spec.md C) ---------------- */
  /* the skid's bottom line along x in I: the lower edge of its rail-face contact outline (the
     higher of the two rails where they differ, so the slider never goes below either) */
  function skidBottomLine(I) {
    const pts = [];
    [I.plus, I.minus].forEach(ri => ri.contacts.forEach(c => { const ch = IF.chains(c); if (ch.monotone) pts.push(ch.lower.slice().sort((a, b) => a[0] - b[0])); }));
    if (!pts.length) return null;
    let x0 = Infinity, x1 = -Infinity; pts.forEach(l => { x0 = Math.min(x0, l[0][0]); x1 = Math.max(x1, l[l.length - 1][0]); });
    const at1 = (l, x) => { if (x < l[0][0] - 1e-9 || x > l[l.length - 1][0] + 1e-9) return null; for (let i = 1; i < l.length; i++) if (x <= l[i][0] + 1e-12) { const a = l[i - 1], b = l[i], d = b[0] - a[0]; return d > 1e-12 ? a[1] + (b[1] - a[1]) * (x - a[0]) / d : Math.max(a[1], b[1]); } return l[l.length - 1][1]; };
    const at = x => { let z = null; pts.forEach(l => { const v = at1(l, x); if (v !== null) z = z === null ? v : Math.max(z, v); }); return z; };
    const xs = []; pts.forEach(l => l.forEach(p => xs.push(p[0])));
    return { x0, x1, at, xs };
  }
  /* the slider's lowest point across its width at local x (bodyTopZ - deepest thickness) */
  const deepest = (P, x) => { const U = +P.sliderWidth || 0, L = +P.sliderLength || 0; let m = 0; for (let j = 0; j <= 24; j++) m = Math.max(m, SL.taperedRailThicknessAt(P, SL.clamp(x, 0, L), U * j / 24, U)); return m; };
  /* Step 1: both bottom lines over the overlap, and the gap (+ = the slider rides higher than its target) */
  function bottomProfiles(slP, ctx) {
    if (!ctx || !ctx.plc) return null;
    const line = skidBottomLine(ctx.I); if (!line) return null;
    const plc = ctx.plc, L = +slP.sliderLength || 0, h = plc.height, d = h ? h.want : (plc.bodyTopZ - sliderDepth(slP) - lowestZ(ctx.I));
    // the overlap: the skid's x-range that falls on the slider
    const xA = Math.max(line.x0, Math.min(plc.xIAt(0), plc.xIAt(L))), xB = Math.min(line.x1, Math.max(plc.xIAt(0), plc.xIAt(L)));
    if (!(xB > xA + 0.5)) return null;
    const n = 200, x = [], skid = [], slider = [], gap = [];
    let below = 0, above = 0, ss = 0, atWorst = null;
    if (plc.pitch) { /* v0.3.8: a pitched slider is measured at its true rock-face points (each local x mapped
         through the pitch), not straight down from the flat face above the skid's x */
      const m = Math.max(200, Math.ceil(L / 0.25));
      for (let i = 0; i <= m; i++) {
        const xl = L * i / m, q = plc.toI(xl, plc.vFlat - plc.up * deepest(slP, xl));
        if (q[0] < xA - 1e-9 || q[0] > xB + 1e-9) continue;
        const zk = line.at(q[0]); if (zk === null) continue;
        const g = q[1] - (zk + d);
        x.push(q[0]); skid.push(zk); slider.push(q[1]); gap.push(g); ss += g * g;
        if (-g > below) { below = -g; atWorst = q[0]; } if (g > above) above = g;
      }
      return { x, skid, slider, gap, below, above, rms: Math.sqrt(ss / Math.max(1, gap.length)), atWorst, overlap: [xA, xB], d, line };
    }
    for (let i = 0; i <= n; i++) {
      const xi = xA + (xB - xA) * i / n, zk = line.at(xi); if (zk === null) continue;
      const xl = plc.flatXAt(xi), zs = plc.flatZAt(xi) - deepest(slP, xl) / plc.cos, g = zs - (zk + d);
      x.push(xi); skid.push(zk); slider.push(zs); gap.push(g); ss += g * g;
      if (-g > below) { below = -g; atWorst = xi; } if (g > above) above = g;
    }
    return { x, skid, slider, gap, below, above, rms: Math.sqrt(ss / Math.max(1, gap.length)), atWorst, overlap: [xA, xB], d, line };
  }
  /* Step 3 (the option): inside the overlap, scale the slider's thickness at each station so its lowest
     point lands on the skid's line + d; ease back to the slider's own shape over copyBlend at each end.
     Returns the hook (k(x) on slider-local x) and the extra loft stations, or null. */
  function copyHook(slP, ctx) {
    const plc = ctx.plc, line = skidBottomLine(ctx.I); if (!line || !plc.height) return null;
    const L = +slP.sliderLength || 0, d = plc.height.want, blend = Math.max(0, +st.copyBlend || 0);
    const loc = xi => plc.flatXAt(xi);
    const la = Math.max(0, Math.min(loc(line.x0), loc(line.x1))), lb = Math.min(L, Math.max(loc(line.x0), loc(line.x1)));
    if (!(lb > la + 0.5)) return null;
    const own = Object.assign({}, slP, { _bottomScale: null, _extraStations: null, _bottomEdges: null });
    const tMin = 1.5, step = 0.5, xs = [], ks = []; let clamped = 0, clampAt = null;
    const kAt = xl => { const xi = plc.xIAt(xl), zk = line.at(xi); if (zk === null) return 1; const T = (plc.flatZAt(xi) - (zk + d)) * plc.cos, tm = deepest(own, xl); if (!(tm > 1e-6)) return 1;
      let TT = T; if (TT < tMin) { if (tMin - TT > clamped) { clamped = tMin - TT; clampAt = xl; } TT = tMin; } return TT / tm; };
    for (let xl = la; xl <= lb + 1e-9; xl += step) { xs.push(xl); ks.push(kAt(xl)); }
    if (xs[xs.length - 1] < lb - 1e-9) { xs.push(lb); ks.push(kAt(lb)); }
    const kA = ks[0], kB = ks[ks.length - 1], ss = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
    const fn = x => {
      if (x < la) { if (!(blend > 0) || la - x >= blend) return 1; return 1 + (kA - 1) * ss(1 - (la - x) / blend); }
      if (x > lb) { if (!(blend > 0) || x - lb >= blend) return 1; return 1 + (kB - 1) * ss(1 - (x - lb) / blend); }
      const f = (x - la) / step, i = Math.min(xs.length - 2, Math.max(0, Math.floor(f))), t = SL.clamp(f - i, 0, 1);
      return ks[i] + (ks[i + 1] - ks[i]) * t;
    };
    const stations = [];
    for (let x = la - blend; x <= lb + blend + 1e-9; x += 1.0) if (x > 0 && x < L) stations.push(+x.toFixed(4));
    line.xs.forEach(xi => { const xl = loc(xi); if (xl > 0 && xl < L) stations.push(xl); });
    return { fn, stations, la, lb, clamped, clampAt };
  }
  /* Fit slider shape to skid (the helper): a bounded coordinate search over the slider's own taper
     controls that makes its bottom follow the skid's over the overlap as closely as it can without
     going below it. Pure: returns the values, the caller writes them into the controls. */
  function fitSliderBottom(slP, ctx) {
    if (!ctx || !ctx.plc) return null;
    const skP = ctx.skP, I = ctx.I;
    const keys = [["thicknessFront", 1.5, 10, 0.5], ["thicknessRear", 1.5, 10, 0.5], ["thicknessPeak", 4, 24, 0.5], ["taperPeakPosition", 0, 1, 0.05], ["taperSharpness", 0.2, 1, 0.05]];
    const base = Object.assign({}, slP, { _bottomScale: null, _extraStations: null, _bottomEdges: null });
    const score = Q => { const plc = placement(Q, skP, I), bp = bottomProfiles(Q, { plc, I }); if (!bp) return Infinity; return bp.below * 20 + bp.rms + 0.02 * bp.above; };
    let cur = Object.assign({}, base), best = score(cur); const before = best;
    for (const [k, lo, hi, st0] of keys) if (!isFinite(+cur[k])) cur[k] = lo;
    for (let pass = 0; pass < 6; pass++) {
      let improved = false;
      for (const [k, lo, hi, st0] of keys) {
        for (let stp = st0 * 4; stp >= st0 - 1e-9; stp /= 2) {
          for (const sg of [1, -1]) {
            const v = SL.clamp(Math.round((+cur[k] + sg * stp) / st0) * st0, lo, hi);
            if (Math.abs(v - +cur[k]) < 1e-9) continue;
            const Q = Object.assign({}, cur, { [k]: +v.toFixed(4) });
            if (k === "thicknessPeak") Q.thicknessInboard = Math.max(+Q.thicknessInboard || 0, v); // inboard >= peak
            const sc = score(Q); if (sc < best - 1e-6) { best = sc; cur = Q; improved = true; }
          }
        }
      }
      if (!improved) break;
    }
    const out = {}; keys.forEach(([k]) => { out[k] = cur[k]; }); out.thicknessInboard = cur.thicknessInboard;
    return { values: out, before, after: best, improved: best < before - 1e-6 };
  }
  /* v0.3.8 Lower until smooth: the highest Slider height (at or below the current one) at which the smooth
     copy reaches the asked radius everywhere with no bolt conflict. trial(bz) -> a freshly prepped P at
     Slider height bz. Bracket 1 .. 8 mm down, then 5 bisections, rounded down to 0.05. */
  function lowerUntilSmooth(trial, w0) {
    const good = P => { const c = P && P._copy; return !!(c && c.smooth && !c.conflicts && !c.gave && c.reached >= c.radius - 0.5); };
    const at = dz => +(w0 - dz).toFixed(2);
    if (good(trial(at(0)))) return { bottomZ: at(0), already: true, tries: 1 };
    let lo = 0, hi = null, tries = 1;
    for (const dz of [1, 2, 3, 4.5, 6, 8]) { tries++; if (good(trial(at(dz)))) { hi = dz; break; } lo = dz; }
    if (hi === null) return { bottomZ: null, tries };
    for (let k = 0; k < 5; k++) { const mid = (lo + hi) / 2; tries++; if (good(trial(at(mid)))) hi = mid; else lo = mid; }
    let v = +(w0 - Math.ceil(hi / 0.05 - 1e-9) * 0.05).toFixed(2);
    tries++; if (!good(trial(v))) v = at(hi);
    return { bottomZ: v, tries };
  }
  /* v0.3.5: the band of heights the tab's screw heads occupy (Match skid / standoff tab):
     each on-face hole's centre +- the head (counterbore) radius + 0.3 clearance */
  function headBand(slP, I) {
    const o = tabOpts(slP), rH = (o.cbOn ? +o.cbDia : 1.8 * (+o.boltDia || 3.4)) / 2 + 0.3;
    let lo = Infinity, hi = -Infinity;
    [I.plus, I.minus].forEach(ri => ri.holes.forEach(h => { if (!h.onFace) return; lo = Math.min(lo, h.z - rH); hi = Math.max(hi, h.z + rH); }));
    return isFinite(lo) ? { lo, hi, rH } : null;
  }
  /* the highest on-face skid hole (either rail), or null */
  function topHoleZ(I) { let z = -Infinity; [I.plus, I.minus].forEach(ri => ri.holes.forEach(h => { if (h.onFace) z = Math.max(z, h.z); })); return isFinite(z) ? z : null; }
  /* Placement (spec §4, fix v0.2.0): in the truck frame every slider sits FLAT FACE UP at
     bodyTopZ with its body (the rock face) below, whatever its taperSide.
       taperSide "under": the flat face is the top plane, local +v is truck-up   (up = +1)
       taperSide "top":   the flat face is v = 0 (the bed face), +v is truck-down (up = -1)
     For "under" the arithmetic is exactly v0.1.0's, so those builds stay byte-identical. */
  function placement(slP, skP, I) {
    const f = frontSign(skP), sigma = st.skidFlip ? -f : f, L = +slP.sliderLength || 0;
    const fl = SL.bodyFlipped(slP), up = fl ? 1 : -1;
    const vFlat = fl ? SL.bodyTopAtX(slP, SL.clamp(L / 2, 0, L), slP.sliderWidth) : 0; // v of the flat face (a plane)
    const autoX = L / 2;
    let autoZ = I ? lowestZ(I) : 0, autoRule = "belly";
    if (I && slP.frameMountStyle === "integrated" && st.matchHoles) { // D2': the bolts sit at the slider's own bolt height
      const zt = topHoleZ(I);
      if (zt !== null) { autoZ = zt + (+slP.intBoltHeight || 0); autoRule = "bolt"; }
    }
    const skidAtX = (st.skidAtX === null || st.skidAtX === "" || !isFinite(+st.skidAtX)) ? autoX : +st.skidAtX;
    let bodyTopZ = (st.bodyTopZ === null || st.bodyTopZ === "" || !isFinite(+st.bodyTopZ)) ? autoZ : +st.bodyTopZ;
    /* v0.3.7 Pitch: the slider is turned about the truck's Y axis by `pitch` degrees (+ = its
       truck-front end up) about a point on its flat face (above the skid centre -- the default, so
       the tab and its screws stay where they are -- or the rear or front end), after it has been placed level as below. The tab is laid out through toLocal,
       so it still mirrors the skid exactly; only the plate tilts. shiftAt(x) is how far the flat
       face above truck x has moved up. Pitch 0 keeps every function below exactly as before. */
    const pDeg = +st.pitch, th = (isFinite(pDeg) && Math.abs(pDeg) > 1e-9) ? SL.clamp(pDeg, -30, 30) * Math.PI / 180 : 0;
    const fs = f * sigma, xFrontL = fs > 0 ? 0 : L, xRearL = fs > 0 ? L : 0;
    const pivot = st.pitchPivot === "rear" || st.pitchPivot === "front" ? st.pitchPivot : "skid";
    const xPiv = pivot === "front" ? xFrontL : pivot === "skid" ? skidAtX : xRearL;
    const dp = -fs * (xPiv - skidAtX), tn = Math.tan(th), cs = Math.cos(th), sn = Math.sin(th);
    const shiftAt = xI => th ? (f * xI - dp) * tn : 0;
    const dz0 = shiftAt(0);
    /* v0.3.5 Slider height: the slider's lowest point bottomZ above the skid's
       lowest point; the flat face follows from the slider's own depth. A
       through-body slider can't sit so high that a bolt has no body under it. */
    let height = null;
    const autoH = st.bottomZ === "auto";
    const bottomNum = st.bottomZ !== null && st.bottomZ !== "" && isFinite(+st.bottomZ);
    if (I && slP._heightPin && (autoH || bottomNum || topOn())) {
      // v0.3.8 Smooth copy: re-placing after the copy keeps the height the copy was solved at
      height = slP._heightPin.height; bodyTopZ = slP._heightPin.Z0;
    } else if (I && (autoH || bottomNum || topOn())) {
      const zLow = lowestZ(I), depth = sliderDepth(slP);
      /* Auto (E.4): flush with the skid -- unless the slider's screws go through a tab beside the body
         (Match skid, standoff tab), whose heads the body must not cover: then the lowest height >= 0
         that keeps every head clear (the body wholly above them, or wholly below at 0) */
      let asked = autoH ? 0 : bottomNum ? +st.bottomZ : 0, autoWhy = autoH ? "flush" : null;
      if (autoH && slP.frameMountStyle !== "integrated") {
        const hc = headBand(slP, I);
        // v0.3.7: with a pitch the body moves by a different amount at each hole, so the band is taken hole by hole
        const hcp = hc && th ? (() => { let lo = Infinity, hi = -Infinity; [I.plus, I.minus].forEach(ri => ri.holes.forEach(h => { if (!h.onFace) return; lo = Math.min(lo, h.z - hc.rH - shiftAt(h.x)); hi = Math.max(hi, h.z + hc.rH - shiftAt(h.x)); })); return { lo, hi }; })() : hc;
        if (hc && !(zLow + depth <= hcp.lo)) {
          // the body beside the tab (its thickness there, not a down lip further out) must sit above the heads
          const tTab = tabSideThickness(slP, I, skidAtXOf(slP), sigma);
          asked = Math.max(0, hcp.hi + tTab / cs - depth - zLow); autoWhy = "heads";
        }
      }
      let want = asked, limit = null, limitHole = null;
      if (slP.frameMountStyle === "integrated" && st.matchHoles && smoothOn()) {
        /* v0.3.8 Smooth copy: the rock face follows the skid line + d, so each bolt's bore (wall 1.0) and
           head pocket + rim flare (wall 0.6) need the skid line under them to sit low enough. Swept round
           each circle in the slider's (pitched) frame; independent of the slider's own shape. */
        const line = skidBottomLine(I), r = Math.max(0.5, (+slP.intBoltDia || 3.2) / 2), R = Math.max(r, (+slP.intHeadDia || 0) / 2);
        const hasHead = slP.intBoreStyle !== "plain" && R > r + 0.05, circles = [[r, 1.0]];
        if (hasHead) circles.push([R + Math.max(0, +slP.intPocketChamfer || 0), 0.6]);
        if (line) [I.plus, I.minus].forEach(ri => ri.holes.forEach(h => { if (!h.onFace) return;
          for (const [rho, wall] of circles) for (let k = -40; k <= 40; k++) {
            const dx = rho * k / 40, D = Math.sqrt(Math.max(0, rho * rho - dx * dx)) + wall;
            const X = h.x + f * (cs * dx + sn * D), Z = h.z + sn * dx - cs * D, zk = line.at(X); if (zk === null) continue;
            const l = Z - zk - 0.03; if (limit === null || l < limit) { limit = l; limitHole = h.id; }
          } }));
        /* v0.5.3 Top mode: the bottom stays where it was asked; a bolt that needs more body than the skid leaves
           gets it locally (the solve's bolt wall wins there) instead of the whole slider moving down */
        if (limit !== null && want > limit && !topOn()) want = limit;
      } else if (slP.frameMountStyle === "integrated" && st.matchHoles) {
        const r = Math.max(0.5, (+slP.intBoltDia || 3.2) / 2);
        [I.plus, I.minus].forEach(ri => ri.holes.forEach(h => { if (!h.onFace) return; const l = th ? h.z - r - 1.05 - zLow - shiftAt(h.x) - (depth - deepest(slP, SL.clamp(skidAtX - fs * f * h.x, 0, L))) : h.z - r - 0.8 - zLow; if (limit === null || l < limit) { limit = l; limitHole = h.id; } }));
        if (limit !== null && want > limit) want = limit;
      }
      let top = null;
      if (topOn()) {
        /* v0.5.3 Top: the flat face is set on its own; the bottom (want) is unchanged and the Smooth solve fills
           the slider between them. Lowest top: every through-body bolt's bore (wall 1.0) and head pocket + rim
           flare (wall 0.6) keep their wall above too (distance to the flat face along the slider's thickness
           direction), and the slider keeps 1.5 mm over the skid line + bottom. Measured above the skid centre. */
        const askedT = +st.topZ; let tmin = -Infinity, tHole = null, tWhy = null;
        if (slP.frameMountStyle === "integrated" && st.matchHoles) {
          const r = Math.max(0.5, (+slP.intBoltDia || 3.2) / 2), R = Math.max(r, (+slP.intHeadDia || 0) / 2);
          const circles = [[r, 1.0, "bore"]]; if (slP.intBoreStyle !== "plain" && R > r + 0.05) circles.push([R + Math.max(0, +slP.intPocketChamfer || 0), 0.6, "head pocket"]);
          [I.plus, I.minus].forEach(ri => ri.holes.forEach(h => { if (!h.onFace) return;
            for (const [rho, wall, why] of circles) { const need = h.z - shiftAt(h.x) + (rho + wall) / cs - zLow + dz0; if (need > tmin) { tmin = need; tHole = h.id; tWhy = why; } } }));
        }
        const line = skidBottomLine(I);
        if (line) for (let X = line.x0; X <= line.x1 + 1e-9; X += 0.25) { const zk = line.at(X); if (zk === null) continue; const need = zk + want + 1.5 / cs - zLow + dz0 - shiftAt(X); if (need > tmin + 1e-9) { tmin = need; tHole = null; tWhy = "wall"; } }
        if (st.copyFloor) { // the floor: both ends of the (pitched) flat face keep 1.5 mm of slider above the belly plane
          for (const xl of [0, L]) { const dd = -fs * (xl - skidAtX) - dp, need = Math.max(0, want) + 1.5 * cs - dd * sn + dz0; if (need > tmin + 1e-9) { tmin = need; tHole = null; tWhy = "floor"; } }
        }
        const tw = Math.max(askedT, tmin);
        top = { asked: askedT, want: tw, min: tmin, limited: tw > askedT + 1e-9, hole: tHole, why: tWhy, wall: tWhy === "bore" ? 1.0 : 0.6 };
        bodyTopZ = zLow + tw - dz0;
      } else bodyTopZ = zLow + want + depth;
      height = { zLow, depth, asked, want, limit, limitHole, limited: want < asked - 1e-9, auto: autoH, autoWhy, top };
    }
    const vRef = vFlat; // kept for older readers: the flat face's v
    const W = skP.widY, rt = skP.railThk;
    const plc = {
      f, sigma, skidAtX, bodyTopZ, autoX, autoZ, autoRule, vRef, vFlat, up, W, railThk: rt, height,
      toLocal: up > 0 ? (x, z) => [skidAtX - sigma * x, z - bodyTopZ + vFlat] : (x, z) => [skidAtX - sigma * x, vFlat - (z - bodyTopZ)],
      toI: up > 0 ? (xs, v) => [sigma * (skidAtX - xs), v - vFlat + bodyTopZ] : (xs, v) => [sigma * (skidAtX - xs), bodyTopZ - (v - vFlat)],
      /* slider-local point -> truck frame T, for the slider fitted on skid face s */
      toT: up > 0 ? (s, x, u, v) => [sigma * (skidAtX - x), s * (W / 2 + rt + u), v - vFlat + bodyTopZ]
                  : (s, x, u, v) => [sigma * (skidAtX - x), s * (W / 2 + rt + u), bodyTopZ - (v - vFlat)],
      /* the v-mirror is a reflection too, so it flips the winding as well */
      flips: s => ((-sigma * s) < 0) !== (up < 0),
      /* v0.3.7: the flat face above truck x (height, slider-local x), a slider-local x in truck x, cos of the pitch */
      flatZAt: () => bodyTopZ, flatXAt: xI => skidAtX - sigma * xI, xIAt: xl => sigma * (skidAtX - xl), cos: 1,
      pitch: 0, pivot, levelZ: bodyTopZ, dz0: 0, rise: { front: 0, skid: 0, rear: 0 }, xFrontL, xRearL
    };
    if (th) {
      /* level frame: d = truck-forward distance from the skid centre, b = height above the level flat face (truck-up);
         turned by th about (dp, 0). Rotations keep handedness, so flips() is unchanged. */
      const Z0 = bodyTopZ;
      const fwd = (x, v) => { const dd = -fs * (x - skidAtX) - dp, b = up * (v - vFlat); return [dp + dd * cs - b * sn, dd * sn + b * cs]; };
      const back = (xI, z) => { const dd = f * xI - dp, b = z - Z0; return [dp + dd * cs + b * sn, -dd * sn + b * cs]; };
      const endRise = xl => (-fs * (xl - skidAtX) - dp) * sn;
      Object.assign(plc, {
        bodyTopZ: Z0 + dz0, levelZ: Z0, pitch: SL.clamp(pDeg, -30, 30), dz0, cos: cs,
        toLocal: (xI, z) => { const r = back(xI, z); return [skidAtX - fs * r[0], vFlat + up * r[1]]; },
        toI: (x, v) => { const r = fwd(x, v); return [f * r[0], Z0 + r[1]]; },
        toT: (s, x, u, v) => { const r = fwd(x, v); return [f * r[0], s * (W / 2 + rt + u), Z0 + r[1]]; },
        flatZAt: xI => Z0 + shiftAt(xI),
        flatXAt: xI => skidAtX - fs * (dp + (f * xI - dp) / cs),
        xIAt: xl => f * fwd(xl, vFlat)[0],
        rise: { front: endRise(xFrontL), skid: -dp * sn, rear: endRise(xRearL) }
      });
    }
    return plc;
  }
  function tabOpts(slP) {
    return { thick: Math.max(0.6, +slP.mountTabThickness || 5), relief: Math.max(0, +st.relief || 0), margin: Math.max(0, +st.margin || 0),
      boltDia: +st.boltDia || 3.4, cbOn: !!st.cbOn, cbDia: +st.cbDia || 6, cbDepth: +st.cbDepth || 2, overrides: st.overrides || {} };
  }

  /* the context a slider build needs: interfaces per side, placement, tab options */
  function context(slP) {
    if (!linked()) return null;
    const S = getSkid(), I = ifaces(); if (!I) return null;
    const sm = sideMap(S.P), plc = placement(slP, S.P, I), o = tabOpts(slP);
    const RI = { R: I.bySide(sm.R), L: I.bySide(sm.L) };
    const mode = slP.frameMountStyle === "skid" ? "skid" : slP.frameMountStyle === "integrated" ? "integrated" : "tab";
    const lays = {};
    if (mode === "skid") ["R", "L"].forEach(k => { lays[k] = MT.layout(slP, RI[k], plc, o); });
    return { skP: S.P, M: S.M, I, sm, plc, o, RI, mode, lays, same: I.same, skidMode: mode === "skid" };
  }
  /* standoff-tab inset of a hole: the tab's free edge is the body top + reach (angle 90, no tilt) */
  function tabInset(slP, x, v) { return SL.bodyTopAtX(slP, SL.clamp(x, 0, slP.sliderLength), slP.sliderWidth) + Math.max(1, +slP.mountTabWidth || 1) - v; }

  /* Fold the link into the slider's P (called at the end of the slider's readP).
     Does nothing unless a skid is in the set; the standalone build is untouched. */
  function prepSliderP(P) {
    ownBottom = SL.rampsOn(P);
    const ctx = context(P);
    try { Object.defineProperty(P, "_sk", { value: ctx, enumerable: false, configurable: true, writable: true }); } catch (e) {}
    if (!ctx) return P;
    const W = ctx.skP.widY, rt = ctx.skP.railThk;
    if (ctx.skidMode) {
      Object.assign(P, { mountTabEnabled: true, mountTabDropZ: 0, mountTabBridgeGap: false, wallPosition: "inboard", railPattern: "", mountTabAngle: 90,
        mountTabTopTilt: 0, mountTabBottomTilt: 0, mountTabFlattenTop: false, mountTabFlattenBottom: false, refMode: "chassis",
        chassisWidth: W + 2 * rt, railSpacing: W });
      const lay = ctx.lays.R;
      const L = P.sliderLength, x0 = SL.clamp(Math.min(ctx.lays.R.xlo, ctx.lays.L.xlo), 0, L), x1 = SL.clamp(Math.max(ctx.lays.R.xhi, ctx.lays.L.xhi), 0, L);
      P._tabSpan = x1 - x0 >= 1 ? [x0, x1] : [0, Math.min(L, 1)];
      if (P.lipAutoClearHoles && P.lipEdge === "inboard") P._lipExtraClear = lay.holes.map(h => h.x);
    } else if (st.matchHoles) {
      Object.assign(P, { refMode: "chassis", chassisWidth: W + 2 * rt, railSpacing: W, railPattern: "" });
      const holes = ctx.RI.R.holes.filter(h => h.onFace).map(h => { const q = ctx.plc.toLocal(h.x, h.z); return { id: h.id, x: q[0], v: q[1] }; });
      if (ctx.mode === "integrated") {
        const setHoles = c => {
          const hs = c.RI.R.holes.filter(h => h.onFace).map(h => { const q = c.plc.toLocal(h.x, h.z); return { id: h.id, x: q[0], v: q[1] }; });
          P.intMountPositions = hs.map(h => ({ x: +h.x.toFixed(4), h: +(SL.bodyFlipped(P) ? SL.bodyTopPlane(P, P.sliderWidth) - h.v : h.v).toFixed(4) }));
        };
        const replace = () => { try { delete P.__topPlane; } catch (e) {} const c2 = context(P); try { Object.defineProperty(P, "_sk", { value: c2, enumerable: false, configurable: true, writable: true }); } catch (e) {} return c2; };
        P.intMountPositions = holes.map(h => ({ x: +h.x.toFixed(4), h: +(SL.bodyFlipped(P) ? SL.bodyTopPlane(P, P.sliderWidth) - h.v : h.v).toFixed(4) }));
        /* v0.2.0: the pads moved with the bolts, and with the taper underneath they lift the flat plane --
           drop the plane memo and re-place, so vFlat is the plane the core will actually build */
        let cur = ctx;
        // with Slider height the flat face depends on the slider's depth, which the moved pads change: re-place too
        if (SL.bodyFlipped(P) || (ctx.plc && ctx.plc.height)) cur = replace();
        /* v0.3.5 E.3a: with Slider height set, the bolts stay on the rail holes whatever the height,
           so a bolt can end up with too little wall. Above it (too near the flat face): thicken the
           whole body upward by the shortfall (the bottom doesn't move). Below it (too near the rock
           face): add pad at the bolts. Only the built P changes, never the user's controls. */
        if (cur && cur.plc.height && topOn()) { setHoles(cur); cur = replace(); setHoles(cur); } // v0.5.3 Top: the top is set, the solve keeps the walls below
        else if (cur && (cur.plc.height || SL.flatSidedOn(P))) { // v0.38.0: flat-sided starts with no pads, so it always gets this check
          let up = 0, pad = 0, short = Infinity, added = 0;
          for (let it = 0; it < 8; it++) {
            setHoles(cur);
            const specs = SL.integratedBoltSpecs(P, P.sliderWidth);
            let above = 0, below = 0;
            specs.forEach(b => { above = Math.max(above, (b.r + 1.0) - b.want); below = Math.max(below, (b.want + b.r + 1.0) - b.localH); });
            if (above <= 1e-6 && below <= 1e-6) break;
            if (above <= 1e-6 && smoothOn()) break; // v0.3.8: the smooth copy's solve keeps the walls under the bolts itself
            if (above > 1e-6 && cur.plc.height) {
              if (P.flatBody) { P.flatThickness = (+P.flatThickness || 0) + above; SL.flatNormalizeP(P); } else P.rockFaceExtra = (+P.rockFaceExtra || 0) + above;
              up += above;
            } else {
              if (below <= 1e-6) break;
              // v0.38.0: a pad has no height at the thin edge; on a flat side one that doesn't help is taken off again
              if (SL.flatSidedOn(P)) { if (below > short - 1e-3) { P.intPadBoost -= added; pad -= added; cur = replace(); break; } short = below; added += below; }
              if (!((+P.intPadBoost || 0) > 0)) { P.intPadShape = "long"; P.intPadBlend = "merge"; }
              P.intPadBoost = (+P.intPadBoost || 0) + below; pad += below;
            }
            cur = replace();
          }
          setHoles(cur); cur = replace(); setHoles(cur);
          try { Object.defineProperty(P, "_heightFix", { value: { up, pad }, enumerable: false, configurable: true, writable: true }); } catch (e) {}
        }
      } else {
        const sp = SL.mountTabSpan(P);
        P.tabMountPositions = holes.filter(h => h.x >= sp[0] && h.x <= sp[1]).map(h => ({ x: +(h.x - sp[0]).toFixed(4), h: +tabInset(P, h.x, h.v).toFixed(4) }));
      }
    }
    /* v0.3.6: Copy the skid's bottom (option, default off) */
    if (copyOn()) {
      const c0 = P._sk;
      let done = false, failed = false;
      if (smoothOn() && c0 && c0.plc && c0.plc.height) { /* v0.3.8 Smooth copy */
        const line = skidBottomLine(c0.I);
        const tOn = topOn(), hh0 = c0.plc.height;
        let sol = null; try { sol = line ? SC.solve(P, c0, line, Object.assign({ radius: st.copyRadius, hug: st.copyHug, outside: st.copyOutside, blend: st.copyBlend },
          tOn ? { edges: true, floor: st.copyFloor ? hh0.zLow + Math.max(0, hh0.want) : null } : {})) : null; } catch (e) { sol = null; }
        if (sol) {
          P._bottomScale = sol.fn; P._bottomScaleBase = true; P._extraStations = sol.stations;
          if (sol.edges) { P._bottomScaleBase = "edges"; P._bottomEdges = sol.edges.hook; } // v0.5.3 Top: the far edge keeps its own thickness
          const pin = { height: c0.plc.height, Z0: c0.plc.levelZ };
          try { Object.defineProperty(P, "_heightPin", { value: pin, enumerable: false, configurable: true, writable: true }); } catch (e) {}
          try { delete P.__topPlane; } catch (e) {}
          const c2 = context(P);
          try { Object.defineProperty(P, "_sk", { value: c2, enumerable: false, configurable: true, writable: true }); } catch (e) {}
          const cp = Object.assign({}, sol, { smooth: true, fn: undefined, edges: sol.edges ? Object.assign({}, sol.edges, { hook: undefined }) : null });
          try { Object.defineProperty(P, "_copy", { value: cp, enumerable: false, configurable: true, writable: true }); } catch (e) {}
          if (c2 && c2.skidMode) { const L = P.sliderLength, x0 = SL.clamp(Math.min(c2.lays.R.xlo, c2.lays.L.xlo), 0, L), x1 = SL.clamp(Math.max(c2.lays.R.xhi, c2.lays.L.xhi), 0, L); P._tabSpan = x1 - x0 >= 1 ? [x0, x1] : [0, Math.min(L, 1)]; }
          done = true;
        } else failed = true;
      }
      if (!done && c0 && c0.plc && c0.plc.height) {
        const hk = copyHook(P, c0);
        if (hk) {
          P._bottomScale = hk.fn; P._extraStations = hk.stations;
          try { delete P.__topPlane; } catch (e) {}
          const c2 = context(P);
          try { Object.defineProperty(P, "_sk", { value: c2, enumerable: false, configurable: true, writable: true }); } catch (e) {}
          try { Object.defineProperty(P, "_copy", { value: failed ? { la: hk.la, lb: hk.lb, clamped: hk.clamped, clampAt: hk.clampAt, smooth: false, fallback: true } : { la: hk.la, lb: hk.lb, clamped: hk.clamped, clampAt: hk.clampAt }, enumerable: false, configurable: true, writable: true }); } catch (e) {}
          if (c2 && c2.skidMode) { const L = P.sliderLength, x0 = SL.clamp(Math.min(c2.lays.R.xlo, c2.lays.L.xlo), 0, L), x1 = SL.clamp(Math.max(c2.lays.R.xhi, c2.lays.L.xhi), 0, L); P._tabSpan = x1 - x0 >= 1 ? [x0, x1] : [0, Math.min(L, 1)]; }
        }
      }
    }
    return P;
  }
  /* the slider core's _tabBuild hook for one side ("R" | "L") */
  function tabBuilder(P, side) {
    const ctx = P._sk; if (!ctx || !ctx.skidMode) return null;
    return (P2, cs, mounts, out) => { const lay = MT.buildTab(P2, ctx.RI[side], ctx.plc, ctx.o, out); return { reinf: lay && lay.reinf || null }; };
  }

  /* ---------------- screw stack (spec §6) ---------------- */
  function stockFor(L) {
    let rec = STOCK_LEN.find(s => s >= L - 0.5); if (rec === undefined) rec = STOCK_LEN[STOCK_LEN.length - 1];
    const near = STOCK_LEN.reduce((a, s) => Math.abs(s - L) < Math.abs(a - L) ? s : a, STOCK_LEN[0]);
    return { rec, fits: Math.abs(near - L) <= 2 + 1e-9 };
  }
  function skidTravel(skP, M, h, s) {
    if (h.kind === "bolt") {
      if (M.shell) return { travel: 0, engage: Math.min(+skP.engage, M.boltEngage), note: "threads into the shell's rail" }; // v0.68.0
      const k = (h.end === "B" && !skP.bSame) ? "b" : "a";
      if (!skP[k + "PockOn"]) return { travel: 0, engage: +skP.engage, note: "no link pocket: the screw threads into the solid end" };
      const fi = SK.pocketFlareInfo(skP, k), half = M.faceAt(h.x, s);
      const travel = fi.f.on ? (half - fi.outAtBolt) + fi.widthAtBolt : (half - (skP[k + "PockY"] + skP[k + "PockW"] / 2)) + skP[k + "PockW"];
      return { travel, engage: +skP.engage };
    }
    if (h.kind === "thru") return { travel: M.faceAt(h.x, 1) + M.faceAt(h.x, -1), engage: 0, full: true };
    return { travel: 0, engage: Math.max(0.5, Math.min(+skP.engage, (h.depth || 0) - 0.5)) };
  }
  /* rows per side; slP null = skid alone (falls back to the skid's own bolt length) */
  function screwStack(slP, ctx) {
    const S = getSkid(); if (!S) return [];
    const skP = S.P, M = S.M, I = ctx ? ctx.I : IF.interfaces(M, skP), sm = sideMap(skP), rows = [];
    const sidesList = slP && ctx ? [["L", sm.L], ["R", sm.R]] : [["L", sm.L], ["R", sm.R]];
    sidesList.forEach(([lbl, s]) => {
      const RI = I.bySide(s);
      const specs = (slP && ctx) ? MT.holeSpecs(RI, ctx.o) : null;
      RI.holes.forEach((h, i) => {
        if (!h.onFace) return;
        const t = skidTravel(skP, M, h, s);
        let grip = 0, head = "—", cb = 0, sd = null, size = IF.holeNominal(h.d).size;
        if (slP && ctx) {
          if (ctx.mode === "skid") { const sp = specs[i]; grip = ctx.o.thick - sp.cbDepth; cb = sp.cbDepth; head = sp.cbOn ? "SHCS" : "button head + washer"; sd = sp.d; }
          else if (ctx.mode === "integrated") { grip = Math.max(1, +slP.intSeatWall || 4); head = "SHCS"; sd = +slP.intBoltDia; }
          else { const cbOn = slP.tabMountStyle === "through" && slP.tabCounterboreEnabled; const d = cbOn ? SL.clamp(+slP.tabCounterboreDepth, 0.2, Math.max(0.2, slP.mountTabThickness - 0.6)) : 0; grip = Math.max(0.6, +slP.mountTabThickness) - d; head = cbOn ? "SHCS" : "button head + washer"; sd = +slP.mountHoleDia; }
        }
        const L = grip + (+skP.railThk) + t.travel + t.engage, sk = stockFor(L);
        rows.push({ id: h.id, side: lbl, s, kind: h.kind, size, x: h.x, z: h.z, grip, rail: +skP.railThk, travel: t.travel, engage: t.engage, L, stock: sk.rec, fits: sk.fits, full: !!t.full,
          nutFar: h.nut === -1, head, cbDepth: cb, sliderDia: sd, skidDia: h.d });
      });
    });
    return rows;
  }
  /* "4 × M3 × 40 SHCS" groups */
  function screwGroups(rows) {
    const g = new Map();
    rows.forEach(r => { const k = `${r.size} × ${r.stock} ${r.head}`; const e = g.get(k) || { size: r.size, stock: r.stock, head: r.head, n: 0, ids: new Set(), sides: new Set() }; e.n++; e.ids.add(r.id); e.sides.add(r.side); g.set(k, e); });
    return [...g.values()];
  }

  /* ---------------- tab checks for the status chain ---------------- */
  function tabChecks(slP, ctx, nozzle) {
    const out = [];
    if (!ctx || !ctx.skidMode) return out;
    const minWall = Math.max(1.0, 1.5 * (nozzle || 0.6));
    ["L", "R"].forEach(side => {
      const lay = ctx.lays[side];
      const edgeDist = (x, v) => { let d = Infinity; lay.outlines.forEach(c => { for (let i = 0; i < c.length; i++) { const a = c[i], b = c[(i + 1) % c.length]; d = Math.min(d, SK.segDist(a[0], a[1], b[0], b[1], x, v)); } }); return d; };
      lay.holes.forEach((h, i) => {
        if (!h.onFace) return;
        const e = edgeDist(h.x, h.v);
        if (e - h.r < minWall) out.push({ lvl: "bad", msg: `Tab hole ${h.id} (${side}) has only ${Math.max(0, e - h.r).toFixed(2)} mm of tab round it (min ${minWall.toFixed(1)}).`, act: "skidTabBoltDia" });
        else if (h.cbOn && e - h.rCB < 0.4) out.push({ lvl: "bad", msg: `The Ø${(2 * h.rCB).toFixed(1)} counterbore at ${h.id} (${side}) breaks out of the tab edge (${Math.max(0, e - h.rCB).toFixed(2)} mm left).`, act: "skidTabCbDia" });
        lay.holes.forEach((g, j) => {
          if (j <= i || !g.onFace) return;
          const d = Math.hypot(h.x - g.x, h.v - g.v), R = Math.max(h.rCB, h.r) + Math.max(g.rCB, g.r);
          if (d < R - 0.05) out.push({ lvl: "bad", msg: `The Ø${(2 * Math.max(h.rCB, h.r)).toFixed(1)} head pockets at ${h.id} and ${g.id} overlap — those holes are ${d.toFixed(2)} mm apart, so ${(d).toFixed(1)} mm is the widest that fits.`, act: "skidTabCbDia" });
        });
      });
    });
    return out;
  }
  /* largest disagreement between the tab as built and the skid face (mm, in I) */
  function mismatch(ctx) {
    if (!ctx || !ctx.skidMode) return 0;
    let worst = 0;
    ["L", "R"].forEach(side => {
      const RI = ctx.RI[side], lay = ctx.lays[side];
      if (ctx.o.margin > 0) return; // not a strict mirror by design (reported separately)
      RI.contacts.forEach((c, k) => {
        const t = lay.outlines[k]; if (!t) { worst = Infinity; return; }
        const back = t.map(p => ctx.plc.toI(p[0], p[1]));
        const key = p => p[0].toFixed(6) + "," + p[1].toFixed(6);
        const set = new Set(back.map(key));
        c.forEach(p => { if (!set.has(key(p))) { let d = Infinity; back.forEach(q => { d = Math.min(d, Math.hypot(p[0] - q[0], p[1] - q[1])); }); worst = Math.max(worst, d); } });
      });
      RI.holes.forEach((h, i) => { const q = lay.holes[i]; if (!q) { worst = Infinity; return; } const b = ctx.plc.toI(q.x, q.v); worst = Math.max(worst, Math.hypot(b[0] - h.x, b[1] - h.z)); });
    });
    return worst;
  }

  /* ---------------- rail-bolt distance (enhancement, spec v0.2.0 §5) ----------------
     Distances between the skid's on-face rail holes, per rail, in the interface frame I
     (x fore-aft, z above the belly). Needs only the skid. The drill Ø is the slider's
     clearance for that screw (MT.holeSpecs), since the same screw passes the rail. */
  function railBoltSpacing(slP, ctx, skid) { // skid = { P, M } to measure that build instead of the linked one (Skid tab readout)
    const S = skid || getSkid(); if (!S) return null;
    const I = (ctx && !skid) ? ctx.I : IF.interfaces(S.M, S.P), sm = sideMap(S.P), f = sm.f, M = S.M;
    const o = tabOpts(slP || {});
    const out = { f };
    ["L", "R"].forEach(lbl => {
      const RI = I.bySide(sm[lbl]);
      const specs = MT.holeSpecs(RI, o);
      const hs = RI.holes.map((h, i) => ({ h, drill: specs[i].d })).filter(e => e.h.onFace)
        .sort((a, b) => f * (b.h.x - a.h.x));                     // front to rear
      const pair = (a, b) => {
        const dx = Math.abs(a.h.x - b.h.x), dz = b.h.z - a.h.z, cc = Math.hypot(dx, dz);
        return { a: a.h.id, b: b.h.id, ha: a.h, hb: b.h, dx, dz, cc, web: cc - (a.drill + b.drill) / 2, drillA: a.drill, drillB: b.drill };
      };
      // v0.3.3: the headline pair is the two on-face holes furthest apart (centre to centre); on a tie the A–B pair wins.
      // hs is front to rear, so pair(hs[i], hs[j]) with i < j always puts the front hole first.
      let head = null;
      const isAB = p => (p.a === "A" && p.b === "B") || (p.a === "B" && p.b === "A");
      for (let i = 0; i < hs.length; i++) for (let j = i + 1; j < hs.length; j++) {
        const p = pair(hs[i], hs[j]);
        if (!head || p.cc > head.cc + 1e-9 || (Math.abs(p.cc - head.cc) <= 1e-9 && isAB(p) && !isAB(head))) head = p;
      }
      const front = hs.length ? hs[0].h : null;
      out[lbl] = { head, adjacent: hs.slice(1).map((e, i) => pair(hs[i], e)), n: hs.length, front,
        fromFront: front ? (f > 0 ? M.xmax - front.x : front.x - M.xmin) : null };
    });
    out.same = !!(out.L.head && out.R.head && Math.abs(out.L.head.cc - out.R.head.cc) < 1e-6 && Math.abs(out.L.head.dz - out.R.head.dz) < 1e-6 && Math.abs(out.L.head.dx - out.R.head.dx) < 1e-6);
    return out;
  }
  /* the slider's own centre-to-centre for the same pair, mapped back to I (null when it has no matching holes) */
  function sliderPairCc(slP, ctx, side, head) {
    if (!slP || !ctx || !head) return null;
    let pa = null, pb = null;
    if (ctx.skidMode) {
      const RI = ctx.RI[side], lay = ctx.lays[side];
      RI.holes.forEach((h, i) => { const q = lay.holes[i]; if (!q) return; const p = ctx.plc.toI(q.x, q.v); if (h === head.ha) pa = p; if (h === head.hb) pb = p; });
    } else if (ctx.mode === "integrated" && st.matchHoles) {
      throughBodyHoles(slP, ctx).forEach(e => { if (e.side !== side || !e.sp) return; if (e.h === head.ha) pa = [e.x, e.z]; if (e.h === head.hb) pb = [e.x, e.z]; });
    } else return null;
    return pa && pb ? Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) : null;
  }
  function spacingChecks(slP, ctx) {
    const L = [], sp = railBoltSpacing(slP, ctx); if (!sp) return L;
    ["L", "R"].forEach(side => {
      const hd = sp[side].head; if (!hd) return;
      const sc = sliderPairCc(slP, ctx, side, hd);
      if (sc !== null && Math.abs(sc - hd.cc) > 0.05)
        L.push({ lvl: "bad", msg: `${side === "L" ? "Left" : "Right"} slider holes ${hd.a}–${hd.b} are ${sc.toFixed(2)} mm apart; the rail bolts are ${hd.cc.toFixed(2)} — the screws won't both go in.`, act: "skidAtX" });
    });
    const thin = ["L", "R"].map(k => sp[k].adjacent.concat(sp[k].head ? [sp[k].head] : []).map(p => Object.assign({ side: k }, p))).flat()
      .find(p => p.web < Math.max(2, 0.5 * Math.max(p.drillA, p.drillB)));
    if (thin) L.push({ lvl: "warn", msg: `Only ${Math.max(0, thin.web).toFixed(1)} mm of rail left between holes ${thin.a} and ${thin.b} — the rail may crack when drilled.`, act: "sk:aBoltX" });
    return L;
  }

  /* through-body (matched holes): every slider bolt must land on its rail hole and fit in the wall (fix v0.2.0, §2.5) */
  function throughBodyHoles(slP, ctx) {
    let specs = []; try { specs = SL.integratedBoltSpecs(slP, slP.sliderWidth) || []; } catch (e) { return []; }
    const out = [];
    ["L", "R"].forEach(side => {
      ctx.RI[side].holes.forEach(h => {
        if (!h.onFace) return;
        const xl = ctx.plc.toLocal(h.x, h.z)[0];
        let best = null; specs.forEach(sp => { if (!best || Math.abs(sp.mx - xl) < Math.abs(best.mx - xl)) best = sp; });
        if (!best) { out.push({ side, h, sp: null }); return; }
        const q = ctx.plc.toI(best.mx, best.vc);
        out.push({ side, h, sp: best, x: q[0], z: q[1], dz: q[1] - h.z, dx: q[0] - h.x });
      });
    });
    return out;
  }
  /* a tab hole whose screw head (counterbore) the slider body covers, or null. With Slider
     height off this is the v0.2.0 rule (the hole reaches below the flat face); with it on, the
     head's band against the body's band at that hole */
  function headsBlocked(slP, ctx, lay) {
    if (!ctx.plc.height) { const low = lay.holes.find(h => { if (!h.onFace) return false; const q = ctx.plc.toI(h.x, h.v); return q[1] - h.r < ctx.plc.flatZAt(q[0]) - 1e-6; }); return low ? { id: low.id } : null; }
    const hb = headBand(slP, ctx.I); if (!hb) return null;
    const U = +slP.sliderWidth || 0, thick = Math.max(0.6, +slP.mountTabThickness || 5), L = +slP.sliderLength || 0;
    for (const h of lay.holes) {
      if (!h.onFace) continue;
      const q = ctx.plc.toI(h.x, h.v), z = q[1], t = SL.taperedRailThicknessAt(slP, SL.clamp(h.x, 0, L), SL.clamp(thick, 0, U), U) / ctx.plc.cos;
      const top = ctx.plc.flatZAt(q[0]), bot = top - t;
      if (bot < z + hb.rH - 1e-6 && top > z - hb.rH + 1e-6) return { id: h.id, clearUp: Math.max(0, hb.hi + tabSideThickness(slP, ctx.I, ctx.plc.skidAtX, ctx.plc.sigma) - ctx.plc.height.depth - ctx.plc.height.zLow - ctx.plc.dz0) };
    }
    return null;
  }
  function throughBodyChecks(slP, ctx) {
    const L = [];
    throughBodyHoles(slP, ctx).some(e => {
      if (!e.sp) { L.push({ lvl: "bad", msg: `Through-body hole ${e.h.id} (${e.side}) has no slider bolt.`, act: "bodyTopZ" }); return true; }
      const off = Math.hypot(e.dx, e.dz);
      if (off > 0.05) { L.push({ lvl: "bad", msg: `Through-body hole ${e.h.id} (${e.side}) lands ${Math.abs(e.dz) >= Math.abs(e.dx) ? Math.abs(e.dz).toFixed(2) + " mm " + (e.dz < 0 ? "below" : "above") : off.toFixed(2) + " mm off"} the rail hole — raise the flat face or use Auto height.`, act: "bodyTopZ" }); return true; }
      if (!e.sp.fitsWall) { L.push({ lvl: "bad", msg: `Through-body hole ${e.h.id} (${e.side}) doesn't fit in the slider wall there — use Auto height or thicken the inboard edge.`, act: "bodyTopZ" }); return true; }
      return false;
    });
    return L;
  }

  /* ---------------- assembly status chain (spec §8; first match wins) ---------------- */
  function statusChain(a) {
    // a: { slP, ctx, rows, nozzle, skidName, sliderLen, massSkid, massSlider, tag, skidBox:[x,y,z], sliderBox:[x,y,z], skidPresent, sliderPresent }
    const L = [], ctx = a.ctx;
    if (legacyOrient && a.sliderPresent) L.push({ lvl: "warn", msg: "This set was saved by v0.1.0, which placed sliders upside down. Re-export before printing.", act: null });
    if (a.skidPresent && a.sliderPresent && ctx) {
      const mm = mismatch(ctx);
      if (mm > 0.01) L.push({ lvl: "bad", msg: `Interface mismatch: a slider tab hole or outline is ${isFinite(mm) ? mm.toFixed(3) + " mm" : "missing"} off the skid's.`, act: "frameMountStyle" });
      const nHoles = (ctx.I.plus.holes.filter(h => h.onFace).length) + (ctx.I.minus.holes.filter(h => h.onFace).length);
      if (!nHoles) L.push({ lvl: "bad", msg: "The skid's rail faces have no holes (both bolts off, no rail-side holes) — nothing clamps the three parts.", act: "sk:aBoltOn" });
      tabChecks(a.slP, ctx, a.nozzle).forEach(x => L.push(x));
      if (ctx.skidMode) {
        const lay = ctx.lays.R;
        if (!lay.monotone) L.push({ lvl: "warn", msg: "The skid's rail-face outline is not x-monotone — the tab was built without its bond web (fallback path).", act: "frameMountStyle" });
        const run = Math.min(ctx.lays.R.bonded, ctx.lays.L.bonded);
        const gap = Math.max(ctx.lays.R.gap || 0, ctx.lays.L.gap || 0), riser = Math.max(ctx.lays.R.riser || 0, ctx.lays.L.riser || 0);
        if (gap > 0) L.push({ lvl: "bad", msg: `The tab doesn't reach the slider body: ${gap.toFixed(1)} mm gap. Lower the slider or use Auto height.`, act: "bodyTopZ" });
        else if (riser > 0) {
          if (riser > 15) L.push({ lvl: "warn", msg: `The tab reaches ${riser.toFixed(1)} mm up to the slider body: a long lever on the rail bolts. Lower the slider if you can.`, act: "bodyTopZ" });
          else L.push({ lvl: "info", msg: `The slider sits above the skid's rail face: the tab reaches ${riser.toFixed(1)} mm up to the body on its web.`, act: null });
        } else if (run < 15) L.push({ lvl: "warn", msg: `The tab sits directly on the slider body over only ${run.toFixed(0)} mm; the rest hangs on the bond web. Lower the flat face (Flat face height) or lengthen the skid's belly.`, act: "bodyTopZ" });
        const sp = [Math.min(ctx.lays.R.xlo, ctx.lays.L.xlo), Math.max(ctx.lays.R.xhi, ctx.lays.L.xhi)];
        if (sp[0] < -1e-6 || sp[1] > a.slP.sliderLength + 1e-6) L.push({ lvl: "warn", msg: `The tab runs past the slider's ${sp[0] < 0 ? "front" : "rear"} end — move the skid along the slider (Skid centre X) or lengthen it.`, act: "skidAtX" });
        const blocked = headsBlocked(a.slP, ctx, lay);
        if (blocked) L.push({ lvl: "warn", msg: ctx.plc.height
          ? `Hole ${blocked.id}'s screw head is inside the slider body — set Slider height to Auto (${blocked.clearUp >= 0 ? "+" : ""}${blocked.clearUp.toFixed(1)} mm clears it), or use Through-body.`
          : `Hole ${blocked.id} reaches below the slider's flat face — the screw would have to pass through the body. Lower the flat face.`, act: ctx.plc.height ? "bottomZ" : "bodyTopZ" });
        L.push({ lvl: "info", msg: "The tab rises from the flat face — print this slider on its rail-side face (u = 0).", act: null });
      } else {
        if (ctx.mode === "integrated" && st.matchHoles) throughBodyChecks(a.slP, ctx).forEach(x => L.push(x));
        if (ctx.mode === "tab" && ctx.plc.up < 0) L.push({ lvl: "bad", msg: "The standoff tab grows from the rock face, which is now underneath — use Match skid or Through-body, or set Taper side to Under.", act: "frameMountStyle" });
        L.push({ lvl: "warn", msg: `${ctx.mode === "integrated" ? "Through-body" : "The standoff tab"} can't mirror the skid's outline — holes ${st.matchHoles ? "match" : "are the slider's own"}, outline doesn't.`, act: "switchSkid", steer: true });
      }
      if (ctx.o.margin > 0 && ctx.skidMode) L.push({ lvl: "warn", msg: `Bearing margin ${ctx.o.margin} mm: the tab is ${ctx.o.margin} mm larger than the skid face — not a strict mirror.`, act: "skidTabMargin" });
      const offFace = ctx.RI.R.holes.concat(ctx.RI.L.holes).find(h => !h.onFace);
      if (offFace) L.push({ lvl: "warn", msg: `Skid hole ${offFace.id} is not on the rail-contact face (a plan taper pulls the face back there) — it gets no slider hole.`, act: "sk:rhTable" });
      [ctx.I.plus, ctx.I.minus].forEach(ri => ri.notes.forEach(n => L.push({ lvl: "warn", msg: n, act: "sk:aSideIn" })));
    }
    if (a.skidPresent && a.sliderPresent && ctx && ctx.plc.height) {
      const hh = ctx.plc.height, fx = a.slP && a.slP._heightFix;
      if (hh.limited) L.push({ lvl: "warn", msg: `A through-body slider can't sit higher than ${hh.limit >= 0 ? "+" : ""}${hh.limit.toFixed(1)} mm here: bolt ${hh.limitHole} needs body under it. Raise the skid's bolts (bolt height) or use Match skid.`, act: "bottomZ" });
      else if (hh.want < -0.05 && smoothOn() && !hh.top) L.push({ lvl: "info", msg: `The slider's bottom sits ${(-hh.want).toFixed(1)} mm below the skid. Keep the bottom on the skid: keeps the top at ${(ctx.plc.bodyTopZ - hh.zLow).toFixed(1)} mm and brings the bottom up to the skid (the slider gets ${(-hh.want).toFixed(1)} mm shorter on the frame side).`, act: "keepOnSkid" });
      else if (hh.want < -0.05) L.push({ lvl: "info", msg: `The slider sits ${(-hh.want).toFixed(1)} mm below the skid.`, act: "bottomZ" });
      if (hh.top && hh.top.limited) L.push({ lvl: "warn", msg: hh.top.hole ? `Top limited to ${hh.top.want.toFixed(1)} mm: bolt ${hh.top.hole}'s ${hh.top.why} needs ${((hh.top.why === "bore" ? (+a.slP.intBoltDia || 3.2) / 2 : Math.max(+a.slP.intBoltDia || 3.2, +a.slP.intHeadDia || 0) / 2 + Math.max(0, +a.slP.intPocketChamfer || 0)) + hh.top.wall).toFixed(1)} mm of body above its centre.`
        : hh.top.why === "floor" ? `Top limited to ${hh.top.want.toFixed(1)} mm: with the pitch, the ${ctx.plc.rise.rear < ctx.plc.rise.front ? "rear" : "front"} end needs 1.5 mm of slider above the skid's belly.`
        : `Top limited to ${hh.top.want.toFixed(1)} mm: the slider needs 1.5 mm of body over the skid.`, act: "topZ" });
      if (fx && fx.up > 1e-3) L.push({ lvl: "info", msg: `Body thickened +${fx.up.toFixed(1)} mm so the through-body bolts stay inside it at this height.`, act: null });
      if (fx && fx.pad > 1e-3) L.push({ lvl: "info", msg: `Pad +${fx.pad.toFixed(1)} mm at the bolts so they keep a wall under them at this height.`, act: null });
    }
    if (a.skidPresent && a.sliderPresent && ctx) {
      const bp = bottomProfiles(a.slP, ctx), cp = a.slP && a.slP._copy;
      copyChecks(a.slP, ctx, cp, bp).forEach(x => L.push(x));
      if (cp && cp.smooth) { /* the smooth copy reports itself (copyChecks) */ }
      else if (cp && cp.clamped > 0.05) L.push({ lvl: "warn", msg: `Copy the skid's bottom: the slider would be thinner than 1.5 mm at x ${cp.clampAt.toFixed(0)}, so it rides ${cp.clamped.toFixed(1)} mm above the skid there. Raise the slider (Slider height).`, act: "bottomZ" });
      else if (bp && bp.below > 0.05 && !cp) L.push({ lvl: "info", msg: `The slider's bottom is ${bp.below.toFixed(1)} mm below the skid's at x ${bp.atWorst.toFixed(0)}. Raise it (Slider height) or turn on Copy the skid's bottom.`, act: "copySkidBottom" });
    }
    if (a.skidPresent) spacingChecks(a.sliderPresent ? a.slP : null, a.sliderPresent ? ctx : null).forEach(x => L.push(x));
    const rows = a.rows || [];
    const full = rows.find(r => r.full), nofit = rows.find(r => !r.fits);
    if (full) L.push({ lvl: "warn", msg: `Hole ${full.id}: the screw runs the full skid width (${full.L.toFixed(1)} mm)${full.nutFar ? " to a nut trap on the far face" : ""}.`, act: "sk:rhTable" });
    else if (nofit) L.push({ lvl: "warn", msg: `Hole ${nofit.id}: ${nofit.L.toFixed(1)} mm screw — no stock length within ±2 mm (nearest ${nofit.size}×${nofit.stock}).`, act: "sk:engage" });
    const big = b => b && !fitsBed(b);
    if (a.skidPresent && big(a.skidBox)) L.push({ lvl: "warn", msg: "The skid is larger than a 220 × 220 × 270 bed.", act: "sk:lenX" });
    if (a.sliderPresent && big(a.sliderBox)) L.push({ lvl: "warn", msg: "A slider is larger than a 220 × 220 × 270 bed — print it diagonally or cut it in your slicer.", act: "sliderLength" });
    const bad = L.filter(x => x.lvl === "bad"), warn = L.filter(x => x.lvl === "warn"), info = L.filter(x => x.lvl === "info");
    const first = bad[0] || warn[0]; // info lines never take the headline
    return { list: bad.concat(warn, info), first, summary: summaryLine(a) };
  }
  /* v0.3.8: the copy's status lines */
  const holeNear = (ctx, xl) => { let best = null, bd = Infinity; ctx.RI.R.holes.forEach(h => { if (!h.onFace) return; const d = Math.abs(ctx.plc.toLocal(h.x, h.z)[0] - xl); if (d < bd) { bd = d; best = h; } }); return best; };
  const f1 = v => (+v).toFixed(1), f0 = v => (+v).toFixed(0);
  function copyChecks(slP, ctx, cp, bp) {
    const L = []; if (!cp) return L;
    if (cp.fallback) { L.push({ lvl: "warn", msg: "Copy the skid's bottom: the Smooth copy couldn't be solved for this set, so the Exact copy was built. Change Slider height or Round corners to and try again.", act: "copyMode" }); return L; }
    if (!cp.smooth) {
      if (ctx.plc.pitch && bp && bp.below > 0.05) L.push({ lvl: "warn", msg: `The Exact copy doesn't allow for the pitch: the slider is ${bp.below.toFixed(1)} mm below the skid at x ${f0(bp.atWorst)}. Copy style: Smooth follows a pitched skid exactly.`, act: "copyMode" });
      L.push({ lvl: "info", msg: "Built with the older Exact copy (sharp corners, as v0.3.6–v0.3.7). Copy style: Smooth rounds every bend and gives one smooth rise to each tip.", act: "copyMode" });
      return L;
    }
    const E = cp.edges; // v0.5.3 Top mode
    if (cp.conflicts) L.push(E ? { lvl: "warn", msg: `Copy the skid's bottom: the through-body bolts need more body than the skid leaves at x ${f0(cp.conflicts[0])}…${f0(cp.conflicts[1])}, so the slider dips below the skid there (the bolts win).`, act: "bottomZ" }
      : { lvl: "warn", msg: `Copy the skid's bottom: the through-body bolts need more body than the skid leaves at x ${f0(cp.conflicts[0])}…${f0(cp.conflicts[1])}, so the slider dips below the skid there. Lower the slider (Lower until smooth).`, act: "copyLower" });
    if (E && (cp.gave || cp.reached < cp.radius - 0.5) && cp.nearBolt) {
      /* decision 3: the bolts stay where they are; at a bolt's corner the bottom follows the skid's own corner */
      const xA = cp.gave ? cp.gave[0] : cp.rAt, xB = cp.gave ? cp.gave[1] : cp.rAt, r = isFinite(cp.minR) ? Math.min(cp.minR, cp.radius) : cp.reached;
      const ids = []; ctx.RI.R.holes.forEach(h => { if (!h.onFace) return; const xl = ctx.plc.toLocal(h.x, h.z)[0]; if (xl >= xA - 8 && xl <= xB + 8) ids.push(h.id); });
      L.push({ lvl: "info", msg: `Corners at x ${f0(xA)}${Math.abs(xB - xA) > 1 ? " and " + f0(xB) : ""} follow the skid's own corner (R ${f1(r)}), where ${ids.length > 1 ? "bolts " + ids.slice(0, -1).join(", ") + " and " + ids[ids.length - 1] + "'s head pockets sit" : "bolt " + (ids[0] || (holeNear(ctx, cp.nearBolt.x) || {}).id || "") + "'s head pocket sits"}.${+cp.radius !== 15 || +cp.hug !== 100 ? " Smooth (R 15, ramps 100 %) is another option for the rest of the line." : ""}`, act: null });
    } else if (cp.gave || cp.reached < cp.radius - 0.5) {
      const xA = cp.gave ? cp.gave[0] : cp.rAt, xB = cp.gave ? cp.gave[1] : cp.rAt, nb = cp.nearBolt, h = nb ? holeNear(ctx, nb.x) : null;
      const r = isFinite(cp.minR) ? Math.min(cp.minR, cp.radius) : cp.reached;
      L.push({ lvl: "warn", msg: h ? `Copy the skid's bottom: near bolt ${h.id} the bend tightens to R ${f1(r)} (asked ${f0(cp.radius)}): its ${nb.span > (+slP.intBoltDia || 3.2) / 2 + 0.1 ? "head pocket" : "bore"} needs body there. Lower the slider (Lower until smooth) or ease Round corners to.`
        : `Copy the skid's bottom: at x ${f0(xA)}${Math.abs(xB - xA) > 1 ? "…" + f0(xB) : ""} the bend tightens to R ${f1(r)} (asked ${f0(cp.radius)}): there isn't room between the skid and the tip. Ease Round corners to or Hug the ramps.`, act: "copyRadius" });
    }
    if (cp.dip) L.push({ lvl: "warn", msg: `Copy the skid's bottom: the rise to the tip dips ${cp.dip.depth.toFixed(2)} mm at x ${f0(cp.dip.a)}…${f0(cp.dip.b)}.`, act: "copyRadius" });
    if (cp.below > 0.05 && !cp.conflicts) L.push({ lvl: "warn", msg: `Copy the skid's bottom: the slider is ${cp.below.toFixed(2)} mm below the skid in places.`, act: "bottomZ" });
    ["front", "rear"].forEach((nm, k) => { if (cp.tipThin && cp.tipThin[k] > 0.05) L.push({ lvl: "info", msg: `The slider's ${k === 0 ? "x = 0" : "far"} tip is thinned ${cp.tipThin[k].toFixed(1)} mm so the rise from the skid doesn't dip.`, act: null }); });
    if (E) { /* v0.5.3 Top mode */
      const endName = k => ((k === 0) === (ctx.plc.xFrontL === 0)) ? "front" : "rear";
      [0, 1].forEach(k => { if (cp.floorThin && cp.floorThin[k] > 0.05) L.push({ lvl: "warn", msg: `The ${endName(k)} tip is ${cp.floorThin[k].toFixed(1)} mm thinner so it stays above the skid${ctx.plc.pitch ? ` (the pitch ${endName(k) === "rear" ? (ctx.plc.rise.rear < 0 ? "lowers" : "raises") : (ctx.plc.rise.front < 0 ? "lowers" : "raises")} the ${endName(k)} ${Math.abs(endName(k) === "rear" ? ctx.plc.rise.rear : ctx.plc.rise.front).toFixed(0)} mm)` : ""}.`, act: "copyFloor" }); });
      if (E.thin < Math.min(1.5, E.thinOwn) - 0.05) L.push({ lvl: "warn", msg: `The slider would be thinner than 1.5 mm at x ${f0(E.thinAt)} (${E.thin.toFixed(1)} mm). Raise the top.`, act: "topZ" });
      if (cp.floorConflicts) L.push({ lvl: "warn", msg: `At x ${f0(cp.floorConflicts[0])}…${f0(cp.floorConflicts[1])} the slider can't keep 1.5 mm and stay above the skid's belly. Raise the top.`, act: "topZ" });
      if (E.floorBelow > 0.05 && !cp.conflicts && !cp.floorConflicts) L.push({ lvl: "bad", msg: `The slider is ${E.floorBelow.toFixed(2)} mm below the skid's belly in places.`, act: "copyFloor" });
      if (E.meet) L.push({ lvl: "info", msg: `Level across the width at x ${f0(E.meet[0])}…${f0(E.meet[1])}: the frame side is no taller than the outboard edge there.`, act: null });
    }
    if (cp.cornerLift > 0.5) L.push({ lvl: "info", msg: `Rounding lifts the slider up to ${cp.cornerLift.toFixed(1)} mm off the skid's belly-to-ramp corners (Round corners to R ${f0(cp.radius)}).`, act: null });
    return L;
  }
  function summaryLine(a) {
    const parts = [];
    if (a.skidPresent) parts.push(`${a.skidName} skid`);
    if (a.sliderPresent) parts.push(`sliders ${fmt(a.sliderLen)} L+R${a.ctx && a.ctx.skidMode ? " matched" : ""}`);
    if (a.ctx) { const n = a.ctx.RI.R.holes.filter(h => h.onFace).length; parts.push(`${n} bolt${n === 1 ? "" : "s"} per side`); }
    const g = screwGroups(a.rows || []);
    if (g.length) parts.push(g.map(e => `${e.size}×${e.stock} ×${e.n}`).join(" + "));
    const m = [];
    if (a.skidPresent && isFinite(a.massSkid)) m.push(`${a.massSkid.toFixed(0)} g`);
    if (a.sliderPresent && isFinite(a.massSlider)) m.push(`2×${a.massSlider.toFixed(0)} g`);
    if (m.length) parts.push(m.join(" + "));
    if (a.tag) parts.push(`set ${a.tag}`);
    return parts.join(" · ");
  }
  const fmt = v => String(+(+v).toFixed(2));
  /* the default bed: 220 × 220 × 270. Printed lying flat (smallest size up); the
     footprint may be turned on the bed, so a long slider can go corner to corner. */
  function fitsBed(dims, bed) {
    bed = bed || [220, 220, 270];
    const d = dims.slice().sort((p, q) => q - p), a = d[0], b = d[1], h = d[2];
    if (h > bed[2]) return false;
    for (let k = 0; k <= 180; k++) { const t = (Math.PI / 2) * k / 180, c = Math.cos(t), s = Math.sin(t); if (a * c + b * s <= bed[0] + 1e-9 && a * s + b * c <= bed[1] + 1e-9) return true; }
    return false;
  }

  return { PLACE_KEYS, IF, MT, st, getState, setState, resetPlacement, setSkidSource, setParts, getParts, linked, ifaces, sideMap, placement, tabOpts, context, prepSliderP, tabBuilder,
    screwStack, screwGroups, stockFor, statusChain, fitsBed, tabChecks, mismatch, lowestZ, frontSign, STOCK_LEN, sliderDepth, headBand, headsBlocked,
    skidBottomLine, bottomProfiles, copyHook, fitSliderBottom, lowerUntilSmooth, copyChecks, copyOn, smoothOn, topOn, topSet, SC,
    throughBodyHoles, throughBodyChecks, topHoleZ, legacyOrient: () => legacyOrient, railBoltSpacing, sliderPairCc, spacingChecks };
}
if (typeof module !== "undefined") module.exports = { makeLink, LINK_DEFAULTS, STOCK_LEN };
