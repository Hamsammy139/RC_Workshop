#!/usr/bin/env node
/*
 * Browser checks for v0.32.0 (Printed_Part_Photos_Spec.md §8): the printed-part photos in the Guide.
 *  1. The page carries every photo in media/photos/photos.json, and nothing is parsed or drawn before the Guide opens.
 *  2. Opening the Guide builds the Printed parts section: a group per tab that has photos, every image decodes and has alt text.
 *  3. Each tab with photos has a "Photos of printed ones" link at the end of its Guide section that lands on its group.
 *  4. A photo opens larger: ← → step and wrap, Tab stays on its buttons, Esc closes the photo but not the Guide, a second Esc
 *     closes the Guide; focus returns to the photo that opened it.
 *  5. Every theme shows it (a screenshot per theme in tests/browser/out/); no page errors.
 * Needs Playwright + Chromium:  node tests/browser/photos.js
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const OUT = path.join(__dirname, "out");
const META = JSON.parse(fs.readFileSync(path.join(ROOT, "media", "photos", "photos.json"), "utf8"));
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
  const open = async () => { await page.goto("about:blank"); await page.goto(DIST, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 1500); };
  const ev = (f, a) => page.evaluate(f, a);
  await open();

  console.log("1. The photos are in the page, untouched until the Guide opens");
  const pre = await ev(() => { const el = document.getElementById("photoData"); return { has: !!el, type: el && el.type, tabs: el && el.getAttribute("data-tabs"), imgs: document.querySelectorAll("#g-photoGrid img").length, n: el ? JSON.parse(el.textContent).photos.length : 0 }; });
  ok(pre.has && pre.type === "application/json", "the page has the #photoData block");
  ok(pre.n === META.photos.length, `${pre.n} photos in the page, ${META.photos.length} in photos.json`);
  ok(pre.imgs === 0, "no photo is drawn before the Guide opens");
  const tabs = META.groups.map(g => g.tab).filter(t => META.photos.some(p => p.tab === t));
  ok(pre.tabs === tabs.join(","), `data-tabs lists the tabs with photos (${pre.tabs})`);

  console.log("2. The Printed parts section");
  await page.click("#guideBtnShell");
  await page.waitForFunction(() => document.querySelectorAll("#g-photoGrid img").length > 0);
  await ev(() => document.getElementById("g-photos").scrollIntoView());
  await ev(() => Promise.all([...document.querySelectorAll("#g-photoGrid img")].map(i => { i.loading = "eager"; return i.decode().catch(() => null); })));
  const g = await ev(() => ({
    heads: [...document.querySelectorAll("#g-photoGrid h4")].map(h => ({ id: h.id, text: h.textContent, cls: h.className })),
    imgs: [...document.querySelectorAll("#g-photoGrid img")].map(i => ({ nw: i.naturalWidth, alt: i.alt, src: i.getAttribute("src").slice(0, 23) })),
    nav: !!document.querySelector('#guideBody .gNav a[href="#g-photos"]'),
    plainH4: [...document.querySelectorAll("#guideBody h4:not(.gSub)")].map(h => h.textContent) }));
  ok(g.heads.length === tabs.length && g.heads.every((h, i) => h.id === "g-photos-" + tabs[i] && h.cls === "gSub"), `a group per tab, in order: ${g.heads.map(h => h.text).join(", ")}`);
  ok(g.imgs.length === META.photos.length, `${g.imgs.length} images drawn`);
  ok(g.imgs.every(i => i.nw > 0), "every image decodes");
  ok(g.imgs.every(i => i.alt.length > 10), "every image has alt text");
  ok(g.imgs.every(i => /^data:image\/(avif|webp);base64/.test(i.src)), "every image comes from the page itself");
  ok(g.nav, "the Guide's contents link to Printed parts");
  ok(g.plainH4.length === 1 && /What's new/.test(g.plainH4[0]), "What's new is still the only plain h4");

  console.log("3. Each tab's link to its photos");
  for (const t of tabs) {
    const r = await ev(t => {
      const a = [...document.querySelectorAll("#guideBody .gPhotoLink a")].find(a => a.getAttribute("href") === "#g-photos-" + t);
      if (!a) return null;
      let h = a.closest("p").previousElementSibling; while (h && h.tagName !== "H3") h = h.previousElementSibling;
      a.click(); return { sec: h && h.id };
    }, t);
    ok(r && r.sec === "g-" + t, `${t}: the link sits in its own section (${r && r.sec})`);
    await page.waitForTimeout(500);
    const top = await ev(t => { const b = document.getElementById("guideBody").getBoundingClientRect(), h = document.getElementById("g-photos-" + t).getBoundingClientRect(); return h.top - b.top; }, t);
    ok(top > -5 && top < 120, `${t}: the link lands on its group (${top.toFixed(0)} px from the top)`);
  }

  console.log("4. A photo, larger");
  await page.click("#g-photoGrid .gPhoto >> nth=1");
  const s1 = await ev(() => ({ open: Photos._test.open(), at: Photos._test.at(), cap: document.querySelector("#gPhotoBox figcaption").textContent, focus: document.activeElement.className, nw: document.querySelector("#gPhotoBox img").naturalWidth }));
  ok(s1.open && s1.at === 1 && s1.nw > 0, "a click opens that photo");
  ok(s1.cap.includes(`(2 of ${META.photos.length})`), `the caption counts (${s1.cap})`);
  ok(/gPhClose/.test(s1.focus), "focus goes to its close button");
  await page.keyboard.press("ArrowRight"); ok(await ev(() => Photos._test.at()) === 2, "→ steps on");
  await page.keyboard.press("ArrowLeft"); await page.keyboard.press("ArrowLeft"); await page.keyboard.press("ArrowLeft");
  ok(await ev(() => Photos._test.at()) === META.photos.length - 1, "← wraps round to the last");
  await page.focus("#gPhotoBox .gPhNext"); const a0 = await ev(() => Photos._test.at());
  await page.keyboard.press("Enter"); await page.keyboard.press("Enter");
  ok(await ev(() => Photos._test.open()) && await ev(() => Photos._test.at()) === (a0 + 2) % META.photos.length, "Enter on › twice steps twice (focus stays on ›)");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Tab");
  ok(await ev(() => !!document.activeElement.closest("#gPhotoBox")), "Tab stays on the photo's buttons");
  await page.screenshot({ path: path.join(OUT, "photos-lightbox.png") });
  await page.keyboard.press("Escape");
  const s2 = await ev(() => ({ photo: Photos._test.open(), guide: !document.getElementById("guideWrap").hidden, focus: document.activeElement.className }));
  ok(!s2.photo && s2.guide, "Esc closes the photo and leaves the Guide open");
  ok(/gPhoto/.test(s2.focus), "focus goes back to the photo that opened it");
  await page.keyboard.press("Escape");
  ok(await ev(() => document.getElementById("guideWrap").hidden), "a second Esc closes the Guide");

  console.log("5. Every theme");
  for (const th of ["dark", "light", "contrast"]) {
    await ev(t => localStorage.setItem("rssd.theme", t), th); await open();
    await page.click("#guideBtnShell"); await page.waitForFunction(() => document.querySelectorAll("#g-photoGrid img").length > 0);
    await ev(() => document.getElementById("g-photos").scrollIntoView()); await page.waitForTimeout(400);
    const vis = await ev(() => { const b = document.querySelector("#g-photoGrid .gPhoto").getBoundingClientRect(); return b.width > 50 && b.height > 100; });
    ok(vis, `${th}: the photos show`);
    await page.screenshot({ path: path.join(OUT, `photos-guide-${th}.png`) });
  }
  await ev(() => localStorage.removeItem("rssd.theme"));

  ok(!errors.length, "no page errors" + (errors.length ? ":\n    " + errors.slice(0, 5).join("\n    ") : ""));
  await browser.close();
  console.log(`${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
