// ---- app.js ----
self.__ACC['app.js'] = (function () {
'use strict';
// app.js — UI shell: module tabs, panel (module field schema + shared print fields), 3D view, Drawing tab,
// metrics + checks dock, exports (STL, colored 3MF, split-by-color STLs), links and recipes.
const { Viewer, featureEdges } = self.__ACC['viewer.js'];
const { APP_NAME, APP_VERSION, UNITS, toUnit, fromUnit, SCALES, PRINTERS, MATERIALS, decodeRecipe, scaleFactor, clone } = self.__ACC['kernel.js'];
const { MODULES, MODULE_KEYS } = self.__ACC['modules/index.js'];
const { defaultRecipe, normalizeRecipe, applyPreset, view, fromView, setSize, sizeLimits, naturalSize, axesOf, isOld } = self.__ACC['recipe.js'];
const { buildModel, fileName, orientOptions, paintMeshes } = self.__ACC['assemble.js'];
const { stlBinary, designLink, make3MF, zipStore } = self.__ACC['export.js'];
const { drawingSVG } = self.__ACC['drawing.js'];
const { sel, int, num, bool } = self.__ACC['fields.js'];
const $ = (s, r = document) => r.querySelector(s);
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
const LS = 'acc:recipe:v3', OLD = ['acc:recipe:v2', 'acc:recipe:v1'];
const state = { recipe: null, model: null, undo: null, framed: false, framedPose: false, tab: '3d', layers: { pose: false, dims: true, edges: true, mount: true }, queued: false, rows: [] };
const mod = () => state.recipe.module;

function loadInitial() {
  const m = location.hash.match(/cfg=([^&]+)/);
  const take = (r) => { if (isOld(r)) state.note = 'Opened an older design: construction detail now comes from the preset, and the size was kept.'; return normalizeRecipe(r); };
  if (m) { try { return take(decodeRecipe(decodeURIComponent(m[1]))); } catch (e) { console.warn('bad design link', e); } }
  for (const k of [LS, ...OLD]) { try { const s = localStorage.getItem(k); if (s) return take(JSON.parse(s)); } catch (e) { /* storage blocked */ } }
  return defaultRecipe();
}
const persist = () => { try { localStorage.setItem(LS, JSON.stringify(state.recipe)); } catch (e) { /* storage blocked */ } };

// ---------------- the four sections (simplify §2) ----------------
const size = (axis) => ({ type: 'size', axis, label: axis.toUpperCase() });
const PRESET = { id: 'head', legend: 'Preset', rows: [
  sel('preset', 'Preset', () => Object.entries(MODULES[mod()].presets).map(([k, v]) => [k, v.label]), { preset: true, tip: 'Built from a real full-size design. Changing the preset resets the size; scale and print settings stay.' }),
] };
const SIZE = { id: 'size', legend: 'Size', rows: [
  sel('units', 'Units', [['in', 'Inches'], ['mm', 'Millimetres']], { root: true, tip: 'Sizes are the real, full-size item. The grey number is the model size in mm at the current scale.' }),
  size('x'), size('y'), size('z'),
  bool('lock', 'Keep proportions', { tip: 'On: changing one size scales the other two by the same amount. Off: stretch one axis on its own.' }),
  { type: 'button', label: 'Reset to preset size', onclick: () => { const R = clone(state.recipe); R[mod()].size = naturalSize(mod(), R[mod()].preset); state.undo = clone(state.recipe); commit(R, true); } },
] };
const PRINT = { id: 'print', legend: 'Scale & print', rows: [
  sel('print.scale', 'Scale', SCALES, { root: true, tip: 'True scale. Crawler tires run about 1.4× scale, so true-scale cargo can look small beside them; 1/8 is a common compromise.' }),
  num('print.scaleCustom', 'Scale 1 /', '', 1, 100, 0.1, { root: true, show: (c) => c.R.print.scale === 'custom' }),
  sel('print.orient', 'Orientation', () => orientOptions(mod()), { root: true, tip: 'Auto picks the orientation with the shortest bridge or overhang, so nothing needs supports.' }),
  sel('print.printer', 'Printer', Object.entries(PRINTERS).map(([k, v]) => [k, v.label]), { root: true }),
  sel('print.material', 'Material', Object.entries(MATERIALS).map(([k, v]) => [k, `${k} · ${v.note}`]), { root: true }),
  int('print.copies', 'Copies', 1, 64, { root: true, tip: 'Copies (with their mounts) are laid out on the plate in one file.' }),
  bool('print.thicken', 'Thicken thin parts to min wall', { root: true, tip: 'Thin parts grow to the min wall; outside sizes stay true where they can.' }),
] };
const MORE = { id: 'more', legend: 'More print settings', open: false, rows: [
  num('print.nozzle', 'Nozzle', 'mm', 0.2, 1.2, 0.05, { root: true }),
  num('print.minWall', 'Min wall', 'mm', 0.3, 3, 0.05, { root: true, tip: 'Thinnest wall worth printing; two lines at a 0.4 nozzle is 0.8 mm.' }),
  num('print.gapCopies', 'Copy spacing', 'mm', 1, 40, 0.5, { root: true }),
] };

// ---------------- panel ----------------
function qtip(text) { return el('button', { type: 'button', class: 'qtip', 'data-tip': text, tabindex: -1 }, '?'); }
const pathOf = (row) => (row.root ? row.k : `${mod()}.${row.k}`);
const ctx = () => ({ m: view(state.recipe), R: state.recipe, model: state.model });
function buildPanel() {
  const body = $('#pbody'); body.innerHTML = ''; state.rows = [];
  const M = MODULES[mod()];
  const sets = [PRESET, SIZE, ...(M.mountRows ? [{ id: 'mount', legend: 'Mount', rows: M.mountRows }] : []), PRINT, MORE];
  state.sets = sets.map((fs) => {
    const f = el('fieldset', { id: 'fs-' + fs.id, class: fs.open === false ? 'collapsed' : '' });
    f.append(el('legend', { onclick: () => f.classList.toggle('collapsed') }, fs.legend));
    for (const row of fs.rows) { const r = { ...row }; r.node = renderRow(r); state.rows.push(r); f.append(r.node); }
    body.append(f);
    return { fs, node: f };
  });
  for (const t of document.querySelectorAll('#modTabs .tab')) t.classList.toggle('active', t.dataset.mod === mod());
}
function renderRow(row) {
  if (row.type === 'button') { const b = el('button', { type: 'button', class: 'mini', onclick: row.onclick }, row.label); return el('div', { class: 'row btnrow' }, b); }
  const lab = el('label', {}, row.label, row.tip ? qtip(row.tip) : null);
  const wrap = el('div', { class: 'row' }, lab);
  const ctl = el('div', { class: 'ctl' }); wrap.append(ctl);
  if (row.type === 'sel') {
    const s = el('select', { onchange: () => { const opts = typeof row.options === 'function' ? row.options(ctx()) : row.options; const o = opts.find((q) => String(q[0]) === s.value); const v = o ? o[0] : s.value; if (row.preset) pickPreset(v); else set(pathOf(row), v); } });
    row.input = s; ctl.append(s); return wrap;
  }
  if (row.type === 'bool') { const c = el('input', { type: 'checkbox', onchange: () => set(pathOf(row), c.checked) }); row.input = c; lab.prepend(c); lab.classList.add('sw'); return wrap; }
  const inp = el('input', { type: 'number', min: row.min, max: row.max });
  inp.addEventListener('change', () => {
    let v = parseFloat(inp.value); if (!Number.isFinite(v)) return refreshPanel();
    if (row.type === 'size') { state.undo = clone(state.recipe); return commit(setSize(state.recipe, mod(), row.axis, fromUnit(v, state.recipe.units)), true); }
    if (row.type === 'int') v = Math.round(v);
    if (row.min != null) v = Math.max(row.min, v); if (row.max != null) v = Math.min(row.max, v);
    set(pathOf(row), v);
  });
  row.input = inp; ctl.append(inp);
  if (row.type === 'size') { row.lab = lab; row.unitEl = el('span', { class: 'unit' }); row.modelEl = el('span', { class: 'mdl', title: 'Model size at the current scale' }); ctl.append(row.unitEl, row.modelEl); }
  else if (row.unit) ctl.append(el('span', { class: 'unit' }, row.unit));
  return wrap;
}
function refreshPanel() {
  const R = state.recipe, u = R.units, s = scaleFactor(R.print), c = ctx(), b = R[mod()];
  const ax = axesOf(mod(), b.preset), lim = sizeLimits(mod(), b.preset);
  for (const { fs, node } of state.sets) node.hidden = fs.show ? !fs.show(c) : false;
  for (const row of state.rows) {
    const vis = !row.show || row.show(c);
    row.node.hidden = !vis;
    if (!vis || row.type === 'button') continue;
    if (row.type === 'size') {
      const a = row.axis, v = b.size[a], linked = (ax.links || []).find((p) => p.includes(a));
      row.lab.firstChild.textContent = ax[a];
      row.lab.title = linked ? `Linked with ${linked.filter((q) => q !== a)[0].toUpperCase()} (round)` : '';
      if (document.activeElement !== row.input) row.input.value = +toUnit(v, u).toFixed(UNITS[u].dp);
      row.input.step = UNITS[u].step; row.input.min = +toUnit(lim[a][0], u).toFixed(3); row.input.max = +toUnit(lim[a][1], u).toFixed(3);
      row.unitEl.textContent = UNITS[u].label + (linked ? ' ⛓' : ''); row.modelEl.textContent = f1(v * s);
      row.node.classList.toggle('limit', v <= lim[a][0] + 0.01 || v >= lim[a][1] - 0.01);
      continue;
    }
    const v = row.preset ? b.preset : getP(R, pathOf(row));
    if (row.type === 'sel') {
      const opts = typeof row.options === 'function' ? row.options(c) : row.options;
      const sig = opts.map((o) => o[0] + o[1]).join('|');
      if (row.sig !== sig) { row.input.innerHTML = ''; for (const [val, lab] of opts) row.input.append(el('option', { value: val }, lab)); row.sig = sig; }
      row.input.value = String(v);
    } else if (row.type === 'bool') row.input.checked = !!v;
    else { if (document.activeElement !== row.input) row.input.value = typeof v === 'number' ? +v.toFixed(row.step && row.step < 1 ? 2 : 0) : v; if (row.step) row.input.step = row.step; }
  }
  $('#undoBtn').hidden = !state.undo;
}

function set(path, v) { const R = clone(state.recipe); setP(R, path, v); commit(R); }
function commit(R, keepUndo = false) { state.recipe = normalizeRecipe(R); if (!keepUndo) state.undo = null; persist(); schedule(); }
function pickPreset(key) { state.undo = clone(state.recipe); state.framed = false; commit(applyPreset(state.recipe, mod(), key), true); }
function switchModule(m) { if (m === mod()) return; const R = clone(state.recipe); R.module = m; R.units = MODULES[m].presets[R[m].preset]?.units || R.units; state.framed = false; state.framedPose = false; state.recipe = normalizeRecipe(R); persist(); buildPanel(); schedule(); }
function schedule() { refreshPanel(); if (state.queued) return; state.queued = true; $('#busy').hidden = false; setTimeout(() => { state.queued = false; rebuild(); $('#busy').hidden = true; }, 16); }

// ---------------- build + scene ----------------
let viewer = null;
function rebuild() {
  try { state.model = buildModel(state.recipe); }
  catch (e) { console.error(e); toast('Build failed: ' + e.message, 'bad'); return; }
  drawScene(); renderDock(); refreshPanel(); if (state.tab === 'drawing') renderDrawing();
}
function drawScene() {
  if (!viewer || !state.model) return;
  const m = state.model, bad = new Set(m.checks.filter((c) => c.lvl === 'bad' && c.parts).flatMap((c) => c.parts));
  viewer.removePrefix('p:'); viewer.removePrefix('e:'); viewer.removePrefix('g:');
  if (state.layers.pose) {
    for (const [k, pm] of paintMeshes(m).entries()) viewer.setMesh('p:print' + k, pm.mesh, { color: pm.color });
    if (state.layers.edges) viewer.setLines('e:print', featureEdges(m.print, 32), { color: '#0C1216', alpha: 0.5, order: 5 });
    const [bx, by] = m.print.bed; const pts = [], g = [];
    for (const [a, b, c, d] of [[-bx / 2, -by / 2, bx / 2, -by / 2], [bx / 2, -by / 2, bx / 2, by / 2], [bx / 2, by / 2, -bx / 2, by / 2], [-bx / 2, by / 2, -bx / 2, -by / 2]]) pts.push(a, b, 0, c, d, 0);
    for (let x = -Math.floor(bx / 20) * 10; x <= bx / 2; x += 10) g.push(x, -by / 2, 0, x, by / 2, 0);
    for (let y = -Math.floor(by / 20) * 10; y <= by / 2; y += 10) g.push(-bx / 2, y, 0, bx / 2, y, 0);
    viewer.setLines('g:grid', g, { color: '#1C2A33', order: -5 });
    viewer.setLines('g:bed', pts, { color: '#35A7E0', alpha: 0.8, order: -4 });
    viewer.setLabels([{ pos: [0, -by / 2, 0], text: `${PRINTERS[state.recipe.print.printer].label} · ${m.mod.orients[m.print.orient].label}`, cls: 'sig' }]);
    if (!state.framedPose) { state.framedPose = true; const w = Math.max(m.print.grid.w, 30) * 0.8 + 20; viewer.view('iso', viewer.frameBox([-w / 2, -w / 2, 0], [w / 2, w / 2, Math.max(10, m.print.fp[2])])); }
    return;
  }
  const shown = m.parts.filter((p) => state.layers.mount || p.group !== 'mount');
  for (const p of shown) viewer.setMesh('p:' + p.id + ':' + shown.indexOf(p), p.mesh, { color: bad.has(p.id) ? '#E0604B' : (m.paints[p.paint] || {}).color || '#999', pickable: true });
  if (state.layers.edges) { const all = shown.map((p) => p.mesh); viewer.setLines('e:all', featureEdges(concat(all), 32), { color: '#0C1216', alpha: 0.55, order: 5 }); }
  const bb = box(shown.map((p) => p.mesh)), R = Math.ceil(Math.max(bb.mx[0] - bb.mn[0], bb.mx[1] - bb.mn[1]) / 20) * 10 + 20, g = [], cx = (bb.mn[0] + bb.mx[0]) / 2, cy = (bb.mn[1] + bb.mx[1]) / 2;
  for (let x = -R; x <= R; x += 10) g.push(cx + x, cy - R, bb.mn[2], cx + x, cy + R, bb.mn[2], cx - R, cy + x, bb.mn[2], cx + R, cy + x, bb.mn[2]);
  viewer.setLines('g:grid', g, { color: '#1C2A33', order: -5 });
  const L = [];
  if (state.layers.dims) {
    const mb = box(m.parts.filter((p) => p.group === 'main').map((p) => p.mesh)), y0 = mb.mn[1] - 4, x1 = mb.mx[0] + 4, s = m.s, u = m.units, U = UNITS[u].label;
    const lines = [mb.mn[0], y0, mb.mn[2], mb.mx[0], y0, mb.mn[2], x1, mb.mn[1], mb.mn[2], x1, mb.mx[1], mb.mn[2], x1, y0, mb.mn[2], x1, y0, mb.mx[2]];
    viewer.setLines('g:dims', lines, { color: '#B9C9D1', alpha: 0.85, order: 25, depthTest: false });
    const r = (mm) => `${+toUnit(mm / s, u).toFixed(u === 'in' ? 2 : 0)} ${U} · ${f1(mm)} mm`;
    L.push({ pos: [(mb.mn[0] + mb.mx[0]) / 2, y0 - 3, mb.mn[2]], text: r(mb.mx[0] - mb.mn[0]) });
    L.push({ pos: [x1 + 3, (mb.mn[1] + mb.mx[1]) / 2, mb.mn[2]], text: r(mb.mx[1] - mb.mn[1]) });
    L.push({ pos: [x1 + 2, y0 - 2, (mb.mn[2] + mb.mx[2]) / 2], text: r(mb.mx[2] - mb.mn[2]), cls: 'sig' });
  }
  viewer.setLabels(L);
  if (!state.framed) { state.framed = true; const yaw = MODULES[mod()].viewYaw; viewer.view('iso', { ...viewer.frameBox(bb.mn, bb.mx), ...(yaw != null ? { yaw, pitch: 22 } : {}) }); }
}
function box(meshes) { const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]; for (const m of meshes) for (let i = 0; i < m.pos.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], m.pos[i + k]); mx[k] = Math.max(mx[k], m.pos[i + k]); } return { mn, mx }; }
function concat(list) { let nv = 0, nt = 0; for (const m of list) { nv += m.pos.length; nt += m.idx.length; } const pos = new Float64Array(nv), idx = new Uint32Array(nt); let pv = 0, pt = 0; for (const m of list) { pos.set(m.pos, pv); for (let k = 0; k < m.idx.length; k++) idx[pt + k] = m.idx[k] + pv / 3; pv += m.pos.length; pt += m.idx.length; } return { pos, idx }; }

// ---------------- dock ----------------
function renderDock() {
  const m = state.model;
  $('#grid').replaceChildren(...m.tiles.map((t) => el('div', { class: 'm ' + (t.cls || '') }, el('div', { class: 'k' }, t.k), el('div', { class: 'v' }, t.v, t.u ? el('span', { class: 'u' }, t.u) : null), t.s ? el('div', { class: 's' }, t.s) : null)));
  const order = { bad: 0, warn: 1, info: 2, ok: 3 }, ic = { ok: '✓', info: 'i', warn: '!', bad: '✕' };
  const list = [...m.checks].sort((a, b) => order[a.lvl] - order[b.lvl]);
  $('#checks').replaceChildren(...list.map((c) => el('div', { class: 'chk ' + c.lvl }, el('span', { class: 'ic' }, ic[c.lvl]), el('span', { class: 'tx' }, c.msg),
    c.fix ? el('button', { type: 'button', class: 'mini fix', onclick: () => { state.undo = clone(state.recipe); commit(fromView(state.recipe, mod(), c.fix.apply(view(state.recipe))), true); toast(`Fixed: ${c.fix.label.toLowerCase()}.`); } }, c.fix.label) : null)));
  const nb = m.checks.filter((c) => c.lvl === 'bad').length, nw = m.checks.filter((c) => c.lvl === 'warn').length, x = m.metrics;
  const note = $('#note'); note.className = nb ? 'bad' : nw ? 'warn' : '';
  const pieces = new Set(m.print.shells.map((q) => q.group)).size;
  note.innerHTML = nb ? `<b>${nb} problem${nb > 1 ? 's' : ''}</b> to fix before printing.` : nw ? `<b>Printable</b> with ${nw} warning${nw > 1 ? 's' : ''}.` : `<b>Ready to print.</b> ${pieces > 1 ? `${pieces} pieces` : 'One piece'}, ${m.mod.orients[x.orient].label.toLowerCase()}${x.shells > pieces ? '; overlapping shells merge in the slicer' : ''}.`;
  $('#buildTime').textContent = `${x.ms} ms`;
  const used = new Set(m.parts.map((p) => p.paint));
  $('#legend').replaceChildren(...Object.entries(m.paints).filter(([k]) => used.has(k)).map(([, v]) => el('span', {}, el('i', { style: `background:${v.color}` }), v.label)), el('span', {}, el('i', { style: 'background:#E0604B' }), 'Problem'));
}

// ---------------- drawing tab ----------------
function renderDrawing() {
  if (!state.model) return;
  const P = MODULES[mod()].presets[state.recipe[mod()].preset];
  state.svg = drawingSVG(state.model, { mount: state.layers.mount, title: P ? P.label : 'custom' });
  $('#drawHost').innerHTML = state.svg;
}
function setTab(t) {
  state.tab = t; for (const b of document.querySelectorAll('#viewTabs .tab')) b.classList.toggle('active', b.dataset.tab === t);
  $('#view3d').hidden = t !== '3d'; $('#viewDraw').hidden = t !== 'drawing';
  if (t === 'drawing') renderDrawing();
}

// ---------------- export / links / recipes ----------------
function download(name, data, type) { const a = el('a', { href: URL.createObjectURL(new Blob([data], { type })), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
function badNote() { const n = state.model.checks.filter((c) => c.lvl === 'bad').length; return n ? `, but ${n} check${n > 1 ? 's' : ''} still fail` : ''; }
function exportSTL() { const m = state.model; if (!m) return; const name = fileName(m); download(name, stlBinary(m.print, name.replace(/\.stl$/, '')), 'model/stl'); toast(`Exported ${name}${badNote()}.`, badNote() ? 'warn' : ''); }
function export3MF() { const m = state.model; if (!m) return; const name = fileName(m, '3mf'); download(name, make3MF(paintMeshes(m).map((p) => ({ name: p.label, mesh: p.mesh, color: p.color })), m.recipe, name.replace(/\.3mf$/, '')), 'model/3mf'); toast(`Exported ${name}: one colored part per paint${badNote()}.`); }
function exportSplit() {
  const m = state.model; if (!m) return; const stem = fileName(m).replace(/\.stl$/, '');
  const files = paintMeshes(m).map((p) => ({ name: `${stem}_${p.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.stl`, data: stlBinary(p.mesh, p.label) }));
  download(`${stem}_by-color.zip`, zipStore(files), 'application/zip'); toast(`Exported ${files.length} STLs on one origin (load them as one multi-part object).`);
}
async function copyLink() {
  const link = designLink(location.href, state.recipe);
  try { await navigator.clipboard.writeText(link); toast('Link to this build copied.'); }
  catch (e) { history.replaceState(null, '', link); toast('Link is in the address bar (clipboard blocked).', 'warn'); }
}
function saveRecipe() { download(fileName(state.model).replace(/\.stl$/, '.json'), JSON.stringify({ app: APP_NAME, version: APP_VERSION, recipe: state.recipe }, null, 1), 'application/json'); }
async function importFile(file) {
  try {
    const j = JSON.parse(await file.text()); const r = j.recipe || j;
    state.undo = clone(state.recipe); state.recipe = normalizeRecipe(r); state.framed = false; persist(); buildPanel(); schedule(); toast(`Loaded ${file.name}`);
  } catch (e) { toast(`Couldn't read ${file.name}: ${e.message}`, 'bad'); }
}

// ---------------- chrome ----------------
function toast(msg, cls = '') { const t = $('#toast'); t.textContent = msg; t.className = 'show ' + cls; clearTimeout(toast.t); toast.t = setTimeout(() => { t.className = ''; }, 4200); }

function init() {
  $('#ver').textContent = 'v' + APP_VERSION;
  state.recipe = loadInitial();
  $('#modTabs').replaceChildren(...MODULE_KEYS.map((k) => el('button', { type: 'button', class: 'tab', 'data-mod': k, onclick: () => switchModule(k) }, MODULES[k].label)));
  buildPanel();
  try { viewer = new Viewer($('#gl'), $('#labels')); viewer.onPick = (id) => { if (id && id.startsWith('p:') && !id.startsWith('p:print') && state.model) toast(state.model.mod.info ? state.model.mod.info(id.split(':')[1]) : id); }; }
  catch (e) { $('#view3d').append(el('div', { class: 'nogl' }, 'This browser has no WebGL, so there is no 3D preview. Export still works.')); }
  for (const b of document.querySelectorAll('#viewBtns [data-v]')) b.addEventListener('click', () => { if (!viewer || !state.model) return; document.querySelectorAll('#viewBtns [data-v]').forEach((x) => x.classList.toggle('active', x === b)); const bb = state.layers.pose ? { mn: [-state.model.print.grid.w / 2, -state.model.print.grid.h / 2, 0], mx: [state.model.print.grid.w / 2, state.model.print.grid.h / 2, state.model.print.fp[2]] } : box(state.model.parts.map((p) => p.mesh)); viewer.view(b.dataset.v, viewer.frameBox(bb.mn, bb.mx)); });
  $('#orthoBtn').addEventListener('click', (e) => { if (!viewer) return; const on = !viewer.cam.ortho; viewer.setOrtho(on); e.target.textContent = on ? 'Ortho' : 'Persp'; });
  for (const k of Object.keys(state.layers)) { const c = $('#ly-' + k); c.checked = state.layers[k]; c.addEventListener('change', () => { state.layers[k] = c.checked; if (k === 'pose') { state.framed = false; state.framedPose = false; } drawScene(); }); }
  for (const b of document.querySelectorAll('#viewTabs .tab')) b.addEventListener('click', () => setTab(b.dataset.tab));
  $('#printDrawBtn').addEventListener('click', () => { if (!state.svg) return; const w = window.open('', '_blank'); if (!w) return toast('Allow pop-ups to print the drawing.', 'warn'); w.document.write(`<!doctype html><title>Drawing</title><style>@page{margin:10mm}body{margin:0}</style>${state.svg}<script>onload=()=>print()<\/script>`); w.document.close(); });
  $('#dlSvgBtn').addEventListener('click', () => { if (state.svg) download(fileName(state.model).replace(/\.stl$/, '-drawing.svg'), state.svg, 'image/svg+xml'); });
  $('#dl').addEventListener('click', exportSTL);
  $('#dl3mf').addEventListener('click', export3MF);
  $('#dlSplit').addEventListener('click', exportSplit);
  $('#reset').addEventListener('click', () => { state.undo = clone(state.recipe); const R = clone(state.recipe); const d = defaultRecipe(mod()); R[mod()] = d[mod()]; R.print = d.print; R.units = d.units; state.recipe = normalizeRecipe(R); state.framed = false; persist(); history.replaceState(null, '', location.pathname); schedule(); toast(`Reset the ${MODULES[mod()].label.toLowerCase()} to its default. Undo brings your build back.`); });
  $('#undoBtn').addEventListener('click', () => { if (!state.undo) return; const u = state.undo; state.undo = null; const m0 = mod(); state.recipe = normalizeRecipe(u); persist(); if (mod() !== m0) buildPanel(); schedule(); });
  $('#saveLink').addEventListener('click', copyLink);
  $('#saveRecipe').addEventListener('click', saveRecipe);
  $('#importBtn').addEventListener('click', () => $('#importInput').click());
  $('#importInput').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) importFile(f); e.target.value = ''; });
  $('#guideBtn').addEventListener('click', () => { $('#guide').hidden = false; });
  $('#guideClose').addEventListener('click', () => { $('#guide').hidden = true; });
  $('#guide').addEventListener('click', (e) => { if (e.target.id === 'guide') $('#guide').hidden = true; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('#guide').hidden = true; });
  const vw = $('#view'), drop = $('#drop');
  vw.addEventListener('dragover', (e) => { e.preventDefault(); drop.hidden = false; });
  vw.addEventListener('dragleave', (e) => { if (!vw.contains(e.relatedTarget)) drop.hidden = true; });
  vw.addEventListener('drop', (e) => { e.preventDefault(); drop.hidden = true; const f = e.dataTransfer.files[0]; if (f) importFile(f); });
  const pop = $('#qtipPop');
  document.addEventListener('mouseover', (e) => { const b = e.target.closest('.qtip'); if (!b) return; pop.textContent = b.dataset.tip; const rc = b.getBoundingClientRect(); pop.style.left = Math.min(window.innerWidth - 300, rc.right + 8) + 'px'; pop.style.top = rc.top - 4 + 'px'; pop.classList.add('show'); });
  document.addEventListener('mouseout', (e) => { if (e.target.closest('.qtip')) pop.classList.remove('show'); });
  schedule();
  if (state.note) setTimeout(() => toast(state.note, 'warn'), 400);
}
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init(); }

return {  };
})();

