/* Headless harness for the reference copy-on set (tests/browser/fixtures/saved-copy-2026-11-07.cfg):
   builds the slider as the app does and measures the rock face's lowest line. Used by the
   v0.3.8 diagnostics and by §18 of run-link-tests.js. */
const path = require("path"), fs = require("fs");
const { loadSkid, loadSlider, loadLink } = require("./load.js");
const SLIDER_DEF = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "slider-default-P.json"), "utf8"));
function cfg(name) { const t = fs.readFileSync(path.join(__dirname, "..", "browser", "fixtures", name), "utf8").trim(); return JSON.parse(Buffer.from(t, "base64").toString("utf8")); }
function make(env) {
  const SK = env && env.SK || loadSkid(), SL = env && env.SL || loadSlider(), LC = env && env.LC || loadLink(SK, SL), Link = LC.Link;
  const skidOf = C => { const P = Object.assign({}, SK.DEFAULTS); for (const k in C.skid) { const v = C.skid[k], d = SK.DEFAULTS[k]; P[k] = typeof d === "number" ? +v : typeof d === "boolean" ? !!v : v; } return P; };
  const sliderOf = C => { const o = C.slider, P = JSON.parse(JSON.stringify(SLIDER_DEF));
    for (const k in o) { if (k[0] === "_") continue; const v = o[k]; P[k] = (typeof SLIDER_DEF[k] === "number" || (v !== "" && v !== true && v !== false && isFinite(+v) && typeof v === "string")) ? +v : v; }
    P.mountPositions = o._mounts || []; P.intMountPositions = o._intMounts || []; P.tabMountPositions = o._tabMounts || [];
    return SL.flatNormalizeP(P); };
  function setUp(C, linkOver) {
    const skP = skidOf(C), R = SK.buildMesh(skP);
    Link.setSkidSource(() => ({ P: skP, M: R.M })); Link.setParts({ skid: true, slider: true });
    Link.setState(Object.assign({}, C.link, linkOver || {}));
    const P = Link.prepSliderP(sliderOf(C));
    return { skP, R, P, ctx: P._sk };
  }
  const buildT = (P, side) => { const tb = Link.tabBuilder(P, side || "R"); return SL.buildSliderMesh(Object.assign({}, P, tb ? { _tabBuild: tb } : {})); };
  /* the rock face's lowest line, in the truck frame, per mesh station: for every distinct
     slider-local x in the mesh, the lowest truck z of any vertex there */
  function lowestLine(P, mesh) {
    const pos = mesh.pos || mesh, plc = P._sk.plc, m = new Map();
    for (let i = 0; i < pos.length; i += 3) { const x = pos[i], key = Math.round(x * 1e4) / 1e4; const q = plc.toI(x, pos[i + 2]);
      const cur = m.get(key); if (!cur || q[1] < cur.z) m.set(key, { xl: x, xI: q[0], z: q[1] }); }
    return [...m.values()].sort((a, b) => a.xl - b.xl);
  }
  /* the line from the thickness field (no mesh), at given slider-local xs */
  function fieldLine(P, xs) {
    const plc = P._sk.plc, U = +P.sliderWidth;
    return xs.map(xl => { let t = 0, uAt = 0; for (let j = 0; j <= 48; j++) { const u = U * j / 48, v = SL.taperedRailThicknessAt(P, xl, u, U); if (v > t) { t = v; uAt = u; } }
      const q = plc.toI(xl, plc.up > 0 ? plc.vFlat - t : plc.vFlat + t); return { xl, xI: q[0], z: q[1], t, uAt }; });
  }
  /* smoothness of a polyline (x, z): slope changes between neighbouring segments (deg), radius, inflections */
  function smoothness(line, from, to) {
    const L = line.filter(p => p.xl >= (from == null ? -1e9 : from) && p.xl <= (to == null ? 1e9 : to));
    let maxKink = 0, at = null, minR = Infinity, rAt = null, signs = [], prevS = 0;
    for (let i = 1; i < L.length - 1; i++) {
      const a = L[i - 1], b = L[i], c = L[i + 1];
      const s1 = Math.atan2(b.z - a.z, Math.abs(b.xI - a.xI)), s2 = Math.atan2(c.z - b.z, Math.abs(c.xI - b.xI));
      const dA = (s2 - s1) * 180 / Math.PI; if (Math.abs(dA) > maxKink) { maxKink = Math.abs(dA); at = b.xl; }
      const ds = (Math.hypot(b.xI - a.xI, b.z - a.z) + Math.hypot(c.xI - b.xI, c.z - b.z)) / 2;
      const k = Math.abs(s2 - s1) / Math.max(1e-9, ds); if (k > 1e-9 && 1 / k < minR) { minR = 1 / k; rAt = b.xl; }
      const sg = Math.abs(dA) < 0.02 ? 0 : Math.sign(dA); if (sg && sg !== prevS) { signs.push(b.xl); prevS = sg; }
    }
    return { maxKink, at, minR, rAt, inflections: Math.max(0, signs.length - 1), signAt: signs, n: L.length };
  }
  return { SK, SL, LC, Link, cfg, setUp, buildT, lowestLine, fieldLine, smoothness, skidOf, sliderOf };
}
module.exports = { make, cfg };
