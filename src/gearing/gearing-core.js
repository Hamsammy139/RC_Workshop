/* ============================================================================
   src/gearing/gearing-core.js, v0.66.0: the Gearing tab's math (Gearing_Weight_Tip_Spec.md). Pure: numbers in, numbers out,
   no page. Lengths in mm, speeds in km/h; ratios are "N : 1" numbers.
     final drive   FD = spur / pinion × transmission × axle × portal
     wheel rpm     KV × V / FD        rollout   π D / FD, the travel per motor turn        speed   rpm × π D × 60 / 10^6 (no load)
     a new tire    speed goes with D new / D, the push at the tire's edge with D / D new; the pinion that puts the speed back is
                   pinion × D / D new, and the whole-tooth pinions around it are compared with the setup as it is now
   ========================================================================== */
const GearingCore = (() => {
  "use strict";
  const MPH = 0.621371192;
  const pos = v => typeof v === "number" && v >= 0.001 && v <= 1e6, whole = v => pos(v) && Number.isInteger(v) && v <= 2000; // limits no truck reaches: every result stays a finite number
  // "2.92", "43/13" or "43:13" → a number; null when it can't be read (or isn't above 0)
  function ratio(t) {
    if (typeof t === "number") return pos(t) ? t : null;
    const m = String(t == null ? "" : t).trim().match(/^(\d+(?:[.,]\d+)?|[.,]\d+)(?:\s*[/:]\s*(\d+(?:[.,]\d+)?|[.,]\d+))?$/); if (!m) return null;
    const n = s => parseFloat(s.replace(",", ".")), v = m[2] === undefined ? n(m[1]) : n(m[1]) / n(m[2]);
    return pos(v) ? v : null;
  }
  const finalDrive = o => o.spur / o.pinion * o.trans * o.axle * o.portal;
  function run(o, D) { // one setup on one tire
    const fd = finalDrive(o), motorRpm = o.kv * o.volts, wheelRpm = motorRpm / fd, kmh = wheelRpm * Math.PI * D * 60 / 1e6;
    return { fd, motorRpm, wheelRpm, kmh, mph: kmh * MPH, rollout: Math.PI * D / fd };
  }
  // o: { kv, volts, pinion, spur, trans, axle, portal, tire, newTire, module }. With a bad input the parts that need it are left out:
  // null for no result at all, { now } alone without a new tire, no gear centres (null) without a module
  function calc(o) {
    const bad = problems(o).map(p => p[0]); if (bad.some(k => k !== "newTire" && k !== "module")) return null;
    const hasMod = !bad.includes("module");
    const now = run(o, o.tire); if (bad.includes("newTire")) return { now };
    const swap = run(o, o.newTire), ideal = o.pinion * o.tire / o.newTire;
    const near = Math.abs(ideal - Math.round(ideal)) < 1e-9 ? Math.round(ideal) : null; // a whole-tooth ideal is its own best pinion
    const lo = near !== null ? near : Math.floor(ideal), hi = near !== null ? near : lo + 1;
    const options = [];
    for (let z = lo - 1; z <= hi + 1; z++) {
      if (z < 1) continue;
      const r = run(Object.assign({}, o, { pinion: z }), o.newTire);
      options.push(Object.assign(r, { pinion: z, speed: r.kmh / now.kmh - 1, force: now.rollout / r.rollout - 1, centre: hasMod ? o.module * (z - o.pinion) / 2 : null, beside: z === lo || z === hi }));
    }
    const best = options.reduce((a, b) => Math.abs(Math.log(b.kmh / now.kmh)) < Math.abs(Math.log(a.kmh / now.kmh)) - 1e-12 ? b : a);
    return { now, swap, speed: o.newTire / o.tire - 1, force: o.tire / o.newTire - 1, ideal, options, best: best.pinion };
  }
  // what is wrong with the inputs: [[key, words]], in the panel's order (r: the parsed setup)
  function problems(o) {
    const L = [], need = (k, name, ok, what) => { if (!ok) L.push([k, `${name} ${what}`]); };
    const above = "must be a number above 0.", teeth = "must be a whole number of teeth, 1 to 2000.", rat = "must be a number above 0, or two tooth counts such as 43/13.";
    need("kv", "Motor KV", pos(o.kv), above); need("volts", "Battery voltage", pos(o.volts), above);
    need("pinion", "Pinion", whole(o.pinion), teeth); need("spur", "Spur", whole(o.spur), teeth);
    need("trans", "Transmission ratio", pos(o.trans), rat); need("axle", "Axle ratio", pos(o.axle), rat); need("portal", "Portal ratio", pos(o.portal), rat);
    need("tire", "Tire Ø", pos(o.tire), above); need("newTire", "New tire Ø", pos(o.newTire), above); need("module", "Module", pos(o.module), above);
    return L;
  }
  return { MPH, ratio, finalDrive, run, calc, problems };
})();
if (typeof module !== "undefined") module.exports = GearingCore;
