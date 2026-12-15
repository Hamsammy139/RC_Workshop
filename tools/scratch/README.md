# Scratch scripts

One-off helpers moved out of `tests/` in v0.28.0 (Code_Review_and_Simplify spec T5 / D16). None of them is a test and
`tests/run-all.js` never runs them. Run one by hand from the app folder, for example `node tools/scratch/quick.js`.

- `quick.js`, `closeup.js`: screenshots of the built page.
- `render-copy.js`: renders a saved copy design.
- `dump-defaults.js`: rewrites `tests/link/fixtures/slider-default-P.json` from the built page.
- `keycheck-print.js`: which hidden print keys change the part bytes (UI_Dimensions spec §3.2).
- `flatbed-try.mjs`, `flatbed-open.mjs`, `flatbed-repro.mjs`, `flatbed-rr.mjs`: Flatbed debugging (`jointaudit.mjs` stays in `tests/flatbed/`: joints.mjs runs it).
