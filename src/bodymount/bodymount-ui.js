/* ============================================================================
   src/bodymount/bodymount-ui.js, the Body mount tab (v0.8.0; Body_Mount_Spec.md §8).
   Inside BodyMountApp ($ adds the "bm-" prefix). The geometry is bodymount-core.js (self.__BM) on the shared CSG kernel.
   Two parts: the mount block (bolts to the chassis body-mount tab) and the body post (slides through it, locked by a side
   screw in one of its cross holes). Like the Accessories tab, the body mount has its own tag (M + 6 hex) leading its file
   names and never changes the set tag; "Add the body mounts to the set's ZIP" puts its STLs and a BOM section in the set ZIP.
   ========================================================================== */
const BMC = self.__BM;
const { Solid } = self.__ACC['csg.js'];
const fN = v => String(+(+v).toFixed(2)), f1 = v => (+v).toFixed(1), f2 = v => (+v).toFixed(2);
const clone = o => JSON.parse(JSON.stringify(o));
const BLOCK_KEYS = Object.keys(BMC.MOUNT_DEFAULTS).filter(k => k !== "seg"), POST_KEYS = Object.keys(BMC.POST_DEFAULTS).filter(k => k !== "seg");
const NULLABLE = new Set(["sideZ", "baseZ"]);
const SEL_KEYS = new Set(["holeAxis", "side", "sideMode", "baseMode", "baseN"]);
const APP_KEYS = { count: 4, tabT: 2.0, fitK: 4 };
function freshState() {
  const s = { block: {}, post: {}, ...clone(APP_KEYS) };
  BLOCK_KEYS.forEach(k => { s.block[k] = BMC.MOUNT_DEFAULTS[k]; }); POST_KEYS.forEach(k => { s.post[k] = BMC.POST_DEFAULTS[k]; });
  return s;
}
let S = freshState(), ui = { view3d: "parts", plan: "block", screws: true, adv: false };
let CUR = null, timer = 0, booted = false, quiet = false, fitSoon = true;
const cache = { post: { key: "", r: null, soup: null }, block: { key: "", r: null, soup: null } };

/* ---------- build ---------- */
function build() {
  const t0 = performance.now();
  const pk = JSON.stringify(S.post), bk = JSON.stringify(S.block);
  if (cache.post.key !== pk) { const r = BMC.buildPost(S.post); cache.post = { key: pk, r, soup: BMC.soupOf(r.solid) }; }
  if (cache.block.key !== bk) { const r = BMC.buildMount(S.block); cache.block = { key: bk, r, soup: BMC.soupOf(r.solid) }; }
  const P = cache.post.r.P, M = cache.block.r.M;
  const fit = BMC.fitInfo(P, M, (S.fitK | 0) - 1), scr = BMC.screws(M, P, +S.tabT);
  const checks = [];
  cache.block.r.info.checks.forEach(c => checks.push(Object.assign({ part: "block" }, c)));
  cache.post.r.info.checks.forEach(c => checks.push(Object.assign({ part: "post" }, c)));
  if (!fit.usable.length) checks.push({ lvl: "bad", t: "No cross hole lines up with the side screw while the collar clears the block: lengthen the post or move the first hole", part: "post" });
  else if (fit.k !== (S.fitK | 0) - 1) checks.push({ lvl: "info", t: `Hole ${S.fitK} can't be used (the collar would sit in the block): shown in hole ${fit.k + 1}` });
  if (P.collarD > M.W + 0.01) checks.push({ lvl: "info", t: `The collar (Ø${fN(P.collarD)}) is wider than the block (${fN(M.W)}): fine, it sits above it` });
  if (M.boreD < P.postD + 0.1) checks.push({ lvl: "bad", t: `The bore (Ø${fN(M.boreD)}) is too tight for the post (Ø${fN(P.postD)})`, fix: "bore" });
  if (M.side !== "both" && M.sideMode === "clear") checks.push({ lvl: "info", t: "Clearance side hole: the screw needs a nut on the outside to hold" });
  if (!scr.side.stock) checks.push({ lvl: "warn", t: "No stock M3 length fits the side screw" });
  if (scr.side.stock && scr.side.stock < scr.side.min) checks.push({ lvl: "warn", t: `Side screw M3 × ${scr.side.stock} only just reaches the post (it needs ${f1(scr.side.min)} to go 1 mm into a hole)` });
  if (M.baseN && !scr.base.stock) checks.push({ lvl: "warn", t: "The base holes are too shallow for any stock M3 through the tab" });
  // v0.36.0 (Next_Level_Roadmap_Spec.md R1.5): the post is exported upright, so its collar's flat underside starts in the air
  { const ledge = (P.collarD - P.postD) / 2; if (ledge > 2.5) checks.push({ lvl: "info", part: "post", sup: `the post's collar (a ${f1(ledge)} mm ledge, ${fN(P.postLen)} up)`, t: `The post prints upright and needs supports under its collar: a ${f1(ledge)} mm ledge, ${fN(P.postLen)} mm up` }); }
  const mtag = "M" + setTag({ block: S.block, post: S.post }).slice(1);
  CUR = { P, M, post: cache.post, block: cache.block, fit, scr, checks, mtag, ms: Math.round(performance.now() - t0) };
  return CUR;
}
function schedule(wait = 90) { clearTimeout(timer); $("busy").hidden = false; timer = setTimeout(() => { timer = 0; rebuild(); $("busy").hidden = true; }, wait); }
function rebuild() {
  try { build(); } catch (e) { console.error(e); $("note").className = "bad"; $("note").textContent = "Build failed: " + e.message; return; }
  drawScene(); renderDock(); refreshPanel(); drawPlan();
  if (booted && typeof Shell !== "undefined") { if (quiet) Shell.persistQuiet(); else Shell.persistSoon(); quiet = false; if (Shell.onBodyMountUpdate) Shell.onBodyMountUpdate(); }
}

/* ---------- 3D ---------- */
const COL = { block: 0xC0392B, post: 0xB8C4CC, screw: 0x7A929E, tab: 0x35A7E0 };
function ghostParts(C) { // screws and the chassis tab, in the block's frame (Fitted view)
  const { M, scr } = C, yc = M.L - M.W / 2, sz = M.sideZ ?? M.T / 2, out = [];
  const add = (s, color, part, ghost) => out.push({ pos: BMC.soupOf(s).pos, color, part, ghost: !!ghost });
  const sides = M.side === "both" ? [1, -1] : M.side === "left" ? [-1] : [1], L = scr.side.stock || 6;
  sides.forEach(sx => { add(Solid.cylinder("x", [sx * (M.W / 2 - L / 2), yc, sz], 1.45, L, 16), COL.screw, "sideScrew");
    add(Solid.cylinder("x", [sx * (M.W / 2 + 1.5), yc, sz], 2.75, 3, 20), COL.screw, "sideScrew"); });
  const bz = M.baseZ ?? M.T / 2, xs = M.baseN === 2 ? [-M.baseS / 2, M.baseS / 2] : M.baseN === 1 ? [0] : [], tT = +S.tabT, bl = scr.base.stock || 6;
  xs.forEach(x => { add(Solid.cylinder("y", [x, -tT + bl / 2, bz], 1.45, bl, 16), COL.screw, "baseScrew"); add(Solid.cylinder("y", [x, -tT - 1.5, bz], 2.75, 3, 20), COL.screw, "baseScrew"); });
  add(Solid.box(-M.W / 2 - 5, M.W / 2 + 5, -tT, 0, -3, M.T + 3), COL.tab, "tab", true);
  return out;
}
function shift(pos, dx, dy, dz) { const o = new Float32Array(pos.length); for (let i = 0; i < pos.length; i += 3) { o[i] = pos[i] + dx; o[i + 1] = pos[i + 1] + dy; o[i + 2] = pos[i + 2] + dz; } return o; }
function postOffset(C) { const { M, P, fit } = C, yc = M.L - M.W / 2;
  return ui.view3d === "fitted" ? [0, yc, fit.zOffset] : [M.W / 2 + P.collarD / 2 + 8, yc, 0]; }
function drawScene() {
  if (!CUR || typeof Shell === "undefined" || !Shell.setExtra) return;
  const C = CUR, o = postOffset(C), list = [];
  const bad = new Set(C.checks.filter(c => c.lvl === "bad" && c.part).map(c => c.part));
  list.push({ pos: C.block.soup.pos, color: bad.has("block") ? 0xE0604B : COL.block, part: "block" });
  list.push({ pos: shift(C.post.soup.pos, o[0], o[1], o[2]), color: bad.has("post") ? 0xE0604B : COL.post, part: "post" });
  if (ui.view3d === "fitted" && ui.screws) ghostParts(C).forEach(g => list.push(g));
  Shell.setExtra("bodyMount", list, { place: null });
  if (fitSoon) { fitSoon = false; Shell.refitExtra && Shell.refitExtra("bodyMount"); }
}

/* ---------- dock ---------- */
const tileHTML = (k, v, u, cls, tip) => `<div class="m ${cls || ""}"${tip ? ` title="${tip.replace(/"/g, "&quot;")}"` : ""}><div class="k">${k}</div><div class="v">${v}${u ? `<span class="u">${u}</span>` : ""}</div></div>`;
function renderDock() {
  const C = CUR, { M, P, fit, scr } = C, ov = BMC.postOverall(P), holes = C.post.r.holes.length;
  $("grid").innerHTML = [
    tileHTML("Block", `${fN(M.W)}×${fN(M.L)}×${fN(M.T)}`, "mm", "", "Width × length × thickness"),
    tileHTML("Post", fN(ov), "mm", "", `Overall, bottom end to the dome; shaft ${fN(P.postLen)}`),
    tileHTML("Bore / shaft", `${fN(M.boreD)} / ${fN(P.postD)}`, "", M.boreD - P.postD < 0.15 ? "warn" : "", `${f2(M.boreD - P.postD)} mm clearance`),
    tileHTML("Holes", `${holes}×Ø${fN(P.holeD)}`, "", "", `${fN(P.holePitch)} pitch; ${f2(C.post.r.info.travel)} mm of travel`),
    tileHTML("Collar above block", fit.usable.length ? f1(fit.collar) : "—", fit.usable.length ? "mm" : "", fit.usable.length ? "" : "bad", fit.range ? `Hole ${fit.k + 1} of ${fit.n}; ${f1(fit.range[0])}–${f1(fit.range[1])} in ${fN(fit.step)} steps` : ""),
    tileHTML("Screws / set", (() => { const ns = M.side === "both" ? 2 : 1, b = scr.base.stock || "?", sd = scr.side.stock || "?";
      return !M.baseN ? `${ns}×M3×${sd}` : b === sd ? `${M.baseN + ns}×M3×${b}` : `${M.baseN}×${b} + ${ns}×${sd}`; })(), "", "", `${M.baseN ? `${M.baseN} × M3 × ${scr.base.stock || "?"} through the tab into the base, ` : ""}${M.side === "both" ? 2 : 1} × M3 × ${scr.side.stock || "?"} in the side`),
  ].join("");
  const order = { bad: 0, warn: 1, info: 2 }, ic = { info: "i", warn: "!", bad: "✕" };
  const list = C.checks.slice().sort((a, b) => order[a.lvl] - order[b.lvl]);
  $("checks").innerHTML = ""; list.forEach(c => { const d = document.createElement("div"); d.className = "chk " + c.lvl; d.innerHTML = `<span class="ic">${ic[c.lvl]}</span><span class="tx"></span>`; d.querySelector(".tx").textContent = c.t;
    if (c.fix) { const b = document.createElement("button"); b.type = "button"; b.className = "mini fix"; b.textContent = c.fix === "deepest" ? "Deepest that fits" : "Match the bore"; b.addEventListener("click", () => fix(c.fix)); d.appendChild(b); }
    $("checks").appendChild(d); });
  const nb = list.filter(c => c.lvl === "bad").length, nw = list.filter(c => c.lvl === "warn").length, note = $("note");
  note.className = nb ? "bad" : nw ? "warn" : "";
  note.textContent = dockNote([`${S.count} set${S.count > 1 ? "s" : ""}`, "block and post"]); // v0.31.0 (Unslop D1): summary only
  $("fileNames").innerHTML = files(true).map(f => `<div>${f.name}</div>`).join("");
  $("mtag").textContent = C.mtag;
}
function fix(kind) {
  if (kind === "deepest") undoable("Set the base holes to the deepest that fits (0.8 mm before the bore).", () => { S.block.baseDepth = Math.max(2, Math.floor(BMC.deepestBase(S.block) * 10) / 10); });
  if (kind === "bore") undoable("Matched the bore to the post (+0.4 mm).", () => { S.block.boreD = +(S.post.postD + 0.4).toFixed(2); });
  schedule(0);
}

/* ---------- 2-D drawing (dock canvas) ---------- */
function drawPlan() {
  const cv = $("planCv"); if (!cv || !CUR) return;
  const dpr = window.devicePixelRatio || 1, W = 184, H = 184; if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
  const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.fillStyle = "#1B2C36"; g.fillRect(0, 0, W, H);
  const C = CUR, { M, P, fit } = C, yc = M.L - M.W / 2;
  const lineW = 1.3, txt = (s, x, y, al) => { g.fillStyle = "#7A929E"; g.font = "10px " + getComputedStyle(document.body).getPropertyValue("--mono"); g.textAlign = al || "center"; g.fillText(s, x, y); };
  const fitBox = (w, h, pad = 26) => { const s = Math.min((W - 2 * pad) / w, (H - 2 * pad) / h); return { s, ox: (W - w * s) / 2, oy: (H + h * s) / 2 }; };
  if (ui.plan === "block") {
    $("planCap").textContent = "Block · front (print face)";
    const f = fitBox(M.W, M.L), X = x => f.ox + (x + M.W / 2) * f.s, Y = y => f.oy - y * f.s;
    g.beginPath(); g.moveTo(X(-M.W / 2), Y(0)); g.lineTo(X(M.W / 2), Y(0)); g.lineTo(X(M.W / 2), Y(yc)); g.arc(X(0), Y(yc), M.W / 2 * f.s, 0, Math.PI, true); g.closePath();
    g.fillStyle = "rgba(233,161,59,.14)"; g.fill(); g.strokeStyle = "#E9A13B"; g.lineWidth = lineW; g.stroke();
    g.beginPath(); g.arc(X(0), Y(yc), M.boreD / 2 * f.s, 0, 2 * Math.PI); g.fillStyle = "#1B2C36"; g.fill(); g.stroke();
    const xs = M.baseN === 2 ? [-M.baseS / 2, M.baseS / 2] : M.baseN === 1 ? [0] : [], r = BMC.THREAD[M.baseMode].d / 2;
    g.setLineDash([3, 3]); g.strokeStyle = "#35A7E0"; xs.forEach(x => g.strokeRect(X(x - r), Y(M.baseDepth), 2 * r * f.s, M.baseDepth * f.s));
    const sr = BMC.THREAD[M.sideMode].d / 2; (M.side === "both" ? [1, -1] : M.side === "left" ? [-1] : [1]).forEach(sx => { const x0 = sx > 0 ? X(M.boreD / 2 - 0.2) : X(-M.W / 2), w = (M.W / 2 - M.boreD / 2 + 0.2) * f.s; g.strokeRect(x0, Y(yc + sr), w, 2 * sr * f.s); });
    g.setLineDash([]);
    txt(`W ${fN(M.W)}`, W / 2, H - 8); txt(`L ${fN(M.L)}`, 12, H / 2, "left"); txt(`Ø${fN(M.boreD)}`, X(0), Y(yc) + 3); if (xs.length) txt(`${xs.length > 1 ? fN(M.baseS) + " · " : ""}${fN(M.baseDepth)} deep`, W / 2, 14);
  } else if (ui.plan === "post") {
    $("planCap").textContent = "Post · side";
    const ov = BMC.postOverall(P), f = fitBox(P.collarD, ov, 18), X = x => f.ox + (x + P.collarD / 2) * f.s, Y = z => f.oy - z * f.s;
    const z0 = P.postLen, z1 = z0 + P.collarT, z2 = z1 + P.pinLen, rp = P.postD / 2, rc = P.collarD / 2, rq = P.pinD / 2;
    g.beginPath(); g.moveTo(X(-rp), Y(0)); g.lineTo(X(rp), Y(0)); g.lineTo(X(rp), Y(z0)); g.lineTo(X(rc), Y(z0)); g.lineTo(X(rc), Y(z1)); g.lineTo(X(rq), Y(z1)); g.lineTo(X(rq), Y(z2));
    for (let k = 0; k <= 16; k++) { const a = Math.PI / 2 * k / 16; g.lineTo(X(rq * Math.cos(a)), Y(z2 + P.domeH * Math.sin(a))); }
    for (let k = 16; k >= 0; k--) { const a = Math.PI / 2 * k / 16; g.lineTo(X(-rq * Math.cos(a)), Y(z2 + P.domeH * Math.sin(a))); }
    g.lineTo(X(-rq), Y(z1)); g.lineTo(X(-rc), Y(z1)); g.lineTo(X(-rc), Y(z0)); g.lineTo(X(-rp), Y(z0)); g.closePath();
    g.fillStyle = "rgba(122,146,158,.18)"; g.fill(); g.strokeStyle = "#7A929E"; g.lineWidth = lineW; g.stroke();
    g.strokeStyle = "#35A7E0"; C.post.r.holes.forEach(z => { g.beginPath(); g.arc(X(0), Y(z), Math.max(1, P.holeD / 2 * f.s), 0, 2 * Math.PI); g.stroke(); });
    if (P.clipD > 0) { g.beginPath(); g.arc(X(0), Y(z1 + P.clipZ), Math.max(1, P.clipD / 2 * f.s), 0, 2 * Math.PI); g.stroke(); }
    txt(`${fN(ov)} overall`, W - 6, 14, "right"); txt(`${C.post.r.holes.length} holes`, W - 6, 28, "right"); txt(`p ${fN(P.holePitch)}`, W - 6, 42, "right");
  } else {
    $("planCap").textContent = `Fit · hole ${fit.k + 1} of ${fit.n}`;
    const ov = BMC.postOverall(P), zb = fit.zOffset, zt = zb + ov, lo = Math.min(0, zb), hi = Math.max(M.T, zt);
    const f = fitBox(Math.max(M.L, P.collarD) + 4, hi - lo, 16), X = y => f.ox + (y + 2) * f.s, Y = z => f.oy - (z - lo) * f.s;
    g.fillStyle = "rgba(233,161,59,.14)"; g.strokeStyle = "#E9A13B"; g.lineWidth = lineW; g.fillRect(X(0), Y(M.T), M.L * f.s, M.T * f.s); g.strokeRect(X(0), Y(M.T), M.L * f.s, M.T * f.s);
    const rp = P.postD / 2, rc = P.collarD / 2, rq = P.pinD / 2, z0 = zb + P.postLen, z1 = z0 + P.collarT;
    g.fillStyle = "rgba(122,146,158,.3)"; g.strokeStyle = "#7A929E";
    [[rp, zb, z0], [rc, z0, z1], [rq, z1, zt]].forEach(([r, a, b]) => { g.fillRect(X(yc - r), Y(b), 2 * r * f.s, (b - a) * f.s); g.strokeRect(X(yc - r), Y(b), 2 * r * f.s, (b - a) * f.s); });
    const sz = M.sideZ ?? M.T / 2; g.strokeStyle = "#35A7E0"; g.beginPath(); g.moveTo(X(yc), Y(sz)); g.lineTo(X(yc + M.W / 2 + 1), Y(sz)); g.stroke();
    g.strokeStyle = "#E9A13B"; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(X(M.L + 1), Y(M.T)); g.lineTo(X(M.L + 1), Y(z0)); g.stroke(); g.setLineDash([]);
    txt(fit.usable.length ? `collar ${f1(fit.collar)} above` : "no usable hole", W - 6, 14, "right");
  }
}

/* ---------- panel ---------- */
function groupOf(k) { return BLOCK_KEYS.includes(k) ? "block" : POST_KEYS.includes(k) ? "post" : k in APP_KEYS ? "app" : null; }
function getVal(k) { const g = groupOf(k); return g === "app" ? S[k] : g ? S[g][k] : undefined; }
function setVal(k, v) { const g = groupOf(k); if (g === "app") S[k] = v; else if (g) S[g][k] = v; }
function presetOf(P) { const ov = BMC.postOverall(P); const hit = Object.entries(BMC.POST_PRESETS).find(([, p]) => Math.abs(p.overall - ov) < 0.005); return hit ? hit[0] : ""; }
function refreshPanel() {
  const fmt = v => v == null || v === "" ? "" : String(+(+v).toFixed(4));
  for (const k of [...BLOCK_KEYS, ...POST_KEYS, ...Object.keys(APP_KEYS)]) {
    const el = $(k); if (!el || k === "postLen") continue;
    const v = getVal(k);
    if (el.tagName === "SELECT") el.value = String(v);
    else if (document.activeElement !== el) el.value = fmt(v);
  }
  const ov = $("overall"); if (document.activeElement !== ov) ov.value = fmt(BMC.postOverall(S.post));
  $("postPreset").value = presetOf(S.post);
  const C = CUR; if (!C) return;
  const { M, P, fit, scr } = C, I = C.post.r.info;
  $("lenInfo").textContent = `Shaft ${fN(P.postLen)} below the collar · ${I.holes} cross holes · ${f2(I.travel)} mm of travel`;
  $("fitK").max = String(fit.n || 1);
  $("fitInfo").textContent = fit.usable.length ? `Collar ${f1(fit.collar)} mm above the block's top face (body height range ${f1(fit.range[0])}–${f1(fit.range[1])}, steps of ${fN(fit.step)}); the post's end is ${fit.below >= 0 ? f1(fit.below) + " mm below the block" : f1(-fit.below) + " mm inside the block"}.` : "No cross hole reaches the side screw with the collar above the block.";
  const deep = BMC.deepestBase(M);
  $("baseInfo").textContent = M.baseN ? `${M.baseN} × M3 × ${scr.base.stock || "?"} up through a ${fN(S.tabT)} mm tab (${f1(scr.base.L)} mm reach) · deepest hole with 0.8 mm before the bore: ${f1(deep)}` : "No base holes: glue the block, or add holes.";
  $("sideInfo").textContent = `M3 × ${scr.side.stock || "?"} (${f1(scr.side.min)}–${f1(scr.side.max)} mm) into ${scr.side.into}; its tip goes into a Ø${fN(P.holeD)} cross hole.`;
  $("setInfo").textContent = `${S.count} × (block + post) in the BOM and the ZIP's notes. The files are one block and one post: print ${S.count} of each.`;
}
function onInput(k, el) {
  if (k === "overall") { const v = parseFloat(el.value); if (!isFinite(v)) return; const [lo, hi] = BMC.POST_OVERALL_RANGE; S.post = BMC.withOverall(S.post, Math.min(hi, Math.max(lo, v))); schedule(); return; }
  if (el.tagName === "SELECT") { const v = el.value; setVal(k, k === "baseN" ? +v : v); schedule(0); return; }
  if (el.value === "" && NULLABLE.has(k)) { setVal(k, null); schedule(); return; }
  let v = parseFloat(el.value); if (!isFinite(v)) return;
  if (el.min !== "") v = Math.max(+el.min, v); if (el.max !== "") v = Math.min(+el.max, v);
  if (k === "count" || k === "fitK") v = Math.round(v);
  setVal(k, v); schedule();
}
function undoable(msg, fn) { if (typeof Shell !== "undefined" && Shell.withUndo) Shell.withUndo("bodyMount", msg, fn); else fn(); quiet = true; }

/* ---------- names + files ---------- */
const header = nm => `${nm.replace(/\.stl$/, "").slice(0, 52)} RSSD v${APP_VERSION}`;
const blockName = () => `${CUR.mtag}_${BMC.mountName(CUR.M)}.stl`, postName = () => `${CUR.mtag}_${BMC.postName(CUR.P)}.stl`;
function files(namesOnly) {
  if (!CUR) return [];
  const b = blockName(), p = postName();
  return [{ name: b, data: namesOnly ? null : stlBytes(CUR.block.soup.pos, header(b)), part: "bodyMount", kind: "block" },
    { name: p, data: namesOnly ? null : stlBytes(CUR.post.soup.pos, header(p)), part: "bodyMount", kind: "post" }];
}
function bomLines() {
  if (!CUR) return [];
  const { M, P, fit, scr } = CUR, n = S.count, ns = M.side === "both" ? 2 : 1;
  const L = [`  Body mount ${CUR.mtag}: ${n} × block + ${n} × post`,
    `      ${blockName()}  (print ${n}, on its round-end face as exported)`,
    `      Block ${fN(M.W)} × ${fN(M.L)} × ${fN(M.T)} mm, post bore Ø${fN(M.boreD)}`,
    `      ${postName()}  (print ${n}, upright as exported, with a brim)`,
    `      Post ${fN(BMC.postOverall(P))} overall, Ø${fN(P.postD)} shaft, ${CUR.post.r.holes.length} × Ø${fN(P.holeD)} holes at ${fN(P.holePitch)}; collar Ø${fN(P.collarD)}; clip hole Ø${fN(P.clipD)}`,
    `      Body height: hole ${fit.k + 1} → collar ${f1(fit.collar)} mm above the block (range ${fit.range ? f1(fit.range[0]) + "–" + f1(fit.range[1]) : "—"}, steps of ${fN(P.holePitch)})`];
  if (M.baseN) L.push(`  ${n * M.baseN} × M3 × ${scr.base.stock || "?"}: up through the ${fN(S.tabT)} mm body-mount tab into the block (${BMC.THREAD[M.baseMode].label}, ${fN(M.baseDepth)} deep)`);
  L.push(`  ${n * ns} × M3 × ${scr.side.stock || "?"}: through the block's side into a post hole (${BMC.THREAD[M.sideMode].label})`);
  L.push(`  ${n} × body clips (Ø${fN(P.clipD)} hole)`);
  return L;
}
function download(bytes, name, type) { return Shell.download(bytes, name, type); } // v0.13.0: the page's one download
function exportFile(kind) {
  if (!CUR) return null;
  const fs = files(false);
  if (kind === "block") return download(fs[0].data, fs[0].name, "model/stl");
  if (kind === "post") return download(fs[1].data, fs[1].name, "model/stl");
  if (kind === "zip") {
    const bom = [`${APP_NAME} v${APP_VERSION} — body mount ${CUR.mtag}`, `Exported ${new Date().toISOString().replace("T", " ").slice(0, 16)} UTC`, "", "BODY MOUNTS (not part of the set tag)", ...bomLines(), "", // file text: keeps its dash (exports stay byte-identical)
      "Design: bodymount.json in this ZIP holds these settings: load it with Import JSON (Body mount tab)."].join("\n") + "\n";
    const df = Shell.designFile("bodyMount"), enc = t => new TextEncoder().encode(t);
    const nm = `${CUR.mtag}_bodymount_x${S.count}.zip`;
    download(makeZip([...fs.map(f => ({ name: f.name, data: f.data })), { name: "BOM.txt", data: enc(bom) }, { name: "bodymount.json", data: enc(df.text) }]), nm, "application/zip");
    return nm;
  }
  return null;
}

/* ---------- state in and out ---------- */
function getState() { return Object.assign(clone(S), { _view: ui.view3d, _plan: ui.plan, _mode: ui.adv ? "advanced" : "basic" }); }
const designState = () => ({ block: clone(S.block), post: clone(S.post), count: S.count });
const looksLikeBodyMount = o => !!o && typeof o === "object" && (typeof o.block === "object" || typeof o.post === "object") && !("module" in o);
function applyState(o) {
  if (!looksLikeBodyMount(o)) return false;
  const s = freshState();
  BLOCK_KEYS.forEach(k => { if (o.block && k in o.block) s.block[k] = o.block[k]; });
  POST_KEYS.forEach(k => { if (o.post && k in o.post) s.post[k] = o.post[k]; });
  Object.keys(APP_KEYS).forEach(k => { if (k in o && isFinite(+o[k])) s[k] = +o[k]; });
  S = s; if (o._view === "fitted" || o._view === "parts") ui.view3d = o._view; if (o._plan) ui.plan = o._plan; if (o._mode) setMode(o._mode === "advanced");
  fitSoon = true; if (booted) { syncViewButtons(); quiet = true; schedule(0); }
  return true;
}
function doReset() { undoable("Reset the body mount to the fresh page's (the measured block and the Medium 60 post).", () => { S = freshState(); fitSoon = true; }); schedule(0); }

/* ---------- wiring ---------- */
function setMode(adv) { ui.adv = !!adv; document.querySelectorAll(".bm-scope").forEach(el => el.classList.toggle("basic-mode", !adv)); $("modeBasic").classList.toggle("active", !adv); $("modeAdv").classList.toggle("active", !!adv); }
const COLLAPSE_KEY = "rssd.bodymount.collapsed.v1", OPEN_BY_DEFAULT = new Set(["set", "length", "fit", "block", "base", "side"]);
function initCollapse() {
  let saved = null; try { saved = JSON.parse(localStorage.getItem(COLLAPSE_KEY)); } catch (_) {}
  const set = (fs, c) => { fs.classList.toggle("collapsed", c); const b = fs.querySelector(".fsToggle"); if (b) b.setAttribute("aria-expanded", c ? "false" : "true"); };
  const save = () => { try { localStorage.setItem(COLLAPSE_KEY, JSON.stringify([...document.querySelectorAll("#bm-pbody fieldset.collapsed")].map(f => f.dataset.fs))); } catch (_) {} };
  document.querySelectorAll("#bm-pbody fieldset").forEach(fs => {
    const lg = fs.querySelector("legend"), name = lg.firstChild.textContent.trim(), key = fs.dataset.fs, tip = lg.querySelector(".qtip");
    fs.id = "bm-fs_" + key;
    const btn = document.createElement("button"); btn.type = "button"; btn.className = "fsToggle"; btn.setAttribute("aria-controls", fs.id);
    btn.innerHTML = '<span class="chev"></span><span class="fsName"></span><span class="fsSum"></span>'; btn.querySelector(".fsName").textContent = name;
    lg.textContent = ""; lg.appendChild(btn); if (tip) lg.appendChild(tip);
    btn.addEventListener("click", () => { set(fs, !fs.classList.contains("collapsed")); save(); });
    set(fs, Array.isArray(saved) ? saved.includes(key) : !OPEN_BY_DEFAULT.has(key));
  });
  $("expandAll").addEventListener("click", () => { document.querySelectorAll("#bm-pbody fieldset").forEach(f => set(f, false)); save(); });
  $("collapseAll").addEventListener("click", () => { document.querySelectorAll("#bm-pbody fieldset").forEach(f => set(f, true)); save(); });
}
function syncViewButtons() {
  document.querySelectorAll("#bm-view3d button").forEach(b => b.classList.toggle("active", b.dataset.v === ui.view3d));
  document.querySelectorAll("#bm-viewSw button").forEach(b => b.classList.toggle("active", b.dataset.v === ui.plan));
  $("scrWrap").hidden = ui.view3d !== "fitted";
}
function focusControl(id) {
  const el = $(id); if (!el) return;
  const fs = el.closest("fieldset"); if (fs && fs.classList.contains("collapsed")) { const b = fs.querySelector(".fsToggle"); if (b) b.click(); }
  if (el.closest(".adv") && $("app").classList.contains("basic-mode")) { if (typeof TabKit !== "undefined") TabKit.setMode("advanced"); else setMode(true); } // v0.13.0: one switch for the app
  const row = el.closest(".row") || el; row.scrollIntoView({ block: "center" }); setTimeout(() => el.focus({ preventScroll: true }), 60);
}
function wire() {
  $("ver").textContent = "v" + APP_VERSION;
  $("postPreset").innerHTML = `<option value="">Custom</option>` + Object.entries(BMC.POST_PRESETS).map(([k, p]) => `<option value="${k}">${p.label}</option>`).join("");
  $("postPreset").addEventListener("change", () => { const p = BMC.POST_PRESETS[$("postPreset").value]; if (!p) return; undoable(`Post length ${p.label}.`, () => { S.post = BMC.withOverall(S.post, p.overall); }); schedule(0); });
  for (const k of [...BLOCK_KEYS, ...POST_KEYS, ...Object.keys(APP_KEYS), "overall"]) {
    const el = $(k); if (!el) continue;
    el.addEventListener(el.tagName === "SELECT" ? "change" : "input", () => onInput(k, el));
    if (el.tagName !== "SELECT") el.addEventListener("change", () => { onInput(k, el); refreshPanel(); });
  }
  $("matchBore").addEventListener("click", () => fix("bore"));
  $("deepest").addEventListener("click", () => fix("deepest"));
  $("postDefaults").addEventListener("click", () => { undoable("Post sizes back to the Medium 60's (the length kept).", () => { const ov = BMC.postOverall(S.post); POST_KEYS.forEach(k => { S.post[k] = BMC.POST_DEFAULTS[k]; }); S.post = BMC.withOverall(S.post, ov); }); schedule(0); });
  $("blockDefaults").addEventListener("click", () => { undoable("Block back to the measured block.", () => { BLOCK_KEYS.forEach(k => { S.block[k] = BMC.MOUNT_DEFAULTS[k]; }); }); schedule(0); });
  $("resetBtn").addEventListener("click", doReset);
  $("dl").addEventListener("click", () => exportFile("zip"));
  document.querySelectorAll("#bm-links button[data-act]").forEach(b => b.addEventListener("click", () => exportFile(b.dataset.act)));
  $("saveLink").addEventListener("click", () => Shell.copyLink($("saveLink"), "Copy link to this build"));
  $("inZip").addEventListener("change", () => { if (Shell.setInc) Shell.setInc("bodyMount", $("inZip").checked); });
  document.querySelectorAll("#bm-view3d button").forEach(b => b.addEventListener("click", () => { ui.view3d = b.dataset.v; fitSoon = true; syncViewButtons(); drawScene(); if (Shell.onBodyMountUpdate) Shell.onBodyMountUpdate(); Shell.persistQuiet(); }));
  document.querySelectorAll("#bm-viewSw button").forEach(b => b.addEventListener("click", () => { ui.plan = b.dataset.v; syncViewButtons(); drawPlan(); }));
  $("showScrews").addEventListener("change", () => { ui.screws = $("showScrews").checked; drawScene(); });
  $("modeBasic").addEventListener("click", () => { setMode(false); Shell.persistSoon(); }); $("modeAdv").addEventListener("click", () => { setMode(true); Shell.persistSoon(); });
  window.addEventListener("themechange", () => drawPlan());
}
function boot(state) {
  wire(); initCollapse();
  if (!(state && applyState(state))) setMode(false);
  syncViewButtons();
  try { build(); drawScene(); renderDock(); drawPlan(); } catch (e) { console.error(e); }
  refreshPanel(); booted = true;
}
