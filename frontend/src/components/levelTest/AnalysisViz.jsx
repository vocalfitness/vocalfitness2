import React, { useEffect, useRef, useState } from 'react';
import { analyseWav, SPEC_MAX_HZ } from '../../lib/signalViz';

// Timeline (ms) calibrated on the real /score time (~1.8–2 s).
const T_WAVE = 450;      // real waveform draws in
const T_SPEC = 1500;     // real spectrogram columns light up
const T_LOCK = 350;      // measured F1/F2 lines trace in once the result arrives
const T_HOLD = 400;      // short read of the values, then hand over
const STAGES = ['Segnale', 'Spettro', 'Formanti F1 · F2'];

// dark → cyan → orange colormap
const colour = (v) => {
  const t = Math.max(0, Math.min(1, v));
  if (t < 0.5) { const k = t / 0.5; return [8 + 20 * k, 20 + 180 * k, 40 + 190 * k]; }
  const k = (t - 0.5) / 0.5; return [28 + 223 * k, 200 - 54 * k, 230 - 170 * k];
};

const formantsOf = (result) => {
  const pf = result?.by_dialect?.[result?.shown_dialect || 'RP']?.per_formant || [];
  const get = (n) => pf.find((f) => f.name === n);
  return { F1: get('F1'), F2: get('F2') };
};

export const AnalysisViz = ({ wav, result, onFinished, testid = 'lt-analysis-viz' }) => {
  const canvasRef = useRef(null);
  const dataRef = useRef(null);
  const specImgRef = useRef(null);
  const resultRef = useRef(null);
  const finishedRef = useRef(false);
  const [stage, setStage] = useState(0);
  const [label, setLabel] = useState('');

  useEffect(() => { resultRef.current = result ? { r: result, at: performance.now() } : null; }, [result]);

  useEffect(() => {
    let raf; let alive = true;
    const t0 = performance.now();
    analyseWav(wav).then((d) => {
      if (!alive) return;
      dataRef.current = d;
      const off = document.createElement('canvas');
      off.width = d.columns; off.height = d.bins;
      const ctx = off.getContext('2d'); const img = ctx.createImageData(d.columns, d.bins);
      d.spec.forEach((col, c) => col.forEach((db, b) => {
        const [r, g, bl] = colour((db - (d.top - 55)) / 55);
        const p = ((d.bins - 1 - b) * d.columns + c) * 4;
        img.data[p] = r; img.data[p + 1] = g; img.data[p + 2] = bl; img.data[p + 3] = 255;
      }));
      ctx.putImageData(img, 0, 0); specImgRef.current = off;
    }).catch(() => {});

    const draw = () => {
      if (!alive) return;
      const cv = canvasRef.current; const d = dataRef.current;
      if (cv && d) {
        const dpr = window.devicePixelRatio || 1;
        const W = cv.clientWidth; const H = cv.clientHeight;
        if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
        const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
        const now = performance.now(); const t = now - t0;
        const res = resultRef.current;
        // Once the result is in, finish any remaining reveal quickly.
        const fast = res ? Math.min(1, (now - res.at) / 180) : 0;
        const pWave = Math.max(Math.min(1, t / T_WAVE), fast);
        const pSpec = Math.max(Math.min(1, Math.max(0, t - 250) / T_SPEC), fast);
        const colW = W / d.columns;
        // spectrogram (real FFT of the take)
        if (specImgRef.current && pSpec > 0) {
          g.save(); g.globalAlpha = 0.92; g.imageSmoothingEnabled = true;
          g.beginPath(); g.rect(0, 0, W * pSpec, H); g.clip();
          g.drawImage(specImgRef.current, 0, 0, W, H); g.restore();
        }
        // waveform (real samples): full first, then a thin overlay so the spectrum reads
        const mid = H / 2; const amp = ((H / 2 - 4) / d.peak) * (1 - 0.55 * pSpec);
        g.fillStyle = `rgba(226,250,255,${0.9 - 0.6 * pSpec})`;
        for (let c = 0; c < Math.floor(d.columns * pWave); c++) {
          const [lo, hi] = d.wave[c]; g.fillRect(c * colW, mid - hi * amp, Math.max(1, colW - 1), Math.max(1, (hi - lo) * amp));
        }
        const [v0, v1] = d.voiced; const x0 = v0 * colW; const x1 = (v1 + 1) * colW;
        const fm = res ? formantsOf(res.r) : {};
        const lock = res && (fm.F1 || fm.F2) ? Math.min(1, Math.max(0, now - res.at - 180) / T_LOCK) : 0;
        if (!res || (!fm.F1 && !fm.F2)) {
          // scanning beam over the voiced region while the server measures
          if (pSpec >= 1 && !res) {
            const ph = (Math.sin((t - T_SPEC) / 260) + 1) / 2; const bx = x0 + (x1 - x0) * ph;
            const grd = g.createLinearGradient(bx - 18, 0, bx + 18, 0);
            grd.addColorStop(0, 'rgba(251,146,60,0)'); grd.addColorStop(0.5, 'rgba(251,146,60,0.55)'); grd.addColorStop(1, 'rgba(251,146,60,0)');
            g.fillStyle = grd; g.fillRect(bx - 18, 0, 36, H);
          }
        } else {
          const y = (hz) => H - (hz / SPEC_MAX_HZ) * H;
          const yF1 = fm.F1?.measured ? y(fm.F1.measured) : null;
          [['F1', fm.F1, '#fb923c'], ['F2', fm.F2, '#f0fdff']].forEach(([name, f, col]) => {
            if (!f?.measured) return;
            const yy = y(f.measured); const xe = x0 + (x1 - x0) * lock;
            g.strokeStyle = 'rgba(2,6,18,0.85)'; g.lineWidth = 6; g.beginPath(); g.moveTo(x0, yy); g.lineTo(xe, yy); g.stroke();
            g.strokeStyle = col; g.lineWidth = 2.5; g.shadowColor = name === 'F2' ? '#22d3ee' : col; g.shadowBlur = 12;
            g.beginPath(); g.moveTo(x0, yy); g.lineTo(xe, yy); g.stroke(); g.shadowBlur = 0;
            if (f.reference) { g.setLineDash([3, 4]); g.lineWidth = 1; g.globalAlpha = 0.6 * lock; g.beginPath(); g.moveTo(x0, y(f.reference)); g.lineTo(x1, y(f.reference)); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
            if (lock > 0.6) {
              // keep the two labels apart when F1 and F2 are close on screen
              const ly = name === 'F2' && yF1 !== null && yF1 - yy < 16 ? yF1 - 16 : yy;
              g.font = 'bold 11px ui-monospace, monospace';
              const txt = `${name} ${Math.round(f.measured)} Hz`; const tw = g.measureText(txt).width;
              g.fillStyle = 'rgba(5,11,24,0.75)'; g.fillRect(W - tw - 12, ly - 12, tw + 8, 15);
              g.fillStyle = col; g.fillText(txt, W - tw - 8, ly - 1);
            }
          });
        }
        const st = res ? 2 : pSpec >= 1 ? 2 : pWave >= 1 ? 1 : 0;
        setStage((s) => (s === st ? s : st));
        const lbl = res && (fm.F1 || fm.F2) ? 'misurate' : res ? 'fatto' : st === 2 ? 'LPC 5500 · 5000 · 4500 Hz' : '';
        setLabel((l) => (l === lbl ? l : lbl));
        const doneAt = res ? res.at + 180 + ((fm.F1 || fm.F2) ? T_LOCK + T_HOLD : 120) : Infinity;
        if (now >= doneAt && !finishedRef.current) { finishedRef.current = true; onFinished?.(); }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, [wav]); // eslint-disable-line

  return (
    <div className="w-full" data-testid={testid}>
      <div className="relative h-28 rounded-xl overflow-hidden border border-cyan-500/25 bg-[#050b18]">
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
        <span className="absolute left-2 top-1 text-[9px] font-mono text-cyan-200/50">{SPEC_MAX_HZ} Hz</span>
        <span className="absolute left-2 bottom-1 text-[9px] font-mono text-cyan-200/50">0</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] uppercase tracking-widest font-bold" data-testid={`${testid}-stages`}>
        {STAGES.map((s, i) => (
          <span key={s} className={i < stage ? 'text-cyan-300' : i === stage ? 'text-orange-300' : 'text-slate-600'}>
            {i < stage ? '✓ ' : ''}{s}
          </span>
        ))}
        <span className="font-mono normal-case tracking-normal text-slate-400" data-testid={`${testid}-label`}>{label}</span>
      </div>
    </div>
  );
};
