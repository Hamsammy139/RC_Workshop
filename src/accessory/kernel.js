// ---- kernel.js ----
self.__ACC['kernel.js'] = (function () {
'use strict';
// kernel.js — app identity, units, scales, printers, materials, hardware, formatting, link encoding.
// No DOM, no geometry, no module knowledge (recipes live in recipe.js). Every construction length in a recipe is REAL-WORLD millimetres;
// the scale factor is applied only when the model is built (spec §4.3).

const APP_NAME = "HamSammy's Accessory Generator";
const APP_ID = 'HamSammy Accessory Generator';
const APP_VERSION = '0.7.0';
const RECIPE_VERSION = 3;

const IN = 25.4;
const UNITS = { in: { label: 'in', k: IN, dp: 3, step: 0.125 }, mm: { label: 'mm', k: 1, dp: 1, step: 1 } };
const toUnit = (mm, u) => mm / UNITS[u].k;
const fromUnit = (v, u) => v * UNITS[u].k;

const SCALES = [[8, '1/8'], [10, '1/10'], [12, '1/12'], [18, '1/18'], [24, '1/24'], ['custom', 'Custom']];
function scaleFactor(pr) {
  const d = pr.scale === 'custom' ? Number(pr.scaleCustom) : Number(pr.scale);
  return d > 0 ? 1 / d : 0.1;
}
function scaleLabel(pr) { const d = pr.scale === 'custom' ? Number(pr.scaleCustom) : Number(pr.scale); return `1/${+d.toFixed(2)}`; }

// same printer + material presets as the flatbed (generic names)
const PRINTERS = {
  enc256: { label: 'Enclosed 256 × 256 × 256', bed: [256, 256, 256], enclosed: true },
  S1: { label: 'Open frame 220 × 220 × 270', bed: [220, 220, 270], enclosed: false },
};
const MATERIALS = {
  PLA: { density: 1.24, note: 'Prototype' },
  PETG: { density: 1.27, note: 'General' },
  ASA: { density: 1.07, note: 'Final, UV-stable', hot: true },
  ABS: { density: 1.04, note: 'Final', hot: true },
};
// mount hardware (model mm): clearance hole, counterbore Ø and depth
const SCREWS = { M2: { hole: 2.2, head: 4.0, cb: 1.4 }, M3: { hole: 3.2, head: 5.8, cb: 2.0 } };

function defaultPrint() {
  return { scale: 10, scaleCustom: 10, orient: 'auto', nozzle: 0.4, layer: 0.16, minWall: 0.8, thicken: false, printer: 'enc256', material: 'PLA', copies: 1, gapCopies: 6 };
}
const fmtU = (mm, u, dp) => { const v = toUnit(mm, u); const d = dp ?? UNITS[u].dp; return (+v.toFixed(d)).toString(); };
const f2 = (v) => (Math.abs(v) >= 100 ? v.toFixed(1) : v.toFixed(2));
const clone = (o) => JSON.parse(JSON.stringify(o));

// UTF-8 safe, URL-safe base64 for design links
function encodeRecipe(r) {
  const bytes = new TextEncoder().encode(JSON.stringify(r)); let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function decodeRecipe(b64) {
  let s = b64.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
  const bin = atob(s); const bytes = new Uint8Array(bin.length);
  for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
  return JSON.parse(new TextDecoder().decode(bytes));
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Lists (custom gaps, stringer positions) are stored as arrays of real mm and edited as text in the current unit.
function parseList(s, units) { if (!s || !String(s).trim()) return []; return String(s).split(/[,;\s]+/).filter(Boolean).map(Number).filter(Number.isFinite).map((v) => +fromUnit(v, units).toFixed(4)); }
function formatList(arr, units) { return (arr || []).map((v) => +toUnit(v, units).toFixed(UNITS[units].dp)).join(', '); }

return { scaleFactor, scaleLabel, defaultPrint, encodeRecipe, decodeRecipe, parseList, formatList, APP_NAME, APP_ID, APP_VERSION, RECIPE_VERSION, IN, UNITS, toUnit, fromUnit, SCALES, PRINTERS, MATERIALS, SCREWS, fmtU, f2, clone, clamp };
})();

