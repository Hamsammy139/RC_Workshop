#!/usr/bin/env node
/*
 * Image metadata check (v0.32.0, Printed_Part_Photos_Spec.md §6, D11, D16): an image that goes out with the app holds
 * pixels and nothing else. A phone photo carries GPS, the time it was taken, the camera and more; none of that may ship.
 *
 *   node tools/image-meta.js file.webp [file.png …]     prints what each file holds that it shouldn't; exit 1 if any
 *
 * problems(buf, name) walks every block of a WebP, AVIF, JPEG or PNG file, to its last byte, and lists any that isn't pixel
 * data or a plain format header, and anything after the image's end. Still images only (no animation frames).
 * The one exception is the signed "provided by Claude" content credential that Claude's file tool adds (C2PA: WebP C2PA,
 * PNG caBX, JPEG APP11). It names no person or place (D16), and it passes only if it is that credential and carries no
 * EXIF, GPS or thumbnail. pixelsOnly(buf, name) returns a WebP without it, for the page (build.js embeds that).
 * build.js runs this on every photo it embeds; tools/publish-check.js on every image in the public repo.
 */
"use strict";
const fs = require("fs"), path = require("path");

const WEBP_OK = new Set(["VP8 ", "VP8L", "VP8X", "ALPH"]);
const PNG_OK = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "sRGB", "cHRM", "pHYs", "bKGD", "sBIT"]);
// JPEG markers that are pixel data or tables (APP0 JFIF and APP14 Adobe are checked below)
const JPEG_OK = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc4, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf, 0xdb, 0xdd, 0xee]);
const JPEG_NAME = { 0xe1: "APP1 (EXIF / XMP)", 0xe2: "APP2 (ICC / MPF)", 0xed: "APP13 (Photoshop / IPTC)", 0xfe: "COM (comment)" };

// the content credential Claude's file tool adds: allowed only as that, with nothing about the photo's origin in it
const CLAUDE_CRED = "com.anthropic.claude.provided";
const credOk = b => { const t = b.toString("latin1"); return t.includes(CLAUDE_CRED) && !/c2pa\.thumbnail|stds\.exif|exif|gpslat|gpslong/i.test(t); };

function webp(b) {
  if (b.length < 20 || b.toString("latin1", 0, 4) !== "RIFF" || b.toString("latin1", 8, 12) !== "WEBP") return ["not a WebP file"];
  const bad = [];
  if (b.readUInt32LE(4) + 8 !== b.length) bad.push("data after the end of the image");
  let i = 12;
  for (; i + 8 <= b.length;) {
    const tag = b.toString("latin1", i, i + 4), n = b.readUInt32LE(i + 4);
    if (tag === "C2PA") { if (!credOk(b.subarray(i + 8, i + 8 + n))) bad.push("C2PA chunk (not the provided-by-Claude credential)"); }
    else if (!WEBP_OK.has(tag)) bad.push(`${tag.trim()} chunk`);
    if (tag === "VP8X" && (b[i + 8] & 0x2e)) bad.push("VP8X says it holds ICC, EXIF, XMP or animation"); // flags 0x20 ICC, 0x08 EXIF, 0x04 XMP, 0x02 animation (0x10 alpha is fine)
    i += 8 + n + (n & 1);
  }
  if (i < b.length) bad.push("data after the last chunk");
  return bad;
}
function png(b) {
  if (b.length < 8 || b.readUInt32BE(0) !== 0x89504e47) return ["not a PNG file"];
  const bad = [];
  let i = 8, end = false;
  for (; i + 8 <= b.length;) {
    const n = b.readUInt32BE(i), tag = b.toString("latin1", i + 4, i + 8);
    if (tag === "caBX") { if (!credOk(b.subarray(i + 8, i + 8 + n))) bad.push("caBX chunk (not the provided-by-Claude credential)"); }
    else if (!PNG_OK.has(tag)) bad.push(`${tag} chunk`);
    i += 12 + n;
    if (tag === "IEND") { end = true; break; }
  }
  if (!end) bad.push("no IEND");
  else if (i < b.length) bad.push("data after IEND");
  return bad;
}
function jpeg(b) {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return ["not a JPEG file"];
  const bad = [];
  let i = 2;
  for (;;) {
    if (i + 2 > b.length) return bad.concat("no end-of-image marker");
    if (b[i] !== 0xff) return bad.concat("a broken JPEG segment");
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; } // fill byte
    if (m === 0xd9) { if (i + 2 < b.length) bad.push("data after the end of the image"); return bad; }
    if (m >= 0xd0 && m <= 0xd7) { i += 2; continue; }
    const n = b.readUInt16BE(i + 2), seg = b.subarray(i + 4, i + 2 + n);
    if (m === 0xe0) { // APP0: a bare JFIF header with no thumbnail
      if (seg.toString("latin1", 0, 5) !== "JFIF\0" || seg[12] || seg[13] || n !== 16) bad.push("APP0 that isn't a bare JFIF header (a thumbnail, or JFXX)");
    } else if (m === 0xeb) { if (!credOk(seg)) bad.push("APP11 (not the provided-by-Claude credential)"); }
    else if (m === 0xda) { // start of scan: skip the header, then the entropy-coded data up to the next real marker
      i += 2 + n;
      while (i + 1 < b.length && !(b[i] === 0xff && b[i + 1] !== 0x00 && !(b[i + 1] >= 0xd0 && b[i + 1] <= 0xd7))) i++;
      continue;
    } else if (!JPEG_OK.has(m)) bad.push(JPEG_NAME[m] || `marker 0x${m.toString(16)}`);
    i += 2 + n;
  }
}
/* v0.62.0: AVIF (a tree of boxes). Allowed: the file type, one still image coded as AV1, its size, bit depth and a plain colour
   code (nclx). Anything else is listed: Exif and XMP are items of their own, an ICC profile is a "colr" box, a content
   credential a "uuid" box (no exception for that one here: it would shift the image data, so it can't simply be cut out). */
const AVIF_META = new Set(["hdlr", "pitm", "iloc", "iinf", "iprp"]), AVIF_PROP = new Set(["ispe", "pixi", "av1C", "colr", "irot", "imir", "pasp"]);
const AVIF_BRAND = new Set(["avif", "mif1", "miaf", "MA1A", "MA1B"]), AVIF_LEN = { ispe: 12, irot: 1, imir: 1, pasp: 8, colr: 11, av1C: 4, pixi: 8 }; // a property longer than its fields could hide text
function boxes(b, i, end) {
  const out = [];
  while (i < end) {
    if (i + 8 > end) return null;
    let n = b.readUInt32BE(i), head = 8; const tag = b.toString("latin1", i + 4, i + 8);
    if (n === 1) { if (i + 16 > end) return null; n = Number(b.readBigUInt64BE(i + 8)); head = 16; } else if (n === 0) n = end - i;
    if (n < head || i + n > end) return null;
    out.push({ tag, at: i + head, end: i + n }); i += n;
  }
  return out;
}
function avif(b) {
  if (b.length < 16 || b.toString("latin1", 4, 8) !== "ftyp" || !/avif/.test(b.toString("latin1", 8, 12))) return ["not a still AVIF file"];
  const bad = [], top = boxes(b, 0, b.length); if (!top) return ["data after the end of the image, or a broken box"];
  for (const t of top) if (!["ftyp", "meta", "mdat"].includes(t.tag)) bad.push(`${t.tag} box`);
  const ft = top[0]; if ((ft.end - ft.at) % 4) bad.push("a broken file type box");
  for (let i = ft.at; i + 4 <= ft.end; i += 4) if (i !== ft.at + 4 ? !AVIF_BRAND.has(b.toString("latin1", i, i + 4)) : b.readUInt32BE(i) !== 0) bad.push("text in the file type box"); // the second word is the version
  const metas = top.filter(t => t.tag === "meta"), data = top.filter(t => t.tag === "mdat");
  if (metas.length !== 1 || data.length !== 1) return bad.concat("not one image");
  const inner = boxes(b, metas[0].at + 4, metas[0].end); if (!inner) return bad.concat("a broken meta box");
  for (const t of inner) if (!AVIF_META.has(t.tag)) bad.push(`${t.tag} box`);
  for (const t of inner) if (t.tag === "hdlr" && !/^\0{8}pict\0{12,13}$/.test(b.toString("latin1", t.at, t.end))) bad.push("a named handler");
    else if (t.tag === "pitm" && t.end - t.at !== 6) bad.push("a long pitm box");
  if (inner.length !== new Set(inner.map(t => t.tag)).size) bad.push("a repeated box");
  const iinf = inner.find(t => t.tag === "iinf"), iprp = inner.find(t => t.tag === "iprp"), iloc = inner.find(t => t.tag === "iloc");
  if (!iinf || !iprp || !iloc) return bad.concat("no image item");
  const items = boxes(b, iinf.at + 4 + (b[iinf.at] === 0 ? 2 : 4), iinf.end) || [];
  if (items.length !== 1) bad.push(`${items.length} items (one image expected)`);
  for (const t of items) { const v = b[t.at], kind = b.toString("latin1", t.at + (v === 3 ? 10 : 8), t.at + (v === 3 ? 14 : 12));
    if (t.tag !== "infe" || (v !== 2 && v !== 3) || kind !== "av01") bad.push(`${kind.trim()} item`);
    const name = b.toString("latin1", t.at + (v === 3 ? 14 : 12), t.end).replace(/\0/g, ""); if (name && !/^(Color|Alpha)$/.test(name)) bad.push("a named item"); }
  const pbox = boxes(b, iprp.at, iprp.end) || [], ipco = pbox.find(t => t.tag === "ipco"), ipma = pbox.find(t => t.tag === "ipma"), props = ipco && boxes(b, ipco.at, ipco.end);
  if (pbox.length !== 2 || !ipma || !props) return bad.concat("image properties this check can't read");
  { const one = b[ipma.at] === 0 && !(b[ipma.at + 3] & 1) && b.readUInt32BE(ipma.at + 4) === 1; // one image: 8 bytes, its id, a count, one byte each
    if (!one || ipma.end - ipma.at !== 11 + b[ipma.at + 10]) bad.push("extra bytes in the ipma box"); }
  for (const t of props) if (!AVIF_PROP.has(t.tag)) bad.push(`${t.tag} property`);
    else if (t.tag === "colr" && b.toString("latin1", t.at, t.at + 4) !== "nclx") bad.push("an ICC colour profile");
    else if (t.end - t.at !== AVIF_LEN[t.tag]) bad.push(`extra bytes in the ${t.tag} property`);
  // every byte of the image data belongs to the one image
  const v = b[iloc.at], sz = b.readUInt16BE(iloc.at + 4), off = sz >> 12, len = (sz >> 8) & 15, base = (sz >> 4) & 15;
  if (v > 1 || off !== 4 || len !== 4) bad.push("an item table this check can't read");
  else { let i = iloc.at + 6; const n = b.readUInt16BE(i); i += 2; let sum = 0;
    for (let k = 0; k < n; k++) { i += 2 + (v === 1 ? 2 : 0) + 2 + base; const e = b.readUInt16BE(i); i += 2; for (let q = 0; q < e; q++) { const at = b.readUInt32BE(i), m = b.readUInt32BE(i + 4); if (at < data[0].at || at + m > data[0].end) bad.push("an image that points outside its data"); sum += m; i += 8; } }
    if (i !== iloc.end) bad.push("extra bytes in the iloc box");
    if (sum !== data[0].end - data[0].at) bad.push("image data that isn't part of the image"); }
  return bad;
}
function avifSize(b) { // from the ispe box
  const i = b.indexOf("ispe", 0, "latin1"); if (i < 0) throw new Error("not an AVIF image");
  return { w: b.readUInt32BE(i + 8), h: b.readUInt32BE(i + 12) };
}
function problems(buf, name) {
  const ext = path.extname(name).toLowerCase();
  if (ext === ".avif") return avif(buf);
  if (ext === ".webp") return webp(buf);
  if (ext === ".png") return png(buf);
  if (ext === ".jpg" || ext === ".jpeg") return jpeg(buf);
  return [];
}
// a WebP with only its image chunks (the credential left out), for the page
function pixelsOnly(b) {
  const parts = [];
  for (let i = 12; i + 8 <= b.length;) {
    const tag = b.toString("latin1", i, i + 4), n = b.readUInt32LE(i + 4), len = 8 + n + (n & 1);
    if (WEBP_OK.has(tag)) parts.push(b.subarray(i, i + len));
    i += len;
  }
  const body = Buffer.concat(parts), head = Buffer.alloc(12);
  head.write("RIFF", 0, "latin1"); head.writeUInt32LE(body.length + 4, 4); head.write("WEBP", 8, "latin1");
  return Buffer.concat([head, body]);
}
const IMAGE = /\.(webp|avif|png|jpe?g)$/i;

module.exports = { problems, pixelsOnly, avifSize, IMAGE };

if (require.main === module) {
  let bad = 0;
  for (const f of process.argv.slice(2)) {
    const p = problems(fs.readFileSync(f), f);
    if (p.length) { bad++; console.log(`${f}: ${p.join(", ")}`); }
  }
  console.log(bad ? `IMAGE CHECK FAILED: ${bad} file(s) hold metadata` : "images: no metadata");
  process.exit(bad ? 1 : 0);
}
