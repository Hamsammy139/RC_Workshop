/* ============================================================================
   src/bumper/bumper-ui.js, the Bumper tab (v0.4.0 fold-in, v0.4.1–v0.4.3 styles).
   Runs inside BumperApp's scope after the cores ($ adds the "bp-" prefix). Talks to the shell through Shell.* only:
   Shell.setExtra / placeExtra (the shared viewport), Shell.tagIncl (the set tag with the bumper in it), Shell.persistSoon.
   ========================================================================== */
// v0.34.0 (Wheelbase_and_Shock_Length_Presets_Spec.md D10): the default wheelbase is 313 (was 322); WB_PRESETS fill it
const WB_PRESETS = [313, 324, 330];
// the older browser checks compare fresh pages with earlier pages, so they keep 322 (tests/browser/helpers.js __rssdOldWbFresh)
const BP_PLACE = { bpPlace: "auto", bpWheelbase: typeof window !== "undefined" && window.__rssdOldWbFresh ? 322 : 313, bpReach: 30, bpFrontX: 191, bpZ: 12,
  bpRails: "", bpSkidFwd: 0, bpRise: "" }; // v0.41.0: "" / 0 / blank = placed as before, so older designs (which don't store them) don't move
// v0.41.0 (Rail_Measurements_and_Presets_Spec.md R1): where a set of chassis rails holds the bumpers, measured from photos (about
// 1 mm end to end): the bumper's two rail bolts above / out from the middle of the skid's bolts, and the rail's top edge above them.
// One set of rails and one skid position for the truck: the Front bumper tab's, like the wheelbase
const BP_RAIL_SETS = {
  std73: { label: "Standard (tab frame 73)", front: { up: 38, out: 185 }, rear: { up: 43, out: 197 }, top: 49, holes: { front: { key: "2x8" }, rear: { key: "2x8" } } },
  fwd: { label: "Forward skid rails", front: { up: 31, out: 170 }, rear: { up: 31, out: 228 }, top: 37, holes: { front: { key: "4step", up: 32.6, out: 162.3 }, rear: { key: "4x8.4", up: 30.6, out: 219.8 } } }
};
// v0.64.0: holes: each set's own bolt pattern at each end; up / out = the pattern's middle where it isn't the bolts' above
// v0.42.0: those four holes, rear to front, round their own middle (photo, about 0.3 mm). They aren't on one line, so each has its own height
const BP_STEP = { key: "4step", xs: [-12, -3.8, 3.6, 12.2], ys: [2.5, 0.9, -1.7, -1.8], dip: 10.9 };
const stepXs = () => BP_STEP.xs.map(x => +(BP_DEFAULTS.bpSlotX + x).toFixed(2)).join(", ");
const RAIL_HOLES_WORDS = { "2x8": "2 holes, 8 apart", "4x8.4": "4 holes, 8.4 apart", [BP_STEP.key]: "4 stepped holes" };
const isStep = P => P.bpRailFix === "holes" && P.bpTiltBy === "hand" && baYs(P).join() === BP_STEP.ys.join() && bsRailXs(P).map((x, i, a) => (x - baMean(a)).toFixed(2)).join() === BP_STEP.xs.map(x => x.toFixed(2)).join();
// a fresh page starts on the standard rails and stores them; the older browser checks start as before (tests/browser/helpers.js)
const FRESH_RAILS = typeof window !== "undefined" && window.__rssdOldRailsFresh ? "" : "std73";
// v0.6.0 (Rear_Bumper_Designer_Spec.md §6): this file runs in both bumper tabs. BP_END / BP_PRE / BP_TAB come from build.js;
// on the rear the panel's ids are rb-, the Shell key is "rearBumper", the placement turns the bumper 180° and the rear keys join
const RB = BP_END === "rear";
const END = RB ? { name: "Rear bumper", lower: "rear bumper", tag: "REAR ▸", kp: "rear", zip: "rearbumper", json: "rearBumper.json", ahead: "behind", dir: "rear" }
  : { name: "Front bumper", lower: "front bumper", tag: "FRONT ▸", kp: "", zip: "bumper", json: "bumper.json", ahead: "ahead of", dir: "front" };
// the Bumper tab's defaults: the standalone's, with the width taken from the frame (75 outside the rails, a variable), plus the
// v0.4.1+ style keys and the Assembly placement. The rear's width is the Front bumper tab's by default (spec §3.3)
// v0.15.0 (small Release D): a fresh front bumper takes its width from the Skid tab's rails ("rail"), so a new design's bumper and
// skid agree (83 mm outside at the skid's defaults, not the bumper core's own 75). A link or file keeps its own setting.
const BP_UI_DEFAULTS = Object.assign({}, BP_DEFAULTS, { bbLenMode: RB ? "front" : "rail" }, BS_DEFAULTS, RB ? BR_DEFAULTS : {}, BP_PLACE);
const BP_KEYS = Object.keys(BP_UI_DEFAULTS);
const BP_AT_DEFAULT_DROPPED = new Set(BS_KEYS.concat(Object.keys(BP_PLACE), RB ? Object.keys(BR_DEFAULTS) : [])); // left out of the design state while at their defaults
const RHO = 1.24; // g/cm³ for the (hidden) mass figures; v0.24.0: fixed, was the chosen material's
const COL = { mount: 0x8FA3AE, bar: 0xE9A13B, span: 0xD9734E, wing: 0xB58AD6, winch: 0x3A4A54, guard: 0xC9D3D9, gap: 0x39B54A, rail: 0x5FAF7A, plate: 0xF2EFE6, keep: 0x6E8BD6 };
// v0.5.4: the frame-rail presets as outside widths: the Skid tab's RAIL_PRESETS (inside spacing, rail thickness); a test keeps them in step
const BP_RAIL_PRESETS = [[73, 3, "Flat-plate 73 · 3 mm rails"], [71, 3, "Flat-plate 71 · 3 mm rails"]];
let showGap = true, showPlate = true;
let CUR = null, SPAN = null, SPANKEY = "", timer = 0, booted = false, sel = null, view = "plan", drag = false, tipEl = null;

/* ---------- controls ---------- */
const setVal = (k, v) => { const el = $(k); if (!el || v === undefined || v === null) return;
  if (el.type === "checkbox") el.checked = v === true || v === "true"; else el.value = String(v); };
function setValues(o) { Object.keys(o).forEach(k => { if (BP_UI_DEFAULTS.hasOwnProperty(k)) setVal(k, o[k]); }); syncTools();
  if ("bpRails" in o && typeof Shell !== "undefined" && Shell.syncUndoSelects) Shell.syncUndoSelects(); } // v0.64.0: Undo after the next pick starts from this one
// v0.5.4: the tool controls that show keys: Recovery hook (bpHookOn + bpEarOn), Follow the Skid tab's rails (bbLenMode "rail"),
// and the older links' typed bar length (shown only while bbLenMode is "typed")
function syncTools() {
  const hm = $("hookMode"), hk = $("bpHookOn"), ear = $("bpEarOn"); if (hm && hk && ear) hm.value = !hk.checked ? "none" : ear.checked ? "ear" : "hole";
  railTools();
  const lm = $("bbLenMode"); if (!lm) return; const f = $("followSkid"); if (f) f.checked = lm.value === "rail";
  const ff = $("followFront"); if (ff) ff.checked = lm.value === "front";
  const t = lm.value === "typed"; if ($("typedRow")) $("typedRow").hidden = !t; if ($("typedFix")) $("typedFix").hidden = !t;
}
// v0.5.5: the rail-fixing tools: which rows show, the Bolt size picker, the slot length's last value (for Keep this end)
// v0.34.0: the Wheelbase preset select follows the number (Typed when it is none of the presets) and idles with it
function wbTools() {
  const b = $("wbPreset"), w = $("bpWheelbase"); if (!b || !w) return;
  const v = parseFloat(w.value), hit = WB_PRESETS.find(x => Math.abs(x - v) < 1e-6);
  if (document.activeElement !== b) b.value = hit ? String(hit) : "";
  b.disabled = w.disabled; b.title = w.title; const row = b.closest(".row"); if (row) row.classList.toggle("idle", w.disabled);
}
// v0.41.0 (R2): round-hole patterns measured on the rails: [key, count, pitch]; Typed when the boxes hold anything else
const BP_RAIL_HOLES = [["2x8", 2, 8], ["4x8.4", 4, 8.4]];
// v0.64.0: the measured pattern a design's round holes are ("" = typed)
function holeKeyOf(P) { if (P.bpRailFix !== "holes") return ""; if (isStep(P)) return BP_STEP.key;
  const hit = !String(P.bpRailXs || "").trim() && !baYs(P).length && BP_RAIL_HOLES.find(h => h[1] === +P.bpRailN && Math.abs(h[2] - P.bpRailP) < 1e-6); return hit ? hit[0] : ""; }
// v0.64.0: a pattern belongs to one set of rails and one end. The list offers this end's for the rails picked (every set's when they are typed)
const endHoles = S => S ? S.holes[RB ? "rear" : "front"] : null;
function holeOptions(key) {
  const S = setOf(readP()), sets = S ? [S] : Object.values(BP_RAIL_SETS), L = sets.map(s => [endHoles(s).key, `${s.label}: ${RAIL_HOLES_WORDS[endHoles(s).key]}`]);
  if (key && !L.some(o => o[0] === key)) L.push([key, `${holeOwner(key)}: ${RAIL_HOLES_WORDS[key]}`]); // an older design's
  return L.concat([["", "Typed"]]);
}
const holeOwner = key => { const S = Object.values(BP_RAIL_SETS), a = S.find(s => endHoles(s).key === key), b = a || S.find(s => s.holes.front.key === key || s.holes.rear.key === key); return b ? b.label + (a ? "" : RB ? ", front" : ", rear") : ""; };
// the settings that put a measured pattern on this bumper's plates
function holeValues(key, P) {
  const bolt = P.bpRailFix === "holes" ? {} : { bpRailD: P.bpSlotW }; // the slot's bolt size carries over
  if (key === BP_STEP.key) return { ...bolt, bpRailFix: "holes", bpRailN: 4, bpRailXs: stepXs(), bpRailYs: BP_STEP.ys.join(", "), bpTiltBy: "hand", bpRailHBy: "auto", bpBoreAng: 0, bpRailDip: BP_STEP.dip };
  const h = BP_RAIL_HOLES.find(q => q[0] === key); if (!h) return {};
  return Object.assign(P.bpTiltBy === "hand" ? Object.assign(leaveHand(P), { bpTiltBy: "tab" }, isStep(P) ? { bpRailDip: 0 } : {}) : {}, bolt, { bpRailFix: "holes", bpRailN: h[1], bpRailP: h[2], bpRailXs: "" });
}
// this end's plates on the picked rails' own holes: { label, words }, or null when the rails are typed
function useFrameHoles() { const P = readP(), E = endHoles(setOf(P)); if (!E) return null; if (holeKeyOf(P) !== E.key) { setValues(holeValues(E.key, P)); update(false); } return { label: setOf(P).label, words: RAIL_HOLES_WORDS[E.key] }; }
function railHoleKey() { return holeKeyOf(readP()); }
function railTools() {
  const fx = $("bpRailFix"); if (!fx) return; const holes = fx.value === "holes";
  document.querySelectorAll("#" + BP_PRE + "-app [data-rail]").forEach(r => { r.hidden = r.dataset.rail !== (holes ? "holes" : "slot"); });
  const w = parseFloat($(holes ? "bpRailD" : "bpSlotW").value), b = $("railBolt"), hit = BS_BOLTS.find(([, c]) => Math.abs(c - w) < 1e-6);
  if (b && document.activeElement !== b) b.value = hit ? String(hit[1]) : "custom";
  $("slotXLbl").textContent = holes ? "Hole pattern centre X" : "Slot centre X"; $("slotYLbl").textContent = holes ? "Hole pattern centre Y" : "Slot centre Y";
  $("slotFit").hidden = holes;
  { const h = $("railHoles"), key = railHoleKey(), L = holeOptions(key), sig = JSON.stringify(L); // v0.41.0; v0.64.0: only the picked rails' pattern
    if (h && h.dataset.sig !== sig) { h.dataset.sig = sig; h.replaceChildren(...L.map(([v, t]) => { const o = document.createElement("option"); o.value = v; o.textContent = t; return o; })); h.value = key; }
    if (h && document.activeElement !== h) h.value = key;
    const b = $("frameHoles"), S = setOf(readP()); if (b) { b.closest(".quick").hidden = !S || key === endHoles(S).key; if (S) b.textContent = `Use the ${S.label.replace(/^(Standard|Forward skid rails).*/, (m, a) => a === "Standard" ? "standard rails" : "forward skid rails")}' bolt holes`; } }
  const L = $("bpSlotL"); if (L && document.activeElement !== L) L.dataset.prev = L.value;
}
function readP() {
  const P = {};
  BP_KEYS.forEach(k => { const el = $(k), d = BP_UI_DEFAULTS[k];
    if (!el) { P[k] = d; return; }
    if (typeof d === "boolean") P[k] = !!el.checked;
    else if (typeof d === "number") { const v = parseFloat(el.value); P[k] = isFinite(v) ? v : d; }
    else P[k] = String(el.value); });
  return P;
}
const skidCur = () => { try { const c = SkidApp.current(); return c && c.P && c.M ? c : null; } catch (e) { return null; } };
// P as the cores take it: "rail" width = the skid's rail spacing + 2 × rail thickness, through the core's own Frame mode
function coreP(P) {
  const Q = Object.assign({}, P);
  if (P.bbLenMode === "rail") { const s = skidCur(); if (s) Q.bbFrameW = +(s.P.widY + 2 * s.P.railThk).toFixed(4); Q.bbLenMode = "frame"; }
  if (P.bbLenMode === "front") { const fr = frontFrame(); lastFront = JSON.stringify(fr); if (fr) Object.assign(Q, fr); else Q.bbLenMode = "frame"; } // v0.6.0 (rear): the Front bumper tab's width
  return Q;
}
// v0.6.0: the width as the cores take it (exported, so the rear can follow the front), and the front's from the rear
function frameInfo() { const Q = coreP(readP()); return { bbFrameW: Q.bbFrameW, bbSpacer: Q.bbSpacer, bbLen: Q.bbLen, bbLenMode: Q.bbLenMode === "front" ? "frame" : Q.bbLenMode }; }
/* v0.28.0 (E1): what the bumper reads from the skid (coreP, placement, railT, the width note): a skid edit that changes none of it
   (the pattern, text, belly...) no longer rebuilds the bumper */
let lastSkidKey = null;
function skidKey() { const s = skidCur(); return s ? JSON.stringify([s.P.widY, s.P.railThk, s.P.frontEnd, s.P.thkZ, s.M.xmin, s.M.xmax, (s.M.railHoles || []).map(h => h.z), fromBolts(readP()) ? skidBolts(s) : null]) : "none"; }
function skidChanged() { const k = skidKey(); if (k === lastSkidKey) return; lastSkidKey = k; scheduleUpdate(false, 60, true); } // v0.28.0: a typed placement also moves with the skid (its centre and front end), so any key change rebuilds
let lastFront = null; // the front's width the rear last built with: a front rebuild only rebuilds the rear when it changed (spec §6.1.1)
let lastTruck = null; // v0.41.0: the front's wheelbase, rails and skid position the rear was last placed with
function frontChanged() { if (!RB || !booted) return; const P = readP();
  if (truckKey() !== lastTruck || (P.bbLenMode === "front" && JSON.stringify(frontFrame()) !== lastFront)) scheduleUpdate(false, 60, true); }
function frontFrame() { if (!RB) return null; try { return typeof BumperApp !== "undefined" && BumperApp.frameInfo ? BumperApp.frameInfo() : null; } catch (e) { return null; } }
function frontP() { if (!RB) return null; try { return typeof BumperApp !== "undefined" && BumperApp.readP ? BumperApp.readP() : null; } catch (e) { return null; } }
// one wheelbase for the set: the rear uses the Front bumper tab's (spec §3.2)
function wheelbase(P) { const F = frontP(); return F ? +F.bpWheelbase : +P.bpWheelbase; }
// v0.41.0: the rails and the skid's place between the axles (the front's; the rear reads them as it reads the wheelbase)
const truckP = P => frontP() || P;
function truckKey() { const F = truckP(readP()); return JSON.stringify([F.bpWheelbase, F.bpRails, F.bpSkidFwd]); }
const setOf = P => BP_RAIL_SETS[truckP(P).bpRails] || null;
const railSet = P => P.bpPlace === "typed" ? null : setOf(P); // the set this bumper is placed from
const riseOf = P => { const v = parseFloat(P.bpRise); return isFinite(v) ? v : null; };
const fromBolts = P => !!railSet(P) || riseOf(P) !== null;
// the rear slot's height above the ground. The default 49 (a 43 mm belly clearance + 6 up to the skid's bolts) means "not measured":
// a rail set adds its rise, so the estimate follows the rails and the stored value stays the default
const groundUnset = P => +P.rbGroundZ === BR_DEFAULTS.rbGroundZ;
const groundZ = P => +P.rbGroundZ + (RB && groundUnset(P) && railSet(P) ? railSet(P).rear.up : 0);
// the middle of the skid's two rail bolts [x, z above the belly]; with one bolt off, x is the skid's centre
function skidBolts(s) { const b = s ? (s.M.bolts || []) : []; const xc = s ? (s.M.xmin + s.M.xmax) / 2 : 0; return b.length ? [b.length > 1 ? b.reduce((a, h) => a + h.x, 0) / b.length : xc, b.reduce((a, h) => a + h.z, 0) / b.length] : [xc, 6]; }
// for the Assembly's height check: the rails' top edge above the skid's belly (null without a rail set), and (rear) the belly's
// height above the ground that this tab's slot height means
function railTop() { const S = railSet(readP()); return S ? { label: S.label, z: skidBolts(skidCur())[1] + S.top } : null; }
function bellyZ() { return RB && CUR ? groundZ(CUR.P) - CUR.pl.z : null; }
// the rail fixing's middle, from B1 (negative: toward the skid)
function fixMid(P) { if (P.bpRailFix !== "holes") return +P.bpSlotX; const x = bsRailXs(P); return x.reduce((a, v) => a + v, 0) / x.length; }
function placement(P) {
  const s = skidCur(), f = s && s.P.frontEnd === "B" ? -1 : 1, rh = s ? (s.M.railHoles || []) : [];
  const xc = s ? (s.M.xmin + s.M.xmax) / 2 : 0, wb = wheelbase(P), auto = P.bpPlace !== "typed";
  // v0.41.0: from the rails' measured bolts (the reach is then worked out), or from the wheelbase and the typed reach
  // v0.42.0: a corrected plate holds the rail's bolts elsewhere in the bumper's frame: they stay put on the truck, the bumper moves
  const A = baPlan(P), F = A.set ? bsFix(bsModel(P)) : null, mid = F ? F[0] : fixMid(P), fy = F ? F[1] : P.bpSlotY, dx = F ? fixMid(P) - F[0] : 0;
  const S = railSet(P), H = endHoles(S), E = S && (H.out && holeKeyOf(P) === H.key ? H : S[RB ? "rear" : "front"]), rise = E ? E.up : riseOf(P), bolts = skidBolts(s);
  const zAuto = rise !== null ? bolts[1] + rise : rh.length ? rh.reduce((a, h) => a + h.z, 0) / rh.length : s ? s.P.thkZ + 6 : 12;
  const axle = wb / 2 + (RB ? 1 : -1) * (+truckP(P).bpSkidFwd || 0); // the axle, out from the skid's centre
  const xAuto = E ? E.out - mid + (RB ? -f : f) * (bolts[0] - xc) : axle + P.bpReach + dx, reach = E ? xAuto - axle : +P.bpReach + dx;
  const frontX = auto ? xAuto : P.bpFrontX, z = auto ? zAuto : P.bpZ;
  // v0.6.0 (spec §3.1): the rear is the same bumper turned 180° about Z, B1 behind the skid's centre; exploded, it moves rearward
  if (RB) return { f, xAuto, zAuto, frontX, z, wb, set: S, at: E, rise, reach, skid: !!s, place: { x: xc - f * frontX, y: 0, z: z - fy, rz: f < 0 ? 0 : Math.PI, ex: -f } };
  return { f, xAuto, zAuto, frontX, z, wb, set: S, at: E, rise, reach, skid: !!s, place: { x: xc + f * frontX, y: 0, z: z - fy, rz: f < 0 ? Math.PI : 0, ex: f } };
}

/* ---------- build ---------- */
function compute(P, draft) {
  if (RB) lastTruck = truckKey(); // v0.41.0
  const Q = coreP(P), BM = bsModel(Q), M = bsMountMesh(Q), core = M.core || M;
  const uses = bsUses(Q, BM), L = barLength(Q);
  const barHoles = BM.holes.filter((h, i) => uses[i] === "bar");
  const bars = barHoles.length ? barsBuild(Q, { holes: barHoles }) : [];
  const key = JSON.stringify([Q, L]);
  if (!(draft && SPAN) && key !== SPANKEY) {
    try { SPAN = bsBuild(Q, BM, L, bars); }
    catch (e) { console.warn(e); SPAN = { parts: [], checks: [{ lvl: "bad", msg: "The span part failed to build: " + e.message }], info: {}, envelope: null }; }
    SPANKEY = key;
  }
  const S = SPAN || { parts: [], checks: [], info: {} };
  const st = meshStats(core);
  let list = bumperChecks(bsHookOff(Q) ? Object.assign({}, Q, { bpEarOn: false }) : Q, core.BM, bars.length ? bars : null).filter(c => {
    if (/^(Only [\d.]+ mm between )?R\d+ /.test(c.msg)) return false; // v0.5.5: the rail holes get their own wording (bsRailChecks)
    const m = /^Bars (\d+) and (\d+) touch/.exec(c.msg); return !m || (uses[m[1] - 1] === "bar" && uses[m[2] - 1] === "bar"); }) // spare and anchor holes carry no bar
    .concat(bsRailChecks(Q, core.BM), frameHoleChecks(P));
  const pr = l => l === "bad" ? 2 : l === "warn" ? 5 : 8;
  list = list.concat(bsMountChecks(Q, BM, core.BM).map(c => Object.assign({ pr: pr(c.lvl), id: "bpArmDir" }, c)), S.checks.map(c => Object.assign({ pr: pr(c.lvl), id: "bsStyle" }, c)));
  if (!bars.length && !S.parts.length) list.push({ lvl: "bad", msg: "Nothing spans the mounts: every hole is spare. Set a hole's Use to Bar, or pick a span style.", id: "bsStyle", pr: 1 });
  list.sort((a, b) => a.pr - b.pr);
  const mass = (2 * st.vol + bars.reduce((a, b) => a + b.vol, 0) + S.parts.reduce((a, p) => a + Math.abs(p.vol), 0)) * RHO / 1000;
  const C = { P, Q, BM, M, core, uses, L, bars, S, st, list, mass, pl: placement(P), draft: !!draft, A: baPlan(Q), fix: bsFix(BM) }; // v0.42.0: the mount's angle, the rail bolts' middle
  if (RB) { C.rear = rearReadouts(C); C.list = list.concat(C.rear.keep.list.map(c => Object.assign({ pr: pr(c.lvl) }, c))).sort((a, b) => a.pr - b.pr); }
  return C;
}
// v0.64.0: a measured pattern on rails it wasn't measured on
function frameHoleChecks(P) { const k = holeKeyOf(P), S = setOf(P); return !k || !S || endHoles(S).key === k ? [] :
  [{ lvl: "warn", msg: `These rail holes were measured on other rails (${holeOwner(k)}). The Rails picked are ${S.label}.`, id: "railHoles", pr: 4 }]; }
// v0.36.0 (Next_Level_Roadmap_Spec.md R1.5): what needs supports as exported, for the status chip and the note (v0.7.0 to v0.35.1 hid these)
function supportsOf(C) {
  const named = (C.S.info.body && C.S.info.body.supports) || [], msgs = C.list.filter(c => /\bneeds? supports?\b|\bprint with supports\b/i.test(c.msg)).map(c => c.msg.replace(/\.$/, ""));
  return named.length ? named.concat(msgs.filter(m => !named.some(n => m.includes(n.replace(/^the /, ""))))) : msgs;
}
// v0.6.0 (rear): the departure angle (readout only, decision 7) and the keep-outs, on every rigid part's vertices
function rearReadouts(C) {
  const P = C.P, ms = frameMeshes(C).filter(m => !m.ghost && m.part !== "winch"), zSlot = C.fix[1];
  const reach = C.pl.reach, dep = brDeparture(ms, reach, zSlot, groundZ(P), +P.rbTireD);
  let prof = []; try { prof = String(P.rkKeep || "").trim() ? readDesign(P.rkKeep) : []; } catch (e) { prof = []; }
  const boxes = brKeepBoxes(prof, C.pl.wb, reach, zSlot, groundZ(P)), keep = brKeepChecks(ms, P, boxes);
  // v0.41.0: with a rail set the reach comes from where the skid sits between the axles, an estimate until that is typed
  const placeholder = { reach: P.bpPlace !== "typed" && (C.pl.set ? !+truckP(P).bpSkidFwd : +P.bpReach === BP_PLACE.bpReach), ground: groundUnset(P) };
  return { dep, keep, boxes, prof, placeholder };
}
const swapTri = (o, i) => { for (let k = 0; k < 3; k++) { const t = o[i + 3 + k]; o[i + 3 + k] = o[i + 6 + k]; o[i + 6 + k] = t; } };
// v0.42.0: the bumper as it sits on the truck: turned about the rail bolts' middle by its real aim. at: a plate point turned so; un: back
const aimAt = (C, x, y) => C.A.now ? baRot([x, y], C.fix, C.A.now) : [x, y], aimUn = (C, x, y) => C.A.now ? baRot([x, y], C.fix, -C.A.now) : [x, y];
function turnXZ(pos, o, deg) { const p = new Float32Array(pos); for (let i = 0; i < p.length; i += 3) { const q = baRot([p[i], p[i + 2]], o, deg); p[i] = q[0]; p[i + 2] = q[1]; } return p; }
function lowestOf(C) { // below B1, as it sits
  if (!C.A.now) return bsLowest(C.BM, C.bars, C.S.parts);
  let z = Infinity; frameMeshes(C).forEach(m => { if (!m.ghost && m.part !== "winch") for (let i = 2; i < m.pos.length; i += 3) z = Math.min(z, m.pos[i]); });
  const b = C.BM.holes.reduce((a, h) => Math.abs(h.y) < Math.abs(a.y) ? h : a); return z - aimAt(C, b.x, b.y)[1]; }
// the bumper frame: X = the plate's x (front), Y across (inside faces at ±L/2), Z = the plate's y
function frameMeshes(C) {
  const { M, L, bars, S } = C, out = [];
  const plate = sg => { const p = M.pos, o = new Float32Array(p.length);
    for (let i = 0; i < p.length; i += 3) { o[i] = p[i]; o[i + 1] = sg * (L / 2 + p[i + 2]); o[i + 2] = p[i + 1]; }
    if (sg > 0) for (let i = 0; i < o.length; i += 9) swapTri(o, i); // (x, z, y) is a reflection: keep the faces outward
    return o; };
  out.push({ pos: plate(1), color: COL.mount, part: "mountR" }, { pos: plate(-1), color: COL.mount, part: "mountL" });
  bars.forEach(b => { const o = new Float32Array(b.tris.length * 3); b.tris.forEach((p, k) => { o[3 * k] = b.h.x + p[0]; o[3 * k + 1] = -L / 2 + p[2]; o[3 * k + 2] = b.h.y + p[1]; });
    for (let i = 0; i < o.length; i += 9) swapTri(o, i); out.push({ pos: o, color: COL.bar, part: "bar" }); });
  S.parts.forEach(p => out.push({ pos: p.pos, color: p.kind === "bumperwing" ? COL.wing : p.kind === "bumperguard" ? COL.guard : p.kind === "plate" ? COL.plate : COL.span, part: p.id }));
  if (S.envelope) out.push({ pos: boxTris(S.envelope), color: COL.winch, part: "winch" });
  // v0.5.4, display only (this tab, see-through): the body-panel slot across the straight centre, and the frame rails inside the plates
  const G = S.info.body && S.info.body.gap;
  if (G && G.cut && showGap) out.push({ pos: boxTris({ x0: G.x0, x1: G.x1, y0: -G.closeY, y1: G.closeY, z0: G.floor, z1: G.top + 10 }), color: COL.gap, part: "gapGhost", ghost: true, tabOnly: true });
  // v0.5.5, display only: the license plate in its recess (see-through), so its size can be judged
  const PLt = S.info.body && S.info.body.plate;
  if (PLt && showPlate && !RB) out.push({ pos: plateTris(PLt), color: COL.plate, part: "plateGhost", ghost: true, tabOnly: true });
  if (C.A.now) out.forEach(m => { m.pos = turnXZ(m.pos, C.fix, C.A.now); }); // v0.42.0: all of the bumper, not what follows (the truck's)
  { const t = railT(C), zc = C.A.set ? C.fix[1] : C.BM.slot.y, xr = Math.min(-5, C.BM.xL + 20); // v0.42.0: at its slope, its middle on the bolts
    [-1, 1].forEach(sg => { const b = boxTris({ x0: C.BM.xL - 20, x1: xr, y0: sg > 0 ? L / 2 - t : -L / 2, y1: sg > 0 ? L / 2 : -L / 2 + t, z0: zc - 6, z1: zc + 6 });
      out.push({ pos: C.A.dip ? turnXZ(b, C.fix, -C.A.dip) : b, color: COL.rail, part: "railGhost", ghost: true, tabOnly: true }); }); }
  // v0.6.0 (rear), display only: the bed / body above (see-through), and the vehicle profile's keep-outs
  if (RB && C.P.rkOn) { const I = C.S.info.body, w = I ? I.B.W / 2 + 4 : L / 2 + 20; out.push({ pos: boxTris({ x0: C.BM.xL - 20, x1: +C.P.rkX, y0: -w, y1: w, z0: +C.P.rkZ, z1: +C.P.rkZ + 6 }), color: COL.keep, part: "keepGhost", ghost: true, tabOnly: true }); }
  if (RB && C.rear) C.rear.boxes.forEach(b => out.push({ pos: boxTris(b), color: COL.keep, part: "keepGhost", ghost: true, tabOnly: true }));
  return out;
}
// the plate (W × H, its own corner radius, T thick) sitting on the recess floor
function plateTris(PL) {
  const pts = bfRRect(PL.W, PL.H, Math.max(0.05, PL.R), PL.y, PL.z), x0 = PL.xf - PL.depth, x1 = x0 + PL.T, o = [], n = pts.length;
  const P3 = (x, p) => [x, p[0], p[1]];
  for (let i = 1; i + 1 < n; i++) { o.push(...P3(x1, pts[0]), ...P3(x1, pts[i]), ...P3(x1, pts[i + 1]), ...P3(x0, pts[0]), ...P3(x0, pts[i + 1]), ...P3(x0, pts[i])); }
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; o.push(...P3(x0, a), ...P3(x0, b), ...P3(x1, b), ...P3(x0, a), ...P3(x1, b), ...P3(x1, a)); }
  return new Float32Array(o);
}
// the rail thickness drawn for the ghost rails: the skid's when following it, else 3 (display only)
function railT(C) { const s = C.P.bbLenMode === "rail" ? skidCur() : null; return s ? Math.max(0.5, +s.P.railThk) : 3; }
function boxTris(E) {
  const v = (x, y, z) => [x ? E.x1 : E.x0, y ? E.y1 : E.y0, z ? E.z1 : E.z0], F = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]], o = [];
  F.forEach(f => { const q = f.map(i => v(i & 4, i & 2, i & 1)); [[0, 1, 2], [0, 2, 3]].forEach(t => t.forEach(j => o.push(...q[j]))); });
  return new Float32Array(o);
}
// truck-frame copy (the Assembly preview STL)
function truckPos() {
  if (!CUR) return new Float32Array(0);
  const pl = CUR.pl.place, c = Math.cos(pl.rz), s = Math.sin(pl.rz), all = frameMeshes(CUR).filter(m => m.part !== "winch" && !m.ghost);
  const n = all.reduce((a, m) => a + m.pos.length, 0), o = new Float32Array(n); let k = 0;
  all.forEach(m => { for (let i = 0; i < m.pos.length; i += 3) { const x = m.pos[i], y = m.pos[i + 1]; o[k++] = pl.x + x * c - y * s; o[k++] = pl.y + x * s + y * c; o[k++] = pl.z + m.pos[i + 2]; } });
  return o;
}

function update(draft, quiet) {
  clearTimeout(timer); timer = 0;
  const P = readP(), C = compute(P, draft); CUR = C;
  if (typeof Shell !== "undefined" && Shell.setExtra) Shell.setExtra(BP_TAB, frameMeshes(C), { place: C.pl.place });
  renderPanel(C); StyleCards.sync($("quickCards"));
  if (booted && typeof Dims !== "undefined") Dims.refresh(BP_TAB); // v0.7.0: the dims follow drafts too
  if (booted && !draft && typeof Shell !== "undefined") { if (quiet) Shell.persistQuiet(); else Shell.persistSoon(); if (Shell.onBumperUpdate) Shell.onBumperUpdate(BP_TAB); }
}
// quiet: a rebuild that isn't an edit here (the skid changed, a link or file was loaded), so it keeps an import's Undo
function scheduleUpdate(draft, ms, quiet) { clearTimeout(timer); timer = setTimeout(() => update(draft, quiet), ms === undefined ? (draft ? 30 : 160) : ms); }

/* ---------- readouts ---------- */
const TILES = [["tMount", "Mount"], ["tSpan", "Span"], ["tWidth", "Width"], ["tLand", "Min hole land"], ["tEar", "Hook ear wall"], ["tScrew", "Screws"], ["tLow", "Lowest below B1"], ["tTris", "Triangles"]]
  .concat(RB ? [["tDep", "Departure"]] : []); // v0.6.0 (rear): the departure readout (spec §7.1)
function tileLabel(id, txt) { const t = $(id), k = t && t.querySelector(".k"); if (k) k.textContent = txt; }
function tile(id, v, u, cls, tip) { const t = $(id); if (!t) return; t.className = "m" + (cls ? " " + cls : ""); t.querySelector(".v").innerHTML = v + (u ? `<span class="u">${u}</span>` : ""); t.title = tip || ""; }
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function spanText(C) {
  const P = C.P, nb = C.bars.length, ods = [...new Set(C.bars.map(b => fT(b.h.od)))];
  const parts = C.S.parts.map(p => p.label.toLowerCase());
  return (nb ? `${nb} bar${nb === 1 ? "" : "s"} Ø${P.bbShape === "rect" ? fT(P.bbRectW) + "×" + fT(P.bbRectD) : ods.join("/")}` : "") + (nb && parts.length ? " + " : "") + parts.join(" + ");
}
// v0.5.4: the extra bores (every other plate hole a part covers) take optional screws, both sides
function optScrews(C) { const b = C.S.info.bores; if (!b || !b.full.length) return null; const sc = screwSuggest(+C.Q.bpT + +C.Q.bbEngage); return { n: 2 * b.full.length, txt: sc.txt, L: sc.L, holes: b.full }; }
function screwRows(C) { // per side: one M3 per used hole; wing holes take the longer screw
  const P = C.Q, base = +P.bpT + +P.bbEngage, A = bsAnchors(P, C.BM), wingIds = P.bsWing && C.S.info.wing ? (A && A.ok ? A.ids : [0, 1]) : [], rows = {};
  C.uses.forEach((u, i) => { if (u === "spare") return; const L = wingIds.includes(i) ? C.S.info.wing.len : base, sc = screwSuggest(L);
    const k = sc.txt; (rows[k] = rows[k] || { txt: k, L, n: 0, holes: [] }).n += 2; rows[k].holes.push("B" + (i + 1) + (u === "anchor" ? " (anchor)" : "") + (wingIds.includes(i) ? " (wing)" : "")); });
  return Object.values(rows);
}
// v0.5.1: the body's readouts, and the one-click height fixes when the bosses can't be flush with a bed face
const poseTxt = p => p === "bottom" ? "right way up" : "upside down";
function bodyText(I) { const B = I.B; return `Body ${fT(B.W)} wide (centre ${fT(B.Wc)}) · top ${f2(I.top)} / bottom ${f2(I.bottom)} vs B1 · face ${f2(B.H)}${B.s !== 1 ? ` (${fT(B.H0)} × ${fT(100 * B.s)} %)` : ""} · prints ${poseTxt(I.pose)}${I.supports.length ? " with supports" : ""}`; }
function topFor(P, zt) { // the Top above B1 that gives an effective top zt at this stretch and anchor
  const s = Math.max(0.2, (+P.bfStretch || 100) / 100), H0 = +P.bfH, H = H0 * s;
  return P.bfAnchor === "bottom" ? zt + H0 - H : P.bfAnchor === "centre" ? zt + H0 / 2 - H / 2 : zt; }
function bodyHints(C) {
  const I = C.S.info.body, P = C.P, fx = $("bodyFix");
  if (!I) { $("bodyInfo").textContent = C.P.bsStyle === "body" ? "" : "Style → Full-width body to use these."; $("guardInfo").textContent = ""; fx.hidden = true; return; }
  const B = I.B;
  $("bodyInfo").textContent = `top ${f2(I.top)} / bottom ${f2(I.bottom)} vs B1 · face ${f2(B.H)} · tips ${f2(I.tipH)} tall` +
    (I.shackle ? ` · shackle tabs ${fT(I.shackle.spacing)} apart, Ø${fT(I.shackle.hole)}` : "");
  const g = I.guard;
  $("guardInfo").textContent = g ? `${g.legs} leg${g.legs === 1 ? "" : "s"} · Ø${fT(g.od)} tube · top ${f2(g.top - I.top)} above the body · ` + (g.fix ? `${g.legs} × ${[...new Set(g.screws.map(s => s.txt))].join(" / ")} cross screws (from the front)` : "glued in the sockets") : P.bgKind === "none" ? "No guard." : "";
  if (I.flush) { fx.hidden = true; return; }
  const m = 4.5, A = bsAnchors(C.Q, C.BM), up = Math.ceil((A.hi.y + m) * 10) / 10, dn = Math.floor((A.lo.y - m + B.H) * 10) / 10;
  fx.hidden = false; $("bodyUp").textContent = `Raise the top to ${fT(up)}`; $("bodyDn").textContent = `Lower the top to ${fT(dn)}`;
  $("bodyUp").dataset.top = String(+topFor(P, up).toFixed(2)); $("bodyDn").dataset.top = String(+topFor(P, dn).toFixed(2));
}
/* ---------- v0.5.4 readouts and one-click fixes: frame rails, recovery hook, body-panel gap ---------- */
function widthPanel(C) {
  const P = C.P, L = C.L, s = skidCur(), rw = s ? +(s.P.widY + 2 * s.P.railThk).toFixed(4) : null, T = +C.Q.bpT;
  // the Rails picker: a preset when the typed width matches one (frame mode), "Same as the Skid tab" when it matches the skid
  const rp = $("railPreset"), so = rp.querySelector('option[value="skid"]');
  if (so) { so.hidden = rw === null; so.disabled = rw === null; so.textContent = rw === null ? "Same as the Skid tab" : `${fT(rw)} · same as the Skid tab`; }
  if (document.activeElement !== rp) { const w = +P.bbFrameW, hit = P.bbLenMode !== "frame" ? null : BP_RAIL_PRESETS.find(([i, t]) => Math.abs(i + 2 * t - w) < 1e-6);
    rp.value = hit ? String(hit[0] + 2 * hit[1]) : P.bbLenMode === "frame" && rw !== null && Math.abs(rw - w) < 1e-6 ? "skid" : ""; }
  const fn = $("followNote"); fn.hidden = P.bbLenMode !== "rail";
  fn.textContent = P.bbLenMode !== "rail" ? "" : rw === null ? `No skid on the page: using the typed width (${fT(P.bbFrameW)}).` : `Following the Skid tab: ${fT(s.P.widY)} inside + 2 × ${fT(s.P.railThk)} = ${fT(rw)} outside.`;
  $("bbFrameW").title = P.bbLenMode === "rail" && rw !== null ? `Following the Skid tab's rails: ${fT(rw)}` : $("bbFrameW").title;
  $("widthInfo").textContent = `Mounts ${fT(L)} apart (inside faces) · ${fT(L + 2 * T)} across the plates · a body's straight centre needs ${fT(L + 2 * T + 2)} or more` +
    (rw !== null && P.bbLenMode !== "rail" && Math.abs(rw - L) > 0.05 ? ` · the Skid tab's rails are ${fT(rw)} outside` : "");
}
function hookPanel(C) {
  const cb = C.core.BM, off = !!C.BM.hookOff, out = !off && !cb.ear && cb.hook.land <= 0;
  $("hookFixA").hidden = !out;
  $("hookInfo").textContent = off ? "No recovery hook: the plates have no ear and no hook hole." : cb.ear ? "" : out ? "The hook hole is outside the plate: move it in, turn the ear on, or remove the hook." : "A hook hole in the plate, no ear.";
  const b = C.S.info.bores; $("hookFixB").hidden = !(C.S.info.body && b && b.hookCovered && !off);
}
// v0.5.5: the rail fixing's readout (spec §2.1)
const boltTxt = w => { const b = bsBoltOf(w); return b ? ` (${b})` : ""; };
function railPanel(C) {
  const P = C.Q, cb = C.core.BM, el = $("railInfo"); if (!el) return;
  if (cb.railHoles) { const hs = cb.railHoles, d = 2 * hs[0].r, typed = String(P.bpRailXs || "").trim() !== "", m = Math.min(...hs.map(h => h.land));
    el.textContent = `${hs.length} × Ø${fT(d)}${boltTxt(d)}${hs.length > 1 && !typed ? `, ${fT(P.bpRailP)} apart` : typed ? ", at the typed positions" : ""}, x ${hs.map(h => f2(h.x)).join(" / ")}${C.A.pts ? ` · y ${C.A.pts.map(p => f2(p[1])).join(" / ")}` : ""} · land ${f2(Math.max(0, m))}${hs.length === 2 && Math.abs(hs[1].x - hs[0].x) < 12 ? ". Two holes this close hold less well against turning than a wider pair." : ""}`; return; }
  // v0.42.0: a sloped slot's tab grows with it, so its room is the level arm's
  let Pl = P, cl = cb; if (C.A.pts) { Pl = bsCoreP(Object.assign({}, P, BA_DEFAULTS)).Q; cl = bsWrapHoles(bumperModel(Pl), Pl); }
  const keep = $("railKeep").value, R = bsSlotRoom(Pl, cl, keep), kt = { front: "front end", centre: "centre", rear: "rear end" }[keep];
  el.textContent = `Slot ${fT(P.bpSlotL)} × ${fT(P.bpSlotW)}${boltTxt(P.bpSlotW)} · x ${f2(R.x0)} … ${f2(R.x1)} · land ${f2(Math.max(0, cb.slot.land))}` +
    (R.maxL !== null ? ` · room for up to ${fT(R.maxL)} long (${kt} kept) or ${fT(R.maxW)} wide on this arm.` : " · no room: the slot is already past the land limit.");
  const b = $("slotLongest"); b.dataset.L = R.maxL !== null ? String(R.maxL) : ""; b.dataset.X = R.maxL !== null ? String(+bsSlotX(+P.bpSlotX, +P.bpSlotL, R.maxL, keep).toFixed(4)) : "";
  b.disabled = R.maxL === null || Math.abs(R.maxL - P.bpSlotL) < 1e-6; b.textContent = R.maxL !== null ? `Longest slot that fits (${fT(R.maxL)})` : "Longest slot that fits";
}
// v0.5.5: the body's lift, depth and plate readouts (spec §3.1, §4.1, §5.1), the mm tip-depth box
function bodyExtras(C) {
  const I = C.S.info.body, P = C.P;
  document.querySelectorAll("#" + BP_PRE + "-app [data-plate]").forEach(r => { r.hidden = r.dataset.plate === "custom" ? String(P.bfPlateScale) !== "custom" : P.bfPlatePos !== "offset"; });
  const tm = $("tipMm"), D = Math.max(2, +P.bfD || 0) * Math.max(0.2, (+P.bfDStretch || 100) / 100), share = Math.max(0.2, Math.min(1, +P.bfTipD || 1));
  if (document.activeElement !== tm) tm.value = String(+(D * share).toFixed(2));
  $("tipShare").textContent = `${share.toFixed(2)} of ${fT(D)}`; tm.disabled = !I; tm.closest(".row").classList.toggle("idle", !I);
  ["depthSlim", "depthDeep", "depthSame"].forEach(id => { $(id).disabled = !I; }); $("depthSame").disabled = !I || share >= 1;
  if (!I) { ["liftInfo", "depthInfo", "plateInfo"].forEach(id => { $(id).textContent = ""; }); return; }
  const Lf = I.lift, mode = { straight: "a straight ramp", bevel: "a 45° bevel", smooth: "a smooth curve" }[Lf.mode];
  $("liftInfo").textContent = !(Lf.kick > 0) ? "No wing lift." : Lf.mode === "bevel" ? `Wing lift ${fT(Lf.kick)}: a 45° bevel over the last ${fT(Lf.run)} mm of each end${Lf.auto ? " (Auto: printed right way up)" : ""}.`
    : `Wing lift ${fT(Lf.kick)} over ${fT(Lf.run)} mm${Math.abs(Lf.run - Lf.cap) < 1e-6 ? " (the whole cap)" : ""}: ${Lf.mode === "smooth" ? `${mode}, steepest ${fT(Math.atan2(1.5 * Lf.kick, Lf.run) / BF_DEG)}°` : `a ${fT(Lf.ang)}° ramp`}${Lf.auto ? " (Auto: printed upside down)" : ""}.`;
  const Dp = I.depth; $("depthInfo").textContent = `Depth ${fT(Dp.D)} at the centre → ${fT(Dp.tip)} at the tips (${Dp.share >= 1 ? "the same all the way" : "straight taper"})${Dp.stretch !== 1 ? ` · ${fT(P.bfD)} × ${fT(100 * Dp.stretch)} %` : ""} · printed ${f2(I.size[0])} × ${fT(I.size[1])} × ${f2(I.size[2])} with the bosses.`;
  const PL = I.plate, el = $("plateInfo");
  if (!PL) { el.textContent = ""; return; }
  const spare = (PL.hi - PL.lo - PL.Hp) / 2, proud = PL.T - PL.depth;
  el.textContent = `${PL.label} ${f2(PL.W)} × ${f2(PL.H)} × ${fT(PL.T)} → recess ${f2(PL.Wp)} × ${f2(PL.Hp)}, ${fT(PL.depth)} deep, ${PL.y ? `${fT(Math.abs(PL.y))} to the ${PL.y > 0 ? "right" : "left"}, ` : "centred "}${f2(PL.z)} above B1${PL.autoZ ? " (Auto)" : ""}` +
    (spare >= 0 ? ` · ${f2(spare)} to spare above and below on the flat face` : ` · ${f2(-2 * spare)} taller than the flat face`) + (proud > 1e-9 ? ` · the plate stands ${fT(proud)} proud` : proud < -1e-9 ? ` · the plate sits ${fT(-proud)} below the face` : " · flush") +
    (PL.holes.length ? ` · ${PL.holes.length} blind holes Ø${f2(PL.holes[0].d)}, 2 deep` : "") + ".";
}
// v0.67.0 (Next_Level_Roadmap_Spec.md R4.1 to R4.4): the winch and width lists follow their boxes, the winch mount's readout and its fix
function winchTools() {
  const near = (id, v) => Math.abs(parseFloat($(id).value) - v) < 1e-6, put = (id, v, from) => { const s = $(id); if (!s) return; s.value = v; s.disabled = $(from).disabled; s.title = $(from).title; s.closest(".row").classList.toggle("idle", s.disabled); };
  put("winchSize", (s => s ? s.join("x") : "")(BW_SIZES.find(s => near("bsWEx", s[0]) && near("bsWEy", s[1]) && near("bsWEz", s[2]))), "bsWEx");
  put("winchHoles", (h => h ? h[0] + "x" + h[1] : "")(BW_HOLES.find(h => near("bsWa", h[0]) && near("bsWb", h[1]))), "bsWa");
  put("widthPreset", (o => o ? o.value : "")([...$("widthPreset").options].find(o => o.value && near("bfW", +o.value))), "bfW");
}
function winchHints(C) {
  const W = C.S.info.body && C.S.info.body.winch, P = C.P, d = W && W.depth, fx = $("winchFix"), el = $("winchInfo");
  fx.hidden = !d; if (d) { $("winchRoom").textContent = `Make room: body ${fT(d)} deep`; $("winchRoom").dataset.d = String(d); }
  el.textContent = W ? `Winch ${W.size.map(fT).join(" × ")} · ${W.n} holes Ø${fT(W.holes[2])}, ${W.n > 2 ? `${fT(W.holes[0])} × ${fT(W.holes[1])}` : `${fT(W.holes[0])} apart`} · rope slot ${fT(W.slot[0])} × ${fT(W.slot[1])} (Face details), ${f2(W.slotZ)} above B1${W.auto ? " (Auto)" : ""}` +
    `${W.over > 0 ? ` · stands ${f2(W.over)} above the body` : ""}${W.sides > 0 ? ` · ${f2(W.sides)} to each mount plate` : ""}. The sizes in the lists are common ones: measure your winch before you print.`
    : P.bsStyle === "body" && !RB ? "Tick Winch mount in the body to use these." : P.bsStyle === "plate" ? "" : `Style → ${RB ? "" : "Full-width body or "}Plate to use these.`;
}
function gapHints(C) {
  const I = C.S.info.body, G = I && I.gap, P = C.P, el = $("gapInfo"), fx = $("gapFix");
  // the centre's minimum follows the frame width (v0.5.4 fix: Widen the centre)
  { const need = C.L + 2 * +C.Q.bpT + 2, w = $("widenFix"), on = !!I && +P.bfWc < need - 1e-9; w.hidden = !on;
    if (on) { const to = Math.ceil(need + 10); $("bodyWiden").textContent = `Widen the centre to ${fT(to)}`; $("bodyWiden").dataset.wc = String(to); } }
  if (!G) { el.textContent = P.bsStyle === "body" && !P.bfGapOn ? "" : ""; fx.hidden = true; return; }
  if (!G.cut) { el.textContent = "No room for the gap at this height."; fx.hidden = true; return; }
  const tips = G.closeY >= I.B.W / 2 - 1e-6 ? `still ${f2(Math.max(0, G.W - Math.tan(I.B.sweep * BF_DEG) * (I.B.W - I.B.Wc) / 2))} wide at the tips` : `closing at ±${f2(G.closeY)} on the wrapped ends`;
  el.textContent = `Gap x ${f2(G.x0)}–${f2(G.x1)} (${fT(G.W)} wide), floor ${f2(G.floor)} above B1 (${f2(G.depth)} deep), bridge ${f2(G.bridge)} · floor held by ${G.heldBy} · full width across the centre (${fT(I.B.Wc)}), ${tips}`;
  const room = G.roomX !== null, typed = String(P.bfGapZ).trim() !== "";
  fx.hidden = !room && !typed; $("gapRoom").hidden = !room; $("gapAuto").hidden = !typed;
  if (room) { $("gapRoom").textContent = `Make room: move the body forward (back face ${fT(G.roomX)})`; $("gapRoom").dataset.x = String(G.roomX); }
}
function renderPanel(C) {
  const { P, BM, core, L, bars, S, st, list } = C, cb = core.BM;
  const sr = screwRows(C), low = lowestOf(C);
  tile("tMount", `${+cb.W.toFixed(1)}×${+cb.H.toFixed(1)}`, "mm", "", `body ${f2(cb.W)} × ${f2(cb.H)}; ${f2(cb.Wall)} wide with the ear · ${fT(P.bpT)} thick${P.bpArmDir === "down" ? " · arm down" : ""}`);
  { const main = S.parts.find(p => p.kind !== "bumperwing"), wing = S.parts.some(p => p.kind === "bumperwing");
    tile("tSpan", (main ? main.id : bars.length ? `${bars.length} bar${bars.length === 1 ? "" : "s"}` : "—") + (wing ? "+w" : ""), "", !bars.length && !S.parts.length ? "bad" : "", spanText(C)); }
  tile("tWidth", fT(L), "mm", "", `frame width across the outside of the rails = the gap between the mounts${P.bbLenMode === "rail" ? (skidCur() ? " (following the Skid tab's rails)" : " (no skid on the page: the typed width)") : P.bbLenMode === "typed" ? " (typed bar length, an older link)" : ""}`);
  tile("tLand", f2(Math.max(0, cb.minLand)), "mm", cb.minLand <= 0 ? "bad" : cb.minLand < cb.limit && !(cb.minLandWho === "Hook" && cb.ear) ? "warn" : "", `at ${cb.minLandWho} (want ≥ ${fT(cb.limit)})`);
  tile("tEar", cb.ear ? f2(cb.ear.wall) : "—", cb.ear ? "mm" : "", cb.ear ? (cb.ear.wall < 2 * Math.max(0.2, P.bpLineW) ? "bad" : cb.ear.wall < cb.limit ? "warn" : "") : "");
  { const op = optScrews(C);
    tileLabel("tScrew", op ? `Screws (+${op.n} opt)` : "Screws"); // the optional count goes in the label: the value is already long
    tile("tScrew", sr.map(r => `${r.n}×${r.txt}`).join(" + ") || "—", "", "", sr.map(r => `${r.n} × ${r.txt} (${fT(r.L)} mm): ${r.holes.join(", ")}`).concat(op ? [`optional: ${op.n} × ${op.txt} through ${op.holes.join(", ")} (bored to match)`] : []).join("\n")); }
  tile("tLow", f2(Math.max(0, -low)), "mm", "", "how far the bumper reaches below B1's centre (approach angle)");
  tile("tMass", C.mass.toFixed(1), "g", "", "2 mounts + bars + parts, solid");
  tile("tTris", (2 * st.tris + bars.reduce((a, b) => a + b.tris.length / 3, 0) + S.parts.reduce((a, p) => a + p.pos.length / 9, 0)).toLocaleString(), "");
  const f = list.find(x => x.lvl === "bad") || list.find(x => x.lvl === "warn");
  const n = $("note");
  n.textContent = f ? f.msg + (list.length > 1 ? `  (+${list.length - 1} more)` : "") : `${END.name} · 2 mounts ${+cb.W.toFixed(1)} × ${+cb.H.toFixed(1)} × ${fT(P.bpT)} · ${spanText(C)} · ${fT(L)} wide${(q => q.length ? ` · Needs supports: ${q.join("; ")}` : "")(supportsOf(C))}`; // v0.36.0: + supports; v0.7.0: no mass (UI pass §3)
  n.className = f ? f.lvl + (f.id ? " link" : "") : ""; n.dataset.id = f && f.id ? f.id : ""; n.title = list.map(x => `${x.lvl.toUpperCase()}: ${x.msg}`).join("\n");
  $("bpInfo").textContent = `mount ${f2(cb.W)} × ${f2(cb.H)} (${f2(cb.Wall)} with the ear) · arm ${f2(2 * cb.hAt(cb.yb))} → ${f2(2 * cb.hAt(cb.yTop))} wide${cb.bends.length ? " · bends " + cb.bends.map(b => b.deg.toFixed(1) + "°").join(", ") : ""}${P.bpArmDir === "down" ? " · printed as drawn, fitted the other way up" : ""}`;
  const w = bars.length ? Math.min(...bars.map(b => b.wall)) : null;
  $("bbInfo").textContent = bars.length ? `${bars.length} bar${bars.length === 1 ? "" : "s"} × ${fT(L)} · wall stock ${f2(w)} mm · bore Ø${bars[0].S.hasBore ? fT(bars[0].S.boreD) : "—"}` : "No crossing bars (every hole anchors a part or is spare).";
  widthPanel(C);
  hookPanel(C); railPanel(C); railTools(); anglePanel(C);
  { const pl = C.pl; $("placeInfo").textContent = `B1 ${f2(pl.frontX)} ${END.ahead} the skid centre (toward End ${(RB ? -pl.f : pl.f) > 0 ? "A" : "B"}) · slot ${f2(pl.z)} above the belly` + (P.bpPlace === "typed" ? "" : pl.set ? ` · ${pl.set.label}: rail bolts ${fT(pl.rise)} above and ${fT(pl.at.out)} ${END.ahead} the skid's bolts · reach ${f2(pl.reach)} from the axle, worked out${RB ? " (rails set on the Front bumper tab)" : ""}`
      : ` · Auto: ${fT(pl.wb)}/2${(k => k ? ` ${(k > 0) === RB ? "+" : "−"} ${fT(Math.abs(k))}` : "")(+truckP(P).bpSkidFwd || 0)} + ${fT(P.bpReach)}${pl.rise !== null ? `, ${fT(pl.rise)} above the skid's bolts` : pl.skid ? ", rail-bolt height" : " (no skid: 12 mm)"}`) + (RB ? " · turned 180°: the face looks rearward" : ""); }
  if (RB) rearPanel(C);
  bodyHints(C); gapHints(C); winchHints(C); bodyExtras(C);
  $("quickInfo").textContent = S.info.body ? bodyText(S.info.body) : S.info.beam ? `Beam ${f2(S.info.beam.D)} × ${f2(S.info.beam.H)} · bore wall ${f2(S.info.beam.wall)} mm` : S.info.plate ? `Plate ${fT(S.info.plate.Lp)} × ${fT(S.info.plate.t)} at ${fT(S.info.plate.ang)}°` : "";
  if (+$("bbCount").value !== parseBars(P.bpBars).bars.length && document.activeElement !== $("bbCount")) $("bbCount").value = parseBars(P.bpBars).bars.length || 1;
  $("partBtns").innerHTML = S.parts.map(p => `<button type="button" data-act="part:${p.id}">${esc(p.label)} STL</button>`).join("");
  { const bb = $("links").querySelector('button[data-act="bars"]'); if (bb) bb.hidden = !bars.length; } // v0.5.1: no crossing bars, no Bars STL
  try { $("fileNames").innerHTML = files(true).map(f => `<div class="fname"><span>${esc(f.name)}</span></div>`).join(""); } catch (e) { console.warn(e); }
  table(C); applyRelevance(P); drawView(); summaries(P);
  $("hud").innerHTML = `${RB ? "<b>Rear</b> · " : ""}Drag to orbit · Shift-drag to pan · scroll to zoom · grey mounts · amber bars${S.parts.some(p => p.kind !== "bumperguard" && p.kind !== "bumperwing") ? (S.info.body ? " · red body" : " · red span part") : ""}${S.parts.some(p => p.kind === "bumperguard") ? " · silver guard" : ""}${P.bsWing && !S.info.body ? " · violet wings" : ""}`;
}

/* ---------- v0.42.0 (Bumper_Mount_Angle_Spec.md M1, M2, M5): the bumper's angle ---------- */
const slopeOf = () => { const L = parseFloat($("dipL").value), d = parseFloat($("dipD").value); return L > 0 && isFinite(d) && Math.abs(d) < L ? Math.round(2 * Math.asin(d / L) * 180 / Math.PI) / 2 : null; };
function slopeTools() { const v = slopeOf(), b = $("dipUse"); b.disabled = v === null; b.textContent = v === null ? "Use this angle" : `Use this angle (${fT(v)}°)`; }
// By hand: the heights in use, one per bolt point (the slot: its front end, then its rear end)
function handYs(P) { const n = bsRailOn(P) ? bsRailXs(P).length : 2, y = baYs(P); return Array.from({ length: n }, (_, i) => i < y.length ? y[i] : +P.bpSlotY); }
function anglePanel(C) {
  const P = C.P, A = C.A, hand = A.way === "hand", box = $("handYs");
  $("angleInfo").textContent = baResult(C.Q, C.BM);
  document.querySelectorAll("#" + BP_PRE + "-app [data-angle]").forEach(r => { r.hidden = (r.dataset.angle === "hand") !== hand; });
  slopeTools();
  if (!hand) { box.textContent = ""; return; }
  const ys = handYs(P), names = bsRailOn(P) ? ys.map((_, i) => `R${i + 1}`) : ["front end", "rear end"];
  if (box.children.length !== ys.length || box.dataset.of !== names.join()) { box.dataset.of = names.join();
    box.innerHTML = names.map((n, i) => `<div class="row"><label for="${BP_PRE}-handY${i}">Rail point height, ${n}</label><div class="ctl"><input type="number" class="cell" id="${BP_PRE}-handY${i}" data-y="${i}" step="0.1" min="-30" max="30"></div></div>`).join(""); }
  box.querySelectorAll("input[data-y]").forEach((el, i) => { if (document.activeElement !== el) el.value = String(+ys[i].toFixed(4)); });
}
let beforeHand = null; // what By hand overwrote (hole positions, slot centre), to put back when another way is picked
function pickWay(to, from) { // the Correct it with menu: By hand starts from the way in use
  const P = readP();
  if (to === "hand" && from !== "hand") { const o = baByHand(Object.assign({}, P, { bpTiltBy: from })); beforeHand = { to: { bpRailXs: o.bpRailXs, bpSlotX: o.bpSlotX }, was: { bpRailXs: P.bpRailXs, bpSlotX: P.bpSlotX } }; setValues(o); }
  else if (to !== "hand" && from === "hand") setValues(Object.assign({ bpTiltBy: to }, leaveHand(P)));
}
// the keys that take By hand off again, and put back the positions it wrote (v0.64.0: also for a frame's own holes)
function leaveHand(P) {
  const o = { bpRailYs: "", bpBoreAng: 0, bpRailHBy: "auto" }, b = beforeHand, from0 = Object.assign({}, P, { bpTiltBy: "hand" }); beforeHand = null;
  if (isStep(from0)) return Object.assign(o, stepOff()); // the stepped holes only exist by hand
  Object.assign(o, baFromHand(from0)); // a reloaded design: worked back from the points
  if (b) Object.keys(b.to).forEach(k => { if (b.to[k] !== undefined && String(P[k]) === String(b.to[k])) o[k] = b.was[k]; });
  return o;
}
const stepOff = () => ({ bpRailXs: "", bpRailN: 4, bpRailP: 8.4, bpRailYs: "" });

/* ---------- v0.6.0: the rear's readouts and one-click fixes (Rear_Bumper_Designer_Spec.md §7, §9) ---------- */
let profileMsg = "";
function depWhere(C, d) {
  if (d.part !== "body") return brPartName(d.part);
  const I = C.S.info.body; if (!I) return "body";
  if (C.A.now) d = Object.assign({}, d, { z: aimUn(C, d.x, d.z)[1] }); // v0.42.0: in the body's own frame
  const S0 = bfSection(I.B, 0);
  return "body, " + (d.z <= I.bottom + 0.6 ? "bottom edge" : d.z < S0.zb + S0.cbz + 0.3 ? "lower chamfer" : "face");
}
function sameAsFront() {
  try { if (typeof BumperApp === "undefined" || !BumperApp.files) return null;
    const strip = n => n.replace(/^[^_]+_/, "").replace(/^rear/, ""), fr = BumperApp.files(true), mine = files(true), have = new Set(fr.map(f => strip(f.name)));
    const hits = mine.filter(f => have.has(strip(f.name)));
    return { all: hits.length === mine.length && mine.length === fr.length, hits }; } catch (e) { return null; }
}
function rearPanel(C) {
  const P = C.P, R = C.rear, I = C.S.info.body, X = I && I.rear, d = R.dep;
  { const el = $("bpWheelbase"); if (el && document.activeElement !== el) el.value = String(C.pl.wb); }
  // v0.41.0: with a rail set, an unmeasured slot height shows blank with the estimate behind it (blank reads as the default)
  { const el = $("rbGroundZ"), est = groundUnset(P) && groundZ(P) !== +P.rbGroundZ; el.placeholder = est ? fT(groundZ(P)) : ""; if (document.activeElement !== el && groundUnset(P)) el.value = est ? "" : String(P.rbGroundZ); }
  const ph = R.placeholder.reach || R.placeholder.ground, phWord = C.pl.set ? "estimate" : "placeholder", phTxt = [R.placeholder.reach && (C.pl.set ? "skid position between the axles (Front bumper tab, Placement)" : "rear reach (Placement)"), R.placeholder.ground && "slot height above the ground (Ground)"].filter(Boolean).join(" and ");
  tileLabel("tDep", ph ? "Departure · " + phWord : "Departure");
  tile("tDep", d.part ? d.deg.toFixed(1) : "—", d.part ? "°" : "", "", d.part ? `${depWhere(C, d)} · ${f2(d.h)} above the ground, ${f2(d.a)} behind the rear axle · tire Ø${fT(P.rbTireD)} · readout only` +
    (d.deg >= 90 - 1e-9 ? " (tire-limited: the bumper is inside the tire's profile)" : "") + (ph ? `\n${phWord}: type your truck's ${phTxt}` : "") : "Nothing behind the rear axle.");
  $("groundInfo").textContent = (d.part ? `Departure ${d.deg.toFixed(1)}° (${depWhere(C, d)}): rear reach ${fT(+C.pl.reach.toFixed(2))}, slot ${fT(groundZ(P))} above the ground, tire Ø${fT(P.rbTireD)}. Readout only.` : "Nothing behind the rear axle.") +
    (ph ? ` ${phWord === "estimate" ? "Estimate" : "Placeholder"}: type your truck's ${phTxt}.` : "") + (profileMsg ? " " + profileMsg : "");
  // the hitch
  const H = X && X.hitch;
  $("hitchInfo").textContent = !I ? "The hitch is built into the full-width body: pick the body style to add one." : !H ? "No hitch." :
    `Receiver ${fT(H.opening)} square, ${fT(H.depth)} deep, centre ${f2(H.centreZ)} above B1${H.auto ? " (Auto)" : ""}${H.collar ? ` · collar ${f2(H.collar)}` : ""}${H.setBack ? ` · set back ${f2(H.setBack)} in a notch under the face` : ""}${H.pin ? ` · pin hole Ø${fT(H.pin.d)} at ${fT(H.pin.fromMouth)} from the mouth` : ""} · decorative: no hitch bar, no load or towing claims.`;
  { const c = C.list.find(x => x.id === "rhLen" && /shorten it to ([\d.]+)/.test(x.msg)), b = $("hitchShort"), fx = $("hitchFix");
    fx.hidden = !c; if (c) { const v = /shorten it to ([\d.]+)/.exec(c.msg)[1]; b.textContent = `Shorten the receiver to ${v}`; b.dataset.v = v; } }
  // rear details
  const parts = [];
  if (X) { if (X.pipe) parts.push(`pipe Ø${fT(X.pipe.d)}, ${fT(X.pipe.proud)} proud`); if (X.channel) parts.push(`channel ${fT(X.channel.depth)} deep${X.channel.toEnds ? " to the ends" : " across the centre"}`);
    if (X.step) parts.push("flat step top"); if (X.texture) parts.push(`${X.texture.n} diamonds (pitch ${fT(X.texture.pitch)}, ${fT(X.texture.h)} high), facing up in the print`);
    if (X.corners) parts.push(`corner steps ${fT(X.corners.w)} × ${fT(X.corners.d)}, ${fT(X.corners.h)} down`); if (X.plateLights) parts.push(`2 plate lights Ø${fT(X.plateLights.d)}`);
    if (X.lights) parts.push(`2 × ${X.lights.label.toLowerCase()} pockets at ±${fT(Math.abs(X.lights.at[0].y))}, ${f2(X.lights.at[0].z)} above B1, wired to the back`);
    if (X.sensors) parts.push(`${X.sensors.n} sensor dimples Ø${fT(X.sensors.d)}`); if (X.tape) parts.push(`tape band ${fT(X.tape.w)} wide`); }
  $("detailsInfo").textContent = !I ? "Built into the full-width body: pick the body style to use these." : parts.length ? parts.join(" · ") + "." : "No rear details.";
  { const fx = $("texFix"), want = I && P.rsTex && !(X && X.texture) && I.pose === "top";
    fx.hidden = !want; if (want) { const A = bsAnchors(C.Q, C.BM), zb = Math.floor((A.lo.y - BS_MARGIN) * 10) / 10, top = +topFor(P, zb + I.B.H).toFixed(2);
      $("texLower").textContent = `Lower the top to ${fT(topFor(P, zb + I.B.H))} so the step prints facing up`; $("texLower").dataset.top = String(top); } }
  // above the bumper
  const K = R.keep, kc = K.clear;
  $("keepInfo").textContent = (P.rkOn && kc ? (kc.deep > 1e-6 ? `The ${brPartName(kc.who)} is ${f2(kc.deep)} into the bed.` : `${isFinite(kc.gap) ? f2(kc.gap) + " below the bed" : "nothing under the bed"}${isFinite(kc.ahead) ? ", " + f2(kc.ahead) + " behind its end" : ""}.`) : P.rkOn ? "" : "No bed or body above.") +
    (R.prof.length ? ` Vehicle profile: ${R.prof.length} keep-out${R.prof.length === 1 ? "" : "s"}${K.hits.length ? `, the bumper runs into ${K.hits.join(", ")}` : ", all clear"}.` : "");
  { const c = K.list.find(x => x.fixTop !== undefined), fx = $("keepFix"); fx.hidden = !c && !R.prof.length; $("keepLower").hidden = !c; $("keepClear").hidden = !R.prof.length;
    if (c) { $("keepLower").textContent = `Lower the top to ${fT(c.fixTop)}`; $("keepLower").dataset.top = String(c.fixTop); } }
  // the same parts as the front
  const sm = sameAsFront(); $("sameInfo").textContent = !sm ? "" : sm.all ? "These are the same parts as the Front bumper: print one set." : sm.hits.length ? `The same as the Front bumper: ${sm.hits.map(f => f.label.toLowerCase()).join(", ")}.` : "";
}

/* ---------- the hole table (with Use) ---------- */
function table(C) {
  const box = $("holeTbl"), af = document.activeElement, keep = af && box.contains(af) && af.dataset ? [af.dataset.i, af.dataset.k] : null;
  const P = C.P, BM = C.BM, cb = C.core.BM, pb = parseBars(P.bpBars).bars, nTyped = pb.length, typedUse = String(P.bpUse || "").split(",").map(s => s.trim());
  const cell = (i, k, v, ph, lbl) => `<input class="cell" type="number" step="0.05" data-i="${i}" data-k="${k}" value="${v === undefined ? "" : String(+(+v).toFixed(4))}" placeholder="${ph || ""}" aria-label="${lbl}">`;
  const rows = BM.holes.map((h, i) => {
    const b = pb[i] || {}, lad = i >= nTyped, u = C.uses[i], land = cb.holes[i] ? cb.holes[i].land : h.land;
    const bd = boredSet(C), useSel = u === "anchor" ? `<span title="Anchors the ${esc(P.bsStyle)} (Style → Anchors)">anchor${C.S.parts.length ? " · bored" : ""}</span>`
      : `<select class="cell" data-i="${i}" data-k="use" aria-label="B${i + 1} use"><option value=""${!typedUse[i] ? " selected" : ""}>auto · ${lad ? "spare" : "bar"}</option><option value="bar"${typedUse[i] === "bar" ? " selected" : ""}>bar</option><option value="spare"${typedUse[i] === "spare" ? " selected" : ""}>spare</option></select>${bd.full.has("B" + (i + 1)) ? ' <span title="The part has a matching bore behind this hole">· bored</span>' : bd.partial.has("B" + (i + 1)) ? ' <span class="warn" title="On the edge of the part: no bore">· edge</span>' : ""}`;
    return `<tr${sel && sel.kind === "bar" && sel.i === i ? ' class="sel"' : ""}><td>B${i + 1}${lad ? "ʟ" : ""}</td>` +
      (lad ? `<td>${f2(h.x)}</td><td>${f2(h.y)}</td><td></td><td></td>` : `<td class="c">${cell(i, "x", b.x, "", `B${i + 1} X`)}</td><td class="c">${cell(i, "y", b.y, "", `B${i + 1} Y`)}</td><td class="c">${cell(i, "d", b.d, fT(P.bpHoleD), `B${i + 1} hole diameter`)}</td><td class="c">${cell(i, "od", b.od, fT(P.bbOD), `B${i + 1} bar OD`)}</td>`) +
      `<td>${useSel}</td><td class="${land <= 0 ? "bad" : land < cb.limit ? "warn" : ""}">${f2(Math.max(0, land))}</td></tr>`; }).join("");
  const bd = boredSet(C), ro = (h, size) => `<tr${h.id === "Hook" && sel && sel.kind === "hook" ? ' class="sel"' : ""}><td>${h.id}</td><td>${f2(h.x)}</td><td>${f2(h.y)}</td><td>${size}</td><td></td><td>${h.id === "Hook" && bd.full.has("Hook") ? "bored" : h.id === "Hook" && bd.partial.has("Hook") ? '<span class="warn">edge</span>' : ""}</td><td class="${h.land <= 0 ? "bad" : h.land < cb.limit && !(h.id === "Hook" && cb.ear) ? "warn" : ""}">${f2(Math.max(0, h.land))}</td></tr>`;
  box.innerHTML = `<table><tr><th>Hole</th><th>X</th><th>Y</th><th>Ø</th><th>Bar OD</th><th>Use</th><th>Land</th></tr>${rows}${C.BM.hookOff ? "" : ro(C.A.lean ? Object.assign({}, cb.hook, { x: +P.bpHookX, y: +P.bpHookY }) : cb.hook, "Ø" + fT(2 * cb.hook.r))}${cb.railHoles ? cb.railHoles.map(h => ro(h, "Ø" + fT(2 * h.r))).join("") : ro(cb.slot, `${fT(P.bpSlotL)}×${fT(P.bpSlotW)}`)}</table>` +
    `<div class="lock">X / Y as typed (from B1; up the arm${P.bpArmDir === "down" ? ", drawn hanging down" : ""}). Blank Ø / Bar OD use the values above. ʟ = ladder hole. Click a hole on the plan to drag it or nudge it with the arrow keys (Esc lets go).</div>`;
  if (keep) { const el = box.querySelector(`[data-i="${keep[0]}"][data-k="${keep[1]}"]`); if (el) el.focus(); }
}
// v0.5.4: which plate holes have a bore behind them in a span part (anchors aren't listed: they always are when a part is built)
function boredSet(C) { const b = (C.S && C.S.info.bores) || { full: [], partial: [] }; return { full: new Set(b.full), partial: new Set(b.partial) }; }
function setUse(i, v) {
  const n = CUR ? CUR.BM.holes.length : i + 1, a = String($("bpUse").value || "").split(",").map(s => s.trim());
  while (a.length < n) a.push(""); a[i] = v; while (a.length && !a[a.length - 1]) a.pop();
  $("bpUse").value = a.join(",");
}

/* ---------- relevance + summaries ---------- */
function applyRelevance(P) {
  const R = Object.assign({}, bumperRelevance(P), bsRelevance(P)), un = (id, why) => { if (!R[id]) R[id] = { why, kind: "unused" }; };
  if (P.bbLenMode === "rail") { un("bbFrameW", "From the rails: the skid's rail spacing + 2 × rail thickness."); un("bbLen", "The width comes from the rails."); }
  if (P.bbLenMode === "frame") un("bbLen", "Frame width + 2 × spacer.");
  if (P.bbLenMode === "typed") { un("bbFrameW", "The bar length is typed."); un("bbSpacer", "The bar length is typed."); }
  if (P.bbLenMode === "front") { ["bbFrameW", "bbSpacer"].forEach(id => un(id, "The width is the Front bumper tab's (Same as the Front bumper tab).")); un("bbLen", "The width is the Front bumper tab's."); }
  if (RB) { Object.assign(R, Object.assign(brRelevance(P), brKeepRelevance(P), R)); un("bpWheelbase", "One wheelbase for the set: set it on the Front bumper tab."); }
  if (P.bpPlace === "typed") { un("bpWheelbase", "Position is typed."); un("bpReach", "Position is typed."); } else { un("bpFrontX", "Auto: from the wheelbase and reach."); un("bpZ", "Auto: the skid's rail-bolt height."); }
  // v0.41.0: a rail set gives the height and the reach, so their boxes step aside (the readout below shows both)
  { const S = setOf(P), typed = P.bpPlace === "typed"; if (typed) un("bpRise", "Position is typed."); // the Rails stay live: the rear bumper reads them
    ["bpRise", "bpReach"].forEach(id => { const row = $(id) && $(id).closest(".row"); if (row) row.hidden = !!S && !typed; }); }
  // v0.5.4
  if (P.bpHookOn === false) ["bpHookX", "bpHookY", "bpHookD", "bpEarMode", "bpEarD", "bpEarFillet"].forEach(id => un(id, "No recovery hook (Recovery hook: None)."));
  if (P.bsStyle === "body") { if (!P.bfGapOn) ["bfGapW", "bfGapZ", "bfGapBridge"].forEach(id => un(id, "The body-panel gap is off.")); else if (String(P.bfGapZ).trim() !== "") un("bfGapBridge", "The floor is typed: the bridge is what is left under it."); }
  BP_KEYS.forEach(id => { const el = $(id); if (!el || el.type === "hidden") return; const r = R[id] && R[id].why;
    el.disabled = !!r; el.title = r || ""; const row = el.closest(".row"); if (row) row.classList.toggle("idle", !!r); });
  wbTools(); winchTools(); // v0.34.0, v0.67.0
  document.querySelectorAll("#" + BP_PRE + "-pbody fieldset").forEach(fs => { const ids = [...fs.querySelectorAll("input,select,textarea")].filter(e => !e.classList.contains("cell") && e.type !== "hidden" && e.id !== BP_PRE + "-quick" && e.id !== BP_PRE + "-inSet");
    fs.classList.toggle("fsIdle", ids.length > 0 && ids.every(e => e.disabled)); });
}
const SUMMARY = {
  bumper: P => `frame ${CUR ? fT(CUR.L) : fT(P.bbFrameW)} · ${$("inSet").checked ? "in the set" : "not in the set"} · ${P.bsStyle === "bars" ? "bars" : P.bsStyle === "body" ? "full-width body" + (P.bgKind !== "none" ? " + guard" : "") : P.bsStyle}${P.bsWing && P.bsStyle !== "body" ? " + wings" : ""}`,
  mount: P => `${fT(P.bpT)} thick · arm ${P.bpArmDir}` + (A => A.set ? ` · ${BA_WAY[A.way].toLowerCase()} ${baD(A.corr)}°${A.lift ? `, up ${fT(A.lift)}` : ""}` : "")(baPlan(P)),
  holes: P => `${parseBars(P.bpBars).bars.length} holes${+P.bpLadderN > 0 ? ` + ${Math.round(P.bpLadderN)} ladder` : ""}`,
  hook: P => (P.bpRailFix === "holes" ? `${String(P.bpRailXs || "").trim() ? "custom" : Math.round(P.bpRailN)} × Ø${fT(P.bpRailD)} holes` : `slot ${fT(P.bpSlotL)}×${fT(P.bpSlotW)}`) + " · " + (P.bpHookOn === false ? "no hook" : P.bpEarOn ? `ear · hook Ø${fT(P.bpHookD)}` : `hole only · Ø${fT(P.bpHookD)}`),
  width: () => CUR ? `${fT(CUR.L)} mm · ${{ frame: "typed", rail: "following the skid", typed: "typed bar length", front: "the Front bumper tab's" }[CUR.P.bbLenMode]}` : "",
  bars: P => `${P.bbShape} Ø${fT(P.bbOD)}`,
  style: P => P.bsStyle === "bars" ? "bars only" : `${P.bsStyle === "body" ? "full-width body" : P.bsStyle} on B${String(P.bsA).replace(/[,\s]+/, "+B")}`,
  body: P => P.bsStyle !== "body" ? "off" : `${fT(P.bfW)} wide · top ${fT(P.bfTop)}${+P.bfStretch !== 100 ? ` · ${fT(P.bfStretch)} %` : ""} · ${fT(+P.bfD * (+P.bfDStretch || 100) / 100)} deep${P.bfGapOn ? ` · gap ${fT(P.bfGapW)}` : ""}${P.bfPlateOn ? ` · plate ${P.bfPlateScale === "custom" ? "custom" : "1/" + P.bfPlateScale}` : ""}`,
  winch: P => (P.bfWinch && P.bsStyle === "body" && !RB) || (P.bsWinch && P.bsStyle === "plate") ? `${P.bsStyle === "body" ? "in the body" : "on the plate"} · ${fT(P.bsWEx)} × ${fT(P.bsWEy)} × ${fT(P.bsWEz)}` : "off", // v0.67.0
  shackle: P => P.bsStyle === "body" && P.bkOn ? `on · Ø${fT(P.bkHole)}` : "off",
  guard: P => P.bsStyle === "body" && P.bgKind !== "none" ? `${{ hoop: "hoop", prerunner: "prerunner", bull: "bull bar", ranch: "grille guard", corners: "corner tubes" }[P.bgKind]} · ${P.bgFix === "glue" ? "glued" : P.bgFix.toUpperCase()}` : "none",
  face: P => [P.bsFair && "fairlead", P.bsDring && "D-rings", P.bsLight && "light"].filter(Boolean).join(" · ") || "none",
  wings: P => P.bsWing ? `${fT(P.bsWingW)} wide · ${fT(P.bsWingS)}°` : "off",
  place: P => P.bpPlace === "typed" ? `typed ${fT(P.bpFrontX)} / ${fT(P.bpZ)}` : setOf(P) ? `auto · ${setOf(P).label}` : RB ? `auto · reach ${fT(P.bpReach)}` : "auto",
  barshape: P => P.bbOdMode,
  // v0.6.0 (rear)
  details: P => P.bsStyle !== "body" ? "body style only" : [P.bfFace !== "plain" && P.bfFace, P.rsStep && "step", P.rsTex && "diamond", P.rsCorner && "corner steps", P.rlKind !== "none" && "lights", +P.rsSensors > 0 && P.rsSensors + " sensors", P.rsTape && "tape"].filter(Boolean).join(" · ") || "none",
  hitch: P => P.bsStyle !== "body" || P.rhPos === "off" ? "off" : BR_HITCH_LABEL[P.rhPos] || P.rhPos,
  ground: P => CUR && CUR.rear && CUR.rear.dep.part ? `departure ${CUR.rear.dep.deg.toFixed(1)}°` : `${fT(groundZ(P))} above the ground`,
  above: P => P.rkOn ? `bed ${fT(P.rkZ)} up, ${fT(P.rkX)} back` : "off", bore: P => P.bbInterior === "solid" ? "solid" : `Ø${P.bbBorePreset === "custom" ? fT(P.bbBoreCustom) : "M" + P.bbBorePreset}`
};
const FS_KEYS = ["bumper", "width", "mount", "holes", "hook", "bars", "style", "body", "shackle", "guard", "face", "wings", "place", "barshape", "bore"];
function summaries(P) { document.querySelectorAll("#" + BP_PRE + "-pbody fieldset").forEach(fs => { const f = SUMMARY[fs.dataset.fs], el = fs.querySelector(".fsSum"); if (f && el) { try { el.textContent = f(P); } catch (_) {} } }); }

/* ---------- 2-D views ---------- */
let PL = null; // the plan's frame { s, ox, oy, x0, y1 } for picking
function frameFor(cv, box) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2), W = cv.clientWidth || 184, H = cv.clientHeight || 184;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.fillStyle = "#0F171C"; g.fillRect(0, 0, W, H);
  const pad = 12, s = Math.min((W - 2 * pad) / Math.max(1, box[1] - box[0]), (H - 2 * pad - 10) / Math.max(1, box[3] - box[2]));
  const ox = W / 2 - s * (box[0] + box[1]) / 2, oy = (H + 10) / 2 + s * (box[2] + box[3]) / 2;
  return { g, W, H, s, X: x => ox + s * x, Y: y => oy - s * y, inv: (px, py) => [(px - ox) / s, (oy - py) / s] };
}
function holePath(F, h) { const { g, X, Y, s } = F; g.beginPath();
  if (baSpecial(h)) { baHolePoly(h).forEach((p, i) => i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.closePath(); return; } // v0.42.0: at a slope, or curved
  if (h.hl > 0) { g.arc(X(h.x + h.hl), Y(h.y), h.r * s, -Math.PI / 2, Math.PI / 2, true); g.arc(X(h.x - h.hl), Y(h.y), h.r * s, Math.PI / 2, 3 * Math.PI / 2, true); g.closePath(); } else g.arc(X(h.x), Y(h.y), Math.max(1, h.r * s), 0, 2 * Math.PI); }
function scaleBar(F) { const { g, s, H } = F, mm = [1, 2, 5, 10, 20, 50, 100].find(v => v * s > 30) || 100; g.strokeStyle = "#7A929E"; g.lineWidth = 1; g.beginPath(); g.moveTo(6, H - 6); g.lineTo(6 + mm * s, H - 6); g.stroke(); g.fillStyle = "#7A929E"; g.font = "9px 'IBM Plex Mono', monospace"; g.textAlign = "left"; g.fillText(mm + " mm", 10 + mm * s, H - 6); }
function drawView() {
  const cv = $("planCv"); if (!cv || !CUR) return;
  const C = CUR, BM = C.BM;
  if (view === "bar") return drawBar(cv, C);
  if (view === "side") return drawSide(cv, C);
  if (view === "front") return drawFront(cv, C);
  const bb = BM.bbox, F = frameFor(cv, [bb[0] - 3, bb[1] + 3, bb[2] - 3, bb[3] + 3]), { g, X, Y, W } = F; PL = F;
  g.beginPath(); BM.outline.pts.forEach((p, i) => i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.closePath(); g.fillStyle = "#1B2C36"; g.fill(); g.strokeStyle = "#8FA3AE"; g.lineWidth = 1.2; g.stroke();
  BM.holes.forEach((h, i) => { const u = C.uses[i], on = sel && sel.kind === "bar" && sel.i === i;
    g.strokeStyle = on ? "#FFFFFF" : h.land <= 0 ? "#E0604B" : u === "anchor" ? "#D9734E" : u === "spare" ? "#7A929E" : "#E9A13B"; g.lineWidth = on ? 1.8 : 1.2; g.setLineDash(u === "spare" ? [2, 2] : []); holePath(F, h); g.stroke(); g.setLineDash([]);
    if (u === "bar") { g.setLineDash([2, 2]); g.lineWidth = 0.8; g.strokeStyle = "rgba(233,161,59,.45)"; g.beginPath(); g.arc(X(h.x), Y(h.y), h.od / 2 * F.s, 0, 2 * Math.PI); g.stroke(); g.setLineDash([]); } });
  if (!BM.hookOff) { const on = sel && sel.kind === "hook"; g.strokeStyle = on ? "#FFFFFF" : "#35A7E0"; g.lineWidth = on ? 1.8 : 1.2; holePath(F, BM.hook); g.stroke(); }
  // v0.5.4: what is behind each hole: a dot = bored in the part (anchors and the matching bores), red = on a part's edge (no bore)
  { const bd = boredSet(C), span = C.S.parts.length > 0, dot = (h, col) => { g.beginPath(); g.arc(X(h.x), Y(h.y), Math.max(1.2, h.r * F.s * 0.45), 0, 2 * Math.PI); g.fillStyle = col; g.fill(); };
    BM.holes.forEach((h, i) => { const id = "B" + (i + 1); if ((C.uses[i] === "anchor" && span) || bd.full.has(id)) dot(h, "#D9734E"); else if (bd.partial.has(id)) dot(h, "#E0604B"); });
    if (!BM.hookOff) { if (bd.full.has("Hook")) dot(BM.hook, "#D9734E"); else if (bd.partial.has("Hook")) dot(BM.hook, "#E0604B"); } }
  (BM.railHoles || [BM.slot]).forEach(h => { const on = sel && sel.kind === "rail"; g.strokeStyle = on ? "#FFFFFF" : h.land <= 0 ? "#E0604B" : "#8FA3AE"; g.lineWidth = on ? 1.8 : 1.2; holePath(F, h); g.stroke(); });
  if (BM.railHoles) { g.font = "600 7px 'IBM Plex Mono', monospace"; g.fillStyle = "#8FA3AE"; g.textAlign = "center"; g.textBaseline = "bottom"; BM.railHoles.forEach(h => g.fillText(h.id, X(h.x), Y(h.y + h.r) - 1)); }
  g.font = "600 8px 'IBM Plex Mono', monospace"; g.fillStyle = "#DEE9EF"; g.textBaseline = "middle"; g.textAlign = "right";
  BM.holes.forEach((h, i) => g.fillText("B" + (i + 1), X(h.x - Math.max(h.r, h.od / 2)) - 2, Y(h.y)));
  g.fillStyle = "#7A929E"; g.font = "600 9px 'IBM Plex Mono', monospace"; g.fillText(`${+C.core.BM.W.toFixed(1)} × ${+C.core.BM.H.toFixed(1)} · one of 2`, W - 4, 7);
  g.fillStyle = "#E9A13B"; g.textAlign = "right"; g.fillText(END.tag, W - 4, 19);
  $("planCap").textContent = "Mount plate · outside face · one of 2" + (C.S.parts.length ? " · ● bored in the part" : ""); scaleBar(F);
}
function drawSide(cv, C) { // from the right-hand side: X forward (right), Z up; everything projected
  const ms = frameMeshes(C).filter((m, i, a) => m.part !== "mountL" && (!m.ghost || (C.A.set && m.part === "railGhost" && a.findIndex(q => q.part === "railGhost") === i))), b = [Infinity, -Infinity, Infinity, -Infinity];
  ms.forEach(m => { for (let i = 0; i < m.pos.length; i += 3) { b[0] = Math.min(b[0], m.pos[i]); b[1] = Math.max(b[1], m.pos[i]); b[2] = Math.min(b[2], m.pos[i + 2]); b[3] = Math.max(b[3], m.pos[i + 2]); } });
  const dep = RB && C.rear ? C.rear.dep : null; // v0.6.0 (rear): the ground, the rear tyre and the departure tangent (spec §6.3)
  if (dep) { b[2] = Math.min(b[2], dep.zg); b[0] = Math.min(b[0], Math.max(dep.axle.x, b[0] - 40)); }
  const F = frameFor(cv, [b[0] - 3, b[1] + 3, b[2] - 3, b[3] + 3]), { g, X, Y, W } = F; PL = null;
  const css = c => "#" + c.toString(16).padStart(6, "0");
  ms.forEach(m => { g.fillStyle = css(m.color); g.globalAlpha = m.part === "winch" || m.ghost ? 0.25 : 0.55; g.beginPath();
    // v0.6.0 fix (both tabs): one winding, as the Front view, so the near and far faces add up instead of cancelling (nonzero fill)
    for (let i = 0; i < m.pos.length; i += 9) { const p = m.pos, ax = X(p[i]), ay = Y(p[i + 2]); let bx = X(p[i + 3]), by = Y(p[i + 5]), cx = X(p[i + 6]), cy = Y(p[i + 8]);
      if ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax) < 0) { const tx = bx, ty = by; bx = cx; by = cy; cx = tx; cy = ty; }
      g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(cx, cy); g.closePath(); } g.fill(); });
  g.globalAlpha = 1; g.strokeStyle = "rgba(122,146,158,.6)"; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(W, Y(0)); g.stroke(); g.setLineDash([]);
  g.font = "600 9px 'IBM Plex Mono', monospace"; g.fillStyle = "#7A929E"; g.textAlign = "right"; g.textBaseline = "middle"; g.fillText(`lowest ${f2(-lowestOf(C))} below B1`, W - 4, 7);
  if (C.A.set) { // v0.42.0: the rail bolts, on the rail's slope
    g.fillStyle = "#DEE9EF"; (C.BM.railHoles || baEnds(C.BM.slot).map(p => ({ x: p[0], y: p[1], r: C.BM.slot.r }))).forEach(h => { const q = aimAt(C, h.x, h.y); g.beginPath(); g.arc(X(q[0]), Y(q[1]), Math.max(1.5, h.r * F.s), 0, 2 * Math.PI); g.fill(); });
    g.textAlign = "left"; g.fillStyle = "#7A929E"; g.fillText(`rail ${baD(C.A.dip)}° · bumper ${baD(C.A.now)}°`, 4, 19); g.textAlign = "right"; }
  g.fillStyle = "#E9A13B"; g.fillText(END.tag, W - 4, 19);
  if (dep) {
    g.strokeStyle = "#7A929E"; g.lineWidth = 1; g.beginPath(); g.moveTo(0, Y(dep.zg)); g.lineTo(W, Y(dep.zg)); g.stroke();
    g.strokeStyle = "rgba(222,233,239,.5)"; g.beginPath(); g.arc(X(dep.axle.x), Y(dep.axle.z), dep.R * F.s, 0, 2 * Math.PI); g.stroke();
    if (dep.part) { const a = dep.deg * Math.PI / 180, px = dep.x, pz = dep.z, k = 400; // the ramp through the limiting point at the departure angle
      g.strokeStyle = "#35A7E0"; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(X(px - k * Math.cos(a)), Y(pz - k * Math.sin(a))); g.lineTo(X(px + k * Math.cos(a)), Y(pz + k * Math.sin(a))); g.stroke(); g.setLineDash([]);
      g.fillStyle = "#35A7E0"; g.beginPath(); g.arc(X(px), Y(pz), 2.5, 0, 2 * Math.PI); g.fill();
      g.textAlign = "left"; g.textBaseline = "bottom"; g.fillText(`departure ${dep.deg.toFixed(1)}°`, 4, F.H - 22); }
  }
  $("planCap").textContent = dep ? "Side · grey: ground, rear tire · blue: departure ramp" : "Side · from the right · dashed: B1's height" + (C.A.set ? " · green: the rail" : ""); scaleBar(F);
}
// v0.5.4: from the front (Y across, Z up): the plates, the parts, the ghost frame rails and the width between the mounts
function drawFront(cv, C) {
  const rank = m => /^mount/.test(m.part) ? 1 : m.ghost ? 2 : 0; // the parts first, then the plates and the ghost rails over them
  const ms = frameMeshes(C).filter(m => m.part !== "gapGhost").sort((p, q) => rank(p) - rank(q)), b = [Infinity, -Infinity, Infinity, -Infinity];
  ms.forEach(m => { for (let i = 0; i < m.pos.length; i += 3) { b[0] = Math.min(b[0], m.pos[i + 1]); b[1] = Math.max(b[1], m.pos[i + 1]); b[2] = Math.min(b[2], m.pos[i + 2]); b[3] = Math.max(b[3], m.pos[i + 2]); } });
  const F = frameFor(cv, [b[0] - 3, b[1] + 3, b[2] - 3, b[3] + 12]), { g, X, Y, W } = F; PL = null;
  const css = c => "#" + c.toString(16).padStart(6, "0");
  ms.forEach(m => { g.fillStyle = css(m.color); g.globalAlpha = m.ghost ? 0.35 : m.part === "winch" ? 0.25 : 0.55; g.beginPath();
    for (let i = 0; i < m.pos.length; i += 9) { const p = m.pos, ax = X(p[i + 1]), ay = Y(p[i + 2]); let bx = X(p[i + 4]), by = Y(p[i + 5]), cx = X(p[i + 7]), cy = Y(p[i + 8]);
      if ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax) < 0) { const tx = bx, ty = by; bx = cx; by = cy; cx = tx; cy = ty; } // one winding, so the faces add up (nonzero fill)
      g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(cx, cy); g.closePath(); } g.fill(); });
  g.globalAlpha = 1;
  { const PL = C.S.info.body && C.S.info.body.plate; // v0.5.5: the plate recess's outline
    if (PL) { g.strokeStyle = "#F2EFE6"; g.lineWidth = 1; g.beginPath(); bfRRect(PL.Wp, PL.Hp, PL.Rp, PL.y, PL.z).forEach((p, i) => i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.closePath(); g.stroke();
      PL.holes.forEach(h => { g.beginPath(); g.arc(X(h.y), Y(h.z), Math.max(1, h.d / 2 * F.s), 0, 2 * Math.PI); g.stroke(); }); } }
  const L = C.L, zt = Math.max(C.BM.bbox[3], C.S.info.body ? C.S.info.body.top : -Infinity) + 6, a = X(-L / 2), e = X(L / 2), y = Y(zt);
  if (typeof Dims === "undefined" || Dims.dock(BP_TAB)) { // v0.7.0: follows Dimensions → dock view
  g.strokeStyle = "#DEE9EF"; g.lineWidth = 1; g.beginPath(); g.moveTo(a, y); g.lineTo(e, y); [[a, 1], [e, -1]].forEach(([x, d]) => { g.moveTo(x, y - 4); g.lineTo(x, y + 4); g.moveTo(x, y); g.lineTo(x + 5 * d, y - 3); g.moveTo(x, y); g.lineTo(x + 5 * d, y + 3); }); g.stroke();
  g.font = "600 9px 'IBM Plex Mono', monospace"; g.fillStyle = "#DEE9EF"; g.textAlign = "center"; g.textBaseline = "bottom"; g.fillText(`${fT(L)} between the mounts`, (a + e) / 2, y - 5); }
  g.textAlign = "right"; g.textBaseline = "middle"; g.fillStyle = "#7A929E"; g.fillText(`frame ${fT(L)} · plates ${fT(L + 2 * +C.Q.bpT)}`, W - 4, 7);
  $("planCap").textContent = (RB ? "Rear (seen from behind)" : "Front") + " · green: the frame rails (ghost)" + (C.S.info.body && C.S.info.body.plate ? " · white: the plate recess" : ""); scaleBar(F);
}
function drawBar(cv, C) {
  const b = C.bars[0]; PL = null;
  if (!b) { const F = frameFor(cv, [-5, 5, -5, 5]); F.g.fillStyle = "#7A929E"; F.g.font = "10px 'IBM Plex Mono', monospace"; F.g.fillText("No crossing bars.", 10, F.H / 2); $("planCap").textContent = "Bar · cross-section"; return; }
  const S = b.S, rMax = b.rMax, F = frameFor(cv, [-rMax - 1, rMax + 1, -rMax - 1, rMax + 1]), { g, X, Y, W } = F;
  const prof = SO.outerZProfile(S), segs = SO.partSegs(S), rN = prof[Math.floor(prof.length / 2)][1];
  g.beginPath(); for (let i = 0; i <= segs; i++) { const t = 2 * Math.PI * i / segs, r = SO.outerRadiusTheta(t, rN, S); i ? g.lineTo(X(r * Math.cos(t)), Y(r * Math.sin(t))) : g.moveTo(X(r * Math.cos(t)), Y(r * Math.sin(t))); }
  g.closePath(); g.fillStyle = "#1B2C36"; g.fill(); g.strokeStyle = "#E9A13B"; g.lineWidth = 1.2; g.stroke();
  if (S.hasBore) { g.beginPath(); g.arc(X(0), Y(0), S.mainR * F.s, 0, 2 * Math.PI); g.fillStyle = "#0F171C"; g.fill(); g.strokeStyle = "#35A7E0"; g.stroke(); }
  g.font = "600 9px 'IBM Plex Mono', monospace"; g.fillStyle = "#7A929E"; g.textAlign = "right"; g.textBaseline = "middle"; g.fillText(`${C.P.bbShape} · L ${fT(C.L)} · wall ${f2(b.wall)}`, W - 4, 7);
  $("planCap").textContent = "Bar · cross-section"; scaleBar(F);
}

/* ---------- names, files, JSON ---------- */
const tagNow = () => (typeof Shell !== "undefined" && Shell.tagIncl) ? Shell.tagIncl(BP_TAB) : "S000000"; // the set tag with this bumper in it
// v0.5.5: the rail fixing's token: sl<L>x<W> for a slot other than the measured one, rh<n>d<Ø>p<pitch> (or c: custom positions) for holes
function railToken(P, cb) {
  if (cb.railHoles) { const n = cb.railHoles.length, d = fT(2 * cb.railHoles[0].r); return String(P.bpRailXs || "").trim() ? `rh${n}d${d}c` : `rh${n}d${d}${n > 1 ? "p" + fT(P.bpRailP) : ""}`; }
  return Math.abs(P.bpSlotL - BP_DEFAULTS.bpSlotL) < 1e-9 && Math.abs(P.bpSlotW - BP_DEFAULTS.bpSlotW) < 1e-9 ? null : `sl${fT(P.bpSlotL)}x${fT(P.bpSlotW)}`;
}
function mountTokens(C) { const P = C.P, cb = C.core.BM, rt = railToken(P, cb);
  return [`${+cb.W.toFixed(1)}x${+cb.H.toFixed(1)}x${fT(P.bpT)}`, `b${C.BM.holes.length}`, cb.ear ? "hook" : C.BM.hookOff ? "nohook" : "hookhole"].concat(rt ? [rt] : [], baTokens(C.Q), P.bpArmDir === "down" ? ["dn"] : [], +P.bpLadderN > 0 ? [`L${Math.round(P.bpLadderN)}p${fT(P.bpLadderP)}`] : [], ["x2"]); }
function barTokens(C) { const P = C.P, bars = C.bars, S = bars[0].S, ods = [...new Set(bars.map(b => fT(b.h.od)))];
  const size = P.bbShape === "rect" ? `${fT(P.bbRectW)}x${fT(P.bbRectD)}` : ods.join("-");
  return [P.bbShape, `${size}x${fT(C.L)}`].concat(S.hasBore ? [`bore${fT(S.boreD)}${S.boreShape !== "round" ? "-" + S.boreShape : ""}`] : [], [`x${bars.length}`]); }
const nameOf = (kind, parts) => bumperName({ tag: tagNow(), kind: END.kp + kind, parts }); // v0.6.0: rear kinds carry "rear" (spec §10)
const FW_KINDS = ["bumperbody", "bumperbeam", "bumpertube", "bumperplate", "bumperwing"];
function mountPair(C) { // a pair laid flat, 5 mm apart (a flat plate turned over is the other side's mount)
  const R = C.core, dy = R.BM.H + 5, n = R.pos.length, o = new Float32Array(2 * n);
  o.set(R.pos); for (let i = 0; i < n; i += 3) { o[n + i] = R.pos[i]; o[n + i + 1] = R.pos[i + 1] + dy; o[n + i + 2] = R.pos[i + 2]; }
  return o;
}
const hdr = name => `${name.replace(/\.stl$/, "").slice(0, 60)} RSSD v${APP_VERSION}`;
// every bumper file: { name, data (bytes or text), part, mass, label } — namesOnly skips the meshes
function files(namesOnly) {
  const C = CUR; if (!C) return [];
  const P = C.P, out = [];
  const add = (name, mk, part, label, vol) => out.push({ name, data: namesOnly ? null : mk(), part, label, mass: vol * RHO / 1000 });
  const mn = nameOf("bumpermount", mountTokens(C)); add(mn, () => stlBytes(mountPair(C), hdr(mn)), "bumpermount", RB ? "Rear bumper mounts (pair)" : "Bumper mounts (pair)", 2 * C.st.vol);
  if (C.bars.length) { const bn = nameOf("bumperbar", barTokens(C)); add(bn, () => stlBytes(barsLayout(C.bars, P.bbGutter), hdr(bn)), "bumperbar", `Crossing bars (${C.bars.length})`, C.bars.reduce((a, b) => a + b.vol, 0)); }
  // v0.5.4: the parts whose shape follows the frame width carry it (fw…)
  C.S.parts.forEach(p => { const bt = baBoreToken(C.Q), fw = FW_KINDS.includes(p.kind) ? [`fw${fT(C.L)}`].concat(bt || []) : []; // v0.42.0: ba<angle>: the bores are turned
    const n = nameOf(p.kind, fw.concat(p.tokens.filter(t => !/^x\d+$/.test(t)), p.tokens.filter(t => /^x\d+$/.test(t)))); add(n, () => stlBytes(p.print, hdr(n)), p.kind, p.label, Math.abs(p.vol)); });
  return out;
}
function exportFile(kind) {
  const C = CUR; if (!C) return null;
  const fs = files(false), pick = k => fs.find(f => f.part === k);
  const dl = (name, data, type) => Shell.download(data, name, type); // v0.13.0: the page's one download
  const BM = C.core.BM, hs = templateHoles(C), stem = nameOf("bumpermount", mountTokens(C)).replace(/_x2\.stl$/, "");
  if (kind === "mounts") { const f = pick("bumpermount"); return dl(f.name, f.data, "model/stl"); }
  if (kind === "bars") { const f = pick("bumperbar"); return f ? dl(f.name, f.data, "model/stl") : null; }
  if (kind.startsWith("part:")) { const p = C.S.parts.find(q => q.id === kind.slice(5)), f = p && fs.find(q => q.part === p.kind); return f ? dl(f.name, f.data, "model/stl") : null; }
  if (kind === "svg") return dl(stem + ".svg", baSvg(BM.outline, hs, { title: stem + " — 1:1 template" }), "image/svg+xml"); // file text: keeps its dash (exports stay byte-identical)
  if (kind === "dxf") return dl(stem + ".dxf", baDxf(BM.outline, hs), "application/dxf");
  if (kind === "zip") {
    const z = fs.map(f => ({ name: f.name, data: f.data })).concat([{ name: stem + ".svg", data: baSvg(BM.outline, hs, { title: stem + " — 1:1 template" }) }, { name: stem + ".dxf", data: baDxf(BM.outline, hs) }, // file text: keeps its dash (exports stay byte-identical)
      { name: END.json, data: bumperJSON() }, { name: "BOM.txt", data: [`${END.name} — set ${tagNow()} (with the ${END.lower})`, ""].concat(bomLines(fs), // file text: keeps its dash (exports stay byte-identical)
        [`  Design: ${END.json} in this ZIP also holds this bumper's settings: load it with Import JSON (${END.name} tab).`]).join("\r\n") + "\r\n" }]);
    return dl(`${tagNow()}_${END.zip}.zip`, makeZip(z), "application/zip");
  }
  return null;
}
// v0.5.4: the template's holes: no hook for Recovery hook None, and never a hole whose centre lies outside the plate (a cutter would cut a loose disc)
function templateHoles(C) { const BM = C.core.BM;
  return BM.holes.map(h => Object.assign({}, h, { id: "B" + (h.i + 1) })).concat(BM.hookOff ? [] : [BM.hook], BM.railHoles || [BM.slot]).filter(h => bsInPoly(BM.outline.pts, h.x, h.y)); }
function bomLines(fs) {
  const C = CUR; if (!C) return [];
  const L = [], P = C.P;
  (fs || files(true)).forEach(f => { L.push(`  ${f.label} — ${f.name}`); }); // file text: keeps its dash (exports stay byte-identical)
  L.push("  Bumper screws (M3, through the mount plate into the part):");
  screwRows(C).forEach(r => L.push(`    ${r.n} × ${r.txt} (${fT(r.L)} mm): ${r.holes.join(", ")}, both sides`));
  { const op = optScrews(C); if (op) L.push(`    Optional: ${op.n} × ${op.txt} through ${op.holes.join(", ")} into the part (bored to match; they stiffen it against twisting), both sides`); }
  { const rh = C.core.BM.railHoles; // v0.5.5: the bolt size comes from the slot width / hole Ø
    if (rh) { const d = 2 * rh[0].r, b = bsBoltOf(d) || "rail"; L.push(`    ${2 * rh.length} × ${b === "rail" ? "the truck's own" : b} rail bolts, ${rh.length} per plate (Ø${fT(d)} holes${rh.length > 1 ? (String(P.bpRailXs || "").trim() ? " at x " + rh.map(h => fT(h.x)).join(", ") : ` ${fT(P.bpRailP)} apart`) : ""})`); }
    else { const b = bsBoltOf(P.bpSlotW); L.push(`    2 × the truck's own ${b ? b + " " : ""}rail bolt through the slots (${fT(P.bpSlotL)} × ${fT(P.bpSlotW)})`); } }
  if (C.A.set) L.push(`  Mount angle: ${C.A.dip ? `the rails slope ${baD(C.A.dip)}° down toward the bumper. ` : ""}${baResult(C.Q, C.BM)}`); // v0.42.0
  if (C.A.pts) L.push(`    Rail points, height from B1: ${C.A.pts.map((p, i) => `${C.BM.railHoles ? "R" + (i + 1) : i ? "slot rear end" : "slot front end"} ${f2(p[1])}`).join(", ")}`);
  if (baFineOn(C.Q)) L.push(`    Fine adjust: B2 is a curved slot, ±${BA_FINE}°. 2 × M3 washers, one under each B2 screw. Tighten B1 and B2 at the angle you want${optScrews(C) ? "; the optional screws only fit at the middle of the slot" : ""}.`);
  if (C.BM.hookOff) L.push("  Mount plates: no recovery hook (no ear, no hook hole).");
  const I = C.S.info.body;
  if (I) {
    L.push(`  Body: the anchor screws go through the mount plates into the bosses.`);
    if (I.shackle) L.push(`  Shackle tabs: 2, ${fT(I.shackle.spacing)} apart, Ø${fT(I.shackle.hole)} holes (the recovery points).`);
    if (I.gap && I.gap.cut) L.push(`  Body-panel gap: ${fT(I.gap.W)} wide behind the body, floor ${fT(I.gap.floor)} above B1 (${fT(I.gap.depth)} deep), bridge ${fT(I.gap.bridge)}.`);
    if (I.plate) { const q = I.plate; L.push(`  License-plate recess for a ${q.s ? `1/${q.s} plate` : "custom plate"} (${f2(q.W)} × ${f2(q.H)} × ${fT(q.T)}, from the plate generator): ${f2(q.Wp)} × ${f2(q.Hp)}, ${fT(q.depth)} deep${q.holes.length ? `, ${q.holes.length} blind holes Ø${f2(q.holes[0].d)}` : ""}. Glue the plate in.`); }
    if (I.guard) { const g = I.guard;
      if (g.fix) { const rows = {}; g.screws.forEach(s => { rows[s.txt] = (rows[s.txt] || 0) + 1; });
        L.push(`  Guard screws (${g.fix.name}, self-tapping, from the front through each socket and leg pin):`); Object.entries(rows).forEach(([t, n]) => L.push(`    ${n} × ${t}`));
        L.push("    Optional: a drop of glue in each socket (the sockets have a glue gap and a countersunk inset)."); }
      else L.push(`  Guard: glue the ${g.legs} leg pins into the sockets (each has a glue gap and a countersunk inset).`);
      L.push("  Guard: print each tube frame lying flat (flat side down)."); }
  }
  if (P.bpArmDir === "down") L.push("    The mounts are printed as drawn and fitted the other way up (arm hanging down).");
  if (I && I.winch) L.push(`  Winch mount: ${I.winch.n} × ${bsBoltOf(P.bsWd) || "winch"} screws up through the ${fT(I.winch.floorT)} floor into the winch (length = the floor plus the thread in its feet), or down through its feet with nuts below. Rope slot ${fT(P.bsFairW)} × ${fT(P.bsFairH)}.`);
  if (C.S.envelope) L.push(`    Winch: ${fT(P.bsWa)} × ${fT(P.bsWb)} hole pattern, Ø${fT(P.bsWd)}, for a winch up to ${fT(P.bsWEx)} × ${fT(P.bsWEy)} × ${fT(P.bsWEz)}`);
  L.push(`  Frame width (outside of the rails) = width between the mounts: ${fT(C.L)} mm${P.bbLenMode === "rail" ? " (following the Skid tab's rails)" : P.bbLenMode === "typed" ? " (typed bar length)" : P.bbLenMode === "front" ? " (the Front bumper tab's)" : ""}`);
  if (RB) rearBomLines(C, L);
  return L;
}
// v0.6.0 (rear, spec §10): the receiver, the plate, the lights, the departure and whether the parts are the front's
function rearBomLines(C, L) {
  const P = C.P, I = C.S.info.body, X = I && I.rear, d = C.rear.dep;
  if (X && X.hitch) { const H = X.hitch; L.push(`  Receiver: decorative, in the body (${fT(H.opening)} square, ${fT(H.depth)} deep${H.collar ? `, ${f2(H.collar)} collar` : ""}${H.setBack ? `, set back ${f2(H.setBack)} under the plate` : ""}). Optional: a Ø${fT(BR_RECV.pin)} rod in the pin hole for looks. No hitch bar, no load or towing.`); }
  if (I && I.plate) L.push("  License plate: print the plate part flat (or use a sticker) and glue it in the recess.");
  if (X && X.plateLights) L.push(`  Plate lights: 2 × Ø${fT(X.plateLights.d)} holes over the plate, each with a Ø${BR_WIRE} wire channel to the back face.`);
  if (X && X.lights) L.push(`  Light pockets: 2 × ${X.lights.label} (${fT(X.lights.w)} × ${fT(X.lights.h)}, ${fT(X.lights.depth)} deep), each with a Ø${BR_WIRE} wire channel to the back face.`);
  if (X && X.sensors) L.push(`  Sensor dimples: ${X.sensors.n} × Ø${fT(X.sensors.d)}, 0.6 deep.`);
  if (X && X.texture) L.push(`  Diamond plate: ${X.texture.n} raised diamonds; on the top face.`);
  if (X && X.tape) L.push(`  Reflective-tape band: ${fT(X.tape.w)} wide, 0.4 deep.`);
  if (d.part) L.push(`  Departure: ${d.deg.toFixed(1)}° (limited by the ${depWhere(C, d)}; rear reach ${fT(+C.pl.reach.toFixed(2))}, slot ${fT(groundZ(P))} above the ground, tyre Ø${fT(P.rbTireD)}). A readout only${C.pl.set && (C.rear.placeholder.reach || C.rear.placeholder.ground) ? ", and an estimate until the ride height and the axles are measured" : ""}.`);
  const sm = sameAsFront(); if (sm && sm.all) L.push("  These are the same parts as the Front bumper: print one set for both ends.");
}
function bumperJSON() {
  const C = CUR; if (!C) return "{}"; const { P, BM, L } = C;
  return JSON.stringify({ app: APP_NAME + " v" + APP_VERSION, part: END.lower, tag: tagNow(), frame: "mount plate: origin = B1 (corner bar hole), +X toward the hook ear, +Y up the bar arm (down for a lowered arm); mm",
    plateThickness: P.bpT, armDirection: P.bpArmDir, barHoles: BM.holes.map((h, i) => ({ id: "B" + (i + 1), x: +h.x.toFixed(3), y: +h.y.toFixed(3), d: +(2 * h.r).toFixed(3), use: C.uses[i], barOD: C.uses[i] === "bar" ? h.od : null })),
    widthBetweenMounts: L, style: P.bsStyle, anchors: P.bsStyle === "bars" ? null : P.bsA, parts: C.S.parts.map(p => p.label),
    body: C.S.info.body ? (I => ({ overallWidth: I.B.W, centreWidth: I.B.Wc, topAboveB1: +I.top.toFixed(3), bottomAboveB1: +I.bottom.toFixed(3), faceHeight: +I.B.H.toFixed(3), stretchPct: +(I.B.s * 100).toFixed(2),
      depth: I.B.D, wrapDeg: I.B.sweep, wingLift: +I.B.kick.toFixed(3), wingLiftShape: I.B.kickMode, lowerWings: +I.B.drop.toFixed(3), printPose: I.pose === "top" ? "upside down" : "right way up", supports: I.supports,
      shackleTabs: I.shackle, depthAtTips: +(I.depth.tip).toFixed(3), depthStretchPct: +(100 * I.depth.stretch).toFixed(2),
      plate: I.plate ? { w: +I.plate.Wp.toFixed(3), h: +I.plate.Hp.toFixed(3), r: +I.plate.Rp.toFixed(3), depth: +I.plate.depth.toFixed(3), y: +I.plate.y.toFixed(3), z: +I.plate.z.toFixed(3), holes: I.plate.holes.map(h => ({ y: +h.y.toFixed(3), z: +h.z.toFixed(3), d: +h.d.toFixed(3) })), plate: { scale: I.plate.s, w: +I.plate.W.toFixed(3), h: +I.plate.H.toFixed(3), t: I.plate.T } } : null, gap: I.gap && I.gap.cut ? { x0: +I.gap.x0.toFixed(3), x1: +I.gap.x1.toFixed(3), floor: +I.gap.floor.toFixed(3), depth: +I.gap.depth.toFixed(3), bridge: +I.gap.bridge.toFixed(3) } : null, guard: I.guard ? { kind: I.guard.kind, tube: I.guard.od, legs: I.guard.legs, fixing: I.guard.fix ? I.guard.fix.name + " cross screws" : "glue" } : null }))(C.S.info.body) : null, wings: P.bsWing ? { overallWidth: P.bsWingW, sweepDeg: P.bsWingS } : null,
    ...(C.A.set ? { mountAngle: { railSlopeDeg: C.A.dip, correctedBy: BA_WAY[C.A.way].toLowerCase(), correctedDeg: +C.A.corr.toFixed(3), bumperAimDeg: +C.A.now.toFixed(3), raised: C.A.lift, railTabHeight: +C.A.H.toFixed(3), boresTurnedDeg: C.A.way === "bores" ? C.A.t : C.A.bore,
      railPoints: C.A.pts ? C.A.pts.map(p => ({ x: +p[0].toFixed(3), y: +p[1].toFixed(3) })) : null } } : {}), // v0.42.0
    ...(baFineOn(C.Q) ? { fineAdjust: { hole: "B2", plusMinusDeg: BA_FINE } } : {}),
    slot: C.core.BM.railHoles ? null : C.A.set ? { x: +BM.slot.x.toFixed(3), y: +BM.slot.y.toFixed(3), length: P.bpSlotL, width: P.bpSlotW, angleDeg: +((BM.slot.ang || 0) * 180 / Math.PI).toFixed(3) } : { x: P.bpSlotX, y: P.bpSlotY, length: P.bpSlotL, width: P.bpSlotW }, // v0.42.0: all in the bumper's frame
    rail: { fix: C.core.BM.railHoles ? "holes" : "slot", holes: C.core.BM.railHoles ? (C.A.set ? BM : C.core.BM).railHoles.map(h => ({ id: h.id, x: +h.x.toFixed(3), y: +(C.A.set ? h.y : P.bpSlotY).toFixed(3), d: +(2 * h.r).toFixed(3) })) : [] }, hook: C.BM.hookOff ? null : { x: C.A.turn ? +BM.hook.x.toFixed(3) : P.bpHookX, y: C.A.turn ? +BM.hook.y.toFixed(3) : P.bpHookY, d: P.bpHookD, ear: C.core.BM.ear ? +(2 * C.core.BM.ear.r).toFixed(3) : null },
    bores: C.S.info.bores ? C.S.info.bores.full : [], frameWidth: L,
    mount: { width: +C.core.BM.W.toFixed(3), height: +C.core.BM.H.toFixed(3) }, assembly: RB ? { b1BehindSkidCentre: +C.pl.frontX.toFixed(3), slotAboveBelly: +C.pl.z.toFixed(3), rearReach: +C.pl.reach.toFixed(3), turned: "180° about Z" } : { b1AheadOfSkidCentre: +C.pl.frontX.toFixed(3), slotAboveBelly: +C.pl.z.toFixed(3) },
    ...(RB ? { hitch: C.S.info.body && C.S.info.body.rear && C.S.info.body.rear.hitch ? Object.assign({ decorative: true }, C.S.info.body.rear.hitch) : null,
      departure: C.rear.dep.part ? { deg: +C.rear.dep.deg.toFixed(2), limitedBy: depWhere(C, C.rear.dep), behindAxle: +C.rear.dep.a.toFixed(3), aboveGround: +C.rear.dep.h.toFixed(3), slotAboveGround: groundZ(P), tyreD: +P.rbTireD } : null } : {}),
    // v0.6.1 (Bumper_JSON_Reload_Spec.md §2.1): the bumper's settings travel with its dimensions, last, so Import JSON loads this file back
    designFormatVersion: 1, design: getState() }, null, 2);
}

/* ---------- state ---------- */
function getState() { const P = readP(); P._mode = document.getElementById(BP_PRE + "-app").classList.contains("basic-mode") ? "basic" : "advanced"; P._view = view;
  ["bpRails", "bpSkidFwd", "bpRise"].forEach(k => { if (P[k] === BP_PLACE[k]) delete P[k]; });
  dropAngle(P); BA_KEYS.forEach(k => { if (P[k] === BA_DEFAULTS[k]) delete P[k]; }); BW_KEYS.forEach(k => { if (P[k] === BW_DEFAULTS[k]) delete P[k]; }); // v0.42.0, v0.67.0: the same
  return P; }
const dropAngle = P => baUnused(P).forEach(k => { delete P[k]; }); // v0.41.0: written only when set, so an older design's files stay the same
// v0.34.0: the wheelbase is left out of the design state (and so the set tag) at the OLD default 322, not the new 313: every
// saved link stores its wheelbase, so saved designs keep their tags; only a fresh page (now 313) counts it
const DROP_AT = Object.assign({}, BP_UI_DEFAULTS, { bpWheelbase: 322 });
function designState() { const P = readP(); dropAngle(P); BP_AT_DEFAULT_DROPPED.forEach(k => { if (JSON.stringify(P[k]) === JSON.stringify(DROP_AT[k])) delete P[k]; });
  if (RB) delete P.bpWheelbase; // the Front bumper tab's (one wheelbase for the set)
  return P; }
// v0.6.0: Copy from the front bumper copies every key but the placement, the width and the rear's own (spec §6.2)
const COPY_SKIP = new Set(Object.keys(BP_PLACE).concat(["bbFrameW", "bbSpacer", "bbLen", "bbLenMode"], BA_KEYS, BW_KEYS, RB ? Object.keys(BR_DEFAULTS) : [])); // v0.67.0: the winch mount is the front's
function copyKeys() { return BP_KEYS.filter(k => !COPY_SKIP.has(k)); }
// v0.42.0: what the other end's file or copy leaves alone here: the angle, and with either end set by hand the rail points it belongs to
const RAIL_KEYS = ["bpRailFix", "bpRailN", "bpRailD", "bpRailP", "bpRailXs", "bpSlotX", "bpSlotY", "bpSlotL", "bpSlotW"];
const ownKeys = o => BA_KEYS.concat([o.bpTiltBy, $("bpTiltBy").value].includes("hand") ? RAIL_KEYS : []);
function applyState(o, legacy) {
  if (!o || typeof o !== "object") return false;
  const base = Object.assign({}, BP_UI_DEFAULTS, legacy ? { bbLenMode: "typed" } : {});
  setValues(Object.assign(base, o)); sel = null;
  if (o._mode) setMode(o._mode === "advanced"); if (o._view) view = o._view;
  if (booted) update(false, true);
  return true;
}
const hasBumperKeys = o => o && typeof o === "object" && Object.keys(o).some(k => /^(bp|bb)[A-Z]/.test(k));

/* ---------- v0.5.2: Reset and Undo, as on the other tabs ---------- */
// an action the tab's message line can undo (the shell keeps the state before it, until the next edit)
function undoable(msg, fn) { if (typeof Shell !== "undefined" && Shell.withUndo) Shell.withUndo(BP_TAB, msg, fn); else fn(); }
// Reset: the fresh page's bumper (the measured bar stack; v0.8.2: the Rear step, no hook, on the rear); Basic / Advanced, the view and Include in the set are kept
function doReset() {
  undoable(`Reset the ${RB ? "rear bumper" : "bumper"} to the fresh page's settings (${FRESH_LABEL}).`, () => { freshValues(); sel = null; update(false, true); });
  if (typeof Shell !== "undefined" && Shell.refitExtra) Shell.refitExtra(BP_TAB);
}

// a quick build starts from the bumper defaults for every style key, then sets its own (the mount and bars are kept)
function applyQuick(key) { const q = BS_QUICK[key]; if (!q) return;
  const reset = { bpT: BP_DEFAULTS.bpT }; BS_KEYS.forEach(k => { reset[k] = BS_DEFAULTS[k]; });
  // v0.42.0: the angle is the truck's, so it stays; so do the rail holes that points set by hand belong to
  BA_KEYS.concat($("bpTiltBy").value === "hand" || railHoleKey() ? RAIL_KEYS : []) /* v0.64.0: a frame's own holes stay */.forEach(k => { delete reset[k]; });
  if (RB) BR_PART_KEYS.forEach(k => { reset[k] = BR_DEFAULTS[k]; }); // v0.6.0: the rear details too (the ground and the keep-out are the truck's)
  // v0.5.4: a quick build leaves the recovery hook as it is (decision 2); v0.8.2: every rear quick build has no hook (Recovery hook: None);
  // v0.8.3: so does every front quick build but the Measured bar stack
  const measured = key === "measured";
  reset.bpHookOn = RB || !measured ? false : $("bpHookOn").checked;
  const set = Object.assign({}, q.set);
  // v0.8.3: every quick build but the Measured bar stack has 2 bar holes (B1, B2: the anchors); the others are dropped from the plate
  if (!measured) { set.bpBars = barsSetCount($("bpBars").value, 2, +$("bbPitch").value || BP_DEFAULTS.bbPitch); if (set.bpUse === ",,spare") set.bpUse = ""; }
  // ... and the Measured bar stack puts the measured 3 bar holes back (it is the measured layout); its hook is left as it is
  else { set.bpBars = BP_DEFAULTS.bpBars; set.bpUse = ""; }
  if (set.bsStyle === "body") { // v0.5.4: the body's centre is at least the mounts + 2 mm each side, whatever the frame width
    const L = barLength(coreP(Object.assign(readP(), { bpT: reset.bpT }))), need = Math.ceil((L + 2 * reset.bpT + 4) * 10) / 10, wc = set.bfWc !== undefined ? set.bfWc : BS_DEFAULTS.bfWc, w = set.bfW !== undefined ? set.bfW : BS_DEFAULTS.bfW;
    if (wc < need) { set.bfWc = need; set.bfW = Math.max(w, need + (w - wc)); } }
  setValues(Object.assign(reset, set)); $("quick").value = key;
  if (set.bpBars) $("bbCount").value = parseBars(set.bpBars).bars.length;
}
// v0.8.2: the fresh Rear bumper tab (and its Reset) is the Rear step quick build with no recovery hook; the front stays the
// measured bar stack. Saved designs load over BP_UI_DEFAULTS as before, so an older rear keeps what it was.
const FRESH_QUICK = RB ? "step" : Object.keys(BS_QUICK)[0], FRESH_LABEL = RB ? "the Rear step, no recovery hook" : "the measured bar stack";
function freshValues() { setValues(Object.assign({}, BP_UI_DEFAULTS, RB ? {} : { bpRails: FRESH_RAILS })); /* v0.41.0: the fresh page's rails */ $("bbCount").value = BP_DEFAULTS.bbCount; if (RB) applyQuick(FRESH_QUICK); else $("quick").value = FRESH_QUICK; }

/* ---------- wiring ---------- */
function setMode(adv) {
  document.querySelectorAll("." + BP_PRE + "-scope").forEach(el => el.classList.toggle("basic-mode", !adv));
  $("modeBasic").classList.toggle("active", !adv); $("modeAdv").classList.toggle("active", !!adv);
}
// v0.5.4: Frame rails opens by default; the v1 store is carried over without "width" (it was collapsed by default then)
// v0.7.0 (UI pass §8.4): the measured mount fieldsets (Mount plate, Bar holes, Rail fixing & hook) moved to the bottom, collapsed;
// the older store is carried over with those three collapsed
const COLLAPSE_KEY = RB ? "rssd.rearbumper.collapsed.v2" : "rssd.bumper.collapsed.v3", COLLAPSE_PREV = RB ? "rssd.rearbumper.collapsed.v1" : "rssd.bumper.collapsed.v2",
  MOUNT_KEYS = ["mount", "holes", "hook"], OPEN_BY_DEFAULT = new Set(["bumper", "width", "style", "body"].concat(RB ? ["details", "hitch", "ground"] : []));
function initCollapse() {
  let saved = null; try { saved = JSON.parse(localStorage.getItem(COLLAPSE_KEY)); } catch (_) {}
  if (!Array.isArray(saved)) { try { const pv = JSON.parse(localStorage.getItem(COLLAPSE_PREV)); if (Array.isArray(pv)) saved = [...new Set(pv.concat(MOUNT_KEYS))]; } catch (_) {} }
  if (!Array.isArray(saved) && !RB) { try { const v1 = JSON.parse(localStorage.getItem("rssd.bumper.collapsed.v1")); if (Array.isArray(v1)) saved = [...new Set(v1.filter(k => k !== "width").concat(MOUNT_KEYS))]; } catch (_) {} }
  const set = (fs, c) => { fs.classList.toggle("collapsed", c); const b = fs.querySelector(".fsToggle"); if (b) b.setAttribute("aria-expanded", c ? "false" : "true"); };
  const save = () => { try { localStorage.setItem(COLLAPSE_KEY, JSON.stringify([...document.querySelectorAll("#" + BP_PRE + "-pbody fieldset.collapsed")].map(f => f.dataset.fs))); } catch (_) {} };
  document.querySelectorAll("#" + BP_PRE + "-pbody fieldset").forEach((fs, i) => {
    const lg = fs.querySelector("legend"), name = lg.firstChild.textContent.trim(), key = fs.dataset.fs || FS_KEYS[i] || "fs" + i, tip = lg.querySelector(".qtip");
    fs.dataset.fs = key; fs.id = BP_PRE + "-fs_" + key;
    const btn = document.createElement("button"); btn.type = "button"; btn.className = "fsToggle"; btn.setAttribute("aria-controls", fs.id);
    btn.innerHTML = '<span class="chev"></span><span class="fsName"></span><span class="fsSum"></span>'; btn.querySelector(".fsName").textContent = name;
    lg.textContent = ""; lg.appendChild(btn); if (tip) lg.appendChild(tip);
    btn.addEventListener("click", () => { set(fs, !fs.classList.contains("collapsed")); save(); });
    set(fs, Array.isArray(saved) ? saved.includes(key) : !OPEN_BY_DEFAULT.has(key));
  });
  $("expandAll").addEventListener("click", () => { document.querySelectorAll("#" + BP_PRE + "-pbody fieldset").forEach(f => set(f, false)); save(); });
  $("collapseAll").addEventListener("click", () => { document.querySelectorAll("#" + BP_PRE + "-pbody fieldset").forEach(f => set(f, true)); save(); });
}
function initTips() {
  const pop = document.getElementById("as-qtipPop"); if (!pop) return;
  document.querySelectorAll("#" + BP_PRE + "-app .qtip").forEach(el => {
    const show = () => { pop.textContent = el.getAttribute("data-tip"); pop.classList.add("show"); const r = el.getBoundingClientRect(), pr = pop.getBoundingClientRect(); const x = Math.max(8, Math.min(r.right + 8, innerWidth - pr.width - 8)); let y = r.top - 6; if (y + pr.height > innerHeight - 8) y = Math.max(8, innerHeight - pr.height - 8); pop.style.left = x + "px"; pop.style.top = y + "px"; };
    const hide = () => pop.classList.remove("show");
    el.addEventListener("mouseenter", show); el.addEventListener("mouseleave", hide); el.addEventListener("focus", show); el.addEventListener("blur", hide); el.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); show(); });
  });
}
function focusControl(id) {
  const el = $(id); if (!el) return; const fs = el.closest("fieldset");
  if (fs && fs.classList.contains("collapsed")) { const b = fs.querySelector(".fsToggle"); if (b) b.click(); }
  if (el.closest(".adv") && document.getElementById(BP_PRE + "-app").classList.contains("basic-mode")) { if (typeof TabKit !== "undefined") TabKit.setMode("advanced"); else setMode(true); } // v0.13.0: one switch for the app
  const row = el.closest(".row") || el; row.scrollIntoView({ block: "center", behavior: "smooth" }); setTimeout(() => { if (!el.disabled) el.focus({ preventScroll: true }); }, 250);
  row.classList.add("flash"); setTimeout(() => row.classList.remove("flash"), 1400);
}
function wire() {
  $("verTag").textContent = "v" + APP_VERSION;
  $("grid").innerHTML = TILES.map(([id, k]) => `<div class="m" id="${BP_PRE}-${id}"><div class="k">${k}</div><div class="v"></div></div>`).join("");
  { const q = $("quick"); Object.entries(BS_QUICK).forEach(([k, v]) => { const o = document.createElement("option"); o.value = k; o.textContent = v.label; q.appendChild(o); }); }
  $("quickGo").addEventListener("click", () => { const q = BS_QUICK[$("quick").value]; if (!q) return;
    undoable(`Applied the ${q.label} quick build${$("quick").value === "measured" ? (RB ? " (no recovery hook)" : "") : " (2 bar holes, no recovery hook)"}.`, () => { applyQuick($("quick").value); sel = null; update(false, true); });
    if (typeof Shell !== "undefined" && Shell.refitExtra) Shell.refitExtra(BP_TAB); }); // a new size: frame it
  // v0.63.0: the quick builds as picture cards. The lit one is the build the body, guard and shackle settings still match
  { const base = Object.assign({}, BS_DEFAULTS, RB ? BR_DEFAULTS : {}), keys = Object.keys(base).filter(k => (/^(bs[A-Z]|bf|bg|bk)/.test(k) && k !== "bsA") || (RB && BR_PART_KEYS.includes(k)));
    const now = (k, v) => { const el = $(k); if (!el) return true; if (el.type === "checkbox") return el.checked === !!v; const n = parseFloat(el.value); return typeof v === "number" ? Math.abs(n - v) < 1e-6 : el.value === String(v); };
    StyleCards.mount($("quickCards"), Object.entries(BS_QUICK).map(([key, q]) => { const want = Object.assign({}, base, q.set);
      return { key, name: q.label, desc: `Applies the ${q.label} quick build.`, pic: want.bsStyle === "body" ? StyleCards.bumperPic(want, RB) : StyleCards.barsPic(),
        // a wide frame widens the middle when the build is applied (applyQuick), so those two may be larger
        on: () => keys.every(k => now(k, want[k]) || ((k === "bfWc" || k === "bfW") && parseFloat($(k).value) > want[k] && parseFloat($("bfWc").value) > want.bfWc)),
        apply: () => { $("quick").value = key; $("quickGo").click(); } }; }), { label: "Quick build", select: $("quick"), again: $("quickGo") }); }
  $("bpBack").addEventListener("click", () => undoable("Back to the measured mount layout.", () => { setValues(Object.fromEntries(Object.keys(BP_DEFAULTS).filter(k => /^bp[A-Z]/.test(k)).map(k => [k, BP_DEFAULTS[k]]).concat([["bpArmDir", "up"], ["bpLadderN", 0], ["bpUse", ""]], Object.entries(BA_DEFAULTS), railHoleKey() ? RAIL_KEYS.map(k => [k, BP_UI_DEFAULTS[k]]) : [] /* v0.64.0: a frame's holes go with its slope */))); $("bbCount").value = BP_DEFAULTS.bbCount; sel = null; update(false, true); }));
  $("resetBtn").addEventListener("click", doReset);
  ["bodyUp", "bodyDn"].forEach(id => $(id).addEventListener("click", () => { const v = $(id).dataset.top; if (v === undefined) return; undoable(`Fixed: the top is at ${v} above B1, so the body prints without supports.`, () => { setVal("bfTop", v); update(false, true); }); }));
  $("photoEar").addEventListener("click", () => { setValues({ bpEarMode: "typed", bpEarD: 5.8 }); update(false); });
  // v0.5.4: Recovery hook, Frame rails, the body-panel gap and their one-click fixes
  $("bbLenMode").addEventListener("change", syncTools);
  // v0.5.5: the rail fixing's tools (spec §2.1)
  $("bpRailFix").addEventListener("change", railTools);
  $("railBolt").addEventListener("change", () => { const v = $("railBolt").value; if (v === "custom") return; setVal($("bpRailFix").value === "holes" ? "bpRailD" : "bpSlotW", v); railTools(); update(false); });
  // v0.42.0: the bumper's angle
  $("bpTiltBy").addEventListener("change", () => { const to = $("bpTiltBy").value, from = CUR ? CUR.A.way : "tab"; if (to !== from) { pickWay(to, from); update(false); } });
  $("dipShow").addEventListener("click", () => { const b = $("dipHelp"); b.hidden = !b.hidden; $("dipShow").setAttribute("aria-expanded", String(!b.hidden)); if (!b.hidden) $("dipL").focus(); });
  ["dipL", "dipD"].forEach(id => $(id).addEventListener("input", slopeTools));
  $("dipUse").addEventListener("click", () => { const v = slopeOf(); if (v === null) return; undoable(`Rail slope ${fT(v)}°, from the two bolts.`, () => { setValues({ bpRailDip: v }); update(false, true); }); });
  $("handYs").addEventListener("input", e => { const i = e.target.dataset.y; if (i === undefined || !isFinite(parseFloat(e.target.value))) return; const y = handYs(readP()); y[i] = parseFloat(e.target.value); $("bpRailYs").value = y.join(", "); scheduleUpdate(false); });
  $("railHoles").addEventListener("change", () => { const key = $("railHoles").value; if (!key) { railTools(); return; } // v0.41.0
    if (key !== railHoleKey()) undoable(`Rail holes: ${holeOwner(key)}, ${RAIL_HOLES_WORDS[key]}.`, () => { setValues(holeValues(key, readP())); update(false); }); });
  $("frameHoles").addEventListener("click", () => { let r = null; undoable(() => r ? `Rail holes: ${r.label}, ${r.words}.` : "", () => { r = useFrameHoles(); }); }); // v0.64.0
  // v0.64.0: picking the rails puts their own bolt holes on both bumpers' plates (Shell offers the Undo)
  if (!RB) $("bpRails").addEventListener("change", () => { if (useFrameHoles() && typeof Shell !== "undefined" && Shell.rearFrameHoles) Shell.rearFrameHoles(); });
  $("bpSlotL").addEventListener("input", () => { const el = $("bpSlotL"), L1 = parseFloat(el.value), L0 = parseFloat(el.dataset.prev); if (!isFinite(L1) || L1 <= 0) return;
    if (isFinite(L0)) { const x = bsSlotX(+$("bpSlotX").value, L0, L1, $("railKeep").value); $("bpSlotX").value = String(+x.toFixed(4)); } el.dataset.prev = String(L1); });
  if ($("wbPreset")) $("wbPreset").addEventListener("change", () => { const v = +$("wbPreset").value; if (!v) { wbTools(); return; } // v0.34.0 (front only)
    undoable(`Wheelbase ${v} mm (preset).`, () => { setValues({ bpWheelbase: v }); update(false); }); });
  $("railKeep").addEventListener("change", () => { if (CUR) railPanel(CUR); });
  $("slotLongest").addEventListener("click", () => { const b = $("slotLongest"), L = b.dataset.L, X = b.dataset.X; if (!L) return;
    undoable(`Longest slot that fits: ${L} long (${$("railKeep").options[$("railKeep").selectedIndex].textContent.toLowerCase()} kept).`, () => { setValues({ bpSlotL: +L, bpSlotX: +X }); update(false, true); }); });
  $("hookMode").addEventListener("change", () => { const v = $("hookMode").value; $("bpHookOn").checked = v !== "none"; if (v !== "none") $("bpEarOn").checked = v === "ear"; sel = null; update(false); });
  ["hookNoneA", "hookNoneB"].forEach(id => $(id).addEventListener("click", () => undoable("Removed the recovery hook: no ear and no hook hole on the mount plates.", () => { setValues({ bpHookOn: false }); sel = null; update(false, true); })));
  { const rp = $("railPreset");
    BP_RAIL_PRESETS.forEach(([i, t, lbl]) => { const o = document.createElement("option"); o.value = String(i + 2 * t); o.textContent = `${fT(i + 2 * t)} · ${lbl.replace("Flat-plate ", "flat-plate ")}`; rp.appendChild(o); });
    const so = document.createElement("option"); so.value = "skid"; so.textContent = "Same as the Skid tab"; rp.appendChild(so);
    rp.addEventListener("change", () => { const v = rp.value; if (!v) return; const s = skidCur(), w = v === "skid" ? (s ? +(s.P.widY + 2 * s.P.railThk).toFixed(4) : null) : +v; if (w === null) return;
      const lbl = rp.options[rp.selectedIndex].textContent; undoable(`Frame rails: ${lbl}.`, () => { setValues({ bbFrameW: w, bbLenMode: "frame" }); update(false, true); }); }); }
  $("followSkid").addEventListener("change", () => { $("bbLenMode").value = $("followSkid").checked ? "rail" : "frame"; syncTools(); update(false); });
  if (RB) wireRear();
  $("useFrame").addEventListener("click", () => undoable("The width now comes from the frame width.", () => { setValues({ bbLenMode: "frame" }); update(false, true); }));
  $("bodyWiden").addEventListener("click", () => { const v = $("bodyWiden").dataset.wc; if (!v) return; undoable(`Fixed: the body's centre is ${v} wide, clear of the mounts.`, () => { const P = readP(); setValues({ bfWc: +v, bfW: Math.max(+P.bfW, +v) }); update(false, true); }); });
  // v0.67.0: the winch and width lists fill their boxes; Make room deepens the body
  BW_SIZES.forEach(s => $("winchSize").add(new Option(s.join(" × "), s.join("x"))));
  BW_HOLES.forEach(h => $("winchHoles").add(new Option(h[2], h[0] + "x" + h[1])));
  const listFills = (id, keys, msg) => $(id).addEventListener("change", () => { const s = $(id), v = s.value.split("x").map(Number); if (!s.value) return; undoable(`${msg}: ${s.options[s.selectedIndex].textContent}.`, () => { setValues(Object.fromEntries(keys.map((k, i) => [k, v[i]]))); update(false, true); }); });
  listFills("winchSize", ["bsWEx", "bsWEy", "bsWEz"], "Winch size"); listFills("winchHoles", ["bsWa", "bsWb"], "Winch holes"); listFills("widthPreset", ["bfW"], "Overall width");
  $("winchRoom").addEventListener("click", () => { const v = $("winchRoom").dataset.d; if (!v) return; undoable(`Made room for the winch: the body is ${v} deep.`, () => { setValues({ bfD: +v }); update(false, true); }); });
  $("gapRoom").addEventListener("click", () => { const v = $("gapRoom").dataset.x; if (!v) return; undoable(`Made room for the gap: the body's back face is at ${v}.`, () => { setValues({ bfX: +v }); update(false, true); }); });
  $("gapAuto").addEventListener("click", () => { setValues({ bfGapZ: "" }); update(false); });
  // v0.5.5: the depth tools and the plate ghost
  $("tipMm").addEventListener("input", () => { const mm = parseFloat($("tipMm").value), D = Math.max(2, +$("bfD").value || 0) * Math.max(0.2, (+$("bfDStretch").value || 100) / 100); if (!(mm > 0) || !(D > 0)) return;
    setVal("bfTipD", String(+Math.max(0.2, Math.min(1, mm / D)).toFixed(4))); scheduleUpdate(false); });
  $("tipMm").addEventListener("change", () => { if (CUR) bodyExtras(CUR); });
  const depthBy = (dd, msg) => undoable(msg, () => { const ds = Math.max(0.2, (+$("bfDStretch").value || 100) / 100); setValues({ bfD: Math.max(6, +(+$("bfD").value + dd / ds).toFixed(2)) }); update(false, true); });
  $("depthSlim").addEventListener("click", () => depthBy(-2, "Slimmer: the body is 2 mm less deep (the back face stays)."));
  $("depthDeep").addEventListener("click", () => depthBy(2, "Deeper: the body is 2 mm deeper (the back face stays)."));
  $("depthSame").addEventListener("click", () => undoable("The tips are as deep as the centre.", () => { setValues({ bfTipD: 1 }); update(false, true); }));
  $("plateShow").addEventListener("change", () => { showPlate = $("plateShow").checked; if (CUR && typeof Shell !== "undefined" && Shell.setExtra) Shell.setExtra(BP_TAB, frameMeshes(CUR), { place: CUR.pl.place }); if (CUR) drawView(); });
  $("gapShow").addEventListener("change", () => { showGap = $("gapShow").checked; if (CUR && typeof Shell !== "undefined" && Shell.setExtra) Shell.setExtra(BP_TAB, frameMeshes(CUR), { place: CUR.pl.place }); });
  $("spread").addEventListener("click", () => { $("bpBars").value = barsSpread($("bpBars").value); update(false); });
  $("bbCount").addEventListener("change", () => { const n = Math.round(+$("bbCount").value); if (!(n >= 1)) return; $("bpBars").value = barsSetCount($("bpBars").value, n, +$("bbPitch").value || BP_DEFAULTS.bbPitch); sel = null; update(false); });
  $("inSet").addEventListener("change", () => { if (typeof Shell !== "undefined" && Shell.setInc) Shell.setInc(BP_TAB, $("inSet").checked); summaries(readP()); });
  BP_KEYS.forEach(k => { const el = $(k); if (!el || k === "bbCount") return; el.addEventListener(el.tagName === "SELECT" || el.type === "checkbox" ? "change" : "input", () => scheduleUpdate(false)); });
  $("bpBars").addEventListener("input", () => { const n = parseBars($("bpBars").value).bars.length; if (n) $("bbCount").value = n; });
  $("holeTbl").addEventListener("change", e => { const el = e.target; if (!el.dataset || el.dataset.i === undefined) return; const i = +el.dataset.i, k = el.dataset.k;
    if (k === "use") { setUse(i, el.value); update(false); return; }
    const v = parseFloat(el.value); if ((k === "x" || k === "y") && !isFinite(v)) return; const w = {}; w[k] = (k === "d" || k === "od") ? (v > 0 ? v : null) : v;
    $("bpBars").value = editBar($("bpBars").value, i, w); sel = { kind: "bar", i }; update(false); });
  $("modeBasic").addEventListener("click", () => { setMode(false); Shell.persistSoon(); }); $("modeAdv").addEventListener("click", () => { setMode(true); Shell.persistSoon(); });
  $("viewSw").addEventListener("click", e => { const b = e.target.closest("button[data-v]"); if (!b) return; view = b.dataset.v; $("viewSw").querySelectorAll("button").forEach(x => x.classList.toggle("active", x === b)); drawView(); });
  const onAct = e => { const b = e.target.closest("button[data-act]"); if (!b) return; const a = b.dataset.act;
    if (a === "json") { const t = bumperJSON(), done = () => { b.textContent = "Copied!"; setTimeout(() => { b.textContent = RB ? "Copy rear bumper (JSON)" : "Copy bumper (JSON)"; }, 1600); };
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(done, () => {}); else { const ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); done(); } catch (_) {} ta.remove(); } return; }
    exportFile(a); };
  $("links").addEventListener("click", onAct); $("io").addEventListener("click", onAct); // v0.5.2: Copy bumper (JSON) sits in the io row
  $("dl").addEventListener("click", () => exportFile("zip"));
  $("note").addEventListener("click", () => { const id = $("note").dataset.id; if (id) focusControl(id); });
  // plan: pick / drag / nudge bar holes and the hook (typed coordinates are up the arm; a lowered arm is drawn mirrored)
  const cv = $("planCv"), down = () => readP().bpArmDir === "down";
  const pick = ev => { if (view !== "plan" || !CUR || !PL) return null; const r = cv.getBoundingClientRect(), [mx, my] = PL.inv(ev.clientX - r.left, ev.clientY - r.top), tol = 3 / PL.s, nTyped = parseBars(CUR.P.bpBars).bars.length; let best = null, bd = Infinity;
    CUR.BM.holes.forEach((h, i) => { if (i >= nTyped) return; const d = Math.hypot(mx - h.x, my - h.y); if (d < h.r + tol && d < bd) { bd = d; best = { kind: "bar", i }; } });
    const k = CUR.BM.hook, dk = CUR.BM.hookOff ? Infinity : Math.hypot(mx - k.x, my - k.y); if (dk < k.r + tol && dk < bd) { bd = dk; best = { kind: "hook" }; }
    // v0.5.5: the slot or the rail holes: dragging moves the pattern (its centre X / Y; typed positions shift together)
    (CUR.BM.railHoles || [CUR.BM.slot]).forEach(h => { const [p, q] = baEnds(h), d = segDist(q[0], q[1], p[0], p[1], mx, my); if (d < h.r + tol && d < bd) { bd = d;
      const P = readP(); best = { kind: "rail", mx, my, X: +P.bpSlotX, Y: +P.bpSlotY, xs: String(P.bpRailXs || "").trim() ? bsRailXs(P) : null }; } });
    // v0.42.0, By hand: one rail point at a time (a slot's end only moves up and down)
    if (best && best.kind === "rail" && CUR.A.way === "hand") { const P = readP(), sl = !CUR.BM.railHoles, at = sl ? baEnds(CUR.BM.slot) : CUR.BM.railHoles.map(h => [h.x, h.y]), dd = at.map(p => Math.hypot(mx - p[0], my - p[1])), i = dd.indexOf(Math.min(...dd));
      best = { kind: "rail", mx, my, pt: i, slot: sl, ys: handYs(P), xs: bsRailXs(P) }; }
    return best; };
  const movePt = (dx, dy) => { const s0 = sel, ys = s0.ys.slice(), xs = s0.xs.slice(); ys[s0.pt] = +(ys[s0.pt] + dy).toFixed(3); const w = { bpRailYs: ys.join(", ") };
    if (!s0.slot && dx) { xs[s0.pt] = +(xs[s0.pt] + dx).toFixed(3); w.bpRailXs = xs.join(", "); } setValues(w); };
  const moveRail = (dx, dy) => { if (sel.pt !== undefined) return movePt(dx, dy); const s0 = sel, w = { bpSlotX: +(s0.X + dx).toFixed(3), bpSlotY: +(s0.Y + dy).toFixed(3) };
    if (s0.xs) w.bpRailXs = s0.xs.map(x => String(+(x + dx).toFixed(3))).join(", "); setValues(w); };
  // v0.42.0: a plate drawn turned: the drag goes back into the settings' own frame (the bores: the plate's; the turned arm: the rail's)
  const unturn = (x, y, on) => { const t = on ? CUR.A.turn : 0; if (!t) return [x, y]; return baRot([x, y], baPivotAt(CUR.P), t); };
  const moveSel = (x, y) => { if (!sel) return;
    if (sel.kind === "rail") { const a = unturn(x, y, true), b = unturn(sel.mx, sel.my, true); return moveRail(a[0] - b[0], a[1] - b[1]); }
    [x, y] = unturn(x, y, !CUR.A.lean); const ty = down() ? -y : y;
    if (sel.kind === "hook") setValues({ bpHookX: +x.toFixed(3), bpHookY: +(down() ? -y : y).toFixed(3) }); else $("bpBars").value = editBar($("bpBars").value, sel.i, { x: +x.toFixed(4), y: +ty.toFixed(4) }); };
  cv.addEventListener("pointerdown", ev => { const p = pick(ev); sel = p; if (p) { drag = true; try { cv.setPointerCapture(ev.pointerId); } catch (_) {} ev.preventDefault(); } if (CUR) { drawView(); table(CUR); } });
  cv.addEventListener("pointermove", ev => { if (!drag) { cv.style.cursor = pick(ev) ? "grab" : "default"; return; }
    cv.style.cursor = "grabbing"; const r = cv.getBoundingClientRect(), q = ev.shiftKey ? 0.05 : 0.25, [mx, my] = PL.inv(ev.clientX - r.left, ev.clientY - r.top); moveSel(Math.round(mx / q) * q, Math.round(my / q) * q); scheduleUpdate(true); });
  const end = () => { if (drag) { drag = false; update(false); } };
  cv.addEventListener("pointerup", end); cv.addEventListener("pointercancel", end);
  cv.addEventListener("keydown", ev => { if (ev.key === "Escape" && sel) { sel = null; if (CUR) { drawView(); table(CUR); } ev.preventDefault(); return; }
    const k = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[ev.key]; if (!k || !sel || !CUR) return; ev.preventDefault();
    const q = ev.shiftKey ? 0.05 : 0.25;
    if (sel.kind === "rail" && sel.pt !== undefined) { const P = readP(); sel = Object.assign({}, sel, { ys: handYs(P), xs: bsRailXs(P) }); movePt(k[0] * q, k[1] * q); update(false); return; } // v0.42.0
    if (sel.kind === "rail") { const P = readP(); sel = Object.assign({}, sel, { X: +P.bpSlotX, Y: +P.bpSlotY, xs: String(P.bpRailXs || "").trim() ? bsRailXs(P) : null }); moveRail(k[0] * q, k[1] * q); update(false); return; }
    const h = sel.kind === "hook" ? CUR.BM.hook : CUR.BM.holes[sel.i]; if (!h) return; moveSel(h.x + k[0] * q, h.y + k[1] * q); update(false); });
  window.addEventListener("resize", () => { if (!document.getElementById(BP_PRE + "-app").hidden) drawView(); });
  initCollapse(); initTips();
}
// v0.6.0 (rear): Copy from the front, Same as the front, the one-click fixes and the vehicle profile
function wireRear() {
  $("followFront").addEventListener("change", () => { const P = readP(); if ($("followFront").checked) { $("bbLenMode").value = "front"; } else { const fr = frontFrame(); $("bbLenMode").value = "frame"; if (fr && fr.bbLenMode === "frame") setValues({ bbFrameW: fr.bbFrameW, bbSpacer: fr.bbSpacer }); } syncTools(); update(false); });
  $("copyFront").addEventListener("click", () => { const F = frontP(); if (!F) return;
    undoable("Copied the Front bumper's mounts, bars, style, body, shackle tabs and guard (placement, the width and the rear details stay).", () => {
      const o = {}, own = ownKeys(F); copyKeys().forEach(k => { if (k in F && !own.includes(k)) o[k] = F[k]; }); setValues(o); $("bbCount").value = parseBars(o.bpBars || BP_DEFAULTS.bpBars).bars.length || BP_DEFAULTS.bbCount; sel = null; update(false, true); });
    if (typeof Shell !== "undefined" && Shell.refitExtra) Shell.refitExtra(BP_TAB); });
  $("texLower").addEventListener("click", () => { const v = $("texLower").dataset.top; if (v === undefined) return; undoable(`Fixed: the top is at ${v} above B1, so the step prints facing up.`, () => { setVal("bfTop", v); update(false, true); }); });
  $("hitchShort").addEventListener("click", () => { const v = $("hitchShort").dataset.v; if (!v) return; undoable(`Fixed: the receiver is ${v} deep.`, () => { setVal("rhLen", v); update(false, true); }); });
  $("keepLower").addEventListener("click", () => { const v = $("keepLower").dataset.top; if (v === undefined) return; undoable(`Fixed: the top is at ${v} above B1, under the bed.`, () => { setVal("bfTop", v); update(false, true); }); });
  $("keepClear").addEventListener("click", () => undoable("Forgot the vehicle profile's keep-outs.", () => { setVal("rkKeep", ""); profileMsg = ""; update(false, true); }));
  $("profileBtn").addEventListener("click", () => { const f = $("profileFile"); f.value = ""; f.click(); });
  $("profileFile").addEventListener("change", () => { const file = $("profileFile").files[0]; if (!file) return;
    file.text().then(t => applyProfileText(t, file.name)).catch(e => { profileMsg = "Couldn't read the profile: " + e.message; if (CUR) rearPanel(CUR); }); });
}
// rc-vehicle-profile v1, read only: the slot height above the ground, the tyre and the keep-outs (spec §7.1.3)
function applyProfileText(text, label) {
  let o = null; try { o = readDesign(String(text).replace(/^\uFEFF/, "")); } catch (e) { o = null; }
  const r = brProfile(o);
  if (r.err) { profileMsg = `Couldn't use ${label || "the profile"}: ${r.err}`; if (CUR) rearPanel(CUR); return r; }
  undoable(`Vehicle profile ${label || ""} read: ${[r.groundZ !== undefined && "slot height", r.tireD !== null && "tyre", r.keepouts.length && r.keepouts.length + " keep-outs"].filter(Boolean).join(", ") || "nothing used"}.`, () => {
    const o2 = {}; if (r.groundZ !== undefined) o2.rbGroundZ = r.groundZ; if (r.tireD !== null) o2.rbTireD = r.tireD; o2.rkKeep = r.keepouts.length ? JSON.stringify(r.keepouts) : "";
    const pl = placement(readP()); // v0.41.0: a rail set's reach depends on the wheelbase, so it is the profile's own (the message asks for it on the Front bumper tab)
    if (r.rearOverhang !== null) o2.rkX = +(r.rearOverhang - (pl.reach - (pl.set && r.wb !== null ? (r.wb - pl.wb) / 2 : 0))).toFixed(2);
    setValues(o2);
    const wb = frontP() ? +frontP().bpWheelbase : null;
    profileMsg = `From ${label || "the profile"}` + (r.groundZ !== undefined ? `: slot ${fT(r.groundZ)} above the ground (frame top ${fT(r.frameTop)} − rail ${fT(r.railH)} / 2)` : "") + (r.wb !== null && wb !== null && Math.abs(r.wb - wb) > 0.05 ? `; its wheelbase is ${fT(r.wb)} (the Front bumper tab has ${fT(wb)}: set it there)` : "") + ".";
    update(false, true); });
  return r;
}
let FRESH_P = null; // v0.17.0: the fresh tab's values (the rear's differ from BP_UI_DEFAULTS)
function boot(state, legacy) {
  // v0.6.0: one panel for both ends; drop the other end's rows, options and fieldsets, and name the end's buttons
  document.querySelectorAll(`#${BP_PRE}-app [data-end], #${BP_PRE}-dockwrap [data-end]`).forEach(el => { if (el.dataset.end !== BP_END) el.remove(); });
  if (RB) { const v = $("viewSw") && $("viewSw").querySelector('[data-v="front"]'); if (v) v.textContent = "Rear";
    if ($("dl")) $("dl").textContent = "Export ZIP" /* v0.27.0 (D6): one name per action */; const j = $("io") && $("io").querySelector('[data-act="json"]'); if (j) j.textContent = "Copy rear bumper (JSON)"; }
  setValues(BP_UI_DEFAULTS); wire();
  // v0.17.0: the rear's fresh values (the Rear step quick build), for the "?" pop-ups' "default …" (they quoted the front's)
  if (RB) { const q = $("quick").value, n = $("bbCount").value; freshValues(); FRESH_P = readP(); setValues(BP_UI_DEFAULTS); $("quick").value = q; $("bbCount").value = n; }
  else FRESH_P = { bpRails: FRESH_RAILS }; // v0.41.0
  if (state) applyState(state, legacy); else { setMode(false); freshValues(); }
  booted = true; update(false);
}
