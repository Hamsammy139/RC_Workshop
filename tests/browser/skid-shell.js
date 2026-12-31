#!/usr/bin/env node
/* v0.68.0 (Shell_Skid_Option_Spec.md): the shell skid in the page. Switching Block and shell, saving and undo, the level posts'
 * settings, and every tab that reads the skid. Run: node tests/browser/skid-shell.js */
"use strict";
const path = require("path"), ROOT = path.join(__dirname, "..", ".."), C = require("../check.js")(), { ok, section } = C;
const DIST = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
(async () => {
  const { launch, idle, offline } = require("./helpers.js");
  const browser = await launch(), ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } }); await offline(ctx, { oldM3Fresh: false, oldRailsFresh: false });
  const errors = [], page = await ctx.newPage();
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error" && !/fonts\.g|ERR_TUNNEL|net::ERR|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(DIST); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await idle(page, 500);
  const settle = () => idle(page, 700), tab = async t => { await page.evaluate(t => document.querySelector(`[data-tab="${t}"]`).click(), t); await settle(); };
  const setVal = async (id, v) => { await page.evaluate(([id, v]) => { const e = document.getElementById(id); if (e.type === "checkbox") e.checked = !!v; else e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, [id, v]); await settle(); };
  const val = id => page.evaluate(id => document.getElementById(id).value, id), text = id => page.evaluate(id => document.getElementById(id).textContent, id);
  const state = () => page.evaluate(() => JSON.stringify(SkidApp.getState()));
  const mesh = () => page.evaluate(() => { const q = SkidApp.exportMesh(SkidApp.readP()).pos; let s = 0, z = [9, -9]; for (let i = 0; i < q.length; i++) { s = (s + q[i] * ((i % 97) + 1)) % 1e9; if (i % 3 === 2) z = [Math.min(z[0], q[i]), Math.max(z[1], q[i])]; } return { n: q.length, s, z }; });
  const issues = () => page.evaluate(() => document.getElementById("sk-note").textContent);
  const seen = sel => page.evaluate(s => { const e = document.querySelector(s); if (!e) return null; for (let p = e; p && p.nodeType === 1; p = p.parentElement) if (p.tagName !== "DETAILS" && getComputedStyle(p).display === "none" && !p.classList.contains("fsBody")) return p.className || p.tagName; return true; }, sel);

  section("1. The Block is what you start with, and its saved form is as before");
  await tab("skid");
  const block = await state(), blockMesh = await mesh(), blockTag = await page.evaluate(() => Shell._test.tag());
  ok(await val("sk-skidBody") === "block" && !/skidBody|"sh[A-Z]/.test(block), "a Block design carries none of the shell's keys");
  ok(await page.evaluate(() => getComputedStyle(document.getElementById("sk-shTrans").closest("fieldset")).display) === "none", "the shell's section is hidden");

  section("2. The shell");
  await setVal("sk-skidBody", "shell");
  ok(await val("sk-patX") === "2.1" && await val("sk-patY") === "-18.5" && await val("sk-patCsk") === "fhcs", "the pattern starts where the stock holes are, with flat heads");
  ok(/^Shell skid, transmission at 10\.5/.test(await issues()), "status: " + await issues());
  ok(/^Lowest that works here: 8\.4/.test(await text("sk-shInfo")), await text("sk-shInfo"));
  { // v0.69.0: the transmission plate, and the sliders out of sight
    const plate = () => page.evaluate(() => { const a = SkidApp.transPlate(); if (!a) return null; const z = p => { let l = 1e9, h = -1e9; for (let i = 2; i < p.length; i += 3) { l = Math.min(l, p[i]); h = Math.max(h, p[i]); } return [l, h].map(v => +v.toFixed(3)); }; return { T: a.info.T, truck: z(a.truck), print: z(a.print), issues: a.info.issues.length }; });
    const names = () => page.evaluate(() => Shell._test.setFiles().map(f => f.name)), screw = () => page.evaluate(() => SkidApp.transScrew().rows[0].stock);
    ok(JSON.stringify(await plate()) === '{"T":2,"truck":[8.5,10.5],"print":[0,2],"issues":0}', "a 2 mm plate sits on the posts: " + JSON.stringify(await plate()));
    const s0 = await screw(); await setVal("sk-shPlateT", 6); ok((await plate()).truck[1] === 14.5 && await screw() > s0 && /at 14\.5/.test(await issues()) && /posts 8\.5 \+ plate 6/.test(await text("sk-shPlateInfo")), "thicker lifts the transmission and lengthens the screw: M3x" + s0 + " to M3x" + await screw());
    const n = await names(); ok(n.length === 2 && /_transplate_t6_std4\.stl$/.test(n[1]), "the set is the skid and its plate, no sliders: " + n);
    ok(await page.evaluate(n => { const r = parseExportName(n); return r.ok && describeTokens(r).some(x => /6 mm/.test(x[1])); }, n[1]), "the plate's file name reads back");
    ok(await page.evaluate(() => !Shell._test.vp().groups.sliders.visible && Shell._test.vp().groups.adaptor.visible), "the 3D view shows the plate and no sliders");
    await setVal("sk-adPlate", true); ok(await plate() === null && /Left out/.test(await text("sk-shPlateInfo")), "the adaptor plate takes its place"); await setVal("sk-adPlate", false);
    await setVal("sk-adPlate", true); await setVal("sk-patId", "custom"); ok(await page.evaluate(() => !SkidApp.adaptor().ok) && (await plate()) !== null && await page.evaluate(() => !!SkidApp.transScrew()), "an adaptor plate that can't be built doesn't take the plate away"); await setVal("sk-adPlate", false); await setVal("sk-patId", "std4"); await setVal("sk-patX", 2.1); await setVal("sk-patY", -18.5); await setVal("sk-patCsk", "fhcs"); await setVal("sk-patHole", "clear");
    ok(await page.evaluate(() => Link.linked() && !Shell._test.parts().slider), "the hidden sliders still match the shell on their own tab");
    await setVal("sk-shPlate", false); ok(await plate() === null && await page.evaluate(() => document.getElementById("sk-shPlateX").disabled) && /at 8\.5/.test(await issues()), "switched off, the transmission sits on the posts"); await setVal("sk-shPlate", true); await setVal("sk-shPlateT", 2);
  }
  const m1 = await mesh(); ok(Math.abs(m1.z[0]) < 1e-5 && Math.abs(m1.z[1] - 15.3) < 1e-4, "the STL is saved belly down: z " + m1.z);
  ok(/^skid_shell_71\.2x76x15\.3_std4/.test(await page.evaluate(() => SkidApp.exportName(SkidApp.readP()))), "file name");
  ok(await page.evaluate(() => getComputedStyle(document.getElementById("sk-lenX").closest(".blk")).display) === "none", "the Block's shape settings are hidden");
  await setVal("sk-shTrans", 7); ok(/needs a post height of 8\.4 or more/.test(await issues()), "too low is named: " + await issues());
  await page.evaluate(() => document.getElementById("sk-shLow").click()); await settle(); ok(await val("sk-shTrans") === "8.4" && /^Shell skid/.test(await issues()), "Lowest that works sets 8.4");
  await setVal("sk-patY", 40); ok(/off the shell/.test(await issues()), "a hole off the shell is named: " + await issues());
  await setVal("sk-patY", -18.5); await setVal("sk-shThk", 5.5);
  const shellState = await state(), shellTag = await page.evaluate(() => Shell._test.tag()); ok(shellTag !== blockTag && /"shThk":"5\.5"/.test(shellState), "its settings are saved and change the set tag");

  section("3. Back and forth, undo, reload");
  await setVal("sk-skidBody", "block"); ok(await state() === block, "back to the Block: the same design"); ok(await page.evaluate(() => Shell._test.parts().slider && Shell._test.setFiles().length === 3 && Shell._test.tag()) === blockTag, "and its sliders and set tag are back"); { const m = await mesh(); ok(m.n === blockMesh.n && m.s === blockMesh.s, "and the same part"); }
  await setVal("sk-skidBody", "shell"); ok(await state() === shellState, "back to the shell: the same shell");
  await page.evaluate(s => { SkidApp.applyState(JSON.parse(s)); SkidApp.update(false); }, block); await settle(); ok(await val("sk-skidBody") === "block" && await state() === block, "an older Block file opens as the Block");
  await page.evaluate(s => { SkidApp.applyState(JSON.parse(s)); SkidApp.update(false); }, shellState); await settle(); ok(await val("sk-skidBody") === "shell" && await state() === shellState, "a shell file opens as the shell");
  await page.waitForTimeout(700); await page.reload(); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await settle();
  ok(await val("sk-skidBody") === "shell" && await state() === shellState && await page.evaluate(() => !!document.querySelector(".shell-mode")), "the shell is still there after a reload");
  await tab("skid"); await setVal("sk-patX", 5); await page.waitForTimeout(700); await page.evaluate(() => [...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Undo").click()); await settle();
  ok(await state() === shellState, "Undo takes the last change back");

  await setVal("sk-skidBody", "block"); await setVal("sk-patRot", 90); await setVal("sk-patX", 5); await setVal("sk-patCsk", "cbore"); const own = await state(), tagShell = async () => { await setVal("sk-skidBody", "shell"); return state(); };
  { const s = await tagShell(); await page.evaluate(s => { SkidApp.applyState(JSON.parse(s)); SkidApp.update(false); }, s); await settle(); await setVal("sk-skidBody", "block"); ok(await state() === own, "a shell design brings the Block's own holes back after a file or undo"); await setVal("sk-skidBody", "shell"); }
  await page.evaluate(() => { document.getElementById("sk-adPlate").click(); }); await settle();
  ok(await page.evaluate(() => { const a = SkidApp.adaptor(); return a.ok && a.info.screws.skid.head === "flat"; }), "the adaptor plate on the shell takes flat heads in its cones");
  await page.evaluate(() => { document.getElementById("sk-adPlate").click(); }); await settle();

  section("4. The tabs that read the skid");
  await tab("assembly");
  ok(await page.evaluate(() => !document.getElementById("as-partSlider").checked && !document.getElementById("as-shellSl").hidden && !document.getElementById("as-exAdaptor").hidden && document.getElementById("as-exAdaptor").textContent === "Transmission plate"), "Assembly: sliders off, the plate has its button");
  ok(/transmission plate goes between/.test(await page.evaluate(() => Shell._test.bomText(Shell._test.setFiles(), Shell._test.assemblyData()))), "BOM.txt has the plate");
  await setVal("as-partSlider", true); ok(await page.evaluate(() => Shell._test.parts().slider && Shell._test.setFiles().length === 4), "ticking Rock sliders brings them back");
  await page.waitForTimeout(700); await page.reload(); await page.waitForFunction(() => window.__shellReady === true, null, { timeout: 60000 }); await settle(); ok(await page.evaluate(() => Shell._test.parts().slider), "and that is kept over a reload");
  await tab("assembly");
  const as = await page.evaluate(() => document.getElementById("as-grid").innerText.replace(/\s+/g, " ") + " || " + document.getElementById("as-note").innerText);
  ok(/Rail bolts 37\.30/.test(as) && /Interface exact/.test(as) && /Shell skid · sliders/.test(as), "Assembly: 37.3 apart, exact, nothing wrong: " + as);
  const holes = await page.evaluate(() => { const c = SliderApp.last().P._sk; return ["L", "R"].map(s => { const h = c.lays[s].holes.filter(q => q.onFace); return h.length === 2 ? Math.hypot(h[0].x - h[1].x, h[0].v - h[1].v) : 0; }); });
  ok(holes.every(d => Math.abs(d - 37.3) < 1e-6), "both sliders' holes are 37.3 apart: " + holes);
  const W = await page.evaluate(() => SkidApp.readP().widY + 2 * SkidApp.readP().railThk);
  const tabX = await page.evaluate(() => { const c = SliderApp.last().P._sk.I.plus.contacts[0]; return Math.max(...c.map(p => Math.abs(p[0]))); });
  ok(tabX < 31.9 - 3.2 && tabX > 27, "the slider's tab stops short of the outer link bolts' heads: " + tabX);
  const bom = await page.evaluate(() => { return Shell._test.bomText(Shell._test.setFiles(), Shell._test.assemblyData()); });
  ok(/inner link mounts/.test(bom) && /outer link mounts/.test(bom) && /Post height above the belly: 8\.4/.test(bom), "BOM.txt lists the link mounts' screws and the height" + bom.slice(0, 900));
  await tab("bumper"); ok((await text("bp-grid")).replace(/\s+/g, "").includes("Width" + W + "mm"), "the front bumper is " + W + " wide");
  await tab("rearBumper"); await tab("flatbed"); await tab("standoff"); await tab("links"); await tab("geometry");
  const lm = JSON.parse(await page.evaluate(() => SkidApp.linkMounts())); ok(JSON.stringify(lm).includes("14.425") && JSON.stringify(lm).includes("30.675"), "Copy link mounts gives both pairs");
  await tab("skid"); await setVal("sk-patId", "std4");
  ok(errors.length === 0, "no page errors: " + errors.join(" | "));
  await browser.close(); C.finish();
})().catch(e => { console.error(e); process.exit(1); });
