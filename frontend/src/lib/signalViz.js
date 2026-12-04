// Client-side signal maths for the analysis visual: REAL waveform + spectrogram
// of the take just recorded (decoded from the 16-bit PCM WAV sent to the server).
export const SPEC_MAX_HZ = 3500;
const BINS = 72;

const fft = (re, im) => {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const wr = Math.cos(ang * k); const wi = Math.sin(ang * k);
        const a = i + k; const b = a + len / 2;
        const tr = re[b] * wr - im[b] * wi; const ti = re[b] * wi + im[b] * wr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
  }
};

export async function analyseWav(blob, columns = 110) {
  const buf = await blob.arrayBuffer();
  const view = new DataView(buf);
  const sr = view.getUint32(24, true);
  const pcm = new Int16Array(buf, 44, Math.floor((buf.byteLength - 44) / 2));
  // Zoom on the spoken part: trim leading/trailing silence (10 ms frames, 80 ms pad).
  const fr = Math.max(1, Math.floor(sr * 0.01));
  const rms = [];
  for (let i = 0; i + fr <= pcm.length; i += fr) {
    let e = 0; for (let j = i; j < i + fr; j++) e += (pcm[j] / 32768) ** 2; rms.push(Math.sqrt(e / fr));
  }
  const rMax = Math.max(...rms, 1e-9);
  const act = rms.map((v) => v > rMax * 0.06);
  const a0 = Math.max(0, act.indexOf(true) - 8); const a1 = Math.min(rms.length, act.lastIndexOf(true) + 9);
  const s0 = a0 * fr; const s1 = Math.max(s0 + fr * 10, a1 * fr);
  const n = Math.min(pcm.length, s1) - s0;
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = pcm[s0 + i] / 32768;

  // Waveform: min/max per column.
  const wave = [];
  const per = Math.max(1, Math.floor(n / columns));
  let peak = 1e-6;
  for (let c = 0; c < columns; c++) {
    let lo = 0; let hi = 0;
    for (let i = c * per; i < Math.min(n, (c + 1) * per); i++) { if (x[i] < lo) lo = x[i]; if (x[i] > hi) hi = x[i]; }
    wave.push([lo, hi]); peak = Math.max(peak, hi, -lo);
  }

  // Spectrogram: Hann-windowed FFT per column, log magnitude, 0..SPEC_MAX_HZ.
  const size = sr > 32000 ? 1024 : 512;
  const hann = Float32Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)));
  const maxBin = Math.floor((SPEC_MAX_HZ / sr) * size);
  const spec = []; const energy = [];
  let top = -Infinity;
  for (let c = 0; c < columns; c++) {
    const centre = Math.floor((c + 0.5) * (n / columns));
    const re = new Float32Array(size); const im = new Float32Array(size);
    let e = 0;
    for (let i = 0; i < size; i++) {
      const s = x[centre - size / 2 + i] || 0;
      e += s * s; re[i] = s * hann[i];
    }
    fft(re, im);
    const col = new Float32Array(BINS);
    for (let b = 0; b < BINS; b++) {
      const k0 = Math.floor((b / BINS) * maxBin); const k1 = Math.max(k0 + 1, Math.floor(((b + 1) / BINS) * maxBin));
      let m = 0;
      for (let k = k0; k < k1; k++) m = Math.max(m, Math.hypot(re[k], im[k]));
      col[b] = 20 * Math.log10(m + 1e-9); top = Math.max(top, col[b]);
    }
    spec.push(col); energy.push(Math.sqrt(e / size));
  }
  // Voiced region = columns above 25% of the loudest frame (where the vowel is).
  const eMax = Math.max(...energy, 1e-9);
  const voiced = energy.map((v) => v > eMax * 0.25);
  const first = voiced.indexOf(true); const last = voiced.lastIndexOf(true);
  return { wave, peak, spec, top, columns, bins: BINS, sr, duration: n / sr, voiced: [Math.max(0, first), Math.max(first, last)] };
}
