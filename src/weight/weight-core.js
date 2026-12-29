/* ============================================================================
   src/weight/weight-core.js, v0.66.0: the Weight & tip tab's math (Gearing_Weight_Tip_Spec.md). Pure: numbers in, numbers out,
   no page. Weights in g, lengths in mm, angles in degrees. Static: tire flex, suspension movement and grip are left out.
     bias      front share F / T, left share, cross share FL + RR; the weight to add at one axle to reach a front share p
     CG height from a tilt test: h = (t / 2) / tan(tilt), t between the tires' centres
     tip       side atan(t/2 / h) · back atan(a / h) · forward atan((L - a) / h), the CG a = (F/T) L ahead of the rear axle
     loop-out  the acceleration along a slope that lifts the front: sin(back - slope) / cos(back), in g
     tires     a taller tire lifts the CG by half the change in diameter
     overdrive rear final drive / front final drive - 1; two gear sets multiply, they never add
   ========================================================================== */
const WeightCore = (() => {
  "use strict";
  const DEG = 180 / Math.PI, rad = d => d / DEG, deg = r => r * DEG;
  const pos = v => typeof v === "number" && v >= 0.001 && v <= 1e6, num = v => typeof v === "number" && isFinite(v);
  const cgFromTilt = (track, tilt) => track / 2 / Math.tan(rad(tilt));
  function tips(a, L, track, h) { return { side: deg(Math.atan(track / 2 / h)), back: deg(Math.atan(a / h)), fwd: deg(Math.atan((L - a) / h)) }; }
  const loopOut = (back, slope) => Math.sin(rad(back - slope)) / Math.cos(rad(back)); // below 0: it tips over standing still
  function bias(c, target) { // target: 0..1
    const T = c.fl + c.fr + c.rl + c.rr, F = c.fl + c.fr, R = c.rl + c.rr, need = target * T;
    const add = { end: null, g: 0, left: 0, right: 0 };
    const front = (need - F) / (1 - target), rear = (F - need) / target;
    if (front > 1e-9) Object.assign(add, { end: "front", g: front, left: front * c.fl / F, right: front * c.fr / F });
    else if (rear > 1e-9) Object.assign(add, { end: "rear", g: rear, left: rear * c.rl / R, right: rear * c.rr / R });
    return { total: T, front: F, rear: R, frontShare: F / T, leftShare: (c.fl + c.rl) / T, cross: (c.fl + c.rr) / T, add };
  }
  const overdrive = (frontFD, rearFD) => rearFD / frontFD - 1;
  const compound = (front, rear) => (1 + front) * (1 + rear) - 1; // each a fraction: that end's own ratio of speeds
  // o: { fl, fr, rl, rr, target (0..1), wb, track, cgBy: "tilt" | "typed", tilt, cgH, tire, newTire, climb }; with a bad input the parts
  // that need it are left out: null for no result at all, { bias } alone when only the weights are
  // fine; a missing new tire or climb leaves out only its own column, rows and the tallest tire
  function calc(o) {
    const bad = problems(o).map(p => p[0]); if (bad.some(k => /^(fl|fr|rl|rr|target)$/.test(k))) return null;
    const b = bias(o, o.target); if (bad.some(k => !/^(newTire|climb|tire)$/.test(k))) return { bias: b };
    const has = k => !bad.includes(k);
    const h = o.cgBy === "typed" ? o.cgH : cgFromTilt(o.track, o.tilt), a = b.frontShare * o.wb;
    const now = Object.assign({ h }, tips(a, o.wb, o.track, h));
    const h2 = has("tire") && has("newTire") ? h + (o.newTire - o.tire) / 2 : 0, swap = h2 > 0 ? Object.assign({ h: h2 }, tips(a, o.wb, o.track, h2)) : null;
    const slopes = [...new Set([0, 15, 30, 45, 55].concat(has("climb") ? [o.climb] : []))].sort((x, y) => x - y).map(s => ({ slope: s, g: loopOut(now.back, s), swap: swap ? loopOut(swap.back, s) : null }));
    const tallest = !has("tire") || !has("climb") ? null : o.tire + 2 * (a / Math.tan(rad(o.climb)) - h);
    return { bias: b, a, now, swap, slopes, tallest: tallest > 0 ? tallest : null, tallestKnown: tallest !== null };
  }
  const POS = "must be a number above 0.";
  function problems(o) {
    const L = [], need = (k, name, ok, what) => { if (!ok) L.push([k, `${name} ${what}`]); };
    need("fl", "Front left", pos(o.fl), POS); need("fr", "Front right", pos(o.fr), POS); need("rl", "Rear left", pos(o.rl), POS); need("rr", "Rear right", pos(o.rr), POS);
    need("target", "Target front share", pos(o.target) && o.target < 1, "must be between 1 and 99 %.");
    need("wb", "Wheelbase", pos(o.wb), POS); need("track", "Track", pos(o.track), POS);
    if (o.cgBy === "typed") need("cgH", "CG height", pos(o.cgH), POS);
    else need("tilt", "Tilt angle", num(o.tilt) && o.tilt >= 20 && o.tilt <= 80, "must be between 20° and 80°.");
    need("tire", "Tire Ø", pos(o.tire), POS); need("newTire", "New tire Ø", pos(o.newTire), POS);
    need("climb", "Steepest climb", num(o.climb) && o.climb >= 1 && o.climb <= 89, "must be between 1° and 89°.");
    return L;
  }
  // the overdrive card: { odBy: "ratio" | "pct", fdF, fdR (final drives) or odF, odR (percent) } → a fraction, or null
  function odCalc(o) {
    if (odProblems(o).length) return null;
    return o.odBy === "pct" ? compound(o.odF / 100, o.odR / 100) : overdrive(o.fdF, o.fdR);
  }
  function odProblems(o) {
    const L = [], pct = v => num(v) && v > -90 && v <= 1000, R = "must be a number above 0, or two tooth counts such as 43/13.", P = "must be a percentage between -90 and 1000.";
    if (o.odBy === "pct") { if (!pct(o.odF)) L.push(["odF", "Front overdrive " + P]); if (!pct(o.odR)) L.push(["odR", "Rear overdrive " + P]); }
    else { if (!pos(o.fdF)) L.push(["fdF", "Front final drive " + R]); if (!pos(o.fdR)) L.push(["fdR", "Rear final drive " + R]); }
    return L;
  }
  return { odCalc, odProblems, cgFromTilt, tips, loopOut, bias, overdrive, compound, calc, problems };
})();
if (typeof module !== "undefined") module.exports = WeightCore;
