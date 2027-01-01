// ---- modules/index.js ----
self.__ACC['modules/index.js'] = (function () {
'use strict';
// modules/index.js — the module registry. Order = tab order.
const { MODULE: pallet } = self.__ACC['modules/pallet.js'];
const { MODULE: extinguisher } = self.__ACC['modules/extinguisher.js'];
const { MODULE: gascan } = self.__ACC['modules/gascan.js'];
const { MODULE: block } = self.__ACC['modules/block.js'];
const { MODULE: tools } = self.__ACC['modules/tools.js'];
const { MODULE: gate } = self.__ACC['modules/gate.js']; // v0.11.0 of the combined designer: the crawling-course gate domes
// v0.22.0 (Bed_Gear_Accessories_Spec.md): six bed-gear items, each an optional item like the gate dome. The keys' order is the
// recipe's (older recipes never hold the new blocks); the sub-tab rows and their order are set by GROUPS (spec B1)
// v0.23.0 (Cargo_and_Course_Accessories_Spec.md): nine cargo and course items, optional items too, after the bed gear in the recipe
const BEDGEAR = ['cooler', 'ammocan', 'drum', 'propane', 'traction', 'sparetire', 'tote', 'crate', 'bucket', 'waterjug', 'lumber', 'ladder', 'haybale', 'firewood', 'cone', 'toolbox', 'roofrack', 'netting']; // v0.60.0: + toolbox; v0.65.0: + roof rack; v0.72.0: + window netting, last in the recipe
const extra = {}; for (const k of BEDGEAR) { const f = self.__ACC[`modules/${k}.js`]; if (f) extra[k] = f.MODULE; }
const MODULES = { pallet, extinguisher, gascan, block, tools, gate, ...extra };
const GROUPS = [ // spec C1: three labelled rows
  { label: 'Bed gear', keys: ['cooler', 'ammocan', 'toolbox', 'tote', 'crate', 'bucket', 'waterjug', 'drum', 'propane', 'gascan', 'extinguisher', 'tools', 'roofrack', 'netting'] },
  { label: 'Loads', keys: ['lumber', 'ladder', 'haybale', 'firewood', 'sparetire', 'traction', 'pallet', 'block'] },
  { label: 'Course', keys: ['gate', 'cone'] },
].map((g) => ({ label: g.label, keys: g.keys.filter((k) => MODULES[k]) }));
const MODULE_KEYS = Object.keys(MODULES);

return { MODULES, MODULE_KEYS, GROUPS };
})();

