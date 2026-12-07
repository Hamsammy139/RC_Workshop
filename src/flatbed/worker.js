// worker.js — builds the model off the main thread. Runs inside a Blob worker (works from file://).
import { buildModel, serializeModel } from './assemble.js';

self.onmessage = (e) => {
  const { id, recipe, opts } = e.data;
  try {
    const m = buildModel(recipe, opts || {});
    const { msg, transfer } = serializeModel(m);
    self.postMessage({ id, ok: true, model: msg }, transfer);
  } catch (err) {
    self.postMessage({ id, ok: false, error: String((err && err.stack) || err) });
  }
};
