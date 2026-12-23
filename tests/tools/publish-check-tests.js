/* v0.36.0 (Next_Level_Roadmap_Spec.md R1.6): the publish check's second list (a quick hash, confirmed by SHA-256) and the
   report of capitalised words. The names here are made up. Run: node tests/tools/publish-check-tests.js */
"use strict";
const fs = require("fs"), path = require("path"), PC = require("../../tools/publish-check.js");
let passes = 0, fails = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
const words = t => PC.scanText(t).filter(h => h.what === "word").map(h => h.word);

const size = PC.DENY2.size;
ok(size > 300 && [...PC.DENY2].every(([k, v]) => /^=?[0-9a-f]{8}$/.test(k) && /^[0-9a-f]{16}$/.test(v)), `${size} entries, each a quick hash and a confirming one`);

// made-up names: one word, two words, a site-like word, one that is only a name when capitalised
const add = (w, cased) => PC.DENY2.set((cased ? "=" : "") + PC.fnv(cased ? w : w.toLowerCase()), PC.sha(cased ? w : w.toLowerCase()));
["Zorbulax", "Quendle Works", "Three Blind Moles"].forEach(w => add(w)); add("Bracket", true);
for (const w of ["Zorbulax", "zorbulax", "ZORBULAX", "Quendle Works", "quendle works", "Three Blind Moles"]) ok(words(`made by ${w} here`).length === 1, `"${w}" is caught`);
ok(words("a Zorbulax-style bumper").length === 1, "a made-up name inside a hyphenated word is caught");
ok(words("the Bracket kit").length === 1 && words("the bracket kit").length === 0, "a name that is also a word is caught only as written");
ok(words("Quendle, Works").length === 0, "two words split by a comma are not the two-word name");

// the quick hash alone is not enough: an entry whose first half matches and whose second doesn't is a chance hit
PC.DENY2.set(PC.fnv("crossmember"), PC.sha("something else"));
ok(words("one crossmember every 40 mm").length === 0, "a chance match on the quick hash doesn't stop a build");

for (const t of ["warn the driver to curt replies", "ford the river", "the frontier of the hood, a raptor, the tundra", "a blazer over the shirt", "an overture", "console.warn(x)", "headache rack, ladder rack, weather strip, front bumper runner"])
  ok(words(t).length === 0, `ordinary words pass: ${t}`);

// report only
const allow = new Set(["Skid"]);
ok([...PC.properNouns("Open the Skid tab. Then the Fnordwick kit, or Fnordwick's own. Zed starts a sentence.", allow).entries()].join() === "Fnordwick,2", "the report lists a mid-sentence capitalised word and its count, not a listed one or a sentence's first");
ok(PC.properNouns("<p>an <b>Fnordwick</b> part</p><script>let a Fnordwick</script><p>D10 and M3 and FB1a2b3c</p>", allow).get("Fnordwick") === 1, "tags and scripts are left out, and so are codes");
const nouns = fs.readFileSync(path.join(__dirname, "../../tools/proper-nouns.txt"), "utf8");
ok(PC.scanText(nouns).length === 0 && nouns.length > 500, "the public word list holds no name to keep out");
const left = PC.reportNouns(PC.publishFiles());
if (left.size) console.log("  to look at (not a failure): " + [...left.keys()].join(", "));

console.log(`publish check: ${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
