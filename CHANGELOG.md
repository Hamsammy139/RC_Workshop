# Changelog

Every release keeps the parts the same unless it says so: the same settings give the same STL bytes, and every older
link and design file still opens. Each release is a git tag (`v0.15.0`, …). The regression suites compare against the
page at an earlier tag (`tests/run-all.js` fetches it with `git show`).

## v0.73.0: cab-over camper

Every older part gives the same files, names and tags as before.

- **Flatbed, Cab-over camper**: a new body style card. An old corrugated camper with a bunk over the cab, louvered windows, a hatch, a roof vent and a
  hinged rear door. Four prints: body (standing, open on top), roof (flat), bunk (on its back face, comes off) and door (flat).
- **Fits the deck like the other bodies**: same wheel tubs, cut-outs and shock openings. Four M3 x 12 screws into new bosses under the deck, four M3 x 10
  from inside for the bunk, six M2 x 8 for the roof, two M2 x 10 for the door.
- **Camper settings**: bunk on or off, its reach and height, gap over the cab roof, louvered or open windows, wall, siding depth and repeat, bunk floor.
- **Messages**: the gap over the cab, tires that hit it with no wheel openings, anything else that stands in its place (headache rack, bed cage, ladder
  rack, boxes on the deck, stake sides, raised side rail; each with a button that fixes it), deck screws that need to be shorter or have no deck under
  them, and its weight and height.
- **Known clash**: on narrow or short beds with the shock openings on, the shocks can stand where the camper's side or rear wall goes (the 130 x 160 mm
  bed does). The tab says so. A wider or longer bed clears most of them.
- **Not test-printed.**
- **Code**: `src/flatbed/modules/camper.js`. Each corrugated wall is built in one go with its openings left out and joined to flat trims that hide its
  edges, which keeps a rebuild under half a second.
- **Tests**: `flatbed:camper`.

## v0.72.0: window netting

Every older part gives the same files, names and tags as before.

- **Accessories, Window netting** (Bed gear): thin flat sheets to trim and glue inside a body, in printed mm with no scale. Eight presets: race webbing,
  fine mesh, cargo net, chain link, expanded metal, triangles, honeycomb, round holes.
- **Sheet shapes**: rectangle, parallelogram, triangle. Strand width, opening, diamond angle, edge band, layers and layer height can all be changed.
- **No supports or bridges**: every strand lies in the same layers on the bed. The raised weave on square and diamond meshes is one more layer on top.
- **Edges**: openings that the edge band would cut down to a slot are left solid, and the pattern is placed where it lets the most through. A test print
  showed those slots as the untidy part.
- **Guide**: a Window netting paragraph (filament, slicer, glue) and one photo.
- **Code**: `src/accessory/modules/netting.js`. The sheet is joined tile by tile, without the general triangulator, which left open edges on some sheets.
- **Tests**: `accessory` (the netting suite) and `browser:window-netting`.

## v0.71.1: a photo of printed accessories, and a screw length fix

Every part gives the same files, names and tags as before.

- **Guide, Printed parts**: a new *Accessories* group with one photo (gas can, extinguisher, cooler, milk crate, bucket), and a link to it from the
  Accessories section. The image holds only pixels: no metadata.
- **Shell skid, screw length**: with *Belly recess* off, a transmission hole on the sloped side was measured from the belly instead of from where the
  screw's head sits, so the suggested screw (on the tab and in BOM.txt) could be about 4 mm too long. The Block was never affected.

## v0.71.0: wire handle holes on the bucket

Every saved bucket, and everything else, gives the same files, names and tags as before.

- **Accessories, Bucket, Handle**: a fourth choice, *Wire holes (add your own)*. The printed handle is left out and each ear gets a hole for real wire.
- **Wire hole Ø**: 0.6 to 4 printed mm (1.5 to start), the same at every scale. The hole has a 45° peak, so it needs no supports, and the ear grows
  where it must to keep the min wall round it. On an open bucket it goes through the wall; a lidded bucket is solid, so it stops no more than 3 mm in.
- Where there is no room for the holes they are left out, with a note.
- **Code**: `mountExtra` in an accessory module names keys that are saved only while their option is chosen, so older designs keep their tag.
- **Tests**: `accessory` (the cargo suite, part 5b).

## v0.70.0: the body kit tab

Every other tab gives the same files, names and tags as before.

- **A new tab** in the Body group with the printed parts for one body. It opens on ready-made files, off the set until ticked, with its own tag (I + 6).
- **Top clip** and **Lower bumper mount** resize: screw spacing, frame width, around the frame or between its rails, printed spacers, up to three rows
  of bolt holes or typed positions, slots, clearance or insert holes, post size and height, magnet bar. The frame side and the body side are separate, so a
  new width leaves the post and magnets alone. The mount's post hole follows the clip's post (+1.44).
- At the fresh page's settings both parts are the original meshes; any other setting redraws them. The redrawn volume is within 0.3% of the originals.
- **Side vents** and **Rear mount**: ready-made meshes. The rear mount's mesh was open and is now closed.
- The lower mount's STL stands on its end, with the magnet bar near the bed, for strength.
- **Code**: `src/bodykit/` (core, meshes, UI). The tab's name is `BODYKIT_LABEL` in `build.js`, in one place.
- **Tests**: `bodykit` and `browser:body-kit`.

## v0.69.1: a photo of the shell skid

- The Guide's *Printed parts* has a photo of the printed shell skid next to the stock one. No part changes: every file is the same as in v0.69.0.

## v0.69.0: a transmission plate for the shell skid

The Block, the sliders and everything else give the same files, names and tags as before. Shell skid designs get a new tag; the hull is the same.

- **Transmission plate** (*Shell skid*, on at 2 mm, 1 to 10): a separate flat part between the posts and the transmission with the pattern's own holes or
  slots at clearance size. It lifts the motor and driveshafts without printing the skid again. It has its own STL button, goes in the set ZIP and
  counts in the screw length, BOM, measurements and mounts file. The 2-bolt adaptor plate takes its place while that is on.
- A shell design saved in v0.68.0 opens with the plate on and the sliders hidden; untick or tick them to go back.
- *Transmission height* is now *Post height*: what the transmission sits at is posts + plate.
- **Sliders with the shell**: hidden and out of the set to start with. *Rock sliders* on the Assembly tab brings them back, and the Block keeps its own choice.

## v0.68.0: the shell skid

A second skid body. The Block stays the default: every saved design and preset gives the same files, names and tags as before.

- **Skid, Skid body**: *Block* or *Shell skid, 76 wide*, a test-printed hull with a flat 4.75 belly, sloped sides, its own rails and link mounts.
  Its outside is fixed. The settings that shape the Block are hidden while it is on and keep their values.
- **Level posts**: every transmission hole gets a post, and all of them end on one plane (*Transmission height*, 8.5). The head recess follows the
  surface under it and leaves at least 1.6 mm above the head. *Lowest that works* sets the lowest height for the holes as they are. Any pattern,
  slot, rotation, mirror or typed table works; a hole that can't be built is named, with the reason.
- *Belly thickness* (3.75 to 6.75, growing inward), *Same screw length in every hole* and, in Advanced, *Post top width*.
- The adaptor plate, screw lengths, measurements, CSV, link mounts export and file name follow the shell. Its STL is saved belly down.
- The sliders, bumpers, flatbed, standoffs, link geometry and Assembly read the shell's width (76) and frame bolts (37.3 apart) while it is on.
- **Code**: `src/skid/skid-shell.js` (new). `Solid.recut` in the shared CSG kernel cuts a kept solid without rebuilding it.
- **Tests**: `skid-shell` (hull against the printed file, random layouts, checks) and `browser:skid-shell`.

## v0.67.0: a winch mount in the front bumper

Off by default: every saved design, quick build and preset gives the same files, names and tags as before.

- **Front bumper, Winch** (new section): *Winch mount in the body* cuts a pocket into a full-width body from above, with a 3 mm screw floor level
  with the body's bottom, a 3 mm wall in front and a 15 × 3 rope slot level with the winch's middle. It prints right way up, in one piece.
- **Winch size** lists 65 × 30 × 26, 78 × 27 × 30, 65 × 45 × 36 and 76 × 30 × 36; **Hole pattern** lists 41 × 9 and 25.4 × 11.4. Both can be typed.
  *Make room* deepens the body when the winch needs it. The floor's thickness, the holes' offset and the slot's height are in Advanced.
- The winch plate's size and hole boxes moved from Style to this section. They work as before.
- **Width preset** (both bumpers): 200, 188 (74 in at 1:10) or 124. It sets only the overall width.
- *Stubby winch (124)* is now *Stubby (124)*: it never had a winch mount.
- **Tests**: `bumper` covers every size on three frame widths; `browser:bumper-winch` covers the section.

## v0.66.0: Gearing and Weight & tip tabs

Two calculator tabs that print nothing. Every part, file name and tag from before is the same, and neither tab changes the set tag.

- **Gearing** (`src/gearing/`, tag R + 6): final drive, no-load wheel speed and rollout from the motor, battery, pinion, spur and ratios; a new
  tire's effect on speed and push; the whole-tooth pinions around the ideal one, with the change in gear centres. Ratios take `43/13` as well as
  3.31. **Open this pair in the Gear tab** sets a mesh pair there, with Undo.
- **Weight & tip** (`src/weight/`, tag W + 6): balance, cross weight and the weight to add for a front share; CG height from a tilt test or typed;
  side, backward and forward tip angles; loop-out by slope; the same for a new tire, and the tallest tire for a climb; overdrive, compounded.
- **Link geometry**: *Use the Weight & tip tab's CG height* (Advanced, Truck). Weight & tip: *Use Link geometry's wheelbase and track*. Both with Undo.
- Both tabs open on example numbers with a badge that says so, take tire sizes in mm or inches, and export a text sheet (alone or in the set's ZIP).
- **Tests**: `calc` checks the math against worked tables and kit gear charts; `browser:calc-tabs` checks the pages.

## v0.65.0: roof racks

A new item on the Accessories tab. Every other part, file, name and tag stays the same.

- **Accessories, Roof rack**: a **flat platform**, a **basket** or **crossbars**, on four feet (six on the long ones). Six starting sizes for 1/10
  bodies: platform 110 × 115, 140 × 125 and 190 × 125, basket 140 × 125 and 190 × 125, crossbars 110 × 115. The sizes are real racks
  divided by ten; which roof each one suits is a guess, so measure yours.
- **Sizes are printed mm, with no scale.** Length and width are the outside of the whole rack. The height comes from the options, so this item
  has no Z box and no *Keep proportions*.
- **Front and rear foot height** are set apart, for a roof that slopes. M3 screws come up through the roof into the feet, through
  **washer plates** that keep them from pulling through. The **Drawing** view has a 1:1 drill template.
- **Prints without supports**: the rack upside down in one piece, the basket's sides flat beside it, held by M2 screws.
- **Slat width** and **Slat gap** at 0 follow the style, so changing the style gives that style's slats.
- **Strength, estimates only**, for a 2.4 kg truck resting on one spot of a 140 basket in PETG, with a target of 1.5: the side's top rail 5.9, a side pushed over
  3.1, the floor about 3, the end of a front or rear panel 1.6. That last one was 1.15 until its corner posts were made wider. Hard hits and the
  screws are not in it. Not test-printed. Not for PLA on a truck left in the sun.
- **Plate layout**: a rack with loose pieces lays them in rows, so a basket fits a 256 mm bed. Other items' layouts don't change.
- **Fixed: a design from someone else could run code in the page.** Text in a shared file or link (a flatbed keep-out's name, its height mode, a
  slider hole's size, the body mount's hole count) was shown as HTML. It is plain text now.
- **Fixed: the license plate's 3MF was an empty file in the set's ZIP** (since v0.10.0). The plate's own download was fine.
- **Tests**: new `accessory:roofrack`, `browser:roof-rack` and `browser:design-text`.

## v0.64.0: bolt holes that belong to a frame

Saved designs, a fresh page and every existing preset give the same files, names and tags as before. Files change when you pick a set of rails.

- **Front bumper, Rails**: picking a set puts that frame's own bolt holes on both bumpers' mount plates, one step for Undo. Standard rails: 2 holes
  8 apart, front and rear. Forward skid rails: 4 stepped holes at the front, 4 holes 8.4 apart at the rear, whose middle is now placed where
  those four holes are (219.8 behind the skid's bolts; the slot still goes to the last two).
- **Hole pattern** lists only the picked rails' holes for that end. *Use these rails' bolt holes* applies them on either bumper tab. A plate with
  another frame's holes gets a warning.
- **Flatbed**: a **Forward skid rails** chassis preset: tab holes 46.5 apart and 6.2 below the rail top, one relief for the solid rear tower, and
  its ten shock holes. The wheelbase, rail spacing and thickness are estimates until typed under *Measured on my truck*.
- **Flatbed**: *Use the Front bumper tab's rails* picks the matching preset. **Assembly** says when the bed and the bumpers are on different frames.
- Skid and sliders are unchanged: both frames take the same skid bolts.
- **Tests**: `browser:rail-presets` and `flatbed:railtabs` cover both frames.

## v0.63.0: more starting styles, with pictures

New styles only add choices: every design keeps its parts, bytes and set tag.

- **Pictures instead of a list**: the Skid, Sliders, Front bumper and Rear bumper tabs show their styles as cards under **Presets**. The lit
  card is the one the part still matches. The bumper tabs' **Apply** button now reads **Start over**.
- **Flatbed**: two new cards, **Plain deck** and **Plain deck + rack**. Planks, no boxes, tubs, pockets, rub rail or bumper, 150 mm wide
  (140 on the narrowest frame, so the tires clear), with shock clearance on. Picking another card puts back what these set, unless you changed it.
- **Skid**: an **End shape** row with **Standard 40°**, **Smooth 30°** and **Long front 22°**. It only changes the two ends.
- **Sliders**: quick builds **Curved underside** and **Flat-sided underside**.
- **Front bumper**: **Mid-width plate (160)**, **Frame-width (104)** and **Low two-rail guard**. **Rear bumper**: **Mid-width, lifted ends (160)**.
- **A deck in several pieces is an error now**: on a flat deck a wide shock opening can cut the bed from side to side. The app used to say
  "Ready to print".
- **Strength, estimates in PLA** with 3 kg on one spot and a target of 2: plain deck, rear corner, 2.4 with the frame rails under the whole
  deck and 1.2 when they stop at the shock opening. With the usual 3 mm plate and 2 mm walls it was 1.5 and 0.9, so these two cards use 4 and 4.
  Bumper ends: frame-width 10, rear mid-width 10, low guard 7. The front mid-width plate could not be worked out, but has the same section as the rear one. The low guard's tubes are 6 mm because 4.5 came out near 1 by hand calculation.
  Not test-printed.
- **Tests**: new `browser:style-cards`; `flatbed:styledefaults` builds the plain decks on every frame preset.

## v0.62.0: quicker on slower computers, and a smaller page

No part changes: every part keeps its bytes and its set tag, and the page looks the same.

- **Tabs open and edits land sooner.** Naming the controls for screen readers searched the whole page once for every control, on every tab
  and every edit. It now looks the labels up once (`names()` in `src/shell/unify.js`). Don't read `el.labels` in a loop.
- **Rear bumper**: the departure angle skips the points that can't change it. **Sliders** and the print check weld their meshes on whole
  numbers instead of text. The results are identical (`tests/speed-same-answer.js` compares them with the old way).
- **3D view**: a dimension label is measured when its text, the window, the fonts or the theme changes, not in every frame.
- **The page is about a fifth smaller** (6.09 to 4.81 MB before v0.60.0 and v0.61.0). `tools/page-slim.js` takes the comments and spare
  spaces out of the built page, and `build-integrity` checks that the code that is left is the same program. The full page is `fullPage()` in
  `build.js`: read that in a test that looks for source comments. Names are not shortened, because the Flatbed uses function names.
- **Photos** are AVIF files, 40% smaller at the same look. `tools/image-meta.js` checks them for metadata like the others.
- **Fonts are inside the page**, so it no longer asks a font service for them. Only the lettering of the Plate tab still does.
- **New tests**: `speed-same-answer` and `browser:speed-guard`, which counts the slow lookups instead of timing them. `build-integrity`
  prints what the page's size is made of.

## v0.61.0: screw hinges for the dump doors and stake gates

New dump and stake bodies hang their rear doors on short screws. A design saved before keeps its filament pins, its STL bytes and its set tag.

- **Door hinges / Gate hinges**: *M2 screws* (the start value of the Landscape dump, Dump + toolboxes and Stake body cards), *M2.5 screws* or
  *1.75 mm filament* as before. Two screws per door, 10 mm long, or 8 where a low side leaves no room for 10. Lower still, the doors hang on
  filament and a message says so.
- **How it goes together**: the lower screw goes up into the body or rear post before that goes on the deck, and its tip is the pivot. The door
  drops over the tip and the upper screw goes in from above, with its head below the door's top edge. Without that screw the door lifts off.
- **Strength**: the door's hinge barrel runs almost its whole height, and the dump body has a post inside each rear corner that carries the hinges.
  Estimates in PLA: 4.4 with 10 N on the free edge of a door at its stop, and 3.2 for the body with 10 N down on an open door.
- The screws are on the parts list, and the door and the part it hangs on have to be printed with the same setting.
- **Tests**: `flatbed:doorscrews` is new; `flatbed:dumpdoor` and `flatbed:stakeside` check the doors on screws and on filament.

## v0.60.0: toolboxes on the Accessories tab

A new accessory. Every other part keeps its bytes, and every design keeps its tags.

- **Toolbox** (Bed gear): the Flatbed tab's crossbox, low-side box and underbody box as parts of their own. At 1/10 they are the size
  *+ Add* gives them on a bed.
- **Top surface**: diamond plate, wood planks or smooth, as on the flatbed's deck. The planks are their own color in the 3MF.
- **Front**: latches, door panels or plain. **Hinge** along the back is optional; it stands out 1 mm so it shows.
- **Hollow with lift-off lid**: an open box, and a lid on a plug lip. A crossbox and its lid lie side by side on a 256 mm plate.
- The details are in printed mm at every scale, as on the flatbed. A box too small for one goes without it, and a note says so.
- **Tests**: the `accessory` suite has a `toolbox` section.
- **Not test-printed yet.**

## v0.59.0: the slider's height without its lip

Display only: every part keeps its bytes and its set tag.

- **Sliders**: a slider with a lip shows a second height on the 3D view, labelled *no lip*, and a **Height without lip** tile beside
  **Size**. An end wall and end tab are left out of it too, and the tile names what was left out. Like Size, it is measured on the built
  slider as it sits on the truck, so it includes the frame tab and the pitch. It is hidden when it would match the full height.
- **A lip on the right slider only**: the height is now measured on that slider. It used to come from the left one, so it missed the lip.
- **Copy dimensions (CSV)** has the new row.
- **Tests**: `browser:slider-nolip` compares the number with the same slider built without the rim.

## v0.58.0: clear under the front of the flatbed's deck, and closed rail slots at the rear

The deck changes on between-rail tabs with a rear skirt or a whole tube bumper (the slots), and side skirts change where **Clear under the deck
front** was on. Every design keeps its set tag.

- **Clear under the deck front** (Frame & mounts) and its length are in Basic now. Switched on from its starting values it clears the whole
  width and the front wall, so nothing hangs under the front of the deck except the screw tabs or saddles. Advanced still has the narrower choices.
- **Side skirts** end where the cleared area starts. They used to run on to the deck front with a gap above them and nothing to glue to. A message says when the area takes a whole skirt.
- **Plate thickness**: a warning with a *Use a 7 mm plate* button when the front is cleared and the plate is thinner. Estimate on a 150 mm deck
  in PLA with 3 kg on a front corner: safety factor 1.9 with the frame, 0.8 to 1.1 without it at 3 mm, 2.3 without it at 7 mm.
- **Rail slots in the rear wall** are closed when a rear skirt or a whole tube bumper stands right behind them. No rail could pass there, so
  they were only holes. A note says where the frame rails have to end. Behind a rear skirt the bumper gets no gaps for the rails either.
  With neither, or with a tube bumper built around the rails (**Rails run past the bed**), the slots stay open.
- **Tests**: `flatbed:frameclear` checks where the skirts end, the plate warning and the slots. `flatbed:skirtgaps` no longer skips the slots.
- **Not test-printed yet.**

## v0.57.0: a plain dump body

Only what the dump card starts with changes. Saved designs and links give the same bytes and keep their set tag.

- **Landscape dump** starts without the cab shield and the underbody toolboxes. Sides, wheel tubs, rear doors and bumper are the same.
- **Dump + toolboxes** is a new card with what Landscape dump started with before: the cab shield and a pair of underbody toolboxes. The
  strip marks it when a dump body has either, so picking Landscape dump takes them off.
- Picking any body style now sets the cab shield to that style's own start value, as it does the toolboxes.
- **Tests**: `flatbed:styledefaults` 2c, and both dump cards in `flatbed:railtabs`.

## v0.56.0: flatbeds sit on between-rail tabs

New flatbeds change. Saved designs and links open on the mount they were saved with and keep their set tag; their parts change only
in the two toolbox and skirt cases below.

- **Mount style** starts as **Between-rail tabs** on every body style and chassis preset (it was Rail saddles). The deck sits on the rail
  tops, 11 mm lower than before. A design with no mount style in it still opens on saddles.
- What the lower deck costs: the rear skirt of the **Skirted hauler** and **Open deck** is only 6 mm deep, so it has no lights or
  plate and the side steps go; mud flaps still need saddles. The app says so for each.
- **Rails run past the bed** (`tab.through`, on for new designs, off for older ones): the step bumper now hangs at rail height, so it gets
  a slot for each rail, its weld beads stop beside them, and the plate bracket hangs between the rails.
  The tube bumper is built in pieces around the rails. A plate wider than the gap says so and offers the width that fits.
- Changing from a tab frame to another chassis clears that frame's rail-top reliefs.
- **Skirt toolboxes** on a high deck with between-rail tabs ran 3.4 mm into the outboard rail locators. They now go round them.
  Underbody toolboxes start outside the locators too.
- **Shallow rear skirts** (about 4 mm) next to a deeper side skirt no longer get a corner angle that left a nick with a strip under it.
- **Tests**: `flatbed:railtabs`; the suites that compare with older recordings start from `tests/flatbed/oldmount.mjs`.

## v0.55.0: find a setting

No part changes: every design gives the same bytes and keeps its set tag.

- **Every tab**: a search box at the top of the panel (`src/shell/search.js`, `search.css`). Type part of a name, a section, a group
  or a choice in a drop-down, and Enter or a click goes to the setting. `/` goes to the box. The list is read from the panel
  itself, so a new setting is found without being registered.
- Closed sections open, and Advanced settings switch the app to Advanced and say so. A setting that another one hides names the
  change that shows it, and picking it goes to that switch without pressing it. The Flatbed works this out from its rows' own rules
  (`gateOf` in `flatbed-ui.js`); the other tabs have a table in `search.js`.
- **Tests**: `browser:settings-search` goes to every setting on every tab in Basic and Advanced, and makes each named change.

## v0.54.0: no more holes above the flatbed's skirt

Designs change only where they had one of these holes or clashes. Every design keeps its set tag.

- **Tapered rear skirt corners** cut the deck frame open right above a skirt, about 10 mm long and 7 mm high on each side. It is on by
  default on the **Open deck** card. With skirts on, the deck corners now stay square and the skirt keeps its own angled corners.
  Beds without skirts are the same as before.
- **Separate and lap-jointed rear corners**: the rear skirt's glue tab ran into the side skirt's strap, tab or box by up to 1.6 mm, so the
  pieces could not sit flush. The rear tab now stops short of them. Only the rear skirt changes.
- **Rear skirt lower than boxed side skirts**: the side skirt's corner angle no longer cuts a slot through the rear panel.
- **Side skirts lower than the rear, with a short return** (lap-jointed corners, or a wheel arch close to the rear): the corner angle is
  steeper, so no strip hangs below a hole.
- **Tests**: `flatbed:skirtgaps` looks at each outer face of a bed for openings, on fixed designs and 40 random ones.
  `flatbed:skirtfit` now also checks the skirt pieces against each other.
- **Not test-printed yet.**

## v0.53.0: the two-angle quick build starts from the printed slider

Saved designs give the same bytes and keep their set tag. Only what the quick build fills in has changed.

- **Quick build** *Cab-only slider, two-angle sides* opens as the slider that was printed and fitted: the Match skid mount when a skid is
  set, Slider height 12 mm, and 3.3 mm screw holes with 6.2 mm head recesses. Length, width, angles and lip were already the same. The printed
  slider's strap slots are left out: beside the lip they cut its estimated strength from 2.0 to 0.6.
- **Slider height** moves clear when 12 mm would put the plate over the skid's screw heads. The width still follows the frame (34.5 mm on 83 mm).
- **Change the bottom only** keeps the flat face, and the body on it, at the same height over the skid where it can, and says so when it can't.
  The shaped bottom could end up too high for its frame bolts when a Slider height was set.
- **Tests**: `browser:slider-two-angle` sections 2 and 7.

## v0.52.1: a photo of the comp cab slider

No part changes: every design gives the same bytes and keeps its set tag.

- **Guide, Printed parts**: a photo of a printed cab slider with the two-angle edge, first under *Sliders*.
- **`tools/photo-clean.py`**: `hide` blurs lettering inside an outline, and an entry can set its own `maxEdge`. The blur grows with
  the area it covers, and a photo that fails the metadata check is no longer written.
- **Not test-printed yet**: the shaped bottom and the inboard cuts from v0.52.0. The two-angle slider itself has been printed and fits its cab.

## v0.52.0: inboard cuts on the two-angle slider, and a shaped bottom for the cab sliders

Older designs give the same bytes and keep their set tag, apart from two-angle designs with an inboard Through cut over the frame tab or a
bolt (see below) and designs whose mesh had open edges beside a bolt.

- **Inboard edge cuts** work with *Two-angle edge*. A cut leaves the edge whole beside each frame screw, and the standoff tab is left out
  where the edge is cut, so nothing floats. With Match skid the whole tab stays on the edge.
- **+ Add cut** starts on the inboard side while *Two-angle edge* is on, in the longest stretch between the screws.
- **Change the bottom only** (Sliders, *Presets*): puts the through-body mount's shaped underside, or the flat plate with its frame tab, on
  the slider in use. The outline, cuts, lip, end wall and end tab stay. The screws keep their places along the slider.
- **Message** when the cuts leave less than 50 mm of standoff tab on a flat plate.
- **Fixed**: a through-body bolt beside a slanted edge could leave open edges in the mesh.
- **Tests**: `slider-two-angle` sections 7 to 9 and `browser:slider-two-angle` section 7.

## v0.51.0: no more grip grooves on the sliders

Changes only sliders that had *Grip grooves in the rock face* turned on (off by default since v0.40.0). Every other part gives the same
bytes and keeps its set ID.

- **Grip grooves** are removed: the switch, the geometry and the guide text. The rock face is there to slide off a rock, so it stays smooth.
- **Pockets in the top face** stay, with the same bytes as before.
- A design saved with grip grooves opens as the same slider without them.
- **Tests**: `slider-relief` now checks that pockets leave the rock face as it was (0.05 mm at most, on every shape and mount).

## v0.50.0: a two-angle slider edge and taller lips

Every new setting is off by default. Older designs give the same bytes and keep their set tag.

- **Two-angle edge** (Sliders, *Body fitment shaping*): the outboard edge is two straight parts with one bend. Set the rear angle, the front
  angle and the bend's distance from the front. Length and Width stay the user's own numbers. It takes the place of outboard Through cuts
  while it is on; they come back when it is off.
- **Quick build** *Cab-only slider, two-angle sides*: a flat plate with a lip, a smooth rock face and a ramp at each end.
- **Auto lip thickness**: 2.5 mm up to 7 mm high, 5 mm at 20. It grows inward. **Centre the end tab** keeps the tab centred when the width changes.
- **Handles** for the lip height and the bend. Dragging the front end keeps the bend where it is on the truck.
- **Messages** for a front end under 18 mm wide, a wide plate on a thin tab, and a two-angle slider's lip too thin for its height.
- **Tests**: `slider-two-angle` and `browser:slider-two-angle`.

## v0.49.1: a photo of a printed stake body

Changes no part: every STL has the same bytes as in v0.49.0.

- **Guide, Printed parts**: a photo of a printed stake body, before its rear gates go on.
- **`tools/photo-clean.py`**: a photo's entry can list background boxes to clear of dust specks (`dust`) and brighten the shadows (`lift`).
  Both are off unless asked for.

## v0.49.0: thicker dump body doors

Changes only the dump body's two rear doors. Every other part gives the same bytes, and saved designs keep their set ID.

- **Rear doors**: 4 mm thick (was 1.6). The cab side is now flat, level with the hinge knuckles, and lies on the plate; the door used to
  rest on its round knuckles and needed supports. More thickness goes to the rear.
- **Door thickness** (2 to 8 mm), under *Dump body* when the rear is *Barn doors*. It counts in the set ID only when typed.
- With a short rear overhang the wheel tubs reach into the doors and used to leave a thin edge or a loose bit. A door now starts above the
  tub, and a message says so.
- The hinge has not moved: new doors hang on a dump body already printed.
- **Tests**: `flatbed:dumpdoor` checks the doors' thickness, flat side, tub clearance and swing.

## v0.48.0: thicker stake body gates

Changes only the stake body's two rear gates. Every other part gives the same bytes, and saved designs keep their set ID.

- **Rear gates**: 4 mm thick (was 1.6) with 5 mm uprights (were 3). Beside the hinge notches the upright was only 0.6 mm wide; it now
  keeps its full width there. The slivers above and below the hinge are gone.
- **Prints flat**: the gate used to rest on its round hinge knuckles with the panel 1.4 mm above the plate, so it needed supports. Its cab
  side is now flat and lies on the plate, knuckles included.
- **Gate thickness** (2 to 8 mm) and **Gate upright width** (3 to 15 mm), under *Stake body* when the rear is *Swing gates*. They count
  in the set ID only when typed. A gate stops short of a wheel tub or a bed cage's foot, and a message gives the thickness it was held to.
- The hinge has not moved: new gates hang on rear posts already printed, and they swing as far as before.
- **Tests**: `flatbed:stakeside` section 8 checks the gates' thickness, uprights, flat side, hinge and swing.

## v0.47.0: flatbeds on the rails, and bed sizes

`Flatbed_On_Rails_and_Bed_Sizes_Spec.md`. Saved designs and the other cards keep their settings and tags.

- **Open deck** starts low, on the frame rails, with cut-outs around the tires (deck top 76 instead of 151 on the 313). It was the only
  card that rode above the tires. *Clear the tires (high)* is still there. The card's tag changes.
- **Bed size**, under the body styles: crawler beds 160 × 130 and 160 × 157, a 7 ft bed (213 × 213) and a 7 ft service body (203 × 201).
  A line shows the full-scale size, where the bed ends and the departure angle. Nothing new is stored in the design.
- **Rear bumper**: its Auto width narrows where the tire would hit it (a 7 ft bed on the Tab frame 73 was 2.0 mm into the tire).
- **Step bumper on between-rail tabs**: its ends rise to deck height and the wall behind them is 5 mm thick. A small gain: the
  estimated safety factor with 3 kg on one end goes from 0.78 to 0.86, and the two screws a side set the limit. Changes saved tab frame designs.
- **Wheel tubs**: a tub roof that would pass within half the clearance gap of the tire is lifted to the full gap (160 × 130 on the
  Tab frame 73 passed at 1.9 mm). Only designs that already showed a tire warning change.
- **Side rail**: it stops 0.5 mm behind the headache rack's bolt tabs. It used to run 9.5 mm through them, so the rack couldn't sit flat
  (Open deck, Skirted, and saved designs with a side rail and a bolted rack).
- **Service body** on between-rail tabs no longer reports hitting saddles that aren't there.
- **Tests**: `flatbed:styledefaults` checks that every card on every chassis preset sits on the rails, and every bed size is clean.

## v0.46.0: lips stay attached over a Relief cut

Changes only sliders with a *Relief* cut (Body fitment shaping) under a lip, end wall or end tab. Every other slider gives the same
bytes, and no tag, link or file name changes.

- **Loose lip**: a Relief cut pockets the flat face right up to the edge, but the lip's foot stopped 1.2 mm below that face, so over a
  deeper relief the lip hung in the air and could print as a separate piece. The foot now goes 1.2 mm below the pocket's floor. The end wall
  and an end tab without a wall had the same fault. This was so in every earlier version.
- **Too deep to hold it**: where a relief leaves under 1 mm of slider, that stretch of lip (or the end wall) is left out, and a message
  says so.
- **Tests**: `slider-lip-relief` reads the built part and fails on any gap under a lip, end wall or end tab.

## v0.45.0: the slicer does the splitting

No part is cut to fit the printer's bed any more. Only the Flatbed tab did that. A design whose parts all fitted the bed gives the
same files as before, except as noted for the rear skirt. One that was cut now exports each part whole, under the same set ID and
without the `_1of2` in its file names.

- **Flatbed**: decks, skirts, service modules, dump bodies, racks and cages export whole at any size. *Auto-split* and *Split joints*
  are gone, with the dowel holes they put in the deck's sills. Older designs still open, and those two settings do nothing.
- **Larger than the bed**: an info note lists the parts. It used to block the export when a part couldn't be split.
- **Rear skirt**: *Wrap around the corners* no longer falls back to a lap joint because of the bed size. *Longest wrapped return*
  still applies.
- **3MF and Print plate**: a part larger than the bed gets a plate to itself, and the plates after it move over to make room.
- **Tests**: `flatbed:nosplit` is new. The recorded cut decks were re-recorded whole, and match v0.43.1 with *Auto-split* off.

## v0.44.0: the stake body locks together, with a front panel

Reprint the stake sides and the rear posts together, and print the new front panel. The deck, the gates and the tags stay the same,
except on a stake body with a flat deck (see below).

- **Front panel**: with the headache rack off, a flat slatted panel joins the two sides at the cab end. Its ends drop into channels
  on the front stakes, and four M2 x 10 screws lock it. *Front* set to *Open* leaves it out. A crossbox, a cage or a wheel tub at the
  front of the deck leaves no room for it, and the tab says so.
- **Rear corners**: the slats carry tongues that drop into a groove in each rear post, so a side can't pull off or slide. The lowest
  slat that reaches the post takes one M2 x 6 screw, which stops the side lifting. The gates still come off with their hinge pins.
- **Sides are never cut for the bed**: a one-piece side exports whole at any length, with a note when it is longer than the bed.
  The slicer does the cutting. A side up to 6 mm too long still gives up a little at its ends to fit, where its ends are free.
- **Flat deck**: *Raised side rail* on *Auto* stays off a stake body. It ran through the sides, posts and gates.
- **Tests**: `flatbed:stakeside` moves the parts against each other to check that nothing overlaps, that each joint holds, and that
  every part goes on from above.

## v0.43.1: stake body sides without gaps or loose bits

Changes the stake body's sides and rear posts, so reprint those together. The deck, the gates, the settings and the tags stay the
same (a design with almost square deck corners can get its last stake pocket under 1 mm further forward).

- **Loose bits**: *Sections* left short ends of slat behind the wheel that no stake held, so they printed as separate pieces. They are
  left out now, and a tub taller than the side always starts a new section.
- **Gaps**: sections meet edge to edge (0.4 mm) instead of stopping at their end stakes, over the wheel too. In both kinds of side the
  slats run to the deck's rear edge. An end left bare by the stake spacing gets one more stake, which stands on the deck without a
  pocket and so suits a deck already printed.
- **Rear corners**: with *Swing gates*, the slats lap the rear posts, and two M2 screws a side tie them together. All of it still
  prints as separate parts, and the gates lift off when their hinge pins are pulled. If the posts stand between the wheel tubs, a
  message says the sides can't reach them.
- **Tests**: `flatbed:stakeside` checks Sections as well, with two designs that showed the faults.

## v0.43.0: link lengths from kit manuals

`Manuals_Findings_and_Improvements_Spec.md`, items 1, 2, 3 and 5. The lengths were measured on full-size drawings in eleven kits'
manuals. Older designs open with the same numbers, tags and files, except that a build sheet's text gains two lines.

- **Link geometry, example truck**: lowers 118 front and 136 rear, uppers 108 and 130 (they were 106 and 88, the same at both ends).
  The frame mounts are 38.5 apart, so the links reach the skid; before, they stopped 93 apart. Shocks start on the 90 size (67 to 90)
  and the upper shock mount is 8.5 lower to suit. A 90 shock allows about 22 degrees of flex per axle here, so *Flex you need* starts at
  20 (was 40). Mount heights and widths are still only plausible.
- **Lower links and the skid**: a new line compares the lowers' frame mounts with the Skid tab's link bolts, and flags more than 2 mm.
  An older design can now show it.
- **Wheelbase preset**, and *Use the Front bumper tab's wheelbase*: only the rear links change length. Typing a wheelbase leaves the
  links alone.
- **Send to Suspension links**: opens that tab with one link's length, less a typed rod-end allowance at each end. It starts at 19.6,
  measured on one M4 rod end.
- **Suspension links**: *Define by* has *Centre to centre*, worked out along the bends. The two new settings are stored only when used.
- The wheelbase button on the Link geometry tab now wakes up after a typed wheelbase; it used to stay greyed out.
- **Tests**: `browser:link-lengths` is new. The older suites keep the earlier example truck (`oldLinksFresh`).

## v0.42.0: set the bumper's angle at the mount

`Bumper_Mount_Angle_Spec.md`, built on v0.41.0. For chassis rails whose bolt holes run downhill toward the bumper. With slope, aim
and lift at 0, every file, name and tag is the same as before.

- **Mount plate, both bumper tabs**: *Rail slopes down by* and *Aim the bumper* (together up to 20° either way), and *Correct it with*:
  *Taller tab* (a level, taller rail arm with the bolt points at different heights; *Raise the bumper by* adds up to 8 mm), *Turned
  arm*, *Bumper bores* (the plate file doesn't change, the body does) or *By hand* (a height per rail point, an angle for the bores).
- A helper works out the slope from two bolts. A line says what the settings give and what to reprint.
- **Fine adjust slot at B2**: ±5°, off by default, for a bumper held by B1 and B2. The parts list adds two washers.
- **Forward skid rails**: a hole pattern for their four stepped front holes.
- **Views**: the rail is drawn at its slope and the bumper at its real aim, on the tab, the Assembly and in the departure angle. The rail
  bolts stay put on the truck and the bumper moves.
- **Files**: `ta8` taller tab 8°, `ta8u5` also raised 5, `aa8` turned arm and `fa5` fine adjust on the plates' name; `ba8` on the bumper's. SVG
  and DXF carry the sloped and curved slots. The parts list and `bumper.json` carry the angle.
- *Copy from the front* and importing the other end's file leave the angle settings alone. Quick builds keep them.
- **Code**: `src/bumper/bumper-angle.js` is new. `bumper-core.js` and `plate2d.js` are untouched.
- **Tests**: `bumper-angle` and `browser:bumper-angle` are new.

## v0.41.0: bumpers and shocks from measured chassis rails

`Rail_Measurements_and_Presets_Spec.md`, built on v0.40.0. Two sets of rails were measured from photos (about 0.3 mm between nearby
holes, 1 mm end to end). Older designs open with the same placement, files and tags.

- **Bumper placement**: *Rails* on the Front bumper tab places both bumpers from where the rails hold their bolts. Standard (tab
  frame 73): 38 above and 185 ahead of the skid's bolts, 43 and 197 at the rear. Forward skid rails: 31 / 170 and 31 / 228. The
  reach is worked out and shown. A fresh page uses the standard set and stores it, so its tag is new. No part changes.
- Two typed settings: *Rail bolts above the skid's bolts* (each end) and *Skid ahead of the wheelbase's middle* (one for the truck).
  Blank and 0 place the bumper as before. Those heights were about 10 mm above the skid's bolts, not level with them as the
  spec had it, so a typed 0 is not the same as blank.
- **Rear departure angle**: uses the worked-out reach. Until its slot height is typed it is estimated as 43 + 6 + the rails' rise
  (92 on the standard set), and the box shows that in grey. The readout says *estimate* until the slot height and the skid's position are typed.
- A change of wheelbase on the Front bumper tab now moves the rear bumper at once; it used to wait for the rear's next rebuild.
- **Round rail holes**: patterns for 2 holes 8 apart and 4 holes 8.4 apart. The slot stays the default. The stepped front holes
  of the forward skid rails wait for the mount angle work.
- **Flatbed, Tab frame 73**: rail height 12 (was 26), tower top 31 above the rail (was 25), and a picker for the nine shock holes,
  placed from the front bed tab hole. The 71 frames keep 26, with a note that it is doubtful.
- **Assembly**: a note when the Flatbed's rail top and the bumpers' rails differ by more than 10 mm in height.
- **Tests**: `browser:rail-presets` is new.

## v0.40.0: pockets and grip grooves for the sliders

`Slider_Underside_and_Drag_Spec.md` part C, built on v0.39.0. Both are off by default: a design without them gives the same STL
bytes, file name and tag.

- **Pockets** in the slider's flat face: skin 3 mm (2 at least), rib 2.4, border 6, longest side 30. They are laid out round
  the bolts, holes, strap slots, edge cuts, tab, gussets, lip and end wall as built, and each floor keeps the skin at its thinnest spot.
- The side of a pocket that has to be bridged is 14 mm at most. The spec took the flat face to be on the bed; most slider files
  lie on the frame side, so there the short side runs along the slider.
- An estimate of the plastic added or saved, for the infill typed in. That box is not part of the design's tag. It puts the
  break-even near 20 to 30 % infill, lower than the spec's 40 %, because an open pocket also leaves out a skin on the top face.
- **Grip grooves** along the rock face: 2 wide, 0.8 deep, 6 apart, edges broken by 0.4, on the frame-side third of the level run.
  They run out by themselves where the ramps rise.
- A slider with either one shows its outline while a handle is dragged, then builds.
- **Tests**: `slider-relief` and `browser:slider-relief` are new.

## v0.39.0: undo, redo and drag handles

`Slider_Underside_and_Drag_Spec.md` part B, built on v0.38.0. No part, file name or tag changes: the same settings give the same
STL bytes.

- **Undo and Redo** in the header, on every tab: the last 50 changes, with Ctrl+Z and Ctrl+Y (or Ctrl+Shift+Z). While typing in a
  box those keys keep undoing the typing. One drag is one step, and so is quick typing in one box. Reset, presets, quick
  builds, fixes and imports go through the same list; the message line's *Undo* link does the same thing.
- An undo only rebuilds the tabs it changes, and opens the tab the change was made on. The open sections, Basic / Advanced and
  the Assembly's display ticks stay as they are. The list is kept in memory only: never in a link, a file or the browser.
- **Handles** on the Sliders tab's 3D view, with a switch beside Dimensions: both ends, width, height, position along the
  skid, pitch, edge slope or side angle, tips, ramps, ridge rounding and the slider's own holes. Whole steps, Shift for fine ones,
  Esc cancels. They write to the panel's own boxes, so the limits are the same.
- Dragging one end keeps the other where it is: the skid position is written with the length, and the slider's own holes, lip
  zones and cut-outs keep their place on the truck.
- Holes that come from the skid are shown locked and say why. A through-body slider shows its outline while dragging and builds on a pause.
- Keyboard: Tab to a handle, arrow keys to move it. Each is read out with its name and value.
- **Tests**: `browser:undo-history` and `browser:slider-handles` are new.

## v0.38.0: sliders that slide off the rock

`Slider_Underside_and_Drag_Spec.md` part A (D1a, D2a), built on v0.37.0.

- **Sliders, Edge slope** (0 to 15°): a straight slope under the whole width, with the S-curve scaled into what is left, so the
  outer strip is no longer level. The outboard edge stays straight and the inboard thickness stays the total depth.
- **Sliders, Flat run between two ramps**: the full depth held along the middle, with a front and a rear ramp of their own length.
- **Sliders, Flat-sided**: a flat side at a set angle and two flat ramps. The outboard edge keeps its full thickness end to end.
  Through-body pads come back only where a bolt is short of wall.
- **A fresh slider changes**: 14 mm deep (was 12), an 8° edge slope and a 1.5 mm edge chamfer, so it has a new tag. The bottom
  stays within about half a millimetre and the top rises 1.5 mm. Reset and the 1/10 trail preset give the same. Every saved design, link and file keeps
  its parts and tag; quick builds keep their shape.
- New read-out: the sideways slope, the friction up to which a stopped truck slides off unaided, and how much of the width is
  under 8°. *Toward rocks* now says that it pushes the truck into the rock.
- **Fixed**: "thinnest" and *Section lines* read the settings and missed the outboard tip corners. They now measure the shape
  (the earlier fresh slider said 4.0 mm; its tip corners are 1.45 mm).
- *Body corner radius* is greyed with the new shapes. On a slider with the taper underneath it had next to no effect, and on a
  level tip it would cut a step.
- Copy the skid's bottom, Top and Fit slider shape to skid are off while the underside is flat-sided or has a flat run.
- **Tests**: `slider-underside` and `browser:slider-underside` are new. The older browser suites open the page with the earlier
  fresh slider.

## v0.37.0: one-piece stake sides

`Stake_Body_One_Piece_Sides_Spec.md` (D1-D4 as recommended), built on v0.36.1.

- **Flatbed, stake body**: a new **Sides** choice. *One piece* builds each side as one part whose slats run over the wheel, with no gap;
  *Sections* is what the app built before. The Stake body card starts with One piece, so clicking it gives different parts and
  a new tag. Every saved design, link and file opens as Sections with the same parts and tag.
- A slat the wheel tub would leave under 2 mm tall is opened there, and a bit of slat no stake holds is left out. A bed with
  room behind the wheel gets a stake there. Over a flat deck's wheel cut-out the slats clear the tire's sweep. With swing gates the slats stop short of the gate post.
- A side just too long for the bed gives up part of the 2 mm its slats stick out past the end stakes. A longer one prints as two
  halves that meet in the middle of a stake, in a pocket when the bed reaches one. Sides too low to pass over the wheel are built as sections, and the tab gives the height needed.
- **Tests**: `flatbed:stakeside` is new.

## v0.36.1: flatbed body styles start from saved designs

`Flatbed_Body_Defaults_and_Standoff_Spec.md` (D1-D5 as recommended, 75 mm overhang), built on v0.36.0.

- **Flatbed, body style cards**: Service body, Skirted hauler, Stake body and Landscape dump now give four saved designs exactly.
  Three settings differ from before: the rear overhang is 75 mm (was 40), the service body has no ladder rack, and the skirted
  hauler's flat deck is low with notched edges (it cleared the tires, 75 mm higher). So clicking one of these cards gives
  different parts and a new tag. On a 256 mm bed the service, stake and dump decks now print in two pieces.
- A card sets the rear overhang only when it is 40 or 75, the two values the cards use. Any other one was typed, or came with a
  build, and stays.
- Flatbed, Open deck, the fresh page and every saved design, link and file keep their parts and tags.
- **Standoffs**: *Use the Skid tab's width* copies the skid's rail-to-rail width into Length, with Undo. The chamfer, blind bore
  and counterbore lists say "Bottom end" (they said "Z=0", which is a long part's side when it lies down).
- **Fixed on the way**: opening a standoff design, Undo and Reset no longer cut a blind bore to the previous part's length.
- On the tab-frame chassis the skirted hauler's low deck leaves a 6 mm rear skirt: no room for the tail lights, the licence plate
  or the side steps. The tab says so; *Flat deck height: Clear the tires* brings them back.
- **Tests**: `flatbed:styledefaults` is new (the four saved designs are its fixture). `flatbed:svcgate`, `flatbed:drawsvg` and
  `browser:flatbed-tab` still compare with the older pages, with the old or the new values set on both sides.

## v0.36.0: parts that print right

`Next_Level_Roadmap_Spec.md` Release 1 (R1.1-R1.6), with `Headache_Rack_Prints_Flat_Spec.md` and
`Standoff_Prints_On_Its_Side_Spec.md` (every D as recommended), built on v0.35.1.

**These exports change.** Everything else keeps its bytes, and every saved design keeps its set tag or tab tag.

- **Flatbed, separate headache rack**: slats, mesh, perforated sheet, solid panel and ladder bars sit flush with the rack's
  front face, which is the face on the bed (they started 2.0 to 4.2 mm up). A leaning rack is turned by its lean so that face
  lies flat ("faceDown, tilted 12°" in the print list). Pegs and the screw line stay where they were, so a new rack fits a
  deck that is already printed. New checks: a foot too shallow for the wall behind the bars, and bars built into the deck that bridge.
- **Flatbed, plate bracket**: exported on its glue flange (it was on edge, the wrong way up). Same shape, except that with weld beads
  on it now gets the bead in its corner, which faces up when it prints.
- **Standoffs over 40 mm and at least 5 times as long as they are wide** are exported on their side, with `_side` in the file name.
  Hex, square and the other flat-sided ones only turn. Round ones get a flat to lie on, cut no deeper than leaves a 1.6 mm wall.
  **Print position** (Auto / Standing / On its side) brings the old file back. `standoff-core.js` is untouched.
- **Battery tray with a floor height above the rail**: the bosses are no longer part of the tray. The floor lies on the bed and one
  spacer per floor hole is laid beside it in the same STL. The 3D view still shows it assembled.
- **Fresh sliders**: the M3 counterbore in a bolt tab is as deep as leaves 3 mm under the head, between 1.2 and 3.4 mm (`tabCbDepth` in
  `link.js`): 2.0 in the default 5 mm tab (was 3.4, which left 1.6). It follows the tab's thickness until you type a
  depth. So the fresh slider's set tag changes. A saved design keeps its depth, and a line says so when under 2.5 mm is left.

Also:

- **Status chip**: "Ready, needs supports" when the file on the bed has a floor or a span that slicers can't bridge
  (`src/shell/supports.js`, measured on the exported mesh). Bumpers, Accessories, Body mounts and Flatbed use it. Those tabs hid
  these messages since v0.7.0 and said "Ready to print".
- **Publish check**: a second, longer list of names to keep out, each entry a quick hash confirmed by SHA-256, so a long list never
  stops a build by chance. It also reports, without failing, capitalised words that aren't in `tools/proper-nouns.txt`.
- **Tests**: `flatbed:rackflat`, `standoff-side`, `publish-check` and `browser:prints-right` are new. `browser:print-check` now opens today's fresh defaults and
  records what hangs. Re-recorded on purpose: the flatbed baseline for the racks and the rack's weld drawing.

## v0.35.1: skid numbers no longer overlap

- The Skid tab's number tiles under the 3D view share their rows evenly (12 tiles in Advanced = 2 rows of 6, 11 = 6 + 5),
  and each column is at least as wide as its widest value, so long values ("A 7.50 · B 7.00", "M3×30 + M3×40",
  "54.5/29.26") no longer run into the next tile. A third row is used only when two rows can't fit the window.
  Layout only: no change to any part, file or set tag.

## v0.35.0: pocket width at the bolt, no extra play, new header picture

`Skid_Pocket_Width_At_Bolt_Spec.md` (D1-D7 as recommended), built on v0.34.0. A pocket printed for a 7.5 mm rod end at
v0.33.0's 7.8 was far too loose, so the 0.3 mm print clearance goes.

- **Fit is judged at the bolt** (`pocketAtBolt` in skid-core): the pocket's width at the rail / link bolt axis, counting
  angled walls and a 45° lead-in chamfer that reaches past the bolt. A rod end fits when it is no wider than that
  (`POCK_CLEAR` 0). The line under Pocket width reads "At the bolt: 7.50 mm wide · 7.5 rod end fits, no play · 7.0: 0.50
  side play". It is in the warning colour when neither common rod end fits there. Info only, no status warning.
- **Fit 7.0 / Fit 7.5** solve the Pocket width so the width at the bolt is exactly 7.0 / 7.5. With walls angled so far
  that no width can reach it, they set nothing and say to start the flare at the bolt axis.
- **Fresh pockets 7.5** (`DEFAULTS.aPockW/bPockW`, was 7.8), so the fresh skid's set tag changes. Saved designs keep theirs.
- **Pocket at bolt** tile (after Link spacing) and a "pocket width at the bolt axis" row per end in Measurements. The
  flare hint no longer repeats the width at the bolt.
- **Header picture**: a new `media/header-icon.png`, 112 × 56 shown at 56 × 28 (was 104 × 56 at 52 × 28).
- **Held for a later release (on purpose)**: the Links / Gear vehicle-reference work in progress (`src/shell/vehicle-reference.js`
  and its Links and Gear tab edits) is not in this release. It will come in a future one.
- **Tests**: `browser:skid-pocket-screw` covers the width at the bolt (straight, angled walls, chamfer), the Fit
  buttons, the tile and the Measurements row; `browser:header-icon` checks the new size.

## v0.34.0: wheelbase and shock size presets

`Wheelbase_and_Shock_Length_Presets_Spec.md` (D1-D12 as recommended, D10 answered: neither 322 nor 318 is a real truck),
built on v0.33.0.

- **Wheelbase presets** (313, 324, 330 mm, or Typed) on the Front bumper tab (Placement) and the Link geometry tab (Truck,
  Basic and Advanced). Picking one sets the wheelbase with Undo; the select reads Typed when the number matches none. The
  Rear bumper tab still uses the Front bumper's wheelbase, so it has no select.
- **Fresh wheelbase is 313** on the Front bumper (`BP_PLACE.bpWheelbase`, was 322) and Link geometry (`FRESH_WB` in
  geometry-ui.js, was the frozen DEFAULT's 318; geometry-core.js is unchanged). Placement is view-only: no part changes.
- **Shock size** on Link geometry (Shocks, per axle): 70, 80, 90, 95, 100 or 110 mm fills the short / long lengths
  (53/70, 60/80, 67/90, 69/95, 78/100, 77/110: extended eye to eye is the size sold; 90 and 100 from listings, the rest
  estimates). The build sheet names the size when one is picked.
- **Flatbed: 330 long wheelbase** chassis preset. Only the wheelbase is from data; track, tire, travel and rails are the
  313's, and the Measured panel asks for track, rail height and frame top. On Auto the deck is 217 long (200 at 313).
- **Flatbed: Shock size** (Rear shocks, From the shock; Not set by default): an info line says whether that size fits the
  eye to eye from bump to droop, and by how much it doesn't. A check only: never part of the set ID, nothing on the deck
  changes.
- **What changes**: a fresh Front bumper / Link geometry page opens at 313 (the bumper's Assembly position moves 4.5 mm).
  Every saved design, link and file keeps its own numbers; set tags are unchanged.
- Tests: new browser:wb-shock-presets; foldin checks the v0.34.0 marks in the Flatbed kernel, export and shocks module.

## v0.33.0: skid pocket width, transmission screw hint, slider M3 sizes match the skid

`Skid_Pocket_Width_and_Screw_Hint_Spec.md` (D1-D14 as recommended; D5 answered), built on v0.32.0.

- **Link pockets open at 7.8 mm** (`DEFAULTS.aPockW/bPockW`, was 7.4). The two common hollow-ball widths are 7.0 and 7.5;
  a printed gap comes out about 0.1 to 0.2 narrow, so 7.4 pinched a 7.5 ball. 7.8 takes a 7.5 ball, or a 7.0 ball with 0.5
  play. New **Fit 7.0** / **Fit 7.5** buttons set 7.3 / 7.8 (ball + 0.3), and a line under each end's width says which
  rod ends fit (info only, no status warning). Pocket width's tip names the widths.
- **Skid → transmission screws**: the Transmission pattern hint names the M3 length (`transScrewSuggest` in skid-core):
  the grip at each hole (skid thickness less a counterbore's depth, or less where a Ø6.0 flat head sits in the cone) plus
  the thread wanted, **rounded down** so no hole gets more thread than asked (a long screw can reach the gears), with the
  next size up beside it. Tower holes too. A tip when the holes are tap size, a note when the thread is under 3 mm or the
  grip differs by over 1 mm between holes. BOM.txt lists it under SCREWS. It replaces v0.30.0's fixed "M3×10 reaches"
  line, and gives way to the adaptor plate's own line when the plate is on.
- **Thread into the transmission** (`adEngage`) moved out of the adaptor block to the Transmission pattern section. It is
  saved with the plate off too, only when it is off its default, so older set tags stay.
- **Sliders match the skid**: one M3 clearance, Ø3.3, and one socket-head counterbore, 6.2 × 3.4
  (`M3_CLEAR`, `M3_CB` in skid-core). A fresh slider's skid-tab, frame-tab, integrated, bracket and end-tab holes were 3.2
  or 3.4 and its skid-tab counterbore 6.0 × 2.0 (`LINK_DEFAULTS`, the panel, the M3 preset and the 1/10 trail preset).
  The counterbore depth stays capped by the tab's thickness. Exception: the measured LCG 4-slot preset keeps 6.2 × 3.5.
  The skid's dormant counterbore boxes are 6.2 × 3.4 too (were 5.8 × 3).
- **Link bolt tile** names one stock length with the Assembly tab's rule (first stock length 0.5 short of the sum or
  longer), not a range, so the skid tile and the Assembly table agree.
- **What changes**: the fresh page's skid (7.8 pockets) and its set tag; a fresh slider's hole sizes. Every saved design and
  link keeps its own values and rebuilds the same bytes.
- **Tests**: new `browser:skid-pocket-screw` (fit line and buttons, the four recess rows of the screw hint, thread kept
  with the plate off, slider sizes = the skid's, saved designs at 7.4 / 6.5 / 5.8 rebuild the same skid as v0.32.0).

## v0.32.0: photos of printed parts

`Printed_Part_Photos_Spec.md` (D1-D16 as recommended), built on v0.31.1. The Guide has a new **Printed parts** section:
18 photos of parts printed from this page, grouped by tab (Skid, Sliders, Front bumper, Flatbed, Battery tray,
Standoffs, Gears, On the truck). Each tab's own Guide section ends with *Photos of printed ones*, a link to its group.
Click a photo to see it larger: ← → step through them, Esc closes the photo (a second Esc closes the Guide), Tab stays on
its buttons.

- **The photos**: `media/photos/*.webp` (640 px on the long side, WebP quality 75, 841 KB in all) and
  `media/photos/photos.json` (file, tab, caption, alt text, order; the groups; a 1500 KB budget). `build.js` embeds them
  as one `#photoData` JSON block (about +1.1 MB, so the page is now about 5.5 MB) that `src/shell/photos.js` only parses
  the first time the Guide opens, so the page still works offline as one file. The build stops if a `.webp` there isn't
  listed, a photo has no caption or alt text, its tab isn't a group, the photos pass the budget, or a photo holds metadata.
- **Nothing that ties a photo to a place or a person**: the raw phone photos carried GPS, the time taken, the camera,
  maker notes and a gain-map image. `tools/photo-clean.py` (Python + Pillow, run by hand, never by the build) turns each
  upright, converts it to sRGB, blurs and crops from a private crop list, and saves WebP from the pixels alone. The new
  `tools/image-meta.js` walks every block of a WebP, JPEG or PNG to its last byte and lists anything beyond pixel data,
  including data hidden after the image's end and JFIF thumbnails. The one exception is the signed "provided by Claude"
  content credential that Claude's file tool adds when it copies a file to the PC (D16): it passes only if it is that
  credential and carries no EXIF, GPS or thumbnail, and the build leaves it out of the page (`pixelsOnly`). `build.js` runs it on every photo; `tools/publish-check.js` now runs
  it on every image in the public repo, not just its file name; `tests/build-integrity.js` on everything in `media/`.
- **`.gitignore`**: `prints/` (the raw photos and their crop list) never goes out (D1).
- **README**: four of the photos.
- **Tests**: new `browser:photos` (the block is in the page and nothing is drawn before the Guide opens; a group per tab;
  every image decodes, is WebP from the page and has alt text; each tab's link sits in its section and lands on its group;
  the larger view steps, wraps, keeps focus and closes on Esc; every theme). `build-integrity` checks the photo block and
  that nothing in `media/` holds metadata.
- **What doesn't change**: every part. No geometry, file name, set tag or link changes; the photos are only in the Guide.

## v0.31.1: a fresh Battery tray opens with no warnings

`Unslop_Look_and_Words_Spec.md` D13 (copy spec D4 option a), built on v0.31.0. The Battery tray's `DEFAULTS` change from
railSpacing 56 / holeInset 6 to **36 / 7**. Before, the fresh tray opened with *Check 2 warnings*: the 56 mm spacing
was pulled in to 38.6 mm (it can't fit on a 54.8 mm floor with a 6 mm inset), and a boss sat 1.4 mm from the outer edge.
Now the holes sit 36 mm apart, 7 mm in, 2.4 mm of floor outside each boss, and the only check is the info line about the
pack standing proud of the walls.

- **What changes**: the fresh tray's floor-hole positions, so its T-tag, STL, file names and BOM (fresh `Tb65560` → new
  tag). The browser suites that compare the fresh tray with older pages keep the old one: `tests/browser/helpers.js`
  `offline()` sets `window.__rssdOldBatteryFresh`, which `freshState()` reads (like `__rssdKeepFolds`);
  `browser:battery-tray-tab` opens a second page with `{ oldBatteryFresh: false }` and checks the real fresh tray: 36 / 7,
  no warnings or problems, the chip reads *Ready to print*.
- **What doesn't**: every saved tray. Links, design files and set links carry the whole tray state, so they open with
  their own spacing and inset and keep their tag. A link or file that leaves either key out (the standalone generator's, or
  one written by hand) fills it with the old 56 / 6, so it builds as before (code review finding).

## v0.31.0: unslop, the words and the look

From `Unslop_Look_and_Words_Spec.md` (D4 answered: the Reference-only inputs go; the rest at the recommended answers; D16:
D1-D12, D14, D15 here, D13 in v0.31.1), built on v0.30.0. Words, CSS and lint only: the same settings give the same STL
bytes, set tags and file names.

- **D1/D2, dock notes**: one shape on every tab, `Part · main size · main option · hardware`, from the new global
  `dockNote(parts)` in `src/shell/tabkit.js`. No status words, build times, triangle counts or instructions. Flatbed's
  "click a part" moved to its purpose line, Gears' "print chamfered face down" to the purpose line and the Export tip.
- **D3, tips**: 67 long tips rewritten (none over 300 characters now, was 72). Eleven carry `data-guide`, and their full
  text moved to new Guide sections (`g-bumper-style`, `-body`, `-guard`, `-rear`, `-place`, `-holes`, `-rail`,
  `g-slider-height`, `-top`, `-pitch`, `-reinforce`). A pinned tip with `data-guide` shows *More in the Guide*, which opens
  the Guide there (`ui.js` `tipBody`). Guide sub-sections are `h4.gSub`; *What's new* stays the only plain `h4`.
- **D4**: the five Sliders *Reference* inputs (rail spacing, wheelbase, rocker height, front and rear overhang) are a hidden
  block now, with the same ids and values, so links and `readP` are unchanged.
- **D5-D8**: "today's" / "reproduces" tips say what 0 / Off does; the Skid guide's hard-reload line is gone; the doubled
  "Blank = inherit" sentence is out of 8 tips; 105 `mm · step` tails dropped (the meta line already gives range, step, default).
- **D9**: option lists without em dashes or "typical"; vehicle presets read *1/10 trail chassis* and so on.
- **D10**: colour, behaviour, Ø, × between numbers, a space before mm in tips and labels; arrows out of labels.
- **D11**: the tab is *Assembly*; its rows are part names; the bumpers' box reads *Add to the set's ZIP* like every other tab.
- **D12**: Start here covers all 14 tabs; the section catalogues are one line of names plus the 2-3 points that aren't obvious.
- **Em dashes**: about 100 left the on-screen strings in the tabs' `*-ui.js` and HTML (Unify had been swapping them at runtime). Lines that write file text (BOM.txt headers, SVG titles) keep theirs, marked `// file text`, so every export is byte-identical.
- **D14**: README *top right*, the chip's *Check N warnings* / *Fix N problems*, *roll centre*.
- **D15**: the dead Google Fonts `<link>` (Space Grotesk, Saira Semi Condensed, Martian Mono) is gone, and the tab
  stylesheets' `--disp` fallback is Plex Sans; plan captions are one style (sans 11 px, sentence case); the dock's export
  file names show in Advanced only (the Assembly list stays); six Import tips no longer repeat "drop one anywhere".
- **Lint** (`tests/design-lint.js`, DESIGN_SYSTEM.md §Words 9-12): no ` — `, no developer words, Ø / × / mm spacing, no
  doubled sentence, over the tips, the tab HTML's visible text and the `*-ui.js` strings; tips over 160 characters without
  `data-guide` are a per-file ratchet in `tests/design-lint-longtips.json`.
- Left as they were: the rail saddle preset names (tests and its tag read them).

## v0.30.0: inset (counterbored) transmission holes on the skid

From `Skid_Inset_Transmission_Holes_Spec.md` (D1 answered: the skid's own holes; D2-D6 at the recommended answers), built on
v0.29.0. The fresh page, every saved design, set tag, file name and STL are unchanged; only a design that picks
*Counterbore* (or has the adaptor plate on a counterbored skid) gets new results.

- **Belly recess** option renamed *Counterbore (inset, flat bottom)*; its tip and the skid guide say it is the LCG-style inset
  for button / socket heads on any pattern. The value stays `cbore`.
- **D2**: picking Counterbore fills Ø6.2 × 3.5 (the LCG preset's, `CBORE_PICK`) while *Counterbore Ø* / *depth* are still at
  the untouched 5.8 / 3. `DEFAULTS` are unchanged, so the fresh-page set tag is too.
- **Checks for every pattern** (`measure`): the counterbore Ø / depth warnings ran for the LCG preset only.
- **D6, joined counterbores**: two counterbores of the same depth whose recesses overlap, while their through-slots keep two
  line widths of land, are one flat pocket: the land check uses the through-slots and an amber note names the pair.
  Recesses that stop short of each other (a sliver wall under two line widths) stay red, and so do overlapping cones.
  The travel line reports the band where the joined pocket passes too (std4 at Ø6.2 with clearance holes: "max travel
  here 3.75 mm …, and 5 to 6.75 mm with the counterbores joined"). `slotMax()` returns `again: [from, to]`.
- Code review fixes: the mounts JSON names the skid → plate head; the counterbore depth warning and the reach line use the
  built depth (a thin skid caps it at thickness − 0.4), and the reach line shows only when a counterbore is built; the
  adaptor's head seat is capped at the local skid thickness.
- **D5**: amber warning when a slotted hole is under Ø3.1 (an M3 can't slide): use *Clearance Ø3.3*.
- **Screw-reach line** ("an M3×10 … reaches … past the top face") shows whenever Belly recess is Counterbore.
- **Adaptor plate**: `adScrews` takes the counterbore depth under each skid hole (`ctx.headSeat`); a cap screw's length starts
  at the counterbore floor. Before, a counterbored skid got a skid → plate screw ~`cbDepth` too long (M3×12 instead of M3×8
  on a 9.65 skid with a 3.0 plate and 3.5 recess). Panel, measurements and BOM.txt say *button / socket head* then.
- `measure` has its own number formatter (`fT`), so its messages also work in the headless core.
- `package.json` version brought up to date.

## v0.29.0: UX copy and design system

From `UX_Copy_and_Design_System_Spec.md` (D1-D16 at the recommended answers), built on v0.28.0. Words, CSS and tests only:
the same STL / 3MF / ZIP bytes (bar the version in the header), BOM.txt, file names, tags and setIds. D4 (the Battery tray's
two warnings at its defaults) is left for its own release.

- **Battery tray (D3)**: one name each for floor holes, wall holes and floor strap slots; *Long walls (X)* / *End walls (Y)*;
  the plan's sides named in the options. Wall-hole checks name the group and the exact field (*Raise X hole height*); the
  rail-spacing check gives the spacing the holes got (`spacingUsed` from the build, not geometry); the lid check names the
  fix. The dock note is the part summary only (D6). *Export ZIP*, *Export lid STL*. The BOM text is unchanged.
- **Flatbed shocks**: *Gap around the shock*, *Lower eye ahead of / above rear axle*, *Use frame estimate*, the off-deck
  note, aria-labels on the ↺ buttons, *+ Add crossbox* / *+ Add low side*.
  The shock-height hint ("reach z …") keeps its words: it is also a line in BOM.txt's CHECKS.
- **Status chip (D5)**: *Ready to print* / *Check N warnings* / *Fix N problems* (a note-only level keeps *… before printing*).
- **Buttons (D8)**: *Reset heights*, *Reset insets* (the two kept their own tooltips; the Match skid refresh blanked them),
  *+ Add cut-out zone*, *Export mounts (JSON)*, *Export set*, *Back to the preset size*.
- **Spelling (D2)**: centre, colour, tire, cut-out, grey in on-screen words. Keys, CSS, Link geometry's build sheet and
  drawing, and the bumper BOM line keep their text.
- **Legacy tips (D7)**: 160 slider, gear, standoff, link and rail-saddle tips rewritten mechanically: what it does first,
  the range last; no CAPS emphasis, no ` -- `, no "we".
- **Type (D9)**: buttons, tab bar and purpose line 13 px; hole and screw tables 11 px; dock tile values 19 px or 15 px (was 15, 16, 17 or 19): 15 px on Battery tray, Body mounts, Link geometry,
  Assembly, Accessories and both bumpers, where 19 px clips values like 146.8×54.8 at 1366 wide (the bumpers' already did);
  Battery / Body mount units 11 px; Link geometry's report 13 / 19 px.
- **Colour (D10, D11)**: the per-tab active-tab colours, the Heat Tint and Night Draft rules are gone; the plate, rail-saddle
  and body-mount hovers take the accent; the flatbed's sketches use role colours (they stayed dark in Light). One
  `--on-accent` fallback. `--accent` / `--warn` are the names to use, with spacing, radius and hit-size tokens in `:root`.
- **Dead theme code (D14)**: the unused font pairs, the Font setting, motifs and hex "?" marks are gone from themes.js.
- **New: `DESIGN_SYSTEM.md` (D13)** and **`tests/design-lint.js` (D12)** with `tests/design-lint-baseline.json`: per-file
  counts of off-scale sizes, off-palette hexes, legacy fold classes, `!important` and unlabelled inputs may only go down,
  and every tip must lead with what it does.

## v0.28.0: clean-up (code review and simplify pass)

From `Code_Review_and_Simplify_v0.26.0_Spec.md` (D1-D20 at the recommended answers), built on v0.27.0. The parts do not
change: same STL / 3MF / ZIP bytes (bar the version in the header), tags, setIds and design keys. **One file name changes**
(B3, below).

- **B1**: `decodeAny` no longer throws on a stray `%` (e.g. a pasted "100%"); Import link says it isn't a design link.
- **B2**: a Battery tray or folded-tab link pasted into Import link names the tab it loaded (it named the slider).
- **B3 [file names]**: tower-pattern skids mirrored front to back (`patMirF`) now carry `mF` in the pattern token, as every
  other pattern does. Before, they had the same name as the unmirrored part. Nothing else is renamed.
- **R3 (D4)**: the skid's `exportName` is strung together from `exportTokens`, so the two can't drift apart again.
- **R1 (D3)**: `src/bumper/standoff.js` (a second copy of the Standoff core) is gone. `tools/standoff-so.js` wraps
  `src/standoff/standoff-core.js` as `SO.*` for build.js and the bumper test loader (byte-identical body).
- **R2 (D3)**: `src/kernel/earcut.js` and `csg.js` are gone. `tools/kernel-libs.js` makes them from `src/flatbed/earcut.js` /
  `csg.js` for build.js and every headless loader. The kernel's `csg.js` gains the Flatbed's hole labels (`s.cyl`, `tag()`),
  which are not geometry; the accessory, bumper, body mount and foldin suites are unchanged. The page is about the same
  size: the Flatbed still carries its own copy as text, so the saving is in the source, not the page.
- **E1 (D6)**: a skid edit rebuilds the sliders only when the rail faces Link measures or one of the skid values link.js
  reads changed (`sliderSkidKey` in main.js), and a bumper only when its skid key (width, rail thickness, front end,
  thickness, x range, rail-hole heights) changed. A typed bumper placement now also follows the skid's centre and front end.
- **E2 (D6)**: with Assembly hidden, only the note and tiles other tabs read stay live; its screw table, file names, rail
  drawing and 3D rails/screws refresh when it is opened.
- **E3, E4 (D8)**: slider mount positions and lip zones use `requestUpdate()`; no joined pair copy just for the triangle
  count; *Export pair* and the plan view switch don't rebuild.
- **X1-X3 (D9)**: unused code removed: slider-core `CSGNode` / `csgSubtract` / `csgUnion` and `isHitPair`; the Flatbed's
  standalone export pane (`renderExport`, Export folder, `copyLink`, `saveRecipe`, `confirmReset`); slider-ui `needs*`,
  `fitList`, `resetLinkUI`, `lastPair`; skid-ui `hashT`.
- **R5**: the four HTML escapers that missed `"` or `>` (slider-ui, skid-ui ×2, railsaddle-ui) escape all four.
- **A3 (D10)**: Identify a file has a *Show the … tab* button for every kind of file (`kindTab` in names.js), not only skids,
  sliders and bumpers. Skid / slider / bumper wording is unchanged.
- **Tests (D13-D19)**:
  - D13: body-mount-rail-saddle reads the version from `src/shell/version.js`; speed-no-visible-change's "smaller than
    v0.11.1" page-size check is retired; tabkit-mode-dock's checks 3 (dock layout; its menu checks are kept) and 6 (styles
    as v0.12.0) are retired; link-geometry-tab's report card check waits for the card (it failed only under load).
    tabkit's export check normalised only `0.1x.y` versions, so every export failed from v0.20.0 on; it takes any `0.x.y`,
    and compares part STLs byte for byte but design files, BOMs and 3MF metadata by name only (D14).
    rail-saddle's section list allows v0.27.0's set row. New `browser:skip-rebuilds` (E1): after skid edits the set's tag
    and files match a fresh page opened with the saved link; pattern edits skip the slider rebuild, a rail-width edit doesn't.
  - D15: 17 browser suites keep their old page's tag / file results in `tests/golden/old-*.json` (salted by the old page and
    the suite file); the release tier rebuilds them (`--verify-oracles`). `run-all.js --regen-golden` stores them. They hold names
    from the private old pages, so `.gitignore` keeps them out of the public repo (like `browser-legacy-links.json`).
  - D16: `browser:no-colour-material` is registered; scratch scripts move to `tools/scratch/` (keycheck-print is one of them; jointaudit stays, joints.mjs runs it);
    the Flatbed suites' `ok` / `FAIL` lines are counted, so a dropped check shows.
  - D18: run-all sets `QUIET=1`; new `tests/check.js` (section / ok / note / finish) for suites as they are next edited.
  - D19: `--tier=changed`: standard suites whose inputs changed since their last green run, where a browser suite with
    `TABS_OF` counts only its tabs' src folders plus the shared code.
- **Not done here**: R4 (fold / focus code) was covered by v0.27.0's `unify.js`; E5, E6 (Flatbed ghosts and weld export)
  wait for the next Flatbed release (D8); X4, X5 (Shell guards, unused exports) are left, since Node tests load tab files
  without the shell; D14 is ongoing (v0.27.0 already updated the four suites it named); D17 (merging per-tab suites) is done
  one tab at a time as each is next changed; R6, A1, A2 not now (D7, D10).

## v0.27.0: one layout for every tab (UI and accessibility audit)

From `UI_Visual_and_Accessibility_Audit_Spec.md` (D1–D16 at the recommended answers; D17, the plate lettering, stays open).
The parts do not change: same STL / 3MF / ZIP bytes (bar the version in the header), tags, setIds, file names and design keys.

- **D1 header**: the tab buttons move out of the panel into one bar across the top of the window (`#shellHead`), groups
  split by gaps (the group names stay in the DOM, visually hidden); Basic / Advanced, Guide and Theme at its right end. The
  tab's purpose line opens the panel. Wraps under ~1,450 px.
- **D2/D3 folds**: new `src/shell/unify.js` + `unify.css`. Every section is one fold row (chevron, name, summary on the right,
  "?" last); plain legends (Standoffs, Links, Link geometry, Plate, Accessories, Assembly) get a fold button and an auto
  summary; the Flatbed's legends get one that mirrors its own `.collapsed`. Expand all / Collapse all on every tab. In Basic,
  a tab's first show opens its first section and folds the rest (unless the tab remembers a fold layout you saved).
- **D4**: the Sliders' "All dimensions in mm…" note moves to the Guide and the Presets tip.
- **D5/D6 buttons**: no off-palette buttons (Accessories 3D/Drawing, Body mount Parts, Assembly rail side, Flatbed floating
  buttons, the yellow Export set). Assembly has one primary (*Export set*, in the dock). Main buttons read *Export STL*,
  *Export ZIP* or *Export build sheet*; Link geometry's status reads *No problems*.
- **D7**: sliders draw olive (`slider` role: Dark `#8C9A58`, Light `#5A6E2E`, High contrast `#C4DC6A`); the Flatbed deck draws
  in the steel role on screen (`PC()` in flatbed-ui.js; `GROUPS` and the 3MF colours are unchanged).
- **D8 dock**: one height on every tab (scrolls inside), Triangles tiles only in Advanced, tiles showing — hidden, Gears' Root
  thickness in mm (the warning still counts nozzle lines).
- **D9**: Iso / Top / Side / End buttons in the 3D view (`Shell.viewPreset`), not on Flatbed or Link geometry, which have their
  own. One hint wording: "Drag to orbit · Shift-drag to pan · scroll to zoom".
- **D10**: one "Add to the set" / "Add to the set's ZIP" row at the top of each panel; one note on Assembly instead of nine
  "(… not in the set tag)" labels.
- **D11**: em dashes in the words on screen are replaced at runtime (file names, values, inputs and exports untouched).
- **D12**: five type sizes (11/12/13/15/19 px), 11 px minimum, mono only for numbers, inputs and file names.
- **D13–D16 accessibility**: every input and drop-down gets an accessible name, every "?" says what it is about (the hidden
  per-tab h1s stay: hidden, they are not in the accessibility tree); the Guide
  keeps Tab focus inside it; Flatbed's checks list is keyboard-reachable; arrow keys / Home / End along the tab bar; the shared
  tip pop-up has `role=tooltip` only while it shows a tip; 24 px hit areas for "?" and fold rows; Link tiles use the `ok`
  token (Light theme was 1.82:1).
- Fix: the Flatbed's import section no longer shows a stray "null".
- **Tests**: new `browser:ui-audit`; header-layout checks updated in `browser:look-and-words`.

## v0.26.0: battery tray floor holes off, wall mount holes

From `Battery_Tray_Wall_Mount_Holes_Spec.md` (all decisions D1–D14 at the recommended answers).

- **Battery tray → Chassis fit → Floor mount holes** (`floorHolesOn`, default on). Off: no floor holes and no bosses; the floor
  is one plate (the bottom strap slots still cut it) and sits on the bed (Floor above the rail is ignored and greyed). The hole
  settings are greyed and kept. Mount holes tile shows *off*; Boss wall and Hole edge clear show —; the BOM says so. An info
  check says when nothing fixes the tray (no floor holes, no wall holes, no bottom strap slots).
- **Battery tray → Wall mount holes** (Advanced, new section). X walls (`wallHolesX`: off / both / `y0` near / `y1` far) and
  Y walls (`wallHolesY`: off / both / `x0` start / `x1` end), each with holes per wall (1–4), C-C spacing, an offset along the
  wall and a height above the floor top; one Ø for all (`wallHoleDia`, 3.2). Both walls of a pair get the same positions.
  Round, flush holes: the wall is built as a lattice of boxes round each hole's square, and a ring through the wall's thickness
  fills the square back in round the bore (ring radius max(r + 1.5, r·√2 + 0.3), so the square always covers the bore). Walls
  with no holes are built exactly as before.
- Checks (click-to-setting): a wall hole too near the floor, the wall top, a corner, a strap slot, the saddle divider or the next
  hole (bad under 1.2 mm, warn under 2 mm); behind a lid's skirt (warn); screw heads inside the pocket (info). Plan ticks,
  a Wall holes tile, Dimensions (C-C and height), BOM lines, tips.
- **Slot position** options renamed *End walls (Y)* (`sides`) and *Long walls (X)* (`front-rear`). The geometry was always this;
  the tip and the BOM had the walls the other way round. Saved values unchanged.
- **What changes for saved builds:** nothing. The new keys are left out of the battery tray's T-tag at their default values (and
  a wall pair's keys while its holes are off), so every saved tray keeps its tag and file names; older files load with floor
  holes on and no wall holes.
- **Tests**: `battery` +15 checks (section 4: floor off, closed shells and open bores, the placement rules, 150 random wall-hole
  trays); new `browser:battery-wall-holes` (43 checks, T-tags against v0.25.1). `browser:cargo-smoke` now reads the version from
  `src/shell/version.js` instead of expecting v0.23.0.

## v0.25.1: shock cut-out by length × width

From `Shock_Cutout_Length_Width_Spec.md` (D1–D5 and D8–D10 agreed; D6 and D7 at the recommended answers).

- **Flatbed → Tire clearance → Rear shocks → Cut-out size** (`shk.size`): *From the shock* (default, as before) or
  **Length × width**. With Length × width you type *Cut-out length*, *Cut-out width*, *Centre ahead of rear axle* and *Centre from
  centreline* (`shk.cutL`, `cutW`, `cutX`, `cutY`); the hole is mirrored left/right, or one across the frame (*One across*, or *Auto*
  on a hoop, where the width is the full width). The shock eye, tower and gap rows are hidden (their values are kept).
- Switching to Length × width the first time fills the boxes from the openings the shock gives now, so nothing moves; with no opening,
  40 × 30 on the top eye. Typed numbers are kept when switching back and forth.
- In this mode the shocks are not modelled or checked (no shock bodies in the 3D view, no shock hit/near/clear checks); the typed hole
  shows as an orange column instead. The hole-over-a-mount check, the deck-edge rule (a hole within wall + 2 mm of an edge opens onto
  it), framing, stake pockets and the cage foot map work as before. *Over the shock* offers *Open cut-out* and *Hood* (new *Hood
  height*, default 15 mm); no pocket. With extra bracket holes the hole sits at the nominal bed position.
- Panel summary, the info check and the measurement report say the size, the centre, and when the hole runs off the deck edge.
- **What changes for saved builds:** nothing. Designs without the new keys open as *From the shock* and keep their set ID (the new
  keys are left out of the set ID unless Length × width is chosen).
- **Tests**: `tests/flatbed/shocks.mjs` +21 checks; `watertight.mjs` fuzzes Length × width too.

## v0.25.0: battery strap slots on one slider

From `Slider_Strap_Slots_One_Side_Spec.md` (decisions D1–D5 agreed).

- **Slider → Battery strap slots → Slots on** (`strapSlotSide`): *Both sliders* (default), *Left slider only*, *Right slider only*.
  Left / right are the truck's sides. The other slider is built with the slots off; nothing else on either slider moves. An info
  line and the section summary say which side. Greyed out while *Add strap slots* is off.
- **Downloads** (D2, D3): with *Export pair* off, the Slider tab's download saves both the left and right files whenever the sliders
  differ (strap slots or the lip on one side only), and says so.
- **Print pose** (D2): a slider with a frame tab (Match skid tab, or *Frame mount tab*) always lies mount side down (its rail face on
  the bed), left and right alike. Before, the bed face came from an area test and the two files could land on different faces.
  Sliders without a frame tab keep the area test; *Truck* pose is unchanged.
- **Names and BOM**: one-sided slots add the side to the Full-name strap token (`straps1L`); only the slotted file carries it. BOM.txt
  gets "Battery strap slots: left slider only" under that slider.
- **What changes for saved builds:** nothing at *Both*: the same set tags, names and truck-pose bytes (`strapSlotSide` is left out of
  the tag at its default, so older links open as *Both*). Print-pose files of a tabbed slider can come out turned onto the rail face
  where v0.24.0 used another face; the shape is the same.
- **Tests**: new `tests/browser/strap-side.js` (25 checks).

## v0.24.0: no colour or material options

From `Remove_Colour_and_Material_Options_Spec.md` (decisions D1–D12; D1, D2 and D6 confirmed, the rest at the recommended
answers). Every colour option except the License plate's, and every print-material option, is gone from every tab, along with the
readouts that only existed for them.

- **Colours** (D2): the Accessories tab's per-zone colour pickers are removed. Each zone keeps its fixed default colour, so the
  multi-colour 3MF and *Split STLs* still work. The Flatbed's weld *Heat tint* view is removed (D3). The License plate keeps its
  four colours. The app's theme picker stays (D1): it colours the app, not a part.
- **Materials**: removed from the Skid, Slider, Front / Rear bumper, Accessories, Flatbed (deck, saddles, rack, cage, tabs), Gear,
  Suspension links, License plate (D11), Body mount rail saddle and Battery tray. The `MATERIALS` tables, `RHO`, `RHO_B`, `MAT_TAG`
  and `safeMaterial` are deleted.
- **Readouts** (D4): the hidden mass, cost, filament and strength tiles are deleted. Where a weight is still shown (Flatbed,
  Accessories, Rail saddle) it uses one fixed density, 1.24 g/cm³.
- **Flatbed** (D5): *Shrink compensation %* (default 0) and *Side fit clearance* (default 0.25 mm) stay as plain printer settings.
  A recipe saved with a material is converted on load (PETG → 0.2 % / 0.3 mm, ASA → 0.5 % / 0.35 mm, …), so its parts are the same.
  Mud flaps are still TPU (D7) and still print unshrunk, on their own plate.
- **Checks** (D8, D9): the open-frame printer warnings (ASA / ABS / PC) are removed; the Gear and Rail saddle wall checks use the
  PETG figure; the Gear's PLA heat warning is gone.
- **Text** (D7, D12): Links rod presets are "6 mm rod (steering / tie-rod)" and "12 mm rod (high-clearance / heavy duty)"; the
  material lines in the guide and tips are removed. Sections that held only print settings are now called *Printing*.
- **Old files** (D10): a file name that ends in a material still identifies. Older links and design files open; their colour and
  material keys are dropped on load and are never written again.
- **What changes for saved builds:**
  - Every set tag, accessory tag, mount tag, FB tag and fold-in tab tag at the defaults is as in v0.23.0 (D6, spec §9), and so
    is every STL and 3MF mesh.
  - A design saved with a non-default material or colour gets the tag of its default-material twin, which is the same shape
    (spec §9). The Gear keeps each preset's old material in its tag, so every Gear tag stays as it was.
  - A Flatbed recipe whose material became an explicit shrink / fit gets a new FB tag; its parts are the same.
  - Flatbed part file names lose the trailing material token (`…_PLA.stl` → `….stl`, spec §7.3).
  - A Flatbed rack, cage or saddle that had its own material now uses the deck's shrink (at most 0.7 % apart).
  - Embedded recipes in the Accessories and Flatbed 3MF / JSON no longer carry the removed keys.
  - The Rail saddle's mass uses 1.24 g/cm³ (it used PETG's 1.27).
- **Tests**: new `tests/browser/no-colour-material.js` compares tags and file signatures for every tab and accessory with the
  v0.23.0 page (`backups/rock_slider_skid_designer_v0.23.0_pre-no-colour-material.html`), scans for leftover controls, and checks
  the plate's colours, older designs and Identify. Suites that read the removed keys were updated.

## v0.23.0: nine cargo and course accessories

From `Cargo_and_Course_Accessories_Spec.md` (decisions C1–C13 and L1–L3 confirmed). The Accessories tab gains **Gear case, Milk
crate, Bucket, Water jug, Lumber, Ladder, Hay bale, Firewood and Traffic cone**: new modules in `src/accessory/modules/`
(`tote.js`, `crate.js`, `bucket.js`, `waterjug.js`, `lumber.js`, `ladder.js`, `haybale.js`, `firewood.js`, `cone.js`).

- **Sub-tabs** in three labelled rows (C1): *Bed gear*, *Loads* and *Course*. Only `GROUPS` and the row labels changed.
- **Optional items** (C2): every new item's block is kept only while it is shown or changed; every older recipe keeps its JSON,
  accessory tag, STL, 3MF and file name.
- **Scale** (C3): every new item is real size × the scale except the traffic cone, course gear built at the size typed.
- **Size from options** (C4, spec §2.1): a module flag, `naturalFromOptions`, with `natural(data, mount)`. The lumber stack (and
  the ladder and bucket, whose length or lid is an option) opens at its options' size; a typed size stretches it, *Keep
  proportions* off changes its proportions, an option change keeps the stretch (`followOptions` in `recipe.js`), and *Reset to
  the options' size* puts the factors back to 1.
- **Thicken scope** (C6, spec §2.2): with Thicken on, the new items' *Everything* also brings ribs, grooves, recesses, gaps and
  textures up to printable sizes (`minFeature` in `gearkit.js`), with an info line and a *touch or merge* check.
- **Stacks** (C8): the gear case and milk crate print 1–3 high as one piece. **Seeds** (C9): firewood and the bale's straw come
  from `mount.seed`; *Shuffle* picks another, undoably.
- **No supports** (L1–L3): the lumber's layer gaps are filled (shadow line and sticker ends), the ladder's rungs lie at its bed
  face, and the firewood logs stand on each other's flat tops round a solid core.
- New `gearkit.js` helpers: `gridWall`, `rng`, `logSection` / `splitLog`, `thickenCtx` / `minFeature` / `grewLine`, `rrDense`;
  `prismXZ` takes holes; four new palette colours (straw, hay green, dark brown, wood).
- **What changes for saved builds:** nothing. Every set ID, accessory tag, file name and part of an existing design is as in v0.22.0.

## v0.22.0: six bed-gear accessories

From `Bed_Gear_Accessories_Spec.md`. The Accessories tab gains **Cooler, Ammo can, Drum, Propane, Spare tire and Traction boards**,
each a new module in `src/accessory/modules/` (`cooler.js`, `ammocan.js`, `drum.js`, `propane.js`, `sparetire.js`, `traction.js`)
on shared helpers (`gearkit.js`).

- **Sub-tabs** in two labelled rows (B1): *Bed gear* (cooler, ammo can, drum, propane, spare tire, traction boards, gas can,
  extinguisher, tools) and *Site & course* (pallet, block, gate dome). Only the buttons moved; the recipe's keys are unchanged.
- **Optional items** (B2): like the gate dome, a new item's block is kept in a recipe only while it is shown or changed, so every
  older recipe keeps its JSON, accessory tag, STL and 3MF.
- **Scale** (B3): the cooler, ammo can, drum, propane and traction boards are real sizes × the scale (typed sizes are printed mm);
  their features scale axis by axis with the size (factors exactly 1 at a preset size). The spare tire is built at the size typed
  (model mm), like the gate dome, and opens at the truck's tire Ø.
- **Details floor** (B4): latches, handles, levers, valves, bolt heads and the like are never thinner than the min wall printed;
  an info line lists them.
- **Hollow** (B5, default off): the cooler and ammo can with a lift-off lid on a plug lip, the drum open with no lid; wall and fit
  in printed mm. *Split STLs* gives one file per part (`…-body`, `…-lid`).
- **Spare tire** (B6, B9): the tread is a displacement on the turned profile (staggered blocks, one closed mesh); the tire and the
  wheel are two bodies (press or glue fit), split into `…-tire` and `…-wheel`; an M3 self-tap hole in the wheel's back.
- **Mounts** (B7): the propane cylinder reuses the extinguisher's strap bracket and tube clamp (`buildMount`, now exported from
  `extinguisher.js`, its geometry unchanged); the traction boards have two Ø2.2 pin holes.
- Each item has its paint zones (a *Colour* section), its own checks with fixes, tiles in printed mm, dimensions, a BOM line and
  file names (`cooler-45qt-1to10`, `spare-tire-120.00x45.00`, …).
- **What changes for saved builds:** nothing. Every set ID, accessory tag, file name and part of an existing design is as in v0.21.0.
- **Tests:** `tests/accessory/suites/bedgear.js` (older recipes byte for byte against the v0.21.0 page, presets at six scales,
  the tire ignores the scale, typed sizes, an options sweep, the details floor, hollow walls, the two-part tire, names, brands);
  `tests/browser/bed-gear-smoke.js`.

## v0.21.0: the LCG 4-slot transmission pattern on the Skid tab

From `LCG_Transmission_Pattern_Spec.md`. The Skid tab's **Transmission pattern** gains **LCG 4-slot (staggered)** (`lcg4s`), for
the low-CG overdrive transmission that bolts down through four slots.

- **The holes** are the standalone skid generator v0.4.2's slotted 4-slot pattern, value for value (the owner's calipered and
  hand-fitted layout): four Ø3.3 slots running across the skid, two pairs 29.5 apart, the slots of a pair 7.5 apart fore-aft,
  the pair nearer the middle 1.33 further forward. Picking it sets slot travel 6.75, *As measured* holes and Ø6.2 × 3.5
  counterbores (M3 × 10 from the belly), as that build did. Leaving it for Standard puts the slot and recess values back.
- **Start position:** 2.75 toward the rear of the rail-bolt midpoint (as before) and, new, **13 to one side** (`start.dy`), so the
  pair nearer the middle sits 1.75 off the centreline and the other near the rail: where every later build put it and where the
  maker's own skid has it. *Back to start position* returns there; Mirror L/R puts it on the other side.
- **Older designs:** a standalone skid link or file with that pattern opens with `lcg4s` and the same holes (it used to open with
  the transmission holes off and a note). Its old id is matched by hash, so the source doesn't spell it.
- **What changes for saved builds:** nothing. Every set ID, file name and part of an existing design is as in v0.20.1; the fresh
  page still starts on Standard 4-hole. A skid built with the new pattern names it `lcg4s@…` in its file name.
- **Tests:** `tests/skid/run_tests.js` §v0.21 (the pattern equals the frozen v0.4.2 pattern hole for hole and builds the same
  bytes over a random sweep, rigidity, the default build is watertight with no red issue, the start position);
  `tests/browser/skid-lcg-pattern.js` (pick, start position, Mirror L/R, Back to start, leaving restores Standard's values,
  an old link opens with the same holes, file name).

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
