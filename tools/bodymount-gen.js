// Body mount generator (Node CLI). Loads the app's shared CSG kernel and bodymount-core.js, writes STLs.
//   node tools/bodymount-gen.js                         → the defaults: Medium 60 post + the measured block
//   node tools/bodymount-gen.js post overall=71.85      → a re-lengthened post (any POST_DEFAULTS key=value)
//   node tools/bodymount-gen.js mount T=7 boreD=6.1     → a block with other sizes (any MOUNT_DEFAULTS key=value)
//   node tools/bodymount-gen.js presets                 → every post preset
// Options: out=<dir> (default Creations/body-mount), pose=upright|original (post: upright = bottom end on the bed, the default; original = the frame of the measured 60 mm post).
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
globalThis.self = globalThis; self.__ACC = {};
const { kernelText, KERNEL_FILES } = require('./kernel-libs.js'); // v0.28.0 (R2)
for (const f of KERNEL_FILES) vm.runInThisContext(kernelText(f), { filename: f });
vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'src/bodymount/bodymount-core.js'), 'utf8'), { filename: 'src/bodymount/bodymount-core.js' });
const BM = self.__BM, { polysToMesh, meshProps } = self.__ACC['csg.js'];

function writeSTL(file, mesh, name) {
  const { pos, idx } = mesh, n = idx.length / 3, b = Buffer.alloc(84 + 50 * n);
  b.write(`${name} — RC Body Mount (Ham Sammy's RC Workshop)`.slice(0, 80), 0, 'latin1'); b.writeUInt32LE(n, 80);
  let o = 84;
  for (let t = 0; t < n; t++) {
    const P = [0, 1, 2].map((k) => [pos[idx[3 * t + k] * 3], pos[idx[3 * t + k] * 3 + 1], pos[idx[3 * t + k] * 3 + 2]]);
    const u = P[1].map((v, i) => v - P[0][i]), w = P[2].map((v, i) => v - P[0][i]);
    let nx = u[1] * w[2] - u[2] * w[1], ny = u[2] * w[0] - u[0] * w[2], nz = u[0] * w[1] - u[1] * w[0]; const l = Math.hypot(nx, ny, nz) || 1;
    for (const v of [nx / l, ny / l, nz / l]) { b.writeFloatLE(v, o); o += 4; }
    for (const p of P) for (const v of p) { b.writeFloatLE(v, o); o += 4; }
    o += 2;
  }
  fs.writeFileSync(file, b);
}
const parse = (args) => { const o = {}; for (const a of args) { const m = a.match(/^(\w+)=(.*)$/); if (m) o[m[1]] = isNaN(+m[2]) || m[2] === '' ? (m[2] === 'null' ? null : m[2]) : +m[2]; } return o; };
function emit(dir, name, solid, extra) {
  const mesh = polysToMesh(solid.polys), pr = meshProps(mesh);
  const file = path.join(dir, name + '.stl'); writeSTL(file, mesh, name);
  const sz = pr.bbox.mx.map((v, i) => +(v - pr.bbox.mn[i]).toFixed(3));
  console.log(`${path.basename(file)}  ${sz.join(' x ')} mm  vol ${pr.volume.toFixed(1)} mm³  ${pr.tris} tris  ${mesh.watertight ? 'watertight' : 'OPEN EDGES ' + mesh.openEdges}`);
  for (const c of extra.checks || []) console.log(`   ${c.lvl.toUpperCase()}: ${c.t}`);
  return { file, mesh, pr };
}
function doPost(dir, o) {
  let P = { ...BM.POST_DEFAULTS, ...o }; delete P.overall; delete P.pose; delete P.out;
  if (o.overall != null) P = BM.withOverall(P, +o.overall);
  const r = BM.buildPost(P);
  let s = r.solid;
  // pose=original: the frame of the measured 60 mm post (axis +Y, collar underside at y = 12, cross holes along X), so it lands where the old file did
  if (o.pose === 'original') s = s.map((p) => [p[0], p[2] - r.P.postLen + 12, -p[1]]);
  console.log(`post: ${r.info.holes} holes, ${r.info.travel} mm of index travel, overall ${r.info.overall}`);
  return emit(dir, BM.postName(r.P), s, r.info);
}
function doMount(dir, o) { const M = { ...o }; delete M.out; const r = BM.buildMount(M); console.log(`mount: bore centre ${r.info.boreCentreFromBase} mm from the base`); return emit(dir, BM.mountName(r.M), r.solid, r.info); }

const [cmd = 'all', ...rest] = process.argv.slice(2), o = parse(rest), dir = path.resolve(o.out || path.join(__dirname, '..', 'Creations', 'body-mount'));
fs.mkdirSync(dir, { recursive: true });
if (cmd === 'post') doPost(dir, o);
else if (cmd === 'mount') doMount(dir, o);
else if (cmd === 'presets') for (const k of Object.keys(BM.POST_PRESETS)) doPost(dir, { ...o, overall: BM.POST_PRESETS[k].overall });
else { doPost(dir, o); doMount(dir, o); }
module.exports = { BM };
