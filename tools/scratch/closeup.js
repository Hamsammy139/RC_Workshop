const path = require("path");
(async () => {
  const { chromium } = require("playwright");
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"] });
  const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
  const errs = []; p.on("pageerror", e => errs.push(e.message));
  await p.goto("file://" + path.join(__dirname, "..", "..", "dist", "rock_slider_skid_designer.html") + (process.argv[2] || ""), { waitUntil: "load" });
  await p.waitForFunction(() => window.__shellReady);
  const shots = JSON.parse(process.argv[3] || "[]");
  for (const s of shots) {
    await p.evaluate(s => { Shell._test.setTab(s.tab || "assembly"); if (s.js) eval(s.js); const c = Shell._test.vp().cams[s.tab || "assembly"]; Object.assign(c, s.cam || {}); const v = Shell._test.vp(); if (v.invalidate) v.invalidate(); }, s); // v0.12.0: the view draws on demand
    await p.waitForTimeout(s.wait || 900);
    await p.screenshot({ path: path.join(__dirname, s.name + ".png"), clip: s.clip });
  }
  console.log(errs.join("\n") || "ok");
  await b.close();
})();
