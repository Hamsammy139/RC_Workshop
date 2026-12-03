// ---- fields.js ----
self.__ACC['fields.js'] = (function () {
'use strict';
// fields.js — panel row builders shared by every module (pure data; app.js renders them).
// len   real-world length: shown in the current unit, stored in mm, scaled model size beside it
// mlen  model length: always mm, not scaled (screw holes, clamp tube Ø, clearances)
// int / num / sel / bool / list / ro / hdr as in v0.1.
// Options and show() receive ctx = { m (module view: block + units + print), R (whole recipe), mode, model }.
// Keys are relative to the module block unless o.root is true (then relative to the recipe root).
const IN = 25.4;
const len = (k, label, min, max, o = {}) => ({ type: 'len', k, label, min, max, ...o });
const mlen = (k, label, min, max, step = 0.1, o = {}) => ({ type: 'num', k, label, unit: 'mm', min, max, step, ...o });
const int = (k, label, min, max, o = {}) => ({ type: 'int', k, label, min, max, ...o });
const num = (k, label, unit, min, max, step, o = {}) => ({ type: 'num', k, label, unit, min, max, step, ...o });
const sel = (k, label, options, o = {}) => ({ type: 'sel', k, label, options, ...o });
const bool = (k, label, o = {}) => ({ type: 'bool', k, label, ...o });
const list = (k, label, o = {}) => ({ type: 'list', k, label, ...o });
const color = (k, label, o = {}) => ({ type: 'color', k, label, ...o });
const ro = (label, fn, o = {}) => ({ type: 'ro', label, fn, ...o });
const hdr = (label, o = {}) => ({ type: 'hdr', label, ...o });

return { IN, len, mlen, int, num, sel, bool, list, color, ro, hdr };
})();

