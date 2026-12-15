#!/usr/bin/env node
/* Renders the reference copy-on set (fixture saved-copy-2026-11-07.cfg) on the Slider tab:
   copy off, Exact copy, Smooth copy -- side view from below the rock face, one slider.
   Usage: node tests/browser/render-copy.js [outPrefix] */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", ".."), DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const CFG = fs.readFileSync(path.join(__dirname, "..", "..", "tests", "browser", "fixtures", "saved-copy-2026-11-07.cfg"), "utf8").trim();
const OUT = path.join(__dirname, "out"); fs.mkdirSync(OUT, { recursive: true });
const pre = process.argv[2] || "copy";
(async () => {
  const { chromium } = require("playwright");
  const browser = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"] });
  const page = await (await browser.newContext({ viewport: { width: 1300, height: 820 }, deviceScaleFactor: 2 })).newPage();
  const errors = []; page.on("pageerror", e => errors.push(e.message));
  await page.goto(DIST + "#cfg=" + CFG, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await page.waitForTimeout(800);
  const setVal = (id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); if (e.type === "checkbox") e.checked = !!v; else e.value = v; e.dispatchEvent(new Event("change", { bubbles: true })); }, [id, v]);
  const shot = async (name, yaw, pitch) => {
    await page.evaluate(([yaw, pitch]) => { const V = Shell._test.vp(); V.groups.skid.visible = false; V.groups.rails.visible = false; V.groups.screws.visible = false;
      V.groups.sliders.children.forEach(m => { m.visible = m.userData.side === "R"; });
      const b = new THREE.Box3(); V.groups.sliders.children.forEach(m => { if (m.visible) b.expandByObject(m); }); const c = b.getCenter(new THREE.Vector3());
      const cam = V.cams.slider; cam.tgt = [c.x, c.y, c.z]; cam.yaw = yaw; cam.pitch = pitch; cam.dist = 190; if (V.invalidate) V.invalidate(); }, [yaw, pitch]); // v0.12.0: the view draws on demand
    await page.waitForTimeout(500);
    const el = await page.$("#view");
    await (el || page).screenshot({ path: path.join(OUT, name) });
  };
  await page.evaluate(() => Shell._test.setTab("slider")); await page.waitForTimeout(600);
  const info = async () => page.evaluate(() => ({ mode: Link.st.copyMode, copy: Link.st.copySkidBottom, tag: Shell._test.tag(), info: document.getElementById("sl-copyInfo").textContent, chain: Shell._test.assemblyData().chain.list.filter(x => /copy|Copy|Round|smooth|Smooth|bolt|below/.test(x.msg)).map(x => x.lvl + ": " + x.msg) }));
  const views = [["side", Math.PI / 2, 1.78], ["under", Math.PI / 2 + 0.5, 2.15]];
  console.log("exact (as saved):", JSON.stringify(await info()));
  for (const [v, y, p] of views) await shot(`${pre}-exact-${v}.png`, y, p);
  await setVal("sl-copyMode", "smooth"); await page.waitForTimeout(2500);
  console.log("smooth:", JSON.stringify(await info()));
  for (const [v, y, p] of views) await shot(`${pre}-smooth-${v}.png`, y, p);
  await page.evaluate(() => document.getElementById("sl-copyLower").click()); await page.waitForFunction(() => !/Searching/.test(document.getElementById("sl-copyInfo").textContent), null, { timeout: 120000 }); await page.waitForTimeout(2500);
  console.log("smooth, lowered:", JSON.stringify(await info()), "height", await page.evaluate(() => Link.st.bottomZ));
  for (const [v, y, p] of views) await shot(`${pre}-lowered-${v}.png`, y, p);
  await setVal("sl-copySkidBottom", false); await page.waitForTimeout(2500);
  console.log("off:", JSON.stringify(await info()));
  for (const [v, y, p] of views) await shot(`${pre}-off-${v}.png`, y, p);
  console.log("errors:", errors.length ? errors.join(" | ") : "none");
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
