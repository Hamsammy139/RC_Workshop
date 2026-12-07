# Changelog

Every release keeps the parts the same unless it says so: the same settings give the same STL bytes, and every older
link and design file still opens. Each release is a git tag (`v0.15.0`, …). The regression suites compare against the
page at an earlier tag (`tests/run-all.js` fetches it with `git show`).

## v0.20.1: the header icon

From `Header_Icon_Spec.md`. The workshop's icon (the white sedan) sits left of *Ham Sammy's RC Workshop* in the header, at
52 × 28 px, inside the title so the two stay together when the header wraps.

- **The picture:** `media/header-icon.png` (104 × 56, twice the size shown, transparent). `build.js` reads it and inlines it in
  the page as a data URI (about 14 KB), so the page is still one file. It lives in `media/`, not `src/`, so no source walk reads
  a binary file.
- **Look:** `look.css` makes the title a flex row and gives the icon a faint shadow, so the white car still shows on the Light
  theme. The browser-tab icon is unchanged.
- **What changes for saved builds:** nothing. The title's text, every part, file name, link and set ID are as in v0.20.0.
- **Tests:** new `tests/browser/header-icon.js` (the icon loads, its size and place, the title's text, the three themes,
  screenshots in `tests/browser/out/`).

## v0.20.0: the service body's tailgate height and the ladder rack's rear crossbar

From `Service_Body_Enclosed_Tailgate_Ladder_Spec.md` §3.4 and §3.5 (the enclosed body, §3.2–3.3, is not built yet). This is the
first change to the flatbed's own parts since the fold-in: `src/flatbed/kernel.js`, `export.js`, `modules/service.js` and
`modules/ladder.js` now differ from the frozen standalone v0.6.9, each edit marked `v0.20.0`.

- **Tailgate height** (`svc.gateH`, the gate's top above the floor; blank = Auto, the v0.6.9 gate) with **Flush** · **Half** ·
  **11 in** (each undoable) and a readout; typed heights run from 2 mm over the hinge to 20 mm above the compartment tops.
  **Tailgate thickness** (`svc.gateT`, Advanced; Auto 1.6 mm × the detail scale, kept inside the hinge knuckles). Notes for a
  typed gate: above the compartment tops (fix: *Flush*), held to its range, and *may flex* (fix: *Thicken to …*).
- **Ladder rack rear crossbar** (`ladder.rearBar`): **Fixed** (default) sits between the rails at their rear end, level with
  them, welded like the front bar, part of the rack. **Removable** is its own part (`ladder_bar`) whose ends drop into slots in
  the rails' inner faces. **None** leaves it off. The bar no longer lies across the rail tops.
- **What changes for saved builds:** every set ID is unchanged (the new keys are left out of the ID at their defaults). A build
  with a ladder rack gets a new `…_ladder_…` STL and no `…_ladder_bar_…` file; every other part is byte for byte v0.19.0's
  (`tests/flatbed/svcgate.mjs` holds v0.19.0's fingerprints).
- No other tab changes.

## v0.19.0: rail saddles and the tie-brace on the Body mounts tab

- **Body mounts: a Mount switch** (Post + block · Rail saddle · Tie-brace) at the top of the tab. Post + block is the tab as it
  was. **Rail saddle** and **Tie-brace** are the Body Mount Generator v0.5.0, folded in like the other standalones
  (`Body_Mount_Rail_Saddle_Foldin_Spec.md`): `src/railsaddle/railsaddle-core.js` is its core, character for character;
  `railsaddle-ui.js` is its UI with the fold-in edits marked `v0.19.0`. No new tab button: the Body mounts button opens them.
- **The same parts as the generator:** every saddle and brace configuration of its golden cases gives its STL bytes (past the
  80-byte header) and its tag (M + 6 hex, e.g. Me15e76 for Rail Saddle — Short Centred). File names drop the material
  (`Me15e76_railsaddle_left_y2.5_x0_z26.0.stl`); Identify still reads the older names with it, and tells the tie-brace
  (`M…_bodymount_brace_…`) from the block.
- **Kept from the generator:** its four saddle presets and the tie-brace preset, placement measured from a rail hole, across the
  rail and up from its top, value locks, left / right values (Mirror / Independent, Copy, Swap), *Enter measurements…*,
  *Copy values*, the slider step, and every check.
- **Left out (by decision):** the generator's six single-screw mount styles (a file or link with one is refused, by name), its
  material and nozzle controls (hidden, kept in effect: they only set the mass and the wall checks), its unit converter, and
  its *Also save the design* row (the tab's ZIP carries the design file).
- **Bridges, each with Undo:** *Use the Skid tab's rails* (rail thickness; a line in the checks says when the Skid tab's
  rails and this slot differ) and *Same head as the Post* (riser, pin and clip hole from the Post + block pane's post).
- **Files:** *Export ZIP* (the STL, `BOM.txt` with the rail bolts and body clips, `railsaddle.json`), *STL only*, Export /
  Import JSON (kind `railSaddle`; a generator file, kind `bodymount`, opens on the tab), the set's link, *Add the rail saddle
  or tie-brace to the set's ZIP* (a **BODY MOUNTS: RAIL SADDLE / TIE-BRACE** BOM section). It never changes the set tag.
- No other tab changes: the same settings give the same files, and every set keeps its tag.

## v0.18.0: the Flatbed tab

- **New tab: Flatbed** (in a new *Body* group). The RC Crawler Flatbed Generator v0.6.9, folded in like the other
  standalones: `src/flatbed/` is its `src/`, file for file and character for character, apart from its app layer
  (`flatbed-ui.js`, the fold-in edits marked `v0.18.0`). Its own 3D view, Drawing, Print plate and measurement PDF stay;
  it builds in its own Web Worker, and its code runs only when the tab is first opened, so the page opens as fast as
  before. It gets the app's themes, controls (a slider and a box on every number, a "?" on every row), Basic / Advanced,
  Undo, dock, design files and links. Its set ID (FB…) leads its file names; the set tag never changes.
- **Printing on this tab:** printer and material stay (Advanced), and the file names keep the material, because they
  change the parts (shrink, fit, holes, where a deck splits for the bed).
- **Bridges:** *Use the Skid tab's rails*, *Use the Front bumper tab's wheelbase*, *Use the Rear bumper tab's tire Ø* and
  *Use the Sliders tab*, each with Undo. A pasted slider link may be the app's own `#z=` link.
- A flatbed `.3mf` loads with *Import JSON…* or a drop; a standalone flatbed link or recipe opens on the tab; Identify
  reads its file names. Assembly: *Add the flatbed to the ZIP* and a FLATBED BOM section, with a note when the flatbed's
  rear bumper and the Rear bumper tab's are both in the set.
- The standalone generator is v0.6.9 first: generic names for the frame and printer presets (nothing else changes).
- No other tab changes: the same settings give the same files, and every set keeps its tag.

## v0.17.0: Ham Sammy's RC Workshop

- **The app's new name: Ham Sammy's RC Workshop** (the title, the header, the Guide, the files' "app" line, the 3MF and
  drawing titles). Files and links saved under the old name still open.
- **Slider files lie ready to print.** A slider whose tab rises from its flat face used to lie on its rock face: about
  200 mm² on the bed and a third of its surface overhanging. Each slider file (and the pair, side by side) now lies on
  the face that puts the most of it on the bed: its rail side, for a Match-skid slider (2,000–4,000 mm², no supports).
  The shape is the same solid, turned. Slider tab → Export ▾ → *STL on the bed: As before* keeps the old pose (this
  browser only).
- **Fixed: a link with the Rear bumper (or any tab that opens later) in the set opened that tab fresh.** The skid,
  slider and front bumper boot first and could reach the tab before its saved settings did. Those settings now arrive
  first. Design files and the set file were not affected.
- **Fixed: the Rear bumper's "?" pop-ups quoted the front's defaults** (Bars only, 104 wide, …); they now quote the
  Rear step it opens at.
- **The web link.** `dist/index.html` is the same page, published with GitHub Pages by `.github/workflows/pages.yml`;
  a version tag also attaches the page to its GitHub Release. The page has a description and an icon for link previews.
- New checks: `tests/browser/controls-and-files.js` (every control on every tab: its limits, its "?", that it is saved,
  and every design back through its own file, the set file and the link) and `tests/browser/print-check.js` (practice
  sets and every quick build, each STL checked as a slicer sees it: closed, on the bed, fits the bed, overhang).
- `tests/browser/speed-no-visible-change.js`: its page-size check now asks for a page smaller than v0.11.1's (v0.16.0's
  new tab had made the old "10 % smaller" check fail).

## v0.16.0: the Link geometry tab

- **New tab: Link geometry** (Chassis parts, after Suspension links). The standalone 4-link geometry page, folded in
  like the other standalones: its pure geometry is `src/geometry/geometry-core.js`, character for character; its page
  is `geometry-ui.js` with the fold-in edits marked. Basic is its report card, Advanced its full view. It prints nothing:
  the dock downloads a build sheet (text, CSV) and the drawing (SVG). Its own tag (K…); the set tag never changes.
- **The standalone's math, fixed first** (`Link_Geometry_Foldin_Spec.md` §1): roll steer is the plan angle of the axle
  line, not the Euler yaw (F1); the roll axis takes the exact angular velocity, so it is right at bump and droop (F2);
  links have a diameter in the tire check, 6 mm by default (F4); the side view's label (F3) and two wordings (F5).
- No other tab changes: the same settings give the same files, and every set keeps its tag.

## v0.15.0: a truck that agrees, and ready to publish

- **New designs agree on the truck.** A fresh Front bumper takes its width from the Skid tab's rails (83 mm outside
  at the skid's defaults; it was a typed 75). A fresh Accessories item and a fresh License plate open at the truck's
  scale: the Slider tab's Vehicle scale, 1/10 unless you pick another. Links and design files keep their own values.
- **Publishing.** The build refuses to finish if the page or `src/` names a person, a brand or a reference file
  (`tools/publish-check.js`, a hashed word list). Reworded where they were.
- The License plate tab's dead "hosted preview" code is gone.
- Tests are named for what they test (`tests/browser/look-and-words.js`, not `v0140-look-smoke.js`). Suites that
  compare against an old page or a frozen standalone designer skip, with the reason, when that file isn't in the copy.
- `CHANGELOG.md`, `LICENSE` (MIT) and a public `README.md`.

## v0.14.0: look and words

One header with the tabs grouped (Armor · Chassis parts · Scale details · The set) and a purpose line. License plate
and Suspension links renamed. Sentence case, a 13 px type scale, mono only for values. Three themes (Dark, Light, High
contrast) with one accent colour. Short tooltips (hover: one sentence; click: all of it). No version stamps in the UI.

## v0.13.0: one way to build a tab

One Basic / Advanced switch for the whole app. Every dock laid out the same way: status chip, note, Reset, the main
export, ▾ for the other exports, File ▾. One STL writer and one ZIP writer.

## v0.12.0: speed

The page opens in about half the time (tabs are set up when first opened), the 3D view only redraws on a change, the
page is about 13 % smaller, and links are compressed (`#z=…`).

## v0.11.x

- 0.11.1: Accessories sizes are the printed millimetres.
- 0.11.0: the Gears tab (spur, helical, herringbone, ring; STL and STEP) and the Gate dome accessory.

## v0.10.0

The Standoff, Links and Plate tabs, folded in from their standalone designers.

## v0.9.0

The Battery tray tab. Bumper quick builds default to no recovery hook and two bar holes.

## v0.8.x

- 0.8.2: the Rear bumper starts as the Rear step; a solid mount block option for bumper bodies.
- 0.8.1: slider frame-tab reinforcement stops short of the end wall, so the body still fits.
- 0.8.0: the Body mount tab (a mount block and an adjustable body post).

## v0.7.0: the UI pass

Every number has a slider and a box; every option has a "?"; dimensions on every tab; the Guide; themes.

## v0.6.x

- 0.6.1: a bumper's dimensions JSON reloads it.
- 0.6.0: the Rear bumper tab.

## v0.5.x

- 0.5.5: bumper rail fixing, straight wing lines, a plate recess.
- 0.5.4: bumper body-panel gap, recovery hook bores.
- 0.5.3: slider top height above the skid's belly.
- 0.5.2: the same file and undo tools on every tab.
- 0.5.1: full-width bumper bodies and styles.
- 0.5.0: the Accessories tab.

## v0.4.x

- 0.4.1 – 0.4.3: bumper styles.
- 0.4.0: the Front bumper tab, folded in from the skid plate generator.

## v0.3.x

- 0.3.9: the transmission adaptor plate on the Skid tab.
- 0.3.8: Smooth copy of the skid's bottom for sliders.
- 0.3.7: slider pitch against the skid.
- 0.3.4 – 0.3.6: slider flip, height and lip direction; the front arrow; JSON design files.
- 0.3.3: skid measurements.
- 0.3.2: slider slot axis.
- 0.3.1: the rail picker.
- 0.3.0: the wagon slider preset.

## v0.2.0

Slider orientation fixed to match the skid.

## v0.1.0

The skid plate and rock slider designers in one page, sharing the rails, with an Assembly view and one set tag.
