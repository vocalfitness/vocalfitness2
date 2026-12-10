import { useEffect, useRef, useState } from 'react';

const COUNT = ['3', '2', '1'];
const STEP_MS = 800;
export const PRE_ROLL_MS = 300;

// Mic starts before the countdown, so the first word is never clipped; the countdown is trimmed off later, keeping PRE_ROLL_MS.
export const useCountdownRecorder = (maxS, onDone, onError) => {
  const [phase, setPhase] = useState(null);
  const [left, setLeft] = useState(0);
  const [stream, setStream] = useState(null);
  const ref = useRef({});

  const stop = () => {
    const r = ref.current;
    r.timers?.forEach(clearTimeout);
    clearInterval(r.tick);
    if (r.mr?.state === 'recording') r.mr.stop();
  };

  const start = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const mr = new MediaRecorder(stream);
    const chunks = [];
    const r = { mr, timers: [] };
    ref.current = r;
    mr.ondataavailable = (e) => chunks.push(e.data);
    mr.onerror = (e) => { r.failed = e?.error || new Error('Errore del registratore'); stop(); };
    mr.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      setStream(null);
      setPhase(null);
      if (r.failed) { onError?.(r.failed); return; }
      if (r.speakAt) onDone(new Blob(chunks, { type: mr.mimeType }), Math.max(0, r.speakAt - r.t0 - PRE_ROLL_MS));
    };
    mr.onstart = () => {
      r.t0 = performance.now();
      COUNT.forEach((c, i) => r.timers.push(setTimeout(() => setPhase(c), i * STEP_MS)));
      r.timers.push(setTimeout(() => {
        r.speakAt = performance.now();
        setPhase('speak');
        r.tick = setInterval(() => {
          const l = maxS - (performance.now() - r.speakAt) / 1000;
          setLeft(l);
          if (l <= 0) stop();
        }, 100);
      }, COUNT.length * STEP_MS));
    };
    setStream(stream);
    setPhase('3');
    setLeft(maxS);
    mr.start();
  };

  useEffect(() => stop, []);
  return { phase, left, start, stop, stream };
};
