#!/usr/bin/env node
/*
 * Browser checks for v0.11.1: the Accessories tab's sizes are printed millimetres (Accessory_Printed_Size_Spec.md).
 *  1. The set tag, the set files, the accessory tag and the accessory files are as v0.11.0's on the fresh page and the fixtures
 *     (oracle: backups/rock_slider_skid_designer_v0.11.0_pre-accessory-printsize.html).
 *  2. Every item: the X / Y / Z boxes read printed mm (= the Size tile), unit "mm", no grey real-size readout, no Real size tile,
 *     Units hidden, every box paired with a slider.
 *  3. Typing: 40 in X on the standard block → a 40 mm Size tile and the -40x19.5x19.5mm name token; 120 (past the old 2×) is taken;
 *     dragging the X slider sets the box; 0 is floored at 0.1.
 *  4. Scale: 1/12 → 1/10 keeps 40 (message + Undo); Back to the preset size (1/10) gives 39.69; a preset-size item follows the scale.
 *  5. The dimensions name the printed size; the Guide has the printed-size paragraph; no page errors.
 * Needs Playwright + Chromium:  node tests/browser/accessory-printed-size.js [--quick]
 */
"use strict";
// v0.15.0 (small Release D): a fresh accessory opens at the truck's scale (1/10), not 1/12. This suite checks the items, so on
// the new page it pins the older default before comparing (the fixtures carry no accessory, so they open at it too)
const pinScale12 = page => page.evaluate(() => { const r = AccessoryApp.getState(); if (r && r.print && r.print.scale === 10) { r.print.scale = 12; AccessoryApp.applyRecipe(r, true); } });
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const OLD = "file://" + path.join(ROOT, "backups", "rock_slider_skid_designer_v0.11.0_pre-accessory-printsize.html");
const GO = require("../golden.js").golden("old-accessory-printed-size", { salt: [OLD.replace(/^file:\/\//, ""), __filename] }); // v0.28.0 (D15): old-page results, stored once (tests/golden.js); salted by the old page and this file
const FIX = path.join(__dirname, "fixtures"), quick = process.argv.includes("--quick");
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };

(async () => {
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); await offline(ctx);
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() !== "error") return; if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 800); };
  const settle = async (ms = 700) => { await idle(page, ms); };
  const tab = async t => { await page.click(`#tabBar button[data-tab="${t}"]`); await settle(1200); };
  const acc = () => page.evaluate(() => { const m = AccessoryApp.current(), R = AccessoryApp.recipe(); return { atag: AccessoryApp.atag(), name: AccessoryApp.name("stl"), size: m.metrics.size.map(v => +v.toFixed(2)), mod: R.module, R,
    box: ["x", "y", "z"].map(a => { const e = document.getElementById("ac-f-size-" + a); return e ? +e.value : null; }),
    unit: ["x", "y", "z"].map(a => { const e = document.getElementById("ac-f-size-" + a); const u = e && e.closest(".ctl").querySelector(".unit"); return u ? u.textContent : null; }),
    grey: !!document.querySelector("#ac-pbody .mdl"), tiles: [...document.querySelectorAll("#ac-grid .k")].map(k => k.textContent),
    msg: (document.getElementById("ac-ioMsg") || {}).textContent || "", undo: !!document.querySelector("#ac-ioMsg .undoImport") }; });
  const type = async (id, v) => { await page.fill("#" + id, String(v)); await page.dispatchEvent("#" + id, "change"); await settle(); };
  const pick = async (id, v) => { await page.selectOption("#" + id, String(v)); await settle(); };

  console.log("1. No set tag, set file, accessory tag or accessory file changes (fresh page and fixtures, against v0.11.0)");
  const fixtures = [null].concat(fs.existsSync(FIX) ? fs.readdirSync(FIX).filter(f => f.endsWith(".cfg")).slice(0, quick ? 1 : 4) : []);
  for (const f of fixtures) {
    const h = f ? "#cfg=" + fs.readFileSync(path.join(FIX, f), "utf8").trim() : "";
    const grab = () => page.evaluate(() => ({ tag: Shell._test.tag(), files: Shell._test.setFiles().map(f => f.name), atag: AccessoryApp.atag(), acc: AccessoryApp.files(true).map(f => f.name), R: JSON.stringify(((r) => { r = JSON.parse(JSON.stringify(r)); if (r.print) delete r.print.material; // v0.24.0: no material or colour keys
      for (const v of Object.values(r)) if (v && v.mount) for (const k of Object.keys(v.mount)) if (/^c_|^color$/.test(k)) delete v.mount[k]; return r; })(AccessoryApp.recipe())) }));
    const a = await GO.oracleAsync(h, async () => { await open(OLD + h); await idle(page, 1500); return await grab(); }); // v0.28.0 (D15): the old page's side is stored once (tests/golden.js)
    await open(DIST + h); await settle(1500); await pinScale12(page); await settle(800); const b = await grab();
    ok(a.tag === b.tag && JSON.stringify(a.files) === JSON.stringify(b.files), `${f || "fresh page"}: same set tag (${a.tag} / ${b.tag}) and set files`);
    ok(a.atag === b.atag && JSON.stringify(a.acc) === JSON.stringify(b.acc) && a.R === b.R, `${f || "fresh page"}: same accessory tag (${a.atag} / ${b.atag}), files and recipe`);
  }

  console.log("2. Every item: printed mm in the boxes, no real size anywhere");
  await open(DIST); await tab("accessories"); await pinScale12(page); await settle(800);
  const mods = await page.evaluate(() => [...document.querySelectorAll("#ac-modTabs button")].map(b => b.dataset.mod));
  ok(mods.length === 24, "24 items (v0.72.0: + window netting; v0.60.0: + the toolbox; v0.22.0: + the six bed-gear items; v0.23.0: + the nine cargo and course items): " + mods.join(", "));
  for (const m of mods) {
    await page.click(`#ac-modTabs button[data-mod="${m}"]`); await settle(); const a = await acc();
    // the Size tile is the main group's box in the build frame; the boxes are the recipe's X / Y / Z: compare the sorted sets
    if (m === "roofrack") { ok(a.box[0] === 140 && a.box[1] === 125 && Math.abs(a.size[0] - 140) < 0.01 && Math.abs(a.size[1] - 125) < 0.01 && !a.grey && !a.tiles.includes("Real size"), `roofrack: X and Y in mm, its height from the options (v0.65.0; tests/browser/roof-rack.js): ${a.box.join(" × ")}`); continue; }
    if (m === "netting") { ok(a.box[0] === 150 && a.box[1] === 100 && Math.abs(a.size[0] - 150) < 0.01 && Math.abs(a.size[1] - 100) < 0.01 && !a.grey && !a.tiles.includes("Real size"), `netting: X and Y in mm, its thickness from the layers (v0.72.0): ${a.box.join(" × ")}`); continue; }
    const srt = v => v.slice().sort((p, q) => p - q), sb = srt(a.box), ss = srt(a.size);
    const near = sb.every((v, i) => Math.abs(v - ss[i]) <= Math.max(0.05, ss[i] * 0.01));
    ok(a.unit.every(u => /^mm( ⛓)?$/.test(u)) && !a.grey && !a.tiles.includes("Real size"), `${m}: boxes in mm (${a.box.join(" × ")}; units ${a.unit.join(", ")}), no grey readout, no Real size tile (tiles ${a.tiles.join(", ")})`);
    ok(near || ["tools", "pallet", "extinguisher", "cooler", "ammocan", "toolbox", "drum", "propane", "tote", "bucket", "waterjug", "ladder", "firewood"].includes(m), // v0.23.0: + the tote's side ribs, the bucket's bail, the jug's cap and spigot, the ladder's feet, the firewood's strap and handle // v0.22.0: the cooler's handles and latches, the can's lever and hinge, the drum's hoops, the propane's seam bead (held to the min wall) stand out of the item's own size // their Size tile includes fittings (handle, hose, deck overhang): the boxes are the item's own sizes, as before
       `${m}: the boxes ${a.box.join(" × ")} = the printed size ${a.size.join(" × ")}`);
  }
  const unitsRow = await page.evaluate(() => { const e = document.getElementById("ac-f-units"); const r = e && e.closest(".row"); return r ? getComputedStyle(r).display : "missing"; });
  ok(unitsRow === "none", `Units is hidden (${unitsRow})`);
  const paired = await page.evaluate(() => ["x", "y", "z"].every(a => { const e = document.getElementById("ac-f-size-" + a); return e && e.dataset.paired === "range" && e.parentNode.querySelector('input[type="range"]'); }));
  ok(paired, "each size box has its slider");

  console.log("3. Typing printed sizes");
  await page.click('#ac-modTabs button[data-mod="block"]'); await settle(); let a = await acc(); const at0 = a.atag;
  ok(Math.abs(a.box[0] - 33.07) < 0.01 && /8x8x16-1to12\.stl$/.test(a.name), `standard block: X ${a.box[0]} mm, ${a.name}`);
  await type("ac-f-size-x", 40); a = await acc();
  ok(Math.abs(a.size[0] - 40) < 0.02 && Math.abs(a.box[1] - 19.52) < 0.01 && a.box[0] === 40, `X 40 (Keep proportions): Size tile ${a.size.join(" × ")}, boxes ${a.box.join(" × ")}`);
  ok(/-1to12-40x19\.5x19\.5mm\.stl$/.test(a.name) && a.atag !== at0, `the file name has the printed size: ${a.name}`);
  await type("ac-f-size-x", 120); a = await acc();
  ok(Math.abs(a.size[0] - 120) < 0.05 && a.box[0] === 120, `X 120 (past the old 2× limit of 66.15) is taken: ${a.size.join(" × ")}`);
  const slid = await page.evaluate(() => { const e = document.getElementById("ac-f-size-x"), r = e.parentNode.querySelector('input[type="range"]'); r.value = 50; r.dispatchEvent(new Event("input", { bubbles: true })); r.dispatchEvent(new Event("change", { bubbles: true })); return { min: +r.min, max: +r.max }; });
  await settle(); a = await acc();
  ok(Math.abs(a.size[0] - 50) < 0.06 && slid.max >= 120, `the X slider sets 50 mm: ${a.size[0]} (slider ${slid.min}–${slid.max}, widened to the 120 typed)`);
  await type("ac-f-size-x", 0); a = await acc();
  ok(Math.abs(a.box[0] - 0.1) < 0.011 && Math.abs(a.size[0] - 0.1) < 0.011, `0 is floored at 0.1 mm: box ${a.box[0]}, prints ${a.size[0]}`);
  await page.click("#ac-ioMsg .undoImport"); await settle(); // sizes are kept to 0.01 real mm, so a block shrunk to 0.1 mm loses its proportions: undo it
  await type("ac-f-size-x", 40); a = await acc();
  ok(Math.abs(a.box[1] - 19.52) < 0.01, `back to X 40 after Undo: ${a.box.join(" × ")}`);

  console.log("4. Changing the scale");
  await pick("ac-f-print_scale", 10); a = await acc();
  ok(Math.abs(a.size[0] - 40) < 0.02 && a.box[0] === 40, `1/12 → 1/10: still ${a.size.join(" × ")} mm`);
  ok(/Kept your printed size \(40 × 19\.52 × 19\.52 mm\) at 1\/10/.test(a.msg) && a.undo, `the message: "${a.msg.trim()}"`);
  ok(/-1to10-40x19\.5x19\.5mm\.stl$/.test(a.name), `name: ${a.name}`);
  await page.click("#ac-ioMsg .undoImport"); await settle(); a = await acc();
  ok(a.R.print.scale === 12 && a.box[0] === 40, `Undo: back to 1/12, 40 mm (${a.R.print.scale}, ${a.box[0]})`);
  await pick("ac-f-print_scale", 10);
  const rb = await page.evaluate(() => [...document.querySelectorAll("#ac-pbody button")].map(b => b.textContent).find(t => /Back to the preset size/.test(t)));
  ok(rb === "Back to the preset size (1/10)", `the reset button names the scale: "${rb}"`);
  await page.evaluate(() => [...document.querySelectorAll("#ac-pbody button")].find(b => /Back to the preset size/.test(b.textContent)).click()); await settle(); a = await acc();
  ok(Math.abs(a.box[0] - 39.69) < 0.01 && /8x8x16-1to10\.stl$/.test(a.name), `Back to the preset size (1/10): ${a.box.join(" × ")}, ${a.name}`);
  await pick("ac-f-print_scale", 12); a = await acc();
  ok(Math.abs(a.box[0] - 33.07) < 0.01 && !/Kept/.test(a.msg), `a preset-size block follows the scale back to 1/12: ${a.box[0]}`);
  await page.click('#ac-modTabs button[data-mod="gate"]'); await settle(); a = await acc();
  ok(a.box[0] === 63.5 && a.unit[0].startsWith("mm"), `gate dome: ${a.box.join(" × ")} mm (course gear, unchanged)`);
  await page.click('#ac-modTabs button[data-mod="block"]'); await settle();

  console.log("5. Dimensions, Guide, errors");
  await page.evaluate(() => Dims.refresh("accessories")); await settle();
  const dims = await page.evaluate(() => ((Dims.lists || {}).accessories || []).map(d => d.name));
  ok(dims.length >= 3 && dims.every(n => !/real/.test(n)) && dims.some(n => /^X \(printed\)$/.test(n)), `dimension names: ${dims.slice(0, 4).join(", ")}`);
  const guide = await page.evaluate(() => document.documentElement.innerHTML.includes("Sizes are printed millimetres"));
  ok(guide, "the Guide has the printed-size paragraph (v0.14.0: the Guide keeps only the current What's new)");
  ok(errors.length === 0, `no page errors${errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""}`);

  await browser.close();
  console.log("  golden (old page): " + GO.stats()); GO.finish(fails);
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
