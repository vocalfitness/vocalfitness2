// Samuel speech→tract model (3.4M params, ONNX export of hf:vvolhejn/samuel) running in the browser.
const SR = 44100, SPF = 512, FMIN = 70, FMAX = 500, TARGET_RMS = 0.05;
export const FRAME_RATE = SR / SPF;
const NAMES = ['voiceness', 'intensity', 'tongueIndex', 'tongueDiameter', 'constrictionIndex', 'constrictionDiameter', 'lipDiameter'];

let sessionP = null;
const loadScript = (src) => new Promise((res, rej) => {
  if (window.ort) return res();
  const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s);
});

export const loadModel = () => {
  if (!sessionP) {
    sessionP = (async () => {
      await loadScript('/lms/samuel/ort/ort.wasm.min.js');
      const ort = window.ort;
      ort.env.wasm.wasmPaths = '/lms/samuel/ort/';
      ort.env.wasm.numThreads = 1;
      return ort.InferenceSession.create('/lms/samuel/samuel.onnx', { executionProviders: ['wasm'] });
    })().catch((e) => { sessionP = null; throw e; });
  }
  return sessionP;
};

// Any audio Blob/ArrayBuffer → mono Float32 at 44.1 kHz.
export const decodeTo44k = async (input) => {
  const buf = input instanceof Blob ? await input.arrayBuffer() : input;
  const tmp = new (window.OfflineAudioContext)(1, SR, SR);
  const audio = await tmp.decodeAudioData(buf.slice(0));
  const off = new OfflineAudioContext(1, Math.ceil(audio.duration * SR), SR);
  const src = off.createBufferSource(); src.buffer = audio; src.connect(off.destination); src.start();
  return (await off.startRendering()).getChannelData(0).slice();
};

// YIN pitch on a 4× decimated signal, one value per control frame.
export const pitchTrack = (wav, nFrames) => {
  const D = 4, sr = SR / D, x = new Float32Array(Math.floor(wav.length / D));
  for (let i = 0; i < x.length; i++) { let s = 0; for (let k = 0; k < D; k++) s += wav[i * D + k]; x[i] = s / D; }
  const W = 512, tMin = Math.floor(sr / FMAX), tMax = Math.ceil(sr / FMIN);
  const f0 = new Float32Array(nFrames), voiced = new Uint8Array(nFrames), d = new Float32Array(tMax + 1);
  for (let f = 0; f < nFrames; f++) {
    const c = Math.floor((f * SPF + SPF / 2) / D), st = c - W / 2;
    if (st < 0 || st + W + tMax >= x.length) continue;
    let e = 0; for (let i = 0; i < W; i++) e += x[st + i] * x[st + i];
    if (e / W < 1e-6) continue;
    for (let t = 1; t <= tMax; t++) { let s = 0; for (let i = 0; i < W; i++) { const q = x[st + i] - x[st + i + t]; s += q * q; } d[t] = s; }
    let run = 0, best = -1;
    for (let t = 1; t <= tMax; t++) { run += d[t]; const v = run ? (d[t] * t) / run : 1; d[t] = v; }
    for (let t = tMin; t < tMax; t++) if (d[t] < 0.15) { while (t + 1 < tMax && d[t + 1] < d[t]) t++; best = t; break; }
    if (best > 0) {
      const a = d[best - 1], b = d[best], cc = d[best + 1], den = a - 2 * b + cc;
      const tt = best + (den ? (a - cc) / (2 * den) : 0);
      f0[f] = sr / tt; voiced[f] = 1;
    }
  }
  const idx = []; for (let i = 0; i < nFrames; i++) if (voiced[i]) idx.push(i);
  const out = new Float32Array(nFrames);
  if (!idx.length) out.fill((FMIN + FMAX) / 2);
  else for (let i = 0, j = 0; i < nFrames; i++) {
    while (j < idx.length - 1 && idx[j + 1] <= i) j++;
    const a = idx[j], b = idx[Math.min(j + 1, idx.length - 1)];
    out[i] = i <= a || a === b ? f0[a] : i >= b ? f0[b] : f0[a] + ((f0[b] - f0[a]) * (i - a)) / (b - a);
    out[i] = Math.min(FMAX, Math.max(FMIN, out[i]));
  }
  return { f0: out, voiced };
};

// Run Samuel: returns a response in the same shape as Samuel's /api/synthesize.
export const imitate = async (wav) => {
  const session = await loadModel();
  const n = Math.ceil(wav.length / SPF);
  const x = new Float32Array(n * SPF); x.set(wav);
  let e = 0; for (let i = 0; i < wav.length; i++) e += wav[i] * wav[i];
  const g = TARGET_RMS / Math.sqrt(Math.max(e / Math.max(1, wav.length), 1e-12));
  for (let i = 0; i < x.length; i++) x[i] *= g;
  const out = await session.run({ wav: new window.ort.Tensor('float32', x, [1, 1, x.length]) });
  const data = out.params.data, T = out.params.dims[1];
  const params = Object.fromEntries(NAMES.map((k) => [k, new Array(n)]));
  for (let t = 0; t < n; t++) NAMES.forEach((k, j) => { params[k][t] = data[Math.min(t, T - 1) * NAMES.length + j]; });
  const { f0, voiced } = pitchTrack(wav, n);
  params.frequency = Array.from(f0);
  return { frame_rate: FRAME_RATE, n_frames: n, duration_s: wav.length / SR, params, voiced: Array.from(voiced, Boolean), source: 'samuel' };
};

export const SAMPLE_RATE = SR;
