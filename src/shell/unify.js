/* Unify (v0.27.0, UI_Visual_and_Accessibility_Audit_Spec.md): the fourteen tabs, built in separate passes, made to work
   and read the same way. Everything here is the page around the parts: no key, tag, file name or export byte changes.
     D2  one fold row: every section folds the same way, name on the left, summary on the right, "?" last
     D3  in Basic a tab opens with its first section open and the rest folded (the first time it is shown)
     D8  the dock: Triangles only in Advanced, tiles with nothing to show are hidden
     D9  Iso / Top / Side / End buttons in the 3D view (also the keyboard's way to turn the part)
     D10 one "add to the set" row, at the top of every panel; one note on Assembly
     D11 no em dashes in the words on screen (file names, values and exports are left alone)
     D13 every input and drop-down has a name a screen reader can read
     D14 the Guide keeps the keyboard inside it; arrow keys move along the tab strip; the empty tip pop-up is not a tooltip */
const Unify = (() => {
  "use strict";
  const U = {};
  const $s = id => document.getElementById(id);
  const PRE = { skid: "sk", slider: "sl", bumper: "bp", rearBumper: "rb", flatbed: "fb", accessories: "ac", bodyMount: "bm", railSaddle: "rs",
    batteryTray: "bt", standoff: "so", links: "lk", geometry: "ge", plate: "pl", gear: "gr", gearing: "gx", weight: "wt", bodyKit: "bk", assembly: "as" };
  const isAdv = () => (typeof TabKit !== "undefined" && TabKit.isAdv) ? TabKit.isAdv() : document.body.classList.contains("tkAdvanced");
  const visible = el => !!(el && el.getClientRects().length);

  /* ---------------- D2: folds ---------------- */
  const NATIVE = ":scope > legend > :is(.fsToggle,.secbtn,.secTog)";
  const OWN_FOLD = "#fb-app, #ac-app"; // legends that toggle .collapsed themselves
  function foldOf(fs) {
    const lg = fs.querySelector(":scope > legend"); if (!lg) return null;
    const nat = fs.querySelector(NATIVE);
    if (nat) return { fs, btn: nat, open: () => nat.getAttribute("aria-expanded") !== "false", set: o => { if ((nat.getAttribute("aria-expanded") !== "false") !== o) nat.click(); } };
    const own = lg.querySelector(":scope > .uFoldBtn"); if (!own) return null;
    if (fs.closest(OWN_FOLD)) return { fs, btn: own, open: () => !fs.classList.contains("collapsed"), set: o => fs.classList.toggle("collapsed", !o) };
    return { fs, btn: own, open: () => !fs.classList.contains("uFolded"), set: o => { fs.classList.toggle("uFolded", !o); own.setAttribute("aria-expanded", String(o)); } };
  }
  let nFold = 0;
  // a plain legend ("Outside profile") becomes a fold button: its words go into the button, its "?" stays after it
  function makeFold(fs) {
    const lg = fs.querySelector(":scope > legend"); if (!lg || lg.querySelector(".uFoldBtn") || fs.querySelector(NATIVE)) return;
    const words = [...lg.childNodes].filter(n => n.nodeType === 3 || (n.nodeType === 1 && !n.classList.contains("qtip") && !/^(BUTTON|INPUT|SELECT)$/.test(n.tagName)));
    const name = words.map(n => n.textContent).join("").trim(); if (!name) return;
    if (!fs.id) fs.id = "uFs" + (++nFold);
    const b = document.createElement("button"); b.type = "button"; b.className = "uFoldBtn"; b.setAttribute("aria-controls", fs.id);
    b.innerHTML = '<span class="uChev" aria-hidden="true"></span><span class="uFoldName"></span><span class="uFoldSum"></span>';
    b.querySelector(".uFoldName").textContent = name;
    words.forEach(n => n.remove()); lg.insertBefore(b, lg.firstChild);
    if (fs.closest(OWN_FOLD)) { // the Flatbed's and Accessories' legends already fold on a click; the button only says so
      const sync = () => b.setAttribute("aria-expanded", String(!fs.classList.contains("collapsed")));
      new MutationObserver(sync).observe(fs, { attributes: true, attributeFilter: ["class"] }); sync();
    } else {
      b.setAttribute("aria-expanded", "true");
      b.addEventListener("click", () => { const o = fs.classList.contains("uFolded"); fs.classList.toggle("uFolded", !o); b.setAttribute("aria-expanded", String(o)); });
    }
  }
  // the summary of a fold made here: its first three values, as they read on screen
  function summarise(fs) {
    const s = fs.querySelector(":scope > legend .uFoldSum"); if (!s) return;
    const out = [];
    for (const el of fs.querySelectorAll("select, input")) {
      if (out.length >= 3) break;
      if (el.type === "range" || el.type === "hidden" || el.type === "file" || el.closest("legend") || !visible(el)) continue;
      if (el.tagName === "SELECT") { const o = el.options[el.selectedIndex]; if (o) out.push(o.textContent.trim().replace(/\s*\(.*\)$/, "").slice(0, 28)); }
      else if (el.type === "checkbox") continue;
      else if (el.value !== "") out.push(el.value.slice(0, 18));
    }
    const txt = out.join(" · "); if (s.textContent !== txt) s.textContent = txt; // a write would wake the observer again
  }
  function foldsIn(pane) { return [...pane.querySelectorAll("fieldset")].map(foldOf).filter(Boolean); }
  // Expand all / Collapse all on the tabs that had none
  function fsAll(pane) {
    if (pane.querySelector('[id$="-fsAll"], [id$="expandAll"], [id$="-expandAll"], .uFsAll') || [...pane.querySelectorAll("button")].some(b => /^Expand all$/.test(b.textContent.trim()))) return;
    if (foldsIn(pane).length < 2) return;
    const d = document.createElement("div"); d.className = "uFsAll";
    d.innerHTML = '<button type="button" data-u="open">Expand all</button><button type="button" data-u="close">Collapse all</button>';
    d.addEventListener("click", e => { const b = e.target.closest("button[data-u]"); if (!b) return; foldsIn(pane).filter(f => visible(f.fs)).forEach(f => f.set(b.dataset.u === "open")); });
    const at = pane.querySelector(".uInSet"); if (at) at.after(d); else pane.insertBefore(d, pane.firstChild);
  }
  const firstShown = new Set();
  // tabs that remember their folds: a layout the user saved wins over D3
  const SAVED = { skid: "skidplate.collapsed.v1", bumper: "rssd.bumper.collapsed.v3", rearBumper: "rssd.rearbumper.collapsed.v2",
    bodyMount: "rssd.bodymount.collapsed.v1", batteryTray: "rssd.batterytray.collapsed.v1" };
  const hasSaved = key => { try { return !!(SAVED[key] && localStorage.getItem(SAVED[key]) != null); } catch (_) { return false; } };
  function basicFolds(key, pane) {
    if (firstShown.has(key)) return; firstShown.add(key);
    if (isAdv() || hasSaved(key) || window.__rssdKeepFolds) return; // the older browser checks reach into every section
    const fl = foldsIn(pane).filter(f => visible(f.fs) && !f.fs.parentElement.closest("fieldset"));
    fl.forEach((f, i) => { try { f.set(i === 0); } catch (e) { console.warn("Unify fold", key, e); } });
  }

  /* ---------------- D10: the "add to the set" row ---------------- */
  const ZIP_BOX = /-(inZip|inSet)$/;
  function inSet(key, pane) {
    if (pane.querySelector(".uInSet")) return;
    const box = [...pane.querySelectorAll('input[type="checkbox"]')].find(c => ZIP_BOX.test(c.id)); if (!box) return;
    const lab = box.closest("label") || (box.id && pane.querySelector(`label[for="${box.id}"]`)); if (!lab) return;
    const row = lab.closest(".row") || lab, fromFs = row.closest("fieldset"), host = row.parentElement;
    const words = "Add to the set's ZIP"; // v0.31.0 (Unslop D11): one wording on every tab
    [...lab.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim()).forEach((n, i) => { n.textContent = i ? "" : " " + words; });
    const wrap = document.createElement("div"); wrap.className = "uInSet"; wrap.appendChild(row);
    pane.insertBefore(wrap, pane.firstChild);
    if (host && host.id === "ac-pfoot") host.classList.add("uInSetHost");
    // the tab's intro section that only held this box (and the "folded in" note) goes
    if (fromFs && ![...fromFs.children].some(c => c.tagName !== "LEGEND")) {
      fromFs.classList.add("uEmptyFs");
      const q = fromFs.querySelector(":scope > legend > .qtip"); if (q && !wrap.querySelector(".qtip")) wrap.appendChild(q); // the tool's "folded in" note stays
    }
  }
  function assemblyNote() {
    const ap = $s("as-app"); if (!ap || ap.querySelector(".uSetNote")) return;
    let n = 0, first = null;
    ap.querySelectorAll("label").forEach(l => [...l.childNodes].forEach(t => {
      if (t.nodeType !== 3 || !/; not in the set tag\)/.test(t.textContent)) return;
      t.textContent = t.textContent.replace(/\s*\(([^;()]*);\s*not in the set tag\)/, ""); n++; if (!first) first = l.closest(".row") || l;
    }));
    // v0.31.0 (Unslop D11): the rows are plain part names now; the note still goes above the first part outside the set tag
    if (!first) { const acc = $s("as-partAcc"); first = acc && (acc.closest(".row") || acc.closest("label")); }
    if (!first) return;
    const p = document.createElement("div"); p.className = "hint uSetNote"; p.textContent = "The parts below go in the set's ZIP when ticked. They don't change the set tag.";
    first.parentElement.insertBefore(p, first);
  }

  /* ---------------- D8: tiles ---------------- */
  const EMPTY = /^[—–-]?$/;
  function tiles(root) {
    root.querySelectorAll(".m").forEach(m => {
      const k = m.querySelector(".k"), v = m.querySelector(".v"); if (!k || !v) return;
      if (/^Triangles\b/.test(k.textContent.trim())) m.classList.add("uAdvTile");
      m.classList.toggle("uEmptyTile", EMPTY.test(v.textContent.replace(/\s+/g, "").replace(/mm$/, "")));
    });
  }

  /* ---------------- D11: em dashes in the words on screen ---------------- */
  const SKIP = 'input, textarea, code, kbd, script, style, [id$="-fileNames"], .v, .dimLbl, [id$="-tag"], .lkTag, #guideWrap';
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  function dash(t) {
    if (t.indexOf("—") < 0) return t;
    const m = t.match(/^(\s*)—\s*(.+?)\s*—(\s*)$/); if (m) return m[1] + cap(m[2]) + m[3];
    if (/^\s*—\s*$/.test(t)) return t; // an empty value
    return t.replace(/\s+—\s+(?=\S)/g, ", ").replace(/\s+—\s*$/, " ").replace(/^\s*—\s+/, " "); // an edge keeps one space: the next element's words follow
  }
  function dashes(root) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeValue.indexOf("—") < 0 || (n.parentElement && n.parentElement.closest(SKIP)) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    const list = []; while (w.nextNode()) list.push(w.currentNode);
    list.forEach(n => { const v = dash(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; });
    root.querySelectorAll("[data-tip],[placeholder],[title],[aria-label]").forEach(el => ["data-tip", "placeholder", "title", "aria-label"].forEach(a => {
      const v = el.getAttribute(a); if (v && v.indexOf("—") >= 0) { const d = dash(v); if (d !== v) el.setAttribute(a, d); } }));
  }
  U.dash = dash;

  /* ---------------- D12: nothing on screen under 11 px ---------------- */
  // unify.css sets the type scale; this is the floor for the odd caption a tab sizes in its own code
  const floored = new WeakSet();
  function floor(root) {
    for (const el of root.querySelectorAll("div, span, b, small, label, a, p, li, i, em, strong, button")) {
      if (floored.has(el) || ![...el.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim())) continue;
      floored.add(el); if (el.closest("svg, .dimLbl, #dimLayer")) continue;
      if (parseFloat(getComputedStyle(el).fontSize) < 11) el.style.fontSize = "11px";
    }
  }

  /* ---------------- D13: names for every control ---------------- */
  // el.labels walks the whole document for each control it is asked about; one pass over the labels answers for all of them
  const named = (el, forIds) => el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || (el.id && forIds.has(el.id) && document.getElementById(el.id) === el) || el.closest("label");
  const words = el => (el ? [...el.childNodes].filter(n => n.nodeType === 3 || (n.nodeType === 1 && !n.matches(".qtip, input, select, button, textarea"))).map(n => n.textContent).join(" ") : "").replace(/\s+/g, " ").replace(/\?$/, "").trim();
  function nameFor(el) {
    let p = el.parentElement;
    for (let i = 0; p && i < 4; i++, p = p.parentElement) {
      const lab = [...p.querySelectorAll(":scope > label, :scope > .k, :scope > .lbl, :scope > span.l, :scope > .lab")].find(l => !l.contains(el) && words(l));
      if (lab) return words(lab);
      if (p.tagName === "TD") { const th = p.parentElement && p.parentElement.querySelector("th, td:first-child"); if (th && th !== p && words(th)) return words(th); }
      // a label in the row just above ("Vehicle scale" over its drop-down)
      const prev = p.previousElementSibling;
      if (prev && prev.matches(".row") && !prev.querySelector("input, select, textarea")) { const l = prev.querySelector("label"); if (l && words(l)) return words(l); }
      if (p.tagName === "FIELDSET") { const lg = p.querySelector(":scope > legend"); if (lg) return legendName(lg); }
    }
    return el.getAttribute("placeholder") || el.getAttribute("title") || "";
  }
  const legendName = lg => { const n = lg.querySelector(".uFoldName, .fsName, .legTxt"); if (n) return words(n);
    const t = lg.querySelector(".secbtn"); return t ? [...t.childNodes].filter(c => c.nodeType === 3).map(c => c.textContent).join(" ").trim() : words(lg); };
  function names(root) {
    // a "?" says what it is about
    root.querySelectorAll("button.qtip:not([aria-label])").forEach(q => {
      const lg = q.closest("legend"), row = q.closest(".row, label");
      const n = lg ? legendName(lg) : row ? words(row.matches("label") ? row : row.querySelector("label") || row) : "";
      if (n) q.setAttribute("aria-label", "About " + n.replace(/:$/, ""));
    });
    const forIds = new Set(); document.querySelectorAll("label[for]").forEach(l => forIds.add(l.htmlFor));
    root.querySelectorAll("input:not([type=hidden]):not([type=file]), select, textarea").forEach(el => {
      if (named(el, forIds)) return;
      const n = nameFor(el); if (!n) return;
      el.setAttribute("aria-label", el.type === "range" ? n + ", slider" : n);
    });
  }

  /* ---------------- D9: view buttons ---------------- */
  const OWN_VIEW = new Set(["flatbed", "geometry", "gearing", "weight"]);
  function viewBar() {
    const v = $s("view"); if (!v || $s("uViewBar")) return;
    const bar = document.createElement("div"); bar.id = "uViewBar"; bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "Turn the 3D view");
    bar.innerHTML = [["iso", "Iso", "Three-quarter view"], ["top", "Top", "From above"], ["side", "Side", "From the side"], ["end", "End", "Along the part, end on"]]
      .map(([k, t, h]) => `<button type="button" data-view="${k}" title="${h}">${t}</button>`).join("");
    bar.addEventListener("click", e => { const b = e.target.closest("button[data-view]"); if (b && typeof Shell !== "undefined" && Shell.viewPreset) Shell.viewPreset(b.dataset.view); });
    v.appendChild(bar);
  }

  /* ---------------- D14: keyboard ---------------- */
  function keys() {
    // arrow keys along the tab strip (the tablist pattern), Home / End to its ends
    const bar = $s("tabBar");
    if (bar) bar.addEventListener("keydown", e => {
      if (!/^(ArrowRight|ArrowLeft|ArrowDown|ArrowUp|Home|End)$/.test(e.key)) return;
      const bs = [...bar.querySelectorAll("button[data-tab]")].filter(visible), i = bs.indexOf(document.activeElement); if (i < 0) return;
      e.preventDefault();
      const j = e.key === "Home" ? 0 : e.key === "End" ? bs.length - 1 : (i + (/Right|Down/.test(e.key) ? 1 : -1) + bs.length) % bs.length;
      bs[j].focus(); bs[j].click();
    });
    // the Guide holds the keyboard while it is open
    document.addEventListener("keydown", e => {
      if (e.key !== "Tab") return;
      const g = $s("guideWrap"); if (!g || !visible(g)) return;
      const f = [...g.querySelectorAll('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(visible); if (!f.length) return;
      const a = document.activeElement, first = f[0], last = f[f.length - 1];
      if (!g.contains(a)) { e.preventDefault(); first.focus(); return; }
      if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
    }, true);
    // D8: the dock scrolls inside its fixed height, which would clip the ▾ menus that open upward out of it; an open menu
    // is placed against the window instead
    const placeMenus = () => document.querySelectorAll(".dockPane .dlMenu").forEach(m => {
      if (m.hidden) { if (m.classList.contains("uFixedMenu")) { m.classList.remove("uFixedMenu"); m.style.right = m.style.bottom = ""; } return; }
      const w = m.parentElement.getBoundingClientRect();
      m.classList.add("uFixedMenu"); m.style.right = Math.max(4, innerWidth - w.right) + "px"; m.style.bottom = (innerHeight - w.top + 6) + "px";
    });
    document.addEventListener("click", () => setTimeout(placeMenus, 0), true); // capture: the ▾ buttons stop the click
    document.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") setTimeout(placeMenus, 0); }, true);
    addEventListener("resize", placeMenus); document.addEventListener("scroll", placeMenus, true); // keep an open menu on its button
    // the shared tip pop-up is a tooltip only while it shows a tip
    const pop = $s("qtipPop");
    if (pop) { const sync = () => { if (pop.textContent.trim()) pop.setAttribute("role", "tooltip"); else pop.removeAttribute("role"); };
      new MutationObserver(sync).observe(pop, { childList: true, characterData: true, subtree: true }); sync(); }
    // the Flatbed's checks list scrolls, so it can take the keyboard
    const ck = $s("fb-checks"); if (ck) { ck.tabIndex = 0; ck.setAttribute("role", "region"); ck.setAttribute("aria-label", "Flatbed checks"); }
  }

  /* ---------------- per tab, and after edits ---------------- */
  function paneOf(key) { const p = PRE[key]; return p ? $s(p + "-app") : null; }
  function tidy(key) {
    const pane = paneOf(key); if (!pane) return;
    try { inSet(key, pane); } catch (e) { console.warn("Unify inSet", key, e); }
    try { pane.querySelectorAll("fieldset").forEach(makeFold); pane.querySelectorAll("fieldset").forEach(summarise); } catch (e) { console.warn("Unify folds", key, e); }
    try { fsAll(pane); } catch (e) { console.warn("Unify fsAll", key, e); }
    const dock = $s(PRE[key] + "-dockwrap");
    [pane, dock, $s(PRE[key] + "-hud")].forEach(r => { if (!r) return; try { tiles(r); dashes(r); names(r); floor(r); } catch (e) { console.warn("Unify tidy", key, e); } });
  }
  let soonT = 0, cur = "skid", inited = false;
  function soon() { clearTimeout(soonT); soonT = setTimeout(() => {
    tidy(cur);
    const pane = paneOf(cur); if (pane) pane.querySelectorAll("fieldset").forEach(summarise);
  }, 120); }
  U.openFold = fs => { makeFold(fs); const f = foldOf(fs); if (f) f.set(true); }; // v0.55.0: the settings search
  U.tabShown = key => {
    cur = key; tidy(key);
    const pane = paneOf(key); if (pane && inited) basicFolds(key, pane); // not before TabKit has applied Basic
    const bar = $s("uViewBar"); if (bar) bar.hidden = OWN_VIEW.has(key);
  };
  U.init = () => {
    inited = true; viewBar(); keys();
    if (key0()) U.tabShown(key0());
    assemblyNote();
    // a tab rewrites its tiles, notes and checks as it builds: tidy the open tab after the edits settle
    const root = $s("appRoot"); if (root) new MutationObserver(muts => { if (muts.some(m => !(m.target.closest && m.target.closest("#tabFind, #uViewBar, .uFoldSum, .dimLbl, #dimLayer, canvas")))) soon(); })
      .observe(root, { childList: true, subtree: true, characterData: true });
    document.addEventListener("input", soon, true); document.addEventListener("change", soon, true);
  };
  function key0() { const b = document.querySelector("#tabBar button.active"); return b ? b.dataset.tab : "skid"; }
  return U;
})();
