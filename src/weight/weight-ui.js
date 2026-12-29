/* src/weight/weight-ui.js, v0.66.0: the Weight & tip tab (prefix wt-, tag W). The math is weight-core.js; the page work is
   src/shell/calckit.js. It prints nothing and never changes the set tag. The fresh page has the app's standard truck:
   wheelbase 313, track 210, tire 120. */
const W = WeightCore, { num, signed, pct } = Calc;
const parsed = S => Object.assign({}, S, { target: typeof S.target === "number" ? S.target / 100 : null, fdF: ratioOf(S.fdF), fdR: ratioOf(S.fdR) });
const ratioOf = t => GearingCore.ratio(t), deg = v => `${num(v, 1)}°`;
const app = calcTab({
  key: "weight", pre: "wt", letter: "W", label: "Weight & tip", $, stem: "weighttip",
  fields: { fl: "num", fr: "num", rl: "num", rr: "num", target: "num", wb: "num", track: "num", outW: "num", tireW: "num", cgBy: "sel", tilt: "num", cgH: "num", units: "sel", tire: "num", newTire: "num", climb: "num",
    odBy: "sel", fdF: "ratio", fdR: "ratio", odF: "num", odR: "num" },
  lens: ["tire", "newTire"], ui: ["units", "outW", "tireW"], opts: { units: ["mm", "in"], cgBy: ["tilt", "typed"], odBy: ["ratio", "pct"] },
  fresh: () => ({ fl: 1050, fr: 1030, rl: 820, rr: 810, target: 58, wb: 313, track: 210, outW: 255, tireW: 45, cgBy: "tilt", tilt: 56, cgH: 71, units: "mm", tire: 120, newTire: 132, climb: 65,
    odBy: "ratio", fdF: "36/14", fdR: "43/13", odF: 13.7, odR: 13.2 }),
  looksLike: d => !!d && typeof d === "object" && !Array.isArray(d) && "fl" in d && "rr" in d && "track" in d,
  resetMsg: "Reset the weights to the example truck.",
  solve(S) {
    const o = parsed(S), bad = W.problems(o).concat(W.odProblems(o)), r = W.calc(o), od = W.odCalc(o), warn = [];
    bad.forEach(b => { o[b[0]] = null; }); // what can't be used reads as missing from here on
    if (r) { const off = (r.bias.leftShare - 0.5) * 100;
      if (Math.abs(off) > 2 + 1e-9) warn.push(`${num(50 + Math.abs(off), 1)}% of the weight is on the ${off > 0 ? "left" : "right"}. Move something across to get within 2 points of 50%.`); }
    if (r && r.now) {
      if (o.climb === null) { }
      else if (r.now.back < o.climb) warn.push(`It tips over backward at ${deg(r.now.back)}, before your steepest climb of ${num(o.climb)}°.`);
      else if (r.swap && r.swap.back < o.climb) warn.push(`On the new tire it tips over backward at ${deg(r.swap.back)}, before your steepest climb of ${num(o.climb)}°.`);
    }
    return { o, r, od, bad, warn, note: r ? [`${num(r.bias.total)} g`, `${num(r.bias.frontShare * 100, 1)}% front`, r.now ? `CG ${num(r.now.h, 1)} mm up` : ""] : ["Fix the numbers marked below"] };
  },
  synced(S) {
    const on = (id, v) => { $(id).hidden = !v; };
    on("tiltRow", S.cgBy === "tilt"); on("steps", S.cgBy === "tilt"); on("cgHRow", S.cgBy === "typed");
    on("fdFRow", S.odBy === "ratio"); on("fdRRow", S.odBy === "ratio"); on("odFRow", S.odBy === "pct"); on("odRRow", S.odBy === "pct");
    $("useWidth").disabled = !(S.outW > 0 && S.tireW > 0 && S.outW > S.tireW);
  },
  render(S, q, C) {
    const { o, r, od } = q, b = r && r.bias, n = r && r.now, s = n && r.swap, tile = C.tile, T = Calc.table, none = '<p class="none">Fix the numbers marked in the panel to see this.</p>';
    tile("tTotal", b ? num(b.total) : null, "g"); tile("tFront", b ? `${num(b.frontShare * 100, 1)} / ${num(100 - b.frontShare * 100, 1)}` : null, "%"); tile("tCg", n ? num(n.h, 1) : null, "mm");
    tile("tSide", n ? num(n.side, 1) : null, "°"); tile("tBack", n ? num(n.back, 1) : null, "°"); tile("tOd", od === null ? null : num(od * 100, 1), "%");
    $("balCap").textContent = !b ? "" : b.add.end ? `Add ${num(b.add.g)} g at the ${b.add.end} axle to reach ${num(S.target, 1)}% front: ${num(b.add.left)} g left and ${num(b.add.right)} g right.` : `The front already carries ${num(S.target, 1)}%.`;
    $("bal").innerHTML = !b ? none : T(["", "Left", "Right", "Both"], [["Front", `${num(o.fl)} g`, `${num(o.fr)} g`, `<span class="big">${num(b.front)} g, ${num(b.frontShare * 100, 1)}%</span>`],
      ["Rear", `${num(o.rl)} g`, `${num(o.rr)} g`, `<span class="big">${num(b.rear)} g, ${num(100 - b.frontShare * 100, 1)}%</span>`], ["Side", `${num(b.leftShare * 100, 1)}%`, `${num(100 - b.leftShare * 100, 1)}%`, `${num(b.total)} g`],
      ["Cross weight", `${num(b.cross * 100, 1)}%`, "", "front left + rear right"]]);
    $("tipCap").textContent = !n || !r.tallestKnown ? "" : r.tallest ? `The tallest tire that still climbs ${num(o.climb)}° is ${C.len(r.tallest, 1)}, if nothing else moves.` : `No tire size reaches ${num(o.climb)}°: the weight is too high or too far back.`;
    const past = (v, lim) => lim !== null && v < lim ? `<span class="past">${deg(v)}</span>` : deg(v);
    $("tips").innerHTML = !n ? none : T(["", "Tire " + C.len(o.tire), "Tire " + C.len(o.newTire)], [["CG height", `${num(n.h, 1)} mm`, s ? `${num(s.h, 1)} mm` : "–"], ["Side slope", deg(n.side), s ? deg(s.side) : "–"],
      ["Climb, tips backward", past(n.back, o.climb), s ? past(s.back, o.climb) : "–"], ["Descent, tips forward", deg(n.fwd), s ? deg(s.fwd) : "–"], ["CG ahead of the rear axle", `${num(r.a, 1)} mm`, s ? `${num(r.a, 1)} mm` : "–"]]);
    const g = v => v === null ? "–" : v <= 0 ? '<span class="past">tips over</span>' : `${num(v, 2)} g`;
    $("loop").innerHTML = !n ? none : T(["Slope", "Tire " + C.len(o.tire), "Tire " + C.len(o.newTire)], r.slopes.map(x => [`${num(x.slope, Number.isInteger(x.slope) ? 0 : 1)}°${x.slope === o.climb ? '<span class="sub">your climb</span>' : ""}`, g(x.g), g(x.swap)]));
    const P = S.odBy === "pct";
    $("odCap").textContent = od === null ? "" : od < 0 ? "The front tires turn slower than the rear." : od === 0 ? "Front and rear turn at the same speed." : "The front tires turn faster than the rear, so the front pulls the truck along.";
    $("od").innerHTML = od === null ? none : T(["", "Result"], [["Front over rear", `<span class="big">${pct(od)}</span>`], P ? ["The two sets", `${signed(o.odF, 1)}% and ${signed(o.odR, 1)}%<span class="sub">multiplied, not added (added: ${signed(o.odF + o.odR, 1)}%)</span>`] : ["Rear ÷ front", `${num(o.fdR, 3)} ÷ ${num(o.fdF, 3)} = ${num(o.fdR / o.fdF, 3)}`],
      ["In one tire turn", `the front gains ${num(od * 360, 0)}°`]]);
    $("dv").innerHTML = n ? draw(o, r) : `<text x="500" y="165" text-anchor="middle" class="t2">No drawing until the numbers marked in the panel are fixed.</text>`;
  },
  wire(C) {
    $("useWidth").addEventListener("click", () => { const S = C.S, t = +(S.outW - S.tireW).toFixed(2); if (!(t > 0)) return; C.change(`Track: ${S.track === null ? "blank" : +S.track.toFixed(2)} → ${t} mm.`, s => { s.track = t; }); });
    $("useGeo").addEventListener("click", () => {
      const g = GeometryApp.getState(), S = C.S; if (!(g.wb > 0 && g.track > 0)) { C.say("The Link geometry tab has no usable wheelbase and track."); return; }
      if (g.wb === S.wb && g.track === S.track) { C.say(`Already the same: wheelbase ${g.wb}, track ${g.track} mm.`); return; }
      C.change(`From Link geometry: wheelbase ${S.wb === null ? "blank" : +S.wb.toFixed(2)} → ${+g.wb.toFixed(2)}, track ${S.track === null ? "blank" : +S.track.toFixed(2)} → ${+g.track.toFixed(2)} mm.`, s => { s.wb = g.wb; s.track = g.track; }); });
  },
  sheet(S, q) { return lines(q); }
});
// the file's lines: always in mm
function lines(q) {
  const { o, r, od } = q, L = [];
  if (r) { const b = r.bias;
    L.push(`Corner weights: front left ${o.fl} g, front right ${o.fr} g, rear left ${o.rl} g, rear right ${o.rr} g; total ${num(b.total)} g`, `Front ${num(b.frontShare * 100, 1)}%, left ${num(b.leftShare * 100, 1)}%, cross ${num(b.cross * 100, 1)}%`,
      b.add.end ? `For ${num(o.target * 100, 1)}% front: add ${num(b.add.g)} g at the ${b.add.end} (${num(b.add.left)} g left, ${num(b.add.right)} g right)` : `On the ${num(o.target * 100, 1)}% front target`);
    if (r.now) { const n = r.now, s = r.swap, row = x => `CG ${num(x.h, 1)} mm, side ${deg(x.side)}, backward ${deg(x.back)}, forward ${deg(x.fwd)}`;
      L.push(`Wheelbase ${o.wb} mm, track ${o.track} mm (tire centers), CG height ${o.cgBy === "typed" ? "typed" : `from a ${o.tilt}° tilt test`}`, `${o.tire === null ? "Tires now" : `Tire ${num(o.tire, 1)} mm`}: ${row(n)}`);
      if (s) L.push(`Tire ${num(o.newTire, 1)} mm: ${row(s)}`);
      L.push(`Loop-out: ${r.slopes.map(x => `${x.slope}° ${x.g <= 0 ? "tips over" : num(x.g, 2) + " g"}`).join(", ")}`);
      if (r.tallestKnown) L.push(r.tallest ? `Tallest tire for a ${o.climb}° climb: ${num(r.tallest, 1)} mm` : `No tire size reaches a ${o.climb}° climb`); } }
  if (od !== null) L.push(`Overdrive, front over rear: ${pct(od)}`);
  if (r && r.now) L.push("Estimates for a truck standing still: tire flex, suspension movement and grip aren't counted.");
  return L.length ? L : ["No results: some numbers are missing or not above 0."];
}
// side view (front to the right) and the view from behind, to one scale: the CG, and at each tire the angle from upright to the CG
function draw(o, r) {
  const n = r.now, D = o.tire || o.wb * 0.38, tw = Math.min(D * 0.38, o.track * 0.45), h = n.h, wide = o.wb + D + o.track + tw, tall = Math.max(D, h) * 1.12 + 6, gy = 276, k = Math.min(780 / wide, 232 / tall), f = v => v.toFixed(1);
  const span = wide * k + 110, x0 = (1000 - span) / 2 + D * k / 2, x1 = x0 + o.wb * k, xc = x1 + D * k / 2 + 110 + (o.track + tw) * k / 2, R = D * k / 2, xl = xc - o.track * k / 2, xr = xc + o.track * k / 2, Y = z => gy - z * k, xg = x0 + r.a * k, yg = Y(h);
  const tx = (x, y, s, c, a) => `<text x="${f(x)}" y="${f(y)}" text-anchor="${a || "middle"}"${c ? ` class="${c}"` : ""}>${s}</text>`;
  // from a tire's contact point: the upright, the line to the CG, and the arc between them
  const tip = (x, xt, val, warn) => { const ln = Math.hypot(xt - x, gy - yg), ra = Math.max(24, Math.min(ln * 0.6, 62)), t = Math.atan2(xt - x, gy - yg), ex = x + ra * Math.sin(t), ey = gy - ra * Math.cos(t), m = t / 2, sd = Math.sign(xt - x) || 1;
    return `<path class="ln" stroke-dasharray="4 4" d="M${f(x)} ${gy}V${f(gy - ra - 14)}"/><path class="a1" d="M${f(x)} ${gy}L${f(xt)} ${f(yg)}"/><path class="a1" d="M${f(x)} ${f(gy - ra)}A${f(ra)} ${f(ra)} 0 0 ${sd > 0 ? 1 : 0} ${f(ex)} ${f(ey)}"/>` +
      tx(x + (ra + 8) * Math.sin(m), gy - (ra + 8) * Math.cos(m), deg(val), warn ? "tw" : "ta", sd > 0 ? "start" : "end"); };
  const cg = (x, y) => `<circle class="cg" cx="${f(x)}" cy="${f(y)}" r="7"/>`;
  let s = `<path class="gd" d="M${f(x0 - R - 16)} ${gy}H${f(x1 + R + 16)}"/><path class="gd" d="M${f(xl - tw * k / 2 - 16)} ${gy}H${f(xr + tw * k / 2 + 16)}"/>`;
  [x0, x1].forEach(x => { s += `<circle class="bx" cx="${f(x)}" cy="${f(gy - R)}" r="${f(R)}"/>`; }); s += `<path class="ln" d="M${f(x0)} ${f(gy - R)}H${f(x1)}"/>`;
  [xl, xr].forEach(x => { s += `<rect class="bx" x="${f(x - tw * k / 2)}" y="${f(gy - 2 * R)}" width="${f(tw * k)}" height="${f(2 * R)}" rx="6"/>`; }); s += `<path class="ln" d="M${f(xl)} ${f(gy - R)}H${f(xr)}"/>`;
  s += tip(x0, xg, n.back, o.climb !== null && n.back < o.climb) + tip(x1, xg, n.fwd) + tip(xr, xc, n.side) + `<path class="ln" stroke-dasharray="4 4" d="M${f(xg)} ${f(yg)}V${gy}"/>` + cg(xg, yg) + cg(xc, yg);
  const ly = yg - 14;
  s += tx(xg, ly, `CG ${num(h, 0)} mm up`, "t3") + tx(x0, gy + 20, `rear ${num(r.bias.rear)} g`) + tx(x1, gy + 20, `front ${num(r.bias.front)} g`) + tx((x0 + x1) / 2, gy + 40, "Side view, front to the right", "t2") + tx(xc, gy + 40, "From behind", "t2");
  const top = Math.min(yg - 34, Y(D) - 16, 180); $("dv").setAttribute("viewBox", `0 ${f(top)} 1000 ${f(330 - top)}`);
  return s;
}
// for the Link geometry tab: the CG height as it is now (null when the numbers don't give one)
function cg() { const q = app.solved(), n = q.r && q.r.now; return n ? { h: n.h, example: app.isExample() } : null; }
const { K, boot, getState, designState, applyState, looksLike, files, bomLines, exportFile, setMode, update, readP, testBuild } = app;
