# Changelog

Every release keeps the parts the same unless it says so: the same settings give the same STL bytes, and every older
link and design file still opens. Each release is a git tag (`v0.15.0`, …). The regression suites compare against the
page at an earlier tag (`tests/run-all.js` fetches it with `git show`).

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
