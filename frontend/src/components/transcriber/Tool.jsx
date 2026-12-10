import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Loader2, Lock, Wand2 } from 'lucide-react';
import BACKEND_URL, { authHeaders } from '../../lib/backend';
import { Cta } from '../groupCourse/ui';
import { Result } from './Result';
import { CsUpsell, EMPTY_NOTE } from './Levels';

const API = `${BACKEND_URL}/api/transcriber`;
const SAMPLE = "I can't believe that the classes of the year weren't recorded. What are you waiting for?";
const nf = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

const Seg = ({ value, onChange, options, testid }) => (
  <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-1" data-testid={testid}>
    {options.map(([id, label]) => (
      <button key={id} type="button" onClick={() => onChange(id)} data-testid={`${testid}-${id}`} aria-pressed={value === id}
        className={`rounded-full px-4 py-2 text-sm font-bold transition-colors duration-200 ${value === id ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30' : 'text-slate-600 hover:text-slate-900'}`}>{label}</button>
    ))}
  </div>
);

const Switch = ({ on, onChange, us }) => (
  <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} data-testid="tr-weak-toggle" className="inline-flex items-center gap-3 text-sm font-semibold text-slate-700">
    <span className={`relative h-6 w-11 rounded-full transition-colors duration-200 ${on ? 'bg-blue-600' : 'bg-slate-300'}`}>
      <span className={`absolute left-0 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 ${on ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
    </span>
    Forme deboli <span className="font-normal text-slate-400" style={{ fontFamily: 'system-ui' }}>of → {on ? '/əv/' : us ? '/ʌv/' : '/ɒv/'}</span>
  </button>
);

const Upsell = ({ limits }) => (
  <div className="flex flex-col gap-4 rounded-3xl border border-blue-200 bg-gradient-to-br from-blue-50 to-white p-6 sm:flex-row sm:items-center sm:justify-between" data-testid="tr-upsell">
    <div className="flex items-start gap-4">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white"><Lock className="h-5 w-5" /></span>
      <p className="text-sm leading-relaxed text-slate-600"><b className="block text-base text-slate-900">Ho trascritto i primi {nf(limits.free)} caratteri.</b>
        Con l'accesso completo trascrivi testi fino a {nf(limits.full)} caratteri e apri tutto il Portale Vocal Fitness.</p>
    </div>
    <Cta onClick={() => { window.location.href = '/abbonamento'; }} testid="tr-upsell-cta" className="shrink-0 px-6 py-3 text-sm">Attiva l'accesso completo</Cta>
  </div>
);

export const Tool = () => {
  const [text, setText] = useState('');
  const [dialect, setDialect] = useState('RP');
  const [weak, setWeak] = useState(true);
  const [limits, setLimits] = useState({ limit: 500, free: 500, full: 5000, premium: false });
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pane, setPane] = useState(null);
  useEffect(() => { axios.get(`${API}/limits`, { headers: authHeaders() }).then((r) => setLimits(r.data)).catch(() => {}); }, []);

  const run = async (source = text) => {
    if (!source.trim()) return;
    setBusy(true);
    setError('');
    try {
      setData({ ...(await axios.post(API, { text: source, dialect, weak }, { headers: authHeaders() })).data, text: source });
    } catch (e) {
      setError(e.response?.data?.detail || 'Trascrizione non riuscita. Riprova tra poco.');
    } finally { setBusy(false); }
  };
  const over = text.length > limits.limit;

  return (
    <div className="space-y-6" data-testid="tr-tool">
      {!data && <p className="max-w-2xl text-base leading-relaxed text-slate-600 md:text-lg" data-testid="tr-empty-note">{EMPTY_NOTE}</p>}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl shadow-blue-900/10 sm:p-7">
        <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={20000} rows={6} spellCheck={false} data-testid="tr-input"
          placeholder="Incolla qui il testo inglese…"
          className="w-full resize-y rounded-2xl border border-slate-200 bg-slate-50/60 p-4 text-base leading-relaxed text-slate-900 outline-none transition-colors duration-200 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white" />
        <div className="mt-2 flex items-center justify-between text-xs">
          <button type="button" onClick={() => { setText(SAMPLE); run(SAMPLE); }} className="font-semibold text-blue-600 hover:text-blue-800" data-testid="tr-sample">Prova con una frase di esempio</button>
          <span className={over ? 'font-bold text-rose-600' : 'text-slate-400'} data-testid="tr-counter">{nf(text.length)} / {nf(limits.limit)}</span>
        </div>
        {over && <p className="mt-2 text-xs text-rose-600" data-testid="tr-over-note">{limits.premium ? `Trascrivo i primi ${nf(limits.limit)} caratteri.` : `Gratis trascrivo i primi ${nf(limits.free)} caratteri. Con l'abbonamento arrivi a ${nf(limits.full)}.`}</p>}
        <div className="mt-5 flex flex-col gap-4 border-t border-slate-100 pt-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
            <Seg value={dialect} onChange={setDialect} testid="tr-dialect" options={[['RP', 'British · RP'], ['US', 'American']]} />
            <Switch on={weak} onChange={setWeak} us={dialect === 'US'} />
          </div>
          <button type="button" onClick={() => run()} disabled={busy || !text.trim()} data-testid="tr-submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 px-8 py-4 text-base font-bold text-white shadow-xl shadow-blue-600/30 transition-[transform,box-shadow,opacity] duration-300 hover:scale-[1.03] hover:shadow-blue-500/50 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100">
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Wand2 className="h-5 w-5" />} Trascrivi
          </button>
        </div>
        {error && <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700" data-testid="tr-error">{error}</p>}
      </div>
      {data?.truncated && !data.premium && <Upsell limits={limits} />}
      {data && <Result key={`${data.dialect}-${data.premium}`} data={data} onPane={setPane} />}
      {data && !data.premium && pane !== 'prosody' && <CsUpsell />}
    </div>
  );
};
