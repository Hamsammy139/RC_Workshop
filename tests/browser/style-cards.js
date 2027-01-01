// v0.63.0: the picture cards of the Skid, Sliders and bumper tabs, and the Flatbed's plain decks. Every card gives a part with
// no errors, lights up, can be undone, and changes only what it says. Run: node tests/browser/style-cards.js
const path = require("path"), { launch, offline, idle } = require("./helpers.js");
const PAGE = "file://" + path.join(__dirname, "..", "..", "dist", "rock_slider_skid_designer.html");
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL " + m); } };
(async () => {
  const browser = await launch(), ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } });
  await offline(ctx, { oldBatteryFresh: false, oldM3Fresh: false, oldWbFresh: false, oldUnderside: false, oldRailsFresh: false, oldLinksFresh: false });
  const page = await ctx.newPage(), errs = []; page.on("pageerror", e => errs.push(e.message));
  await page.goto(PAGE); await page.waitForFunction(() => window.__shellReady === true); await idle(page, 800);
  const ev = (f, a) => page.evaluate(f, a), settle = (t = 1200) => idle(page, t), tab = async t => { await page.click(`#tabBar button[data-tab="${t}"]`); await settle(); };
  const on = host => ev(h => [...document.querySelectorAll(h + " .on")].map(b => b.textContent.trim()).join("|"), host);
  const names = host => ev(h => [...document.querySelectorAll(h + " > button")].map(b => b.textContent.trim()), host);
  const status = () => ev(() => [...document.querySelectorAll("button, div, span")].filter(e => e.offsetParent && e.children.length < 3 && /^(Ready|Check \d|Fix )/.test(e.textContent.trim())).map(e => e.textContent.trim())[0] || "");
  const undo = async () => { await page.keyboard.press("Escape"); await ev(() => document.activeElement && document.activeElement.blur()); await page.keyboard.press("Control+z"); await settle(); };
  const press = async (host, n) => { await ev(([h, n]) => [...document.querySelectorAll(h + " > button")].find(b => b.textContent.trim() === n).click(), [host, n]); await settle(); };

  const pickAll = async (t, host, fresh, state, still) => {
    await tab(t); const list = await names(host);
    ok(await on(host) === fresh, `${t}: a fresh page has "${fresh}" lit (${await on(host)})`);
    ok(await ev(h => [...document.querySelectorAll(h + " > button")].every(b => b.scrollWidth <= b.clientWidth + 1 && b.querySelector("svg").childElementCount), host), `${t}: every card has a picture and its name fits`);
    for (const n of list) { await press(host, n); const s = await status(), lit = await on(host); ok(lit === n, `${t}: "${n}" is lit after the pick (${lit})`); ok(!/^Fix|warning/.test(s) || (/^(Skirted hauler|Open deck)$/.test(n) && s === "Check 1 warning") /* no tail lights in the shallow rear skirt */, `${t}: "${n}": ${s}`); }
    await press(host, fresh); const a = await ev(state); await press(host, list.find(n => n !== fresh)); const b = await ev(state);
    ok(JSON.stringify(a) !== JSON.stringify(b), `${t}: a card changes the part`); for (const k of still || []) ok(a[k] === b[k], `${t}: ${k} stays`);
    await undo(); ok(JSON.stringify(await ev(state)) === JSON.stringify(a) && await on(host) === fresh, `${t}: Undo brings the part and the lit card back (${await on(host)})`);
    return list;
  };
  await tab("skid"); await ev(() => { for (const [k, v] of [["widY", 74], ["aPockW", 7.2]]) { const e = document.getElementById("sk-" + k); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); } }); await settle();
  ok((await pickAll("skid", "#sk-endShapes", "Standard 40°", () => SkidApp.getState(), ["lenX", "widY", "thkZ", "aPockW", "patId", "presetBody"])).length === 3, "skid: 3 end shapes");
  // End B keeps the bolt and pockets in effect when a card unties the two ends, and its own ones when a card would tie them
  { const P = () => ev(() => SkidApp.readP()); let p = await P(); await press("#sk-endShapes", "Long front 22°"); p = await P(); ok(!p.bSame && p.bPockW === p.aPockW && p.aPockW === 7.2, `skid: End B keeps its pockets when the ends come apart (${p.bPockW})`);
    await ev(() => { const e = document.getElementById("sk-bPockW"); e.value = 8; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }); await settle(); await press("#sk-endShapes", "Smooth 30°"); p = await P();
    ok(!p.bSame && p.bPockW === 8 && p.bRampAng === 30 && await on("#sk-endShapes") === "Smooth 30°", `skid: End B keeps its own pockets, and the card is lit (${p.bPockW}, ${await on("#sk-endShapes")})`); }
  ok((await pickAll("slider", "#sl-quickCards", "Curved underside", () => SliderApp.getState(), ["chassisWidth", "nozzle"])).length === 7, "sliders: 7 quick builds");
  // the first card is the fresh page's own slider
  { await ev(() => document.getElementById("sl-reset").click()); await settle(); const a = await ev(() => SliderApp.getState()); await press("#sl-quickCards", "Through-body mount"); await press("#sl-quickCards", "Curved underside"); const b = await ev(() => SliderApp.getState());
    const off = Object.keys(a).filter(k => !/^_open$/.test(k) && JSON.stringify(a[k]) !== JSON.stringify(b[k])); const build = await ev(() => { const l = SliderApp.last(); return l.built.pos ? l.built.pos.length : 0; });
    ok(off.every(k => /^(int[A-Z]|_intMounts|tabCounterbore|counterbore|mountHoleDia|.*HoleDia$)/.test(k)), `sliders: Through-body, then Curved = the fresh slider, but for unused bolt sizes (${off.map(k => `${k} ${JSON.stringify(a[k])}>${JSON.stringify(b[k])}`)}) ${build}`); }
  ok((await pickAll("bumper", "#bp-quickCards", "Measured bar stack", () => BumperApp.getState(), ["bbFrameW"])).length === 12, "front bumper: 12 quick builds");
  // the button says which style it starts over, also after a reload with a change on top
  { const go = () => ev(() => document.getElementById("bp-quickGo").textContent); await press("#bp-quickCards", "Prerunner"); ok(await go() === "Start over: Prerunner", "front bumper: " + await go()); await undo(); ok(await go() === "Start over: " + await on("#bp-quickCards"), "front bumper, after Undo: " + await go()); }
  ok((await pickAll("rearBumper", "#rb-quickCards", "Rear step", () => RearBumperApp.getState(), ["bbFrameW"])).length === 9, "rear bumper: 9 quick builds");
  // a wide frame widens the frame-width body with the mounts, and its card stays lit
  await tab("bumper"); await ev(() => { const f = document.getElementById("bp-followSkid"); if (f.checked) f.click(); const e = document.getElementById("bp-bbFrameW"); e.value = 120; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }); await settle(); await press("#bp-quickCards", "Frame-width (104)");
  ok(await ev(() => +document.getElementById("bp-bfW").value > 120) && await on("#bp-quickCards") === "Frame-width (104)" && !/^Fix/.test(await status()), "front bumper: Frame-width follows a 120 wide frame: " + await status());
  // the label and the search reach the cards through the select they stand in for
  ok(await ev(() => { document.getElementById("bp-quick").focus(); return document.activeElement.classList.contains("scCard"); }), "focus on the list goes to the lit card");
  ok((await pickAll("flatbed", "#fb-pbody .styleStrip", "Flatbed", () => { const r = JSON.parse(JSON.stringify(FlatbedApp._test.state.recipe)); return { r: JSON.stringify(r), veh: JSON.stringify(r.veh), rail: JSON.stringify(r.rail) }; }, ["veh", "rail"])).length === 10, "flatbed: 10 cards");
  ok(!errs.length, "no page errors: " + errs.join(" / "));
  await browser.close(); console.log(`style-cards: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
