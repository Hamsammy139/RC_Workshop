/* ============================================================================
   src/shell/calckit.js, v0.66.0 (Gearing_Weight_Tip_Spec.md): what the two calculator tabs (Gearing, Weight & tip) share, on top
   of foldkit.js. They print nothing: a panel of numbers, a results sheet over the 3D view, tiles, checks and a text file.
     fields     { id: "num" | "ratio" | "sel" }: a number (or null when the box can't be read), a ratio kept as it was typed
                ("43/13"), a choice. lens: the fields that also read in inches; they are always kept in mm
     ui         the keys that never reach the tag (the units, the width helper)
   A design from a link or a file is read key by key: anything that isn't the right kind falls back to the fresh page's.
   o = { key, pre, letter, label, $, fields, lens, ui, opts: { select id: [values] }, fresh: () => state, looksLike,
         solve(S) → { bad: [[id, words]], warn: [words], note: [parts] }, render(S, r, C), sheet(S, r) → lines, stem, resetMsg }
   ========================================================================== */
const Calc = {
  esc: s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])),
  num: (v, d) => { const p = Math.pow(10, d || 0), r = Math.round(v * p) / p; return (Object.is(r, -0) ? 0 : r).toFixed(d || 0); },
  signed: (v, d, u) => { const t = Calc.num(Math.abs(v), d); return (+t === 0 ? "" : v > 0 ? "+" : "−") + t + (u || ""); },
  pct: (v, d) => Calc.signed(v * 100, d === undefined ? 1 : d, "%"),
  // rows: [[heading, cell, cell…]], cells are HTML; o.on: the index of the row to mark
  table: (head, rows, o) => `<table class="cRes"><thead><tr>${head.map((h, i) => i ? `<th scope="col">${h}</th>` : `<th scope="col">${h || '<span class="cSr">Item</span>'}</th>`).join("")}</tr></thead><tbody>` +
    rows.map((r, j) => `<tr${o && o.on === j ? ' class="on"' : ""}>${r.map((c, i) => i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`).join("")}</tr>`).join("") + "</tbody></table>",
  IN: 25.4
};
function calcTab(o) {
  const $ = o.$, lens = new Set(o.lens || []), uiKeys = new Set(o.ui || []);
  const K = foldKit({ key: o.key, pre: o.pre, letter: o.letter, $, design: () => designState(), files: n => files(n), exportFile: k => exportFile(k), setMode: adv => setMode(!adv) });
  let S = o.fresh(), booted = false, last = null;
  const inch = () => S.units === "in", ids = Object.keys(o.fields);
  const without = s => { const d = {}; Object.keys(s).forEach(k => { if (!uiKeys.has(k)) d[k] = s[k]; }); return d; };
  const getState = () => Object.assign({}, S), designState = () => without(S);
  const isExample = () => JSON.stringify(designState()) === JSON.stringify(without(o.fresh()));
  function clean(d) { // a design from outside, key by key
    const s = o.fresh();
    ids.forEach(k => { if (!(k in d)) return; const t = o.fields[k], v = d[k];
      if (t === "num") s[k] = typeof v === "number" && isFinite(v) ? v : null;
      else if (t === "ratio") s[k] = typeof v === "number" && isFinite(v) ? String(v) : typeof v === "string" ? v.slice(0, 24) : "";
      else if (o.opts[k].includes(v)) s[k] = v; });
    return s;
  }
  const show = (k, v) => v === null || v === undefined ? "" : o.fields[k] === "num" ? String(+(lens.has(k) && inch() ? v / Calc.IN : v).toFixed(4)) : v;
  function read(k) {
    const el = $(k), t = o.fields[k]; if (t !== "num") return el.value;
    const v = parseFloat(el.value); return isFinite(v) ? (lens.has(k) && inch() ? +(v * Calc.IN).toFixed(4) : v) : null;
  }
  function limits() { // the slider's span and the unit words follow mm / inches
    const q = inch() ? Calc.IN : 1;
    lens.forEach(k => { const el = $(k); if (!el.dataset.mm) el.dataset.mm = [el.dataset.smin, el.dataset.smax, el.step].join(); const [a, b, st] = el.dataset.mm.split(",");
      el.dataset.smin = +(a / q).toFixed(2); el.dataset.smax = +(b / q).toFixed(2); el.step = inch() ? "0.01" : st; });
    const pane = $("app"); if (pane) pane.querySelectorAll(".cUnit").forEach(e => { e.textContent = inch() ? "in" : "mm"; });
  }
  function sync() { limits(); ids.forEach(k => { const v = String(show(k, S[k])); if ($(k).value !== v) $(k).value = v; }); if (o.synced) o.synced(S); }
  const ctx = { K, inch, get S() { return S; }, len: (mm, d) => mm === null ? "–" : `${Calc.num(inch() ? mm / Calc.IN : mm, inch() ? 2 : d || 0)} ${inch() ? "in" : "mm"}`,
    // a change made by a button: one Undo step
    change: (msg, fn) => { K.undoable(msg, () => fn(S)); sync(); update(); K.persist(); },
    say: t => { $("ioMsg").textContent = t; } };
  function update() {
    if (!booted) return;
    const r = last = o.solve(S);
    const bad = new Map(r.bad); ids.forEach(k => { const el = $(k); if (bad.has(k)) el.setAttribute("aria-invalid", "true"); else el.removeAttribute("aria-invalid"); });
    $("example").hidden = !isExample();
    o.render(S, r, ctx);
    $("checks").innerHTML = r.bad.map(b => `<div class="chk bad"><span class="ic">✕</span><span class="tx">${Calc.esc(b[1])}</span></div>`).concat(r.warn.map(w => `<div class="chk warn"><span class="ic">!</span><span class="tx">${Calc.esc(w)}</span></div>`)).join("");
    $("note").className = r.bad.length ? "bad" : r.warn.length ? "warn" : "ok"; $("note").textContent = dockNote(r.note);
    K.after();
  }
  // a tile: its value as HTML ("–" when there is none)
  ctx.tile = (id, html, unit) => { $(id).querySelector(".v").innerHTML = html === null ? "–" : html + (unit ? `<span class="u">${unit}</span>` : ""); };
  const enc = t => new TextEncoder().encode(t), solved = () => o.solve(S);
  const example = () => isExample() ? ["Example numbers: type your own truck's before you use these."] : [];
  const checked = r => r.bad.length || r.warn.length ? ["Checks"].concat(r.bad.map(b => "  " + b[1]), r.warn.map(w => "  " + w)) : [];
  function files(namesOnly) {
    const name = K.name(o.stem + "_sheet.txt"); if (namesOnly) return [{ name, kind: "txt", part: o.key }];
    const r = solved(), L = [`${o.label} ${K.tag()} (${APP_NAME} v${APP_VERSION})`].concat(example(), [""], o.sheet(S, r, ctx), [""], checked(r));
    while (!L[L.length - 1]) L.pop();
    return [{ name, kind: "txt", part: o.key, data: enc(L.join("\n") + "\n") }];
  }
  const bomLines = () => { const r = solved(); return [`  ${o.label} ${K.tag()} (nothing to print: a text sheet)`].concat(example().concat(o.sheet(S, r, ctx).filter(Boolean).map(t => t.trim()), checked(r)).map(t => "      " + t)); };
  function exportFile(kind) { const fs = files(false); if (kind === "zip") return K.zip(fs, bomLines(), o.label); return K.download(fs[0].data, fs[0].name, "text/plain"); }
  function applyState(d) { if (!o.looksLike(d)) return false; S = clean(d); if (booted) { K.quiet(); sync(); update(); K.persist(); } return true; }
  function setMode(basic) { K.setMode(!basic); if (booted) update(); } // a check about a box Basic hides goes with it
  function boot(st) {
    K.wire(); if (st && o.looksLike(st)) S = clean(st);
    const edit = k => () => { const v = read(k); if (v === S[k]) return; S[k] = v; if (k === "units") sync(); else if (o.synced) o.synced(S); update(); K.persist(); };
    ids.forEach(k => { $(k).addEventListener("input", edit(k)); $(k).addEventListener("change", edit(k)); });
    $("reset").addEventListener("click", () => ctx.change(o.resetMsg, () => { S = Object.assign(o.fresh(), { units: S.units }); }));
    $("dl").addEventListener("click", () => exportFile("txt"));
    if (o.wire) o.wire(ctx);
    booted = true; sync(); update(); K.boot();
  }
  return { K, boot, getState, designState, applyState, looksLike: o.looksLike, files, bomLines, exportFile, setMode, update, ctx, isExample, readP: getState, solved, testBuild: d => o.solve(clean(d)) };
}
