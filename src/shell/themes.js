/* ============================================================================
   THEMES and FONTS (UI_Dimensions_Controls_Themes_Spec.md §9). Loaded in <head>
   so the saved theme is on before the first paint.
   How: every colour the page used before v0.7.0 (the Classic palette) has a
   role. At build time the CSS's Classic colours become var(--c-XXXXXX, #XXXXXX)
   (build.js), so Classic is exactly the older look; a theme sets --c-XXXXXX to
   its colour for that role, plus the named tokens (--ink, --signal, …). Canvas
   drawings are translated as they are drawn (fillStyle / strokeStyle), and the
   3D view's colours through Theme.tc. Exports (STL, 3MF, SVG, DXF) never change.
   The choice is kept in this browser only (rssd.theme, rssd.font).
   ========================================================================== */
const Theme = (() => {
  const T = {};
  // Classic colour → role
  const CLASSIC = {
    "0C1216": "ink", "131C22": "panel", "0F171C": "panel2", "0F1B22": "raise", "22323C": "rule", "1B2C36": "rule2", "16222A": "view",
    "DEE9EF": "text", "7A929E": "muted", "8FA3AE": "steel", "43555F": "dim", "B9C9D1": "dimLine",
    "35A7E0": "accent", "06222E": "onAccent", "E9A13B": "warn", "1A1206": "onWarn", "F2B355": "warnLight",
    "E0604B": "bad", "D04A2A": "badDark", "D9734E": "coral", "5FAF7A": "ok", "39B54A": "green2", "06180C": "onOk",
    "C98A3A": "slider", "2E9BD6": "skid", "2A7AD0": "skidDark", "B48CE6": "adaptor", "B58AD6": "violet2", "160C1E": "onViolet",
    "F2EFE6": "ivory", "C9D3D9": "grey1", "9AA5B1": "grey2", "6E8BD6": "blue", "3A4A54": "dark", "9FD4F0": "sky", "0A1015": "ground",
    // lesser Classic colours, on the nearest role
    "101920": "panel2", "1E0C06": "onWarn", "1E1606": "onWarn", "56707D": "dim", "5BC08A": "ok", "C9A13B": "warn", "C9A262": "warn", "D08A2A": "warn", "F3B1A6": "bad"
  };
  const ROLES = [...new Set(Object.values(CLASSIC))];
  const classic = {}; Object.entries(CLASSIC).forEach(([h, r]) => { if (!classic[r]) classic[r] = "#" + h; }); // the first Classic colour of each role
  /* v0.14.0 (Release C): three themes, Dark (the default), Light and High contrast, with one accent taken from the hobby
     (safety orange) and no mood blurbs. Classic (the colours the CSS is written in) stays for the tests and for anyone who
     had it saved; the five older themes open as Dark. */
  const THEMES = {
    classic: { name: "Classic", vals: classic, accent2: "#E9A13B", info: "#7A929E", font: 2, motif: null, hidden: true },
    dark: { name: "Dark", font: 8, motif: null,
      vals: { ink: "#101112", panel: "#17181A", panel2: "#131416", raise: "#1D1E21", rule: "#2C2E32", rule2: "#232528", view: "#141517", text: "#ECEAE6", muted: "#A6A29B", steel: "#BFBBB3", dim: "#4F4D49", dimLine: "#E6E1D6",
        accent: "#FF7A1F", onAccent: "#1A0B00", warn: "#F0C43C", onWarn: "#1A1400", warnLight: "#F5D672", bad: "#F25C4C", badDark: "#C84332", coral: "#E88A5E", ok: "#6DCB8F", green2: "#55B479", onOk: "#061A0D",
        slider: "#E39A4A", skid: "#8DB2DB", skidDark: "#6C91BA", adaptor: "#B9A7F0", violet2: "#A994E6", onViolet: "#120C22", ivory: "#F0ECE2", grey1: "#CCC8C0", grey2: "#A19D96", blue: "#8FA6E6", dark: "#3C3B38", sky: "#D8D3C8", ground: "#101112" },
      accent2: "#F0C43C", info: "#8DB2DB" },
    light: { name: "Light", font: 8, motif: null,
      vals: { ink: "#EFEDE8", panel: "#FBFAF7", panel2: "#F4F2EE", raise: "#FFFFFF", rule: "#D6D2CA", rule2: "#E3DFD8", view: "#E7E4DE", text: "#1C1B19", muted: "#5C5953", steel: "#46443F", dim: "#A8A49C", dimLine: "#34322E",
        accent: "#B8420E", onAccent: "#FFFFFF", warn: "#8A5A00", onWarn: "#FFFFFF", warnLight: "#A86F0B", bad: "#B42318", badDark: "#8F1C13", coral: "#A9502B", ok: "#1D7A3C", green2: "#27894A", onOk: "#FFFFFF",
        slider: "#C9711F", skid: "#3F72AD", skidDark: "#2D5C91", adaptor: "#7A5BC4", violet2: "#6C50B2", onViolet: "#FFFFFF", ivory: "#2A2824", grey1: "#54514B", grey2: "#77736C", blue: "#3E5FB0", dark: "#C7C2B8", sky: "#2E5E8E", ground: "#E7E4DE" },
      accent2: "#8A5A00", info: "#2E5E8E" },
    contrast: { name: "High contrast", font: 8, motif: null,
      vals: { ink: "#000000", panel: "#0A0A0A", panel2: "#050505", raise: "#141414", rule: "#8C8C8C", rule2: "#5E5E5E", view: "#000000", text: "#FFFFFF", muted: "#D9D9D9", steel: "#E8E8E8", dim: "#9E9E9E", dimLine: "#FFFFFF",
        accent: "#00D8FF", onAccent: "#000000", warn: "#FFD21F", onWarn: "#000000", warnLight: "#FFE272", bad: "#FF6161", badDark: "#FF3B3B", coral: "#FF9E6B", ok: "#45FF85", green2: "#2EE36D", onOk: "#000000",
        slider: "#FF9C24", skid: "#69B7FF", skidDark: "#4A98E6", adaptor: "#DCA3FF", violet2: "#CB8EFA", onViolet: "#000000", ivory: "#FFFFFF", grey1: "#E6E6E6", grey2: "#C2C2C2", blue: "#8FB0FF", dark: "#4D4D4D", sky: "#C7F2FF", ground: "#000000" },
      accent2: "#FFD21F", info: "#69B7FF" }
  };
  const ORDER = ["dark", "light", "contrast"];
  const DEFAULT = "dark";
  const RETIRED = { nightdraft: "dark", sidewall: "dark", trailhead: "dark", heattint: "dark", brass: "dark" }; // older saved themes
  // font pairs (§9.4): display + mono; "families" is the Google Fonts request for the pair
  const FONTS = [
    null,
    { name: "Instrument Sans + DM Mono", disp: '"Instrument Sans",system-ui,sans-serif', mono: '"DM Mono",ui-monospace,SFMono-Regular,Menlo,monospace', families: "family=Instrument+Sans:wght@500;600&family=DM+Mono:wght@400;500" },
    { name: "Space Grotesk + IBM Plex Mono", disp: '"Space Grotesk",system-ui,sans-serif', mono: '"IBM Plex Mono",ui-monospace,SFMono-Regular,Menlo,monospace', families: "family=IBM+Plex+Mono:wght@400;500;600&family=Space+Grotesk:wght@500;700" },
    { name: "IBM Plex Sans Condensed + IBM Plex Mono", disp: '"IBM Plex Sans Condensed","Arial Narrow",system-ui,sans-serif', mono: '"IBM Plex Mono",ui-monospace,SFMono-Regular,Menlo,monospace', families: "family=IBM+Plex+Sans+Condensed:wght@500;600&family=IBM+Plex+Mono:wght@400;500;600" },
    { name: "Archivo Expanded + JetBrains Mono", disp: '"Archivo",system-ui,sans-serif', mono: '"JetBrains Mono",ui-monospace,Menlo,monospace', families: "family=Archivo:wdth,wght@112,500;112,700&family=JetBrains+Mono:wght@400;500", stretch: "112%" },
    { name: "Saira Semi Condensed + Martian Mono", disp: '"Saira Semi Condensed",system-ui,sans-serif', mono: '"Martian Mono",ui-monospace,SFMono-Regular,Menlo,monospace', families: "family=Saira+Semi+Condensed:wght@500;600;700&family=Martian+Mono:wght@400;500", monoSize: ".92em" },
    { name: "Manrope + JetBrains Mono", disp: '"Manrope",system-ui,sans-serif', mono: '"JetBrains Mono",ui-monospace,Menlo,monospace', families: "family=Manrope:wght@500;700&family=JetBrains+Mono:wght@400;500" },
    { name: "Fraunces + DM Mono", disp: '"Fraunces",Georgia,serif', mono: '"DM Mono",ui-monospace,SFMono-Regular,Menlo,monospace', families: "family=Fraunces:opsz,wght@9..144,500;9..144,600&family=DM+Mono:wght@400;500" },
    { name: "IBM Plex Sans + IBM Plex Mono", disp: '"IBM Plex Sans",system-ui,-apple-system,"Segoe UI",sans-serif', mono: '"IBM Plex Mono",ui-monospace,SFMono-Regular,Menlo,monospace', families: "family=IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600" }
  ];
  // the six pairs the Font setting offers (§9.4 table); Manrope (Heat Tint's own) is reached through Theme default
  const FONT_CHOICES = [1, 2, 3, 4, 5, 7];
  /* motifs: small inline SVG patterns in the theme's accent, ≤ 5 % alpha (§9.2) */
  const svgUrl = s => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;
  function motif(kind, c) {
    if (kind === "iso") return svgUrl(`<svg xmlns='http://www.w3.org/2000/svg' width='24' height='41.57'><path d='M0 0L24 41.57M24 0L0 41.57M0 20.78H24' stroke='${c}' stroke-width='.6' opacity='.05'/></svg>`);
    if (kind === "tread") return svgUrl(`<svg xmlns='http://www.w3.org/2000/svg' width='28' height='14'><path d='M0 14L7 5L14 14M14 14L21 5L28 14' fill='none' stroke='${c}' stroke-width='3.2' opacity='.05'/></svg>`);
    if (kind === "topo") return svgUrl(`<svg xmlns='http://www.w3.org/2000/svg' width='240' height='120'><g fill='none' stroke='${c}' opacity='.05'><path d='M-10 60C40 10 100 110 160 50S260 20 280 70'/><path d='M-10 84C50 36 110 132 170 74S260 48 280 94'/><path d='M-10 36C44 -12 96 84 156 24S256 -4 280 44'/><path d='M-10 108C56 62 116 152 176 98S262 74 280 116'/></g></svg>`);
    if (kind === "rings") return svgUrl(`<svg xmlns='http://www.w3.org/2000/svg' width='320' height='160'><g fill='none' stroke='${c}' opacity='.06'>${[14, 26, 38, 50, 62, 74, 86, 98, 110].map(r => `<circle cx='290' cy='20' r='${r}'/>`).join("")}</g></svg>`);
    if (kind === "knurl") return svgUrl(`<svg xmlns='http://www.w3.org/2000/svg' width='8' height='8'><path d='M0 8L8 0M0 0L8 8' stroke='${c}' stroke-width='.7' opacity='.06'/></svg>`);
    return "none";
  }
  /* ---- state ---- */
  const get = (k, d) => { try { return localStorage.getItem(k) || d; } catch (_) { return d; } };
  let cur = get("rssd.theme", DEFAULT); if (RETIRED[cur]) cur = RETIRED[cur]; if (!THEMES[cur]) cur = DEFAULT;
  let font = "theme"; // v0.14.0: one font pair; the older Font setting (rssd.font) is no longer offered or read
  let map = {}; // Classic hex (upper, no #) → this theme's hex
  const fontOf = () => FONTS[font !== "theme" && FONTS[+font] ? +font : THEMES[cur].font];
  function loadFont(f) {
    if (!f || !f.families) return; const id = "font-" + f.families.length + "-" + f.families.slice(7, 30).replace(/\W/g, "");
    if (document.getElementById(id)) return;
    const l = document.createElement("link"); l.id = id; l.rel = "stylesheet"; l.href = "https://fonts.googleapis.com/css2?" + f.families + "&display=swap"; document.head.appendChild(l);
  }
  function apply(id, preview) {
    id = RETIRED[id] || (THEMES[id] ? id : DEFAULT); // an older theme's name opens as Dark
    const th = THEMES[id], R = document.documentElement, st = R.style, v = th.vals;
    map = {}; Object.entries(CLASSIC).forEach(([h, r]) => { if (id !== "classic") map[h] = v[r].slice(1).toUpperCase(); });
    Object.entries(CLASSIC).forEach(([h, r]) => { if (id === "classic") st.removeProperty("--c-" + h); else st.setProperty("--c-" + h, v[r]); });
    const tok = { "--ink": v.ink, "--panel": v.panel, "--panel2": v.panel2, "--raise": v.raise, "--rule": v.rule, "--text": v.text, "--muted": v.muted, "--dim": v.dim,
      "--signal": v.accent, "--accent": v.accent, "--on-accent": v.onAccent, "--amber": v.warn, "--warn": v.warn, "--bad": v.bad, "--ok": v.ok, "--slider": v.slider,
      "--dim-line": v.dimLine, "--dim-text": id === "classic" ? null : v.text, "--accent-2": th.accent2, "--info": th.info, "--accent-grad": th.grad || null };
    Object.entries(tok).forEach(([k, x]) => { if (id === "classic" || x == null) st.removeProperty(k); else st.setProperty(k, x); });
    const f = fontOf(); loadFont(f);
    if (id === "classic" && font === "theme") { st.removeProperty("--disp"); st.removeProperty("--mono"); st.removeProperty("--disp-stretch"); }
    else { st.setProperty("--disp", f.disp); st.setProperty("--mono", f.mono); if (f.stretch) st.setProperty("--disp-stretch", f.stretch); else st.removeProperty("--disp-stretch"); }
    const m = motif(th.motif, v.accent); if (th.motif) st.setProperty("--motif", m); else st.removeProperty("--motif");
    R.dataset.theme = id; R.classList.toggle("hexTips", !!th.hexTips);
    if (!preview) { cur = id; try { localStorage.setItem("rssd.theme", id); } catch (_) {} }
    try { window.dispatchEvent(new CustomEvent("themechange", { detail: { id } })); } catch (_) {}
  }
  /* ---- translating a Classic colour for drawing (canvases, the 3D view) ---- */
  const hex2 = n => n.toString(16).padStart(2, "0");
  T.tc = c => {
    if (typeof c === "number") { const h = c.toString(16).padStart(6, "0").toUpperCase(), m = map[h]; return m ? parseInt(m, 16) : c; }
    if (typeof c !== "string") return c;
    let mm = /^#([0-9a-f]{6})$/i.exec(c); if (mm) { const m = map[mm[1].toUpperCase()]; return m ? "#" + m : c; }
    mm = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(c);
    if (mm) { const h = (hex2(+mm[1]) + hex2(+mm[2]) + hex2(+mm[3])).toUpperCase(), m = map[h]; if (!m) return c;
      const r = parseInt(m.slice(0, 2), 16), g = parseInt(m.slice(2, 4), 16), b = parseInt(m.slice(4, 6), 16); return mm[4] != null ? `rgba(${r},${g},${b},${mm[4]})` : `rgb(${r},${g},${b})`; }
    return c;
  };
  // canvases: every fillStyle / strokeStyle / gradient stop goes through tc (Classic: unchanged)
  (function patchCanvas() {
    if (typeof CanvasRenderingContext2D === "undefined") return;
    const P = CanvasRenderingContext2D.prototype;
    ["fillStyle", "strokeStyle", "shadowColor"].forEach(k => { const d = Object.getOwnPropertyDescriptor(P, k); if (!d || !d.set) return;
      Object.defineProperty(P, k, { configurable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, T.tc(v)); } }); });
    if (typeof CanvasGradient !== "undefined") { const a = CanvasGradient.prototype.addColorStop; CanvasGradient.prototype.addColorStop = function (o, c) { return a.call(this, o, T.tc(c)); }; }
  })();
  /* ---- the picker (Theme button in the shell header) ---- */
  T.initPicker = () => {
    const bar = document.getElementById("shellTools"); if (!bar) return;
    const btn = document.createElement("button"); btn.type = "button"; btn.id = "themeBtn"; btn.className = "shellBtn"; btn.textContent = "Theme"; btn.setAttribute("aria-haspopup", "true"); btn.setAttribute("aria-expanded", "false");
    const pop = document.createElement("div"); pop.id = "themePop"; pop.hidden = true; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", "Theme");
    const chips = v => ["panel", "text", "accent", "skid", "slider", "warn"].map(k => `<i style="background:${v[k]}"></i>`).join("");
    pop.innerHTML = `<div class="thGrid" role="listbox" aria-label="Theme">${ORDER.map(id => { const th = THEMES[id], v = th.vals;
        return `<button type="button" class="thCard" role="option" data-th="${id}" style="--tc-ink:${v.ink};--tc-panel:${v.rule};--tc-acc:${v.accent};--tc-text:${v.text};--tc-muted:${v.muted}">
          <span class="thName">${th.name}</span><span class="thChips">${chips(v)}</span></button>`; }).join("")}</div>
      <div class="thHint">Kept in this browser. A theme never changes a part or a file.</div>`;
    bar.appendChild(btn); document.body.appendChild(pop);
    const place = () => { const r = btn.getBoundingClientRect(); pop.style.left = Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8)) + "px"; pop.style.top = (r.bottom + 6) + "px"; };
    const close = () => { if (pop.hidden) return; pop.hidden = true; btn.setAttribute("aria-expanded", "false"); apply(cur); };
    const sync = () => { pop.querySelectorAll(".thCard").forEach(c => { c.classList.toggle("active", c.dataset.th === cur); c.setAttribute("aria-selected", String(c.dataset.th === cur)); }); };
    btn.addEventListener("click", e => { e.stopPropagation(); if (pop.hidden) { pop.hidden = false; place(); btn.setAttribute("aria-expanded", "true"); sync(); const a = pop.querySelector(".thCard.active") || pop.querySelector(".thCard"); if (a) a.focus(); } else close(); });
    pop.addEventListener("mouseover", e => { const c = e.target.closest(".thCard"); if (c) apply(c.dataset.th, true); });
    pop.addEventListener("mouseleave", () => apply(cur));
    pop.addEventListener("click", e => { const c = e.target.closest(".thCard"); if (!c) return; apply(c.dataset.th); sync(); });
    pop.addEventListener("keydown", e => { const cs = [...pop.querySelectorAll(".thCard")], i = cs.indexOf(document.activeElement);
      if ((e.key === "ArrowDown" || e.key === "ArrowRight") && i >= 0) { e.preventDefault(); cs[(i + 1) % cs.length].focus(); apply(cs[(i + 1) % cs.length].dataset.th, true); }
      if ((e.key === "ArrowUp" || e.key === "ArrowLeft") && i >= 0) { e.preventDefault(); cs[(i - 1 + cs.length) % cs.length].focus(); apply(cs[(i - 1 + cs.length) % cs.length].dataset.th, true); }
      if (e.key === "Escape") { close(); btn.focus(); } });
    document.addEventListener("click", e => { if (!pop.hidden && !pop.contains(e.target) && e.target !== btn) close(); });
    window.addEventListener("resize", () => { if (!pop.hidden) place(); });
  };
  T.apply = apply; T.current = () => cur; T.font = () => font; T.setFont = f => { font = String(f); try { localStorage.setItem("rssd.font", font); } catch (_) {} apply(cur); };
  T.THEMES = THEMES; T.ORDER = ORDER; T.FONTS = FONTS; T.FONT_CHOICES = FONT_CHOICES; T.CLASSIC = CLASSIC; T.DEFAULT = DEFAULT;
  apply(cur);
  return T;
})();
