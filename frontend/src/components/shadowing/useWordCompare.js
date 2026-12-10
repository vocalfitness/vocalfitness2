import { useRef, useState } from 'react';

const TARGET_RMS = 0.08;
const clamp = (x) => Math.min(4, Math.max(0.25, x));

const rms = (buf, t0, t1) => {
  const d = buf.getChannelData(0);
  const a = Math.max(0, Math.floor(t0 * buf.sampleRate));
  const b = Math.min(d.length, Math.ceil(t1 * buf.sampleRate));
  let s = 0;
  for (let i = a; i < b; i += 1) s += d[i] * d[i];
  return Math.sqrt(s / Math.max(1, b - a)) || TARGET_RMS;
};

// Plays a word from the model, 0.3 s of silence, then the same word from the student, both at the same loudness.
export const useWordCompare = () => {
  const ctx = useRef(null);
  const bufs = useRef({});
  const active = useRef(null);
  const run = useRef(0);
  const [phase, setPhase] = useState(null);

  const load = async (url) => {
    if (!bufs.current[url]) {
      const data = await (await fetch(url)).arrayBuffer();
      bufs.current[url] = await new Promise((ok, ko) => ctx.current.decodeAudioData(data, ok, ko));
    }
    return bufs.current[url];
  };

  const part = (buf, t0, t1, id) => new Promise((done) => {
    if (id !== run.current) { done(); return; }
    const src = ctx.current.createBufferSource();
    const g = ctx.current.createGain();
    src.buffer = buf;
    g.gain.value = clamp(TARGET_RMS / rms(buf, t0, t1));
    src.connect(g).connect(ctx.current.destination);
    src.onended = done;
    active.current = src;
    src.start(0, Math.max(0, t0 - 0.03), t1 - t0 + 0.06);
  });

  const play = async (modelUrl, model, mineUrl, mine) => {
    const id = run.current + 1;
    run.current = id;
    try { active.current?.stop(); } catch (e) { /* already stopped */ }
    if (!ctx.current) ctx.current = new (window.AudioContext || window.webkitAudioContext)();
    await ctx.current.resume();
    const [mb, sb] = await Promise.all([load(modelUrl), load(mineUrl)]);
    if (id !== run.current) return;
    setPhase('model');
    await part(mb, model[0], model[1], id);
    if (id !== run.current) return;
    setPhase('gap');
    await new Promise((r) => setTimeout(r, 300));
    if (id !== run.current) return;
    setPhase('mine');
    await part(sb, mine[0], mine[1], id);
    if (id === run.current) setPhase(null);
  };

  return { play, phase };
};
