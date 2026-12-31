/* ============================================================================
   SHELL -- tabs, the one viewport, the combined design link, legacy import,
   exports (size-identifier names, set ZIP + BOM.txt) and the Assembly tab.
   The two apps call into Shell only from inside their functions, so Shell can
   be declared before them; Shell.init() runs once everything is loaded.
   ========================================================================== */
const APP_NAME = "Ham Sammy's RC Workshop"; // v0.17.0: the app's name (was "Rock Slider + Skid Designer"; files with the old name still load)
const APP_NAMES_OLD = /^(Rock Slider \+ Skid Designer|Ham Sammy's RC Workshop)/; // v0.17.0: every name this app has written into its files
const Shell = (() => {
  const S = {};
  const $s = id => document.getElementById(id);
  const fT = v => String(+(+v).toFixed(2)), f2 = v => (+v).toFixed(2);
  let VP = null, tab = "skid", booted = false, skidInfo = null, sliderInfo = null, asRaf = 0, hashT = 0, lastHash = "";
  let parts = { skid: true, slider: true };
  /* v0.69.0: what the user picked. parts follows it, but with the shell skid the sliders start out of the set (that chassis
     doesn't take them); its own tick (shellSlider) brings them in, and the Block keeps the choice made for it */
  let want = { skid: true, slider: true };
  function syncParts() { // true when the sliders came or went
    const sh = !!(skidInfo && skidInfo.M.shell), was = parts.slider, h = $s("as-shellSl"); if (h) h.hidden = !sh;
    parts = { skid: want.skid, slider: sh ? !!want.shellSlider : want.slider };
    Link.setParts({ skid: want.skid, slider: sh || want.slider }); // hidden with the shell, they still match it on their own tab
    return parts.slider !== was;
  }
  // v0.4.0+: parts that join the set only when ticked (kept out of "parts", which is hashed into every tag)
  let inc = { bumper: false, rearBumper: false, accessories: false, bodyMount: false, batteryTray: false, standoff: false, links: false, plate: false, gear: false, geometry: false, gearing: false, weight: false, bodyKit: false, flatbed: false, railSaddle: false };
  const TABS = ["skid", "slider", "bumper", "rearBumper", "flatbed", "accessories", "bodyMount", "batteryTray", "standoff", "links", "geometry", "plate", "gear", "gearing", "weight", "bodyKit", "railSaddle", "assembly"], PRE = { skid: "sk", slider: "sl", bumper: "bp", rearBumper: "rb", flatbed: "fb", accessories: "ac", bodyMount: "bm", batteryTray: "bt", standoff: "so", links: "lk", geometry: "ge", plate: "pl", gear: "gr", gearing: "gx", weight: "wt", bodyKit: "bk", railSaddle: "rs", assembly: "as" };
  // v0.19.0: a tab that has no button of its own lights another's (the Rail saddle / Tie-brace panes are the Body mounts tab's)
  const BTN_TAB = { railSaddle: "bodyMount" };
  // v0.10.0: the tabs folded in whole from a standalone generator (src/shell/foldkit.js): each its own tag, never the set's
  const FOLD = { flatbed: () => FlatbedApp, standoff: () => StandoffApp, links: () => LinksApp, geometry: () => GeometryApp, plate: () => PlateApp, gear: () => GearApp, gearing: () => GearingApp, weight: () => WeightApp, bodyKit: () => BodyKitApp, railSaddle: () => RailSaddleApp }, FOLD_KEYS = Object.keys(FOLD); // v0.11.0: + the Gear tab; v0.16.0: + Link geometry; v0.19.0: + the rail saddle (last: its looksLike is the widest)
  const FOLD_LABEL = { flatbed: "Flatbed", standoff: "Standoff", links: "Links", geometry: "Link geometry", plate: "Plate", gear: "Gear", gearing: "Gearing", weight: "Weight & tip", bodyKit: BODYKIT_LABEL, railSaddle: "Rail saddle" }, FOLD_BOM = { flatbed: "FLATBED", standoff: "STANDOFFS", links: "LINKS", geometry: "LINK GEOMETRY", plate: "LICENSE PLATE", gear: "GEARS", gearing: "GEARING", weight: "WEIGHT AND TIP ANGLES", bodyKit: BODYKIT_LABEL.toUpperCase() + " PARTS", railSaddle: "BODY MOUNTS: RAIL SADDLE / TIE-BRACE" };
  const FOLD_TAB = { railSaddle: "Body mounts" }; // v0.19.0: the tab a folded-in pane is on, when it has no button of its own
  const BUMPERS = { bumper: () => BumperApp, rearBumper: () => RearBumperApp }; // v0.6.0: the two bumper tabs (Rear_Bumper_Designer_Spec.md §6, §10)
  const view = { explode: 0, showRails: true, showScrews: true, ghosts: true };

  /* ---------------- viewport proxies ---------------- */
  let pendingSkid = null, pendingAdaptor = null;
  S.viewport = {
    setSkid(pos, M, P) { pendingSkid = { pos, M, P }; if (VP && VP.ok) VP.setSkid(pos, M, P); },
    setAdaptor(a) { pendingAdaptor = a; if (VP && VP.ok) VP.setAdaptor(a); }, // v0.3.9
    resetView(t) { if (VP && VP.ok) VP.resetView(t); }
  };
  S.setExtra = (key, list, opts) => { if (VP && VP.setExtra) VP.setExtra(key, list, opts); };
  // v0.27.0 (D9): Iso / Top / Side / End, the keyboard's way to turn the part. Z is up; the part is fitted again.
  S.viewPreset = k => {
    if (!VP || !VP.ok) return; const t = VP.getTab(), c = VP.cams[t]; if (!c) return;
    const P = { top: [-Math.PI / 2, 0.05], side: [-Math.PI / 2, Math.PI / 2 - 0.05], end: [0, Math.PI / 2 - 0.05] }[k];
    if (!P) { VP.resetView(t); return; }
    c.yaw = P[0]; c.pitch = P[1]; VP.fit(t); VP.invalidate();
  };
  S.refitExtra = key => { if (VP && VP.ok && VP.cams[key]) { VP.cams[key].fit = false; if (VP.getTab() === key) VP.fit(key); } };

  /* ---------------- downloads ---------------- */
  // v0.13.0 (Release B): the page's one download (every tab saves through Shell.download); returns the name
  function download(bytes, name, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(bytes instanceof Blob ? bytes : new Blob([bytes], { type: type || "application/octet-stream" }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    return name;
  }
  S.download = download;
  function shortOf(name) { const r = parseExportName(name); if (!r.ok) return name;
    if (BUMPER_KINDS.includes(r.kind) || r.kind === "acc") return name.replace(/\.(stl|3mf)$/i, "").slice(0, 48);
    return r.kind === "skid" ? skidName(Object.assign({}, r.tokens), "short") : r.kind === "adaptor" ? adaptorName(Object.assign({}, r.tokens), "short") : sliderName(Object.assign({}, r.tokens), "short"); }
  function header(name) { return `${shortOf(name)} RSSD v${APP_VERSION}`; }
  S.saveSTL = (pos, name) => { const b = stlBytes(pos, header(name)); download(b, name, "model/stl"); return b.buffer; };

  /* ---------------- design state + tag ---------------- */
  function stripUi(o, keys) { const c = Object.assign({}, o); keys.forEach(k => delete c[k]); return c; }
  // v0.24.0 (Remove_Colour_and_Material_Options_Spec.md §9): the material settings were retired. Each goes back in, at its
  // v0.23.0 default and in the form the page read it (strings from the selects and inputs), for the hash only, so every set
  // keeps its tag. canonicalJSON sorts the keys, so where they go doesn't matter.
  const TAG_LEGACY = { skid: { material: "PETG" }, slider: { material: "pa6cf", filamentPrice: "28" }, bumper: { bpMat: "PETG" } };
  const tagLegacy = (o, add) => Object.assign({}, add, o);
  function designState(withBumper) { // withBumper: true / "bumper" (the front), "rearBumper"
    const l = Link.getState(); ["explode", "showRails", "showScrews", "ghosts", "nameDetail", "railSide"].forEach(k => delete l[k]);
    // keys added after v0.3.3 only count once they leave their default, so older sets keep their tags
    (typeof LINK_UNHASHED_DEFAULTS !== "undefined" ? LINK_UNHASHED_DEFAULTS : []).forEach(k => { if (JSON.stringify(l[k]) === JSON.stringify(LINK_DEFAULTS[k])) delete l[k]; });
    if (!(+l.pitch)) { delete l.pitch; delete l.pitchPivot; } // v0.3.7: the pivot only matters once there is a pitch
    const d = { skid: tagLegacy(stripUi(SkidApp.getState(), ["_mode", "_blockPat"]), TAG_LEGACY.skid), slider: tagLegacy(stripUi(SliderApp.designState(), ["_mode", "_open", "_planView"]), TAG_LEGACY.slider), link: l, parts };
    // v0.4.0: the bumper counts in the tag only while it is in the set, so every older set keeps its tag
    if (withBumper === true || withBumper === "bumper" || inc.bumper) d.bumper = tagLegacy(BumperApp.designState(), TAG_LEGACY.bumper);
    // v0.6.0: the rear bumper the same way: only while it is in the set (or for its own file names), so every older set keeps its tag
    if (withBumper === "rearBumper" || inc.rearBumper) d.rearBumper = tagLegacy(RearBumperApp.designState(), TAG_LEGACY.bumper);
    return d;
  }
  const tag = () => setTag(designState());
  S.tag = tag;
  S.tagIncl = which => setTag(designState(which || "bumper")); // the tag of this set with that bumper in it (its file names use it, in the set or not)
  /* ---------------- v0.12.0 (Release A): tabs boot when first needed ----------------
     The Skid, Slider and Front bumper tabs boot with the page (the set, the link and the rear's width need them). Every other
     tab boots the first time it is opened, joins the set, or is asked for something only a built tab has (a file, a tag, an
     export…). Until then it keeps the settings it was opened with (from the link, or none = the fresh page's) and answers
     busy() = false and current() = null; its line in the link is those settings as they came in (none for a fresh tab). */
  const LAZY = { rearBumper: () => RearBumperApp, accessories: () => AccessoryApp, bodyMount: () => BodyMountApp, batteryTray: () => BatteryTrayApp, ...FOLD };
  const LAZY_KEYS = Object.keys(LAZY), lazyUp = {}, lazyInit = {}, lazyFresh = {}, lazyBoot = {};
  let lazyDepth = 0;
  // what an unbooted tab answers without booting (pure lookups and plain checkbox setters run as they are)
  const LAZY_IDLE = { busy: () => false, current: () => null, skidChanged: () => {}, frontChanged: () => {}, recipe: () => null };
  const LAZY_PURE = new Set(["looksLike", "looksLikeRecipe", "looksLikeBodyMount", "looksLikeBatteryTray", "decodeLegacy", "standardRecipe", "hasBumperKeys", "setInSetBox", "setInZipBox", "rearBumperOn", "loaded", "otherStyle"]); // v0.18.0: + the Flatbed's two pure lookups
  function guardLazy() {
    LAZY_KEYS.forEach(k => {
      const A = LAZY[k](); lazyUp[k] = false; lazyBoot[k] = A.boot;
      Object.keys(A).forEach(m => { const f = A[m]; if (typeof f !== "function" || m === "boot" || LAZY_PURE.has(m)) return;
        A[m] = function () { if (!lazyUp[k]) { if (m in LAZY_IDLE) return LAZY_IDLE[m](); ensure(k); } return f.apply(this, arguments); }; });
      A.boot = state => { lazyInit[k] = state || null; }; // the shell boots it (ensure); a call to boot() before then only keeps the settings
    });
  }
  function ensure(k) {
    if (!LAZY[k] || lazyUp[k] !== false) return;
    lazyUp[k] = true; lazyDepth++;
    try {
      const st = lazyInit[k] || null;
      lazyBoot[k](st);
      if (!st) { try { lazyFresh[k] = LAZY[k]().getState(); } catch (_) {} } // the fresh page's settings, to go back to when a link has none
      if (k === "plate") loadPlateFonts();
      syncInc();
      if (typeof UI !== "undefined" && UI.paneBooted) UI.paneBooted(PRE[k] + "-app");
      if (tabKitReady) TabKit.tabBooted(k); // v0.13.0: the app-wide Basic / Advanced, the dock layout
    } finally { lazyDepth--; }
  }
  S.ensure = ensure;
  // v0.15.0 (small Release D): the truck's scale, from the Slider tab's Vehicle scale (1/10 unless picked otherwise). A fresh
  // Accessories item and a fresh License plate open at it, so a new design's parts agree; links and files keep their own
  S.truckScale = () => { try { const v = document.getElementById("sl-vehiclePreset"); return [24, 18, 10, 8][+v.value] || 10; } catch (_) { return 10; } }; S.lazyPending = k => lazyUp[k] === false;
  let tabKitReady = false;
  // a lazy tab's line in the link: its own state once booted; before that the settings it came with (none: the fresh page's)
  const lazyState = k => lazyUp[k] ? LAZY[k]().getState() : (lazyInit[k] ? retiredOut(k, lazyInit[k]) : undefined);
  /* v0.24.0 (Remove_Colour_and_Material_Options_Spec.md): a tab that hasn't booted passes on the settings it came with; an older
     design's colour and material keys are taken out (as the tab itself would on load), so a save never writes them again.
     The Flatbed's material becomes its shrink and fit first, and the Gear's material and infill go to the tag's _tag (both as
     those tabs do when they load it). */
  const FB_LEGACY = { PETG: [0.2, 0.3], ASA: [0.5, 0.35], ABS: [0.7, 0.35], PC: [0.6, 0.4], "PA6-CF": [0.3, 0.3], "TPU 95A": [0, 0.3] };
  function retiredOut(k, v) {
    if (!v || typeof v !== "object") return v;
    const o = JSON.parse(JSON.stringify(v)), del = (x, ...ks) => { if (x && typeof x === "object") ks.forEach(q => delete x[q]); };
    if (k === "accessories") { del(o.print, "material"); for (const b of Object.values(o)) if (b && b.mount) for (const q of Object.keys(b.mount)) if (/^c_|^color$/.test(q)) delete b.mount[q]; }
    else if (k === "flatbed") { const lm = o.print && FB_LEGACY[o.print.material];
      if (lm && o.print.shrink == null && lm[0] !== 0) o.print.shrink = lm[0];
      if (lm && o.mnt && o.mnt.fit == null && lm[1] !== 0.25) o.mnt.fit = lm[1];
      del(o.print, "material"); del(o.mnt, "material"); del(o.rack, "material"); del(o.cage, "material"); del(o.tab, "material"); del(o.weld, "tint"); }
    else if (k === "gear") { if ("material" in o || "infill" in o) o._tag = { m: o.material != null ? String(o.material) : (o._tag || {}).m, i: o.infill != null ? String(o.infill) : (o._tag || {}).i }; del(o, "material", "infill"); }
    else if (k === "rearBumper") del(o, "bpMat");
    else if (k === "links") del(o, "material", "filaDiam");
    else if (k === "batteryTray") del(o, "material", "filamentPrice");
    else if (k === "railSaddle") del(o, "material", "infill");
    else if (k === "plate") del(o, "material");
    return o;
  }
  // a design that has no line for a lazy tab means that tab as on the fresh page
  function putLazy(k, v, apply) {
    if (!lazyUp[k]) { lazyInit[k] = v || null; return; }
    if (v) apply(v); else if (lazyFresh[k]) apply(lazyFresh[k]);
  }
  /* v0.12.0: the Plate tab's lettering fonts (15 families) are requested when that tab boots, not with the page; its
     next build waits for them (plate-ui.js ensureFontsReady), and it builds once more when the stylesheet arrives */
  let plateFontsAsked = false;
  function loadPlateFonts() {
    if (plateFontsAsked || typeof PLATE_FONTS === "undefined") return; plateFontsAsked = true;
    try { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = PLATE_FONTS; l.id = "plateFonts";
      l.addEventListener("load", () => { try { if (lazyUp.plate && PlateApp.refresh) PlateApp.refresh(); } catch (_) {} });
      document.head.appendChild(l); } catch (_) {}
  }
  function fullState() { return { v: 1, skid: SkidApp.getState(), slider: SliderApp.getState(), bumper: BumperApp.getState(), rearBumper: lazyState("rearBumper"), accessories: lazyState("accessories"), bodyMount: lazyState("bodyMount"), batteryTray: lazyState("batteryTray"), ...Object.fromEntries(FOLD_KEYS.map(k => [k, lazyState(k)])), link: Link.getState(), ui: { tab, parts: Object.assign({}, want), inc: Object.assign({}, inc), lazy: 1 } }; }
  const b64e = s => btoa(unescape(encodeURIComponent(s)));
  const b64d = s => { try { return decodeURIComponent(escape(atob(s))); } catch (e) { return atob(s); } };
  S.fullState = () => fullState(); // v0.19.0: the rail saddle's Undo (HOST.offerUndo) keeps the page with that tab as it was
  function linkHash() { return "#cfg=" + b64e(JSON.stringify(fullState())); } // the full, readable form (BOM.txt; old pages read it too)
  /* v0.12.0 (Release A): the address bar and Copy link carry "#z=": the same JSON, deflate-raw compressed (the browser's own
     CompressionStream) and base64url, about a third of the length. Every older "#cfg=" link still opens. A browser without
     CompressionStream keeps writing "#cfg=". */
  const CAN_Z = typeof CompressionStream === "function" && typeof DecompressionStream === "function";
  const b64u = bytes => { let b = ""; for (let i = 0; i < bytes.length; i += 0x8000) b += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  const unb64u = t => { const b = atob(t.replace(/-/g, "+").replace(/_/g, "/")), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  async function packZ(json) { const st = new Blob([json]).stream().pipeThrough(new CompressionStream("deflate-raw")); return "#z=" + b64u(new Uint8Array(await new Response(st).arrayBuffer())); }
  async function unpackZ(t) { const st = new Blob([unb64u(t)]).stream().pipeThrough(new DecompressionStream("deflate-raw")); return new Response(st).text(); }
  const zOf = text => { const m = String(text || "").match(/(?:^|[#&?\s/])z=([A-Za-z0-9_-]+)/); return m ? m[1] : null; };
  // decodeAny for any text that may be a "#z=" link (async: decompression is)
  async function decodeAnyAsync(text) { const z = zOf(text); if (!z) return decodeAny(text); try { return decodeAny(await unpackZ(z)); } catch (e) { console.warn("Could not read the #z= link:", e); return null; } }
  S.decodeAnyAsync = decodeAnyAsync;
  let hashPending = false, lastJson = "", saveSeq = 0, saving = null;
  function saveNow() {
    clearTimeout(hashT); hashPending = false;
    let json = null; try { json = JSON.stringify(fullState()); } catch (e) { console.warn(e); }
    if (S.syncUndoSelects) S.syncUndoSelects();
    if (json !== null) H.note(JSON.parse(json)); // v0.39.0: every save is looked at for the undo list
    if (json === null || (json === lastJson && lastHash)) return saving || Promise.resolve(lastHash);
    lastJson = json; const seq = ++saveSeq;
    const write = h => { if (seq === saveSeq) { lastHash = h; try { history.replaceState(null, "", h); } catch (_) {} } return lastHash; };
    if (!CAN_Z) return Promise.resolve(write("#cfg=" + b64e(json)));
    const p = packZ(json).then(write, e => { console.warn(e); return write("#cfg=" + b64e(json)); });
    saving = p; p.then(() => { if (saving === p) saving = null; });
    return p;
  }
  S.persistSoon = () => { if (!booted) return; if (lazyDepth) return S.persistQuiet(); if (S.clearUndoOnEdit) S.clearUndoOnEdit(); clearTimeout(hashT); hashPending = true; hashT = setTimeout(saveNow, 400); };
  S.persistQuiet = () => { if (!booted) return; clearTimeout(hashT); hashPending = true; hashT = setTimeout(saveNow, 400); }; // a save that isn't an edit (keeps an import's Undo)
  /* Test hook (test-speedup spec T3): resolves once no rebuild is queued anywhere (skid frame, slider timer, Assembly frame, any
     part registered in S.busyHooks) for two frames in a row, saving a pending link at once instead of after its 400 ms.
     Browser tests await this instead of sleeping. Resolves true when idle, false after maxMs. */
  S.busyHooks = [];
  S.whenIdle = (maxMs = 20000) => new Promise(res => {
    const t0 = performance.now(); let calm = 0;
    if (VP && VP.ok && VP.invalidate) VP.invalidate(); // v0.12.0: draw whatever a test (or a tool) changed directly
    const tick = () => {
      const busy = !!saving || SkidApp.busy() || SliderApp.busy() || BumperApp.busy() || RearBumperApp.busy() || AccessoryApp.busy() || BodyMountApp.busy() || BatteryTrayApp.busy() || FOLD_KEYS.some(k => FOLD[k]().busy()) || !!asRaf || S.busyHooks.some(f => f());
      if (!busy && hashPending) saveNow();
      calm = busy || saving ? 0 : calm + 1;
      if (calm >= 2) res(true); else if (performance.now() - t0 > maxMs) res(false); else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  S.copyLink = async (btn, label) => {
    await saveNow(); const txt = location.href.split("#")[0] + lastHash;
    const done = () => { btn.textContent = "Copied!"; setTimeout(() => { btn.textContent = label; }, 1800); };
    const fallback = () => { const ta = document.createElement("textarea"); ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); done(); } catch (_) { btn.textContent = "Link is in the address bar"; } ta.remove(); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(txt).then(done, fallback); else fallback();
  };
  // v0.19.0 (D9): a Body Mount Generator design in one of the styles this app doesn't build
  const otherStyleMsg = st => `That's a ${String(st).replace(/\s*\(.*\)$/, "").toLowerCase()} mount from the Body Mount Generator. The Body mounts tab builds rail saddles and the tie-brace; open it in the generator.`;
  /* decode any #cfg= payload: the combined object, or either app's old link */
  function decodeAny(text) {
    if (!text) return null;
    let s = String(text).trim(); const m = s.match(/cfg=([^&\s]+)/); if (m) s = m[1];
    let o = null;
    try { o = readDesign(b64d(decodeURIComponent(s))); } catch (e) { try { o = readDesign(s); } catch (_) { o = null; } }
    // v0.5.0: the standalone accessory generator's link (URL-safe base64 of its recipe, v1–v3) or recipe file
    // v0.28.0 (B1): a stray "%" (e.g. "100%") made decodeURIComponent throw here, so the import failed with no message
    if (!o || typeof o !== "object") { let u = s; try { u = decodeURIComponent(s); } catch (_) { return null; } const r = AccessoryApp.decodeLegacy(u); return r ? { kind: "acc", o: r } : null; }
    if (AccessoryApp.looksLikeRecipe(o)) return { kind: "acc", o };
    if (o.recipe && AccessoryApp.looksLikeRecipe(o.recipe)) return { kind: "acc", o: o.recipe };
    if (o.v === 1 && (o.skid || o.slider || o.ui || o.link || o.bumper || o.rearBumper || o.bodyMount || o.batteryTray || FOLD_KEYS.some(k => o[k]))) return { kind: "combined", o };
    for (const k of FOLD_KEYS) if (FOLD[k]().looksLike(o)) return { kind: "fold", key: k, o }; // v0.10.0: a standalone standoff / link / plate link or config
    if (BatteryTrayApp.looksLikeBatteryTray(o)) return { kind: "bt", o }; // v0.9.0: the standalone battery tray generator's link or config
    if ("lenX" in o || "widY" in o) return { kind: "skid", o };
    if (BumperApp.hasBumperKeys(o)) return { kind: "skid", o }; // a standalone bumper-only object: the bumper half
    if ("sliderLength" in o || "taperSide" in o) return { kind: "slider", o };
    return null;
  }
  /* apply a decoded link; legacy halves fill their half only */
  // v0.13.0: a link, a file or an Undo can carry each tab's old Basic / Advanced: the app-wide switch wins again after it
  function applyDecoded(d, fresh) { const r = applyDecoded0(d, fresh); if (!fresh && typeof TabKit !== "undefined") TabKit.reapply(); return r; }
  function applyDecoded0(d, fresh) {
    if (d.kind === "combined") {
      const o = d.o;
      want = Object.assign({ skid: true, slider: true }, (o.ui && o.ui.parts) || {}); syncParts();
      inc = Object.assign({ bumper: false, rearBumper: false, accessories: false, bodyMount: false, batteryTray: false, standoff: false, links: false, plate: false, gear: false, geometry: false, gearing: false, weight: false, bodyKit: false, flatbed: false, railSaddle: false }, (o.ui && o.ui.inc) || {});
      Link.setState(o.link || {});
      const on = k => !d.only || d.only.has(k); // v0.39.0: an undo step only touches the tabs it changes
      if (!fresh) { if (o.skid && on("skid")) SkidApp.applyState(o.skid); if (o.slider && on("slider")) SliderApp.applyState(o.slider); SliderApp.applyLinkState(Link.st); if (o.bumper && on("bumper")) BumperApp.applyState(o.bumper);
        // v0.12.0: a tab not booted yet just keeps the new settings; a v0.12.0+ link (ui.lazy) leaves a fresh tab out, so there a
        // missing line means the fresh page's (an older link with no line for a tab leaves that tab as it is, as before)
        const omit = !!(o.ui && o.ui.lazy), put = (k, apply) => { if ((o[k] || omit) && on(k)) putLazy(k, o[k], apply); };
        put("rearBumper", v => RearBumperApp.applyState(v)); put("accessories", v => AccessoryApp.applyRecipe(v, true)); put("bodyMount", v => BodyMountApp.applyState(v)); put("batteryTray", v => BatteryTrayApp.applyState(v));
        FOLD_KEYS.forEach(k => put(k, v => FOLD[k]().applyState(v)));
        LAZY_KEYS.forEach(k => { if (inc[k]) ensure(k); }); syncInc(); }
      return { skid: o.skid || null, slider: o.slider || null, bumper: o.bumper || null, rearBumper: o.rearBumper || null, accessories: o.accessories || null, bodyMount: o.bodyMount || null, batteryTray: o.batteryTray || null, ...Object.fromEntries(FOLD_KEYS.map(k => [k, o[k] || null])), tab: o.ui && o.ui.tab };
    }
    if (d.kind === "acc") { if (!fresh) AccessoryApp.applyRecipe(d.o); return { skid: null, slider: null, accessories: d.o, tab: "accessories", legacy: "acc" }; }
    if (d.kind === "bt") { if (!fresh) BatteryTrayApp.applyState(d.o); return { skid: null, slider: null, batteryTray: d.o, tab: "batteryTray", legacy: "bt" }; } // v0.9.0
    if (d.kind === "fold") { if (!fresh) FOLD[d.key]().applyState(d.o); return { skid: null, slider: null, [d.key]: d.o, tab: d.key, legacy: "fold" }; } // v0.10.0
    if (d.kind === "skid") { // the standalone skid generator's link: the skid half, and its front-bumper settings (v0.5.0 links) for the Bumper tab
      const bp = BumperApp.hasBumperKeys(d.o) ? d.o : null, onlyBumper = !("lenX" in d.o || "widY" in d.o);
      if (!fresh) { if (!onlyBumper) SkidApp.applyState(d.o); if (bp) BumperApp.applyState(bp, true); }
      return { skid: onlyBumper ? null : d.o, slider: null, bumper: bp, bumperLegacy: !!bp, tab: bp && (d.o._part === "bumper" || onlyBumper) ? "bumper" : "skid", legacy: "skid" }; }
    // an old slider link keeps its own frame mount and its own holes, so it builds byte-identically
    Link.st.matchHoles = false;
    if (!fresh) { SliderApp.applyState(d.o); SliderApp.applyLinkState(Link.st); }
    return { skid: null, slider: d.o, tab: "slider", legacy: "slider" };
  }

  /* ---------------- updates from the apps ---------------- */
  /* v0.3.3: the skid tab's own rail-bolt readout — same rule and drill as the Assembly, measured on the build passed in */
  S.railSpacing = (P, M) => { try { return (typeof Link !== "undefined") ? Link.railBoltSpacing(null, null, { P, M }) : null; } catch (e) { console.warn(e); return null; } };
  S.onSkidUpdate = (CUR, R, draft) => {
    skidInfo = CUR; const moved = syncParts();
    if (typeof Dims !== "undefined" && booted) Dims.refresh("skid");
    if (!booted) return;
    if (!draft) { BumperApp.skidChanged(); RearBumperApp.skidChanged(); }
    /* v0.28.0 (E1): the slider is rebuilt only when something it reads from the skid changed: the rail faces Link
       measures (its ifaces) and the handful of skid values link.js reads. A skid edit elsewhere (pattern, text...) just
       refreshes the Assembly, as the rebuild would have. */
    if (moved) { lastSliderSkidKey = null; SliderApp.requestUpdate(); }
    else if (!draft && Link.getParts().slider) { const k = sliderSkidKey(); if (k === null || k !== lastSliderSkidKey) { lastSliderSkidKey = k; SliderApp.requestUpdate(); } else scheduleAssembly(); }
    else { if (!Link.getParts().slider) lastSliderSkidKey = null; scheduleAssembly(); }
  };
  let lastSliderSkidKey = null;
  const SLIDER_SKID_KEYS = ["widY", "railThk", "engage", "thkZ", "presetBody", "lenX", "frontEnd", "bSame"]; // every skP.* link.js reads for a build
  function sliderSkidKey() {
    try { const I = parts.skid && skidInfo ? Link.ifaces() : null; if (!I) return null; return JSON.stringify([I.plus, I.minus, I.same, SLIDER_SKID_KEYS.map(k => skidInfo.P[k])]); }
    catch (e) { return null; }
  }
  function toT(pos, ctx, side) {
    const s = ctx.sm[side], flip = ctx.plc.flips(s), out = new Float32Array(pos.length);
    for (let i = 0; i < pos.length; i += 9) for (let k = 0; k < 3; k++) {
      const j = flip ? [0, 2, 1][k] : k, b = i + j * 3, q = ctx.plc.toT(s, pos[b], pos[b + 1], pos[b + 2]);
      out[i + k * 3] = q[0]; out[i + k * 3 + 1] = q[1]; out[i + k * 3 + 2] = q[2];
    }
    return out;
  }
  S.onSliderUpdate = lb => {
    sliderInfo = lb;
    lastSliderSkidKey = Link.getParts().slider ? sliderSkidKey() : null; // v0.28.0 (E1): the skid this build read, so the next skid edit can be compared with it
    if (typeof Dims !== "undefined" && booted) Dims.refresh("slider");
    if (typeof Handles !== "undefined") Handles.refresh(); // v0.39.0
    const ctx = lb.P._sk;
    if (VP && VP.ok) {
      // front: which way the truck's front is along X (v0.3.6 arrow): the skid's front when linked, the slider's x = 0 end otherwise
      if (ctx) VP.setSliders({ mode: "T", R: toT(lb.built.pos, ctx, "R"), L: toT(lb.builtL.pos, ctx, "L"), sR: ctx.sm.R, sL: ctx.sm.L, front: ctx.plc.f });
      else VP.setSliders({ mode: "world", R: lb.world, L: lb.mirrored, front: -1 });
    }
    scheduleAssembly();
  };
  S.onBumperUpdate = which => { which = which || "bumper"; if (typeof Dims !== "undefined" && booted) Dims.refresh(which); if (inc[which]) scheduleAssembly(); if (which === "bumper" && booted) RearBumperApp.frontChanged(); }; // v0.6.0: the rear can follow the front's width
  S.onAccessoryUpdate = () => { if (typeof Dims !== "undefined" && booted) Dims.refresh("accessories"); if (inc.accessories && tab === "assembly") scheduleAssembly(); };
  // v0.8.0: the body mount, like the accessory: its own tag, never in the set tag; "inc" puts its STLs in the set ZIP
  S.onBodyMountUpdate = () => { if (typeof Dims !== "undefined" && booted) Dims.refresh("bodyMount"); if (inc.bodyMount && tab === "assembly") scheduleAssembly(); };
  S.onFoldUpdate = key => { if (key === "railSaddle") syncMountSw(); if (key === "flatbed") twoRearNote(); if (typeof Dims !== "undefined" && booted) Dims.refresh(key); if (inc[key] && tab === "assembly") scheduleAssembly(); }; // v0.10.0
  S.onBatteryTrayUpdate = () => { if (typeof Dims !== "undefined" && booted) Dims.refresh("batteryTray"); if (inc.batteryTray && tab === "assembly") scheduleAssembly(); }; // v0.9.0
  function syncInc() { BumperApp.setInSetBox(inc.bumper); RearBumperApp.setInSetBox(inc.rearBumper); AccessoryApp.setInZipBox(inc.accessories); BodyMountApp.setInZipBox(inc.bodyMount); BatteryTrayApp.setInZipBox(inc.batteryTray); FOLD_KEYS.forEach(k => { FOLD[k]().setInZipBox(inc[k]); const c = $s("as-part-" + k); if (c) c.checked = inc[k]; }); const c = $s("as-partBumper"); if (c) c.checked = inc.bumper; const r = $s("as-partRearBumper"); if (r) r.checked = inc.rearBumper; const a = $s("as-partAcc"); if (a) a.checked = inc.accessories; const m = $s("as-partBm"); if (m) m.checked = inc.bodyMount;
    if (VP && VP.ok) VP.setOptions({ parts: Object.assign({}, parts, inc) }); twoRearNote(); }
  // v0.18.0 (Flatbed_Foldin_Spec.md D8): the flatbed's own rear bumper and the Rear bumper tab's would sit in the same place
  function twoRear() { try { return !!(inc.flatbed && inc.rearBumper && FlatbedApp.rearBumperOn(lazyState("flatbed"))); } catch (_) { return false; } }
  /* v0.41.0 (Rail_Measurements_and_Presets_Spec.md R4): the Flatbed's rail top and the one the bumpers' rails give, both above the ground */
  // v0.64.0: the flatbed and the bumpers on two different measured frames
  function framesDiffer() {
    try {
      if (!inc.flatbed || !(inc.bumper || inc.rearBumper)) return "";
      const F = lazyState("flatbed"), k = BumperApp.readP().bpRails, on = { fp73: "std73", fskid: "fwd" }[F && F.veh && F.veh.preset], S = BumperApp.railSets;
      return on && S[k] && on !== k ? `Different rails: the Flatbed is on ${S[on].label}, the bumpers on ${S[k].label}. ` : "";
    } catch (_) { return ""; }
  }
  const BELLY_Z = 43; // the belly clearance the rear's slot height starts from
  function railTopNote() {
    const el = $s("as-railTop"); if (!el) return; let t = "";
    try {
      const R = inc.flatbed && (inc.bumper || inc.rearBumper) ? BumperApp.railTop() : null, F = R && lazyState("flatbed");
      if (F && F.rail && +F.rail.top > 0) {
        const b = inc.rearBumper && lazyUp.rearBumper ? RearBumperApp.bellyZ() : null, belly = b === null ? BELLY_Z : b, z = belly + R.z;
        if (Math.abs(z - +F.rail.top) > 10) t = `Heights differ: the Flatbed has the rail tops ${Math.round(+F.rail.top)} above the ground. The bumpers' rails put them at about ${Math.round(z)}, with the skid's belly ${Math.round(belly)} up. Measure your ride height, then set Frame top height on the Flatbed tab.`;
      }
    } catch (_) { t = ""; }
    t = framesDiffer() + t; el.textContent = t; el.hidden = !t;
  }
  function twoRearNote() { const w = $s("as-twoRear"); if (w) w.hidden = !twoRear(); }
  S.setInc = (k, v) => { inc[k] = !!v; if (inc[k]) ensure(k); syncInc(); refreshAssembly(); S.persistSoon(); };
  S.inc = () => Object.assign({}, inc);
  function scheduleAssembly() { if (!asRaf) asRaf = requestAnimationFrame(() => { asRaf = 0; refreshAssembly(); }); }

  /* ---------------- tokens & names ---------------- */
  const level = () => Link.st.nameDetail || "standard";
  function skidTokens() {
    const P = SkidApp.readP(), t = SkidApp.exportTokens(P), M = skidInfo && skidInfo.M;
    const out = Object.assign({ tag: tag() }, t);
    delete out.tower; if (t.tower) out.tower = true;
    const b = M ? M.bolts : [];
    const A = b.find(q => q.end === "A"), B = b.find(q => q.end === "B");
    if (A && B) out.bs = fT(Math.abs(A.x - B.x));
    if (b.length) { out.bz = (A && B && Math.abs(A.z - B.z) > 1e-9) ? [fT(A.z), fT(B.z)] : [fT((A || B).z)]; out.bd = fT(P.boltD); }
    out.rt = fT(P.railThk);
    ["pat", "link", "flare", "seat", "belly", "rh"].forEach(k => { if (!out[k]) delete out[k]; });
    return out;
  }
  function sliderTokens(side) {
    const lb = SliderApp.last(); if (!lb) return null;
    const P = lb.P, ctx = P._sk, t = { tag: tag(), side };
    t.dims = [fT(P.sliderLength), fT(P.sliderWidth), fT(P.thicknessPeak)];
    t.thk = [fT(P.thicknessInboard), fT(P.thicknessOutboard)];
    t.tip = [fT(P.thicknessFront), fT(P.thicknessRear)];
    t.pk = [fT(P.taperPeakPosition), fT(P.taperSharpness)];
    const mode = P.frameMountStyle === "integrated" ? "thrubody" : (ctx && ctx.skidMode) ? "skidtab" : P.mountTabEnabled ? "frametab" : "";
    if (mode) t.mount = mode;
    const sd = side === "L" ? "L" : "R";
    if (mode === "skidtab") {
      const lay = ctx.lays[sd], RI = ctx.RI[sd], hs = lay.holes.filter(h => h.onFace);
      t.tab = [fT(ctx.o.thick), fT(RI.zRange[1] - RI.zRange[0]), fT(RI.xRange[1] - RI.xRange[0])];
      if (ctx.o.margin > 0) t.margin = fT(ctx.o.margin);
      if (hs.length) { t.holes = [String(hs.length), hs[0].nominal, fT(hs[0].d)]; if (hs[0].cbOn) t.cb = [fT(hs[0].cbD), fT(hs[0].cbDepth)]; }
    } else if (mode === "frametab") {
      const sp = SliderApp.core.mountTabSpan(P), n = SliderApp.core.tabMountEntriesFor(P, P.mountPositions || [], sp[0], sp[1]).length;
      t.tab = [fT(P.mountTabThickness), fT(P.mountTabWidth), fT(sp[1] - sp[0])];
      if (n) t.holes = [String(n), Link.IF.holeNominal(P.mountHoleDia).size, fT(P.mountHoleDia)];
      if (P.tabMountStyle === "through" && P.tabCounterboreEnabled) t.cb = [fT(P.tabCounterboreDiameter), fT(P.tabCounterboreDepth)];
    } else if (mode === "thrubody") {
      const n = SliderApp.core.integratedBoltSpecs(P, P.sliderWidth).length;
      if (n) t.holes = [String(n), Link.IF.holeNominal(P.intBoltDia).size, fT(P.intBoltDia)];
    }
    if (ctx) t.at = [fT(ctx.plc.skidAtX), fT(ctx.plc.bodyTopZ)];
    if (ctx && ctx.plc.pitch) t.pitch = (ctx.plc.pitch > 0 ? "+" : "") + fT(ctx.plc.pitch) + ({ rear: "r", skid: "s", front: "f" }[ctx.plc.pivot] || "r");
    if (ctx && P._copy && P._copy.smooth) t.cp = `S${fT(P._copy.radius)}h${fT(P._copy.hug)}${P._copy.mode === "own" ? "o" : "t"}${P._copy.edges ? "k" : ""}`; // v0.3.8 (Exact sets keep their v0.3.7 names); v0.5.3 "k": Top set, the bottom kept on the skid
    if (P.lipEnabled) t.lip = fT(P.lipHeight);
    { const ss = P.strapSlotSide === "L" || P.strapSlotSide === "R" ? P.strapSlotSide : ""; // v0.25.0: one-sided slots carry the side; the plain slider no token
      if (P.strapSlotsEnabled && (!ss || side === "LR" || side === ss)) t.straps = String(P.strapCount) + ss; }
    { const n = (P.fitCuts || []).filter(c => !c.twoAngle).length; if (n) t.cuts = String(n); }
    if (P.flatBody) t.flat = fT(P.flatThickness);
    if (P.endWallOn) t.endw = fT(P.endWallThickness);
    if (P.endTabOn) t.endt = [fT(P.endTabWidth), fT(P.endTabHeight)];
    if ((mode === "frametab" || mode === "skidtab") && (P.tabReinfMode === "auto" || P.tabReinfMode === "custom")) {
      const au = P.tabReinfMode === "auto";
      const rf = (au || P.tabFilletOn ? "F" : "") + (au || P.tabGussetOn ? "G" : "") + (au || P.tabEmbedDeep ? "E" : "");
      if (rf) t.rf = rf;
    }
    if (P.edgeChamfer > 0) t.chf = fT(P.edgeChamfer);
    return t;
  }
  const skidFile = () => skidName(skidTokens(), level());
  /* v0.3.9 adaptor plate: built with the skid while its tick box is on (and the skid is in the set) */
  const adaptorOn = () => { const a = parts.skid ? SkidApp.adaptor() : null; return a && a.ok ? a : null; };
  function adaptorTokens() {
    const a = adaptorOn(); if (!a) return null;
    const A = a.info.A, P = SkidApp.readP(), f = v => fT(v);
    return { tag: tag(), ad: `ad${f(a.info.T)}t${f(a.info.travel)}c${f(A.adSlotCC)}`, off: (A.adSlotOff >= 0 ? "+" : "-") + f(Math.abs(A.adSlotOff)),
      hole: A.adHole === "insert" ? "ins4.1" : "tap" + f(A.adPilotD), csk: `${f(A.adCskD)}x${A.adCskAng}` };
  }
  const adaptorFile = () => { const t = adaptorTokens(); return t ? adaptorName(t, level()) : null; };
  /* v0.69.0: the shell skid's transmission plate. Never there together with the adaptor plate, so it shares its row, button and view */
  const plateNow = () => (SkidApp.transPlate ? SkidApp.transPlate() : null), plateOn = () => (parts.skid ? plateNow() : null);
  const plateFile = () => { const a = plateNow(); return a ? `${tag()}_transplate_t${fT(a.info.T)}_${SkidApp.readP().patId}.stl` : null; };
  const sliderFile = side => { const t = sliderTokens(side); return t ? sliderName(t, level()) : null; };

  /* ---------------- meshes for export ---------------- */
  function skidExportPos() { const P = SkidApp.readP(); return SkidApp.exportMesh(P).pos; }
  function sliderPos(which) { const lb = SliderApp.last(); if (!lb) return null;
    if (S.sliderPose() === "truck") return which === "L" ? lb.mirrored : which === "R" ? lb.world : concatF(lb.world, lb.mirrored);
    if (which === "L") return printPose(lb.mirrored, mountDownSign(lb, "L")); if (which === "R") return printPose(lb.world, mountDownSign(lb, "R"));
    const r = printPose(lb.world, mountDownSign(lb, "R")), l = printPose(lb.mirrored, mountDownSign(lb, "L")); return concatF(r, shiftY(l, yMax(r) - yMin(l) + 5)); } // the pair side by side, 5 mm apart
  /* v0.17.0: slider files lie on the bed ready to print. A slider's tab can rise from its flat face, so the file used to lie on
     its rock face: about 200 mm² on the bed and a third of its surface overhanging. Each file now lies on whichever of its own
     faces gives it the most bed (as it was, or turned a quarter onto either side; on the rail side for a Match-skid slider).
     The shape is the same. Export ▾ on the Slider tab can keep the old way ("rssd.sliderPose" = "truck", this browser only). */
  const POSE_KEY = "rssd.sliderPose";
  S.sliderPose = v => { try { if (v) localStorage.setItem(POSE_KEY, v === "truck" ? "truck" : "print"); return localStorage.getItem(POSE_KEY) === "truck" ? "truck" : "print"; } catch (_) { return "print"; } };
  function bedArea(p) { let z0 = Infinity; for (let i = 2; i < p.length; i += 3) if (p[i] < z0) z0 = p[i]; let a = 0;
    for (let i = 0; i < p.length; i += 9) { if (Math.max(p[i + 2], p[i + 5], p[i + 8]) - z0 > 0.02) continue;
      const ux = p[i + 3] - p[i], uy = p[i + 4] - p[i + 1], vx = p[i + 6] - p[i], vy = p[i + 7] - p[i + 1], cz = ux * vy - uy * vx; if (cz < 0) a -= cz / 2; } return a; }
  function layOnSide(p, s) { const o = new Float32Array(p.length); let z0 = Infinity; // s = +1: the +y face down (x, z, -y); -1: the -y face down (x, -z, y)
    for (let i = 0; i < p.length; i += 3) { o[i] = p[i]; o[i + 1] = s * p[i + 2]; o[i + 2] = -s * p[i + 1]; if (o[i + 2] < z0) z0 = o[i + 2]; }
    for (let i = 2; i < o.length; i += 3) o[i] -= z0; return o; } // a turn, not a mirror: the faces keep their winding
  /* v0.25.0 (Slider_Strap_Slots_One_Side_Spec.md §5.1): a slider with a frame tab (Match-skid tab or Frame mount tab) always
     lies mount side down, the face the tab bolts to the rail with, on both the left and right files; no area test. World y
     grows outboard on the right part (y = chassis/2 + u) and the left part is its mirror, so the inboard face is -y on R and
     +y on L; an outboard tab swaps them. Returns the layOnSide sign, or 0 for "no tab: the area test as before". */
  function mountDownSign(lb, side) { const P = lb.P, ctx = P._sk;
    const mode = P.frameMountStyle === "integrated" ? "" : (ctx && ctx.skidMode) ? "skidtab" : P.mountTabEnabled ? "frametab" : "";
    if (!mode) return 0;
    const outboard = mode === "frametab" && P.wallPosition === "outboard";
    return (side === "L") !== outboard ? 1 : -1; }
  function printPose(p, mount) { if (!p) return p;
    if (mount) { const q = layOnSide(p, mount); if (bedArea(q) > 1) return q; } // the mount face is flat on the bed; else fall through
    let best = p, a = bedArea(p); [1, -1].forEach(s => { const q = layOnSide(p, s), b = bedArea(q); if (b > a * 1.5 + 1) { best = q; a = b; } }); return best; }
  const yMin = p => { let m = Infinity; for (let i = 1; i < p.length; i += 3) if (p[i] < m) m = p[i]; return m; }, yMax = p => { let m = -Infinity; for (let i = 1; i < p.length; i += 3) if (p[i] > m) m = p[i]; return m; };
  function shiftY(p, d) { const o = new Float32Array(p); for (let i = 1; i < o.length; i += 3) o[i] += d; return o; }
  function concatF(...a) { const n = a.reduce((s, x) => s + x.length, 0), o = new Float32Array(n); let k = 0; a.forEach(x => { o.set(x, k); k += x.length; }); return o; }
  S.exportPart = kind => {
    if (kind === "skid") return S.saveSTL(skidExportPos(), skidFile());
    if (kind === "adaptor") { const a = adaptorOn(), b = plateOn(); return a ? S.saveSTL(a.print, adaptorFile()) : b ? S.saveSTL(b.print, plateFile()) : null; }
    if (kind === "transplate") { const a = plateNow(); return a ? S.saveSTL(a.print, plateFile()) : null; } // its own tab: in the set or not
    if (kind === "sliderR") return S.saveSTL(sliderPos("R"), sliderFile("R"));
    if (kind === "sliderL") return S.saveSTL(sliderPos("L"), sliderFile("L"));
    if (kind === "sliderPair") return S.saveSTL(sliderPos("LR"), sliderFile("LR"));
    if (kind === "preview") return exportPreview();
    if (kind === "set") return exportSet();
  };
  function assemblyPos() {
    const out = [];
    if (parts.skid && skidInfo && VP && VP.data.skid) out.push(VP.data.skid.pos);
    { const a = adaptorOn() || plateOn(); if (a) out.push(a.truck); }
    const sl = VP && VP.data.sliders; if (parts.slider && sl && sl.mode === "T") { out.push(sl.R, sl.L); }
    if (inc.bumper) out.push(BumperApp.truckPos());
    if (inc.rearBumper) out.push(RearBumperApp.truckPos());
    return concatF(...out);
  }
  function exportPreview() { const name = `${tag()}_assembly_preview_NOT-FOR-PRINTING.stl`; download(stlBytes(assemblyPos(), `${tag()} assembly preview - not for printing RSSD v${APP_VERSION}`), name, "model/stl"); }
  function setFiles() {
    const files = [];
    if (parts.skid) files.push({ name: skidFile(), data: stlBytes(skidExportPos(), header(skidFile())), part: "skid" });
    { const a = adaptorOn(); if (a) { const n = adaptorFile(); files.push({ name: n, data: stlBytes(a.print, header(n)), part: "adaptor" }); } }
    { const a = plateOn(); if (a) { const n = plateFile(); files.push({ name: n, data: stlBytes(a.print, header(n)), part: "transplate" }); } }
    if (parts.slider && SliderApp.last()) { ["L", "R"].forEach(k => { const n = sliderFile(k); files.push({ name: n, data: stlBytes(sliderPos(k), header(n)), part: "slider" + k }); }); }
    if (inc.bumper) BumperApp.files(false).forEach(f => files.push({ name: f.name, data: f.data, part: "bumper", label: f.label, mass: f.mass }));
    if (inc.rearBumper) RearBumperApp.files(false).forEach(f => files.push({ name: f.name, data: f.data, part: "rearBumper", label: f.label, mass: f.mass }));
    if (inc.accessories) AccessoryApp.files(false).forEach(f => files.push({ name: f.name, data: f.data, part: "accessory" }));
    if (inc.bodyMount) BodyMountApp.files(false).forEach(f => files.push({ name: f.name, data: f.data, part: "bodyMount" }));
    if (inc.batteryTray) BatteryTrayApp.files(false).forEach(f => files.push({ name: f.name, data: f.data, part: "batteryTray" })); // v0.9.0
    FOLD_KEYS.forEach(k => { if (inc[k]) FOLD[k]().files(false).forEach(f => files.push({ name: f.name, data: f.data, part: k })); }); // v0.10.0
    return files;
  }
  function setZipNameNow(A) {
    A = A || assemblyData();
    const g = A.groups[0], skP = SkidApp.readP(), lb = SliderApp.last();
    return setZipName({ tag: tag(), skidDims: parts.skid ? [fT(skP.lenX), fT(skP.widY), fT(skP.thkZ)] : null, sliderDims: parts.slider && lb ? [fT(lb.P.sliderLength), fT(lb.P.sliderWidth)] : null, size: g && g.size, screwLen: g && g.stock });
  }
  function exportSet() {
    const files = setFiles(), A = assemblyData();
    files.push({ name: "BOM.txt", data: bomText(files, A) });
    // v0.3.6: the set's own design file, so every ZIP reloads itself (Import JSON)
    files.push({ name: "design.json", data: S.designFile("set").text });
    const zipName = setZipNameNow(A);
    download(makeZip(files), zipName, "application/zip");
    return zipName;
  }

  /* ---------------- v0.3.6 JSON design files (Slider_Arrow_and_JSON_IO_Spec.md B) ---------------- */
  const JSON_MAX = 5 * 1024 * 1024;
  const stemOf = n => String(n || "").replace(/\.(stl|zip|json)$/i, "");
  function jsonName(kind) {
    try {
      if (kind === "skid") return stemOf(skidFile()) + ".json";
      if (kind === "slider") { const n = sliderFile("LR"); if (n) return stemOf(n) + ".json"; }
      if (kind === "set") return stemOf(setZipNameNow()) + ".json";
      if (kind === "bumper") return `${S.tagIncl()}_bumper.json`;
      if (kind === "rearBumper") return `${S.tagIncl("rearBumper")}_rearbumper.json`;
      if (kind === "accessory") return AccessoryApp.name("stl").replace(/\.stl$/i, ".json");
      if (kind === "bodyMount") return `${BodyMountApp.mtag()}_bodymount.json`;
      if (kind === "batteryTray") return `${BatteryTrayApp.ttag()}_batterytray.json`;
      if (FOLD[kind]) return `${FOLD[kind]().tag()}_${kind.toLowerCase()}.json`; // v0.10.0
    } catch (e) { console.warn(e); }
    return `rssd_${kind}_${tag()}.json`;
  }
  const placementOnly = l => { const o = {}; (Link.PLACE_KEYS || []).forEach(k => { if (k in l) o[k] = k === "overrides" ? Object.assign({}, l[k]) : l[k]; }); return o; };
  const envelope = (format, kind, extra) => Object.assign({ format, formatVersion: 1, kind, app: APP_NAME, appVersion: APP_VERSION,
    exported: new Date().toISOString().replace(/\.\d+Z$/, "Z"), setTag: tag() }, extra);
  S.designFile = kind => {
    // v0.5.2: the bumper and the accessory have their own design files, like the skid and the slider
    if (kind === "bumper" || kind === "rearBumper") { const o = envelope("rssd-design", kind, { design: BUMPERS[kind]().getState() }); return { name: jsonName(kind), text: JSON.stringify(o, null, 2) + "\n" }; }
    if (kind === "accessory") { // the recipe under "recipe", so the standalone accessory generator can load the file too
      const o = envelope("rssd-design", "accessory", { accessoryTag: AccessoryApp.atag(), recipe: AccessoryApp.getState() }); return { name: jsonName("accessory"), text: JSON.stringify(o, null, 2) + "\n" }; }
    if (kind === "bodyMount") { const o = envelope("rssd-design", "bodyMount", { bodyMountTag: BodyMountApp.mtag(), design: BodyMountApp.getState() }); return { name: jsonName("bodyMount"), text: JSON.stringify(o, null, 2) + "\n" }; } // v0.8.0
    if (kind === "batteryTray") { const o = envelope("rssd-design", "batteryTray", { batteryTrayTag: BatteryTrayApp.ttag(), design: BatteryTrayApp.getState() }); return { name: jsonName("batteryTray"), text: JSON.stringify(o, null, 2) + "\n" }; } // v0.9.0
    if (FOLD[kind]) { const o = envelope("rssd-design", kind, { tabTag: FOLD[kind]().tag(), design: FOLD[kind]().getState() }); return { name: jsonName(kind), text: JSON.stringify(o, null, 2) + "\n" }; } // v0.10.0
    const design = kind === "skid" ? SkidApp.getState()
                 : kind === "slider" ? { slider: SliderApp.getState(), link: placementOnly(Link.getState()) }
                 : fullState();
    const o = envelope("rssd-design", kind === "skid" || kind === "slider" ? kind : "set", { design });
    return { name: jsonName(o.kind), text: JSON.stringify(o, null, 2) + "\n" };
  };
  const enc = t => new TextEncoder().encode(t);
  S.exportJson = kind => { const f = S.designFile(kind); download(enc(f.text), f.name, "application/json"); return f.name; };
  /* mounts files (B.4a): output only -- for the 4-link calculator and for marking out rails */
  function sliderMounts() {
    const lb = SliderApp.last(); if (!lb) return null;
    const P = lb.P, ctx = P._sk, r3 = v => +(+v).toFixed(3);
    if (ctx) {
      const W = ctx.skP.widY, rt = ctx.skP.railThk, rows = Link.screwStack(P, ctx), sides = {};
      rows.forEach(r => { (sides[r.side] = sides[r.side] || []).push({ id: r.id, centre: [r3(r.x), r3(r.s * (W / 2 + rt)), r3(r.z)], axis: r.s > 0 ? "-Y" : "+Y",
        sliderHoleD: r.sliderDia != null ? r3(r.sliderDia) : undefined, counterboreDepth: r.cbDepth ? r3(r.cbDepth) : undefined, screw: `${r.size}x${r.stock}`, head: r.head, length: r3(r.L), grip: r3(r.grip) }); });
      return { frame: "truck T = the skid's frame: X fore-aft (+X = End A), Y across, Z up from the skid belly; centres on the rail's outside face", units: "mm",
        frameMountStyle: P.frameMountStyle, flatFaceZ: r3(ctx.plc.bodyTopZ), skidAtX: r3(ctx.plc.skidAtX), skidFlip: !!Link.st.skidFlip, sliderHeight: ctx.plc.height ? r3(ctx.plc.height.want) : null, pitchDeg: r3(ctx.plc.pitch), pitchPivot: ctx.plc.pivot,
        ...(ctx.plc.height && ctx.plc.height.top ? { topZ: r3(ctx.plc.height.top.want) } : {}), holes: sides }; // v0.5.3: topZ only while the Top is set
    }
    const specs = SliderApp.core.integratedBoltSpecs(P, P.sliderWidth) || [];
    return { frame: "slider: x from the slider's front (0), u across the width, v through the thickness", units: "mm", frameMountStyle: P.frameMountStyle,
      throughBodyBolts: specs.map(b => ({ x: r3(b.mx), v: r3(b.vc), boltD: r3(2 * b.r), headD: r3(2 * b.R) })), tabMountPositions: (P.tabMountPositions || []).slice(), notes: ["No skid in the set: the slider's own frame."] };
  }
  S.mountsFile = which => {
    const out = envelope("rssd-mounts", "mounts", { part: which }), notes = [];
    const skidM = () => { try { return JSON.parse(SkidApp.linkMounts()); } catch (e) { return null; } };
    if (which === "skid" || which === "both") { if (parts.skid && skidInfo) out.skid = skidM(); else notes.push("No skid in the set."); }
    if (which === "slider" || which === "both") { const m = parts.slider ? sliderMounts() : null; if (m) out.slider = m; else notes.push("No slider in the set."); }
    if (which === "bumper" || which === "rearBumper") { let m = null; try { m = JSON.parse(BUMPERS[which]().bumperJSON()); } catch (e) { console.warn(e); }
      const nm = which === "bumper" ? "front bumper" : "rear bumper", tb = which === "bumper" ? "Front bumper" : "Rear bumper";
      if (m) { delete m.app; delete m.part; Object.assign(out, m); } else notes.push(`No ${nm} built.`); if (!inc[which]) notes.push(`The ${nm} is not in the set (it is still the one on the ${tb} tab).`); }
    if (which === "skid") Object.assign(out, out.skid || {}), delete out.skid;
    if (notes.length) out.notes = notes;
    const base = which === "skid" ? stemOf(skidFile()) : which === "slider" ? stemOf(sliderFile("LR") || `rssd_slider_${tag()}`) : which === "bumper" ? `${S.tagIncl()}_bumper` : which === "rearBumper" ? `${S.tagIncl("rearBumper")}_rearbumper` : stemOf(setZipNameNow());
    const name = base + "_mounts.json", text = JSON.stringify(out, null, 2) + "\n";
    download(enc(text), name, "application/json");
    return { name, text };
  };
  /* v0.6.1 (Bumper_JSON_Reload_Spec.md §3): a bumper's dimensions file (bumper.json / rearBumper.json from its ZIP, or Copy bumper (JSON))
     and a bumper mounts file carry the bumper's settings under "design": read them like a bumper design file */
  function bumperCarried(o, end, env) {
    if (+o.designFormatVersion > 1) return { err: `Saved in a newer file format (${o.designFormatVersion}) than this version reads.` };
    if (!BumperApp.hasBumperKeys(o.design)) return { err: "The bumper file has no bumper in it." };
    return { d: { kind: "bumperHalf", o: o.design, end }, env };
  }
  function bumperDims(o) {
    if (o.format !== undefined || typeof o.app !== "string" || !APP_NAMES_OLD.test(o.app)) return null;
    if (o.part !== "front bumper" && o.part !== "rear bumper") return null;
    if (o.design === undefined) return null; // an older dimensions file (v0.5–0.6.0): no settings in it, so today's message
    const m = o.app.match(/v(\d+(?:\.\d+)*)\s*$/), env = m ? { appVersion: m[1] } : {};
    return bumperCarried(o, o.part === "rear bumper" ? "rearBumper" : "bumper", env);
  }
  /* read any design text: the v0.3.6 file, a bare combined/old-app object, or a link */
  function parseDesign(text) {
    if (text == null) return { err: "The file is empty." };
    let t = String(text); if (t.charCodeAt(0) === 0xFEFF) t = t.slice(1);
    if (t.length > JSON_MAX) return { err: "That doesn't look like a design file (it's over 5 MB)." };
    if (!t.trim()) return { err: "The file is empty." };
    let o = null; try { o = readDesign(t); } catch (e) { o = undefined; }
    if (o !== undefined) {
      if (!o || typeof o !== "object" || Array.isArray(o)) return { err: "That isn't a design from this app." };
      { const r = bumperDims(o); if (r) return r; }
      if (o.format === "rssd-mounts") { // v0.6.1: a bumper's mounts file loads (it carries the bumper's settings); the others are output only
        if ((o.part === "bumper" || o.part === "rearBumper") && o.design !== undefined) return bumperCarried(o, o.part, o);
        return { err: "That's a mounts file, not a design." }; }
      if (o.format !== undefined && o.format !== "rssd-design") return { err: "That isn't a design from this app." };
      if (o.format === "rssd-design") {
        if (!(+o.formatVersion <= 1)) return { err: `Saved in a newer file format (${o.formatVersion}) than this version reads.` };
        if (o.kind === "accessory") { const r = o.recipe || o.design; return AccessoryApp.looksLikeRecipe(r) ? { d: { kind: "acc", o: r }, env: o } : { err: "The accessory file has no recipe in it." }; }
        if (o.kind === "bodyMount") return BodyMountApp.looksLikeBodyMount(o.design) ? { d: { kind: "bm", o: o.design }, env: o } : { err: "The body mount file has no body mount in it." }; // v0.8.0
        if (o.kind === "batteryTray") return BatteryTrayApp.looksLikeBatteryTray(o.design) ? { d: { kind: "bt", o: o.design }, env: o } : { err: "The battery tray file has no battery tray in it." }; // v0.9.0
        if (o.kind === "bodymount") { // v0.19.0 (D9): the standalone Body Mount Generator's file: a rail saddle or tie-brace opens on the Body mounts tab
          const other = RailSaddleApp.otherStyle(o.design);
          if (other) return { err: otherStyleMsg(other) };
          return RailSaddleApp.looksLike(o.design) ? { d: { kind: "fold", key: "railSaddle", o: o.design }, env: o } : { err: "The body mount file has no body mount in it." }; }
        if (FOLD[o.kind]) return FOLD[o.kind]().looksLike(o.design) ? { d: { kind: "fold", key: o.kind, o: o.design }, env: o } : { err: `The ${FOLD_LABEL[o.kind].toLowerCase()} file has no ${FOLD_LABEL[o.kind].toLowerCase()} in it.` }; // v0.10.0
        if (!o.design || typeof o.design !== "object") return { err: "The file has no design in it." };
        const env = o;
        if (o.kind === "skid") return { d: { kind: "skidHalf", o: o.design }, env };
        if (o.kind === "bumper" || o.kind === "rearBumper") { if (!BumperApp.hasBumperKeys(o.design)) return { err: "The bumper file has no bumper in it." }; return { d: { kind: "bumperHalf", o: o.design, end: o.kind }, env }; }
        if (o.kind === "slider") { if (!o.design.slider) return { err: "The slider file has no slider in it." }; return { d: { kind: "sliderHalf", o: o.design.slider, link: o.design.link || {} }, env }; }
        const d = decodeAny(JSON.stringify(o.design)); if (!d || d.kind !== "combined") return { err: "The set in the file can't be read." };
        return { d, env };
      }
      const d = decodeAny(JSON.stringify(o)); if (d) return { d };
      { const other = RailSaddleApp.otherStyle(o); if (other) return { err: otherStyleMsg(other) }; } // v0.19.0 (D9)
      return { err: "That isn't a design from this app or either of the old apps." };
    }
    const d = decodeAny(t); return d ? { d } : { err: "That isn't a design file or a link from this app." };
  }
  /* v0.39.0 (Slider_Underside_and_Drag_Spec.md part B): 50 steps of undo and redo for the whole page (src/shell/history.js).
     What only changes the view (the open tab and sections, Basic / Advanced, the Assembly's display ticks) is not a step, and
     an undo leaves it as it is. */
  const VIEW_KEYS = ["_mode", "_ui", "_focus", "_view", "_plan", "_open", "_planView"], VIEW_LINK = ["explode", "showRails", "showScrews", "ghosts", "nameDetail", "railSide"];
  const HALVES = ["skid", "slider", "bumper", ...LAZY_ORDER()];
  function LAZY_ORDER() { return ["rearBumper", "accessories", "bodyMount", "batteryTray", ...FOLD_KEYS]; }
  const plainKey = v => canonicalJSON(v && typeof v === "object" && !Array.isArray(v) ? stripUi(v, VIEW_KEYS) : v === undefined ? null : v);
  function histKey(st) {
    const o = { link: stripUi(st.link || {}, VIEW_LINK), parts: st.ui && st.ui.parts, inc: st.ui && st.ui.inc };
    return canonicalJSON(o) + HALVES.map(k => { const v = st[k] ? plainKey(st[k]) : ""; return k + ":" + (v && lazyFresh[k] && v === freshKey(k) ? "" : v); }).join("|"); // a tab opened but not changed counts as the unopened one
  }
  const freshKeys = {}, freshKey = k => freshKeys[k] || (freshKeys[k] = plainKey(lazyFresh[k]));
  const H = makeHistory({ read: () => JSON.parse(JSON.stringify(fullState())), keyOf: histKey, restore: applyStep, changed: () => syncHist() });
  function applyStep(to, step) {
    const cur = JSON.parse(JSON.stringify(fullState())), only = new Set();
    const carry = (a, b, keys) => { if (a && b) keys.forEach(k => { if (k in a) b[k] = a[k]; else delete b[k]; }); };
    carry(cur.link, to.link, VIEW_LINK);
    HALVES.forEach(k => { carry(cur[k], to[k], VIEW_KEYS);
      const want = to[k] || (lazyUp[k] ? lazyFresh[k] : null); if (plainKey(cur[k]) !== plainKey(want || null)) only.add(k); }); // a tab opened since then goes back to its fresh page
    const set = canonicalJSON([cur.ui.parts, cur.ui.inc]) !== canonicalJSON([to.ui.parts, to.ui.inc]), link = canonicalJSON(cur.link) !== canonicalJSON(to.link);
    offer = null; quietUntil = Date.now() + 2000; dropLinks();
    applyDecoded({ kind: "combined", o: to, only }, false);
    if (only.has("skid") || set) SkidApp.update(false);
    if (only.has("skid") || only.has("slider") || link || set) SliderApp.update();
    if (only.has("bumper")) BumperApp.update(false, true); if (only.has("rearBumper") && lazyUp.rearBumper) RearBumperApp.update(false, true);
    if (step && step.tab && step.tab !== tab && tab !== "assembly") setTab(step.tab); // show the tab the step was made on
    refreshAssembly(); saveNow();
  }
  let offer = null, quietUntil = 0; // offer: the message line's Undo, { key: the page before it }
  const dropLinks = () => document.querySelectorAll(".undoImport").forEach(a => a.remove());
  const shortLabel = t => { t = String(t || "").replace(/\s+/g, " ").trim().replace(/[.:]$/, ""); return t.length > 48 ? t.slice(0, 46).trim() + "…" : t; };
  function histStep(dir) { // dir: "undo" | "redo"; says what it did in the open tab's message line
    const s = H[dir](); if (!s) return false;
    const txt = (dir === "undo" ? "Undone" : "Redone") + (s.label ? ": " + shortLabel(s.label) : "") + ".", el = S.ioMsg(); if (el) { el.className = "hint"; el.textContent = txt; }
    const sr = $s("histMsg"); if (sr) sr.textContent = txt; return true;
  }
  S.undo = () => histStep("undo"); S.redo = () => histStep("redo");
  function syncHist() {
    const p = H.peek(), set = (id, w, key, l) => { const b = $s(id); if (!b) return; b.disabled = l === null; b.title = l === null ? `Nothing to ${w.toLowerCase()}` : `${w}${l ? ": " + shortLabel(l) : ""} (${key})`; };
    set("histUndo", "Undo", "Ctrl+Z", H.pending() && p.undo === null ? "" : p.undo); set("histRedo", "Redo", "Ctrl+Y", p.redo);
  }
  const TEXTY = el => !!el && (el.tagName === "TEXTAREA" || el.isContentEditable || (el.tagName === "INPUT" && !/^(range|checkbox|radio|button|submit|reset|color|file|image)$/.test(el.type)));
  // a control's own name, for the buttons' tooltips and the message line
  function ctlName(el) {
    if (el.tagName === "BUTTON") return shortLabel(el.textContent || el.title);
    const lb = el.labels && el.labels[0], row = el.closest(".row,label"), t = el.getAttribute("aria-label") || (lb && lb.textContent) || (row && (row.querySelector("label,.lbl,.n") || row).textContent) || "";
    return shortLabel(t.replace(/\?/g, "").replace(/, slider$/, "").split(/\s{2,}|\n/).filter(Boolean)[0] || t);
  }
  function wireHistory() {
    const bar = $s("shellTools");
    if (bar && !$s("histUndo")) { const w = document.createElement("div"); w.id = "histBtns"; w.setAttribute("role", "group"); w.setAttribute("aria-label", "Undo and redo, every tab");
      w.innerHTML = '<button type="button" id="histUndo" class="shellBtn" disabled>Undo</button><button type="button" id="histRedo" class="shellBtn" disabled>Redo</button><span id="histMsg" role="status"></span>';
      bar.insertBefore(w, bar.firstChild); $s("histUndo").addEventListener("click", S.undo); $s("histRedo").addEventListener("click", S.redo); }
    // what the user does: a control, a button, a pick. The header, the tab bar and the 3D view's own controls change no part.
    const VIEW_UI = "#shellHead, #tabBar, #tabFind, #dimCtl, #handleCtl, #dimLabels, .gModalWrap", mine = e => e.target && e.target.closest && !e.target.closest(VIEW_UI);
    const mark = e => { if (mine(e) && e.target.tagName !== "CANVAS") H.edit({ label: ctlName(e.target), tab, el: e.target }); syncHist(); };
    document.addEventListener("input", mark, true); document.addEventListener("change", mark, true); // change too: some boxes are only read then (one that changes nothing makes no step)
    document.addEventListener("click", e => { if (!mine(e) || e.target.tagName === "CANVAS" || e.target.closest(".undoImport,label") || TEXTY(e.target)) return; const b = e.target.closest("button"); H.edit({ label: b ? ctlName(b) : "", tab, el: null }); }, true);
    // the next thing the user touches starts a new step; a slider held down is one step until it is let go
    // (so is a drag on one of the dock's drawings, which set their boxes without an event)
    let onDrawing = false; const drawing = e => mine(e) && !e.target.closest("button") && e.target.closest("canvas,svg") && e.target.parentElement !== $s("view");
    document.addEventListener("pointerdown", e => { H.split(); onDrawing = !!drawing(e); if (onDrawing || (e.target && e.target.tagName === "INPUT" && e.target.type === "range")) H.hold(true); }, true);
    const letGo = () => { if (!H.held()) return; H.hold(false); if (onDrawing) H.edit({ label: "Drag on the drawing", tab }); onDrawing = false; S.persistQuiet(); };
    document.addEventListener("keydown", e => { if (/^Arrow/.test(e.key) && drawing(e)) H.edit({ label: "Move on the drawing", tab, el: e.target }); }, true);
    ["pointerup", "pointercancel"].forEach(t => window.addEventListener(t, letGo, true)); window.addEventListener("blur", letGo);
    document.addEventListener("focusin", () => { if (!H.held()) H.split(); }, true);
    document.addEventListener("keydown", e => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.defaultPrevented) return; const k = e.key.toLowerCase(), redo = k === "y" || (k === "z" && e.shiftKey);
      if ((k !== "z" && !redo) || TEXTY(document.activeElement)) return; // in a box the keys undo the typing, as anywhere
      e.preventDefault(); if (typeof Handles !== "undefined" && Handles.dragging()) return; S[redo ? "redo" : "undo"]();
    });
    H.start();
  }
  S._hist = H;
  // a drag in the 3D view (src/shell/handles.js): one step from begin to end, or none of it; key(): arrow keys, a run of them is one step
  S.step = { begin: () => H.hold(true), cancel: () => H.cancel(),
    end: (label, t) => { H.hold(false); H.drop(); H.edit({ label, tab: t }); S.persistQuiet(); syncHist(); },
    key: (label, t, el) => { H.drop(); H.edit({ label, tab: t, el }); S.persistQuiet(); syncHist(); } };
  const verNum = v => String(v || "0").split(".").map(n => +n || 0).reduce((a, n) => a * 1000 + n, 0);
  function applyDesign(res, label) {
    const prev = fullState();
    const d = res.d;
    H.before(prev, { label: `Loaded ${label}`, tab }); // v0.39.0: an import is a step like any other
    try {
      if (d.kind === "skidHalf") { if (!SkidApp.applyState(d.o)) throw new Error("the skid settings can't be read"); }
      else if (d.kind === "sliderHalf") {
        if (!SliderApp.applyState(d.o)) throw new Error("the slider settings can't be read");
        (Link.PLACE_KEYS || []).forEach(k => { if (k in d.link) Link.st[k] = k === "overrides" ? Object.assign({}, d.link[k] || {}) : d.link[k]; });
        if (typeof Link.st.bottomZ === "number" || Link.st.bottomZ === "auto") { /* keep */ } else Link.st.bottomZ = (d.link && "bottomZ" in d.link) ? d.link.bottomZ : Link.st.bottomZ;
        SliderApp.applyLinkState(Link.st);
      } else if (d.kind === "bumperHalf") { // v0.6.0: a bumper file goes to its own tab, or to the tab it was imported on (its keys, not its placement)
        const to = d.to || d.end || "bumper", o = Object.assign({}, d.o);
        // onto the other end's tab: its parts, and the tab's own placement (v0.6.1: kept from the tab; deleting the keys reset them to the defaults)
        if (to !== (d.end || "bumper")) { const keep = BUMPERS[to]().getState(); ["bpPlace", "bpWheelbase", "bpReach", "bpFrontX", "bpZ", "bpRails", "bpSkidFwd", "bpRise"].concat(BUMPERS[to]().ownKeys(d.o) /* v0.42.0: each end's own rail slope */, to === "rearBumper" ? ["rbGroundZ"] : []).forEach(k => { o[k] = keep[k]; }); }
        if (to === "rearBumper" && !("bbLenMode" in d.o)) o.bbLenMode = "frame";
        d.to = to; if (!BUMPERS[to]().applyState(o)) throw new Error("the bumper settings can't be read"); }
      else if (d.kind === "bm") { if (!BodyMountApp.applyState(d.o)) throw new Error("the body mount settings can't be read"); } // v0.8.0
      else if (d.kind === "bt") { if (!BatteryTrayApp.applyState(d.o)) throw new Error("the battery tray settings can't be read"); } // v0.9.0
      else if (d.kind === "fold") { if (!FOLD[d.key]().applyState(d.o)) throw new Error(`the ${FOLD_LABEL[d.key].toLowerCase()} settings can't be read`); } // v0.10.0
      else applyDecoded(d, false);
      quietUntil = Date.now() + 2000;
      SkidApp.update(false); SliderApp.update(); refreshAssembly(); saveNow();
    } catch (e) {
      console.warn(e);
      try { applyDecoded({ kind: "combined", o: prev }, false); SkidApp.update(false); SliderApp.update(); refreshAssembly(); H.drop(); saveNow(); } catch (_) {}
      return { ok: false, msg: `Couldn't read ${label}: ${e.message}. Nothing was changed.` };
    }
    offer = { key: histKey(prev), what: "import" };
    const notes = [];
    if (res.env && res.env.setTag && d.kind === "combined" && res.env.setTag !== tag()) notes.push(`File says set ${res.env.setTag}; this build gives ${tag()}. The geometry rules differ between app versions, so check before printing.`);
    if (res.env && res.env.appVersion && verNum(res.env.appVersion) > verNum(APP_VERSION)) notes.push(`Saved by a newer version (${res.env.appVersion}). Settings this version doesn't know were skipped.`);
    const what = d.kind === "combined" ? `set ${tag()}` : d.kind === "acc" ? `accessory ${AccessoryApp.atag()}` : d.kind === "bm" ? "a body mount" : d.kind === "bt" ? "a battery tray" : d.kind === "fold" ? `the ${FOLD_LABEL[d.key].toLowerCase()}` : d.kind === "bumperHalf" ? ((d.end || "bumper") === "rearBumper" ? "a rear bumper" : "a front bumper") + (d.to && d.to !== (d.end || "bumper") ? ` (onto the ${d.to === "rearBumper" ? "rear" : "front"}: its parts, not its placement)` : "") : d.kind === "skidHalf" || d.kind === "skid" ? "the skid" : "the slider";
    const tail = d.kind === "acc" ? ` It is on the Accessories tab; the set was left as it was.` : d.kind === "bm" ? ` It is on the Body mount tab; the set was left as it was.` : d.kind === "bt" ? ` It is on the Battery tray tab; the set was left as it was.` : d.kind === "fold" ? ` It is on the ${FOLD_TAB[d.key] || FOLD_LABEL[d.key]} tab; the set was left as it was.` : d.kind === "bumperHalf" ? ` It is on the ${d.to === "rearBumper" ? "Rear" : "Front"} bumper tab (${inc[d.to || "bumper"] ? "in the set" : "not in the set"}); the skid and sliders were left as they were.` : d.kind === "skidHalf" || d.kind === "skid" ? " The sliders were left as they were." : d.kind === "sliderHalf" || d.kind === "slider" ? " The skid was left as it was." : "";
    return { ok: true, msg: `Loaded ${what} from ${label}.${tail}`, notes };
  }
  function showIo(msgEl, r) {
    if (!msgEl) return;
    if (r.ok) document.querySelectorAll(".undoImport").forEach(a => a.remove()); // one Undo at a time: an older tab's link would undo this
    msgEl.className = "hint " + (r.ok ? "okTxt" : "warnTxt");
    msgEl.innerHTML = esc(r.msg) + (r.ok ? ` <a href="#" class="undoImport">Undo</a>` : "") + (r.notes && r.notes.length ? `<br><span class="warnTxt">${r.notes.map(esc).join("<br>")}</span>` : "");
    const u = msgEl.querySelector(".undoImport");
    if (u) u.addEventListener("click", e => { e.preventDefault(); const o = offer; offer = null; H.flush(); const p = H.peek();
      // v0.39.0: the same as the header's Undo, while the message's own change is the last step
      if (o && p.prevKey === o.key) { S.undo(); msgEl.className = "hint"; msgEl.textContent = o.what === "import" ? "Import undone." : "Undone."; } else { u.remove(); msgEl.className = "hint"; msgEl.textContent = "Nothing to undo."; } });
  }
  /* v0.5.2: one Undo for every tab. Reset, a preset / quick build and an import keep the state before them; the tab's message
     line offers Undo until the next edit (an edit takes the link away; the header's Undo still goes back through both). */
  const IO_MSG = { skid: "sk-ioMsg", slider: "sl-ioMsg", bumper: "bp-ioMsg", rearBumper: "rb-ioMsg", flatbed: "fb-ioMsg", accessories: "ac-ioMsg", bodyMount: "bm-ioMsg", batteryTray: "bt-ioMsg", standoff: "so-ioMsg", links: "lk-ioMsg", geometry: "ge-ioMsg", plate: "pl-ioMsg", gear: "gr-ioMsg", gearing: "gx-ioMsg", weight: "wt-ioMsg", bodyKit: "bk-ioMsg", railSaddle: "rs-ioMsg", assembly: "as-ioMsg" };
  S.ioMsg = t => $s(IO_MSG[t || tab]);
  S.snapshot = () => fullState();
  S.offerUndo = (t, msg, prev, notes) => { if (!prev) return; H.before(prev, { label: msg, tab: t === "assembly" ? tab : t }); offer = { key: histKey(prev), what: "change" }; quietUntil = Date.now() + 2000; showIo(S.ioMsg(t), { ok: true, msg, notes: notes || [] }); S.persistQuiet(); };
  S.openTab = t => setTab(t); // v0.43.0: Link geometry → Suspension links
  S.withUndo = (t, msg, fn) => { const prev = fullState(); fn(); S.offerUndo(t, typeof msg === "function" ? msg() : msg, prev); };
  // a preset or quick-build <select>: the state before the pick is the page as it was last saved, with the old choice
  const undoSelects = [];
  S.undoableSelect = (el, t, msgFn) => { if (!el) return;
    const rec = { el, prev: el.value, snap: null }; undoSelects.push(rec);
    el.addEventListener("change", () => { const now = el.value; rec.snap = null; if (now === rec.prev) { rec.snap = fullState(); return; } el.value = rec.prev; try { rec.snap = fullState(); } finally { el.value = now; } }, true);
    el.addEventListener("change", () => { const snap = rec.snap; rec.snap = null; rec.prev = el.value; const m = msgFn(el); if (snap && m) S.offerUndo(t, m, snap); }); };
  const syncSelects = () => undoSelects.forEach(r => { r.prev = r.el.value; });
  // a button whose own handler changes the design (Reset): the state before the click, offered after it
  S.undoableButton = (el, t, msgFn) => { if (!el) return; let snap = null;
    el.addEventListener("click", () => { snap = fullState(); }, true);
    el.addEventListener("click", () => { const p = snap; snap = null; if (p) S.offerUndo(t, msgFn(el), p); }); };
  S.importText = (text, label, msgEl) => { const res = parseDesign(text);
    if (res.d && res.d.kind === "bumperHalf" && msgEl) res.d.to = msgEl.id === "rb-ioMsg" ? "rearBumper" : msgEl.id === "bp-ioMsg" ? "bumper" : undefined; // v0.6.0: onto the tab it was imported on
    const r = res.err ? { ok: false, msg: `Couldn't read ${label}: ${res.err}` } : applyDesign(res, label); showIo(msgEl, r); return r; };
  S.importFile = (file, msgEl) => {
    if (!file) return Promise.resolve(null);
    if (/\.3mf$/i.test(file.name)) // v0.18.0 (before the 5 MB check: a 3MF holds meshes): a flatbed .3mf (the Flatbed tab's or the standalone's) carries its recipe: it loads on the Flatbed tab
      return file.arrayBuffer().then(b => FlatbedApp.recipeFrom3mf(b)).then(o => { const r = applyDesign({ d: { kind: "fold", key: "flatbed", o } }, file.name); showIo(msgEl, r); if (r.ok) setTab("flatbed"); return r; },
        e => { const r = { ok: false, msg: `Couldn't read ${file.name}: ${e.message}` }; showIo(msgEl, r); return r; });
    if (file.size > JSON_MAX) { const r = { ok: false, msg: `Couldn't read ${file.name}: that doesn't look like a design file (it's over 5 MB).` }; showIo(msgEl, r); return Promise.resolve(r); }
    return file.text().then(t => S.importText(t, file.name, msgEl), e => { const r = { ok: false, msg: `Couldn't read ${file.name}: ${e.message}` }; showIo(msgEl, r); return r; });
  };
  S.clearUndoOnEdit = () => { if (Date.now() > quietUntil && offer) { offer = null; dropLinks(); } };
  S.syncUndoSelects = syncSelects;
  S._io = { parseDesign, jsonName, sliderMounts, undo: () => offer };

  /* ---------------- assembly data (status chain, screws) ---------------- */
  function assemblyData() {
    const lb = SliderApp.last(), slP = lb && parts.slider ? lb.P : null, ctx = slP ? slP._sk : null;
    const rows = parts.skid && skidInfo ? Link.screwStack(slP, ctx) : [];
    const skP = skidInfo && skidInfo.P;
    const bb = pos => { if (!pos) return null; const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], pos[i + k]); b[k + 3] = Math.max(b[k + 3], pos[i + k]); } return [b[3] - b[0], b[4] - b[1], b[5] - b[2]]; };
    const skidBox = skidInfo ? bb(skidExportPos()) : null, sliderBox = lb ? bb(lb.world) : null;
    const pre = skP && SkidApp.core.BODY_PRESETS[skP.presetBody];
    const chain = Link.statusChain({ slP, ctx, rows, nozzle: slP ? slP.nozzle : 0.6, skidName: skidInfo && skidInfo.M.shell ? "Shell" : pre ? pre.name.replace(/ \(.*\)$/, "") : "Custom", sliderLen: lb ? lb.P.sliderLength : 0,
      massSkid: NaN, massSlider: NaN /* v0.7.0: no masses in the summary (UI pass §3) */, tag: tag(), skidBox, sliderBox, skidPresent: parts.skid && !!skidInfo, sliderPresent: parts.slider && !!lb });
    const spacing = parts.skid && skidInfo ? Link.railBoltSpacing(slP, ctx) : null;
    return { lb, slP, ctx, rows, groups: Link.screwGroups(rows), chain, skidBox, sliderBox, spacing };
  }
  /* ---- rail-bolt distance (v0.2.0 §5) ---- */
  const sgn = v => (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(2);
  function pairText(p) { return `${p.a}–${p.b} ${f2(p.cc)} mm centre to centre (${f2(p.dx)} along the rail, ${sgn(p.dz)} up) · ${f2(Math.max(0, p.web))} mm of rail between the Ø${fT(Math.max(p.drillA, p.drillB))} drill holes`; }
  function railBoltLines(sp) {
    if (!sp) return [];
    const L = [], one = (k, lbl) => {
      const s = sp[k]; if (!s.head) { L.push(`Rail bolts, ${lbl}: fewer than two holes on the rail face`); return; }
      L.push(`Rail bolts, ${lbl}: ${pairText(s.head)} · ${s.front.id} ${f2(s.fromFront)} mm from the front end of the skid`);
      if (s.adjacent.length > 1) s.adjacent.forEach(p => L.push(`    ${pairText(p)}`));
    };
    if (sp.same) one("L", "both rails"); else { one("L", "left rail"); one("R", "right rail"); }
    return L;
  }
  function railBoltTile(sp) {
    const thin = p => p && p.web < Math.max(2, 0.5 * Math.max(p.drillA, p.drillB));
    if (!sp || (!sp.L.head && !sp.R.head)) return { v: "—", u: "", cls: "", tip: "Fewer than two holes on the rail face." };
    const h = k => sp[k].head, tip = ["L", "R"].filter(k => h(k)).map(k => `${sp.same ? "Both rails" : k === "L" ? "Left" : "Right"} ${h(k).a}–${h(k).b}: ${f2(h(k).dx)} along, ${sgn(h(k).dz)} up, ${f2(h(k).cc)} centre to centre · ${f2(Math.max(0, h(k).web))} mm of rail between Ø${fT(Math.max(h(k).drillA, h(k).drillB))} holes`);
    const cls = ["L", "R"].some(k => thin(h(k))) ? "warn" : "";
    if (sp.same) return { v: f2(h("L").cc), u: "mm", cls, tip: tip[0] };
    return { v: `L ${h("L") ? f2(h("L").cc) : "—"} · R ${h("R") ? f2(h("R").cc) : "—"}`, u: "", cls, tip: tip.join("\n") };
  }
  function bomText(files, A) {
    const L = [], skP = SkidApp.readP(), lb = A.lb;
    L.push(`${APP_NAME} v${APP_VERSION} — set ${tag()}`, `Exported ${new Date().toISOString().replace("T", " ").slice(0, 16)} UTC`, "");
    L.push("PARTS");
    files.forEach(f => {
      if (f.part === "bumper" || f.part === "rearBumper" || f.part === "accessory" || f.part === "bodyMount" || f.part === "batteryTray" || FOLD[f.part]) return; // listed in their own sections below
      const r = parseExportName(f.name);
      L.push(`  ${f.part === "skid" ? "Skid" : f.part === "adaptor" ? "Adaptor plate" : f.part === "transplate" ? "Transmission plate" : f.part === "sliderL" ? "Slider, left" : "Slider, right"} — ${f.name}`);
      describeTokens(r).forEach(([k, v]) => { if (k !== "Set tag") L.push(`      ${k}: ${v}`); });
      if (lb && lb.strapSide && f.part === "slider" + lb.strapSide) L.push(`      Battery strap slots: ${lb.strapSide === "L" ? "left" : "right"} slider only`); // v0.25.0
      if (f.part === "adaptor") { const i = adaptorOn().info;
        L.push(`      Adaptor plate ${fT(i.T)} mm · 2 slots ${f2(i.A.adSlotCC)} C-C, travel ${f2(i.travel)}, countersunk ${i.A.adCskAng}°`); }
    });
    if (files.some(f => f.part === "bumper")) { L.push("", "FRONT BUMPER"); BumperApp.bomLines(BumperApp.files(true)).forEach(t => L.push(t)); }
    if (files.some(f => f.part === "rearBumper")) { L.push("", "REAR BUMPER"); RearBumperApp.bomLines(RearBumperApp.files(true)).forEach(t => L.push(t)); }
    if (files.some(f => f.part === "accessory")) { L.push("", "ACCESSORIES (not part of the set tag)"); AccessoryApp.bomLines().forEach(t => L.push(t)); }
    if (files.some(f => f.part === "bodyMount")) { L.push("", "BODY MOUNTS (not part of the set tag)"); BodyMountApp.bomLines().forEach(t => L.push(t)); } // v0.8.0
    if (files.some(f => f.part === "batteryTray")) { L.push("", "BATTERY TRAY (not part of the set tag)"); BatteryTrayApp.bomLines().forEach(t => L.push(t)); } // v0.9.0
    FOLD_KEYS.forEach(k => { if (files.some(f => f.part === k)) { L.push("", `${FOLD_BOM[k]} (not part of the set tag)`); FOLD[k]().bomLines().forEach(t => L.push(t)); if (k === "flatbed" && twoRear()) L.push("  Note: the flatbed and the Rear bumper tab both have a rear bumper: print one."); } }); // v0.10.0 (v0.18.0: the D8 note)
    L.push("", "SCREWS");
    if (!A.rows.length) L.push("  (none — no interface holes)");
    A.groups.forEach(g => L.push(`  ${g.n} × ${g.size} × ${g.stock} ${g.head}: holes ${[...g.ids].join(", ")}, ${[...g.sides].map(s => s === "L" ? "left" : "right").join(" and ")}`));
    if (parts.skid && SkidApp.linkScrews) SkidApp.linkScrews().forEach(s => L.push(`  4 × M3 × ${s.stock} button / socket head: ${s.id} link mounts, ${s.id === "outer" ? "from outside the frame rails" : "from the middle of the skid, before the transmission goes in"}`)); // v0.68.0: the shell's own (the Block's link bolts are its frame bolts)
    { const a = adaptorOn(); if (a) { const sc = a.info.screws, ins = a.info.A.adHole === "insert"; // v0.3.9
      L.push(`  4 × M3 × ${sc.skid.stock || "?"} ${sc.skid.head === "cap" ? "button / socket head" : "flat head"}: skid → adaptor plate (${ins ? "into heat-set inserts" : `self-tap Ø${fT(a.info.A.adPilotD)}`}, ${f2(sc.skid.thread)} mm ${ins ? "into the plate" : "thread in the plate"}), from the belly`);
      L.push(`  2 × M3 × ${sc.trans.stock || "?"} flat head: adaptor plate → transmission (${f2(sc.trans.engage)} mm thread engagement), up through the slots`);
      L.push("  Fit the transmission to the plate first (set its position in the slots), then the plate to the skid."); }
      else if (parts.skid && SkidApp.transScrew) { const I = SkidApp.transScrew(); // v0.33.0 (C5): skid straight to the transmission
        if (plateOn()) L.push(`  The ${fT(plateOn().info.T)} mm transmission plate goes between the skid's posts and the transmission; the same screws pass through it.`);
        if (I) I.rows.forEach(s => L.push(s.stock === null ? `  ${s.n} × M3: skid → transmission, no stock length short enough for ${f2(I.E)} mm of thread` // file text
          : s.thread <= 0 ? `  ${s.n} × M3: skid → transmission, grip differs by ${f2(s.spread)} mm: M3 × ${s.stock} at the thinnest holes, M3 × ${s.thick} at the thickest` // file text
          : `  ${s.n} × M3 × ${s.stock} ${s.head === "flat" ? "flat head" : "button / socket head"}: skid → transmission${s.where === "tower" ? " (through the tower)" : ""}, ${f2(s.thread)} mm thread; rounded down, M3 × ${s.next || s.stock} only if the holes are that deep`)); } }
    if (A.rows.length) {
      L.push("", "  per hole (mm): grip in slider + rail + travel in skid + thread engagement = length → stock");
      A.rows.forEach(r => L.push(`    ${r.id} ${r.side}: ${f2(r.grip)} + ${f2(r.rail)} + ${f2(r.travel)} + ${f2(r.engage)} = ${f2(r.L)} → ${r.size}×${r.stock} ${r.head}${r.full ? "  (runs the full skid width)" : ""}`));
    }
    L.push("", "RAIL", `  Thickness ${fT(skP.railThk)} mm · inside spacing ${fT(skP.widY)} mm · outside ${fT(skP.widY + 2 * skP.railThk)} mm`);
    railBoltLines(A.spacing).forEach(t => L.push("  " + t));
    if (A.ctx) L.push(`  Slider placement: skid centre at slider x ${fT(A.ctx.plc.skidAtX)} mm · slider flat face ${fT(A.ctx.plc.bodyTopZ)} mm above the skid belly`);
    if (A.ctx && A.ctx.plc.pitch) { const pl = A.ctx.plc, sg = v => (v >= 0 ? "+" : "−") + fT(Math.abs(v));
      L.push(`  Slider pitch: ${sg(pl.pitch)}° (front ${pl.pitch > 0 ? "up" : "down"}) about the ${{ rear: "rear end", skid: "skid centre", front: "front end" }[pl.pivot]} · flat face moves front ${sg(pl.rise.front)} mm, at the skid ${sg(pl.rise.skid)} mm, rear ${sg(pl.rise.rear)} mm`); }
    { const cp = A.ctx && A.slP && A.slP._copy; // v0.3.8
      if (cp) L.push(cp.smooth ? `  Slider bottom copies the skid over x ${fT(cp.la)} … ${fT(cp.lb)} (smooth, R ${fT(cp.radius)}, ramps ${fT(cp.hug)} %, ${cp.mode === "own" ? "keeps its own shape outside the skid" : "tapers to the tips"}; corner lift ${cp.cornerLift.toFixed(1)} mm${cp.gave || cp.reached < cp.radius - 0.5 ? `; tightest bend R ${fT(Math.min(cp.minR, cp.radius))}` : ""})`
        : `  Slider bottom copies the skid over x ${fT(cp.la)} … ${fT(cp.lb)} (exact, the older copy)`);
      const hh = A.ctx && A.ctx.plc.height, tp = hh && hh.top; // v0.5.3 Top
      if (tp && cp && cp.edges) { const P = A.slP, U = +P.sliderWidth, xs = SliderApp.core.clamp(A.ctx.plc.skidAtX, 0, +P.sliderLength), fr = SliderApp.core.taperedRailThicknessAt(P, xs, cp.edges.uStar, U);
        L.push(`  Slider top / bottom: top ${fT(tp.want)} mm above the belly (set${tp.limited ? `, limited from ${fT(tp.asked)}` : ""}) · bottom ${Math.abs(hh.want) < 0.005 ? "on the skid" : (hh.want > 0 ? "+" : "") + fT(hh.want) + " mm vs the skid"}${Link.st.copyFloor ? " · nothing below the skid" : ""} · frame side ${fT(fr)} mm at the skid · outboard edge keeps its own thickness`); } }
    L.push("", "STATUS", `  ${A.chain.first ? A.chain.first.lvl.toUpperCase() + ": " + A.chain.first.msg : A.chain.summary}`);
    saveNow();
    L.push("", "DESIGN LINK (reopens this exact set)", `  ${location.href.split("#")[0]}${linkHash()}`); // v0.12.0: the full #cfg= form (a text file; any version reads it)
    L.push("", "DESIGN FILE", "  design.json in this ZIP holds the same set: load it with Import JSON (Skid, Slider or Assembly tab).");
    return L.join("\r\n") + "\r\n";
  }

  /* ---------------- rail elevation (spec §8) ---------------- */
  S.drawRailElevation = (cv, side, slP) => {
    if (!cv) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2), cw = Math.max(200, cv.clientWidth || 320), ch = Math.max(120, cv.clientHeight || 150);
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
    const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
    g.fillStyle = "#0F171C"; g.fillRect(0, 0, cw, ch);
    g.font = "10px 'IBM Plex Mono', monospace"; g.textBaseline = "middle";
    const lb = SliderApp.last(), P = slP || (lb && lb.P), ctx = P && (parts.slider || cv.id !== "as-railView") && P._sk;
    if (!ctx) { g.fillStyle = "#7A929E"; g.fillText("Needs the skid and the sliders in the set.", 10, ch / 2); return; }
    const sd = side === "R" ? "R" : "L", RI = ctx.RI[sd], lay = ctx.lays[sd];
    const dir = (sd === "L" ? -1 : 1) * ctx.plc.f; // seen from outboard: the left rail has the front on the left
    const tabI = lay ? lay.outlines.map(c => c.map(p => ctx.plc.toI(p[0], p[1]))) : [];
    const webI = lay ? lay.exts.map(c => c.map(p => ctx.plc.toI(p[0], p[1]))) : [];
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    const grow = (x, z) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); };
    RI.contacts.concat(tabI, webI).forEach(c => c.forEach(p => grow(p[0], p[1])));
    RI.holes.forEach(h => grow(h.x, h.z)); grow(x0, ctx.plc.bodyTopZ - 1);
    if (!isFinite(x0)) { g.fillStyle = "#7A929E"; g.fillText("The skid has no rail-contact face on this side.", 10, ch / 2); return; }
    const pad = 14, k = Math.min((cw - 2 * pad) / Math.max(1, x1 - x0), (ch - 2 * pad - 14) / Math.max(1, z1 - z0));
    const cx = cw / 2, cz = (ch + 10) / 2, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const X = x => cx + dir * (x - mx) * k, Z = z => cz - (z - mz) * k;
    const path = c => { g.beginPath(); c.forEach((p, i) => i ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1]))); g.closePath(); };
    // v0.3.6 bottom curves: the skid's bottom line (blue) and the slider's lowest line (orange) where they meet
    try {
      const bp = Link.bottomProfiles(P, ctx);
      if (bp && bp.x.length > 1) {
        g.lineWidth = 1.6; g.setLineDash([]);
        g.strokeStyle = "rgba(201,138,58,.9)"; g.beginPath(); bp.x.forEach((x, i) => i ? g.lineTo(X(x), Z(bp.slider[i])) : g.moveTo(X(x), Z(bp.slider[i]))); g.stroke();
        g.strokeStyle = "rgba(53,167,224,.9)"; g.setLineDash([3, 2]); g.beginPath(); bp.x.forEach((x, i) => i ? g.lineTo(X(x), Z(bp.skid[i] + bp.d)) : g.moveTo(X(x), Z(bp.skid[i] + bp.d))); g.stroke(); g.setLineDash([]);
        cv.dataset.bottom = JSON.stringify({ below: +bp.below.toFixed(3), above: +bp.above.toFixed(3) });
      }
    } catch (e) { console.warn(e); }
    // slider flat face and skid belly datum
    g.setLineDash([4, 3]); g.lineWidth = 1;
    { const xOf = px => mx + (px - cx) / (dir * k); // v0.3.7: the flat face follows the pitch
      g.strokeStyle = "rgba(201,138,58,.7)"; g.beginPath(); g.moveTo(4, Z(ctx.plc.flatZAt(xOf(4)))); g.lineTo(cw - 4, Z(ctx.plc.flatZAt(xOf(cw - 4)))); g.stroke(); }
    g.setLineDash([]);
    // bond web (set back from the rail face) and the tab outline
    webI.forEach(c => { path(c); g.setLineDash([2, 3]); g.strokeStyle = "rgba(201,138,58,.55)"; g.stroke(); g.setLineDash([]); });
    tabI.forEach(c => { path(c); g.fillStyle = "rgba(201,138,58,.16)"; g.fill(); g.strokeStyle = "#C98A3A"; g.lineWidth = 3; g.stroke(); });
    // skid contact outline on top: any disagreement shows as orange next to blue
    RI.contacts.forEach(c => { path(c); g.fillStyle = "rgba(53,167,224,.10)"; g.fill(); g.strokeStyle = "#35A7E0"; g.lineWidth = 1.2; g.stroke(); });
    const circ = (x, z, r, col, dash, w) => { g.beginPath(); g.arc(X(x), Z(z), Math.max(1, r * k), 0, 2 * Math.PI); g.setLineDash(dash || []); g.strokeStyle = col; g.lineWidth = w || 1.2; g.stroke(); g.setLineDash([]); };
    const specs = lay ? lay.holes : RI.holes.map(h => ({ id: h.id, r: (+P.mountHoleDia || 3.4) / 2, cbOn: false, src: h, onFace: h.onFace }));
    RI.holes.forEach((h, i) => {
      const sp = specs[i], q = lay ? ctx.plc.toI(sp.x, sp.v) : [h.x, h.z];
      if (sp && h.onFace) { circ(q[0], q[1], sp.r, "#C98A3A", null, 2); if (sp.cbOn) circ(q[0], q[1], sp.rCB, "#C98A3A", [2, 2], 1); }
      circ(h.x, h.z, h.d / 2, h.onFace ? "#35A7E0" : "#E0604B", h.kind === "blind" ? [2, 1.5] : null, 1.2);
      g.fillStyle = "#DEE9EF"; g.fillText(h.id, X(h.x) + Math.max(4, (sp ? (sp.cbOn ? sp.rCB : sp.r) : 2) * k) + 2, Z(h.z));
    });
    // rail-bolt distance (v0.2.0 §5): a dimension line between the headline pair's centres
    const spc = Link.railBoltSpacing(P, ctx), hd = spc && spc[sd] && spc[sd].head;
    delete cv.dataset.dim;
    if (hd && (typeof Dims === "undefined" || Dims.dock(cv.id === "as-railView" ? "assembly" : "slider"))) { // v0.7.0: follows Dimensions → dock view
      const rPx = h => Math.max(2, ((specs[RI.holes.indexOf(h)] || {}).rCB || h.d / 2) * k);
      const A = [X(hd.ha.x), Z(hd.ha.z)], B = [X(hd.hb.x), Z(hd.hb.z)], len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
      const ux = (B[0] - A[0]) / len, uy = (B[1] - A[1]) / len; let nx = -uy, ny = ux; if (ny < 0) { nx = -nx; ny = -ny; }
      let d = Math.max(rPx(hd.ha), rPx(hd.hb)) + 8;
      const lowY = Math.max(A[1], B[1]); if (lowY + ny * d > ch - 34) d = Math.max(4, (ch - 34 - lowY) / Math.max(ny, 0.2));
      const a2 = [A[0] + nx * d, A[1] + ny * d], b2 = [B[0] + nx * d, B[1] + ny * d];
      g.strokeStyle = "#DEE9EF"; g.lineWidth = 1; g.setLineDash([]); g.beginPath();
      g.moveTo(A[0] + nx * 3, A[1] + ny * 3); g.lineTo(a2[0] + nx * 3, a2[1] + ny * 3);
      g.moveTo(B[0] + nx * 3, B[1] + ny * 3); g.lineTo(b2[0] + nx * 3, b2[1] + ny * 3);
      g.moveTo(a2[0], a2[1]); g.lineTo(b2[0], b2[1]);
      [[a2, 1], [b2, -1]].forEach(([p, sg]) => { g.moveTo(p[0], p[1]); g.lineTo(p[0] + sg * (ux * 5) + nx * 2.5, p[1] + sg * (uy * 5) + ny * 2.5); g.moveTo(p[0], p[1]); g.lineTo(p[0] + sg * (ux * 5) - nx * 2.5, p[1] + sg * (uy * 5) - ny * 2.5); });
      g.stroke();
      const mx2 = (a2[0] + b2[0]) / 2, my2 = (a2[1] + b2[1]) / 2;
      g.fillStyle = "#DEE9EF"; g.textAlign = "center";
      g.fillText(hd.cc.toFixed(2), mx2 + nx * 8, my2 + ny * 8);
      cv.dataset.dim = JSON.stringify({ x: +(mx2 + nx * 8).toFixed(1), y: +(my2 + ny * 8).toFixed(1), cc: +hd.cc.toFixed(2), dz: +hd.dz.toFixed(2) }); // test hook
      if (Math.abs(hd.dz) > 0.05) g.fillText(`Δx ${hd.dx.toFixed(2)} · Δz ${(hd.dz >= 0 ? "+" : "−") + Math.abs(hd.dz).toFixed(2)}`, mx2 + nx * 19, my2 + ny * 19);
      g.textAlign = "left";
    }
    g.fillStyle = "#E9A13B"; g.textAlign = dir < 0 ? "left" : "right"; g.fillText(dir < 0 ? "◂ FRONT" : "FRONT ▸", dir < 0 ? 6 : cw - 6, 9); g.textAlign = "left";
    g.fillStyle = "#7A929E"; g.fillText(`${sd === "L" ? "Left" : "Right"} rail from outside · blue skid · olive slider${ctx.skidMode ? " tab" : " holes"}`, 6, ch - 7);
  };
  S.redrawRail = () => { const lb = SliderApp.last(); if (lb) { S.drawRailElevation($s("sl-skidRailView"), Link.st.railSide || "L", lb.P); } drawAsRail(); };
  function drawAsRail() { S.drawRailElevation($s("as-railView"), Link.st.railSide || "L"); }

  /* ---------------- assembly tab ---------------- */
  let asNoteAct = null;
  function refreshAssembly() {
    if (!booted) return;
    if (typeof Dims !== "undefined") Dims.refresh("assembly");
    /* v0.28.0 (E2): with the Assembly tab hidden, only what other tabs show is kept live (the status note and tiles, which the
       Slider tab's "Bottom vs skid" and the Skid tab's rail-bolt tile read); the screw table, file names, rail drawing and
       3D rails/screws wait until the tab is opened (setTab refreshes it in full). Exports call assemblyData() themselves. */
    const shown = tab === "assembly";
    const A = assemblyData(), ch = A.chain, note = $s("as-note");
    const isPrint = x => !!x && x.lvl === "info" && /\bprint|\bbed\b|nozzle/i.test(x.msg); // v0.7.0: print notes (info only) are hidden (UI pass §3)
    const f = isPrint(ch.first) ? null : ch.first;
    const rest = ch.list.filter(x => x !== f && !isPrint(x));
    note.textContent = f ? f.msg + (rest.length ? `  (+${rest.length} more)` : "") : ch.summary;
    note.className = (f ? f.lvl : "") + (f && f.act ? " link" : ""); asNoteAct = f ? f.act : null;
    note.title = f && f.act ? (f.act === "switchSkid" ? "Click to switch the frame mount to Match skid" : "Click to jump to the control") : "";
    $s("as-statusList").innerHTML = rest.map(x => `<li class="${x.lvl}">${esc(x.msg)}</li>`).join("");
    // tiles
    const tile = (id, v, u, cls) => { const t = $s(id); if (!t) return; t.className = "m" + (cls ? " " + cls : ""); t.querySelector(".v").innerHTML = v + (u ? `<span class="u">${u}</span>` : ""); };
    tile("as-tTag", tag(), "");
    tile("as-tScrews", A.groups.length ? A.groups.map(g => `${g.n}×${g.size}×${g.stock}`).join(" + ") : "—", "", A.rows.some(r => !r.fits || r.full) ? "warn" : "");
    const rb2 = railBoltTile(A.spacing), tRB = $s("as-tRailBolts");
    tile("as-tRailBolts", rb2.v, rb2.u, rb2.cls); if (tRB) tRB.title = rb2.tip;
    const run = A.ctx && A.ctx.skidMode ? Math.min(A.ctx.lays.R.bonded, A.ctx.lays.L.bonded) : null;
    const lr = A.ctx && A.ctx.skidMode ? A.ctx.lays : null, tGap = lr ? Math.max(lr.R.gap || 0, lr.L.gap || 0) : 0, tRis = lr ? Math.max(lr.R.riser || 0, lr.L.riser || 0) : 0;
    if (lr && tGap > 0) tile("as-tBond", "gap " + tGap.toFixed(1), "mm", "bad");
    else if (lr && tRis > 0) tile("as-tBond", "web " + tRis.toFixed(1), "mm", tRis > 15 ? "warn" : "");
    else tile("as-tBond", run !== null ? run.toFixed(0) : "—", run !== null ? "mm" : "", run !== null && run < 15 ? "warn" : "");
    { const bp = A.ctx && A.slP ? Link.bottomProfiles(A.slP, A.ctx) : null;
      tile("as-tBottom", !bp ? "—" : bp.below > 0.05 ? bp.below.toFixed(1) + " below" : bp.above < 0.05 ? "flush" : "≥ skid", bp && bp.below > 0.05 ? "mm" : "", bp && bp.below > 0.05 ? "warn" : ""); }
    const mm = A.ctx ? Link.mismatch(A.ctx) : null;
    tile("as-tMatch", !A.ctx ? "—" : !A.ctx.skidMode ? "holes" : mm <= 0.01 ? "exact" : mm.toFixed(3), A.ctx && A.ctx.skidMode && mm > 0.01 ? "mm" : "", A.ctx && A.ctx.skidMode && mm > 0.01 ? "bad" : A.ctx && !A.ctx.skidMode ? "warn" : "");
    // screw table
    if (shown) railTopNote();
    if (shown) $s("as-screwTbl").innerHTML = A.rows.length ? `<table><tr><th>Hole</th><th>Side</th><th>Length</th><th>Stock</th><th>Head</th></tr>${A.rows.map(r =>
      `<tr title="${f2(r.grip)} grip in the slider + ${f2(r.rail)} rail + ${f2(r.travel)} through the skid + ${f2(r.engage)} thread"><td>${r.id}</td><td>${r.side}</td><td class="${r.full || !r.fits ? "warn" : ""}">${f2(r.L)}</td><td>${r.size}×${r.stock}</td><td>${r.head}</td></tr>`).join("")}</table>` +
      `<div class="hint" style="margin-top:6px">${A.slP ? "grip in the slider + rail + travel through the skid + thread engagement" : "no sliders in the set: rail + travel through the skid + thread engagement (the skid's own link-bolt figure)"}</div>` : `<div class="hint">No screws: the skid's rail faces have no holes${parts.skid ? "" : " (the skid is not in the set)"}.</div>`;
    // the skid's lone link-bolt tile gives way to the set's screw when sliders are in the set (spec §6)
    const rb = $s("sk-rBolt");
    if (rb) {
      const k = rb.querySelector(".k");
      if (A.slP && A.rows.length) {
        const r0 = A.rows[0];
        k.textContent = "Rail bolt (set)"; rb.querySelector(".v").innerHTML = A.groups.map(g => `${g.size}×${g.stock}`).join(" + ");
        rb.title = `With the sliders: ${f2(r0.grip)} grip in the slider + ${f2(r0.rail)} rail + ${f2(r0.travel)} through the skid + ${f2(r0.engage)} thread = ${f2(r0.L)} mm (hole ${r0.id}). Full table on the Assembly tab.`;
      } else k.textContent = "Link bolt";
    }
    // file names
    if (shown) {
    const names = [];
    try { if (parts.skid) names.push(skidFile()); if (adaptorOn()) names.push(adaptorFile()); if (plateOn()) names.push(plateFile()); if (parts.slider && A.lb) { names.push(sliderFile("L")); names.push(sliderFile("R")); } if (inc.bumper) BumperApp.files(true).forEach(f => names.push(f.name)); if (inc.rearBumper) RearBumperApp.files(true).forEach(f => names.push(f.name)); if (inc.accessories) AccessoryApp.files(true).forEach(f => names.push(f.name)); if (inc.bodyMount) BodyMountApp.files(true).forEach(f => names.push(f.name)); if (inc.batteryTray) BatteryTrayApp.files(true).forEach(f => names.push(f.name)); FOLD_KEYS.forEach(k => { if (inc[k]) FOLD[k]().files(true).forEach(f => names.push(f.name)); }); } catch (e) { console.warn(e); }
    { const pl = !adaptorOn() && !!plateOn(), on = pl || !!adaptorOn(), nm = pl ? "Transmission plate" : "Adaptor plate"; $s("as-exAdaptor").textContent = nm; $s("as-partAdaptorTxt").textContent = nm; [$s("as-partAdaptorRow"), $s("as-exAdaptor")].forEach(el => { if (el) { el.hidden = !on; el.style.display = on ? "" : "none"; } }); }
    $s("as-fileNames").innerHTML = names.map(n => `<div class="fname"><span>${esc(n)}</span><i>${n.length} ch</i></div>`).join("");
    } // if (shown): file names
    // viewport: rails + screws
    if (VP && VP.ok) { VP.setOptions({ parts: Object.assign({}, parts, inc) }); if (shown) VP.setAssembly(railsAndScrews(A)); }
    if (shown) drawAsRail();
    S.persistQuiet(); // a redraw, not an edit (the apps save their own edits): keeps an import's Undo
    $s("as-partSkid").checked = parts.skid; $s("as-partSlider").checked = parts.slider; { const c = $s("as-partBumper"); if (c) c.checked = inc.bumper; const r = $s("as-partRearBumper"); if (r) r.checked = inc.rearBumper; const a = $s("as-partAcc"); if (a) a.checked = inc.accessories; const m = $s("as-partBm"); if (m) m.checked = inc.bodyMount; const bt = $s("as-partBt"); if (bt) bt.checked = inc.batteryTray; FOLD_KEYS.forEach(k => { const c = $s("as-part-" + k); if (c) c.checked = inc[k]; }); }
  }
  function railsAndScrews(A) {
    const ctx = A.ctx; if (!ctx || !skidInfo) return null;
    const W = ctx.skP.widY, rt = ctx.skP.railThk, M = skidInfo.M;
    let xa = M.xmin, xb = M.xmax;
    const sl = VP.data.sliders; if (sl && sl.R) for (let i = 0; i < sl.R.length; i += 3) { xa = Math.min(xa, sl.R[i]); xb = Math.max(xb, sl.R[i]); }
    const zlo = Math.min(ctx.plc.bodyTopZ, 0) - 2, zhi = M.zmax + 14;
    const rails = [1, -1].map(s => ({ x0: xa - 15, x1: xb + 15, y0: s * W / 2, y1: s * (W / 2 + rt), z0: zlo, z1: zhi }));
    const screws = A.rows.map(r => {
      const nom = parseFloat(r.size.slice(1)) || 3, s = r.s;
      const uSeat = r.grip, uTip = r.grip - r.L;
      return { x: r.x, z: r.z, r: nom / 2 * 0.95, y0: s * (W / 2 + rt + uSeat), y1: s * (W / 2 + rt + uTip), headR: r.head === "SHCS" ? nom * 0.92 : nom, headH: nom };
    });
    return { rails, screws };
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* ---------------- tabs ---------------- */
  function setTab(t) {
    if (booted) H.flush(); // v0.39.0: what was changed so far is a step of the tab it was made on
    ensure(t); // v0.12.0: a tab boots the first time it is opened
    tab = t;
    TABS.forEach(k => {
      const on = k === t, p = PRE[k];
      $s(p + "-app").hidden = !on; $s(p + "-dockwrap").hidden = !on; $s(p + "-hud").hidden = !on;
      const b = document.querySelector(`#tabBar button[data-tab="${k}"]`); if (!b) return; // v0.19.0: a pane with no button of its own
      const lit = on || BTN_TAB[t] === k; b.classList.toggle("active", lit); b.setAttribute("aria-selected", String(lit));
    });
    syncMountSw(); // v0.19.0
    if (VP && VP.ok) { VP.resize(); VP.setTab(t); }
    if (t === "assembly") refreshAssembly();
    if (t === "slider" && SliderApp.last()) S.redrawRail();
    if (t === "bumper") BumperApp.shown();
    if (t === "rearBumper") RearBumperApp.shown();
    if (t === "accessories") AccessoryApp.shown();
    if (t === "bodyMount") BodyMountApp.shown();
    if (t === "batteryTray") BatteryTrayApp.shown();
    if (FOLD[t]) FOLD[t]().shown();
    if (typeof Dims !== "undefined" && booted) Dims.tabShown(t);
    if (typeof Handles !== "undefined" && booted) Handles.tabShown(); // v0.39.0
    if (typeof Look !== "undefined") Look.tabShown(t);
    if (typeof Search !== "undefined") Search.tabShown(); // v0.55.0
    if (typeof Unify !== "undefined") Unify.tabShown(t); // v0.27.0: one fold row, one "add to the set" row, names for every control
    S.persistSoon();
  }
  /* v0.19.0 (Body_Mount_Rail_Saddle_Foldin_Spec.md D1): the Body mounts tab's Mount switch, at the top of both its panels:
     Post + block (BodyMountApp, bm-) · Rail saddle and Tie-brace (RailSaddleApp, rs-: one design, its mount style picks which) */
  function syncMountSw() {
    const k = tab !== "railSaddle" ? "block" : (lazyUp.railSaddle ? RailSaddleApp.kind() : "railsaddle");
    ["bm", "rs"].forEach(p => { const sw = $s(p + "-mountSw"); if (!sw) return;
      sw.querySelectorAll("button[data-kind]").forEach(b => { const on = b.dataset.kind === k; b.setAttribute("aria-pressed", String(on)); b.classList.toggle("active", on); }); });
    if (tab === "railSaddle" && typeof Look !== "undefined") Look.tabShown("railSaddle");
  }
  function wireMountSw() {
    ["bm", "rs"].forEach(p => { const sw = $s(p + "-mountSw"); if (!sw) return;
      sw.addEventListener("click", e => { const b = e.target.closest("button[data-kind]"); if (!b) return;
        if (b.dataset.kind === "block") { setTab("bodyMount"); return; }
        setTab("railSaddle"); RailSaddleApp.setKind(b.dataset.kind); syncMountSw(); }); });
  }
  S.mountKind = () => (tab === "railSaddle" && lazyUp.railSaddle ? RailSaddleApp.kind() : "railsaddle"); // Look's purpose line
  function focusSlider(id) {
    setTab("slider");
    const el = $s("sl-" + id); if (!el) return;
    const fs = el.closest("fieldset"); if (fs && fs.classList.contains("collapsed")) { const b = fs.querySelector(".secbtn"); if (b) b.click(); }
    if (el.closest(".adv") && $s("sl-app").classList.contains("basic-mode")) { if (typeof TabKit !== "undefined") TabKit.setMode("advanced"); else SliderApp.setMode(false); } // v0.13.0: one switch for the app
    const row = el.closest(".row") || el; row.scrollIntoView({ block: "center", behavior: "smooth" });
    setTimeout(() => { if (!el.disabled) el.focus({ preventScroll: true }); }, 250);
    row.classList.add("flash"); setTimeout(() => row.classList.remove("flash"), 1400);
  }
  function act(a) {
    if (!a) return;
    if (a === "switchSkid") { $s("sl-frameMountStyle").value = "skid"; SliderApp.update(); setTab("slider"); return; }
    if (a.startsWith("sk:")) { setTab("skid"); SkidApp.focusControl(a.slice(3)); return; }
    if (a.startsWith("bp:")) { setTab("bumper"); BumperApp.focusControl(a.slice(3)); return; }
    if (a.startsWith("rb:")) { setTab("rearBumper"); RearBumperApp.focusControl(a.slice(3)); return; }
    if (a.startsWith("bm:")) { setTab("bodyMount"); BodyMountApp.focusControl(a.slice(3)); return; }
    if (a.startsWith("bt:")) { setTab("batteryTray"); BatteryTrayApp.focusControl(a.slice(3)); return; }
    for (const k of FOLD_KEYS) if (a.startsWith(PRE[k] + ":")) { setTab(k); FOLD[k]().focusControl(a.slice(3)); return; }
    focusSlider(a);
  }

  /* ---------------- identify / import ---------------- */
  function identify(name) {
    const out = $s("as-idOut"); if (!name) { out.innerHTML = ""; return; }
    const r = parseExportName(name);
    if (!r.kind) { out.innerHTML = `<div class="warnTxt">Not a name this app writes.</div>`; return; }
    const rows = describeTokens(r).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("");
    const same = r.tokens.tag && r.tokens.tag === tag();
    out.innerHTML = `<table>${rows}</table>` + (r.unknown.length ? `<div class="warnTxt">Not understood: ${esc(r.unknown.join(", "))}</div>` : "") +
      (r.tokens.tag ? `<div class="${same ? "okTxt" : "hint"}" style="margin-top:6px">${same ? "Set tag matches the design open now." : "A different design (set " + esc(r.tokens.tag) + ") — open its link or BOM.txt to reload it."}</div>` : "") +
      (same && (r.kind === "skid" || r.kind === "slider" || BUMPER_KINDS.includes(r.kind)) ? `<button type="button" id="as-idOpen" data-tab="${BUMPER_KINDS.includes(r.kind) ? (/^rear/.test(r.kind) ? "rearBumper" : "bumper") : r.kind}">Show the ${BUMPER_KINDS.includes(r.kind) ? (/^rear/.test(r.kind) ? "rear bumper" : "front bumper") : r.kind}</button>` :
      // v0.28.0 (A3): every other kind of file gets a button to the tab that makes it (those tabs have their own tags, so no set-tag check)
      kindTab(r) ? `<button type="button" id="as-idOpen" data-tab="${kindTab(r).tab}">Show the ${esc(kindTab(r).label)} tab</button>` : "");
    const b = $s("as-idOpen"); if (b) b.addEventListener("click", () => setTab(b.dataset.tab));
  }
  async function importLink(text) {
    const d = await decodeAnyAsync(text), msg = $s("as-importMsg");
    if (!d) { msg.textContent = "That isn't a design link from this app or one of the standalone generators it replaced."; msg.className = "hint warnTxt"; return; }
    H.before(fullState(), { label: "Opened a link", tab });
    const r = applyDecoded(d, false);
    SkidApp.update(false); SliderApp.update(); refreshAssembly(); saveNow();
    msg.className = "hint okTxt";
    // v0.28.0 (B2): battery tray and folded-tab links named the slider here; each now names the tab it loaded
    msg.textContent = d.kind === "bt" ? "Battery tray link loaded on the Battery tray tab; the set was left as it was." : d.kind === "fold" ? `${FOLD_LABEL[d.key]} link loaded on the ${FOLD_TAB[d.key] || FOLD_LABEL[d.key]} tab; the set was left as it was.` : d.kind === "acc" ? `Accessory design loaded on the Accessories tab (accessory ${AccessoryApp.atag()}); the set was left as it was.` : d.kind === "combined" ? "Combined design loaded." : d.kind === "skid" ? (r.bumper ? (r.skid ? "Old skid link: the skid half and the front bumper were filled in (the bumper is not in the set until you tick it); the sliders were left as they were." : "Old bumper link: the front bumper was filled in (tick Include in the set to add it).") : "Old skid link: the skid half was filled in; the sliders were left as they were.") : "Old slider link: the slider half was filled in. It keeps its own frame mount and holes, so it builds exactly as before — use Switch to Match skid to mirror the skid.";
    if (r.tab) setTab(r.tab);
  }

  /* ---------------- boot ---------------- */
  S.init = () => {
    guardLazy(); // v0.12.0
    // v0.12.0: a "#z=" link is compressed; it is read (async) before anything boots. Any other page starts at once, as before.
    const z = zOf(location.hash);
    if (z) { unpackZ(z).then(json => initWith(json), e => { console.warn("Could not read the #z= link:", e); initWith(""); }); return; }
    initWith(location.hash);
  };
  function initWith(hashText) {
    // assembly controls
    document.querySelectorAll("#tabBar button[data-tab]").forEach(b => b.addEventListener("click", () => setTab(b.dataset.tab)));
    VP = makeViewport($s("view"));
    try { VP.init(); } catch (e) { console.warn("3D preview unavailable:", e.message); $s("glFail").style.display = "flex"; }
    Link.setSkidSource(() => (parts.skid && skidInfo) ? { P: skidInfo.P, M: skidInfo.M } : null);
    let d = null; try { d = decodeAny(hashText); } catch (_) {}
    let init = { skid: null, slider: null, tab: "skid" };
    if (d) init = applyDecoded(d, true);
    Object.assign(view, { explode: Link.st.explode, showRails: Link.st.showRails, showScrews: Link.st.showScrews, ghosts: Link.st.ghosts });
    // v0.17.0: the tabs that boot when first needed keep their settings from the link first. The skid, slider and front bumper
    // boot next and can already call a tab that is in the set (its tag, its files): that tab then boots with these settings.
    // (Before, it booted fresh there, so a link with the rear bumper in the set opened a fresh rear bumper.)
    RearBumperApp.boot(init.rearBumper);
    AccessoryApp.boot(init.accessories);
    BodyMountApp.boot(init.bodyMount); // v0.8.0
    BatteryTrayApp.boot(init.batteryTray); // v0.9.0
    FOLD_KEYS.forEach(k => FOLD[k]().boot(init[k])); // v0.10.0
    SkidApp.boot(init.skid);
    if (!init.slider && parts.skid) { $s("sl-frameMountStyle").value = "skid"; Link.st.bottomZ = "auto"; } // D5: a fresh slider matches the skid; v0.3.5: flush with its bottom
    SliderApp.boot(init.slider);
    BumperApp.boot(init.bumper, init.bumperLegacy);
    // v0.12.0: of the other tabs, only those in the set and the one the link opens on boot now (the rest when first needed)
    LAZY_KEYS.forEach(k => { if (inc[k] || k === (init.tab || "skid")) ensure(k); });
    if (pendingSkid && VP.ok) VP.setSkid(pendingSkid.pos, pendingSkid.M, pendingSkid.P);
    if (pendingAdaptor && VP.ok) VP.setAdaptor(pendingAdaptor);
    booted = true;
    wireAssembly(); wireJson(); syncInc();
    if (VP.ok) VP.setOptions(view);
    setTab(init.tab || "skid");
    refreshAssembly(); saveNow(); wireHistory();
    // the new hash is read from the event, not location: a pending save (a part rebuilding after the skid) may already have
    // written the old design back over it with replaceState before this event is handled
    window.addEventListener("hashchange", async e => {
      let h = location.hash; try { h = new URL(e.newURL).hash; } catch (_) {}
      if (h === lastHash) return;
      const dd = await decodeAnyAsync(h); if (!dd) return;
      clearTimeout(hashT); hashPending = false;
      H.before(fullState(), { label: "Opened a link", tab }); S.persistQuiet();
      applyDecoded(dd, false); SkidApp.update(false); SliderApp.update(); BumperApp.update(false, true); if (lazyUp.rearBumper) RearBumperApp.update(false, true); refreshAssembly(); lastHash = h; lastJson = "";
      try { history.replaceState(null, "", h); } catch (_) {}
    });
    if (typeof UI !== "undefined") UI.init(); // v0.7.0 UI pass: sliders + boxes, one "?" pop-up, dimensions, Guide, themes
    if (typeof TabKit !== "undefined") { TabKit.init(); tabKitReady = true; } // v0.13.0 Release B: one Basic / Advanced, one dock layout, the status chip
    if (typeof Look !== "undefined") Look.init(); // v0.14.0 Release C: one header, grouped tabs, the tab's purpose line
    if (typeof Search !== "undefined") Search.init(); // v0.55.0: find a setting on the open tab
    if (typeof Unify !== "undefined") Unify.init(); // v0.27.0 UI audit (D2, D3, D8-D11, D13, D14)
    // v0.14.0: a theme change redraws the skid's, the slider's and the bumpers' own drawings (the plan, the side view, the
    // rail elevation), which take their colours when drawn; the body mount and battery tray already listen for it
    let themeT = 0;
    window.addEventListener("themechange", () => { clearTimeout(themeT); themeT = setTimeout(() => {
      try { SkidApp.update(false); } catch (_) {} try { SliderApp.update(); } catch (_) {}
      try { BumperApp.update(false, true); } catch (_) {} if (lazyUp.rearBumper) try { RearBumperApp.update(false, true); } catch (_) {}
      if (tab === "slider" && SliderApp.last()) S.redrawRail(); if (tab === "assembly") refreshAssembly(); }, 120); });
    window.__shellReady = true;
  }
  function wireJson() {
    const file = $s("as-jsonFile"); let target = null;
    const pick = msgEl => { target = msgEl; file.value = ""; file.click(); };
    file.addEventListener("change", () => { const f = file.files && file.files[0]; if (f) S.importFile(f, target); });
    const on = (id, fn) => { const el = $s(id); if (el) el.addEventListener("click", fn); };
    on("sk-exportJson", () => S.exportJson("skid")); on("sk-importJson", () => pick($s("sk-ioMsg"))); on("sk-mountsFile", () => S.mountsFile("skid"));
    on("sl-exportJson", () => S.exportJson("slider")); on("sl-importJson", () => pick($s("sl-ioMsg"))); on("sl-mountsFile", () => S.mountsFile("slider"));
    on("as-exportJson", () => S.exportJson("set")); on("as-importJson", () => pick($s("as-ioMsg"))); on("as-mountsFile", () => S.mountsFile($s("as-mountsWhich").value || "both"));
    on("as-importFileBtn", () => pick($s("as-importMsg")));
    // v0.5.2: the Bumper and Accessories tabs, the same buttons
    on("bp-exportJson", () => S.exportJson("bumper")); on("bp-importJson", () => pick($s("bp-ioMsg"))); on("bp-mountsFile", () => S.mountsFile("bumper"));
    on("ac-exportJson", () => S.exportJson("accessory")); on("ac-importJson", () => pick($s("ac-ioMsg")));
    on("bm-exportJson", () => S.exportJson("bodyMount")); on("bm-importJson", () => pick($s("bm-ioMsg"))); // v0.8.0
    on("bt-exportJson", () => S.exportJson("batteryTray")); on("bt-importJson", () => pick($s("bt-ioMsg"))); // v0.9.0
    FOLD_KEYS.forEach(k => { on(PRE[k] + "-exportJson", () => S.exportJson(k)); on(PRE[k] + "-importJson", () => pick($s(PRE[k] + "-ioMsg"))); }); // v0.10.0
    on("bp-saveLink", () => S.copyLink($s("bp-saveLink"), "Copy link to this build"));
    // v0.6.0: the Rear bumper tab, the same buttons
    on("rb-exportJson", () => S.exportJson("rearBumper")); on("rb-importJson", () => pick($s("rb-ioMsg"))); on("rb-mountsFile", () => S.mountsFile("rearBumper"));
    on("rb-saveLink", () => S.copyLink($s("rb-saveLink"), "Copy link to this build"));
    // v0.5.2: Undo after Reset and after a preset / quick build on the Skid and Slider tabs (their own handlers run in between)
    S.undoableButton($s("sk-resetBtn"), "skid", () => "Reset the skid to the fresh page's settings.");
    S.undoableButton($s("sl-reset"), "slider", () => "Reset the slider to the fresh page's settings.");
    S.undoableButton($s("sl-keepOnSkid"), "slider", () => `Kept the bottom on the skid: the top stays at ${(+Link.st.topZ).toFixed(1)} mm and the bottom is flush.`); // v0.5.3
    const optText = el => (el.selectedOptions && el.selectedOptions[0] ? el.selectedOptions[0].textContent : el.value).trim();
    S.undoableSelect($s("sk-presetBody"), "skid", el => el.value === "custom" ? null : `Applied the ${optText(el)} preset.`);
    // v0.64.0: the rails' own bolt holes go on both bumpers (bumper-ui.js), one step for Undo
    S.rearFrameHoles = () => { ensure("rearBumper"); RearBumperApp.useFrameHoles(); };
    S.undoableSelect($s("bp-bpRails"), "bumper", el => el.value ? `Rails: ${optText(el)}. Their bolt holes are on both bumpers' mount plates.` : null);
    S.undoableSelect($s("sl-quickBuild"), "slider", el => el.value === "" ? null : `Applied the ${optText(el)} quick build.`);
    S.undoableSelect($s("sl-bottomSwap"), "slider", el => { const n = el.dataset.last; el.dataset.last = ""; return n ? `Changed the bottom: ${n}.${el.dataset.moved || ""}` : null; });
    S.undoableSelect($s("sl-vehiclePreset"), "slider", el => `Applied the ${optText(el)} vehicle scale.`);
    // an edit (typing, a tick, a pick: all fire "input") takes the Undo away at once; the action that offers an Undo runs after
    // this, so it keeps its own. Not "change": a box's change-on-blur (e.g. when Undo itself is clicked) isn't a new edit
    const dropUndo = () => { if (offer) { offer = null; dropLinks(); } };
    document.addEventListener("input", e => { if (e.target && e.target.closest && e.target.closest(".appPane")) dropUndo(); }, true);
    // a .json dropped anywhere on the page is imported (the tab's message line says what was loaded); other files are refused
    // rather than opened by the browser, which would leave the page and the design
    const hasFiles = e => e.dataTransfer && [...(e.dataTransfer.types || [])].includes("Files");
    document.addEventListener("dragover", e => { if (hasFiles(e)) e.preventDefault(); });
    document.addEventListener("drop", e => { if (!hasFiles(e)) return; e.preventDefault(); if (e.target.closest && e.target.closest("#as-idDrop")) return;
      const f = e.dataTransfer.files && e.dataTransfer.files[0], el = S.ioMsg(); if (!f) return;
      if (/\.(json|3mf)$/i.test(f.name)) S.importFile(f, el); // v0.18.0: and a flatbed .3mf
      else showIo(el, { ok: false, msg: `${f.name} isn't a .json design file. Drop a design (.json, or a flatbed .3mf) here, or an exported file on the Assembly tab to identify it.` }); });
  }
  function wireAssembly() {
    $s("as-note").addEventListener("click", () => act(asNoteAct));
    const opt = (id, key, isChk) => { const el = $s(id); if (!el) return; if (isChk) el.checked = !!Link.st[key]; else el.value = Link.st[key];
      el.addEventListener(isChk ? "change" : "input", () => { Link.st[key] = isChk ? el.checked : +el.value; view[key] = Link.st[key]; if (VP.ok) VP.setOptions(view); if (key === "explode") $s("as-explodeV").textContent = (+el.value).toFixed(0); S.persistSoon(); }); };
    { const el = $s("as-smoothShade"); if (el) el.addEventListener("change", () => { view.smoothShade = el.checked; if (VP.ok) VP.setOptions(view); }); } // v0.3.8, display only (not saved)
    opt("as-explode", "explode"); opt("as-showRails", "showRails", true); opt("as-showScrews", "showScrews", true); opt("as-ghosts", "ghosts", true);
    $s("as-explodeV").textContent = (+Link.st.explode || 0).toFixed(0);
    $s("as-nameDetail").value = Link.st.nameDetail || "standard";
    $s("as-nameDetail").addEventListener("change", () => { Link.st.nameDetail = $s("as-nameDetail").value; refreshAssembly(); });
    const partChk = (id, key) => $s(id).addEventListener("change", () => { if (key === "slider" && skidInfo && skidInfo.M.shell) { if ($s(id).checked) want.shellSlider = true; else delete want.shellSlider; } else want[key] = $s(id).checked; syncParts(); SliderApp.update(); refreshAssembly(); S.persistSoon(); });
    partChk("as-partSkid", "skid"); partChk("as-partSlider", "slider");
    { const el = $s("as-partBumper"); if (el) el.addEventListener("change", () => S.setInc("bumper", el.checked)); }
    { const el = $s("as-partRearBumper"); if (el) el.addEventListener("change", () => S.setInc("rearBumper", el.checked)); }
    { const el = $s("as-partAcc"); if (el) el.addEventListener("change", () => S.setInc("accessories", el.checked)); }
    { const el = $s("as-partBm"); if (el) el.addEventListener("change", () => S.setInc("bodyMount", el.checked)); } // v0.8.0
    { const el = $s("as-partBt"); if (el) el.addEventListener("change", () => S.setInc("batteryTray", el.checked)); } // v0.9.0
    FOLD_KEYS.forEach(k => { const el = $s("as-part-" + k); if (el) el.addEventListener("change", () => S.setInc(k, el.checked)); }); // v0.10.0
    wireMountSw(); // v0.19.0
    { const el = $s("as-partAdaptor"); if (el) el.addEventListener("change", () => { view.showAdaptor = el.checked; if (VP.ok) VP.setOptions(view); }); } // display only (not saved)
    [["as-exSetDock", "set"], ["as-exSkid", "skid"], ["as-exAdaptor", "adaptor"], ["as-exL", "sliderL"], ["as-exR", "sliderR"], ["as-exPair", "sliderPair"], ["as-exSet", "set"], ["as-exPreview", "preview"]].forEach(([id, k]) => $s(id).addEventListener("click", () => S.exportPart(k)));
    $s("as-saveLink").addEventListener("click", () => S.copyLink($s("as-saveLink"), "Copy link to this set"));
    $s("as-railSideSw").addEventListener("click", e => { const b = e.target.closest("button[data-side]"); if (!b) return; Link.st.railSide = b.dataset.side; $s("as-railSideSw").querySelectorAll("button").forEach(x => x.classList.toggle("active", x === b)); S.redrawRail(); S.persistSoon(); });
    $s("as-railSideSw").querySelectorAll("button").forEach(x => x.classList.toggle("active", x.dataset.side === (Link.st.railSide || "L")));
    $s("as-idName").addEventListener("input", () => identify($s("as-idName").value));
    const dz = $s("as-idDrop");
    dz.addEventListener("dragover", e => { e.preventDefault(); dz.classList.add("over"); });
    dz.addEventListener("dragleave", () => dz.classList.remove("over"));
    dz.addEventListener("drop", e => { e.preventDefault(); dz.classList.remove("over"); const f = e.dataTransfer.files && e.dataTransfer.files[0]; if (!f) return;
      // v0.3.6: a dropped .json is read and imported; any other file keeps being identified by its name
      if (/\.json$/i.test(f.name)) { S.importFile(f, $s("as-importMsg")); return; }
      $s("as-idName").value = f.name; identify(f.name); });
    $s("as-importBtn").addEventListener("click", () => importLink($s("as-importText").value));
    window.addEventListener("resize", () => { if (tab === "assembly") drawAsRail(); });
    // simple tooltips for the assembly panel (same look as the slider's)
    const pop = $s("as-qtipPop");
    document.querySelectorAll("#as-app .qtip").forEach(el => {
      const show = () => { pop.textContent = el.getAttribute("data-tip"); pop.classList.add("show"); const r = el.getBoundingClientRect(), pr = pop.getBoundingClientRect(); let x = Math.max(8, Math.min(r.left + r.width / 2 - pr.width / 2, innerWidth - pr.width - 8)); let y = r.top - pr.height - 8; if (y < 8) y = r.bottom + 8; pop.style.left = x + "px"; pop.style.top = y + "px"; };
      const hide = () => pop.classList.remove("show");
      el.addEventListener("mouseenter", show); el.addEventListener("mouseleave", hide); el.addEventListener("focus", show); el.addEventListener("blur", hide); el.addEventListener("click", e => e.preventDefault());
    });
  }
  // test hooks (used by the browser smoke test)
  S._test = { vp: () => VP, inc: () => inc, lazy: () => Object.assign({}, lazyUp), linkHash, saveNow, // v0.12.0: which tabs have booted; the full #cfg= link
    assemblyData, skidTokens, sliderTokens, skidFile, sliderFile, adaptorFile, adaptorTokens, plateFile, setFiles, bomText, designState, tag, decodeAny, fullState, setTab, getTab: () => tab, parts: () => parts, refreshAssembly, linkHash };
  return S;
})();
