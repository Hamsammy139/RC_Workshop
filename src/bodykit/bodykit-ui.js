/* ============================================================================
   src/bodykit/bodykit-ui.js, v0.70.0: the body kit tab, inside BodyKitApp ($ adds "bk-"), on foldkit.js. Geometry and checks are
   bodykit-core.js (self.__BK). Six parts, one shown at a time; its tag (I + 6 hex) leads the file names and never changes the set
   tag. The tab's name on screen comes from BODYKIT_LABEL in build.js alone.
   ========================================================================== */
const BK = self.__BK, LABEL = BODYKIT_LABEL;
const PARTS = { clip: "Top clip", mount: "Lower bumper mount", ventL: "Side vent, left", ventR: "Side vent, right", rear: "Rear mount" };
const STEM = { clip: "bodykit_top-clip", mount: "bodykit_lower-mount", ventL: "bodykit_vent-left", ventR: "bodykit_vent-right", rear: "bodykit_rear-mount" };
const INC = { inClip: ["clip"], inMount: ["mount"], inVents: ["ventL", "ventR"], inRear: ["rear"] };
const CLIP_KEYS = Object.keys(BK.CLIP), MOUNT_KEYS = Object.keys(BK.MOUNT), INC_KEYS = Object.keys(INC);
const AUTO = new Set(["postH", "boreD"]), INT = new Set(["clipN", "r1n", "r2n", "r3n"]);
const OPTS = { clipDir: ["side", "front"], side: ["around", "between"], holeBy: ["rows", "typed"], holeMode: ["tap", "clear", "insert"], rows: [1, 2, 3] };
const COLOR = { clip: 0xE9A13B, mount: 0x2E9BD6, ventL: 0x8FA3AE, ventR: 0x8FA3AE, rear: 0x6FB07A };
const n2 = v => String(+(+v).toFixed(2)), n1 = v => String(+(+v).toFixed(1));
const fresh = () => Object.assign({}, BK.CLIP, BK.MOUNT, Object.fromEntries(INC_KEYS.map(k => [k, true])));
let S = fresh(), part = "clip", timer = 0, OK = null;
const K = foldKit({ key: "bodyKit", pre: "bk", letter: "I", $, design: () => designState(), files: n => files(n), exportFile: k => exportFile(k), setMode: adv => setMode(!adv) });
const clipP = () => Object.fromEntries(CLIP_KEYS.map(k => [k, S[k]])), mountP = () => Object.fromEntries(MOUNT_KEYS.map(k => [k, S[k]]));

/* ---------- parts ---------- */
const memo = {};
function mesh(id) {
  if (id !== "clip" && id !== "mount") return BK.fileMesh(id);
  const key = id === "clip" ? JSON.stringify(clipP()) : JSON.stringify([mountP(), S.postD]);
  if (!memo[id] || memo[id].key !== key) memo[id] = { key, r: id === "clip" ? BK.clipPart(clipP()) : BK.mountPart(mountP(), clipP()) };
  return memo[id].r;
}
function checksOf(id) {
  const c = id === "clip" ? BK.clipChecks(clipP()) : id === "mount" ? BK.mountChecks(mountP(), clipP()) : [];
  if (id === "ventL" || id === "ventR") c.push({ lvl: "info", t: "The clips suit a body wall of about 1.5 to 1.8 mm. Measure yours, and print one side first" });
  if (id === "mount") c.push({ lvl: "info", t: `Saved standing on its end, for strength. Supports go under the magnet bar, ${n1(ledge())} mm up` });
  return c;
}
const included = () => INC_KEYS.filter(k => S[k]).flatMap(k => INC[k]);
// the lower mount prints on the end nearer its magnet bar, so its layers run across the frame
const endUp = () => S.magX * 2 < S.len, ledge = () => Math.max(0, (endUp() ? S.magX : S.len - S.magX) - S.tongueT / 2);
function printPose(id, pos) {
  if (id !== "mount") return pos;
  const o = new Float32Array(pos.length), up = endUp(), L = S.len;
  for (let i = 0; i < pos.length; i += 3) { o[i] = up ? -pos[i + 2] : pos[i + 2]; o[i + 1] = pos[i + 1]; o[i + 2] = up ? pos[i] : L - pos[i]; }
  return o;
}

/* ---------- draw ---------- */
function schedule(wait) { clearTimeout(timer); timer = setTimeout(() => update(true), wait === undefined ? 90 : wait); }
function update(typing) { // typing: leave the box being typed in alone
  clearTimeout(timer); timer = 0;
  sync(typing === true);
  let m; try { m = mesh(part); OK = true; } catch (e) { console.error(e); OK = false; $("note").className = "bad"; $("note").textContent = "This part can't be built with these settings."; return; }
  const own = checksOf(part), others = included().filter(id => id !== part).flatMap(id => checksOf(id).filter(c => c.lvl === "bad").map(c => ({ lvl: "bad", t: `${PARTS[id]}: ${c.t}`, go: id })));
  if (m.watertight === false) own.unshift({ lvl: "bad", t: "This shape has a gap in its surface: change a size a little" });
  const list = own.concat(others), rank = { bad: 0, warn: 1, info: 2 }; list.sort((a, b) => rank[a.lvl] - rank[b.lvl]);
  K.show([{ pos: m.pos, color: own.some(c => c.lvl === "bad") ? 0xE0604B : COLOR[part], part }]);
  const sz = BK.sizeOf(m.pos), adj = part === "clip" || part === "mount", bore = S.boreD ?? BK.autoBore(clipP());
  const tile = (k, v, u, wide) => `<div class="m"${wide ? ' style="grid-column:span 2"' : ""}><div class="k">${k}</div><div class="v">${v}${u ? `<span class="u">${u}</span>` : ""}</div></div>`;
  $("grid").innerHTML = [tile("Size", sz.map(n1).join(" × "), "mm", true),
    part === "clip" ? tile("Screws apart", n2(S.barS), "mm") : part === "mount" ? tile("Frame width", n2(S.frameW), "mm") : "",
    adj ? tile("Post / its hole", `${n2(S.postD)} / ${bore ? n2(bore) : "none"}`, "mm") : "",
    part === "clip" ? tile("Clip holes", S.clipN) : part === "mount" ? tile("Bolt holes, each side", BK.mountHoles(S).length) : "",
    tile("Shape", !adj || m.file ? "As drawn" : "Redrawn")].join("");
  const box = $("checks"); box.textContent = "";
  list.forEach(c => { const d = document.createElement("div"); d.className = "chk " + c.lvl; d.innerHTML = `<span class="ic">${{ bad: "✕", warn: "!", info: "i" }[c.lvl]}</span><span class="tx"></span>`; d.querySelector(".tx").textContent = c.t;
    const label = c.go ? "Show it" : { end: "Make it 2 mm", post: "Follow the holes", bore: "Fit the post" }[c.fix];
    if (label) { const b = document.createElement("button"); b.type = "button"; b.className = "mini fix"; b.textContent = label; b.addEventListener("click", () => c.go ? showPart(c.go) : fix(c.fix)); d.appendChild(b); }
    box.appendChild(d); });
  const bad = list.some(c => c.lvl === "bad"), warn = list.some(c => c.lvl === "warn");
  $("note").className = bad ? "bad" : warn ? "warn" : ""; $("note").textContent = dockNote([PARTS[part], `${included().length} of ${Object.keys(PARTS).length} parts in the ZIP`]);
  $("partInfo").textContent = !adj ? "A ready-made file, as drawn. It has no settings." : m.file ? "The ready-made file, as drawn. Change any size and the app redraws it." : "Redrawn from these settings. Reset goes back to the ready-made file.";
  if (part === "mount") { const F = BK.faces(S); $("frameInfo").textContent = S.side === "around" ? `${n2(2 * F.frame)} between the walls. Bolts pass ${n2(S.wallLo + S.spacer)} of plastic low down and ${n2(S.wallUp + S.spacer)} higher up.` : `${n2(2 * F.frame)} across the walls, ${n2(2 * Math.min(F.inLo, F.inUp))} between them.`; }
  $("hudPart").textContent = PARTS[part];
  drawPlan(m.pos, sz); K.after();
}
function fix(kind) {
  if (kind === "end") K.undoable("Gave the bar 2 mm of plastic past each screw hole.", () => { S.barEnd = +((S.barHole + S.barSlot) / 2 + 2).toFixed(2); });
  if (kind === "post") K.undoable("The post's height follows its clip holes again.", () => { S.postH = null; });
  if (kind === "bore") K.undoable("The post hole follows the top clip's post again.", () => { S.boreD = null; });
  update(); K.persist();
}
function showPart(id) { part = id; K.refit(); update(); K.quiet(); K.persist(); } // a look at another part isn't an edit
// the part's outline: the mount seen along the frame, the others from above
function drawPlan(pos, sz) {
  const cv = $("planCv"), g = cv && cv.getContext("2d"); if (!g) return;
  const dpr = window.devicePixelRatio || 1, W = 184, H = 184; if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = "#1B2C36"; g.fillRect(0, 0, W, H);
  const end = part === "mount", u = end ? 1 : 0, v = end ? 2 : 1; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
  for (let i = 0; i < pos.length; i += 3) { a0 = Math.min(a0, pos[i + u]); a1 = Math.max(a1, pos[i + u]); b0 = Math.min(b0, pos[i + v]); b1 = Math.max(b1, pos[i + v]); }
  const s = Math.min((W - 24) / (a1 - a0), (H - 48) / (b1 - b0)), X = x => W / 2 + (x - (a0 + a1) / 2) * s, Y = y => H / 2 - (y - (b0 + b1) / 2) * s;
  g.fillStyle = g.strokeStyle = "#E9A13B"; g.lineWidth = 0.4; g.beginPath();
  for (let i = 0; i < pos.length; i += 9) { const w = (pos[i + 3 + u] - pos[i + u]) * (pos[i + 6 + v] - pos[i + v]) - (pos[i + 6 + u] - pos[i + u]) * (pos[i + 3 + v] - pos[i + v]); if (w < 1e-4) continue; // the faces towards you
    g.moveTo(X(pos[i + u]), Y(pos[i + v])); g.lineTo(X(pos[i + 3 + u]), Y(pos[i + 3 + v])); g.lineTo(X(pos[i + 6 + u]), Y(pos[i + 6 + v])); g.closePath(); }
  g.fill(); g.stroke();
  if (end) { g.setLineDash([3, 3]); g.strokeStyle = "#35A7E0"; g.lineWidth = 1.2; const f = S.frameW / 2, z = S.drop + BK.FLOOR; g.strokeRect(X(-f), Y(z + S.wallH), 2 * f * s, S.wallH * s); g.setLineDash([]); }
  g.fillStyle = "#9FB3BE"; g.font = "10px " + getComputedStyle(document.body).getPropertyValue("--mono"); g.textAlign = "center"; g.fillText(`${n1(a1 - a0)} × ${n1(b1 - b0)}`, W / 2, H - 8);
  $("planCap").textContent = end ? "Along the frame" : "From above"; void sz;
}

/* ---------- panel ---------- */
const presetNow = () => { const is = o => Object.keys(o).every(k => S[k] === o[k]); return is({ postD: BK.CLIP.postD, clipDir: "side" }) ? "drawn" : is(BK.CLIP_SLIM) ? "slim" : "own"; };
const fsEach = fn => document.querySelectorAll("#bk-pbody fieldset[data-part]").forEach(fn);
const ownRow = k => $("row_" + k);
function sync(typing) {
  for (const k of [...CLIP_KEYS, ...MOUNT_KEYS, ...INC_KEYS]) { const el = $(k); if (el.type === "checkbox") el.checked = !!S[k]; else { const v = S[k] === null ? "" : String(S[k]); if (el.value !== v && !(typing && document.activeElement === el)) el.value = v; } }
  $("part").value = part; $("preset").value = presetNow();
  $("postH").placeholder = `auto (${n2(BK.autoPostH(S))})`; $("boreD").placeholder = `auto (${n2(BK.autoBore(S))})`;
  fsEach(f => { f.hidden = f.dataset.part !== part; });
  const typed = S.holeBy === "typed"; ownRow("typed").hidden = !typed; ["rows", "pitch"].forEach(k => { ownRow(k).hidden = typed; });
  for (let r = 1; r <= 3; r++) ["n", "z", "x"].forEach(q => { ownRow(`r${r}${q}`).hidden = typed || r > S.rows; });
}
// settings that wait on another one, for the settings search
const gate = { clip: () => ["bk-preset"].concat(CLIP_KEYS.map(k => "bk-" + k), ["bk-fs_bar", "bk-fs_post"]), mount: () => MOUNT_KEYS.map(k => "bk-" + k).concat(["bk-fs_frame", "bk-fs_bolts", "bk-fs_body"]) };
function clampTo(k, v) { const el = $(k); return Math.min(+el.max, Math.max(+el.min, INT.has(k) ? Math.round(v) : v)); }
function edit(k, done) {
  const el = $(k); let v;
  if (el.type === "checkbox") v = el.checked;
  else if (k === "rows") v = +el.value;
  else if (el.tagName === "SELECT" || k === "typed") v = el.value;
  else if (el.value.trim() === "" && AUTO.has(k)) v = null;
  else { v = parseFloat(el.value); if (!isFinite(v)) { if (done) sync(); return; } v = clampTo(k, v); if (!done && v !== parseFloat(el.value)) return; } // still typing: wait for a number in range
  if (v === S[k]) { if (done) sync(); return; }
  S[k] = v; if (done || el.tagName === "SELECT") update(); else schedule(); K.persist();
}

/* ---------- files ---------- */
const nameOf = id => K.name(STEM[id] + (id === "clip" ? `_${n2(S.barS)}_post${n2(S.postD)}` : id === "mount" ? `_frame${n2(S.frameW)}` : "") + ".stl");
const fileOf = (id, namesOnly) => { const nm = nameOf(id); return { name: nm, data: namesOnly ? null : K.stl(printPose(id, mesh(id).pos), nm), part: "bodyKit", kind: id }; };
function files(namesOnly) { return included().map(id => fileOf(id, namesOnly)); }
function bomLines() {
  const L = [`  ${LABEL} parts ${K.tag()}`], add = (...t) => t.forEach(x => L.push("      " + x)), as = id => mesh(id).file ? "as drawn" : "redrawn";
  included().forEach(id => {
    add(`${nameOf(id)}  (${id === "mount" ? "print it on its end, as exported, with supports under the magnet bar" : "print it as exported"})`);
    if (id === "clip") add(`  Screws ${n2(S.barS)} apart, post Ø${n2(S.postD)}, ${S.clipN} clip holes ${S.clipDir === "side" ? "side to side" : "front to back"} (${as(id)})`);
    if (id === "mount") add(`  ${S.side === "around" ? "Around a" : "Between rails"} ${n2(S.frameW)}${S.side === "around" ? " frame" : " apart"}, ${BK.mountHoles(S).length} holes each side: ${BK.HOLE[S.holeMode].label}, post hole Ø${n2(S.boreD ?? BK.autoBore(S))}, magnet screws ${n2(S.magS)} apart (${as(id)})`);
    checksOf(id).filter(c => c.lvl !== "info").forEach(c => add(`  ${c.lvl === "bad" ? "PROBLEM" : "Check"}: ${c.t}`));
  });
  return L;
}
function exportFile(kind) { if (kind === "zip") return K.zip(files(false), bomLines(), LABEL); const f = fileOf(PARTS[kind] ? kind : part, false); return K.download(f.data, f.name, "model/stl"); }
const supports = () => part === "mount" && ledge() > 0.3 ? [`the lower bumper mount's magnet bar (${n1(ledge())} mm up)`] : [];

/* ---------- state in and out ---------- */
const looksLike = o => !!o && typeof o === "object" && !Array.isArray(o) && "barS" in o && "magS" in o;
const designState = () => Object.assign({}, S), getState = () => Object.assign({}, S, { _view: part, _mode: K.isAdv() ? "advanced" : "basic" });
function clean(o) { // a design from a link or a file, key by key
  const s = fresh();
  for (const k of Object.keys(s)) { if (!(k in o)) continue; const v = o[k], d = s[k];
    if (OPTS[k]) { if (OPTS[k].includes(v)) s[k] = v; }
    else if (AUTO.has(k)) s[k] = typeof v === "number" && isFinite(v) ? clampTo(k, v) : null;
    else if (typeof d === "boolean") s[k] = !!v;
    else if (typeof d === "string") { if (typeof v === "string") s[k] = v.slice(0, 400); }
    else if (typeof v === "number" && isFinite(v)) s[k] = clampTo(k, v); }
  return s;
}
function load(o) { S = clean(o); if (PARTS[o._view]) part = o._view; if (o._mode) setMode(o._mode !== "advanced"); }
function applyState(o) { if (!looksLike(o)) return false; load(o); if (K.booted()) { K.quiet(); K.refit(); update(); K.persist(); } return true; }
function setMode(basic) { K.setMode(!basic); }
function boot(st) {
  K.wire(); setMode(true); if (looksLike(st)) load(st);
  for (const k of [...CLIP_KEYS, ...MOUNT_KEYS, ...INC_KEYS]) { const el = $(k); if (el.type !== "checkbox" && el.tagName !== "SELECT") el.addEventListener("input", () => edit(k, false)); el.addEventListener("change", () => edit(k, true)); }
  $("part").addEventListener("change", () => showPart($("part").value));
  $("preset").addEventListener("change", () => { const p = $("preset").value; if (p === "own") { sync(); return; } K.undoable("Set the post style.", () => { Object.assign(S, p === "slim" ? BK.CLIP_SLIM : { postD: BK.CLIP.postD, clipDir: "side" }); }); update(); K.persist(); });
  $("reset").addEventListener("click", () => { K.undoable(`Reset the ${LABEL} parts to the ready-made files.`, () => { S = fresh(); }); K.refit(); update(); K.persist(); });
  $("dl").addEventListener("click", () => exportFile("stl"));
  $("modeBasicBtn").addEventListener("click", () => { setMode(true); K.persist(); }); $("modeAdvBtn").addEventListener("click", () => { setMode(false); K.persist(); });
  update(); K.boot(); K.after();
}
const readP = getState, testBuild = o => { const s = clean(o || {}), c = Object.fromEntries(CLIP_KEYS.map(k => [k, s[k]])); return { clip: BK.clipPart(c).pos, mount: BK.mountPart(Object.fromEntries(MOUNT_KEYS.map(k => [k, s[k]])), c).pos }; };
const dimKeys = () => part === "clip" ? ["bk-barS", "bk-postD", "bk-postH"] : part === "mount" ? ["bk-len", "bk-magW", "bk-drop"] : [];
