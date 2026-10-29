import React from 'react';

const ROWS = [
  { k: 'ti', it: 'Lingua: posteriore ↔ anteriore', en: 'Tongue: back ↔ front', min: 12, max: 29, step: 0.1 },
  { k: 'td', it: 'Lingua: alta ↔ bassa (apertura)', en: 'Tongue: high ↔ low (openness)', min: 2.05, max: 3.5, step: 0.01 },
  { k: 'lips', it: 'Labbra: chiuse/arrotondate ↔ aperte', en: 'Lips: closed/rounded ↔ open', min: 0, max: 1.6, step: 0.01 },
  { k: 'tip', it: 'Punta della lingua (alveoli)', en: 'Tongue tip (alveolar ridge)', min: 0, max: 1.6, step: 0.01 },
  { k: 'velum', it: 'Velo: chiuso ↔ aperto (nasale)', en: 'Velum: closed ↔ open (nasal)', min: 0.01, max: 0.4, step: 0.01 },
  { k: 'tenseness', it: 'Tensione glottica (soffiata ↔ tesa)', en: 'Glottal tension (breathy ↔ pressed)', min: 0, max: 1, step: 0.01 },
  { k: 'frequency', it: 'Altezza (Hz)', en: 'Pitch (Hz)', min: 70, max: 300, step: 1 },
];

const fromState = (s) => {
  const c = s?.c || [];
  const at = (lo, hi) => { const m = c.find(([i]) => i >= lo && i <= hi); return m ? m[1] : 1.6; };
  return { ti: s?.ti ?? 20, td: s?.td ?? 2.9, lips: at(40.5, 43), tip: at(33, 37.5), velum: s?.velum ?? 0.01, tenseness: s?.tenseness ?? 0.6, frequency: s?.frequency ?? 120 };
};

export const toState = (v, voice) => ({
  ti: v.ti, td: v.td, velum: v.velum > 0.05 ? v.velum : null, tenseness: v.tenseness, frequency: v.frequency, voice,
  c: [...(v.lips < 1.55 ? [[41, v.lips]] : []), ...(v.tip < 1.55 ? [[36, v.tip]] : [])],
});

export const VtControls = ({ live, voice, onChange, onVoice, lang }) => {
  const v = fromState(live);
  return (
    <div className="space-y-3" data-testid="vt-controls">
      {ROWS.map((r) => (
        <label key={r.k} className="block">
          <span className="flex justify-between text-[11px] text-cyan-200/80">
            <span>{lang === 'it' ? r.it : r.en}</span>
            <span className="font-mono text-cyan-300" data-testid={`vt-val-${r.k}`}>{Number(v[r.k]).toFixed(r.step >= 1 ? 0 : 2)}</span>
          </span>
          <input
            type="range" min={r.min} max={r.max} step={r.step} value={v[r.k]}
            onChange={(e) => onChange(toState({ ...v, [r.k]: Number(e.target.value) }, voice))}
            className="w-full accent-cyan-400" data-testid={`vt-slider-${r.k}`}
          />
        </label>
      ))}
      <label className="flex items-center gap-2 text-xs text-cyan-100">
        <input type="checkbox" checked={voice} onChange={(e) => onVoice(e.target.checked)} className="accent-cyan-400" data-testid="vt-voice-toggle" />
        {lang === 'it' ? 'Corde vocali attive (sonoro)' : 'Vocal folds on (voiced)'}
      </label>
    </div>
  );
};
