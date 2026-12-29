// v0.6.4 measurement report + PDF (flatbed-v0.6.4-measurement-pdf.md §5). `node test/report.mjs [fuzzCount]`
import fs from 'fs';
import { K } from './oldmount.mjs'; // v0.56.0: recorded on rail saddles
import { buildModel, serializeModel } from '../../src/flatbed/assemble.js';
import { setId, designLink } from '../../src/flatbed/export.js';
import { buildReport } from '../../src/flatbed/report.js';
import { measurementPDF, winAnsi, PT } from '../../src/flatbed/pdf.js';

let fail = 0;
const ok = (name, cond, extra = '') => { if (!cond) fail++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${extra ? '  ' + extra : ''}`); };
const DATE = '2026-10-24T23:00:00Z';
async function make(r0, o = {}) {
  const r = K.normalizeRecipe(JSON.parse(JSON.stringify(r0)));
  const live = buildModel(r, {}), m = serializeModel(live).msg; // the app works on the worker's serialised model
  const id = setId(r), link = designLink('file:///somewhere/rc-flatbed-generator.html', r);
  const rep = buildReport(m, r, { appVersion: K.APP_VERSION, date: DATE, setId: id, link });
  const pdf = await measurementPDF(m, rep, { date: DATE, noCompress: o.noCompress });
  return { r, m, live, rep, pdf, id };
}
const latin = (u8) => { let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return s; };
function structure(u8) {
  const s = latin(u8), errs = [];
  if (!s.startsWith('%PDF-1.4')) errs.push('header');
  if (!s.trimEnd().endsWith('%%EOF')) errs.push('eof');
  const sx = +/startxref\n(\d+)\n%%EOF\s*$/.exec(s)?.[1];
  if (!s.startsWith('xref', sx)) errs.push('startxref');
  const xr = /xref\n0 (\d+)\n([\s\S]*?)trailer/.exec(s.slice(sx)); if (!xr) { errs.push('xref'); return { errs }; }
  const rows = xr[2].trim().split('\n'); const cnt = +xr[1];
  for (let i = 1; i < cnt; i++) { const off = +rows[i].slice(0, 10); if (!s.startsWith(`${i} 0 obj`, off)) errs.push(`obj ${i} offset`); }
  for (const m of s.matchAll(/<< \/Length (\d+)( \/Filter \/FlateDecode)? >>\nstream\n/g)) { const st = m.index + m[0].length, L = +m[1]; if (s.slice(st + L, st + L + 10) !== '\nendstream') errs.push(`length at ${m.index}`); }
  const fonts = [...s.matchAll(/\/BaseFont \/([\w-]+)/g)].map((q) => q[1]);
  if (fonts.join() !== 'Helvetica,Helvetica-Bold,Courier') errs.push('fonts ' + fonts.join());
  if (/FontFile|\/Author/.test(s)) errs.push('embedded font or author');
  const pages = +/\/Type \/Pages \/Kids \[[^\]]*\] \/Count (\d+)/.exec(s)?.[1];
  return { errs, pages, s };
}

// ---- 1. default recipe: numbers copied, not recomputed ----
{
  const { rep, live, pdf } = await make(K.defaultRecipe(), { noCompress: true });
  const d = live.ctx.deck, key = Object.fromEntries(rep.summary.key.map((q) => [q.k, q]));
  ok('deck length = ctx', key['Deck length × width'].v === d.len);
  ok('deck top = ctx', key['Deck top (from the ground)'].v === d.topZ);
  ok('departure = metrics', key['Departure angle'].v === live.metrics.departure);
  ok('mass = metrics', key['Mass (estimate)'].v === live.metrics.mass);
  ok('tire clearance = metrics', key['Tire clearance (minimum)'].v === live.metrics.minClear);
  ok('cab gap = built gap', Math.abs(key['Cab gap'].v - live.metrics.cabGap) < 1e-9);
  const wp = live.metrics.wheelPos;
  ok('wheel chain sums to the deck length', Math.abs(wp.bedToTire + wp.tireLen + wp.tireToDeck - d.len) < 1e-6);
  const dims = Object.fromEntries(live.dims.map((q) => [q.id, q]));
  ok('deck dimension label matches', dims.deckLen && dims.deckLen.label === `deck ${Math.round(d.len)}`);
  const roof = rep.holes.filter((h) => /roof screw pilot/.test(h.name)).length;
  ok('two roof-screw pilots per saddle station', roof === 2 * live.ctx.mnt.stations.length, `${roof}`);
  ok('every hole has an ID, a part and a size', rep.holes.every((h) => /^H\d+$/.test(h.id) && h.part && h.d > 0));
  ok('rail holes: one cheek bolt per station', rep.railHoles.length === live.ctx.mnt.stations.length);
  const st = structure(pdf.bytes);
  ok('PDF structure (header, xref offsets, lengths, base-14 fonts, %%EOF)', !st.errs.length, st.errs.join(', '));
  ok('page count matches the plan', st.pages === pdf.pages, `${st.pages}`);
  ok('50 mm scale bar is 141.73 pt', st.s.includes(` ${Math.round(50 * PT * 100) / 100} `) && Math.round(50 * PT * 100) / 100 === 141.73);
  ok('no local path in the PDF', !/somewhere/.test(st.s));
  ok('default deck 1:1 view tiles over 2 pages', pdf.oneToOne[0].tiles === 2, JSON.stringify(pdf.oneToOne[0]));
}
// ---- 2. determinism (compressed, as the app writes it) ----
{
  const a = await make(K.defaultRecipe()), b = await make(K.defaultRecipe());
  ok('same recipe + date → identical bytes', a.pdf.bytes.length === b.pdf.bytes.length && a.pdf.bytes.every((v, i) => v === b.pdf.bytes[i]), `${a.pdf.bytes.length} B`);
  ok('compressed PDF structure', !structure(a.pdf.bytes).errs.length);
}
// ---- 3. the default long tab-frame build: estimates, 1:1 views on one page, rail templates ----
{
  const r = K.defaultRecipe(); K.applyChassis(r, 'fp71l', { build: true });
  const { rep, pdf, live } = await make(r);
  ok('long tab-frame build: frame + shock estimates listed', rep.summary.est.length === 4 + 6, rep.summary.est.join(', '));
  ok('long tab-frame build: est. flags on the vehicle rows', rep.vehicle.some((q) => q.est) && rep.shocks.filter((q) => q.est).length === 6);
  ok('long tab-frame build: 160 × 130 deck top fits one page', pdf.oneToOne[0].tiles === 1);
  ok('long tab-frame build: two rail templates', pdf.oneToOne.filter((q) => /RAIL/.test(q.title)).length === 2);
  ok('long tab-frame build: rail holes at the tab holes, 6.4 below the top', rep.railHoles.length === 2 && rep.railHoles.every((q) => Math.abs(q.below - 6.4) < 1e-9) && Math.abs(rep.railHoles[0].x - (live.ctx.tab.holes[0] + live.ctx.wb)) < 1e-9);
  const r2 = JSON.parse(JSON.stringify(r));
  for (const [k, v] of [['tabAt', 60], ['track', 220], ['railH', 26], ['frameTop', 62]]) K.setMeasured(r2, k, v);
  Object.assign(r2.shk, { x: 61, y: 46, z: 21, loDx: -5, loY: 51, loDz: -3 });
  const b = await make(r2);
  ok('typed values clear every est. tag', b.rep.summary.est.length === 0 && !b.rep.vehicle.some((q) => q.est) && !b.rep.shocks.some((q) => q.est));
}
// ---- 4. tiling and overlap ----
{
  const r = K.defaultRecipe(); r.deck.len = 300;
  const { pdf } = await make(r, { noCompress: true });
  ok('300 mm deck tiles over 2+ pages', pdf.oneToOne[0].tiles >= 2, JSON.stringify(pdf.oneToOne[0]));
  ok('overlap guides are printed', /overlap/.test(latin(pdf.bytes)));
}
// ---- 5. export settings never change the set ID ----
{
  const r = K.defaultRecipe(), a = setId(r); r.exp.pdf = false; r.exp.paper = 'a4'; r.exp.appendix = false;
  ok('exp changes no set ID', setId(r) === a);
  const { pdf } = await make(r, { noCompress: true });
  ok('A4 pages', /\/MediaBox \[0 0 595.28 841.89\]/.test(latin(pdf.bytes)));
  ok('no appendix when off', !/Appendix/.test(latin(pdf.bytes)));
  const r3 = K.defaultRecipe(); r3.exp.oneToOne = false; const p3 = await make(r3);
  ok('no 1:1 pages when off', p3.pdf.oneToOne.length === 0);
}
// ---- 6. glyphs: every check message, label and table text maps to WinAnsi or a listed fallback ----
{
  const texts = [];
  const variants = [K.defaultRecipe()];
  { const r = K.defaultRecipe(); K.applyChassis(r, 'fp73', { bed: true }); r.cage.on = true; r.shk.on = true; r.mnt.adj.mode = 'grid'; variants.push(r); }
  { const r = K.applyStyle(K.defaultRecipe(), 'service').recipe; r.weld.on = true; r.slider.on = true; r.comp.on = true; variants.push(r); }
  { const r = K.applyStyle(K.defaultRecipe(), 'dump').recipe; r.print.printer = 'S1'; r.print.shrink = 0.5; variants.push(r); } // v0.24.0: was ASA (its shrink)
  for (const v of variants) {
    const { rep } = await make(v);
    texts.push(...rep.checks.map((c) => c.msg), ...rep.holes.map((h) => h.name + h.fastener), ...[rep.summary.key, rep.vehicle, rep.mounts, rep.wheel, rep.shocks, rep.fit].flat().map((q) => q.k + q.s + (q.note || '')), ...rep.bom.map((b) => b.what + b.math + b.size), ...rep.parts.map((p) => p.label + p.file));
  }
  const bad = new Set();
  for (const t of texts) { const codes = winAnsi(t); let qm = 0; for (const ch of t) if (ch === '?') qm++; if (codes.filter((c) => c === 63).length > qm) for (const ch of t) if (winAnsi(ch).includes(63) && ch !== '?') bad.add(ch); }
  ok('every character maps (no "?")', bad.size === 0, [...bad].map((c) => `U+${c.codePointAt(0).toString(16)}`).join(' '));
}
// ---- 7. fuzz: varied builds make a valid report and PDF ----
{
  const N = +(process.argv[2] || 24); let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); const pick = (a) => a[Math.floor(rnd() * a.length)];
  let okN = 0; const errs = [];
  for (let i = 0; i < N; i++) {
    let r = K.defaultRecipe();
    if (rnd() < 0.5) K.applyChassis(r, pick(['fp73', 'fp71', 'fp71l', 'fp71s', '324', '290']), { bed: rnd() < 0.5, build: rnd() < 0.5 });
    if (rnd() < 0.4) r = K.applyStyle(r, pick(K.STYLES)).recipe;
    r.deck.len = rnd() < 0.3 ? 120 + Math.round(rnd() * 200) : r.deck.len;
    r.mnt.style = rnd() < 0.3 ? pick(['saddle', 'saddle+magnets', 'posts', 'magnets', 'inboard']) : r.mnt.style;
    if (rnd() < 0.3) r.cage.on = true; if (rnd() < 0.3) r.shk.on = true; if (rnd() < 0.3) r.mnt.adj.mode = pick(['inline', 'grid']);
    if (rnd() < 0.2) r.weld.on = true; if (rnd() < 0.3) r.print.printer = 'S1'; r.exp.paper = pick(['letter', 'a4']);
    try { const { pdf } = await make(r); const st = structure(pdf.bytes); if (st.errs.length) errs.push(`#${i}: ${st.errs.join(',')}`); else okN++; } catch (e) { errs.push(`#${i}: ${e.stack.split('\n').slice(0, 2).join(' ')}`); }
  }
  ok(`fuzz: ${okN}/${N} builds make a valid PDF`, okN === N, errs.slice(0, 3).join(' | '));
}
console.log(fail ? `${fail} report/PDF check(s) FAILED` : 'all report/PDF checks pass');
process.exit(fail ? 1 : 0);
