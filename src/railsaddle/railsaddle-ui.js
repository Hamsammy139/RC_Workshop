/* ============================================================================
   src/railsaddle/railsaddle-ui.js -- v0.19.0 (Body_Mount_Rail_Saddle_Foldin_Spec.md): the Body mounts tab's Rail saddle and
   Tie-brace panes. The UI code of the standalone Body Mount Generator v0.5.0 (src/bodymount/bodymount-ui.js, frozen in
   oracles/body_mount_generator_v0.5.0_frozen-2026-12-04.html), verbatim but for the fold-in edits marked "v0.19.0": the "rs-"
   prefix, HOST as a thin wrapper over the shell (foldKit), the app's file names (no material token) and STL header, the tab's
   ZIP, presets per mount, the Mount switch, the rail and post-head bridges, and boot() inside the shell. Its geometry is
   railsaddle-core.js (the standalone's bodymount-core.js, verbatim). Runs inside RailSaddleApp ($ adds "rs-").
   ========================================================================== */
const PFX = "rs-"; // v0.19.0: the Body mount tab already has "bm-"
/* v0.19.0: the shell's services in place of the standalone page's HOST (src/standalone/host.js) */
const K = foldKit({ key: "railSaddle", pre: "rs", letter: "M", $, design: () => designState(), tag: () => mountTagOf(readCfg()), files: n => files(n), exportFile: k => exportFile(k), setMode: adv => setMode(!adv) });
const HOST = {
  persistSoon: () => K.persist(),
  // the standalone kept this tab's state from before an action; the shell's Undo keeps the whole page, with this tab as it was
  offerUndo: (tab, msg, prev, notes) => { if (!prev || typeof Shell === "undefined" || !Shell.fullState) return; const snap = Shell.fullState(); snap.railSaddle = prev; Shell.offerUndo("railSaddle", msg, snap, notes); },
  // the shared viewport: the part solid, the rail a see-through ghost on this tab only
  setMesh: (key, list) => K.show(list.map(it => it.ghost ? Object.assign({}, it, { tabOnly: true, color: "#7A929E", part: "rail" }) : Object.assign({ part: readCfg().mountType }, it))),
  resetView: () => { K.refit(); if (typeof Shell !== "undefined" && Shell.refitExtra) Shell.refitExtra("railSaddle"); }, // fit the part now (and on its next build)
  download: (data, name, mime) => { K.download(typeof data === "string" ? new TextEncoder().encode(data) : data, name, mime); return { ok: true, savedAs: name, note: "" }; },
  copyLink: async () => true, bindTips: () => {} // the shell's Copy link (K.wire) and its one "?" pop-up
};
const root = () => $("app");
const UNIT_TXT = { mm: "mm", deg: "°", pct: "%", count: "" };
const LOCK_OPEN = `<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><rect x="3" y="7.5" width="10" height="7" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M5.5 7.5V5a2.5 2.5 0 0 1 4.9-.7" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`;
const LOCK_CLOSED = `<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><rect x="3" y="7.5" width="10" height="7" rx="1.2" fill="currentColor" stroke="currentColor" stroke-width="1.4"/><path d="M5.5 7.5V5a2.5 2.5 0 0 1 5 0v2.5" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>`;
const esc = s => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
function qtip(t) { return t ? `<button type="button" class="qtip" data-tip="${esc(t)}" aria-label="About this setting">?</button>` : ""; }

/* ============================================================
   NUMBER CONTROLS -- one typed field for every number.
   The hidden input (id = the control's key) is the value; the slider (_s) and the field (_f) are views
   of it. Typed values keep their precision whatever the slider step, and may go past the slider's
   range up to the hard limits.
   ============================================================ */
const NS = {}; // id -> { drag, clampMsg, modeDisabled }
let shiftHeld = false;
addEventListener("keydown", e => { if (e.key === "Shift") shiftHeld = true; });
addEventListener("keyup", e => { if (e.key === "Shift") shiftHeld = false; });
addEventListener("blur", () => { shiftHeld = false; });
addEventListener("pointerup", () => { for (const id in NS) if (NS[id].drag) { NS[id].drag = null; numRender(id); } });

const rowOf = id => CTL[id].row;
const isPrec = id => rowOf(id).type === "prec";
function decOf(id) { return rowOf(id).unit === "mm" ? 2 : 0; }
function finest(id) { return rowOf(id).unit === "mm" ? 0.01 : 1; }
function numFmt(id, v) {
  const d = decOf(id), t = (Math.round((+v) * 10 ** d) / 10 ** d).toFixed(d);
  return /^-0(\.0+)?$/.test(t) ? t.slice(1) : t;
}
function stepOf(id) { return isPrec(id) ? rsStepSize() : rowOf(id).step; }
function hardMaxOf(id) { const r = rowOf(id); return r.dynMax ? r.dynMax(readCfg()) : r.hardMax; }
function softMaxOf(id) { const r = rowOf(id); return r.dynMax ? r.dynMax(readCfg()) : r.max; }

/* typed numbers: 26.35, 26,35, -1.2, +4, "26.4 mm", and simple math (26 + 0.35, 52.7/2) */
function numParse(txt) {
  let s = String(txt == null ? "" : txt).trim().replace(/[−–—]/g, "-").replace(/\s*(mm|°|deg|%)$/i, "").trim();
  s = s.replace(/(\d),(\d)/g, "$1.$2");
  if (!s || !/^[\d.+\-*/()\s]+$/.test(s)) return NaN;
  let i = 0;
  const peek = () => { while (s[i] === " ") i++; return s[i]; };
  const num = () => { peek(); const m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i)); if (!m) throw 0; i += m[0].length; return parseFloat(m[0]); };
  const factor = () => { const c = peek(); if (c === "+") { i++; return factor(); } if (c === "-") { i++; return -factor(); }
    if (c === "(") { i++; const v = expr(); if (peek() !== ")") throw 0; i++; return v; } return num(); };
  const term = () => { let v = factor(); for (;;) { const c = peek();
    if (c === "*") { i++; v *= factor(); } else if (c === "/") { i++; const d = factor(); if (d === 0) throw 0; v /= d; } else return v; } };
  const expr = () => { let v = term(); for (;;) { const c = peek();
    if (c === "+") { i++; v += term(); } else if (c === "-") { i++; v -= term(); } else return v; } };
  try { const v = expr(); if (peek() !== undefined) return NaN; return Number.isFinite(v) ? v : NaN; } catch (e) { return NaN; }
}
function numClamp(id, v) {
  const r = rowOf(id), f = finest(id), hMax = hardMaxOf(id);
  v = Math.round(v / f) * f; v = Math.round(v * 100) / 100;
  if (v < r.hardMin) return { v: r.hardMin, msg: `Set to ${numFmt(id, r.hardMin)}, the lowest this value can go.` };
  if (v > hMax) return { v: hMax, msg: `Set to ${numFmt(id, hMax)}, the highest this value can go.` };
  return { v, msg: "" };
}
function numSet(id, v, opt) {
  opt = opt || {};
  if (!Number.isFinite(v)) return;
  const c = numClamp(id, v);
  NS[id].clampMsg = c.msg;
  $(id).value = String(c.v);
  numRender(id, opt.force);
  if (!opt.silent) { $(id).dispatchEvent(new Event("input", { bubbles: true })); requestUpdate(); HOST.persistSoon(); } // an edit, like typing: takes any Undo away
}
function flashBad(el) { el.classList.add("pbad"); setTimeout(() => el.classList.remove("pbad"), 900); }
function numRender(id, force) {
  const r = rowOf(id), st = NS[id]; if (!st) return;
  const v = +$(id).value, f = $(id + "_f"), sl = $(id + "_s"), msg = $(id + "_msg");
  if (force || document.activeElement !== f) f.value = numFmt(id, v);
  const lo = r.min, hi = r.type === "box" ? r.hardMax : softMaxOf(id);
  if (sl && !st.drag) { if (r.dynMax) sl.max = String(hi); sl.value = String(Math.max(lo, Math.min(hi, v))); }
  const oor = r.type !== "box" && (v < lo - 1e-9 || v > hi + 1e-9);
  f.classList.toggle("oor", oor);
  const locked = isPrec(id) && rsIsLocked(id), dis = locked || !!st.modeDisabled || !!st.disabled;
  f.disabled = dis; if (sl) sl.disabled = dis;
  const lk = $(id + "_lock");
  if (lk) { lk.setAttribute("aria-pressed", String(locked)); lk.innerHTML = locked ? LOCK_CLOSED : LOCK_OPEN; lk.title = locked ? "Unlock this value" : "Lock this value"; $("row_" + id).classList.toggle("locked", locked); }
  let t = "", cls = "pmsg";
  if (st.clampMsg) { t = st.clampMsg; cls += " bad"; }
  else if (oor) { t = `Outside normal range (${numFmt(id, lo)} to ${numFmt(id, hi)}). Still builds.`; cls += " warn"; }
  else if (st.modeDisabled) t = st.modeDisabled;
  else if (locked) t = "Locked.";
  if (msg) { msg.textContent = t; msg.className = cls; }
}
function numCommit(id) {
  const f = $(id + "_f"), v = numParse(f.value);
  if (!Number.isFinite(v)) { f.value = numFmt(id, +$(id).value); flashBad(f); return; }
  if (Math.abs(v - (+$(id).value)) < finest(id) / 2) { f.value = numFmt(id, +$(id).value); return; }
  numSet(id, v, { force: true });
}
function numWire(id) {
  const r = rowOf(id), f = $(id + "_f"), sl = $(id + "_s");
  NS[id] = { drag: null, clampMsg: "", modeDisabled: "", disabled: false };
  if (sl) {
    // slider: follows the step; holding Shift while dragging moves it at 1/10 speed
    sl.addEventListener("pointerdown", () => { NS[id].drag = { lastRaw: null, acc: +$(id).value }; });
    sl.addEventListener("input", () => {
      const st = NS[id], raw = +sl.value, step = stepOf(id), hi = softMaxOf(id);
      let v = raw;
      if (st.drag) {
        if (st.drag.lastRaw === null) v = shiftHeld ? st.drag.acc : raw;
        else v = st.drag.acc + (raw - st.drag.lastRaw) * (shiftHeld ? 0.1 : 1);
        st.drag.lastRaw = raw;
        v = Math.max(r.min, Math.min(hi, v)); st.drag.acc = v;
        v = Math.round(v / step) * step;
        sl.value = String(v);
      }
      numSet(id, v);
    });
    sl.addEventListener("dblclick", () => numReset(id));
  }
  // typed field: commit on Enter or blur, Escape reverts, arrows nudge
  f.addEventListener("focus", () => f.select());
  f.addEventListener("blur", () => numCommit(id));
  f.addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); numCommit(id); f.select(); }
    else if (e.key === "Escape") { e.preventDefault(); f.value = numFmt(id, +$(id).value); f.blur(); }
    else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      const typed = numParse(f.value), base = Number.isFinite(typed) ? typed : +$(id).value;
      const d = e.altKey ? finest(id) : stepOf(id) * (e.shiftKey ? 10 : 1);
      numSet(id, base + (e.key === "ArrowUp" ? d : -d), { force: true });
      f.select();
    }
  });
  // the wheel nudges only while the field has focus, so scrolling the panel never changes a value
  f.addEventListener("wheel", e => {
    if (document.activeElement !== f || f.disabled) return;
    e.preventDefault();
    numSet(id, +$(id).value + (e.deltaY < 0 ? 1 : -1) * stepOf(id), { force: true });
  }, { passive: false });
  const lbl = $(id + "_lbl"); if (lbl) lbl.addEventListener("dblclick", e => { e.preventDefault(); numReset(id); });
  const lk = $(id + "_lock");
  if (lk) lk.addEventListener("click", () => {
    const L = rsLockSet(); if (L.has(id)) L.delete(id); else L.add(id);
    $("rsLocks").value = [...L].join(",");
    numRender(id); rsRenderLR(); HOST.persistSoon();
  });
}
function numReset(id) { if ((isPrec(id) && rsIsLocked(id)) || NS[id].modeDisabled || NS[id].disabled) return; numSet(id, rowOf(id).def, { force: true }); }

/* ============================================================
   PANEL -- built from CONTROL_SCHEMA
   ============================================================ */
function numHTML(r, adv) {
  const id = r.id, unit = `<span class="unit">${UNIT_TXT[r.unit] || ""}</span>`;
  const field = `<span class="pfield"><input type="text" id="${PFX}${id}_f" inputmode="decimal" autocomplete="off" spellcheck="false" aria-describedby="${PFX}${id}_msg" aria-label="${esc(r.label)}">${unit}</span>`;
  const hidden = `<input type="hidden" id="${PFX}${id}" value="${r.def}">`;
  const title = `${esc(r.label)} -- double-click to reset to ${r.def}`;
  if (r.type === "prec") return `<div class="prow${adv}" id="${PFX}row_${id}">` +
    `<div class="prow-head"><label for="${PFX}${id}_f" id="${PFX}${id}_lbl" title="${title}">${r.label}</label>${qtip(r.tip)}</div>` +
    `<div class="prow-ctl"><input type="range" id="${PFX}${id}_s" min="${r.min}" max="${r.max}" step="0.1" value="${r.def}" aria-label="${esc(r.label)} slider">${field}` +
    `<button type="button" class="plock" id="${PFX}${id}_lock" aria-pressed="false" aria-label="Lock ${esc(r.label)}" title="Lock this value">${LOCK_OPEN}</button>` +
    `<div class="prange" aria-hidden="true"><span>${r.min}</span><span>${r.max}</span></div><div class="pmsg" id="${PFX}${id}_msg" aria-live="polite"></div></div>${hidden}</div>`;
  const slider = r.type === "num" ? `<input type="range" id="${PFX}${id}_s" min="${r.min}" max="${r.max}" step="${r.step}" value="${r.def}" aria-label="${esc(r.label)} slider" title="${r.min} to ${r.max}">` : "";
  return `<div class="row nrow${r.type === "box" ? " brow" : ""}${adv}" id="${PFX}row_${id}"><span class="nlab"><label for="${PFX}${id}_f" id="${PFX}${id}_lbl" title="${title}">${r.label}</label>${qtip(r.tip)}</span>` +
    `<div class="ctl">${slider}${field}</div><div class="pmsg" id="${PFX}${id}_msg" aria-live="polite"></div>${hidden}</div>`;
}
function rowHTML(r) {
  const adv = r.adv ? " adv" : "";
  switch (r.type) {
    case "num": case "box": case "prec": return numHTML(r, adv);
    case "hint": return `<div class="hint${adv}"${r.id ? ` id="${PFX}${r.id}"` : ""}>${r.text}</div>`;
    case "read": return `<div class="rsread${adv}" id="${PFX}${r.id}"></div>`;
    case "matnote": return `<div id="${PFX}matNote" class="matnote">—</div>`;
    case "mirror": return `<div class="row${adv}" id="${PFX}row_${r.id}"><span class="nlab"></span><div class="ctl"><button type="button" class="mini" id="${PFX}${r.id}" title="${esc(r.tip)}">${r.label}</button></div></div>`;
    case "conv": return `<div id="${PFX}conv"><input type="number" id="${PFX}cvMM" value="25.4" step="0.1" aria-label="Millimetres"><span>mm</span><span class="eq">=</span><input type="number" id="${PFX}cvIN" value="1" step="0.001" aria-label="Inches"><span>in</span></div>`;
    case "triple": {
      const ids = ["Y", "W", "H"].map(s => `rsNotch${r.n}${s}`);
      return `<div class="row nrow trow${adv}" id="${PFX}row_rsNotch${r.n}"><span class="nlab"><label>Notch ${r.n} at / wide / high</label>${qtip("At: position along the rail from the anchor hole. Wide: length along the rail. High: up from the bottom of the base.")}</span><div class="ctl">` +
        ids.map(id => `<span class="pfield"><input type="text" id="${PFX}${id}_f" inputmode="decimal" autocomplete="off" aria-label="${esc(CTL[id].row.label)}"></span><input type="hidden" id="${PFX}${id}" value="${CTL[id].row.def}">`).join("") +
        `<span class="unit">mm</span></div><div class="pmsg" id="${PFX}row_rsNotch${r.n}_msg"></div></div>`;
    }
    case "magnetPreset": return `<div class="row${adv}" id="${PFX}row_${r.id}"><span class="nlab"><label for="${PFX}${r.id}">${r.label}</label>${qtip(r.tip)}</span><div class="ctl"><select id="${PFX}${r.id}" style="width:150px">` +
      r.opts.map(([v, t]) => `<option value="${v}"${v === "10x3" ? " selected" : ""}>${t}</option>`).join("") + `</select></div></div>`;
    case "sel": {
      const sel = `<select id="${PFX}${r.id}"${r.wide ? "" : ` style="width:150px"`}>` + r.opts.map(([v, t]) => `<option value="${v}"${v === r.def ? " selected" : ""}>${t}</option>`).join("") + `</select>`;
      if (r.wide) return `<div class="row${adv}" id="${PFX}row_${r.id}"><span class="nlab"><label for="${PFX}${r.id}">${r.label}</label>${qtip(r.tip)}</span></div>${sel}<div style="height:10px"></div>`;
      return `<div class="row${adv}" id="${PFX}row_${r.id}"><span class="nlab"><label for="${PFX}${r.id}" id="${PFX}${r.id}_lbl">${r.label}</label>${qtip(r.tip)}</span><div class="ctl">${sel}</div></div>`;
    }
    case "chk": return `<div class="row${adv}" id="${PFX}row_${r.id}"><label class="sw"><input type="checkbox" id="${PFX}${r.id}"${r.def ? " checked" : ""}> ${r.label}</label>${qtip(r.tip)}</div>`;
    case "text": return `<div class="row${adv}" id="${PFX}row_${r.id}"><span class="nlab"><label for="${PFX}${r.id}">${r.label}</label>${qtip(r.tip)}</span><div class="ctl"><input type="text" id="${PFX}${r.id}" value="${esc(r.def)}" spellcheck="false"></div><div class="pmsg" id="${PFX}${r.id}_msg"></div></div>`;
    case "link": return `<div class="rslink" id="${PFX}row_rsLinkMode"><span class="rslbl">Left / right values${qtip("Mirror: one set of values; the right saddle is the left one mirrored, so inboard stays inboard on both sides. Independent: each side keeps its own placement values -- the Side menu picks which side you're editing.")}</span>` +
      `<div class="seg" role="group" aria-label="Left / right values"><button type="button" id="${PFX}rsLinkMirror" aria-pressed="true">Mirror</button><button type="button" id="${PFX}rsLinkIndep" aria-pressed="false">Independent</button></div>` +
      `<input type="hidden" id="${PFX}rsLinkMode" value="mirror"></div>` +
      `<div class="rsconfirm" id="${PFX}rsLinkConfirm" hidden><div>Go back to one set of values. Keep which side?</div><div class="rsbtns"><button type="button" class="mini" id="${PFX}rsKeepL">Keep left</button><button type="button" class="mini" id="${PFX}rsKeepR">Keep right</button><button type="button" class="mini ghost" id="${PFX}rsKeepCancel">Cancel</button></div></div>`;
    case "step": return `<div class="row" id="${PFX}row_${r.id}"><span class="nlab"><label for="${PFX}${r.id}">${r.label}</label>${qtip(r.tip)}</span><div class="ctl"><select id="${PFX}${r.id}" style="width:100px">` +
      r.opts.map(v => `<option value="${v}"${v === r.def ? " selected" : ""}>${v} mm</option>`).join("") + `</select></div></div>`;
    case "lr": return `<div class="rslr" id="${PFX}rsLR" hidden></div>`;
    case "actions": return `<div class="rsact"><button type="button" class="mini" id="${PFX}rsMeasureBtn">Enter measurements…</button><button type="button" class="mini" id="${PFX}rsCopyBtn">Copy values</button></div>` +
      `<div class="rscopyfb" id="${PFX}rsCopyFb" hidden><div class="hint">Couldn't copy automatically. The text below is selected -- press Ctrl+C (⌘C on a Mac).</div><textarea id="${PFX}rsCopyText" readonly rows="8" aria-label="Rail saddle values as text"></textarea></div>`;
    case "other": {
      let h = ""; for (const k of RS_PLACE_KEYS) h += `<input type="hidden" id="${PFX}${RS_OTHER[k]}" value="${CTL[k].row.def}">`;
      return h + `<input type="checkbox" id="${PFX}rsOBaseFollow" checked hidden tabindex="-1" aria-hidden="true"><input type="hidden" id="${PFX}rsLocks" value="">`;
    }
  }
  return "";
}
function buildPanel() {
  const host = $("pbody");
  for (const fsd of CONTROL_SCHEMA) {
    const fs = document.createElement("fieldset");
    fs.id = PFX + fsd.fs; if (fsd.adv) fs.className = "adv";
    fs.innerHTML = `<legend>${fsd.legend}${qtip(fsd.tip)}</legend>` + fsd.rows.map(rowHTML).join("");
    host.appendChild(fs);
  }
  for (const id in CTL) if (NUM_TYPES.has(CTL[id].row.type) && CTL[id].row.type !== "otherNum") numWire(id);
}

/* ============================================================
   CONFIG <-> PAGE
   ============================================================ */
const ALL_IDS = Object.keys(CTL).concat(["rsStep", "rsLocks", "bmSaveJson", "bmSaveAs"]);
const CHECK_IDS = new Set(Object.keys(CTL).filter(id => ["chk", "otherChk"].includes(CTL[id].row.type)).concat(["bmSaveJson"]));
function readCfg() {
  const o = {};
  for (const id of ALL_IDS) { const el = $(id); if (!el) continue; o[id] = CHECK_IDS.has(id) ? el.checked : el.value; }
  o._mode = basicMode ? "basic" : "advanced";
  o._magnetCustom = $("magnetPreset") && $("magnetPreset").value === "custom";
  return o;
}
function writeCfg(c) {
  for (const id of ALL_IDS) {
    if (!(id in c)) continue; const el = $(id); if (!el) continue;
    if (CHECK_IDS.has(id)) el.checked = cfgBool(c[id]); else el.value = c[id] == null ? "" : String(c[id]);
  }
  // the magnet size menu isn't saved: show the size that matches, or Custom
  const md = +c.magnetD, mt = +c.magnetT;
  if ("magnetD" in c) { const hit = Object.keys(MAGNET_PRESETS).find(k => MAGNET_PRESETS[k][0] === md && MAGNET_PRESETS[k][1] === mt); $("magnetPreset").value = hit || "custom"; }
  if ("_mode" in c) setMode(c._mode === "basic");
  for (const id in NS) { NS[id].clampMsg = ""; numRender(id, true); }
}
function getState() { const c = readCfg(); delete c._magnetCustom; return typedConfig(c); }
function designState() { return getState(); }
/* a whole design in (link, file, preset base): starts from the defaults unless told to merge */
function applyState(o, opts) {
  opts = opts || {};
  const res = opts.merge ? { cfg: o, notes: [] } : validateDesign(o || {}, opts.keepUi ? uiPrefs() : null);
  writeCfg(res.cfg);
  return res;
}
function uiPrefs() { const c = readCfg(); return { rsStep: c.rsStep, bmSaveJson: c.bmSaveJson, bmSaveAs: c.bmSaveAs, _mode: c._mode }; }
function readP() { return paramsFromConfig(normalizeConfig(readCfg())); }

/* ============================================================
   VISIBILITY + DERIVED VALUES (from the schema's show / enable)
   ============================================================ */
function syncControls() {
  const c = readCfg(), n = normalizeConfig(c);
  // derived values written back, as v0.4 did before every build (no 60 mm cap on the riser any more)
  if (c.mountType === "railsaddle") {
    if (c.rsHeightMode === "total") $("rsRiserH").value = String(n.rsRiserH); else $("rsBodyZ").value = String(n.rsBodyZ);
  }
  if (+c.rsAnchor !== +n.rsAnchor) $("rsAnchor").value = String(n.rsAnchor);
  const cc = readCfg();
  for (const fsd of CONTROL_SCHEMA) {
    const on = fsd.types.includes(cc.mountType);
    $(fsd.fs).style.display = on ? "" : "none";
    if (!on) continue;
    for (const r of fsd.rows) {
      const rowEl = r.type === "triple" ? $("row_rsNotch" + r.n) : r.id ? $("row_" + r.id) : null;
      if (rowEl) rowEl.style.display = r.show && !r.show(cc) ? "none" : "";
      if (r.id && CTL[r.id]) {
        const dis = r.enable ? !r.enable(cc) : false;
        if (NS[r.id]) NS[r.id].disabled = dis;
        else { const el = $(r.id); if (el) el.disabled = dis; }
      }
      if (r.labelFor) { const l = $(r.id + "_lbl"); if (l) l.textContent = r.labelFor(cc); }
    }
  }
  if (NS.rsBodyZ) NS.rsBodyZ.modeDisabled = cc.rsHeightMode === "perSection" ? "Set by the post stack in Per-section height mode." : "";
  if (NS.rsRiserH) NS.rsRiserH.modeDisabled = cc.rsHeightMode === "total" ? "Worked out from the body-hole height (Total mode)." : "";
  // v0.19.0: no "Also save the design" row (the tab's ZIP carries the design file)
  // the hole list: name tokens that aren't numbers instead of dropping them silently
  const hl = $("rsHoleList"), bad = String(hl.value).split(/[,;\s]+/).filter(s => s !== "" && !isFinite(+s));
  hl.classList.toggle("pbad-keep", bad.length > 0);
  $("rsHoleList_msg").textContent = bad.length ? `Not a number, left out: ${bad.join(", ")}` : ""; $("rsHoleList_msg").className = bad.length ? "pmsg bad" : "pmsg";
  for (const id in NS) numRender(id);
  for (const n2 of [1, 2, 3]) for (const s of ["Y", "W", "H"]) { const id = `rsNotch${n2}${s}`, f = $(id + "_f"); if (document.activeElement !== f) f.value = numFmt(id, +$(id).value); }
  rsSyncPlacement();
}

/* ============================================================
   RAIL SADDLE -- placement tools (v0.4, moved here)
   ============================================================ */
function rsStepSize() { const v = +$("rsStep").value; return v > 0 ? v : 0.1; }
function rsLockSet() { return new Set(String($("rsLocks").value || "").split(",").filter(Boolean)); }
function rsIsLocked(id) { return rsLockSet().has(id); }
function rsLinkMode() { return $("rsLinkMode").value === "independent" ? "independent" : "mirror"; }
function rsCurSide() { return $("rsSide").value === "right" ? "right" : "left"; }
function rsPerSection() { return $("rsHeightMode").value === "perSection"; }
function rsSideVals(side) {
  const main = rsLinkMode() === "mirror" || side === rsCurSide(), o = {};
  for (const k of RS_PLACE_KEYS) o[k] = +$(main ? k : RS_OTHER[k]).value;
  o.rsBaseFollow = $(main ? "rsBaseFollow" : "rsOBaseFollow").checked;
  return o;
}
function rsSetSideVals(side, o, opt) {
  const main = rsLinkMode() === "mirror" || side === rsCurSide();
  for (const k of RS_PLACE_KEYS) {
    if (!(k in o) || !Number.isFinite(o[k])) continue;
    if (main) numSet(k, o[k], { silent: true, force: true });
    else $(RS_OTHER[k]).value = String(numClamp(k, o[k]).v);
  }
  if ("rsBaseFollow" in o) $(main ? "rsBaseFollow" : "rsOBaseFollow").checked = !!o.rsBaseFollow;
  if (!(opt && opt.silent)) { requestUpdate(); HOST.persistSoon(); }
}
function rsSetMirror(keep) {
  const v = rsSideVals(keep);
  $("rsLinkMode").value = "mirror"; $("rsLinkConfirm").hidden = true;
  rsSetSideVals(keep, v);
}
const LR_ROWS = [["rsPostY", "Along"], ["rsPostX", "Across"], ["rsBodyZ", "Height"], ["rsBaseShiftY", "Base shift"]];
function rsRenderLR() {
  const box = $("rsLR"), ind = rsLinkMode() === "independent";
  box.hidden = !ind; if (!ind) return;
  // keep an in-progress edit (and its cursor) across the rebuild
  const ae = document.activeElement, keep = (ae && box.contains(ae) && ae.tagName === "INPUT") ? { id: ae.id.slice(PFX.length), val: ae.value, a: ae.selectionStart, b: ae.selectionEnd } : null;
  const L = rsSideVals("left"), R = rsSideVals("right"), per = rsPerSection(), locks = rsLockSet();
  if (per) { L.rsBodyZ = R.rsBodyZ = +$("rsBodyZ").value; }
  let h = `<table><thead><tr><th scope="col"><span class="vh">Value (mm)</span></th><th scope="col">Left</th><th scope="col">Right</th><th scope="col" title="Right minus left">Δ</th></tr></thead><tbody>`;
  for (const [k, lab] of LR_ROWS) {
    const dis = (locks.has(k) || (per && k === "rsBodyZ")) ? " disabled" : "";
    const d = Math.round((R[k] - L[k]) * 100) / 100;
    h += `<tr><th scope="row">${lab}</th>` + ["left", "right"].map(sd =>
      `<td><input type="text" inputmode="decimal" id="${PFX}rsLR_${sd}_${k}" data-side="${sd}" data-key="${k}" value="${numFmt(k, (sd === "left" ? L : R)[k])}" aria-label="${lab}, ${sd} side"${dis}></td>`).join("") +
      `<td class="d${d !== 0 ? " nz" : ""}">${d > 0 ? "+" : ""}${numFmt(k, d)}</td></tr>`;
  }
  h += `</tbody></table><div class="rsbtns"><button type="button" class="mini" id="${PFX}rsCopyLR" title="Locked values are left as they are">Copy L → R</button><button type="button" class="mini" id="${PFX}rsCopyRL" title="Locked values are left as they are">Copy R → L</button><button type="button" class="mini" id="${PFX}rsSwapLR" title="Locked values are left as they are">Swap</button></div>`;
  box.innerHTML = h;
  if (keep) { const el = $(keep.id); if (el && !el.disabled) { el.value = keep.val; el.focus(); try { el.setSelectionRange(keep.a, keep.b); } catch (e) {} } }
}
function rsUnlocked(o) { const L = rsLockSet(), r = {}; for (const k in o) if (!L.has(k)) r[k] = o[k]; return r; }
function rsWireLR() {
  const box = $("rsLR");
  const commit = el => {
    const v = numParse(el.value), side = el.dataset.side, key = el.dataset.key;
    if (!Number.isFinite(v)) { el.value = numFmt(key, rsSideVals(side)[key]); flashBad(el); return; }
    if (Math.abs(v - rsSideVals(side)[key]) < 0.005) { el.value = numFmt(key, rsSideVals(side)[key]); return; }
    rsSetSideVals(side, { [key]: v });
  };
  box.addEventListener("focusin", e => { if (e.target.tagName === "INPUT") e.target.select(); });
  box.addEventListener("focusout", e => { if (e.target.tagName === "INPUT") commit(e.target); });
  box.addEventListener("keydown", e => {
    const el = e.target; if (el.tagName !== "INPUT") return;
    if (e.key === "Enter") { e.preventDefault(); commit(el); el.select(); }
    else if (e.key === "Escape") { e.preventDefault(); el.value = numFmt(el.dataset.key, rsSideVals(el.dataset.side)[el.dataset.key]); el.blur(); }
  });
  box.addEventListener("click", e => {
    const b = e.target.closest("button"), id = b ? b.id.slice(PFX.length) : "";
    if (id === "rsCopyLR") rsSetSideVals("right", rsUnlocked(rsSideVals("left")));
    else if (id === "rsCopyRL") rsSetSideVals("left", rsUnlocked(rsSideVals("right")));
    else if (id === "rsSwapLR") { const L = rsSideVals("left"), R = rsSideVals("right"); rsSetSideVals("left", rsUnlocked(R), { silent: true }); rsSetSideVals("right", rsUnlocked(L)); }
  });
}
function rsSyncPlacement() {
  const ind = rsLinkMode() === "independent";
  $("rsLinkMirror").setAttribute("aria-pressed", String(!ind));
  $("rsLinkIndep").setAttribute("aria-pressed", String(ind));
  if (!ind) $("rsLinkConfirm").hidden = true;
  const sideLbl = $("row_rsSide").querySelector("label");
  if (sideLbl) sideLbl.textContent = ind ? "Editing side" : "Side";
  $("rsSide").options[1].textContent = ind ? "Right rail" : "Right rail (mirrored)";
  const step = String(rsStepSize());
  for (const id of RS_PLACE_KEYS) { const sl = $(id + "_s"); if (sl.getAttribute("step") !== step) sl.setAttribute("step", step); }
  rsRenderLR();
}

/* ---- copy all saddle values as text ---- */
function rsSummaryText() {
  const ind = rsLinkMode() === "independent", lines = ["Rail saddle -- values (mm)", ""];
  lines.push(`Left / right: ${ind ? "independent values" : "mirror (right is the left mirrored)"}`);
  const block = (title, v) => [title,
    `  Post along rail (from anchor hole #${Math.round(+$("rsAnchor").value) || 1}): ${numFmt("rsPostY", v.rsPostY)}`,
    `  Post across rail (+ inboard): ${numFmt("rsPostX", v.rsPostX)}`,
    `  Body-hole height above rail top: ${numFmt("rsBodyZ", rsPerSection() ? +$("rsBodyZ").value : v.rsBodyZ)}`,
    `  Base follows post: ${v.rsBaseFollow ? "yes" : "no"}`,
    `  Base shift along rail: ${numFmt("rsBaseShiftY", v.rsBaseShiftY)}`];
  if (ind) lines.push(...block("Left rail", rsSideVals("left")), ...block("Right rail", rsSideVals("right")));
  else lines.push(...block(rsCurSide() === "left" ? "Left rail" : "Right rail (mirrored)", rsSideVals(rsCurSide())));
  for (const fsd of CONTROL_SCHEMA) {
    if (!fsd.rs || fsd.fs === "fsRsPlace") continue;
    const rows = [];
    for (const r of fsd.rows) {
      if (!r.id || !r.label || !CTL[r.id]) continue;
      const row = $("row_" + r.id); if (row && row.style.display === "none") continue;
      const el = $(r.id); let v;
      if (r.type === "chk") v = el.checked ? "yes" : "no";
      else if (r.type === "sel") v = el.options[el.selectedIndex].text;
      else if (NUM_TYPES.has(r.type)) v = numFmt(r.id, +el.value) + (UNIT_TXT[r.unit] ? " " + UNIT_TXT[r.unit] : "");
      else v = el.value === "" ? "--" : el.value;
      rows.push(`  ${r.label}: ${v}`);
    }
    if (fsd.fs === "fsRsBase") for (let i = 1; i <= +$("rsNotches").value; i++) rows.push(`  Notch ${i} at / wide / high: ${$(`rsNotch${i}Y`).value} / ${$(`rsNotch${i}W`).value} / ${$(`rsNotch${i}H`).value}`);
    if (rows.length) lines.push("", fsd.legend.replace("Rail saddle · ", ""), ...rows);
  }
  lines.push("", "Filament: " + $("material").options[$("material").selectedIndex].text + " · nozzle " + $("nozzle").value + " mm");
  lines.push("Mount tag: " + mountTagOf(readCfg()));
  return lines.join("\n");
}
function rsCopyValues() {
  const t = rsSummaryText(), btn = $("rsCopyBtn");
  const fallback = () => { $("rsCopyFb").hidden = false; const ta = $("rsCopyText"); ta.value = t; ta.focus(); ta.select(); };
  try {
    navigator.clipboard.writeText(t).then(() => {
      $("rsCopyFb").hidden = true; btn.textContent = "Copied";
      setTimeout(() => { btn.textContent = "Copy values"; }, 1600);
    }, fallback);
  } catch (e) { fallback(); }
}

/* ============================================================
   MEASURE MODE -- step-by-step entry in the order you measure (v0.4)
   ============================================================ */
let MW = null;
const MW_SIDE = { left: "Left rail", right: "Right rail" };
const mwId = s => PFX + s;
function mwHoleCount() { return Math.max(0, rsHoleCount(readCfg())); }
function mwOpen() {
  const ind = rsLinkMode() === "independent", cur = rsCurSide();
  const sides = ind ? [cur, cur === "left" ? "right" : "left"] : [cur];
  MW = { i: 0, sides, ref: "centre", frameD: Math.max(0.5, +$("rsHoleDOuter").value || 3),
    bodyD: Math.round((+$("rsPinD").value + 0.4) * 100) / 100,
    anchor: Math.round(+$("rsAnchor").value) || 1, doBase: !$("rsBaseFollow").checked, vals: {}, seeded: {}, opener: document.activeElement };
  for (const s of sides) { const v = rsSideVals(s); MW.vals[s] = { rsPostY: v.rsPostY, rsPostX: v.rsPostX, rsBodyZ: rsPerSection() ? +$("rsBodyZ").value : v.rsBodyZ, rsBaseShiftY: v.rsBaseShiftY }; }
  $("mwBack").hidden = false;
  mwRender();
}
function mwClose() { $("mwBack").hidden = true; const o = MW && MW.opener; MW = null; if (o && o.focus) o.focus(); }
function mwSteps() {
  const st = [{ k: "setup" }];
  for (const s of MW.sides) { st.push({ k: "rsPostY", s }, { k: "rsPostX", s }, { k: "rsBodyZ", s }); if (MW.doBase) st.push({ k: "rsBaseShiftY", s }); }
  st.push({ k: "review" });
  return st;
}
/* edge readings: near edge of the frame hole to near edge of the body hole (along), rail centreline to near edge of the body hole (across) */
function mwEdgeAdd(k) { return k === "rsPostY" ? MW.frameD / 2 + MW.bodyD / 2 : k === "rsPostX" ? MW.bodyD / 2 : 0; }
function mwToShown(k, c) { if (MW.ref !== "edge" || !mwEdgeAdd(k)) return c; const a = mwEdgeAdd(k); return c - (c < 0 ? -a : a); }
function mwToCentre(k, e) { if (MW.ref !== "edge" || !mwEdgeAdd(k)) return e; const a = mwEdgeAdd(k); return e + (e < 0 ? -a : a); }
function mwSketch(kind) {
  const hi = "var(--amber)", mu = "var(--muted)", rl = "var(--rule)", sg = "var(--signal)";
  const T = (x, y, t, a) => `<text x="${x}" y="${y}" fill="${mu}" font-family="IBM Plex Mono, monospace" font-size="9" text-anchor="${a || "start"}">${t}</text>`;
  if (kind === "rsBodyZ") {
    return `<svg viewBox="0 0 260 120" role="img" aria-label="Side view: height from the rail top to the end of the pin">
      <rect x="20" y="86" width="220" height="22" fill="${rl}"/>${T(26, 101, "FRAME RAIL")}
      <rect x="96" y="78" width="48" height="30" rx="2" fill="none" stroke="${mu}" stroke-width="1.2"/>
      <rect x="110" y="44" width="20" height="34" fill="none" stroke="${mu}" stroke-width="1.2"/>
      <rect x="115" y="20" width="10" height="24" fill="none" stroke="${mu}" stroke-width="1.2"/>
      <line x1="40" y1="86" x2="220" y2="86" stroke="${sg}" stroke-dasharray="3 3"/>
      <line x1="170" y1="20" x2="200" y2="20" stroke="${hi}" stroke-dasharray="3 3"/>
      <line x1="190" y1="22" x2="190" y2="84" stroke="${hi}" stroke-width="1.6"/>
      <path d="M186 28 190 21 194 28M186 78 190 85 194 78" fill="none" stroke="${hi}" stroke-width="1.6"/>
      ${T(198, 58, "height")}${T(44, 82, "rail top")}</svg>`;
  }
  // top view: rail runs left to right, front of the truck to the right, inboard downward
  const XS = [50, 72, 94], ai = Math.max(0, Math.min(2, ((MW && MW.anchor) || 1) - 1)), ax = XS[ai];
  const holes = XS.map((x, i) => `<circle cx="${x}" cy="60" r="4.5" fill="${i === ai ? "rgba(233,161,59,.35)" : "none"}" stroke="${i === ai ? hi : mu}" stroke-width="1.2"/>`).join("");
  const post = `<circle cx="176" cy="78" r="9" fill="none" stroke="${mu}" stroke-width="1.2"/><path d="M168 78h16M176 70v16" stroke="var(--text)" stroke-width="1"/>`;
  const base = `<rect x="${kind === "rsBaseShiftY" ? 118 : 150}" y="44" width="62" height="44" rx="1" fill="none" stroke="${kind === "rsBaseShiftY" ? hi : rl}" stroke-width="${kind === "rsBaseShiftY" ? 1.6 : 1}" stroke-dasharray="${kind === "rsBaseShiftY" ? "" : "4 3"}"/>`;
  let dim = "";
  if (kind === "rsPostY") dim = `<line x1="${ax}" y1="30" x2="176" y2="30" stroke="${hi}" stroke-width="1.6"/><path d="M${ax} 25v10M176 25v10" stroke="${hi}" stroke-width="1.6"/><line x1="176" y1="35" x2="176" y2="68" stroke="${hi}" stroke-dasharray="2 3"/><line x1="${ax}" y1="35" x2="${ax}" y2="54" stroke="${hi}" stroke-dasharray="2 3"/>${T((ax + 176) / 2, 24, "along", "middle")}`;
  if (kind === "rsPostX") dim = `<line x1="210" y1="60" x2="210" y2="78" stroke="${hi}" stroke-width="1.6"/><path d="M205 60h10M205 78h10" stroke="${hi}" stroke-width="1.6"/><line x1="186" y1="78" x2="205" y2="78" stroke="${hi}" stroke-dasharray="2 3"/>${T(218, 72, "across")}`;
  if (kind === "rsBaseShiftY") dim = `<line x1="149" y1="100" x2="176" y2="100" stroke="${hi}" stroke-width="1.6"/><path d="M149 95v10M176 95v10" stroke="${hi}" stroke-width="1.6"/>${T(162, 113, "shift", "middle")}`;
  if (kind === "setup") dim = `${T(50, 48, "#1", "middle")}${T(72, 48, "#2", "middle")}${T(94, 48, "#3", "middle")}${T(ax, 82, "anchor", "middle")}`;
  return `<svg viewBox="0 0 260 120" role="img" aria-label="Top view of the rail, the anchor hole and the body hole">
    <rect x="10" y="54" width="240" height="12" fill="${rl}"/>
    <line x1="10" y1="60" x2="250" y2="60" stroke="${sg}" stroke-dasharray="3 3" stroke-width=".8"/>
    ${kind !== "setup" ? base : ""}${holes}${kind !== "setup" ? post : ""}${dim}
    ${T(250, 14, "front →", "end")}${T(250, 114, "inboard ↓", "end")}</svg>`;
}
const MW_TXT = {
  rsPostY: { t: "Along the rail", c: "Measure along the rail from the centre of anchor hole #A to the centre of the body hole. + is toward the front of the truck, - toward the rear.",
    e: "Measure along the rail from the near edge of anchor hole #A to the near edge of the body hole. + is toward the front, - toward the rear." },
  rsPostX: { t: "Across the rail", c: "How far the body-hole centre sits from the rail's centreline. + is inboard (toward the chassis centre), - is outboard.",
    e: "From the rail's centreline to the near edge of the body hole. + is inboard, - is outboard." },
  rsBodyZ: { t: "Height", c: "From the top edge of the rail up to where the end of the pin should be." },
  rsBaseShiftY: { t: "Base position", c: "How far the base block slides along the rail from the post (or from the hole row if Base follows post is off). Same direction as Along." },
};
function mwRender() {
  const steps = mwSteps(); MW.i = Math.max(0, Math.min(MW.i, steps.length - 1));
  const step = steps[MW.i], n = steps.length, card = $("mwCard");
  let h = "", eyebrow = `Step ${MW.i + 1} of ${n}`;
  const nav = next => `<div class="mw-nav">${MW.i > 0 ? `<button type="button" class="mini ghost" id="${mwId("mwPrev")}">Back</button>` : `<span></span>`}${next}</div>`;
  if (step.k === "setup") {
    const hc = mwHoleCount();
    h += `<h2 id="${mwId("mwTitle")}">Anchor hole &amp; reference</h2><div class="mw-sketch">${mwSketch("setup")}</div>` +
      `<p class="mw-text">Pick the frame hole you'll measure from. Holes are numbered along the rail as set under Frame-rail holes.</p>` +
      `<div class="mw-grid">` +
      (hc > 0 ? `<label for="${mwId("mwAnchor")}">Anchor hole #</label><input type="number" id="${mwId("mwAnchor")}" min="1" max="${hc}" step="1" value="${Math.min(MW.anchor, hc)}">` :
        `<span class="mw-span">No rail holes are set, so Along is measured from the base's zero point.</span>`) +
      `<label for="${mwId("mwRef")}">Measuring</label><select id="${mwId("mwRef")}"><option value="centre"${MW.ref === "centre" ? " selected" : ""}>Hole centres</option><option value="edge"${MW.ref === "edge" ? " selected" : ""}>Hole edges</option></select>` +
      (MW.ref === "edge" ? `<label for="${mwId("mwFrameD")}">Frame hole Ø</label><span class="pfield"><input type="text" inputmode="decimal" id="${mwId("mwFrameD")}" value="${numFmt("rsPostY", MW.frameD)}"><span class="unit">mm</span></span>` +
        `<label for="${mwId("mwBodyD")}">Body hole Ø</label><span class="pfield"><input type="text" inputmode="decimal" id="${mwId("mwBodyD")}" value="${numFmt("rsPostY", MW.bodyD)}"><span class="unit">mm</span></span>` : "") +
      `</div><label class="sw mw-chk"><input type="checkbox" id="${mwId("mwDoBase")}"${MW.doBase ? " checked" : ""}> Also set the base position</label>` +
      (MW.ref === "edge" ? `<div class="mw-note">Edge readings are turned into centre-to-centre values using these diameters.</div>` : "") +
      nav(`<button type="button" class="mini primary" id="${mwId("mwNext")}">Next</button>`);
  } else if (step.k === "review") {
    eyebrow += " · Review";
    h += `<h2 id="${mwId("mwTitle")}">Check and apply</h2><p class="mw-text">These centre-to-centre values go into the placement controls. You can fine-tune them there afterwards.</p>` +
      `<div class="mw-review"><table><thead><tr><th scope="col"><span class="vh">Value (mm)</span></th>${MW.sides.map(s => `<th scope="col">${MW_SIDE[s].replace(" rail", "")}</th>`).join("")}</tr></thead><tbody>` +
      LR_ROWS.filter(([k]) => k !== "rsBaseShiftY" || MW.doBase).map(([k, lab]) => `<tr><th scope="row">${lab}</th>${MW.sides.map(s => `<td>${numFmt(k, MW.vals[s][k])}</td>`).join("")}</tr>`).join("") +
      `</tbody></table></div><div class="mw-note">Anchor hole #${mwHoleCount() > 0 ? MW.anchor : "--"}${MW.ref === "edge" ? " · measured from hole edges" : ""}</div>` +
      nav(`<button type="button" class="mini primary" id="${mwId("mwApply")}">Apply</button>`);
  } else {
    const k = step.k, s = step.s, txt = MW_TXT[k], edge = MW.ref === "edge" && mwEdgeAdd(k);
    const locked = rsIsLocked(k), perH = k === "rsBodyZ" && rsPerSection(), ro = locked || perH;
    // the second side starts from what was entered for the first side
    if (MW.sides.length > 1 && s === MW.sides[1] && !MW.seeded[k]) { MW.vals[s][k] = MW.vals[MW.sides[0]][k]; MW.seeded[k] = true; }
    eyebrow = `${MW_SIDE[s]} · ${eyebrow}`;
    h += `<h2 id="${mwId("mwTitle")}">${txt.t}</h2><div class="mw-sketch">${mwSketch(k)}</div>` +
      `<p class="mw-text">${(edge ? txt.e : txt.c).replace("#A", "#" + MW.anchor)}</p>` +
      `<div class="mw-field"><label for="${mwId("mwVal")}">${CTL[k].row.label}${edge ? " (edge)" : ""}</label><span class="pfield"><input type="text" inputmode="decimal" id="${mwId("mwVal")}" autocomplete="off" value="${numFmt(k, mwToShown(k, MW.vals[s][k]))}"${ro ? " disabled" : ""}><span class="unit">mm</span></span></div>` +
      `<div class="mw-note" id="${mwId("mwNote")}">${locked ? "Locked. Unlock it in the panel to change it here." : perH ? "Height is set by the post stack in Per-section mode." : edge ? `= <b>${numFmt(k, MW.vals[s][k])}</b> mm centre to centre` : ""}</div>` +
      nav(`<button type="button" class="mini primary" id="${mwId("mwNext")}">Next</button>`);
  }
  card.innerHTML = `<div class="mw-top"><span class="mw-eyebrow">${eyebrow}</span><button type="button" class="mw-x" id="${mwId("mwClose")}" aria-label="Close">×</button></div>${h}`;
  const first = ["mwVal", "mwAnchor", "mwRef", "mwApply", "mwNext"].map(x => $(x)).find(el => el && !el.disabled);
  if (first) first.focus();
  if (first && first.id === mwId("mwVal")) first.select();
}
function mwTake() {
  const step = mwSteps()[MW.i];
  if (step.k === "setup") {
    const a = $("mwAnchor"); if (a) MW.anchor = Math.max(1, Math.min(mwHoleCount(), Math.round(+a.value) || 1));
    MW.ref = $("mwRef").value; MW.doBase = $("mwDoBase").checked;
    for (const [id, key] of [["mwFrameD", "frameD"], ["mwBodyD", "bodyD"]]) {
      const el = $(id); if (!el) continue;
      const v = numParse(el.value); if (!(v > 0)) { flashBad(el); el.focus(); return false; } MW[key] = Math.round(v * 100) / 100;
    }
    return true;
  }
  if (step.k === "review") return true;
  const el = $("mwVal"); if (el.disabled) return true;
  const v = numParse(el.value); if (!Number.isFinite(v)) { flashBad(el); el.focus(); el.select(); return false; }
  MW.vals[step.s][step.k] = numClamp(step.k, mwToCentre(step.k, v)).v;
  return true;
}
function mwApply() {
  const prev = getState();
  if (mwHoleCount() > 0) numSet("rsAnchor", MW.anchor, { silent: true, force: true });
  for (const s of MW.sides) {
    const o = { rsPostY: MW.vals[s].rsPostY, rsPostX: MW.vals[s].rsPostX };
    if (!rsPerSection()) o.rsBodyZ = MW.vals[s].rsBodyZ;
    if (MW.doBase) o.rsBaseShiftY = MW.vals[s].rsBaseShiftY;
    rsSetSideVals(s, rsUnlocked(o), { silent: true });
  }
  mwClose(); update(); HOST.persistSoon();
  HOST.offerUndo("bodymount", "Measurements applied.", prev);
}
function mwWire() {
  const back = document.createElement("div");
  back.id = PFX + "mwBack"; back.className = "mw-back"; back.hidden = true;
  back.innerHTML = `<div class="mw-card" id="${PFX}mwCard" role="dialog" aria-modal="true" aria-labelledby="${PFX}mwTitle"></div>`;
  root().appendChild(back);
  const is = (el, s) => el && el.id === PFX + s;
  back.addEventListener("click", e => {
    if (e.target === back) { mwClose(); return; }
    const b = e.target.closest("button"); if (!b) return;
    if (is(b, "mwClose")) mwClose();
    else if (is(b, "mwPrev")) { mwTake(); MW.i--; mwRender(); }
    else if (is(b, "mwNext")) { if (mwTake()) { MW.i++; mwRender(); } }
    else if (is(b, "mwApply")) mwApply();
  });
  back.addEventListener("change", e => {
    if (is(e.target, "mwRef") || is(e.target, "mwDoBase")) { mwTake(); mwRender(); }
    else if (is(e.target, "mwAnchor")) { mwTake(); const sk = $("mwCard").querySelector(".mw-sketch"); if (sk) sk.innerHTML = mwSketch("setup"); }
  });
  back.addEventListener("input", e => {
    if (!is(e.target, "mwVal") || !MW) return;
    const step = mwSteps()[MW.i], v = numParse(e.target.value);
    if (MW.ref === "edge" && mwEdgeAdd(step.k) && Number.isFinite(v)) $("mwNote").innerHTML = `= <b>${numFmt(step.k, mwToCentre(step.k, v))}</b> mm centre to centre`;
  });
  back.addEventListener("keydown", e => {
    if (e.key === "Escape") { e.preventDefault(); mwClose(); return; }
    if (e.key === "Enter" && e.target.tagName === "INPUT" && e.target.type !== "checkbox") {
      e.preventDefault();
      const nb = $("mwNext"), ab = $("mwApply");
      if (nb) nb.click(); else if (ab) ab.click();
    }
    if (e.key === "Tab") { // keep focus inside the dialog
      const f = [...$("mwCard").querySelectorAll("button,input:not([disabled]),select")];
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
}
function rsWirePlacement() {
  rsWireLR(); mwWire();
  // Independent mode: the controls always show the side being edited, so switching sides swaps them
  $("rsSide").addEventListener("change", () => {
    if (rsLinkMode() !== "independent") return;
    for (const k of RS_PLACE_KEYS) { const a = $(k).value, b = $(RS_OTHER[k]).value; $(RS_OTHER[k]).value = a; numSet(k, +b, { silent: true, force: true }); }
    const a = $("rsBaseFollow").checked; $("rsBaseFollow").checked = $("rsOBaseFollow").checked; $("rsOBaseFollow").checked = a;
  });
  $("rsLinkIndep").addEventListener("click", () => {
    if (rsLinkMode() === "independent") return;
    for (const k of RS_PLACE_KEYS) $(RS_OTHER[k]).value = $(k).value;
    $("rsOBaseFollow").checked = $("rsBaseFollow").checked;
    $("rsLinkMode").value = "independent"; requestUpdate(); HOST.persistSoon();
  });
  $("rsLinkMirror").addEventListener("click", () => {
    if (rsLinkMode() === "mirror") return;
    const L = rsSideVals("left"), R = rsSideVals("right");
    const same = RS_PLACE_KEYS.every(k => Math.abs(L[k] - R[k]) < 0.005) && L.rsBaseFollow === R.rsBaseFollow;
    if (same) rsSetMirror(rsCurSide()); else { $("rsLinkConfirm").hidden = false; $("rsKeepL").focus(); }
  });
  $("rsKeepL").addEventListener("click", () => rsSetMirror("left"));
  $("rsKeepR").addEventListener("click", () => rsSetMirror("right"));
  $("rsKeepCancel").addEventListener("click", () => { $("rsLinkConfirm").hidden = true; });
  $("rsMeasureBtn").addEventListener("click", mwOpen);
  $("rsCopyBtn").addEventListener("click", rsCopyValues);
}

/* ============================================================
   PLAN VIEWS (v0.4)
   ============================================================ */
function drawPlan(P, asm) {
  const c = $("planc"), x = c.getContext("2d"), S = c.width;
  if (P.mountType === "railsaddle") { drawPlanRS(asm); return; }
  x.clearRect(0, 0, S, S);
  const bb = bboxOf(asm.pos);
  const span = Math.max(20, Math.max(bb.mx[0] - bb.mn[0], bb.mx[1] - bb.mn[1]) * 1.3);
  const k = (S / 2 - 14) / (span / 2), M = S / 2;
  const X = p => M + p[0] * k, Y = p => M - p[1] * k;
  x.strokeStyle = "#22323C"; x.lineWidth = 1;
  x.beginPath(); x.moveTo(0, M); x.lineTo(S, M); x.moveTo(M, 0); x.lineTo(M, S); x.stroke();
  const bossR = P.bossD / 2;
  x.strokeStyle = "#7A929E"; x.lineWidth = 1.4;
  if (P.mountType === "brace") {
    const halfL = P.braceLength / 2 * k, halfW = P.flangeSpacing / 2 * k;
    x.strokeRect(M - halfL, M - halfW - bossR * k, halfL * 2, halfW * 2 + bossR * 2 * k);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) { x.beginPath(); x.arc(M + sx * halfL, M + sy * halfW, bossR * k, 0, TAU); x.stroke(); }
    return;
  }
  if (P.mountType === "adjustable") {
    const hw = P.plateW / 2 * k, hl = P.plateL / 2 * k;
    x.strokeRect(M - hw, M - hl, hw * 2, hl * 2);
    const sl = Math.min(P.slotLen, P.plateW - 6) / 2 * k, sw = Math.min(P.slotWid, P.plateL - 4) / 2 * k;
    x.strokeStyle = "#35A7E0"; x.strokeRect(M - sl, M - sw, sl * 2, sw * 2);
  } else if (P.flange && P.mountType !== "adjustable") {
    for (const s of [-1, 1]) { x.beginPath(); x.arc(X([0, s * P.flangeSpacing / 2]), Y([0, s * P.flangeSpacing / 2]), bossR * k, 0, TAU); x.stroke(); }
  } else { x.beginPath(); x.arc(X([0, 0]), Y([0, 0]), bossR * k, 0, TAU); x.stroke(); }
  x.strokeStyle = "#35A7E0"; x.lineWidth = 1.6;
  x.beginPath(); x.moveTo(X([0, 0]), Y([0, 0])); x.lineTo(X([P.offX, P.offY]), Y([P.offX, P.offY])); x.stroke();
  const padR = (P.mountType === "lowprofile") ? P.padD / 2 : (P.mountType === "magnetic") ? Math.max(P.padD || 0, P.bossD, (P.magnetD / 2 + P.pocketClearance + 2.5) * 2) / 2 : (P.mountType === "velcro") ? P.vPadD / 2 : P.shaftD / 2;
  x.beginPath(); x.arc(X([P.offX, P.offY]), Y([P.offX, P.offY]), Math.max(2, padR * k), 0, TAU);
  x.fillStyle = "rgba(233,161,59,.18)"; x.fill(); x.strokeStyle = "#E9A13B"; x.stroke();
  x.fillStyle = "#DEE9EF"; x.beginPath(); x.arc(X([0, 0]), Y([0, 0]), 2.5, 0, TAU); x.fill();
}
function drawPlanRS(asm) {
  const D = asm.rs, m = asm.mirror;
  const c = $("planc"), x = c.getContext("2d"), S = c.width;
  x.clearRect(0, 0, S, S);
  const railT = D.railT;
  const xs = [D.xo, D.xi, D.px - D.rw / 2, D.px + D.rw / 2].map(v => v * m);
  const minX = Math.min(...xs) - 2.5, maxX = Math.max(...xs) + 5, minY = Math.min(D.y0, D.py - D.rd / 2) - 3, maxY = Math.max(D.y1, D.py + D.rd / 2) + 4;
  const span = Math.max(maxX - minX, maxY - minY, 16);
  const k = (S - 24) / span, cxm = (minX + maxX) / 2, cym = (minY + maxY) / 2;
  const X = v => S / 2 + (v * m - cxm) * k, Y = v => S / 2 - (v - cym) * k;
  x.fillStyle = "rgba(122,146,158,.16)";
  x.fillRect(Math.min(X(-railT / 2), X(railT / 2)), 0, Math.abs(X(railT / 2) - X(-railT / 2)), S);
  x.fillStyle = "#7A929E"; x.font = "600 17px IBM Plex Mono, monospace"; x.textAlign = "center";
  x.fillText("RAIL", X(0), 22);
  x.strokeStyle = "#7A929E"; x.lineWidth = 2;
  const bx0 = Math.min(X(D.xo), X(D.xi)), bx1 = Math.max(X(D.xo), X(D.xi));
  x.strokeRect(bx0, Y(D.y1), bx1 - bx0, Y(D.y0) - Y(D.y1));
  x.setLineDash([6, 5]); x.beginPath();
  for (const s of [-1, 1]) { x.moveTo(X(s * D.slotW / 2), Y(D.y0)); x.lineTo(X(s * D.slotW / 2), Y(D.y1)); }
  x.stroke(); x.setLineDash([]);
  for (const h of D.holes) {
    const hh = Math.max(3, D.Ro * 2 * k);
    if (h.skip) { x.setLineDash([4, 4]); x.strokeStyle = "rgba(53,167,224,.45)"; } else x.strokeStyle = "#35A7E0";
    x.lineWidth = 1.6; x.strokeRect(bx0, Y(h.y) - hh / 2, bx1 - bx0, hh); x.setLineDash([]);
    if (h.anchor) { x.fillStyle = "rgba(233,161,59,.55)"; x.fillRect(bx0, Y(h.y) - hh / 2, bx1 - bx0, hh); }
  }
  x.strokeStyle = "#E9A13B"; x.fillStyle = "rgba(233,161,59,.16)"; x.lineWidth = 2;
  if (!D.noRiser) {
    x.beginPath();
    if (D.rw === D.rd && D.rw && ($("rsRiserShape").value === "round")) x.arc(X(D.px), Y(D.py), D.rw / 2 * k, 0, TAU);
    else x.rect(Math.min(X(D.px - D.rw / 2), X(D.px + D.rw / 2)), Y(D.py + D.rd / 2), D.rw * k, D.rd * k);
    x.fill(); x.stroke();
  }
  x.beginPath(); x.arc(X(D.px), Y(D.py), D.pinR * k, 0, TAU); x.stroke();
  x.strokeStyle = "#DEE9EF"; x.lineWidth = 1.2; x.beginPath();
  x.moveTo(X(D.px) - 10, Y(D.py)); x.lineTo(X(D.px) + 10, Y(D.py)); x.moveTo(X(D.px), Y(D.py) - 10); x.lineTo(X(D.px), Y(D.py) + 10); x.stroke();
  x.strokeStyle = "#35A7E0"; x.fillStyle = "#35A7E0"; x.lineWidth = 1.2; x.font = "600 16px IBM Plex Mono, monospace";
  const dimX = Math.max(bx1, X(D.px) + D.rw / 2 * k) + 12;
  x.beginPath(); x.moveTo(dimX, Y(0)); x.lineTo(dimX, Y(D.py)); x.moveTo(dimX - 5, Y(0)); x.lineTo(dimX + 5, Y(0)); x.moveTo(dimX - 5, Y(D.py)); x.lineTo(dimX + 5, Y(D.py)); x.stroke();
  x.save(); x.translate(Math.min(dimX + 16, S - 8), (Y(0) + Y(D.py)) / 2); x.rotate(-Math.PI / 2); x.textAlign = "center"; x.fillText(D.py.toFixed(2), 0, 0); x.restore();
  const dimY = Math.min(Y(D.y0), Y(D.py - D.rd / 2)) + 18;
  if (Math.abs(D.px) > 0.05) { x.beginPath(); x.moveTo(X(0), dimY); x.lineTo(X(D.px), dimY); x.moveTo(X(0), dimY - 5); x.lineTo(X(0), dimY + 5); x.moveTo(X(D.px), dimY - 5); x.lineTo(X(D.px), dimY + 5); x.stroke(); }
  x.textAlign = "center"; x.fillText("↔ " + D.px.toFixed(2), (X(0) + X(D.px)) / 2, Math.min(S - 6, dimY + 20));
  x.fillStyle = "#7A929E"; x.font = "500 14px IBM Plex Mono, monospace"; x.textAlign = "left";
  x.fillText("front ↑", 8, S - 8);
  x.textAlign = "right"; x.fillText(m > 0 ? "inboard →" : "← inboard", S - 8, S - 8);
}

/* ============================================================
   UPDATE
   ============================================================ */
let lastAsm = null, lastCfg = null, upPending = false;
function requestUpdate() { if (upPending) return; upPending = true; requestAnimationFrame(() => { upPending = false; update(); }); }
function setNote(cls, t) { $("note").className = cls; $("note").textContent = t; }
function update() {
  syncControls();
  const cfg = readCfg(), P = paramsFromConfig(normalizeConfig(cfg));
  lastCfg = cfg;
  $("hudtype").textContent = P.mountType;
  $("planlbl").textContent = P.mountType === "railsaddle" ? "Plan · rail runs ↕ · front ↑" : "Plan view · top-down";
  const mat = MATERIALS[P.material];
  $("matNote").textContent = mat.note;
  $("tag").textContent = mountTagOf(cfg); $("tag").hidden = false; // v0.19.0: the app's tag chip

  if (P.mountType !== "brace" && P.mountType !== "railsaddle" && (P.offZ <= P.bossH + 0.5 && P.mountType !== "adjustable" || (P.mountType === "adjustable" && P.offZ <= P.plateT + 0.5))) {
    setNote("bad", "Body Z height must clear the boss/plate height, or the shaft collapses. Raise Body Z height.");
    return;
  }
  const asm = buildAssembly(P); lastAsm = asm;
  HOST.setMesh("bodymount", [{ pos: asm.pos, color: "#E9A13B" }].concat(asm.ghost ? [{ pos: asm.ghost, ghost: true }] : []), { place: null });
  drawPlan(P, asm);
  if (asm.rs) rsReadouts(asm.rs, P.rs);
  K.after(); // v0.19.0: the app's file-name line (files(true)), the Dimensions, the Assembly

  const vol = signedVolume(asm.pos);
  const shellFrac = 0.20 + (P.infill / 100) * 0.80;
  const mass = (vol / 1000) * mat.density * shellFrac;
  const bb = bboxOf(asm.pos);
  const height = bb.mx[2] - bb.mn[2];
  const foot = Math.max(bb.mx[0] - bb.mn[0], bb.mx[1] - bb.mn[1]);
  const shaftLines = (P.mountType === "railsaddle" ? P.rs.pinD : P.shaftD) / P.nozzle;
  const isPinType = (P.mountType === "post" || P.mountType === "adjustable" || P.mountType === "side");
  let padThick, padLabel;
  if (P.mountType === "railsaddle") { padThick = Math.min(asm.rs.outerTe, asm.rs.innerTe, P.rs.capT); padLabel = "Thinnest wall lines"; }
  else if (P.mountType === "brace") { padThick = P.bossH; padLabel = "Boss height lines"; }
  else if (P.mountType === "lowprofile") { padThick = P.padThickness; padLabel = "Pad lines"; }
  else if (P.mountType === "magnetic") { padThick = P.floorT; padLabel = "Magnet floor lines"; }
  else if (P.mountType === "velcro") { padThick = 1.6; padLabel = "Platform lines"; }
  else if (isPinType && P.groove) { padThick = P.shaftD - 2 * P.grooveDepth; padLabel = "Groove-root lines"; }
  else { padThick = P.shaftD; padLabel = "Shaft lines"; }
  const padLines = padThick / P.nozzle, minLines = 1.6 * mat.wallMul;
  $("mPadLinesLabel").textContent = padLabel;
  $("mMass").innerHTML = mass.toFixed(1) + '<span class="u">g</span>';
  $("mHeight").innerHTML = height.toFixed(1) + '<span class="u">mm</span>';
  $("mFoot").innerHTML = foot.toFixed(1) + '<span class="u">mm</span>';
  $("mLean").innerHTML = asm.leanDeg.toFixed(0) + '<span class="u">°</span>';
  $("mShaftLines").textContent = shaftLines.toFixed(1) + "×";
  $("mPadLines").textContent = padLines.toFixed(1) + "×";
  $("mTri").textContent = (asm.pos.length / 9).toLocaleString();
  $("mShaftLines").parentElement.className = "m" + (shaftLines < 1 ? " bad" : shaftLines < minLines ? " warn" : "");
  $("mPadLines").parentElement.className = "m" + (padLines < 1 ? " bad" : padLines < minLines ? " warn" : "");
  $("mLean").parentElement.className = "m" + (asm.leanDeg > 50 ? " bad" : asm.leanDeg > 32 ? " warn" : "");

  if (P.mountType === "railsaddle") {
    const is = (asm.issues || asm.rs.issues).slice();
    // v0.5: a tall, thin riser is hard to print and easy to snap
    const D = asm.rs, wMin = Math.min(D.rw, D.rd);
    if (!D.noRiser && wMin > 0 && D.riserH / wMin > 8) is.push({ cls: "warn", msg: `Tall, thin riser (${D.riserH.toFixed(1)} mm on ${P.rs.riserShape === "round" ? "Ø" : ""}${wMin.toFixed(1)}). It may snap or wobble while printing. Widen it, use a square riser, or print it lying down.` });
    railLine(is, P.rs, D); // v0.19.0 (D7): the Skid tab's rails against this slot
    const pick = is.find(i => i.cls === "bad") || is.find(i => i.cls === "warn") || is.find(i => i.cls === "");
    const parts = asm.copies > 1 ? ` Plate: ${asm.copies} parts (${mass.toFixed(1)}g total).` : "";
    if (pick) setNote(pick.cls, pick.msg + (is.length > 1 ? `  (+${is.length - 1} more note${is.length > 2 ? "s" : ""})` : ""));
    else setNote("", `Rail saddle, ${mat.label}, ${height.toFixed(1)}mm tall. Post ${numFmt("rsPostY", P.rs.postY)}mm from hole #${Math.round(P.rs.anchor)} along the rail, ${numFmt("rsPostX", P.rs.postX)}mm across; pin top ${asm.rs.bodyZ.toFixed(2)}mm above the rail.${parts}`);
    $("note").title = is.map(i => i.msg).join("\n");
    return;
  }
  $("note").title = "";
  let n = "", cls = "";
  if (asm.degenerate) { cls = "bad"; n = "Body position is basically on top of the chassis screw -- increase Body Z height (and/or X/Y) so the shaft has real length."; }
  else if (shaftLines < 1) { cls = "bad"; n = `Shaft is thinner than the ${P.nozzle}mm nozzle -- raise Shaft diameter or drop to a finer nozzle.`; }
  else if (asm.leanDeg > 50) { cls = "bad"; n = `${asm.leanDeg.toFixed(0)}° lean from vertical -- this print will need supports or a reoriented build plate. Consider reducing the X/Y offset relative to Z height.`; }
  else if (padLines < 1) { cls = "bad"; n = `Pad/plate thickness is thinner than the ${P.nozzle}mm nozzle -- raise it or drop to a finer nozzle.`; }
  else if (asm.leanDeg > 32) { cls = "warn"; n = `${asm.leanDeg.toFixed(0)}° lean from vertical -- printable, but check for overhang support in your slicer.`; }
  else if (shaftLines < minLines) { cls = "warn"; n = `Shaft is only ${shaftLines.toFixed(1)} nozzle lines thick for ${mat.label} -- consider raising it toward ${minLines.toFixed(1)}× for this material's toughness.`; }
  else if (padLines < minLines) { cls = "warn"; n = `Pad/plate is only ${padLines.toFixed(1)} nozzle lines thick for ${mat.label} -- consider raising it toward ${minLines.toFixed(1)}×.`; }
  else { const nm = (CTL.mountType.row.opts.find(o => o[0] === P.mountType) || [0, P.mountType])[1]; n = `${nm}, ${mat.label}, ${height.toFixed(1)}mm tall, ${mass.toFixed(1)}g est. Most bodies need 4-6 of these -- duplicate in your slicer.`; }
  setNote(cls, n);
}
function rsReadouts(D, R) {
  const f = x => x.toFixed(2);
  $("rsStackRead").innerHTML = `Base <b>${f(D.slotDepth + D.capT)}</b> · riser <b>${f(D.riserH)}</b> · pin <b>${f(R.pinH)}</b> · tip <b>${f(D.tipH)}</b><br>` +
    `Pin top <b>${f(D.bodyZ)}</b> above rail · part <b>${f(D.slotDepth + D.bodyZ)}</b> tall`;
  $("rsSlotRead").innerHTML = `Slot width <b>${D.slotW.toFixed(2)}</b> mm${R.slotManual ? " (manual)" : ` = ${R.railT} rail + ${R.slotClr} clearance`}`;
}

/* ============================================================
   FILES -- STL, design JSON, ZIP; import
   ============================================================ */
function current() { return lastAsm; }
function name(ext) { return appStem(readCfg(), lastAsm) + "." + (ext || "stl"); } // v0.19.0
function mtag() { return mountTagOf(readCfg()); }
function stlBytes(nm) { const b = new Uint8Array(buildSTLBuffer(lastAsm.pos)); b.set(new TextEncoder().encode(K.header(nm || name()).padEnd(80).slice(0, 80))); return b; } // v0.19.0: the core's writer, the app's header
/* v0.19.0: the tab's files: the STL (a pair or copies are one plate, one file), as on every folded-in tab */
function files(namesOnly) {
  if (!lastAsm) return []; // v0.19.0
  const nm = name("stl"); // v0.19.0
  return [{ name: nm, data: namesOnly ? null : stlBytes(nm), part: "railSaddle", kind: "part" }]; // v0.19.0
}
function bomLines() { return lastAsm ? railBom() : []; } // v0.19.0: parts, screws and clips (spec §6.2)
function exportFile(kind) { // v0.19.0: "zip" the tab's ZIP (the STL, BOM.txt, the design file); "stl" the STL alone
  if (!lastAsm) return null; // v0.19.0
  if (kind === "zip") { const nm = K.zip(files(false), bomLines(), readCfg().mountType === "brace" ? "Tie-brace" : "Rail saddle"); showIo("ok", `Saved ${nm}.`); return nm; } // v0.19.0
  const f = files(false)[0]; K.download(f.data, f.name, "model/stl"); showIo("ok", `Saved ${f.name}.`); return f.name; // v0.19.0
}
function showIo(cls, msg, notes) {
  const el = $("ioMsg");
  el.className = "hint iomsg " + (cls === "bad" ? "badTxt" : cls === "warn" ? "warnTxt" : "okTxt");
  el.innerHTML = `<span>${esc(msg)}</span>` + (notes && notes.length ? `<ul>${notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul>` : "");
}
const KIND_LABEL = { railsaddle: "rail saddle", brace: "tie-brace" };
async function importFile(file) {
  if (!file) return;
  if (!/\.json$/i.test(file.name) && file.type !== "application/json") { showIo("bad", "Only .json design files can be imported here."); return; }
  if (file.size > 5 * 1024 * 1024) { showIo("bad", `Couldn't read ${file.name}: that doesn't look like a design file.`); return; }
  let text; try { text = await file.text(); } catch (e) { showIo("bad", `Couldn't read ${file.name}.`); return; }
  importText(text, file.name);
}
function importText(text, label) {
  const p = parseDesign(text);
  if (p.err) { showIo("bad", `Couldn't read ${label}: ${p.err}`); return false; }
  const prev = getState();
  try {
    const res = applyState(p.raw, { keepUi: true });
    update(); HOST.persistSoon();
    const cfg = readCfg(), notes = res.notes.slice(), tag = mountTagOf(cfg);
    if (p.env && p.env.mountTag && p.env.mountTag !== tag) notes.push(`File says ${p.env.mountTag}; this build gives ${tag}. Check before printing.`);
    if (p.env && p.env.appVersion && verNewer(p.env.appVersion, BM_APP_VERSION)) notes.push(`Saved by a newer version (${p.env.appVersion}). Settings this version doesn't know were skipped.`);
    const kind = KIND_LABEL[cfg.mountType] || ((CTL.mountType.row.opts.find(o => o[0] === cfg.mountType) || [0, cfg.mountType])[1]).toLowerCase();
    const extra = cfg.mountType === "railsaddle" ? (cfg.rsExport === "pair" ? ", left + right pair" : cfg.rsExport === "custom" ? `, ${cfg.rsCount} copies` : `, ${cfg.rsSide} side`) : "";
    HOST.offerUndo("bodymount", `Loaded ${label}: ${kind}${extra} (${tag}).`, prev, notes);
    return true;
  } catch (e) {
    try { applyState(prev); update(); } catch (_) {}
    showIo("bad", `Couldn't load ${label}: ${e && e.message ? e.message : e}. Nothing was changed.`);
    return false;
  }
}
function verNewer(a, b) { const pa = String(a).split(".").map(Number), pb = String(b).split(".").map(Number); for (let i = 0; i < 3; i++) { if ((pa[i] || 0) > (pb[i] || 0)) return true; if ((pa[i] || 0) < (pb[i] || 0)) return false; } return false; }

/* ============================================================
   PRESETS, MODE, RESET
   ============================================================ */
function initPresets() {
  const sel = $("preset");
  presetOptions(); // v0.19.0: the presets of the open mount (the four saddles, or the tie-brace)
  sel.addEventListener("change", () => { const i = +sel.value; if (i >= 0) { const prev = getState(); applyPreset(PRESETS[i]); HOST.offerUndo("bodymount", `Loaded the preset ${PRESETS[i].name}.`, prev); } });
}
function applyPreset(p) { applyState(p.set, { merge: true }); update(); HOST.persistSoon(); }
let basicMode = false;
function setMode(basic) {
  basicMode = !!basic;
  root().classList.toggle("basic-mode", basicMode);
  K.setMode(!basicMode); // v0.19.0: every rs- pane (panel, dock, HUD)
  $("modeBasicBtn").classList.toggle("active", basicMode);
  $("modeAdvBtn").classList.toggle("active", !basicMode);
}
function doReset() {
  const prev = getState();
  const fc = freshConfig(); for (const k of Object.keys(BM_UI_DEFAULTS).concat(["_mode"])) delete fc[k]; // Reset keeps step, save settings and mode
  applyState(fc, { keepUi: true }); $("preset").value = 0;
  update(); HOST.persistSoon(); HOST.resetView(); presetOptions(); // v0.19.0: back on the saddle's presets
  HOST.offerUndo("bodymount", "Reset to Rail Saddle — Short Centred.", prev);
}

/* ============================================================
   WIRING + BOOT
   ============================================================ */
function wire() {
  for (const id of ALL_IDS) {
    const el = $(id); if (!el || el.type === "hidden") continue;
    el.addEventListener("input", () => { requestUpdate(); HOST.persistSoon(); });
    el.addEventListener("change", () => { requestUpdate(); HOST.persistSoon(); });
  }
  $("magnetPreset").addEventListener("change", () => {
    const v = $("magnetPreset").value;
    if (v !== "custom") { const [d, t] = MAGNET_PRESETS[v]; numSet("magnetD", d, { silent: true, force: true }); numSet("magnetT", t, { silent: true, force: true }); }
    update(); HOST.persistSoon();
  });
  const TYPE_OFFZ = { post: 25, adjustable: 22, side: 16, lowprofile: 10, magnetic: 8, velcro: 10 };
  $("mountType").addEventListener("change", () => { const t = $("mountType").value; if (TYPE_OFFZ[t] != null) numSet("offZ", TYPE_OFFZ[t], { silent: true, force: true }); update(); });
  $("mirrorX").addEventListener("click", () => { numSet("offX", -(+$("offX").value), { force: true }); });
  // v0.19.0: no unit converter (D5: the boxes take typed math)
  $("modeBasicBtn").addEventListener("click", () => { setMode(true); HOST.persistSoon(); });
  $("modeAdvBtn").addEventListener("click", () => { setMode(false); HOST.persistSoon(); });
  $("dl").addEventListener("click", () => exportFile("zip")); // v0.19.0: the tab's ZIP; STL only is in the ▾ (K.wire)
  $("resetBtn").addEventListener("click", doReset);
  // v0.19.0: Copy link (K.wire), Export / Import JSON and the drop are the shell's
  $("useSkidRails").addEventListener("click", useSkidRails); $("samePostHead").addEventListener("click", samePostHead); // v0.19.0 (D7, D8)
  rsWirePlacement();
}
/* state: a saved design (link payload) or null for the fresh page */
function boot(state) { // v0.19.0: inside the shell (src/shell/foldkit.js)
  buildPanel(); foldinPanel(); initPresets(); wire(); K.wire(); // v0.19.0
  if (state && looksLike(state)) { const r = applyState(state); presetOptions(); if (r.notes.length) showIo("warn", "The saved build had values this version adjusted.", r.notes); } // v0.19.0
  else { applyState(freshConfig()); $("preset").value = 0; }
  update(); K.boot(); K.after(); // v0.19.0
}
function shown() { HOST.resetView(); update(); }
function busy() { return !!upPending; }
function hasBodyMountKeys(o) { return looksLikeBodyMount(o); }

/* ============================================================
   v0.19.0 FOLD-IN -- the Body mounts tab's Rail saddle / Tie-brace panes
   ============================================================ */
const RS_KINDS = ["railsaddle", "brace"];
const looksLike = o => looksLikeBodyMount(o) && RS_KINDS.includes(o.mountType); // what this tab builds
// the standalone generator's other mount styles (D2): a file or link with one is refused, by name
const otherStyle = o => { if (!looksLikeBodyMount(o) || RS_KINDS.includes(o.mountType)) return null; const op = CTL.mountType.row.opts.find(x => x[0] === o.mountType); return op ? op[1] : String(o.mountType); };
const mountKind = () => (RS_KINDS.includes($("mountType").value) ? $("mountType").value : "railsaddle");
/* the panel, after buildPanel(): print settings hidden (D5), no converter, the mount style picked by the Mount switch, the
   tie-brace's own sections in Basic, the two bridges (D7, D8), and the shell's own pairing / "?" kept off these controls */
function foldinPanel() {
  $("fsConv").classList.add("rsHide"); // no unit converter (D5); hidden, not removed: syncControls() walks every section
  $("fsMaterial").setAttribute("data-hidden", "print");
  $("fsMount").classList.add("rsHide");
  ["fsBrace", "fsChassis"].forEach(id => $(id).classList.remove("adv"));
  const rail = $("row_rsRailT"); rail.insertAdjacentHTML("afterend", `<div class="row rsBridge" id="${PFX}row_useSkidRails"><span class="nlab"></span><div class="ctl"><button type="button" class="mini" id="${PFX}useSkidRails">Use the Skid tab's rails</button></div></div>`);
  const pin = $("row_rsPinD"); pin.insertAdjacentHTML("beforebegin", `<div class="row rsBridge adv" id="${PFX}row_samePostHead"><span class="nlab"></span><div class="ctl"><button type="button" class="mini" id="${PFX}samePostHead">Same head as the Post</button></div></div>`);
  $("useSkidRails").title = "Rail thickness from the Skid tab's Rail section. Undo puts it back.";
  $("samePostHead").title = "Riser Ø, pin Ø, clip-hole Ø and its distance from the top from the Post + block pane's body post, so one body fits either mount. Undo puts them back.";
  root().querySelectorAll('input[type="range"]').forEach(r => { r.dataset.paired = "own"; }); // every number already has its slider and typed field
  root().querySelectorAll('input[type="text"]').forEach(t => { t.dataset.paired = "own"; });
}
function presetOptions() {
  const sel = $("preset"), k = mountKind(), cur = sel.value;
  sel.innerHTML = "";
  const first = document.createElement("option"); first.value = -1; first.textContent = "— pick a preset —"; sel.appendChild(first);
  PRESETS.forEach((p, i) => { if (p.set.mountType !== k) return; const o = document.createElement("option"); o.value = i; o.textContent = p.name; o.title = p.desc; sel.appendChild(o); });
  sel.value = [...sel.options].some(o => o.value === cur) ? cur : "-1";
}
/* the Mount switch (main.js): Rail saddle or Tie-brace; each keeps its own values, only the mount style changes */
function setKind(k) {
  if (!RS_KINDS.includes(k) || $("mountType").value === k) return;
  $("mountType").value = k; presetOptions(); K.refit(); update(); K.persist();
}
/* D7: the Skid tab's rails (its Rail section) against this slot */
function skidRailT() { try { const t = +SkidApp.readP().railThk; return t > 0 ? t : null; } catch (_) { return null; } }
function railLine(is, R, D) {
  const t = skidRailT(); if (t == null || Math.abs(t - R.railT) < 0.005) return;
  is.push({ cls: "", msg: `The Skid tab's rails are ${+t.toFixed(2)} thick; this slot is ${D.slotW.toFixed(2)} (${(D.slotW - t).toFixed(2)} of slop). Use the Skid tab's rails sets the rail thickness here.` });
}
function useSkidRails() {
  const t = skidRailT(); if (t == null) { showIo("warn", "The Skid tab has no rail thickness yet."); return; }
  K.undoable(`Rail thickness set to the Skid tab's ${+t.toFixed(2)} mm.`, () => { numSet("rsRailT", t, { silent: true, force: true }); update(); });
  K.persist();
}
/* D8: the Post + block pane's post head (collar → riser, pin, clip hole), so one body fits either mount */
function samePostHead() {
  let P = null; try { P = BodyMountApp.getState().post; } catch (_) {}
  if (!P) { showIo("warn", "The Post + block pane has no post yet."); return; }
  const fromTop = P.pinLen + P.domeH - P.clipZ;
  K.undoable(`Riser Ø${P.collarD}, pin Ø${P.pinD}, clip hole Ø${P.clipD} ${+fromTop.toFixed(2)} from the top: the Post + block pane's post head.`, () => {
    numSet("rsRiserD", P.collarD, { silent: true, force: true }); numSet("rsPinD", P.pinD, { silent: true, force: true });
    numSet("rsClipD", P.clipD, { silent: true, force: true }); numSet("rsClipFromTop", fromTop, { silent: true, force: true });
    if ($("rsClip").value !== "hole") $("rsClip").value = "hole";
    update(); });
  K.persist();
}
/* D5: the app's file names: the standalone's stem without the material token (the tag never had it) */
function appStem(cfg, asm) {
  const mat = String(cfg.material || ""), s = fileStem(cfg, asm);
  if (!mat) return s;
  return cfg.mountType === "railsaddle" ? s.replace(new RegExp("_" + mat + "$"), "") : s.replace("_" + mat + "_", "_");
}
/* the app's screw sizes (HANDOFF §5): the clearance Ø gives the screw; stock lengths as the Post + block pane's */
const SCREW_OF = d => d < 2.45 ? "M2.5" : d < 3.6 ? "M3" : d < 4.6 ? "M4" : d < 5.6 ? "M5" : "M6";
const STOCK_LEN = [3, 4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 25, 30];
const stockBelow = L => STOCK_LEN.filter(s => s <= L + 1e-9).pop() || STOCK_LEN[0];
function railBom() {
  const cfg = readCfg(), P = paramsFromConfig(normalizeConfig(cfg)), f = files(true)[0], L = [];
  if (P.mountType === "brace") {
    L.push(`  Tie-brace ${mountTagOf(cfg)}: ${P.braceLength} long, bolts ${P.flangeSpacing} apart at each end`, `      ${f.name}  (print it flat, as exported)`);
    L.push(`  4 × ${SCREW_OF(P.holeD)} screws through the Ø${P.holeD} holes (${P.attach === "countersink" ? "flat head, countersunk" : "pan or button head"}), ${P.bossH} of boss under each head`);
    return L;
  }
  const D = lastAsm.rs, R = P.rs, n = lastAsm.copies, act = D.holes.filter(h => !h.skip).length;
  const part = R.exportMode === "pair" ? "left + right pair (one plate)" : n > 1 ? `${n} copies (one plate)` : `${R.side} rail`;
  L.push(`  Rail saddle ${mountTagOf(cfg)}: ${part}, pin top ${D.bodyZ.toFixed(2)} above the rail top`, `      ${f.name}  (print it slot down, as exported)`);
  if (act) {
    const len = D.outerTe + R.railT + D.innerTe - 0.5, scr = SCREW_OF(R.holeDOuter), st = stockBelow(len);
    L.push(`  ${act * n} × ${scr} × ${st} rail bolts (${act} per part): ${D.outerTe.toFixed(2)} outer wall + ${R.railT} rail + ${D.innerTe.toFixed(2)} inner wall − 0.5 = ${len.toFixed(2)}${R.nutTrap !== "none" ? `, ${R.nutTrap.toUpperCase().replace("25", "2.5")} nuts in the traps` : ""}`);
  }
  if (R.clip !== "none") L.push(`  ${n} × body clip (${R.clip === "hole" ? `Ø${R.clipD} cross hole` : "groove"}, ${R.clipFromTop} from the top)`);
  return L;
}
/* the shell's applyState: a link line, a design file, an Undo (none of the standalone's other mount styles) */
function shellApply(o) {
  if (!looksLike(o)) return false;
  const r = applyState(o, { keepUi: true }); presetOptions();
  if (K.booted()) { K.quiet(); K.refit(); update(); K.persist(); }
  return r;
}
