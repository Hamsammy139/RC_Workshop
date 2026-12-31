// ---- recipe.js ----
self.__ACC['recipe.js'] = (function () {
'use strict';
// recipe.js — recipe v3 (simplify §2.3): { v, module, units, print, <module>: { preset, size: {x, y, z}, lock, mount? } }.
// Construction detail lives in the presets; a block only says which preset, how big (real mm, overall) and how it
// mounts. v1 (pallet fields at the root) and v2 (full detail per module) load as their preset plus a measured size.
const { RECIPE_VERSION, UNITS, PRINTERS, defaultPrint, clone, scaleFactor } = self.__ACC['kernel.js'];
const { MODULES, MODULE_KEYS } = self.__ACC['modules/index.js'];
const SIZE_MIN = 0.25, SIZE_MAX = 4; // v0.11.1 of the combined designer: the slider's travel only (Accessory_Printed_Size_Spec.md D5: no size limits)
const AX = ['x', 'y', 'z'];
const r2 = (v) => Math.round(v * 100) / 100;

// ---------- natural (preset) size ----------
const cache = new Map();
// v0.23.0 (Cargo_and_Course_Accessories_Spec.md §2.1): a module with naturalFromOptions (the lumber stack, the ladder) takes its
// natural size from its options too, so naturalSize takes the block's mount; every other module ignores it (one size per preset).
function naturalSize(mod, preset, mount) {
  const M = MODULES[mod];
  if (M.naturalFromOptions && mount) { const n = M.natural(M.presets[preset].data, mount); return { x: r2(n[0]), y: r2(n[1]), z: r2(n[2]) }; }
  const key = `${mod}/${preset}`; if (cache.has(key)) return { ...cache.get(key) };
  const data = M.presets[preset].data;
  let n = M.natural ? M.natural(data) : null;
  if (!n) n = M.build({ preset, data, size: null, lock: true, mount: M.mountDefault ? M.mountDefault(data) : undefined, units: 'mm', print: defaultPrint() }, { s: 0.1 }).natural;
  const out = { x: r2(n[0]), y: r2(n[1]), z: r2(n[2]) }; cache.set(key, out); return { ...out };
}
function sizeLimits(mod, preset, mount) { const n = naturalSize(mod, preset, mount); return Object.fromEntries(AX.map((a) => [a, [r2(n[a] * SIZE_MIN), r2(n[a] * SIZE_MAX)]])); }
const axesOf = (mod, preset) => MODULES[mod].axes(MODULES[mod].presets[preset].data);

function blockDefault(mod, preset) {
  const M = MODULES[mod]; preset = M.presets[preset] ? preset : M.defaultPreset;
  const b = { preset, size: naturalSize(mod, preset), lock: !M.ownHeight }; // v0.65.0: no Keep proportions on an item whose height comes from its options
  if (M.mountDefault) b.mount = M.mountDefault(M.presets[preset].data);
  return b;
}
function defaultRecipe(module = 'pallet') {
  const M = MODULES[module], R = { v: RECIPE_VERSION, module, units: M.presets[M.defaultPreset].units || 'in', print: defaultPrint() };
  for (const k of MODULE_KEYS) if (!MODULES[k].optional || k === module) R[k] = blockDefault(k, MODULES[k].defaultPreset); // v0.11.0: an optional item (the gate dome) only while it is shown
  return R;
}

function walk(def, src) {
  if (src == null || typeof src !== typeof def || Array.isArray(def) !== Array.isArray(src)) return def;
  if (Array.isArray(def)) return src.map(Number).filter(Number.isFinite);
  if (typeof def !== 'object' || def === null) return typeof def === 'number' && !Number.isFinite(src) ? def : src;
  const o = {}; for (const k of Object.keys(def)) o[k] = walk(def[k], src[k]); return o;
}
// A size: any positive number (v0.11.1 of the combined designer: no limits, D5), with linked axes equal (round items).
function clampSize(mod, preset, size, mount) {
  const out = {};
  for (const a of AX) { const v = Number(size && size[a]); out[a] = Math.max(0.01, r2(Number.isFinite(v) && v > 0 ? v : naturalSize(mod, preset, mount)[a])); }
  for (const [a, b] of axesOf(mod, preset).links || []) out[b] = out[a];
  return out;
}

// ---------- migration: v2 detail block → preset + measured size ----------
function fromV2(mod, b) {
  const M = MODULES[mod], preset = M.presets[b.preset] ? b.preset : M.defaultPreset, pd = M.presets[preset].data, n = naturalSize(mod, preset);
  const out = { preset, lock: true };
  if (mod === 'pallet' && b.pal) out.size = { x: b.pal.L, y: b.pal.W, z: (b.pal.faces === 'single' ? 0 : (b.bot || {}).t || 0) + ((b.str || {}).h || 0) + ((b.top || {}).t || 0) };
  else if (mod === 'extinguisher' && b.cyl) out.size = (b.style || pd.style) === 'vintage' ? { x: b.cyl.h, y: b.cyl.d, z: b.cyl.d } : { x: b.cyl.d, y: b.cyl.d, z: b.cyl.h };
  else if (mod === 'gascan' && b.body) { const pb = pd.body, g2 = pd.style === 'g2'; out.size = { x: n.x * (b.body.l / pb.l), y: n.y * (g2 ? b.body.l / pb.l : b.body.w / pb.w), z: n.z * (b.body.h / pb.h) }; }
  else out.size = n;
  if (M.mountDefault) { out.mount = { ...M.mountDefault(pd), ...(b.mount || {}) }; if (mod === 'gascan' && b.m2 && b.m2.packs) out.mount.packs = b.m2.packs; }
  return out;
}
const isOld = (r) => !!r && typeof r === 'object' && (r.v || 0) < 3 && (!!r.pal || !!r.pallet || r.v === 1 || r.v === 2);

function normalizeRecipe(r) {
  if (!r || typeof r !== 'object') return defaultRecipe();
  r = clone(r);
  if (!r.pallet && (r.pal || r.v === 1)) r.pallet = { preset: r.preset, pal: r.pal, top: r.top, bot: r.bot, str: r.str }; // v1
  if ((r.v || 0) < 3) for (const k of MODULE_KEYS) if (r[k] && typeof r[k] === 'object' && !r[k].size) r[k] = fromV2(k, r[k]);
  const module = MODULES[r.module] ? r.module : 'pallet', d = defaultRecipe(module);
  const out = { v: RECIPE_VERSION, module, units: UNITS[r.units] ? r.units : d.units, print: walk(d.print, r.print) }; // (v0.24.0: drops an old print.material)
  if (r.print && r.print.scale === 'custom') out.print.scale = 'custom';
  if (!PRINTERS[out.print.printer]) out.print.printer = 'enc256';
  for (const k of MODULE_KEYS) {
    const M = MODULES[k], src = r[k] && typeof r[k] === 'object' ? r[k] : {};
    const preset = M.presets[src.preset] ? src.preset : M.defaultPreset, base = blockDefault(k, preset);
    const b = { preset, size: null, lock: typeof src.lock === 'boolean' ? src.lock : true };
    if (M.mountDefault) b.mount = walk(M.mountExtra ? { ...base.mount, ...M.mountExtra(src.mount) } : base.mount, src.mount); /* v0.71.0: an option's own keys are kept only while it is chosen, so older designs keep their JSON and tag */ // v0.24.0: walk keeps only the defaults' keys, so old c_* / color keys drop here
    b.size = src.size ? clampSize(k, preset, src.size, b.mount) : M.naturalFromOptions ? naturalSize(k, preset, b.mount) : base.size; // v0.23.0: a stack's size follows its options
    if (M.ownHeight) { b.lock = false; b.size.z = naturalSize(k, preset, b.mount).z; } // v0.65.0: the roof rack's height is its options', whatever a file says
    if (M.mountDefault) { const mt = b.mount; delete b.mount; b.mount = mt; } // the block's keys keep their order (preset, size, lock, mount)
    // v0.11.0 of the combined designer: an optional item (the gate dome) is kept only while it is the item shown or it differs
    // from its default, so a recipe saved before it existed keeps its exact JSON (and its accessory tag and 3MF)
    if (M.optional && k !== module && (!r[k] || JSON.stringify(b) === JSON.stringify(blockDefault(k, M.defaultPreset)))) continue;
    out[k] = b;
  }
  return out;
}
function applyPreset(R, mod, key) {
  const M = MODULES[mod], p = M.presets[key]; if (!p) return R;
  const out = clone(R), old = R[mod];
  out[mod] = blockDefault(mod, key); out[mod].lock = old.lock;
  if (out[mod].mount && old.mount) { out[mod].mount.screw = old.mount.screw; out[mod].mount.fit = old.mount.fit; if (old.mount.tubeD) out[mod].mount.tubeD = old.mount.tubeD; }
  if (p.units) out.units = p.units;
  return out;
}
// One axis typed: with keep-proportions every axis follows by the same factor (held inside the limits);
// otherwise only that axis (and any axis linked to it) changes.
function setSize(R, mod, axis, value) {
  const out = clone(R), b = out[mod], cur = b.size;
  if (b.lock) {
    const f = value / cur[axis]; // v0.11.1: no limits to hold it in (D5)
    b.size = Object.fromEntries(AX.map((a) => [a, cur[a] * f]));
  } else {
    b.size = { ...cur, [axis]: value };
    for (const pair of axesOf(mod, b.preset).links || []) if (pair.includes(axis)) for (const a of pair) b.size[a] = value;
  }
  b.size = clampSize(mod, b.preset, b.size);
  return out;
}
// v0.11.1 of the combined designer (Accessory_Printed_Size_Spec.md D3): after a scale change (R0 → R, only print differs), every
// item whose size was changed from its preset's keeps its printed mm (real size × s0 / s1); an item at its preset size, and course
// gear (modelSize, no scale), are left alone. Returns { R, kept: [module keys] }.
const atPresetSize = (R, mod) => { const b = R[mod]; if (!b || !b.size) return true; const n = naturalSize(mod, b.preset, b.mount); return AX.every((a) => Math.abs(b.size[a] - n[a]) <= 0.01); };
function keepPrintedSizes(R0, R1) {
  const R = clone(R1), s0 = scaleFactor(R0.print), s1 = scaleFactor(R.print), kept = [];
  if (!(s1 > 0) || Math.abs(s0 - s1) < 1e-12) return { R, kept };
  for (const k of MODULE_KEYS) {
    if (!R0[k] || !R[k] || MODULES[k].modelSize || atPresetSize(R0, k)) continue;
    R[k].size = Object.fromEntries(AX.map((a) => [a, R0[k].size[a] * s0 / s1])); kept.push(k);
  }
  return { R, kept };
}
const atLimit = (R, mod) => { const b = R[mod], lim = sizeLimits(mod, b.preset, b.mount); return AX.filter((a) => b.size[a] <= lim[a][0] + 0.01 || b.size[a] >= lim[a][1] - 0.01); };
const view = (R, mod = R.module) => { const b = R[mod], M = MODULES[mod]; return { preset: b.preset, data: clone(M.presets[b.preset].data), size: { ...b.size }, lock: b.lock, mount: b.mount ? clone(b.mount) : undefined, units: R.units, print: clone(R.print) }; };
function fromView(R, mod, v) {
  const out = clone(R), b = out[mod];
  b.preset = v.preset; b.size = v.size ? clampSize(mod, v.preset, v.size, v.mount) : naturalSize(mod, v.preset, v.mount); b.lock = v.lock;
  if (v.mount) b.mount = clone(v.mount);
  out.units = v.units; out.print = clone(v.print);
  return normalizeRecipe(out);
}

// v0.23.0 (spec §2.1): after an option change on a module whose size comes from its options (R0 → R1, the same preset, the mount
// changed), the stretch factors are kept: the stored size is rescaled by the new natural ÷ the old on each axis. Anything else: R1.
function followOptions(R0, R1) {
  const mod = R1 && R1.module, M = MODULES[mod]; if (!M || !M.naturalFromOptions || !R0 || !R0[mod] || !R1[mod]) return R1;
  const a = R0[mod], b = R1[mod]; if (a.preset !== b.preset || JSON.stringify(a.mount) === JSON.stringify(b.mount) || JSON.stringify(a.size) !== JSON.stringify(b.size)) return R1;
  const n0 = naturalSize(mod, a.preset, a.mount), n1 = naturalSize(mod, b.preset, b.mount), out = clone(R1);
  out[mod].size = Object.fromEntries(AX.map((x) => [x, n0[x] > 0 ? a.size[x] * n1[x] / n0[x] : n1[x]]));
  for (const x of AX) if (Math.abs(a.size[x] - n0[x]) <= 0.01) out[mod].size[x] = n1[x]; // an axis at the options' size stays exactly at it
  return out;
}
// v0.24.0 (Remove_Colour_and_Material_Options_Spec.md §9): the colour and material keys are gone from the recipe, but the tag
// still hashes them at their v0.23.0 defaults, so every accessory keeps its tag (a colour that was changed counts as the default).
function tagForm(R) {
  const T = JSON.parse(JSON.stringify(R));
  if (T.print) T.print.material = 'PLA';
  for (const k of MODULE_KEYS) { const b = T[k], M = MODULES[k];
    if (b && b.mount && M.legacyMount && M.presets[b.preset]) Object.assign(b.mount, M.legacyMount(M.presets[b.preset].data)); }
  return T;
}
return { tagForm, followOptions, keepPrintedSizes, atPresetSize, naturalSize, sizeLimits, blockDefault, defaultRecipe, clampSize, normalizeRecipe, applyPreset, setSize, fromView, SIZE_MIN, axesOf, isOld, atLimit, view };
})();

