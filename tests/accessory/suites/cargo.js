"use strict";
// v0.23.0 (Cargo_and_Course_Accessories_Spec.md §12): the nine cargo and course items — gear case, milk crate, bucket, water jug,
// lumber, ladder, hay bale, firewood, traffic cone.
//  1. older recipes untouched: every preset of the 12 v0.22.0 items (and the gate-dome fixtures) gives the same recipe JSON,
//     accessory tag, STL, 3MF and file name as the v0.22.0 page (backups/rock_slider_skid_designer_v0.22.0_pre-cargo.html)
//  2. every preset of the eight scaled items at 1/8, 1/10, 1/12, 1/18, 1/24 and 1/14.5 builds closed and measures its size × the scale
//  3. the cone ignores the scale; the lumber (and ladder) size follows the options, an option change keeps the stretch, Reset
//  4. typed sizes 0.2×–5× build closed (lumber with Keep proportions off); factors exactly 1 at a preset or options' size
//  5. random option sets build closed; every listed check fires, with its fix
//  6. the details floor at 1/24; the crate's bars at the min wall with Thicken; Thicken scope: Everything
//  7. hollow walls on the mesh (gear case, crate, bucket, cone) and the gear case lid's plug fit
//  8. stacks of 2 and 3 cases or crates: closed, each base inside the recess (or the top) below
//  9. firewood: the seed decides the mesh, the tag and the name
// 10. names round-trip; no deny-listed words
// 11. no supports: lumber, ladder and firewood have no unsupported face pointing down (a 3 mm bridge allowed)
const fs = require("fs"), path = require("path"), vm = require("vm"), { execSync } = require("child_process");
const { build, recipeOf, meshFp, presets, STANDARD, stripRetired } = require("./common.js");
const { scanText } = require("../../../tools/publish-check.js");
const N = require("../../../src/shell/names.js");
const ROOT = path.join(__dirname, "..", "..", "..");
const NEW = ["tote", "crate", "bucket", "waterjug", "lumber", "ladder", "haybale", "firewood", "cone"], SCALED = NEW.filter(k => k !== "cone");
const OLD12 = ["cooler", "ammocan", "drum", "propane", "traction", "sparetire"];
const IN = 25.4;

function loadPage() { // the v0.22.0 page's accessory modules, as that page inlined them
  let html = null; const bk = path.join(ROOT, "backups", "rock_slider_skid_designer_v0.22.0_pre-cargo.html");
  if (fs.existsSync(bk)) html = fs.readFileSync(bk, "utf8");
  else try { html = execSync("git show v0.22.0:rock_slider_skid_designer.html", { cwd: ROOT, maxBuffer: 64 << 20 }).toString(); } catch (_) { return null; }
  const names = ["earcut.js", "csg.js", "kernel.js", "fields.js", "shapes.js", "modules/pallet.js", "modules/extinguisher.js", "modules/gascan.js", "modules/block.js", "modules/tools.js", "modules/gate.js",
    "modules/gearkit.js", ...OLD12.map(k => `modules/${k}.js`), "modules/index.js", "recipe.js", "assemble.js", "export.js"];
  const ctx = { console, TextEncoder, TextDecoder, btoa: s => Buffer.from(s, "latin1").toString("base64"), atob: s => Buffer.from(s, "base64").toString("latin1") };
  ctx.self = ctx; ctx.__ACC = {}; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "src", "shell", "zip.js"), "utf8"), ctx, { filename: "zip.js" });
  for (const n of names) { const mark = `// ---- ${n} ----\nself.__ACC['${n}']`, i = html.indexOf(mark); if (i < 0) return null;
    const e = html.indexOf("\n})();", i); vm.runInContext(html.slice(i, e + 6), ctx, { filename: "v0.22.0/" + n }); }
  return ctx.__ACC;
}
function unzipStored(u8) { const out = {}, dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let o = 0;
  while (o + 30 <= u8.length && dv.getUint32(o, true) === 0x04034b50) { const n = dv.getUint16(o + 26, true), x = dv.getUint16(o + 28, true), sz = dv.getUint32(o + 18, true);
    out[Buffer.from(u8.slice(o + 30, o + 30 + n)).toString()] = Buffer.from(u8.slice(o + 30 + n + x, o + 30 + n + x + sz)).toString("latin1"); o += 30 + n + x + sz; } return out; }
const box = (meshes) => { const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const m of meshes) for (let i = 0; i < m.pos.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], m.pos[i + k]); mx[k] = Math.max(mx[k], m.pos[i + k]); } return { mn, mx, size: [0, 1, 2].map(k => mx[k] - mn[k]) }; };
// every crossing of a mesh by the line along axis ("x", "y" or "z") through (a, b) in the other two axes, sorted
function hits(m, axis, a, b) {
  const P = m.pos, I = m.idx, out = [], [u, v, w] = axis === "x" ? [1, 2, 0] : axis === "y" ? [0, 2, 1] : [0, 1, 2];
  for (let t = 0; t < I.length; t += 3) { const A = I[t] * 3, B = I[t + 1] * 3, C = I[t + 2] * 3;
    const au = P[A + u], av = P[A + v], bu = P[B + u], bv = P[B + v], cu = P[C + u], cv = P[C + v];
    if ((a < au && a < bu && a < cu) || (a > au && a > bu && a > cu) || (b < av && b < bv && b < cv) || (b > av && b > bv && b > cv)) continue;
    const d = (bv - cv) * (au - cu) + (cu - bu) * (av - cv); if (Math.abs(d) < 1e-14) continue;
    const l1 = ((bv - cv) * (a - cu) + (cu - bu) * (b - cv)) / d, l2 = ((cv - av) * (a - cu) + (au - cu) * (b - cv)) / d, l3 = 1 - l1 - l2;
    if (l1 < -1e-12 || l2 < -1e-12 || l3 < -1e-12) continue; out.push(l1 * P[A + w] + l2 * P[B + w] + l3 * P[C + w]); }
  return out.sort((p, q) => p - q).filter((x, i, s) => !i || x - s[i - 1] > 1e-6);
}
const inside = (m, p, bb) => { if (bb && (p[0] < bb.mn[0] || p[0] > bb.mx[0] || p[1] < bb.mn[1] || p[1] > bb.mx[1] || p[2] < bb.mn[2] || p[2] > bb.mx[2])) return false;
  return hits(m, "z", p[0], p[1]).filter(z => z > p[2]).length % 2 === 1; };
const rnd = (seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)(20261209);
const pick = (a) => a[Math.floor(rnd() * a.length)];

// every face pointing down more than 45° that isn't on the bed, on a part below, or within 1.5 mm of one
const REACH = [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]];
const unsupported = (m, ids, reach = REACH) => {
  const meshes = m.parts.map(q => q.mesh), boxes = meshes.map(q => box([q])), bad = [];
  m.parts.forEach((q, qi) => { if (ids && !ids.includes(q.id)) return; const P = q.mesh.pos, I = q.mesh.idx;
    for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); if (l < 1e-12 || nz / l > -0.72) continue;
      for (const [wa, wb, wc] of [[1 / 3, 1 / 3, 1 / 3], [0.6, 0.2, 0.2], [0.2, 0.6, 0.2], [0.2, 0.2, 0.6]]) {
        const p = [wa * P[a] + wb * P[b] + wc * P[c], wa * P[a + 1] + wb * P[b + 1] + wc * P[c + 1], wa * P[a + 2] + wb * P[b + 2] + wc * P[c + 2]];
        if (p[2] < 0.02) continue; // on the bed
        const ok = reach.some(([dx, dy]) => { const s = [p[0] + dx, p[1] + dy, p[2] - 0.01]; if (s[2] < 0.02) return true; return meshes.some((mm, mi) => inside(mm, s, boxes[mi])); });
        if (!ok) { bad.push(`${q.id}@${p.map(v => v.toFixed(2)).join(",")}`); break; } } } });
  return bad; };

module.exports = T => {
  const A = T.A, R = A["recipe.js"], AS = A["assemble.js"], M = A["modules/index.js"].MODULES;
  // a build: the preset, then the mount, then the size the options give (a stack sized by its options follows them, as the tab does)
  const bd = (mod, preset, mount, print, size, lock) => { const r = recipeOf(A, mod, preset, print, size, lock); if (mount) Object.assign(r[mod].mount, mount);
    if (!size && M[mod].naturalFromOptions) r[mod].size = R.naturalSize(mod, preset, r[mod].mount); return build(A, r); };
  const wt = (m) => m.metrics.watertight && !m.checks.some(c => /open edges/.test(c.msg));
  T.ok(NEW.every(k => M[k] && M[k].optional), "nine new items, each an optional item");
  T.ok(JSON.stringify(A["modules/index.js"].GROUPS.map(g => [g.label, g.keys])) === JSON.stringify([["Bed gear", ["cooler", "ammocan", "toolbox", "tote", "crate", "bucket", "waterjug", "drum", "propane", "gascan", "extinguisher", "tools", "roofrack", "netting"]],
    ["Loads", ["lumber", "ladder", "haybale", "firewood", "sparetire", "traction", "pallet", "block"]], ["Course", ["gate", "cone"]]]), "the sub-tab rows (C1)");

  // 1. older recipes against the v0.22.0 page
  const O = loadPage();
  if (!O) T.ok(false, "1: the v0.22.0 page (backups/…_v0.22.0_pre-cargo.html or git tag v0.22.0) is missing");
  else {
    const old = presets(A).filter(([mod]) => O["modules/index.js"].MODULES[mod]); let n = 0, same = 0; const recipes = [];
    for (const [mod, p] of old) for (const pr of T.quick ? [null] : [null, STANDARD]) recipes.push([`${mod}/${p}${pr ? " 1/12" : ""}`, (X) => recipeOf(X, mod, p, pr)]);
    recipes.push(["block shown, pallet at 2×", (X) => { const r = recipeOf(X, "block", "s8"); r.pallet.size = { x: 2400, y: 2000, z: 300 }; return r; }]);
    recipes.push(["gate shown (fixture)", (X) => recipeOf(X, "gate", "swirl", { scale: 12 })]);
    recipes.push(["cooler hollow at 1/12", (X) => { const r = recipeOf(X, "cooler", "qt45", { scale: 12 }); r.cooler.mount.hollow = true; return r; }]);
    for (const [label, mk] of recipes) {
      const ra = R.normalizeRecipe(mk(A)), rb = O["recipe.js"].normalizeRecipe(mk(O)); n++;
      const a = AS.buildModel(ra), b = O["assemble.js"].buildModel(rb);
      const ja = JSON.stringify(ra), jb = JSON.stringify(stripRetired(rb)), ta = N.setTag(A["recipe.js"].tagForm(ra)), tb = N.setTag(rb); // v0.24.0: less the retired keys; the tag hashes them back
      const sa = Buffer.from(A["export.js"].stlBinary(a.print, "x").slice(80)), sb = Buffer.from(O["export.js"].stlBinary(b.print, "x").slice(80));
      const pm = (X, m) => X["assemble.js"].paintMeshes(m).map(q => ({ name: q.label, mesh: q.mesh, color: q.color }));
      const norm = z => JSON.stringify(Object.fromEntries(Object.entries(z).map(([k, v]) => [k, v.replace(/<metadata name="Application">[^<]*<\/metadata>/, "")])));
      const ma = norm(unzipStored(A["export.js"].make3MF(pm(A, a), a.recipe, "t"))), mb = norm(unzipStored(O["export.js"].make3MF(pm(O, b), stripRetired(b.recipe), "t")));
      const fa = AS.fileName(a), fb = O["assemble.js"].fileName(b);
      if (ja === jb && ta === tb && !Buffer.compare(sa, sb) && ma === mb && fa === fb) same++;
      else T.ok(false, `1: ${label}: ${ja !== jb ? "recipe" : ta !== tb ? "tag" : Buffer.compare(sa, sb) ? "STL" : ma !== mb ? "3MF" : "file name"} differs from v0.22.0`);
    }
    T.ok(same === n, `1: ${same}/${n} older recipes keep their JSON, A-tag, STL, 3MF and file name (v0.22.0)`);
    const r = R.normalizeRecipe(O["recipe.js"].defaultRecipe("pallet"));
    T.ok(NEW.every(k => !(k in r)) && !JSON.stringify(r).includes("thickenScope"), "1: an older recipe normalises with no cargo block and no Thicken scope");
  }

  // 2. presets at six scales: closed and the size × the scale (± 0.02 mm), measured on the item's own parts
  const own = { tote: [["body", "lid"]], crate: [["crate"]], bucket: [["body"], ["body"], ["body", "lid"]], waterjug: [["jug"], ["jug"], ["jug", "lid"]], lumber: [["board"]],
    ladder: [["rail", "foot", "cap"], ["rail"], ["rail", "cap"]], haybale: [["bale"]], firewood: [["log"]] };
  const roundAt = (m, ids, z0, z1) => { let r = 0; for (const q of m.parts.filter(p => ids.includes(p.id))) for (let k = 0; k < q.mesh.pos.length; k += 3) if (q.mesh.pos[k + 2] >= z0 - 1e-9 && q.mesh.pos[k + 2] <= z1 + 1e-9) r = Math.max(r, Math.hypot(q.mesh.pos[k], q.mesh.pos[k + 1])); return 2 * r; };
  { let n = 0, good = 0;
    for (const mod of SCALED) for (const p of Object.keys(M[mod].presets)) for (const sc of [8, 10, 12, 18, 24, 14.5]) {
      const pr = sc === 14.5 ? { scale: "custom", scaleCustom: 14.5 } : { scale: sc }, m = bd(mod, p, null, pr); n++;
      const ids = mod === "waterjug" && M[mod].presets[p].data.kind === "bottle" ? [["jug"], ["jug"], ["jug", "cap"]] : own[mod], got = [0, 1, 2].map(k => box(m.parts.filter(q => (ids[k] || ids[0]).includes(q.id)).map(q => q.mesh)).size[k]);
      const d = M[mod].presets[p].data, want = R.naturalSize(mod, p, m.recipe[mod].mount);
      if (mod === "bucket") got[0] = got[1] = roundAt(m, ["body"], 13.9 * IN / sc, 14.5 * IN / sc); // the lip
      if (mod === "waterjug" && d.kind !== "square") got[0] = got[1] = roundAt(m, ["jug"], 0.25 * IN / sc, 2 * IN / sc); // the body at the top of its foot chamfer
      const w = ["x", "y", "z"].map(a => want[a] / sc);
      const ok = wt(m) && got.every((v, k) => Math.abs(v - w[k]) <= 0.02);
      if (ok) good++; else T.ok(false, `2: ${mod}/${p} at 1/${sc}: ${wt(m) ? "" : "open edges, "}${got.map(v => v.toFixed(3)).join(" × ")} ≠ ${w.map(v => v.toFixed(3)).join(" × ")}`);
    }
    T.ok(good === n, `2: ${good}/${n} preset builds closed at the size × the scale (6 scales)`); }

  // 3. the cone ignores the scale; sizes from options
  for (const p of Object.keys(M.cone.presets)) {
    const fps = [8, 10, 12, 24].map(sc => meshFp(bd("cone", p, null, { scale: sc }).print)), m = bd("cone", p, null, { scale: 24 }), d = M.cone.presets[p].data;
    T.ok(new Set(fps).size === 1 && Math.abs(m.metrics.size[0] - d.b) < 0.02 && Math.abs(m.metrics.size[2] - d.h) < 0.02 && !/1to/.test(AS.fileName(m)), `3: cone ${p}: the same mesh at 1/8–1/24, ${m.metrics.size.map(v => v.toFixed(2)).join(" × ")}, ${AS.fileName(m)}`);
  }
  { let n = 0, good = 0;
    for (const o of [{ across: 2, layers: 5 }, { across: 6, layers: 1, lengthFt: 10 }, { stickers: false }, { stickers: true, under: true }, { lengthFt: 4.5 }]) for (const p of ["b2x4", "b4x4"]) {
      const m = bd("lumber", p, o, { scale: 10 }), nat = R.naturalSize("lumber", p, m.recipe.lumber.mount), bb = box(m.parts.filter(q => q.id === "board" || q.id === "gap" || q.id === "sticker").map(q => q.mesh)); n++;
      if (wt(m) && ["x", "y", "z"].every((a, k) => Math.abs(bb.size[k] - nat[a] / 10) < 0.02)) good++; else T.ok(false, `3: lumber ${p} ${JSON.stringify(o)}: ${bb.size.map(v => v.toFixed(2))} vs ${JSON.stringify(nat)}`); }
    for (const sh of ["full", "half", "quarter"]) { const m = bd("lumber", "ply", { sheet: sh, sheets: 3 }), nat = R.naturalSize("lumber", "ply", m.recipe.lumber.mount), bb = box(m.parts.filter(q => q.id === "board").map(q => q.mesh)); n++;
      if (wt(m) && ["x", "y", "z"].every((a, k) => Math.abs(bb.size[k] - nat[a] / 10) < 0.02)) good++; else T.ok(false, `3: plywood ${sh}: ${bb.size.map(v => v.toFixed(2))}`); }
    T.ok(good === n, `3: ${good}/${n} lumber stacks measure exactly their options' size`); }
  { // the stretch follows an option change; Reset puts the factors back to 1
    const r0 = R.normalizeRecipe(recipeOf(A, "lumber", "b2x4", { scale: 10 })), nat0 = R.naturalSize("lumber", "b2x4", r0.lumber.mount);
    const r1 = R.setSize(Object.assign(r0, { lumber: Object.assign(r0.lumber, { lock: false }) }), "lumber", "z", nat0.z * 1.5);
    const r2 = JSON.parse(JSON.stringify(r1)); r2.lumber.mount.layers = 4; const r3 = R.normalizeRecipe(R.followOptions(r1, r2)), nat3 = R.naturalSize("lumber", "b2x4", r3.lumber.mount);
    T.ok(Math.abs(r3.lumber.size.z / nat3.z - 1.5) < 0.01 && Math.abs(r3.lumber.size.x - nat3.x) < 0.01 && Math.abs(r3.lumber.size.y - nat3.y) < 0.01 && !R.atPresetSize(r3, "lumber"),
      `3: a fourth layer keeps the 1.5× stretch in Z (${r3.lumber.size.z.toFixed(1)} = 1.5 × ${nat3.z.toFixed(1)}); X and Y stay at the options' size`);
    const r4 = JSON.parse(JSON.stringify(r3)); r4.lumber.size = R.naturalSize("lumber", "b2x4", r4.lumber.mount);
    T.ok(R.atPresetSize(R.normalizeRecipe(r4), "lumber") && !/mm\.stl$/.test(AS.fileName(build(A, r4))), "3: Reset to the options' size: factors 1, no size token in the name");
    const r5 = R.normalizeRecipe(recipeOf(A, "lumber", "b2x4", { scale: 10 })), r6 = JSON.parse(JSON.stringify(r5)); r6.lumber.mount.layers = 5;
    T.ok(R.atPresetSize(R.normalizeRecipe(R.followOptions(r5, r6)), "lumber"), "3: an unstretched stack follows its options exactly");
    const rl = R.normalizeRecipe(recipeOf(A, "ladder", "st6", { scale: 10 })), rl2 = JSON.parse(JSON.stringify(rl)); rl2.ladder.mount.lengthFt = 8; const rl3 = R.normalizeRecipe(R.followOptions(rl, rl2));
    T.ok(Math.abs(rl3.ladder.size.x - 8 * 12 * IN) < 0.01 && R.atPresetSize(rl3, "ladder") && /ladder-straight-8ft-1to10\.stl$/.test(AS.fileName(build(A, rl3))), "3: the ladder's length option sets its size (8 ft)"); }

  // 4. typed sizes, and factors of exactly 1 at a preset size
  { let n = 0, good = 0;
    for (const mod of NEW) { const p = M[mod].defaultPreset, nat = R.naturalSize(mod, p), links = (M[mod].axes(M[mod].presets[p].data).links || []).flat();
      for (const f of T.quick ? [0.2, 5] : [0.2, 0.5, 2, 5]) for (const ax of ["x", "y", "z"]) {
        if (links.includes(ax) && ax === "y") continue;
        const size = Object.assign({}, nat, { [ax]: nat[ax] * f }); if (links.includes(ax)) for (const a of links) size[a] = nat[ax] * f;
        const m = bd(mod, p, null, { scale: 10 }, size, false); n++; if (wt(m)) good++; else T.ok(false, `4: ${mod} ${ax} × ${f}: open edges`); }
      const vw = R.view(R.normalizeRecipe(recipeOf(A, mod, p, { scale: 10 }))), s = M[mod].modelSize ? 1 : 0.1;
      const a = M[mod].build(vw, { s }), b = M[mod].build(Object.assign({}, vw, { size: null }), { s });
      T.ok(a.parts.length === b.parts.length && a.parts.every((q, i) => meshFp(q.solid.toMesh()) === meshFp(b.parts[i].solid.toMesh())), `4: ${mod}: at the preset's size the factors are exactly 1`); }
    T.ok(good === n, `4: ${good}/${n} typed sizes from 0.2× to 5× build closed`); }

  // 5. options sweep and the checks
  const OPTS = {
    tote: () => ({ latches: pick([0, 4]), stack: pick([1, 2, 3]), hollow: pick([true, false]), ribs: pick([true, false]), tieDowns: pick([true, false]), channels: pick([true, false]), handholds: pick([true, false]), taperL: pick([0, 2, 4]), taperW: pick([0, 1.5, 3]), wall: pick([0.8, 1.2, 2]), lidFit: pick([0, 0.2, 0.4]) }),
    crate: () => ({ walls: pick(["grid", "solid"]), stack: pick([1, 2, 3]), cols: pick([2, 5, 8]), rows: pick([2, 4, 6]), floorN: pick([3, 6, 9]), bar: pick([0.2, 0.35, 0.6]), handholds: pick([true, false]) }),
    bucket: () => ({ lid: pick([true, false]), handle: pick(["down", "up", "none", "wire"]), wall: pick([0.8, 1, 2]), ribs: pick([true, false]), lugs: pick([true, false]) }),
    waterjug: () => ({ spout: pick(["out", "stowed"]), grip: pick([true, false]) }),
    lumber: () => ({ lengthFt: pick([4, 6, 8.5, 12]), across: pick([1, 3, 6]), layers: pick([1, 2, 4]), sheets: pick([1, 5, 9]), sheet: pick(["full", "half", "quarter"]), stickers: pick([true, false]), under: pick([true, false]), eased: pick([true, false]), endGrain: pick([true, false]), rings: pick([1, 3, 5]), straps: pick([true, false]) }),
    ladder: () => ({ lengthFt: pick([4, 6, 8, 12]), count: pick([0, 0, 3, 9]), feet: pick([true, false]), tray: pick([true, false]) }),
    haybale: () => ({ strings: pick([2, 3]), twine: pick(["groove", "raised"]), flakes: pick([true, false]), flakeEvery: pick([2, 3, 6]), texture: pick([true, false]), seed: 1 + Math.floor(rnd() * 9998) }),
    firewood: () => ({ count: pick([4, 8, 12, 20]), seed: 1 + Math.floor(rnd() * 9998), strap: pick([true, false]), bark: pick([true, false]), core: pick([true, false]) }),
    cone: () => ({ bands: pick(["grooves", "raised", "none"]), bandDepth: pick([0.2, 0.4, 1]), flagHole: pick([true, false]), hollow: pick([true, false]), wall: pick([0.8, 1.2, 2]), magnet: pick([true, false]), magD: pick([3, 6, 10]), magH: pick([1, 2, 3]), baseT: pick([0, 6, 9]) }),
  };
  { const per = T.quick ? 6 : 200; let n = 0, good = 0;
    for (const mod of NEW) for (let q = 0; q < per; q++) { const ps = Object.keys(M[mod].presets), p = pick(ps), sc = pick([8, 10, 12, 24]), o = OPTS[mod](), th = pick([true, false]); n++;
      try { const m = bd(mod, p, Object.assign(o, th ? { thickenScope: pick(["walls", "all"]) } : {}), { scale: sc, thicken: th }); if (wt(m)) good++; else T.ok(false, `5: ${mod}/${p} 1/${sc} ${JSON.stringify(o)}: open edges`); }
      catch (e) { T.ok(false, `5: ${mod}/${p} 1/${sc} ${JSON.stringify(o)}: threw ${e.message}`); } }
    T.ok(good === n, `5: ${good}/${n} random option sets build closed (${per} per item)`); }
  const fires = (label, m, lvl, re, fixLabel) => { const c = m.checks.find(x => x.lvl === lvl && re.test(x.msg)); T.ok(!!c && (!fixLabel || (c.fix && c.fix.label === fixLabel)), `5: ${label}: ${lvl}${fixLabel ? ` + ${fixLabel}` : ""}${c ? "" : " (missing: " + m.checks.map(x => x.lvl + " " + x.msg).join(" / ") + ")"}`); return c; };
  fires("gear case hollow wall", bd("tote", "g27", { hollow: true, wall: 0.5 }), "bad", /Hollow wall/, "Thicken");
  { const c = fires("gear case taper", bd("tote", "g27", { taperL: 8 }), "warn", /Taper/, "Default taper"); if (c) T.ok(c.fix.apply(R.view(bd("tote", "g27", { taperL: 8 }).recipe)).mount.taperL === 2, "5: the taper fix sets 2 in"); }
  fires("gear case stack + hollow", bd("tote", "g27", { hollow: true, stack: 2 }), "info", /Hollow is off in a stack/);
  fires("crate bars at 1/24", bd("crate", "square", null, { scale: 24 }), "warn", /^Bars 0\.37 mm/, "Thicken");
  fires("crate bars thickened", bd("crate", "square", null, { scale: 24, thicken: true }), "info", /Bars thickened to 0\.80 mm/);
  { const c = fires("crate windows", bd("crate", "square", null, { scale: "custom", scaleCustom: 64 }), "warn", /^Windows .* under 1 mm/, "Fewer windows"); if (c) { const y = c.fix.apply(R.view(bd("crate", "square").recipe)).mount; T.ok(y.cols === 3 && y.rows === 2 && y.floorN === 3, "5: Fewer windows halves them"); } }
  fires("bucket wall", bd("bucket", "open", { wall: 0.5 }), "bad", /Bucket wall/, "Thicken");
  fires("bucket bail floored", bd("bucket", "open", null, { scale: 24 }), "info", /Details are at least 0\.8 mm .*bail/);
  fires("jug grip slot", bd("waterjug", "square", null, { scale: "custom", scaleCustom: 40 }), "info", /Grip slot left out/);
  fires("lumber gaps close", bd("lumber", "b2x4", null, { scale: 24 }), "info", /Board gaps .* close up/);
  fires("lumber stretched", bd("lumber", "b2x4", null, { scale: 10 }, { x: 1828.8, y: 374.65 * 3, z: 152.4 }, false), "info", /^Boards are 1\.5 × 10\.5 in \(stretched; not a standard size\), 3\.0:1/);
  fires("ladder rungs close", bd("ladder", "st6", { count: 30 }), "warn", /Rungs .* closer than twice/, "Auto count");
  fires("hay grooves held", bd("haybale", "s2", null, { scale: 24 }), "info", /Twine grooves held at 0\.3 mm/);
  { const c = fires("firewood too many", bd("firewood", "small", { count: 16 }), "warn", /16 logs: each under 2\.5 in/, "Most that fit"); if (c) T.ok(c.fix.apply(R.view(bd("firewood", "small", { count: 16 }).recipe)).mount.count === 9, "5: Most that fit: 9 logs"); }
  fires("firewood core off", bd("firewood", "small", { core: false }), "info", /Core off/);
  fires("cone tip", bd("cone", "tall", null, null, { x: 10, y: 10, z: 20 }, false), "warn", /Tip Ø .* under 1 mm/, "Blunter tip");
  { const c = fires("cone magnet in hollow", bd("cone", "tall", { hollow: true, magnet: true }), "bad", /Magnet pocket .* opens into the hollow/, "Thicker base");
    if (c) { const y = c.fix.apply(R.view(bd("cone", "tall", { hollow: true, magnet: true }).recipe)); const m = build(A, (() => { const r = recipeOf(A, "cone", "tall"); Object.assign(r.cone.mount, y.mount); return r; })()); T.ok(!m.checks.some(x => /Magnet pocket/.test(x.msg)) && wt(m), "5: Thicker base clears it"); } }
  fires("cone hollow wall", bd("cone", "tall", { hollow: true, wall: 0.5 }), "bad", /Hollow wall/, "Thicken");

  // 5b. v0.71.0: the bucket's wire holes: open right through, at the size typed at every scale, at least the min wall round them,
  // no supports; the old choices keep their recipe (no new key) and mesh
  { const WR = ["body", "ear", "lid"]; let n = 0, good = 0;
    for (const p of ["open", "lid"]) for (const sc of T.quick ? [10, 18] : [6, 8, 10, 12, 18]) for (const D of T.quick ? [0.6, 1.5, 3] : [0.6, 1, 1.5, 2, 3]) { n++;
      const m = bd("bucket", p, { handle: "wire", wireD: D }, { scale: sc }), left = m.checks.some(c => /Wire holes left out/.test(c.msg)), parts = m.parts.filter(q => WR.includes(q.id));
      if (left) { if (wt(m) && D >= 2 && sc >= 12) good++; else T.ok(false, `5b: ${p} 1/${sc} Ø${D}: left out`); continue; }
      const ear = parts.filter(q => q.id === "ear").map(q => box([q.mesh])), xs = ear.map(b => b.mx[0]), out = Math.max(...xs) + 0.01, rim = 14.5 * IN / sc, all = parts.map(q => q.mesh);
      const solidAt = (x, y, z) => all.some(M1 => inside(M1, [x, y, z], box([M1]))), wallX = 11.41 / 2 * IN / sc;
      // the hole's height: the middle of the gap at the ear's face
      const xe = Math.min(out - 0.05, p === "lid" ? (11.91 / 2 + 0.1) * IN / sc - 0.3 : Infinity); let lo = null, hi = null; for (let z = ear[0].mn[2]; z < rim; z += 0.02) if (!solidAt(xe, 0.003, z) && solidAt(xe, D / 2 + 0.3, z)) { if (lo == null) lo = z; hi = z; }
      const zc = lo + D / 2, clear = [0, 0.45 * D, -0.45 * D].every(y => [1, -1].every(sx => [xe, wallX - 0.3, wallX - (p === "open" ? 0.9 : 2.5)].every(x => !solidAt(sx * x, y, zc))));
      const round = [0.5 * D + 0.1, 0.5 * D + 0.75].every(q => solidAt(xe, q, zc) && solidAt(xe, -q, zc) && solidAt(xe, 0.003, zc - q)) && solidAt(wallX - 0.4, 0.003, zc + D * Math.SQRT1_2 + 0.1) && rim - zc - D * Math.SQRT1_2 >= 0.75;
      const tall = Math.abs(hi - lo - D * (0.5 + Math.SQRT1_2)) < 0.06, sup = unsupported(m, WR), noBail = !m.parts.some(q => q.id === "bail" || q.id === "grip");
      if (wt(m) && clear && round && tall && !sup.length && noBail) good++; else T.ok(false, `5b: ${p} 1/${sc} Ø${D}: closed ${wt(m)}, clear ${clear}, round ${round}, tall ${tall} (${(hi - lo).toFixed(2)}), supports ${sup.slice(0, 2)}, no bail ${noBail}`); }
    T.ok(good === n, `5b: ${good}/${n} buckets with wire holes`);
    for (const sc of [10, 18, 24]) for (const wall of [2, 5]) { const m = bd("bucket", "open", { handle: "wire", wireD: 1, wall }, { scale: sc }), says = m.checks.some(c => /through each ear and the wall/.test(c.msg)), ear = m.parts.find(q => q.id === "ear" && box([q.mesh]).mn[0] > 0);
      let open = false; const e = box([ear.mesh]), Ri = Math.max(0.05, 10.33 / 2 * IN / sc - wall - 0.2), all = m.parts.map(q => [q.mesh, box([q.mesh])]);
      for (let z = e.mn[2]; z < e.mx[2] && !open; z += 0.1) { open = true; for (let x = Ri; x < e.mx[0] + 0.1 && open; x += 0.1) open = !all.some(([M1, b]) => inside(M1, [x, 0.003, z], b)); }
      T.ok(wt(m) && open === says, `5b: a ${wall} mm wall at 1/${sc}: the hole ${open ? "reaches" : "doesn't reach"} the inside, the note says ${says ? "through" : "solid"}`); }
    for (const p of ["open", "lid"]) for (const sc of [14.5, 24, 48]) { const m = bd("bucket", p, { handle: "wire", wireD: 0.6, thickenScope: "all" }, { scale: "custom", scaleCustom: sc, thicken: true }); T.ok(wt(m), `5b: ${p} 1/${sc}, Thicken everything: closed`); }
    { const m = bd("bucket", "open", { handle: "wire", wall: 5 }, { scale: 24 }, { x: 151.25, y: 151.25, z: 368.3 }, false); T.ok(m.checks.some(c => /Wire holes left out/.test(c.msg)), "5b: a wall thicker than the bucket: the holes are left out, with a note"); }
    const r0 = R.normalizeRecipe(recipeOf(A, "bucket", "open")), r1 = JSON.parse(JSON.stringify(r0)); r1.bucket.mount.handle = "wire"; const r2 = R.normalizeRecipe(r1), r3 = JSON.parse(JSON.stringify(r2)); r3.bucket.mount.handle = "down";
    T.ok(!("wireD" in r0.bucket.mount) && r2.bucket.mount.wireD === 1.5 && JSON.stringify(R.normalizeRecipe(r3)) === JSON.stringify(r0) && JSON.stringify(R.normalizeRecipe(r2)) === JSON.stringify(r2), "5b: the hole's size is saved only with Wire holes on"); }

  // 6. the details floor at 1/24, the crate's bars, Thicken scope
  { let all = 0, low = [];
    for (const mod of SCALED) for (const p of Object.keys(M[mod].presets)) { const m = bd(mod, p, null, { scale: 24 });
      for (const [lab, v] of m.mod.details || []) { all++; if (v < 0.8 - 1e-6) low.push(`${mod}/${p} ${lab} ${v.toFixed(3)}`); } }
    T.ok(!low.length && all > 0, `6: ${all} details at 1/24, every one at least 0.8 mm${low.length ? ": " + low.join(", ") : ""}`); }
  { const m = bd("crate", "square", null, { scale: 24, thicken: true }), side = m.parts.filter(q => q.id === "crate")[0].mesh, bb = box([side]);
    const h = hits(side, "x", bb.mn[1] + 0.1, 1.05 * IN / 24 + 0.3).filter(x => x > bb.mn[0] + 0.3 && x < bb.mx[0] - 0.3); let bar = Infinity; for (let q = 1; q + 1 < h.length; q += 2) bar = Math.min(bar, h[q + 1] - h[q]);
    T.ok(Math.abs(bar - 0.8) < 0.02, `6: the crate's bars at 1/24 with Thicken measure ${bar.toFixed(3)} mm on the mesh (the min wall)`); }
  { const base = bd("haybale", "s2", null, { scale: 24, thicken: true }), all = bd("haybale", "s2", { thickenScope: "all" }, { scale: 24, thicken: true });
    const g = all.checks.find(c => /^Thickened \(Everything\)/.test(c.msg));
    T.ok(!!g && /Twine grooves to 0\.80 mm wide/.test(g.msg) && /Flakes to 0\.80 mm wide/.test(g.msg) && JSON.stringify(base.metrics.size) === JSON.stringify(all.metrics.size) && !base.checks.some(c => /Everything/.test(c.msg)),
      `6: Everything grows the bale's grooves (${g ? g.msg : "no line"}), the outside size unchanged`);
    const b0 = bd("haybale", "s2", { thickenScope: "all" }, { scale: 24, thicken: false }); T.ok(!b0.checks.some(c => /Everything/.test(c.msg)), "6: Everything acts only while Thicken is on");
    const c = bd("haybale", "s2", { thickenScope: "all" }, { scale: "custom", scaleCustom: 64, thicken: true });
    fires("thickened flakes merge", c, "warn", /Thickened flakes now touch or merge/, "Fewer flakes"); fires("… or walls and bars only", c, "info", /Or thicken only the walls/, "Walls and bars only");
    const lg = bd("lumber", "b2x4", { endGrain: true, thickenScope: "all" }, { scale: 10, thicken: true }); fires("thickened end grain merges", lg, "warn", /end-grain rings now touch or merge/, "Fewer rings");
    const t0 = bd("tote", "g27", null, { scale: 24, thicken: true }), t1 = bd("tote", "g27", { thickenScope: "all" }, { scale: 24, thicken: true });
    T.ok(JSON.stringify(t0.mod.measured) === JSON.stringify(t1.mod.measured) && t1.checks.some(c => /Lid ribs to 0\.80 mm wide/.test(c.msg)), "6: the gear case's lid ribs grow, its size doesn't");
    const k0 = bd("cone", "tall", { thickenScope: "all" }, { thicken: true }), k1 = bd("cone", "tall");
    T.ok(meshFp(k0.print) === meshFp(k1.print), "6: the cone's band depth never changes (course gear; sized for tape)"); }

  // 7. hollow walls and the lid's fit
  { const m = bd("tote", "g27", { hollow: true, wall: 1.2, lidFit: 0.2 }, { scale: 10 }), body = m.parts.find(q => q.id === "body").mesh, bb = box([body]);
    const z = (bb.mn[2] + bb.mx[2]) / 2, h = hits(body, "x", 0, z), wall = Math.min(h[1] - h[0], h[h.length - 1] - h[h.length - 2]);
    const tw = 1.2; // measured level, as the wall is set
    T.ok(Math.abs(wall - tw) < 0.05, `7: gear case wall at mid-height ${wall.toFixed(3)} mm (1.2 typed, measured level)`);
    const plug = m.parts.find(q => q.id === "plug").mesh, ht = hits(body, "x", 0, bb.mx[2] - 0.02), open = ht[ht.length - 2] - ht[1], gap = (open - box([plug]).size[0]) / 2;
    T.ok(Math.abs(gap - 0.2) < 0.03 && AS.bodyMeshes(m).length === 2, `7: the gear case's plug clears the opening by ${gap.toFixed(3)} mm a side; split gives body + lid`); }
  { const m = bd("crate", "square", { walls: "solid" }, { scale: 10 }), w = m.parts.filter(q => q.id === "crate").map(q => q.mesh)[0], h = hits(w, "y", 0, 15);
    T.ok(Math.abs(h[1] - h[0] - 0.5 * IN / 10) < 0.02, `7: crate wall ${(h[1] - h[0]).toFixed(3)} mm (0.5 in at 1/10)`); }
  { const m = bd("bucket", "open", { wall: 1.0 }, { scale: 10 }), body = m.parts.find(q => q.id === "body").mesh, h = hits(body, "x", 0, 20);
    T.ok(h.length === 4 && Math.abs(h[1] - h[0] - 1.0 / Math.cos(Math.atan(((11.41 - 10.33) / 2) / 12.6))) < 0.03, `7: bucket wall ${(h[1] - h[0]).toFixed(3)} mm across the taper (1.0 typed)`);
    const f = hits(body, "z", 0, 0); T.ok(Math.abs(f[1] - f[0] - 1.0) < 0.02, `7: bucket floor ${(f[1] - f[0]).toFixed(3)} mm`); }
  { const m = bd("cone", "tall", { hollow: true, wall: 1.2, bands: "none" }), c = m.parts.find(q => q.id === "cone").mesh, h = hits(c, "x", 0, 30), d = M.cone.presets.tall.data;
    const slope = (0.375 * d.b - 0.0325 * d.b) / (d.h - 0.035 * d.h); T.ok(h.length === 4 && Math.abs((h[1] - h[0]) * Math.cos(Math.atan(slope)) - 1.2) < 0.03, `7: hollow cone wall ${((h[1] - h[0]) * Math.cos(Math.atan(slope))).toFixed(3)} mm square to the slant`);
    const below = hits(m.parts.find(q => q.id === "base").mesh, "z", 0, 0); T.ok(below.length === 0, "7: the hollow cone is open through its base plate"); }

  // 8. stacks
  for (const [mod, p] of [["tote", "g12"], ["crate", "square"]]) for (const n of [2, 3]) {
    const m = bd(mod, p, { stack: n }, { scale: 10 }), one = bd(mod, p, null, { scale: 10 }), H1 = one.mod.measured[2] * 0.1, Hn = m.mod.measured[2] * 0.1;
    const dz = mod === "tote" ? (M.tote.presets[p].data.h - 0.61 * IN) * 0.1 : (M.crate.presets[p].data.h - 0.4 * IN) * 0.1;
    const bodies = m.parts.filter(q => q.id === (mod === "tote" ? "body" : "crate")).map(q => box([q.mesh]));
    const lows = [...new Set(bodies.map(b => +b.mn[2].toFixed(3)))].sort((a, b) => a - b);
    T.ok(wt(m) && Math.abs(Hn - (H1 + (n - 1) * dz)) < 0.02 && lows.every(z => z > -1e-6) && [...Array(n).keys()].every(q => lows.some(z => Math.abs(z - q * dz) < 0.02)) && Math.abs(m.metrics.size[2] - Hn) < 0.05, `8: ${mod} stack of ${n}: closed, ${Hn.toFixed(2)} mm tall, each on the one below (${lows.join(", ")})`);
    if (mod === "tote") { const up = m.parts.filter(q => q.id === "body")[1].mesh, ub = box([up]); const base = []; for (let k = 0; k < up.pos.length; k += 3) if (up.pos[k + 2] < ub.mn[2] + 0.3) base.push(Math.abs(up.pos[k]));
      const rec = (M.tote.presets[p].data.l - 0.3 * IN - 1.2 * IN - 4 * IN - 1 * IN + 0.2 * IN) / 2 * 0.1; T.ok(Math.max(...base) <= rec + 1e-6, `8: the upper case's base (half ${Math.max(...base).toFixed(2)}) sits inside the recess (half ${rec.toFixed(2)})`); }
  }

  // 9. firewood seeds
  { const a = bd("firewood", "small", { seed: 77 }), b = bd("firewood", "small", { seed: 77 }), c = bd("firewood", "small", { seed: 78 });
    const ta = N.setTag(a.recipe), tc2 = N.setTag(c.recipe);
    T.ok(meshFp(a.print) === meshFp(b.print) && N.setTag(b.recipe) === ta && meshFp(a.print) !== meshFp(c.print) && ta !== tc2 && /firewood-small-s77-1to10\.stl$/.test(AS.fileName(a)) && /-s78-/.test(AS.fileName(c)),
      "9: the same seed gives the same mesh and tag; another seed changes both; the name carries it");
    const act = M.firewood.mountRows.find(r => r.type === "action"), v = act.apply(R.view(a.recipe)); T.ok(v.mount.seed !== 77 || act.apply(R.view(a.recipe)).mount.seed !== 77, "9: Shuffle picks a new seed"); }

  // 10. names and words
  { let n = 0, good = 0; const words = [];
    const stems = { "tote/g27": "gear-tote-27gal-1to10", "tote/g17/x2": "gear-tote-17gal-x2-1to10", "tote/g12/hollow": "gear-tote-12gal-hollow-1to10", "crate/square": "milk-crate-square-1to10", "crate/long/x2": "milk-crate-long-x2-1to10", "crate/square/solid": "milk-crate-square-solid-1to10",
      "bucket/open": "bucket-5gal-open-1to10", "bucket/lid": "bucket-5gal-lid-1to10", "waterjug/square": "water-jug-5gal-square-1to10", "waterjug/round": "water-jug-5gal-round-1to10", "waterjug/bottle": "water-bottle-5gal-1to10",
      "lumber/b2x4": "lumber-2x4-4x3-6ft-1to10", "lumber/b4x4/8": "lumber-4x4-3x2-8ft-1to10", "lumber/ply": "plywood-4x4ft-x5-1to10", "ladder/st6": "ladder-straight-6ft-1to10", "ladder/sp6": "ladder-step-6ft-1to10",
      "haybale/s2": "hay-bale-2string-1to10", "haybale/s3": "hay-bale-3string-1to10", "firewood/small": "firewood-small-s1234-1to10", "cone/tall": "traffic-cone-tall-35.56x71.12", "cone/short": "traffic-cone-short-27.94x45.72" };
    const opt = { "tote/g17/x2": { stack: 2 }, "tote/g12/hollow": { hollow: true }, "crate/long/x2": { stack: 2 }, "crate/square/solid": { walls: "solid" }, "lumber/b4x4/8": { lengthFt: 8 } };
    for (const key of Object.keys(stems)) { const [mod, p] = key.split("/"), m = bd(mod, p, opt[key] || null, { scale: 10 }), fn = AS.fileName(m), nm = N.accessoryName({ atag: "A1b2c3d", stem: fn }); n++;
      const r = N.parseExportName(nm), d = N.describeTokens(r).map(x => x.join(": ")).join(" | ");
      const ok = r.ok && r.kind === "acc" && r.tokens.stem + ".stl" === fn && /Accessory tag: A1b2c3d/.test(d) && (mod === "cone" ? /Scale: none/.test(d) && /Cone: base/.test(d) : /Scale: 1\/10/.test(d)) && fn === stems[key] + ".stl";
      if (ok) good++; else T.ok(false, `10: ${nm} (want ${stems[key]}): ${JSON.stringify(r.tokens)} → ${d}`); words.push(fn, d); }
    T.ok(good === n, `10: ${good}/${n} names round-trip through parseExportName() and describeTokens() (stems as the spec lists them)`);
    for (const mod of NEW) { const Md = M[mod]; words.push(Md.label, Md.mountLegend, Md.moreLegend);
      for (const p of Object.keys(Md.presets)) { words.push(Md.presets[p].label); const m = bd(mod, p); words.push(AS.fileName(m), ...m.checks.map(c => c.msg + " " + (c.fix ? c.fix.label : "")), ...m.tiles.map(t => `${t.k} ${t.v} ${t.s || ""}`)); }
      for (const row of [...Md.mountRows, ...Md.moreRows, ...(Md.colorRows || [])]) words.push(row.label, row.tip || "", ...(Array.isArray(row.options) ? row.options.map(o => o[1]) : [])); }
    const src = NEW.map(k => fs.readFileSync(path.join(ROOT, "src", "accessory", "modules", `${k === "ladder" ? "ladder" : k}.js`), "utf8")).join("\n");
    const h = scanText(words.join(" | ") + "\n" + src).map(x => x.word); T.ok(!h.length, `10: no deny-listed words in the cargo labels, presets, rows, tips, tiles, checks, stems or sources${h.length ? ": " + h.join(", ") : ""}`); }

  // 11. no supports: every face pointing down more than 45° is on the bed, on a part below, or within 1.5 mm of one (a 3 mm bridge)
  for (const [mod, p, o, ids] of [["lumber", "b2x4", null, null], ["lumber", "b2x4", { under: true, straps: true, endGrain: true }, null], ["lumber", "ply", { stickers: true }, null], ["ladder", "st6", null, null], ["ladder", "sp6", null, null], ["ladder", "sp4", null, null],
    ["firewood", "small", null, ["log", "end", "core"]], ["firewood", "large", { seed: 4321 }, ["log", "end", "core"]], ["firewood", "small", { seed: 99, count: 6 }, ["log", "end", "core"]]]) {
    const m = bd(mod, p, o, { scale: 10 }), bad = unsupported(m, ids);
    T.ok(!bad.length, `11: ${mod}/${p}${o ? " " + JSON.stringify(o) : ""}: no unsupported face pointing down${bad.length ? " — " + bad.slice(0, 4).join(" ") + (bad.length > 4 ? ` (+${bad.length - 4})` : "") : ""}`); }
};
module.exports.unsupported = unsupported; // v0.60.0: toolbox.js checks its prints with it too
module.exports.hits = hits; module.exports.box = box;
