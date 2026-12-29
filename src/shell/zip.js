/* Minimal uncompressed ZIP writer (store method, no dependency) -- spec §9.1.
   files: [{ name, data: Uint8Array | string }] -> Uint8Array
   v0.13.0 (Release B): the one ZIP and STL writer of the page. opts (optional): { flag } (0x0800 = UTF-8 names, the default;
   0 for the Plate's 3MF), { dosTime, dosDate } (a fixed stamp instead of `when`, as the Plate's 3MF writes). */
// v0.65.0: every design that comes from outside the page (a file, a link, an older app's storage) is read here. Its text can end up in
// the page as HTML, so an opening tag in it is made plain text ("<" becomes "‹"). Names and the plate's words stay as typed (they are in
// the IDs): whatever shows them escapes them.
const readDesign = text => JSON.parse(text, (k, v) => typeof v === "string" && v.indexOf("<") >= 0 && !/^(name|(top|mid|bottom)Text)$/.test(k) ? v.replace(/<(?=[a-z\/!?])/gi, "‹") : v);
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function makeZip(files, when, opts) {
  const enc = s => new TextEncoder().encode(s);
  const d = when || new Date(), op = opts || {}, flag = op.flag === undefined ? 0x0800 : op.flag;
  const dosTime = op.dosTime !== undefined ? op.dosTime : ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((d.getSeconds() >> 1) & 31);
  const dosDate = op.dosDate !== undefined ? op.dosDate : (((d.getFullYear() - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31);
  const locals = [], central = []; let off = 0;
  for (const f of files) {
    const name = enc(f.name), data = typeof f.data === "string" ? enc(f.data) : (f.data instanceof Uint8Array ? f.data : new Uint8Array(f.data));
    const crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, flag, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    locals.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, flag, true); ch.setUint16(10, 0, true);
    ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true);
    ch.setUint16(28, name.length, true); ch.setUint16(30, 0, true); ch.setUint16(32, 0, true); ch.setUint16(34, 0, true); ch.setUint16(36, 0, true);
    ch.setUint32(38, 0, true); ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), name);
    off += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((s, a) => s + a.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, off, true); end.setUint16(20, 0, true);
  const all = locals.concat(central, [new Uint8Array(end.buffer)]);
  const out = new Uint8Array(all.reduce((s, a) => s + a.length, 0)); let o = 0;
  for (const a of all) { out.set(a, o); o += a.length; }
  return out;
}
/* binary STL with the 80-byte header carrying the short name + app version
   (v0.13.0: header may also be the 80 header bytes themselves, a Uint8Array, for a writer with its own header rule) */
function stlBytes(pos, header) {
  const tri = pos.length / 9, buf = new ArrayBuffer(84 + tri * 50), dv = new DataView(buf);
  new Uint8Array(buf, 0, 80).set(header instanceof Uint8Array ? header.subarray(0, 80) : new TextEncoder().encode(String(header).padEnd(80).slice(0, 80)));
  dv.setUint32(80, tri, true);
  let o = 84;
  for (let i = 0; i < tri; i++) {
    const b = i * 9, ax = pos[b], ay = pos[b + 1], az = pos[b + 2], bx = pos[b + 3], by = pos[b + 4], bz = pos[b + 5], cx = pos[b + 6], cy = pos[b + 7], cz = pos[b + 8];
    let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    dv.setFloat32(o, nx, true); dv.setFloat32(o + 4, ny, true); dv.setFloat32(o + 8, nz, true);
    dv.setFloat32(o + 12, ax, true); dv.setFloat32(o + 16, ay, true); dv.setFloat32(o + 20, az, true);
    dv.setFloat32(o + 24, bx, true); dv.setFloat32(o + 28, by, true); dv.setFloat32(o + 32, bz, true);
    dv.setFloat32(o + 36, cx, true); dv.setFloat32(o + 40, cy, true); dv.setFloat32(o + 44, cz, true);
    dv.setUint16(o + 48, 0, true); o += 50;
  }
  return new Uint8Array(buf);
}
if (typeof module !== "undefined") module.exports = { readDesign, crc32, makeZip, stlBytes };
