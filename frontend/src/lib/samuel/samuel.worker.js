/* eslint-disable no-restricted-globals */
// Off-main-thread Samuel: model inference + acoustic analysis, so the page and audio never freeze.
import { infer } from './samuelCore';
import { analyzeClip } from './analysis';

let sessionP = null;
const load = () => {
  if (!sessionP) {
    sessionP = (async () => {
      self.importScripts('/lms/samuel/ort/ort.wasm.min.js');
      const ort = self.ort;
      ort.env.wasm.wasmPaths = '/lms/samuel/ort/';
      ort.env.wasm.numThreads = 1;
      return ort.InferenceSession.create('/lms/samuel/samuel.onnx', { executionProviders: ['wasm'] });
    })().catch((e) => { sessionP = null; throw e; });
  }
  return sessionP;
};

self.onmessage = async ({ data: { id, type, wav } }) => {
  try {
    const session = await load();
    const result = type === 'imitate' ? { samuel: await infer(self.ort, session, wav), analysis: analyzeClip(wav) } : true;
    self.postMessage({ id, result });
  } catch (e) {
    self.postMessage({ id, error: String(e?.message || e) });
  }
};
