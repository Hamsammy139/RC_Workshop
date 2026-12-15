"use strict";
// v0.22.0 (Bed_Gear_Accessories_Spec.md §9): the six bed-gear items — cooler, ammo can, drum, propane, traction boards, spare tire.
//  1. older recipes untouched: every older preset (and the gate-dome fixtures' recipes) gives the same recipe JSON, accessory tag,
//     STL body and 3MF as the v0.21.0 page (backups/rock_slider_skid_designer_v0.21.0_pre-bed-gear.html, or git tag v0.21.0)
//  2. presets: every preset of the five scaled items at 1/8, 1/10, 1/12, 1/18, 1/24 and 1/14.5 builds closed and measures
//     the preset's size × the scale ± 0.02 mm
//  3. the spare tire ignores the scale: the same mesh at every scale, at the size typed
//  4. typed sizes 0.2× to 5× on every axis build closed; at a preset size the size factors are exactly 1 (the same mesh as no size)
//  5. options sweep: random option sets per item build closed with no thrown errors; every item's own checks fire as listed
//  6. the details floor: at 1/24 every floored detail is at least the min wall
//  7. hollow: the wall measured on the mesh is the typed wall; the lid's plug clears the opening by the clearance
//  8. two-part tire: two closed bodies, apart on the plate; the fit gap is −0.4 (press) or +0.2 (glue)
//  9. names: every stem round-trips through parseExportName() and describeTokens()
// 10. brands: no deny-listed words in labels, presets, rows, tips, tiles, checks or stems
const fs = require("fs"), path = require("path"), vm = require("vm"), { execSync } = require("child_process");
const { build, recipeOf, meshFp, presets, STANDARD, stripRetired } = require("./common.js");
const { scanText } = require("../../../tools/publish-check.js");
const N = require("../../../src/shell/names.js");
const ROOT = path.join(__dirname, "..", "..", "..");
const NEW = ["cooler", "ammocan", "drum", "propane", "traction", "sparetire"], SCALED = ["cooler", "ammocan", "drum", "propane", "traction"];
const IN = 25.4;

// the v0.21.0 page's accessory modules (the shared kernel and the accessory sources, as that page inlined them)
function loadPage() {
  let html = null; const bk = path.join(ROOT, "backups", "rock_slider_skid_designer_v0.21.0_pre-bed-gear.html");
  if (fs.existsSync(bk)) html = fs.readFileSync(bk, "utf8");
  else try { html = execSync("git show v0.21.0:rock_slider_skid_designer.html", { cwd: ROOT, maxBuffer: 64 << 20 }).toString(); } catch (_) { return null; }
  const names = ["earcut.js", "csg.js", "kernel.js", "fields.js", "shapes.js", "modules/pallet.js", "modules/extinguisher.js", "modules/gascan.js", "modules/block.js", "modules/tools.js", "modules/gate.js", "modules/index.js", "recipe.js", "assemble.js", "export.js"];
  const ctx = { console, TextEncoder, TextDecoder, btoa: s => Buffer.from(s, "latin1").toString("base64"), atob: s => Buffer.from(s, "base64").toString("latin1") };
  ctx.self = ctx; ctx.__ACC = {}; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "src", "shell", "zip.js"), "utf8"), ctx, { filename: "zip.js" });
  for (const n of names) { const mark = `// ---- ${n} ----\nself.__ACC['${n}']`, i = html.indexOf(mark); if (i < 0) return null;
    const e = html.indexOf("\n})();", i); vm.runInContext(html.slice(i, e + 6), ctx, { filename: "v0.21.0/" + n }); }
  return ctx.__ACC;
}
function unzipStored(u8) { const out = {}, dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let o = 0;
  while (o + 30 <= u8.length && dv.getUint32(o, true) === 0x04034b50) { const n = dv.getUint16(o + 26, true), x = dv.getUint16(o + 28, true), sz = dv.getUint32(o + 18, true);
    out[Buffer.from(u8.slice(o + 30, o + 30 + n)).toString()] = Buffer.from(u8.slice(o + 30 + n + x, o + 30 + n + x + sz)).toString("latin1"); o += 30 + n + x + sz; } return out; }
const box = (meshes) => { const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const m of meshes) for (let i = 0; i < m.pos.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], m.pos[i + k]); mx[k] = Math.max(mx[k], m.pos[i + k]); } return { mn, mx, size: [0, 1, 2].map(k => mx[k] - mn[k]) }; };
// a ray along +X (or +Y) at (y, z): every crossing of the mesh, sorted
function hits(m, axis, a, b) {
  const P = m.pos, I = m.idx, out = [], [u, v, w] = axis === "x" ? [1, 2, 0] : [0, 2, 1];
  for (let t = 0; t < I.length; t += 3) { const A = I[t] * 3, B = I[t + 1] * 3, C = I[t + 2] * 3;
    const au = P[A + u], av = P[A + v], bu = P[B + u], bv = P[B + v], cu = P[C + u], cv = P[C + v];
    const d = (bv - cv) * (au - cu) + (cu - bu) * (av - cv); if (Math.abs(d) < 1e-14) continue;
    const l1 = ((bv - cv) * (a - cu) + (cu - bu) * (b - cv)) / d, l2 = ((cv - av) * (a - cu) + (au - cu) * (b - cv)) / d, l3 = 1 - l1 - l2;
    if (l1 < -1e-12 || l2 < -1e-12 || l3 < -1e-12) continue; out.push(l1 * P[A + w] + l2 * P[B + w] + l3 * P[C + w]); }
  return out.sort((p, q) => p - q).filter((x, i, s) => !i || x - s[i - 1] > 1e-6);
}
const rnd = (seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)(20261207);
const pick = (a) => a[Math.floor(rnd() * a.length)];

module.exports = T => {
  const A = T.A, R = A["recipe.js"], AS = A["assemble.js"], M = A["modules/index.js"].MODULES;
  const bd = (mod, preset, mount, print, size, lock) => { const r = recipeOf(A, mod, preset, print, size, lock); if (mount) Object.assign(r[mod].mount, mount); return build(A, r); };
  const wt = (m) => m.metrics.watertight && !m.checks.some(c => /open edges/.test(c.msg));
  T.ok(NEW.every(k => M[k] && M[k].optional), "six new items, each an optional item");
  { const G = A["modules/index.js"].GROUPS.flatMap(g => g.keys); T.ok(NEW.every(k => G.includes(k)), "the six items are in the sub-tab rows (B1; the rows themselves are v0.23.0's, see cargo.js)"); }

  // 1. older recipes against the v0.21.0 page
  const O = loadPage();
  if (!O) T.ok(false, "1: the v0.21.0 page (backups/…_v0.21.0_pre-bed-gear.html or git tag v0.21.0) is missing");
  else {
    const old = presets(A).filter(([mod]) => O["modules/index.js"].MODULES[mod]); let n = 0, same = 0;
    const recipes = [];
    for (const [mod, p] of old) for (const pr of [null, STANDARD]) recipes.push([`${mod}/${p}${pr ? " 1/12" : ""}`, (X) => recipeOf(X, mod, p, pr)]);
    // a recipe that shows one item but carries another changed (the block at 2×) and the standard crawler link
    recipes.push(["block shown, pallet at 2×", (X) => { const r = recipeOf(X, "block", "s8"); r.pallet.size = { x: 2400, y: 2000, z: 300 }; return r; }]);
    recipes.push(["gate shown (fixture)", (X) => recipeOf(X, "gate", "swirl", { scale: 12 })]);
    for (const [label, mk] of recipes) {
      const ra = A["recipe.js"].normalizeRecipe(mk(A)), rb = O["recipe.js"].normalizeRecipe(mk(O)); n++;
      const a = AS.buildModel(ra), b = O["assemble.js"].buildModel(rb);
      const ja = JSON.stringify(ra), jb = JSON.stringify(stripRetired(rb)), ta = N.setTag(A["recipe.js"].tagForm(ra)), tb = N.setTag(rb); // v0.24.0: less the retired keys; the tag hashes them back
      const sa = Buffer.from(A["export.js"].stlBinary(a.print, "x").slice(80)), sb = Buffer.from(O["export.js"].stlBinary(b.print, "x").slice(80));
      const pm = (X, m) => X["assemble.js"].paintMeshes(m).map(q => ({ name: q.label, mesh: q.mesh, color: q.color }));
      const norm = z => JSON.stringify(Object.fromEntries(Object.entries(z).map(([k, v]) => [k, v.replace(/<metadata name="Application">[^<]*<\/metadata>/, "")])));
      const ma = norm(unzipStored(A["export.js"].make3MF(pm(A, a), a.recipe, "t"))), mb = norm(unzipStored(O["export.js"].make3MF(pm(O, b), stripRetired(b.recipe), "t")));
      const fa = AS.fileName(a), fb = O["assemble.js"].fileName(b);
      if (ja === jb && ta === tb && !Buffer.compare(sa, sb) && ma === mb && fa === fb) same++;
      else T.ok(false, `1: ${label}: ${ja !== jb ? "recipe" : ta !== tb ? "tag" : Buffer.compare(sa, sb) ? "STL" : ma !== mb ? "3MF" : "file name"} differs from v0.21.0`);
    }
    T.ok(same === n, `1: ${same}/${n} older recipes keep their JSON, A-tag, STL, 3MF and file name (v0.21.0)`);
    // a recipe saved before v0.22.0 never gains a bed-gear block
    const r = A["recipe.js"].normalizeRecipe(O["recipe.js"].defaultRecipe("pallet"));
    T.ok(NEW.every(k => !(k in r)), "1: an older recipe normalises with no bed-gear block");
  }

  // 2. presets at six scales: closed and the preset's size × the scale (± 0.02 mm)
  const own = { cooler: ["body", "lid", "foot"], ammocan: ["body", "lid", "bead"], drum: ["body"], propane: ["body", "foot", "collar"], traction: ["plate", "rail", "teeth"] };
  const want = (mod, d) => mod === "ammocan" ? [d.l, d.w, d.h - 0.25 * IN] : mod === "drum" || mod === "propane" ? [d.d, d.d, d.h] : [d.l, d.w, d.h];
  { let n = 0, good = 0;
    for (const mod of SCALED) for (const p of Object.keys(M[mod].presets)) for (const sc of [8, 10, 12, 18, 24, 14.5]) {
      const pr = sc === 14.5 ? { scale: "custom", scaleCustom: 14.5 } : { scale: sc }, m = bd(mod, p, null, pr); n++;
      const bb = box(m.parts.filter(q => own[mod].includes(q.id)).map(q => q.mesh)), w = want(mod, M[mod].presets[p].data).map(v => v / sc);
      if (mod === "drum" || mod === "propane") { // round items: the Ø where no raised bead is (the drum's bottom chime, the propane's shell just above its bottom head)
        const body = m.parts.find(q => q.id === "body").mesh, d = M[mod].presets[p].data, L = mod === "propane" ? A["modules/propane.js"].layout(d.d / sc, d.h / sc) : null;
        const [z0, z1] = mod === "drum" ? [0, 0.4 * IN / sc] : [L.zs0, L.zs0 + 0.1 * L.shell]; let r = 0;
        for (let q = 0; q < body.pos.length; q += 3) if (body.pos[q + 2] >= z0 - 1e-9 && body.pos[q + 2] <= z1 + 1e-9) r = Math.max(r, Math.hypot(body.pos[q], body.pos[q + 1]));
        bb.size[0] = bb.size[1] = 2 * r; }
      const ok = wt(m) && bb.size.every((v, k) => Math.abs(v - w[k]) <= 0.02);
      if (ok) good++; else T.ok(false, `2: ${mod}/${p} at 1/${sc}: ${wt(m) ? "" : "open edges, "}${bb.size.map(v => v.toFixed(3)).join(" × ")} ≠ ${w.map(v => v.toFixed(3)).join(" × ")}`);
    }
    T.ok(good === n, `2: ${good}/${n} preset builds closed at the preset's size × the scale (6 scales)`); }

  // 3. the spare tire ignores the scale
  for (const p of Object.keys(M.sparetire.presets)) {
    const fps = [8, 10, 12, 24].map(sc => meshFp(bd("sparetire", p, null, { scale: sc }).print)), m = bd("sparetire", p, null, { scale: 24 }), d = M.sparetire.presets[p].data;
    T.ok(new Set(fps).size === 1 && Math.abs(m.metrics.size[0] - d.d) < 0.02 && Math.abs(m.metrics.size[2] - d.w) < 0.02 && !/1to/.test(AS.fileName(m)), `3: spare tire ${p}: the same mesh at 1/8–1/24, ${m.metrics.size.map(v => v.toFixed(2)).join(" × ")}, ${AS.fileName(m)}`);
  }

  // 4. typed sizes, and factors of exactly 1 at a preset size
  { let n = 0, good = 0;
    for (const mod of NEW) { const p = M[mod].defaultPreset, nat = R.naturalSize(mod, p), links = (M[mod].axes(M[mod].presets[p].data).links || []).flat();
      for (const f of T.quick ? [0.2, 5] : [0.2, 0.5, 2, 5]) for (const ax of ["x", "y", "z"]) {
        if (links.includes(ax) && ax === "y") continue; // round items: Y follows X
        const size = Object.assign({}, nat, { [ax]: nat[ax] * f }); if (links.includes(ax)) for (const a of links) size[a] = nat[ax] * f;
        const m = bd(mod, p, null, { scale: 10 }, size, false); n++; if (wt(m)) good++; else T.ok(false, `4: ${mod} ${ax} × ${f}: open edges`); }
      const vw = R.view(R.normalizeRecipe(recipeOf(A, mod, p, { scale: 10 }))), s = M[mod].modelSize ? 1 : 0.1;
      const a = M[mod].build(vw, { s }), b = M[mod].build(Object.assign({}, vw, { size: null }), { s });
      T.ok(a.parts.length === b.parts.length && a.parts.every((q, i) => meshFp(q.solid.toMesh()) === meshFp(b.parts[i].solid.toMesh())), `4: ${mod}: at the preset's size the factors are exactly 1 (the same mesh as no size)`); }
    T.ok(good === n, `4: ${good}/${n} typed sizes from 0.2× to 5× build closed`); }

  // 5. options sweep and the checks
  const OPTS = {
    cooler: () => ({ handles: pick(["rope", "molded", "none"]), latches: pick([2, 0]), lidPct: pick([12, 22, 35]), taper: pick([0, 0.5, 1.5]), corner: pick([0.5, 1.5, 3]), hinge: pick([true, false]), drain: pick([true, false]), feet: pick([true, false]), tieDown: pick([true, false]), wheels: pick([true, false]), hollow: pick([true, false]), wall: pick([0.8, 1.2, 2]), lidFit: pick([0, 0.2, 0.4]) }),
    ammocan: () => ({ handle: pick(["folded", "up", "none"]), lever: pick([true, false]), hinge: pick([true, false]), panels: pick(["recessed", "flat"]), hollow: pick([true, false]), wall: pick([0.8, 1, 2]), lidFit: pick([0, 0.2, 0.4]) }),
    drum: () => ({ head: pick(["closed", "open", "nolid"]), hoops: pick([0, 2, 3]), ribs: pick([true, false]), bungs: pick([0, 1, 2]), wall: pick([0.8, 1.2, 2]), detail: pick(["std", "fine"]) }),
    propane: () => ({ holes: pick([0, 2, 3]), seam: pick([true, false]), notches: pick([true, false]), valve: pick([true, false]), type: pick(["strap", "clamp", "none"]), screw: pick(["M2", "M3"]), tubeD: pick([4, 6, 10]), fit: pick([0, 0.25]) }),
    traction: () => ({ pitch: pick([1.5, 2.5, 4]), perRow: pick([2, 5, 7]), slots: pick([0, 4]), pins: pick([true, false]), pinD: pick([1.5, 2.2, 3]), pinAt: pick([10, 15, 25]), pair: pick([true, false]), ramp: pick([3, 6, 10]) }),
    sparetire: () => ({ bead: pick([48.3, 55.9]), style: pick(["beadlock", "steel", "plain"]), lugs: pick([12, 20, 30]), rows: pick([1, 2, 3]), depth: pick([1, 2.5, 4]), nuts: pick([5, 6, 8]), flatBack: pick([true, false]), twoPart: pick([true, false]), fit: pick(["press", "glue"]), screwHole: pick([true, false]), holeDepth: pick([4, 8, 20]) }),
  };
  { const per = T.quick ? 12 : 200; let n = 0, good = 0;
    for (const mod of NEW) for (let q = 0; q < per; q++) { const ps = Object.keys(M[mod].presets), p = pick(ps), sc = pick([8, 10, 12, 24]), o = OPTS[mod](); n++;
      try { const m = bd(mod, p, o, { scale: sc }); if (wt(m)) good++; else T.ok(false, `5: ${mod}/${p} 1/${sc} ${JSON.stringify(o)}: open edges`); }
      catch (e) { T.ok(false, `5: ${mod}/${p} 1/${sc} ${JSON.stringify(o)}: threw ${e.message}`); } }
    T.ok(good === n, `5: ${good}/${n} random option sets build closed (${per} per item)`); }
  const fires = (label, m, lvl, re, fixLabel) => { const c = m.checks.find(x => x.lvl === lvl && re.test(x.msg)); T.ok(!!c && (!fixLabel || (c.fix && c.fix.label === fixLabel)), `5: ${label}: ${lvl}${fixLabel ? ` + ${fixLabel}` : ""}${c ? "" : " (missing: " + m.checks.map(x => x.lvl + " " + x.msg).join(" / ") + ")"}`); return c; };
  { const m = bd("cooler", "qt45", { lidPct: 10 }, { scale: 32 }); const c = fires("cooler lid under 2 mm", m, "warn", /^Lid /, "Lid 22 %"); if (c) T.ok(c.fix.apply(R.view(m.recipe)).mount.lidPct === 22, "5: cooler: the fix sets the lid to 22 %"); }
  fires("cooler hollow wall", bd("cooler", "qt45", { hollow: true, wall: 0.5 }), "bad", /Hollow wall/, "Thicken");
  fires("cooler taper", bd("cooler", "qt45", { taper: 4 }), "warn", /Taper/, "Default taper");
  fires("ammo can hollow wall", bd("ammocan", "cal50", { hollow: true, wall: 0.5 }), "bad", /Hollow wall/, "Thicken");
  fires("ammo can panels held", bd("ammocan", "cal50"), "info", /Side panels 0\.30 mm/);
  fires("drum wall", bd("drum", "g55c", { head: "nolid", wall: 0.5 }), "bad", /Open drum wall/, "Thicken");
  fires("drum hoops close", bd("drum", "g55o", {}, { scale: 10 }, { x: 584.2, y: 584.2, z: 60 }, false), "warn", /Hoops .* apart/, "Fewer hoops");
  fires("propane short shell", bd("propane", "lb20", {}, { scale: 10 }, { x: 311.15, y: 311.15, z: 200 }, false), "warn", /Straight shell/, "Preset height");
  fires("propane hand holes", bd("propane", "lb5", {}, { scale: "custom", scaleCustom: 40 }), "info", /Hand holes .* left out/);
  fires("traction tooth base", bd("traction", "full", {}, { scale: "custom", scaleCustom: 32 }), "warn", /Tooth base/, "Fewer, bigger teeth");
  fires("traction tooth base (0.6 nozzle)", bd("traction", "full", {}, { scale: 24, nozzle: 0.6 }), "warn", /Tooth base/, "Fewer, bigger teeth");
  fires("traction ramp", bd("traction", "mini", { ramp: 10 }), "warn", /Ramps/);
  fires("traction pin in slot", bd("traction", "full", {}, { scale: 10 }, { x: 1143, y: 40, z: 88.9 }, false), "bad", /pin hole runs into/, "Move the pin holes");
  fires("tire sidewall", bd("sparetire", "truck", { bead: 115 }), "bad", /sidewall is under 4 mm/, "Wheel 1.9 in");
  fires("tire lug depth", bd("sparetire", "truck", { depth: 15 }), "warn", /Lugs .* deep/, "Default depth");
  fires("tire width", bd("sparetire", "truck", {}, null, { x: 60, y: 60, z: 70 }, false), "warn", /Width .* more than the Ø/);
  fires("tire screw hole", bd("sparetire", "truck", { holeDepth: 60 }), "bad", /Screw hole .* deeper/, "Deepest that fits");
  fires("tire truck line", bd("sparetire", "c1"), "info", /^Tire Ø 106\.4 here; the truck is 120\. Use the truck\.$/, "Use the truck");
  T.ok(!bd("sparetire", "truck").checks.some(c => /the truck is/.test(c.msg)), "5: tire: no truck line at the truck's Ø");

  // 6. the details floor at 1/24
  { let all = 0, low = [];
    for (const mod of SCALED) for (const p of Object.keys(M[mod].presets)) { const m = bd(mod, p, mod === "propane" ? { type: "none" } : null, { scale: 24 });
      for (const [lab, v] of m.mod.details || []) { all++; if (v < 0.8 - 1e-6) low.push(`${mod}/${p} ${lab} ${v.toFixed(3)}`); }
      if ((m.mod.details || []).some(([, v]) => Math.abs(v - 0.8) < 1e-6)) T.ok(m.checks.some(c => /Details are at least 0\.8 mm/.test(c.msg)), `6: ${mod}/${p}: the details info line at 1/24`); }
    T.ok(!low.length && all > 0, `6: ${all} details at 1/24, every one at least 0.8 mm${low.length ? ": " + low.join(", ") : ""}`); }
  { const m = bd("ammocan", "cal50", null, { scale: 24 }), lever = m.parts.find(q => q.id === "lever"), body = m.parts.find(q => q.id === "body");
    const t = box([lever.mesh]).mx[0] - box([body.mesh]).mx[0]; T.ok(t >= 0.8 - 1e-6, `6: ammo can lever at 1/24 stands ${t.toFixed(3)} mm proud of the body (≥ 0.8)`); }

  // 7. hollow walls and the lid's fit
  for (const [mod, p, o, ax, at] of [["cooler", "qt45", { hollow: true, wall: 1.2, lidFit: 0.2 }, "x", "top"], ["ammocan", "cal50", { hollow: true, wall: 1.0, lidFit: 0.2 }, "x", "mid"], ["drum", "g55c", { head: "nolid", wall: 1.2 }, "x", "mid"]]) {
    const m = bd(mod, p, o, { scale: 10 }), body = m.parts.find(q => q.id === "body").mesh, bb = box([body]);
    const z = at === "top" ? bb.mx[2] - 0.02 : (bb.mn[2] + bb.mx[2]) / 2, h = hits(body, "x", 0, z), wall = h.length >= 4 ? Math.min(h[1] - h[0], h[h.length - 1] - h[h.length - 2]) : NaN;
    T.ok(Math.abs(wall - o.wall) < 0.03, `7: ${mod}: wall on the mesh ${wall.toFixed(3)} mm = ${o.wall} typed`);
    const plug = m.parts.find(q => q.id === "plug");
    if (plug) { const pb = box([plug.mesh]), open = h[h.length - 2] - h[1], gap = (open - pb.size[0]) / 2;
      T.ok(Math.abs(gap - o.lidFit) < 0.03, `7: ${mod}: the plug clears the opening by ${gap.toFixed(3)} mm a side (${o.lidFit} typed)`); }
    T.ok(m.print.shells.some(s => s.group !== "main") === !!plug && AS.bodyMeshes(m).length === (plug ? 2 : 1), `7: ${mod}: ${plug ? "the lid prints beside the body, split gives body + lid" : "one piece"}`);
  }

  // 8. the two-part tire
  for (const fit of ["press", "glue"]) {
    const m = bd("sparetire", "truck", { fit }), bodies = AS.bodyMeshes(m), want = fit === "press" ? -0.4 : 0.2;
    const [t, w] = ["tire", "wheel"].map(b => bodies.find(q => q.body === b)), cw = A["csg.js"].checkWatertight;
    const closed = t && w && !cw(t.mesh.idx, t.mesh.pos.length / 3).open && !cw(w.mesh.idx, w.mesh.pos.length / 3).open;
    const bt = box([t.mesh]), bw = box([w.mesh]), apart = bt.mx[0] < bw.mn[0] || bw.mx[0] < bt.mn[0] || bt.mx[1] < bw.mn[1] || bw.mx[1] < bt.mn[1];
    // measured in the model frame, mid-width: the tire's hole and the wheel's barrel along +X through the axle
    const tm = m.parts.find(q => q.id === "tire").mesh, wm = m.parts.find(q => q.id === "wheel").mesh, z = 20;
    const th = hits(tm, "x", 0, z).filter(x => x > 0), wh = hits(wm, "x", 0, z).filter(x => x > 0), gap = 2 * (th[0] - wh[wh.length - 1]);
    T.ok(closed && apart && Math.abs(gap - want) < 0.02 && Math.abs(m.mod.fit.gap - want) < 1e-9, `8: tire ${fit}: two closed bodies apart on the plate, gap ${gap.toFixed(3)} (Ø, want ${want})`);
  }
  { const m = bd("sparetire", "truck", { twoPart: false }); T.ok(AS.bodyMeshes(m).length === 1 && wt(m), "8: tire, one part: one body"); }

  // 9. names round-trip
  { let n = 0, good = 0, words = [];
    const cases = [["cooler", "qt45", {}], ["cooler", "qt45w", {}], ["cooler", "qt20", { hollow: true }], ["ammocan", "cal50", {}], ["ammocan", "cal30", { hollow: true }], ["drum", "g55c", {}], ["drum", "g55o", {}], ["drum", "g16o", { head: "nolid" }],
      ["propane", "lb20", {}], ["propane", "lb100", {}], ["traction", "full", {}], ["traction", "full", { pair: true }], ["sparetire", "truck", {}], ["sparetire", "c1", { twoPart: false }]];
    const stems = { "cooler/qt45": "cooler-45qt-1to10", "cooler/qt45w": "cooler-45qt-wheeled-1to10", "cooler/qt20": "cooler-20qt-hollow-1to10", "ammocan/cal50": "ammo-can-50cal-1to10", "ammocan/cal30": "ammo-can-30cal-hollow-1to10",
      "drum/g55c": "drum-55gal-closed-1to10", "drum/g55o": "drum-55gal-open-1to10", "drum/g16o": "drum-16gal-nolid-1to10", "propane/lb20": "propane-20lb-1to10", "propane/lb100": "propane-100lb-1to10", "traction/full": null, "sparetire/truck": "spare-tire-120.00x45.00" };
    for (const [mod, p, o] of cases) { const m = bd(mod, p, o, { scale: 10 }), fn = AS.fileName(m), nm = N.accessoryName({ atag: "A1b2c3d", stem: fn }); n++;
      const r = N.parseExportName(nm), d = N.describeTokens(r).map(x => x.join(": ")).join(" | "), st = stems[`${mod}/${p}`];
      const ok = r.ok && r.kind === "acc" && r.tokens.stem + ".stl" === fn && /Accessory tag: A1b2c3d/.test(d) && (mod === "sparetire" ? /Scale: none/.test(d) : /Scale: 1\/10/.test(d)) && (!st || fn === st + ".stl");
      if (ok) good++; else T.ok(false, `9: ${nm}: ${JSON.stringify(r.tokens)} → ${d}`); words.push(fn, d); }
    T.ok(good === n, `9: ${good}/${n} names round-trip through parseExportName() and describeTokens() (stems as the spec lists them)`);
    T.ok(!scanText(words.join(" | ")).length, "9: the names and their descriptions are clean"); }
  { const tire = N.describeTokens(N.parseExportName("A1b2c3d_spare-tire-120.00x45.00-tire.stl")).map(x => x.join(": ")).join(" | "); T.ok(/Tire: 120\.00 Ø × 45\.00 mm \(the tire only\)/.test(tire), "9: a split tire name says which part: " + tire); }

  // 10. brands
  { const words = [];
    for (const mod of NEW) { const Md = M[mod]; words.push(Md.label, Md.mountLegend, Md.moreLegend);
      for (const p of Object.keys(Md.presets)) { words.push(Md.presets[p].label); const m = bd(mod, p); words.push(AS.fileName(m), ...m.checks.map(c => c.msg + " " + (c.fix ? c.fix.label : "")), ...m.tiles.map(t => `${t.k} ${t.v} ${t.s || ""}`)); }
      for (const row of [...Md.mountRows, ...Md.moreRows, ...(Md.colorRows || [])]) words.push(row.label, row.tip || "", ...(Array.isArray(row.options) ? row.options.map(o => o[1]) : [])); }
    const h = scanText(words.join(" | ")).map(x => x.word); T.ok(!h.length, `10: no deny-listed words in the bed-gear labels, presets, rows, tips, tiles, checks or stems${h.length ? ": " + h.join(", ") : ""}`); }
};
