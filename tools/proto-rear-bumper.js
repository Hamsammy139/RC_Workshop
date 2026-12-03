/* tools/proto-rear-bumper.js — v0.6.0 prototype (Rear_Bumper_Designer_Spec.md §14 step 1): builds every rear quick build headless,
   prints pose, closure, overhang past 45° in the print pose, checks and timings; and the departure table of spec §7.1.1.
   Run: node tools/proto-rear-bumper.js */
"use strict";
const { loadCurrent } = require("../tests/bumper/load.js");
const R = loadCurrent(null, "rear");
const base = () => Object.assign({}, R.BP_DEFAULTS, R.BS_DEFAULTS, R.BR_DEFAULTS, { bbLenMode: "frame" });
const build = set => { const P = Object.assign(base(), set), BM = R.bsModel(P), L = R.barLength(P); const t = Date.now(); const out = R.bsBuild(P, BM, L, []); return { P, out, ms: Date.now() - t, L }; };
for (const [k, v] of Object.entries(R.BS_QUICK)) {
  if (k === "measured") continue;
  const { out, ms } = build(v.set), b = out.parts.find(p => p.id === "body"), I = out.info.body;
  console.log(`\n== ${v.label} (${ms} ms)`);
  if (!b) { console.log(out.checks); continue; }
  console.log(`pose ${I.pose} (${I.poseWhy}) flush ${I.flush} · top ${I.top.toFixed(2)} bottom ${I.bottom.toFixed(2)} · watertight ${b.watertight} open ${b.openEdges} · shells ${b.shells} · overhang ${R.bfOverhang(b.print).toFixed(1)} mm²`);
  console.log("tokens", b.tokens.join("_"), "| parts", out.parts.map(p => p.kind + (p.watertight ? "" : "(OPEN)")).join(", "));
  console.log("rear", JSON.stringify(I.rear));
  out.checks.forEach(c => console.log(`  ${c.lvl}: ${c.msg}`));
}
// departure table (spec §7.1.1): tyre Ø120.7, slot 49 above the ground
console.log("\nDeparture (reach → full-width plate / lowered plate):");
const bodyOf = set => { const { out } = build(Object.assign({ bsStyle: "body", bsA: "1,2", bpUse: ",,spare", rhPos: "off" }, set)); return out.parts.filter(p => p.id === "body").map(p => ({ pos: p.pos, part: "body" })); };
const full = bodyOf({}), low = bodyOf({ bfTop: 2, bfH: 26 });
[20, 30, 40, 50].forEach(r => console.log(r, R.brDeparture(full, r, 0, 49, 120.7).deg.toFixed(1), R.brDeparture(low, r, 0, 49, 120.7).deg.toFixed(1)));
console.log("golden", [[100, 30], [120, 45], [80, 40], [70, 62], [40, 60]].map(([a, h]) => R.departureAngle(a, h, 60.35).toFixed(6)).join(" "));
