import React from 'react';
import { Loader2 } from 'lucide-react';

// Phones grouped by word: [{ word, phones: [{ sym, t0, t1 }] }].
const byWord = (labels) => labels.reduce((out, l) => {
  const last = out[out.length - 1];
  if (last && l.word && last.word === l.word && last.end === l.t0) { last.phones.push(l); last.end = l.t1; }
  else out.push({ word: l.word || '', phones: [l], end: l.t1 });
  return out;
}, []);

// Always-visible IPA of the current clip, next to the alphabetic transcript.
export const IpaLine = ({ clip, response, frac }) => {
  if (!clip) return null;
  const pending = clip.wav && clip.aligned === undefined;
  const labels = clip.aligned?.length ? clip.aligned : response?.labels || [];
  const t = frac * (response?.duration_s || 0);
  if (pending) {
    return (
      <p className="flex items-center gap-2 text-xs text-amber-300" data-testid="ipa-line-pending">
        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Trascrizione IPA in corso…
      </p>
    );
  }
  if (!labels.length) {
    return <p className="text-xs text-slate-500" data-testid="ipa-line-empty">{clip.wav ? 'Trascrizione IPA non disponibile per questa clip' : ''}</p>;
  }
  return (
    <div className="flex flex-wrap items-end gap-x-3 gap-y-2" data-testid="ipa-line">
      {byWord(labels).map((w, i) => (
        <span key={i} className="flex flex-col items-center" data-testid={`ipa-word-${i}`}>
          <span className="font-mono text-lg leading-none text-white">
            /{w.phones.map((p, j) => (
              <span key={j} className={`rounded px-px transition-colors ${t >= p.t0 && t < p.t1 && frac > 0 && frac < 1 ? 'bg-amber-400 text-slate-950' : ''}`}>{p.sym}</span>
            ))}/
          </span>
          {w.word && <span className="mt-1 text-[10px] text-slate-400">{w.word.trim()}</span>}
        </span>
      ))}
    </div>
  );
};
