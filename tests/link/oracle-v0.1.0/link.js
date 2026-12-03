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
  boltDia: 3.4,         // D3: M3 clearance
  cbOn: true, cbScrew: "m3", cbDia: 6.0, cbDepth: 2.0,
  margin: 0,            // D4: strict mirror
  relief: 0.6,          // bond web set-back from the rail face
  overrides: {},        // per-hole slider Ø, by hole id
  matchHoles: true,     // standoff tab / through-body: take hole positions from the skid
  explode: 0, showRails: true, showScrews: true, ghosts: true, nameDetail: "standard", railSide: "L"
};
const STOCK_LEN = [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80];

function makeLink(SK, SL) {
  const IF = makeInterface(SK), MT = makeMatchTab(SK, SL, IF);
  const st = Object.assign({}, LINK_DEFAULTS, { overrides: {} });
  let getSkid = () => null;            // -> { P, M } of the skid's current build, or null
  let parts = { skid: true, slider: true };
  let ifCache = { M: null, val: null };

  function setSkidSource(fn) { getSkid = fn; }
  function setParts(p) { parts = Object.assign({}, parts, p); }
  function getParts() { return Object.assign({}, parts); }
  function getState() { const o = {}; Object.keys(LINK_DEFAULTS).forEach(k => { o[k] = k === "overrides" ? Object.assign({}, st.overrides) : st[k]; }); return o; }
  function setState(o) {
    Object.keys(LINK_DEFAULTS).forEach(k => {
      if (o && k in o) st[k] = k === "overrides" ? Object.assign({}, o[k] || {}) : o[k];
      else st[k] = k === "overrides" ? {} : LINK_DEFAULTS[k];
    });
  }
  const PLACE_KEYS = ["skidAtX", "bodyTopZ", "skidFlip", "boltDia", "cbOn", "cbScrew", "cbDia", "cbDepth", "margin", "relief", "overrides", "matchHoles"];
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
  function placement(slP, skP, I) {
    const f = frontSign(skP), sigma = st.skidFlip ? -f : f, L = +slP.sliderLength || 0;
    const autoX = L / 2, autoZ = I ? lowestZ(I) : 0;
    const skidAtX = (st.skidAtX === null || st.skidAtX === "" || !isFinite(+st.skidAtX)) ? autoX : +st.skidAtX;
    const bodyTopZ = (st.bodyTopZ === null || st.bodyTopZ === "" || !isFinite(+st.bodyTopZ)) ? autoZ : +st.bodyTopZ;
    const vRef = SL.bodyTopAtX(slP, SL.clamp(skidAtX, 0, L), slP.sliderWidth);
    const W = skP.widY, rt = skP.railThk;
    return {
      f, sigma, skidAtX, bodyTopZ, autoX, autoZ, vRef, W, railThk: rt,
      toLocal: (x, z) => [skidAtX - sigma * x, z - bodyTopZ + vRef],
      toI: (xs, v) => [sigma * (skidAtX - xs), v - vRef + bodyTopZ],
      /* slider-local point -> truck frame T, for the slider fitted on skid face s */
      toT: (s, x, u, v) => [sigma * (skidAtX - x), s * (W / 2 + rt + u), v - vRef + bodyTopZ],
      flips: s => (-sigma * s) < 0
    };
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
        P.intMountPositions = holes.map(h => ({ x: +h.x.toFixed(4), h: +(SL.bodyFlipped(P) ? SL.bodyTopPlane(P, P.sliderWidth) - h.v : h.v).toFixed(4) }));
      } else {
        const sp = SL.mountTabSpan(P);
        P.tabMountPositions = holes.filter(h => h.x >= sp[0] && h.x <= sp[1]).map(h => ({ x: +(h.x - sp[0]).toFixed(4), h: +tabInset(P, h.x, h.v).toFixed(4) }));
      }
    }
    return P;
  }
  /* the slider core's _tabBuild hook for one side ("R" | "L") */
  function tabBuilder(P, side) {
    const ctx = P._sk; if (!ctx || !ctx.skidMode) return null;
    return (P2, cs, mounts, out) => { MT.buildTab(P2, ctx.RI[side], ctx.plc, ctx.o, out); };
  }

  /* ---------------- screw stack (spec §6) ---------------- */
  function stockFor(L) {
    let rec = STOCK_LEN.find(s => s >= L - 0.5); if (rec === undefined) rec = STOCK_LEN[STOCK_LEN.length - 1];
    const near = STOCK_LEN.reduce((a, s) => Math.abs(s - L) < Math.abs(a - L) ? s : a, STOCK_LEN[0]);
    return { rec, fits: Math.abs(near - L) <= 2 + 1e-9 };
  }
  function skidTravel(skP, M, h, s) {
    if (h.kind === "bolt") {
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

  /* ---------------- assembly status chain (spec §8; first match wins) ---------------- */
  function statusChain(a) {
    // a: { slP, ctx, rows, nozzle, skidName, sliderLen, massSkid, massSlider, tag, skidBox:[x,y,z], sliderBox:[x,y,z], skidPresent, sliderPresent }
    const L = [], ctx = a.ctx;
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
        if (run < 15) L.push({ lvl: "warn", msg: `The tab sits directly on the slider body over only ${run.toFixed(0)} mm; the rest hangs on the bond web. Lower the flat face (Flat face height) or lengthen the skid's belly.`, act: "bodyTopZ" });
        const sp = [Math.min(ctx.lays.R.xlo, ctx.lays.L.xlo), Math.max(ctx.lays.R.xhi, ctx.lays.L.xhi)];
        if (sp[0] < -1e-6 || sp[1] > a.slP.sliderLength + 1e-6) L.push({ lvl: "warn", msg: `The tab runs past the slider's ${sp[0] < 0 ? "front" : "rear"} end — move the skid along the slider (Skid centre X) or lengthen it.`, act: "skidAtX" });
        const low = lay.holes.find(h => h.onFace && h.v - h.r < SL.bodyTopAtX(a.slP, SL.clamp(h.x, 0, a.slP.sliderLength), a.slP.sliderWidth) - 1e-6);
        if (low) L.push({ lvl: "warn", msg: `Hole ${low.id} reaches below the slider's flat face — the screw would have to pass through the body. Lower the flat face.`, act: "bodyTopZ" });
      } else {
        L.push({ lvl: "warn", msg: `${ctx.mode === "integrated" ? "Through-body" : "The standoff tab"} can't mirror the skid's outline — holes ${st.matchHoles ? "match" : "are the slider's own"}, outline doesn't.`, act: "switchSkid", steer: true });
      }
      if (ctx.o.margin > 0 && ctx.skidMode) L.push({ lvl: "warn", msg: `Bearing margin ${ctx.o.margin} mm: the tab is ${ctx.o.margin} mm larger than the skid face — not a strict mirror.`, act: "skidTabMargin" });
      const offFace = ctx.RI.R.holes.concat(ctx.RI.L.holes).find(h => !h.onFace);
      if (offFace) L.push({ lvl: "warn", msg: `Skid hole ${offFace.id} is not on the rail-contact face (a plan taper pulls the face back there) — it gets no slider hole.`, act: "sk:rhTable" });
      [ctx.I.plus, ctx.I.minus].forEach(ri => ri.notes.forEach(n => L.push({ lvl: "warn", msg: n, act: "sk:aSideIn" })));
    }
    const rows = a.rows || [];
    const full = rows.find(r => r.full), nofit = rows.find(r => !r.fits);
    if (full) L.push({ lvl: "warn", msg: `Hole ${full.id}: the screw runs the full skid width (${full.L.toFixed(1)} mm)${full.nutFar ? " to a nut trap on the far face" : ""}.`, act: "sk:rhTable" });
    else if (nofit) L.push({ lvl: "warn", msg: `Hole ${nofit.id}: ${nofit.L.toFixed(1)} mm screw — no stock length within ±2 mm (nearest ${nofit.size}×${nofit.stock}).`, act: "sk:engage" });
    const big = b => b && !fitsBed(b);
    if (a.skidPresent && big(a.skidBox)) L.push({ lvl: "warn", msg: "The skid is larger than a 220 × 220 × 270 bed.", act: "sk:lenX" });
    if (a.sliderPresent && big(a.sliderBox)) L.push({ lvl: "warn", msg: "A slider is larger than a 220 × 220 × 270 bed — print it diagonally or split it.", act: "sliderLength" });
    const bad = L.filter(x => x.lvl === "bad"), warn = L.filter(x => x.lvl === "warn");
    const first = bad[0] || warn[0];
    return { list: bad.concat(warn), first, summary: summaryLine(a) };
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

  return { IF, MT, st, getState, setState, resetPlacement, setSkidSource, setParts, getParts, linked, ifaces, sideMap, placement, tabOpts, context, prepSliderP, tabBuilder,
    screwStack, screwGroups, stockFor, statusChain, fitsBed, tabChecks, mismatch, lowestZ, frontSign, STOCK_LEN };
}
if (typeof module !== "undefined") module.exports = { makeLink, LINK_DEFAULTS, STOCK_LEN };
