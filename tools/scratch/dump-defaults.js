const path = require("path"), fs = require("fs");
(async () => {
  const { chromium } = require("playwright");
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto("file://" + path.join(__dirname, "..", "..", "dist", "rock_slider_skid_designer.html"), { waitUntil: "load" });
  await p.waitForFunction(() => window.__shellReady);
  const P = await p.evaluate(() => { const L = Link.getParts(); Link.setParts({ skid: false }); const P = SliderApp.readP(); Link.setParts(L); return JSON.parse(JSON.stringify(P)); });
  fs.writeFileSync(path.join(__dirname, "..", "..", "tests", "link", "fixtures", "slider-default-P.json"), JSON.stringify(P, null, 1));
  console.log(Object.keys(P).length, "keys; frameMountStyle", P.frameMountStyle, "tabThk", P.mountTabThickness, "taperSide", P.taperSide);
  await b.close();
})();
