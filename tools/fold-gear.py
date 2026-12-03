#!/usr/bin/env python3
"""tools/fold-gear.py — v0.11.0: the one-time fold-in of HamSammy's Gear Designer as the Gear tab.

    python3 tools/fold-gear.py "<path to RC Gear Designer>"

Writes src/gear/: gear-core.js (the standalone's src/gear-core.js, verbatim), gear.css (its <style>, plus the fold-in
lines), gear-panel.html / gear-dock.html / gear-hud.html (its markup, ids prefixed "gr-", plus the fold-in rows) and
gear-ui.js (its page script with the fold-in edits marked "v0.11.0"). Kept for the record: run once, then edit src/gear/.
"""
import os, re, sys

GEAR = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "..", "RC Gear Designer")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "gear")
os.makedirs(OUT, exist_ok=True)
src = open(os.path.join(GEAR, "src", "app.html"), encoding="utf8").read()
core = open(os.path.join(GEAR, "src", "gear-core.js"), encoding="utf8").read()
W = lambda name, text: open(os.path.join(OUT, name), "w", encoding="utf8", newline="\n").write(text)

W("gear-core.js", core)  # verbatim

css = src[src.index("<style>") + 7:src.index("</style>")]
W("gear.css", "/* v0.11.0: the Gear tab: the standalone HamSammy's Gear Designer's own CSS (scoped \"gr\" at build) */\n" + css.rstrip() + """

/* v0.11.0 fold-in */
[hidden]{display:none!important}
.atag{font-family:var(--mono);font-size:11px;font-weight:600;color:var(--signal);margin-left:8px}
.ctl .nrBox~.val[id]{display:none}
#links,#io{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;justify-content:flex-end}
#legendKey{position:static;display:inline-flex;margin-left:14px;vertical-align:middle}
#legendKey.hide{display:none!important}
""")

def pre(h):
    return re.sub(r'\b(id|for|aria-controls)="([^"]+)"', lambda m: f'{m.group(1)}="gr-{m.group(2)}"', h)
def once(s, a, b):
    assert s.count(a) == 1, (s.count(a), a[:90]); return s.replace(a, b)

panel = src[src.index('<div id="panel">'):src.index('<div id="stage">')].rstrip() + "\n"
panel = once(panel, """    <h1>HamSammy's Gear Designer</h1>
    <div class="sub">RC gears · involute · STL + STEP</div>""", """    <h1>Gear <span id="tag" class="atag" hidden title="This tab's tag: it leads these file names. It is not part of the truck set, so the set tag is never changed here."></span></h1>
    <div class="sub">RC gears · involute · STL + STEP · <span id="ver"></span></div>""")
panel = once(panel, '  <div id="pbody">\n', '''  <div id="pbody">

    <fieldset id="secFold">
      <legend>Gear<button type="button" class="qtip" data-tip="HamSammy's Gear Designer, folded in: involute spur, helical, herringbone and ring gears for RC crawlers, one gear or a meshing pair, as STL or STEP. It has its own tag and never changes the set tag.">?</button></legend>
      <div class="row"><label class="sw"><input type="checkbox" id="inZip"> Add the gear (both gears of a pair) to the set's ZIP</label></div>
    </fieldset>
''')
panel = once(panel, '<fieldset class="sec collapsed" id="secMat">', '<fieldset class="sec collapsed" id="secMat" data-hidden="print">')
W("gear-panel.html", pre(panel))

stage = src[src.index('<div id="stage">'):src.index("<script>")]
dock = stage[stage.index('  <div id="dock">'):stage.rindex("</div>")].rstrip() + "\n"
dock = once(dock, '<div class="m" id="tMass">', '<div class="m" id="tMass" data-hidden="print">')
dock = once(dock, """      <div id="subfoot"><button type="button" class="linkbtn hide" id="dlBoth">Export both gears (STL)</button><button type="button" class="linkbtn hide" id="dlBothStep">Export both gears (STEP)</button><button id="saveLink" type="button" class="linkbtn">Copy link to this build</button></div>""",
"""      <div id="subfoot"><button type="button" class="linkbtn hide" id="dlBoth">Export both gears (STL)</button><button type="button" class="linkbtn hide" id="dlBothStep">Export both gears (STEP)</button></div>
      <div id="links"><button type="button" data-act="zip" title="The STL files, BOM.txt and the design file, in a ZIP">Export gear (ZIP)</button></div>
      <div id="io" class="ioRow"><button type="button" id="saveLink">Copy link to this build</button><button type="button" id="exportJson" title="Save these settings as a .json design file">Export JSON</button><button type="button" id="importJson" title="Load a .json design file (any tab's, or a whole set; you can also drop one anywhere on the page)">Import JSON…</button></div>
      <div class="hint" id="ioMsg"></div>
      <div class="hint" id="fileNames"></div>""")
W("gear-dock.html", pre(dock))
W("gear-hud.html", '<div id="gr-hud" class="hud" hidden>Drag to orbit · scroll to zoom · <b id="gr-hudtype">spur</b><span id="gr-legendKey" class="hide"><span><i style="background:var(--amber)"></i>Gear A</span><span><i style="background:var(--signal)"></i>Gear B</span></span></div>\n')

# ---------------- the page script ----------------
i = src.index("<script>", src.index("/*__GEAR_CORE__*/")) + 8
js = src[i:src.rindex("</script>")]
js = js[js.index("const TAU"):]
def rep(a, b, cnt=1):
    global js
    assert js.count(a) == cnt, (js.count(a), a[:90]); js = js.replace(a, b)

v0 = js.index("/* ============================================================\n   VIEWPORT --")
v1 = js.index("/* ============================================================\n   PLAN VIEW")
old = js[v0:v1]
placement = old[old.index("function placement(o)"):old.index("function pushScene(o)")]
js = js[:v0] + '''/* ============================================================
   VIEWPORT -- v0.11.0 (fold-in): the shared viewport replaces the standalone's own canvas renderer. The gears are placed
   as the standalone placed them (the pinion at the origin, Gear B at the centre distance, both turned to mesh); the 3D
   view stands still, and Animate turns the pair in the plan view.
   ============================================================ */
let dirty = false, fitKey = "";
''' + placement + '''function turned(pos, it) { // the standalone turned and moved each gear as it drew it; here the soup is turned once
  if (!it.rot && !it.tx && !it.ty) return pos;
  const c = Math.cos(it.rot), s = Math.sin(it.rot), out = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) { const x = pos[i], y = pos[i + 1]; out[i] = c * x - s * y + it.tx; out[i + 1] = s * x + c * y + it.ty; out[i + 2] = pos[i + 2]; }
  return out;
}
function pushScene(o) {
  const pl = placement(o), single = o.P.mode !== "mesh", list = [];
  if (o.A) list.push({ pos: turned(o.A.M.positions(), Object.assign({}, pl.A, { rot: single ? 0 : pl.A.rot })), color: 0xE9A13B, part: "gearA" });
  if (o.B && pl.B) list.push({ pos: turned(o.B.M.positions(), pl.B), color: 0x35A7E0, part: "gearB" });
  const key = o.P.mode + "|" + (o.A ? Math.round(Math.log2(Math.max(1, o.A.Rout || o.A.ra || 5)) * 3) : 0) + "|" + (o.B ? Math.round(Math.log2(Math.max(1, o.B.Rout || o.B.ra || 5)) * 3) : 0);
  if (key !== fitKey) { fitKey = key; K.refit(); }
  K.show(list);
}
function animLoop() { if (!animOn) return; animA += 0.012; drawPlan(); requestAnimationFrame(animLoop); } // v0.11.0: the plan view turns the pair

''' + js[v1:]

e0 = js.index("let downloadsCap = null;"); e1 = js.index("function fileName(P, key)")
js = js[:e0] + '''// v0.11.0 (fold-in): downloads go through the tab (its tag leads every file name)
async function saveFile(name, data, mime, quiet) { void quiet; K.download(data, name, mime); return "anchor"; }
''' + js[e1:]
rep('''  if (spec.internal) n += "_int";
  return n;
}''', '''  if (spec.internal) n += "_int";
  return K.name(n); // v0.11.0: the tab's tag leads the standalone's name
}''')
rep('''  await saveFile(name + ".stl", GearCore.buildSTL(r.g.M.positions(), "gear-designer binary STL " + name), "model/stl");''',
    '''  await saveFile(name + ".stl", K.stl(r.g.M.positions(), name + ".stl"), "model/stl"); // v0.11.0: the shared STL writer''')
rep('''        files.push({ name: names[key] + ext, data: GearCore.buildSTL(g.M.positions(), "gear-designer binary STL " + names[key]), mime: "model/stl" });''',
    '''        files.push({ name: names[key] + ext, data: K.stl(g.M.positions(), names[key] + ext), mime: "model/stl" }); // v0.11.0''')
rep('''$("reset").addEventListener("click", () => { applyValues(Object.assign({}, DEFAULTS, PRESETS[0].set)); settleFlats(PRESETS[0].set); $("preset").value = "0"; $("presetDesc").textContent = PRESETS[0].desc; focus = "A"; animOn = false; fitKey = ""; update(); scheduleSaveHash(); });''',
'''function doReset() { K.undoable(`Reset the gear to the fresh page's (${PRESETS[0].name}).`, () => { // v0.11.0: Reset with Undo
  applyValues(Object.assign({}, DEFAULTS, PRESETS[0].set)); settleFlats(PRESETS[0].set); $("preset").value = "0"; $("presetDesc").textContent = PRESETS[0].desc; focus = "A"; animOn = false; fitKey = ""; }); update(); scheduleSaveHash(); }
$("reset").addEventListener("click", doReset);''')
rep('document.querySelectorAll("#pbody fieldset.sec")', 'document.querySelectorAll("#gr-pbody fieldset.sec")', 2)  # v0.11.0: this tab's sections
rep('''  basicMode = basic;
  document.body.classList.toggle("basic-mode", basic);
  $("modeBasicBtn").classList.toggle("active", basic);
  $("modeAdvBtn").classList.toggle("active", !basic);''', '''  basicMode = basic;
  K.setMode(!basic); // v0.11.0: the tab's own pane, not the page''')
rep('''$("animBtn").addEventListener("click", () => { animOn = !animOn; if (!animOn) { animA = 0; dirty = true; drawPlan(); } syncUI(readP()); });''',
    '''$("animBtn").addEventListener("click", () => { animOn = !animOn; if (!animOn) { animA = 0; dirty = true; drawPlan(); } else requestAnimationFrame(animLoop); syncUI(readP()); }); // v0.11.0: the plan view turns''')

h0 = js.index("function saveHashNow()")
js = js[:h0] + '''// v0.11.0: the set's link keeps these settings (Shell); Copy link, the tooltips and the guide are the shell's
function scheduleSaveHash() { K.persist(); }

/* ---- v0.11.0: boot inside the shell ---- */
const looksLikeGear = o => !!o && typeof o === "object" && !Array.isArray(o) && "z1" in o && ("m" in o || "dp" in o) && ("alpha" in o || "bore" in o);
const looksLike = looksLikeGear;
function getState() { return serializeConfig(); }
function designState() { const o = serializeConfig(); delete o._ui; delete o._focus; delete o._preset; return o; }
function applyConfig(o) { // the standalone's tryRestoreFromHash(), on a settings object
  applyValues(o); setMode(o._ui === "basic"); focus = o._focus === "B" ? "B" : "A";
  flatTouched[""] = "flat" in o; flatTouched.B = "flatB" in o;
  if (o._preset != null) { $("preset").value = o._preset; const i = +o._preset; $("presetDesc").textContent = i >= 0 && PRESETS[i] ? PRESETS[i].desc : "Restored from link."; }
}
function applyState(o) {
  if (!looksLikeGear(o)) return false;
  applyConfig(o); fitKey = "";
  if (K.booted()) { K.quiet(); update(); scheduleSaveHash(); }
  return true;
}
// the files: one gear, or both gears of a pair, at full resolution (as Export STL / Export both gears build them)
function pairNames(P) {
  let names = { A: fileName(P, "A"), B: P.mode === "mesh" ? fileName(P, "B") : null };
  if (names.A === names.B) names = { A: names.A + "_A", B: names.B + "_B" };
  return names;
}
function files(namesOnly) {
  const P = readP(), keys = P.mode === "mesh" ? ["A", "B"] : ["A"], names = pairNames(P);
  if (namesOnly) return keys.map(k => ({ name: names[k] + ".stl", data: null, part: "gear", kind: k }));
  const o = model(P, true), out = [];
  for (const k of keys) { const g = o[k]; if (!g || !GearCore.checkManifold(g.M).ok) continue; out.push({ name: names[k] + ".stl", data: K.stl(g.M.positions(), names[k] + ".stl"), part: "gear", kind: k }); }
  return out;
}
function bomLines() {
  const o = current; if (!o || !o.A) return [];
  const P = o.P, pitch = P.unit === "dp" ? `${+P.dp.toFixed(2)}P` : `module ${+P.m.toFixed(3)}`, names = pairNames(P);
  const kind = k => ((k === "A" ? P.aType : P.bType) === "internal" ? "ring" : P.beta > 0 ? (P.herring ? "herringbone" : "helical") : "spur");
  const L = [`  Gear ${K.tag()}: ${pitch}, ${P.alpha}° pressure angle, ${P.j.toFixed(2)} mm backlash per flank, ${MATERIALS[P.material].label}`];
  L.push(`      ${P.mode === "mesh" ? "Pinion" : "Gear"}: ${P.z1}T ${kind("A")}${P.aType === "internal" ? "" : `, x ${P.x1.toFixed(2)}, bore Ø${+P.bore.toFixed(3)}${shapeTag(shapeOf(P, "A")) ? " " + shapeTag(shapeOf(P, "A")) : ""}`}, ${+P.b1.toFixed(2)} wide${o.Am ? `, Ø${o.Am.outD.toFixed(2)} outside` : ""}`, `      ${names.A}.stl`);
  if (P.mode === "mesh" && o.B) {
    L.push(`      Gear B: ${P.z2}T ${kind("B")}${P.bType === "internal" ? "" : `, x ${P.x2.toFixed(2)}, bore Ø${+P.boreB.toFixed(3)}`}, ${+P.b2.toFixed(2)} wide${o.Bm ? `, Ø${o.Bm.outD.toFixed(2)} outside` : ""}`, `      ${names.B}.stl`);
    if (o.mc) L.push(`      Centre distance ${(o.mc.aw + P.cdAdj).toFixed(3)} mm · ratio ${o.mc.ratio.toFixed(2)} : 1${o.eps != null ? ` · contact ratio ${o.eps.toFixed(2)}` : ""}`);
  }
  L.push("      Print flat on the bed, the chamfered face down.");
  return L;
}
function exportFile(kind) {
  const fs = files(false); if (!fs.length) return null;
  if (kind === "zip") return K.zip(fs, bomLines(), "Gear");
  return K.download(fs[0].data, fs[0].name, "model/stl");
}
// v0.11.0: for the tests (the same P built here and in the frozen standalone)
function testBuild(P) { const o = model(P, true), a = o.A ? o.A.M.positions() : new Float32Array(0), b = o.B ? o.B.M.positions() : new Float32Array(0), out = new Float32Array(a.length + b.length); out.set(a); out.set(b, a.length); return out; } // A, then B in a pair
function boot(state) {
  K.wire();
  initPresets();
  if (state && looksLikeGear(state)) applyConfig(state);
  else { applyValues(Object.assign({}, DEFAULTS, PRESETS[0].set)); settleFlats(PRESETS[0].set); $("preset").value = "0"; $("presetDesc").textContent = PRESETS[0].desc; setMode(false); }
  update(); K.boot(); K.after();
}
'''

hdr = '''/* ============================================================================
   src/gear/gear-ui.js — v0.11.0: the Gear tab. The UI code of the standalone HamSammy's Gear Designer
   (RC Gear Designer/src/app.html; its built page is frozen in oracles/gear_designer_frozen-2026-11-29.html), verbatim but for
   the fold-in edits marked "v0.11.0": the shared viewport, the set's link, the tab's tag on the file names, Reset with Undo,
   Basic / Advanced on the tab's pane, the tab's ZIP and design file, and boot() inside the shell (src/shell/foldkit.js).
   Its geometry is gear-core.js (GearCore, verbatim). Inside GearApp ($ adds "gr-"). Made by tools/fold-gear.py.
   ========================================================================== */
const K = foldKit({ key: "gear", pre: "gr", letter: "G", $, design: () => designState(), files: n => files(n), exportFile: k => exportFile(k), setMode: adv => setMode(!adv) });
'''
W("gear-ui.js", hdr + js)
print("wrote", OUT)
