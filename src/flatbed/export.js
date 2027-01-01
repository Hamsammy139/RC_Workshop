// export.js — binary STL, core-spec 3MF (with the recipe embedded), store-only ZIP, BOM.txt, names.
import { APP_NAME, APP_VERSION, encodeRecipe, hash6, PRESETS, r1, MEAS_FIELDS, COMP_CLASSES, SHK_MANUAL_KEYS } from './kernel.js';
// v0.36.0: + oriFn, oriLabel (a leaning rack prints tilted flat)
import { toPrintFrame, GROUPS, oriFn, oriLabel } from './assemble.js';
import { meshProps, transformMesh } from './csg.js';

// compact a mesh: drop unreferenced vertices
export function compactMesh(m) {
  const remap = new Int32Array(m.pos.length / 3).fill(-1); const pos = []; const idx = new Uint32Array(m.idx.length);
  for (let i = 0; i < m.idx.length; i++) { const v = m.idx[i]; if (remap[v] < 0) { remap[v] = pos.length / 3; pos.push(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]); } idx[i] = remap[v]; }
  return { pos: Float64Array.from(pos), idx };
}

export function stlBinary(m, name = 'part') {
  const n = m.idx.length / 3; const buf = new ArrayBuffer(84 + n * 50); const dv = new DataView(buf);
  const head = `${APP_NAME} ${APP_VERSION} ${name}`.slice(0, 79);
  for (let i = 0; i < head.length; i++) dv.setUint8(i, head.charCodeAt(i) & 0x7f);
  dv.setUint32(80, n, true);
  let o = 84; const p = m.pos;
  for (let t = 0; t < n; t++) {
    const a = m.idx[t * 3] * 3, b = m.idx[t * 3 + 1] * 3, c = m.idx[t * 3 + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    dv.setFloat32(o, nx, true); dv.setFloat32(o + 4, ny, true); dv.setFloat32(o + 8, nz, true); o += 12;
    for (const q of [a, b, c]) { dv.setFloat32(o, p[q], true); dv.setFloat32(o + 4, p[q + 1], true); dv.setFloat32(o + 8, p[q + 2], true); o += 12; }
    dv.setUint16(o, 0, true); o += 2;
  }
  return new Uint8Array(buf);
}

// ---------- zip (store only) ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
export function zipStore(files) { // files: [{name, data: Uint8Array|string}]
  const enc = new TextEncoder(); const chunks = []; const central = []; let off = 0;
  const d = new Date(); const dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xffff, dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff;
  for (const f of files) {
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data; const nm = enc.encode(f.name); const crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true); lh.setUint16(10, dt, true); lh.setUint16(12, dd, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, nm.length, true); lh.setUint16(28, 0, true);
    chunks.push(new Uint8Array(lh.buffer), nm, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, dt, true); ch.setUint16(14, dd, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), nm);
    off += 30 + nm.length + data.length;
  }
  const cdSize = central.reduce((s, c) => s + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cdSize, true); end.setUint32(16, off, true);
  const all = [...chunks, ...central, new Uint8Array(end.buffer)]; const total = all.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total); let p = 0; for (const c of all) { out.set(c, p); p += c.length; }
  return out;
}
// Minimal unzip (store + deflate via DecompressionStream) for reading 3MF recipes.
export async function unzipFind(u8, test) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let e = u8.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('Not a zip/3MF file.');
  const n = dv.getUint16(e + 10, true); let cd = dv.getUint32(e + 16, true);
  const dec = new TextDecoder();
  for (let i = 0; i < n; i++) {
    const method = dv.getUint16(cd + 10, true), csize = dv.getUint32(cd + 20, true), nl = dv.getUint16(cd + 28, true), xl = dv.getUint16(cd + 30, true), cl = dv.getUint16(cd + 32, true), lo = dv.getUint32(cd + 42, true);
    const name = dec.decode(u8.subarray(cd + 46, cd + 46 + nl));
    if (test(name)) {
      const lnl = dv.getUint16(lo + 26, true), lxl = dv.getUint16(lo + 28, true); const start = lo + 30 + lnl + lxl; const raw = u8.subarray(start, start + csize);
      if (method === 0) return { name, data: raw };
      if (method === 8) { const ds = new DecompressionStream('deflate-raw'); const s = new Blob([raw]).stream().pipeThrough(ds); return { name, data: new Uint8Array(await new Response(s).arrayBuffer()) }; }
      throw new Error('Unsupported zip compression.');
    }
    cd += 46 + nl + xl + cl;
  }
  return null;
}

// ---------- 3MF ----------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function make3MF(items, recipe) { // items: [{name, mesh (print frame), color, offset:[x,y]}]
  const mats = [...new Set([...items.map((i) => i.color), ...(items.some((i) => i.welds) ? [WELD_COLOR] : [])])];
  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n<metadata name="Title">${esc(recipe.name || 'flatbed')}</metadata>\n<metadata name="Application">${esc(APP_NAME)} ${APP_VERSION}</metadata>\n${describe(recipe) ? `<metadata name="Description">${esc(describe(recipe))}</metadata>\n` : ''}<resources>\n<basematerials id="1">\n`;
  for (const c of mats) xml += `<base name="${esc(c)}" displaycolor="${c}FF"/>\n`;
  xml += '</basematerials>\n';
  const meshObj = (id, name, m, pi) => {
    let o = `<object id="${id}" name="${esc(name)}" type="model" pid="1" pindex="${pi}"><mesh><vertices>\n`;
    const parts = [];
    for (let i = 0; i < m.pos.length; i += 3) parts.push(`<vertex x="${m.pos[i].toFixed(4)}" y="${m.pos[i + 1].toFixed(4)}" z="${m.pos[i + 2].toFixed(4)}"/>`);
    o += parts.join('\n') + '\n</vertices><triangles>\n';
    const tr = [];
    for (let t = 0; t < m.idx.length; t += 3) tr.push(`<triangle v1="${m.idx[t]}" v2="${m.idx[t + 1]}" v3="${m.idx[t + 2]}"/>`);
    return o + tr.join('\n') + '\n</triangles></mesh></object>\n';
  };
  // ids: plain parts keep k + 2 (unchanged files for builds without separate welds); a part with separate
  // welds becomes a components object over two mesh objects (part + beads), so slicers load it as one object
  let next = items.length + 2; const buildIds = [];
  items.forEach((it, k) => {
    const pi = mats.indexOf(it.color);
    if (it.welds) {
      const a = next++, b = next++;
      xml += meshObj(a, it.name, it.mesh, pi) + meshObj(b, it.name + '_welds', it.welds, mats.indexOf(WELD_COLOR));
      xml += `<object id="${k + 2}" name="${esc(it.name)}" type="model"><components><component objectid="${a}"/><component objectid="${b}"/></components></object>\n`;
    } else xml += meshObj(k + 2, it.name, it.mesh, pi);
    buildIds.push(k + 2);
  });
  xml += '</resources>\n<build>\n';
  items.forEach((it, k) => { xml += `<item objectid="${buildIds[k]}" transform="1 0 0 0 1 0 0 0 1 ${it.offset[0].toFixed(3)} ${it.offset[1].toFixed(3)} 0"/>\n`; });
  xml += '</build>\n</model>\n';
  const ct = `<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="json" ContentType="application/json"/></Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`;
  return zipStore([
    { name: '[Content_Types].xml', data: ct }, { name: '_rels/.rels', data: rels }, { name: '3D/3dmodel.model', data: xml },
    { name: 'Metadata/rc-flatbed-generator-recipe.json', data: JSON.stringify(recipe, null, 1) },
  ]);
}

// v0.6: a short description for the 3MF (frame measurements, competition class); '' when there is nothing to say
function describe(r) {
  const out = [], pre = r && r.veh && PRESETS.chassis[r.veh.preset];
  const m = pre && pre.est && r.frame && r.frame.meas && r.frame.meas[r.veh.preset];
  if (m) { const ks = Object.keys(MEAS_FIELDS).filter((k) => m[k] != null); if (ks.length) out.push(`${pre.label}, measured: ${ks.map((k) => `${MEAS_FIELDS[k].short} ${m[k]}`).join(', ')}${m.date ? ` (${m.date})` : ''}`); }
  if (r && r.comp && r.comp.on) out.push(`${(COMP_CLASSES[r.comp.cls] || { label: r.comp.cls }).label}, max tire ${r.comp.maxTireOD} mm${r.comp.notes ? `, ${r.comp.notes}` : ''}`);
  return out.join('. ');
}

// ---------- names ----------
// v0.4 keys left at their defaults are dropped first, so v0.3 builds keep their file names
export function setId(recipe) {
  const r = JSON.parse(JSON.stringify({ ...recipe, saved: null, name: null }));
  if (r.weld && !r.weld.on) delete r.weld;
  if (r.cage && !r.cage.on) delete r.cage; // v0.5 blocks only count when used, so older builds keep their file names
  if (r.body) delete r.body.card; // v0.63.0: what the picked style replaced, never part of the set ID
  if (r.shk && !r.shk.on) delete r.shk; // v0.6.3: only counts when used
  if (r.shk) delete r.shk.shockSize; // v0.34.0: a check only, never part of the set ID
  if (r.shk && !r.shk.hole) delete r.shk.hole; // v0.41.0: only counts when picked, so older builds keep their set ID
  if (r.shk && r.shk.size !== 'manual') for (const k of SHK_MANUAL_KEYS) delete r.shk[k]; // v0.25.1: the typed cut-out only counts when used, so older builds keep their set ID
  if (r.tab && !(r.mnt && r.mnt.style === 'inboard')) delete r.tab;
  // v0.6.4: the cross brace's three tab keys were retired. They sat (unused) in every tab block before, so they go
  // back in, at their old values and place, for the hash only: between-rail-tab builds keep their set ID and file names.
  if (r.tab && !r.tab.through) delete r.tab.through; // v0.56.0: only counts when on, so older builds keep their set ID
  if (r.tab) r.tab = { ...r.tab, braceLen: 32, braceH: 8, braceRelief: 'flat', material: 'inherit' }; // v0.24.0: + tab.material, last as before
  if (r.mnt && r.mnt.adj && (r.mnt.adj.mode === 'off' || r.mnt.adj.mode == null)) delete r.mnt.adj; // v0.6.2: only counts when used
  if (r.skirt) { if (r.skirt.rearCorners === 'wrap') delete r.skirt.rearCorners; if (+r.skirt.wrapMax === 80) delete r.skirt.wrapMax; }
  // v0.6 blocks only count when used
  if (r.body && r.body.rockerZ == null) delete r.body.rockerZ;
  if (r.frame && !(r.frame.meas && Object.keys(r.frame.meas).length)) delete r.frame;
  if (r.slider && !r.slider.on) delete r.slider;
  if (r.comp && !r.comp.on) delete r.comp;
  delete r.exp; // v0.6.4 export settings change no geometry
  // v0.20.0 (Service_Body_Enclosed_Tailgate_Ladder_Spec.md F6): the tailgate's height / thickness and the ladder rack's rear
  // crossbar count only when changed, so every saved build keeps its set ID
  if (r.svc) { if (r.svc.gateH == null) delete r.svc.gateH; if (r.svc.gateT == null) delete r.svc.gateT; }
  if (r.stakeBody && r.stakeBody.sides !== 'one') delete r.stakeBody.sides; // v0.37.0: only counts as one piece, so older builds keep their set ID
  if (r.stakeBody && r.stakeBody.front !== 'none') delete r.stakeBody.front; // v0.44.0: the same for the front panel
  if (r.stakeBody) for (const k of ['gateT', 'gateW']) if (r.stakeBody[k] == null) delete r.stakeBody[k]; // v0.48.0: only count when typed
  if (r.dump && r.dump.doorT == null) delete r.dump.doorT; // v0.49.0: the same
  for (const [k, st] of [['dump', 'dump'], ['stakeBody', 'stake']]) if (r[k] && (r[k].hinge === 'pin' || !(r.body && r.body.style === st))) delete r[k].hinge; // v0.61.0: only counts on its own body style, and older builds have none
  if (!(r.body && r.body.style === 'camper')) delete r.camper; // v0.73.0: only counts on its own body style, so older builds keep their set ID
  if (r.ladder && (r.ladder.rearBar === 'fixed' || r.ladder.rearBar == null)) delete r.ladder.rearBar;
  if (r.frm) { if (r.frm.clear && !r.frm.clear.on) delete r.frm.clear; if (Array.isArray(r.frm.off) && !r.frm.off.length) delete r.frm.off; } // v0.6.6: only counts when used
  // v0.24.0 (Remove_Colour_and_Material_Options_Spec.md §9): the material keys and weld.tint were retired. They go back in at
  // their v0.23.0 defaults and in their old places (this hash doesn't sort keys), so every build keeps its set ID and file names.
  if (r.print) r.print = putAfter(r.print, 'bedZ', 'material', 'PLA');
  if (r.mnt) r.mnt = putAfter(r.mnt, 'magT', 'material', 'inherit');
  if (r.rack) r.rack = putAfter(r.rack, 'detailScale', 'material', 'inherit');
  if (r.cage) r.cage = putAfter(r.cage, 'print', 'material', 'inherit');
  if (r.weld) r.weld = putAfter(r.weld, 'preview', 'tint', false);
  return 'FB' + hash6(JSON.stringify(r));
}
function putAfter(o, after, key, val) { // a copy of o with key: val inserted right after `after` (at the end if it's missing)
  if (key in o) return o;
  const out = {}; let done = false;
  for (const [k, v] of Object.entries(o)) { out[k] = v; if (k === after) { out[key] = val; done = true; } }
  if (!done) out[key] = val;
  return out;
}
// v0.6.2: extra rail-hole positions in the bracket file names: _adj4x5 (4 positions, 5 mm) or _adj4x2r5 (grid, 5 mm rows)
const adjTag = (ctx) => { const a = ctx.adj; if (!a || !a.on) return ''; return `_adj${a.bs.length}x${a.mode === 'grid' ? `${a.rows}r${+a.pitchZ.toFixed(1)}` : +a.pitchX.toFixed(1)}`; };
const san = (s) => String(s).replace(/[^A-Za-z0-9.@+×x_-]+/g, '').replace(/×/g, 'x');
export function partFileName(id, part, model) {
  const ctx = model.ctx, d = ctx.deck, r = ctx.r;
  const sz = part.props.bbox; const L = (sz.mx[0] - sz.mn[0]).toFixed(0), W = (sz.mx[1] - sz.mn[1]).toFixed(0), H = (sz.mx[2] - sz.mn[2]).toFixed(0);
  let desc;
  switch (part.part) {
    case 'deck': desc = `deck_${d.len.toFixed(0)}x${d.w.toFixed(0)}x${d.plateT}_${r.deck.surface}_${r.deck.heightMode}_${r.clr.mode}`; break;
    case 'rack': desc = `headache_${W}x${H}_${r.rack.style}_${r.rack.attach}`; break;
    default:
      if (part.part.startsWith('saddle')) desc = `${part.part}_${(ctx.rail.outside + 2 * ctx.fit).toFixed(1)}in_M${ctx.mnt.bolt}${adjTag(ctx)}`;
      else if (part.part.startsWith('shim_') && ctx.adj) desc = `${part.part}_${ctx.adj.lifts[+part.part.slice(5)]}mm`;
      else if (part.part === 'cage' && ctx.cage) desc = `cage_${ctx.cage.p.style}_${L}x${W}x${H}_od${ctx.cage.p.od}${r.cage.seed != null ? '_s' + r.cage.seed : ''}`;
      else desc = `${part.part}_${L}x${W}x${H}`;
  }
  const piece = part.name !== part.part ? '_' + part.name.slice(part.part.length + 1) : '';
  return san(`${id}_${desc}${piece}`) + '.stl'; // v0.24.0: no material token at the end
}

export function couponFileName(recipe, process) { return san(`${setId(recipe)}_weld-coupon_${process}`) + '.stl'; }

// ---------- print frame + plate layout ----------
export const WELD_COLOR = '#C8CDD2';
// The print-frame transform of a mesh (same as toPrintFrame), as a point function, so a part and its separate
// weld beads land in the same place.
function printFrameFn(mesh, ori, shrinkPct = 0) {
  const f = oriFn(ori);
  const bb = meshProps(transformMesh(mesh, f)).bbox;
  const cx = (bb.mn[0] + bb.mx[0]) / 2, cy = (bb.mn[1] + bb.mx[1]) / 2, z0 = bb.mn[2], k = 1 + (shrinkPct || 0) / 100;
  return (q) => { const r = f(q); return [(r[0] - cx) * k, (r[1] - cy) * k, r[2] - z0]; };
}
// Items to print. With welds exported 'separate', an item carries its beads as `welds` (same print frame).
export function printItems(model) {
  const items = [], sep = model.ctx.r.weld && model.ctx.r.weld.export === 'separate';
  for (const p of model.parts) {
    const shrink = p.group === 'tpu' ? 0 : model.ctx.mat.shrink; // v0.24.0: one shrink for every part; the TPU mud flaps never scale
    let m, welds = null;
    if (sep && p.weld && p.meshNoWeld) {
      const fn = printFrameFn(p.mesh, p.ori, shrink);
      m = compactMesh(transformMesh(p.meshNoWeld, fn)); welds = compactMesh(transformMesh(p.weld, fn));
    } else m = compactMesh(toPrintFrame(p.mesh, p.ori, shrink));
    items.push({ part: p, mesh: m, welds, color: GROUPS[p.group]?.color || '#999999', size: p.printSize });
  }
  return items;
}
// Shelf-pack items onto plates (the flexible mud flaps on plates of their own). Returns [{flex, items:[{item, x, y, rot}]}].
// v0.45.0: a part larger than the bed gets a plate of its own; a plate's `w` × `h` is the room it takes (the bed, or that part)
export function layoutPlates(items, bed, gap = 6) {
  const byKind = new Map();
  for (const it of items) { const k = it.part.group === 'tpu'; if (!byKind.has(k)) byKind.set(k, []); byKind.get(k).push(it); }
  const plates = [];
  for (const [flex, list] of byKind) {
    const sorted = list.slice().sort((a, b) => Math.max(b.size[0], b.size[1]) - Math.max(a.size[0], a.size[1]));
    let plate = null, x = 0, y = 0, rowH = 0;
    const newPlate = () => { plate = { flex, items: [], w: bed[0], h: bed[1] }; plates.push(plate); x = 0; y = 0; rowH = 0; };
    for (const it of sorted.filter((q) => !q.part.fits)) { newPlate(); const [w, h] = it.size; plate.items.push({ item: it, x: 0, y: 0, w, h, rot: false }); plate.w = Math.max(bed[0], w); plate.h = Math.max(bed[1], h); }
    const rest = sorted.filter((it) => it.part.fits);
    if (rest.length) newPlate();
    for (const it of rest) {
      let w = it.size[0], h = it.size[1], rot = false;
      if (w > bed[0] && h <= bed[0]) { [w, h] = [h, w]; rot = true; }
      if (x + w > bed[0] && x > 0) { x = 0; y += rowH + gap; rowH = 0; }
      if (y + h > bed[1] && (x > 0 || y > 0)) { newPlate(); }
      plate.items.push({ item: it, x, y, w, h, rot });
      x += w + gap; rowH = Math.max(rowH, h);
    }
  }
  return plates;
}

// ---------- BOM ----------
export function bomText(model, id, link) {
  const ctx = model.ctx, r = ctx.r, L = [];
  const now = new Date();
  L.push(`${APP_NAME} v${APP_VERSION} — set ${id}`);
  L.push(`Exported ${now.toISOString().slice(0, 16).replace('T', ' ')} UTC`);
  L.push('');
  L.push('VEHICLE');
  L.push(`  Wheelbase ${ctx.wb} mm · track ${r.veh.track} mm · tire ${r.veh.tireDia} × ${r.veh.tireW} mm`);
  L.push(`  Up-travel ${ctx.tire.bump} mm · articulation allowance ${ctx.tire.articUse}° · steer ${ctx.tire.steer}°`);
  L.push(`  Rails: inside ${ctx.rail.inside} · outside ${ctx.rail.outside} · thickness ${ctx.rail.t} · height ${ctx.rail.h} · top z ${ctx.rail.top}`);
  const pre = PRESETS.chassis[r.veh.preset];
  if (pre && pre.est) {
    const m = (r.frame && r.frame.meas && r.frame.meas[r.veh.preset]) || {}, mk = Object.keys(MEAS_FIELDS).filter((k) => m[k] != null);
    L.push(`  Frame: ${pre.label}${mk.length ? ` · measured ${mk.map((k) => `${MEAS_FIELDS[k].short} ${m[k]}`).join(', ')}${m.date ? ` (${m.date})` : ''}` : ''}${ctx.frameEst && ctx.frameEst.length ? ` · still estimated: ${ctx.frameEst.map((k) => MEAS_FIELDS[k].short).join(', ')}` : ''}`);
  }
  if (ctx.body.rockerSet) L.push(`  Body rocker line z ${ctx.body.rockerZ}`);
  if (ctx.slider) L.push(`  Rock sliders: ${ctx.slider.len} long × ${ctx.slider.w} wide, centred ${r1(ctx.slider.at)} mm forward of the rear axle${ctx.slider.auto ? ' (auto)' : ''}, slider body z ${r1(ctx.slider.z0)}–${r1(ctx.slider.zBody)}`);
  if (r.comp && r.comp.on) L.push(`  Competition: ${(COMP_CLASSES[r.comp.cls] || { label: r.comp.cls }).label} · max tire ${r.comp.maxTireOD} mm${r.comp.noRearSteer !== false ? ' · no rear steer' : ''}${r.comp.tireInsideBed ? ' · tire inside the bed' : ''}${r.comp.notes ? ` · ${r.comp.notes}` : ''}`);
  L.push('');
  L.push('DECK');
  L.push(`  ${ctx.deck.len.toFixed(1)} × ${ctx.deck.w} mm, top z ${ctx.deck.topZ.toFixed(1)} (${r.deck.heightMode}), surface ${r.deck.surface}, clearance ${r.clr.mode}`);
  L.push(`  Front x ${ctx.deck.xF.toFixed(1)} · rear x ${ctx.deck.xR.toFixed(1)} (${(-ctx.wb - ctx.deck.xR).toFixed(1)} behind the rear axle) · cab gap ${ctx.cab.gap}`);
  L.push(`  Full scale at 1/${ctx.scaleDen}: ${(ctx.deck.len * ctx.scaleDen / 304.8).toFixed(1)} × ${(ctx.deck.w * ctx.scaleDen / 304.8).toFixed(1)} ft`);
  L.push('');
  const wp = model.metrics.wheelPos;
  if (wp) {
    L.push('WHEEL POSITION (rear tire)');
    L.push(`  Bed front → front of rear tire: ${r1(wp.bedToTire)} mm`);
    if (wp.bedToOpening != null) L.push(`  Bed front → wheel opening: ${r1(wp.bedToOpening)} mm`);
    L.push(`  Rear tire → deck end: ${wp.tireToDeck >= 0 ? r1(wp.tireToDeck) + ' mm' : `the deck ends ${r1(-wp.tireToDeck)} mm ahead of the tire back`}`);
    if (wp.rearMost != null) L.push(`  Rear tire → rearmost point (${wp.rearMostPart}): ${wp.tireToRear >= 0 ? r1(wp.tireToRear) + ' mm' : `it ends ${r1(-wp.tireToRear)} mm ahead of the tire back`}`);
    if (wp.openingToDeck != null) L.push(`  Wheel opening → deck end: ${r1(wp.openingToDeck)} mm`);
    L.push(`  Rear axle → deck front ${r1(wp.axleToFront)} · → deck end ${r1(wp.axleToEnd)} · tire ${r1(wp.tireLen)} long`);
    L.push('');
  }
  L.push('PARTS');
  for (const p of model.parts) {
    L.push(`  ${p.label} — ${partFileName(id, p, model)}`);
    L.push(`      Print size ${p.printSize.map((v) => v.toFixed(1)).join(' × ')} mm · orientation ${oriLabel(p.ori)} · about ${p.grams.toFixed(0)} g · ${p.watertight ? 'watertight' : 'NOT watertight'}`);
  }
  L.push(`  Total about ${model.metrics.mass.toFixed(0)} g (3 perimeters + ${r.print.infill}% infill estimate)`);
  const wi = model.metrics.welds;
  if (wi) L.push(`  Weld beads: ${wi.beads} beads on ${new Set(model.parts.flatMap((p) => p.seams || [])).size} seams, ${(wi.len / 1000).toFixed(2)} m, about ${wi.grams.toFixed(1)} g (look ${r.weld.look}, skill ${r.weld.skill}, ${r.weld.process}, exported ${r.weld.export === 'separate' ? 'as separate bead objects' : 'merged into each part'})`);
  L.push('');
  const screws = model.bom.filter((b) => b.kind === 'screw'), other = model.bom.filter((b) => b.kind !== 'screw');
  if (screws.length) {
    L.push('SCREWS');
    for (const s of screws) L.push(`  ${s.qty} × ${s.size} × ${s.len ?? '??'} — ${s.what}${s.math ? `  [${s.math} → ${s.len ?? 'no stock length'}]` : ''}`);
    L.push('');
  }
  if (other.length) { L.push('HARDWARE & EXTRAS'); for (const s of other) L.push(`  ${s.qty} × ${s.size} — ${s.what}`); L.push(''); }
  L.push('CHECKS');
  for (const c of model.checks) L.push(`  ${c.level.toUpperCase().padEnd(4)} ${c.msg}`);
  L.push('');
  L.push(`Departure angle: ${model.metrics.departure >= 89.99 ? '90° (tire-limited)' : model.metrics.departure.toFixed(1) + '°'}`);
  if (model.metrics.departureFlaps != null && model.metrics.departureFlaps < model.metrics.departure - 0.05) L.push(`  with TPU mud flaps: ${model.metrics.departureFlaps.toFixed(1)}° (they fold on contact)`);
  const bo = model.metrics.breakover;
  if (bo && bo.at) L.push(`Breakover angle: ${bo.angle.toFixed(1)}° (${bo.withSliders ? 'flatbed parts + sliders' : 'flatbed parts only'}; limited by ${bo.part}, ${r1(bo.at[0] + ctx.wb)} mm forward of the rear axle, ${r1(bo.at[2])} mm up)`);
  for (const f of model.ctx.flaps || []) if (f.ok) L.push(`Mud flap ${f.name}: ${f.w.toFixed(1)} wide × ${f.h.toFixed(1)} tall × ${f.t} thick, ${f.ground.toFixed(1)} mm off the ground, ${f.gap} mm behind the swept tire; tab slot ${(f.t + 2 * f.fit).toFixed(2)} mm`);
  L.push('');
  L.push('DESIGN LINK (reopens this exact build)');
  L.push(`  ${link}`);
  return L.join('\n');
}
export function designLink(base, recipe) { return `${base.split('#')[0]}#cfg=${encodeRecipe(recipe)}`; }
