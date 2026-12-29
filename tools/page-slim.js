#!/usr/bin/env node
/*
 * The published page without its comments (v0.62.0, App_Size_and_Smoothness_Spec.md Z1). build.js builds the full page, checks
 * it, and writes this smaller copy; the comments stay in src/.
 *
 *   slim(html)         the page with the comments, the indentation and the spaces between words of code taken out of its scripts and styles, and
 *                      the HTML comments out of its markup. Nothing is renamed or rewritten: some of the app reads its own
 *                      function names (the Flatbed's Basic rows), so a normal minifier breaks it.
 *   sameCode(a, b)     null when every script in two pages parses to the same program, else what differs (tests/build-integrity.js)
 *
 * The scripts are read by a real JavaScript parser (tools/vendor/acorn.js, MIT), so a "//" inside a string, a template or a
 * regular expression is never taken for a comment. No packages to install: node build.js still runs on its own.
 */
"use strict";
const acorn = require("./vendor/acorn.js");
const OPT = { ecmaVersion: "latest", sourceType: "script" };
// kept: licence notices, and the marks the tests use to find a core inside a built page
const KEEP = /@license|@preserve|copyright|SPDX|^\s*[A-Z]+-(?:BEGIN|END)\s*$|^ ---- \S+ ----$/i;
const BLOCK = /<(script|style)([^>]*)>([\s\S]*?)<\/\1>/g;
// a block of ours to slim: not data, and not a library that is already small
const isCode = (tag, attrs, text) => tag === "script" && !/json/.test(attrs) && !/SPDX-License-Identifier/.test(text.slice(0, 400));

const WORDY = /[\p{ID_Continue}$\\#]/u;
// would these two characters read differently with nothing between them? ("a in b", "a + +b", "a / /x/", "1 .toFixed")
const mustPart = (a, b) => (WORDY.test(a) && WORDY.test(b)) || ("+-/".includes(a) && "+-/*".includes(b)) || (/[0-9]/.test(a) && b === ".") || (a === "<" && b === "!");
function slimJs(src) {
  const toks = [], kept = [];
  acorn.parse(src, Object.assign({
    onComment: (block, text, a, b) => { if (KEEP.test(text)) kept.push([a, b]); },
    onToken: t => { toks.push([t.start, t.end]); }
  }, OPT));
  let out = "", at = 0, k = 0;
  for (const [a, b] of toks.concat([[src.length, src.length]])) {
    // between two tokens there are only spaces, line breaks and comments. A line break can end a statement, so one stays
    const gap = src.slice(at, a); let sep = "";
    if (gap) {
      const line = /[\r\n]/.test(gap); let notes = "";
      while (k < kept.length && kept[k][1] <= a) { notes += "\n" + src.slice(...kept[k]); k++; }
      sep = notes ? notes + "\n" : line ? "\n" : a < src.length && at && mustPart(src[at - 1], src[a]) ? " " : "";
    }
    out += sep + src.slice(a, b); at = b;
  }
  return out;
}
function slimCss(css) {
  // strings and url(...) stay as they are; comments go, and the space around line breaks
  return css.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|url\([^)]*\)|\/\*[\s\S]*?\*\/|\s*\n\s*/g, m => m.startsWith("/*") ? "" : /^\s/.test(m) ? "\n" : m).replace(/\n{2,}/g, "\n");
}
const slimHtml = s => s.replace(/<!--[\s\S]*?-->/g, "");

function slim(html) {
  let out = "", last = 0;
  for (const m of html.matchAll(BLOCK)) {
    const [all, tag, attrs, text] = m;
    const body = tag === "style" ? slimCss(text) : isCode(tag, attrs, text) ? slimJs(text) : text;
    out += slimHtml(html.slice(last, m.index)) + `<${tag}${attrs}>${body}</${tag}>`; last = m.index + all.length;
  }
  return out + slimHtml(html.slice(last));
}

const SKIP = new Set(["start", "end", "loc", "range"]);
function diff(a, b, at) {
  if (a === b || (a !== a && b !== b)) return null;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return typeof a === "bigint" && a === b ? null : at;
  if (a instanceof RegExp && b instanceof RegExp) return String(a) === String(b) ? null : at;
  const ka = Object.keys(a).filter(k => !SKIP.has(k)), kb = Object.keys(b).filter(k => !SKIP.has(k));
  if (ka.length !== kb.length) return at;
  for (const k of ka) { const d = diff(a[k], b[k], a.type ? `${a.type}.${k} (character ${a.start})` : at); if (d) return d; }
  return null;
}
function sameCode(full, small) {
  const list = h => [...h.matchAll(BLOCK)].filter(m => m[1] === "script"), A = list(full), B = list(small);
  if (A.length !== B.length) return `${A.length} scripts became ${B.length}`;
  for (let i = 0; i < A.length; i++) {
    if (A[i][2] !== B[i][2]) return `script ${i}: its tag changed`;
    if (A[i][3] === B[i][3]) continue;
    const d = diff(acorn.parse(A[i][3], OPT), acorn.parse(B[i][3], OPT), "the program"); if (d) return `script ${i}: ${d}`;
  }
  return null;
}
module.exports = { slim, slimJs, slimCss, sameCode };
