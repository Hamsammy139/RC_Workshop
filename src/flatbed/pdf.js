// pdf.js — v0.6.4 measurement PDF. A small PDF 1.4 writer (no libraries: base-14 Helvetica / Helvetica-Bold /
// Courier with WinAnsiEncoding, vector paths, Flate via CompressionStream when the browser has it) plus the page layout
// of the measurement sheet. Coordinates are written in points (1 mm = 72 / 25.4 pt) so a 50 mm bar is 141.73 pt.
import { dimGeom, drawViews, bedViews } from './drawing.js';
import { hash6 } from './kernel.js';

export const PT = 72 / 25.4;
export const PAPER = { letter: { w: 215.9, h: 279.4, m: 12.7 }, a4: { w: 210, h: 297, m: 12 } };

// ---------------- text: WinAnsi encoding and widths ----------------
const WIN_HI = { '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f };
// glyphs WinAnsi lacks → plain stand-ins (spec §3.2)
export const GLYPH_FALLBACK = { '−': '-', '≈': '~', '≤': '<=', '≥': '>=', '→': '->', '←': '<-', '↑': '^', '↓': 'v', '✓': 'OK', '✗': 'X', '│': '|', '‒': '-', '‐': '-', '‑': '-', ' ': ' ', ' ': ' ', ' ': ' ', ' ': ' ', '′': "'", '″': '"', '⌀': 'Ø', '∅': 'Ø', '×': '×' };
export function winAnsi(str) { // → array of byte codes
  const out = [];
  for (const ch of String(str)) {
    if (GLYPH_FALLBACK[ch] && GLYPH_FALLBACK[ch] !== ch) { for (const c of GLYPH_FALLBACK[ch]) out.push(...winAnsi(c)); continue; }
    const c = ch.codePointAt(0);
    if (c === 9) out.push(32);
    else if (c >= 32 && c < 127) out.push(c);
    else if (c >= 0xa0 && c <= 0xff) out.push(c);
    else if (WIN_HI[ch]) out.push(WIN_HI[ch]);
    else out.push(63); // '?'
  }
  return out;
}
// Helvetica / Helvetica-Bold advance widths (AFM, /1000 em) for 32..126, then the WinAnsi extras used here
const HV = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const HB = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
const HX = { 0xd7: [584, 584], 0xb1: [584, 584], 0xb0: [400, 400], 0xd8: [778, 778], 0xb7: [278, 278], 0x85: [1000, 1000], 0x96: [556, 556], 0x97: [1000, 1000], 0x92: [222, 278], 0x91: [222, 278], 0x93: [333, 500], 0x94: [333, 500], 0xb2: [333, 333], 0xb3: [333, 333], 0xb5: [556, 611], 0x95: [350, 350], 0xe9: [556, 556], 0xbd: [834, 834] };
export function textWidth(str, font, sizePt) { // → mm
  const codes = winAnsi(str); let w = 0;
  for (const c of codes) {
    if (font === 'C') w += 600;
    else if (c >= 32 && c <= 126) w += (font === 'B' ? HB : HV)[c - 32];
    else w += (HX[c] || [556, 556])[font === 'B' ? 1 : 0];
  }
  return (w / 1000) * sizePt / PT;
}
const escStr = (codes) => { let s = ''; for (const c of codes) { if (c === 40 || c === 41 || c === 92) s += '\\' + String.fromCharCode(c); else if (c < 32 || c > 126) s += '\\' + c.toString(8).padStart(3, '0'); else s += String.fromCharCode(c); } return s; };
const n = (v) => { const r = Math.round(v * 100) / 100; return Object.is(r, -0) ? '0' : String(r); };
export function wrapText(str, font, sizePt, width) {
  const out = [];
  for (const para of String(str).split('\n')) {
    const words = para.split(/(\s+)/); let line = '';
    for (const w of words) {
      const cand = line + w;
      if (textWidth(cand.trimEnd(), font, sizePt) <= width || !line.trim()) {
        if (!line.trim() && textWidth(w, font, sizePt) > width) { // one long word: hard-break it
          let chunk = '';
          for (const ch of w) { if (textWidth(chunk + ch, font, sizePt) > width && chunk) { out.push(chunk); chunk = ''; } chunk += ch; }
          line = chunk;
        } else line = cand;
      } else { out.push(line.trimEnd()); line = w.trimStart(); }
    }
    out.push(line.trimEnd());
  }
  return out;
}

// ---------------- the document ----------------
const FONT = { H: 'F1', B: 'F2', C: 'F3' };
export class PdfDoc {
  constructor() { this.pages = []; }
  addPage(w, h) { const p = { w, h, ops: [] }; this.pages.push(p); this.cur = p; return p; }
  // mm, y measured from the page top
  X(x) { return n(x * PT); } Y(y) { return n((this.cur.h - y) * PT); }
  op(s) { this.cur.ops.push(s); }
  style(st = {}) {
    const o = [];
    if (st.stroke) o.push(`${st.stroke.map(n).join(' ')} RG`);
    if (st.fill) o.push(`${st.fill.map(n).join(' ')} rg`);
    o.push(`${n((st.w ?? 0.2) * PT)} w`);
    o.push(st.dash ? `[${st.dash.map((v) => n(v * PT)).join(' ')}] 0 d` : '[] 0 d');
    o.push(`${st.cap ?? 0} J`);
    return o.join(' ');
  }
  paint(st) { return st.fill && st.stroke ? 'B' : st.fill ? 'f' : 'S'; }
  line(x1, y1, x2, y2, st) { this.op(`${this.style(st)} ${this.X(x1)} ${this.Y(y1)} m ${this.X(x2)} ${this.Y(y2)} l S`); }
  rect(x, y, w, h, st) { this.op(`${this.style(st)} ${this.X(x)} ${this.Y(y + h)} ${n(w * PT)} ${n(h * PT)} re ${this.paint(st)}`); }
  poly(pts, st, close = true) { if (pts.length < 2) return; this.op(`${this.style(st)} ${pts.map((p, i) => `${this.X(p[0])} ${this.Y(p[1])} ${i ? 'l' : 'm'}`).join(' ')}${close ? ' h' : ''} ${this.paint(st)}`); }
  circle(cx, cy, r, st) {
    const k = 0.5523 * r, X = (v) => this.X(v), Y = (v) => this.Y(v);
    this.op(`${this.style(st)} ${X(cx + r)} ${Y(cy)} m ${X(cx + r)} ${Y(cy - k)} ${X(cx + k)} ${Y(cy - r)} ${X(cx)} ${Y(cy - r)} c ${X(cx - k)} ${Y(cy - r)} ${X(cx - r)} ${Y(cy - k)} ${X(cx - r)} ${Y(cy)} c ${X(cx - r)} ${Y(cy + k)} ${X(cx - k)} ${Y(cy + r)} ${X(cx)} ${Y(cy + r)} c ${X(cx + k)} ${Y(cy + r)} ${X(cx + r)} ${Y(cy + k)} ${X(cx + r)} ${Y(cy)} c h ${this.paint(st)}`);
  }
  // text: y = baseline (mm from the top); align left / center / right; rot = degrees counter-clockwise
  text(x, y, str, o = {}) {
    const size = o.size || 9, font = o.font || 'H', col = o.color || [0, 0, 0];
    const w = textWidth(str, font, size), dx = o.align === 'center' ? -w / 2 : o.align === 'right' ? -w : 0;
    const a = ((o.rot || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    const px = x * PT + (dx * PT) * c, py = (this.cur.h - y) * PT + (dx * PT) * s;
    this.op(`BT ${col.map(n).join(' ')} rg /${FONT[font]} ${n(size)} Tf ${n(c)} ${n(s)} ${n(-s)} ${n(c)} ${n(px)} ${n(py)} Tm (${escStr(winAnsi(str))}) Tj ET`);
    return w;
  }
  clip(x, y, w, h) { this.op(`q ${this.X(x)} ${this.Y(y + h)} ${n(w * PT)} ${n(h * PT)} re W n`); }
  unclip() { this.op('Q'); }
  async bytes(meta = {}) {
    const enc = (s) => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 0xff; return u; };
    const chunks = [], offs = []; let len = 0;
    const push = (u) => { chunks.push(u); len += u.length; };
    const obj = (i, body) => { offs[i] = len; push(enc(`${i} 0 obj\n`)); for (const b of [].concat(body)) push(typeof b === 'string' ? enc(b) : b); push(enc('\nendobj\n')); };
    push(enc('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'));
    const np = this.pages.length, first = 6; // 1 catalog, 2 pages, 3-5 fonts, then page + content pairs, then info
    const kids = this.pages.map((_, i) => `${first + 2 * i} 0 R`).join(' ');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, `<< /Type /Pages /Kids [${kids}] /Count ${np} >>`);
    obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    obj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    obj(5, '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>');
    const canZip = !meta.noCompress && typeof CompressionStream !== 'undefined';
    for (let i = 0; i < np; i++) {
      const p = this.pages[i], raw = enc(p.ops.join('\n'));
      let data = raw, filt = '';
      if (canZip) { data = await deflate(raw); filt = ' /Filter /FlateDecode'; }
      obj(first + 2 * i, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(p.w * PT)} ${n(p.h * PT)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${first + 2 * i + 1} 0 R >>`);
      obj(first + 2 * i + 1, [`<< /Length ${data.length}${filt} >>\nstream\n`, data, '\nendstream']);
    }
    const infoId = first + 2 * np;
    const pstr = (s) => `(${escStr(winAnsi(s))})`;
    obj(infoId, `<< /Title ${pstr(meta.title || 'Measurements')} /Producer ${pstr(meta.producer || 'pdf.js')}${meta.date ? ` /CreationDate (D:${meta.date.replace(/[-:T]/g, '').slice(0, 14)}Z)` : ''} >>`);
    const xref = len, cnt = infoId + 1;
    let x = `xref\n0 ${cnt}\n0000000000 65535 f \n`;
    for (let i = 1; i < cnt; i++) x += `${String(offs[i]).padStart(10, '0')} 00000 n \n`;
    const id = meta.id || '0'.repeat(32);
    x += `trailer\n<< /Size ${cnt} /Root 1 0 R /Info ${infoId} 0 R /ID [<${id}> <${id}>] >>\nstartxref\n${xref}\n%%EOF\n`;
    push(enc(x));
    const out = new Uint8Array(len); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; }
    return out;
  }
}
async function deflate(u8) {
  const s = new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

// ---------------- drawing styles on paper (white) ----------------
const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const dark = (c, k = 0.72) => c.map((v) => v * k);
const tint = (c, k = 0.22) => c.map((v) => 1 - (1 - v) * k);
const GRP = { deck: '#35A7E0', rack: '#E9A13B', boxes: '#5BC08A', mounts: '#8FA6B2', stakes: '#C9A46B', rear: '#B48EDB', tpu: '#4B5A63', body: '#5FC1C9', cage: '#D9645A', clear: '#E9A13B' };
const GREY = [0.45, 0.5, 0.53], INK = [0.1, 0.12, 0.14], RED = [0.8, 0.25, 0.18], AMB = [0.75, 0.47, 0.08], BLUE = [0.1, 0.45, 0.72], ORG = [0.85, 0.5, 0.15];
const ST = {
  ground: { stroke: GREY, w: 0.3 }, rail: { stroke: GREY, w: 0.25, dash: [1.2, 0.8] }, railT: { stroke: INK, w: 0.3, fill: [0.93, 0.94, 0.95] },
  tire: { stroke: [0.55, 0.6, 0.63], w: 0.3 }, tireB: { stroke: [0.6, 0.65, 0.68], w: 0.2, dash: [0.8, 0.8] }, axle: { fill: [0.45, 0.5, 0.53] },
  sweep: { stroke: RED, w: 0.2, dash: [0.6, 0.6] }, cab: { stroke: GREY, w: 0.25, dash: [1.6, 0.8] }, cabwin: { stroke: GREY, w: 0.18 },
  ko: { stroke: RED, w: 0.25, fill: [1, 0.9, 0.88] }, shk: { stroke: ORG, w: 0.2, dash: [0.8, 0.4] }, slider: { stroke: AMB, w: 0.2, dash: [0.6, 0.4] },
  dep: { stroke: RED, w: 0.25, dash: [2, 0.8] }, bo: { stroke: AMB, w: 0.22, dash: [1.2, 0.8] }, weld: { stroke: GREY, w: 0.12 },
  ext: { stroke: [0.55, 0.6, 0.63], w: 0.12 }, dim: { stroke: INK, w: 0.15 }, ctr: { stroke: INK, w: 0.12 }, holeC: { stroke: INK, w: 0.22 },
  axleL: { stroke: RED, w: 0.25, dash: [2.4, 0.8, 0.4, 0.8] }, ruler: { stroke: INK, w: 0.15 }, tmpl: { stroke: INK, w: 0.35 },
};
function styleFor(cls) {
  const c = String(cls || '').split(/\s+/);
  const g = c.find((q) => q.startsWith('g-'));
  if (g) {
    const col = hex(GRP[g.slice(2)] || '#8FA6B2'), s = { stroke: dark(col), w: 0.25 };
    if (c.includes('under')) s.dash = [1, 0.6];
    if (c.includes('cut')) { s.dash = [0.4, 0.6]; s.w = 0.2; }
    if (c.includes('hole')) { s.fill = INK; delete s.stroke; }
    if (g === 'g-clear') s.dash = [0.8, 0.6];
    return s;
  }
  for (const k of ['ground', 'railT', 'rail', 'tireB', 'tire', 'axleL', 'axle', 'sweep', 'cabwin', 'cab', 'ko', 'shk', 'slider', 'dep', 'bo', 'weld', 'ext', 'dim', 'ctr', 'holeC', 'ruler', 'tmpl']) if (c.includes(k)) return ST[k];
  return { stroke: INK, w: 0.2 };
}
const tubeCol = (cls) => (String(cls).includes('shkT') ? [0.98, 0.84, 0.66] : [0.96, 0.76, 0.73]);
const textCol = (cls) => { const c = String(cls); return c.includes('sig') ? BLUE : c.includes('amb') ? AMB : c.includes('dep') ? RED : c.includes('bo') || c.includes('sl') ? AMB : c.includes('muted') ? GREY : INK; };

// Draw a display-list view: (u, v) → page (x0 + (u − u0)·s, y0 + (v1 − v)·s); fs = label size (pt)
export function drawView(doc, v, x0, y0, s, fs = 6) {
  const P = (u, w) => [x0 + (u - v.u0) * s, y0 + (v.v1 - w) * s];
  for (const it of v.items) {
    if (it.t === 'rect') { const a = P(Math.min(it.a0, it.a1), Math.max(it.b0, it.b1)); doc.rect(a[0], a[1], Math.abs(it.a1 - it.a0) * s, Math.abs(it.b1 - it.b0) * s, styleFor(it.cls)); }
    else if (it.t === 'line') { const a = P(it.a0, it.b0), b = P(it.a1, it.b1); doc.line(a[0], a[1], b[0], b[1], styleFor(it.cls)); }
    else if (it.t === 'tube') { const a = P(it.a0, it.b0), b = P(it.a1, it.b1); doc.line(a[0], a[1], b[0], b[1], { stroke: tubeCol(it.cls), w: Math.max(0.2, it.w * s), cap: 1 }); }
    else if (it.t === 'circle') { const a = P(it.a, it.b); doc.circle(a[0], a[1], it.r * s, styleFor(it.cls)); }
    else if (it.t === 'poly') doc.poly(it.pts.map((q) => P(q[0], q[1])), styleFor(it.cls));
    else if (it.t === 'text') {
      const a = P(it.a, it.b), cls = String(it.cls), size = cls.includes('rulerT') ? fs * 0.85 : cls.includes('hl') ? fs : cls.includes('vt') ? fs * 1.4 : fs;
      doc.text(a[0], a[1], String(it.s), { size, font: cls.includes('hl') || cls.includes('lblK') ? 'B' : 'H', color: textCol(cls), align: it.anchor === 'start' ? 'left' : it.anchor === 'end' ? 'right' : 'center' });
    } else if (it.t === 'dim') {
      const gq = dimGeom(it), A = P(gq.A[0], gq.A[1]), B = P(gq.B[0], gq.B[1]), e1 = P(it.a0, it.b0), e2 = P(it.a1, it.b1);
      const t1 = P(gq.A[0] + gq.nx * 2, gq.A[1] + gq.ny * 2), t2 = P(gq.B[0] + gq.nx * 2, gq.B[1] + gq.ny * 2);
      doc.line(e1[0], e1[1], t1[0], t1[1], ST.ext); doc.line(e2[0], e2[1], t2[0], t2[1], ST.ext);
      const col = textCol(it.cls), st = { stroke: col, w: 0.15 };
      doc.line(A[0], A[1], B[0], B[1], st);
      const L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, ux = (B[0] - A[0]) / L, uy = (B[1] - A[1]) / L, ah = Math.min(1.4, L / 3), aw = ah * 0.32;
      for (const [p, sg] of [[A, 1], [B, -1]]) doc.poly([p, [p[0] + sg * ux * ah - uy * aw, p[1] + sg * uy * ah + ux * aw], [p[0] + sg * ux * ah + uy * aw, p[1] + sg * uy * ah - ux * aw]], { fill: col });
      const lp = P(gq.mx, gq.my);
      doc.text(lp[0], lp[1], String(it.label), { size: fs, color: col, align: 'center', rot: -gq.rot });
    }
  }
}
const NICE = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 15, 20];
export function niceScale(w, h, aw, ah) { for (const k of NICE) if (w / k <= aw + 1e-9 && h / k <= ah + 1e-9) return k; return Math.max(w / aw, h / ah); }
const fmtScale = (k) => `1 : ${Number.isInteger(k) ? k : k.toFixed(1)}`;

// ---------------- the measurement sheet ----------------
export async function measurementPDF(model, rep, opt = {}) {
  const paper = PAPER[rep.exp && rep.exp.paper] || PAPER.letter, M = paper.m;
  const doc = new PdfDoc(), meta = rep.meta;
  const plan = []; // for tests: [{title, kind, tiles}]
  let y = 0, pageTitle = '';
  const pw = () => doc.cur.w, ph = () => doc.cur.h, aw = () => pw() - 2 * M;
  const bottom = () => ph() - M - 8; // footer band
  const header = (t) => {
    doc.text(M, M + 3.2, `${meta.app} v${meta.version} · measurement sheet`, { size: 7, color: GREY });
    doc.text(pw() - M, M + 3.2, `${meta.setId}${meta.name ? ' · ' + meta.name : ''}`, { size: 7, color: GREY, align: 'right' });
    doc.line(M, M + 5, pw() - M, M + 5, { stroke: [0.75, 0.78, 0.8], w: 0.2 });
    if (t) doc.text(M, M + 11, t, { size: 12, font: 'B' });
    y = M + (t ? 16 : 9);
  };
  const newPage = (t, land = false) => { doc.addPage(land ? paper.h : paper.w, land ? paper.w : paper.h); pageTitle = t || pageTitle; header(t); };
  const need = (h, cont) => { if (y + h > bottom()) { newPage(cont ? `${pageTitle} (continued)` : pageTitle); return true; } return false; };
  const h2 = (t) => { need(14); y += 2; doc.text(M, y + 4, t, { size: 10, font: 'B', color: BLUE }); y += 7; };
  const para = (t, o = {}) => { const size = o.size || 8, lines = wrapText(t, o.font || 'H', size, aw() - (o.indent || 0)); for (const L of lines) { need(size * 0.42 + 1); doc.text(M + (o.indent || 0), y + size * 0.36, L, { size, font: o.font || 'H', color: o.color || INK }); y += size * 0.42 + 0.9; } y += o.after ?? 1.5; };
  const EST = 'est.';
  // key / value rows: label | value (+ est.) | note
  const kvRows = (rows, o = {}) => {
    const kw = o.kw || 66, vw = o.vw || 54, nw = aw() - kw - vw, size = 8;
    for (const r of rows) {
      const kl = wrapText(r.k, 'H', size, kw - 2), vl = wrapText(r.s + (r.est ? '' : ''), 'B', size, vw - (r.est ? 9 : 2)), nl = r.note ? wrapText(r.note, 'H', 7, nw) : [];
      const hgt = Math.max(kl.length, vl.length, nl.length) * 3.6 + 1.6;
      need(hgt, true);
      kl.forEach((L, i) => doc.text(M, y + 3 + i * 3.6, L, { size, color: [0.25, 0.28, 0.3] }));
      vl.forEach((L, i) => { const w = doc.text(M + kw, y + 3 + i * 3.6, L, { size, font: 'B' }); if (r.est && i === 0) doc.text(M + kw + w + 1.2, y + 3, EST, { size: 7, font: 'B', color: AMB }); });
      nl.forEach((L, i) => doc.text(M + kw + vw, y + 3 + i * 3.6, L, { size: 7, color: GREY }));
      y += hgt; doc.line(M, y - 0.6, pw() - M, y - 0.6, { stroke: [0.88, 0.9, 0.91], w: 0.15 });
    }
    y += 2;
  };
  // tables: cols [{h, w (mm, last = rest), a: 'l'|'r'|'c', f: font}], rows of strings
  const table = (cols, rows, o = {}) => {
    const size = o.size || 7, lh = size * 0.42 + 0.6, W = aw();
    const ws = cols.map((c) => c.w || 0); const rest = W - ws.reduce((a, b) => a + b, 0); const nz = ws.filter((w) => !w).length;
    const cw = ws.map((w) => w || rest / Math.max(1, nz));
    const head = () => {
      need(lh + 4, false); let x = M;
      doc.rect(M, y, W, lh + 1.6, { fill: [0.92, 0.94, 0.95] });
      cols.forEach((c, i) => { const tx = c.a === 'r' ? x + cw[i] - 1 : c.a === 'c' ? x + cw[i] / 2 : x + 1; doc.text(tx, y + lh, c.h, { size, font: 'B', align: c.a === 'r' ? 'right' : c.a === 'c' ? 'center' : 'left' }); x += cw[i]; });
      y += lh + 2.2;
    };
    head();
    rows.forEach((row, ri) => {
      const cells = row.map((v, i) => wrapText(v == null ? '' : String(v), cols[i].f || 'H', size, cw[i] - 2));
      const hgt = Math.max(...cells.map((c) => c.length)) * lh + 1.2;
      if (y + hgt > bottom()) { newPage(`${pageTitle.replace(/ \(continued\)$/, '')} (continued)`); head(); }
      if (o.zebra !== false && ri % 2) doc.rect(M, y - 0.4, W, hgt, { fill: [0.975, 0.98, 0.985] });
      let x = M;
      cells.forEach((ls, i) => { const c = cols[i], col = o.color ? o.color(row, i) : INK; ls.forEach((L, k) => { const tx = c.a === 'r' ? x + cw[i] - 1 : c.a === 'c' ? x + cw[i] / 2 : x + 1; doc.text(tx, y + lh - 0.4 + k * lh, L, { size, font: c.f || 'H', color: col, align: c.a === 'r' ? 'right' : c.a === 'c' ? 'center' : 'left' }); }); x += cw[i]; });
      y += hgt;
    });
    y += 3;
  };
  const scaleBar = (x, yy) => { // 50 mm bar + 100 mm line; true size only when printed at 100 %
    doc.rect(x, yy, 50, 1.6, { fill: INK }); doc.rect(x, yy, 25, 1.6, { fill: BLUE });
    for (const t of [0, 10, 20, 30, 40, 50]) doc.line(x + t, yy - 1, x + t, yy, { stroke: INK, w: 0.15 });
    doc.line(x + 60, yy + 0.8, x + 160, yy + 0.8, { stroke: INK, w: 0.25 }); doc.line(x + 60, yy - 1, x + 60, yy + 2.6, { stroke: INK, w: 0.25 }); doc.line(x + 160, yy - 1, x + 160, yy + 2.6, { stroke: INK, w: 0.25 });
    doc.text(x + 110, yy - 0.8, '100 mm', { size: 6.5, align: 'center' });
    doc.text(x, yy + 5.2, 'Print at 100 % / Actual size. This bar measures 50.0 mm.', { size: 7, font: 'B' });
  };

  // ===== page 1: summary =====
  newPage('Build summary');
  doc.text(M, y + 1, `${meta.style} on ${meta.frame}`, { size: 10, font: 'B' });
  doc.text(pw() - M, y + 1, `set ${meta.setId}${meta.date ? ' · ' + meta.date.slice(0, 10) : ''}`, { size: 9, align: 'right' });
  y += 6;
  para('Coordinates: x is mm forward of the rear axle (the same as the panel), y is out from the centreline (+ = left), z is up from the ground. All lengths in mm.', { size: 7.5, color: GREY });
  kvRows(rep.summary.key);
  if (rep.summary.est.length) {
    const t = `${rep.summary.est.length} value${rep.summary.est.length > 1 ? 's' : ''} still estimated: ${rep.summary.est.join(', ')}. Caliper ${rep.summary.est.length > 1 ? 'them' : 'it'} before the final print.`;
    const ls = wrapText(t, 'B', 8, aw() - 6); need(ls.length * 3.6 + 8);
    doc.rect(M, y, aw(), ls.length * 3.6 + 6.5, { fill: [1, 0.96, 0.88], stroke: AMB, w: 0.25 });
    ls.forEach((L, i) => doc.text(M + 3, y + 4.2 + i * 3.6, L, { size: 8, font: 'B', color: [0.45, 0.28, 0.02] }));
    y += ls.length * 3.6 + 6.5; doc.text(M + 3, y - 1.4, '"est." next to a value = the frame preset\'s estimate, not calipered on your truck.', { size: 6.5, color: AMB }); y += 3;
  }
  const ct = rep.summary.counts;
  h2(`Checks: ${ct.bad} bad · ${ct.warn} warn · ${ct.info} info · ${ct.ok} ok`);
  if (rep.summary.attention.length) for (const c of rep.summary.attention) para(`${c.level.toUpperCase()}  ${c.msg}`, { size: 7.5, color: c.level === 'bad' ? RED : AMB, after: 0.5 });
  else para('Nothing bad or to watch: every check passes.', { size: 7.5 });
  y += 1;
  para('Print every 1:1 page at 100 % (Actual size), never "Fit to page", and check the 50 mm bar with calipers before you drill.', { size: 8, font: 'B', after: 2 });
  // overview: side view, fit to the space left (or the next page)
  const views = drawViews(model);
  const side = views[0];
  {
    const vw = side.u1 - side.u0, vh = side.v1 - side.v0;
    let room = bottom() - y - 10; if (room < 55) { newPage('Overview'); room = bottom() - y - 10; }
    const k = niceScale(vw, vh, aw(), room), s = 1 / k;
    doc.text(M, y + 4, `SIDE · scale ${fmtScale(k)}`, { size: 9, font: 'B', color: BLUE });
    doc.text(pw() - M, y + 4, 'Not for measuring: use the dimensions or the 1:1 pages.', { size: 7, color: GREY, align: 'right' });
    y += 7; drawView(doc, side, M + (aw() - vw * s) / 2, y, s, 5.5); y += vh * s + 3;
    plan.push({ title: 'overview', scale: k });
  }

  // ===== vehicle, mounts, wheel position, shocks =====
  newPage('Vehicle and chassis');
  kvRows(rep.vehicle);
  h2('Frame and mounts'); kvRows(rep.mounts);
  if (rep.railHoles.length) {
    h2('Holes to drill in the frame rails');
    table([{ h: 'ID', w: 12 }, { h: 'x fwd of rear axle', w: 30, a: 'r' }, { h: 'below rail top', w: 26, a: 'r' }, { h: 'z (ground)', w: 22, a: 'r' }, { h: 'drill Ø', w: 16, a: 'r' }, { h: 'for' }],
      rep.railHoles.map((q) => [q.id, fmt(q.x), fmt(q.below), fmt(q.z), fmt(q.d), `${q.what}${q.main ? '' : ' (extra position)'}`]));
  }
  if (rep.wheel.length) { h2('Wheel position (rear tire)'); kvRows(rep.wheel); }
  if (rep.shocks.length) { h2('Rear shocks'); kvRows(rep.shocks); }

  // ===== drawings (fit to page, scale stated) =====
  newPage('Drawings');
  for (const v of views) {
    const vw = v.u1 - v.u0, vh = v.v1 - v.v0, maxH = (ph() - 2 * M - 30) / 2;
    const k = niceScale(vw, vh, aw(), maxH), s = 1 / k;
    need(vh * s + 12);
    doc.text(M, y + 4, `${v.title} · scale ${fmtScale(k)}`, { size: 10, font: 'B', color: BLUE });
    doc.text(pw() - M, y + 4, 'Not to scale for measuring', { size: 7, color: GREY, align: 'right' });
    y += 7; drawView(doc, v, M + (aw() - vw * s) / 2, y, s, Math.max(4.5, Math.min(6.5, 5 * s * PT / 1.1))); y += vh * s + 5;
    plan.push({ title: v.title, scale: k });
  }

  // ===== 1:1 pages =====
  const tiled = (v) => {
    const W = v.u1 - v.u0, H = v.v1 - v.v0, ov = 10;
    const areaFor = (land) => { const w = (land ? paper.h : paper.w) - 2 * M, h = (land ? paper.w : paper.h) - 2 * M - 16 - (v.note ? 8 : 0) - 20 - 8; return [w, h]; };
    const grid = (land) => { const [w, h] = areaFor(land); const c = W <= w ? 1 : Math.ceil((W - ov) / (w - ov)), r = H <= h ? 1 : Math.ceil((H - ov) / (h - ov)); return { land, w, h, c, r, n: c * r }; };
    const gp = grid(false), gl = grid(true), G = gl.n < gp.n ? gl : gp;
    const tiles = [];
    for (let j = 0; j < G.r; j++) for (let i = 0; i < G.c; i++) tiles.push({ i, j, lab: `${String.fromCharCode(65 + j)}${i + 1}` });
    for (const t of tiles) {
      newPage(`${v.title} · 1:1${tiles.length > 1 ? ` · tile ${t.lab} of ${tiles.length}` : ''}`, G.land);
      const wu = G.c === 1 ? W : G.w, hv = G.r === 1 ? H : G.h;
      const u0 = G.c === 1 ? v.u0 : v.u0 + t.i * (G.w - ov), v1 = G.r === 1 ? v.v1 : v.v1 - t.j * (G.h - ov);
      const ox = M + (G.c === 1 ? (G.w - W) / 2 : 0), oy = y + (G.r === 1 ? 0 : 0);
      if (v.note) { para(v.note, { size: 7.5, color: GREY, after: 1 }); }
      const top = y;
      doc.clip(ox - 0.01, top - 0.01, Math.min(wu, G.w) + 0.02, Math.min(hv, G.h) + 0.02);
      drawView(doc, { ...v, u0, v1 }, ox, top, 1, 6.5);
      doc.unclip();
      void oy;
      // crop marks + overlap guides when tiled
      if (tiles.length > 1) {
        const ww = Math.min(wu, G.w), hh = Math.min(hv, G.h), cm = { stroke: INK, w: 0.2 };
        for (const [cx, cy, sx, sy] of [[ox, top, 1, 1], [ox + ww, top, -1, 1], [ox, top + hh, 1, -1], [ox + ww, top + hh, -1, -1]]) { doc.line(cx, cy, cx + sx * 6, cy, cm); doc.line(cx, cy, cx, cy + sy * 6, cm); }
        if (t.i < G.c - 1) { doc.line(ox + ww - ov, top, ox + ww - ov, top + hh, { stroke: BLUE, w: 0.15, dash: [1, 1] }); doc.text(ox + ww - ov / 2, top + hh / 2, `overlap · ${String.fromCharCode(65 + t.j)}${t.i + 2} →`, { size: 6, color: BLUE, align: 'center', rot: 90 }); }
        if (t.j < G.r - 1) { doc.line(ox, top + hh - ov, ox + ww, top + hh - ov, { stroke: BLUE, w: 0.15, dash: [1, 1] }); doc.text(ox + ww / 2, top + hh - ov / 2 + 1, `overlap · ${String.fromCharCode(66 + t.j)}${t.i + 1} ↓`, { size: 6, color: BLUE, align: 'center' }); }
        // tile map
        const mx = pw() - M - G.c * 6, my = M + 7;
        for (const q of tiles) doc.rect(mx + q.i * 6, my + q.j * 4.4, 5.4, 3.8, q === t ? { fill: BLUE } : { stroke: GREY, w: 0.2 });
        doc.text(mx - 1.5, my + 3, 'tiles', { size: 6, color: GREY, align: 'right' });
      }
      scaleBar(M, ph() - M - 18);
    }
    plan.push({ title: v.title, oneToOne: true, tiles: tiles.length, landscape: G.land });
    return tiles.length;
  };
  const bv = rep.exp.oneToOne !== false ? bedViews(model, rep) : [];
  for (const v of bv) tiled(v);

  // ===== tables =====
  newPage('Hole table');
  para(`Every hole the parts carry, in the build's own frame (mm). Ø model includes the +${fmt(model.ctx.mat.holeComp, 2)} mm hole compensation where the nominal column is filled; pilots and dowel holes have none. "Cut" = the length of the cutting cylinder (it overshoots the part a little).`, { size: 7, color: GREY });
  if (rep.holes.length) table([{ h: 'ID', w: 10 }, { h: 'Part', w: 18 }, { h: 'Hole' }, { h: 'x fwd', w: 15, a: 'r' }, { h: 'y', w: 13, a: 'r' }, { h: 'z', w: 13, a: 'r' }, { h: 'axis', w: 9, a: 'c' }, { h: 'Ø model', w: 14, a: 'r' }, { h: 'Ø nom.', w: 13, a: 'r' }, { h: 'type', w: 15 }, { h: 'cut', w: 10, a: 'r' }, { h: 'fastener', w: 32 }],
    rep.holes.map((h) => [h.id, h.part, h.name, fmt(h.x), fmt(h.y), fmt(h.z), h.axis, fmt(h.d, 2), h.dNom == null ? '—' : fmt(h.dNom, 2), h.type, fmt(h.depth), h.fastener || '']), { size: 6.5 });
  else para('No holes.');
  newPage('Parts and print');
  table([{ h: 'File (in the zip)', f: 'C' }, { h: 'Part', w: 26 }, { h: 'Material', w: 15 }, { h: 'Orientation', w: 17 }, { h: 'Print size X × Y × Z', w: 30, a: 'r' }, { h: 'Bed 256 / 220', w: 24 }, { h: 'Piece', w: 15 }, { h: 'g', w: 8, a: 'r' }, { h: 'Tris · tight', w: 18, a: 'r' }],
    rep.parts.map((p) => [p.file, p.label, p.material, p.ori, p.size.map((v) => fmt(v)).join(' × '), `${p.fitsP2S || 'no'} / ${p.fitsS1 || 'no'}`, p.piece ? `${p.piece} ${p.joint}` : '', fmt0(p.grams), `${p.tris ?? '?'} · ${p.watertight ? 'OK' : 'OPEN'}${p.welds ? ' · welds ' + p.welds : ''}`]), { size: 6.3 });
  h2('Fit, joints and clearances'); kvRows(rep.fit, { kw: 52, vw: 96 });
  newPage('Hardware');
  if (rep.bom.length) table([{ h: 'Qty', w: 10, a: 'r' }, { h: 'Item', w: 34 }, { h: 'For' }, { h: 'Length math', w: 58 }],
    rep.bom.map((b) => [String(b.qty), `${b.size}${b.kind === 'screw' ? ` × ${b.len ?? '??'}` : ''}`, b.what, b.math ? `${b.math} → ${b.len ?? 'no stock length'}` : '']), { size: 7 });
  else para('No hardware.');
  newPage('Checks');
  let st = null;
  const lvlCol = (row, i) => (i === 0 ? ({ BAD: RED, WARN: AMB, INFO: BLUE, OK: [0.15, 0.55, 0.3] }[row[0]] || INK) : INK);
  const groups = []; for (const c of rep.checks) { if (c.step !== st) { groups.push({ step: c.stepLabel, rows: [] }); st = c.step; } groups[groups.length - 1].rows.push([c.level.toUpperCase(), c.msg + (c.fix ? `  (Fix: ${c.fix})` : '')]); }
  for (const gq of groups) { h2(gq.step); table([{ h: 'Level', w: 14, f: 'B' }, { h: 'Message' }], gq.rows, { size: 7, color: lvlCol }); }
  if (rep.exp.appendix !== false) {
    newPage('Appendix: recipe');
    para('Every recipe value. The design link below reopens this exact build in the app (open rc-flatbed-generator.html and add the #cfg=… part to its address).', { size: 7, color: GREY });
    // two columns of key = value lines, filled top to bottom then left to right on each page
    const colW = (aw() - 6) / 2, wrapped = rep.recipeLines.flatMap((L) => wrapText(L, 'C', 6.2, colW));
    let k = 0;
    while (k < wrapped.length) {
      const rowsLeft = Math.max(1, Math.floor((bottom() - y) / 2.75)), y0 = y;
      const left = wrapped.length - k, per = left >= 2 * rowsLeft ? rowsLeft : Math.ceil(left / 2); // balance the last page's columns
      for (let c = 0; c < 2 && k < wrapped.length; c++) { for (let q = 0; q < per && k < wrapped.length; q++, k++) doc.text(M + c * (colW + 6), y0 + 2.2 + q * 2.75, wrapped[k], { size: 6.2, font: 'C' }); }
      y = y0 + per * 2.75;
      if (k < wrapped.length) newPage('Appendix: recipe (continued)');
    }
    y += 3; h2('Design link');
    const link = (meta.link || '').replace(/^.*?(#cfg=)/, 'rc-flatbed-generator.html$1');
    for (const w of wrapText(link, 'C', 6, aw())) { need(3); doc.text(M, y + 2.2, w, { size: 6, font: 'C' }); y += 2.65; }
  }
  // footers (page n of m)
  const np = doc.pages.length;
  doc.pages.forEach((p, i) => { doc.cur = p; doc.line(M, p.h - M - 4.5, p.w - M, p.h - M - 4.5, { stroke: [0.75, 0.78, 0.8], w: 0.2 }); doc.text(M, p.h - M - 1, `${meta.setId} · ${meta.app} v${meta.version} · mm unless noted`, { size: 6.5, color: GREY }); doc.text(p.w - M, p.h - M - 1, `page ${i + 1} of ${np}`, { size: 6.5, color: GREY, align: 'right' }); });
  const idHex = (hash6(meta.setId + JSON.stringify(rep.recipeLines)) + hash6(meta.setId) + hash6(rep.recipeLines.join('\n'))).padEnd(32, '0').slice(0, 32).replace(/[^0-9a-f]/gi, (c) => (c.charCodeAt(0) % 16).toString(16));
  const bytes = await doc.bytes({ title: meta.title, producer: `${meta.app} ${meta.version}`, date: opt.date || meta.date, id: idHex, noCompress: opt.noCompress });
  return { bytes, pages: np, plan, tiles: plan.filter((q) => q.oneToOne).reduce((a, q) => a + q.tiles, 0), oneToOne: plan.filter((q) => q.oneToOne) };
}
const fmt = (v, k = 1) => (typeof v === 'number' && Number.isFinite(v) ? (Math.round(v * 10 ** k) / 10 ** k).toFixed(k).replace(/^-(0\.0+)$/, '$1') : '—');
const fmt0 = (v) => (typeof v === 'number' && Number.isFinite(v) ? String(Math.round(v)) : '—');
