# Design system

How the RC Workshop page looks and reads, written down so a new tab matches the others without another clean-up pass. `tests/design-lint.js` holds the source to it (see the end).

## Words

### House style

1. **Sentence case.** Labels name the thing (*Wall height*), not the action (*Set wall height*).
2. **A label stands alone.** It goes into the Dimensions list, the BOM, screen readers and check messages, so *X hole height* and not *Height* inside an X-walls group.
3. **Field names in messages match the label exactly**, in the label's case: "raise *X hole height*".
4. **Checks and warnings:** what is wrong, with the number, then a colon, then what to change.
   `A wall hole is only 0.8 mm above the floor: raise X hole height.`
   *Tight but usually fine* is the one wording for a warn-level near miss.
5. **Tips:** the first sentence says what the setting does and is the hover text. The range or default goes after it. No ALL-CAPS emphasis, no ` -- `, no "we".
6. **Buttons start with a verb**, except the three standard dock buttons (*Reset*, *Export STL / ZIP / build sheet*, *File ▾*).
   - *Reset* returns the whole tab.
   - *Back to …* restores one measured or preset value.
   - *Undo …* reverses the last action.
   - *+ Add …* adds a row.
   - *Export …* writes a file. *Copy …* goes to the clipboard. *Import …* reads one.
7. **One word per thing.** See the glossary (2.5).
8. **Numbers:** `mm` after the value with a space, `Ø` for diameter, `C-C` for centre to centre, `×` for sizes (not `x`). No build times in user-facing text.
9. **No em dashes** in words on screen: options, labels, tips, notes and the Guide. Ranges use `–` with no spaces (`10–12`). Unify still swaps a stray one at runtime, but the lint fails it in the source.
10. **Short tips.** A tip is at most about 160 characters. Longer explanations go in a Guide section, and the tip's button carries `data-guide="<section>"` so the pinned tip shows *More in the Guide*. No tip repeats a sentence.
11. **No developer words** in user text: *today's*, *reproduces*, *Reference only*, build times, triangle counts. Say what 0 or Off does instead ("0 keeps the tab level").
12. **`·` is for summaries** (dock notes, fold summaries, dimension hints), not inside sentences.

### Glossary (one word per thing)

| Use | Not |
|---|---|
| set (the truck's parts together) | kit, build set |
| build (one tab's design) | design, config, recipe in UI text (*recipe* is fine for the Body Fitter import) |
| floor holes, wall holes (Battery tray) | mount holes, bottom holes |
| strap slots, floor strap slots | strap holes, bottom slots |
| cut-out | cutout, notch (except the deck's *notched edges* mode) |
| C-C | c-c, centre-to-centre in labels (fine in tips) |
| Ø | dia, diameter in labels |
| rear axle | axle, when the rear one is meant |
| Export STL / ZIP / JSON | Download, Save (except *Save vehicle profile*, which stores in the browser) |
| centre, colour, tire, grey | center, color, tyre, gray (keys, CSS and exported file text keep their own spelling) |

### Status chip and dock note

The chip in each tab's dock says what to do and how many: *Ready to print*, *Check 1 warning* / *Check N warnings*, *Fix 1 problem* / *Fix N problems* (Link geometry, which prints nothing, says *No problems*). The dock note beside it is a short summary of the part, never a status word, a build time or an instruction. It reads `Part · main size · main option · hardware`, sentence case, with no full stop, and is built with `dockNote([...])` (in `src/shell/tabkit.js`), which drops empty parts and joins the rest with ` · `. Instructions that matter go in the tab's purpose line or the export button's tip.

## Tokens

### Colour

**Colour roles** (CSS name → role in `themes.js`). New code uses the left-hand names.

| CSS variable | Role | Dark | Light | High contrast | Use for |
|---|---|---|---|---|---|
| `--ink` | ink | #101112 | #EFEDE8 | #000000 | page background |
| `--panel` | panel | #17181A | #FBFAF7 | #0A0A0A | panel, header, dock |
| `--panel2` | panel2 | #131416 | #F4F2EE | #050505 | inset areas, inputs |
| `--raise` | raise | #1D1E21 | #FFFFFF | #141414 | pop-ups, menus |
| `--rule` | rule | #2C2E32 | #D6D2CA | #8C8C8C | borders, dividers |
| `--text` | text | #ECEAE6 | #1C1B19 | #FFFFFF | words, values |
| `--muted` | muted | #A6A29B | #5C5953 | #D9D9D9 | hints, summaries, units, off rows |
| `--dim` | dim | #4F4D49 | #A8A49C | #9E9E9E | decoration only, **never text** (fails 4.5:1) |
| `--accent` (alias `--signal`) | accent | #FF7A1F | #B8420E | #00D8FF | the one primary button, active tab, focus ring, chevrons |
| `--on-accent` | onAccent | #1A0B00 | #FFFFFF | #000000 | text on the accent |
| `--warn` (alias `--amber`) | warn | #F0C43C | #8A5A00 | #FFD21F | "check this" only, never decoration |
| `--bad` | bad | #F25C4C | #B42318 | #FF6161 | problems |
| `--ok` | ok | #6DCB8F | #1D7A3C | #45FF85 | ready, good |
| `--info` | (theme) | #8DB2DB | #2E5E8E | #69B7FF | info-level checks |
| `--slider` | slider | #8C9A58 | #5A6E2E | #C4DC6A | slider parts in the 3D view and drawings |
| skid (Classic `#2E9BD6`) | skid | #8DB2DB | #3F72AD | #69B7FF | skid parts |

Rules already tested: text, muted, accent, warn, bad and ok are each at least 4.5:1 on the panel; text on the accent is at least 4.5:1; warn vs bad and accent vs warn are ΔE ≥ 30; skid vs slider hues are ≥ 90° apart.

**How colour gets into CSS.** Write a Classic hex (from `CLASSIC` in `themes.js`) or a `var(--role)`. Anything else stays the same colour in every theme. The lint enforces this.

### Type

| Step | px | Face | Use |
|---|---|---|---|
| xs | 11 | sans | units, captions, tile names, file names (mono), group names, chips |
| sm | 12 | sans | hints, summaries, check rows, the dock note |
| md | 13 | sans | labels, section names, buttons, tooltips |
| lg | 15 | sans | page title |
| xl | 19 | mono | dock tile values. Tabs whose tiles hold sizes or front / rear pairs (Battery tray, Body mounts, both bumpers, Accessories, Link geometry, Assembly) use 15, because 19 clips at 1366 px wide. |

Words use `var(--disp)` (IBM Plex Sans). Numbers, inputs and file names use `var(--mono)` (IBM Plex Mono). Nothing goes under 11 px, and there is no CSS upper-casing.

**Spacing and radius.** Tokens in `shell.css` `:root`, for new or edited rules. Older rules move over when their tab is next edited.

```css
--r-sm: 3px;   /* chips, small marks */
--r: 5px;      /* buttons, inputs, fold rows, menus (today's most common) */
--r-pill: 999px;
--sp-1: 4px; --sp-2: 8px; --sp-3: 12px; --sp-4: 18px;  /* 18 = panel side padding today */
--hit: 24px;   /* minimum hit area */
--btn-h: 28px; /* button min-height */
```

## Components

Each tab uses these. Prefix ids with the tab's two letters (`bt-`). `build.js` scopes the tab's CSS to `.bt-scope`.

| Component | Markup (canonical) | States | Notes |
|---|---|---|---|
| **Add-to-the-set row** | `<div class="uInSet"><label><input type="checkbox" id="xx-inZip"> Add to the set's ZIP</label> ?</div>` at the top of the panel | on / off | One per tab. The tip says it never changes the set tag. |
| **Find a setting** | `#tabFind`, from `src/shell/search.js` | closed / list open / note under the box | Reads the panel, so new rows need a real label and nothing else. A row that another setting hides also needs a line in `GATES` (the Flatbed's come from each row's `show`). |
| **Section (fold)** | `<fieldset><legend>Name <button class="qtip" data-tip="…">?</button></legend> rows…</fieldset>` | open / folded / `.off` (muted) | Write a **plain legend**. Unify adds `.uFoldBtn`, `.uChev`, `.uFoldSum` and the summary. Don't hand-roll `.fsToggle`, `.secbtn` or `.secTog` in new tabs. |
| **Row** | `<div class="row [adv]"><label for="xx-k">Label</label><div class="ctl"><input type="number" id="xx-k"><span class="unit">mm</span></div></div>` | normal / `.off` (greyed, value kept) / Advanced only (`.adv`) | Every input has a `<label for>`. The tip lives in `tips.js` under `"xx-k"`. |
| **Switch row** | `<div class="row"><label class="sw"><input type="checkbox" id="xx-k"> Label</label></div>` | on / off | Rows it gates go `.off` and keep their values. |
| **"?" tip** | `<button type="button" class="qtip" data-tip="…">?</button>` or a `tips.js` entry | hover: first sentence; click: pinned full text | 16 px mark, 24 px hit area. |
| **Hint / inline note** | `<div class="hint">…</div>`, `.hint.warnNote` with a `.chip.warn` | info / warn | Chips: `.chip.good`, `.chip.warn`. |
| **Dock tile** | `.m > .k (name) + .v (value, 19 px mono, or 15 px for sizes and pairs) + .u (unit) + .s (sub)`, `.uAdvTile` for Advanced only | normal / `.warn` / `.bad` / empty (hidden) | Value 19 px, or 15 px where 19 clips at 1366 wide. |
| **Checks list** | `.chk.(info\|warn\|bad) > .ic + .tx`, sorted bad, warn, info; click goes to the setting | bad ✕ / warn ! / info i | Wording per rule 4. |
| **Dock foot** | TabKit: status chip · note · *Reset* · primary *Export …* · ▾ · *File ▾* | chip: ready / check / fix | Give TabKit the buttons; don't style them per tab. |
| **Buttons** | primary: the main export only (accent fill); secondary: outline `--rule`, hover `--accent`; `.mini` inline; segmented: `.seg` / `.viewSw` with `.active` = accent | hover, focus-visible (2 px accent ring), disabled, active | One primary per tab. No tab colours on buttons. |
| **3D view bar** | `#uViewBar` (Iso / Top / Side / End), from Unify | hover, focus | Not on Flatbed or Link geometry, which have their own. |
| **Toast** | `toast("Sentence.")` | — | Past tense for done ("Deck set to …"), plus the fix if any. |

**Do and don't for a new tab**

| Do | Don't |
|---|---|
| Plain `<legend>`; let Unify make the fold | Your own chevron or fold class |
| `var(--accent)`, `var(--warn)`, Classic hexes | New hex colours, per-tab accent colours |
| Font sizes from the scale | 10.5, 12.5, 14, 16, 17 px |
| `label for=` on every input | Unlabelled inputs, a placeholder as the label |
| Tips in `tips.js`, first sentence = what it does | Range line first, CAPS, ` -- ` |
| One primary button (the export) | Coloured secondary buttons |
| `!important` only to beat a tab's legacy rule, with a comment | `!important` as the default |

## The lint

`node tests/design-lint.js` runs in every test tier. Per source file it counts font sizes off the scale, hex colours that are not Classic colours or `var()` fallbacks, the legacy fold classes (`fsToggle`, `secbtn`, `secTog`), `!important`, and inputs with no label. Each count may go down and never up against `tests/design-lint-baseline.json`, and a new file must be clean. After a clean-up, `--lower-baseline` locks the lower counts in. Every tip (`tips.js` and `data-tip`) must lead with what the setting does: no range line first, no ` -- `, no CAPS words outside the allowlist.

The words rules (§Words 8-11) run over every tip, the visible text of each tab's HTML and the strings in each tab's `*-ui.js`: no ` — `, no developer words, `Ø` not `⌀`, `×` between numbers, a space before `mm`, no doubled sentence. Tips over 160 characters without a `data-guide` are a ratchet per file in `tests/design-lint-longtips.json`; `--lower-baseline` lowers it too. A line that writes file text (BOM.txt, SVG titles) keeps its old words so exports stay byte-identical; it carries a `// file text` comment and the lint skips it.

`browser:ui-audit` and `browser:look-and-words` check the rendered page.

Not covered by the lint: Link geometry's per-theme drawing colours (`geometry-theme.css`) and the standalone accessory page's stylesheet, which keep their own palettes.
