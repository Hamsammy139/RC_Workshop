// v0.56.0 made between-rail tabs the fresh mount. The suites that compare with recordings and sizes from before it start from the
// earlier fresh design: rail saddles, and rail channels that stop at the deck's rear edge. (The new default: railtabs.mjs.)
import * as K0 from '../../src/flatbed/kernel.js';
const old = (r) => { r.tab.through = false; r.dump.hinge = r.stakeBody.hinge = 'pin'; return r; };
export const defaultRecipe = () => { const r = old(K0.defaultRecipe()); r.mnt.style = 'saddle'; return r; };
export const applyChassis = (r, key, opt) => old(K0.applyChassis(r, key, opt));
export const K = { ...K0, defaultRecipe, applyChassis };
