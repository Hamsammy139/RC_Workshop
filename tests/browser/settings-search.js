#!/usr/bin/env node
/*
 * v0.55.0: the settings search at the top of every tab (src/shell/search.js). On every tab, in Basic and in Advanced: every
 * control in the panel is found, going to it shows it, and for a setting that another one hides, the change the search names
 * really shows it. Then the box itself: typing, the keys, the list, and that searching never touches the design.
 */
"use strict";
const path = require("path"), ROOT = path.join(__dirname, "..", ".."), C = require("../check.js")(), ok = C.ok;
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const TABS = ["skid", "slider", "bumper", "rearBumper", "flatbed", "bodyKit", "bodyMount", "railSaddle", "batteryTray", "standoff", "links", "geometry", "weight", "gear", "gearing", "accessories", "plate", "assembly"];
// settings no single change shows: they need a skid in the set, a frame with numbered holes, an imported file or an open box
const NO_GATE = /^(sl-(railSpacing|switchSkid|matchHoles)|rb-rkKeep|ge-(codeBox|importBox)|as-partAdaptor|ac-f-mount_thickenScope|fb-f-shk-hole)$/;
(async () => {
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch(), errors = [];
  const open = async (mode, tab) => {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } }); await offline(ctx, { keepFolds: false, theme: null });
    await ctx.addInitScript(m => { try { if (!localStorage.getItem("rssd.mode")) localStorage.setItem("rssd.mode", m); } catch (_) {} }, mode);
    const page = await ctx.newPage(); page.on("pageerror", e => errors.push(`${tab}: ${e.message}`));
    await page.goto(DIST, { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 });
    await page.evaluate(t => Shell._test.setTab(t), tab); await idle(page); return { ctx, page };
  };

  C.section("1. Every tab: found, shown, and the change it names is the right one");
  const one = async tab => {
    const { ctx, page } = await open("basic", tab);
    const r = await page.evaluate(async tab => {
      const pane = [...document.querySelectorAll("#shellPanel > .appPane")].find(p => !p.hidden), seen = e => e.getClientRects().length > 0, out = { hidden: [], missed: [], noGate: [], wrong: [], touched: "", n: 0, gates: 0 };
      const tag = i => `${i.label} [${i.id}]`, design = () => JSON.stringify(Shell.fullState(), (k, v) => k === "_open" ? undefined : v), d0 = design();
      const folds = () => pane.querySelectorAll("fieldset > legend button[aria-expanded=true]:not(.qtip)").forEach(b => b.click());
      for (const mode of ["basic", "advanced"]) {
        TabKit.setMode(mode); const list = Search._collect(); out.n = list.length;
        for (const i0 of list.filter(i => i.state !== "wait")) {
          TabKit.setMode(mode); folds();
          const it = i0.el.isConnected ? i0 : Search._collect().find(i => tag(i) === tag(i0) && i.section === i0.section && i.group === i0.group); if (!it) { out.hidden.push(mode + " gone " + tag(i0)); continue; }
          Search._go(it);
          const now = it.el.isConnected ? it.el : document.querySelector(".tfFound"); if (!now || !seen(it.kind === "section" ? now.querySelector("legend") || now : now) || !document.querySelector(".tfFound")) out.hidden.push(mode + " " + tag(it));
        }
      }
      TabKit.setMode("basic"); await Shell.whenIdle(); const d1 = design(); if (d1 !== d0) { let k = 0; while (d1[k] === d0[k]) k++; out.touched = d0.slice(k - 60, k + 40) + " -> " + d1.slice(k - 60, k + 40); }
      TabKit.setMode("advanced");
      // every control a person could see in Advanced is in the list, by its own name or as part of a row that is
      const items = Search._collect(), els = new Set(items.map(i => i.el)), rows = new Set(items.map(i => i.el.closest(".row, .prow, tr")).filter(Boolean));
      pane.querySelectorAll("fieldset > legend button[aria-expanded=false]:not(.qtip)").forEach(b => b.click());
      pane.querySelectorAll('input:not([type=hidden]):not([type=file]), select, textarea').forEach(e => { if (seen(e) && !els.has(e) && !rows.has(e.closest(".row, .prow, tr")) && !Search._same.has(e) && !e.readOnly && !e.closest(".uInSet, tr, legend") && !/^.?$/.test(e.getAttribute("aria-label") || "-?")) out.missed.push(e.id || e.getAttribute("aria-label") || e.outerHTML.slice(0, 80)); });
      // the named change, made: the setting shows (one or two steps)
      const fire = e => { e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); };
      const settled = async () => { if (tab !== "flatbed") await Shell.whenIdle(); }; // the Flatbed's panel follows at once; its build can wait
      const find = i => Search._collect().find(x => x.id === i.id && x.label === i.label) || null;
      for (const w of items.filter(i => i.state === "wait")) {
        const back = [], fb = tab === "flatbed" && JSON.stringify(FlatbedApp.getState()); let it = find(w), said = [];
        for (let k = 0; k < 3 && it && it.state === "wait"; k++) {
          const g = Search._gate(it); if (!g) break; const e = g.el; said.push(g.label + " = " + g.to);
          if (e.tagName === "BUTTON") { const old = [...e.parentElement.children].find(b => b.classList.contains("active")); if (old && old !== e) back.push(() => old.click()); else if (g.to === "open") back.push(() => e.click()); e.click(); }
          else if (e.type === "checkbox") { back.push(() => { if (e.checked === (g.to === "on")) { e.click(); } }); e.click(); }
          else { const old = e.value; back.push(() => { e.value = old; fire(e); }); const o = [...e.options].find(o => o.textContent.trim().replace(/…$/, "") === g.to); if (o) e.value = o.value; fire(e); }
          await settled(); it = find(w);
        }
        if (!said.length) out.noGate.push(w.id || w.label); else { out.gates++; if (!it || it.state === "wait") out.wrong.push(`${tag(w)}: ${said.join(", ")}`); }
        if (fb) FlatbedApp.applyState(JSON.parse(fb)); else for (const b of back.reverse()) { b(); await settled(); }
      }
      // and from each value of each switch the search knows: what that hides names a change that brings it back
      if (tab !== "flatbed") for (const s of items.filter(i => i.state === "" && i.el.matches("select, input[type=checkbox]") && Search._switches().has(i.id.replace(/^rb-/, "bp-")))) {
        const e = s.el, was = e.type === "checkbox" ? e.checked : e.value, put = async v => { if (e.type === "checkbox") { if (e.checked !== v) e.click(); } else { e.value = v; fire(e); } await Shell.whenIdle(); };
        const shownNow = new Set(Search._collect().filter(i => i.state === "" && i.id && i.kind === "setting").map(i => i.id));
        for (const v of e.type === "checkbox" ? [!was] : [...e.options].map(o => o.value).filter(v => v !== was)) {
          await put(v);
          for (const i of Search._collect()) if (i.state === "wait" && shownNow.has(i.id)) { const g = Search._gate(i); if (!g || g.el !== e) out.wrong.push(`${s.id} at ${v} hides ${i.id}: ${g && g.label}`); else out.gates++; }
          await put(was);
        }
      }
      return out;
    }, tab);
    ok(r.n > 5, `${tab}: ${r.n} things to find`);
    ok(!r.hidden.length, `${tab}: each one shows when picked: ${r.hidden.slice(0, 6).join(" | ")}`);
    ok(!r.missed.length, `${tab}: no control is left out: ${r.missed.slice(0, 8).join(" | ")}`);
    ok(!r.touched, `${tab}: going to a setting changes nothing: ${r.touched}`);
    ok(!r.wrong.length, `${tab}: ${r.gates} hidden settings name a change that shows them: ${r.wrong.slice(0, 6).join(" | ")}`);
    const un = r.noGate.filter(i => !NO_GATE.test(i)); ok(!un.length, `${tab}: a hidden setting with nothing to say: ${un.join(", ")}`);
    await ctx.close();
  };
  const todo = process.argv[2] ? process.argv[2].split(",") : TABS.slice(); await Promise.all([0, 1, 2].map(async () => { while (todo.length) await one(todo.shift()); }));

  C.section("2. The box");
  const { page } = await open("basic", "flatbed"), settle = () => idle(page);
  const rows = () => page.$$eval("#tfList .tfOpt", a => a.map(r => r.innerText.replace(/\s*\n\s*/g, " | "))), focusId = () => page.evaluate(() => document.activeElement.id);
  await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press("/"); ok(await focusId() === "tfQ", "/ goes to the box"); await page.keyboard.type("shock");
  let l = await rows(); ok(/^Shock clearance \| Tire clearance › Rear shocks$/.test(l[0]), "shock on the Flatbed: the shock switch is first: " + l[0]);
  ok(l.some(t => /^Shock mount .*Turn on Shock clearance to use it/.test(t)), "and the settings under it say what they wait for: " + l[1]);
  ok(l.length > 15, `the whole group is there (${l.length})`);
  await page.keyboard.press("Enter"); ok(await focusId() === "fb-f-shk-on" && await page.isVisible("#fb-f-shk-on"), "Enter opens its section and goes to it"); ok(await page.isHidden("#tfList"), "the list closes");
  const inView = await page.evaluate(() => { const r = document.getElementById("fb-f-shk-on").getBoundingClientRect(), b = document.getElementById("tabFind").getBoundingClientRect(); return r.top > b.bottom && r.bottom < innerHeight; }); ok(inView, "it is in view, below the box");
  await page.fill("#tfQ", "tower length"); await page.keyboard.press("Enter"); ok(await focusId() === "fb-f-shk-on" && /Tower length along the rail is hidden for now\. Turn on Shock clearance/.test(await page.innerText("#tfNote")), "a waiting setting leads to its switch: " + await page.innerText("#tfNote")); ok(!(await page.isChecked("#fb-f-shk-on")), "and doesn't press it"); ok(await page.evaluate(() => TabKit.isAdv()), "it is Advanced, so the app is now too");
  await page.keyboard.press("Space"); await settle(); ok(await page.isVisible("#fb-f-shk-towerLen") && await page.isHidden("#tfNote"), "with the switch on, it shows and the note goes"); await page.click("#fb-f-shk-on"); await settle();
  // a row drawn again while the list is open
  await page.fill("#tfQ", "crossbox"); ok((await rows()).some(t => /Add crossbox/.test(t)), "a button is found too"); await page.evaluate(() => FlatbedApp.refresh()); await page.keyboard.press("Enter"); ok(await page.evaluate(() => /Add crossbox/.test(document.activeElement.textContent) && document.activeElement.isConnected), "and reached after its row is drawn again");
  const hash0 = await page.evaluate(() => location.hash), undo0 = await page.textContent("#histUndo") + await page.getAttribute("#histUndo", "title");
  await page.fill("#tfQ", "ground clearance crawler zz"); ok(!(await rows()).length && /Nothing on this tab/.test(await page.innerText("#tfList")), "nothing found says so");
  await page.keyboard.press("Escape"); ok(await page.inputValue("#tfQ") === "" && await page.isHidden("#tfList"), "Esc clears it");
  await settle(); ok(await page.evaluate(() => location.hash) === hash0 && await page.textContent("#histUndo") + await page.getAttribute("#histUndo", "title") === undo0, "searching makes no undo step and leaves the link alone");
  await page.evaluate(() => Shell._test.setTab("skid")); await settle();
  await page.fill("#tfQ", "center"); const uk = await rows(); await page.fill("#tfQ", "centre"); ok((await rows()).join() === uk.join() && uk.length, "center and centre find the same"); 
  await page.fill("#tfQ", "o"); ok((await page.$$("#tfList .tfOpt")).length <= 40, "a long list is cut"); await page.fill("#tfQ", "rail"); const a0 = await page.getAttribute("#tfQ", "aria-activedescendant"); await page.keyboard.press("ArrowDown"); const a1 = await page.getAttribute("#tfQ", "aria-activedescendant"); await page.keyboard.press("ArrowUp"); await page.keyboard.press("ArrowUp"); ok(a0 === "tfOpt0" && a1 === "tfOpt1" && await page.getAttribute("#tfQ", "aria-activedescendant") !== "tfOpt0", "the arrow keys move, and wrap");
  await page.evaluate(() => Shell._test.setTab("slider")); ok(await page.inputValue("#tfQ") === "" && await page.isHidden("#tfList"), "another tab starts empty"); await settle();
  // a list's second entry
  for (let k = 0; k < 2; k++) await page.evaluate(() => document.getElementById("sl-addFitCut").click()); await settle();
  await page.fill("#tfQ", "depth"); const cuts = await page.evaluate(() => new Set(Search.find("depth").filter(i => i.el.classList.contains("fcDepth")).map(i => i.label)).size); ok(cuts === 2, `each edge cut's own depth is found (${cuts})`);
  await page.keyboard.press("Escape");
  // a tab's own dialog keeps the keyboard
  await page.evaluate(() => { Shell._test.setTab("railSaddle"); }); await settle(); await page.evaluate(() => { document.getElementById("rs-rsMeasureBtn").click(); const b = document.querySelector("#rs-mwBack button"); b.focus(); }); await page.keyboard.press("/"); ok(await focusId() !== "tfQ", "/ stays out of an open dialog"); await page.keyboard.press("Escape");
  // an Advanced setting, by mouse
  await page.evaluate(() => { TabKit.setMode("basic"); Shell._test.setTab("batteryTray"); }); await settle(); const adv = await page.evaluate(() => { const i = Search._collect().find(i => i.state === "adv" && i.kind === "setting"); return { q: i.label, id: i.id }; });
  await page.fill("#tfQ", adv.q); await page.click("#tfList .tfOpt"); ok(await page.isVisible("#" + adv.id) && await page.evaluate(() => TabKit.isAdv()) && /Switched to Advanced/.test(await page.innerText("#tfNote")), `a click on an Advanced setting (${adv.q}) shows it and says so`);
  ok(!errors.length, "no page errors: " + errors.slice(0, 3).join(" | ")); await browser.close(); C.finish();
})().catch(e => { console.log("  FAIL " + e.stack); process.exit(1); });
