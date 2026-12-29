/* src/gearing/gearing-ui.js, v0.66.0: the Gearing tab (prefix gx-, tag R). The math is gearing-core.js; the page work is
   src/shell/calckit.js. It prints nothing and never changes the set tag. The fresh page is a crawler with a final drive of about 45,
   as the kit charts have (Manuals_Findings_and_Improvements_Spec.md section 7). */
const G = GearingCore, { num, signed, pct } = Calc, RATIOS = ["trans", "axle", "portal"], BATT = [7.4, 11.1, 14.8];
const parsed = S => { const o = Object.assign({}, S); RATIOS.forEach(k => { o[k] = G.ratio(S[k]); }); return o; };
const teeth = z => `${z}T`, GEAR_MIN = [6, 8], GEAR_MAX = [200, 300]; // what the Gear tab can draw: pinion, spur
const app = calcTab({
  key: "gearing", pre: "gx", letter: "R", label: "Gearing", $, stem: "gearing",
  fields: { kv: "num", volts: "num", pinion: "num", spur: "num", trans: "ratio", axle: "ratio", portal: "ratio", tire: "num", newTire: "num", module: "num", units: "sel" },
  lens: ["tire", "newTire"], ui: ["units"], opts: { units: ["mm", "in"] },
  fresh: () => ({ kv: 1800, volts: 11.1, pinion: 14, spur: 56, trans: "3.85", axle: "2.92", portal: "1", tire: 120, newTire: 132, module: 0.8, units: "mm" }),
  looksLike: d => !!d && typeof d === "object" && !Array.isArray(d) && "kv" in d && "spur" in d && "pinion" in d,
  resetMsg: "Reset the gearing to the example truck.",
  solve(S) {
    const o = parsed(S), r = G.calc(o), basic = !app.K.isAdv(), bad = G.problems(o).filter(b => !(basic && b[0] === "module")); // Basic has no Module box
    return { o, r, bad, warn: [], note: r ? [`${o.pinion}/${o.spur} teeth`, `${num(r.now.fd, 1)} to 1`, `${num(r.now.kmh, 1)} km/h no load`] : ["Fix the numbers marked below"] };
  },
  synced(S) { const i = BATT.findIndex(v => Math.abs(v - S.volts) < 1e-9); $("batt").value = i < 0 ? "" : String(BATT[i]); },
  render(S, q, C) {
    const { o, r } = q, n = r && r.now, sw = r && r.swap, tile = C.tile;
    tile("tFd", n ? num(n.fd, 2) : null, ": 1"); tile("tRpm", n ? num(n.wheelRpm, 0) : null, "rpm"); tile("tKmh", n ? num(n.kmh, 1) : null, `km/h, ${n ? num(n.mph, 1) : ""} mph`); tile("tRoll", n ? num(n.rollout, 2) : null, "mm");
    tile("tIdeal", sw ? num(r.ideal, 1) : null, "T"); tile("tNew", sw ? pct(r.speed) : null);
    const none = '<p class="none">Fix the numbers marked in the panel to see this.</p>', T = Calc.table;
    $("now").innerHTML = !n ? none : T(["", "Tire " + C.len(o.tire)], [["Final drive", `<span class="big">${num(n.fd, 2)} : 1</span><span class="sub">${o.spur}/${o.pinion} × ${num(o.trans, 2)} × ${num(o.axle, 2)}${o.portal === 1 ? "" : " × " + num(o.portal, 2)}</span>`],
      ["Motor, no load", `${num(n.motorRpm, 0)} rpm`], ["Wheel, no load", `${num(n.wheelRpm, 0)} rpm`], ["Top speed, no load", `${num(n.kmh, 2)} km/h<span class="sub">${num(n.mph, 2)} mph</span>`], ["Rollout per motor turn", `${num(n.rollout, 2)} mm`]]);
    $("swap").innerHTML = !sw ? none : T(["", "Tire " + C.len(o.newTire)], [["Top speed, no load", `<span class="big">${pct(r.speed)}</span><span class="sub">${num(sw.kmh, 2)} km/h, ${num(sw.mph, 2)} mph</span>`],
      ["Push at the tire", `<span class="big">${pct(r.force)}</span><span class="sub">Same motor torque, longer lever</span>`], ["Rollout per motor turn", `${num(sw.rollout, 2)} mm`]]);
    if (!sw) { $("pinCap").textContent = ""; $("pins").innerHTML = none; }
    else {
      const best = r.options.find(x => x.pinion === r.best), up = r.best < o.pinion;
      $("pinCap").textContent = Math.abs(r.ideal - o.pinion) < 1e-9 ? `The tire is the same size, so the ${teeth(o.pinion)} pinion already fits.` :
        `${num(r.ideal, 1)} teeth would keep today's speed. ` + (r.best === o.pinion ? `Your ${teeth(o.pinion)} is still the closest whole pinion.` :
          `The closest is ${teeth(r.best)}. Going from ${teeth(o.pinion)} to ${teeth(r.best)} ${up ? "raises" : "lowers"} the final drive by ${o.pinion}/${r.best} and ${up ? "lowers" : "raises"} the speed by ${r.best}/${o.pinion}.`);
      const rows = r.options.slice(); if (!rows.some(x => x.pinion === o.pinion)) rows.push(Object.assign(G.run(o, o.newTire), { pinion: o.pinion, speed: r.speed, force: r.force, centre: 0 }));
      rows.sort((a, b) => a.pinion - b.pinion);
      $("pins").innerHTML = T(["Pinion", "Top speed, no load", "Speed vs now", "Push vs now", "Rollout", "Final drive", "Gear centres"], rows.map(x => [
        `${teeth(x.pinion)}<span class="sub">${[x === best || x.pinion === best.pinion ? "closest" : "", x.pinion === o.pinion ? "yours now" : ""].filter(Boolean).join(", ")}</span>`,
        `${num(x.kmh, 2)} km/h<span class="sub">${num(x.mph, 2)} mph</span>`, pct(x.speed), pct(x.force), `${num(x.rollout, 2)} mm`, `${num(x.fd, 2)} : 1`,
        x.centre === null ? "–" : x.centre ? `${num(Math.abs(x.centre), 2)} mm ${x.centre < 0 ? "closer" : "farther"}` : "no change"]), { on: rows.findIndex(x => x.pinion === r.best) });
    }
    $("dv").innerHTML = n ? draw(o, r, C) : '<text x="500" y="125" text-anchor="middle" class="t2">No drawing until the numbers marked in the panel are fixed.</text>';
    const okPair = [o.pinion, o.spur].every((z, i) => Number.isInteger(z) && z >= GEAR_MIN[i] && z <= GEAR_MAX[i]);
    $("openPair").disabled = !okPair;
  },
  wire(C) {
    $("batt").addEventListener("change", () => { const v = parseFloat($("batt").value); if (!(v > 0)) { $("volts").focus(); return; } $("volts").value = v; $("volts").dispatchEvent(new Event("input", { bubbles: true })); });
    $("openPair").addEventListener("click", () => { const S = C.S; Shell.openTab("gear"); GearApp.receive({ z1: S.pinion, z2: S.spur }); });
  },
  sheet(S, q) { return lines(q); }
});
// the file's lines: always in mm, US spelling as in every file
function lines(q) {
  const { o, r } = q; if (!r) return ["No results: some numbers are missing or not above 0."];
  const n = r.now, L = [`Motor ${o.kv} KV on ${o.volts} V, pinion ${o.pinion}T, spur ${o.spur}T, transmission ${num(o.trans, 3)}, axle ${num(o.axle, 3)}, portal ${num(o.portal, 3)}`,
    `Tire ${num(o.tire, 1)} mm: final drive ${num(n.fd, 2)} : 1, wheel ${num(n.wheelRpm, 0)} rpm, ${num(n.kmh, 2)} km/h (${num(n.mph, 2)} mph) with no load, rollout ${num(n.rollout, 2)} mm per motor turn`];
  if (r.swap) L.push(`New tire ${num(o.newTire, 1)} mm, same pinion: speed ${pct(r.speed)}, push at the tire ${pct(r.force)}`, `Ideal pinion ${num(r.ideal, 1)}T`, "",
    ...r.options.map(x => `  ${x.pinion}T: ${num(x.kmh, 2)} km/h (${pct(x.speed)}), rollout ${num(x.rollout, 2)} mm, final drive ${num(x.fd, 2)} : 1${x.centre === null ? "" : `, gear centers ${signed(x.centre, 2)} mm at module ${o.module}`}${x.pinion === r.best ? "  <- closest" : ""}`));
  return L;
}
// motor, pinion and spur, the ratios, the tire: with the speed after each stage. The new tire stands on the same ground, dashed
function draw(o, r, C) {
  const cy = 112, sum = o.pinion + o.spur, k = 118 / sum, r1 = Math.max(4, o.pinion * k), r2 = Math.max(4, o.spur * k), x1 = 160 + r1, x2 = x1 + r1 + r2;
  const n = r.now, spurRpm = n.motorRpm * o.pinion / o.spur, trRpm = spurRpm / o.trans, axRpm = trRpm / o.axle;
  const tx = (x, y, s, c, a) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${a || "middle"}"${c ? ` class="${c}"` : ""}>${s}</text>`;
  const rpm = v => `${num(v, 0)} rpm`, line = (a, b) => `<path class="ln" d="M${a.toFixed(1)} ${cy}H${b.toFixed(1)}"/>`;
  const gear = (x, rad, z) => { const nT = Math.min(z, 60), a = []; for (let i = 0; i < nT * 2; i++) { const t0 = i / nT * Math.PI, q = i % 2 ? rad - 3 : rad + 2; [t0, t0 + Math.PI / nT * 0.8].forEach(t => a.push(`${(x + q * Math.cos(t)).toFixed(1)} ${(cy + q * Math.sin(t)).toFixed(1)}`)); } return `<path class="bx" d="M${a.join("L")}Z"/><circle class="ln" cx="${x.toFixed(1)}" cy="${cy}" r="3"/>`; };
  const box = (x, w, name, val) => `<rect class="bx" x="${x}" y="${cy - 30}" width="${w}" height="60" rx="5"/>` + tx(x + w / 2, cy - 5, name) + tx(x + w / 2, cy + 16, num(val, 2), "t3");
  const xT = Math.max(x2 + r2 + 34, 372), big = Math.max(o.tire, r.swap ? o.newTire : 0), kt = 176 / big, gy = 206, R = o.tire * kt / 2, xw = 900;
  let s = line(100, x1) + line(x2, xw) + `<rect class="bx" x="24" y="${cy - 26}" width="86" height="52" rx="8"/>` + tx(67, cy + 5, "Motor") + gear(x1, r1, o.pinion) + gear(x2, r2, o.spur);
  s += tx(x1, cy - r1 - 12, teeth(o.pinion), "t3") + tx(x2, r2 > 34 ? cy + 30 : cy - r2 - 12, teeth(o.spur), "t3") + tx(67, 232, rpm(n.motorRpm), "t2") + tx(x2, 232, rpm(spurRpm), "t2");
  s += box(xT, 112, "Transmission", o.trans) + tx(xT + 56, 232, rpm(trRpm), "t2") + box(xT + 138, 84, "Axle", o.axle) + tx(xT + 180, 232, rpm(axRpm), "t2");
  if (o.portal !== 1) s += box(xT + 248, 84, "Portal", o.portal) + tx(xT + 290, 232, rpm(n.wheelRpm), "t2");
  s += `<path class="gd" d="M790 ${gy}H990"/><circle class="bx" cx="${xw}" cy="${(gy - R).toFixed(1)}" r="${R.toFixed(1)}"/><circle class="a1" cx="${xw}" cy="${(gy - R).toFixed(1)}" r="${R.toFixed(1)}"/>`;
  if (r.swap && o.newTire !== o.tire) { const R2 = o.newTire * kt / 2; s += `<circle class="a2" cx="${xw}" cy="${(gy - R2).toFixed(1)}" r="${R2.toFixed(1)}"/>` + tx(xw, 22, "new " + C.len(o.newTire), "tw"); }
  return s + tx(xw, gy - R + 5, C.len(o.tire), "ta") + tx(xw, 232, `${num(n.kmh, 1)} km/h`, "t3");
}
const { K, boot, getState, designState, applyState, looksLike, files, bomLines, exportFile, setMode, update, readP, testBuild } = app;
