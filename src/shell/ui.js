/* ============================================================================
   UI pass v0.7.0 (UI_Dimensions_Controls_Themes_Spec.md): the shared layer
   every tab uses on top of its own UI code. Nothing here builds geometry or
   writes a design key: it pairs number boxes with sliders (§4), gives every
   option one "?" pop-up (§6), keeps print settings out of sight (§3), opens the
   Guide (§7) and the theme / font picker (§9). Dimensions are in dims.js (§5).
   Loaded after main.js; UI.init() runs at the end of Shell.init().
   ========================================================================== */
const UI = (() => {
  const U = {};
  const $s = id => document.getElementById(id);
  const PANES = ["sk-app", "sl-app", "bp-app", "rb-app", "fb-app", "ac-app", "bm-app", "bt-app", "so-app", "lk-app", "ge-app", "pl-app", "gr-app", "gx-app", "wt-app", "bk-app", "rs-app", "as-app"];
  const TAB_OF_PRE = { sk: "skid", sl: "slider", bp: "bumper", rb: "rearBumper", fb: "flatbed", ac: "accessories", bm: "bodyMount", bt: "batteryTray", so: "standoff", lk: "links", ge: "geometry", pl: "plate", gr: "gear", gx: "gearing", wt: "weight", bk: "bodyKit", rs: "railSaddle", as: "assembly" };
  const num = v => { const x = parseFloat(v); return isFinite(x) ? x : null; };
  const trimNum = v => String(+(+v).toFixed(4));

  /* ---------------- §3 print settings: hidden, with a debug-only escape hatch ---------------- */
  function printHatch() { try { if (/[?&]print=1\b/.test(location.search)) document.documentElement.classList.add("showPrint"); } catch (_) {} }

  /* ---------------- export menus (Skid: STL orientation, D5) ---------------- */
  function wireMenus() {
    document.querySelectorAll(".dlMenuBtn").forEach(b => {
      const box = b.parentElement.querySelector(".dlMenu"); if (!box) return;
      const close = () => { box.hidden = true; b.setAttribute("aria-expanded", "false"); };
      b.addEventListener("click", e => { e.stopPropagation(); box.hidden = !box.hidden; b.setAttribute("aria-expanded", String(!box.hidden)); });
      document.addEventListener("click", e => { if (!box.hidden && !box.contains(e.target) && e.target !== b) close(); });
      document.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
    });
  }

  /* ---------------- §4 every number: type it or slide it ---------------- */
  // Exempt: tools that never change the design (unit converters, the C-C target), table cells and list rows (no id)
  const EXEMPT = /^(sk-ucMm|sk-ucIn|sl-cvMM|sl-cvIN|sk-ccTarget|ac-ucMm|ac-ucIn|bt-railOOTO|lk-cvMM|lk-cvIN|pl-cvMM|pl-cvIN|so-cvMM|so-cvIN|gr-cvMM|gr-cvIN|gr-cvMod|gr-cvDP)$/;
  const fire = (el, type) => el.dispatchEvent(new Event(type, { bubbles: true }));
  // the app code sets .value directly (refresh, presets, Reset, Undo): mirror it into the partner without an event
  function watchValue(el, onSet) {
    const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
    Object.defineProperty(el, "value", { configurable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, v); try { onSet(); } catch (_) {} } });
  }
  // the partners follow at once (the slider tab reads a section's controls right after disabling them)
  function watchDisabled(el, partner) {
    const sync = () => { partner.forEach(p => { p.disabled = el.disabled; }); };
    const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "disabled");
    Object.defineProperty(el, "disabled", { configurable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, v); try { sync(); } catch (_) {} } });
    new MutationObserver(sync).observe(el, { attributes: true, attributeFilter: ["disabled"] }); sync();
  }
  function stepKeys(box, apply) {
    box.addEventListener("keydown", e => {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      if (!e.shiftKey && !e.altKey) return; // plain arrows: the browser's own step
      e.preventDefault();
      const st = num(box.step) || 1, k = e.shiftKey ? 10 : 0.1, cur = num(box.value) ?? num(box.placeholder) ?? 0;
      let v = cur + (e.key === "ArrowUp" ? 1 : -1) * st * k;
      if (box.min !== "") v = Math.max(+box.min, v); if (box.max !== "") v = Math.min(+box.max, v);
      apply(trimNum(v));
    });
  }
  function softRange(inp) {
    const lo = num(inp.getAttribute("data-smin")) ?? num(inp.min), hi = num(inp.getAttribute("data-smax")) ?? num(inp.max);
    if (lo !== null && hi !== null && hi > lo) return [lo, hi];
    const v = Math.abs(num(inp.value) ?? num(inp.placeholder) ?? 10);
    return [lo !== null ? lo : 0, hi !== null ? hi : Math.max(10, Math.ceil(v * 2))];
  }
  // a number box the app reads gets a slider in front of it
  function pairNumber(inp) {
    const st = num(inp.step), mn = num(inp.min), mx = num(inp.max);
    const isCount = st !== null && Number.isInteger(st) && st >= 1 && mn !== null && mx !== null && mx - mn <= 20;
    const wrap = document.createElement("span"); wrap.className = "nrPair" + (isCount ? " nrCount" : "");
    inp.parentNode.insertBefore(wrap, inp);
    if (isCount) { // counts: − / + stepper around the box (§4.2)
      const minus = document.createElement("button"), plus = document.createElement("button");
      minus.type = plus.type = "button"; minus.className = plus.className = "nrStep"; minus.textContent = "−"; plus.textContent = "+";
      minus.setAttribute("aria-label", "One less"); plus.setAttribute("aria-label", "One more"); minus.tabIndex = plus.tabIndex = -1;
      const bump = d => { if (inp.disabled) return; const v = Math.min(mx, Math.max(mn, (num(inp.value) ?? num(inp.placeholder) ?? mn) + d * st)); inp.value = trimNum(v); fire(inp, "input"); fire(inp, "change"); };
      minus.addEventListener("click", () => bump(-1)); plus.addEventListener("click", () => bump(1));
      wrap.append(minus, inp, plus); watchDisabled(inp, [minus, plus]); inp.dataset.paired = "count"; return;
    }
    const rng = document.createElement("input"); rng.type = "range"; rng.className = "nrRange"; rng.tabIndex = -1;
    let [lo, hi] = softRange(inp); rng.min = lo; rng.max = hi; rng.step = inp.step || "any";
    const rerange = () => { [lo, hi] = softRange(inp); rng.min = lo; rng.max = hi; rng.step = inp.step || "any"; };
    rng.setAttribute("aria-hidden", "true");
    wrap.append(rng, inp);
    let busy = false;
    const sync = () => { if (busy) return; const v = num(inp.value) ?? num(inp.placeholder); rng.value = v === null ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v));
      wrap.classList.toggle("past", v !== null && (v > hi + 1e-9 || v < lo - 1e-9)); wrap.classList.toggle("auto", inp.value === "" && v !== null); };
    rng.addEventListener("input", () => { busy = true; inp.value = rng.value; busy = false; wrap.classList.remove("past", "auto"); fire(inp, "input"); });
    rng.addEventListener("change", () => { fire(inp, "change"); });
    inp.addEventListener("input", sync); inp.addEventListener("change", sync);
    new MutationObserver(() => { rerange(); sync(); }).observe(inp, { attributes: true, attributeFilter: ["placeholder", "min", "max", "step"] });
    watchValue(inp, sync); watchDisabled(inp, [rng]); stepKeys(inp, v => { inp.value = v; fire(inp, "input"); fire(inp, "change"); });
    inp.dataset.paired = "range"; sync();
  }
  // a slider the app reads gets a typed box after it (its read-only value text stays, hidden, for the app to write to)
  function pairRange(rng) {
    const box = document.createElement("input"); box.type = "number"; box.className = "nrBox"; box.step = rng.step || "any"; box.min = rng.min; box.max = rng.max;
    box.setAttribute("aria-label", (rowLabel(rng) || "Value") + " (typed)");
    const val = rng.id && $s(rng.id + "V"); if (val) val.classList.add("nrHidden");
    rng.parentNode.insertBefore(box, rng.nextSibling);
    rng.classList.add("nrRange");
    const sync = () => { if (document.activeElement !== box) box.value = trimNum(rng.value); };
    box.addEventListener("change", () => { const v = num(box.value); if (v === null) return sync(); rng.value = String(v); fire(rng, "input"); fire(rng, "change"); sync(); });
    rng.addEventListener("input", sync); rng.addEventListener("change", sync);
    watchValue(rng, sync); watchDisabled(rng, [box]); stepKeys(box, v => { rng.value = v; fire(rng, "input"); fire(rng, "change"); sync(); });
    rng.dataset.paired = "box"; sync();
  }
  function rowLabel(el) { const row = el.closest(".row"); const l = row && row.querySelector("label"); return l ? l.textContent.replace(/\?$/, "").trim() : ""; }
  function enhance(root) {
    if (!root) return;
    root.querySelectorAll('input[type="number"]').forEach(inp => {
      if (inp.dataset.paired || inp.classList.contains("nrBox") || !inp.id || EXEMPT.test(inp.id) || inp.closest("table") || !inp.closest(".row") || inp.readOnly) return;
      if (inp.closest(".ctl") && inp.closest(".ctl").querySelector('input[type="range"]')) { inp.dataset.paired = "own"; return; } // already has its own slider (Slider height, Pitch)
      pairNumber(inp);
    });
    root.querySelectorAll('input[type="range"]').forEach(rng => {
      if (rng.dataset.paired || rng.classList.contains("nrRange") || !rng.id || !rng.closest(".row")) return;
      const ctl = rng.closest(".ctl"); if (ctl && ctl.querySelector('input[type="number"]')) { rng.dataset.paired = "own"; return; }
      pairRange(rng);
    });
  }
  // v0.12.0 (Release A): a tab that hasn't booted yet (src/shell/main.js) is paired and given its "?" when it boots, so the
  // controls are paired with the limits its boot sets (a count's − / + or a slider), as when every tab booted with the page
  const pending = id => typeof Shell !== "undefined" && !!Shell.lazyPending && Shell.lazyPending(TAB_OF_PRE[id.split("-")[0]]);
  const donePanes = new Set();
  function controlPane(id) { const root = $s(id); if (!root || donePanes.has("c" + id)) return; donePanes.add("c" + id); enhance(root);
    let t = 0; new MutationObserver(() => { clearTimeout(t); t = setTimeout(() => enhance(root), 0); }).observe(root, { childList: true, subtree: true }); }
  function initControls() { PANES.forEach(id => { if (!pending(id)) controlPane(id); }); }

  /* ---------------- §6 one "?" pop-up for every option ---------------- */
  let pop = null, openBtn = null, pinned = false;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const preOf = el => { const a = el.closest(".appPane"); return a ? a.id.split("-")[0] : ""; };
  function ctrlOf(btn) {
    if (btn.dataset.ctl) return $s(btn.dataset.ctl);
    if (btn.dataset.for) return $s(preOf(btn) + "-" + btn.dataset.for);
    const row = btn.closest(".row"); return row ? row.querySelector("input:not(.nrRange):not(.nrBox),select") : null;
  }
  function defaultOf(pre, key) {
    try {
      if (pre === "sk") return SkidApp.core.DEFAULTS[key];
      if (pre === "bt") return key === "railOOTO" ? BatteryTrayApp.core.DEFAULTS.railSpacing + BatteryTrayApp.core.DEFAULTS.holeDia : BatteryTrayApp.core.DEFAULTS[key]; // v0.9.0
      if (pre === "bm") { const c = BodyMountApp.core; return key in c.MOUNT_DEFAULTS ? c.MOUNT_DEFAULTS[key] : key in c.POST_DEFAULTS ? c.POST_DEFAULTS[key] : ({ count: 4, tabT: 2, fitK: 4, overall: 61.85 })[key]; } // v0.8.0
      if (pre === "rb" || pre === "bp") { const A = pre === "rb" ? RearBumperApp : BumperApp, f = A.freshDefaults && A.freshDefaults(); if (f && key in f) return f[key]; } // v0.17.0: the rear opens at the Rear step; v0.41.0: the front on the standard rails
      if (pre === "bp" || pre === "rb") { const c = BumperApp.core; return key in c.BS_DEFAULTS ? c.BS_DEFAULTS[key] : key in c.BP_DEFAULTS ? c.BP_DEFAULTS[key] : c.BP_UI_DEFAULTS && c.BP_UI_DEFAULTS[key]; }
    } catch (_) {}
    return undefined;
  }
  function metaLine(btn) {
    const el = ctrlOf(btn); if (!el) return "";
    const pre = preOf(btn), key = el.id ? el.id.replace(/^[a-z]{2}-/, "") : "", bits = [];
    const unit = (() => { const u = el.closest(".ctl") && el.closest(".ctl").querySelector(".unit"); return u ? u.textContent.trim() : ""; })();
    if (el.type === "number" || el.type === "range") {
      if (el.min !== "" && el.max !== "") bits.push(`${el.min}–${el.max}${unit ? " " + unit : ""}`);
      if (el.step && el.step !== "any") bits.push(`step ${el.step}`);
    }
    if (el.placeholder && /auto/i.test(el.placeholder + (el.closest(".row") ? el.closest(".row").textContent : ""))) bits.push("blank = Auto");
    const d = defaultOf(pre, key);
    if (d !== undefined && d !== null && d !== "" && typeof d !== "object") {
      let dt = d; if (el.tagName === "SELECT") { const o = [...el.options].find(o => o.value === String(d)); if (o) dt = o.textContent.trim(); }
      if (typeof d === "boolean") dt = d ? "on" : "off";
      bits.push(`default ${dt}${typeof d === "number" && unit ? " " + unit : ""}`);
    }
    return bits.join(" · ");
  }
  /* v0.14.0 (Release C): short tooltips. Hovering or tabbing to a "?" shows the first sentence (two when the first is very
     short) and the range line; clicking the "?" pins the whole text. Nothing is cut from the text itself. */
  const NOT_END = /(?:\be\.g|\bi\.e|\bvs|\bapprox|\bincl|\bno|\bmin|\bmax|\bSt)\.$/i;
  function splitTip(t) {
    t = String(t || "").trim(); const re = /[.!?](?=\s+["“(]?[A-Z0-9Ø])/g; let m, cut = -1;
    while ((m = re.exec(t))) { const head = t.slice(0, m.index + 1); if (NOT_END.test(head)) continue; cut = m.index + 1; if (head.length >= 40) break; }
    return cut < 0 || cut >= t.length - 1 ? { short: t, more: false } : { short: t.slice(0, cut), more: true };
  }
  U.splitTip = splitTip;
  function tipBody(btn, brief) {
    const pre = preOf(btn);
    if (pre === "sk" && btn.dataset.for && SkidApp.tipHTML) { // the skid's own structured tips (measures / affects / per option)
      const h = SkidApp.tipHTML(btn); if (!brief) return h;
      const d = document.createElement("div"); d.innerHTML = h; const sp = d.querySelector(".tipGrid span"), off = d.querySelector(".tipOff");
      const sh = splitTip(sp ? sp.textContent : d.textContent);
      return `<div class="tipTx">${esc(sh.short)}</div>` + (off ? off.outerHTML : "") + `<div class="tipMore">Click ? for more.</div>`;
    }
    const el = ctrlOf(btn), key = el && el.id ? el.id.replace(/^[a-z]{2}-/, "") : null;
    let text = btn.getAttribute("data-tip") || (key && TIP_TEXT(pre, key)) || "";
    const meta = metaLine(btn), sh = brief ? splitTip(text) : { short: text, more: false };
    // v0.31.0 (Unslop D3): a tip cut to ~160 characters points to its Guide section when pinned
    const g = !brief && btn.dataset.guide && typeof Guide !== "undefined" ? `<button type="button" class="tipGuide" data-g="${esc(btn.dataset.guide)}">More in the Guide</button>` : "";
    return `<div class="tipTx">${esc(sh.short || rowLabel(btn) || "")}</div>` + (meta ? `<div class="tipMeta">${esc(meta)}</div>` : "") + (sh.more ? `<div class="tipMore">Click ? for more.</div>` : "") + g;
  }
  function place(btn) {
    const r = btn.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
    let x = r.right + 8, y = r.top - 6;
    if (x + pw > innerWidth - 8) x = Math.max(8, r.left - pw - 8);
    if (y + ph > innerHeight - 8) y = Math.max(8, innerHeight - ph - 8);
    pop.style.left = x + "px"; pop.style.top = y + "px";
  }
  function open(btn, pin) {
    if (openBtn && openBtn !== btn) openBtn.setAttribute("aria-expanded", "false");
    pop.innerHTML = tipBody(btn, !pin); pop.classList.add("show"); openBtn = btn; pinned = !!pin;
    btn.setAttribute("aria-expanded", "true"); place(btn);
  }
  function close() { if (openBtn) openBtn.setAttribute("aria-expanded", "false"); openBtn = null; pinned = false; if (pop) pop.classList.remove("show"); }
  // every visible control row without a "?" gets one (the text comes from tips.js, keyed by the control id)
  const FOLD_PANES = ["so-app", "lk-app", "pl-app", "gr-app"];
  function addTips(root) {
    root.querySelectorAll(".row").forEach(row => {
      if (row.querySelector(".qtip") || row.closest("table")) return;
      let el = row.querySelector("input[id]:not(.nrRange):not(.nrBox),select[id]");
      // v0.10.0: the folded-in standalones (Standoff, Links, Plate) also put a slider alone in its row, or the label's row
      // just above its select: those get a "?" too
      if (!el && FOLD_PANES.includes(root.id)) { const nx = row.nextElementSibling; el = row.querySelector("input[type=range][id]") || (nx && nx.matches("select[id],input[id]") ? nx : null); }
      if (!el) return;
      const lab = row.querySelector("label"); if (!lab) return;
      const b = document.createElement("button"); b.type = "button"; b.className = "qtip"; b.textContent = "?"; b.dataset.ctl = el.id; b.dataset.auto = "1";
      b.setAttribute("aria-label", "About this option");
      if (lab.classList.contains("sw") || lab.contains(el)) lab.after(b); else lab.append(b);
    });
  }
  function initTips() {
    pop = document.createElement("div"); pop.id = "qtipPop"; pop.className = "uiTip"; pop.setAttribute("role", "tooltip"); document.body.appendChild(pop);
    pop.addEventListener("click", e => { const g = e.target.closest && e.target.closest(".tipGuide"); if (!g) return; e.preventDefault(); const sec = g.dataset.g; close(); Guide.open(sec); });
    const tipOf = e => e.target && e.target.closest && e.target.closest(".qtip");
    const fix = b => { b.tabIndex = 0; b.setAttribute("aria-describedby", "qtipPop"); };
    // capture phase: the tabs' own tip handlers (skid, slider, bumper, assembly) still run, but their pop-ups are hidden in CSS
    document.addEventListener("mouseover", e => { const b = tipOf(e); if (b && !pinned) { fix(b); open(b, false); } }, true);
    document.addEventListener("mouseout", e => { const b = tipOf(e); if (b && !pinned && openBtn === b) close(); }, true);
    document.addEventListener("focusin", e => { const b = tipOf(e); if (b && !pinned) open(b, false); }, true);
    document.addEventListener("focusout", e => { const b = tipOf(e); if (b && !pinned && openBtn === b) close(); }, true);
    document.addEventListener("click", e => { const b = tipOf(e);
      if (b) { e.preventDefault(); if (openBtn === b && pinned) close(); else { fix(b); open(b, true); } return; }
      if (pinned && !pop.contains(e.target)) close(); }, true);
    document.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
    window.addEventListener("resize", () => { if (openBtn) place(openBtn); });
    document.addEventListener("scroll", () => { if (openBtn) place(openBtn); }, true);
    tipPane = id => { const root = $s(id); if (!root || donePanes.has("t" + id)) return; donePanes.add("t" + id); addTips(root); root.querySelectorAll(".qtip").forEach(fix);
      let t = 0; new MutationObserver(() => { clearTimeout(t); t = setTimeout(() => { addTips(root); root.querySelectorAll(".qtip").forEach(fix); }, 0); }).observe(root, { childList: true, subtree: true }); };
    PANES.forEach(id => { if (!pending(id)) tipPane(id); });
  }
  let tipPane = null, uiReady = false;
  // v0.12.0: called by the shell right after a tab boots late
  U.paneBooted = id => { if (!uiReady) return; controlPane(id); if (tipPane) tipPane(id); };
  const TIP_TEXT = (pre, key) => { const T = (typeof TIPS_UI !== "undefined") ? TIPS_UI : {}; return T[pre + "-" + key] || (pre === "rb" && T["bp-" + key]) || T["*-" + key] || ""; };

  /* ---------------- focus a control (dims, guide links) ---------------- */
  U.focusControl = (id) => {
    const el = $s(id); if (!el) return false;
    const pre = id.split("-")[0], tab = TAB_OF_PRE[pre];
    if (tab && Shell._test.getTab() !== tab) Shell._test.setTab(tab);
    const pane = el.closest(".appPane");
    if (el.closest(".adv") && pane && pane.classList.contains("basic-mode")) { // show Advanced rows
      if (typeof TabKit !== "undefined") TabKit.setMode("advanced"); // v0.13.0: Advanced is one switch for the whole app
    }
    let fs = el.closest("fieldset");
    while (fs) { if (fs.classList.contains("collapsed")) { const b = fs.querySelector(":scope > legend .secbtn") || fs.querySelector(":scope > legend"); if (b) b.click(); fs.classList.remove("collapsed"); } fs = fs.parentElement && fs.parentElement.closest("fieldset"); }
    const row = el.closest(".row") || el; row.scrollIntoView({ block: "center" });
    setTimeout(() => { try { if (!el.disabled) el.focus({ preventScroll: true }); } catch (_) {} }, 60);
    row.classList.add("uiFlash"); setTimeout(() => row.classList.remove("uiFlash"), 1400);
    return true;
  };

  U.enhance = enhance;
  U.init = () => {
    printHatch(); wireMenus(); initControls(); initTips(); uiReady = true;
    if (typeof Dims !== "undefined") Dims.init();
    if (typeof Handles !== "undefined") Handles.init(); // v0.39.0
    if (typeof Guide !== "undefined") Guide.init();
    if (typeof Theme !== "undefined") Theme.initPicker();
  };
  U._test = { metaLine, tipBody, ctrlOf };
  return U;
})();
