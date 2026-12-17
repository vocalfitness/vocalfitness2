import React, { useEffect, useRef, useState } from 'react';
import { REST, target, timeline } from './vowelTractData';

// Hard palate / velum outline sampled left → right (viewBox 170×200, face to the left).
const PALATE = [[48, 98], [52, 92], [56, 89], [62, 88], [74, 81], [96, 76], [112, 75], [124, 82], [133, 90], [137, 96]];
const GAP = 4.5;
const palY = (x) => {
  for (let i = 1; i < PALATE.length; i += 1) {
    const [x0, y0] = PALATE[i - 1]; const [x1, y1] = PALATE[i];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return PALATE[PALATE.length - 1][1];
};
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const mix = (a, b, t) => a + (b - a) * t;
const lerpState = (a, b, t) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), round: mix(a.round, b.round, t), bunch: mix(a.bunch, b.bunch, t), jaw: mix(a.jaw, b.jaw, t) });
export const withJaw = (s) => ({ ...s, jaw: s.jaw ?? (s === REST ? 0.12 : 0.05 + (s.y / 100) * 0.9) });

export const tractShape = ({ x, y, round, bunch, jaw }) => {
  const jd = jaw * 9;
  const ax = 55.5 + 6 * bunch; const ay = 112 + jd * 0.7 + 3 * bunch;
  const px = 66 + x * 0.48; const py = 85 + y * 0.3 + jd * 0.25 - 4 * bunch;
  const w = 22 + 6 * bunch;
  const base = (xx) => mix(ay, 132, (xx - ax) / (124 - ax));
  const pts = [];
  for (let i = 0; i <= 28; i += 1) {
    const xx = ax + ((124 - ax) * i) / 28;
    let yy = base(xx) - (base(xx) - py) * Math.exp(-(((xx - px) / w) ** 2));
    yy = Math.max(yy, palY(xx) + GAP);
    pts.push(`${xx.toFixed(1)},${yy.toFixed(1)}`);
  }
  const rx = 128 + 5 * bunch;
  const tongue = `M${pts[0]} L${pts.slice(1).join(' L')} Q${rx + 2},128 ${rx},146 Q112,${148 + jd * 0.3} 90,${140 + jd * 0.4} Q70,${134 + jd * 0.6} ${(ax + 2).toFixed(1)},${(ay + 6).toFixed(1)} Z`;
  const upper = `M${mix(30, 27, round)},${mix(104, 103, round)} Q${mix(36, 34, round)},${mix(98, 100, round)} 42,102`;
  const lower = `M${mix(32, 27, round)},${109 + jd} Q${mix(38, 34, round)},${mix(107, 104, round) + jd} 42,${108 + jd}`;
  return { tongue, upper, lower, jd };
};

// Sagittal vowel animation: rest → vowel(s) → rest. `elements` = IPA list, or `targets` = [{x,y,round,bunch}].
export const VowelTract = ({ elements, targets, playKey = 0, autoPlay = true, testid = 'vowel-tract', onDone }) => {
  const keys = useRef(null);
  const done = useRef(onDone);
  done.current = onDone;
  const sig = JSON.stringify(targets || elements || []);
  const [s, setS] = useState(withJaw(REST));
  useEffect(() => {
    const t = targets || (elements || []).map(target);
    keys.current = timeline(t).map((f) => ({ ...f, s: withJaw(f.s) }));
    if (!autoPlay && !playKey) { setS(withJaw(REST)); return undefined; }
    let raf; const t0 = performance.now();
    const step = (now) => {
      const sec = Math.max(0.001, (now - t0) / 1000); const kk = keys.current;
      const i = Math.max(1, kk.findIndex((f) => f.at > sec));
      if (kk.findIndex((f) => f.at > sec) === -1) { setS(kk[kk.length - 1].s); done.current?.(); return; }
      const a = kk[i - 1]; const b = kk[i];
      setS(lerpState(a.s, b.s, ease((sec - a.at) / (b.at - a.at))));
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [sig, playKey, autoPlay]);
  return <TractSvg state={s} testid={testid} />;
};

export const TractSvg = ({ state, testid }) => {
  const { tongue, upper, lower, jd } = tractShape(state);
  return (
    <svg viewBox="0 0 170 200" className="w-full h-full" data-testid={testid} role="img" aria-label="Sezione sagittale: lingua, palato, denti, labbra e mandibola">
      <path d="M46,14 Q40,34 44,50 Q36,58 26,68 Q30,74 40,78 Q36,86 32,96 Q34,100 30,104 M30,118 Q34,128 38,134 Q44,146 70,150 Q92,152 104,160 L104,198" fill="none" stroke="rgba(148,163,184,0.55)" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M44,74 Q80,58 128,70 Q136,74 136,90" fill="rgba(34,211,238,0.05)" stroke="rgba(34,211,238,0.35)" strokeWidth="0.9" />
      <path d="M50,102 L50,96 Q54,88 62,88 Q74,78 96,76" fill="none" stroke="#e2e8f0" strokeWidth="2" strokeLinecap="round" />
      <path d="M48,96 L52,103 L54,96 Z" fill="#f8fafc" />
      <path d="M48,116 L52,109 L54,116 Z" fill="#f8fafc" transform={`translate(0 ${jd * 0.7})`} />
      <path d="M96,76 Q112,74 124,82 Q133,90 136,94" fill="none" stroke="#f9a8d4" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M137,88 Q141,120 141,158" fill="none" stroke="rgba(148,163,184,0.6)" strokeWidth="1.4" />
      <path d={upper} fill="none" stroke="#fda4af" strokeWidth="2.6" strokeLinecap="round" />
      <path d={lower} fill="none" stroke="#fda4af" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M52,116 Q56,126 70,134 Q100,142 126,150" fill="none" stroke="rgba(148,163,184,0.35)" strokeWidth="1" transform={`translate(0 ${jd * 0.5})`} />
      <path d={tongue} fill="rgba(244,114,182,0.35)" stroke="#f472b6" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
};
