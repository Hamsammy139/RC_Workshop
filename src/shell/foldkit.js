/* ============================================================================
   src/shell/foldkit.js — v0.10.0: the shared adapter for the tabs folded in whole from a standalone generator
   (Standoff, Links, Plate). Each of those tabs keeps its standalone's own UI code (its update(), checks, plan and
   presets) and swaps only what a page of its own did by itself:
     - its own Three.js / WebGL viewport          → the shared viewport (Shell.setExtra), framed on the first build;
     - the #cfg= link in the address bar          → the set's link (Shell.persistSoon); its Copy link → the set's link;
     - document.body.basic-mode                   → its own pane (".xx-scope");
     - file downloads                             → the tab's own tag (one letter + 6 hex) leading every file name;
     - Reset                                      → undoable (the message line offers Undo);
   plus what every tab now has: Export / Import JSON, "Add to the set's ZIP", the file-name line, Dimensions.
   Like the Accessories, Body mount and Battery tray tabs, these tabs never change the set tag.
   foldKit(o): o = { key, pre, letter, $, design: () => the tab's settings (no UI state), tag?: () => its own tag (v0.18.0) }
   ========================================================================== */
function foldKit(o) {
  const K = {}, $ = o.$;
  let fitSoon = true, booted = false, quiet = false, afterT = 0;
  K.boot = () => { booted = true; };
  K.booted = () => booted;
  K.refit = () => { fitSoon = true; };
  // the 3D view: [{ pos, color, part }] in the part's own frame; never placed on Assembly
  K.show = list => {
    if (typeof Shell === "undefined" || !Shell.setExtra) return;
    Shell.setExtra(o.key, list, { place: null });
    if (fitSoon) { fitSoon = false; if (Shell.refitExtra) Shell.refitExtra(o.key); }
  };
  K.tag = () => o.tag ? o.tag() : o.letter + setTag(o.design()).slice(1); // v0.18.0: a tab may bring its own tag (the Flatbed: its set ID, FB + 6)
  // after an edit: the file names, the Assembly / Dimensions, then the link
  K.after = () => {
    try { const el = $("fileNames"); if (el && o.files) el.innerHTML = o.files(true).map(f => `<div>${f.name}</div>`).join(""); } catch (e) { console.warn(e); }
    try { const t = $("tag"); if (t) t.textContent = K.tag(); } catch (_) {}
    if (booted && typeof Shell !== "undefined" && Shell.onFoldUpdate) Shell.onFoldUpdate(o.key);
  };
  K.persist = () => {
    clearTimeout(afterT); afterT = setTimeout(K.after, 60);
    if (!booted || typeof Shell === "undefined") return;
    if (quiet) { quiet = false; Shell.persistQuiet(); } else Shell.persistSoon();
  };
  K.undoable = (msg, fn) => { if (typeof Shell !== "undefined" && Shell.withUndo) Shell.withUndo(o.key, msg, fn); else fn(); quiet = true; };
  K.quiet = () => { quiet = true; };
  K.setMode = adv => {
    document.querySelectorAll("." + o.pre + "-scope").forEach(el => el.classList.toggle("basic-mode", !adv));
    const b = $("modeBasicBtn"), a = $("modeAdvBtn"); if (b) b.classList.toggle("active", !adv); if (a) a.classList.toggle("active", !!adv);
  };
  K.isAdv = () => { const p = $("app"); return !(p && p.classList.contains("basic-mode")); };
  K.header = nm => `${nm.replace(/\.\w+$/, "").slice(0, 52)} RSSD v${APP_VERSION}`;
  K.stl = (pos, name) => stlBytes(pos, K.header(name));
  K.name = stem => `${K.tag()}_${stem}`;
  K.download = (bytes, name, type) => Shell.download(bytes, name, type); // v0.13.0: the page's one download
  // the tab's ZIP: its files, a BOM and its design file
  K.zip = (files, bom, label) => {
    const enc = t => new TextEncoder().encode(t), df = Shell.designFile(o.key);
    const text = [`${APP_NAME} v${APP_VERSION} — ${label} ${K.tag()}`, `Exported ${new Date().toISOString().replace("T", " ").slice(0, 16)} UTC`, "", `${label.toUpperCase()} (not part of the set tag)`, ...bom, "",
      `Design: ${o.key.toLowerCase()}.json in this ZIP holds these settings: load it with Import JSON.`].join("\n") + "\n";
    const nm = `${K.tag()}_${o.key.toLowerCase()}.zip`;
    K.download(makeZip(files.map(f => ({ name: f.name, data: f.data })).concat([{ name: "BOM.txt", data: enc(text) }, { name: `${o.key.toLowerCase()}.json`, data: enc(df.text) }])), nm, "application/zip");
    return nm;
  };
  K.wire = () => {
    const sl = $("saveLink"); if (sl) sl.addEventListener("click", () => Shell.copyLink(sl, "Copy link to this build"));
    const z = $("inZip"); if (z) z.addEventListener("change", () => { if (Shell.setInc) Shell.setInc(o.key, z.checked); });
    const v = $("ver"); if (v) v.textContent = "v" + APP_VERSION;
    const L = $("links"); if (L && o.exportFile) L.querySelectorAll("button[data-act]").forEach(b => b.addEventListener("click", () => o.exportFile(b.dataset.act)));
  };
  K.setInZipBox = v => { const z = $("inZip"); if (z) z.checked = !!v; };
  // v0.16.0: a tab's own per-browser lists (the Link geometry tab's saved setups), kept out of the link, files and tags
  K.store = {
    get: k => { try { return localStorage.getItem(k); } catch (_) { return null; } },
    set: (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, String(v)); } catch (_) {} }
  };
  K.focusControl = id => {
    const el = $(id); if (!el) return;
    if (el.closest(".adv") && !K.isAdv()) { if (typeof TabKit !== "undefined") TabKit.setMode("advanced"); else if (o.setMode) o.setMode(true); } // v0.13.0: one switch for the app
    const row = el.closest(".row") || el; row.scrollIntoView({ block: "center" }); setTimeout(() => { if (!el.disabled) el.focus({ preventScroll: true }); }, 60);
  };
  return K;
}
