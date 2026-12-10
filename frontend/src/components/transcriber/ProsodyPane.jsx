import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Headphones, Loader2, Lock } from 'lucide-react';
import BACKEND_URL, { authHeaders } from '../../lib/backend';
import { FAIL, SLOW, studentMessage, withRetry } from '../shadowing/net';

const API = `${BACKEND_URL}/api/shadowing`;
const ARROW = { fall: '↘', rise: '↗' };
const MAX = 300;
const SAMPLE = [
  { words: ['Nice', 'to', 'meet', 'you.'], accent: 2, tone: 'fall', ipa: 'naɪs tə miːt ju', why: 'la voce scende' },
  { words: ['What', 'do', 'you', 'want', 'to', 'do?'], accent: 5, tone: 'fall', ipa: 'wʌt də ju wɑnt tə duː', why: 'domanda con «what»: la voce scende' },
];

const Group = ({ g, i }) => (
  <div className={i ? 'border-t border-slate-200 pt-5' : ''} data-testid={`tr-pros-group-${i}`}>
    <p className="text-[20px] font-extrabold leading-snug text-slate-900 md:text-3xl">
      {g.words.map((w, k) => <React.Fragment key={k}><span className={k === g.accent ? 'text-orange-700 underline decoration-[3px] underline-offset-4' : ''}>{w}</span>{' '}</React.Fragment>)}
      <span className="ml-1 text-blue-700" aria-label={g.tone === 'fall' ? 'la voce scende' : 'la voce sale'}>{ARROW[g.tone]}</span>
    </p>
    <p className="mt-1 text-[15px] text-slate-600 md:text-base">/{g.ipa}/ · {g.why}</p>
  </div>
);

export const ProsodyPane = ({ text, dialect, premium }) => {
  const accent = dialect === 'RP' ? 'RP' : 'US';
  const nav = useNavigate();
  const [pred, setPred] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!premium) return undefined;
    document.body.style.paddingBottom = '120px';
    return () => { document.body.style.paddingBottom = ''; };
  }, [premium]);

  useEffect(() => {
    if (!premium) return;
    setPred(null);
    withRetry(() => axios.post(`${API}/predict`, { text, accent }, { headers: authHeaders(), timeout: 20000 })).then(setPred).catch((e) => setErr(studentMessage(e)));
  }, [text, accent, premium]);

  const train = async () => {
    setBusy(true); setErr(''); setSlow(false);
    const slowTimer = setTimeout(() => setSlow(true), 10000);
    try {
      const data = await withRetry(() => axios.post(`${API}/tts`, { text, accent }, { headers: authHeaders(), timeout: 20000 }), () => setSlow(true));
      for (let i = 0; i < 90 && data.status !== 'ready'; i += 1) {
        await new Promise((r) => setTimeout(r, 2000));
        const st = await axios.get(`${API}/sources/${data.id}`, { headers: authHeaders(), timeout: 15000 }).then((r) => r.data).catch((e) => {
          if (e.response && e.response.status < 500) throw e;
          setSlow(true);
          return {};
        });
        if (st.status === 'failed') { setErr(st.error || FAIL); return; }
        if (st.status) data.status = st.status;
      }
      if (data.status !== 'ready') { setErr(FAIL); return; }
      nav(`/lms/shadowing/${data.id}`);
    } catch (e) { setErr(studentMessage(e)); } finally { clearTimeout(slowTimer); setBusy(false); }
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
      <p className="mb-4 rounded-2xl bg-blue-50 px-4 py-3 text-[15px] font-semibold leading-snug text-blue-900 md:text-base" data-testid="tr-pros-howto">
        Guarda dove cade l'accento (parola sottolineata) e dove va la voce (freccia). Poi premi Ascolta e allenati.
      </p>
      <div className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5 md:p-6">
        <span className="inline-block rounded-full bg-amber-100 px-4 py-1.5 text-sm font-extrabold uppercase tracking-wide text-amber-800" data-testid="tr-pros-label">Prevista dalle regole</span>
        {!pred && !err && <Loader2 className="h-6 w-6 animate-spin text-blue-600" />}
        {pred?.groups.map((g, i) => <Group key={i} g={g} i={i} />)}
        {pred && <p className="text-[14px] text-slate-600 md:text-base" data-testid="tr-pros-notice">Parola sottolineata = accento principale. Un parlante reale può spezzare, accentare e intonare diversamente.</p>}
      </div>
      {createPortal(<div className="fixed inset-x-0 bottom-0 z-[70] border-t border-slate-200 bg-white/95 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur" data-testid="tr-pros-train-bar">
        {err && <p className="mb-2 rounded-xl bg-rose-50 px-4 py-2 text-[15px] text-rose-700" data-testid="tr-pros-error">{err}</p>}
        <button type="button" onClick={train} disabled={busy || long} data-testid="tr-pros-train"
          className="mx-auto flex min-h-[56px] w-full max-w-3xl items-center justify-center gap-3 rounded-2xl bg-orange-400 text-xl font-extrabold text-slate-950 disabled:opacity-50">
          {busy ? <Loader2 className="h-6 w-6 animate-spin" /> : <Headphones className="h-6 w-6" />}{busy ? (slow ? SLOW : 'Preparo la lettura…') : 'Ascolta e allenati'}
        </button>
        <p className="mt-1.5 text-center text-[13px] text-slate-600 md:text-base" data-testid="tr-pros-voice">Voce di {accent === 'RP' ? 'George (britannico)' : 'Steve (americano)'} · {text.length} / {MAX} caratteri{long ? ' · accorcia il testo per allenarti' : ''}</p>
      </div>, document.body)}
    </div>
  );
};
