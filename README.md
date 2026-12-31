# Ham Sammy's RC Workshop

Printable armor and chassis parts for 1/10-scale RC rock crawlers (and 1/8 to 1/24), in one web page.
You type your truck's measurements; it gives you STL and 3MF files to print, the screws to buy, and a link that
brings the whole design back.

![The Front bumper tab, Dark theme](media/screenshot-dark.png)

Printed from it:

| | |
|---|---|
| ![Skid and sliders from underneath](media/readme/skid-sliders-underside.webp) | ![Front bumper on the truck](media/readme/front-bumper-on-truck.webp) |
| ![Flatbed and headache rack, painted](media/readme/flatbed-deck-headache-rack.webp) | ![The skid after a few runs](media/readme/skid-underside-after-use.webp) |

More in the app's Guide, under **Printed parts**.

## What it makes

| Group | Tab | Makes |
|---|---|---|
| Armor | **Skid** | the centre skid plate that bolts between the frame rails (and an adaptor plate for a 2-bolt transmission) |
| | **Sliders** | rock sliders that bolt to the frame rails, or through the body, matched to the skid's rail face |
| | **Front bumper**, **Rear bumper** | two mount plates on the rails with crossing bars, or a one-piece body in several styles; a recovery hook, a step, a hitch |
| Body | **Flatbed** | a heavy-duty work-truck bed on the rails behind the cab: deck, tire clearance, mounts, headache rack, toolboxes, bed cage, welds and rear end, with a 1:1 measurement PDF (from the Flatbed Generator) |
| | **Body kit** | the printed parts for one body: a top clip and a lower bumper mount that resize for another chassis, side vents and a rear mount |
| Chassis parts | **Body mounts** | a mount block and a body post you can set to any body height; a rail saddle that bolts through a frame rail with the post on it; a tie-brace between two mount points (the last two from the Body Mount Generator) |
| | **Battery tray** | a tray that bolts to the rails, with a strap or a lid |
| | **Standoffs** | standoffs, spacers, shims and washers |
| | **Suspension links** | straight or bent links with heads bored for rod ends |
| | **Link geometry** | the 4-link (or 3-link + panhard) geometry: roll centre, roll steer, anti-squat and flex limits, with a build sheet of link lengths (nothing to print) |
| | **Weight & tip** | corner weights, CG height from a tilt test, tip angles, the tallest tire for a climb, overdrive (nothing to print) |
| | **Gears** | spur, helical, herringbone and ring gears, single or a meshing pair (STL and STEP) |
| | **Gearing** | final drive, no-load speed, rollout, and the pinion for a new tire size (nothing to print) |
| Scale details | **Accessories** | pallets, an extinguisher, a gas can, cinder blocks, toolboxes, tools and a course gate dome |
| | **License plate** | a scale plate with raised lettering (one STL, or a 3MF with a colour per part) |
| The set | **Assembly** | every part together: the screw table, the fit checks, and one ZIP with every file and a parts list |

Every file name carries its sizes and a short tag, for example `S3f9a1c_slider_L_230x38x11_….stl`. Paste a name into
**Identify a file** to read it back. **Copy link** keeps the whole design in the URL; **File ▾ → Export JSON** saves it
as a file.

## Using it

**Open it in your browser:** https://hamsammy139.github.io/RC_Workshop/ (a desktop browser: Chrome, Edge or Firefox).
Nothing is uploaded anywhere: the page builds every part on your own computer. **Copy link** gives a web link that
opens your whole design for anyone you send it to.

**Or offline:** download the `.html` file from the latest [release](../../releases/latest) (or
`rock_slider_skid_designer.html` from this repo) and open it from your disk. Everything is inside the one file except the
Plate tab's lettering fonts, and that tab falls back to your system font without them.

- Start on the **Skid** tab and set your rails: the sliders and bumpers fit to them. A new accessory or plate opens at the
  truck's scale (the Sliders tab's *Vehicle scale*, 1/10 unless you pick another).
- **Basic / Advanced** (top right) shows the everyday options or all of them. **Guide** explains every tab.
- Each tab's status shows **Ready to print**, **Check 2 warnings** or **Fix 1 problem** (with the count); click it for the checks.
- Measure your own truck: rails, rod ends and bodies differ from make to make, so caliper the parts you're fitting.

## How this was built

The parts started as measurements, calipers and printed test fits on real trucks, and as separate small designers
that were later folded into this one page. The code was written with heavy help from an AI coding assistant, working
from written specs and from the test prints. To keep that honest, every change is checked by regression tests that
rebuild the parts and compare them, byte for byte, with the previous release (see *Developing*), and every release
lists what changed in [CHANGELOG.md](CHANGELOG.md).

## Developing (needs Node.js)

```
node build.js                      # src/ -> dist/rock_slider_skid_designer.html and dist/index.html, plus the copy at the top level
node tests/run-all.js              # the standard tier: headless suites in parallel, then the browser suites (Playwright)
                                   #   --tier=quick | standard | release   --jobs=N   --only=id,id   --changed   --list
node tools/publish-check.js        # nothing that names a person, a brand or a reference file goes out (build.js runs it too)
node tools/release.js [--dry-run]  # checks the CHANGELOG, the build, the publish check and the tests, then tags v<version>
```

- `src/` is the source; `dist/` is built. Each tab is its own folder (`src/skid`, `src/bumper`, …); `src/shell` is the
  page around them (tabs, the 3D view, the dock, themes, the Guide).
- A new tab or control follows [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) (words, colours, type, components); `tests/design-lint.js`
  checks the source against it.
- The browser suites are named for what they check (`tests/browser/look-and-words.js`, `tests/browser/bumper-tab.js`, …).
- Some suites compare against an earlier release or a frozen standalone designer. An earlier release comes from its git
  tag (`git show v0.15.0:rock_slider_skid_designer.html`); the frozen designers aren't in this repo, so those suites are
  skipped, with the reason, in a fresh clone.
- A release: update `src/shell/version.js`, the Guide's *What's new* and `CHANGELOG.md`, run the tests, commit, then
  `node tools/release.js` and `git push --follow-tags`.
- The web page: every push to `main` builds the page and publishes `dist/` with GitHub Pages
  (`.github/workflows/pages.yml`); a version tag also attaches the built page to that release.

## License

MIT, © 2026 HamSammy. See [LICENSE](LICENSE).
