#!/usr/bin/env python3
"""v0.19.0 (Body_Mount_Rail_Saddle_Foldin_Spec.md §9.1): makes src/railsaddle/railsaddle-ui.js from the Body Mount Generator's
src/bodymount/bodymount-ui.js (v0.5.0): its UI with the fold-in edits marked "v0.19.0" and the FOLD-IN section at the end.
Every replacement must match exactly once, so the result is the generator's file plus these edits and nothing else.
  python3 tools/fold-railsaddle-ui.py "<generator>/app/src/bodymount/bodymount-ui.js" src/railsaddle/railsaddle-ui.js
tests/foldin/foldin-tests.js §6 checks the result against the frozen generator page."""
import sys, pathlib
src = pathlib.Path(sys.argv[1]).read_text()
out_path = pathlib.Path(sys.argv[2])
n_edits = 0
def rep(old, new, count=1):
    global src, n_edits
    k = src.count(old)
    if k != count: raise SystemExit(f"edit not found {count}x (found {k}): {old[:90]!r}")
    src = src.replace(old, new); n_edits += 1

HEAD_OLD = src[:src.index('const PFX = "bm-";')] + 'const PFX = "bm-";'
HEAD_NEW = '''/* ============================================================================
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
};'''
rep(HEAD_OLD, HEAD_NEW)

# no Save-as row on the tab (D10): the tab's ZIP carries the design file
rep('  $("bmSaveAs").disabled = !$("bmSaveJson").checked;\n', '  // v0.19.0: no "Also save the design" row (the tab\'s ZIP carries the design file)\n')

# update(): the tag chip, the mesh, the rail line (D7), the file-name line
rep('  $("mtag").textContent = mountTagOf(cfg);', '  $("tag").textContent = mountTagOf(cfg); $("tag").hidden = false; // v0.19.0: the app\'s tag chip')
rep('  $("fileNames").textContent = "File: " + fileStem(cfg, asm) + ".stl";', '  K.after(); // v0.19.0: the app\'s file-name line (files(true)), the Dimensions, the Assembly')
rep('''    if (!D.noRiser && wMin > 0 && D.riserH / wMin > 8) is.push({ cls: "warn", msg: `Tall, thin riser (${D.riserH.toFixed(1)} mm on ${P.rs.riserShape === "round" ? "Ø" : ""}${wMin.toFixed(1)}). It may snap or wobble while printing. Widen it, use a square riser, or print it lying down.` });''',
'''    if (!D.noRiser && wMin > 0 && D.riserH / wMin > 8) is.push({ cls: "warn", msg: `Tall, thin riser (${D.riserH.toFixed(1)} mm on ${P.rs.riserShape === "round" ? "Ø" : ""}${wMin.toFixed(1)}). It may snap or wobble while printing. Widen it, use a square riser, or print it lying down.` });
    railLine(is, P.rs, D); // v0.19.0 (D7): the Skid tab's rails against this slot''')

# files: the app's names (no material token, D5), header and the tab's ZIP; BOM per spec §6.2
rep('''function name(ext) { return fileStem(readCfg(), lastAsm) + "." + (ext || "stl"); }''',
    '''function name(ext) { return appStem(readCfg(), lastAsm) + "." + (ext || "stl"); } // v0.19.0''')
rep('''function stlBytes() { return new Uint8Array(buildSTLBuffer(lastAsm.pos)); }''',
    '''function stlBytes(nm) { const b = new Uint8Array(buildSTLBuffer(lastAsm.pos)); b.set(new TextEncoder().encode(K.header(nm || name()).padEnd(80).slice(0, 80))); return b; } // v0.19.0: the core's writer, the app's header''')
FILES_OLD = src[src.index('/* the files one Export STL click makes, in order */'):src.index('function showIo(cls, msg, notes) {')]
FILES_NEW = '''/* v0.19.0: the tab's files: the STL (a pair or copies are one plate, one file), as on every folded-in tab */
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
'''
rep(FILES_OLD, FILES_NEW)

# presets: the pane's own list (the four saddles, or the tie-brace)
rep('''function initPresets() {
  const sel = $("preset");
  const first = document.createElement("option"); first.value = -1; first.textContent = "— pick a preset —"; sel.appendChild(first);
  PRESETS.forEach((p, i) => { const o = document.createElement("option"); o.value = i; o.textContent = p.name; o.title = p.desc; sel.appendChild(o); });''',
'''function initPresets() {
  const sel = $("preset");
  presetOptions(); // v0.19.0: the presets of the open mount (the four saddles, or the tie-brace)''')

# mode: the tab's panes (the app's one switch moves it)
rep('''  root().classList.toggle("basic-mode", basicMode);''', '''  root().classList.toggle("basic-mode", basicMode);
  K.setMode(!basicMode); // v0.19.0: every rs- pane (panel, dock, HUD)''')

# Reset: the message line names the tab's fresh build
rep('''  update(); HOST.persistSoon(); HOST.resetView();
  HOST.offerUndo("bodymount", "Reset to Rail Saddle — Short Centred.", prev);''', '''  update(); HOST.persistSoon(); HOST.resetView(); presetOptions(); // v0.19.0: back on the saddle's presets
  HOST.offerUndo("bodymount", "Reset to Rail Saddle — Short Centred.", prev);''')

# wire(): no converter (D5); the main export is the ZIP; the shell wires Copy link, Export / Import JSON and the drop
rep('''  // unit converter (nothing saved)
  let cvBusy = false;
  $("cvMM").addEventListener("input", () => { if (cvBusy) return; cvBusy = true; const v = +$("cvMM").value; $("cvIN").value = isFinite(v) ? +(v / 25.4).toFixed(4) : ""; cvBusy = false; });
  $("cvIN").addEventListener("input", () => { if (cvBusy) return; cvBusy = true; const v = +$("cvIN").value; $("cvMM").value = isFinite(v) ? +(v * 25.4).toFixed(2) : ""; cvBusy = false; });
''', '''  // v0.19.0: no unit converter (D5: the boxes take typed math)
''')
WIRE_OLD = src[src.index('  $("dl").addEventListener("click", () => exportFile("stl"));'):src.index('  rsWirePlacement();\n}')]
rep(WIRE_OLD, '''  $("dl").addEventListener("click", () => exportFile("zip")); // v0.19.0: the tab's ZIP; STL only is in the ▾ (K.wire)
  $("resetBtn").addEventListener("click", doReset);
  // v0.19.0: Copy link (K.wire), Export / Import JSON and the drop are the shell's
  $("useSkidRails").addEventListener("click", useSkidRails); $("samePostHead").addEventListener("click", samePostHead); // v0.19.0 (D7, D8)
''')

# boot inside the shell
BOOT_OLD = src[src.index('/* state: a saved design (link payload) or null for the fresh page */'):src.index('function busy() { return !!upPending; }')]
BOOT_NEW = '''/* state: a saved design (link payload) or null for the fresh page */
function boot(state) { // v0.19.0: inside the shell (src/shell/foldkit.js)
  buildPanel(); foldinPanel(); initPresets(); wire(); K.wire(); // v0.19.0
  if (state && looksLike(state)) { const r = applyState(state); presetOptions(); if (r.notes.length) showIo("warn", "The saved build had values this version adjusted.", r.notes); } // v0.19.0
  else { applyState(freshConfig()); $("preset").value = 0; }
  update(); K.boot(); K.after(); // v0.19.0
}
function shown() { HOST.resetView(); update(); }
'''
rep(BOOT_OLD, BOOT_NEW)

src += r'''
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
'''
out_path.write_text(src)
print(f"{n_edits} edits; {len(src)} bytes")
