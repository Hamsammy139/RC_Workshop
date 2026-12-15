// quick load check: page errors + console errors + screenshot
const path = require("path");
(async () => {
  const { chromium } = require("playwright");
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
  const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
  const errs = [];
  p.on("pageerror", e => errs.push("pageerror: " + e.message + "\n" + (e.stack || "").split("\n").slice(0, 4).join("\n")));
  p.on("console", m => { if (m.type() === "error" || m.type() === "warning") { const t = m.text(); if (!/fonts\.g|ERR_TUNNEL|net::/.test(t)) errs.push(m.type() + ": " + t); } });
  const url = "file://" + path.join(__dirname, "..", "..", "dist", "rock_slider_skid_designer.html") + (process.argv[2] || "");
  await p.goto(url, { waitUntil: "load" });
  await p.waitForTimeout(2500);
  console.log(errs.join("\n") || "no errors");
  const info = await p.evaluate(() => ({ ready: !!window.__shellReady, note: document.getElementById("sk-note").textContent, slNote: document.getElementById("sl-note").textContent, asNote: document.getElementById("as-note").textContent }));
  console.log(JSON.stringify(info, null, 1));
  for (const t of (process.argv[3] || "skid,slider,assembly").split(",")) {
    await p.evaluate(t => Shell._test.setTab(t), t); await p.waitForTimeout(700);
    await p.screenshot({ path: path.join(__dirname, "shot-" + t + ".png") });
  }
  await b.close();
})();
