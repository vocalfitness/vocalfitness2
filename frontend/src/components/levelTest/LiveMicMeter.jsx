import React, { useEffect, useRef } from 'react';

// REAL microphone level while recording: an AnalyserNode on the live mic stream.
// Each bar is the RMS of a real ~45 ms slice of the input; silence = flat, loud = tall.
export const LiveMicMeter = ({ stream, className = '', bars = 40 }) => {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!stream) return undefined;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    ctx.resume?.();
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser();
    an.fftSize = 2048;
    src.connect(an);
    const buf = new Float32Array(an.fftSize);
    const hist = new Array(bars).fill(0);
    let raf; let last = 0;

    const draw = (now) => {
      raf = requestAnimationFrame(draw);
      const cv = canvasRef.current;
      if (!cv) return;
      if (now - last >= 45) {
        last = now;
        an.getFloatTimeDomainData(buf);
        let e = 0; for (let i = 0; i < buf.length; i++) e += buf[i] * buf[i];
        const rms = Math.sqrt(e / buf.length);
        // dBFS → 0..1 (−60 dB floor = flat, −6 dB = full)
        const db = 20 * Math.log10(rms + 1e-9);
        hist.push(Math.max(0, Math.min(1, (db + 60) / 54))); hist.shift();
      }
      const dpr = window.devicePixelRatio || 1;
      const W = cv.clientWidth; const H = cv.clientHeight;
      if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
      const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      const bw = W / bars;
      hist.forEach((v, i) => {
        const h = Math.max(2, v * (H - 2));
        g.fillStyle = v > 0.05 ? `rgba(251,146,60,${0.45 + 0.55 * v})` : 'rgba(100,116,139,0.6)';
        g.fillRect(i * bw + bw * 0.2, (H - h) / 2, bw * 0.6, h);
      });
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); src.disconnect(); ctx.close?.(); };
  }, [stream, bars]);

  return <canvas ref={canvasRef} className={`w-full h-full ${className}`} data-testid="lt-live-mic-meter" />;
};
