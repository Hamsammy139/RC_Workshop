#!/usr/bin/env node
/*
 * One test runner for the whole app (Bumper_Foldin_and_Test_Speedup_Spec.md §2.3, T6/T8/T9 and the tiers).
 *
 *   node tests/run-all.js                 standard tier: every headless suite at full size + the browser suites
 *   node tests/run-all.js --tier=quick    while editing: quick sizes, headless only, unchanged suites skipped
 *   node tests/run-all.js --tier=release  standard + oracles rebuilt on both sides + the skid suite on the built page
 *   node tests/run-all.js --tier=changed  v0.28.0 (D19): the standard suites, but only those whose inputs changed since their
 *                                         last green run, and a browser suite with tabs: […] counts only its tabs' src folders
 *                                         plus the shared code (shell, kernel, vendor, build.js), not every tab's
 *   options: --changed (skip suites whose inputs match the last green run) · --jobs=N · --only=id,id · --list
 *            --no-build · --allow-fewer (accept a lower check count than the last green run) · --no-browser
 *            --regen-golden (v0.28.0: the browser suites store their old-page results; written only when a suite passes)
 *
 * Suites run as separate Node processes, up to --jobs at a time (default: cores − 1); the link suite is split into
 * section shards (run-link-tests.js --sections=…). Browser suites share one lane so their timing isn't starved.
 * A suite passes when it exits 0. Its check count (when it prints one) must not drop below the last green run's.
 * Green results are recorded in tests/.last-green.json (input hash, count, date); logs go to tests/.logs/.
 */
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto"), { spawn, execFileSync } = require("child_process");
const ROOT = path.join(__dirname, "..");
const arg = (k, d) => { const a = process.argv.find(x => x.startsWith("--" + k + "=")); return a ? a.slice(k.length + 3) : d; };
const flag = k => process.argv.includes("--" + k);
const TIER = arg("tier", "standard");
if (!["quick", "standard", "release", "changed"].includes(TIER)) { console.error("unknown tier " + TIER); process.exit(2); }
const CHANGED = flag("changed") || TIER === "quick" || TIER === "changed";
const JOBS = Math.max(1, +arg("jobs", Math.max(1, os.cpus().length - 1)));
const ONLY = arg("only", "") ? new Set(arg("only", "").split(",")) : null;
const Q = TIER === "quick" ? ["--quick"] : [], V = TIER === "release" ? ["--verify-oracles"] : [];

/* ---- inputs: a suite is re-run when any of these files changed ---- */
const SKID = ["src/skid/skid-core.js"], SLIDER = ["src/slider/slider-core.js"], LINKSRC = ["src/link", "src/shell/names.js", "src/shell/zip.js"];
const PAGE = ["src", "build.js", "tools/standoff-so.js", "tools/kernel-libs.js", "media/header-icon.png", "media/photos", "media/fonts", "tools/image-meta.js", "tools/page-slim.js", "tools/vendor"]; // everything that goes into the built page (v0.20.1: and the header icon)
const HL = ["tests/link/load.js", "tests/link/mesh-utils.js"];
const LINK_SHARDS = [["1-2"], ["3-11"], ["12"], ["13-16"], ["17"], ["18"], ["19"]];

/* ---- the suites (id, script + args, inputs, tiers, browser lane) ---- */
const SUITES = [
  { id: "build-integrity", run: ["tests/build-integrity.js"], inputs: [...PAGE, "tests/build-integrity.js"], tiers: "qsr", always: true },
  { id: "design-lint", run: ["tests/design-lint.js"], inputs: ["src", "tests/design-lint.js", "tests/design-lint-baseline.json", "tests/check.js"], tiers: "qsr" }, // v0.29.0 (D12)
  { id: "speed-same-answer", run: ["tests/speed-same-answer.js"], inputs: [...SLIDER, "src/bumper/bumper-rear.js", "src/shell/supports.js", "tests/speed-same-answer.js"], tiers: "qsr" }, // v0.62.0
  { id: "skid", run: ["tests/skid/run_tests.js", "src/skid/skid-core.js", ...Q, ...V], inputs: [...SKID, "tests/skid/run_tests.js", "tests/skid/golden", "tests/skid"], tiers: "qsr" },
  { id: "skid-html", run: ["tests/skid/run_tests.js", "dist/rock_slider_skid_designer.html", "--verify-oracles"], inputs: [...PAGE, "tests/skid"], tiers: "r" },
  { id: "adaptor", run: ["tests/skid/adaptor-tests.js", ...Q], inputs: [...SKID, "src/skid/adaptor-plate.js", "src/shell/names.js", "tests/skid/adaptor-tests.js", ...HL], tiers: "qsr" },
  { id: "slider", run: ["tests/slider/run-tests.js"], inputs: [...SLIDER, "tests/slider"], tiers: "qsr" },
  { id: "slider-underside", run: ["tests/slider/underside.js"], inputs: [...SLIDER, "tests/slider/underside.js", "tests/check.js"], tiers: "qsr" }, // v0.38.0
  { id: "slider-relief", run: ["tests/slider/relief.js"], inputs: [...SLIDER, "tests/slider/relief.js", "tests/check.js"], tiers: "qsr" }, // v0.40.0
  { id: "slider-lip-relief", run: ["tests/slider/lip-relief.js"], inputs: [...SLIDER, "tests/slider/lip-relief.js", "tests/check.js"], tiers: "qsr" }, // v0.46.0
  { id: "slider-two-angle", run: ["tests/slider/two-angle.js"], inputs: [...SLIDER, "tests/slider/two-angle.js", "tests/check.js"], tiers: "qsr" }, // v0.50.0
  ...LINK_SHARDS.map(([s]) => ({ id: "link§" + s, group: "link", run: ["tests/link/run-link-tests.js", "--sections=" + s, ...Q, ...V],
    inputs: [...SKID, ...SLIDER, ...LINKSRC, "tests/link", "tools/slider-core.pristine.js"], tiers: "qsr" })),
  { id: "bumper", run: ["tests/bumper/bumper-tests.js", ...Q, ...V], inputs: ["src/bumper", "src/standoff/standoff-core.js", "tools/standoff-so.js", ...SKID, "src/shell/names.js", "tests/bumper", "src/kernel", "src/flatbed/earcut.js", "src/flatbed/csg.js", "tools/kernel-libs.js", "tests/browser/fixtures/saved-bumper-2026-11-24.json", ...HL], tiers: "qsr", optional: true },
  { id: "rear-bumper", run: ["tests/bumper/rear-tests.js", ...Q], inputs: ["src/bumper", "src/standoff/standoff-core.js", "tools/standoff-so.js", ...SKID, "src/shell/names.js", "tests/bumper/rear-tests.js", "tests/bumper/load.js", "src/kernel", "src/flatbed/earcut.js", "src/flatbed/csg.js", "tools/kernel-libs.js"], tiers: "qsr", optional: true }, // v0.6.0
  { id: "bumper-angle", run: ["tests/bumper/angle-tests.js"], inputs: ["src/bumper", "src/standoff/standoff-core.js", "tools/standoff-so.js", ...SKID, "tests/bumper/angle-tests.js", "tests/bumper/load.js", "src/kernel", "src/flatbed/earcut.js", "src/flatbed/csg.js", "tools/kernel-libs.js"], tiers: "qsr" }, // v0.42.0
  { id: "accessory", run: ["tests/accessory/run-accessory-tests.js", ...Q], inputs: ["src/accessory", "src/kernel", "src/flatbed/earcut.js", "src/flatbed/csg.js", "tools/kernel-libs.js", "tests/accessory", "src/shell/names.js", "backups/rock_slider_skid_designer_v0.21.0_pre-bed-gear.html", "backups/rock_slider_skid_designer_v0.22.0_pre-cargo.html"], tiers: "qsr", optional: true },
  // browser suites (one lane; they need Playwright + Chromium)
  { id: "browser:photos", run: ["tests/browser/photos.js"], inputs: [...PAGE, "tests/browser/photos.js", "tests/browser/helpers.js"], tiers: "sr", browser: true }, // v0.32.0
  { id: "browser:combined", run: ["tests/browser/combined-smoke.js", ...(TIER === "release" ? [] : ["--quick"]), ...V], inputs: [...PAGE, "tests/browser/combined-smoke.js", "tests/browser/golden"], tiers: "sr", browser: true },
  { id: "browser:slider", run: ["tests/slider/browser-smoke-combined.js"], inputs: [...PAGE, "tests/slider/browser-smoke-combined.js"], tiers: "sr", browser: true },
  { id: "browser:slider-height-lip-json", run: ["tests/browser/slider-height-lip-json.js"], inputs: [...PAGE, "tests/browser/slider-height-lip-json.js", "tests/browser/fixtures"], tiers: "sr", browser: true },
  { id: "browser:slider-pitch", run: ["tests/browser/slider-pitch.js"], inputs: [...PAGE, "tests/browser/slider-pitch.js", "tests/browser/fixtures"], tiers: "sr", browser: true },
  { id: "browser:slider-underside", run: ["tests/browser/slider-underside.js"], inputs: [...PAGE, "tests/browser/slider-underside.js", "tests/browser/helpers.js", "tests/check.js", "tests/browser/fixtures/strap-side-2026-12-13.z.txt"], tiers: "sr", browser: true }, // v0.38.0
  { id: "browser:strap-side", run: ["tests/browser/strap-side.js"], inputs: [...PAGE, "tests/browser/strap-side.js", "tests/browser/fixtures/strap-side-2026-12-13.z.txt"], tiers: "sr", browser: true }, // v0.25.0
  { id: "browser:battery-wall-holes", run: ["tests/browser/battery-wall-holes.js"], inputs: [...PAGE, "tests/browser/battery-wall-holes.js", "backups/rock_slider_skid_designer_v0.25.1_pre-battery-wall-holes.html"], tiers: "sr", browser: true }, // v0.26.0
  { id: "browser:shock-cutout", run: ["tests/browser/shock-cutout.js"], inputs: [...PAGE, "tests/browser/shock-cutout.js", "tests/flatbed/fixtures/shock-cutout-313.recipe.json"], tiers: "sr", browser: true }, // v0.25.1
  { id: "browser:link-lengths", run: ["tests/browser/link-lengths.js"], inputs: [...PAGE, "tests/browser/link-lengths.js", "tests/browser/helpers.js"], tiers: "sr", browser: true }, // v0.43.0
  { id: "browser:wb-shock-presets", run: ["tests/browser/wb-shock-presets.js"], inputs: [...PAGE, "tests/browser/wb-shock-presets.js", "tests/browser/helpers.js"], tiers: "sr", browser: true }, // v0.34.0
  { id: "browser:bumper-winch", run: ["tests/browser/bumper-winch.js"], inputs: [...PAGE, "tests/browser/bumper-winch.js", "tests/browser/helpers.js"], tiers: "sr", browser: true }, // v0.67.0
  { id: "browser:bumper-angle", run: ["tests/browser/bumper-angle.js"], inputs: [...PAGE, "tests/browser/bumper-angle.js", "tests/browser/helpers.js"], tiers: "sr", browser: true }, // v0.42.0
  { id: "browser:rail-presets", run: ["tests/browser/rail-presets.js"], inputs: [...PAGE, "tests/browser/rail-presets.js", "tests/browser/helpers.js"], tiers: "sr", browser: true }, // v0.41.0
  { id: "browser:slider-smooth-copy", run: ["tests/browser/slider-smooth-copy.js"], inputs: [...PAGE, "tests/browser/slider-smooth-copy.js", "tests/browser/fixtures"], tiers: "sr", browser: true },
  { id: "browser:skid-lcg-pattern", run: ["tests/browser/skid-lcg-pattern.js"], inputs: [...PAGE, "tests/browser/skid-lcg-pattern.js", "tests/browser/helpers.js", "oracles/skid_plate_designer_v0.4.2_frozen-2026-10-04.html"], tiers: "sr", browser: true }, // v0.21.0
  { id: "browser:skid-inset-cbore", run: ["tests/browser/skid-inset-cbore.js"], inputs: [...PAGE, "tests/browser/skid-inset-cbore.js", "tests/browser/helpers.js", "tests/browser/fixtures/skid-std4-slots-Sedc79c.json", "backups/rock_slider_skid_designer_v0.29.0_pre-inset-cbore.html"], tiers: "sr", browser: true }, // v0.30.0
  { id: "browser:skid-pocket-screw", run: ["tests/browser/skid-pocket-screw.js"], inputs: [...PAGE, "tests/browser/skid-pocket-screw.js", "tests/browser/helpers.js", "backups/rock_slider_skid_designer_v0.32.0_pre-pocket-screw.html"], tiers: "sr", browser: true }, // v0.33.0
  { id: "browser:skid-shell", run: ["tests/browser/skid-shell.js"], inputs: [...PAGE, "tests/browser/skid-shell.js", "tests/browser/helpers.js", "tests/check.js"], tiers: "sr", browser: true }, // v0.68.0
  { id: "browser:skid-adaptor-plate", run: ["tests/browser/skid-adaptor-plate.js", ...V], inputs: [...PAGE, "tests/browser/skid-adaptor-plate.js", "tests/browser/fixtures", "tests/browser/golden"], tiers: "sr", browser: true },
  { id: "browser:bumper-tab", run: ["tests/browser/bumper-tab.js"], inputs: [...PAGE, "tests/browser/bumper-tab.js"], tiers: "sr", browser: true, optional: true },
  { id: "browser:accessories-tab", run: ["tests/browser/accessories-tab.js"], inputs: [...PAGE, "tests/browser/accessories-tab.js"], tiers: "sr", browser: true, optional: true },
  { id: "browser:bumper-body-styles", run: ["tests/browser/bumper-body-styles.js"], inputs: [...PAGE, "tests/browser/bumper-body-styles.js"], tiers: "sr", browser: true, optional: true },
  { id: "browser:tab-files-and-undo", run: ["tests/browser/tab-files-and-undo.js"], inputs: [...PAGE, "tests/browser/tab-files-and-undo.js"], tiers: "sr", browser: true, optional: true },
  { id: "browser:undo-history", run: ["tests/browser/undo-history.js"], inputs: [...PAGE, "tests/browser/undo-history.js", "tests/browser/helpers.js"], tiers: "sr", browser: true, optional: true }, // v0.39.0
  { id: "browser:slider-handles", run: ["tests/browser/slider-handles.js"], inputs: [...PAGE, "tests/browser/slider-handles.js", "tests/browser/helpers.js"], tiers: "sr", browser: true, optional: true }, // v0.39.0
  { id: "browser:speed-guard", run: ["tests/browser/speed-guard.js"], inputs: [...PAGE, "tests/browser/speed-guard.js", "tests/browser/helpers.js"], tiers: "sr", browser: true }, // v0.62.0
  { id: "browser:slider-nolip", run: ["tests/browser/slider-nolip.js"], inputs: [...PAGE, "tests/browser/slider-nolip.js", "tests/browser/helpers.js"], tiers: "sr", browser: true, optional: true }, // v0.59.0
  { id: "browser:slider-relief", run: ["tests/browser/slider-relief.js"], inputs: [...PAGE, "tests/browser/slider-relief.js", "tests/browser/helpers.js"], tiers: "sr", browser: true, optional: true }, // v0.40.0
  { id: "browser:slider-two-angle", run: ["tests/browser/slider-two-angle.js"], inputs: [...PAGE, "tests/browser/slider-two-angle.js", "tests/browser/helpers.js", "tests/check.js"], tiers: "sr", browser: true, optional: true }, // v0.50.0
  { id: "browser:slider-top-height", run: ["tests/browser/slider-top-height.js"], inputs: [...PAGE, "tests/browser/slider-top-height.js", "tests/browser/fixtures"], tiers: "sr", browser: true },
  { id: "browser:bumper-gap-hook-bores", run: ["tests/browser/bumper-gap-hook-bores.js", ...V], inputs: [...PAGE, "tests/golden", "tests/golden.js", "tests/browser/bumper-gap-hook-bores.js", "tests/browser/fixtures"], tiers: "sr", browser: true },
  { id: "browser:bumper-rail-wings-plate", run: ["tests/browser/bumper-rail-wings-plate.js", ...V], inputs: [...PAGE, "tests/golden", "tests/golden.js", "tests/browser/bumper-rail-wings-plate.js", "tests/browser/fixtures", "backups/rock_slider_skid_designer_v0.5.4_pre-rail-wings-plate.html"], tiers: "sr", browser: true },
  { id: "browser:rear-bumper-tab", run: ["tests/browser/rear-bumper-tab.js"], inputs: [...PAGE, "tests/browser/rear-bumper-tab.js", "tests/browser/fixtures", "backups/rock_slider_skid_designer_v0.5.5_pre-rear-bumper.html"], tiers: "sr", browser: true },
  { id: "browser:bumper-json-reload", run: ["tests/browser/bumper-json-reload.js"], inputs: [...PAGE, "tests/browser/bumper-json-reload.js", "tests/browser/fixtures", "backups/rock_slider_skid_designer_v0.6.0_pre-bumper-json-reload.html"], tiers: "sr", browser: true },
  { id: "skid-shell", run: ["tests/skid/shell-tests.js"], inputs: ["src/skid/skid-core.js", "src/skid/skid-shell.js", "src/kernel", "src/flatbed/earcut.js", "src/flatbed/csg.js", "tools/kernel-libs.js", "tests/skid"], tiers: "qsr" }, // v0.68.0
  { id: "bodymount", run: ["tests/bodymount/bodymount-tests.js"], inputs: ["src/kernel", "src/flatbed/earcut.js", "src/flatbed/csg.js", "tools/kernel-libs.js", "src/bodymount", "src/shell/names.js", "tests/bodymount"], tiers: "qsr" },
  { id: "browser:body-mount-tab", run: ["tests/browser/body-mount-tab.js", ...V], inputs: [...PAGE, "tests/golden", "tests/golden.js", "tests/browser/body-mount-tab.js", "backups/rock_slider_skid_designer_v0.7.0_pre-body-mount.html"], tiers: "sr", browser: true },
  { id: "battery", run: ["tests/battery/battery-tests.js"], inputs: ["src/battery", "oracles/battery_tray_designer_frozen-2026-11-29.html", "tests/battery"], tiers: "qsr" }, // v0.9.0
  { id: "foldin", run: ["tests/foldin/foldin-tests.js"], inputs: ["src/railsaddle", "oracles/body_mount_generator_v0.5.0_frozen-2026-12-04.html", "src/standoff", "src/links", "src/plate", "src/gear", "oracles/standoff_designer_frozen-2026-11-29.html", "oracles/link_designer_frozen-2026-11-29.html", "oracles/plate_designer_frozen-2026-11-29.html", "oracles/gear_designer_frozen-2026-11-29.html", "src/geometry", "oracles/link_geometry_frozen-2026-11-30.html", "src/flatbed", "tools/kernel-libs.js", "oracles/flatbed_generator_v0.6.9_frozen-2026-12-04.html", "tests/foldin"], tiers: "qsr" }, // v0.10.0 (v0.11.0: + Gear; v0.16.0: + Link geometry; v0.18.0: + Flatbed)
  { id: "standoff-side", run: ["tests/standoff/print-pose-tests.js"], inputs: ["src/standoff", "tests/standoff"], tiers: "qsr" }, // v0.36.0: long standoffs on their side
  { id: "geometry", run: ["tests/geometry/geometry-tests.js"], inputs: ["src/geometry", "oracles/link_geometry_pre-fix_frozen-2026-11-30.html", "tests/geometry"], tiers: "qsr" }, // v0.16.0: the Link geometry tab's math
  { id: "calc", run: ["tests/calc/calc-tests.js"], inputs: ["src/gearing", "src/weight", "tests/calc"], tiers: "qsr" }, // v0.66.0: the Gearing and Weight & tip tabs' math
  { id: "bodykit", run: ["tests/bodykit/bodykit-tests.js"], inputs: ["src/bodykit", "src/kernel", "src/flatbed/csg.js", "src/flatbed/earcut.js", "tools/kernel-libs.js", "tests/bodykit"], tiers: "qsr" }, // v0.70.0: the body kit tab's parts
  { id: "browser:body-kit", run: ["tests/browser/body-kit.js"], inputs: [...PAGE, "tests/browser/body-kit.js", "tests/browser/helpers.js"], tiers: "sr", browser: true },
  { id: "browser:calc-tabs", run: ["tests/browser/calc-tabs.js"], inputs: [...PAGE, "tests/browser/calc-tabs.js", "tests/browser/helpers.js"], tiers: "sr", browser: true }, // v0.66.0
  { id: "browser:gears-and-gate-dome", run: ["tests/browser/gears-and-gate-dome.js", ...V], inputs: [...PAGE, "tests/golden", "tests/golden.js", "tests/browser/gears-and-gate-dome.js", "oracles/gear_designer_frozen-2026-11-29.html", "backups/rock_slider_skid_designer_v0.10.0_pre-gear-gate.html"], tiers: "sr", browser: true }, // v0.11.0: Gear tab + gate dome
  { id: "browser:bed-gear-smoke", run: ["tests/browser/bed-gear-smoke.js", ...(TIER === "release" ? V : ["--quick"])], inputs: [...PAGE, "tests/golden", "tests/golden.js", "tests/browser/bed-gear-smoke.js", "tests/browser/helpers.js", "tests/browser/fixtures", "backups/rock_slider_skid_designer_v0.21.0_pre-bed-gear.html"], tiers: "sr", browser: true }, // v0.22.0: the bed-gear accessories
  { id: "browser:cargo-smoke", run: ["tests/browser/cargo-smoke.js", ...(TIER === "release" ? V : ["--quick"])], inputs: [...PAGE, "tests/golden", "tests/golden.js", "tests/browser/cargo-smoke.js", "tests/browser/helpers.js", "tests/browser/fixtures", "backups/rock_slider_skid_designer_v0.22.0_pre-cargo.html"], tiers: "sr", browser: true }, // v0.23.0: the cargo and course accessories
  { id: "browser:roof-rack", run: ["tests/browser/roof-rack.js"], inputs: [...PAGE, "tests/browser/roof-rack.js", "tests/browser/helpers.js"], tiers: "sr", browser: true }, // v0.65.0: the roof rack
  { id: "browser:window-netting", run: ["tests/browser/window-netting.js"], inputs: [...PAGE, "tests/browser/window-netting.js", "tests/browser/helpers.js"], tiers: "sr", browser: true }, // v0.72.0: window netting
  { id: "browser:design-text", run: ["tests/browser/design-text.js"], inputs: [...PAGE, "tests/browser/design-text.js", "tests/browser/helpers.js"], tiers: "sr", browser: true }, // v0.65.0: text in a shared design is never run; the plate's 3MF in the set's ZIP
  { id: "browser:accessory-printed-size", run: ["tests/browser/accessory-printed-size.js", ...V], inputs: [...PAGE, "tests/golden", "tests/golden.js", "tests/browser/accessory-printed-size.js", "backups/rock_slider_skid_designer_v0.11.0_pre-accessory-printsize.html"], tiers: "sr", browser: true }, // v0.11.1: accessory sizes in printed mm
  { id: "browser:standoff-links-plate-tabs", run: ["tests/browser/standoff-links-plate-tabs.js", ...V], inputs: [...PAGE, "tests/golden", "tests/golden.js", "tests/browser/standoff-links-plate-tabs.js", "oracles/standoff_designer_frozen-2026-11-29.html", "oracles/link_designer_frozen-2026-11-29.html", "oracles/plate_designer_frozen-2026-11-29.html", "backups/rock_slider_skid_designer_v0.9.0_pre-standoff-links-plate.html"], tiers: "sr", browser: true },
  { id: "browser:battery-tray-tab", run: ["tests/browser/battery-tray-tab.js", ...V], inputs: [...PAGE, "tests/golden", "tests/golden.js", "tests/browser/battery-tray-tab.js", "backups/rock_slider_skid_designer_v0.8.2_pre-battery-tray.html"], tiers: "sr", browser: true },
  { id: "browser:speed-no-visible-change", run: ["tests/browser/speed-no-visible-change.js"], inputs: [...PAGE, "tests/browser/speed-no-visible-change.js", "tests/browser/fixtures", "backups/rock_slider_skid_designer_v0.11.1_pre-speed.html", "backups/rock_slider_skid_designer_v0.12.0_pre-tabkit.html"], tiers: "sr", browser: true }, // v0.12.0 Release A
  { id: "browser:tabkit-mode-dock", run: ["tests/browser/tabkit-mode-dock.js", ...V], inputs: [...PAGE, "tests/golden", "tests/golden.js", "tests/browser/tabkit-mode-dock.js", "tests/browser/helpers.js", "tests/browser/fixtures", "backups/rock_slider_skid_designer_v0.12.0_pre-tabkit.html"], tiers: "sr", browser: true }, // v0.13.0 Release B
  { id: "browser:ui-audit", run: ["tests/browser/ui-audit.js"], inputs: [...PAGE, "tests/browser/ui-audit.js", "tests/browser/helpers.js"], tiers: "sr", browser: true }, // v0.27.0
  { id: "browser:settings-search", run: ["tests/browser/settings-search.js"], inputs: [...PAGE, "tests/browser/settings-search.js", "tests/browser/helpers.js", "tests/check.js"], tiers: "sr", browser: true }, // v0.55.0
  { id: "browser:skip-rebuilds", run: ["tests/browser/skip-rebuilds.js"], inputs: [...PAGE, "tests/browser/skip-rebuilds.js", "tests/browser/helpers.js", "tests/check.js", "tests/browser/fixtures/strap-side-2026-12-13.z.txt"], tiers: "sr", browser: true }, // v0.28.0 (E1/D6)
  { id: "browser:no-colour-material", run: ["tests/browser/no-colour-material.js"], inputs: [...PAGE, "tests/browser/no-colour-material.js", "tests/browser/helpers.js", "tests/browser/fixtures", "tests/flatbed/fixtures", "backups/rock_slider_skid_designer_v0.23.0_pre-no-colour-material.html"], tiers: "sr", browser: true }, // v0.28.0 (D7/D16): the tag / ID net, registered at last
  { id: "browser:look-and-words", run: ["tests/browser/look-and-words.js", ...V], inputs: [...PAGE, "tests/golden", "tests/golden.js", "tests/browser/look-and-words.js", "tests/browser/helpers.js", "tests/browser/fixtures", "backups/rock_slider_skid_designer_v0.13.0_pre-look-words.html"], tiers: "sr", browser: true }, // v0.14.0 Release C
  { id: "browser:truck-defaults-and-publish", run: ["tests/browser/truck-defaults-and-publish.js", ...V], inputs: [...PAGE, "tests/golden", "tests/golden.js", "tests/browser/truck-defaults-and-publish.js", "tests/browser/helpers.js", "tests/browser/fixtures", "tools", "README.md", "LICENSE", "CHANGELOG.md", ".gitignore", "backups/rock_slider_skid_designer_v0.14.0_pre-truck-publish.html"], tiers: "sr", browser: true }, // v0.15.0 small Release D + Release E
  { id: "browser:link-geometry-tab", run: ["tests/browser/link-geometry-tab.js", ...V], inputs: [...PAGE, "tests/golden", "tests/golden.js", "tests/browser/link-geometry-tab.js", "tests/browser/helpers.js", "tests/browser/fixtures", "oracles/link_geometry_frozen-2026-11-30.html", "backups/rock_slider_skid_designer_v0.15.0_pre-link-geometry.html"], tiers: "sr", browser: true }, // v0.16.0: the Link geometry tab
  { id: "browser:controls-and-files", run: ["tests/browser/controls-and-files.js", ...(TIER === "release" ? [] : ["--quick"])], inputs: [...PAGE, "tests/browser/controls-and-files.js", "tests/browser/helpers.js"], tiers: "sr", browser: true }, // v0.17.0: every control, every save / load
  { id: "browser:print-check", run: ["tests/browser/print-check.js", ...(TIER === "release" ? [] : ["--quick"])], inputs: [...PAGE, "tests/browser/print-check.js", "tests/browser/helpers.js", "tests/browser/fixtures"], tiers: "sr", browser: true }, // v0.17.0: practice builds, checked as a slicer sees them
  // v0.18.0: the Flatbed tab. The standalone generator's own suites run unchanged on src/flatbed/ (tests/flatbed/*.mjs, Node 22+);
  // watertight is its fuzz (quick: 6 builds, standard: 25, release: the 480-build run in parallel)
  ...[["baseline"], ["golden"], ["roundtrip"], ["drawsvg"], ["report"], ["rackflat"], ["styledefaults"], ["railtabs"], ["stakeside"], ["dumpdoor"], ["camper"], ["doorscrews"], ["nosplit"], ["cache"], ["adjholes"], ["shocks"], ["frameclear"], ["skirtfit", "60", "4242"], ["skirtgaps", "40", "4242"], ["joints", ...(TIER === "quick" ? ["4"] : [])], ["snap"], ["feetmesh"], ["svcgate", ...(TIER === "quick" ? ["4"] : [])]] // v0.20.0: svcgate (the tailgate height, the ladder rack's rear crossbar)
    .map(([n, ...a]) => ({ id: "flatbed:" + n, run: ["tests/flatbed/" + n + ".mjs", ...a], inputs: ["src/flatbed", "tests/flatbed"], tiers: n === "joints" || n === "frameclear" || n === "feetmesh" || n === "snap" ? "sr" : "qsr" })),
  { id: "flatbed:watertight", run: TIER === "release" ? ["tests/flatbed/run-par.mjs", "watertight", "1", "12", "40"] : ["tests/flatbed/watertight.mjs", "1", TIER === "quick" ? "6" : "25"], inputs: ["src/flatbed", "tests/flatbed"], tiers: "qsr" },
  { id: "browser:flatbed-tab", run: ["tests/browser/flatbed-tab.js", ...V], inputs: [...PAGE, "tests/golden", "tests/golden.js", "tests/browser/flatbed-tab.js", "tests/browser/helpers.js", "tests/browser/fixtures", "tests/flatbed/fixtures", "oracles/flatbed_generator_v0.6.9_frozen-2026-12-04.html", "backups/rock_slider_skid_designer_v0.17.0_pre-flatbed.html"], tiers: "sr", browser: true },
  // v0.19.0: the Body mounts tab's Rail saddle / Tie-brace panes (the Body Mount Generator v0.5.0): its own Node suite, moved in, and the pages
  { id: "publish-check", run: ["tests/tools/publish-check-tests.js"], inputs: ["tools", "src", "README.md", "CHANGELOG.md", "DESIGN_SYSTEM.md", "tests/tools"], tiers: "qsr" }, // v0.36.0
  { id: "browser:style-cards", run: ["tests/browser/style-cards.js"], inputs: [...PAGE, "tests/browser/style-cards.js", "tests/browser/helpers.js"], tiers: "sr", browser: true }, // v0.63.0
  { id: "browser:prints-right", run: ["tests/browser/prints-right.js"], inputs: [...PAGE, "tests/browser/prints-right.js", "tests/browser/helpers.js"], tiers: "sr", browser: true }, // v0.36.0
  { id: "railsaddle", run: ["tests/railsaddle/core-tests.js"], inputs: ["src/railsaddle", "src/shell/names.js", "src/shell/zip.js", "tests/railsaddle", "tools/publish-check.js"], tiers: "qsr" },
  { id: "browser:body-mount-rail-saddle", run: ["tests/browser/body-mount-rail-saddle.js", ...V], inputs: [...PAGE, "tests/golden", "tests/golden.js", "tests/browser/body-mount-rail-saddle.js", "tests/browser/helpers.js", "tests/browser/fixtures", "tests/railsaddle", "oracles/body_mount_generator_v0.5.0_frozen-2026-12-04.html", "backups/rock_slider_skid_designer_v0.18.0_pre-rail-saddle.html"], tiers: "sr", browser: true },
  { id: "browser:header-icon", run: ["tests/browser/header-icon.js", ...V], inputs: [...PAGE, "tests/golden", "tests/golden.js", "tests/browser/header-icon.js", "tests/browser/helpers.js", "tests/browser/fixtures", "backups/rock_slider_skid_designer_v0.20.0_pre-header-icon.html"], tiers: "sr", browser: true }, // v0.20.1
  { id: "browser:ui-dimensions-themes", run: ["tests/browser/ui-dimensions-themes.js", ...V], inputs: [...PAGE, "tests/golden", "tests/golden.js", "tests/browser/ui-dimensions-themes.js", "tests/browser/fixtures", "backups/rock_slider_skid_designer_v0.6.1_pre-ui-pass.html"], tiers: "sr", browser: true },
];
const tierKey = { quick: "q", standard: "s", release: "r", changed: "s" }[TIER];
/* v0.28.0 (D19): which src/ folders each browser suite is about. In --tier=changed such a suite's inputs are those folders and
   the shared code instead of all of src/, so a one-tab release reruns that tab's suites (and the cross-tab ones, which list none). */
const SHARED_SRC = ["src/shell", "src/kernel", "src/vendor", "src/flatbed/earcut.js", "src/flatbed/csg.js", "src/standoff/standoff-core.js", "build.js", "tools/standoff-so.js", "tools/kernel-libs.js", "media/header-icon.png"];
const SET = ["skid", "slider", "link"], BUMP = ["bumper", "skid"];
const TABS_OF = {
  "browser:combined": SET.concat("bumper"), "browser:skip-rebuilds": SET.concat("bumper"), "browser:slider": SET, "browser:slider-height-lip-json": SET, "browser:slider-pitch": SET, "browser:slider-underside": SET, "browser:slider-handles": SET, "browser:slider-nolip": SET, "browser:slider-relief": SET, "browser:slider-two-angle": SET, "browser:strap-side": SET,
  "browser:slider-smooth-copy": SET, "browser:slider-top-height": SET, "browser:skid-lcg-pattern": SET, "browser:skid-inset-cbore": SET, "browser:skid-pocket-screw": SET, "browser:skid-adaptor-plate": SET, "browser:skid-shell": SET.concat("bumper", "flatbed", "standoff", "geometry", "links"),
  "browser:battery-wall-holes": ["battery"], "browser:battery-tray-tab": ["battery"], "browser:shock-cutout": ["flatbed"], "browser:link-lengths": ["geometry", "links", "skid"], "browser:wb-shock-presets": ["bumper", "geometry", "flatbed"], "browser:flatbed-tab": ["flatbed"], "browser:rail-presets": ["bumper", "skid", "flatbed"],
  "browser:bumper-tab": BUMP, "browser:bumper-angle": BUMP, "browser:bumper-winch": BUMP, "browser:bumper-body-styles": BUMP, "browser:bumper-gap-hook-bores": BUMP, "browser:bumper-rail-wings-plate": BUMP,
  "browser:rear-bumper-tab": BUMP, "browser:bumper-json-reload": BUMP, "browser:accessories-tab": ["accessory"], "browser:accessory-printed-size": ["accessory"],
  "browser:gears-and-gate-dome": ["gear", "accessory"], "browser:bed-gear-smoke": ["accessory"], "browser:body-mount-tab": ["bodymount"],
  "browser:body-mount-rail-saddle": ["railsaddle", "bodymount"], "browser:standoff-links-plate-tabs": ["standoff", "links", "plate"], "browser:link-geometry-tab": ["geometry"], "browser:body-kit": ["bodykit"], "browser:calc-tabs": ["gearing", "weight", "geometry", "gear"],
};
if (TIER === "changed") SUITES.forEach(s => { const t = TABS_OF[s.id]; if (!s.browser || !t) return;
  s.inputs = s.inputs.filter(i => i !== "src" && i !== "build.js").concat(SHARED_SRC, t.map(d => "src/" + d)); });

/* ---- input hashing ---- */
function files(rel) {
  const p = path.join(ROOT, rel); if (!fs.existsSync(p)) return [];
  if (fs.statSync(p).isFile()) return [rel];
  return fs.readdirSync(p).filter(n => !n.startsWith(".") && n !== "out").flatMap(n => files(path.join(rel, n)));
}
function inputHash(s) {
  const h = crypto.createHash("sha1"); h.update(s.run.join(" "));
  [...new Set(s.inputs.flatMap(files))].sort().forEach(f => { h.update(f); h.update(fs.readFileSync(path.join(ROOT, f))); });
  return h.digest("hex").slice(0, 16);
}
const GREEN = path.join(__dirname, ".last-green.json");
const green = fs.existsSync(GREEN) ? JSON.parse(fs.readFileSync(GREEN, "utf8")) : {};
const countOf = out => { // "N passed" (most suites) or "N / N" (older ones); null when a suite prints no count
  let m = out.match(/(\d+) passed, (\d+) failed/g); if (m) return m.map(x => +x.match(/\d+/)[0]).reduce((a, b) => a + b, 0);
  // v0.28.0 (T7 / D16): the Flatbed's own suites print one "ok …" / "FAIL …" line per check; count those, so a dropped check shows
  const lines = out.match(/^(ok|FAIL)\s/gm); if (lines) return lines.length;
  m = out.match(/(\d+) \/ (\d+)\s*$/m); return m ? +m[1] : null;
};

if (flag("list")) { SUITES.forEach(s => console.log(`${s.id.padEnd(18)} tiers ${s.tiers.padEnd(4)} ${s.run.join(" ")}`)); process.exit(0); }

/* ---- build once, then pick the suites ---- */
const t0 = Date.now();
if (!flag("no-build")) { try { console.log(execFileSync(process.execPath, [path.join(ROOT, "build.js")], { cwd: ROOT }).toString().trim()); } catch (e) { console.error("build failed\n" + e.stdout + e.stderr); process.exit(1); } }
let browserOk = !flag("no-browser");
if (browserOk) { try { require.resolve("playwright"); } catch (e) { browserOk = false; console.log("Playwright not found: browser suites skipped"); } }
const plan = SUITES.filter(s => s.tiers.includes(tierKey) && (!ONLY || ONLY.has(s.id) || (s.group && ONLY.has(s.group))) && (browserOk || !s.browser))
  .filter(s => !s.optional || fs.existsSync(path.join(ROOT, s.run[0])))
  .map(s => Object.assign(s, { hash: inputHash(s) }));
/* ---- v0.15.0 (Release E): private oracles ----
   The public repo leaves out the old pages (backups/) and the frozen standalone designers (oracles/, tests/skid/index_v*,
   tests/bumper/standoff-designer_ref.html, tools/slider-core.pristine.js): they carry names that must not be published.
   A suite that compares against one of them runs when it is here and is skipped, with the reason, when it isn't.
   An old page can also come from a git tag: backups/rock_slider_skid_designer_vX.Y.Z_*.html is filled from tag vX.Y.Z. */
const ORACLE_DIRS = [[/^rock_slider_skid_designer_v[\w.+-]+\.html$/, "backups"], [/_frozen[\w.+-]*\.html$/, "oracles"], [/^index_v[\d.]+\.html$/, "tests/skid"],
  [/^standoff-designer_ref\.html$/, "tests/bumper"], [/^slider-core\.pristine\.js$/, "tools"]];
function oracleNeeds(s) {
  const seen = new Set(), names = new Set();
  (function read(f, depth) {
    if (seen.has(f) || !fs.existsSync(f) || !/\.js$/.test(f)) return; seen.add(f);
    const t = fs.readFileSync(f, "utf8");
    (t.match(/(?:[\w.+-]+_frozen[\w.+-]*\.html|rock_slider_skid_designer_v[\w.+-]+\.html|index_v[\d.]+\.html|standoff-designer_ref\.html|slider-core\.pristine\.js)/g) || []).forEach(n => names.add(n));
    if (depth < 2) (t.match(/require\("(\.[^"]+)"\)/g) || []).forEach(r => read(path.resolve(path.dirname(f), r.slice(9, -2)), depth + 1));
  })(path.join(ROOT, s.run[0]), 0);
  return [...names].map(n => { const d = ORACLE_DIRS.find(([r]) => r.test(n)); return d ? path.join(d[1], n) : null; }).filter(Boolean);
}
function fromTag(rel) { // backups/rock_slider_skid_designer_v0.15.0_pre-x.html <- git tag v0.15.0
  const m = /^backups\/rock_slider_skid_designer_(v\d+\.\d+\.\d+)_/.exec(rel); if (!m) return false;
  try { const html = execFileSync("git", ["show", `${m[1]}:rock_slider_skid_designer.html`], { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 << 20 });
    fs.mkdirSync(path.join(ROOT, "backups"), { recursive: true }); fs.writeFileSync(path.join(ROOT, rel), html); return true; } catch (_) { return false; }
}
const noOracle = [];
for (const s of plan.slice()) {
  const missing = oracleNeeds(s).filter(rel => !fs.existsSync(path.join(ROOT, rel)) && !fromTag(rel));
  if (missing.length) { plan.splice(plan.indexOf(s), 1); noOracle.push([s, missing]); }
}

const todo = [], skipped = [];
plan.forEach(s => (CHANGED && !s.always && green[s.id] && green[s.id].hash === s.hash ? skipped : todo).push(s));
fs.mkdirSync(path.join(__dirname, ".logs"), { recursive: true });
console.log(`Tier ${TIER}: ${todo.length} to run, ${skipped.length} unchanged since their last green run · ${JOBS} parallel`);
skipped.forEach(s => console.log(`  skipped ${s.id} (inputs unchanged since ${green[s.id].date})`));
noOracle.forEach(([s, m]) => console.log(`  skipped ${s.id} (needs ${m.length === 1 ? m[0] : m.length + " private oracles, e.g. " + m[0]}, which isn't in this copy)`));

/* ---- run: headless suites in parallel, browser suites in one lane ---- */
const results = [];
function runOne(s) {
  return new Promise(res => {
    const t = Date.now(), log = path.join(__dirname, ".logs", s.id.replace(/[^\w.-]/g, "_") + ".log");
    // v0.28.0 (D15): --regen-golden is passed on to the browser suites, which then store their old-page results (tests/golden/old-*.json)
    const p = spawn(process.execPath, s.browser && flag("regen-golden") ? s.run.concat("--regen-golden") : s.run, { cwd: ROOT, env: Object.assign({ QUIET: "1" }, process.env, { RUN_ALL: "1" }) }); // v0.28.0 (D18): QUIET=1 unless set
    let out = ""; p.stdout.on("data", d => out += d); p.stderr.on("data", d => out += d);
    p.on("close", code => {
      fs.writeFileSync(log, out);
      const r = { s, code, out, count: countOf(out), secs: (Date.now() - t) / 1000, log };
      results.push(r); console.log(`  ${code === 0 ? "pass" : "FAIL"} ${s.id.padEnd(18)} ${r.secs.toFixed(1).padStart(6)} s${r.count != null ? "  " + r.count + " checks" : ""}`);
      res(r);
    });
  });
}
async function lane(queue) { while (queue.length) await runOne(queue.shift()); }
(async () => {
  const head = todo.filter(s => !s.browser).sort((a, b) => (green[b.id] ? green[b.id].secs : 999) - (green[a.id] ? green[a.id].secs : 999)); // longest first
  const brow = todo.filter(s => s.browser);
  // one shared Chromium for the browser lane (T4): scripts connect to it through PW_WS instead of starting their own
  let server = null;
  if (brow.length) { try { const { chromium } = require("playwright"); server = await chromium.launchServer({ args: require("./browser/helpers.js").ARGS }); process.env.PW_WS = server.wsEndpoint(); } catch (e) { console.log("  (shared browser not started: " + e.message.split("\n")[0] + "; each script launches its own)"); } }
  const lanes = []; const nHead = Math.max(1, JOBS - (brow.length ? 1 : 0));
  for (let k = 0; k < nHead; k++) lanes.push(lane(head));
  if (brow.length) lanes.push(lane(brow));
  await Promise.all(lanes);
  if (server) await server.close();

  /* ---- verdict + guardrails ---- */
  let bad = 0;
  const groups = {}; // a link shard is green only as part of its whole group; counts are summed per group
  for (const r of results) {
    if (r.code !== 0) { bad++; console.log(`\n--- ${r.s.id} failed (log: ${path.relative(ROOT, r.log)}) ---\n` + r.out.split("\n").filter(l => /FAIL|Error|error/.test(l)).slice(0, 15).join("\n")); continue; }
    const last = green[r.s.id];
    if (r.count != null && last && last.count != null && r.count < last.count && last.tier === TIER && !flag("allow-fewer")) {
      bad++; console.log(`\n--- ${r.s.id}: ${r.count} checks, fewer than the last green run's ${last.count} (pass --allow-fewer if that is intended) ---`); continue;
    }
    green[r.s.id] = { hash: r.s.hash, count: r.count, secs: r.secs, tier: TIER, date: new Date().toISOString().slice(0, 16).replace("T", " ") };
    if (r.s.group) { groups[r.s.group] = (groups[r.s.group] || 0) + (r.count || 0); }
  }
  fs.writeFileSync(GREEN, JSON.stringify(green, null, 1));
  Object.keys(groups).forEach(g => console.log(`  ${g}: ${groups[g]} checks across its shards`));
  console.log(`\n${bad ? "FAILED" : "ALL GREEN"} — ${results.length - bad} of ${results.length} suites passed, ${skipped.length} unchanged${noOracle.length ? `, ${noOracle.length} skipped (private oracles not here)` : ""} · ${((Date.now() - t0) / 1000).toFixed(0)} s wall`);
  process.exit(bad ? 1 : 0);
})();
