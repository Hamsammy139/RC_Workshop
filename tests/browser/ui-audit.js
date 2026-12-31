#!/usr/bin/env node
/*
 * Browser checks for v0.27.0: one layout for every tab (UI_Visual_and_Accessibility_Audit_Spec.md, D1-D16).
 * On every tab at 1600 x 950, in each theme where it matters:
 *   no visible text under 11 px (D12); no button filled in an off-palette colour (D5); every input and drop-down has a name
 *   (D13); the 3D view at least 600 px tall and the dock the same height on every tab (D1, D8); one fold row per section (D2);
 *   in Basic only the first section open on a tab's first show (D3); view buttons where the tab has the shared 3D view (D9);
 *   one "add to the set" row at the top (D10); no em dash in the words on screen (D11); keyboard on the tab bar and in the
 *   Guide (D14); Link tiles use the ok token (D16).
 * Needs Playwright + Chromium:  node tests/browser/ui-audit.js
 */
"use strict";
const path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };

(async () => {
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 950 } }); await offline(ctx, { theme: null, keepFolds: false });
  await ctx.addInitScript(() => { try { localStorage.removeItem("rssd.mode"); } catch (e) {} });
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() !== "error") return; if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  await page.goto(DIST, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 1200);
  const tabs = await page.$$eval("#tabBar button[data-tab]", bs => [...new Set(bs.map(b => b.dataset.tab))]);

  console.log("1. The header: one bar across the top, the panel starts under it (D1)");
  const head = await page.evaluate(() => {
    const h = document.getElementById("shellHead"), bar = document.getElementById("tabBar"), pn = document.getElementById("shellPanel");
    return { inHead: !!(h && h.contains(bar)), notInPanel: !pn.contains(bar), barW: bar.getBoundingClientRect().width, headB: h.getBoundingClientRect().bottom, tools: !!h.querySelector("#shellTools") };
  });
  ok(head.inHead && head.notInPanel && head.tools, "the tab bar and the tools are in #shellHead, not the panel");
  ok(head.barW > 1000 && head.headB < 100, `the bar spans the window and the header is short (${head.barW.toFixed(0)} wide, bottom ${head.headB.toFixed(0)})`);

  console.log("2. Every tab (Basic, Dark)");
  const docks = {};
  for (const t of tabs) {
    await page.click(`#tabBar button[data-tab="${t}"]`); await idle(page, 900);
    const r = await page.evaluate(t => {
      const vis = el => el.offsetParent !== null && el.getClientRects().length;
      const pre = { skid: "sk", slider: "sl", bumper: "bp", rearBumper: "rb", flatbed: "fb", accessories: "ac", bodyMount: "bm", railSaddle: "rs", batteryTray: "bt", standoff: "so", links: "lk", geometry: "ge", plate: "pl", gear: "gr", gearing: "gx", weight: "wt", bodyKit: "bk", assembly: "as" }[t];
      const pane = document.getElementById(pre + "-app"), dock = document.getElementById(pre + "-dockwrap");
      const small = [], dash = [], offPal = [], noName = [];
      const rgb = s => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
      const hue = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (d < 0.08) return -1;
        const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360; };
      const acc = hue(rgb(getComputedStyle(document.body).getPropertyValue("--accent").trim().replace(/^#(..)(..)(..)$/, (m, a, b, c) => `rgb(${parseInt(a, 16)},${parseInt(b, 16)},${parseInt(c, 16)})`)));
      for (const root of [pane, dock, document.getElementById("shellHead")]) {
        if (!root) continue;
        for (const el of root.querySelectorAll("*")) {
          if (!vis(el)) continue;
          const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
          const cs = getComputedStyle(el);
          if (own && parseFloat(cs.fontSize) < 11 && !el.closest("svg, .dimLbl, #dimLayer, .tabGrpName")) small.push(el.tagName + "." + el.className + " " + cs.fontSize + " '" + el.textContent.trim().slice(0, 20) + "'");
          if (own && [...el.childNodes].some(n => n.nodeType === 3 && n.nodeValue.includes("—")) && !el.closest('input, textarea, code, .v, [id$="-fileNames"], [id$="-tag"], .lkTag')) dash.push(el.textContent.trim().slice(0, 40));
          if (el.tagName === "BUTTON") { const h = hue(rgb(cs.backgroundColor)); const a = rgb(cs.backgroundColor + ",1"); const alpha = /rgba/.test(cs.backgroundColor) ? parseFloat(cs.backgroundColor.split(",")[3]) : 1;
            if (h >= 0 && alpha > 0.3 && Math.min(Math.abs(h - acc), 360 - Math.abs(h - acc)) > 20) offPal.push(el.id || el.textContent.trim().slice(0, 20)); }
        }
        for (const el of root.querySelectorAll("input:not([type=hidden]):not([type=file]), select, textarea")) {
          if (!vis(el)) continue;
          if (!(el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || (el.labels && el.labels.length) || el.closest("label") || el.title)) noName.push(el.id || el.name || el.tagName);
        }
      }
      const view = document.getElementById("view").getBoundingClientRect();
      const dw = dock && dock.getBoundingClientRect();
      const folds = [...pane.querySelectorAll("fieldset > legend")].filter(vis).map(lg => lg.querySelector(".fsToggle, .secbtn, .secTog, .uFoldBtn"));
      const plain = folds.filter(b => !b).length;
      const vb = document.getElementById("uViewBar");
      const set = pane.querySelector(".uInSet"), setTop = set ? set.getBoundingClientRect().top - pane.getBoundingClientRect().top : null;
      return { small, dash, offPal, noName, viewH: view.height, dockTop: dw ? Math.round(dw.top) : null, nFolds: folds.length, plain, viewBar: !!(vb && vis(vb)), setTop, hasBox: !!pane.querySelector('input[id$="-inZip"], input[id$="-inSet"]') };
    }, t);
    ok(r.small.length === 0, `${t}: no text under 11 px (${r.small.slice(0, 3).join(" | ")})`);
    ok(r.dash.length === 0, `${t}: no em dash on screen (${r.dash.slice(0, 3).join(" | ")})`);
    ok(r.offPal.length === 0, `${t}: no off-palette button (${r.offPal.join(", ")})`);
    ok(r.noName.length === 0, `${t}: every input and drop-down has a name (${r.noName.slice(0, 5).join(", ")})`);
    ok(r.plain === 0, `${t}: every visible section legend is a fold button (${r.plain} plain)`);
    if (t !== "geometry") ok(r.viewH >= 600, `${t}: the 3D view is at least 600 px tall (${r.viewH.toFixed(0)})`);
    ok(r.viewBar === !["flatbed", "geometry", "gearing", "weight"].includes(t), `${t}: view buttons ${r.viewBar ? "shown" : "hidden"}`);
    if (r.hasBox) ok(r.setTop !== null && r.setTop < 80, `${t}: the add-to-set row is at the top of the panel (${r.setTop})`);
    docks[t] = r.dockTop;
  }
  const tops = Object.entries(docks).filter(([t, v]) => v != null && t !== "geometry").map(([, v]) => v);
  ok(Math.max(...tops) - Math.min(...tops) <= 4, `the dock starts at the same height on every tab (${[...new Set(tops)].join(", ")})`);

  console.log("3. Basic: a tab opens with its first section open, the rest folded (D3)");
  for (const t of ["standoff", "links", "plate"]) {
    await page.click(`#tabBar button[data-tab="${t}"]`); await idle(page, 500);
    const r = await page.evaluate(t => {
      const pre = { standoff: "so", links: "lk", plate: "pl" }[t];
      const vis = el => el.getClientRects().length;
      return [...document.getElementById(pre + "-app").querySelectorAll("fieldset")].filter(f => vis(f) && f.querySelector(":scope > legend .uFoldBtn") && !f.parentElement.closest("fieldset"))
        .map(f => f.querySelector(":scope > legend .uFoldBtn").getAttribute("aria-expanded"));
    }, t);
    ok(r.length >= 2 && r[0] === "true" && r.slice(1).every(x => x === "false"), `${t}: ${r.join(",")}`);
  }
  // a fold made here opens and closes from the keyboard
  const kb = await page.evaluate(() => { const b = document.querySelector("#lk-app fieldset .uFoldBtn[aria-expanded=false]"); if (!b) return null; b.click(); const a = b.getAttribute("aria-expanded"); b.click(); return a + "/" + b.getAttribute("aria-expanded"); });
  ok(kb === "true/false", "a fold button toggles aria-expanded (" + kb + ")");

  console.log("4. The view buttons turn the camera (D9)");
  await page.click('#tabBar button[data-tab="skid"]'); await idle(page, 600);
  const cam = async () => page.evaluate(() => { const V = Shell._test.vp(), c = V.cams[V.getTab()]; return [+c.yaw.toFixed(2), +c.pitch.toFixed(2)]; });
  await page.click('#uViewBar button[data-view="top"]'); const top = await cam();
  await page.click('#uViewBar button[data-view="side"]'); const side = await cam();
  await page.click('#uViewBar button[data-view="iso"]'); const iso = await cam();
  ok(top[1] < 0.1 && Math.abs(side[1] - Math.PI / 2) < 0.1 && iso[1] > 0.5 && iso[1] < 1.3, `top ${top} · side ${side} · iso ${iso}`);

  console.log("5. Words and buttons (D6, D10)");
  const w = await page.evaluate(() => ({
    bp: document.getElementById("bp-dl").textContent.trim(), fb: document.getElementById("fb-dl").textContent.trim(), ge: document.getElementById("ge-dl").textContent.trim(), bm: document.getElementById("bm-dl").textContent.trim(),
    asPrim: [...document.querySelectorAll("#as-app button.primary, #as-dockwrap button.primary")].map(b => b.id),
    notTag: [...document.querySelectorAll("#as-app label")].filter(l => /not in the set tag/.test(l.textContent)).length,
    note: document.querySelectorAll("#as-app .uSetNote").length }));
  ok(w.bp === "Export ZIP" && w.fb === "Export ZIP" && w.bm === "Export ZIP" && w.ge === "Export build sheet", `main buttons: ${w.bp} / ${w.fb} / ${w.bm} / ${w.ge}`);
  ok(w.asPrim.length === 1 && w.asPrim[0] === "as-exSetDock", "Assembly has one primary button: " + w.asPrim.join(", "));
  ok(w.notTag === 0 && w.note === 1, `Assembly: one set note, no "(… not in the set tag)" labels (${w.notTag}, ${w.note})`);
  await page.click('#tabBar button[data-tab="geometry"]'); await idle(page, 900);
  const chip = await page.evaluate(() => { const c = document.querySelector("#ge-dockwrap .tkChip"); return c ? c.dataset.level + ":" + c.textContent.trim() : null; });
  ok(!chip || !/ok/.test(chip) || /No problems/.test(chip), "Link geometry's status: " + chip);

  console.log("6. Keyboard (D14)");
  await page.focus('#tabBar button[data-tab="skid"]'); await page.keyboard.press("ArrowRight"); await idle(page, 500);
  ok(await page.evaluate(() => document.activeElement.dataset.tab === "slider" && document.querySelector('#tabBar button[data-tab="slider"]').classList.contains("active")), "ArrowRight moves to and opens the next tab");
  await page.keyboard.press("Home"); await idle(page, 300);
  ok(await page.evaluate(() => document.activeElement.dataset.tab === "skid"), "Home goes to the first tab");
  const guideBtn = await page.$("#guideBtnShell");
  if (guideBtn) {
    await guideBtn.click(); await idle(page, 300);
    for (let i = 0; i < 60; i++) await page.keyboard.press("Tab");
    ok(await page.evaluate(() => { const g = document.getElementById("guideWrap"); return !!g && g.contains(document.activeElement); }), "Tab stays inside the open Guide");
    await page.keyboard.press("Escape"); await idle(page, 200);
  } else ok(false, "the Guide button is in the header");
  ok(await page.evaluate(() => { const p = document.getElementById("qtipPop"); return !p || !!p.textContent.trim() || !p.hasAttribute("role"); }), "the empty tip pop-up has no tooltip role");
  ok(await page.evaluate(() => { const c = document.getElementById("fb-checks"); return !c || c.tabIndex === 0; }), "the Flatbed's checks list takes the keyboard");

  console.log("7. Colours (D7, D16)");
  for (const th of ["dark", "light", "contrast"]) {
    await page.evaluate(th => Theme.apply(th), th); await idle(page, 200);
    const c = await page.evaluate(() => { const s = getComputedStyle(document.body); return { sl: s.getPropertyValue("--slider").trim().toUpperCase(), acc: s.getPropertyValue("--accent").trim().toUpperCase() }; });
    ok(c.sl && c.sl !== c.acc, `${th}: the slider colour is not the accent (${c.sl} vs ${c.acc})`);
  }
  ok(!/#4FCB8E/i.test(await page.evaluate(() => [...document.querySelectorAll("style")].map(s => s.textContent).join("\n"))), "no hard-coded Link green left");

  ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  console.log(`\n${passes} passed, ${fails} failed`);
  await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
