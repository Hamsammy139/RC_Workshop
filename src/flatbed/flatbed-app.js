/* ============================================================================
   src/flatbed/flatbed-app.js — v0.18.0 (Flatbed_Foldin_Spec.md §4.2): FlatbedApp, the Flatbed tab's handle in the shell.
   The flatbed's code (its core, 0.5 MB, and its app layer) is in the page as text (<script type="text/plain">, ids fb-coreSrc,
   fb-workerSrc, fb-uiSrc), so the page opens as fast as before. The first time the tab is needed, boot() runs the core and the
   app layer on the main thread and the app layer makes its Web Worker from the core's text (as the standalone does). Until
   then this handle answers the shell's pure questions (looksLike, the ZIP box) and keeps the settings it was given; the shell's
   lazy-tab guard (src/shell/main.js) boots it before any other call.
   ========================================================================== */
const FlatbedApp = (() => {
  "use strict";
  const APP_ID = "HamSammy Flatbed Generator"; // the recipe's own "app" field (kernel.js APP_ID): how its files and links are known
  let ui = null, given = null;
  const runText = id => {
    const el = document.getElementById(id); if (!el) throw new Error("The flatbed's code is missing from the page (" + id + ").");
    (0, eval)(el.textContent); // global scope: the bundle registers its modules in self.__FBM
  };
  function load() {
    if (ui) return ui;
    runText("fb-coreSrc"); runText("fb-uiSrc");
    ui = self.__FBM["flatbed-ui.js"].FB_UI;
    return ui;
  }
  const looksLike = o => !!o && typeof o === "object" && !Array.isArray(o) && (o.app === APP_ID || (!!o.veh && !!o.deck && !!o.rack && !!o.mnt));
  const A = {
    boot: st => { load().boot(st || given); },
    getState: () => ui ? ui.getState() : given,
    designState: () => ui ? ui.designState() : given,
    applyState: o => { if (!looksLike(o)) return false; if (ui) return ui.applyState(o); given = o; return true; },
    looksLike,
    files: n => load().files(n),
    bomLines: () => load().bomLines(),
    supports: () => ui ? ui.supports() : [], // v0.36.0
    exportFile: k => load().exportFile(k),
    focusControl: id => load().focusControl(id),
    gateOf: id => ui && ui.gateOf ? ui.gateOf(id) : null, // v0.55.0
    setMode: adv => { if (ui) ui.setMode(!adv); },
    setInZipBox: v => { if (ui) ui.setInZipBox(v); else { const z = document.getElementById("fb-inZip"); if (z) z.checked = !!v; } },
    shown: () => { if (ui) ui.shown(); },
    refresh: () => { if (ui) ui.refresh(); },
    busy: () => !!ui && ui.busy(),
    tag: () => load().tag(),
    rearBumperOn: r => { if (r && typeof r === "object") return !!(r.rear && r.rear.bumper && r.rear.bumper !== "none"); return !!ui && ui.rearBumperOn(); },
    recipeFrom3mf: buf => load().recipeFrom3mf(buf),
    loaded: () => !!ui,
    get K() { return ui ? ui.K : null; },
    get _test() { return ui ? ui._test : null; }
  };
  return A;
})();
