#!/usr/bin/env node
/*
 * Browser checks for v0.20.1 (Header_Icon_Spec.md): the workshop's icon beside the title.
 * Oracle: backups/rock_slider_skid_designer_v0.20.0_pre-header-icon.html.
 *  1. Nothing else changes: the same set tag and set file names as v0.20.0 on the fresh page and the saved .cfg fixtures,
 *     and the same title text.
 *  2. The icon: loaded from the page itself (a data URI), 112 × 56 drawn at 56 × 28 (v0.35.0: the new picture; was 104 × 56 at 52 × 28), left of the title text on the same line,
 *     inside the h1, decorative (alt ""), and the h1's text is still only the name.
 *  3. Every theme (Dark, Light, High contrast): the icon shows with the shadow; a screenshot of the header per theme.
 *  4. No page errors.
 * Needs Playwright + Chromium:  node tests/browser/header-icon.js
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST_FILE = path.join(ROOT, "dist", "rock_slider_skid_designer.html"), OLD_FILE = path.join(ROOT, "backups", "rock_slider_skid_designer_v0.20.0_pre-header-icon.html");
const DIST = "file://" + DIST_FILE, OLD = "file://" + OLD_FILE;
const GO = require("../golden.js").golden("old-header-icon", { salt: [OLD.replace(/^file:\/\//, ""), __filename] }); // v0.28.0 (D15): old-page results, stored once (tests/golden.js); salted by the old page and this file
const FIX = path.join(__dirname, "fixtures"), OUT = path.join(__dirname, "out");
const NAME = "Ham Sammy's RC Workshop";
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } }); await offline(ctx, { theme: null });
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() !== "error") return; if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  page.on("dialog", d => d.dismiss().catch(() => {}));
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 1500); };
  const ev = (f, a) => page.evaluate(f, a);
  const state = () => ev(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name), title: document.title, h1: document.querySelector("#shellTop h1").textContent }));

  console.log("1. Nothing else changes (against v0.20.0)");
  if (!fs.existsSync(OLD_FILE)) console.log("  (skipped: no oracle " + path.relative(ROOT, OLD_FILE) + ")");
  else {
    const cases = [["fresh page", ""]].concat(fs.existsSync(FIX) ? fs.readdirSync(FIX).filter(f => f.endsWith(".cfg")).map(f => [f, "#cfg=" + fs.readFileSync(path.join(FIX, f), "utf8").trim()]) : []);
    for (const [nm, h] of cases) {
      const a = await GO.oracleAsync(h, async () => { await open(OLD + h); return await state(); }); // v0.28.0 (D15): the old page's side is stored once (tests/golden.js)
      await open(DIST + h); const b = await state();
      ok(a.tag === b.tag, `${nm}: set tag ${a.tag} → ${b.tag}`);
      ok(JSON.stringify(a.files) === JSON.stringify(b.files), `${nm}: set files differ`);
      ok(a.title === b.title && a.h1 === b.h1, `${nm}: title text "${a.h1}" → "${b.h1}"`);
    }
  }

  console.log("2. The icon");
  await page.evaluate(() => { try { localStorage.removeItem("rssd.theme"); } catch (_) {} });
  await open(DIST);
  const ic = await ev(() => {
    const h1 = document.querySelector("#shellTop h1"), img = document.getElementById("appIcon");
    if (!img) return null;
    const r = img.getBoundingClientRect(), range = document.createRange(); range.selectNodeContents(h1); range.setStartAfter(img);
    const t = range.getBoundingClientRect();
    return { inH1: img.parentElement === h1, first: h1.firstChild === img, src: img.getAttribute("src").slice(0, 22), alt: img.getAttribute("alt"),
      complete: img.complete, nw: img.naturalWidth, nh: img.naturalHeight, w: r.width, h: r.height, iconRight: r.right, textLeft: t.left,
      iconMid: (r.top + r.bottom) / 2, textMid: (t.top + t.bottom) / 2, text: h1.textContent, tip: h1.title,
      filter: getComputedStyle(img).filter, visible: r.width > 0 && getComputedStyle(img).visibility !== "hidden" && getComputedStyle(img).display !== "none",
      h1H: h1.getBoundingClientRect().height };
  });
  ok(!!ic, "#appIcon is in the header");
  if (ic) {
    ok(ic.inH1 && ic.first, "the icon is the h1's first child");
    ok(ic.src === "data:image/png;base64,", "inlined as a PNG data URI: " + ic.src);
    ok(ic.alt === "", "decorative (alt \"\")");
    ok(ic.complete && ic.nw === 112 && ic.nh === 56, `the picture loads at 112 × 56: ${ic.nw} × ${ic.nh}`);
    ok(Math.abs(ic.w - 56) < 0.5 && Math.abs(ic.h - 28) < 0.5, `drawn at 56 × 28: ${ic.w} × ${ic.h}`);
    ok(ic.textLeft >= ic.iconRight + 6, `the title text starts right of the icon (icon right ${ic.iconRight.toFixed(1)}, text left ${ic.textLeft.toFixed(1)})`);
    ok(Math.abs(ic.iconMid - ic.textMid) < 3, `icon and text on one line (centres ${ic.iconMid.toFixed(1)} / ${ic.textMid.toFixed(1)})`);
    ok(ic.text === NAME, "the h1's text is still only the name: " + ic.text);
    ok(/^Version \d+\.\d+\.\d+$/.test(ic.tip), "the version stays in the title's tooltip: " + ic.tip);
    ok(/drop-shadow/.test(ic.filter), "the icon has its shadow: " + ic.filter);
    // the tools sit on their own row under the title (as in v0.20.0), so the title row grows from 19 px to the icon's 28
    ok(ic.h1H <= 30, `the title row is the icon's height, no more (${ic.h1H.toFixed(1)} px)`);
  }

  console.log("3. Every theme");
  for (const id of ["dark", "light", "contrast"]) {
    await ev(id => Theme.apply(id), id); await idle(page, 400);
    const v = await ev(() => { const img = document.getElementById("appIcon"), r = img.getBoundingClientRect(); return r.width === 56 && img.naturalWidth === 112 && getComputedStyle(img).opacity === "1"; });
    ok(v, id + ": the icon shows");
    const box = await page.locator("#shellHead").boundingBox();
    await page.screenshot({ path: path.join(OUT, `v0201_header_${id}.png`), clip: { x: box.x, y: box.y, width: box.width, height: Math.min(box.height, 90) } });
  }

  console.log("4. No page errors");
  ok(errors.length === 0, "page errors: " + errors.join(" | "));

  console.log("  golden (old page): " + GO.stats()); GO.finish(fails);
  console.log(`${passes} passed, ${fails} failed`);
  await browser.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
