import React, { useState } from 'react';
import { Scissors, Loader2, Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../ui/button';
import { PlayButton } from './StudioBits';
import { studioApi } from './studioApi';

/** Standard procedure for isolated phonemes: vowel extracted from a word of the same voice, lengthened, faded, formant-checked. */
export const ExtractPanel = ({ data, clipKey, cardId, setData, onClose }) => {
  const target = data.clips.find((c) => c.key === clipKey);
  const words = data.clips.filter((c) => c.group === 'words' && c.dialect === target.dialect && c.url && c.status === 'ok');
  const [from, setFrom] = useState(words[0]?.key || '');
  const [cand, setCand] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = async (install) => {
    setBusy(true);
    try {
      const r = await studioApi.extract(cardId, clipKey, { from_key: from, install });
      if (install) { setData(r); toast.success('Fonema isolato inserito · estratto da ' + r.candidate.from); onClose(); } else setCand(r.candidate);
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  const off = (v, ref) => Math.round(((v - ref) / ref) * 100);
  return (
    <div className="rounded-xl border border-violet-500/40 bg-violet-500/5 p-4 space-y-3" data-testid="extract-panel">
      <div className="flex items-center justify-between"><h4 className="text-white font-bold text-sm flex items-center gap-2"><Scissors className="w-4 h-4 text-violet-300" /> Estrai il fonema {target.dialect} da una parola</h4>
        <button onClick={onClose} className="text-slate-400" data-testid="extract-close"><X className="w-4 h-4" /></button></div>
      <p className="text-xs text-slate-400">La vocale viene presa da una parola della stessa voce dove suona bene, allungata a 0,6 s, sfumata in chiusura e controllata con le formanti.</p>
      <div className="flex flex-wrap items-center gap-2">
        <select value={from} onChange={(e) => { setFrom(e.target.value); setCand(null); }} className="bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-sm text-white" data-testid="extract-from">
          {words.map((w) => <option key={w.key} value={w.key}>{w.label}</option>)}
        </select>
        <PlayButton url={words.find((w) => w.key === from)?.url} testId="extract-from-play" />
        <Button size="sm" onClick={() => run(false)} disabled={!from || busy} className="bg-violet-500 hover:bg-violet-400 text-white" data-testid="extract-preview-btn">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Crea anteprima'}</Button>
      </div>
      {cand && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg bg-slate-950/70 p-3" data-testid="extract-candidate">
          <PlayButton url={cand.url} testId="extract-candidate-play" />
          <div className="text-xs font-mono text-slate-300 flex-1">
            {cand.duration}s · F1 {cand.f1} Hz · F2 {cand.f2} Hz
            {cand.ref && <span className="block text-slate-500">riferimento {cand.ref.source}: F1 {cand.ref.f1} ({off(cand.f1, cand.ref.f1)}%) · F2 {cand.ref.f2} ({off(cand.f2, cand.ref.f2)}%)</span>}
          </div>
          <Button size="sm" onClick={() => run(true)} disabled={busy} className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold" data-testid="extract-install-btn"><Check className="w-4 h-4 mr-1" /> Inserisci nella scheda</Button>
        </div>
      )}
    </div>
  );
};
