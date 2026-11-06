import React, { useState } from 'react';
import { CheckCircle2, XCircle, AlertTriangle, ExternalLink, Loader2, Rocket, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../ui/button';
import { studioApi } from './studioApi';

export const PublishStep = ({ data, setData, cardId }) => {
  const [busy, setBusy] = useState(false);
  const s = data.summary;
  const pub = data.card.published;
  const go = async (want) => {
    setBusy(true);
    try { setData(await studioApi.publish(cardId, want)); toast.success(want ? 'Scheda pubblicata' : 'Scheda tolta dalla libreria'); } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-4" data-testid="studio-publish-step">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 space-y-3">
        <h3 className="text-white font-bold">Cosa blocca la pubblicazione</h3>
        {s.blockers.length ? s.blockers.map((b) => (
          <div key={b} className="flex items-center gap-2 text-rose-200 text-sm" data-testid="studio-blocker"><XCircle className="w-4 h-4 text-rose-400 shrink-0" /> {b}</div>
        )) : <div className="flex items-center gap-2 text-emerald-300 text-sm"><CheckCircle2 className="w-4 h-4" /> Niente: tutti i testi hanno l'audio che combacia e le immagini obbligatorie ci sono.</div>}
        {s.clips.unverified > 0 && <div className="flex items-center gap-2 text-amber-200 text-sm" data-testid="studio-warning-unverified"><AlertTriangle className="w-4 h-4 shrink-0" /> {s.clips.unverified} audio ancora da verificare: non bloccano, ma conviene ascoltarli prima.</div>}
        <p className="text-xs text-slate-500">Gli audio "Da rifare" non compaiono mai nella scheda pubblica, anche se è già pubblicata.</p>
      </div>
      {pub && !s.ready && <p className="text-sm text-amber-200" data-testid="studio-published-not-ready">La scheda è già pubblica ma non è completa: gli studenti la vedono senza gli audio da rifare o mancanti.</p>}
      <div className="flex flex-wrap gap-3">
        <a href={`/lms/phoneme/${cardId}`} target="_blank" rel="noreferrer" data-testid="studio-preview-link">
          <Button variant="outline" className="border-slate-600 text-slate-200"><ExternalLink className="w-4 h-4 mr-1.5" /> Anteprima come studente</Button>
        </a>
        {!pub && <Button onClick={() => go(true)} disabled={!s.ready || busy} className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold" data-testid="studio-publish-btn">{busy ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Rocket className="w-4 h-4 mr-1.5" />} Pubblica</Button>}
        {pub && <Button variant="outline" onClick={() => window.confirm('Tolgo la scheda dalla libreria pubblica?') && go(false)} disabled={busy} className="border-rose-500/50 text-rose-300" data-testid="studio-unpublish-btn"><EyeOff className="w-4 h-4 mr-1.5" /> Togli dalla libreria</Button>}
      </div>
    </div>
  );
};
