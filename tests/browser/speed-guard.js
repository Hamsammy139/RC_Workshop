#!/usr/bin/env node
/*
 * v0.62.0 (App_Size_and_Smoothness_Spec.md D7): what made the app slow doesn't come back, and what replaced it does the same job.
 * It counts work, not milliseconds, so a busy computer can't fail it.
 *  1. Opening a tab never asks a control for its .labels (each ask searches the whole page); an edit asks the changed one at most.
 *  2. Every control still has the name .labels would have led to: none without a label or an aria-label (ranges hidden from screen readers aside).
 *  3. Turning the part doesn't measure the dimension labels again; new words, a new font or a new window size do.
 *  4. The app's fonts come from the page: no request leaves it before the License plate tab opens.
 *  5. Nothing is drawn while nothing changes; no page errors.
 * Needs Playwright + Chromium:  node tests/browser/speed-guard.js
 */
"use strict";
const path = require("path"), { launch, idle, offline } = require("./helpers.js");
const DIST = "file://" + path.join(__dirname, "..", "..", "dist", "rock_slider_skid_designer.html");
let passes = 0, fails = 0; const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
(async () => {
  const browser = await launch(), ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } }); await offline(ctx, { theme: null });
  await ctx.addInitScript(() => { window.__asks = 0; window.__sizes = 0;
    for (const C of [HTMLInputElement, HTMLSelectElement, HTMLTextAreaElement]) { const d = Object.getOwnPropertyDescriptor(C.prototype, "labels"); Object.defineProperty(C.prototype, "labels", { get() { window.__asks++; return d.get.call(this); }, configurable: true }); }
    const w = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth"); Object.defineProperty(HTMLElement.prototype, "offsetWidth", { get() { if (this.classList.contains("dimLbl")) window.__sizes++; return w.get.call(this); }, configurable: true }); });
  const page = await ctx.newPage(), errors = [], asked = [];
  page.on("pageerror", e => errors.push(e.message)); page.on("request", r => { if (/^https?:/.test(r.url())) asked.push(r.url()); });
  await page.goto(DIST, { waitUntil: "load" }); await idle(page);
  await page.evaluate(() => document.fonts.ready); await idle(page);
  const font = await page.evaluate(() => ({ faces: [...document.fonts].filter(f => f.status === "loaded").map(f => f.family.replace(/"/g, "")) }));
  ok(font.faces.includes("IBM Plex Sans") && font.faces.includes("IBM Plex Mono"), `both fonts load from the page (${font.faces.join(", ")})`);

  const tabs = await page.evaluate(() => [...document.querySelectorAll("#tabBar button[data-tab]")].map(b => b.dataset.tab));
  ok(tabs.length >= 14, `${tabs.length} tabs`);
  for (const t of tabs) {
    if (t === "plate") ok(!asked.length, `nothing was fetched before the License plate tab${asked.length ? ": " + asked[0] : ""}`);
    await page.click(`#tabBar button[data-tab="${t}"]`); await idle(page); await page.waitForTimeout(200); await idle(page);
    const r = await page.evaluate(() => { const n = window.__asks, bare = [...document.querySelectorAll(".appPane:not([hidden]) :is(input:not([type=hidden]):not([type=file]), select, textarea)")].filter(e => !e.getAttribute("aria-label") && !e.getAttribute("aria-labelledby") && !e.getAttribute("aria-hidden") && !e.labels.length && !e.closest("label")).map(e => e.id || e.outerHTML.slice(0, 80)); window.__asks = n; return { n, bare }; });
    ok(r.n === 0, `${t}: no control was asked for its .labels (${r.n})`); ok(!r.bare.length, `${t}: every control has a name${r.bare.length ? ": " + r.bare.slice(0, 3).join(", ") : ""}`);
  }
  await page.click('#tabBar button[data-tab="skid"]'); await idle(page);
  await page.evaluate(() => { const e = document.getElementById("sk-widY"); e.value = +e.value + 1; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); });
  await idle(page); await page.waitForTimeout(300); await idle(page);
  { const n = await page.evaluate(() => window.__asks); ok(n <= 4, `an edit asks no more than the changed control (${n}, for its name in the undo list)`); }

  const turn = () => page.evaluate(async () => { const V = Shell._test.vp(); window.__sizes = 0; for (let i = 0; i < 12; i++) { V.cams.skid.yaw += 0.002; V.invalidate(); await new Promise(r => requestAnimationFrame(r)); } return { sizes: window.__sizes, shown: [...document.querySelectorAll(".dimLbl")].filter(e => e.style.display !== "none").length }; });
  await turn(); const a = await turn();
  ok(a.shown > 2, `${a.shown} dimension labels on the skid`); ok(a.sizes <= 2, `turning the part measures no label again (${a.sizes} in 12 frames)`);
  await page.setViewportSize({ width: 1300, height: 760 }); await page.waitForTimeout(400); await idle(page);
  const after = await page.evaluate(() => { const n = window.__sizes; return n; }); ok(after > a.sizes, `a new window size does measure them (${after})`);
  await page.waitForTimeout(700); await idle(page); await page.waitForTimeout(300);
  const f = await page.evaluate(async () => { const V = Shell._test.vp(), n = V.frames(); await new Promise(r => setTimeout(r, 1500)); return V.frames() - n; }); ok(f === 0, `nothing is drawn while nothing changes (${f} frames)`);
  ok(!errors.length, "no page errors" + (errors.length ? ": " + errors[0] : ""));
  await browser.close(); console.log(`${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
