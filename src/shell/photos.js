/* v0.32.0 (Printed_Part_Photos_Spec.md): photos of printed parts in the Guide's Printed parts section.
   build.js embeds the cleaned photos (media/photos/, listed in photos.json) as one JSON block, #photoData, so the page stays
   one file that works offline. The block is only parsed, and the images only made, the first time the Guide opens.
   Each tab's own Guide section ends with a link to its photos. A photo opens larger over the Guide: ← → step, Esc closes. */
const Photos = (() => {
  const P = {};
  const $s = id => document.getElementById(id);
  let data = null, built = false, list = [], at = 0, box = null, opener = null;

  function load() {
    if (data) return data;
    const el = $s("photoData");
    try { data = el ? JSON.parse(el.textContent) : null; } catch (_) { data = null; }
    return data || (data = { groups: [], photos: [] });
  }
  // the tabs that have photos, from a small attribute, so the links can go in without parsing the photos
  const tabsWithPhotos = () => { const el = $s("photoData"); return el ? (el.getAttribute("data-tabs") || "").split(",").filter(Boolean) : []; };

  function addTabLinks(body) {
    for (const tab of tabsWithPhotos()) {
      const h = body.querySelector("h3#g-" + tab); if (!h) continue;
      let last = h; for (let n = h.nextElementSibling; n && n.tagName !== "H3"; n = n.nextElementSibling) last = n;
      const p = document.createElement("p"); p.className = "gPhotoLink";
      const a = document.createElement("a"); a.href = "#g-photos-" + tab; a.textContent = "Photos of printed ones";
      p.appendChild(a); last.after(p);
    }
  }

  function build() {
    if (built) return; built = true;
    const host = $s("g-photoGrid"); if (!host) return;
    const d = load(); list = [];
    for (const g of d.groups) {
      const ps = d.photos.filter(p => p.tab === g.tab); if (!ps.length) continue;
      const h = document.createElement("h4"); h.className = "gSub"; h.id = "g-photos-" + g.tab; h.textContent = g.name; host.appendChild(h);
      const grid = document.createElement("div"); grid.className = "gPhotoGrid";
      for (const p of ps) {
        const i = list.push(p) - 1;
        const b = document.createElement("button"); b.type = "button"; b.className = "gPhoto"; b.dataset.i = i;
        b.setAttribute("aria-label", "Show larger: " + p.caption);
        const img = document.createElement("img"); img.src = p.src; img.alt = p.alt; img.width = p.w; img.height = p.h; img.loading = "lazy"; img.decoding = "async";
        const c = document.createElement("span"); c.className = "gPhotoCap"; c.textContent = p.caption;
        b.append(img, c); grid.appendChild(b);
      }
      host.appendChild(grid);
    }
    host.addEventListener("click", e => { const b = e.target.closest(".gPhoto"); if (b) show(+b.dataset.i); });
  }

  function makeBox() {
    box = document.createElement("div"); box.id = "gPhotoBox"; box.hidden = true;
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "Photo");
    box.innerHTML = '<figure><img alt=""><figcaption></figcaption></figure>' +
      '<button type="button" class="gPhPrev" aria-label="Previous photo">‹</button>' +
      '<button type="button" class="gPhNext" aria-label="Next photo">›</button>' +
      '<button type="button" class="gClose gPhClose" aria-label="Close the photo">×</button>';
    box.querySelector(".gPhPrev").addEventListener("click", () => step(-1));
    box.querySelector(".gPhNext").addEventListener("click", () => step(1));
    box.querySelector(".gPhClose").addEventListener("click", hide);
    box.addEventListener("click", e => { if (e.target === box || e.target.tagName === "FIGURE") hide(); });
    ($s("guideWrap") || document.body).appendChild(box);
  }
  function paint() {
    const p = list[at], img = box.querySelector("img");
    img.src = p.src; img.alt = p.alt; img.width = p.w; img.height = p.h;
    box.querySelector("figcaption").textContent = `${p.caption} (${at + 1} of ${list.length})`;
  }
  function show(i) {
    if (!list.length) return; if (!box) makeBox();
    at = (i + list.length) % list.length; paint();
    // focus moves to × only when the photo opens; stepping with ‹ › leaves it on the button that was pressed
    if (box.hidden) { opener = document.activeElement; box.hidden = false; box.querySelector(".gPhClose").focus({ preventScroll: true }); }
  }
  function step(d) { show(at + d); }
  function hide() {
    if (!box || box.hidden) return; box.hidden = true;
    if (opener && opener.focus) try { opener.focus({ preventScroll: true }); } catch (_) {}
  }

  P.init = () => {
    const wrap = $s("guideWrap"), body = $s("guideBody"); if (!wrap || !body) return;
    addTabLinks(body);
    // build the gallery the first time the Guide is shown
    const mo = new MutationObserver(() => { if (!wrap.hidden) { build(); mo.disconnect(); } });
    mo.observe(wrap, { attributes: true, attributeFilter: ["hidden"] });
    if (!wrap.hidden) build();
    // while a photo is open its keys come first: Esc closes the photo, not the Guide; Tab stays on its buttons
    document.addEventListener("keydown", e => {
      if (!box || box.hidden) return;
      if (e.key === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); hide(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
      else if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
      else if (e.key === "Tab") {
        const bs = [...box.querySelectorAll("button")], k = bs.indexOf(document.activeElement);
        e.preventDefault(); e.stopImmediatePropagation(); // the Guide's own Tab trap (unify.js) must not move it on again
        bs[(k + (e.shiftKey ? -1 : 1) + bs.length) % bs.length].focus();
      }
    }, true);
  };
  P._test = { load, build, show, hide, step, open: () => !!box && !box.hidden, at: () => at, count: () => list.length };
  return P;
})();
