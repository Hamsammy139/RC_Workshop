/*
 * Shared browser helpers (Bumper_Foldin_and_Test_Speedup_Spec.md §2.3 T3/T4).
 *
 * launch(): one Chromium for the whole browser lane. tests/run-all.js starts a Playwright browser server and passes its
 *   endpoint in PW_WS; each script then connects to it (no browser start-up per script). Run alone, a script launches its own.
 * idle(page): waits on the app instead of the clock: Shell.whenIdle() resolves when nothing is queued (skid frame, slider
 *   timer, Assembly frame, any registered part) for two frames, and writes a pending link at once. Pages without the hook
 *   (the frozen backups and standalone apps) fall back to a plain wait.
 */
"use strict";
const ARGS = ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"];
async function launch(opts) {
  const { chromium } = require("playwright");
  opts = Object.assign({}, opts || {}); const local = opts.local; delete opts.local; // local: a script that reads download.path() needs its own browser
  if (process.env.PW_WS && !local) {
    return chromium.connect(process.env.PW_WS); // close() on a connected browser only disconnects; the shared one stays up
  }
  return chromium.launch(Object.assign({ args: ARGS }, opts));
}
async function idle(page, fallbackMs) {
  const ok = await page.evaluate(() => (typeof Shell !== "undefined" && Shell.whenIdle) ? Shell.whenIdle().then(() => true) : false).catch(() => false);
  if (!ok) await page.waitForTimeout(fallbackMs || 1200);
}
/* offline(ctx): the frozen standalone skid app loads Three.js r128 from a CDN; serve the vendored copy of the same file instead,
   and fail web-font requests at once, so no browser test needs the internet (test-speedup spec §2.2 item 3). */
async function offline(ctx, o) {
  const fs = require("fs"), path = require("path");
  const three = fs.readFileSync(path.join(__dirname, "..", "..", "src", "vendor", "three.r128.min.js"));
  await ctx.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/three\.js\/r128\/three\.min\.js/, r => r.fulfill({ status: 200, contentType: "application/javascript", body: three }));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  // v0.7.0: the older browser checks count pixels in the Classic colours, so they run in Classic; { theme: null } keeps the page's default
  const th = o && "theme" in o ? o.theme : "classic";
  // v0.27.0: Basic opens a tab with only its first section open (D3); the older checks reach into every section, so they keep
  // each tab's own opening layout ({ keepFolds: false } tests D3 itself)
  if (!(o && o.keepFolds === false)) await ctx.addInitScript(() => { window.__rssdKeepFolds = true; });
  // v0.31.1: the fresh Battery tray's rail spacing / hole inset went from 56 / 6 to 36 / 7; the older checks compare the fresh tray
  // with earlier pages, so they keep the older one ({ oldBatteryFresh: false } opens with the real defaults)
  if (!(o && o.oldBatteryFresh === false)) await ctx.addInitScript(() => { window.__rssdOldBatteryFresh = true; });
  // v0.33.0: the same for the skid's pockets (7.4 → 7.8) and counterbore boxes, and the slider's M3 holes ({ oldM3Fresh: false })
  if (!(o && o.oldM3Fresh === false)) await ctx.addInitScript(() => { window.__rssdOldM3Fresh = true; });
  // v0.34.0: the fresh Front bumper / Link geometry wheelbase went from 322 / 318 to 313; the older checks keep the old ones
  // ({ oldWbFresh: false } opens with the real defaults)
  if (!(o && o.oldWbFresh === false)) await ctx.addInitScript(() => { window.__rssdOldWbFresh = true; });
  // v0.56.0: the fresh flatbed went from rail saddles to between-rail tabs; { oldMount: true } opens on the saddles
  if (o && o.oldMount) await ctx.addInitScript(() => { window.__rssdOldMountFresh = true; });
  // v0.38.0: the fresh slider went from 12 deep, level at the outboard edge, to 14 deep with an 8 degree edge slope and a 1.5
  // edge chamfer; the older checks keep the earlier one ({ oldUnderside: false } opens with the real defaults)
  if (!(o && o.oldUnderside === false)) await ctx.addInitScript(() => { window.__rssdOldUnderside = true; });
  // v0.41.0: a fresh page places the bumpers from the standard rails; the older checks keep the earlier placement
  // ({ oldRailsFresh: false } opens with the real defaults)
  if (!(o && o.oldRailsFresh === false)) await ctx.addInitScript(() => { window.__rssdOldRailsFresh = true; });
  // v0.43.0: the example truck's links and shocks on the Link geometry tab; the older checks keep the earlier ones
  // ({ oldLinksFresh: false } opens with the real defaults)
  if (!(o && o.oldLinksFresh === false)) await ctx.addInitScript(() => { window.__rssdOldLinksFresh = true; });
  if (th) await ctx.addInitScript(t => { try { if (!localStorage.getItem("rssd.theme")) localStorage.setItem("rssd.theme", t); } catch (_) {} }, th);
  // v0.17.0: slider files now lie in their print pose; the older suites compare bytes with earlier pages, so they keep the
  // earlier pose ("truck"). { pose: null } leaves the page's default (tests/browser/print-check.js checks the new pose).
  const pose = o && "pose" in o ? o.pose : "truck";
  if (pose) await ctx.addInitScript(p => { try { if (!localStorage.getItem("rssd.sliderPose")) localStorage.setItem("rssd.sliderPose", p); } catch (_) {} }, pose);
  return ctx;
}
/* dlBytes(download): a download's bytes, from a local or a shared (connected) browser (path() only works locally; saveAs() works both ways) */
async function dlBytes(d) {
  const fs = require("fs"), os = require("os"), path = require("path"), p = path.join(os.tmpdir(), `pw-dl-${process.pid}-${Date.now()}-${d.suggestedFilename()}`);
  await d.saveAs(p); const b = fs.readFileSync(p); try { fs.unlinkSync(p); } catch (_) {} return b;
}
/* v0.7.0 (UI pass D2): new file names carry no material; noMat(list) drops it from older names (PETG, PA6CF, …: capitals and
   digits only, just before .stl or _xN.stl) so a list from an older page compares with today's */
const noMat = l => (l || []).map(n => String(n).replace(/_[A-Z][A-Z0-9]+(?=(_x\d+)?\.stl$)/, ""));
/* v0.13.0 (TabKit): the dock's extra exports and its link / design-file buttons live in the Export ▾ and File ▾ menus. tap(page, sel)
   opens the menu that holds sel (if it is closed) and then clicks sel like a person would; outside a menu it is page.click. */
async function tap(page, sel) {
  await page.evaluate(sel => {
    const el = document.querySelector(sel); if (!el) return;
    const box = el.closest(".dlMenu"); if (!box || !box.hidden) return;
    const wrap = box.closest(".dlMenuWrap"), btn = wrap && wrap.querySelector(":scope > button");
    if (btn) btn.click();
  }, sel);
  return page.click(sel);
}
module.exports = { launch, idle, offline, dlBytes, noMat, tap, ARGS };
