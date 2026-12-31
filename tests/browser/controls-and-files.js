#!/usr/bin/env node
/*
 * v0.17.0: every control on every tab, and every way a design is saved and loaded.
 *
 *   node tests/browser/controls-and-files.js [--tabs=skid,slider] [--report=out.json] [--quick]
 *
 * Per design tab, on a fresh page in Advanced:
 *   A. Static: every control's opening value is valid for its own limits (no out-of-range or off-step value a slider would
 *      snap), its slider covers it, it has a label and a "?" whose text isn't empty, and the "default …" the "?" quotes is
 *      the value the control opens at. No two elements share an id.
 *   B. Each control is changed on its own (a number by a step, the next option of a select, a tick box toggled). The tab's
 *      design file must change, unless the control is a known tool / view-only control; no page error; no NaN or a new
 *      null in the design. Then the design file from before is imported again, and it must give back the same design
 *      (so a load is a true round trip from every one-change design).
 *   C. Many controls changed at once (seeded), then the design must come back unchanged through: its own design file on a
 *      fresh page, the whole-set design file, and the #cfg= link opened in a new page.
 * Reports every finding; exits 1 on a failure. Tool / view-only controls (never saved, by design) are listed, not failed.
 */
"use strict";
const path = require("path"), fs = require("fs");
const { launch, idle, offline } = require("./helpers");
const ROOT = path.join(__dirname, "..", "..");
const PAGE = "file://" + path.join(ROOT, "dist", "rock_slider_skid_designer.html");
const arg = (k, d) => { const a = process.argv.find(x => x.startsWith("--" + k + "=")); return a ? a.slice(k.length + 3) : d; };
const QUICK = process.argv.includes("--quick");
const KIND = { skid: "skid", slider: "slider", bumper: "bumper", rearBumper: "rearBumper", flatbed: "flatbed", accessories: "accessory", bodyMount: "bodyMount",
  batteryTray: "batteryTray", standoff: "standoff", links: "links", geometry: "geometry", plate: "plate", gear: "gear", gearing: "gearing", weight: "weight", bodyKit: "bodyKit", railSaddle: "railSaddle" };
const PRE = { skid: "sk", slider: "sl", bumper: "bp", rearBumper: "rb", flatbed: "fb", accessories: "ac", bodyMount: "bm", batteryTray: "bt", standoff: "so",
  links: "lk", geometry: "ge", plate: "pl", gear: "gr", gearing: "gx", weight: "wt", bodyKit: "bk", railSaddle: "rs" }; // v0.19.0: the Body mounts tab's Rail saddle pane (no button of its own)
const TABS = arg("tabs", Object.keys(KIND).join(",")).split(",");

let fails = 0, passes = 0; const findings = [];
const ok = (c, m, extra) => { if (c) { passes++; } else { fails++; console.log("  FAIL " + m); findings.push({ level: "fail", m, extra }); } };
const note = (m, extra) => { console.log("  note " + m); findings.push({ level: "note", m, extra }); };

/* ---- in-page helpers (stringified into the page once) ---- */
const PAGE_HELPERS = () => {
  window.__A = {
    pane: pre => document.getElementById(pre + "-app"),
    controls(pre) {
      const pane = this.pane(pre); if (!pane) return [];
      return [...pane.querySelectorAll("input[id],select[id],textarea[id]")].filter(el => !el.classList.contains("nrRange") && !el.classList.contains("nrBox")
        && !["file", "button", "submit", "hidden"].includes(el.type));
    },
    visible: el => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length) && !el.closest("[hidden]"),
    design(kind) { const f = Shell.designFile(kind); const o = JSON.parse(f.text); return JSON.stringify(o.design !== undefined ? o.design : o.recipe); },
    file(kind) { return Shell.designFile(kind).text; },
    fire(el) { el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); },
    valueOf(el) { return el.type === "checkbox" || el.type === "radio" ? el.checked : el.value; },
    snapshot(pre) { const o = {}; this.controls(pre).forEach(el => { o[el.id] = this.valueOf(el); }); return o; },
    // one change to a control: returns a description, or null when it can't be changed
    perturb(el, force) {
      if (el.readOnly) return null;
      if (el.disabled) { if (!force) return null; el.disabled = false; const r = this.perturb(el, false); el.disabled = true; return r && r + " (while greyed)"; }
      if (el.tagName === "SELECT") {
        const opts = [...el.options].filter(o => !o.disabled && !o.hidden); if (opts.length < 2) return null;
        const i = opts.findIndex(o => o.value === el.value), nx = opts[(i + 1) % opts.length];
        const was = el.value; el.value = nx.value; this.fire(el); return `${was} → ${nx.value}`;
      }
      if (el.type === "checkbox") { el.checked = !el.checked; this.fire(el); return `→ ${el.checked}`; }
      if (el.type === "radio") { if (el.checked) return null; el.checked = true; this.fire(el); return "→ picked"; }
      if (el.type === "number" || el.type === "range") {
        const n = s => { const x = parseFloat(s); return isFinite(x) ? x : null; };
        const mn = n(el.min), mx = n(el.max), st = n(el.step);
        let v = n(el.value); const auto = v === null; if (auto) v = n(el.placeholder); if (v === null) v = mn !== null ? mn : 1;
        let d = st && st > 0 ? st : Math.max(0.5, Math.abs(v) * 0.1);
        if (!st || st <= 0) d = +d.toPrecision(2);
        let nv = v + d; if (mx !== null && nv > mx + 1e-9) nv = v - d; if (mn !== null && nv < mn - 1e-9) nv = mn !== null && mx !== null ? (mn + mx) / 2 : v;
        if (st && st > 0) { const base = mn !== null ? mn : 0; nv = base + Math.round((nv - base) / st) * st; }
        nv = +nv.toFixed(6); if (nv === v && !auto) return null;
        const was = el.value; el.value = String(nv); this.fire(el); return `${was === "" ? "(auto)" : was} → ${nv}`;
      }
      if (el.type === "text" || el.tagName === "TEXTAREA") return null; // typed lists: covered by the files round trip
      return null;
    },
    rowInfo(el) {
      const row = el.closest(".row") || el.closest("label") || el.parentElement;
      const lab = row && row.querySelector("label"); const q = row && row.querySelector(".qtip");
      return { label: lab ? lab.textContent.replace(/\?$/, "").trim() : "", hasQ: !!q, q };
    },
    tipText(q) { if (!q) return ""; q.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })); const p = document.getElementById("qtipPop"); const t = p ? p.innerText : "";
      q.dispatchEvent(new MouseEvent("mouseout", { bubbles: true })); return t; },
  };
};

async function freshPage(browser, hash) {
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1500, height: 950 } });
  await offline(ctx, { theme: null, pose: null, oldBatteryFresh: false }); // v0.31.1: no older page here, so the real fresh tray
  await ctx.addInitScript(() => { try { localStorage.setItem("rssd.mode", "advanced"); } catch (_) {} });
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", e => errs.push(String(e && e.message || e)));
  await page.goto(PAGE + (hash || "")); await page.waitForFunction(() => typeof Shell !== "undefined" && Shell.whenIdle, null, { timeout: 60000 });
  await idle(page); await page.evaluate(PAGE_HELPERS);
  return { ctx, page, errs };
}
async function openTab(page, tab) {
  if (tab === "railSaddle") { await page.click('#tabBar [data-tab="bodyMount"]'); await idle(page); await page.click('#bm-mountSw [data-kind="railsaddle"]'); } // v0.19.0: through the Mount switch
  else await page.click(`#tabBar [data-tab="${tab}"]`);
  await idle(page);
  await page.evaluate(() => { if (typeof TabKit !== "undefined") TabKit.setMode("advanced"); }); await idle(page);
  // every section open, so every control can be seen (Expand all where the tab has it; the folded-in tabs' sections otherwise)
  await page.evaluate(tab => { const pre = { skid: "sk", slider: "sl", bumper: "bp", rearBumper: "rb", flatbed: "fb", accessories: "ac", bodyMount: "bm", batteryTray: "bt", standoff: "so", links: "lk", geometry: "ge", plate: "pl", gear: "gr", gearing: "gx", weight: "wt", bodyKit: "bk", railSaddle: "rs" }[tab];
    const b = document.getElementById(pre + "-expandAll"); if (b) b.click();
    const pane = document.getElementById(pre + "-app"); if (pane) { pane.querySelectorAll("fieldset.collapsed,.collapsed").forEach(f => f.classList.remove("collapsed")); pane.querySelectorAll("details:not([open])").forEach(d => { d.open = true; }); } }, tab);
  await idle(page);
}
const sameJSON = (a, b) => { try { const n = o => o && typeof o === "object" ? (Array.isArray(o) ? o.map(n) : Object.keys(o).sort().reduce((r, k) => (r[k] = n(o[k]), r), {})) : o; return JSON.stringify(n(JSON.parse(a))) === JSON.stringify(n(JSON.parse(b))); } catch (_) { return a === b; } };
const hasNaN = s => /NaN|Infinity/.test(s);
const nullKeys = s => { const out = new Set(); (function walk(o, p) { if (o === null) { out.add(p); return; } if (typeof o === "object") for (const k in o) walk(o[k], p + "." + k); })(JSON.parse(s), ""); return out; };

(async () => {
  const browser = await launch();
  const report = {};
  for (const tab of TABS) {
    const kind = KIND[tab], pre = PRE[tab];
    console.log(`\n== ${tab}`);
    const R = report[tab] = { controls: 0, saved: [], notSaved: [], cantChange: [], static: [], roundTrip: [] };
    let { ctx, page, errs } = await freshPage(browser);
    await openTab(page, tab);
    /* A. static */
    const st = await page.evaluate(pre => {
      const A = window.__A, out = [];
      const ids = {}; document.querySelectorAll("[id]").forEach(e => { ids[e.id] = (ids[e.id] || 0) + 1; });
      const dup = Object.keys(ids).filter(k => ids[k] > 1);
      A.controls(pre).forEach(el => {
        const r = { id: el.id, type: el.type || el.tagName.toLowerCase(), vis: A.visible(el), value: A.valueOf(el), issues: [] };
        if (el.type === "number" || el.type === "range") {
          const v = el.validity; if (!v.valid) r.issues.push(Object.keys(Object.getOwnPropertyDescriptors(Object.getPrototypeOf(v))).filter(k => k !== "valid" && v[k] === true).join("+") + ` (value ${el.value}, min ${el.min}, max ${el.max}, step ${el.step})`);
          const wrap = el.closest(".nrPair"); if (wrap && wrap.classList.contains("past") && el.value !== "") r.issues.push(`the slider doesn't reach ${el.value}`);
        }
        if (el.tagName === "SELECT" && el.selectedIndex < 0) r.issues.push("no option selected");
        if (r.vis && el.closest(".row")) {
          const info = A.rowInfo(el);
          if (!info.label) r.issues.push("no label");
          if (!info.hasQ) r.issues.push('no "?"');
          else { const t = A.tipText(info.q); r.tip = t; if (!t.trim()) r.issues.push('"?" is empty');
            const m = /default ([^·\n]+)/.exec(t); if (m) { const d = m[1].trim(); r.tipDefault = d;
              const cur = el.tagName === "SELECT" ? (el.selectedOptions[0] ? el.selectedOptions[0].textContent.trim() : "") : el.type === "checkbox" ? (el.checked ? "on" : "off") : el.value;
              const dn = parseFloat(d), cn = parseFloat(cur);
              const same = d === cur || d.startsWith(cur + " ") || (isFinite(dn) && isFinite(cn) && Math.abs(dn - cn) < 1e-6) || (cur === "" && /auto/i.test(d));
              if (!same) r.issues.push(`"?" says default ${d}, opens at ${cur === "" ? "(blank)" : cur}`); } }
        }
        out.push(r);
      });
      return { out, dup };
    }, pre);
    ok(st.dup.length === 0, `${tab}: duplicate ids on the page: ${st.dup.slice(0, 8).join(", ")}`);
    R.controls = st.out.length;
    for (const r of st.out) if (r.issues.length) { R.static.push(r); r.issues.forEach(i => (/default|slider|Underflow|Overflow|badInput|no option/i.test(i) ? ok(false, `${tab} #${r.id}: ${i}`) : note(`${tab} #${r.id}: ${i}`))); }
    console.log(`  ${st.out.length} controls, ${st.out.filter(r => r.vis).length} visible in Advanced`);

    /* B. one change at a time */
    const baseFile = await page.evaluate(k => __A.file(k), kind), base = await page.evaluate(k => __A.design(k), kind);
    const baseNulls = nullKeys(base);
    const ids = st.out.map(r => r.id);
    const limit = QUICK ? 40 : ids.length;
    for (const id of ids.slice(0, limit)) {
      const how = await page.evaluate(id => { const el = document.getElementById(id); return el ? __A.perturb(el, true) : null; }, id);
      if (!how) { R.cantChange.push(id); continue; }
      await idle(page);
      const d = await page.evaluate(k => __A.design(k), kind);
      if (hasNaN(d)) ok(false, `${tab} #${id} (${how}): NaN or Infinity in the design`);
      const nn = [...nullKeys(d)].filter(k => !baseNulls.has(k)); if (nn.length) note(`${tab} #${id} (${how}): new null in the design at ${nn.slice(0, 3).join(", ")}`);
      if (!sameJSON(d, base)) R.saved.push(id); else R.notSaved.push({ id, how });
      if (errs.length) { ok(false, `${tab} #${id} (${how}): page error: ${errs.join(" | ").slice(0, 300)}`); errs.length = 0; }
      // back to the base design through its own file
      const res = await page.evaluate(([t, lbl]) => { const r = Shell.importText(t, lbl, null); return r && (r.ok !== false); }, [baseFile, "base.json"]);
      await idle(page);
      const back = await page.evaluate(k => __A.design(k), kind);
      if (!res || !sameJSON(back, base)) {
        ok(false, `${tab} #${id} (${how}): importing the design file didn't give the design back`, { diff: diffKeys(base, back) });
        // start over on a fresh page so one failure doesn't cascade
        await ctx.close(); ({ ctx, page, errs } = await freshPage(browser)); await openTab(page, tab);
      } else passes++;
    }
    console.log(`  changed one by one: ${R.saved.length} saved in the design, ${R.notSaved.length} not saved, ${R.cantChange.length} not changeable here`);
    if (R.notSaved.length) note(`${tab}: not in the design file (check each is a tool / view control): ${R.notSaved.map(x => x.id).join(", ")}`);

    /* C. many at once, then every way back */
    // with the tab in the set (or the set ZIP), as a saved set would have it: the link and the set file carry it then
    await page.evaluate(pre => { const c = document.getElementById(pre + "-inSet") || document.getElementById(pre + "-inZip");
      if (c && !c.checked) { c.checked = true; c.dispatchEvent(new Event("input", { bubbles: true })); c.dispatchEvent(new Event("change", { bubbles: true })); } }, pre);
    await idle(page);
    const seedIds = R.saved.filter((_, i) => i % 3 === 0);
    for (const id of seedIds) { await page.evaluate(id => { const el = document.getElementById(id); if (el) __A.perturb(el, false); }, id); await idle(page); }
    await idle(page);
    const d1 = await page.evaluate(k => __A.design(k), kind), f1 = await page.evaluate(k => __A.file(k), kind), set1 = await page.evaluate(() => __A.file("set"));
    const snap1 = await page.evaluate(pre => __A.snapshot(pre), pre);
    await page.evaluate(() => Shell.persistQuiet()); await idle(page); await page.waitForTimeout(600); await idle(page);
    const hash = await page.evaluate(() => location.hash);
    ok(!sameJSON(d1, base), `${tab}: ${seedIds.length} controls changed at once give a new design`);
    if (errs.length) { ok(false, `${tab}: page error after many changes: ${errs.join(" | ").slice(0, 300)}`); errs.length = 0; }
    await ctx.close();
    // (1) its own file on a fresh page
    ({ ctx, page, errs } = await freshPage(browser)); await openTab(page, tab);
    let r = await page.evaluate(([t]) => Shell.importText(t, "f1.json", null), [f1]); await idle(page);
    let d = await page.evaluate(k => __A.design(k), kind), snap = await page.evaluate(pre => __A.snapshot(pre), pre);
    ok(r && r.ok !== false && sameJSON(d, d1), `${tab}: its design file loads back on a fresh page`, { diff: diffKeys(d1, d) });
    const cdiff = Object.keys(snap1).filter(k => snap1[k] !== snap[k]);
    if (cdiff.length) note(`${tab}: after loading its file, controls show different values (view / tool state?): ${cdiff.slice(0, 10).map(k => `${k} ${snap1[k]}→${snap[k]}`).join(", ")}`);
    // (2) the whole-set file
    await ctx.close(); ({ ctx, page, errs } = await freshPage(browser)); await openTab(page, tab);
    r = await page.evaluate(([t]) => Shell.importText(t, "set.json", null), [set1]); await idle(page); await openTab(page, tab);
    d = await page.evaluate(k => __A.design(k), kind);
    ok(r && r.ok !== false && sameJSON(d, d1), `${tab}: the whole-set design file loads it back`, { diff: diffKeys(d1, d) });
    await ctx.close();
    // (3) the link
    ({ ctx, page, errs } = await freshPage(browser, hash)); await openTab(page, tab);
    d = await page.evaluate(k => __A.design(k), kind);
    ok(/^#(cfg|z)=/.test(hash), `${tab}: the page keeps a #cfg= link (${hash.slice(0, 12)}…)`);
    ok(sameJSON(d, d1), `${tab}: the link (${hash.length} chars) opens the same design`, { diff: diffKeys(d1, d) });
    ok(errs.length === 0, `${tab}: no page errors loading (${errs.join(" | ").slice(0, 200)})`);
    await ctx.close();
  }
  await browser.close();
  const out = arg("report", ""); if (out) fs.writeFileSync(out, JSON.stringify({ report, findings }, null, 1));
  console.log(`\n${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });

function diffKeys(a, b) {
  try { const A = JSON.parse(a), B = JSON.parse(b), out = [];
    (function walk(x, y, p) { if (JSON.stringify(x) === JSON.stringify(y)) return; if (x && y && typeof x === "object" && typeof y === "object") { for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) walk(x[k], y[k], p + "." + k); } else out.push(`${p}: ${JSON.stringify(x)} → ${JSON.stringify(y)}`); })(A, B, "");
    return out.slice(0, 12); } catch (_) { return null; }
}
