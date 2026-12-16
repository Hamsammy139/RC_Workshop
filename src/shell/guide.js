/* v0.7.0 UI pass §7: the Guide. One modal for the whole page (the text is guide.html, built in), opened by the Guide
   button in the shell header at the current tab's section. The Skid tab's own Guide button opens it too; the skid's older,
   detailed guide is one click further (More about the skid). Esc or a click outside closes it. */
const Guide = (() => {
  const G = {};
  const $s = id => document.getElementById(id);
  let wrap = null, body = null, opener = null;
  function open(sec) {
    if (!wrap) return; opener = document.activeElement; wrap.hidden = false;
    const t = body.querySelector("#g-" + (sec || "top")) || body.querySelector("#g-top");
    body.scrollTop = 0; if (t && t.id !== "g-top") t.scrollIntoView({ block: "start" });
    $s("guideClose").focus({ preventScroll: true });
  }
  function close() { if (!wrap || wrap.hidden) return; wrap.hidden = true; if (opener && opener.focus) try { opener.focus(); } catch (_) {} }
  G.open = open; G.close = close;
  G.init = () => {
    wrap = $s("guideWrap"); body = $s("guideBody"); if (!wrap || !body) return;
    const btn = document.createElement("button"); btn.type = "button"; btn.id = "guideBtnShell"; btn.className = "shellBtn"; btn.textContent = "Guide"; btn.title = "Guide: how the page works, tab by tab";
    const bar = $s("shellTools"); if (bar) bar.appendChild(btn);
    btn.addEventListener("click", () => open(Shell._test.getTab()));
    $s("guideClose").addEventListener("click", close);
    wrap.addEventListener("click", e => { if (e.target === wrap) close(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
    body.addEventListener("click", e => {
      const a = e.target.closest('a[href^="#"]'); if (a) { e.preventDefault(); const t = body.querySelector(a.getAttribute("href")); if (t) t.scrollIntoView({ block: "start", behavior: "smooth" }); return; }
      if (e.target.closest("[data-open-skid-guide]")) { close(); const b = $s("sk-guideBtn"); if (b) { Shell._test.setTab("skid"); b.click(); } }
    });
    // the Skid tab's own Guide button opens this one at the Skid section (capture: before the skid's own handler)
    const sk = $s("sk-guideBtn"); if (sk) sk.addEventListener("click", e => { if (!G._skidOld) { e.stopImmediatePropagation(); open("skid"); } }, true);
    // "More about the skid" sets this flag for one click, so the skid's older guide opens
    body.addEventListener("click", e => { if (e.target.closest("[data-open-skid-guide]")) { G._skidOld = true; setTimeout(() => { G._skidOld = false; }, 0); } }, true);
    if (typeof Photos !== "undefined") Photos.init(); // v0.32.0: the Printed parts section and each tab's link to it (photos.js)
  };
  return G;
})();
