/*
 * Golden fingerprints for frozen oracles (Bumper_Foldin_and_Test_Speedup_Spec.md §2.3 T2).
 *
 * A frozen build (an older app, a frozen core or link) never changes, so the meshes it makes are stored once as fingerprints
 * and a normal run builds only the current side. Each entry is keyed by the case (its config JSON) and by a salt: the
 * content hash of every *current* file the oracle side still runs through (for example the current skid core that makes
 * the skid both sides are placed on). Change one of those files and the stored fingerprints simply stop matching keys,
 * so the oracle is built again; nothing stale is ever compared.
 *
 *   const G = golden("link-isolation", { salt: [files...] });
 *   if (G.oracle(caseObj, () => fp(oracleMesh)) !== fp(currentMesh)) diff++;
 *   ... G.finish(fails)   // writes the file with --regen-golden when the run had no failures
 *
 * Flags: --verify-oracles builds every oracle again (release tier) · --regen-golden rebuilds and rewrites the file.
 */
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const VERIFY = process.argv.includes("--verify-oracles"), REGEN = process.argv.includes("--regen-golden");
const sha = (...parts) => { const h = crypto.createHash("sha1"); parts.forEach(p => h.update(p)); return h.digest("hex"); };
// fingerprint of a float array (or any array of numbers / a string); -0 counts as 0, as the byte compares treat them
function fp(a) {
  if (typeof a === "string") return sha(a).slice(0, 20);
  const f = new Float64Array(a.length); for (let i = 0; i < a.length; i++) f[i] = a[i] === 0 ? 0 : a[i];
  return sha(Buffer.from(f.buffer)).slice(0, 20) + ":" + a.length;
}
function golden(name, opts = {}) {
  const dir = opts.dir || path.join(__dirname, "golden"), file = path.join(dir, name + ".json");
  const ROOT = path.join(__dirname, "..");
  const salt = sha(...(opts.salt || []).map(f => fs.readFileSync(path.isAbsolute(f) ? f : path.join(ROOT, f)))).slice(0, 12);
  const stored = !VERIFY && !REGEN && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  const fresh = {}; let hits = 0, built = 0;
  return {
    oracle(caseObj, build) {
      const key = salt + ":" + sha(typeof caseObj === "string" ? caseObj : JSON.stringify(caseObj)).slice(0, 16);
      let v = stored[key];
      if (v !== undefined) hits++;
      else { try { v = build(); } catch (e) { v = "THROW"; } built++; }
      fresh[key] = v; return v;
    },
    async oracleAsync(caseObj, build) { // the same, for an oracle that has to run in a browser page
      const key = salt + ":" + sha(typeof caseObj === "string" ? caseObj : JSON.stringify(caseObj)).slice(0, 16);
      let v = stored[key];
      if (v !== undefined) hits++;
      else { try { v = await build(); } catch (e) { v = "THROW"; } built++; }
      fresh[key] = v; return v;
    },
    stats: () => `${hits} fingerprints read, ${built} oracle builds` + (VERIFY ? " (--verify-oracles)" : ""),
    finish(fails) {
      if (!REGEN) return;
      if (fails) { console.log(`  golden ${name}: NOT written, the run has failures`); return; }
      const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
      // keep entries for other salts out: a regen replaces everything made under an older salt
      Object.keys(old).forEach(k => { if (!k.startsWith(salt + ":")) delete old[k]; });
      fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, JSON.stringify(Object.assign(old, fresh)));
      console.log(`  golden ${name}: ${Object.keys(fresh).length} entries written`);
    },
  };
}
module.exports = { golden, fp, VERIFY, REGEN };
