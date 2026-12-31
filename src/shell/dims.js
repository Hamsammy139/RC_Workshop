/* ============================================================================
   DIMENSIONS (UI_Dimensions_Controls_Themes_Spec.md §5), after the RC Crawler
   Flatbed Generator: every build hands its dims to the viewport, drawn over the
   parts with end ticks and extension lines, a label at the middle. Each tab has
   a Dimensions control (top right of the 3D view): on / off (key D), the four
   categories, More details, Name + value, the dock view, and Copy dimensions
   (CSV). The settings are per tab, in this browser only (rssd.dims.<tab>): never
   in the link, a file or the set tag. A dim's value is the number its tile or
   control already shows (or, for a part's overall size, its built mesh).
   ========================================================================== */
const Dims = (() => {
  const D = {};
  const $s = id => document.getElementById(id);
  const CATS = [["S", "Size"], ["H", "Holes & bolts"], ["F", "Fit to truck"], ["A", "Shape"]];
  const TABS = ["skid", "slider", "bumper", "rearBumper", "flatbed", "accessories", "bodyMount", "batteryTray", "standoff", "links", "geometry", "plate", "gear", "gearing", "weight", "bodyKit", "railSaddle", "assembly"];
  // defaults (§5.3): Size + Holes & bolts; the bumpers also show the mounts to the frame (2026-11-24); More details off
  const DEF = t => ({ on: true, cats: { S: true, H: true, F: t === "bumper" || t === "rearBumper", A: false }, detail: false, names: false, dock: true });
  const KEY = t => "rssd.dims." + t;
  const st = {};
  TABS.forEach(t => { let s = null; try { s = JSON.parse(localStorage.getItem(KEY(t))); } catch (_) {} const d = DEF(t); st[t] = s && typeof s === "object" ? Object.assign(d, s, { cats: Object.assign(d.cats, s.cats || {}) }) : d; });
  const save = t => { try { localStorage.setItem(KEY(t), JSON.stringify(st[t])); } catch (_) {} };
  const VP = () => { const v = Shell._test.vp(); return v && v.ok ? v : null; };
  const tab = () => Shell._test.getTab();

  /* ---------- helpers ---------- */
  const fmt = v => isFinite(v) ? String(+(+v).toFixed(2)) : "—"; // like the panels: up to 2 decimals, no trailing zeros
  function bbox(list) {
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    list.forEach(pos => { if (!pos) return; for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { const v = pos[i + k]; if (v < b[k]) b[k] = v; if (v > b[k + 3]) b[k + 3] = v; } });
    return isFinite(b[0]) ? b : null;
  }
  // a linear dim from a to b (the dim line), measured between pa and pb (extension lines from there); n = the tick direction
  function lin(o) {
    const d = Object.assign({ cat: "S", prio: 2, unit: "mm" }, o);
    d.text = o.text || fmt(o.value) + (d.unit === "°" ? "°" : "");
    d.ext = o.from ? [[o.from[0], d.a], [o.from[1], d.b]] : [];
    return d;
  }
  function ang(o) { // angular: centre c, unit u (start), unit w (sweep toward), radius r, angle (deg)
    const a1 = o.deg * Math.PI / 180, m = a1 / 2, c = o.c, u = o.u, w = o.w, r = o.r || 20;
    const lab = [c[0] + (u[0] * Math.cos(m) + w[0] * Math.sin(m)) * (r + 6), c[1] + (u[1] * Math.cos(m) + w[1] * Math.sin(m)) * (r + 6), c[2] + (u[2] * Math.cos(m) + w[2] * Math.sin(m)) * (r + 6)];
    return Object.assign({ cat: "F", prio: 2, unit: "°" }, o, { arc: { c, u, w, r, a0: 0, a1 }, a: c, b: lab, lab, text: fmt(o.deg) + "°" });
  }
  const chain = (pts, mk) => pts.slice(1).map((p, i) => mk(pts[i], p, i)).filter(Boolean);

  /* ---------- per tab ---------- */
  const B = {};
  B.skid = () => {
    const c = SkidApp.current(), v = VP(); if (!c || !v || !v.data.skid) return [];
    const M = c.M, P = c.P, b = bbox([v.data.skid.pos]); if (!b) return [];
    if (M.shell) { b[1] = -M.W / 2; b[4] = M.W / 2; } // the width is over the rails, not the locating pins
    const [x0, y0, z0, x1, y1, z1] = b, o = 7, out = [];
    out.push(lin({ id: "sk-L", name: "Length", a: [x0, y0 - o, z0], b: [x1, y0 - o, z0], from: [[x0, y0, z0], [x1, y0, z0]], n: [0, 1, 0], value: M.xmax - M.xmin, key: "sk-lenX", cat: "S", prio: 1 }));
    out.push(lin({ id: "sk-W", name: "Width", a: [x1 + o, y0, z0], b: [x1 + o, y1, z0], from: [[x1, y0, z0], [x1, y1, z0]], n: [1, 0, 0], value: M.W, key: "sk-widY", cat: "S", prio: 1 }));
    out.push(lin({ id: "sk-H", name: "Height", a: [x1 + o, y0 - o, z0], b: [x1 + o, y0 - o, z1], from: [[x1, y0, z0], [x1, y0, z1]], n: [1, 0, 0], value: M.zmax, key: "sk-thkZ", cat: "S", prio: 1 }));
    // rail bolts (the headline pair on the left rail face)
    try { const sp = Shell.railSpacing(P, M), h = sp && (sp.L.head || sp.R.head);
      if (h) { const y = y1 + 4; out.push(lin({ id: "sk-cc", name: "Rail bolt C-C", a: [h.ha.x, y, h.ha.z], b: [h.hb.x, y, h.hb.z], n: [0, 0, 1], value: h.cc, key: "sk-aBoltX", cat: "H", cls: "key", prio: 1 })); } } catch (_) {}
    // link pockets (End A pair)
    const pk = (M.pockets || []).filter(p => p.end === "A");
    if (pk.length === 2) { const ym = pk.map(p => p.sy * (p.yi + p.yo) / 2); out.push(lin({ id: "sk-link", name: "Link spacing", a: [x1 + 2 * o, ym[0], z1 + 3], b: [x1 + 2 * o, ym[1], z1 + 3], n: [1, 0, 0], value: Math.abs(ym[0] - ym[1]), key: "sk-aPockY", cat: "H", prio: 2 })); }
    // transmission pattern (floor holes), on the belly
    const fh = M.fHoles || [];
    if (fh.length >= 2) { const xs = fh.map(h => h.x), ys = fh.map(h => h.y), ax = Math.min(...xs), bx = Math.max(...xs), ay = Math.min(...ys), by = Math.max(...ys);
      if (bx - ax > 0.5) out.push(lin({ id: "sk-patX", name: "Pattern (fore-aft)", a: [ax, ay - 5, 0], b: [bx, ay - 5, 0], from: [[ax, ay, 0], [bx, ay, 0]], n: [0, 1, 0], value: bx - ax, key: "sk-patX", cat: "H", prio: 2 }));
      if (by - ay > 0.5) out.push(lin({ id: "sk-patY", name: "Pattern (across)", a: [bx + 5, ay, 0], b: [bx + 5, by, 0], from: [[bx, ay, 0], [bx, by, 0]], n: [1, 0, 0], value: by - ay, key: "sk-patY", cat: "H", prio: 2 })); }
    // frame (fit to the truck)
    const W2 = P.widY / 2, t = P.railThk;
    out.push(lin({ id: "sk-frame", name: "Frame outside", a: [x0 - o, -W2 - t, z1 / 2], b: [x0 - o, W2 + t, z1 / 2], n: [1, 0, 0], value: P.widY + 2 * t, key: "sk-railThk", cat: "F", prio: 2 }));
    out.push(lin({ id: "sk-railT", name: "Rail thickness", a: [x0 - 2 * o, W2, z1 / 2], b: [x0 - 2 * o, W2 + t, z1 / 2], n: [1, 0, 0], value: t, key: "sk-railThk", cat: "F", prio: 3, detail: true }));
    // shape: the end ramps' heights
    [["A", M.EA, x1], ["B", M.EB, x0]].forEach(([k, E, x]) => { if (!E || E.style !== "ramp" || !(E.rampH > 0)) return;
      out.push(lin({ id: "sk-ramp" + k, name: `End ${k} ramp`, a: [x, y1 + o, 0], b: [x, y1 + o, E.rampH], n: [1, 0, 0], value: E.rampH, key: `sk-${k.toLowerCase()}RampH`, cat: "A", prio: 3 })); });
    return out;
  };
  B.slider = () => {
    const lb = SliderApp.last(), v = VP(); if (!lb || !v || !v.data.sliders) return [];
    const S = v.data.sliders, P = lb.P, ctx = P._sk, plc = ctx && ctx.plc, mesh = S.L || S.R, b = bbox([mesh]); if (!b) return [];
    const [x0, y0, z0, x1, y1, z1] = b, o = 7, out = [], yOut = y1 + o, fr = plc ? (plc.f > 0 ? 1 : -1) : -1, xF = fr > 0 ? x1 : x0;
    out.push(lin({ id: "sl-L", name: "Length", a: [x0, yOut, z0], b: [x1, yOut, z0], from: [[x0, y1, z0], [x1, y1, z0]], n: [0, 1, 0], value: P.sliderLength, key: "sl-sliderLength", cat: "S", prio: 1 }));
    out.push(lin({ id: "sl-W", name: "Width", a: [xF + fr * o, y0, z0], b: [xF + fr * o, y1, z0], from: [[xF, y0, z0], [xF, y1, z0]], n: [1, 0, 0], value: P.sliderWidth, key: "sl-sliderWidth", cat: "S", prio: 1 }));
    // heights: of the left slider, or of the right one when only that has the lip (lines beside it, on its outer side)
    const R = !!(S.R && (!S.L || lb.lipSideOnly === "R")), hm = R ? S.R : S.L, bl = R ? lb.built : lb.builtL, hb = bbox([hm]), out1 = R && S.L ? -1 : 1, yH = (out1 < 0 ? hb[1] : hb[4]) + out1 * o;
    out.push(lin({ id: "sl-H", name: "Height", a: [xF + fr * o, yH, hb[2]], b: [xF + fr * o, yH, hb[5]], n: [1, 0, 0], value: hb[5] - hb[2], key: "sl-thicknessPeak", cat: "S", prio: 2 }));
    // v0.59.0: the same height with the lip, end wall and end tab left out (they are the mesh's last triangles, from rimAt on)
    const nb = bl.rimAt < hm.length ? bbox([hm.subarray(0, bl.rimAt)]) : null;
    if (nb && hb[5] - hb[2] - (nb[5] - nb[2]) > 0.05) { const x = xF + fr * (o + 16), y = yH + out1 * 9, rim = ["lip", bl.rimInfo && P.endWallOn && "end wall", bl.rimInfo && P.endTabOn && "end tab"].filter(Boolean);
      out.push(lin({ id: "sl-Hn", name: "Height without " + rim.join(", "), tag: "no lip", a: [x, y, nb[2]], b: [x, y, nb[5]], lab: [x, y, nb[2] - 8], n: [1, 0, 0], value: nb[5] - nb[2], key: "sl-thicknessPeak", cat: "S", prio: 2 })); }
    if (plc) {
      // mounting points along the slider (the left side's screws), chained from the front end
      try { const rows = (Shell._test.assemblyData().rows || []).filter(r => r.side === "L").sort((a, c) => fr * (c.x - a.x));
        if (rows.length) { const pts = [xF].concat(rows.map(r => r.x)), z = rows[0].z, y = y0 - 3;
          chain(pts, (p, q, i) => Math.abs(q - p) < 0.5 ? null : lin({ id: "sl-mp" + i, name: i ? `Hole ${rows[i - 1].id} → ${rows[i].id}` : `Front end → hole ${rows[0].id}`, a: [p, y, z], b: [q, y, z], n: [0, 0, 1], value: Math.abs(q - p), cat: "H", prio: 2, key: "sl-frameMountStyle" })).forEach(d => out.push(d)); } } catch (_) {}
      out.push(lin({ id: "sl-flat", name: "Flat face above the belly", a: [0, yOut + o, 0], b: [0, yOut + o, plc.bodyTopZ], n: [1, 0, 0], value: plc.bodyTopZ, key: "sl-bottomZ", cat: "F", cls: "key", prio: 1 }));
      out.push(lin({ id: "sl-front", name: "Skid centre → front end", a: [0, yOut + 2 * o, plc.bodyTopZ], b: [xF, yOut + 2 * o, plc.bodyTopZ], n: [0, 0, 1], value: Math.abs(xF), key: "sl-skidAtX", cat: "F", prio: 3 }));
      if (Math.abs(plc.pitch || 0) > 0.01) out.push(ang({ id: "sl-pitch", name: "Pitch", c: [0, yOut, plc.levelZ || plc.bodyTopZ], u: [fr, 0, 0], w: [0, 0, Math.sign(plc.pitch)], r: 28, deg: Math.abs(plc.pitch), key: "sl-pitch", cat: "F" }));
    }
    return out;
  };
  // v0.42.0: an aimed bumper is measured in its own frame (its sizes don't change), then its dimensions are turned with it
  function bumperDims(key) {
    const App = key === "rearBumper" ? RearBumperApp : BumperApp, C = App.current(), v = VP(); if (!C || !v || !v.extras[key]) return [];
    const now = C.A.now, a = now * Math.PI / 180, turn = (p, s, o) => { const x = p[0] - o[0], z = p[2] - o[1], c = Math.cos(a), k = s * Math.sin(a); return [o[0] + c * x - k * z, p[1], o[1] + k * x + c * z]; };
    let list = v.extras[key].list.filter(it => it && it.pos && !it.ghost);
    if (now) list = list.map(it => { const p = new Float32Array(it.pos); for (let i = 0; i < p.length; i += 3) { const q = turn([p[i], 0, p[i + 2]], -1, C.fix); p[i] = q[0]; p[i + 2] = q[2]; } return Object.assign({}, it, { pos: p }); });
    const out = bumperDimsAt(key, C, list); if (!now) return out;
    return out.map(d => { if (d.arc) return d; const e = Object.assign({}, d); ["a", "b", "lab"].forEach(k => { if (e[k]) e[k] = turn(e[k], 1, C.fix); }); if (e.ext) e.ext = e.ext.map(s => s.map(p => turn(p, 1, C.fix))); if (e.n) e.n = turn(e.n, 1, [0, 0]); return e; });
  }
  function bumperDimsAt(key, C, items) {
    const pre = key === "rearBumper" ? "rb" : "bp", out = [], o = 7;
    const all = bbox(items.map(it => it.pos)); if (!all) return out;
    const byPart = {}; items.forEach(it => { (byPart[it.part] = byPart[it.part] || []).push(it.pos); });
    // the mount plate (one of 2)
    const ml = byPart.mountL && bbox(byPart.mountL);
    if (ml) { out.push(lin({ id: pre + "-mW", name: "Mount plate length", a: [ml[0], ml[1] - o, ml[2] - o], b: [ml[3], ml[1] - o, ml[2] - o], n: [0, 0, 1], value: ml[3] - ml[0], key: pre + "-bpRailL", cat: "S", prio: 2 }));
      out.push(lin({ id: pre + "-mH", name: "Mount plate height", a: [ml[0] - o, ml[1] - o, ml[2]], b: [ml[0] - o, ml[1] - o, ml[5]], n: [1, 0, 0], value: ml[5] - ml[2], cat: "S", prio: 2 })); }
    // crossing bars
    const bar = byPart.bar && bbox([byPart.bar[byPart.bar.length - 1]]);
    if (bar) out.push(lin({ id: pre + "-bar", name: "Bar length", a: [bar[3] + o, bar[1], bar[5] + 3], b: [bar[3] + o, bar[4], bar[5] + 3], n: [1, 0, 0], value: bar[4] - bar[1], key: pre + "-bbOD", cat: "S", prio: 2 }));
    // every other main part: width × height (and the body's depth)
    const NAMES = { body: "Body", guard: "Guard", beam: "Beam", tube: "Tube", plate: "Plate", wingL: "Wing", wings: "Wings", wing: "Wings", licplate: "License plate" };
    const KEYS = { body: ["bfW", "bfH", "bfD"], guard: ["bgSpan", "bgH"], beam: [null, "bsBeamH", "bsBeamD"], plate: [null, null, "bsPlL"], tube: [null, null, null] };
    Object.keys(byPart).filter(p => !/^mount|^bar$|Ghost$/.test(p)).forEach((p, i) => {
      const q = bbox(byPart[p]); if (!q) return; const nm = NAMES[p] || p.charAt(0).toUpperCase() + p.slice(1), k = KEYS[p] || [], kk = j => k[j] ? pre + "-" + k[j] : null, dz = 2 * o + 4 * i;
      out.push(lin({ id: pre + "-" + p + "W", name: nm + " width", a: [q[3] + o + 4 * i, q[1], q[2]], b: [q[3] + o + 4 * i, q[4], q[2]], from: [[q[3], q[1], q[2]], [q[3], q[4], q[2]]], n: [1, 0, 0], value: q[4] - q[1], key: kk(0), cat: "S", prio: 1 }));
      out.push(lin({ id: pre + "-" + p + "H", name: nm + " height", a: [q[3] + o, q[4] + dz, q[2]], b: [q[3] + o, q[4] + dz, q[5]], n: [1, 0, 0], value: q[5] - q[2], key: kk(1), cat: "S", prio: 1 }));
      if (p === "body" || p === "beam") out.push(lin({ id: pre + "-" + p + "D", name: nm + " depth", a: [q[0], q[4] + dz, q[5] + o], b: [q[3], q[4] + dz, q[5] + o], n: [0, 0, 1], value: q[3] - q[0], key: kk(2), cat: "S", prio: 2 }));
    });
    // fit to the truck: frame width, the rail fixing, the rail arm, top / lowest vs B1
    const L = C.L, cb = C.A.set ? C.BM : C.core.BM /* v0.42.0: a turned plate, as it sits */, zf = all[2] - 2 * o;
    out.push(lin({ id: pre + "-fw", name: "Frame width", a: [cb.slot.x, -L / 2, zf], b: [cb.slot.x, L / 2, zf], n: [1, 0, 0], value: L, key: pre + "-bbFrameW", cat: "F", cls: "key", prio: 1 }));
    const yp = ml ? ml[1] - 2 * o : -L / 2 - o;
    if (cb.railHoles && cb.railHoles.length > 1) chain(cb.railHoles.slice().sort((a, c) => a.x - c.x), (p, q, i) => lin({ id: pre + "-rh" + i, name: "Rail holes", a: [p.x, yp, p.y], b: [q.x, yp, q.y], n: [0, 0, 1], value: p.y === q.y ? q.x - p.x : Math.hypot(q.x - p.x, q.y - p.y), key: pre + "-bpRailP", cat: "F", prio: 2 })).forEach(d => out.push(d));
    else if (!cb.railHoles) { const s = cb.slot, h = s.hl + s.r, z = s.y - s.r - 3 - Math.abs(h * Math.sin(s.ang || 0)); out.push(lin({ id: pre + "-slot", name: "Rail slot", a: [s.x - h, yp, z], b: [s.x + h, yp, z], from: [[s.x - h, yp + o, s.y], [s.x + h, yp + o, s.y]], n: [0, 0, 1], value: C.P.bpSlotL, key: pre + "-bpSlotL", cat: "F", prio: 1 })); }
    if (all[5] > 0.5) out.push(lin({ id: pre + "-top", name: "Top above B1", a: [all[3] + 3 * o, all[1], 0], b: [all[3] + 3 * o, all[1], all[5]], n: [1, 0, 0], value: all[5], key: C.S.info.body ? pre + "-bfTop" : null, cat: "F", prio: 2 }));
    if (all[2] < -0.5) out.push(lin({ id: pre + "-low", name: "Lowest below B1", a: [all[3] + 3 * o, all[1], all[2]], b: [all[3] + 3 * o, all[1], 0], n: [1, 0, 0], value: -all[2], cat: "F", prio: 2 }));
    // bar holes, bottom to top, on the plate's outer face
    const hs = (cb.holes || []).slice().sort((a, c) => a.y - c.y);
    if (hs.length > 1 && ml) { const x = Math.max(...hs.map(h => h.x)) + 6; chain(hs.map(h => h.y), (p, q, i) => lin({ id: pre + "-bh" + i, name: `B${i + 1} → B${i + 2}`, a: [x, ml[1] - 2, p], b: [x, ml[1] - 2, q], n: [1, 0, 0], value: q - p, key: pre + "-bbCount", cat: "H", prio: 2 })).forEach(d => out.push(d)); }
    // shackle tabs: More details only (2026-11-24)
    const I = C.S.info.body;
    if (I && I.shackle && byPart.body) { const q = bbox(byPart.body), s2 = I.shackle.spacing / 2; out.push(lin({ id: pre + "-shk", name: "Shackle tabs C-C", a: [q[3] + 2, -s2, q[5] + 3], b: [q[3] + 2, s2, q[5] + 3], n: [0, 0, 1], value: I.shackle.spacing, key: pre + "-bkS", cat: "H", prio: 3, detail: true })); }
    if (I && I.gap && I.gap.cut && byPart.body) out.push(lin({ id: pre + "-gap", name: "Panel slot floor above B1", a: [I.gap.x0 != null ? I.gap.x0 : all[0], all[4] + o, 0], b: [I.gap.x0 != null ? I.gap.x0 : all[0], all[4] + o, I.gap.floor], n: [1, 0, 0], value: I.gap.floor, key: pre + "-bfGapZ", cat: "F", prio: 3, detail: true }));
    // rear: the departure angle
    if (key === "rearBumper" && C.rear && C.rear.dep && C.rear.dep.deg < 89.99) { const d = C.rear.dep, s = Math.sign(d.axle.x - d.x) || -1;
      out.push(ang({ id: "rb-dep", name: "Departure", c: [d.x, all[1] - o, d.z], u: [s, 0, 0], w: [0, 0, -1], r: 22, deg: d.deg, key: "rb-rbGroundZ", cat: "F", cls: "key", prio: 1 })); }
    return out;
  }
  B.bumper = () => bumperDims("bumper");
  B.rearBumper = () => bumperDims("rearBumper");
  B.accessories = () => {
    const m = AccessoryApp.current(), v = VP(); if (!m || !v || !v.extras.accessories) return [];
    const mount = new Set((m.parts || []).filter(p => p.group === "mount").map(p => p.id));
    const items = v.extras.accessories.list.filter(it => it && it.pos), main = bbox(items.filter(it => !mount.has(it.part)).map(it => it.pos)), mt = bbox(items.filter(it => mount.has(it.part)).map(it => it.pos));
    if (!main) return [];
    const [x0, y0, z0, x1, y1, z1] = main, o = 5, out = [];
    const mk = (id, nm, a, b, from, n, val, ax) => lin({ id, name: `${nm} (printed)`, a, b, from, n, value: val, key: ax === "z" && m.mod.sizeGroups ? undefined : "ac-f-size-" + ax, cat: "S", prio: 1, cls: ax === "x" ? "key" : "" }); // v0.11.1: printed sizes only (Accessory_Printed_Size_Spec.md D4)
    out.push(mk("ac-X", "X", [x0, y0 - o, z0], [x1, y0 - o, z0], [[x0, y0, z0], [x1, y0, z0]], [0, 1, 0], x1 - x0, "x"));
    out.push(mk("ac-Y", "Y", [x1 + o, y0, z0], [x1 + o, y1, z0], [[x1, y0, z0], [x1, y1, z0]], [1, 0, 0], y1 - y0, "y"));
    out.push(mk("ac-Z", "Z", [x1 + o, y0 - o, z0], [x1 + o, y0 - o, z1], null, [1, 0, 0], z1 - z0, "z"));
    for (const q of (m.mod && m.mod.dims) || []) out.push(lin({ id: "ac-" + q.id, name: q.name, a: q.a, b: q.b, n: q.n, value: q.value, cat: "H", prio: 2 })); // v0.22.0: the bed-gear items' own dimensions (lid height, hoops, tooth pitch, wheel Ø…)
    if (mt) { out.push(lin({ id: "ac-mX", name: "Mount length", a: [mt[0], mt[4] + o, mt[2]], b: [mt[3], mt[4] + o, mt[2]], n: [0, 1, 0], value: mt[3] - mt[0], cat: "H", prio: 2 }));
      out.push(lin({ id: "ac-mY", name: "Mount width", a: [mt[0] - o, mt[1], mt[2]], b: [mt[0] - o, mt[4], mt[2]], n: [1, 0, 0], value: mt[4] - mt[1], cat: "H", prio: 2 })); }
    return out;
  };
  // v0.8.0: the body mount: the block (W, L, T, bore, base-hole spacing) and the post (overall, shaft Ø); Fitted: the collar above the block
  B.bodyMount = () => {
    const C = BodyMountApp.current(), v = VP(); if (!C || !v || !v.extras.bodyMount) return [];
    const items = v.extras.bodyMount.list.filter(it => it && it.pos), part = p => bbox(items.filter(it => it.part === p).map(it => it.pos));
    const blk = part("block"), pst = part("post"), M = C.M, P = C.P, o = 4, out = [], fitted = BodyMountApp.ui().view3d === "fitted";
    if (blk) { const [x0, y0, z0, x1, y1, z1] = blk, yc = M.L - M.W / 2;
      out.push(lin({ id: "bm-dW", name: "Block width", a: [x0, y0 - o, z1], b: [x1, y0 - o, z1], from: [[x0, y0, z1], [x1, y0, z1]], n: [0, 1, 0], value: x1 - x0, key: "bm-W", cat: "S", prio: 1, cls: "key" }));
      out.push(lin({ id: "bm-dL", name: "Block length", a: [x0 - o, y0, z1], b: [x0 - o, y1, z1], from: [[x0, y0, z1], [x0, y1, z1]], n: [1, 0, 0], value: y1 - y0, key: "bm-L", cat: "S", prio: 1 }));
      out.push(lin({ id: "bm-dT", name: "Block thickness", a: [x1 + o, y0, z0], b: [x1 + o, y0, z1], n: [1, 0, 0], value: z1 - z0, key: "bm-T", cat: "S", prio: 2 }));
      out.push(lin({ id: "bm-dBore", name: "Post bore Ø", a: [-M.boreD / 2, yc, z1 + 0.5], b: [M.boreD / 2, yc, z1 + 0.5], n: [0, 1, 0], value: M.boreD, key: "bm-boreD", cat: "H", prio: 2 }));
      if (M.baseN === 2) out.push(lin({ id: "bm-dBase", name: "Base holes C-C", a: [-M.baseS / 2, y0 - 2 * o, z0], b: [M.baseS / 2, y0 - 2 * o, z0], n: [0, 1, 0], value: M.baseS, key: "bm-baseS", cat: "H", prio: 2 }));
      if (fitted && C.fit.usable.length) out.push(lin({ id: "bm-dCollar", name: "Collar above the block", a: [M.W / 2 + 2 * o, yc, z1], b: [M.W / 2 + 2 * o, yc, z1 + C.fit.collar], n: [1, 0, 0], value: C.fit.collar, key: "bm-fitK", cat: "F", prio: 1, cls: "key" })); }
    if (pst) { const [x0, y0, z0, x1, y1, z1] = pst;
      out.push(lin({ id: "bm-dPost", name: "Post overall", a: [x1 + o, (y0 + y1) / 2, z0], b: [x1 + o, (y0 + y1) / 2, z1], n: [1, 0, 0], value: z1 - z0, key: "bm-overall", cat: "S", prio: 1, cls: fitted ? "" : "key" }));
      if (!fitted) out.push(lin({ id: "bm-dCol", name: "Collar Ø", a: [x0, y0 - o, z0 + P.postLen + P.collarT], b: [x1, y0 - o, z0 + P.postLen + P.collarT], n: [0, 1, 0], value: x1 - x0, key: "bm-collarD", cat: "S", prio: 3, detail: true })); }
    return out;
  };
  // v0.9.0: the battery tray: its floor (length × width), its height from the rail to the wall top, the mount holes
  B.batteryTray = () => {
    const C = BatteryTrayApp.current(), v = VP(); if (!C || C.bad || !v || !v.extras.batteryTray) return [];
    const b = C.built, P = C.P, L = b.floorL, W = b.floorW, top = b.wallZtop, o = 6, out = [];
    out.push(lin({ id: "bt-dL", name: "Tray length", a: [0, -o, 0], b: [L, -o, 0], from: [[0, 0, 0], [L, 0, 0]], n: [0, 1, 0], value: L, key: "bt-battLength", cat: "S", prio: 1, cls: "key" }));
    out.push(lin({ id: "bt-dW", name: "Tray width", a: [L + o, 0, 0], b: [L + o, W, 0], from: [[L, 0, 0], [L, W, 0]], n: [1, 0, 0], value: W, key: "bt-battWidth", cat: "S", prio: 1 }));
    out.push(lin({ id: "bt-dH", name: "Rail to wall top", a: [L + o, -o, 0], b: [L + o, -o, top], n: [1, 0, 0], value: top, key: "bt-wallHeight", cat: "S", prio: 2 }));
    const h = b.holePts;
    if (h.length >= 2) { const [p, q] = [h[0], h[1]]; out.push(lin({ id: "bt-dRail", name: "Mount holes C-C (rail spacing)", a: [p[0], p[1], -1], b: [q[0], q[1], -1], n: [0, 0, 1], value: Math.hypot(q[0] - p[0], q[1] - p[1]), key: "bt-railSpacing", cat: "H", prio: 1 })); }
    if (h.length >= 4) { const [p, q] = [h[0], h[2]]; out.push(lin({ id: "bt-dCol", name: "Hole columns C-C", a: [p[0], p[1], -1], b: [q[0], q[1], -1], n: [0, 0, 1], value: Math.hypot(q[0] - p[0], q[1] - p[1]), key: "bt-holeInset", cat: "H", prio: 2, detail: true })); }
    { const WH = b.wallHoles; // v0.26.0: wall mount holes: C-C and the height above the floor, for each wall pair that has them
      if (WH) ["X", "Y"].forEach(g => { const G = WH[g]; if (!G) return; const sd = G.sides[0], out_ = g === "X" ? (sd === "y0" ? -o : W + o) : (sd === "x0" ? -o : L + o);
        const at = (a, z) => g === "X" ? [a, out_, z] : [out_, a, z], nrm = g === "X" ? [0, sd === "y0" ? -1 : 1, 0] : [sd === "x0" ? -1 : 1, 0, 0];
        if (G.n >= 2) out.push(lin({ id: "bt-dWh" + g, name: g + " wall holes C-C", a: at(G.along[0], G.z), b: at(G.along[1], G.z), n: [0, 0, 1], value: G.along[1] - G.along[0], key: "bt-wallHoleSpacing" + g, cat: "H", prio: 2 }));
        out.push(lin({ id: "bt-dWz" + g, name: g + " wall hole height", a: at(G.along[0] - WH.rW - 2, b.zFloorTop), b: at(G.along[0] - WH.rW - 2, G.z), n: nrm, value: G.z - b.zFloorTop, key: "bt-wallHoleHeight" + g, cat: "H", prio: 3, detail: true })); }); }
    if (P.wallHeight > 0.001) out.push(lin({ id: "bt-dWall", name: "Wall height", a: [-o, W / 2, b.zFloorTop], b: [-o, W / 2, top], n: [1, 0, 0], value: P.wallHeight, key: "bt-wallHeight", cat: "S", prio: 3, detail: true }));
    return out;
  };
  // v0.10.0: the folded-in tabs: the part's overall size from its built mesh (each label goes to the control that sets it)
  const foldDims = (key, pre, keysOf) => () => { const v = VP(); if (!v || !v.extras[key]) return [];
    const bb = bbox(v.extras[key].list.filter(it => it && it.pos).map(it => it.pos)); if (!bb) return [];
    const keys = typeof keysOf === "function" ? keysOf() : keysOf; // v0.36.0: the standoff's depend on how it lies
    const [x0, y0, z0, x1, y1, z1] = bb, o = Math.max(3, 0.06 * Math.max(x1 - x0, y1 - y0, z1 - z0)), out = [];
    out.push(lin({ id: pre + "-dX", name: "Overall X", a: [x0, y0 - o, z0], b: [x1, y0 - o, z0], from: [[x0, y0, z0], [x1, y0, z0]], n: [0, 1, 0], value: x1 - x0, key: keys[0], cat: "S", prio: 1, cls: "key" }));
    out.push(lin({ id: pre + "-dY", name: "Overall Y", a: [x1 + o, y0, z0], b: [x1 + o, y1, z0], from: [[x1, y0, z0], [x1, y1, z0]], n: [1, 0, 0], value: y1 - y0, key: keys[1], cat: "S", prio: 1 }));
    out.push(lin({ id: pre + "-dZ", name: "Overall Z", a: [x1 + o, y0 - o, z0], b: [x1 + o, y0 - o, z1], n: [1, 0, 0], value: z1 - z0, key: keys[2], cat: "S", prio: 2 }));
    return out; };
  B.standoff = foldDims("standoff", "so", () => StandoffApp.onSide() ? ["so-lenL", "so-outerSize", "so-outerSize"] : ["so-outerSize", "so-outerSize", "so-lenL"]);
  B.bodyKit = foldDims("bodyKit", "bk", () => BodyKitApp.dimKeys()); // v0.70.0
  B.links = foldDims("links", "lk", ["lk-totalLen", "lk-headD", "lk-headD"]);
  B.plate = foldDims("plate", "pl", ["pl-plateW", "pl-plateH", "pl-thickness"]);
  B.gear = foldDims("gear", "gr", ["gr-z1", "gr-z1", "gr-b1"]); // v0.11.0: teeth set the size across, face width the thickness
  // v0.19.0: the rail saddle (across the rail · along it · its height) or the tie-brace (length · width · thickness), from its mesh
  B.railSaddle = () => { const v = VP(); if (!v || !v.extras.railSaddle) return [];
    const bb = bbox(v.extras.railSaddle.list.filter(it => it && it.pos && !it.ghost).map(it => it.pos)); if (!bb) return []; // the part, not the rail ghost
    const [x0, y0, z0, x1, y1, z1] = bb, o = Math.max(3, 0.06 * Math.max(x1 - x0, y1 - y0, z1 - z0)), br = RailSaddleApp.kind() === "brace", out = [];
    out.push(lin({ id: "rs-dX", name: br ? "Overall length" : "Across the rail", a: [x0, y0 - o, z0], b: [x1, y0 - o, z0], from: [[x0, y0, z0], [x1, y0, z0]], n: [0, 1, 0], value: x1 - x0, key: br ? "rs-braceLength" : "rs-rsInnerT", cat: "S", prio: 1, cls: "key" }));
    out.push(lin({ id: "rs-dY", name: br ? "Overall width" : "Along the rail", a: [x1 + o, y0, z0], b: [x1 + o, y1, z0], from: [[x1, y0, z0], [x1, y1, z0]], n: [1, 0, 0], value: y1 - y0, key: br ? "rs-flangeSpacing" : "rs-rsBaseL", cat: "S", prio: 1 }));
    out.push(lin({ id: "rs-dZ", name: br ? "Thickness" : "Overall height", a: [x1 + o, y0 - o, z0], b: [x1 + o, y0 - o, z1], n: [1, 0, 0], value: z1 - z0, key: br ? "rs-bossH" : "rs-rsBodyZ", cat: "S", prio: 2 }));
    return out; };
  B.assembly = () => {
    const v = VP(); if (!v) return [];
    const out = [], A = Shell._test.assemblyData(), inc = Shell.inc(), parts = Shell._test.parts(), o = 8;
    const ex = v.extras, plF = inc.bumper && ex.bumper && ex.bumper.opts.place, plR = inc.rearBumper && ex.rearBumper && ex.rearBumper.opts.place;
    const W = SkidApp.current() ? SkidApp.current().P.widY / 2 + SkidApp.current().P.railThk : 40, y = -W - 30;
    if (plF) out.push(lin({ id: "as-front", name: "Skid centre → front B1", a: [0, y, 0], b: [plF.x, y, 0], n: [0, 0, 1], value: Math.abs(plF.x), key: "bp-bpFrontX", cat: "F", prio: 1 }));
    if (plR) out.push(lin({ id: "as-rear", name: "Skid centre → rear B1", a: [0, y, 0], b: [plR.x, y, 0], n: [0, 0, 1], value: Math.abs(plR.x), key: "rb-bpFrontX", cat: "F", prio: 1 }));
    if (plF && plR) out.push(lin({ id: "as-b2b", name: "Front B1 → rear B1", a: [plR.x, y - o, 0], b: [plF.x, y - o, 0], n: [0, 0, 1], value: Math.abs(plF.x - plR.x), cat: "S", cls: "key", prio: 1 }));
    try { const sp = A.spacing, h = sp && (sp.L.head || sp.R.head);
      if (h && parts.skid) out.push(lin({ id: "as-cc", name: "Rail bolt C-C", a: [h.ha.x, W + 4, h.ha.z], b: [h.hb.x, W + 4, h.hb.z], n: [0, 0, 1], value: h.cc, key: "sk-aBoltX", cat: "H", cls: plF || plR ? "" : "key", prio: 1 })); } catch (_) {}
    const S = v.data.sliders; if (S && S.mode === "T" && parts.slider) { const b = bbox([S.L]); if (b) {
      out.push(lin({ id: "as-slF", name: "Skid centre → slider front", a: [0, b[4] + o, b[5]], b: [b[3], b[4] + o, b[5]], n: [0, 0, 1], value: Math.abs(b[3]), key: "sl-skidAtX", cat: "F", prio: 2 }));
      out.push(lin({ id: "as-slR", name: "Skid centre → slider rear", a: [b[0], b[4] + o, b[5]], b: [0, b[4] + o, b[5]], n: [0, 0, 1], value: Math.abs(b[0]), key: "sl-skidAtX", cat: "F", prio: 2 })); } }
    return out;
  };

  /* ---------- refresh (after every build, drafts included) ---------- */
  const lists = {}; let raf = {};
  function refresh(t) {
    t = t || tab(); if (raf[t]) return;
    raf[t] = requestAnimationFrame(() => { raf[t] = 0; const v = VP(); if (!v) return;
      let list = []; try { list = (B[t] ? B[t]() : []) || []; } catch (e) { console.warn("dims", t, e); }
      const s = st[t]; list.forEach(d => { d.hidden = !s.cats[d.cat] || (d.detail && !s.detail); });
      lists[t] = list; v.setDims(t, list); v.setDimsState(t, s.on, s.names); tiles(t, list); if (t === tab()) syncPanel(); });
  }
  const refreshAll = () => TABS.forEach(refresh);
  /* ---------- dimension tiles (§5.6): the slots the mass / cost / time tiles left ---------- */
  function tileEl(grid, id, k, tip) { let t = $s(id); if (!t && grid) { t = document.createElement("div"); t.className = "m"; t.id = id; t.innerHTML = `<div class="k">${k}</div><div class="v"></div>`; if (tip) t.title = tip; grid.appendChild(t); } return t; }
  function tiles(t, list) {
    const get = id => list.find(d => d.id === id), v = d => d ? fmt(d.value) : "—", set = (el, html) => { if (el) el.querySelector(".v").innerHTML = html; };
    if (t === "slider") {
      set(tileEl($s("sl-grid"), "sl-mSize", "Size", "Length × width × height of one slider, as built"), `${v(get("sl-L"))}×${v(get("sl-W"))}×${v(get("sl-H"))}<span class="u">mm</span>`);
      const hn = get("sl-Hn"), tn = tileEl($s("sl-grid"), "sl-mNoLip", "Height without lip", "Height of one slider with the lip, end wall and end tab left out"); set(tn, `${v(hn)}<span class="u">mm</span>`);
      if (tn) { tn.hidden = !hn; if (hn) tn.querySelector(".k").textContent = hn.name; }
      const b = $s("as-tBottom"); set(tileEl($s("sl-grid"), "sl-mBottom", "Bottom vs skid", "The slider's bottom against the skid's where they meet"), b ? b.querySelector(".v").innerHTML : "—");
    }
    if (t === "bumper" || t === "rearBumper") { const p = t === "bumper" ? "bp" : "rb", ws = list.filter(d => /W$/.test(d.id) && d.cat === "S" && !/-mW$/.test(d.id));
      const w = ws.length ? Math.max(...ws.map(d => d.value)) : (get(p + "-bar") || {}).value, top = get(p + "-top"), low = get(p + "-low");
      set(tileEl($s(p + "-grid"), p + "-tOverall", "Overall", "Widest main part × top to bottom (vs B1)"), `${fmt(w)}×${fmt((top ? top.value : 0) + (low ? low.value : 0))}<span class="u">mm</span>`); }
    if (t === "assembly") { const d = get("as-b2b"); set(tileEl($s("as-grid"), "as-tB2B", "Bumper to bumper", "Front bumper B1 to rear bumper B1, with both bumpers in the set"), d ? `${fmt(d.value)}<span class="u">mm</span>` : "—"); }
  }

  /* ---------- the control (top right of the 3D view) ---------- */
  let box = null, btn = null, pnl = null;
  function buildControl() {
    const view = $s("view"); if (!view) return;
    box = document.createElement("div"); box.id = "dimCtl";
    box.innerHTML = `<button type="button" id="dimBtn" aria-expanded="false" aria-controls="dimPanel" title="Dimensions (D)"><span class="dimDot"></span>Dimensions</button>
      <div id="dimPanel" hidden>
        <label class="sw"><input type="checkbox" id="dimOn"> Show dimensions <span class="kbd">D</span></label>
        <div class="dimCats">${CATS.map(([k, n]) => `<label class="sw" data-cat="${k}"><input type="checkbox" data-cat="${k}"> ${n}</label>`).join("")}</div>
        <label class="sw"><input type="checkbox" id="dimDetail"> More details</label>
        <div class="dimSeg"><span>Labels</span><button type="button" data-names="0">Value</button><button type="button" data-names="1">Name + value</button></div>
        <label class="sw" id="dimDockRow"><input type="checkbox" id="dimDock"> Also in the dock view</label>
        <button type="button" id="dimCsv" class="mini">Copy dimensions (CSV)</button>
        <div class="dimMsg" id="dimMsg"></div>
      </div>`;
    view.appendChild(box); btn = $s("dimBtn"); pnl = $s("dimPanel");
    btn.addEventListener("click", e => { e.stopPropagation(); pnl.hidden = !pnl.hidden; btn.setAttribute("aria-expanded", String(!pnl.hidden)); });
    document.addEventListener("click", e => { if (!pnl.hidden && !box.contains(e.target)) { pnl.hidden = true; btn.setAttribute("aria-expanded", "false"); } });
    const s = () => st[tab()];
    const apply = () => { const t = tab(); save(t); refresh(t); dockRedraw(t); };
    $s("dimOn").addEventListener("change", e => { s().on = e.target.checked; apply(); });
    box.querySelectorAll("input[data-cat]").forEach(c => c.addEventListener("change", () => { s().cats[c.dataset.cat] = c.checked; apply(); }));
    $s("dimDetail").addEventListener("change", e => { s().detail = e.target.checked; apply(); });
    box.querySelectorAll("button[data-names]").forEach(b => b.addEventListener("click", () => { s().names = b.dataset.names === "1"; apply(); }));
    $s("dimDock").addEventListener("change", e => { s().dock = e.target.checked; apply(); });
    $s("dimCsv").addEventListener("click", copyCsv);
    document.addEventListener("keydown", e => {
      if ((e.key === "d" || e.key === "D") && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const a = document.activeElement; if (a && (a.tagName === "INPUT" || a.tagName === "SELECT" || a.tagName === "TEXTAREA" || a.isContentEditable)) return;
        s().on = !s().on; apply(); }
    });
    // a label: click to edit its option; hover a panel row to light up its dim
    view.addEventListener("click", e => { const el = e.target.closest && e.target.closest(".dimLbl"); if (!el) return; const d = (lists[tab()] || []).find(q => q.id === el.dataset.dim); if (d && d.key) UI.focusControl(d.key); });
    view.addEventListener("mouseover", e => { const el = e.target.closest && e.target.closest(".dimLbl"); const v = VP(); if (v) v.setDimHot(el ? el.dataset.dim : null); });
    document.querySelectorAll(".appPane").forEach(p => {
      p.addEventListener("mouseover", e => { const row = e.target.closest && e.target.closest(".row"); const v = VP(); if (!v) return;
        const ids = row ? [...row.querySelectorAll("[id]")].map(x => x.id) : [];
        const d = ids.length ? (lists[tab()] || []).find(q => q.key && ids.includes(q.key) && !q.hidden) : null; v.setDimHot(d ? d.id : null); });
      p.addEventListener("mouseleave", () => { const v = VP(); if (v) v.setDimHot(null); });
    });
  }
  function syncPanel() {
    if (!box) return; const t = tab(), s = st[t], list = lists[t] || [];
    box.hidden = !VP() || t === "geometry" || t === "gearing" || t === "weight" || t === "flatbed"; // v0.16.0: the Link geometry tab draws its own dimensioned views, over the 3D view; v0.18.0: the Flatbed its own 3D view (its Dimensions toggle)
    $s("dimOn").checked = s.on; btn.classList.toggle("on", s.on);
    box.querySelectorAll("label[data-cat]").forEach(l => { const k = l.dataset.cat; l.hidden = !list.some(d => d.cat === k); l.querySelector("input").checked = !!s.cats[k]; });
    $s("dimDetail").checked = s.detail; $s("dimDetail").closest("label").hidden = !list.some(d => d.detail);
    box.querySelectorAll("button[data-names]").forEach(b => b.classList.toggle("active", (b.dataset.names === "1") === !!s.names));
    $s("dimDock").checked = s.dock; $s("dimDockRow").hidden = !DOCK[t];
  }
  function copyCsv() {
    const t = tab(), list = (lists[t] || []).filter(d => !d.hidden), f3 = v => (Array.isArray(v) ? v.map(x => +(+x).toFixed(2)).join(" ") : "");
    const name = CATS.reduce((m, [k, n]) => Object.assign(m, { [k]: n }), {});
    const rows = [["category", "name", "value", "unit", "from", "to"]].concat(list.map(d => [name[d.cat], d.name, d.arc ? fmt(d.deg) : fmt(d.value), d.unit, f3(d.arc ? d.arc.c : d.a), f3(d.arc ? null : d.b)]));
    const csv = rows.map(r => r.map(c => /[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c).join(",")).join("\n") + "\n";
    D.lastCsv = csv;
    const done = ok => { $s("dimMsg").textContent = ok ? `Copied ${list.length} dimension${list.length === 1 ? "" : "s"}.` : "Copy failed: your browser blocked the clipboard."; };
    try { navigator.clipboard.writeText(csv).then(() => done(true), () => fallback()); } catch (_) { fallback(); }
    function fallback() { try { const ta = document.createElement("textarea"); ta.value = csv; document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove(); done(ok); } catch (_) { done(false); } }
  }
  // the dock views' own dimensions (skid Side, the bumpers' Front view, the rail elevations) follow "Also in the dock view"
  const DOCK = { skid: true, bumper: true, rearBumper: true, slider: true, assembly: true };
  function dockRedraw(t) {
    try {
      if (t === "skid") SkidApp.scheduleUpdate(true);
      else if (t === "bumper") BumperApp.shown(); else if (t === "rearBumper") RearBumperApp.shown();
      else if (t === "slider" || t === "assembly") Shell.redrawRail();
    } catch (_) {}
  }
  D.dock = t => { const s = st[t || tab()]; return !s || (s.on && s.dock); };
  D.refresh = refresh; D.refreshAll = refreshAll; D.state = st; D.lists = lists; D.copyCsv = copyCsv;
  D.init = () => { buildControl(); refreshAll(); syncPanel(); };
  D.tabShown = t => { refresh(t); syncPanel(); };
  return D;
})();
