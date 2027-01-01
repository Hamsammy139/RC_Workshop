/* ============================================================================
   SIZE-IDENTIFIER FILE NAMES (spec §9.2) -- pure.
   A name is "_"-separated tokens in a fixed order; missing / off features drop
   their token. Every token is tagged with the Name detail level that first
   includes it: 1 Short, 2 Standard (default), 3 Full.
   parseExportName() reverses any name back into its tokens.
   ========================================================================== */
const NAME_LEVEL = { short: 1, standard: 2, full: 3 };
const nfT = v => String(+(+v).toFixed(2));
const NUM = "-?\\d+(?:\\.\\d+)?";

/* 32-bit FNV-1a over a string -> 8 hex chars */
const BK_LABEL = typeof BODYKIT_LABEL === "undefined" ? "Body kit" : BODYKIT_LABEL; // v0.70.0: the tab's name comes from build.js; the headless tests have none
function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return ("00000000" + h.toString(16)).slice(-8);
}
/* stable JSON (sorted keys) so the same design always hashes the same */
function canonicalJSON(o) {
  if (Array.isArray(o)) return "[" + o.map(canonicalJSON).join(",") + "]";
  if (o && typeof o === "object") return "{" + Object.keys(o).sort().filter(k => o[k] !== undefined).map(k => JSON.stringify(k) + ":" + canonicalJSON(o[k])).join(",") + "}";
  return JSON.stringify(o);
}
function setTag(design) { return "S" + fnv1a(canonicalJSON(design)).slice(0, 6); }
// v0.7.0: an older name ends in a material (PETG, PA6CF, …: capitals and digits only); a new one ends in a size token
const isMatTok = s => /^[A-Z][A-Z0-9]+$/.test(String(s || ""));

/* ---- skid ----
   t: { tag, style, dims:[L,W,T], pat, link, flare, seat, belly, rh, tower, bs, bz:[a,b?], bd, rt, material } (strings, already formatted) */
const SKID_ORDER = [
  ["style", 1], ["dims", 1], ["pat", 2], ["link", 2], ["flare", 2], ["seat", 2], ["belly", 2], ["rh", 2], ["tower", 2],
  ["bs", 1], ["bz", 2], ["bd", 2], ["rt", 3]];
function skidName(t, level) {
  const lv = NAME_LEVEL[level] || 2, out = [t.tag, "skid"];
  for (const [k, l] of SKID_ORDER) {
    if (l > lv || t[k] === undefined || t[k] === null || t[k] === "") continue;
    if (k === "dims") out.push(t.dims.join("x"));
    else if (k === "bs") out.push("bs" + t.bs);
    else if (k === "bz") out.push("bz" + t.bz.join("-"));
    else if (k === "bd") out.push("bd" + t.bd);
    else if (k === "rt") out.push("rt" + t.rt);
    else if (k === "rh") out.push("rh" + t.rh);
    else if (k === "seat") out.push("seat" + t.seat);
    else if (k === "belly") out.push("belly" + t.belly);
    else if (k === "tower") out.push("tower");
    else out.push(t[k]);
  }
  if (t.material) out.push(t.material); // v0.7.0: new names carry no material (UI pass D2); older names still parse
  return out.join("_") + ".stl";
}
/* ---- slider ----
   t: { tag, side, dims:[len,wid,peak], thk:[in,out], tip:[f,r], pk:[pos,sh], mount, tab:[t,h,s], margin, holes:[n,size,d], cb:[d,depth], at:[x,z], pitch, cp, lip, straps, cuts, flat, endw, endt:[w,h], rf, chf, material } */
const SLIDER_ORDER = [["side", 1], ["dims", 1], ["thk", 2], ["tip", 2], ["pk", 3], ["mount", 1], ["tab", 2], ["margin", 2], ["holes", 1], ["cb", 2], ["at", 2], ["pitch", 2], ["cp", 2], ["lip", 3], ["straps", 3], ["cuts", 3], ["flat", 2], ["endw", 2], ["endt", 2], ["rf", 2], ["chf", 3]];
function sliderName(t, level) {
  const lv = NAME_LEVEL[level] || 2, out = [t.tag, "slider"];
  for (const [k, l] of SLIDER_ORDER) {
    if (l > lv || t[k] === undefined || t[k] === null || t[k] === "") continue;
    const v = t[k];
    if (k === "dims") out.push(v.join("x"));
    else if (k === "thk") out.push(`in${v[0]}out${v[1]}`);
    else if (k === "tip") out.push(`tip${v[0]}-${v[1]}`);
    else if (k === "pk") out.push(`pk${v[0]}sh${v[1]}`);
    else if (k === "tab") out.push(`t${v[0]}h${v[1]}s${v[2]}`);
    else if (k === "margin") out.push("m" + v);
    else if (k === "holes") out.push(`${v[0]}x${v[1]}d${v[2]}`);
    else if (k === "cb") out.push(`cb${v[0]}x${v[1]}`);
    else if (k === "at") out.push(`at${v[0]}z${v[1]}`);
    else if (k === "pitch") out.push("pitch" + v);
    else if (k === "cp") out.push("cp" + v);
    else if (k === "lip") out.push("lip" + v);
    else if (k === "straps") out.push("straps" + v);
    else if (k === "cuts") out.push("cuts" + v);
    else if (k === "flat") out.push("flat" + v);
    else if (k === "endw") out.push("endw" + v);
    else if (k === "endt") out.push(`endt${v[0]}x${v[1]}`);
    else if (k === "rf") out.push("rf" + v);
    else if (k === "chf") out.push("chf" + v);
    else out.push(v);
  }
  if (t.material) out.push(t.material); // v0.7.0: new names carry no material (UI pass D2); older names still parse
  return out.join("_") + ".stl";
}
/* ---- adaptor plate (v0.3.9) ----
   t: { tag, ad: "ad3t6c27.8" (thickness, slot travel, slot C-C), off: "+8.2", hole: "tap2.7" | "ins4.1", csk: "6.4x90", material } */
const ADAPTOR_ORDER = [["ad", 1], ["off", 2], ["hole", 3], ["csk", 3]];
function adaptorName(t, level) {
  const lv = NAME_LEVEL[level] || 2, out = [t.tag, "adaptor"];
  for (const [k, l] of ADAPTOR_ORDER) {
    if (l > lv || t[k] === undefined || t[k] === null || t[k] === "") continue;
    if (k === "off") out.push("off" + t.off); else if (k === "csk") out.push("csk" + t.csk); else out.push(t[k]);
  }
  if (t.material) out.push(t.material); // v0.7.0: new names carry no material (UI pass D2); older names still parse
  return out.join("_") + ".stl";
}
/* ---- bumper parts (v0.4.0) and accessories (v0.5.0) ----
   Bumper: [tag, kind, ...parts] where kind is bumpermount | bumperbar | bumperbeam | bumpertube | bumperplate | bumperwing | bumperbody | bumperguard (v0.5.1) and the
   parts are the standalone generator's own tokens (bumpermount_49x42.5x2.8_b3_hook_PETG_x2) plus the v0.4.x style tokens
   (dn, L4p7, bm8x16.2, hp5r22.5, pt8f12, wg125s30, pl0, w41x9, fl, dr, lp) and the v0.5.1 body / guard tokens (bf200x28 top22 sw20 k6 | kb8 wd4 sk;
   gp5h34 m2 | m3 | gl). The parts are kept as written; describeTokens reads them.
   Accessory: [A + 6 hex accessory tag, stem] where stem is the accessory generator's own file stem (cinder-block-…-1to12). */
const FRONT_BUMPER_KINDS = ["bumpermount", "bumperbar", "bumperbeam", "bumpertube", "bumperplate", "bumperwing", "bumperbody", "bumperguard"];
// v0.6.0 (Rear_Bumper_Designer_Spec.md §10): the Rear bumper tab's kinds carry "rear"; rearplate is its license plate (print or sticker)
const BUMPER_KINDS = FRONT_BUMPER_KINDS.concat(FRONT_BUMPER_KINDS.map(k => "rear" + k), ["rearplate"]);
function bumperName(t) { return [t.tag, t.kind].concat(t.parts || []).filter(Boolean).join("_") + ".stl"; }
function accessoryName(t) { return [t.atag, t.stem].filter(Boolean).join("_") + (/\.(stl|3mf)$/.test(t.stem) ? "" : ".stl"); }
function setZipName(a) { // { tag, skidDims:[L,W,T], sliderDims:[len,wid], size, screwLen }
  const s = ["rock_slider_skid_set", a.tag];
  if (a.skidDims) s.push("skid" + a.skidDims.join("x"));
  if (a.sliderDims) s.push("slider" + a.sliderDims.join("x"));
  if (a.size && a.screwLen) s.push(a.size + "x" + a.screwLen);
  return s.join("_") + ".zip";
}

/* ---- parse any name back into its tokens ---- */
function parseExportName(name) {
  const base = String(name || "").trim().replace(/^.*[\\/]/, "").replace(/\.(stl|zip|txt)$/i, "");
  const tk = base.split("_");
  const r = { ok: false, tokens: {}, unknown: [] };
  const t = r.tokens;
  const num = new RegExp("^" + NUM + "$");
  let i = 0;
  if (/^rock$/.test(tk[0]) && tk.slice(0, 4).join("_") === "rock_slider_skid_set") {
    r.kind = "set"; i = 4;
    for (; i < tk.length; i++) { const s = tk[i]; let m;
      if (/^S[0-9a-f]{6}$/.test(s)) t.tag = s;
      else if ((m = s.match(new RegExp(`^skid(${NUM})x(${NUM})x(${NUM})$`)))) t.skidDims = [m[1], m[2], m[3]];
      else if ((m = s.match(new RegExp(`^slider(${NUM})x(${NUM})$`)))) t.sliderDims = [m[1], m[2]];
      else if ((m = s.match(new RegExp(`^(M[\\d.]+)x(\\d+)$`)))) { t.size = m[1]; t.screwLen = m[2]; }
      else r.unknown.push(s); }
    r.ok = !!t.tag; return r;
  }
  // v0.19.0: the Body mounts tab's rail saddle (M…_railsaddle_…) and the Body Mount Generator's other names, M…_bodymount_<style>_…
  // (the tie-brace, and its single-screw styles): a style word after "bodymount", where the block has its size (12x16x6.5)
  if (/^M[0-9a-f]{6}$/.test(tk[0]) && tk.length >= 3 && (tk[1] === "railsaddle" || (tk[1] === "bodymount" && /^(brace|post|lowprofile|magnetic|velcro|adjustable|side)$/.test(tk[2])))) {
    r.kind = tk[1] === "railsaddle" ? "railsaddle" : "bodymountgen"; t.mtag = tk[0]; t.parts = tk.slice(2); r.ok = NAME_CHARS.test(base); return r;
  }
  if (/^M[0-9a-f]{6}$/.test(tk[0]) && tk.length >= 2 && /^body(mount|post)$/.test(tk[1])) { // v0.8.0 body mount: M + 6 hex, bodymount_… / bodypost_…
    r.kind = tk[1]; t.mtag = tk[0]; t.parts = tk.slice(2); r.ok = t.parts.length > 0 && NAME_CHARS.test(base); return r;
  }
  if (/^T[0-9a-f]{6}$/.test(tk[0]) && tk.length >= 2 && /^battery(tray|lid)$/.test(tk[1])) { // v0.9.0 battery tray: T + 6 hex, batterytray_… / batterylid_…
    r.kind = tk[1]; t.ttag = tk[0]; t.parts = tk.slice(2); r.ok = t.parts.length > 0 && NAME_CHARS.test(base); return r;
  }
  if (/^[OLPGKRWI][0-9a-f]{6}$/.test(tk[0]) && tk.length >= 2 && /^(standoff|washer|shim|link|plate|gear|linkgeo|gearing|weight|weighttip|bodykit)$/.test(tk[1])) { // v0.16.0: + Link geometry (K) // v0.10.0 the Standoff / Links / Plate tabs (v0.11.0: and Gear, G): their tag + the standalone's own name
    r.kind = "fold"; t.ftag = tk[0]; t.stem = tk.slice(1).join("_"); r.ok = NAME_CHARS.test(base); return r;
  }
  if (/^FB[0-9a-z]{6}$/.test(tk[0]) && tk.length >= 2) { // v0.18.0 the Flatbed tab: its set ID (FB + 6) + the standalone generator's own name
    r.kind = "flatbed"; t.fbtag = tk[0]; t.stem = tk.slice(1).join("_"); r.ok = NAME_CHARS.test(base); return r;
  }
  if (/^A[0-9a-f]{6}$/.test(tk[0]) && tk.length >= 2) { // v0.5.0 accessory
    r.kind = "acc"; t.atag = tk[0]; t.stem = tk.slice(1).join("_"); r.ok = !!t.stem && NAME_CHARS.test(base); return r;
  }
  if (/^S[0-9a-f]{6}$/.test(tk[0])) { t.tag = tk[0]; i = 1; }
  const kind = tk[i]; i++;
  if (BUMPER_KINDS.includes(kind)) { // v0.4.0 bumper parts (v0.6.0: and the rear's)
    r.kind = kind; if (/^rear/.test(kind)) t.end = "rear"; t.kind = kind; t.parts = tk.slice(i); r.ok = t.parts.length > 0 && t.parts.every(x => /^[A-Za-z0-9.\-+,@]+$/.test(x)); return r;
  }
  if (kind === "adaptor") { // v0.3.9
    r.kind = kind; const hasMat = isMatTok(tk[tk.length - 1]); if (hasMat) t.material = tk[tk.length - 1];
    for (const s of tk.slice(i, hasMat ? tk.length - 1 : tk.length)) { let m;
      if ((m = s.match(new RegExp(`^ad(${NUM})t(${NUM})c(${NUM})$`)))) { t.ad = s; t.adDims = [m[1], m[2], m[3]]; }
      else if ((m = s.match(new RegExp(`^off([+-]${NUM.slice(2)})$`)))) t.off = m[1];
      else if (/^(tap|ins)\d/.test(s) && (m = s.match(new RegExp(`^(tap|ins)(${NUM})$`)))) t.hole = s;
      else if ((m = s.match(new RegExp(`^csk(${NUM})x(${NUM})$`)))) t.csk = m[1] + "x" + m[2];
      else r.unknown.push(s); }
    r.ok = !!(t.ad && r.unknown.length === 0); return r;
  }
  if (kind === "transplate") { // v0.69.0: the shell skid's transmission plate
    const m = (tk[i] || "").match(new RegExp(`^t(${NUM})$`)); r.kind = kind; if (m) { t.plateT = m[1]; t.platePat = tk[i + 1]; } r.unknown = tk.slice(m ? i + 2 : i); r.ok = !!(m && t.platePat && r.unknown.length === 0); return r;
  }
  if (kind !== "skid" && kind !== "slider") { r.unknown = tk.slice(i - 1); return r; }
  r.kind = kind;
  const hasMat = isMatTok(tk[tk.length - 1]); if (hasMat) t.material = tk[tk.length - 1];
  const body = tk.slice(i, hasMat ? tk.length - 1 : tk.length);
  for (const s of body) {
    let m;
    if (kind === "skid") {
      if (t.style === undefined && /^[a-z]+$/.test(s) && s !== "tower" && s !== "notrans") t.style = s;
      else if (!t.dims && (m = s.match(new RegExp(`^(${NUM})x(${NUM})x(${NUM})$`)))) t.dims = [m[1], m[2], m[3]];
      else if (s === "notrans" || /@/.test(s)) t.pat = s;
      else if ((m = s.match(new RegExp(`^link(${NUM})z(${NUM})$`)))) t.link = s;
      else if ((m = s.match(new RegExp(`^h(${NUM})(?:b(${NUM}))?$`))) || (m = s.match(new RegExp(`^()b(${NUM})$`)))) t.shell = [m[1], m[2]]; // v0.68.0: the shell skid
      else if (/^p[ab]\d/.test(s)) t.flare = (t.flare ? t.flare + "_" : "") + s;
      else if ((m = s.match(new RegExp(`^seat([+-]${NUM.slice(2)})$`)))) t.seat = m[1];
      else if ((m = s.match(new RegExp(`^belly([+-]${NUM.slice(2)})$`)))) t.belly = m[1];
      else if ((m = s.match(/^rh(\d+)$/))) t.rh = m[1];
      else if (s === "tower") t.tower = true;
      else if ((m = s.match(new RegExp(`^bs(${NUM})$`)))) t.bs = m[1];
      else if ((m = s.match(new RegExp(`^bz(${NUM.slice(2)})(?:-(${NUM.slice(2)}))?$`)))) t.bz = m[2] !== undefined ? [m[1], m[2]] : [m[1]];
      else if ((m = s.match(new RegExp(`^bd(${NUM})$`)))) t.bd = m[1];
      else if ((m = s.match(new RegExp(`^rt(${NUM})$`)))) t.rt = m[1];
      else r.unknown.push(s);
    } else {
      if (!t.side && /^(L|R|LR)$/.test(s)) t.side = s;
      else if (!t.dims && (m = s.match(new RegExp(`^(${NUM})x(${NUM})x(${NUM})$`)))) t.dims = [m[1], m[2], m[3]];
      else if ((m = s.match(new RegExp(`^in(${NUM})out(${NUM})$`)))) t.thk = [m[1], m[2]];
      else if ((m = s.match(new RegExp(`^tip(${NUM.slice(2)})-(${NUM.slice(2)})$`)))) t.tip = [m[1], m[2]];
      else if ((m = s.match(new RegExp(`^pk(${NUM})sh(${NUM})$`)))) t.pk = [m[1], m[2]];
      else if (/^(skidtab|thrubody|frametab)$/.test(s)) t.mount = s;
      else if ((m = s.match(new RegExp(`^t(${NUM})h(${NUM})s(${NUM})$`)))) t.tab = [m[1], m[2], m[3]];
      else if ((m = s.match(new RegExp(`^m(${NUM})$`)))) t.margin = m[1];
      else if ((m = s.match(new RegExp(`^(\\d+)x(M[\\d.]+)d(${NUM})$`)))) t.holes = [m[1], m[2], m[3]];
      else if ((m = s.match(new RegExp(`^cb(${NUM})x(${NUM})$`)))) t.cb = [m[1], m[2]];
      else if ((m = s.match(new RegExp(`^at(${NUM})z(${NUM})$`)))) t.at = [m[1], m[2]];
      else if ((m = s.match(new RegExp(`^pitch([+-]?${NUM.slice(2)})([rsf])$`)))) t.pitch = m[1] + m[2];
      else if ((m = s.match(new RegExp(`^cp(S${NUM.slice(2)}h${NUM.slice(2)}[to]k?)$`)))) t.cp = m[1];
      else if ((m = s.match(new RegExp(`^lip(${NUM})$`)))) t.lip = m[1];
      else if ((m = s.match(/^straps(\d+[LR]?)$/))) t.straps = m[1];
      else if ((m = s.match(/^cuts(\d+)$/))) t.cuts = m[1];
      else if ((m = s.match(new RegExp(`^flat(${NUM})$`)))) t.flat = m[1];
      else if ((m = s.match(new RegExp(`^endw(${NUM})$`)))) t.endw = m[1];
      else if ((m = s.match(new RegExp(`^endt(${NUM})x(${NUM})$`)))) t.endt = [m[1], m[2]];
      else if ((m = s.match(/^rf([FGE]+)$/))) t.rf = m[1];
      else if ((m = s.match(new RegExp(`^chf(${NUM})$`)))) t.chf = m[1];
      else r.unknown.push(s);
    }
  }
  r.ok = !!(t.dims && r.unknown.length === 0);
  return r;
}
/* the words a parsed name stands for, for the Identify box and BOM.txt */
function describeTokens(r) {
  const t = r.tokens, L = [];
  if (r.kind === "skid") {
    if (t.style) L.push(["Body style", t.style]);
    if (t.dims) L.push(["Length × width (inside rail spacing) × thickness", t.dims.join(" × ") + " mm"]);
    if (t.pat) L.push(["Transmission pattern", t.pat]);
    if (t.link) { const m = t.link.match(new RegExp(`^link(${NUM})z(${NUM})$`)); L.push(["Lower-link spacing / bolt height", `${m[1]} / ${m[2]} mm`]); }
    if (t.shell) { if (t.shell[0]) L.push(["Post height above the belly", t.shell[0] + " mm"]); if (t.shell[1]) L.push(["Belly thickness", t.shell[1] + " mm"]); }
    if (t.flare) L.push(["Pocket wall angles", t.flare]);
    if (t.seat) L.push(["Seat tilt", t.seat + "°"]);
    if (t.belly) L.push(["Belly tilt", t.belly + "°"]);
    if (t.rh) L.push(["Rail-side holes", t.rh]);
    if (t.tower) L.push(["Sideways tower", "yes"]);
    if (t.bs) L.push(["Rail-bolt spacing along the rail (Δx)", t.bs + " mm"]);
    if (t.bz) L.push(["Rail-bolt height above belly", t.bz.join(" / ") + " mm"]);
    if (t.bd) L.push(["Rail-bolt hole Ø (thread side)", t.bd + " mm"]);
    if (t.rt) L.push(["Rail thickness", t.rt + " mm"]);
  } else if (r.kind === "slider") {
    if (t.side) L.push(["Side", { L: "left", R: "right", LR: "left + right pair" }[t.side]]);
    if (t.dims) L.push(["Length × width × peak thickness", t.dims.join(" × ") + " mm"]);
    if (t.thk) L.push(["Inboard / outboard thickness", t.thk.join(" / ") + " mm"]);
    if (t.tip) L.push(["Front / rear tip thickness", t.tip.join(" / ") + " mm"]);
    if (t.pk) L.push(["Peak position / taper smoothness", t.pk.join(" / ")]);
    if (t.mount) L.push(["Frame mount", { skidtab: "Match skid (mirrored tab)", thrubody: "through-body", frametab: "standoff tab" }[t.mount]]);
    if (t.tab) L.push(["Tab thickness / height / span", t.tab.join(" / ") + " mm"]);
    if (t.margin) L.push(["Bearing margin", t.margin + " mm"]);
    if (t.holes) L.push(["Holes", `${t.holes[0]} × ${t.holes[1]}, slider hole Ø${t.holes[2]}`]);
    if (t.cb) L.push(["Counterbore", `Ø${t.cb[0]} × ${t.cb[1]} mm`]);
    if (t.at) L.push(["Skid centre on the slider / flat face vs belly", `x ${t.at[0]} mm / z ${t.at[1]} mm`]);
    if (t.pitch) L.push(["Slider pitch (+ = front up) / turned about", `${t.pitch.slice(0, -1)}° / ${{ r: "rear end", s: "skid centre", f: "front end" }[t.pitch.slice(-1)]}`]);
    if (t.cp) { const m = t.cp.match(/^S([\d.]+)h([\d.]+)([to])(k?)$/); if (m) L.push(["Copy the skid's bottom", `smooth · corners R ${m[1]} mm · ramps ${m[2]} % · ${m[3] === "t" ? "tapers to the tips" : "keeps the slider's own shape outside the skid"}${m[4] ? " · top set, bottom kept on the skid" : ""}`]); }
    if (t.lip) L.push(["Lip", t.lip + " mm"]);
    if (t.straps) L.push(["Strap slots", /[LR]$/.test(t.straps) ? `${t.straps.slice(0, -1)} (${t.straps.slice(-1) === "L" ? "left" : "right"} slider only)` : t.straps]);
    if (t.cuts) L.push(["Fitment cuts", t.cuts]);
    if (t.flat) L.push(["Flat slider (no bottom smoothing), thickness", t.flat + " mm"]);
    if (t.endw) L.push(["End wall", t.endw + " mm thick"]);
    if (t.endt) L.push(["End tab", `${t.endt[0]} wide × ${t.endt[1]} high`]);
    if (t.rf) L.push(["Tab reinforcement", [...t.rf].map(c => ({ F: "fillet", G: "gussets", E: "deep embed" }[c])).join(" + ")]);
    if (t.chf) L.push(["Rock-face edge chamfer", t.chf + " mm"]);
  } else if (r.kind === "transplate") {
    L.push(["Transmission plate thickness", t.plateT + " mm"], ["Transmission pattern", t.platePat]);
  } else if (r.kind === "adaptor") {
    if (t.adDims) L.push(["Adaptor plate thickness / slot travel / slot C-C", `${t.adDims[0]} / ${t.adDims[1]} / ${t.adDims[2]} mm`]);
    if (t.off) L.push(["Slot pair offset from the pattern centre (+ = toward the narrow pair)", t.off + " mm"]);
    if (t.hole) L.push(["Outer holes", t.hole.startsWith("ins") ? `heat-set insert Ø${t.hole.slice(3)}` : `self-tap pilot Ø${t.hole.slice(3)}`]);
    if (t.csk) { const m = t.csk.split("x"); L.push(["Slot countersink", `Ø${m[0]} × ${m[1]}°`]); }
  } else if (BUMPER_KINDS.includes(r.kind)) {
    L.push(["Bumper", /^rear/.test(r.kind) ? "rear" : "front"]);
    const BT = [[/^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$/, m => r.kind === "bumpermount" ? ["Mount W × H × thickness", `${m[1]} × ${m[2]} × ${m[3]} mm`] : ["Size", `${m[1]} × ${m[2]} × ${m[3]} mm`]],
      [/^b(\d+)$/, m => ["Bar holes", m[1]]], [/^(hook|nohook|hookhole)$/, m => ["Recovery hook", m[1] === "hook" ? "ear + hole" : m[1] === "hookhole" ? "hole only (no ear)" : "none"]], [/^x(\d+)$/, m => ["Copies in the file", m[1]]],
      [/^(round|square|hex|rect|fluted|dflat|knurled)$/, m => ["Bar shape", m[1]]], [/^([\d.\-]+)x([\d.]+)$/, m => ["Bar size × length", `${m[1]} × ${m[2]} mm`]],
      [/^bore([\d.]+)(-\w+)?$/, m => ["Bore", `Ø${m[1]}${m[2] ? " " + m[2].slice(1) : ""}`]], [/^dn$/, () => ["Bar arm", "hangs down (lowered)"]],
      [/^aa(-?[\d.]+)$/, m => ["Mount angle", `turned arm, ${m[1]}°`]], [/^ta(-?[\d.]+)(?:u(-?[\d.]+))?$/, m => ["Mount angle", `taller tab, ${m[1]}°${m[2] ? `, raised ${m[2]} mm` : ""}`]], // v0.42.0
      [/^ba(-?[\d.]+)$/, m => ["Bumper's bores", `turned ${m[1]}°`]], [/^fa(\d+)$/, m => ["Fine adjust slot at B2", `±${m[1]}°`]],
      [/^L(\d+)p([\d.]+)$/, m => ["Height ladder", `${m[1]} spare holes at ${m[2]} mm`]], [/^bm([\d.]+)x([\d.]+)$/, m => ["Beam depth × height", `${m[1]} × ${m[2]} mm`]],
      [/^hp([\d.]+)r([\d.]+)$/, m => ["Hoop tube Ø / rise", `${m[1]} / ${m[2]} mm`]], [/^pt([\d.]+)f([\d.]+)$/, m => ["Prerunner tube Ø / set forward", `${m[1]} / ${m[2]} mm`]],
      [/^wg([\d.]+)s([\d.]+)$/, m => ["Wings: overall width / sweep", `${m[1]} mm / ${m[2]}°`]], [/^pl(-?[\d.]+)$/, m => ["Plate angle", m[1] + "°"]],
      [/^w([\d.]+)x([\d.]+)$/, m => ["Winch hole pattern", `${m[1]} × ${m[2]} mm`]], [/^fl$/, () => ["Fairlead slot", "yes"]], [/^t2$/, () => ["Second tube", "yes"]], [/^dr$/, () => ["D-ring tabs", "yes"]], [/^lp$/, () => ["Light pocket", "yes"]],
      [/^bf([\d.]+)x([\d.]+)$/, m => ["Body: overall width × face height", `${m[1]} × ${m[2]} mm`]], [/^top(-?[\d.]+)$/, m => ["Body top above B1", m[1] + " mm"]], [/^sw(-?[\d.]+)$/, m => ["Body wrap back", m[1] + "°"]],
      [/^k([\d.]+)$/, m => ["Wing lift (straight ramp; smooth before v0.5.5)", m[1] + " mm"]], [/^kb([\d.]+)$/, m => ["Wing lift (45° bevel)", m[1] + " mm"]], [/^wd([\d.]+)$/, m => ["Lower wings (top steps down)", m[1] + " mm"]], [/^sk$/, () => ["Shackle tabs", "yes"]], [/^sb$/, () => ["Solid mount block (bores through)", "yes"]], // v0.8.2
      [/^g([hpbrc])([\d.]+)h([\d.]+)$/, m => ["Guard: kind / tube Ø / rise", `${{ h: "hoop", p: "prerunner frame", b: "bull bar + light loops", r: "grille guard", c: "corner tubes" }[m[1]]} / ${m[2]} / ${m[3]} mm`]],
      [/^(m2|m3|gl)$/, m => ["Guard fixing", m[1] === "gl" ? "glue" : m[1].toUpperCase() + " cross screws"]],
      [/^fw([\d.]+)$/, m => ["Frame width (outside of the rails)", m[1] + " mm"]], [/^gp([\d.]+)$/, m => ["Body-panel gap", m[1] + " mm wide"]], // v0.5.4
      [/^sl([\d.]+)x([\d.]+)$/, m => ["Rail slot (length × width)", `${m[1]} × ${m[2]} mm`]], [/^rh(\d+)d([\d.]+)(?:p([\d.]+)|(c))?$/, m => ["Rail holes", `${m[1]} × Ø${m[2]}${m[3] ? `, ${m[3]} apart` : m[4] ? ", typed positions" : ""}`]], // v0.5.5
      [/^kc([\d.]+)$/, m => ["Wing lift (smooth curve)", m[1] + " mm"]], [/^d([\d.]+)$/, m => ["Body depth (back to front)", m[1] + " mm"]],
      [/^lp(\d+)$/, m => ["License-plate recess", `1/${m[1]} plate`]], [/^lp([\d.]+)x([\d.]+)$/, m => ["License-plate recess", `${m[1]} × ${m[2]} mm plate`]],
      [/^lpd([\d.]+)$/, m => ["License-plate recess depth", m[1] + " mm"]], [/^lpy([+-][\d.]+)$/, m => ["License-plate offset across", m[1] + " mm"]],
      // v0.6.0: the rear bumper's tokens
      [/^rh$/, () => ["Receiver (decorative)", "low, in the body"]], [/^rhp$/, () => ["Receiver (decorative)", "set back under the plate"]], [/^pp([\d.]+)$/, m => ["Face", `pipe Ø${m[1]}`]], [/^ch$/, () => ["Face", "channel"]],
      [/^st$/, () => ["Step top", "flat"]], [/^std$/, () => ["Step top", "flat, diamond plate"]], [/^td$/, () => ["Diamond plate", "on the top"]], [/^cs$/, () => ["Corner steps", "yes"]],
      [/^plt(3?)$/, m => ["Plate lights", m[1] ? "2 × Ø3.1" : "2 × Ø1.6"]], [/^lt(\w+)$/, m => ["Light pockets", { oval: "oval tail", round: "round tail", led3: "3 mm LED", led5: "5 mm LED", r17: "17 × 5", r22: "22 × 5", cube: "cube" }[m[1]] || m[1]]],
      [/^sn(\d)$/, m => ["Sensor dimples", m[1]]], [/^tb([\d.]+)$/, m => ["Reflective-tape band", m[1] + " mm"]], [/^th([\d.]+)$/, m => ["Plate thickness", m[1] + " mm"]]];
    (t.parts || []).forEach(x => { const hit = BT.find(([re]) => re.test(x)); if (hit) L.push(hit[1](x.match(hit[0]))); else if (/^[A-Z][A-Za-z0-9]*$/.test(x)) L.push(["Material", x]); else L.push(["Token", x]); });
  } else if (r.kind === "bodymount") { // M…_bodymount_12x16x6.5_b6_ssrtap_2xtaps6.5
    const [dims, bore, ss, base] = t.parts; L.push(["Part", "Body-mount block"]);
    if (dims) L.push(["Block", dims.replace(/x/g, " × ") + " mm"]); if (bore) L.push(["Post bore", "Ø" + bore.replace(/^b/, "")]);
    if (ss) { const m = ss.match(/^ss([rlb])(\w+)$/); if (m) L.push(["Side screw", `${{ r: "right", l: "left", b: "both sides" }[m[1]]}, ${m[2]}`]); }
    if (base) { const m = base.match(/^(\d)x([a-z]+)s([\d.]+)$/); if (m) L.push(["Base holes", `${m[1]} × M3 ${m[2]}, ${m[3]} apart`]); }
    L.push(["Body-mount tag", t.mtag]);
  } else if (r.kind === "railsaddle") { // v0.19.0: M…_railsaddle_left_y2.5_x0_z26.0 (older files end in the material, _PETG)
    const [side, ...rest] = t.parts; L.push(["Part", side === "LRpair" ? "Rail saddles, a left + right pair" : `Rail saddle, ${side} rail`]);
    rest.forEach(x => { let m;
      if ((m = x.match(/^y(-?[\d.]+)$/))) L.push(["Post along the rail", m[1] + " mm from the anchor hole"]);
      else if ((m = x.match(/^x(-?[\d.]+)$/))) L.push(["Post across the rail", m[1] + " mm (+ inboard)"]);
      else if ((m = x.match(/^z([\d.]+)$/))) L.push(["Pin top above the rail top", m[1] + " mm"]);
      else if (/^[A-Z][A-Za-z0-9]*$/.test(x)) L.push(["Material", x]); else L.push(["Token", x]); });
    L.push(["Body-mount tag", t.mtag]);
  } else if (r.kind === "bodymountgen") { // v0.19.0: M…_bodymount_brace_x0_y0_z25 (and the generator's other styles)
    const [style, ...rest] = t.parts; L.push(["Part", style === "brace" ? "Tie-brace" : `Body mount (${style}, from the Body Mount Generator)`]);
    rest.forEach(x => { if (/^[A-Z][A-Za-z0-9]*$/.test(x)) L.push(["Material", x]); });
    L.push(["Body-mount tag", t.mtag]);
  } else if (r.kind === "bodypost") { // M…_bodypost_61.85_d5.59_13x2.8p3.875_c11.8
    const [ov, d, hs, c] = t.parts; L.push(["Part", "Body post"]);
    if (ov) L.push(["Overall", ov + " mm"]); if (d) L.push(["Shaft", "Ø" + d.replace(/^d/, "")]);
    if (hs) { const m = hs.match(/^(\d+)x([\d.]+)p([\d.]+)(xy)?$/); if (m) L.push(["Cross holes", `${m[1]} × Ø${m[2]}, ${m[3]} pitch${m[4] ? ", two rows" : ""}`]); }
    if (c) L.push(["Collar", "Ø" + c.replace(/^c/, "")]);
    L.push(["Body-mount tag", t.mtag]);
  } else if (r.kind === "batterytray" || r.kind === "batterylid") { // T…_batterytray_139x47x25_velcro[_saddle]
    const [pack, style, ...rest] = t.parts; L.push(["Part", r.kind === "batterylid" ? "Battery tray lid" : "Battery tray"]);
    if (pack) L.push(["Pack", pack.replace(/x/g, " × ") + " mm"]);
    if (style) L.push(["Strap style", { velcro: "velcro slots", ziptie: "zip-tie slots", lid: "lid & latch", open: "open rails" }[style] || style]);
    if (rest.includes("saddle")) L.push(["Saddle pack", "yes"]);
    L.push(["Battery-tray tag", t.ttag]);
  } else if (r.kind === "fold") { // O…_standoff_round_8x20_bore3.35 · L…_link_round_6mm_90mm · P…_plate_golden_30x15
    const k = t.stem.split("_")[0], tab = { standoff: "Standoff", washer: "Standoff", shim: "Standoff", link: "Links", plate: "Plate", gear: "Gear", linkgeo: "Link geometry", gearing: "Gearing", weight: "Weight & tip", weighttip: "Weight & tip", bodykit: BK_LABEL }[k];
    L.push(["Part", { standoff: "Standoff", washer: "Washer / spacer", shim: "Solid shim", link: "Link", plate: "License plate", gear: "Gear", linkgeo: "Link geometry (build sheet or drawing)", gearing: "Gearing sheet (text)", weight: "Weight & tip", weighttip: "Weight & tip sheet (text)", bodykit: "Body kit: " + (t.stem.split("_")[1] || "").replace("-", " ") }[k] || k]);
    L.push(["Made on", `the ${tab} tab: ${t.stem.replace(/\.(stl|3mf|zip|json)$/i, "").split("_").slice(1).join(" ")}`]);
    L.push([`${tab} tag`, t.ftag]);
  } else if (r.kind === "flatbed") { // v0.18.0: FB…_deck_145x130x3.5_diamond_clear_notch_PLA · FB…_measurements.pdf · FB…_flatbed.zip
    const p = t.stem.replace(/\.(stl|3mf|zip|json|pdf|svg|txt)$/i, "").split("_"), part = p[0];
    const PART = { deck: "Deck", headache: "Headache rack", skirt: "Skirt", cage: "Bed cage", saddle: "Rail saddle", plate: "Plate bracket", tab: "Frame tab", measurements: "Measurement PDF", drawing: "Drawing", flatbed: "The Flatbed tab's ZIP", "weld-coupon": "Weld test coupon" };
    L.push(["Part", PART[part] || (/^box/.test(part) ? "Toolbox" : part.replace(/-/g, " "))]);
    if (p.length > 1) L.push(["Size and options", p.slice(1).join(" ")]);
    L.push(["Made on", "the Flatbed tab (or the standalone Flatbed Generator)"]);
    L.push(["Flatbed set ID", t.fbtag]);
  } else if (r.kind === "acc") {
    L.push(["Accessory", t.stem.replace(/-1to[\d.]+.*$/, "").replace(/\.(stl|3mf|json|zip)$/i, "").replace(/-/g, " ")]);
    const m = t.stem.match(/-1to([\d.]+)(?:-([\d.]+)x([\d.]+)x([\d.]+)mm)?(?:-x(\d+))?(?:\.\w+)?$/); // v0.11.1: + the printed size of a changed size
    if (m) { L.push(["Scale", "1/" + m[1]]); L.push(["Printed size", m[2] ? `${m[2]} × ${m[3]} × ${m[4]} mm (changed from the preset)` : "the preset's size at that scale"]); if (m[5]) L.push(["Copies", m[5]]); }
    else if (/^gate-dome-/.test(t.stem)) L.push(["Scale", "none: course gear, built at the size typed"]); // v0.11.0
    else if (/^traffic-cone-/.test(t.stem)) { L.push(["Scale", "none: course gear, built at the size typed"]); // v0.23.0
      const cm = t.stem.match(/^traffic-cone-[a-z]+-([\d.]+)x([\d.]+)/); if (cm) L.push(["Cone", `base ${cm[1]} × ${cm[1]} mm, ${cm[2]} mm tall`]); }
    else if (/^spare-tire-/.test(t.stem)) { L.push(["Scale", "none: built at the size typed (model mm), to match the truck's tires"]); // v0.22.0
      const tm = t.stem.match(/^spare-tire-([\d.]+)x([\d.]+)(?:-(tire|wheel))?/); if (tm) L.push(["Tire", `${tm[1]} Ø × ${tm[2]} mm${tm[3] ? ` (the ${tm[3]} only)` : ""}`]); }
    else if (/^roof-(platform|basket|crossbars)-/.test(t.stem)) { L.push(["Scale", "none: built at the size typed, to fit the body's roof"]); // v0.65.0
      const rm = t.stem.match(/^roof-[a-z]+-([\d.]+)x(\d+(?:\.\d+)?)(?:-x(\d+))?(?:\.\w+)?$/); if (rm) { L.push(["Roof rack", `${rm[1]} × ${rm[2]} mm`]); if (rm[3]) L.push(["Copies", rm[3]]); } }
    else if (/^window-net-/.test(t.stem)) { L.push(["Scale", "none: built at the size typed, to fit a window"]); // v0.72.0
      const wm = t.stem.match(/^window-net-([a-z-]+)-([\d.]+)x(\d+(?:\.\d+)?)(?:-(parallelogram|triangle))?(?:-x(\d+))?(?:\.\w+)?$/); if (wm) { L.push(["Netting", `${wm[1].replace("-", " ")} mesh, ${wm[2]} × ${wm[3]} mm${wm[4] ? `, a ${wm[4]}` : ""}`]); if (wm[5]) L.push(["Copies", wm[5]]); } }
    L.push(["Accessory tag", t.atag]);
  } else if (r.kind === "set") {
    if (t.skidDims) L.push(["Skid", t.skidDims.join(" × ") + " mm"]);
    if (t.sliderDims) L.push(["Sliders", t.sliderDims.join(" × ") + " mm"]);
    if (t.size) L.push(["Screws", `${t.size} × ${t.screwLen}`]);
  }
  if (t.material) L.push(["Material", t.material]);
  if (t.tag) L.push(["Set tag", t.tag]);
  return L;
}
const NAME_CHARS = /^[A-Za-z0-9.\-_@,+]+$/;
/* v0.28.0 (Code_Review spec A3): the tab that makes each kind of file, for Identify's "Show the … tab" button.
   Skid, slider and bumper parts are handled in main.js (they also check the set tag); this covers the rest. */
const FOLD_TAG_TAB = { O: ["standoff", "Standoff"], L: ["links", "Links"], P: ["plate", "Plate"], G: ["gear", "Gear"], K: ["geometry", "Link geometry"], R: ["gearing", "Gearing"], W: ["weight", "Weight & tip"], I: ["bodyKit", BK_LABEL] };
const KIND_INFO = { batterytray: ["batteryTray", "Battery tray"], batterylid: ["batteryTray", "Battery tray"], bodymount: ["bodyMount", "Body mounts"], bodypost: ["bodyMount", "Body mounts"],
  railsaddle: ["railSaddle", "Body mounts"], bodymountgen: ["railSaddle", "Body mounts"], flatbed: ["flatbed", "Flatbed"], acc: ["accessories", "Accessories"], adaptor: ["skid", "Skid"], transplate: ["skid", "Skid"] };
function kindTab(r) {
  if (r && r.kind === "bodymountgen" && (r.tokens.parts || [])[0] !== "brace") return null; // the generator's other mount styles aren't made here
  const k = r && r.kind === "fold" ? FOLD_TAG_TAB[String(r.tokens.ftag || "")[0]] : r && KIND_INFO[r.kind];
  return k ? { tab: k[0], label: k[1] } : null;
}
if (typeof module !== "undefined") module.exports = { NAME_LEVEL, nfT, fnv1a, canonicalJSON, setTag, skidName, sliderName, adaptorName, BUMPER_KINDS, bumperName, accessoryName, setZipName, parseExportName, describeTokens, NAME_CHARS, kindTab };
