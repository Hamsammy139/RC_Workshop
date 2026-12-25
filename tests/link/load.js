/* Loads both geometry cores and the link modules headless (Node vm), straight
   from src/ -- or from any other file that contains them (e.g. the dist HTML). */
const vm = require("vm"), fs = require("fs"), path = require("path");
const SRC = path.join(__dirname, "..", "..", "src");
const SKID_NAMES = "windingAt,orient,polyArea,circlePts,dedupePts,polyZRange,meshModel,pocketFlareInfo,pocketFlare,segDist,buildModel,buildMesh,meshStats,manifoldCheck,measure,DEFAULTS,BODY_PRESETS,PATTERNS,APP_VERSION,endParams,relevanceOf,parseRailHoles";
const SLIDER_NAMES = "flatNormalizeP,undersideNormalizeP,flatSidedOn,rampsOn,lipLine,buildSliderMesh,mapToWorld,mirrorY,concatTris,meshVolume,manifoldReport,bodyTopAtX,bodyFlipped,bodyTopPlane,taperedRailThicknessAt,inboardTopAt,crossSectionPolygons,mountTabSpan,tabMountEntriesFor,integratedBoltSpecs,SCREW_PRESETS,clamp,railPatternNormalizeP,evenMountPositions,mountTabEdgeProfile";
function run(code, names) { // a name an older core doesn't have (e.g. the frozen pristine core) comes back undefined
  const exp = names.split(",").map(n => `${n}:(typeof ${n}!=="undefined"?${n}:undefined)`).join(",");
  const ctx = { console }; vm.createContext(ctx); vm.runInContext(code + `\n;this.__x={${exp}};`, ctx); return ctx.__x; }
function skidCoreText(file) {
  const t = fs.readFileSync(file || path.join(SRC, "skid", "skid-core.js"), "utf8");
  return t.slice(t.indexOf("/*CORE-BEGIN*/"), t.indexOf("/*CORE-END*/"));
}
function sliderCoreText(file) {
  const t = fs.readFileSync(file || path.join(SRC, "slider", "slider-core.js"), "utf8");
  const a = t.indexOf("const TAU=Math.PI*2;"), b = t.indexOf("/* ============================================================\n   STL EXPORT (binary)", a);
  return t.slice(a, b < 0 ? t.length : b);
}
const loadSkid = file => run(skidCoreText(file), SKID_NAMES);
const loadSlider = file => run(sliderCoreText(file), SLIDER_NAMES);
function loadLink(SK, SL, dir) { // dir: another folder holding interface.js / match-tab.js / link.js (e.g. the v0.1.0 oracle)
  const ctx = { SK, SL, console }; vm.createContext(ctx);
  // v0.3.8: smooth-copy.js joins the link files when the folder has it (older oracles don't)
  const code = ["link/interface.js", "link/match-tab.js", "link/smooth-copy.js", "link/link.js"].map(f => dir ? path.join(dir, path.basename(f)) : path.join(SRC, f)).filter(f => fs.existsSync(f)).map(f => fs.readFileSync(f, "utf8")).join("\n");
  vm.runInContext(code + "\n;this.Link=makeLink(SK,SL);this.LINK_DEFAULTS=LINK_DEFAULTS;this.LINK_UNHASHED_DEFAULTS=(typeof LINK_UNHASHED_DEFAULTS!=='undefined'?LINK_UNHASHED_DEFAULTS:[]);", ctx);
  return ctx;
}
const names = () => require(path.join(SRC, "shell", "names.js"));
const zip = () => require(path.join(SRC, "shell", "zip.js"));
module.exports = { loadSkid, loadSlider, loadLink, names, zip, SRC, skidCoreText, sliderCoreText };
