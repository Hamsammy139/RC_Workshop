#!/usr/bin/env node
/* Browser checks for v0.70.0, the body kit tab: parts and settings, drawn files and redraws, checks and their buttons, the files, set ZIP, link,
   design file, search gates, narrow windows and themes. node tests/browser/body-kit.js [screenshot dir] */
"use strict";
const path = require("path"), DIST = "file://" + path.join(__dirname, "..", "..", "dist", "rock_slider_skid_designer.html"), SHOTS = process.argv[2];
let fails = 0, passes = 0; const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
(async () => {
  const { launch, idle, offline } = require("./helpers.js"), browser = await launch(), ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } }); await offline(ctx, { oldWbFresh: false, oldLinksFresh: false });
  const errors = [], page = await ctx.newPage(); page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { const t = m.text(); if (m.type() !== "error" || /fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(t)) return; errors.push("console.error: " + t); });
  const ev = (f, a) => page.evaluate(f, a), settle = async () => { await idle(page, 600); await page.waitForTimeout(120); };
  const open = async h => { await page.goto("about:blank"); await page.goto(DIST + (h || ""), { waitUntil: "load" }); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await settle(); };
  const set = async v => { await ev(v => { for (const [id, x] of Object.entries(v)) { const e = document.getElementById("bk-" + id); if (e.type === "checkbox") e.checked = x; else e.value = x; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); } }, v); await settle(); };
  const txt = id => ev(id => document.getElementById(id).textContent.replace(/\s+/g, " ").trim(), id), shown = id => ev(id => document.getElementById(id).getClientRects().length > 0, id);
  const tab = async t => { await ev(t => Shell._test.setTab(t), t); await settle(); }, shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, n + ".png") }); };
  const size = () => ev(() => { const p = VP_EXTRA("bodyKit"), a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i++) { a[i % 3] = Math.min(a[i % 3], p[i]); b[i % 3] = Math.max(b[i % 3], p[i]); } return b.map((v, k) => +(v - a[k]).toFixed(2)); });
  const stlSize = (kind, z) => ev(([kind, z]) => { const f = BodyKitApp.files(false).find(f => f.kind === kind), d = new DataView(f.data.buffer, f.data.byteOffset), n = d.getUint32(80, true), a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let t = 0; t < n; t++) for (let k = 0; k < 9; k++) { const v = d.getFloat32(84 + 50 * t + 12 + 4 * k, true); a[k % 3] = Math.min(a[k % 3], v); b[k % 3] = Math.max(b[k % 3], v); } return z ? a : b.map((v, k) => +(v - a[k]).toFixed(1)); }, [kind, z]);

  console.log("1. the fresh page: the drawn files"); await open(); const setTag = () => ev(() => Shell.tag()), tag0 = await setTag();
  await tab("bodyKit"); await ev(() => { window.VP_EXTRA = () => BodyKitApp._test.shownPos(); });
  ok(await ev(() => document.querySelector('#tabBar [data-tab="bodyKit"]').textContent === BODYKIT_LABEL && document.querySelector("#bk-phead h1").textContent.includes(BODYKIT_LABEL) && !document.body.textContent.includes("%%BODYKIT%%")), "the tab is named in one place");
  ok(JSON.stringify(await size()) === "[76.1,14.78,24.4]" && /As drawn/.test(await txt("bk-grid")) && /0.51 mm of plastic/.test(await txt("bk-checks")), "opens on the drawn clip, and says its ends are thin: " + await size());
  ok(await shown("bk-barS") && !await shown("bk-frameW") && !await shown("bk-postX"), "only the shown part's settings; Basic hides the finer ones"); await shot("clip");
  for (const [p, w] of [["mount", "[32,82,46]"], ["ventL", "[36.34,25.07,4.8]"], ["ventR", "[36.34,25.07,4.8]"], ["rear", "[133.2,35.3,6]"]]) { await set({ part: p }); const s = JSON.stringify((await size()).map(v => +v.toFixed(2))); ok(s === w, `${p}: ${s}`); await shot(p); }
  ok(!await shown("bk-barS") && !await shown("bk-frameW"), "ready-made parts have no settings");
  ok((await ev(() => BodyKitApp.files(true).map(f => f.name))).length === 5 && await ev(() => BodyKitApp.files(true).every(f => parseExportName(f.name).ok)), "five files, every name reads back");

  console.log("2. another chassis"); await ev(() => TabKit.setMode("advanced")); await set({ part: "mount", frameW: "73" });
  let s = await size(); ok(s[1] === 88 && /Redrawn/.test(await txt("bk-grid")), "a wider frame redraws the mount: " + s); await shot("mount-73");
  await set({ spacer: "4", holeMode: "clear" }); ok((await size())[1] === 96, "spacers push the walls out");
  await set({ side: "between", spacer: "0", frameW: "73" }); ok(/73 across the walls/.test(await txt("bk-frameInfo")) && (await size())[1] === 82, "between the rails"); await shot("mount-between");
  await set({ holeBy: "typed", typed: "6,8; 26 8; 16,15" }); ok(await shown("bk-typed") && !await shown("bk-r1n") && /each side ?3/.test(await txt("bk-grid")), "typed holes: " + await txt("bk-grid"));
  await set({ typed: "6,8; oops" }); ok(/can't read "oops"/.test(await txt("bk-checks")), "a typed hole it can't read is named"); await set({ typed: "6,8; 26,8" });
  await set({ holeBy: "rows", rows: "3" }); ok(await shown("bk-r3n"), "a third row"); await set({ rows: "1" }); ok(!await shown("bk-r2n"), "one row");
  const m = await stlSize("mount"), lo = await stlSize("mount", true); ok(m[2] === 32 || m[2] === 30, "the mount's STL stands on its end: " + m); ok(Math.abs(lo[2]) < 0.01, "its end is on the bed: " + lo[2]);

  console.log("3. the clip, the hole that follows it, the checks"); await set({ part: "clip", postD: "8" }); await set({ part: "mount" });
  ok(/8 \/ 9.44/.test(await txt("bk-grid")), "the mount's hole follows the post: " + await txt("bk-grid"));
  await set({ boreD: "7" }); ok(/too tight/.test(await txt("bk-checks"))); await ev(() => [...document.querySelectorAll("#bk-checks .fix")].find(b => /Fit the post/.test(b.textContent)).click()); await settle(); ok(!/too tight/.test(await txt("bk-checks")) && await ev(() => document.getElementById("bk-boreD").value === ""), "Fit the post");
  await set({ part: "clip", preset: "slim" }); ok(await ev(() => document.getElementById("bk-postD").value === "7.56" && document.getElementById("bk-clipDir").value === "front"), "the slim post");
  await ev(() => [...document.querySelectorAll("#bk-checks .fix")].find(b => /2 mm/.test(b.textContent)).click()); await settle(); ok(await ev(() => document.getElementById("bk-barEnd").value === "3.9") && !/of plastic past/.test(await txt("bk-checks")), "Make it 2 mm");
  await set({ clipN: "5" }); ok((await size())[2] === 28.7, "a fifth clip hole makes the post longer"); await set({ clipN: "4", postH: "15" }); ok(/breaks out/.test(await txt("bk-checks")), "too short a post");
  await set({ part: "rear" }); ok(/Top clip: .*breaks out/.test(await txt("bk-checks")), "another part's problem still shows"); await set({ part: "clip", postH: "" });
  await set({ barS: "abc" }); await set({ barS: "9999" }); ok(await ev(() => document.getElementById("bk-barS").value === "130"), "numbers stay in range"); await set({ barS: "83" });

  await set({ part: "clip" }); await ev(() => { const e = document.getElementById("bk-barS"); e.focus(); for (const v of ["7", "71", "7", ""]) { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); } }); await page.waitForTimeout(300);
  ok(await ev(() => document.getElementById("bk-barS").value === ""), "an emptied box stays empty while typing"); await ev(() => document.getElementById("bk-barS").blur()); await set({ barS: "83" });
  await set({ clipN: "6" }); await page.waitForTimeout(700); await page.click("#histUndo"); await settle(); const redo = () => ev(() => [...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Redo").disabled);
  const r0 = await redo(); await set({ part: "rear" }); await page.waitForTimeout(700); ok(r0 === false && await redo() === false, "looking at another part keeps Redo"); await set({ part: "clip" });

  console.log("4. link, design file, ZIP, Undo"); await page.waitForTimeout(700); const h = await ev(() => location.hash), st = await ev(() => JSON.stringify(BodyKitApp.designState())), t1 = await ev(() => BodyKitApp.tag());
  await set({ inRear: false }); ok((await ev(() => BodyKitApp.files(true))).length === 4, "an unticked part leaves the ZIP");
  await ev(() => document.getElementById("bk-reset").click()); await settle(); ok(/As drawn/.test(await txt("bk-grid")), "Reset"); await ev(() => document.querySelector("#bk-ioMsg .undoImport").click()); await settle(); ok(await ev(() => document.getElementById("bk-barS").value === "83"), "Undo");
  await open(h); await ev(() => Shell._test.setTab("bodyKit")); await settle(); ok(await ev(() => JSON.stringify(BodyKitApp.designState())) === st && await ev(() => BodyKitApp.tag()) === t1 && /^I[0-9a-f]{6}$/.test(t1), "the link brings it back, same tag");
  ok(await ev(() => { const d = JSON.parse(Shell.designFile("bodyKit").text); return BodyKitApp.looksLike(d.design || d); }), "the design file holds it");
  await ev(() => { BodyKitApp.applyState({ barS: "<img>", magS: null, clipN: 1e9, rows: 7, side: "x", typed: 5, postH: "a", frameW: NaN, _view: "zz" }); }); await settle(); ok(await ev(() => { const d = BodyKitApp.designState(); return d.barS === 71.28 && d.clipN === 10 && d.rows === 2 && d.side === "around" && d.postH === null; }), "junk in a file falls back"); await ev(() => document.getElementById("bk-reset").click()); await settle();
  await set({ part: "clip" }); await ev(() => BodyKitApp.applyState({ inTray: true, _view: "tray" })); await settle(); ok(await ev(() => !("inTray" in BodyKitApp.designState()) && document.getElementById("bk-part").value === "clip" && BodyKitApp.files(true).length === 5), "a design saved with the old tray still opens");
  ok(await setTag() === tag0, "the set tag never changes"); await ev(() => Shell.setInc("bodyKit", true)); await settle(); ok(await ev(() => document.getElementById("bk-inZip").checked && document.getElementById("as-part-bodyKit").checked), "in the set's ZIP, ticked in both places");
  ok(/ PARTS[\s\S]*top-clip/.test(await ev(() => BodyKitApp.bomLines().join("\n").replace("parts", "PARTS"))), "BOM lines"); await set({ part: "rear" }); ok(!(await ev(() => BodyKitApp.supports())).length, "the rear mount needs none"); await set({ part: "mount" }); ok((await ev(() => BodyKitApp.supports())).length === 1, "says the mount needs supports");
  await tab("assembly"); await tab("bodyKit"); const rowsOf = () => ev(() => new Set([...document.querySelectorAll("#tabBar button")].filter(b => b.offsetParent).map(b => Math.round(b.getBoundingClientRect().top))).size);
  for (const w of [1366, 1440, 1536]) { await page.setViewportSize({ width: w, height: 850 }); await settle(); ok(await rowsOf() === 1, `the tab bar is one row at ${w}`); }
  for (const w of [1100, 800, 390]) { await page.setViewportSize({ width: w, height: 850 }); await settle(); ok(await ev(() => { const p = document.getElementById("bk-pbody"); return p.scrollWidth <= p.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; }), `nothing sticks out at ${w}`); await shot("w" + w); }
  ok(!errors.length, "no page errors: " + errors.slice(0, 3).join(" | ")); console.log(`${fails ? "FAIL" : "PASS"} body-kit: ${passes} passed, ${fails} failed`); await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
