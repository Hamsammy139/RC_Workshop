// ---- export.js ----
self.__ACC['export.js'] = (function () {
'use strict';
// export.js — binary STL and design links.
const { APP_NAME, APP_VERSION, encodeRecipe } = self.__ACC['kernel.js'];
// v0.13.0 (Release B): the page's one STL writer (src/shell/zip.js stlBytes), fed this module's own header bytes (name +
// version, printable ASCII, at most 79, zero-padded) and the triangles unrolled at full precision, so the bytes are as before
function stlBinary(m, name = 'part') {
  const head = `${APP_NAME} ${APP_VERSION} ${name}`.replace(/[^\x20-\x7e]/g, '').slice(0, 79), hb = new Uint8Array(80);
  for (let i = 0; i < head.length; i++) hb[i] = head.charCodeAt(i);
  const n = m.idx.length / 3, p = m.pos, soup = new Float64Array(n * 9);
  for (let t = 0, o = 0; t < n; t++) for (let k = 0; k < 3; k++) { const q = m.idx[t * 3 + k] * 3; soup[o++] = p[q]; soup[o++] = p[q + 1]; soup[o++] = p[q + 2]; }
  return stlBytes(soup, hb);
}
function designLink(base, recipe) { return `${base.split('#')[0]}#cfg=${encodeRecipe(recipe)}`; }

// ---------- zip (store only): v0.13.0, the page's one writer (src/shell/zip.js makeZip) ----------
function zipStore(files) { return makeZip(files); } // files: [{name, data: Uint8Array|string}]

// ---------- 3MF: one colored object per paint group, all in the print frame (multi-material ready) ----------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function make3MF(items, recipe, title) { // items: [{name, mesh, color}]
  const mats = [...new Set(items.map((i) => i.color.toUpperCase()))];
  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n<metadata name="Title">${esc(title)}</metadata>\n<metadata name="Application">${esc(APP_NAME)} ${APP_VERSION}</metadata>\n<resources>\n<basematerials id="1">\n`;
  for (const c of mats) xml += `<base name="${esc(c)}" displaycolor="${c}FF"/>\n`;
  xml += '</basematerials>\n';
  items.forEach((it, k) => {
    const m = it.mesh, v = [], t = [];
    for (let i = 0; i < m.pos.length; i += 3) v.push(`<vertex x="${m.pos[i].toFixed(4)}" y="${m.pos[i + 1].toFixed(4)}" z="${m.pos[i + 2].toFixed(4)}"/>`);
    for (let i = 0; i < m.idx.length; i += 3) t.push(`<triangle v1="${m.idx[i]}" v2="${m.idx[i + 1]}" v3="${m.idx[i + 2]}"/>`);
    xml += `<object id="${k + 2}" name="${esc(it.name)}" type="model" pid="1" pindex="${mats.indexOf(it.color.toUpperCase())}"><mesh><vertices>\n${v.join('\n')}\n</vertices><triangles>\n${t.join('\n')}\n</triangles></mesh></object>\n`;
  });
  xml += `<object id="${items.length + 2}" name="${esc(title)}" type="model"><components>${items.map((_, k) => `<component objectid="${k + 2}"/>`).join('')}</components></object>\n`;
  xml += `</resources>\n<build>\n<item objectid="${items.length + 2}"/>\n</build>\n</model>\n`;
  const ct = `<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="json" ContentType="application/json"/></Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`;
  return zipStore([{ name: '[Content_Types].xml', data: ct }, { name: '_rels/.rels', data: rels }, { name: '3D/3dmodel.model', data: xml }, { name: 'Metadata/rc-accessory-recipe.json', data: JSON.stringify(recipe, null, 1) }]);
}

return { stlBinary, designLink, zipStore, make3MF };
})();

