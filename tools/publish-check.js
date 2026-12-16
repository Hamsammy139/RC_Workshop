#!/usr/bin/env node
/*
 * Publish check (v0.15.0, Release E): nothing that names a person, a brand or a reference file goes out with the app.
 *
 *   node tools/publish-check.js          scans every file that goes in the public repo (see PRIVATE below) and the built page
 *   node tools/publish-check.js --list   lists those files
 *
 * build.js runs the same scan on the built page and on src/, and refuses to finish if anything is found.
 *
 * The words are kept as FNV-1a hashes, so this file doesn't spell out the words it keeps out. Text is split into words
 * (letters, digits, inner "-" or "'"), and every run of one to three words is hashed: lower-cased for most entries, as
 * written for the few (marked "=") that are also ordinary English words when not capitalised. To add a word, hash it with
 * `node tools/publish-check.js --hash "word"` (add --case for an as-written entry) and add the result to DENY.
 * A reference file name is a literal file name with an STL, 3MF, STEP or OBJ extension that the app doesn't make itself.
 */
"use strict";
const fs = require("fs"), path = require("path");
const { problems, IMAGE } = require("./image-meta.js");
const ROOT = path.join(__dirname, "..");
const DENY = new Set(["d59947bc","05388e22","0a6a5f51","b18e5cf0","1248b19c","aa96571b","5fe4f1a4","be74e4f0","547c8cd7","96d66865","1abe8d8f","3ee26af0",
  "1cbe90b5","40e26e16","932a60be","2a7a43b6","cd34522c","28261bc6","a9f556ca","8a4fb2ca","e971f4a8","0973d840","154e66b5","dde2174b","86448ada","80105502",
  "6c4de636","7ac2a24d","7b6d52c2","64809865","7598eb7f","a1552974","11586417","754eb48e","78481620","77c30842","0fbf50df","eedda417","77f0f352","b284c062",
  "62eab693","e96df0ba","65e7116a","3eff7382","aea9ec12","e3f36bba","2a6f4636","b77a394c","db7c6b24","e923c0f9","1030af7d","f3c40787","95471e69","291fe0ff",
  "cbdd6e2f","34f8eb26","a25022c9","1d91dc92","e6c48a1a","c5b34cb4","c328ca2a","2182e419","2293b4c7","411b5431","3bd4c977","984b5058","0a26998d","6e5519df","bb32d7be","8bfc207f","2fa13c53","f7028f55","19aef914",
  "=fd5c8c92","=07a12011","=b785053c","=ac89b403","=7d376697","=d2ee4e1a","=5357c2ac","=125fce5c"]);
// file names the app makes itself (a suffix it adds to its own names), not reference files
const OWN_FILES = new Set(["_assembly_preview_NOT-FOR-PRINTING.stl"]);
const OWN_NAME = /-1to\d+(?:-x\d+)?\.(?:stl|3mf)$/i; // an accessory's own file name (stem, scale, copies)
// what stays out of the public repo: everything .gitignore lists (one list for git and for this check), and .git itself
const PRIVATE = (() => {
  let lines = []; try { lines = fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8").split(/\r?\n/); } catch (_) {}
  const rx = lines.map(l => l.trim()).filter(l => l && !l.startsWith("#")).map(g => {
    const dir = g.endsWith("/"), body = g.replace(/\/$/, "").replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*");
    return new RegExp("^" + body + (dir ? "/" : "(/|$)")); });
  return rx.concat([/^\.git\//]);
})();
const TEXT = /\.(js|html|css|md|json|cfg|txt|py|ps1|gitignore)$|^\.gitignore$|^LICENSE$/;

const fnv = s => { let h = 0x811c9dc5; for (const c of Buffer.from(s, "utf8")) { h ^= c; h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); };
const WORD = /[A-Za-z0-9]+(?:['\-][A-Za-z0-9]+)*/g;
const FILE = /(?:^|[\s"'`(\[>=:,])([A-Za-z0-9][\w+-]*\.(?:stl|3mf|step|stp|obj))\b/gi;

// every hit in a text: { what, word, line, at }
function scanText(text) {
  const hits = [], words = [];
  let m; WORD.lastIndex = 0;
  while ((m = WORD.exec(text))) words.push({ w: m[0], at: m.index });
  for (let i = 0; i < words.length; i++) {
    if (/['-]/.test(words[i].w)) for (const part of words[i].w.split(/['-]/)) if (DENY.has(fnv(part.toLowerCase())) || DENY.has("=" + fnv(part))) hits.push({ what: "word", word: words[i].w, at: words[i].at });
    let low = "", raw = "";
    for (let n = 0; n < 3 && i + n < words.length; n++) {
      // a run of words only counts across plain spaces (not across punctuation or line breaks)
      if (n && !/^ +$/.test(text.slice(words[i + n - 1].at + words[i + n - 1].w.length, words[i + n].at))) break;
      raw += (n ? " " : "") + words[i + n].w; low = raw.toLowerCase();
      if (DENY.has(fnv(low)) || DENY.has("=" + fnv(raw))) hits.push({ what: "word", word: raw, at: words[i].at });
    }
  }
  FILE.lastIndex = 0;
  while ((m = FILE.exec(text))) {
    const name = m[1].trim();
    if (OWN_FILES.has(name) || OWN_NAME.test(name) || /^(?:[a-z]\w{0,3}|[A-Z])\.(?:stl|step|obj)$/i.test(name) || /\$\{/.test(name)) continue; // code (K.stl, el.step), not a file
    if (!/[\d_]/.test(name)) continue; // a bare word is code; a reference file's name has a size, a number or an underscore
    hits.push({ what: "file", word: name, at: m.index + m[0].indexOf(name) });
  }
  return hits.map(h => Object.assign(h, { line: text.slice(0, h.at).split("\n").length }));
}

function publishFiles(root = ROOT) {
  const out = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = (dir ? dir + "/" : "") + e.name;
      if (PRIVATE.some(r => r.test(rel + (e.isDirectory() ? "/" : "")))) continue;
      if (e.isDirectory()) walk(rel); else out.push(rel);
    }
  })("");
  return out.sort();
}

function scanFiles(files, root = ROOT) {
  const found = [];
  for (const f of files) {
    if (scanText(f.replace(/[\/._]/g, " ")).some(h => h.what === "word")) found.push({ file: f, line: 0, what: "file name", word: f });
    // v0.32.0 (Printed_Part_Photos_Spec.md D11): an image may hold nothing but pixels (tools/image-meta.js)
    if (IMAGE.test(f)) for (const p of problems(fs.readFileSync(path.join(root, f)), f)) found.push({ file: f, line: 0, what: "image metadata", word: p });
    if (!TEXT.test(path.basename(f))) continue; // a binary file: its name only (and an image's metadata, above)
    const t = fs.readFileSync(path.join(root, f), "utf8");
    for (const h of scanText(t)) found.push({ file: f, line: h.line, what: h.what, word: h.word, ctx: t.slice(Math.max(0, h.at - 40), h.at + h.word.length + 30).replace(/\s+/g, " ") });
  }
  return found;
}

module.exports = { scanText, scanFiles, publishFiles, fnv, PRIVATE };

if (require.main === module) {
  const a = process.argv.slice(2);
  if (a[0] === "--hash") { const w = a[1] || "", c = a.includes("--case"); console.log((c ? "=" : "") + fnv(c ? w : w.toLowerCase())); process.exit(0); }
  const files = publishFiles();
  if (a.includes("--list")) { console.log(files.join("\n")); console.log(`\n${files.length} files`); process.exit(0); }
  const found = scanFiles(files);
  for (const h of found) console.log(`${h.file}:${h.line}  ${h.what} "${h.word}"  …${h.ctx || ""}…`);
  console.log(found.length ? `\nPUBLISH CHECK FAILED: ${found.length} hits in ${new Set(found.map(h => h.file)).size} files` : `publish check: ${files.length} files clean`);
  process.exit(found.length ? 1 : 0);
}
