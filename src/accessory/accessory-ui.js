/* ============================================================================
   src/accessory/accessory-ui.js, the Accessories tab (v0.5.0; Bumper_Foldin_and_Test_Speedup_Spec.md §8).
   The standalone generator's app.js, moved into AccessoryApp's scope ($ adds the "ac-" prefix): the same four-section panel
   (Preset · Size · Mount · Scale & print) built from each item's field schema, the same checks, tiles, fixes, Undo and exports.
   What changed: the five items are sub-tabs; the parts are drawn in the shared viewport (Shell.setExtra, its own group, shown on
   this tab only) instead of the standalone viewer; Print pose and Drawing are view buttons; the recipe lives in the combined link
   (the "accessories" block) under its own tag, A + 6 hex, which leads every file name. Nothing here changes the set tag.
   ========================================================================== */
const ACC = self.__ACC;
const { APP_NAME: ACC_APP_NAME, UNITS, toUnit, fromUnit, SCALES, PRINTERS, decodeRecipe, scaleFactor, clone, defaultPrint } = ACC['kernel.js'];
const { MODULES, MODULE_KEYS, GROUPS } = ACC['modules/index.js']; // v0.22.0: GROUPS = the sub-tab rows (Bed_Gear_Accessories_Spec.md B1)
const { defaultRecipe, normalizeRecipe, applyPreset, view, fromView, setSize, sizeLimits, naturalSize, axesOf, isOld, blockDefault, keepPrintedSizes, atPresetSize, followOptions, tagForm } = ACC['recipe.js'];
const { buildModel, fileName, orientOptions, paintMeshes, bodyMeshes } = ACC['assemble.js'];
const { stlBinary, make3MF, zipStore } = ACC['export.js'];
const { drawingSVG, drillSVG } = ACC['drawing.js'];
const { sel, int, num, bool } = ACC['fields.js'];
const q = (s, r = document) => r.querySelector(s);
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'html') e.innerHTML = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
};
const getP = (o, path) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const setP = (o, path, v) => { const ks = path.split('.'); let a = o; for (let i = 0; i < ks.length - 1; i++) a = a[ks[i]]; a[ks[ks.length - 1]] = v; };
const f1 = (v) => (Math.abs(v) >= 100 ? v.toFixed(1) : v.toFixed(2));

// ---------------- state ----------------
// The fresh-page default (decision 4): the standard crawler block — 8 in two-core stretcher at its own size, PLA, the
// enclosed 256 printer, 1 copy, 6 mm apart; every other item at its own preset, and every item at the truck's scale.
// v0.15.0 (small Release D): the fresh page's scale is the truck's (Shell.truckScale(), 1/10 unless the Slider tab's Vehicle scale says
// otherwise), not 1/12, so a new design's accessories match the truck; a link or a recipe keeps its own scale
const truckScale = () => { const n = typeof Shell !== 'undefined' && Shell.truckScale ? Shell.truckScale() : 10; return [8, 10, 12, 18, 24].includes(n) ? n : 10; };
function standardRecipe() { const R = defaultRecipe('block'); R.print = Object.assign(defaultPrint(), { scale: truckScale() }); return normalizeRecipe(R); }
// v0.7.0 (UI pass §3): print-only tiles and checks are not shown
const PRINT_TILES = new Set(['Max bridge', 'Copies', 'Real size']); // v0.11.1: + Real size (D4: printed sizes only)
const printCheck = (c) => /bridge|overhang|supports?\b|\bprints?\b|printing|\bbed\b|open-frame|enclosure/i.test(c.msg || '');
// v0.36.0 (Next_Level_Roadmap_Spec.md R1.5): the checks that say a part needs supports are shown again (v0.7.0 to v0.35.1 hid them)
const needsSupport = (c) => c.lvl !== 'ok' && /needs supports\b|^Longest bridge or overhang/i.test(c.msg || '');
const supportText = (c) => String(c.msg).replace(/^(Longest bridge or overhang [\d.]+ mm) printing ([^.]*)\.$/, '$1 (printed $2): needs supports there.');
const supports = () => (state.model ? state.model.checks.filter(needsSupport).map((c) => supportText(c).replace(/\.$/, '')) : []);
const reword = (c) => Object.assign({}, c, { msg: String(c.msg || '').replace(/: thinner than the [\d.]+ mm nozzle, the slicer will drop it/, ': too thin to build').replace(/^Thickened for print:/, 'Thickened:').replace(/ min wall\./, ' minimum wall.') });
const state = { recipe: null, model: null, undo: null, view: '3d', layers: { mount: true }, queued: false, rows: [], timer: 0, booted: false };
const mod = () => state.recipe.module;
const ownHeight = () => !!MODULES[mod()].ownHeight; // v0.65.0: the roof rack's height comes from its options
const modelSize = () => !!MODULES[mod()].modelSize; // v0.11.0: the gate dome is course gear, built at the size typed
// v0.11.1 (Accessory_Printed_Size_Spec.md): the size boxes and sliders are the PRINTED size in mm. The recipe still keeps real mm
// (D7), so printed = real × pf: pf is the scale, or 1 for course gear (the gate dome, built at the size typed).
const AXES = ['x', 'y', 'z'];
const pfOf = (R, m) => (MODULES[m].modelSize ? 1 : scaleFactor(R.print));
const pf = () => pfOf(state.recipe, mod());
const scaleText = (pr) => (pr.scale === 'custom' ? '1/' + +(+pr.scaleCustom).toFixed(2) : '1/' + pr.scale);
const fmtP = (v) => String(+v.toFixed(2));

// ---------------- the four sections (as the standalone) ----------------
const size = (axis) => ({ type: 'size', axis, label: axis.toUpperCase() });
const PRESET = { id: 'head', legend: 'Preset', rows: [
  sel('preset', 'Preset', () => Object.entries(MODULES[mod()].presets).map(([k, v]) => [k, v.label]), { preset: true, tip: 'Built from a real full-size design. Changing the preset resets the size; scale and print settings stay.' }),
] };
const SIZE = { id: 'size', legend: 'Size', rows: [
  sel('print.scale', 'Scale', SCALES, { root: true, show: () => !modelSize(), tip: 'Sets the size each preset prints at (its full-size dimensions ÷ the scale). A size you have typed keeps its printed mm when you change the scale; Back to the preset size brings it back to the scale. Crawler tires run about 1.4× scale, so 1/8 is a common compromise for cargo.' }), // v0.7.0: Scale opens Size (it sets the model size); v0.11.0: not for course gear; v0.11.1: it sets the presets' printed size
  num('print.scaleCustom', 'Scale 1 /', '', 1, 100, 0.1, { root: true, show: (c) => !modelSize() && c.R.print.scale === 'custom', tip: 'A custom scale: 1/n of the real size. The presets print at it; sizes you have typed keep their printed mm.' }),
  sel('units', 'Units', [['in', 'Inches'], ['mm', 'Millimetres']], { root: true, hide: 'print', tip: 'Units for the file name of a pallet. The sizes are always printed millimetres.' }), // v0.11.1: hidden (D4), kept in the recipe
  size('x'), size('y'), { ...size('z'), show: () => !ownHeight() },
  bool('lock', 'Keep proportions', { show: () => !ownHeight(), tip: 'On: changing one size scales the other two by the same amount. Off: stretch one axis on its own.' }),
  { type: 'note', text: () => mod() === 'block' ? "Shells, webs and joints scale with the block, so the cores keep the preset's proportions." : MODULES[mod()].sizeNote ? MODULES[mod()].sizeNote : modelSize() ? 'Course gear: built at the size you type (model size), whatever the scale.' : '' },
  bool('print.thicken', 'Thicken thin parts', { root: true, show: () => !modelSize(), tip: 'Walls, shells and webs thinner than 0.8 mm (two lines at the usual 0.4) grow to it; the outside sizes stay true where they can.' }), // v0.7.0: moved here from Scale & print (it changes the walls)
  // v0.23.0 (Cargo_and_Course_Accessories_Spec.md §2.2): the cargo items' Thicken scope, shown while Thicken is on
  sel('mount.thickenScope', 'Thicken scope', [['walls', 'Walls and bars'], ['all', 'Everything']], { dflt: 'walls', show: (c) => !modelSize() && !!MODULES[mod()].thickenScope && !!c.R.print.thicken, tip: 'Walls and bars: as Thicken always has. Everything: grooves, recesses, ribs, gaps between parts and textures also grow to a size that prints (at least the min wall wide, 0.4 mm deep or proud). The outside size never changes.' }),
  { type: 'button', label: 'Back to the preset size', show: () => !MODULES[mod()].naturalFromOptions || !atPresetSize(state.recipe, mod()), // v0.23.0: a stack sized by its options shows it only once stretched
    labelFn: () => (MODULES[mod()].naturalFromOptions && !ownHeight() ? "Back to the options' size" : modelSize() ? 'Back to the preset size' : `Back to the preset size (${scaleText(state.recipe.print)})`),
    onclick: () => undoable(MODULES[mod()].naturalFromOptions && !ownHeight() ? "Reset the size to the options'." : "Reset the size to the preset's.", () => { const R = clone(state.recipe), b = R[mod()]; b.size = naturalSize(mod(), b.preset, b.mount); commit(R); }) },
] };
const PRINT = { id: 'print', legend: 'Scale & print', rows: [
  sel('print.scale', 'Scale', SCALES, { root: true, tip: 'True scale. Crawler tires run about 1.4× scale, so true-scale cargo can look small beside them; 1/8 is a common compromise.' }),
  num('print.scaleCustom', 'Scale 1 /', '', 1, 100, 0.1, { root: true, show: (c) => c.R.print.scale === 'custom' }),
  sel('print.orient', 'Orientation', () => orientOptions(mod()), { root: true, tip: 'Auto picks the orientation with the shortest bridge or overhang, so nothing needs supports.' }),
  sel('print.printer', 'Printer', Object.entries(PRINTERS).map(([k, v]) => [k, v.label]), { root: true }),
  int('print.copies', 'Copies', 1, 64, { root: true, tip: 'Copies (with their mounts) are laid out on the plate in one file.' }),
  bool('print.thicken', 'Thicken thin parts to min wall', { root: true, tip: 'Thin parts grow to the min wall; outside sizes stay true where they can.' }),
] };
const MORE = { id: 'more', legend: 'More print settings', open: false, rows: [
  num('print.nozzle', 'Nozzle', 'mm', 0.2, 1.2, 0.05, { root: true }),
  num('print.layer', 'Layer height', 'mm', 0.04, 0.6, 0.01, { root: true, tip: 'Recorded in the recipe for the slicer; it does not change the model.' }),
  num('print.minWall', 'Min wall', 'mm', 0.3, 3, 0.05, { root: true, tip: 'Thinnest wall worth printing; two lines at a 0.4 nozzle is 0.8 mm.' }),
  num('print.gapCopies', 'Copy spacing', 'mm', 1, 40, 0.5, { root: true }),
] };

// ---------------- panel ----------------
function qtip(text) { return el('button', { type: 'button', class: 'qtip', 'data-tip': text, tabindex: -1 }, '?'); }
const pathOf = (row) => (row.root ? row.k : `${mod()}.${row.k}`);
const ctx = () => ({ m: view(state.recipe), R: state.recipe, model: state.model });
function buildPanel() {
  const body = $('pbody'); body.innerHTML = ''; state.rows = [];
  const M = MODULES[mod()];
  const sets = [PRESET, SIZE, ...(M.mountRows ? [{ id: 'mount', legend: M.mountLegend || 'Mount', rows: M.mountRows }] : []),
    ...(M.moreRows ? [{ id: 'more', legend: M.moreLegend || 'More', rows: M.moreRows, open: false }] : []), // v0.22.0: the bed-gear items' Advanced options, collapsed
  ]; // v0.24.0: no Colour section (Remove_Colour_and_Material_Options_Spec.md §1) // v0.11.0: the gate dome's options are its 'Dome' section // v0.7.0: Scale & print and More print settings are hidden (UI pass §3); their values stay in the recipe
  state.sets = sets.map((fs) => {
    const f = el('fieldset', { id: 'ac-fs-' + fs.id, class: 'acfs' + (fs.open === false ? ' collapsed' : '') });
    f.append(el('legend', { onclick: () => f.classList.toggle('collapsed') }, fs.legend));
    for (const row of fs.rows) { const r = { ...row }; r.node = renderRow(r); state.rows.push(r); f.append(r.node); }
    body.append(f);
    return { fs, node: f };
  });
  for (const t of document.querySelectorAll('#ac-modTabs .tab')) t.classList.toggle('active', t.dataset.mod === mod());
}
const fieldId = (row) => 'ac-f-' + (row.type === 'size' ? 'size-' + row.axis : row.preset ? 'preset' : String(row.root ? row.k : row.k).replace(/[^A-Za-z0-9]/g, '_')); // v0.7.0: an id per field (sliders, "?" text, dimensions)
function renderRow(row) {
  if (row.type === 'button') { const b = el('button', { type: 'button', class: 'mini', onclick: row.onclick }, row.label); row.btn = b; return el('div', { class: 'row btnrow' }, b); }
  if (row.type === 'action') { // v0.22.0: an item's own tool (Use the truck), undoable like a fix
    const b = el('button', { type: 'button', class: 'mini', id: 'ac-f-act-' + row.label.replace(/[^A-Za-z0-9]/g, '_'), title: row.tip || '', onclick: () => undoable(row.msg ? row.msg() : row.label + '.', () => commit(fromView(state.recipe, mod(), row.apply(view(state.recipe))))) }, row.label);
    row.btn = b; return el('div', { class: 'row btnrow' }, b); }
  if (row.type === 'note') { row.el = el('div', { class: 'hint' }); return row.el; }
  const lab = el('label', {}, row.label, row.tip ? qtip(row.tip) : null);
  const wrap = el('div', { class: 'row' }, lab); if (row.hide) wrap.dataset.hidden = row.hide; // v0.11.1: a hidden row (?print=1 shows it)
  const ctl = el('div', { class: 'ctl' }); wrap.append(ctl);
  if (row.type === 'sel') {
    const s = el('select', { onchange: () => { const opts = typeof row.options === 'function' ? row.options(ctx()) : row.options; const o = opts.find((p) => String(p[0]) === s.value); const v = o ? o[0] : s.value; if (row.preset) pickPreset(v); else if (row.k === 'print.scale') setScale(row.k, v); else if (row.dflt != null && getP(state.recipe, pathOf(row)) === undefined) refreshPanel(); /* v0.23.0: an item without that option */ else set(pathOf(row), v); } });
    s.id = fieldId(row); row.input = s; ctl.append(s);
    if (row.dflt != null && Array.isArray(row.options)) { for (const [val, lab] of row.options) s.append(el('option', { value: val }, lab)); row.sig = row.options.map((o) => o[0] + o[1]).join('|'); s.value = String(row.dflt); } // v0.23.0: filled even while hidden
    return wrap;
  }
  if (row.type === 'bool') { const c = el('input', { type: 'checkbox', onchange: () => set(pathOf(row), c.checked) }); c.id = fieldId(row); row.input = c; lab.prepend(c); lab.classList.add('sw'); return wrap; }
  const inp = el('input', { type: 'number', min: row.min, max: row.max }); inp.id = fieldId(row);
  inp.addEventListener('change', () => {
    let v = parseFloat(inp.value); if (!Number.isFinite(v)) return refreshPanel();
    if (row.type === 'size') { const p = Math.max(0.1, v), k = pf(), mm = p / k; // v0.11.1: typed in printed mm (D1), stored as real mm (D7); no limits but a 0.1 mm floor (D5)
      if (p !== v) inp.value = p; // the floor, shown in the box (which still has the focus)
      if (Math.abs(p - +(state.recipe[mod()].size[row.axis] * k).toFixed(2)) < 1e-6) return refreshPanel(); // a blur after an edit: nothing new
      const go = () => commit(setSize(state.recipe, mod(), row.axis, mm));
      return state.recipe[mod()].lock ? undoable('Scaled all three sizes (Keep proportions).', go) : go(); }
    if (row.type === 'int') v = Math.round(v);
    if (row.min != null) v = Math.max(row.min, v); if (row.max != null) v = Math.min(row.max, v);
    if (row.k === 'print.scaleCustom') return setScale(row.k, v); // v0.11.1
    set(pathOf(row), v);
  });
  row.input = inp; ctl.append(inp);
  if (row.type === 'size') { row.lab = lab; row.unitEl = el('span', { class: 'unit' }); ctl.append(row.unitEl); } // v0.11.1: no grey real-size readout (D4)
  else if (row.unit) ctl.append(el('span', { class: 'unit' }, row.unit));
  return wrap;
}
function refreshPanel() {
  const R = state.recipe, k = pf(), c = ctx(), b = R[mod()];
  const ax = axesOf(mod(), b.preset), lim = sizeLimits(mod(), b.preset, b.mount);
  for (const { fs, node } of state.sets) node.hidden = fs.show ? !fs.show(c) : false;
  for (const row of state.rows) {
    if (row.type === 'note') { const t = row.text(); row.el.textContent = t; row.el.hidden = !t; continue; }
    const vis = !row.show || row.show(c);
    row.node.hidden = !vis;
    if (row.type === 'button' && row.labelFn && vis) row.btn.textContent = row.labelFn();
    if (!vis || row.type === 'button' || row.type === 'action') continue;
    if (row.type === 'size') {
      const a = row.axis, v = b.size[a], linked = (ax.links || []).find((p) => p.includes(a));
      row.lab.firstChild.textContent = ax[a];
      row.lab.title = linked ? `Linked with ${linked.filter((p) => p !== a)[0].toUpperCase()} (round)` : '';
      // v0.11.1: printed mm (D1); the slider runs 0.25×–4× the preset's printed size, widened to take the current size; the box takes any size ≥ 0.1 (D5)
      const pv = +(v * k).toFixed(2), smin = Math.min(+(lim[a][0] * k).toFixed(2), pv), smax = Math.max(+(lim[a][1] * k).toFixed(2), pv);
      if (document.activeElement !== row.input) row.input.value = pv;
      row.input.setAttribute('data-smin', smin); row.input.setAttribute('data-smax', smax);
      row.input.step = 0.1; row.input.min = 0.1; row.input.removeAttribute('max');
      row.unitEl.textContent = 'mm' + (linked ? ' ⛓' : '');
      continue;
    }
    const v = row.preset ? b.preset : getP(R, pathOf(row)) ?? row.dflt; // v0.23.0: a row an older item doesn't have (Thicken scope) shows its default
    if (row.type === 'sel') {
      const opts = typeof row.options === 'function' ? row.options(c) : row.options;
      const sig = opts.map((o) => o[0] + o[1]).join('|');
      if (row.sig !== sig) { row.input.innerHTML = ''; for (const [val, lab] of opts) row.input.append(el('option', { value: val }, lab)); row.sig = sig; }
      row.input.value = String(v);
    } else if (row.type === 'bool') row.input.checked = !!v;
    else { if (document.activeElement !== row.input) row.input.value = typeof v === 'number' ? +v.toFixed(row.step && row.step < 1 ? 2 : 0) : v; if (row.step) row.input.step = row.step; }
  }
  $('atag').textContent = atag();
}

function set(path, v) { const R = clone(state.recipe); setP(R, path, v); commit(R); }
// v0.11.1 (D3): a scale change moves the items still at their preset size (as before); every item whose size was changed keeps
// its printed mm (its real size is rewritten by s0 / s1). Course gear has no scale. One Undo for the scale and the sizes.
function setScale(path, v) {
  const R0 = state.recipe, R1 = clone(R0); setP(R1, path, v);
  const { R, kept } = keepPrintedSizes(R0, R1);
  if (!kept.length) return commit(R);
  const cur = kept.includes(R.module), b = R0[R.module], s0 = scaleFactor(R0.print);
  const msg = cur ? `Kept your printed size (${AXES.map((a) => fmtP(b.size[a] * s0)).join(' × ')} mm) at ${scaleText(R.print)}.` + (kept.length > 1 ? ' The other sized items kept theirs too.' : '')
    : `Kept the printed sizes you typed (${kept.map((m) => MODULES[m].label.toLowerCase()).join(', ')}) at ${scaleText(R.print)}.`;
  undoable(msg, () => commit(R));
}
function commit(R) { state.recipe = normalizeRecipe(followOptions(state.recipe, R)); schedule(); } // v0.23.0: an option that changes a stack's size keeps its stretch (spec §2.1)
// v0.5.2: an action the tab's message line can undo, the same Undo as the other tabs (the shell keeps the state before it, until the next edit)
function undoable(msg, fn) {
  const S = typeof Shell !== 'undefined' && Shell.snapshot ? Shell : null, pre = S ? S.snapshot() : null;
  state.quiet = true; fn(); if (S) S.offerUndo('accessories', msg, pre);
}
function pickPreset(key) { const P = MODULES[mod()].presets[key]; undoable(`Applied the ${P ? P.label : key} preset.`, () => commit(applyPreset(state.recipe, mod(), key))); }
function switchModule(m) { if (m === mod()) return; const R = clone(state.recipe); R.module = m; if (!R[m]) { R[m] = blockDefault(m, MODULES[m].defaultPreset); /* v0.11.0: an optional item's block */
    if (MODULES[m].truckTireD) { const D = MODULES[m].truckTireD(); if (Math.abs(D - R[m].size.x) > 0.005) R[m].size = Object.assign({}, R[m].size, { x: D, y: D }); } } /* v0.22.0: a fresh spare tire opens at the truck's tire Ø */ R.units = MODULES[m].presets[R[m].preset]?.units || R.units; state.recipe = normalizeRecipe(R); buildPanel(); schedule(); fitSoon = true; }
let fitSoon = true;
function schedule() { refreshPanel(); if (state.queued) return; state.queued = true; $('busy').hidden = false; state.timer = setTimeout(() => { state.queued = false; state.timer = 0; rebuild(); $('busy').hidden = true; }, 16); }

// ---------------- build + the shared viewport ----------------
const hexN = (c) => parseInt(String(c || '#999999').replace('#', ''), 16);
function soup(m) { const I = m.idx, P = m.pos, o = new Float32Array(I.length * 3); for (let t = 0; t < I.length; t++) { o[3 * t] = P[3 * I[t]]; o[3 * t + 1] = P[3 * I[t] + 1]; o[3 * t + 2] = P[3 * I[t] + 2]; } return o; }
function rebuild() {
  try { state.model = buildModel(state.recipe); }
  catch (e) { console.error(e); toast('Build failed: ' + e.message, 'bad'); return; }
  drawScene(); renderDock(); refreshPanel(); if (state.view === 'drawing') renderDrawing();
  if (state.booted && typeof Shell !== 'undefined') { if (state.quiet) Shell.persistQuiet(); else Shell.persistSoon(); state.quiet = false; if (Shell.onAccessoryUpdate) Shell.onAccessoryUpdate(); }
}
function drawScene() {
  if (!state.model || typeof Shell === 'undefined' || !Shell.setExtra) return;
  const m = state.model, bad = new Set(m.checks.filter((c) => c.lvl === 'bad' && c.parts).flatMap((c) => c.parts)), list = [];
  if (state.view === 'pose') for (const pm of paintMeshes(m)) list.push({ pos: soup(pm.mesh), color: hexN(pm.color), part: 'print:' + pm.paint });
  else for (const p of m.parts) if (!p.loose && (state.layers.mount || p.group !== 'mount')) list.push({ pos: soup(p.mesh), color: bad.has(p.id) ? 0xE0604B : hexN((m.paints[p.paint] || {}).color), part: p.id });
  Shell.setExtra('accessories', list, { place: null });
  if (fitSoon) { fitSoon = false; Shell.refitExtra && Shell.refitExtra('accessories'); }
}

// ---------------- dock ----------------
function renderDock() {
  const m = state.model;
  $('grid').replaceChildren(...m.tiles.filter((t) => !PRINT_TILES.has(t.k)).map((t) => el('div', { class: 'm ' + (t.cls || '') }, el('div', { class: 'k' }, t.k), el('div', { class: 'v' }, t.v, t.u ? el('span', { class: 'u' }, t.u) : null), t.s ? el('div', { class: 's' }, t.s) : null)));
  const order = { bad: 0, warn: 1, info: 2, ok: 3 }, ic = { ok: '✓', info: 'i', warn: '!', bad: '✕' };
  const list = m.checks.filter((c) => needsSupport(c) || !printCheck(c)).map((c) => (needsSupport(c) ? { ...c, lvl: 'info', msg: supportText(c) } : reword(c))).sort((a, b) => order[a.lvl] - order[b.lvl]);
  $('checks').replaceChildren(...list.map((c) => el('div', { class: 'chk ' + c.lvl }, el('span', { class: 'ic' }, ic[c.lvl]), el('span', { class: 'tx' }, c.msg),
    c.fix ? el('button', { type: 'button', class: 'mini fix', onclick: () => undoable(`Fixed: ${c.fix.label.toLowerCase()}.`, () => commit(fromView(state.recipe, mod(), c.fix.apply(view(state.recipe))))) }, c.fix.label) : null)));
  const nb = list.filter((c) => c.lvl === 'bad').length, nw = list.filter((c) => c.lvl === 'warn').length, x = m.metrics;
  const note = $('note'); note.className = nb ? 'bad' : nw ? 'warn' : '';
  const pieces = new Set(m.print.shells.map((p) => p.group)).size;
  // v0.31.0 (Unslop spec D1): the note is the part summary; the status chip carries ready / warnings / problems
  const P = m.mod.title ? { label: m.mod.title } : MODULES[mod()].presets[state.recipe[mod()].preset]; // v0.65.0: a roof rack names what it is now, not the preset it started from
  note.textContent = dockNote([MODULES[mod()].label, P ? P.label : 'custom size', pieces > 1 ? `${pieces} pieces` : 'one piece']);
  $('buildTime').textContent = '';
  $('fileName').textContent = name('stl');
  const used = new Set(m.parts.filter((p) => !p.loose).map((p) => p.paint));
  $('legend').replaceChildren(...Object.entries(m.paints).filter(([k]) => used.has(k)).map(([, v]) => el('span', {}, el('i', { style: `background:${v.color}` }), v.label)), el('span', {}, el('i', { style: 'background:#E0604B' }), 'Problem'));
}

// ---------------- drawing ----------------
function renderDrawing() {
  if (!state.model) return;
  const P = MODULES[mod()].presets[state.recipe[mod()].preset];
  state.svg = drawingSVG(state.model, { mount: state.layers.mount, title: state.model.mod.title || (P ? P.label : 'custom') });
  $('drawHost').innerHTML = state.svg;
  $('printDrawBtn').textContent = state.model.mod.drill ? 'Print drill template' : 'Print 1:1';
}
function setView(v) {
  state.view = v; for (const b of document.querySelectorAll('#ac-viewSw button')) b.classList.toggle('active', b.dataset.v === v);
  $('drawWrap').hidden = v !== 'drawing';
  if (v === 'drawing') renderDrawing(); else { fitSoon = true; drawScene(); }
}

// ---------------- names, exports, recipes ----------------
// v0.24.0: the tag hashes tagForm(recipe), which puts the retired colour and material keys back at their v0.23.0 defaults
const canonAtag = (R) => 'A' + setTag(tagForm(R)).slice(1);
const atag = () => canonAtag(state.recipe);
const name = (ext) => accessoryName({ atag: atag(), stem: fileName(state.model, ext) });
const header = (nm) => `${nm.replace(/\.(stl|3mf)$/, '')} RSSD v${APP_VERSION}`;
function stlOf(mesh, nm) { const b = stlBinary(mesh, ''); const h = header(nm).replace(/[^\x20-\x7e]/g, '').slice(0, 79); for (let i = 0; i < 80; i++) b[i] = i < h.length ? h.charCodeAt(i) : 0; return b; }
function download(nm, data, type) { return Shell.download(data, nm, type); } // v0.13.0: the page's one download
function badNote() { const n = state.model.checks.filter((c) => c.lvl === 'bad').length; return n ? `, but ${n} check${n > 1 ? 's' : ''} still fail` : ''; }
// every export file for the current item (the set ZIP takes the STL and 3MF)
function files(namesOnly) {
  const m = state.model; if (!m) return [];
  const sn = name('stl'), tn = name('3mf');
  return [{ name: sn, data: namesOnly ? null : stlOf(m.print, sn), part: 'accessory', kind: 'stl', grams: m.metrics.grams },
    { name: tn, data: namesOnly ? null : make3MF(paintMeshes(m).map((p) => ({ name: p.label, mesh: p.mesh, color: p.color })), m.recipe, tn.replace(/\.3mf$/, '')), part: 'accessory', kind: '3mf' }];
}
function exportFile(kind) {
  const m = state.model; if (!m) return null;
  if (kind === 'stl') { const f = files()[0]; download(f.name, f.data, 'model/stl'); toast(`Exported ${f.name}${badNote()}.`, badNote() ? 'warn' : ''); return f.name; }
  if (kind === '3mf') { const f = files()[1]; download(f.name, f.data, 'model/3mf'); toast(`Exported ${f.name}: one colored part per paint${badNote()}.`); return f.name; }
  if (kind === 'split' && bodyMeshes(m).length > 1) { const stem = name('stl').replace(/\.stl$/, ''); // v0.22.0: an item in two bodies (the two-part tire, a hollow item and its lid): one STL per body
    const fs = bodyMeshes(m).map((p) => { const nm = `${stem}-${p.body}.stl`; return { name: nm, data: stlOf(p.mesh, nm) }; });
    download(`${stem}_by-part.zip`, zipStore(fs), 'application/zip'); toast(`Exported ${fs.length} STLs, one per part (${fs.map((f) => f.name.replace(/^.*-(\w+)\.stl$/, '$1')).join(', ')}), as they lie on the plate.`); return `${stem}_by-part.zip`; }
  if (kind === 'split') { const stem = name('stl').replace(/\.stl$/, '');
    const fs = paintMeshes(m).map((p) => { const nm = `${stem}_${p.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.stl`; return { name: nm, data: stlOf(p.mesh, nm) }; });
    download(`${stem}_by-color.zip`, zipStore(fs), 'application/zip'); toast(`Exported ${fs.length} STLs on one origin (load them as one multi-part object).`); return `${stem}_by-color.zip`; }
  if (kind === 'recipe') { const nm = name('stl').replace(/\.stl$/, '.json'); download(nm, JSON.stringify({ app: APP_NAME, version: APP_VERSION, accessoryTag: atag(), recipe: state.recipe }, null, 1), 'application/json'); return nm; }
  if (kind === 'svg') { if (!state.svg) renderDrawing(); return download(name('stl').replace(/\.stl$/, '-drawing.svg'), state.svg, 'image/svg+xml'); }
  return null;
}
function bomLines() {
  const m = state.model; if (!m) return [];
  const P = m.mod.title ? { label: m.mod.title } : MODULES[mod()].presets[state.recipe[mod()].preset], x = m.metrics;
  if (MODULES[mod()].group === 'bed') { // v0.22.0: the bed-gear items give their own size (not their fittings) and their own notes
    const sz = (m.mod.measured || x.size).map((v) => v * (modelSize() ? 1 : scaleFactor(state.recipe.print)));
    return [`  ${MODULES[mod()].label}, ${P ? P.label : 'custom'}: prints at ${f1(sz[0])} × ${f1(sz[1])} × ${f1(sz[2])} mm ${ownHeight() ? '(no scale, built at the size typed)' : modelSize() ? '(course gear style: no scale, built at the size typed)' : atPresetSize(state.recipe, mod()) ? `(preset size at ${scaleText(state.recipe.print)})` : '(size typed)'} — accessory ${atag()}`, // file text: keeps its dash (exports stay byte-identical)
      `      ${name('stl')} (+ .3mf with paint colors${bodyMeshes(m).length > 1 ? '; Split STLs gives one file per part' : ''})`, ...(m.mod.bom || []).map((t) => `      ${t}`)]; }
  return [`  ${MODULES[mod()].label}: ${P ? P.label : 'custom'} — accessory ${atag()}`, `      ${name('stl')} (+ .3mf with paint colors)`, // file text: keeps its dash (exports stay byte-identical)
    `      Prints at ${f1(x.size[0])} × ${f1(x.size[1])} × ${f1(x.size[2])} mm ${modelSize() ? '(course gear, no scale)' : atPresetSize(state.recipe, mod()) ? `(preset size at ${scaleText(state.recipe.print)})` : '(size typed)'}`]; // v0.11.1: the printed size
}
function toast(msg, cls = '') { const t = $('toast'); t.textContent = msg; t.className = 'show ' + cls; clearTimeout(toast.t); toast.t = setTimeout(() => { t.className = ''; }, 4200); }

// ---------------- state in and out ----------------
const getState = () => clone(state.recipe);
// a recipe from the combined link, a standalone link (v1, v2, v3) or a recipe file; returns a note for older designs
function applyRecipe(r, quiet) {
  let note = null; if (isOld(r)) note = 'Opened an older design: construction detail now comes from the preset, and the size was kept.';
  const m0 = state.recipe ? mod() : null;
  state.recipe = normalizeRecipe(r); fitSoon = true;
  if (state.booted) { if (mod() !== m0) buildPanel(); state.quiet = true; schedule(); if (note && !quiet) setTimeout(() => toast(note, 'warn'), 300); }
  return note;
}
// a standalone link's #cfg= payload is URL-safe base64 of the recipe JSON
function decodeLegacy(s) { try { const o = decodeRecipe(s); return looksLikeRecipe(o) ? o : null; } catch (e) { return null; } }
const looksLikeRecipe = (o) => !!o && typeof o === 'object' && !Array.isArray(o) && (('module' in o && 'print' in o) || !!o.pal || (o.v === 1 && 'preset' in o));

function wire() {
  $('ver').textContent = 'v' + APP_VERSION;
  // v0.22.0 (Bed_Gear_Accessories_Spec.md B1): labelled rows of sub-tabs (the recipe's keys are unchanged); v0.23.0: three rows, Bed gear · Loads · Course (Cargo_and_Course_Accessories_Spec.md C1)
  $('modTabs').replaceChildren(...GROUPS.map((g) => el('div', { class: 'acGrp', role: 'presentation' }, el('span', { class: 'acGrpName' }, g.label),
    el('div', { class: 'tabs acGrpBtns' }, ...g.keys.map((k) => el('button', { type: 'button', class: 'tab', 'data-mod': k, onclick: () => switchModule(k) }, MODULES[k].label))))));
  for (const b of document.querySelectorAll('#ac-viewSw button')) b.addEventListener('click', () => setView(b.dataset.v));
  $('lyMount').addEventListener('change', () => { state.layers.mount = $('lyMount').checked; drawScene(); if (state.view === 'drawing') renderDrawing(); });
  $('printDrawBtn').addEventListener('click', () => { if (!state.svg) return; const T = drillSVG(state.model); // v0.65.0: a roof rack prints its drill template alone, on one sheet
    const w = window.open('', '_blank'); if (!w) return toast('Allow pop-ups to print the drawing.', 'warn'); w.document.write(`<!doctype html><title>Drawing</title><style>@page{margin:10mm${T ? `;size:${T.page}` : ''}}body{margin:0}</style>${T ? T.svg : state.svg}<script>onload=()=>print()<\/script>`); w.document.close(); });
  $('dlSvgBtn').addEventListener('click', () => exportFile('svg'));
  $('dl').addEventListener('click', () => exportFile('stl'));
  $('dl3mf').addEventListener('click', () => exportFile('3mf'));
  $('dlSplit').addEventListener('click', () => exportFile('split'));
  $('saveLink').addEventListener('click', () => Shell.copyLink($('saveLink'), 'Copy link to this build'));
  // v0.5.2: Export JSON / Import JSON… go through the shell (wireJson), as on the other tabs
  $('reset').addEventListener('click', () => undoable(`Reset the ${MODULES[mod()].label.toLowerCase()} to its default (the other items keep theirs).`, () => {
    const R = clone(state.recipe), d = standardRecipe(); d[mod()] = d[mod()] || blockDefault(mod(), MODULES[mod()].defaultPreset); /* v0.11.0 */ R[mod()] = d[mod()]; R.print = d.print; R.units = MODULES[mod()].presets[d[mod()].preset].units || d.units; state.recipe = normalizeRecipe(R); fitSoon = true; schedule(); }));
  $('inZip').addEventListener('change', () => { if (Shell.setInc) Shell.setInc('accessories', $('inZip').checked); });
  const pop = document.getElementById('as-qtipPop');
  if (pop) {
    $('app').addEventListener('mouseover', (e) => { const b = e.target.closest('.qtip'); if (!b) return; pop.textContent = b.dataset.tip; const rc = b.getBoundingClientRect(); pop.style.left = Math.min(window.innerWidth - 300, rc.right + 8) + 'px'; pop.style.top = rc.top - 4 + 'px'; pop.classList.add('show'); });
    $('app').addEventListener('mouseout', (e) => { if (e.target.closest('.qtip')) pop.classList.remove('show'); });
  }
}
function boot(recipe) {
  wire();
  state.recipe = recipe && looksLikeRecipe(recipe) ? normalizeRecipe(recipe) : standardRecipe();
  buildPanel(); state.booted = true;
  if (recipe && isOld(recipe)) setTimeout(() => toast('Opened an older design: construction detail now comes from the preset, and the size was kept.', 'warn'), 400);
  try { state.model = buildModel(state.recipe); renderDock(); drawScene(); } catch (e) { console.error(e); }
  refreshPanel();
}
