/* v0.63.0: picture cards for a tab's styles (the Flatbed's body styles have had them since v0.18.0).
   StyleCards.mount(host, items, { label, select }): one button per item, { key, name, desc, pic, on(), apply() }.
   With a select, the cards take its place: it stays in the page, out of sight, as the control that holds the choice.
   StyleCards.sync(host) marks the card the design still matches. Pictures are drawn from the style's own numbers. */
const StyleCards = (() => {
  const C = {}, W = 88, H = 40, f = n => +n.toFixed(1);
  const line = (pts, cls, close) => `<path d="M${pts.map(p => f(p[0]) + " " + f(p[1])).join("L")}${close ? "z" : ""}" class="${cls}"/>`;

  C.mount = (host, items, o) => {
    host.classList.add("scStrip"); host.setAttribute("role", "group"); if (o.label) host.setAttribute("aria-label", o.label);
    host._items = items;
    items.forEach(it => {
      const b = document.createElement("button"); b.type = "button"; b.className = "scCard"; b.dataset.style = it.key; b.title = it.desc || "";
      b.innerHTML = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${it.pic}</svg><span></span>`; b.lastChild.textContent = it.name;
      b.addEventListener("click", () => it.apply()); host.appendChild(b);
    });
    if (o.select) {
      o.select.classList.add("scHeld"); o.select.tabIndex = -1;
      // the settings search and the label go to the select: hand the focus on to the cards
      // the button that starts the last picked style over says which one that is
      host._name = () => { if (o.again) o.again.textContent = "Start over: " + o.select.selectedOptions[0].textContent; }; if (o.again) host._select = o.select; // (the slider numbers its list, so only the bumpers follow)
      o.select.addEventListener("change", host._name);
      o.select.addEventListener("focus", () => { const b = host.querySelector(".scCard.on") || host.firstChild; if (b) b.focus(); });
    }
    C.sync(host);
  };
  C.sync = host => { if (!host || !host._items) return; let hit = "";
    host._items.forEach((it, i) => { const on = !hit && it.on(); if (on) hit = it.key; const b = host.children[i]; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
    // follow the design (a link, a file, Undo), but leave a choice that was just made alone
    if (host._select) { if (hit && hit !== host._lit) host._select.value = hit; host._lit = hit; host._name(); } };

  /* ---------------- the pictures ---------------- */
  // skid, from the side: the belly line with a ramp up at each end (End A on the right)
  C.skidPic = s => { const L = 52.5, T = 9.65, k = 1.5, x = v => W / 2 + v * k, z = v => 28 - v * k;
    const end = e => { const h = s[e + "RampH"], a = s[e + "RampAng"] * Math.PI / 180, run = (T - h) / Math.tan(a), r = Math.min(s[e + "BendR"] * Math.tan(a / 2), run * 0.8); return { run, h, r, a }; };
    const A = end("a"), B = s.bSame ? A : end("b"), X = L / 2;
    // drawn belly down, so the ramps rise from the bottom
    const d = `M${f(x(-X))} ${f(z(T))}L${f(x(X))} ${f(z(T))}L${f(x(X))} ${f(z(T - A.h))}` +
      `L${f(x(X - A.run + A.r * Math.cos(A.a)))} ${f(z(A.r * Math.sin(A.a)))}Q${f(x(X - A.run))} ${f(z(0))} ${f(x(X - A.run - A.r))} ${f(z(0))}` +
      `L${f(x(-X + B.run + B.r))} ${f(z(0))}Q${f(x(-X + B.run))} ${f(z(0))} ${f(x(-X + B.run - B.r * Math.cos(B.a)))} ${f(z(B.r * Math.sin(B.a)))}L${f(x(-X))} ${f(z(T - B.h))}z`;
    return `<path d="${d}" class="fill"/><path d="M4 33H84" class="dim"/>`; };

  // bumper, from the front, at its own proportions: s = the style's body and guard settings over the defaults
  C.bumperPic = (s, rear) => {
    const k = 0.4, cx = W / 2, hasG = s.bgKind && s.bgKind !== "none", h = s.bfH * k, y0 = hasG ? 38 - h : 20 - h / 2 + 2, y1 = y0 + h, w = s.bfW * k / 2, c = Math.min(s.bfWc, s.bfW) * k / 2, kick = Math.min(s.bfKick * k, h * 0.7), drop = s.bfDrop * k;
    const from = c + (w - c) * s.bfKickFrom, P = sg => [[cx + sg * c, y0], ...(drop ? [[cx + sg * c, y0 + drop]] : []), [cx + sg * w, y0 + drop], [cx + sg * w, y1 - kick], [cx + sg * from, y1]];
    let out = line([...P(1), ...P(-1).reverse()], "fill", true);
    if (c < w - 1) out += line([[cx - c, y0 + 0.6], [cx - c, y1 - 0.6]], "cut") + line([[cx + c, y0 + 0.6], [cx + c, y1 - 0.6]], "cut");
    if (rear && s.rsStep) out += line([[cx - c * 0.75, y0 + 2], [cx + c * 0.75, y0 + 2]], "cut");
    if (rear && s.bfFace === "pipe") out += line([[cx - w, y0 + h / 2], [cx + w, y0 + h / 2]], "cut");
    if (rear && s.bfFace === "channel") out += `<rect x="${f(cx - w + 2)}" y="${f(y0 + 3)}" width="${f(2 * w - 4)}" height="${f(h - 6)}" class="cut"/>`;
    if (rear && s.bfPlateOn) out += `<rect x="${f(cx + (s.bfPlatePos === "offset" ? s.bfPlateY * k : 0) - 6)}" y="${f(y1 - 7.5)}" width="12" height="5.5" class="cut"/>`;
    if (hasG) { const g = Math.min(s.bgH * k, y0 - 2), t = y0 - g, sp = s.bgSpan * k / 2, U = (a, b, top) => line([[cx + a, y0], [cx + a, top], [cx + b, top], [cx + b, y0]], "tube");
      if (s.bgKind === "hoop") out += U(-sp, sp, t);
      else if (s.bgKind === "prerunner") { const q = s.bgSpanTop * k / 2; out += line([[cx - sp, y0], [cx - q, t], [cx + q, t], [cx + sp, y0]], "tube") + line([[cx - (sp + q) / 2, (y0 + t) / 2], [cx + (sp + q) / 2, (y0 + t) / 2]], "tube"); }
      else if (s.bgKind === "bull") { const a = s.bgSide1 * k / 2 + 6, b = s.bgSide2 * k / 2 + 9, st = y0 - s.bgSideH * k; out += U(-sp, sp, t) + U(sp, b, st) + U(-b, -sp, st); }
      else if (s.bgKind === "ranch") { const q = s.bgInner * k / 2, m = y0 - g * s.bgMid; out += U(-sp, sp, t) + line([[cx - sp, m], [cx + sp, m]], "tube") + line([[cx - q, y0], [cx - q, t]], "tube") + line([[cx + q, y0], [cx + q, t]], "tube"); }
      else if (s.bgKind === "corners") out += U(s.bgSide1 * k, s.bgSide2 * k - 1, t) + U(-s.bgSide2 * k + 1, -s.bgSide1 * k, t); }
    return out; };
  C.barsPic = () => `<path d="M10 14H78M10 26H78" class="tube wide"/><rect x="24" y="8" width="5" height="24" class="fill"/><rect x="59" y="8" width="5" height="24" class="fill"/>`;

  // sliders: a side view, with a cross-section where the difference is across the slider
  const tab = '<rect x="8" y="7" width="72" height="7" class="ghost"/><path d="M20 10.5h.1M44 10.5h.1M68 10.5h.1" class="dot"/>';
  C.sliderPics = {
    curved: '<path d="M6 13H56Q31 34 6 13z" class="fill"/><path d="M64 13H84V16Q74 17 66 27Q64 28 64 26z" class="fill"/>',
    flat: '<path d="M6 13H56L33 25H29z" class="fill"/><path d="M64 13H84V16L68 27H64z" class="fill"/>',
    tapered: tab + '<path d="M4 23Q44 6 84 23V27H4z" class="fill"/>',
    through: '<path d="M4 15H84V18Q44 38 4 18z" class="fill"/><path d="M26 20h.1M62 20h.1" class="hole"/>',
    flatPlate: tab + '<rect x="4" y="14" width="80" height="5" class="fill"/><path d="M20 14v4M44 14v4M68 14v4" class="cut"/>',
    wagon: '<path d="M8 10H80V30H26Q14 30 11 20z" class="fill"/><path d="M80 30H26Q14 30 11 20" class="edge"/><path d="M30 14h.1M60 14h.1" class="hole"/>',
    twoAngle: '<path d="M8 10H80V26L52 30H14L8 26z" class="fill"/><path d="M80 24L52 30H10V12" class="edge"/><path d="M30 14h.1M60 14h.1" class="hole"/>'
  };
  return C;
})();
