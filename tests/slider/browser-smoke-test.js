#!/usr/bin/env node
/*
 * Headless-browser smoke test for app2.html (Tapered Rail Slider Designer).
 *
 * Complements run-tests.js: that harness tests the pure geometry functions
 * directly (no DOM). This script instead loads the real app2.html in a
 * headless Chromium via Playwright and drives the actual UI controls, to
 * catch the class of bug run-tests.js can't see -- a removed HTML row a
 * script still references, a grey-out rule pointed at the wrong id, an
 * event listener wired to an element that no longer exists, and so on.
 *
 * Requires Playwright with a Chromium build available:
 *   npm install playwright
 *   npx playwright install chromium   (skip if a system Chromium is already
 *                                       configured via PLAYWRIGHT_BROWSERS_PATH
 *                                       or PW_EXECUTABLE_PATH below)
 *
 * Run with:  node tests/browser-smoke-test.js
 * Exits non-zero if any page error/console error occurs, or the sanity
 * assertions below fail.
 */
"use strict";
const path = require("path");
const fs = require("fs");

async function main() {
  const { chromium } = require("playwright");
  const launchOpts = {};
  if (process.env.PW_EXECUTABLE_PATH) launchOpts.executablePath = process.env.PW_EXECUTABLE_PATH;

  const browser = await chromium.launch(launchOpts);
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    // Google Fonts preconnect is blocked in locked-down sandboxes and is a
    // pre-existing, cosmetic, network-only condition unrelated to the app
    // itself (see environment-setup-notes.md in the project docs) -- not a
    // real failure.
    if (text.includes("fonts.googleapis") || text.includes("ERR_TUNNEL_CONNECTION_FAILED")) return;
    errors.push("console.error: " + text);
  });

  const htmlPath = path.join(__dirname, "..", "tapered_rail_slider_designer.html");
  await page.goto("file://" + htmlPath, { waitUntil: "load", timeout: 30000 });
  await page.waitForTimeout(800);

  function assert(cond, msg) {
    if (!cond) throw new Error("SMOKE TEST FAILED: " + msg);
  }

  // Sections collapse by default now (see remove-length-warning-and-
  // scenario-greyout.md §7). Anything this test drives has to be expanded
  // first, exactly as a user would.
  async function expand(sectionId) {
    await page.evaluate((id) => {
      const fs = document.getElementById(id);
      if (fs && fs.classList.contains("collapsed")) fs.querySelector(".secbtn").click();
    }, sectionId);
    await page.waitForTimeout(60);
  }

  // 1. Page loaded with Three.js vendored inline (no network dependency)
  const three = await page.evaluate(() => ({
    hasThree: typeof window.THREE !== "undefined",
    revision: window.THREE ? window.THREE.REVISION : null,
    hasCanvas: !!document.querySelector("#view canvas"),
  }));
  assert(three.hasThree && three.revision === "128", "Three.js r128 did not load");
  assert(three.hasCanvas, "3D preview canvas did not render");

  // 2. The style selector and every other-style-only field are gone
  const goneIds = ["style", "styleHint", "plateThickness", "tubeDiameter", "profileRise",
    "teardropRadius", "doubleTubeGap", "wingLength", "desiredAngle",
    "archPadThickness", "archSpanThickness", "archPadRadius", "archBlendSharpness",
    "taperEnds", "taperLength", "padEnabled", "padExtra", "padLength"];
  const stillPresent = await page.evaluate((ids) => ids.filter((id) => !!document.getElementById(id)), goneIds);
  assert(stillPresent.length === 0, "removed fields still present in DOM: " + stillPresent.join(", "));

  // 3. Tapered-rail + frame-mount tab fields are present and enabled
  const keptEnabled = await page.evaluate(() => {
    const ids = ["thicknessFront", "thicknessRear", "thicknessPeak", "taperPeakPosition",
      "taperSharpness", "thicknessOutboard", "thicknessInboard", "mountTabEnabled",
      "mountTabAngle", "bracketEnabled", "bossOD"];
    return ids.map((id) => {
      const el = document.getElementById(id);
      return { id, exists: !!el, disabled: el ? el.disabled : null };
    });
  });
  for (const f of keptEnabled) {
    assert(f.exists, `expected field #${f.id} to exist`);
  }
  assert(!keptEnabled.find((f) => f.id === "thicknessFront").disabled, "thicknessFront should be enabled (only style)");

  // 4. Frame-mount tab is on by default and the note reflects a sane build
  const initial = await page.evaluate(() => ({
    tabChecked: document.getElementById("mountTabEnabled").checked,
    note: document.getElementById("note").textContent,
    noteClass: document.getElementById("note").className,
  }));
  assert(initial.tabChecked === true, "frame-mount tab should be ON by default in App2");
  assert(!/undefined|NaN/.test(initial.note), "status note contains undefined/NaN: " + initial.note);

  // 5. Reset button works and produces the 4-mount tapered-rail + tab default
  await page.click("#reset");
  await page.waitForTimeout(300);
  const afterReset = await page.evaluate(() => ({
    note: document.getElementById("note").textContent,
    mMass: document.getElementById("mMass").textContent,
  }));
  assert(afterReset.mMass !== "—" && afterReset.mMass !== "", "mass estimate missing after reset");

  // 6. Export STL (pair) produces a real, sized file
  const dlPromise = page.waitForEvent("download");
  await page.click("#dl");
  const download = await dlPromise;
  const dlPath = await download.path();
  const size = dlPath ? fs.statSync(dlPath).size : 0;
  assert(size > 1000, "exported STL is suspiciously small/empty: " + size + " bytes");
  assert(/^taperedrail_frametab_/.test(download.suggestedFilename()), "unexpected STL filename: " + download.suggestedFilename());

  // 7. Save-link (URL hash) round-trips on a fresh navigation
  await expand("secTab");
  await page.selectOption("#wallPosition", "outboard");
  await page.click("#saveLink");
  await page.waitForTimeout(200);
  const hashedUrl = await page.evaluate(() => location.href);
  await page.goto(hashedUrl, { waitUntil: "load" });
  await page.waitForTimeout(500);
  const restored = await page.evaluate(() => document.getElementById("wallPosition").value);
  assert(restored === "outboard", "URL-hash save/restore did not round-trip wallPosition");

  // 8. Defaults (§5): body mount holes OFF, slider width 38, chassis
  //    geometry section collapsed and locked, and the note is advisory-only.
  await page.goto("file://" + htmlPath, { waitUntil: "load" });
  await page.waitForTimeout(700);
  const defaults = await page.evaluate(() => ({
    bodyHoles: document.getElementById("bodyMountHolesEnabled").checked,
    width: document.getElementById("sliderWidth").value,
    geoOn: document.getElementById("chassisGeoEnabled").checked,
    geoCollapsed: document.getElementById("secChassis").classList.contains("collapsed"),
    chassisDisabled: document.getElementById("chassisWidth").disabled,
    noteClass: document.getElementById("note").className,
    note: document.getElementById("note").textContent,
  }));
  assert(defaults.bodyHoles === false, "body mount holes should default OFF");
  assert(defaults.width === "38", "slider width should default to 38, got " + defaults.width);
  assert(defaults.geoOn === false, "chassis geometry should default to locked");
  assert(defaults.geoCollapsed, "chassis geometry section should start collapsed");
  assert(defaults.chassisDisabled, "chassis width should be disabled while the section is locked");
  assert(defaults.noteClass !== "bad", "default page load should not show a blocking note: " + defaults.note);

  // 9. §3: deleting every mounting point must NOT kill the preview
  await expand("secPlacement");
  await page.evaluate(() => { document.getElementById("bodyMountHolesEnabled").checked = true; });
  await page.evaluate(() => document.getElementById("bodyMountHolesEnabled").dispatchEvent(new Event("change", { bubbles: true })));
  await page.waitForTimeout(300);
  const nMounts = await page.evaluate(() => document.querySelectorAll("#mountList .mountDel").length);
  assert(nMounts > 0, "expected mounting points to delete");
  for (let i = 0; i < nMounts; i++) {
    await page.evaluate(() => { const b = document.querySelector("#mountList .mountDel"); if (b) b.click(); });
    await page.waitForTimeout(120);
  }
  const emptied = await page.evaluate(() => ({
    rows: document.querySelectorAll("#mountList .mountDel").length,
    noteClass: document.getElementById("note").className,
    note: document.getElementById("note").textContent,
    tris: document.getElementById("mTri").textContent,
    dlDisabled: document.getElementById("dl").disabled,
  }));
  assert(emptied.rows === 0, "mount list should be empty");
  assert(emptied.noteClass !== "bad", "an empty mount list must not block the build: " + emptied.note);
  assert(/warn/.test(emptied.noteClass), "an empty mount list with holes on should warn: " + emptied.note);
  assert(parseInt(emptied.tris.replace(/,/g, ""), 10) > 0, "preview mesh vanished with an empty mount list");
  assert(!emptied.dlDisabled, "export should stay available with an empty mount list");

  // 10. §2: gating invariant -- a row is only dimmed when every control in
  //     it really is disabled, and Through-body shuts the tab section down.
  await expand("secFrameMount");
  await page.selectOption("#frameMountStyle", "integrated");
  await page.waitForTimeout(400);
  const gated = await page.evaluate(() => {
    const bad = [];
    for (const row of document.querySelectorAll("#pbody .row")) {
      if (!row.classList.contains("off")) continue;
      const gate = row.dataset.gate;
      const els = gate ? gate.split(/\s+/).map((id) => document.getElementById(id))
                       : [...row.querySelectorAll("input,select,textarea")];
      if (!(els.length && els.every((el) => el && el.disabled))) bad.push(row.textContent.trim().slice(0, 40));
    }
    return {
      bad,
      tabSectionOff: document.getElementById("secTab").classList.contains("off"),
      tabToggleDisabled: document.getElementById("mountTabEnabled").disabled,
      anyOff: document.querySelectorAll("#pbody .row.off").length,
    };
  });
  assert(gated.bad.length === 0, "rows dimmed without every control disabled: " + gated.bad.join(" | "));
  assert(gated.anyOff > 0, "expected some rows to be dimmed under Through-body");
  assert(gated.tabToggleDisabled, "tab master toggle should be disabled under Through-body");
  assert(gated.tabSectionOff, "the whole frame-mount-tab section should read as off under Through-body");

  // 11. §4: locking/unlocking the chassis section never moves the part
  await page.goto("file://" + htmlPath, { waitUntil: "load" });
  await page.waitForTimeout(700);
  const massLocked = await page.evaluate(() => document.getElementById("mMass").textContent);
  await page.evaluate(() => { const c = document.getElementById("chassisGeoEnabled"); c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); });
  await page.waitForTimeout(300);
  const unlocked = await page.evaluate(() => ({
    mass: document.getElementById("mMass").textContent,
    chassisDisabled: document.getElementById("chassisWidth").disabled,
    bodyWidthDisabled: document.getElementById("bodyWidth").disabled,
    expanded: !document.getElementById("secChassis").classList.contains("collapsed"),
    wheelbaseDisabled: document.getElementById("wheelbase").disabled,
  }));
  assert(unlocked.mass === massLocked, "unlocking chassis geometry changed the part");
  assert(!unlocked.chassisDisabled, "chassis width should be editable once unlocked (chassis fit)");
  assert(unlocked.bodyWidthDisabled, "body width should stay dimmed in chassis fit mode");
  assert(!unlocked.wheelbaseDisabled, "reference fields should be editable once unlocked");
  assert(unlocked.expanded, "ticking the master toggle should expand its section");

  // 12. §7: collapse state round-trips through the URL hash
  await page.evaluate(() => document.getElementById("secPlacement").querySelector(".secbtn").click());
  await page.waitForTimeout(100);
  await page.click("#saveLink");
  await page.waitForTimeout(250);
  const url2 = await page.evaluate(() => location.href);
  await page.goto(url2, { waitUntil: "load" });
  await page.waitForTimeout(600);
  const collapseRestored = await page.evaluate(() => ({
    placement: document.getElementById("secPlacement").classList.contains("collapsed"),
    aria: document.getElementById("secPlacement").querySelector(".secbtn").getAttribute("aria-expanded"),
  }));
  assert(collapseRestored.placement === true, "collapsed state did not round-trip through the hash");
  assert(collapseRestored.aria === "false", "aria-expanded not kept in step with the collapsed class");

  // 13. End shape (flat approach cut) and per-bolt frame mount heights
  await page.goto("file://" + htmlPath, { waitUntil: "load" });
  await page.waitForTimeout(700);
  const setVal = async (id, v, ev) => page.evaluate(([id, v, ev]) => {
    const el = document.getElementById(id);
    if (el.type === "checkbox") el.checked = v; else el.value = v;
    el.dispatchEvent(new Event(ev || "input", { bubbles: true }));
  }, [id, v, ev]);

  await expand("secEndShape");
  const endDefaults = await page.evaluate(() => ({
    on: document.getElementById("endShapeEnabled").checked,
    angleDisabled: document.getElementById("endCutAngleFront").disabled,
    sum: document.getElementById("secEndShape").querySelector(".secsum").textContent,
  }));
  assert(endDefaults.on === false, "end shaping should default off");
  assert(endDefaults.angleDisabled, "end shape controls should be dimmed while the master is off");
  assert(endDefaults.sum === "off", "collapsed summary should read off");

  const massBefore = await page.evaluate(() => document.getElementById("mMass").textContent);
  await setVal("endShapeEnabled", true, "change");
  await page.waitForTimeout(200);
  await setVal("endCutAngleFront", 14);
  await page.waitForTimeout(500);
  const cut = await page.evaluate(() => ({
    sum: document.getElementById("secEndShape").querySelector(".secsum").textContent,
    hint: document.getElementById("endCutHint").textContent,
    noteClass: document.getElementById("note").className,
    rearDisabled: document.getElementById("endCutAngleRear").disabled,
  }));
  assert(/14/.test(cut.sum), "summary should report the cut angle: " + cut.sum);
  assert(/reaches/.test(cut.hint), "hint should report how far the ramp reaches: " + cut.hint);
  assert(cut.noteClass !== "bad", "an end cut must never block the build");
  assert(cut.rearDisabled, "rear controls should stay dimmed while Mirror ends is on");

  await setVal("endCutTipFront", 0);
  await page.waitForTimeout(400);
  const feather = await page.evaluate(() => ({ cls: document.getElementById("note").className, note: document.getElementById("note").textContent }));
  assert(feather.cls === "warn" && /feather edge/.test(feather.note), "a zero tip height should warn, not block: " + feather.note);

  await setVal("endShapeEnabled", false, "change");
  await page.waitForTimeout(500);
  const massAfter = await page.evaluate(() => document.getElementById("mMass").textContent);
  assert(massAfter === massBefore, "turning end shaping off should restore the original part");

  // per-bolt heights, through-body
  await expand("secFrameMount");
  await page.selectOption("#frameMountStyle", "integrated");
  await page.waitForTimeout(500);
  const boltRows = () => page.evaluate(() => [...document.querySelectorAll("#intMountList .mountRow")].map((r) => ({
    x: r.querySelector(".pos").value,
    h: r.querySelector(".ovr").value,
    placeholder: r.querySelector(".ovr").placeholder,
    resolved: r.querySelector(".res").textContent,
    warn: r.querySelector(".res").classList.contains("warn"),
  })));
  const before = await boltRows();
  assert(before.length >= 2, "expected frame bolts by default");
  assert(before.every((r) => r.h === ""), "per-bolt heights should start blank (inheriting)");
  assert(before.every((r) => r.placeholder === r.resolved), "a blank row should resolve to the default height");

  await page.evaluate(() => {
    const o = document.querySelectorAll("#intMountList .ovr")[0];
    o.value = "4"; o.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.waitForTimeout(500);
  const after = await boltRows();
  assert(after[0].resolved === "4.0", "first bolt should resolve to its own height, got " + after[0].resolved);
  assert(after[1].resolved === before[1].resolved, "setting one bolt's height moved another");

  // an impossible height clamps, flags the row, and names that bolt in the note
  await page.evaluate(() => {
    const o = document.querySelectorAll("#intMountList .ovr")[0];
    o.value = "30"; o.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.waitForTimeout(500);
  const clamped = await boltRows();
  const clampNote = await page.evaluate(() => document.getElementById("note").textContent);
  assert(clamped[0].warn, "a clamped bolt should be flagged on its own row");
  assert(/30.0mm high \(this bolt's own height\)/.test(clampNote), "note should name the bolt's own requested height: " + clampNote);

  // Reset h blanks every override
  await page.click("#clearIntHeights");
  await page.waitForTimeout(500);
  const reset = await boltRows();
  assert(reset.every((r) => r.h === ""), "Reset h should blank every per-bolt height");

  // overrides survive the URL hash
  await page.evaluate(() => {
    const o = document.querySelectorAll("#intMountList .ovr")[1];
    o.value = "5.5"; o.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.waitForTimeout(400);
  await page.click("#saveLink");
  await page.waitForTimeout(300);
  const boltUrl = await page.evaluate(() => location.href);
  await page.goto(boltUrl, { waitUntil: "load" });
  await page.waitForTimeout(700);
  const restoredBolts = await boltRows();
  assert(restoredBolts[1].h === "5.5", "per-bolt height did not round-trip through the hash: " + JSON.stringify(restoredBolts));

  // per-hole insets on the standoff tab
  await page.selectOption("#frameMountStyle", "tab");
  await page.waitForTimeout(300);
  await expand("secTab");
  await page.click("#addTabMount");
  await page.waitForTimeout(200);
  await page.click("#addTabMount");
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const o = document.querySelectorAll("#tabMountList .ovr")[0];
    o.value = "12"; o.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.waitForTimeout(600);
  const tabRows = await page.evaluate(() => [...document.querySelectorAll("#tabMountList .mountRow")].map((r) => ({
    h: r.querySelector(".ovr").value, res: r.querySelector(".res").textContent })));
  assert(tabRows[0].res === "12.0", "tab hole should take its own inset, got " + tabRows[0].res);
  assert(tabRows[1].h === "" && tabRows[1].res !== "12.0", "the other tab hole should still inherit");
  const tabNote = await page.evaluate(() => document.getElementById("note").className);
  assert(tabNote !== "bad", "per-hole tab insets must not break the build");

  // the combination that used to throw inside the tab's hole cut
  await page.evaluate(() => {
    const s = (id, v) => { const el = document.getElementById(id);
      if (el.type === "checkbox") el.checked = v; else el.value = v;
      el.dispatchEvent(new Event(el.type === "checkbox" ? "change" : "input", { bubbles: true })); };
    s("mountTabHoleInset", 4); s("mountTabDropZ", 12); s("mountTabBridgeGap", true);
    s("mountTabTopTilt", 6); s("mountTabBottomTilt", -4);
  });
  await page.waitForTimeout(900);
  const survived = await page.evaluate(() => ({
    note: document.getElementById("note").textContent,
    tris: document.getElementById("mTri").textContent,
  }));
  assert(!/Build error/.test(survived.note), "tilted+dropped tab with a near-edge hole threw: " + survived.note);
  assert(parseInt(survived.tris.replace(/,/g, ""), 10) > 0, "no mesh after the previously-throwing combination");

  // ---- lip auto-clear defaults OFF; greyed-out checkbox never cuts ----
  await page.goto("file://" + htmlPath, { waitUntil: "load" });
  await page.waitForTimeout(800);
  const lipDefault = await page.evaluate(() => document.getElementById("lipAutoClearHoles").checked);
  assert(lipDefault === false, "Auto-clear mounting holes must default to unchecked (a new lip has no cutouts)");

  // ---- lip angle / front & rear heights (lip-angle-adjustment.md) ----
  await page.goto("file://" + htmlPath, { waitUntil: "load" });
  await page.waitForTimeout(800);
  await expand("secLip");
  const setC = (id, v) => page.evaluate(([id, v]) => { const el = document.getElementById(id);
    if (el.type === "checkbox") el.checked = v; else el.value = v;
    el.dispatchEvent(new Event(el.tagName === "SELECT" || el.type === "checkbox" ? "change" : "input", { bubbles: true })); }, [id, v]);
  const lipState = () => page.evaluate(() => {
    const d = (id) => document.getElementById(id).disabled;
    return { mode: document.getElementById("lipAngleMode").value,
      angleDis: d("lipAngle"), pivotDis: d("lipPivot"), pivotXDis: d("lipPivotX"), hDis: d("lipHeight"),
      fDis: d("lipHeightFront"), rDis: d("lipHeightRear"),
      f: +document.getElementById("lipHeightFront").value, r: +document.getElementById("lipHeightRear").value,
      angle: +document.getElementById("lipAngle").value,
      hint: document.getElementById("lipAngleHint").textContent, lbl: document.getElementById("lipHeightLbl").textContent,
      note: document.getElementById("note").textContent, noteCls: document.getElementById("note").className,
      sum: document.querySelector("#secLip .secsum").textContent };
  });
  let ls = await lipState();
  assert(ls.angleDis && ls.fDis && ls.pivotDis, "lip angle controls should be disabled while the lip is off");
  await setC("lipEnabled", true); await page.waitForTimeout(200);
  ls = await lipState();
  assert(ls.mode === "angle" && !ls.angleDis && !ls.hDis, "angle mode should be live with the lip on");
  assert(ls.pivotDis, "pivot has no effect at 0° and must be greyed out");
  assert(ls.fDis && ls.rDis, "front/rear heights should be greyed out in angle mode");
  assert(/Level/.test(ls.hint), "level lip hint missing: " + ls.hint);
  await setC("lipHeight", 8); await setC("lipAngle", 2); await page.waitForTimeout(200);
  ls = await lipState();
  assert(!ls.pivotDis && ls.pivotXDis, "pivot live at ≠0°, custom x only for Custom");
  assert(ls.lbl === "Lip height (at pivot)", "lip height label should say it is the pivot height");
  assert(/Front 4\.0 mm · Rear 12\.0 mm/.test(ls.hint), "readout wrong for 8mm @ +2° centre: " + ls.hint);
  assert(/4\.0→12\.0 mm/.test(ls.sum), "section summary should show the slope: " + ls.sum);
  await setC("lipPivot", "custom"); await page.waitForTimeout(150);
  assert(!(await lipState()).pivotXDis, "custom pivot should enable Pivot position");
  await setC("lipPivot", "center"); await page.waitForTimeout(150);
  // switching to heights mode keeps the current shape
  await setC("lipAngleMode", "heights"); await page.waitForTimeout(250);
  ls = await lipState();
  assert(ls.f === 4 && ls.r === 12, `heights mode should seed from the angle (got ${ls.f}/${ls.r})`);
  assert(ls.angleDis && ls.hDis && ls.pivotDis && !ls.fDis && !ls.rDis, "heights mode gating wrong");
  await setC("lipHeightFront", 3); await setC("lipHeightRear", 9); await page.waitForTimeout(250);
  ls = await lipState();
  assert(/Front 3\.0 mm · Rear 9\.0 mm/.test(ls.hint) && /\+1\.49°/.test(ls.hint), "heights readout wrong: " + ls.hint);
  // round-trip through the saved link
  await page.click("#saveLink"); await page.waitForTimeout(250);
  const lipUrl = await page.evaluate(() => location.href);
  await page.goto("about:blank"); await page.goto(lipUrl, { waitUntil: "load" }); await page.waitForTimeout(800);
  ls = await lipState();
  assert(ls.mode === "heights" && ls.f === 3 && ls.r === 9, `lip heights did not survive the saved link (${ls.mode} ${ls.f}/${ls.r})`);
  // back to angle mode: seeds a centre-pivot angle
  await setC("lipAngleMode", "angle"); await page.waitForTimeout(250);
  ls = await lipState();
  assert(Math.abs(ls.angle - 1.5) < 1e-9, "angle mode should seed ≈ +1.5° from 3→9mm, got " + ls.angle);
  // a steep angle hits the 1mm floor: warn, never bad, and never a build error
  await setC("lipHeight", 5); await setC("lipAngle", 15); await setC("lipPivot", "rear"); await page.waitForTimeout(300);
  ls = await lipState();
  assert(ls.noteCls !== "bad" && !/Build error/.test(ls.note), "steep lip angle broke the build: " + ls.note);
  assert(/bottoms the lip out at 1 mm/.test(ls.note) && ls.noteCls === "warn", "clamp warning missing: " + ls.note);
  assert(/\(limit\)/.test(ls.hint), "clamped end should be flagged in the readout: " + ls.hint);
  // reset puts everything back level
  await page.click("#reset"); await page.waitForTimeout(300);
  ls = await lipState();
  assert(ls.mode === "angle" && ls.angle === 0, "reset should restore a level lip");

  // ---- left panel scrolls vertically only, every section expanded ----
  for (const vw of [1400, 1100, 950]) {
    await page.setViewportSize({ width: vw, height: 900 });
    for (const mode of ["modeBasicBtn", "modeAdvBtn"]) {
      await page.evaluate((m) => { const b = document.getElementById(m); if (b) b.click(); }, mode);
      await page.evaluate(() => document.querySelectorAll("#pbody fieldset.collapsed .secbtn").forEach((b) => b.click()));
      for (const fm of ["tab", "integrated"]) {
        await page.evaluate((v) => { const el = document.getElementById("frameMountStyle"); el.value = v;
          el.dispatchEvent(new Event("change", { bubbles: true })); }, fm);
        await page.waitForTimeout(300);
        const w = await page.evaluate(() => { const pb = document.getElementById("pbody"); return [pb.scrollWidth, pb.clientWidth]; });
        assert(w[0] <= w[1], `left panel overflows sideways at ${vw}px / ${mode} / ${fm}: scrollWidth ${w[0]} > clientWidth ${w[1]}`);
      }
    }
  }
  await page.setViewportSize({ width: 1400, height: 900 });

  await browser.close();

  if (errors.length) {
    console.log("ERRORS:\n" + errors.join("\n"));
    console.log("FAILED: " + errors.length + " page/console error(s)");
    process.exit(1);
  }
  console.log("All browser smoke checks passed, zero page/console errors.");
  process.exit(0);
}

main().catch((e) => {
  console.error("FATAL:", e.message || e);
  process.exit(2);
});
