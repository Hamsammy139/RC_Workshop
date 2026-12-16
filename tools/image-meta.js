#!/usr/bin/env node
/*
 * Image metadata check (v0.32.0, Printed_Part_Photos_Spec.md §6, D11, D16): an image that goes out with the app holds
 * pixels and nothing else. A phone photo carries GPS, the time it was taken, the camera and more; none of that may ship.
 *
 *   node tools/image-meta.js file.webp [file.png …]     prints what each file holds that it shouldn't; exit 1 if any
 *
 * problems(buf, name) walks every block of a WebP, JPEG or PNG file, to its last byte, and lists any that isn't pixel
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
function problems(buf, name) {
  const ext = path.extname(name).toLowerCase();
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
const IMAGE = /\.(webp|png|jpe?g)$/i;

module.exports = { problems, pixelsOnly, IMAGE };

if (require.main === module) {
  let bad = 0;
  for (const f of process.argv.slice(2)) {
    const p = problems(fs.readFileSync(f), f);
    if (p.length) { bad++; console.log(`${f}: ${p.join(", ")}`); }
  }
  console.log(bad ? `IMAGE CHECK FAILED: ${bad} file(s) hold metadata` : "images: no metadata");
  process.exit(bad ? 1 : 0);
}
