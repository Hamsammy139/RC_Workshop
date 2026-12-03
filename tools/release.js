#!/usr/bin/env node
/*
 * Release (v0.15.0, Release E): tags replace the backups/ folder.
 *
 *   node tools/release.js            checks, then tags the release:  git tag -a v<version> -m "v<version>"
 *   node tools/release.js --dry-run  the checks only
 *
 * Checks, in order (it stops at the first that fails):
 *   1. CHANGELOG.md has a "## v<version>" heading and package.json has the same version (from src/shell/version.js).
 *   2. The build (node build.js), which runs the publish check and the Guide's What's new check.
 *   3. The publish check over every file that goes in the repo (node tools/publish-check.js).
 *   4. The standard test tier is green for these exact inputs (node tests/run-all.js --changed finds nothing to run).
 *   5. This is a git repo, the work tree is clean, and the tag doesn't exist yet.
 * After it, push with:  git push && git push origin v<version>
 * A later regression suite gets this page back with:  git show v<version>:rock_slider_skid_designer.html
 */
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const ROOT = path.join(__dirname, ".."), DRY = process.argv.includes("--dry-run");
const run = (cmd, args, quiet) => execFileSync(cmd, args, { cwd: ROOT, stdio: quiet ? ["ignore", "pipe", "pipe"] : "inherit" });
const stop = msg => { console.error("release: " + msg); process.exit(1); };

const ver = (fs.readFileSync(path.join(ROOT, "src/shell/version.js"), "utf8").match(/APP_VERSION\s*=\s*"([^"]+)"/) || [])[1];
if (!ver) stop("no APP_VERSION in src/shell/version.js");
const tag = "v" + ver;
if (!new RegExp("^## " + tag.replace(/\./g, "\\.") + "\\b", "m").test(fs.readFileSync(path.join(ROOT, "CHANGELOG.md"), "utf8"))) stop(`CHANGELOG.md has no "## ${tag}" section`);
{ const pk = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")); if (pk.version !== ver) stop(`package.json is ${pk.version}, src/shell/version.js is ${ver}: make them the same`); }
console.log(`1. CHANGELOG.md has ${tag}, package.json agrees`);
try { run(process.execPath, ["build.js"]); } catch (_) { stop("the build failed"); }
console.log("2. built");
try { run(process.execPath, ["tools/publish-check.js"]); } catch (_) { stop("the publish check found names that must not be published"); }
console.log("3. publish check clean");
try { const out = run(process.execPath, ["tests/run-all.js", "--changed", "--no-build"], true).toString(); if (!/ALL GREEN — 0 of 0 suites/.test(out) && !/ALL GREEN/.test(out)) stop("the standard tier isn't green");
  console.log("4. the standard tier is green"); } catch (e) { stop("the standard tier isn't green (see tests/.logs)"); }
let git = true; try { run("git", ["rev-parse", "--is-inside-work-tree"], true); } catch (_) { git = false; }
if (!git) stop("not a git repo: run `git init`, commit, then run this again");
if (run("git", ["status", "--porcelain"], true).toString().trim()) stop("the work tree has uncommitted changes: commit them first");
try { run("git", ["rev-parse", "-q", "--verify", "refs/tags/" + tag], true); stop(`the tag ${tag} already exists`); } catch (_) {}
console.log("5. clean git tree, new tag");
if (DRY) { console.log(`dry run: would tag ${tag}`); process.exit(0); }
run("git", ["tag", "-a", tag, "-m", tag]);
console.log(`tagged ${tag}. Push with:  git push && git push origin ${tag}`);
