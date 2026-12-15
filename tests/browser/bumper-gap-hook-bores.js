#!/usr/bin/env node
/*
 * Browser checks for v0.5.4 (Bumper_Gap_Hook_Bores_Width_Spec.md §7): the body-panel gap, Recovery hook Ear + hole / Hole only /
 * None, the matching bores, the Frame rails fieldset. Needs Playwright + Chromium:  node tests/browser/bumper-gap-hook-bores.js
 * The tag oracle is the app before this build (backups/rock_slider_skid_designer_v0.5.3_pre-bumper-gap.html).
 */
"use strict";
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", "..");
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const OLD = "file://" + path.join(ROOT, "backups", "rock_slider_skid_designer_v0.5.3_pre-bumper-gap.html");
const GO = require("../golden.js").golden("old-bumper-gap-hook-bores", { salt: [OLD.replace(/^file:\/\//, ""), __filename] }); // v0.28.0 (D15): old-page results, stored once (tests/golden.js); salted by the old page and this file
const FIX = path.join(__dirname, "fixtures");
const OUT = path.join(__dirname, "out"); fs.mkdirSync(OUT, { recursive: true });
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
const b64e = s => Buffer.from(s, "utf8").toString("base64");

(async () => {
  const { launch, idle, offline, dlBytes } = require("./helpers.js");
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); await offline(ctx);
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { if (m.type() !== "error") return; const t = m.text(); if (/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const open = async url => { await page.goto("about:blank"); await page.goto(url, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 800); };
  const settle = () => idle(page, 1200);
  const setVal = (id, v, ev) => page.evaluate(([id, v, ev]) => { const e = document.getElementById(id); if (e.type === "checkbox") e.checked = !!v; else e.value = v; e.dispatchEvent(new Event(ev || "change", { bubbles: true })); }, [id, v, ev]);
  const text = id => page.evaluate(id => { const e = document.getElementById(id); return e ? e.textContent : null; }, id);
  const shown = id => page.evaluate(id => { let e = document.getElementById(id); if (!e) return false; for (; e && e.id !== "bp-pbody"; e = e.parentElement) if (e.hidden) return false; return true; }, id); // not hidden (its fieldset may be collapsed)
  const click = id => page.evaluate(id => document.getElementById(id).click(), id);
  const cur = f => page.evaluate(f);
  const svg = async () => { const [d] = await Promise.all([page.waitForEvent("download"), page.evaluate(() => BumperApp.exportFile("svg"))]); return (await dlBytes(d)).toString("utf8"); };
  const saved = JSON.parse(fs.readFileSync(path.join(FIX, "saved-bumper-2026-11-22.json"), "utf8"));
  const H = "#cfg=" + b64e(JSON.stringify(saved));

  console.log("1. Set tags: the fresh page, the fixtures and the reference bumper link keep v0.5.3's set tag (the bumper is out of the set)");
  const fixtures = fs.readdirSync(FIX).filter(f => f.endsWith(".cfg"));
  for (const [name, h] of [["fresh page", ""], ["the reference bumper link", H]].concat(fixtures.map(f => [f, "#cfg=" + fs.readFileSync(path.join(FIX, f), "utf8").trim()]))) {
    const a = await GO.oracleAsync(h, async () => { await open(OLD + h); await settle(); return await page.evaluate(() => Shell._test.tag()); }); // v0.28.0 (D15): the old page's side is stored once (tests/golden.js)
    await open(DIST + h); await settle(); const b = await page.evaluate(() => Shell._test.tag());
    ok(a === b, `${name}: set tag ${a} / ${b}`);
  }

  console.log("2. the reference link: the hook hole is bored to match, the Frame rails fieldset");
  await open(DIST + H); await settle();
  ok(await page.evaluate(() => Shell._test.getTab()) === "bumper", "opens on the Bumper tab");
  { const fs2 = await page.evaluate(() => [...document.querySelectorAll("#bp-pbody fieldset")].slice(0, 3).map(f => f.dataset.fs + (f.classList.contains("collapsed") ? "-" : "+")));
    /* v0.7.0: the measured mount sections are grouped at the bottom; the body style follows Frame rails */ ok(fs2.join(" ") === "bumper+ width+ style+", `Frame rails is second and open (${fs2.join(" ")})`); }
  ok(/Frame rails/.test(await text("bp-fs_width")), "the fieldset is called Frame rails");
  ok(await cur(() => BumperApp.current().S.info.bores.full.join()) === "Hook", "the hook hole is bored in the bosses");
  ok(/bored/.test(await page.evaluate(() => [...document.querySelectorAll("#bp-holeTbl tr")].find(r => r.cells[0].textContent === "Hook").textContent)), "hole table: Hook · bored");
  ok(/B1/.test(await page.evaluate(() => [...document.querySelectorAll("#bp-holeTbl tr")].find(r => r.cells[0].textContent === "B1").textContent)) && /anchor · bored/.test(await text("bp-holeTbl")), "hole table: anchors · bored");
  ok(/Screws \(\+2 opt\)/.test(await page.evaluate(() => document.querySelector("#bp-tScrew .k").textContent)), "Screws tile: + 2 optional screws (in its label)");
  ok(BumperBOM(await page.evaluate(() => BumperApp.bomLines().join("\n"))), "BOM: the optional screws through the hook holes");
  function BumperBOM(t) { return /Optional: 2 × M3×10–12 through Hook/.test(t); }
  ok(/^frame 75 · /.test(await page.evaluate(() => document.querySelector("#bp-fs_bumper .fsSum").textContent)), "the Bumper summary starts with the frame width");
  ok(/Mounts 75 apart \(inside faces\) · 80\.6 across the plates · a body's straight centre needs 82\.6 or more/.test(await text("bp-widthInfo")), "width readout");
  ok(await shown("bp-hookFixB"), "the body covers the hook: Remove the hook ear offered in the Body fieldset");
  { const names = await text("bp-fileNames"); ok(/_bumperbody_fw75_bf180x28_top33_sw22_k6\.stl/.test(names) && /_bumpermount_66\.8x26\.8x2\.8_b2_hook_x2\.stl/.test(names), "file names: fw75 on the body, hook on the mounts"); }

  console.log("3. The body-panel gap");
  await setVal("bp-bfGapOn", true); await settle();
  { const g = await text("bp-gapInfo"); ok(/Gap x 12\.00–15\.00 \(3 wide\), floor 11\.00 above B1 \(22\.00 deep\), bridge 6\.00/.test(g) && /closing at ±87\.43/.test(g), `readout: ${g}`); }
  ok(await page.evaluate(() => { const g = Shell._test.vp().groups.x_bumper; const m = g.children.find(c => c.userData.part === "gapGhost"); return !!m && m.visible && m.material.transparent; }), "the panel slot ghost shows (see-through)");
  ok(/_gp3\.stl/.test(await text("bp-fileNames")), "gp3 token");
  ok(/Body-panel gap: 3 wide behind the body, floor 11 above B1 \(22 deep\)/.test(await page.evaluate(() => BumperApp.bomLines().join("\n"))), "BOM line");
  ok(await cur(() => BumperApp.current().S.parts[0].watertight), "the body is closed");
  await setVal("bp-gapShow", false); await settle();
  ok(await page.evaluate(() => !Shell._test.vp().groups.x_bumper.children.some(c => c.userData.part === "gapGhost")), "Show the panel slot off hides the ghost");
  await setVal("bp-gapShow", true); await settle();
  await setVal("bp-bfGapW", 9, "input"); await settle();
  ok(/runs into the mount plate/.test(await text("bp-note")) && await shown("bp-gapRoom"), "a 9 mm gap runs into the plate: the error and Make room");
  await click("bp-gapRoom"); await settle();
  ok(await cur(() => +BumperApp.readP().bfX) === 16.5 && !/bad/.test(await page.evaluate(() => document.getElementById("bp-note").className)), "Make room moves the back face to 16.5 and clears it");
  await page.click("#bp-ioMsg a, #bp-ioMsg button").catch(() => {}); await settle();
  ok(await cur(() => +BumperApp.readP().bfX) === 15, "Undo puts the back face back");
  await setVal("bp-bfGapW", 3, "input"); await setVal("bp-bfGapZ", "4", "input"); await settle();
  ok(/can't go below 11/.test(await page.evaluate(() => document.getElementById("bp-note").title)) && await shown("bp-gapAuto"), "a typed floor under Auto is held at Auto; the Auto button shows");
  await click("bp-gapAuto"); await settle(); ok(await cur(() => BumperApp.readP().bfGapZ) === "", "Auto floor clears the typed floor");
  await page.screenshot({ path: path.join(OUT, "v054_bumper_gap.png") });

  console.log("4. Recovery hook: Remove the hook ear (Body fix), None, Hole only, the templates");
  { const s = await svg(); ok((s.match(/<circle /g) || []).length === 3, `SVG with the ear: B1, B2, the hook (${(s.match(/<circle /g) || []).length} circles)`); }
  await click("bp-hookNoneB"); await settle();
  ok(await cur(() => { const c = BumperApp.current(); return c.BM.hookOff && !c.core.BM.ear; }), "Remove the hook ear: no ear, no hook");
  ok(await page.evaluate(() => document.getElementById("bp-hookMode").value) === "none" && !(await page.evaluate(() => [...document.querySelectorAll("#bp-holeTbl tr")].some(r => r.cells[0].textContent === "Hook"))), "the select reads None; no Hook row");
  { const s = await svg(); ok((s.match(/<circle /g) || []).length === 2, "SVG with None: no hook circle"); }
  ok(/_b2_nohook_x2\.stl/.test(await text("bp-fileNames")), "nohook token");
  { const g = await text("bp-gapInfo"); ok(/floor 11\.00/.test(g), "the gap's floor is held by the bridge"); }
  ok(!(await cur(() => BumperApp.current().S.info.bores.full.length)), "no hook bore without a hook");
  ok(await page.evaluate(() => document.getElementById("bp-bpHookX").disabled), "the hook rows are greyed for None");
  await page.click("#bp-ioMsg a, #bp-ioMsg button").catch(() => {}); await settle();
  ok(await page.evaluate(() => document.getElementById("bp-hookMode").value) === "ear", "Undo brings the ear back");
  await setVal("bp-hookMode", "hole"); await settle();
  ok(/_b2_hookhole_x2\.stl/.test(await text("bp-fileNames")) && await shown("bp-hookFixA"), "Hole only with the hole outside the plate: hookhole token, the Remove fix offered");
  { const s = await svg(); ok((s.match(/<circle /g) || []).length === 2, "Hole only, the hole outside the plate: the template leaves it out (no loose disc)"); }
  await click("bp-hookNoneA"); await settle();
  ok(await page.evaluate(() => document.getElementById("bp-hookMode").value) === "none", "Remove the hook (None) from Rail fixing & hook");
  // a quick build leaves the hook as it is
  await page.selectOption("#bp-quick", "plate"); await page.click("#bp-quickGo"); await settle();
  ok(await cur(() => BumperApp.readP().bpHookOn) === false, "a body quick build keeps the hook removed");
  await setVal("bp-hookMode", "ear"); await settle();
  await page.selectOption("#bp-quick", "stubby"); await page.click("#bp-quickGo"); await settle();
  ok(await cur(() => BumperApp.readP().bpHookOn) === false, "v0.9.0: a body quick build removes the hook (was decision 2: kept it)");

  console.log("5. Frame rails: presets, follow the skid, the centre follows the width");
  await page.selectOption("#bp-railPreset", "79"); await settle();
  ok(await cur(() => BumperApp.current().L) === 79, "preset flat-plate 73 · 3 → 79");
  await page.selectOption("#bp-railPreset", "77"); await settle();
  ok(await cur(() => BumperApp.current().L) === 77 && await page.evaluate(() => document.getElementById("bp-railPreset").value) === "77", "preset 71 · 3 → 77, and the picker shows it");
  await page.selectOption("#bp-railPreset", "skid"); await settle();
  { const rw = await page.evaluate(() => { const s = SkidApp.current().P; return s.widY + 2 * s.railThk; }); ok(Math.abs(await cur(() => BumperApp.current().L) - rw) < 1e-6, `Same as the Skid tab → ${rw}`); }
  await setVal("bp-followSkid", true); await settle();
  ok(await cur(() => BumperApp.readP().bbLenMode) === "rail" && await page.evaluate(() => document.getElementById("bp-bbFrameW").disabled) && /Following the Skid tab/.test(await text("bp-followNote")), "Follow the Skid tab's rails: greyed width, the note");
  await setVal("bp-followSkid", false); await setVal("bp-bbFrameW", 95, "input"); await settle();
  ok(/narrower than the mounts/.test(await text("bp-note")) && await shown("bp-bodyWiden"), "a 95 frame under the stubby centre: the error and Widen the centre");
  await click("bp-bodyWiden"); await settle();
  ok(!/bad/.test(await page.evaluate(() => document.getElementById("bp-note").className)) && await cur(() => +BumperApp.readP().bfWc) === 113, "Widen the centre fixes it (113)");
  await page.selectOption("#bp-quick", "stubby"); await page.click("#bp-quickGo"); await settle();
  ok(await cur(() => +BumperApp.readP().bfWc) === 104.6 && !/bad/.test(await page.evaluate(() => document.getElementById("bp-note").className)), "the stubby quick build at a 95 frame opens with its centre at 104.6, no error");
  await setVal("bp-bbFrameW", 75, "input"); await settle();
  // an older link with a typed bar length shows the legacy row and the button
  await setVal("bp-bbLenMode", "typed"); await settle();
  ok(await shown("bp-typedRow") && await shown("bp-useFrame"), "typed bar length (older links): the row and Use the frame width");
  await click("bp-useFrame"); await settle(); ok(await cur(() => BumperApp.readP().bbLenMode) === "frame" && !(await shown("bp-typedRow")), "Use the frame width instead");

  console.log("6. The Front view, the link round trip");
  await page.click('#bp-viewSw button[data-v="front"]'); await settle();
  ok(/Front/.test(await text("bp-planCap")), "Front view drawn");
  { const n = await page.evaluate(() => { const c = document.getElementById("bp-planCv"), g = c.getContext("2d"), d = g.getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 120 && d[i + 1] < 120) k++; return k; });
    ok(n > 200, `the body fills the Front view (${n} reddish pixels)`); }
  await setVal("bp-bfGapOn", true); await setVal("bp-hookMode", "none"); await settle();
  const st = await page.evaluate(() => JSON.stringify(BumperApp.designState()));
  ok(/"bpHookOn":false/.test(st) && /"bfGapOn":true/.test(st), "the design state carries bpHookOn and the gap");
  const hash = await page.evaluate(() => location.hash); await open(DIST + hash); await settle();
  ok(await page.evaluate(() => JSON.stringify(BumperApp.designState())) === st && await page.evaluate(() => document.getElementById("bp-hookMode").value) === "none", "link round trip keeps them");
  await page.screenshot({ path: path.join(OUT, "v054_bumper_front.png") });

  ok(!errors.length, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  console.log("  golden (old page): " + GO.stats()); GO.finish(fails);
  console.log(`\n${passes} passed, ${fails} failed`);
  await ctx.close(); await browser.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
