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
const MODULES = { pallet, extinguisher, gascan, block, tools, gate };
const MODULE_KEYS = Object.keys(MODULES);

return { MODULES, MODULE_KEYS };
})();

