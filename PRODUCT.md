# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Other builders come first: hobbyists who build 1/10-scale RC rock crawlers (and 1/8 to 1/24) and own a 3D printer. They sit at a desktop computer with calipers and a truck, and want a part that fits that truck without learning CAD.

The owner uses it too, with more speed and depth. When the two conflict, design for someone new to the app.

## Product Purpose

You type your truck's measurements, and the page gives you STL and 3MF files to print, the screws to buy, and a link that brings the whole design back. Some tabs print nothing and only calculate: link geometry, weight and tip, and gearing.

It works when the printed part bolts on and "Ready to print" can be trusted.

## Positioning

One page designs a truck's armor, bodies, chassis parts and scale details as a matched set. The sliders and bumpers fit to the rails set on the Skid tab, and Assembly shows every part together with its fit checks, screw table and one ZIP.

## Operating Context

- Work moves between calipers, this page, a slicer, a printer and the truck, then often back to the page for a changed size.
- Opened from the web page or as one downloaded HTML file from disk.
- Designs travel as a copied link or an exported JSON file. File names carry sizes and a tag, so a file can be identified later.
- Rails, rod ends and bodies differ from make to make, so users measure their own.

## Capabilities and Constraints

- Editing is for desktop browsers: Chrome, Edge and Firefox.
- On a phone, opening a shared link and looking at the design should work. This is a goal and hasn't been checked yet. Editing on a phone is not a goal.
- Everything runs on the user's own computer. Nothing is uploaded.
- One self-contained HTML file that must work offline. Only the License plate tab's lettering fonts come from the web, with a system font as the fallback.
- The same settings give the same STL bytes unless a release says otherwise, and every older link and design file still opens.
- Themes and other screen changes never alter exported files.
- Every STL comes out in one piece, whatever its size. Splitting for the print bed is left to the slicer.
- Basic / Advanced shows the everyday options or all of them.
- Wording, terms and components follow `DESIGN_SYSTEM.md`, and `tests/design-lint.js` enforces it.
- No personal names, brand names or reference file names in the app or the public repo. `tools/publish-check.js` enforces it.
- Presets are named plainly from their measurements (wheelbase, rail spacing, hole pattern), with no nicknames.

## Brand Commitments

- Name: Ham Sammy's RC Workshop.
- Voice: plain and specific. A warning says what is wrong, with the number, then what to change. The full rules are in `DESIGN_SYSTEM.md`.

## Evidence on Hand

- Photos of real printed parts: `media/photos/` and `media/readme/`, also in the Guide under Printed parts.
- Release history: `CHANGELOG.md`.
- Regression tests that compare rebuilt parts with earlier releases: `tests/`.
- There are no testimonials, user counts, reviews or certified strength ratings. Don't invent any.

## Product Principles

1. Fit comes first. The user's measurements beat any preset.
2. Be honest about readiness. If a part has a problem or needs supports, say so and name the fix.
3. Never break an old design.
4. Design for the printer. Skip detail that is too small to print.
5. Parts belong to a truck, so sizes agree from tab to tab.

## Accessibility & Inclusion

- Text and status colours have at least 4.5:1 contrast on the panel, in every theme. High contrast is one of the themes.
- Every input has a label, focus is visible, and hit areas are at least 24 px.
