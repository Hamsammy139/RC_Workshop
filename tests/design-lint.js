#!/usr/bin/env node
/*
 * v0.29.0 (UX_Copy_and_Design_System_Spec.md D12): the design lint. DESIGN_SYSTEM.md says how a tab should be written;
 * this stops new CSS and markup drifting from it. The browser suites check today's tabs as they render; this checks the
 * source, so a new tab is held to the system the day it is added.
 *
 * Ratcheted per file against tests/design-lint-baseline.json (the legacy count when the lint was added). A count may go
 * down, never up, and a file that isn't in the baseline must be clean:
 *   size        font-size in px off the scale (11 · 12 · 13 · 15 · 19)
 *   hex         a #hex colour in CSS that is not a Classic colour (themes.js CLASSIC) and not a var() fallback
 *   fold        the legacy fold classes (fsToggle, secbtn, secTog): new tabs write a plain <legend> and Unify makes the fold
 *   important   !important
 *   unlabelled  an <input> / <select> / <textarea> in a tab's HTML with no <label for>, wrapping <label> or aria-label
 * Always (no baseline): every tip in tips.js and every data-tip says what the setting does first: it doesn't start with
 * a unit or range ("mm · step …"), has no " -- ", and no CAPS word outside the allowlist.
 *
 *   node tests/design-lint.js                    check
 *   node tests/design-lint.js --lower-baseline   after a clean-up: write the lower counts (never raises one)
 *   node tests/design-lint.js --init-baseline    only when tests/design-lint-baseline.json is missing
 */
"use strict";
const fs = require("fs"), path = require("path");
const C = require("./check.js")();
const ROOT = path.join(__dirname, ".."), SRC = path.join(ROOT, "src"), BASE = path.join(__dirname, "design-lint-baseline.json");
const R = f => fs.readFileSync(f, "utf8");
const rel = f => path.relative(ROOT, f).split(path.sep).join("/");
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === "vendor" ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]);
const files = walk(SRC);
const SCALE = new Set([11, 12, 13, 15, 19]);
// the standalone accessory page (accessory-standalone.css) and Link geometry's per-theme drawing colours are their own palettes
const OWN_PALETTE = new Set(["src/accessory/accessory-standalone.css", "src/geometry/geometry-theme.css"]);

const themes = R(path.join(SRC, "shell/themes.js"));
const CLASSIC = new Set([...themes.slice(themes.indexOf("const CLASSIC = {"), themes.indexOf("};", themes.indexOf("const CLASSIC = {"))).matchAll(/"([0-9A-F]{6})"\s*:/g)].map(m => m[1]));
C.ok(CLASSIC.size > 30, `read the Classic palette from themes.js (${CLASSIC.size} colours)`);

const stripComments = s => s.replace(/\/\*[\s\S]*?\*\//g, "");
function countCss(f) {
  const s = stripComments(R(f)), n = { size: 0, hex: 0, important: 0 };
  for (const m of s.matchAll(/font-size\s*:\s*([\d.]+)px/g)) if (!SCALE.has(+m[1])) n.size++;
  if (!OWN_PALETTE.has(rel(f))) {
    const noFallbacks = s.replace(/var\(\s*--[\w-]+\s*,\s*#[0-9a-fA-F]{3,8}\s*\)/g, "var()");
    // colours sit after a ":" (a value), never in a selector; 8- and 4-digit hexes carry alpha and count too
    for (const m of noFallbacks.matchAll(/:[^;{}]*/g)) for (const h of m[0].matchAll(/#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})\b/g))
      if (!CLASSIC.has(h[1].toUpperCase())) n.hex++;
  }
  n.important = (s.match(/!important/g) || []).length;
  return n;
}
function unlabelled(html) {
  let n = 0;
  const fors = new Set([...html.matchAll(/<label[^>]*\bfor="([^"]+)"/g)].map(m => m[1]));
  for (const m of html.matchAll(/<(input|select|textarea)\b([^>]*)>/g)) {
    const a = m[2];
    if (/type="(hidden|button|submit|file)"/.test(a) || /aria-hidden="true"/.test(a) || /aria-label(ledby)?="/.test(a)) continue;
    const id = (/\bid="([^"]+)"/.exec(a) || [])[1];
    if (id && fors.has(id)) continue;
    const before = html.slice(0, m.index), open = before.lastIndexOf("<label"), close = before.lastIndexOf("</label>");
    if (open > close) continue; // inside a <label>
    n++;
  }
  return n;
}

const counts = {};
for (const f of files) {
  const r = rel(f), ext = path.extname(f), c = {};
  if (ext === ".css") Object.assign(c, countCss(f));
  if (ext === ".html" || ext === ".js" || ext === ".css") { const k = (R(f).match(/\b(fsToggle|secbtn|secTog)\b/g) || []).length; if (k) c.fold = k; }
  if (ext === ".html") { const u = unlabelled(R(f)); if (u) c.unlabelled = u; }
  for (const k of Object.keys(c)) if (!c[k]) delete c[k];
  if (Object.keys(c).length) counts[r] = c;
}

// --init-baseline: only when there is no baseline yet (v0.29.0 wrote the first one from the legacy counts)
if (process.argv.includes("--init-baseline") && !fs.existsSync(BASE)) fs.writeFileSync(BASE, JSON.stringify(counts, null, 1) + "\n");
const base = fs.existsSync(BASE) ? JSON.parse(R(BASE)) : {};
if (process.argv.includes("--lower-baseline")) {
  const out = {};
  for (const [f, c] of Object.entries(base)) { const now = counts[f] || {}, o = {};
    for (const [k, v] of Object.entries(c)) { const x = Math.min(v, now[k] || 0); if (x) o[k] = x; }
    if (Object.keys(o).length) out[f] = o; }
  fs.writeFileSync(BASE, JSON.stringify(out, null, 1) + "\n"); console.log("baseline written (counts only went down)");
}
C.section("Per-file counts against the baseline (may go down, never up)");
let worse = 0;
for (const [f, c] of Object.entries(counts)) for (const [k, v] of Object.entries(c)) {
  const b = (base[f] || {})[k] || 0;
  if (v > b) { worse++; C.ok(false, `${f}: ${k} ${b} → ${v} (see DESIGN_SYSTEM.md)`); }
}
C.ok(worse === 0, `no file adds an off-scale size, an off-palette colour, a legacy fold class, an !important or an unlabelled input (${Object.keys(counts).length} legacy files tracked)`);
const lower = Object.entries(base).flatMap(([f, c]) => Object.entries(c).filter(([k, v]) => ((counts[f] || {})[k] || 0) < v).map(([k]) => f + " " + k));
if (lower.length) C.note(`lower than the baseline now (run --lower-baseline to lock it in): ${lower.join(", ")}`);

C.section("Tips: what it does first (no range line, no ' -- ', no CAPS)");
const ALLOW = new Set(["STL", "BOM", "ZIP", "JSON", "CSV", "SVG", "DXF", "3MF", "PETG", "ABS", "TPU", "PLA", "ASA", "USB", "LED", "CAD", "PNG", "FDM", "DIN", "ISO",
  "NEMA", "URL", "LCG", "CG", "IC", "OD", "ID", "RC", "UI", "PDF", "TXT", "HTML", "SCX", "TRX", "N20", "M2", "M3", "M4", "M5", "C-C", "XY", "XYZ", "MOD", "GT2", "LG1", "TIG", "MIG", "STEP"]);
function tipProblems(t) {
  const p = [];
  if (/^(mm|°|degrees|%|count|fraction|ratio)\b[^.]{0,40}·/.test(t) || /^[^ ]+ · step\b/.test(t) || /^[\d.]+\s*(to|-)\s*[\d.]+/.test(t)) p.push("starts with the range");
  if (/ -- /.test(t)) p.push("' -- '");
  const caps = (t.replace(/<[^>]+>/g, "").replace(/\b[A-Z][A-Z ]*[A-Z] section\b/g, "") // a BOM.txt section is named as the file prints it
   .match(/\b[A-Z][A-Z0-9]{2,}\b/g) || []).filter(w => !ALLOW.has(w));
  if (caps.length) p.push("CAPS " + [...new Set(caps)].join(" "));
  return p;
}
const tipsSrc = R(path.join(SRC, "shell/tips.js"));
const tipEntries = [...tipsSrc.matchAll(/^\s*"([\w-]+)"\s*:\s*"((?:[^"\\]|\\.)*)"/gm)];
C.ok(tipEntries.length > 100, `read tips.js (${tipEntries.length} entries)`);
let bad = 0;
for (const [, k, t] of tipEntries) { const p = tipProblems(t); if (p.length) { bad++; C.ok(false, `tips.js ${k}: ${p.join(", ")}`); } }
for (const f of files.filter(f => f.endsWith(".html"))) for (const m of R(f).matchAll(/data-tip="([^"]*)"/g)) {
  const p = tipProblems(m[1]); if (p.length) { bad++; C.ok(false, `${rel(f)} data-tip "${m[1].slice(0, 50)}…": ${p.join(", ")}`); } }
C.ok(bad === 0, "every tip leads with what the setting does");

/* v0.31.0 (Unslop_Look_and_Words_Spec.md §4): the words rules. Every tip in tips.js and every data-tip, plus the visible text
   of the tab HTML (options, labels, hints) and the strings in the tabs' *-ui.js (dock notes, warnings):
     no " — " (ranges use "–" with no spaces); no developer words ("today's", "reproduces", "Reference only", "built in N ms",
     triangle counts); Ø not ⌀; × between numbers; a space between a number and mm; no sentence twice in one tip.
   Tip length is a ratchet (longtip per file in the baseline): a tip over 160 characters needs data-guide (More in the Guide). */
C.section("Words: no em dashes, no developer words, Ø / × / unit spacing, no doubled sentence, short tips");
const BANNED = [[/ — /, "' — '"], [/\btoday's\b/i, "today's"], [/\breproduces\b/i, "reproduces"], [/\bReference only\b/i, "Reference only"],
  [/\bbuilt in \d+ ?ms\b/i, "build time"], [/\b\d[\d,]* triangles\b/i, "triangle count"], [/⌀/, "⌀ (use Ø)"], [/\d x \d/, "x between numbers (use ×)"],
  [/(?<![\w.])\d+(?:\.\d+)?mm\b/, "no space before mm"]];
const wordProblems = t => BANNED.filter(([re]) => re.test(t)).map(([, w]) => w);
const doubled = t => { const ss = t.split(/(?<=[.!?])\s+/).map(x => x.trim().toLowerCase()).filter(x => x.length > 20); return ss.length !== new Set(ss).size; };
let wbad = 0; const long = {};
const tipCheck = (where, t, hasGuide) => {
  const p = wordProblems(t); if (doubled(t)) p.push("a sentence twice");
  if (p.length) { wbad++; C.ok(false, `${where} "${t.slice(0, 50)}…": ${p.join(", ")}`); }
  return t.replace(/<[^>]+>/g, "").length > 160 && !hasGuide;
};
for (const [, k, t] of tipEntries) if (tipCheck("tips.js " + k, t, false)) long["src/shell/tips.js"] = (long["src/shell/tips.js"] || 0) + 1;
for (const f of files.filter(f => f.endsWith(".html"))) {
  const h = R(f);
  for (const m of h.matchAll(/<[^>]*\bdata-tip="([^"]*)"[^>]*>/g)) if (tipCheck(rel(f) + " data-tip", m[1], /\bdata-guide="/.test(m[0]))) long[rel(f)] = (long[rel(f)] || 0) + 1;
  const vis = h.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style)\b[\s\S]*?<\/\1>/g, "");
  for (const m of vis.matchAll(/>([^<>]+)</g)) { const p = wordProblems(m[1]); if (p.length) { wbad++; C.ok(false, `${rel(f)} text "${m[1].trim().slice(0, 50)}": ${p.join(", ")}`); } }
}
for (const f of files.filter(f => /-ui\.js$/.test(f))) R(f).split("\n").forEach((l, i) => {
  if (/^\s*(\/\/|\*|\/\*)/.test(l) || /\/\/ file text\b/.test(l)) return; // "// file text": BOM / SVG words that must stay byte-identical
  const code = l.replace(/\s\/\/ .*$/, "");
  if (/ — /.test(code)) { wbad++; C.ok(false, `${rel(f)}:${i + 1} has ' — ' in a string`); }
});
C.ok(wbad === 0, "the words follow DESIGN_SYSTEM.md §Words");
const LB = path.join(__dirname, "design-lint-longtips.json");
if (process.argv.includes("--lower-baseline") || !fs.existsSync(LB)) {
  const prev = fs.existsSync(LB) ? JSON.parse(R(LB)) : null, out = {};
  for (const [f, n] of Object.entries(long)) { const v = prev ? Math.min(n, prev[f] || 0) : n; if (v) out[f] = v; }
  fs.writeFileSync(LB, JSON.stringify(out, null, 1) + "\n");
}
const lbase = JSON.parse(R(LB));
let lworse = 0;
for (const [f, n] of Object.entries(long)) if (n > (lbase[f] || 0)) { lworse++; C.ok(false, `${f}: tips over 160 characters ${lbase[f] || 0} → ${n} (shorten it, or move the rest to the Guide with data-guide)`); }
C.ok(lworse === 0, `no file adds a tip over 160 characters without a Guide section (${Object.values(long).reduce((a, b) => a + b, 0)} legacy long tips tracked)`);
C.finish();
