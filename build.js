#!/usr/bin/env node
/*
 * Build: concatenates the modular sources into ONE self-contained HTML file
 * (file:// blocks ES-module imports, so the output is plain scripts; Three.js
 * r128 is inlined -- no CDN). Usage:  node build.js   -> dist/rock_slider_skid_designer.html
 *
 * Each app is wrapped in its own IIFE (SkidApp / SliderApp). The geometry cores
 * inside them are byte-for-byte the standalone apps' cores (plus the documented,
 * default-off Match-skid hooks in the slider core), which removes every top-level
 * name collision without touching geometry. DOM ids are prefixed per app
 * (sk- / sl- / as-); each app's $ adds its prefix, and each app's CSS is scoped
 * to its own .sk-scope / .sl-scope wrappers here.
 */
const fs = require("fs"), path = require("path");
const { soScopeText } = require("./tools/standoff-so.js"); // v0.28.0 (R1): SO.* is generated from the Standoff tab's core
const { slim } = require("./tools/page-slim.js"); // v0.62.0: the page goes out without its comments
const { kernelText } = require("./tools/kernel-libs.js"); // v0.28.0 (R2): earcut.js / csg.js are made from the Flatbed's copies
const R = p => fs.readFileSync(path.join(__dirname, "src", p), "utf8");
/* v0.17.0: the app's name, from src/shell/main.js (one place): the page title, the header, and the accessory kernel's files */
const APP_NAME_PAGE = /const APP_NAME = "([^"]*)";/.exec(R("shell/main.js"))[1];
/* v0.20.1: the header icon (media/header-icon.png, 112 × 56 since v0.35.0, shown at 56 × 28 left of the title), inlined so the page stays one
   self-contained file. It lives in media/, not src/, so the source walks (build-integrity, the publish check) never read a binary. */
const ICON_B64 = fs.readFileSync(path.join(__dirname, "media", "header-icon.png")).toString("base64");
/* v0.32.0 (Printed_Part_Photos_Spec.md §5-6): the printed-part photos (media/photos/, listed in photos.json), embedded as
   one JSON block that the Guide parses the first time it opens (src/shell/photos.js), so the page stays one file that works
   offline. The build stops if a photo holds any metadata (tools/image-meta.js: GPS, EXIF, XMP, ICC …), if a photo there
   isn't listed, or if the photos pass photos.json's budget. Returns the block and its words (the publish check reads those). */
function webpSize(b) {
  const tag = b.toString("latin1", 12, 16);
  if (tag === "VP8 ") return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
  if (tag === "VP8L") { const v = b.readUInt32LE(21); return { w: (v & 0x3fff) + 1, h: ((v >> 14) & 0x3fff) + 1 }; }
  if (tag === "VP8X") return { w: (b.readUIntLE(24, 3)) + 1, h: (b.readUIntLE(27, 3)) + 1 };
  throw new Error("not a WebP image");
}
function photoBlock() {
  const dir = path.join(__dirname, "media", "photos"), meta = JSON.parse(fs.readFileSync(path.join(dir, "photos.json"), "utf8"));
  const { problems, pixelsOnly, avifSize } = require("./tools/image-meta.js"), tabs = new Set(meta.groups.map(g => g.tab)), listed = new Set(meta.photos.map(p => p.file));
  for (const f of fs.readdirSync(dir)) if (/\.(webp|avif|png|jpe?g)$/i.test(f) && !listed.has(f)) throw new Error(`media/photos/${f} is not listed in media/photos/photos.json`);
  let total = 0;
  const photos = meta.photos.map(p => {
    if (!tabs.has(p.tab)) throw new Error(`media/photos/photos.json: ${p.file} has tab "${p.tab}", which isn't one of its groups`);
    if (!p.caption || !p.alt) throw new Error(`media/photos/photos.json: ${p.file} needs a caption and alt text`);
    const type = (/\.(avif|webp)$/.exec(p.file) || [])[1]; if (!type) throw new Error(`media/photos/${p.file}: photos are AVIF (or WebP), made with tools/photo-clean.py`);
    const b = fs.readFileSync(path.join(dir, p.file)), bad = problems(b, p.file);
    if (bad.length) throw new Error(`media/photos/${p.file} holds metadata (${bad.join(", ")}): make it with tools/photo-clean.py`);
    const px = type === "avif" ? b : pixelsOnly(b); // the page gets the image chunks alone (a provided-by-Claude credential stays in the repo file)
    total += px.length;
    return Object.assign({ file: p.file, tab: p.tab, caption: p.caption, alt: p.alt }, type === "avif" ? avifSize(px) : webpSize(px), { src: `data:image/${type};base64,` + px.toString("base64") });
  });
  if (total > meta.budgetKB * 1024) throw new Error(`the photos are ${(total / 1024).toFixed(0)} KB, over photos.json's budget of ${meta.budgetKB} KB`);
  const used = meta.groups.map(g => g.tab).filter(t => photos.some(p => p.tab === t));
  const json = JSON.stringify({ groups: meta.groups, photos }).replace(/</g, "\\u003c");
  return { html: `<script type="application/json" id="photoData" data-tabs="${used.join(",")}">${json}</script>`,
    words: meta.groups.map(g => g.name).concat(meta.photos.flatMap(p => [p.caption, p.alt])).join("\n"), bytes: total };
}
/* v0.62.0 (App_Size_and_Smoothness_Spec.md Z3): the app's two fonts, in the page, so it looks the same offline and nothing waits
   for a font server. The files are the font maker's own (media/fonts/, OFL.txt), not cut down. */
const FONTS = [["IBM Plex Sans", "400 700", "plex-sans-400-700"], ["IBM Plex Mono", "400", "plex-mono-400"], ["IBM Plex Mono", "500", "plex-mono-500"], ["IBM Plex Mono", "600", "plex-mono-600"]];
const fontCss = () => FONTS.map(([name, weight, file]) => `@font-face{font-family:"${name}";font-style:normal;font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, "media", "fonts", file + ".woff2")).toString("base64")}) format("woff2")}`).join("\n");
const PHOTO_SLOT = "<!--v0.32.0 photo data-->";

/* ---- CSS scoping ---- */
function splitBlocks(css) { // top-level "prelude { body }" blocks
  const out = []; let i = 0;
  css = css.replace(/\/\*[\s\S]*?\*\//g, "");
  while (i < css.length) {
    const o = css.indexOf("{", i); if (o < 0) break;
    let d = 1, j = o + 1;
    while (j < css.length && d > 0) { if (css[j] === "{") d++; else if (css[j] === "}") d--; j++; }
    out.push({ pre: css.slice(i, o).trim(), body: css.slice(o + 1, j - 1) });
    i = j;
  }
  return out;
}
function scopeSelector(sel, pre) {
  sel = sel.trim();
  if (!sel || sel === ":root" || sel === "*" || sel === "html" || sel === "body") return null; // the shell owns these
  const ids = s => s.replace(/#([A-Za-z_][\w-]*)/g, (m, id) => "#" + pre + "-" + id);
  if (/^body\.basic-mode\b/.test(sel)) return "." + pre + "-scope.basic-mode" + ids(sel.slice("body.basic-mode".length));
  if (/^body\b/.test(sel)) return "." + pre + "-scope" + ids(sel.slice(4));
  return "." + pre + "-scope " + ids(sel);
}
function scopeCss(css, pre) {
  return splitBlocks(css).map(b => {
    if (b.pre.startsWith("@media")) return b.pre + "{\n" + scopeCss(b.body, pre) + "\n}";
    const sels = b.pre.split(",").map(s => scopeSelector(s, pre)).filter(Boolean);
    if (!sels.length) return "";
    return sels.join(",") + "{" + b.body.trim() + "}";
  }).filter(Boolean).join("\n");
}
/* v0.12.0 (Release A): one stylesheet scoped to several tabs at once. Before, skid.css was scoped and emitted once per tab
   that uses it (10 copies). A selector with no #id now gets one grouped scope, :is(.sk-scope,.bp-scope,…), which has the
   same specificity as .sk-scope (one class), so the cascade is unchanged; a selector with an #id (prefixed per tab) is
   still written out per tab, in the same rule. */
function scopeCssMulti(css, pres) {
  if (pres.length === 1) return scopeCss(css, pres[0]);
  const grp = ":is(" + pres.map(p => "." + p + "-scope").join(",") + ")";
  return splitBlocks(css).map(b => {
    if (b.pre.startsWith("@media")) return b.pre + "{\n" + scopeCssMulti(b.body, pres) + "\n}";
    const sels = [];
    b.pre.split(",").forEach(s => {
      const one = scopeSelector(s, pres[0]); if (!one) return;
      if (/#/.test(s)) { pres.forEach(p => sels.push(scopeSelector(s, p))); return; }
      sels.push(grp + one.slice(("." + pres[0] + "-scope").length));
    });
    if (!sels.length) return "";
    return sels.join(",") + "{" + b.body.trim() + "}";
  }).filter(Boolean).join("\n");
}

/* ---- v0.7.0 themes (UI pass §9): every Classic colour in the CSS becomes var(--c-XXXXXX, #XXXXXX), so Classic is the
   older look exactly and a theme only sets --c-XXXXXX (src/shell/themes.js). rgba() of a Classic colour becomes a
   color-mix of the same variable at the same alpha. ---- */
const THEME_SRC = R("shell/themes.js");
const CLASSIC_HEX = (() => { const i = THEME_SRC.indexOf("const CLASSIC"), j = THEME_SRC.indexOf("};", i); return [...THEME_SRC.slice(i, j).matchAll(/"([0-9A-F]{6})"/g)].map(m => m[1]); })();
function themeCss(css) {
  css = css.replace(/#([0-9a-fA-F]{6})\b/g, (m, h) => CLASSIC_HEX.includes(h.toUpperCase()) ? `var(--c-${h.toUpperCase()},${m})` : m);
  return css.replace(/rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)/g, (m, r, g, b, a) => {
    const h = [r, g, b].map(x => (+x).toString(16).padStart(2, "0")).join("").toUpperCase();
    return CLASSIC_HEX.includes(h) ? `color-mix(in srgb,var(--c-${h},#${h}) ${+(a * 100).toFixed(2)}%,transparent)` : m; });
}

/* ---- app wrappers ---- */
const SKID_EXPORTS = `{
  core: { windingAt, orient, polyArea, circlePts, dedupePts, polyZRange, meshModel, pocketFlareInfo, pocketFlare, segDist, segSegDist, polySelfIntersects, buildModel, buildMesh, meshStats, manifoldCheck, measure,
    DEFAULTS, BODY_PRESETS, BLOCK_ONLY, PATTERNS, APP_VERSION, endParams, relevanceOf, parseRailHoles, pocketFit, pocketAtBolt, headSeatAt, transScrewSuggest, M3_CLEAR, M3_CB, M3_STOCK, SHELL, shellPlan, shellHull, shellLinks, shellStart },
  boot, getState, applyState, readP, exportTokens, exportName, exportMesh, update, scheduleUpdate, focusControl, checkCoverage, setMode, linkMounts, readAd, tipHTML,
  busy: () => !!rafId || pendDraft !== null,
  adaptor: () => (CUR && CUR.ad) || null,
  transPlate: () => (CUR && CUR.plate) || null, // v0.69.0
  linkScrews: () => CUR && CUR.M.shell ? shellLinks(readP()) : [], // v0.68.0: BOM.txt
  transScrew: () => transScrewInfo(readP()), // v0.33.0 (C5): BOM.txt
  current: () => CUR
}`;
const SLIDER_EXPORTS = `{
  core: { buildSliderMesh, mapToWorld, mirrorY, concatTris, meshVolume, manifoldReport, bodyTopAtX, bodyFlipped, bodyTopPlane, taperedRailThicknessAt, inboardTopAt,
    crossSectionPolygons, mountTabSpan, tabMountEntriesFor, integratedBoltSpecs, SCREW_PRESETS, clamp, railPatternNormalizeP, evenMountPositions, mountTabEdgeProfile,
    flatNormalizeP, undersideNormalizeP, flatSidedOn, rampsOn, rampLengths, railPatternOn: railPatternActive, undersideSlopes, thinnestOf, buildTabReinforcement, tabReinfParams, endTabLayout, bodyFootprintAt, riseV, lipLine, reinfFarEdgeU },
  boot, getState, designState, applyState, applyLinkState, readP, update, requestUpdate, setMode,
  busy: () => !!updTimer,
  last: () => lastBuilt, setDrag, holes, setHoles // v0.39.0: the 3D view's handles
}`;
/* v0.4.0: the Bumper tab. The standalone generator's bumper core (bumper-core.js, plate2d.js, standoff.js: verbatim) on the
   skid core's shared helpers (deps.js), the v0.4.1+ styles (bumper-styles.js, on the shared CSG kernel) and its UI. */
const BUMPER_EXPORTS = `{
  core: { BA_KEYS, BP_DEFAULTS, BS_DEFAULTS, BP_UI_DEFAULTS, BS_QUICK, BS_LEGACY_SETS, BF_STYLES, bfSpec, bfSection, bfOverhang, bumperModel, buildBumperMesh, bsModel, bsMountMesh, bsBuild, bsUses, barLength, barsBuild, parseBars, SO },
  boot, getState, designState, applyState, hasBumperKeys, readP, update, files, bomLines, truckPos, focusControl, exportFile, bumperJSON, setMode, reset: doReset,
  freshDefaults: () => FRESH_P, // v0.17.0: the rear's fresh values; v0.41.0: on the front only the rails (the rest are BP_UI_DEFAULTS)
  setInSetBox: v => { $("inSet").checked = !!v; },
  skidChanged, // v0.28.0 (E1): in bumper-ui.js, rebuilds only when a skid value the bumper reads changed
  shown: () => { if (BP_END === "rear" && CUR) rearPanel(CUR); drawView(); }, // v0.6.0: the rear's "same parts as the front" line is fresh when the tab opens
  frameInfo, copyKeys, ownKeys, end: BP_END, rear: () => CUR && CUR.rear, applyProfileText: (t, n) => RB ? applyProfileText(t, n) : null, frontChanged, // v0.6.0: the rear's width can follow the front (rebuilt only when the front's width changed)
  planAt: i => { if (!PL || !CUR || !CUR.BM.holes[i]) return null; const h = CUR.BM.holes[i]; return [PL.X(h.x), PL.Y(h.y)]; }, // test hook: a hole's pixel on the plan
  planRail: () => { if (!PL || !CUR) return null; const h = (CUR.BM.railHoles || [CUR.BM.slot])[0]; return [PL.X(h.x), PL.Y(h.y)]; }, // v0.5.5 test hook: the first rail hole's (or the slot's) pixel
  busy: () => !!timer, supports: () => CUR ? supportsOf(CUR) : [], // v0.36.0
  railTop, bellyZ, railSets: BP_RAIL_SETS, useFrameHoles, // v0.41.0; v0.64.0
  current: () => CUR
}`;
/* v0.5.0: the Accessories tab. The accessory generator's modules (src/accessory: kernel, fields, the five items, recipe,
   assemble, export, drawing) are its own files, verbatim apart from block.js (§8.4); they register in self.__ACC like the
   shared CSG kernel. Its app.js became accessory-ui.js inside AccessoryApp; viewer.js is replaced by the shared viewport.
   Build-time only: the accessory kernel's APP_NAME / APP_VERSION become this app's (STL headers, 3MF metadata, drawings). */
const ACC_FILES = ["kernel.js", "fields.js", "modules/pallet.js", "modules/extinguisher.js", "modules/gascan.js", "modules/block.js", "modules/tools.js", "modules/gate.js", "modules/gearkit.js", "modules/cooler.js", "modules/ammocan.js", "modules/drum.js", "modules/propane.js", "modules/traction.js", "modules/sparetire.js", "modules/tote.js", "modules/crate.js", "modules/bucket.js", "modules/waterjug.js", "modules/lumber.js", "modules/ladder.js", "modules/haybale.js", "modules/firewood.js", "modules/cone.js", "modules/toolbox.js", "modules/roofrack.js", "modules/netting.js", "modules/index.js", "recipe.js", "assemble.js", "export.js", "viewer-shim.js", "drawing.js"];
const accSource = ver => ACC_FILES.map(f => { let t = R("accessory/" + f);
  if (f === "kernel.js") t = t.replace(`const APP_NAME = "HamSammy's Accessory Generator";`, `const APP_NAME = "${APP_NAME_PAGE}";`).replace(`const APP_VERSION = '0.7.0';`, `const APP_VERSION = '${ver}';`);
  return t; }).join("\n");
/* v0.8.0 (Body_Mount_Spec.md §8): the Body mount tab. Its pure core (src/bodymount/bodymount-core.js, self.__BM) loads with the shared
   CSG kernel; its UI is BodyMountApp (prefix bm-). It never changes the set tag (its own tag, M + 6 hex, leads its file names). */
const BODYMOUNT_EXPORTS = `{
  core: BMC, boot, getState, designState, applyState, looksLikeBodyMount, files, bomLines, exportFile, focusControl, setMode, reset: doReset,
  setInZipBox: v => { $("inZip").checked = !!v; },
  shown: () => { fitSoon = true; drawScene(); drawPlan(); },
  busy: () => !!timer, supports: () => CUR ? CUR.checks.filter(c => c.sup).map(c => c.sup) : [], // v0.36.0
  current: () => CUR, mtag: () => CUR && CUR.mtag, ui: () => Object.assign({}, ui)
}`;
/* v0.19.0 (Body_Mount_Rail_Saddle_Foldin_Spec.md): the Body mounts tab's Rail saddle and Tie-brace panes. railsaddle-core.js is the
   Body Mount Generator v0.5.0's core (its bodymount-core.js), verbatim; railsaddle-ui.js is its UI with the fold-in edits marked
   "v0.19.0", on the shell through src/shell/foldkit.js. RailSaddleApp (prefix rs-) is a folded-in tab with no tab button of its own:
   the Body mounts button and the Mount switch open it. Its own tag (M + 6 hex, as in the standalone) never changes the set tag. */
const RAILSADDLE_EXPORTS = `{
  boot, getState, designState, applyState: o => shellApply(o), looksLike, otherStyle, files, bomLines, exportFile,
  focusControl: id => K.focusControl(id), setMode: adv => setMode(!adv), setInZipBox: v => K.setInZipBox(v),
  shown, refresh: () => update(), busy, tag: () => K.tag(), K, kind: () => mountKind(), setKind, current: () => lastAsm,
  _test: { readCfg, readP, numSet, appStem, stlBytes, railBom, PRESETS, freshConfig, buildFromConfig, mountTagOf, fileStem, buildSTLBuffer }
}`;
/* v0.9.0: the Battery tray tab. battery-core.js is the standalone RC Battery Tray generator's geometry, verbatim; battery-ui.js
   is its UI on the shell. BatteryTrayApp (prefix bt-) never changes the set tag (its own tag, T + 6 hex, leads its file names). */
const BATTERY_EXPORTS = `{
  core: { DEFAULTS, buildTrayMesh, footprint, BATTERY_PRESETS, QUICK_BUILDS, meshVolume }, boot, getState, designState, applyState, looksLikeBatteryTray, files, bomLines, exportFile, focusControl, setMode, reset: doReset,
  setInZipBox: v => { $("inZip").checked = !!v; },
  shown: () => { fitSoon = true; drawScene(); drawPlan(); },
  busy: () => !!timer,
  current: () => CUR, ttag: () => CUR && CUR.ttag, ui: () => Object.assign({}, ui)
}`;
/* v0.10.0: the Standoff, Links and Plate tabs (v0.11.0: and the Gear tab, the Gear Designer: GearApp, prefix gr-, tag G). Each is its standalone's geometry (…-core.js, verbatim) and UI (…-ui.js, verbatim
   but for the fold-in edits marked "v0.10.0"), on the shell through src/shell/foldkit.js. Each has its own tag (O / L / P + 6 hex)
   and never changes the set tag. v0.16.0: and the Link geometry tab (GeometryApp, prefix ge-, tag K): the 4-link geometry page's
   pure core and its app layer; it prints nothing (a build sheet and a drawing). v0.66.0: and the two calculator tabs, Gearing
   (GearingApp, gx-, tag R) and Weight & tip (WeightApp, wt-, tag W), on src/shell/calckit.js; they print nothing (a text sheet). */
/* v0.70.0: the body kit tab (src/bodykit, BodyKitApp, bk-, tag I): a top clip and a lower bumper mount that resize, and the ready-made
   vents and rear mount. BODYKIT_LABEL is its name on screen, in the Guide and in the BOM: change it here and nowhere else. */
const BODYKIT_LABEL = "IR60";
const FOLD_EXPORTS = `{
  boot, getState, designState, applyState, looksLike, files, bomLines, exportFile,
  focusControl: id => K.focusControl(id), setMode: adv => setMode(!adv), setInZipBox: v => K.setInZipBox(v),
  shown: () => { K.refit(); update(); }, refresh: () => update(), busy: () => false, tag: () => K.tag(), K, // v0.12.0: refresh = rebuild without refitting the view (the Plate tab, when its fonts arrive)
  _test: { readP, build: testBuild }
}`;
/* the Plate tab's lettering fonts (the standalone's own list) */
const PLATE_FONTS = "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&family=IBM+Plex+Mono:wght@400;500;600&family=Anton&family=Archivo+Black&family=Bebas+Neue&family=Black+Ops+One&family=Monoton&family=Oswald:wght@500;700&family=Passion+One:wght@700;900&family=Racing+Sans+One&family=Rajdhani:wght@600;700&family=Saira+Condensed:wght@700;800&family=Special+Elite&family=Stardos+Stencil:wght@400;700&family=Teko:wght@600;700&display=swap";
const ACCESSORY_EXPORTS = `{
  boot, getState, applyRecipe, decodeLegacy, looksLikeRecipe, standardRecipe, files, bomLines, exportFile, atag, name,
  setInZipBox: v => { $("inZip").checked = !!v; },
  shown: () => { fitSoon = true; if (state.view === "drawing") renderDrawing(); else drawScene(); },
  busy: () => !!state.timer || state.queued, supports, // v0.36.0
  current: () => state.model,
  recipe: () => state.recipe
}`;
/* v0.6.0 (Rear_Bumper_Designer_Spec.md §6.1): the Rear bumper tab is a second copy of the same bumper sources in its own IIFE
   (RearBumperApp, prefix rb-). Each copy gets BP_END ("front" / "rear"), BP_PRE (its id prefix) and BP_TAB (its Shell key) first;
   bumper-rear.js (the rear-only features) loads in both and is inert on the front. The panel's ids are rewritten bp- → rb- here. */
const BUMPER_FILES = ["deps.js", "plate2d.js", "standoff.js", "bumper-core.js", "bumper-winch.js", "bumper-body.js", "bumper-rear.js", "bumper-angle.js", "bumper-styles.js"];
/* v0.12.0 (Release A): the bumper sources are in the page once, as a factory; BumperApp and RearBumperApp are two calls of it
   (BP_END, BP_PRE, BP_TAB are its parameters, so each copy still has its own closure, state and ids: the same as two IIFEs). */
const bumperFactory = () => `function makeBumperApp(BP_END, BP_PRE, BP_TAB) {\n"use strict";\nconst $ = id => document.getElementById(BP_PRE + "-" + id);\n` +
  BUMPER_FILES.map(f => f === "standoff.js" ? soScopeText(R("standoff/standoff-core.js")) : R("bumper/" + f)).join("\n") + `\n${R("bumper/bumper-ui.js")}\nreturn ${BUMPER_EXPORTS};\n}\n` +
  `const BumperApp = makeBumperApp("front", "bp", "bumper");\nconst RearBumperApp = makeBumperApp("rear", "rb", "rearBumper");`;
/* v0.12.0: the Rear bumper tab's panel, dock and HUD are the front's markup with bp- → rb-. Instead of a second copy in the page,
   a one-line script right after the front's markup copies it (the same text replace build.js used to do). */
/* v0.18.0 (Flatbed_Foldin_Spec.md §4): the Flatbed tab. src/flatbed/ is the RC Crawler Flatbed Generator v0.6.9's src/, file for
   file (ES modules); flatbed-ui.js is its app.js with the fold-in edits marked "v0.18.0". As the standalone's build.mjs does,
   each file is wrapped so it registers its exports in self.__FBM[path] (its own name space: its csg.js and shapes.js never meet
   the shared kernel's in self.__ACC). The core and the app layer go in the page as text and run when the tab first boots
   (flatbed-app.js); the core's text is also the Web Worker's source. Build-time only, as for the accessory kernel: the
   flatbed kernel's APP_NAME / APP_VERSION become this app's (STL headers, 3MF metadata, the BOM, drawings, the PDF). */
const FB_CORE = ["earcut.js", "csg.js", "weld.js", "seams.js", "cage.js", "kernel.js", "texture.js", "shapes.js", "modules/deck.js", "modules/clearance.js", "modules/shocks.js",
  "modules/skirt.js", "modules/service.js", "modules/mounts.js", "modules/headache.js", "modules/toolbox.js", "modules/stakes.js", "modules/stakebody.js", "modules/dump.js", "modules/camper.js",
  "modules/ladder.js", "modules/cage.js", "modules/rear.js", "assemble.js", "export.js"];
const FB_WORKER = ["worker.js"];
const FB_UI = ["viewer.js", "drawing.js", "report.js", "pdf.js", "flatbed-ui.js"];
const fbText = (file, ver) => { let t = R("flatbed/" + file);
  if (file === "kernel.js") t = t.replace(`export const APP_NAME = "HamSammy's Flatbed Generator";`, `export const APP_NAME = "${APP_NAME_PAGE}";`).replace(`export const APP_VERSION = '0.6.9';`, `export const APP_VERSION = '${ver}';`);
  return t; };
function fbWrap(file, code) { // the standalone build.mjs's wrap(), the same rules
  const dir = path.posix.dirname(file), res = spec => path.posix.normalize(path.posix.join(dir, spec));
  code = code.replace(/^import\s+(\w+)\s+from\s+'(\.[^']+)';?\s*$/gm, (m, name, spec) => `const ${name} = self.__FBM['${res(spec)}'].default;`);
  code = code.replace(/^import\s*\{([^}]+)\}\s*from\s*'(\.[^']+)';?\s*$/gm, (m, names, spec) => `const {${names.replace(/\s+as\s+/g, ": ")}} = self.__FBM['${res(spec)}'];`);
  if (/^import\s/m.test(code)) throw new Error(`flatbed/${file}: unsupported import form`);
  const names = []; let def = null;
  code = code.replace(/^export\s+default\s+function\s+(\w+)/gm, (m, n) => { def = n; return `function ${n}`; });
  code = code.replace(/^export\s+(async\s+)?function\s+(\w+)/gm, (m, a, n) => { names.push(n); return `${a || ""}function ${n}`; });
  code = code.replace(/^export\s+(const|let|class)\s+(\w+)/gm, (m, k, n) => { names.push(n); return `${k} ${n}`; });
  code = code.replace(/^export\s*\{([^}]+)\};?\s*$/gm, (m, list) => { for (const part of list.split(",")) { const [a, b] = part.trim().split(/\s+as\s+/); if (a) names.push(b ? `${b.trim()}: ${a.trim()}` : a.trim()); } return ""; });
  if (/^export\s/m.test(code)) throw new Error(`flatbed/${file}: unsupported export form`);
  const exp = names.join(", ") + (def ? `${names.length ? ", " : ""}default: ${def}` : "");
  return `// ---- ${file} ----\nself.__FBM['${file}'] = (function () {\n'use strict';\n${code}\nreturn { ${exp} };\n})();\n`;
}
const fbBundle = (files, ver) => { const t = "self.__FBM = self.__FBM || {};\n" + files.map(f => fbWrap(f, fbText(f, ver))).join("\n");
  if (/<\/script/i.test(t)) throw new Error("a flatbed file contains </script"); return t; };
const cloneRear = (fromId, toId) => `<script>document.getElementById("${toId}").innerHTML = document.getElementById("${fromId}").innerHTML.replace(/\\bbp-/g, "rb-");</script>`;
const wrap = (name, pre, core, ui, exp) =>
  `const ${name} = (() => {\n"use strict";\nconst $ = id => document.getElementById("${pre}-" + id);\n${core}\n${ui}\nreturn ${exp};\n})();`;

// the full page, comments and all: what the checks read. build() writes it without them
function fullPage() {
    // v0.12.0: the skid's styles once, for every tab that uses them (sk, bp, rb, ac, bm, bt, so, lk, pl, gr; v0.19.0: rs); each tab's own CSS after it, as before
  const css = [R("shell/shell.css"), "/* ---- the skid's styles (scoped once to every tab that uses them) ---- */", scopeCssMulti(R("skid/skid.css"), ["sk", "bp", "rb", "ac", "bm", "rs", "bt", "so", "lk", "pl", "gr", "ge", "gx", "wt", "bk"]),
    "/* ---- slider (scoped) ---- */", scopeCss(R("slider/slider.css"), "sl"),
    "/* ---- accessories (its own, scoped) ---- */", scopeCss(R("accessory/accessory.css"), "ac"),
    "/* ---- body mount (its own, scoped) ---- */", scopeCssMulti(R("bodymount/bodymount.css"), ["bm", "bk"]), // v0.70.0: and the body kit tab
    "/* ---- v0.19.0 rail saddle / tie-brace (its own, scoped) ---- */", scopeCss(R("railsaddle/railsaddle.css"), "rs"),
    "/* ---- battery tray (its own, scoped) ---- */", scopeCss(R("battery/battery.css"), "bt"),
    "/* ---- v0.10.0 standoff, links, plate, gear (their own, scoped) ---- */",
    ...[["so", "standoff"], ["lk", "links"], ["pl", "plate"], ["gr", "gear"]].map(([p, d]) => scopeCss(R(`${d}/${d}.css`), p)),
    "/* ---- v0.16.0 link geometry (its own, scoped; its colours per theme, not scoped) ---- */", scopeCss(R("geometry/geometry.css"), "ge"), R("geometry/geometry-theme.css"),
    "/* ---- v0.66.0 gearing, weight & tip (scoped to both) ---- */", scopeCssMulti(R("shell/calc.css"), ["gx", "wt"]),
    "/* ---- v0.18.0 flatbed (its own, scoped) ---- */", scopeCss(R("flatbed/flatbed.css"), "fb"),
    "/* ---- v0.7.0 shared UI layer ---- */", R("shell/ui.css"), R("shell/themes.css"), "/* ---- v0.14.0 look and words (last, so it wins) ---- */", R("shell/look.css"), "/* ---- v0.27.0 UI audit: one visual system (last of all) ---- */", R("shell/unify.css"), "/* ---- v0.55.0 find a setting ---- */", R("shell/search.css"), "/* ---- v0.63.0 style cards ---- */", R("shell/stylecards.css"), "/* ---- v0.32.0 printed-part photos ---- */", R("shell/photos.css")].join("\n");
  const cssT = themeCss(css);
  const ver = R("shell/version.js").match(/APP_VERSION = "([^"]+)"/)[1];
  // v0.7.0 (UI pass §7.2): the Guide must have this version's What's new
  const guide = R("shell/guide.html").replace(/%%BODYKIT%%/g, BODYKIT_LABEL);
  if (!guide.includes(`What's new in v${ver}`)) throw new Error(`src/shell/guide.html has no "What's new in v${ver}" heading: add this version's notes to the Guide.`);
  let html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${APP_NAME_PAGE}</title>
<meta name="description" content="Printable skids, sliders, bumpers, a flatbed and chassis parts for RC rock crawlers. Type your truck's measurements, get STL files, a parts list and a link that brings the design back.">
<meta property="og:title" content="${APP_NAME_PAGE}">
<meta property="og:description" content="Printable armor and chassis parts for RC rock crawlers, designed in one web page.">
<meta property="og:type" content="website">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%23232a31'/%3E%3Cpath d='M5 21h22l-3 5H8z' fill='%23e8a33d'/%3E%3Ccircle cx='10' cy='12' r='4' fill='none' stroke='%23e8e4da' stroke-width='2.4'/%3E%3Ccircle cx='22' cy='12' r='4' fill='none' stroke='%23e8e4da' stroke-width='2.4'/%3E%3C/svg%3E">
<style>
${fontCss()}
${cssT}
</style>
<script>
${THEME_SRC}
</script>
</head>
<body>
<div id="appRoot">
<!-- v0.27.0 (UI audit D1): the header spans the window: the title and the tools on one row, every tab on one strip under it -->
<header id="shellHead">
    <div id="shellTop"><h1 title="Version ${ver}"><img id="appIcon" src="data:image/png;base64,${ICON_B64}" width="56" height="28" alt="">${APP_NAME_PAGE}</h1><div id="shellTools"></div></div>
    <div id="tabBar" role="tablist" aria-label="Part">
      <div class="tabGrp" role="presentation"><span class="tabGrpName">Armor</span><div class="tabGrpBtns"><button type="button" role="tab" data-tab="skid">Skid</button><button type="button" role="tab" data-tab="slider">Sliders</button><button type="button" role="tab" data-tab="bumper">Front bumper</button><button type="button" role="tab" data-tab="rearBumper">Rear bumper</button></div></div>
      <div class="tabGrp" role="presentation"><span class="tabGrpName">Body</span><div class="tabGrpBtns"><button type="button" role="tab" data-tab="flatbed">Flatbed</button><button type="button" role="tab" data-tab="bodyKit">${BODYKIT_LABEL}</button></div></div>
      <div class="tabGrp" role="presentation"><span class="tabGrpName">Chassis parts</span><div class="tabGrpBtns"><button type="button" role="tab" data-tab="bodyMount">Body mounts</button><button type="button" role="tab" data-tab="batteryTray">Battery tray</button><button type="button" role="tab" data-tab="standoff">Standoffs</button><button type="button" role="tab" data-tab="links">Suspension links</button><button type="button" role="tab" data-tab="geometry">Link geometry</button><button type="button" role="tab" data-tab="weight">Weight &amp; tip</button><button type="button" role="tab" data-tab="gear">Gears</button><button type="button" role="tab" data-tab="gearing">Gearing</button></div></div>
      <div class="tabGrp" role="presentation"><span class="tabGrpName">Scale details</span><div class="tabGrpBtns"><button type="button" role="tab" data-tab="accessories">Accessories</button><button type="button" role="tab" data-tab="plate">License plate</button></div></div>
      <div class="tabGrp tabGrpSet" role="presentation"><span class="tabGrpName">The set</span><div class="tabGrpBtns"><button type="button" role="tab" data-tab="assembly">Assembly</button></div></div>
    </div>
</header>
<aside id="shellPanel">
  <div id="tabPurpose" aria-live="polite"></div>
  <div class="sk-scope appPane" id="sk-app">
${R("skid/skid-panel.html")}
  </div>
  <div class="sl-scope appPane" id="sl-app" hidden>
${R("slider/slider-panel.html")}
  </div>
  <div class="bp-scope appPane" id="bp-app" hidden>
${R("bumper/bumper-panel.html")}
  </div>
  <div class="rb-scope appPane" id="rb-app" hidden></div>
${cloneRear("bp-app", "rb-app")}
  <div class="fb-scope appPane" id="fb-app" hidden>
${R("flatbed/flatbed-panel.html")}
  </div>
  <div class="ac-scope appPane" id="ac-app" hidden>
${R("accessory/accessory-panel.html")}
  </div>
  <div class="bm-scope appPane" id="bm-app" hidden>
${R("bodymount/bodymount-panel.html")}
  </div>
  <div class="rs-scope appPane" id="rs-app" hidden>
${R("railsaddle/railsaddle-panel.html")}
  </div>
  <div class="bt-scope appPane" id="bt-app" hidden>
${R("battery/battery-panel.html")}
  </div>
  <div class="so-scope appPane" id="so-app" hidden>
${R("standoff/standoff-panel.html")}
  </div>
  <div class="lk-scope appPane" id="lk-app" hidden>
${R("links/links-panel.html")}
  </div>
  <div class="ge-scope appPane" id="ge-app" hidden>
${R("geometry/geometry-panel.html")}
  </div>
  <div class="pl-scope appPane" id="pl-app" hidden>
${R("plate/plate-panel.html")}
  </div>
  <div class="gr-scope appPane" id="gr-app" hidden>
${R("gear/gear-panel.html")}
  </div>
  <div class="gx-scope appPane" id="gx-app" hidden>
${R("gearing/gearing-panel.html")}
  </div>
  <div class="wt-scope appPane" id="wt-app" hidden>
${R("weight/weight-panel.html")}
  </div>
  <div class="bk-scope appPane" id="bk-app" hidden>
${R("bodykit/bodykit-panel.html").replace(/%%BODYKIT%%/g, BODYKIT_LABEL)}
  </div>
  <div class="as-scope appPane" id="as-app" hidden>
${R("shell/assembly-panel.html").replace(/%%BODYKIT%%/g, BODYKIT_LABEL)}
  </div>
</aside>
<main id="shellStage">
  <div id="view">
    <div class="sk-scope">${R("skid/skid-hud.html").trim()}</div>
    <div class="sl-scope">${R("slider/slider-hud.html").trim().replace('class="hud"', 'class="hud" hidden')}</div>
    <div class="bp-scope">${R("bumper/bumper-hud.html").trim()}</div>
    <div class="rb-scope">${R("bumper/bumper-hud.html").trim().replace(/\bbp-/g, "rb-")}</div>
    <div class="fb-scope">${R("flatbed/flatbed-hud.html").trim()}</div>
    <div class="ac-scope">${R("accessory/accessory-hud.html").trim()}</div>
    <div class="bm-scope">${R("bodymount/bodymount-hud.html").trim()}</div>
    <div class="rs-scope">${R("railsaddle/railsaddle-hud.html").trim()}</div>
    <div class="bt-scope">${R("battery/battery-hud.html").trim()}</div>
    <div class="so-scope">${R("standoff/standoff-hud.html").trim()}</div>
    <div class="lk-scope">${R("links/links-hud.html").trim()}</div>
    <div class="ge-scope">${R("geometry/geometry-hud.html").trim()}</div>
    <div class="pl-scope">${R("plate/plate-hud.html").trim()}</div>
    <div class="gr-scope">${R("gear/gear-hud.html").trim()}</div>
    <div class="gx-scope">${R("gearing/gearing-hud.html").trim()}</div>
    <div class="wt-scope">${R("weight/weight-hud.html").trim()}</div>
    <div class="bk-scope">${R("bodykit/bodykit-hud.html").trim()}</div>
    <div class="as-scope"><div id="as-hud" class="hud" hidden>Drag to orbit · Shift-drag to pan · scroll to zoom · each part in its own colour</div></div>
    <div id="glFail">3D preview unavailable (WebGL or Three.js failed to load).<br>The 2-D views, readouts and STL export still work.</div>
  </div>
  <div class="sk-scope dockPane" id="sk-dockwrap">
${R("skid/skid-dock.html")}
  </div>
  <div class="sl-scope dockPane" id="sl-dockwrap" hidden>
${R("slider/slider-dock.html")}
  </div>
  <div class="bp-scope dockPane" id="bp-dockwrap" hidden>
${R("bumper/bumper-dock.html")}
  </div>
  <div class="rb-scope dockPane" id="rb-dockwrap" hidden></div>
${cloneRear("bp-dockwrap", "rb-dockwrap")}
  <div class="fb-scope dockPane" id="fb-dockwrap" hidden>
${R("flatbed/flatbed-dock.html")}
  </div>
  <div class="ac-scope dockPane" id="ac-dockwrap" hidden>
${R("accessory/accessory-dock.html")}
  </div>
  <div class="bm-scope dockPane" id="bm-dockwrap" hidden>
${R("bodymount/bodymount-dock.html")}
  </div>
  <div class="rs-scope dockPane" id="rs-dockwrap" hidden>
${R("railsaddle/railsaddle-dock.html")}
  </div>
  <div class="bt-scope dockPane" id="bt-dockwrap" hidden>
${R("battery/battery-dock.html")}
  </div>
  <div class="so-scope dockPane" id="so-dockwrap" hidden>
${R("standoff/standoff-dock.html")}
  </div>
  <div class="lk-scope dockPane" id="lk-dockwrap" hidden>
${R("links/links-dock.html")}
  </div>
  <div class="ge-scope dockPane" id="ge-dockwrap" hidden>
${R("geometry/geometry-dock.html")}
  </div>
  <div class="pl-scope dockPane" id="pl-dockwrap" hidden>
${R("plate/plate-dock.html")}
  </div>
  <div class="gr-scope dockPane" id="gr-dockwrap" hidden>
${R("gear/gear-dock.html")}
  </div>
  <div class="gx-scope dockPane" id="gx-dockwrap" hidden>
${R("gearing/gearing-dock.html")}
  </div>
  <div class="wt-scope dockPane" id="wt-dockwrap" hidden>
${R("weight/weight-dock.html")}
  </div>
  <div class="bk-scope dockPane" id="bk-dockwrap" hidden>
${R("bodykit/bodykit-dock.html")}
  </div>
  <div class="as-scope dockPane" id="as-dockwrap" hidden>
${R("shell/assembly-dock.html")}
  </div>
</main>
</div>
<div class="sk-scope">
${R("skid/skid-extra.html")}
</div>
<div class="sl-scope">
${R("slider/slider-extra.html")}
</div>
<div id="as-qtipPop" role="tooltip"></div>
<div id="guideWrap" class="gModalWrap" hidden><div class="gModal" role="dialog" aria-modal="true" aria-labelledby="g-top"><button type="button" id="guideClose" class="gClose" aria-label="Close the guide">×</button><div id="guideBody">
${guide}
</div></div></div>
${PHOTO_SLOT}
<script>
${R("vendor/three.r128.min.js")}
</script>
<script>
${R("shell/version.js")}
const BODYKIT_LABEL = ${JSON.stringify(BODYKIT_LABEL)};
const PLATE_FONTS = "${PLATE_FONTS}"; // v0.12.0: the Plate tab's lettering fonts, loaded when that tab first opens (src/shell/main.js)
${R("shell/names.js")}
${R("shell/stylecards.js")}
${R("shell/zip.js")}
${R("skid/adaptor-plate.js")}
${R("shell/viewport.js")}
${R("shell/history.js")}
${R("shell/main.js")}
${R("shell/foldkit.js")}
${R("shell/calckit.js")}
${R("shell/tips.js")}
${R("shell/ui.js")}
${R("shell/supports.js")}
${R("shell/tabkit.js")}
${R("shell/look.js")}
${R("shell/unify.js")}
${R("shell/search.js")}
${R("shell/dims.js")}
${R("shell/handles.js")}
${R("shell/guide.js")}
${R("shell/photos.js")}
</script>
<script>
${wrap("SkidApp", "sk", R("skid/skid-core.js") + "\n" + R("skid/skid-shell.js"), R("skid/skid-ui.js"), SKID_EXPORTS)}
</script>
<script>
${wrap("SliderApp", "sl", R("slider/slider-core.js"), R("slider/slider-ui.js"), SLIDER_EXPORTS)}
</script>
<script>
self.__ACC = self.__ACC || {}; // the shared CSG kernel (from the accessory generator): earcut, csg, shapes
${kernelText("earcut.js", R)}
${kernelText("csg.js", R)}
${R("kernel/shapes.js")}
${accSource(ver)}
${R("bodymount/bodymount-core.js")}
</script>
<script>
${bumperFactory()}
</script>
<script>
${wrap("AccessoryApp", "ac", "", R("accessory/accessory-ui.js"), ACCESSORY_EXPORTS)}
</script>
<script>
${wrap("BodyMountApp", "bm", "", R("bodymount/bodymount-ui.js"), BODYMOUNT_EXPORTS)}
</script>
<script>
${wrap("BatteryTrayApp", "bt", R("battery/battery-core.js"), R("battery/battery-ui.js"), BATTERY_EXPORTS)}
</script>
<script>
${wrap("StandoffApp", "so", R("standoff/standoff-core.js"), R("standoff/standoff-ui.js"), FOLD_EXPORTS.replace("_test: {", "onSide, _test: {"))}
</script>
<script>
${wrap("LinksApp", "lk", R("links/links-core.js"), R("links/links-ui.js"), FOLD_EXPORTS.replace("_test: {", "receive, _test: {"))}
</script>
<script>
${wrap("GeometryApp", "ge", R("geometry/geometry-core.js"), R("geometry/geometry-ui.js"), FOLD_EXPORTS)}
</script>
<script>
${wrap("PlateApp", "pl", R("plate/plate-core.js"), R("plate/plate-ui.js"), FOLD_EXPORTS)}
</script>
<script>
${wrap("GearApp", "gr", R("gear/gear-core.js"), R("gear/gear-ui.js"), FOLD_EXPORTS.replace("_test: {", "receive, _test: {"))}
</script>
<script>
${R("gearing/gearing-core.js")}
${R("weight/weight-core.js")}
${wrap("GearingApp", "gx", "", R("gearing/gearing-ui.js"), FOLD_EXPORTS)}
${wrap("WeightApp", "wt", "", R("weight/weight-ui.js"), FOLD_EXPORTS.replace("_test: {", "cg, _test: {"))}
</script>
<script>
${R("bodykit/bodykit-files.js")}
${R("bodykit/bodykit-core.js")}
${wrap("BodyKitApp", "bk", "", R("bodykit/bodykit-ui.js"), FOLD_EXPORTS.replace("_test: {", "supports, gate, dimKeys, showPart, _test: { shownPos: () => mesh(part).pos, "))}
</script>
<script>
${wrap("RailSaddleApp", "rs", R("railsaddle/railsaddle-core.js"), R("railsaddle/railsaddle-ui.js"), RAILSADDLE_EXPORTS)}
</script>
<script type="text/plain" id="fb-coreSrc">
${fbBundle(FB_CORE, ver)}
</script>
<script type="text/plain" id="fb-workerSrc">
${fbBundle(FB_WORKER, ver)}
</script>
<script type="text/plain" id="fb-uiSrc">
${fbBundle(FB_UI, ver)}
</script>
<script>
${R("flatbed/flatbed-app.js")}
</script>
<script>
${R("link/interface.js")}
${R("link/match-tab.js")}
${R("link/smooth-copy.js")}
${R("link/link.js")}
const Link = makeLink(SkidApp.core, SliderApp.core);
Shell.init();
</script>
</body>
</html>
`;
  // v0.15.0 (Release E): the publish check. Nothing that names a person, a brand or a reference file ships: the page and
  // every file under src/ are scanned (tools/publish-check.js), and the build stops before writing if anything is found
  { const pc = require("./tools/publish-check.js");
    const hits = pc.scanText(html).map(h => `the page, line ${h.line}: ${h.what} "${h.word}"`)
      .concat(pc.scanFiles(pc.publishFiles(__dirname).filter(f => /^src\//.test(f)), __dirname).map(h => `${h.file}:${h.line}: ${h.what} "${h.word}"`));
    const ph = photoBlock(); // v0.32.0: the photos' captions and alt text are checked as words; the images by tools/image-meta.js
    hits.push(...pc.scanText(ph.words).map(h => `media/photos/photos.json: ${h.what} "${h.word}"`));
    html = html.replace(PHOTO_SLOT, () => ph.html);
    if (hits.length) throw new Error(`publish check: ${hits.length} name(s) that must not ship (a person, a brand or a reference file):\n  ` + hits.slice(0, 20).join("\n  ") + "\nReword them (see tools/publish-check.js).");
  }
  return { full: html, ver };
}
function build() {
  const { full, ver } = fullPage(), html = slim(full);
  const out = path.join(__dirname, "dist", "rock_slider_skid_designer.html");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  // v0.17.0: the same page as dist/index.html, the web link's page (GitHub Pages publishes dist/, see .github/workflows/pages.yml)
  fs.writeFileSync(path.join(__dirname, "dist", "index.html"), html);
  // the file you open: a copy at the top level of the project (spec §9.3)
  fs.writeFileSync(path.join(__dirname, "rock_slider_skid_designer.html"), html);
  return { out, bytes: html.length, ver };
}
if (require.main === module) { const r = build(); console.log(`built ${path.relative(__dirname, r.out)} v${r.ver} (${(r.bytes / 1024).toFixed(0)} KB)`); }
module.exports = { build, fullPage, photoBlock, webpSize, scopeCss, fbWrap, fbText, FB_CORE, FB_WORKER, FB_UI };
