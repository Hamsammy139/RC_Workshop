// Parallel test runner (v0.6): runs a test script over many seeds at once, one child process per seed, and merges the
// reports. Same results as running the seeds one after another, just faster on a machine with more cores.
// Usage: node test/run-par.mjs [script=watertight] [first=1] [last=12] [count=40] [jobs=cores−1]
//   node test/run-par.mjs                     → watertight seeds 1–12 × 40 (the 480-build release fuzz)
//   node test/run-par.mjs watertight 1 6 40 3 → seeds 1–6, 3 at a time
import { spawn } from 'child_process';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const [script = 'watertight', a = '1', b = '12', count = '40', jobsArg] = process.argv.slice(2);
const seeds = []; for (let s = +a; s <= +b; s++) seeds.push(s);
const jobs = Math.max(1, +(jobsArg || Math.max(1, os.cpus().length - 1)));
const file = path.join(here, script.endsWith('.mjs') ? script : script + '.mjs');
const t0 = Date.now(); const res = new Map(); let next = 0, running = 0;
await new Promise((done) => {
  const launch = () => {
    while (running < jobs && next < seeds.length) {
      const sd = seeds[next++]; running++;
      const ch = spawn(process.execPath, [file, String(sd), count], { env: process.env });
      let out = ''; ch.stdout.on('data', (d) => { out += d; }); ch.stderr.on('data', (d) => { out += d; });
      ch.on('close', (code) => { res.set(sd, { code, out }); running--; process.stdout.write(code ? 'F' : '.'); if (next >= seeds.length && running === 0) done(); else launch(); });
    }
  };
  launch();
});
let bad = 0, total = 0, pass = 0, worst = 0;
console.log(`\n${script}: seeds ${a}–${b} × ${count}, ${jobs} at a time, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
for (const sd of seeds) {
  const { code, out } = res.get(sd);
  const m = out.match(/(\d+)\/(\d+) watertight; slowest build (\d+) ms/);
  if (m) { pass += +m[1]; total += +m[2]; worst = Math.max(worst, +m[3]); }
  if (code) { bad++; console.log(`--- seed ${sd} ---`); for (const line of out.split('\n')) if (/FAIL|THROW|Error/.test(line)) console.log(line); }
}
if (total) console.log(`${pass}/${total} watertight; slowest build ${worst} ms`);
console.log(bad ? `${bad} seed(s) failed` : 'all seeds pass');
process.exit(bad ? 1 : 0);
