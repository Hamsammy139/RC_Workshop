/* ============================================================================
   src/battery/battery-ui.js — the Battery tray tab (v0.9.0). Inside BatteryTrayApp ($ adds the "bt-" prefix), after
   battery-core.js (the standalone RC Battery Tray generator's geometry, verbatim). This file replaces the standalone's UI:
   the shared viewport (Shell.setExtra), the shared "?" tips, slider + box pairs and Dimensions, Undo, links, JSON files and
   the set ZIP. Like the Accessories and Body mount tabs, the tray has its own tag (T + 6 hex) leading its file names and
   never changes the set tag; "Add the battery tray to the set's ZIP" puts its STL(s) and a BOM section in the set ZIP.
   Changes from the standalone, on purpose:
     - material, filament price, mass, cost and print time are left out (UI pass: print settings hidden); the nozzle is
       kept, hidden, because it sets how much the pieces overlap (ov(P));
     - every check that applies is listed (the standalone showed the first one only);
     - with Lid & latch the lid is its own STL, lying cap-down on the bed (the standalone left it floating at the wall top
       inside the tray's STL); the 3D view still shows it in place;
     - Wall height 0 with Lid & latch builds as Open rails and says so, without changing the saved strap style.
   ========================================================================== */
const DEFAULTS = { battLength: 139, battWidth: 47, battHeight: 25, clearance: 1.5, saddleOn: false, dividerGap: 4,
  railSpacing: 56, holeCount: 4, holeDia: 3.2, holeInset: 6, holeAxis: "x", riser: 3, holeOffX: 0, holeOffY: 0,
  strapStyle: "velcro", strapSlotWidth: 22, strapSlotCount: 2, strapSlotPosition: "sides",
  bottomStrapOn: false, bottomStrapX: false, bottomStrapY: false, bottomSlotWidth: 20, bottomSlotLength: 7, bottomSlotInset: 8,
  wallHeight: 18, wallThickness: 2.4, floorThickness: 2.4, chamferOn: true, chamferSize: 2.5, nozzle: 0.4 };
const KEYS = Object.keys(DEFAULTS);
const STRAP_LABEL = { velcro: "velcro slots", ziptie: "zip-tie slots", lid: "lid & latch", open: "open rails" };
const fN = v => String(+(+v).toFixed(2)), f1 = v => (+v).toFixed(1);
const clone = o => JSON.parse(JSON.stringify(o));
const freshState = () => clone(DEFAULTS);
let S = freshState(), ui = { adv: false };
let CUR = null, timer = 0, booted = false, quiet = false, fitSoon = true, ootoBusy = false;

/* ---------- build ---------- */
function coerce(k, v) { const d = DEFAULTS[k];
  if (typeof d === "boolean") return v === true || v === "true" || v === 1;
  if (typeof d === "number") { const x = parseFloat(v); return isFinite(x) ? x : d; }
  return v == null ? d : String(v); }
function buildP() { // the core's P: the state, with Lid & latch at Wall height 0 built as Open rails (the standalone's rule)
  const P = Object.assign({}, S), lidInvalid = P.wallHeight <= 0.001 && P.strapStyle === "lid";
  if (lidInvalid) P.strapStyle = "open";
  return { P, lidInvalid };
}
// the lid in its print pose: turned over about X (cap on the bed, skirt up), set beside the tray
function lidPrint(lid, built) {
  const top = built.wallZtop + S.floorThickness, out = new Float32Array(lid.length), dy = built.floorW + 8;
  for (let i = 0; i < lid.length; i += 3) { out[i] = lid[i]; out[i + 1] = built.floorW - lid[i + 1] + dy; out[i + 2] = top - lid[i + 2]; }
  return out;
}
function checksOf(P, built, lidInvalid) {
  const C = [], add = (lvl, t, key) => C.push({ lvl, t, key });
  const lines = P.wallThickness / P.nozzle, bossWall = built.bossR - built.holeR, hec = built.holeEdgeClearMin, bsc = built.bottomSlotClearMin;
  const wallsOn = P.wallHeight > 0.001, slotOn = wallsOn && (P.strapStyle === "velcro" || P.strapStyle === "ziptie");
  const fitMargin = P.saddleOn ? (built.floorW - 2 * P.wallThickness - P.dividerGap) / 2 - P.battWidth / 2 : P.clearance;
  const slotClear = slotOn ? P.strapSlotWidth - 20 : null, headroom = P.wallHeight - (P.battHeight + P.clearance);
  if (bossWall < 1.2) add("bad", `Boss wall is only ${f1(bossWall)} mm round the mount hole: a smaller hole or this cracks out.`, "holeDia");
  if (hec != null && hec < 1.2) add("bad", `A mount-hole boss is only ${f1(hec)} mm from the tray's outer edge${P.chamferOn ? " or corner chamfer" : ""}: raise the hole inset (or the X / Y offset).`, "holeInset");
  if (built.bottomSlotBossConflict) add("bad", "A bottom strap slot overlaps a mount-hole boss: more bottom slot inset, or move the mount holes.", "bottomSlotInset");
  if (P.strapStyle === "lid" && headroom < 0) add("bad", `The pack (${fN(P.battHeight)} + ${fN(P.clearance)} clearance) is ${f1(-headroom)} mm taller than the walls: the lid won't close. Raise Wall height.`, "wallHeight");
  if (fitMargin < 0) add("bad", `The divider leaves ${f1(P.battWidth / 2 + fitMargin)} mm per cell for a ${f1(P.battWidth / 2)} mm half pack: a thinner divider or a wider tray.`, "dividerGap");
  if (lines < 2) add("bad", `The wall is ${fN(P.wallThickness)} mm: under 2 lines of a ${fN(P.nozzle)} mm nozzle, it tears under strap tension. Thicken it.`, "wallThickness");
  else if (lines < 3) add("warn", `The wall is ${fN(P.wallThickness)} mm: ${f1(lines)} lines of a ${fN(P.nozzle)} mm nozzle. Thicker holds better under strap and vibration.`, "wallThickness");
  if (bsc != null && bsc < 1.2) add("bad", `A bottom strap slot leaves only ${f1(bsc)} mm of floor at its nearest edge: more inset or a smaller slot.`, "bottomSlotInset");
  else if (bsc != null && bsc < 2) add("warn", `A bottom strap slot leaves ${f1(bsc)} mm of floor at its nearest edge: tight but usually fine.`, "bottomSlotInset");
  if (hec != null && hec >= 1.2 && hec < 2) add("warn", `A mount-hole boss is ${f1(hec)} mm from the tray's outer edge${P.chamferOn ? " / corner chamfer" : ""}: tight but usually fine.`, "holeInset");
  if (slotClear != null && slotClear < 0) add("warn", `Strap slots ${fN(P.strapSlotWidth)} mm wide: under a typical 20 mm strap. Widen them or check your strap.`, "strapSlotWidth");
  if (P.strapStyle !== "lid" && headroom < 0) add("info", `The pack stands ${f1(-headroom)} mm proud of the walls: fine with a strap, check it reaches over.`, "wallHeight");
  if (built.clampedByFit) add("warn", `Rail spacing ${fN(P.railSpacing)} is wider than the tray allows with this hole inset: the holes were pulled in to stay on the floor.`, "railSpacing");
  if (built.clampedByOffset) add("warn", "The X / Y offset would push a mount-hole boss off the tray: clamped to keep it on the floor.", "holeOffX");
  if (lidInvalid) add("warn", "Lid & latch needs walls: at Wall height 0 it builds as Open rails. Raise Wall height to bring the lid back.", "wallHeight");
  if (P.strapStyle === "lid" && !lidInvalid && !(built.lidPos && built.lidPos.length)) add("warn", "The tray is too small for the lid's skirt at these wall settings: the tray only.", "wallHeight");
  return { C, lines, bossWall, fitMargin, slotClear, headroom, hec, bsc, slotOn };
}
function build() {
  const t0 = performance.now(), { P, lidInvalid } = buildP();
  const pre = [];
  if (!(P.battLength > 5) || !(P.battWidth > 5) || !(P.battHeight > 2)) pre.push({ lvl: "bad", t: "The pack's length, width and height must all be positive.", key: "battLength" });
  if (P.saddleOn && P.dividerGap >= P.battWidth - 4) pre.push({ lvl: "bad", t: "The divider is too wide for the pack: no room for either cell.", key: "dividerGap" });
  if (pre.length) { CUR = { P, bad: true, checks: pre, ttag: ttag(), ms: 0 }; return CUR; }
  const built = buildTrayMesh(P), K = checksOf(P, built, lidInvalid);
  const lid = built.lidPos && built.lidPos.length ? built.lidPos : null;
  CUR = { P, built, lid, lidPrint: lid ? lidPrint(lid, built) : null, K, checks: K.C, lidInvalid, ttag: ttag(),
    vol: meshVolume(built.pos) + (lid ? meshVolume(lid) : 0), tris: (built.pos.length + (lid ? lid.length : 0)) / 9, ms: Math.round(performance.now() - t0) };
  return CUR;
}
function designState() { return clone(S); }
function ttag() { return "T" + setTag(designState()).slice(1); }
function schedule(wait = 60) { clearTimeout(timer); $("busy").hidden = false; timer = setTimeout(() => { timer = 0; rebuild(); $("busy").hidden = true; }, wait); }
function rebuild() {
  try { build(); } catch (e) { console.error(e); $("note").className = "bad"; $("note").textContent = "Build failed: " + e.message; return; }
  drawScene(); renderDock(); refreshPanel(); drawPlan();
  if (booted && typeof Shell !== "undefined") { if (quiet) Shell.persistQuiet(); else Shell.persistSoon(); quiet = false; if (Shell.onBatteryTrayUpdate) Shell.onBatteryTrayUpdate(); }
}

/* ---------- 3D ---------- */
const COL = { tray: 0x2E9BD6, lid: 0x8FC6E6, bad: 0xE0604B };
function drawScene() {
  if (!CUR || typeof Shell === "undefined" || !Shell.setExtra) return;
  const list = [];
  if (!CUR.bad) { const bad = CUR.checks.some(c => c.lvl === "bad");
    list.push({ pos: CUR.built.pos, color: bad ? COL.bad : COL.tray, part: "tray" });
    if (CUR.lid) list.push({ pos: CUR.lid, color: COL.lid, part: "lid" }); }
  Shell.setExtra("batteryTray", list, { place: null });
  if (fitSoon) { fitSoon = false; Shell.refitExtra && Shell.refitExtra("batteryTray"); }
}

/* ---------- dock ---------- */
const tileHTML = (k, v, u, cls, tip) => `<div class="m ${cls || ""}"${tip ? ` title="${tip.replace(/"/g, "&quot;")}"` : ""}><div class="k">${k}</div><div class="v">${v}${u ? `<span class="u">${u}</span>` : ""}</div></div>`;
function renderDock() {
  const C = CUR;
  if (C.bad) { $("grid").innerHTML = ""; }
  else { const { P, built: b, K } = C, H = P.riser + P.floorThickness + P.wallHeight;
    $("grid").innerHTML = [
      tileHTML("Tray", `${fN(b.floorL)}×${fN(b.floorW)}`, "mm", "key", `Floor ${fN(b.floorL)} × ${fN(b.floorW)}; ${fN(H)} tall from the rail to the wall top`),
      tileHTML("Pack", `${fN(P.battLength)}×${fN(P.battWidth)}×${fN(P.battHeight)}`, "mm", "", `Pocket ${fN(P.battLength + 2 * P.clearance)} × ${fN(P.battWidth + 2 * P.clearance)} (${fN(P.clearance)} clearance all round)`),
      tileHTML("Mount holes", `${b.holePts.length}×Ø${fN(P.holeDia)}`, "", "", `Pairs ${fN(P.railSpacing)} apart centre to centre (${fN(P.railSpacing + P.holeDia)} outside to outside)`),
      tileHTML("Wall (lines)", f1(K.lines) + "×", "", K.lines < 2 ? "bad" : K.lines < 3 ? "warn" : "", `${fN(P.wallThickness)} mm wall at a ${fN(P.nozzle)} mm nozzle`),
      tileHTML("Boss wall", f1(K.bossWall), "mm", K.bossWall < 1.2 ? "bad" : K.bossWall < 2 ? "warn" : "", "Material round each mount hole"),
      tileHTML("Hole edge clear", K.hec == null ? "—" : f1(K.hec), K.hec == null ? "" : "mm", K.hec != null && K.hec < 1.2 ? "bad" : K.hec != null && K.hec < 2 ? "warn" : "", "From a mount boss to the tray's outer edge or corner chamfer"),
      tileHTML("Floor slot clear", K.bsc == null ? "—" : f1(K.bsc), K.bsc == null ? "" : "mm", b.bottomSlotBossConflict || (K.bsc != null && K.bsc < 1.2) ? "bad" : K.bsc != null && K.bsc < 2 ? "warn" : "", "Floor left round the bottom strap slots"),
      tileHTML("Pack fit margin", f1(K.fitMargin), "mm", K.fitMargin < 0 ? "bad" : K.fitMargin < 0.5 ? "warn" : "", P.saddleOn ? "Room per cell beyond half the pack's width" : "The clearance all round"),
      tileHTML("Pack headroom", f1(K.headroom), "mm", K.headroom < 0 && P.strapStyle === "lid" ? "bad" : K.headroom < 0 ? "warn" : "", "Wall height minus the pack's height and clearance (below 0: the pack stands proud)"),
      tileHTML("Strap clearance", K.slotClear == null ? "—" : f1(K.slotClear), K.slotClear == null ? "" : "mm", K.slotClear != null && K.slotClear < 0 ? "warn" : "", "Slot width minus a typical 20 mm strap"),
    ].join(""); }
  const order = { bad: 0, warn: 1, info: 2 }, ic = { info: "i", warn: "!", bad: "✕" };
  const list = C.checks.slice().sort((a, b) => order[a.lvl] - order[b.lvl]);
  $("checks").innerHTML = ""; list.forEach(c => { const d = document.createElement("div"); d.className = "chk " + c.lvl; d.innerHTML = `<span class="ic">${ic[c.lvl]}</span><span class="tx"></span>`; d.querySelector(".tx").textContent = c.t;
    if (c.key) { d.style.cursor = "pointer"; d.title = "Go to the setting"; d.addEventListener("click", () => focusControl(c.key)); }
    $("checks").appendChild(d); });
  const nb = list.filter(c => c.lvl === "bad").length, nw = list.filter(c => c.lvl === "warn").length, note = $("note");
  note.className = nb ? "bad" : nw ? "warn" : "";
  note.innerHTML = nb ? `<b>${nb} problem${nb > 1 ? "s" : ""}</b> to fix.` : nw ? `<b>Builds</b> with ${nw} warning${nw > 1 ? "s" : ""}.`
    : `<b>Ready.</b> ${C.P.saddleOn ? "Saddle-pack" : "Single-cell"} tray, ${C.built.holePts.length} mount holes, ${STRAP_LABEL[C.P.strapStyle]}. ${C.ms} ms`;
  $("fileNames").innerHTML = files(true).map(f => `<div>${f.name}</div>`).join("");
  $("ttag").textContent = C.ttag; $("lidBtn").hidden = !C.lid;
  $("hudpack").textContent = S.saddleOn ? "saddle-pack" : "single-cell"; $("hudstrap").textContent = STRAP_LABEL[C.P.strapStyle] || "";
}

/* ---------- plan (the standalone's top-down plan, on the dock canvas) ---------- */
function drawPlan() {
  const cv = $("planCv"); if (!cv || !CUR || CUR.bad) return;
  const dpr = window.devicePixelRatio || 1, W = 184, H = 184; if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
  const x = cv.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H); x.fillStyle = "#1B2C36"; x.fillRect(0, 0, W, H);
  const P = CUR.P, b = CUR.built, { floorL, floorW } = b, pad = 20, k = Math.min((W - 2 * pad) / floorL, (H - 2 * pad) / floorW);
  const ox = (W - floorL * k) / 2, oy = (H + floorW * k) / 2, X = v => ox + v * k, Y = v => oy - v * k, wt = P.wallThickness;
  x.strokeStyle = "#22323C"; x.lineWidth = 1; x.strokeRect(X(0), Y(floorW), floorL * k, floorW * k);
  x.strokeStyle = "#35A7E0"; x.lineWidth = 1.4;
  if (P.saddleOn) { const cy = floorW / 2, cellW = (floorW - 2 * wt - P.dividerGap) / 2;
    x.strokeRect(X(wt), Y(cy - P.dividerGap / 2), (floorL - 2 * wt) * k, cellW * k); x.strokeRect(X(wt), Y(cy + P.dividerGap / 2 + cellW), (floorL - 2 * wt) * k, cellW * k); }
  else x.strokeRect(X(wt), Y(floorW - wt), (floorL - 2 * wt) * k, (floorW - 2 * wt) * k);
  x.strokeStyle = "#E9A13B";
  for (const [hx, hy] of b.holePts) { x.beginPath(); x.arc(X(hx), Y(hy), Math.max(1.5, b.holeR * k), 0, 2 * Math.PI); x.stroke(); x.beginPath(); x.arc(X(hx), Y(hy), Math.max(2, b.bossR * k), 0, 2 * Math.PI); x.stroke(); }
  x.fillStyle = "rgba(233,161,59,.55)";
  for (const [s0, s1] of b.frSlots) { x.fillRect(X(s0), Y(wt), (s1 - s0) * k, wt * k); x.fillRect(X(s0), Y(floorW), (s1 - s0) * k, wt * k); }
  for (const [s0, s1] of b.lrSlots) { x.fillRect(X(0), Y(s1), wt * k, (s1 - s0) * k); x.fillRect(X(floorL - wt), Y(s1), wt * k, (s1 - s0) * k); }
  x.fillStyle = b.bottomSlotBossConflict ? "rgba(224,96,75,.5)" : "rgba(53,167,224,.4)";
  for (const r of b.bottomSlots) x.fillRect(X(r.x0), Y(r.y1), (r.x1 - r.x0) * k, (r.y1 - r.y0) * k);
  x.fillStyle = "#7A929E"; x.font = "10px " + getComputedStyle(document.body).getPropertyValue("--mono"); x.textAlign = "center";
  x.fillText(`${fN(floorL)} mm`, W / 2, H - 5);
  x.save(); x.translate(10, H / 2); x.rotate(-Math.PI / 2); x.fillText(`${fN(floorW)} mm`, 0, 0); x.restore();
  $("planCap").textContent = `Top-down plan · ${b.holePts.length} holes · ${STRAP_LABEL[P.strapStyle]}`;
}

/* ---------- panel ---------- */
function refreshPanel() {
  const fmt = v => String(+(+v).toFixed(4));
  KEYS.forEach(k => { const el = $(k); if (!el) return; const v = S[k];
    if (el.type === "checkbox") el.checked = !!v; else if (el.tagName === "SELECT") el.value = String(v); else if (document.activeElement !== el) el.value = fmt(v); });
  if (!ootoBusy && document.activeElement !== $("railOOTO")) $("railOOTO").value = fmt(S.railSpacing + S.holeDia);
  $("batteryPreset").value = presetIndexOf();
  $("lidOpt").disabled = S.wallHeight <= 0.001;
  const wallsOn = S.wallHeight > 0.001, slotOn = wallsOn && (S.strapStyle === "velcro" || S.strapStyle === "ziptie");
  const gate = (id, on, why) => { const el = $(id); if (!el) return; el.disabled = !on; el.title = on ? "" : why; const row = el.closest(".row"); if (row) row.classList.toggle("idle", !on); };
  gate("dividerGap", S.saddleOn, "Only for a saddle pack.");
  ["strapSlotWidth", "strapSlotCount", "strapSlotPosition"].forEach(id => gate(id, slotOn, wallsOn ? "Only for velcro or zip-tie slots." : "No walls (Wall height 0)."));
  gate("chamferSize", S.chamferOn, "The corner chamfer is off.");
  ["bottomStrapX", "bottomStrapY", "bottomSlotWidth", "bottomSlotLength", "bottomSlotInset"].forEach(id => gate(id, S.bottomStrapOn, "The bottom strap holes are off."));
  const C = CUR; if (!C || C.bad) return;
  const b = C.built;
  $("fitInfo").textContent = `${b.holePts.length} holes Ø${fN(S.holeDia)} on Ø${fN(2 * b.bossR)} bosses, pairs ${fN(S.railSpacing)} apart (${fN(S.railSpacing + S.holeDia)} outside to outside); the floor sits ${fN(S.riser)} above the rail.`;
  $("setInfo").textContent = `${fN(b.floorL)} × ${fN(b.floorW)} tray for a ${fN(S.battLength)} × ${fN(S.battWidth)} × ${fN(S.battHeight)} pack, ${STRAP_LABEL[C.P.strapStyle]}${C.lid ? " (the lid is its own STL)" : ""}.`;
}
function presetIndexOf() { // the preset with this pack's size (a saddle pack picks the saddle preset of the same size); else Custom
  const hits = BATTERY_PRESETS.map((p, i) => [p, i]).filter(([p]) => p.set && p.set.battLength === S.battLength && p.set.battWidth === S.battWidth && p.set.battHeight === S.battHeight);
  const pick = hits.find(([p]) => /saddle/i.test(p.label) === !!S.saddleOn) || hits[0];
  return String(pick ? pick[1] : BATTERY_PRESETS.length - 1); }
function onInput(k, el) {
  if (k === "railOOTO") { const v = parseFloat(el.value); if (!isFinite(v)) return; ootoBusy = true; S.railSpacing = Math.max(0, +(v - S.holeDia).toFixed(2)); schedule(); setTimeout(() => { ootoBusy = false; }, 200); return; }
  if (el.type === "checkbox") { S[k] = el.checked; schedule(0); return; }
  if (el.tagName === "SELECT") { S[k] = coerce(k, el.value); schedule(0); return; }
  let v = parseFloat(el.value); if (!isFinite(v)) return;
  if (el.min !== "") v = Math.max(+el.min, v); if (el.max !== "") v = Math.min(+el.max, v);
  if (k === "holeCount" || k === "strapSlotCount") v = Math.round(v);
  S[k] = v; schedule();
}
function undoable(msg, fn) { if (typeof Shell !== "undefined" && Shell.withUndo) Shell.withUndo("batteryTray", msg, fn); else fn(); quiet = true; }

/* ---------- names + files ---------- */
const header = nm => `${nm.replace(/\.stl$/, "").slice(0, 52)} RSSD v${APP_VERSION}`;
const stem = () => `${fN(S.battLength)}x${fN(S.battWidth)}x${fN(S.battHeight)}_${CUR.P.strapStyle}${S.saddleOn ? "_saddle" : ""}`;
const trayName = () => `${CUR.ttag}_batterytray_${stem()}.stl`, lidName = () => `${CUR.ttag}_batterylid_${stem()}.stl`;
function files(namesOnly) {
  if (!CUR || CUR.bad) return [];
  const t = trayName(), out = [{ name: t, data: namesOnly ? null : stlBytes(CUR.built.pos, header(t)), part: "batteryTray", kind: "tray" }];
  if (CUR.lid) { const l = lidName(); out.push({ name: l, data: namesOnly ? null : stlBytes(CUR.lidPrint, header(l)), part: "batteryTray", kind: "lid" }); }
  return out;
}
const screwOf = d => d >= 3.1 ? "M3" : d >= 2.6 ? "M2.5" : "M2";
function bomLines() {
  if (!CUR || CUR.bad) return [];
  const { P, built: b } = CUR, L = [`  Battery tray ${CUR.ttag}: ${P.saddleOn ? "saddle-pack" : "single-cell"}, ${STRAP_LABEL[P.strapStyle]}`,
    `      ${trayName()}  (print floor down, as exported)`,
    `      Tray ${fN(b.floorL)} × ${fN(b.floorW)}, walls ${fN(P.wallHeight)} high × ${fN(P.wallThickness)}, floor ${fN(P.floorThickness)} on ${fN(P.riser)} mm bosses`,
    `      Pack ${fN(P.battLength)} × ${fN(P.battWidth)} × ${fN(P.battHeight)} + ${fN(P.clearance)} clearance`];
  if (CUR.lid) L.push(`      ${lidName()}  (the lid: print cap down, as exported; it drops on and friction-fits)`);
  L.push(`  ${b.holePts.length} × ${screwOf(P.holeDia)}: through the tray's bosses into the chassis (Ø${fN(P.holeDia)} holes, pairs ${fN(P.railSpacing)} apart)`);
  if (P.strapStyle === "velcro" || P.strapStyle === "ziptie") L.push(`  ${P.strapStyle === "velcro" ? "Velcro strap" : "Zip ties"}: ${P.strapSlotCount} slot${P.strapSlotCount > 1 ? "s" : ""} ${fN(P.strapSlotWidth)} wide each side (${P.strapSlotPosition === "sides" ? "the long side walls" : "the end walls"})`);
  if (P.bottomStrapOn && (P.bottomStrapX || P.bottomStrapY)) L.push(`  Bottom strap: ${fN(P.bottomSlotWidth)} wide through the floor (${[P.bottomStrapX ? "along the length" : "", P.bottomStrapY ? "along the width" : ""].filter(Boolean).join(" and ")})`);
  return L;
}
function download(bytes, name, type) { return Shell.download(bytes, name, type); } // v0.13.0: the page's one download
function exportFile(kind) {
  if (!CUR || CUR.bad) return null;
  const fs = files(false);
  if (kind === "tray") return download(fs[0].data, fs[0].name, "model/stl");
  if (kind === "lid") return fs[1] ? download(fs[1].data, fs[1].name, "model/stl") : null;
  if (kind === "zip") {
    const bom = [`${APP_NAME} v${APP_VERSION} — battery tray ${CUR.ttag}`, `Exported ${new Date().toISOString().replace("T", " ").slice(0, 16)} UTC`, "", "BATTERY TRAY (not part of the set tag)", ...bomLines(), "",
      "Design: batterytray.json in this ZIP holds these settings: load it with Import JSON (Battery tray tab)."].join("\n") + "\n";
    const df = Shell.designFile("batteryTray"), enc = t => new TextEncoder().encode(t), nm = `${CUR.ttag}_batterytray.zip`;
    download(makeZip([...fs.map(f => ({ name: f.name, data: f.data })), { name: "BOM.txt", data: enc(bom) }, { name: "batterytray.json", data: enc(df.text) }]), nm, "application/zip");
    return nm;
  }
  return null;
}

/* ---------- state in and out ---------- */
function getState() { return Object.assign(clone(S), { _mode: ui.adv ? "advanced" : "basic" }); }
// this tab's state, or the standalone generator's link / config (the same keys, values as typed in its fields)
const looksLikeBatteryTray = o => !!o && typeof o === "object" && !Array.isArray(o) && ("battLength" in o || "battWidth" in o) && !("lenX" in o) && !("sliderLength" in o);
function applyState(o) {
  if (!looksLikeBatteryTray(o)) return false;
  const s = freshState(); KEYS.forEach(k => { if (k in o) s[k] = coerce(k, o[k]); });
  if (!["x", "y"].includes(s.holeAxis)) s.holeAxis = "x";
  if (!STRAP_LABEL[s.strapStyle]) s.strapStyle = "velcro";
  if (!["sides", "front-rear"].includes(s.strapSlotPosition)) s.strapSlotPosition = "sides";
  S = s; if (o._mode) setMode(o._mode === "advanced");
  fitSoon = true; if (booted) { quiet = true; schedule(0); }
  return true;
}
function doReset() { undoable("Reset the battery tray to the fresh page's (2S standard pack, velcro slots).", () => { S = freshState(); fitSoon = true; }); schedule(0); }

/* ---------- wiring ---------- */
function setMode(adv) { ui.adv = !!adv; document.querySelectorAll(".bt-scope").forEach(el => el.classList.toggle("basic-mode", !adv)); $("modeBasic").classList.toggle("active", !adv); $("modeAdv").classList.toggle("active", !!adv); }
const COLLAPSE_KEY = "rssd.batterytray.collapsed.v1", OPEN_BY_DEFAULT = new Set(["set", "pack", "fit", "strap", "walls"]);
function initCollapse() {
  let saved = null; try { saved = JSON.parse(localStorage.getItem(COLLAPSE_KEY)); } catch (_) {}
  const set = (fs, c) => { fs.classList.toggle("collapsed", c); const b = fs.querySelector(".fsToggle"); if (b) b.setAttribute("aria-expanded", c ? "false" : "true"); };
  const save = () => { try { localStorage.setItem(COLLAPSE_KEY, JSON.stringify([...document.querySelectorAll("#bt-pbody fieldset.collapsed")].map(f => f.dataset.fs))); } catch (_) {} };
  document.querySelectorAll("#bt-pbody fieldset").forEach(fs => {
    const lg = fs.querySelector("legend"), name = lg.firstChild.textContent.trim(), key = fs.dataset.fs, tip = lg.querySelector(".qtip");
    fs.id = "bt-fs_" + key;
    const btn = document.createElement("button"); btn.type = "button"; btn.className = "fsToggle"; btn.setAttribute("aria-controls", fs.id);
    btn.innerHTML = '<span class="chev"></span><span class="fsName"></span><span class="fsSum"></span>'; btn.querySelector(".fsName").textContent = name;
    lg.textContent = ""; lg.appendChild(btn); if (tip) lg.appendChild(tip);
    btn.addEventListener("click", () => { set(fs, !fs.classList.contains("collapsed")); save(); });
    set(fs, Array.isArray(saved) ? saved.includes(key) : !OPEN_BY_DEFAULT.has(key));
  });
  $("expandAll").addEventListener("click", () => { document.querySelectorAll("#bt-pbody fieldset").forEach(f => set(f, false)); save(); });
  $("collapseAll").addEventListener("click", () => { document.querySelectorAll("#bt-pbody fieldset").forEach(f => set(f, true)); save(); });
}
function focusControl(id) {
  const el = $(id); if (!el) return;
  const fs = el.closest("fieldset"); if (fs && fs.classList.contains("collapsed")) { const b = fs.querySelector(".fsToggle"); if (b) b.click(); }
  if (el.closest(".adv") && $("app").classList.contains("basic-mode")) { if (typeof TabKit !== "undefined") TabKit.setMode("advanced"); else setMode(true); } // v0.13.0: one switch for the app
  const row = el.closest(".row") || el; row.scrollIntoView({ block: "center" }); setTimeout(() => { if (!el.disabled) el.focus({ preventScroll: true }); }, 60);
}
function wire() {
  $("ver").textContent = "v" + APP_VERSION;
  $("batteryPreset").innerHTML = BATTERY_PRESETS.map((p, i) => `<option value="${i}">${p.set ? p.label : "Custom (type the size)"}</option>`).join("");
  $("batteryPreset").addEventListener("change", () => { const p = BATTERY_PRESETS[+$("batteryPreset").value]; if (!p || !p.set) return;
    undoable(`Battery preset ${p.label}.`, () => { Object.assign(S, p.set); }); schedule(0); });
  $("quickBuild").innerHTML = `<option value="">Pick a quick build…</option>` + QUICK_BUILDS.map((q, i) => `<option value="${i}">${q.name}</option>`).join("");
  $("quickBuild").addEventListener("change", () => { const q = QUICK_BUILDS[+$("quickBuild").value]; $("quickBuild").value = ""; if (!q) return;
    undoable(`Applied the ${q.name} quick build: ${q.desc}`, () => { Object.keys(q.set).forEach(k => { if (k in DEFAULTS) S[k] = coerce(k, q.set[k]); }); fitSoon = true; }); schedule(0); });
  [...KEYS, "railOOTO"].forEach(k => { const el = $(k); if (!el) return;
    el.addEventListener(el.tagName === "SELECT" || el.type === "checkbox" ? "change" : "input", () => onInput(k, el));
    if (el.tagName !== "SELECT" && el.type !== "checkbox") el.addEventListener("change", () => { onInput(k, el); refreshPanel(); }); });
  $("resetBtn").addEventListener("click", doReset);
  $("dl").addEventListener("click", () => exportFile("tray"));
  document.querySelectorAll("#bt-links button[data-act]").forEach(b => b.addEventListener("click", () => exportFile(b.dataset.act)));
  $("saveLink").addEventListener("click", () => Shell.copyLink($("saveLink"), "Copy link to this build"));
  $("inZip").addEventListener("change", () => { if (Shell.setInc) Shell.setInc("batteryTray", $("inZip").checked); });
  $("modeBasic").addEventListener("click", () => { setMode(false); Shell.persistSoon(); }); $("modeAdv").addEventListener("click", () => { setMode(true); Shell.persistSoon(); });
  window.addEventListener("themechange", () => drawPlan());
}
function boot(state) {
  wire(); initCollapse();
  if (!(state && applyState(state))) setMode(false);
  try { build(); drawScene(); renderDock(); drawPlan(); } catch (e) { console.error(e); }
  refreshPanel(); booted = true;
}
