/* Find a setting (v0.55.0): one search box at the top of the panel, for the tab that is open. Type part of a name, pick a
   result (or press Enter) and the panel goes to that setting. The list is read from the panel itself each time, so a new row
   on any tab is found without being listed here. A setting that can't be seen now is still found:
     in a folded section      the section opens;
     Advanced only            the result says so, and picking it switches the app to Advanced;
     waiting on another one   the result says so, and picking it goes to the setting to change first (never changed for you).
   Nothing here touches a design: no key, tag, file name or byte changes. */
const Search = (() => {
  "use strict";
  const S = {};
  const $s = id => document.getElementById(id);
  const MAX = 40;
  const FOLD_BTN = "legend button";
  const NOT_BUTTONS = '.qtip, .reset, [id$="-fsAll"] *, .uFsAll *, [id$="-modeSw"] *, nav *, .scCard, [id$="expandAll"], [id$="collapseAll"], [id$="guideBtn"], ' + FOLD_BTN;
  const HEADS = ".subhdr, .subhead, .endHead, .fsGroup, .grp, h2, h3, h4";

  /* ---------------- words ---------------- */
  const SAME = { center: "centre", centers: "centres", tyre: "tire", tyres: "tires", color: "colour", colors: "colours", gray: "grey", dia: "diameter", cutout: "cut-out", cutouts: "cut-outs" };
  const fold = t => String(t || "").toLowerCase().replace(/ø/g, " diameter ").replace(/[^\p{L}\p{N}./]+/gu, " ").trim();
  const norm = t => fold(fold(t).split(" ").map(w => SAME[w] || w).join(" "));
  // an element's own words, without its "?", boxes, notes and units
  function say(el) {
    if (!el) return "";
    let t = "";
    el.childNodes.forEach(n => {
      if (n.nodeType === 3) t += n.nodeValue;
      else if (n.nodeType === 1 && !n.matches(".qtip, input, select, textarea, button, svg, output, .hint, .chip, .val, .unit, .n")) t += " " + say(n);
    });
    return t.replace(/\s+/g, " ").trim().replace(/\s*:$/, "");
  }
  const legendName = fs => {
    const lg = fs && fs.querySelector(":scope > legend"); if (!lg) return "";
    const b = lg.querySelector("button:not(.qtip)"), n = b && [...b.children].find(c => c.textContent.trim() && !/sum/i.test(c.className));
    return say(n) || say(b) || say(lg);
  };
  function nameOf(el, row) {
    for (const l of el.labels || []) if (say(l)) return l.matches(".lock") && row ? `${say(row.querySelector("label"))}: ${say(l)}` : say(l);
    const inRow = row && [...row.querySelectorAll("label")].map(say).find(Boolean); if (inRow && row.tagName !== "TR") return inRow;
    if (!row) for (let p = el.previousElementSibling, i = 0; p && i < 2 && !p.matches("fieldset, legend"); p = p.previousElementSibling, i++) {
      if (p.matches(".row, label") && !p.querySelector("input, select, textarea")) { const t = say(p.matches("label") ? p : p.querySelector("label")); if (t) return t; }
    }
    return (el.getAttribute("aria-label") || el.getAttribute("title") || "").replace(/(, slider| \(typed\))$/, "");
  }
  // a slider + box pair keeps its id on either half
  const idOf = el => el.id || ((el.parentElement && el.parentElement.querySelector('input[type="range"][id]')) || el).id || "";
  const tipOf = el => { const T = typeof TIPS_UI !== "undefined" ? TIPS_UI : {}, id = idOf(el); return T[id] || T[id.replace(/^rb-/, "bp-")] || T[id.replace(/^\w\w-/, "*-")] || ""; };

  /* ---------------- what the open tab has ---------------- */
  const paneNow = () => [...document.querySelectorAll("#shellPanel > .appPane")].find(p => !p.hidden) || null;
  const isBasic = pane => pane.classList.contains("basic-mode");
  // why a control can't be seen: "" (it can, or only its section is folded), "adv", "wait" (another setting hides it), "never"
  function stateOf(el, pane) {
    if (el.tagName === "INPUT" && (el.hidden || el.getAttribute("aria-hidden") === "true") && el.type !== "range") return "never"; // a box that only stores a value
    if (el.tagName === "SELECT" && el.hidden && el.options.length < 2) return "never"; // a list with nothing to pick yet
    if (/^[br][pb]-bbLen(Mode)?$/.test(el.id)) return "never"; // kept for older links
    let adv = false, wait = false;
    for (let p = el; p && p !== pane; p = p.parentElement) {
      if (p.dataset.hidden || p.matches('.rsHide, .uEmptyFs, [id$="-modeSw"]')) return "never";
      if (p.tagName === "FIELDSET" && pane.id === "rs-app" && p.style.display === "none") return "never"; // a section of the other mount styles
      if (p.matches(".simple-only") && !isBasic(pane)) return "never"; // Link geometry: the same setting has its Advanced row
      if (p.matches(".adv, .full-only")) adv = true;
      if (p.hidden || p.matches(".hide, .sk-scope:not(.shell-mode) .shl, .sk-scope.shell-mode .blk") || p.style.display === "none") wait = true;
    }
    if (wait && el.tagName === "BUTTON") return "never"; // a button that comes and goes with what it fixes
    return wait ? "wait" : adv && isBasic(pane) ? "adv" : "";
  }
  // a waiting setting can be an Advanced one too: its switch alone wouldn't show it
  const alsoAdv = (el, pane) => isBasic(pane) && !!el.closest(".adv, .full-only");
  function collect(pane) {
    const items = [], seen = new Map(); S._same = new Set();
    const add = it => {
      if (!/\p{L}{2}/u.test(it.label) || it.state === "never") return;
      it.id = idOf(it.el);
      const k = [it.kind === "button" ? "b" : "", it.section, it.group, it.label].join("|"), old = seen.get(k);
      // two settings of one name both stay; a nameless helper (a lock, the other half of a pair) gives way to the setting
      const both = old && old.id && it.id && old.id !== it.id && it.label !== it.section && (!it.row || it.row !== old.row);
      // the rows of a list you add to (edge cuts, holes): each entry's boxes, numbered
      if (old && !both && it.kind === "setting" && !it.id && !old.id && it.label !== it.section && (it.row || it.el.closest("label") || it.el) !== (old.row || old.el.closest("label") || old.el)) {
        const n = it.label.match(/ (\d+)$/) && it.nth ? it.nth + 1 : 2; it.nth = n; it.label = it.label.replace(n > 2 ? / \d+$/ : /$^/, "") + " " + n; add(it); return;
      }
      if (old && !both) S._same.add(it.el).add(old.el);
      if (old && !both && (old.id || !it.id) && (old.state === "" || it.state !== "")) return;
      if (old && !both) items.splice(items.indexOf(old), 1);
      seen.set(k, it); items.push(it);
    };
    let fs = null, group = "", groupEl = null;
    pane.querySelectorAll(`fieldset, ${HEADS}, input, select, textarea, button`).forEach(el => {
      if (el.tagName === "FIELDSET") {
        fs = el; group = ""; groupEl = null;
        if (!el.matches(".uEmptyFs")) add({ kind: "section", el, label: legendName(el), section: "", group: "", state: stateOf(el, pane) });
        return;
      }
      if (el.matches(HEADS)) { if (!el.closest("legend")) { group = say(el); groupEl = el; } return; }
      if (el.closest("legend") || el.type === "hidden" || el.type === "file" || el.readOnly) return;
      const inFs = el.closest("fieldset"); if (inFs !== fs) { fs = inFs; group = ""; groupEl = null; }
      // a heading inside a block of its own (Bend 2's rows) ends with that block
      if (groupEl) { let box = groupEl.parentElement; if (box.matches(".row")) box = box.parentElement; if (!box.contains(el)) { group = ""; groupEl = null; } }
      const row = el.closest(".row, .prow, .geChk, tr"), base = { el, row, section: legendName(fs), group, state: stateOf(el, pane) };
      if (el.tagName === "BUTTON") {
        if (el.matches(NOT_BUTTONS) || (row && row.querySelector("input:not([type=hidden]), select, textarea"))) return;
        const own = el.textContent.replace(/\s+/g, " ").trim(), of = row ? say(row.querySelector("label")) : "";
        if (!/\p{L}{3}/u.test(own)) return;
        add(Object.assign(base, { kind: "button", label: of ? of + ": " + own : own, tip: el.title }));
        return;
      }
      // the slider half of a slider + box pair is the same setting
      if (el.type === "range" && el.parentElement.querySelector('input[type="number"], .pfield input')) return;
      add(Object.assign(base, { kind: "setting", label: nameOf(el, row), tip: tipOf(el) || ((row && row.querySelector(".qtip[data-tip]")) || { dataset: {} }).dataset.tip,
        options: el.tagName === "SELECT" ? [...el.options].map(o => o.textContent.trim()) : null }));
    });
    // Link geometry has two sets of rows: in Basic, a setting its Simple view shows isn't listed again from the Full one
    const shown = new Set(items.filter(i => i.el.closest(".simple-only")).map(i => i.label));
    return items.filter(i => !(i.el.closest(".full-only") && shown.has(i.label)));
  }
  S._collect = () => { const p = paneNow(); return p ? collect(p) : []; };

  /* ---------------- matching ---------------- */
  // how well one typed word fits a text: 3 it starts the text, 2 it starts a word, 1 it is inside one (3 letters or more)
  function fit(word, text) {
    if (!text) return 0;
    if (text.startsWith(word)) return 3;
    if (text.includes(" " + word)) return 2;
    return word.length > 2 && text.includes(word) ? 1 : 0;
  }
  function rank(it, words) {
    const f = it.f || (it.f = { label: norm(it.label), group: norm(it.group), section: norm(it.section), options: (it.options || []).map(norm), tip: norm(it.tip) });
    let sum = 0, tipOnly = false; it.option = "";
    for (const w of words) {
      const l = fit(w, f.label), g = fit(w, f.group), s = fit(w, f.section), oi = f.options.findIndex(o => fit(w, o) > 1);
      if (l) sum += 60 + l * 10; else if (g) sum += 40 + g; else if (s > 1) sum += 25 + s;
      else if (oi >= 0) { sum += 20; it.option = it.options[oi]; } else if (fit(w, f.tip) > 1) { sum += 5; tipOnly = true; } else return null;
    }
    sum /= words.length;
    if (f.label === words.join(" ")) sum += 10;
    sum -= it.state === "wait" ? 25 : it.state === "adv" ? 4 : 0;
    if (it.kind === "button") sum -= 8;
    return { it, sum, tipOnly };
  }
  let listed = null; // the open tab's list, kept while the box has the focus: nothing in the panel changes under it
  function find(q) {
    const words = norm(q).split(" ").filter(Boolean), pane = paneNow(); if (!words.length || !pane) return [];
    let hits = (listed || (listed = collect(pane))).map(it => rank(it, words)).filter(Boolean);
    // a word that is only in a tip helps when the names give little, and is noise when they give plenty
    if (hits.filter(h => !h.tipOnly).length > 2) hits = hits.filter(h => !h.tipOnly);
    return hits.map((h, i) => Object.assign(h, { i })).sort((a, b) => b.sum - a.sum || a.i - b.i).map(h => h.it);
  }
  S.find = find;

  /* ---------------- the setting to change first ---------------- */
  // The Flatbed works its own out from its rows' rules (gateOf in flatbed-ui.js). For the other tabs: [setting, the value it needs, the settings that
  // wait on it]; "seg:value" is a button of a two- or three-way switch. A setting that needs two changes is listed twice, in order.
  // tests/browser/settings-search.js makes each change and checks that the setting shows, and that no waiting setting is missing here.
  const GATES = [
    ["wt-cgBy", "tilt", "wt-tilt"],
    ["wt-cgBy", "typed", "wt-cgH"],
    ["wt-odBy", "ratio", "wt-fdF wt-fdR"],
    ["wt-odBy", "pct", "wt-odF wt-odR"],
    ["sk-adPlate", true, "sk-adThk sk-adSlotCC sk-adSlotOff sk-adTravel sk-adSlotW sk-adCskD sk-adCskAng sk-adHole sk-adPilotD sk-adLobeR sk-adNeckW sk-adMinWall"],
    ["sk-patId", "custom", "sk-patCustom"],
    ["sk-skidBody", "shell", "sk-fs_shell sk-shTrans sk-shThk sk-shSame sk-shPostD sk-shPlate sk-shPlateT"], // v0.68.0
    ["sk-shPlate", true, "sk-shPlateT"], // v0.69.0
    ["sk-skidBody", "block", () => SkidApp.core.BLOCK_ONLY.concat("stepZ", "presetBody").map(k => "sk-" + k)], // a function: this file loads before the Skid tab
    ["bk-part", "clip", () => BodyKitApp.gate.clip()], // v0.70.0: the settings of the part shown
    ["bk-part", "mount", () => BodyKitApp.gate.mount()],
    ["bk-holeBy", "typed", "bk-typed"],
    ["bk-holeBy", "rows", "bk-rows bk-pitch bk-r1n bk-r1z bk-r1x bk-r2n bk-r2z bk-r2x bk-r3n bk-r3z bk-r3x"],
    ["bk-rows", "3", "bk-r3n bk-r3z bk-r3x"],
    ["sl-copySkidBottom", true, "sl-copyMode sl-copyRadius sl-copyHug sl-copyOutside sl-copyBlend"],
    ["sl-copyOutside", "own", "sl-copyBlend"],
    ["bp-bfPlateScale", "custom", "bp-bfPlateW bp-bfPlateH"],
    ["bp-bfPlatePos", "offset", "bp-bfPlateY"],
    ["bp-bpPlace", "typed", "bp-bpRise bp-bpReach"],
    ["bp-bpTiltBy", "hand", "bp-bpRailHBy bp-bpBoreAng"],
    ["bp-bpRailFix", "holes", "bp-railHoles bp-bpRailN bp-bpRailD bp-bpRailP bp-bpRailXs"],
    ["bp-dipShow", "open", "bp-dipL bp-dipD"],
    ["so-shape", "rect", "so-rectW so-rectD"],
    ["so-shape", "square", "so-filletOn so-filletR"],
    ["so-shape", "fluted", "so-fluteCountR so-fluteDepthR"],
    ["so-shape", "dflat", "so-flatCount so-flatDepthR"],
    ["so-shape", "knurled", "so-knurlCountR so-knurlDepthR"],
    ["so-odProfileMode", "stepped", "so-odStepD1 so-odStepL1R so-odStepD2"],
    ["so-odProfileMode", "tapered", "so-odTaperD0 so-odTaperD1"],
    ["so-interiorMode", "washer", "so-washerBore"],
    ["so-borePreset", "custom", "so-boreCustom"],
    ["so-through", false, "so-blindDepthR"],
    ["so-boreShape", "dflat", "so-boreFlatDepthR"],
    ["so-exportMode", "array", "so-gridColsR"],
    ["so-gridColsMode", "custom", "so-gridColsR"],
    ["lk-lenMode", "cc", "lk-ccLen lk-rodAllow"],
    ["lk-bendCount", "2", "lk-seg1Len lk-bend2Deg lk-bend2Az"],
    ["lk-bendCount", "3", "lk-seg2Len lk-bend3Deg lk-bend3Az"],
    ["lk-bendCount", "4", "lk-seg3Len lk-bend4Deg lk-bend4Az"],
    ["lk-shaftShape", "teardrop", "lk-tearSharp lk-tearPoint"],
    ["lk-shaftShape", "ellipse", "lk-ellipseAspect"],
    ["lk-shaftShape", "trilobe", "lk-triAmp lk-triPhase"],
    ["lk-shaftShape", "square_round", "lk-sqRoundN"],
    ["lk-shaftShape", "d_flat", "lk-flatFrac"],
    ["lk-asymEnds", true, "lk-headDA lk-headLenA lk-transLenA lk-holePresetA lk-holeDA lk-holeDepthA lk-headDB lk-headLenB lk-transLenB lk-holePresetB lk-holeDB lk-holeDepthB"],
    ["gr-unit", "dp", "gr-dp"],
    ["gr-aType", "internal", "gr-wallA"],
    ["gr-pairSw", "seg:mesh", "gr-fsB gr-bType gr-z2N gr-x2 gr-b2 gr-boreB gr-webB gr-flatB gr-keyAutoB gr-keyWB gr-wallB gr-cdAdj"],
    ["gr-bType", "internal", "gr-wallB"],
    ["gr-boreShapeBSw", "seg:d", "gr-flatB"],
    ["gr-boreShapeBSw", "seg:key", "gr-keyAutoB gr-keyWB"],
    ["gr-boreShapeSw", "seg:d", "gr-flat"],
    ["gr-boreShapeSw", "seg:key", "gr-keyAuto gr-keyW"],
    ["ac-f-print_scale", "custom", "ac-f-print_scaleCustom"],
    ["ac-f-mount_style", "basket", "ac-f-mount_sideH ac-f-mount_rear ac-f-mount_sideT"], // v0.65.0: the roof rack
    ["ac-f-mount_handle", "wire", "ac-f-mount_wireD"], // v0.71.0: the bucket
    ["ac-f-mount_style", "bars", "ac-f-mount_bars ac-f-mount_barW"],
    ["ac-f-mount_outline", "para", "ac-f-mount_lean"], // v0.72.0: window netting
    ["ac-f-mount_outline", "tri", "ac-f-mount_tip"],
    ["ac-f-mount_mesh", "diamond", "ac-f-mount_angle"],
    ["ac-f-mount_mesh", "square", "ac-f-mount_weave"],
    ["rs-rsRiserShape", "square", "rs-rsRiserD2_f"],
    ["rs-rsClip", "hole", "rs-rsClipAngle_f"],
    ["rs-rsClipDir", "custom", "rs-rsClipAngle_f"],
    ["rs-rsClip", "groove", "rs-rsGrooveDepth_f rs-rsGrooveW_f"],
    ["rs-rsNotches", "1", "rs-rsNotch1Y_f"],
    ["rs-rsNotches", "2", "rs-rsNotch2Y_f"],
    ["rs-rsNotches", "3", "rs-rsNotch3Y_f"],
    ["rs-rsHoleMode", "list", "rs-rsHoleList"],
    ["rs-rsHoleThru", false, "rs-rsHoleBlind_f"],
    ["rs-rsHead", "counterbore", "rs-rsHeadD_f rs-rsHeadDepth_f"],
    ["rs-rsExport", "custom", "rs-rsCount_f rs-rsGap_f"],
    ["pl-topFontOn", true, "pl-topFont"],
    // and the ones that show until a setting takes them away: the values that do, last
    ["bk-rows", "2", "bk-r2n bk-r2z bk-r2x", "3"],
    ["sl-frameMountStyle", "skid", "sl-skidTabBoltDia sl-skidTabCbore sl-skidTabScrew sl-skidTabCbDia sl-skidTabCbDepth sl-skidTabMargin sl-skidWebRelief", "tab integrated"],
    ["bp-bpRailFix", "slot", "bp-bpSlotL bp-bpSlotW bp-railKeep", "holes"],
    ["bp-bpTiltBy", "tab", "bp-bpLift bp-bpAim", "hand"],
    ["sk-patId", "std4", "sk-adPlate", "none lcg4s custom"],
    ["so-shape", "round", "so-odProfileMode", "square hex rect fluted dflat knurled"],
    ["so-shape", "round", "so-outerSize", "rect"],
    ["so-odProfileMode", "constant", "so-outerChamferSizeR", "stepped tapered"],
    ["so-interiorMode", "standoff", "so-borePreset so-clearR", "washer solid"],
    ["so-interiorMode", "standoff", "so-through so-boreShape so-boreChamferMode so-boreChamferSizeR so-cbFieldset so-cbMode so-cbShape so-cbDia so-cbDepthR", "solid"],
    ["so-borePreset", "3", "so-clearR", "custom"],
    ["lk-bendCount", "1", "lk-seg0Len lk-bend1Deg lk-bend1Az", "0"],
    ["lk-asymEnds", false, "lk-headD lk-headLen lk-transLen lk-holePreset lk-holeD lk-holeDepth lk-holeDeepMax"],
    ["gr-aType", "external", "gr-x1 gr-trunc1 gr-fsHub gr-bore gr-shaftPreset gr-boreComp gr-hub gr-hubD gr-hubL gr-screw gr-web gr-webT gr-holes", "internal"],
    ["gr-unit", "mod", "gr-m", "dp"],
    ["gr-pairSw", "seg:single", "gr-aType"],
    ["rs-rsTipStyle", "chamfer", "rs-rsTipD_f", "dome flat"],
    ["rs-rsTipStyle", "chamfer", "rs-rsTipH_f", "flat"],
    ["rs-rsClip", "hole", "rs-rsClipD_f rs-rsClipDir", "groove none"],
    ["rs-rsClip", "hole", "rs-rsClipFromTop_f", "none"],
    ["rs-rsHoleMode", "even", "rs-rsHoleN_f rs-rsHolePitch_f", "list"]
  ].map(([ctl, value, ids, unless]) => ({ ctl, value, ids: typeof ids === "function" ? { has: k => ids().includes(k) } : new Set(ids.split(" ")), unless: unless && unless.split(" ") }));
  const rowLabel = el => { const r = el.closest(".row, tr"); return nameOf(el, r); };
  // one change as { el, label, to, met }: the control on screen, its name, and the value to give it in the words it uses
  function gate(ctl, value, unless) {
    let el = $s(ctl), to = value, met; if (!el) return null;
    if (value === "open") return { el, label: el.textContent.trim(), to, met: el.getAttribute("aria-expanded") === "true" };
    if (typeof value === "boolean") { to = value ? "on" : "off"; met = el.checked === value; }
    else if (value.startsWith("seg:")) {
      const label = say(el.closest(".row").querySelector("label")), b = el.querySelector(`[data-v="${value.slice(4)}"]`); if (!b) return null;
      return { el: b, label, to: b.textContent.trim(), met: b.classList.contains("active") };
    } else { const o = [...el.options].find(x => x.value === value); if (!o) return null; to = o.textContent.trim().replace(/…$/, ""); met = unless ? !unless.includes(el.value) : el.value === value; }
    return { el, label: rowLabel(el), to, met };
  }
  // { el, label, to } to change first, or null when it is none of these (a frame or a file has to have it)
  function gateOf(it, pane) {
    if (it.gate !== undefined) return it.gate;
    let g = null; const id = it.id;
    if (pane.id === "fb-app") {
      const n = id && FlatbedApp.gateOf(id); if (n) g = { el: n.id ? $s(n.id) : [...pane.querySelectorAll(n.sel)].find(b => b.textContent.trim().startsWith(n.to === "open" ? n.label : n.to)), label: n.label, to: n.to };
    } else {
      const rear = id.startsWith("rb-"), key = rear ? id.replace("rb-", "bp-") : id;
      g = GATES.filter(x => x.ids.has(key)).map(x => gate(rear ? x.ctl.replace("bp-", "rb-") : x.ctl, x.value, x.unless)).find(x => x && !x.met && stateOf(x.el, pane) !== "wait") || null;
    }
    return it.gate = g && g.el ? g : null;
  }

  /* ---------------- going there ---------------- */
  let flashT = 0, flashed = null;
  function show(el, kind) {
    const pane = paneNow(), adv = stateOf(el, pane) === "adv";
    if (adv) {
      const it = collect(pane).find(i => i.el === el);
      TabKit.setMode("advanced");
      if (!el.isConnected && it) el = (again(it) || it).el; // Link geometry draws its Advanced rows anew
    }
    for (let fs = kind === "section" ? el : el.closest("fieldset"); fs; fs = fs.parentElement.closest("fieldset")) Unify.openFold(fs);
    const at = kind === "section" ? el.querySelector(":scope > legend") : el.closest(".row, .prow, .geChk, tr") || el;
    const box = at.tagName === "INPUT" || !at.contains(el) ? el : at;
    box.scrollIntoView({ block: kind === "section" ? "start" : "center" });
    clearTimeout(flashT); if (flashed) flashed.classList.remove("tfFound");
    flashed = box; box.classList.add("tfFound"); flashT = setTimeout(() => box.classList.remove("tfFound"), 1800);
    const to = kind === "section" ? el.querySelector(":scope > legend button:not(.qtip)") : el;
    if (to && !to.disabled) to.focus({ preventScroll: true });
    return adv;
  }
  // the same setting in the panel as it is now: a rebuild may have drawn its row again since the list was made
  const again = it => { const l = collect(paneNow()); return l.find(i => i.el === it.el) || l.find(i => i.kind === it.kind && i.id === it.id && i.section === it.section && i.group === it.group && i.label === it.label); };
  function go(was) {
    const pane = paneNow(), it = again(was); close();
    if (!it) { say2(`${was.label} isn't in the panel any more.`); return; }
    let adv = false, msg = "";
    if (it.state === "wait") {
      if (alsoAdv(it.el, pane)) { TabKit.setMode("advanced"); adv = true; }
      const g = gateOf(it, pane);
      if (g) { adv = show(g.el, "setting") || adv; msg = `${it.label} is hidden for now. ${needs(g)}.`; }
      else { const fs = it.el.closest("fieldset"); if (fs && stateOf(fs, pane) !== "wait") adv = show(fs, "section") || adv; msg = `${it.label} isn't used with the settings you have now.`; }
    } else adv = show(it.el, it.kind);
    if (adv) msg = "Switched to Advanced to show this. " + msg;
    say2(msg);
  }
  const needs = g => g.to === "open" ? `Press ${g.label} to use it` : g.to === "on" ? `Turn on ${g.label} to use it` : g.to === "off" ? `Turn off ${g.label} to use it` : `Set ${g.label} to ${g.to} to use it`;

  /* ---------------- the box and its list ---------------- */
  let box, inp, list, note, hits = [], at = -1;
  const say2 = t => { note.textContent = t.trim(); note.hidden = !t.trim(); };
  const isOpen = () => !list.hidden;
  function close() { list.hidden = true; listed = null; list.textContent = ""; hits = []; at = -1; inp.setAttribute("aria-expanded", "false"); inp.removeAttribute("aria-activedescendant"); }
  function mark(i) {
    const rows = list.querySelectorAll('[role="option"]'); if (!rows.length) return;
    at = (i + rows.length) % rows.length;
    rows.forEach((r, k) => r.setAttribute("aria-selected", String(k === at)));
    inp.setAttribute("aria-activedescendant", rows[at].id); rows[at].scrollIntoView({ block: "nearest" });
  }
  const span = (cls, t) => { const s = document.createElement("span"); s.className = cls; s.textContent = t; return s; };
  function draw() {
    const q = inp.value.trim(), pane = paneNow(); say2("");
    if (!q || !pane) { close(); return; }
    hits = find(q); const more = hits.length - MAX; hits = hits.slice(0, MAX);
    list.textContent = "";
    hits.forEach((it, i) => {
      const r = document.createElement("div"); r.id = "tfOpt" + i; r.className = "tfOpt"; r.setAttribute("role", "option");
      const g = it.state === "wait" ? gateOf(it, pane) : null;
      const where = it.kind === "section" ? "Section" : [it.section, it.group].filter(Boolean).join(" › ");
      r.append(span("tfName", it.label));
      if (it.state === "adv" || (it.state === "wait" && alsoAdv(it.el, pane))) r.append(span("tfTag", "Advanced"));
      r.append(span("tfWhere", it.option ? `${where} · ${it.option}` : where));
      if (it.state === "wait") { r.classList.add("tfWait"); r.append(span("tfNeeds", g ? needs(g) : "Not used with the settings you have now")); }
      list.append(r);
    });
    if (!hits.length) list.append(span("tfNone", `Nothing on this tab matches "${q.slice(0, 40)}".`));
    else if (more > 0) list.append(span("tfNone", `${more} more. Type another word to narrow it down.`));
    list.hidden = false; inp.setAttribute("aria-expanded", "true"); at = -1; if (hits.length) mark(0);
  }
  const typing = el => !!el && (el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable || (el.tagName === "INPUT" && !/^(range|checkbox|radio|button)$/.test(el.type)));
  S.tabShown = () => { if (!inp) return; inp.value = ""; close(); say2(""); };
  S.init = () => {
    const panel = $s("shellPanel"), before = $s("tabPurpose"); if (!panel || $s("tabFind")) return;
    box = document.createElement("div"); box.id = "tabFind"; box.setAttribute("role", "search");
    box.innerHTML = '<input type="text" id="tfQ" role="combobox" aria-label="Find a setting on this tab" aria-autocomplete="list" aria-expanded="false" aria-controls="tfList" placeholder="Find a setting on this tab" title="Press / to come here" autocomplete="off" autocapitalize="off" spellcheck="false">'
      + '<div id="tfList" role="listbox" aria-label="Settings found" hidden></div><div id="tfNote" role="status" hidden></div>';
    if (before) before.after(box); else panel.prepend(box);
    inp = $s("tfQ"); list = $s("tfList"); note = $s("tfNote");
    inp.addEventListener("input", draw);
    inp.addEventListener("focus", () => { inp.select(); if (inp.value.trim()) draw(); });
    inp.addEventListener("blur", close);
    inp.addEventListener("keydown", e => {
      if (e.key === "Escape") { if (isOpen() || inp.value) { e.stopPropagation(); inp.value = ""; close(); say2(""); } else inp.blur(); }
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (!isOpen()) draw(); else mark(at + (e.key === "ArrowDown" ? 1 : -1)); }
      else if (e.key === "Enter") { e.preventDefault(); if (hits[at]) go(hits[at]); }
    });
    list.addEventListener("mousedown", e => e.preventDefault()); // the box keeps the focus, so the list stays open for the click
    list.addEventListener("click", e => { const r = e.target.closest(".tfOpt"); if (r) go(hits[[...list.children].indexOf(r)]); });
    // the note has done its job once anything in the panel is changed
    const done = e => { if (!note.hidden && e.target.closest && e.target.closest(".appPane")) say2(""); };
    document.addEventListener("change", done, true); document.addEventListener("click", done, true);
    document.addEventListener("keydown", e => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || typing(document.activeElement)) return;
      if ([...document.querySelectorAll('[aria-modal="true"]')].some(d => d.getClientRects().length)) return; // the Guide, or a tab's own dialog
      e.preventDefault(); inp.focus();
    });
  };
  S._switches = () => new Set(GATES.map(g => g.ctl)); S._go = go; S._gate = it => gateOf(it, paneNow());
  return S;
})();
