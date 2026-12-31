/* TabKit (v0.13.0, Release B): what every design tab shares, owned by the shell instead of each tab.
   1. One Basic / Advanced switch for the whole app (the shell header). It is a viewing preference: kept in this browser
      (localStorage "rssd.mode", default Basic), applied to every tab when it boots, after a link or a file loads, and when
      it is changed. A tab's own switch (now hidden) still works: it moves the whole app.
   2. One dock layout on every tab: [status] [note] … Reset · Export ▾ · File ▾. The tab's buttons are moved, not rebuilt
      (same ids, same listeners): the main export stays a button, every other export goes in its ▾ menu, and the link /
      design-file buttons go in File ▾.
   3. The status chip: Ready to print / Check N warnings / Fix N problems (v0.29.0), from the tab's own note and checks.
   Nothing here touches a design: no key, tag, file name or byte changes. */
/* v0.31.0 (Unslop_Look_and_Words_Spec.md D1): every tab's dock note is one line in one shape, the part summary:
   "Part · main size · main option · hardware", sentence case, no full stop. Status words, build times and instructions
   don't go here (the status chip, nothing, and the purpose line or a tip carry them). */
function dockNote(parts) {
  const s = parts.filter(p => p !== null && p !== undefined && String(p).trim() !== "").map(p => String(p).trim().replace(/\.$/, "")).join(" · ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}
const TabKit = (() => {
  "use strict";
  const K = {};
  const $s = id => document.getElementById(id);
  const TABS = [
    { key: "skid", pre: "sk", app: () => SkidApp, set: (A, adv) => A.setMode(adv) },
    { key: "slider", pre: "sl", app: () => SliderApp, set: (A, adv) => A.setMode(!adv) }, // the slider's setMode takes "basic"
    { key: "bumper", pre: "bp", app: () => BumperApp, set: (A, adv) => A.setMode(adv) },
    { key: "rearBumper", pre: "rb", app: () => RearBumperApp, set: (A, adv) => A.setMode(adv) },
    { key: "flatbed", pre: "fb", app: () => FlatbedApp, set: (A, adv) => A.setMode(adv) }, // v0.18.0: Basic = choosing the truck and the bed
    { key: "accessories", pre: "ac", app: () => AccessoryApp, set: null }, // no Basic rows
    { key: "bodyMount", pre: "bm", app: () => BodyMountApp, set: (A, adv) => A.setMode(adv) },
    { key: "batteryTray", pre: "bt", app: () => BatteryTrayApp, set: (A, adv) => A.setMode(adv) },
    { key: "standoff", pre: "so", app: () => StandoffApp, set: (A, adv) => A.setMode(adv) },
    { key: "links", pre: "lk", app: () => LinksApp, set: (A, adv) => A.setMode(adv) },
    { key: "geometry", pre: "ge", app: () => GeometryApp, set: (A, adv) => A.setMode(adv) }, // v0.16.0: Basic = its Simple view, Advanced = Full
    { key: "plate", pre: "pl", app: () => PlateApp, set: (A, adv) => A.setMode(adv) },
    { key: "gear", pre: "gr", app: () => GearApp, set: (A, adv) => A.setMode(adv) },
    { key: "gearing", pre: "gx", app: () => GearingApp, set: (A, adv) => A.setMode(adv) }, // v0.66.0
    { key: "weight", pre: "wt", app: () => WeightApp, set: (A, adv) => A.setMode(adv) },
    { key: "bodyKit", pre: "bk", app: () => BodyKitApp, set: (A, adv) => A.setMode(adv) }, // v0.70.0
    { key: "railSaddle", pre: "rs", app: () => RailSaddleApp, set: (A, adv) => A.setMode(adv) } // v0.19.0: the Body mounts tab's Rail saddle / Tie-brace panes
  ];
  const BY_KEY = Object.fromEntries(TABS.map(t => [t.key, t])), BY_PRE = Object.fromEntries(TABS.map(t => [t.pre, t]));
  K.TABS = TABS;
  const store = { get: k => { try { return localStorage.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} } };
  const booted = key => !(typeof Shell !== "undefined" && Shell.lazyPending && Shell.lazyPending(key));

  /* ---------------- 1. one Basic / Advanced switch ---------------- */
  let mode = store.get("rssd.mode") === "advanced" ? "advanced" : "basic", applying = 0;
  K.mode = () => mode;
  K.isAdv = () => mode === "advanced";
  function applyTo(key) {
    const t = BY_KEY[key]; if (!t || !t.set || !booted(key)) return;
    applying++; try { t.set(t.app(), mode === "advanced"); } catch (e) { console.warn("TabKit mode", key, e); } finally { applying--; }
  }
  K.applyTo = applyTo;
  K.reapply = () => TABS.forEach(t => applyTo(t.key));
  function syncSwitch() {
    const sw = $s("modeSwAll"); if (!sw) return;
    sw.querySelectorAll("button").forEach(b => { const on = b.dataset.mode === mode; b.classList.toggle("active", on); b.setAttribute("aria-pressed", String(on)); });
    document.body.classList.toggle("tkAdvanced", mode === "advanced");
  }
  K.setMode = m => {
    m = m === "advanced" || m === true ? "advanced" : "basic";
    const changed = m !== mode; mode = m; store.set("rssd.mode", m); syncSwitch(); K.reapply();
    if (changed && typeof Shell !== "undefined" && Shell.persistQuiet) Shell.persistQuiet();
    return mode;
  };
  // a tab's own (hidden) switch, clicked by code or a test, moves the whole app
  const TAB_SWITCH = /^(\w\w)-mode(Basic|Adv)(Btn)?$/;
  function forwardTabSwitch(e) {
    if (applying) return;
    const b = e.target && e.target.closest && e.target.closest("button"); const m = b && b.id && b.id.match(TAB_SWITCH); if (!m || !BY_PRE[m[1]]) return;
    const want = m[2] === "Adv" ? "advanced" : "basic"; setTimeout(() => K.setMode(want), 0);
  }

  /* ---------------- 2. one dock layout ---------------- */
  const FILE_RE = /-(saveLink|mountLink|mountsFile|exportJson|importJson)$/;
  const isFileItem = b => FILE_RE.test(b.id || "") || b.dataset.act === "json";
  function menu(label, title, cls) {
    const wrap = document.createElement("span"); wrap.className = "dlMenuWrap tkMenuWrap " + (cls || "");
    const btn = document.createElement("button"); btn.type = "button"; btn.className = "dlMenuBtn tkMenuBtn"; btn.textContent = label; btn.title = title;
    btn.setAttribute("aria-haspopup", "true"); btn.setAttribute("aria-expanded", "false");
    const box = document.createElement("div"); box.className = "dlMenu tkMenu"; box.hidden = true; box.setAttribute("role", "menu");
    wrap.append(btn, box); wire(btn, box); return { wrap, btn, box };
  }
  function wire(btn, box) {
    const close = () => { if (box.hidden) return; box.hidden = true; btn.setAttribute("aria-expanded", "false"); };
    btn.addEventListener("click", e => { e.stopPropagation(); const open = box.hidden;
      document.querySelectorAll(".tkMenu").forEach(m => { if (m !== box) m.hidden = true; }); box.hidden = !open; btn.setAttribute("aria-expanded", String(open)); });
    box.addEventListener("click", e => { if (e.target.closest("button") && !e.target.closest(".tkKeepOpen")) setTimeout(close, 0); });
    document.addEventListener("click", e => { if (!box.contains(e.target) && e.target !== btn) close(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
  }
  const laidOut = new Set();
  K.layoutDock = pre => {
    if (laidOut.has(pre)) return; const foot = $s(pre + "-foot"); if (!foot) return; laidOut.add(pre);
    foot.classList.add("tkFoot");
    const reset = $s(pre + "-resetBtn") || $s(pre + "-reset"), primary = $s(pre + "-dl");
    const expItems = [], fileItems = [];
    // buttons in the foot other than Reset and the main export (and the skid's own ▾ menu, which stays)
    [...foot.querySelectorAll(":scope > button")].forEach(b => { if (b !== reset && b !== primary) (isFileItem(b) ? fileItems : expItems).push(b); });
    // the rows under the foot (extra exports, the link / design-file buttons) move whole, so they keep their ids and every
    // "#xx-links button[…]" still finds its button: a row of link / design-file buttons goes in File ▾, any other in Export ▾
    [pre + "-subfoot", pre + "-links", pre + "-io"].map($s).filter(Boolean).forEach(row => {
      const bs = [...row.querySelectorAll("button")]; row.classList.add("tkRow");
      ((bs.length && bs.every(isFileItem)) ? fileItems : expItems).push(row);
    });
    // the status chip, first in the row
    const chip = document.createElement("button"); chip.type = "button"; chip.id = pre + "-status"; chip.className = "tkChip ok"; chip.title = "This part's checks";
    chip.innerHTML = '<span class="tkIc" aria-hidden="true">✓</span><span class="tkTx">Ready to print</span>';
    foot.insertBefore(chip, foot.firstChild);
    if (reset) reset.classList.add("tkQuiet");
    // Export ▾: the main export and a menu of the rest (the skid already has its ▾ with the STL orientation: the rest joins it)
    const own = foot.querySelector(".dlMenuWrap:not(.tkMenuWrap) .dlMenu");
    if (expItems.length) {
      if (own) { const h = document.createElement("div"); h.className = "tkMenuHead"; h.textContent = "Other exports"; own.insertBefore(h, own.firstChild); expItems.slice().reverse().forEach(b => own.insertBefore(b, h.nextSibling)); }
      else { const m = menu("▾", "More exports", "tkExp"); expItems.forEach(b => m.box.appendChild(b)); if (primary) primary.after(m.wrap); else foot.appendChild(m.wrap); }
    }
    if (primary) primary.classList.add("tkPrimary");
    // File ▾: link and design files
    if (fileItems.length) { const m = menu("File ▾", "Link, design files and mounts", "tkFile"); fileItems.forEach(b => m.box.appendChild(b)); foot.appendChild(m.wrap); }
    // status: from the tab's note (bad / warn) and its list of checks
    const note = $s(pre + "-note"), checks = $s(pre + "-checks");
    const refresh = () => status(pre, chip, note, checks);
    const mo = new MutationObserver(refresh);
    if (note) mo.observe(note, { attributes: true, attributeFilter: ["class"], childList: true, characterData: true, subtree: true });
    if (checks) mo.observe(checks, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    chip.addEventListener("click", () => { const t = checks && checks.children.length ? checks : note; if (!t) return; t.scrollIntoView({ block: "nearest" }); t.classList.add("uiFlash"); setTimeout(() => t.classList.remove("uiFlash"), 1400); });
    refresh();
  };
  function status(pre, chip, note, checks) {
    const nb = checks ? checks.querySelectorAll(".chk.bad").length : 0, nw = checks ? checks.querySelectorAll(".chk.warn").length : 0;
    const nc = note ? note.className : "", lvl = nb || /\bbad\b/.test(nc) ? "bad" : nw || /\bwarn\b/.test(nc) ? "warn" : "ok";
    const n = lvl === "bad" ? nb : lvl === "warn" ? nw : 0;
    // v0.29.0 (UX copy D5): the chip says what to do and how many
    const many = (w, k) => (n > 1 ? `${n} ${w}s` : n === 1 ? `1 ${w}` : k); // a note-only level (no listed checks) keeps the old words
    // v0.36.0 (R1.5): nothing to fix, but a part starts in mid-air as exported: say so, and which one
    let sup = []; if (lvl === "ok") { try { const t = BY_PRE[pre], A = t && booted(t.key) && t.app(); sup = (A && A.supports && A.supports()) || []; } catch (_) { sup = []; } }
    const calc = /^(ge|gx|wt)$/.test(pre), todo = calc ? "the numbers" : "before printing"; // the tabs that print nothing
    const txt = sup.length ? "Ready, needs supports" : lvl === "bad" ? "Fix " + many("problem", todo) : lvl === "warn" ? "Check " + many("warning", todo) : calc ? "No problems" : "Ready to print"; // v0.27.0 (D6): Link geometry prints nothing
    chip.className = "tkChip " + lvl + (sup.length ? " sup" : ""); chip.dataset.level = sup.length ? "support" : lvl;
    chip.querySelector(".tkIc").textContent = lvl === "bad" ? "✕" : lvl === "warn" ? "!" : sup.length ? "i" : "✓";
    chip.querySelector(".tkTx").textContent = txt;
    chip.title = (sup.length ? `Turn on supports for ${sup.join("; ")}. ` : lvl === "ok" ? "No problems found. " : "") + (note && note.textContent.trim() ? note.textContent.trim().slice(0, 300) : "");
  }
  K.status = pre => { const c = $s(pre + "-status"); return c ? c.dataset.level : null; };

  /* ---------------- boot hooks (called by the shell) ---------------- */
  K.tabBooted = key => { const t = BY_KEY[key]; if (!t) return; applyTo(key); K.layoutDock(t.pre); };
  K.init = () => {
    const bar = $s("shellTools");
    if (bar && !$s("modeSwAll")) {
      const sw = document.createElement("div"); sw.id = "modeSwAll"; sw.className = "seg tkModeSw"; sw.setAttribute("role", "group"); sw.setAttribute("aria-label", "Control detail, every tab");
      sw.innerHTML = '<button type="button" data-mode="basic" id="modeBasicAll" title="Show the main controls on every tab">Basic</button><button type="button" data-mode="advanced" id="modeAdvAll" title="Show every control on every tab">Advanced</button>';
      sw.addEventListener("click", e => { const b = e.target.closest("button[data-mode]"); if (b) K.setMode(b.dataset.mode); });
      bar.insertBefore(sw, bar.firstChild);
    }
    document.addEventListener("click", forwardTabSwitch, true);
    TABS.forEach(t => { K.layoutDock(t.pre); applyTo(t.key); });
    syncSwitch();
  };
  return K;
})();
