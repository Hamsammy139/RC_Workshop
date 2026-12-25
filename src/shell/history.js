/* ============================================================================
   UNDO HISTORY (v0.39.0, Slider_Underside_and_Drag_Spec.md part B): the last 50 changes, on every tab.
   One list of whole-page states. The shell hands every save to note(); a change the user made (edit() was called: a
   control, a button, an import) becomes a step, anything that settles by itself (a tab booting, a rebuild rounding a
   value) is folded into the step it belongs to. One drag is one step (hold()), and so is quick typing in one box.
   Kept in memory only: never in a link, a file or the browser's storage. No DOM here (src/shell/main.js wires it).
   ========================================================================== */
const HIST_MAX = 50, HIST_TYPING_MS = 1200;
function makeHistory(o) { // o: { read() -> state, keyOf(state) -> string, restore(state), changed() , now() }
  const now = o.now || (() => Date.now());
  let list = [], at = -1, pend = null, held = false, broken = true;
  const H = {};
  const entry = (st, key, e) => ({ json: JSON.stringify(st), key, label: (e && e.label) || "", tab: (e && e.tab) || null, el: (e && e.el) || null, t: (e && e.t) || 0 });
  const push = x => { list.length = at + 1; list.push(x); if (list.length > HIST_MAX + 1) list.shift(); at = list.length - 1; };
  const amend = (st, key) => { list[at].json = JSON.stringify(st); list[at].key = key; };
  H.start = () => { const st = o.read(); list = [entry(st, o.keyOf(st))]; at = 0; pend = null; o.changed(); };
  /* the user changed something: e = { label, tab, el }. The state is read later, when it has settled */
  H.edit = e => { const t = now(); if (at < 0) return;
    if (pend) { if (pend.el !== e.el && t - pend.t > 5) pend.el = null; /* a slider passes its value to its box at once: still one control */ pend.label = e.label || pend.label; pend.tab = e.tab; pend.t = t; }
    else pend = { label: e.label, tab: e.tab, el: e.el || null, t0: t, t }; };
  H.pending = () => !!pend;
  H.held = () => held;
  H.drop = () => { pend = null; };
  H.note = st => {
    if (at < 0 || held) return;
    const e = pend, key = o.keyOf(st), top = list[at]; pend = null;
    if (key === top.key) { top.json = JSON.stringify(st); return; }
    if (!e) { amend(st, key); return; } // not a change of the user's: it belongs to the step before it
    if (!broken && at > 0 && at === list.length - 1 && e.el && e.el === top.el && e.t0 - top.t < HIST_TYPING_MS) {
      amend(st, key); top.t = e.t; if (list[at - 1].key === key) { list.length = at; at--; broken = true; } // typed back to where it was
    } else { push(entry(st, key, e)); broken = false; }
    o.changed();
  };
  /* take the state now, if something is waiting to become a step (before the next change starts, or an undo) */
  H.flush = () => { if (pend && !held) H.note(o.read()); };
  H.split = () => { H.flush(); broken = true; }; // the next change is a step of its own, even in the same box
  H.hold = on => { if (on) { H.split(); held = true; } else if (held) { held = false; } };
  /* an action with a message (Reset, a preset, an import): prev is the page just before it */
  H.before = (prev, e) => {
    if (at < 0) return; held = false; pend = null;
    const key = o.keyOf(prev); if (key !== list[at].key) push(entry(prev, key, { label: "a change" }));
    pend = { label: e.label, tab: e.tab, el: null, t0: now(), t: now() }; broken = true; o.changed();
  };
  H.cancel = () => { held = false; pend = null; broken = true; if (at >= 0) o.restore(JSON.parse(list[at].json), null); }; // a drag given up: back to the last step
  const go = (to, step) => { at = to; pend = null; broken = true; o.restore(JSON.parse(list[at].json), step); o.changed(); return step; };
  H.undo = () => { held = false; H.flush(); return at > 0 ? go(at - 1, list[at]) : null; };
  H.redo = () => { held = false; H.flush(); return at >= 0 && at < list.length - 1 ? go(at + 1, list[at + 1]) : null; };
  H.peek = () => ({ undo: at > 0 ? list[at].label : null, redo: at >= 0 && at < list.length - 1 ? list[at + 1].label : null, key: at >= 0 ? list[at].key : null, prevKey: at > 0 ? list[at - 1].key : null, steps: list.length - 1, at });
  return H;
}
if (typeof module !== "undefined") module.exports = { makeHistory, HIST_MAX, HIST_TYPING_MS };
