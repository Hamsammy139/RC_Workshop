#!/usr/bin/env node
/*
 * Browser checks for v0.15.0 (the small Release D and Release E). Oracle: the v0.14.0 page (backups/ or git tag v0.14.0).
 *  1. Set tags and set files as v0.14.0 (the fresh page and the fixtures): nothing in the set changed.
 *  2. New designs agree: a fresh Front bumper takes its width from the Skid tab's rails and follows them; Reset keeps
 *     that; the Rear bumper follows the front; a v0.14.0 link keeps its typed 75.
 *  3. The truck's scale: a fresh accessory and a fresh plate open at it (1/10), or at the Sliders tab's Vehicle scale when
 *     it was picked before they opened; the plate's Reset follows it; a v0.14.0 link keeps its 1/12.
 *  4. Publishing: the page and every file that goes in the repo pass the publish check; the check catches a name, a
 *     brand and a reference file; the private files stay out of the list; no hosted-preview leftovers.
 *  5. Screenshots for the README (media/), no page errors.
 * Needs Playwright + Chromium:  node tests/browser/truck-defaults-and-publish.js
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST_FILE = path.join(ROOT, "dist", "rock_slider_skid_designer.html"), OLD_FILE = path.join(ROOT, "backups", "rock_slider_skid_designer_v0.14.0_pre-truck-publish.html");
const DIST = "file://" + DIST_FILE, OLD = "file://" + OLD_FILE;
const GO = require("../golden.js").golden("old-truck-defaults-and-publish", { salt: [OLD.replace(/^file:\/\//, ""), __filename] }); // v0.28.0 (D15): old-page results, stored once (tests/golden.js); salted by the old page and this file
const FIX = path.join(__dirname, "fixtures"), OUT = path.join(__dirname, "out");
const PC = require("../../tools/publish-check.js");
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
const b64e = s => Buffer.from(s, "utf8").toString("base64");

(async () => {
  if (!fs.existsSync(OLD_FILE)) { console.log("missing oracle " + OLD_FILE); process.exit(1); }
  fs.mkdirSync(OUT, { recursive: true });
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } }); await offline(ctx, { theme: null });
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() !== "error") return; if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  page.on("dialog", d => d.dismiss().catch(() => {}));
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 1500); };
  const settle = () => idle(page, 900);
  const setTab = async t => { await page.evaluate(t => Shell._test.setTab(t), t); await settle(); };
  const ev = (f, a) => page.evaluate(f, a);

  console.log("1. Set tags and set files as v0.14.0");
  const fixtures = [["fresh page", ""]].concat(fs.readdirSync(FIX).filter(f => f.endsWith(".cfg")).map(f => [f, "#cfg=" + fs.readFileSync(path.join(FIX, f), "utf8").trim().replace(/^#?cfg=/, "")]));
  for (const f of fs.readdirSync(FIX).filter(f => f.endsWith(".json"))) { const d = JSON.parse(fs.readFileSync(path.join(FIX, f), "utf8")); fixtures.push([f, "#cfg=" + b64e(JSON.stringify(d.design || d))]); }
  for (const [nm, h] of fixtures) {
    const a = await GO.oracleAsync(h, async () => { await open(OLD + h); return await ev(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name) })); }); // v0.28.0 (D15): the old page's side is stored once (tests/golden.js)
    await open(DIST + h); const b = await ev(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name) }));
    ok(a.tag === b.tag && JSON.stringify(a.files) === JSON.stringify(b.files), `${nm}: same set tag (${a.tag} / ${b.tag}) and set files`);
  }

  console.log("2. The front bumper's width follows the skid's rails");
  await open(DIST); await setTab("bumper");
  const outside = () => ev(() => { const s = SkidApp.readP(); return +(s.widY + 2 * s.railThk).toFixed(4); });
  const mountsApart = () => ev(() => { const m = /Mounts ([\d.]+) apart/.exec(document.getElementById("bp-widthInfo").textContent); return m ? +m[1] : null; });
  let o = await outside(), w = await mountsApart();
  ok(await ev(() => BumperApp.getState().bbLenMode === "rail") && w === o, `a fresh front bumper takes its width from the rails (${w} apart, rails ${o} outside)`);
  await ev(() => { const e = document.getElementById("sk-widY"); e.value = +e.value + 6; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }); await settle(); await page.waitForTimeout(300); await settle();
  o = await outside(); w = await mountsApart();
  ok(w === o, `…and follows them when the rails change (${w} apart, rails ${o} outside)`);
  await ev(() => BumperApp.reset()); await settle();
  ok(await ev(() => BumperApp.getState().bbLenMode === "rail"), "Reset keeps the width on the rails");
  await setTab("rearBumper");
  ok(await ev(() => RearBumperApp.getState().bbLenMode === "front"), "the Rear bumper follows the front, as before");
  // a v0.14.0 link keeps its typed width
  await open(OLD); await setTab("bumper"); const oldHash = await ev(() => location.hash);
  await open(DIST + oldHash); await setTab("bumper");
  ok(await ev(() => { const s = BumperApp.getState(); return s.bbLenMode === "frame" && +s.bbFrameW === 75; }), "a v0.14.0 link keeps its typed 75 mm frame width");

  console.log("3. The truck's scale");
  await open(DIST);
  ok(await ev(() => Shell.truckScale() === 10), "the truck's scale is 1/10 on a fresh page");
  await setTab("accessories");
  ok(await ev(() => AccessoryApp.getState().print.scale === 10 && /-1to10\.stl$/.test(AccessoryApp.files()[0].name)), "a fresh accessory opens at 1/10: " + await ev(() => AccessoryApp.files()[0].name));
  await setTab("plate");
  ok(await ev(() => /^1\/10 /.test(document.getElementById("pl-scalePreset").selectedOptions[0].textContent)), "a fresh plate opens at 1/10");
  // pick 1/8 on the Sliders tab first: the Accessories and License plate tabs, opened after it, start at 1/8
  await open(DIST); await setTab("slider"); await ev(() => { const v = document.getElementById("sl-vehiclePreset"); v.value = 3; v.dispatchEvent(new Event("change")); }); await settle();
  ok(await ev(() => Shell.truckScale() === 8), "Vehicle scale 1/8 makes the truck 1/8");
  await setTab("accessories");
  ok(await ev(() => AccessoryApp.getState().print.scale === 8), "an Accessories tab opened after it starts at 1/8: " + await ev(() => AccessoryApp.getState().print.scale));
  await setTab("plate");
  ok(await ev(() => /^1\/8 /.test(document.getElementById("pl-scalePreset").selectedOptions[0].textContent)), "so does the License plate: " + await ev(() => document.getElementById("pl-scalePreset").selectedOptions[0].textContent));
  await ev(() => { const s = document.getElementById("pl-scalePreset"); s.value = 2; s.dispatchEvent(new Event("change")); }); await settle(); await page.click("#pl-reset"); await settle();
  ok(await ev(() => /^1\/8 /.test(document.getElementById("pl-scalePreset").selectedOptions[0].textContent)), "the plate's Reset goes back to the truck's 1/8");
  // a v0.14.0 link with the accessories at 1/12 keeps them
  await open(OLD); await setTab("accessories"); const accHash = await ev(() => location.hash);
  await open(DIST + accHash); await setTab("accessories");
  ok(await ev(() => AccessoryApp.getState().print.scale === 12), "a v0.14.0 link keeps its 1/12 accessory");

  console.log("4. Publishing");
  const html = fs.readFileSync(DIST_FILE, "utf8"), hits = PC.scanText(html);
  ok(hits.length === 0, `the page passes the publish check (${hits.map(h => h.word).join(", ")})`);
  const files = PC.publishFiles(), found = PC.scanFiles(files);
  ok(files.length > 150 && found.length === 0, `${files.length} repo files pass the publish check (${found.slice(0, 5).map(h => h.file + ":" + h.line + " " + h.word).join(", ")})`);
  ok(!files.some(f => /^(backups|oracles|Creations|docs|dist|Claude outputs)\//.test(f) || /index_v[\d.]+\.html$|_frozen|pristine|\.last-green/.test(f)), "the private files stay out of the repo list");
  ok(["README.md", "LICENSE", "CHANGELOG.md", ".gitignore", "rock_slider_skid_designer.html", "build.js", "tools/publish-check.js", "tools/release.js"].every(f => files.includes(f)), "the repo list has the page, the build, the README, the licence, the changelog and the tools");
  // the check catches a name, a brand, a two-word brand, a capitalised-only brand and a reference file (spelt at run time, so this file stays clean)
  const J = a => a.join("");
  const probes = [["a person", `made by ${J(["Chr", "is"])} last week`], ["a brand", `fits ${J(["Trax", "xas"])} rod ends`], ["a two-word brand", `like ${J(["Boom R", "acing"])} parts`],
    ["a capitalised brand", `the ${J(["Ax", "ial"])} kit`], ["a reference file", `see ${J(["Medium_60", "mm"])}.stl`], ["a hyphenated name", `fixture ${J(["chr", "is"])}-top.json`]];
  for (const [what, t] of probes) ok(PC.scanText(t).length === 1, `the check catches ${what}`);
  ok(PC.scanText("axial thrust, a warning, the element, ford the river, an .stl file, K.stl, el.step").length === 0, "…and leaves ordinary words and code alone");
  ok(!/inHostedArtifactSandbox|page sandbox only allows/.test(html), "no hosted-preview leftovers in the page");
  ok(fs.readFileSync(path.join(ROOT, "LICENSE"), "utf8").includes("HamSammy") && /^## v0\.15\.0/m.test(fs.readFileSync(path.join(ROOT, "CHANGELOG.md"), "utf8")), "the licence is HamSammy's (MIT) and the changelog has v0.15.0");

  console.log("5. Screenshots for the README");
  await open(DIST);
  for (const [th, t] of [["dark", "bumper"], ["light", "slider"]]) { await ev(th => Theme.apply(th), th); await setTab(t); await page.screenshot({ path: path.join(OUT, `v0150_${th}_${t}.png`) }); }
  await ev(() => Theme.apply("dark"));
  ok(errors.length === 0, "no page errors: " + errors.slice(0, 5).join(" | "));
  await browser.close();
  console.log("  golden (old page): " + GO.stats()); GO.finish(fails);
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
