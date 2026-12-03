// ---- viewer-shim.js ----
// viewer.js (the standalone generator's own WebGL viewer) is not part of this app: the shared viewport draws the accessories.
// drawing.js still takes one colour helper from it, so that helper (copied unchanged from viewer.js) is registered here.
self.__ACC['viewer.js'] = self.__ACC['viewer.js'] || (function () {
'use strict';
const hex = (h) => { const n = parseInt(h.replace('#', ''), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
return { hexToRgb: hex };
})();
