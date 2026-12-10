import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Headphones, Loader2, Lock } from 'lucide-react';
import BACKEND_URL, { authHeaders } from '../../lib/backend';

const API = `${BACKEND_URL}/api/shadowing`;
const ARROW = { fall: '↘', rise: '↗' };
const MAX = 300;
const SAMPLE = [
  { words: ['Nice', 'to', 'meet', 'you.'], accent: 2, tone: 'fall', ipa: 'naɪs tə miːt ju', why: 'la voce scende' },
  { words: ['What', 'do', 'you', 'want', 'to', 'do?'], accent: 5, tone: 'fall', ipa: 'wʌt də ju wɑnt tə duː', why: 'domanda con «what»: la voce scende' },
];

const Group = ({ g, i }) => (
  <div className={i ? 'border-t border-slate-200 pt-5' : ''} data-testid={`tr-pros-group-${i}`}>
    <p className="text-3xl font-extrabold text-slate-900">
      {g.words.map((w, k) => <React.Fragment key={k}><span className={k === g.accent ? 'text-orange-700 underline decoration-[3px] underline-offset-4' : ''}>{w}</span>{' '}</React.Fragment>)}
      <span className="ml-1 text-blue-700" aria-label={g.tone === 'fall' ? 'la voce scende' : 'la voce sale'}>{ARROW[g.tone]}</span>
    </p>
    <p className="mt-1 text-base text-slate-600">/{g.ipa}/ · {g.why}</p>
  </div>
);

export const ProsodyPane = ({ text, dialect, premium }) => {
  const accent = dialect === 'RP' ? 'RP' : 'US';
  const nav = useNavigate();
  const [pred, setPred] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!premium) return;
    setPred(null);
    axios.post(`${API}/predict`, { text, accent }, { headers: authHeaders() }).then((r) => setPred(r.data)).catch(() => setErr('Prosodia non disponibile'));
  }, [text, accent, premium]);

  const train = async () => {
    setBusy(true); setErr('');
    try {
      const { data } = await axios.post(`${API}/tts`, { text, accent }, { headers: authHeaders() });
      for (let i = 0; i < 90 && data.status !== 'ready'; i += 1) {
        await new Promise((r) => setTimeout(r, 2000));
        const { data: s } = await axios.get(`${API}/sources/${data.id}`, { headers: authHeaders() });
        if (s.status === 'failed') throw new Error(s.error);
        data.status = s.status;
      }
      if (data.status !== 'ready') throw new Error('Preparazione troppo lunga: riprova.');
      nav(`/lms/shadowing/${data.id}`);
    } catch (e) { setErr(e.response?.data?.detail || e.message); }
    setBusy(false);
  };

  if (!premium) {
    return (
      <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white" data-testid="tr-pros-locked">
        <div className="pointer-events-none select-none space-y-5 p-6 blur-[3px]" aria-hidden>
          <span className="inline-block rounded-full bg-amber-100 px-4 py-1.5 text-sm font-extrabold uppercase tracking-wide text-amber-800">Prevista dalle regole</span>
          {SAMPLE.map((g, i) => <Group key={i} g={g} i={i} />)}
        </div>
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white/70 p-6 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-900 text-white"><Lock className="h-6 w-6" /></span>
          <p className="max-w-sm text-lg font-bold text-slate-900">Con l'abbonamento vedi dove cade l'accento e come si muove la voce nel tuo testo, e ti alleni a ripeterlo.</p>
          <a href="/abbonamento" className="flex min-h-[52px] items-center rounded-2xl bg-orange-400 px-6 text-lg font-extrabold text-slate-950" data-testid="tr-pros-subscribe">Scopri l'abbonamento</a>
        </div>
      </div>
    );
  }
  const long = text.length > MAX;
  return (
    <div data-testid="tr-prosody">
      <div className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6">
        <span className="inline-block rounded-full bg-amber-100 px-4 py-1.5 text-sm font-extrabold uppercase tracking-wide text-amber-800" data-testid="tr-pros-label">Prevista dalle regole</span>
        {!pred && !err && <Loader2 className="h-6 w-6 animate-spin text-blue-600" />}
        {pred?.groups.map((g, i) => <Group key={i} g={g} i={i} />)}
        {pred && <p className="text-base text-slate-600" data-testid="tr-pros-notice">Parola sottolineata = accento principale. Un parlante reale può spezzare, accentare e intonare diversamente.</p>}
      </div>
      <button type="button" onClick={train} disabled={busy || long} data-testid="tr-pros-train"
        className="mt-6 flex min-h-[56px] w-full items-center justify-center gap-3 rounded-2xl bg-orange-400 text-xl font-extrabold text-slate-950 disabled:opacity-50">
        {busy ? <Loader2 className="h-6 w-6 animate-spin" /> : <Headphones className="h-6 w-6" />}{busy ? 'Preparo la lettura…' : 'Ascolta e allenati'}
      </button>
      <p className="mt-2 text-center text-base text-slate-600" data-testid="tr-pros-voice">Voce di {accent === 'RP' ? 'George (britannico)' : 'Steve (americano)'} · {text.length} / {MAX} caratteri{long ? ' · accorcia il testo per allenarti' : ''}</p>
      {err && <p className="mt-3 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700" data-testid="tr-pros-error">{err}</p>}
    </div>
  );
};
