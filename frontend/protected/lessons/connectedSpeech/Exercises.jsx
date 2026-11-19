import React, { useMemo, useRef, useState } from 'react';
import { Check, X, RotateCcw, Mic, Square, Play, Headphones } from 'lucide-react';
import { useT, useL } from '../../lib/lessonI18n';
import { Reveal, Head } from '../consonantTour/ui';
import { EXAMPLES, PHENOMENA, phenomenon, ruleText, gaps } from './data';
import { play } from './Phenomenon';

const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
const Card = ({ children, testid }) => <Reveal className="rounded-3xl border border-cyan-500/15 bg-slate-900/40 p-5 sm:p-8"><div data-testid={testid}>{children}</div></Reveal>;
const btn = 'inline-flex items-center gap-2 rounded-full border border-cyan-500/30 px-4 py-2 text-[11px] font-bold uppercase tracking-widest text-cyan-200 transition-colors hover:border-orange-400 hover:text-orange-200';

const Score = ({ ok, total, onReset }) => {
  const T = useT();
  return (
    <div className="mt-6 flex items-center justify-between gap-3 text-sm text-slate-400">
      <span data-testid="cs-score">{T('Punteggio', 'Score')}: <b className="text-white">{ok}</b> / {total}</span>
      <button onClick={onReset} className={btn} data-testid="cs-reset"><RotateCcw size={12} /> {T('Nuovo giro', 'New round')}</button>
    </div>
  );
};

const makeQuiz = () => shuffle(EXAMPLES).slice(0, 8).map((ex) => ({
  ex, options: shuffle([ex.ph, ...shuffle(PHENOMENA.filter((p) => p.family !== phenomenon(ex.ph).family).map((p) => p.id)).slice(0, 3)]),
}));

export const Quiz = () => {
  const T = useT();
  const L = useL();
  const [qs, setQs] = useState(makeQuiz);
  const [i, setI] = useState(0);
  const [pick, setPick] = useState(null);
  const [ok, setOk] = useState(0);
  const q = qs[i];
  const done = i >= qs.length;
  const choose = (id) => { if (pick) return; setPick(id); if (id === q.ex.ph) setOk((n) => n + 1); };
  const reset = () => { setQs(makeQuiz()); setI(0); setPick(null); setOk(0); };
  return (
    <section className="py-10" id="cs-quiz">
      <Head kicker={T('Esercizio 1', 'Exercise 1')} title={T('Riconosci il fenomeno', 'Identify the process')} sub={T('Ascolta la frase collegata e scegli il fenomeno principale.', 'Listen to the connected phrase and choose the main process.')} />
      <Card testid="cs-quiz">
        {done ? <Score ok={ok} total={qs.length} onReset={reset} /> : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-mono text-xs text-slate-500">{i + 1} / {qs.length}</span>
              <button onClick={() => play(q.ex.id, 'nat')} className={btn} data-testid="cs-quiz-listen"><Headphones size={12} /> {T('Ascolta', 'Listen')}</button>
            </div>
            <p className="mt-4 text-2xl font-black text-white" data-testid="cs-quiz-text">{q.ex.text}</p>
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              {q.options.map((id) => {
                const state = pick && (id === q.ex.ph ? 'ok' : id === pick ? 'ko' : '');
                return (
                  <button key={id} onClick={() => choose(id)} data-testid={`cs-quiz-option-${id}`}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-left text-sm font-semibold transition-colors ${state === 'ok' ? 'border-lime-400 bg-lime-500/10 text-lime-200' : state === 'ko' ? 'border-rose-400 bg-rose-500/10 text-rose-200' : 'border-cyan-500/20 text-slate-200 hover:border-orange-400'}`}>
                    {L(phenomenon(id).t)} {state === 'ok' ? <Check size={16} /> : state === 'ko' ? <X size={16} /> : null}
                  </button>
                );
              })}
            </div>
            {pick && (
              <div className="mt-5 rounded-xl border border-orange-400/20 bg-orange-500/[0.05] p-4 text-sm text-slate-300" data-testid="cs-quiz-feedback">
                <p className="ipa text-orange-300">{q.ex.cit} → {q.ex.conn}</p>
                <p className="mt-1">{L(phenomenon(q.ex.ph).t)} · <span className="ipa text-cyan-200">{ruleText(phenomenon(q.ex.ph), L)}</span></p>
                <button onClick={() => { setI(i + 1); setPick(null); }} className={`${btn} mt-3`} data-testid="cs-quiz-next">{T('Avanti', 'Next')}</button>
              </div>
            )}
          </>
        )}
      </Card>
    </section>
  );
};

const makeFind = () => shuffle(EXAMPLES.filter((e) => e.at !== null)).slice(0, 6);

export const FindThePoint = () => {
  const T = useT();
  const L = useL();
  const [items, setItems] = useState(makeFind);
  const [i, setI] = useState(0);
  const [pick, setPick] = useState(null);
  const [ok, setOk] = useState(0);
  const ex = items[i];
  const words = useMemo(() => (ex ? ex.text.split(' ') : []), [ex]);
  const choose = (g) => { if (pick !== null) return; setPick(g); if (gaps(ex).includes(g)) setOk((n) => n + 1); };
  const reset = () => { setItems(makeFind()); setI(0); setPick(null); setOk(0); };
  return (
    <section className="py-10" id="cs-find">
      <Head kicker={T('Esercizio 2', 'Exercise 2')} title={T('Ascolta e trova il punto', 'Listen and find the spot')} sub={T('Tocca lo spazio tra le parole in cui avviene il fenomeno.', 'Tap the gap between the words where the process happens.')} />
      <Card testid="cs-find">
        {i >= items.length ? <Score ok={ok} total={items.length} onReset={reset} /> : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-mono text-xs text-slate-500">{i + 1} / {items.length}</span>
              <button onClick={() => play(ex.id, 'nat')} className={btn} data-testid="cs-find-listen"><Headphones size={12} /> {T('Ascolta', 'Listen')}</button>
            </div>
            <p className="mt-4 text-sm text-slate-400" data-testid="cs-find-target">{T('Trova', 'Find')}: <b className="text-orange-300">{L(phenomenon(ex.ph).t)}</b></p>
            <div className="mt-4 flex flex-wrap items-center gap-y-3 text-2xl font-black text-white">
              {words.map((w, k) => (
                <React.Fragment key={k}>
                  <span>{w}</span>
                  {k < words.length - 1 && (
                    <button onClick={() => choose(k)} data-testid={`cs-find-gap-${k}`} aria-label={`${w} | ${words[k + 1]}`}
                      className={`mx-1.5 h-9 w-7 rounded-lg border-2 border-dashed transition-colors ${pick === null ? 'border-cyan-500/40 hover:border-orange-400 hover:bg-orange-500/10' : gaps(ex).includes(k) ? 'border-lime-400 bg-lime-500/20' : k === pick ? 'border-rose-400 bg-rose-500/20' : 'border-slate-700'}`} />
                  )}
                </React.Fragment>
              ))}
            </div>
            {pick !== null && (
              <div className="mt-5 rounded-xl border border-orange-400/20 bg-orange-500/[0.05] p-4 text-sm text-slate-300" data-testid="cs-find-feedback">
                <p className="font-bold">{gaps(ex).includes(pick) ? T('Esatto.', 'Correct.') : T('Non qui.', 'Not here.')} {L(phenomenon(ex.ph).t)}</p>
                <p className="ipa mt-1 text-orange-300">{ex.conn}</p>
                <button onClick={() => { setI(i + 1); setPick(null); }} className={`${btn} mt-3`} data-testid="cs-find-next">{T('Avanti', 'Next')}</button>
              </div>
            )}
          </>
        )}
      </Card>
    </section>
  );
};

export const RecordCompare = () => {
  const T = useT();
  const L = useL();
  const [id, setId] = useState(EXAMPLES[0].id);
  const [rec, setRec] = useState(null);
  const [url, setUrl] = useState('');
  const [err, setErr] = useState('');
  const chunks = useRef([]);
  const ex = EXAMPLES.find((e) => e.id === id);
  const start = async () => {
    setErr('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunks.current = [];
      mr.ondataavailable = (e) => chunks.current.push(e.data);
      mr.onstop = () => { stream.getTracks().forEach((t) => t.stop()); if (url) URL.revokeObjectURL(url); setUrl(URL.createObjectURL(new Blob(chunks.current, { type: mr.mimeType }))); setRec(null); };
      mr.start(); setRec(mr);
    } catch { setErr(T('Microfono non disponibile: controlla i permessi del browser.', 'Microphone unavailable: check browser permissions.')); }
  };
  return (
    <section className="py-10" id="cs-record">
      <Head kicker={T('Esercizio 3', 'Exercise 3')} title={T('Registrati e confronta', 'Record and compare')} sub={T('Ascolta il modello, ripeti la frase collegata e riascoltati. La registrazione resta sul tuo dispositivo.', 'Listen to the model, repeat the connected phrase and play yourself back. The recording stays on your device.')} />
      <Card testid="cs-record">
        <select value={id} onChange={(e) => { setId(e.target.value); setUrl(''); }} className="w-full rounded-xl border border-cyan-500/30 bg-slate-950 px-4 py-3 text-white" data-testid="cs-record-select">
          {PHENOMENA.map((p) => <optgroup key={p.id} label={L(p.t)}>{EXAMPLES.filter((e) => e.ph === p.id).map((e) => <option key={e.id} value={e.id}>{e.text}</option>)}</optgroup>)}
        </select>
        <p className="ipa mt-3 text-orange-300">{ex.conn}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button onClick={() => play(id, 'nat')} className={btn} data-testid="cs-record-model"><Play size={12} /> {T('Modello', 'Model')}</button>
          {rec ? (
            <button onClick={() => rec.stop()} className="inline-flex items-center gap-2 rounded-full bg-rose-500 px-4 py-2 text-[11px] font-bold uppercase tracking-widest text-white" data-testid="cs-record-stop"><Square size={12} /> {T('Stop', 'Stop')}</button>
          ) : (
            <button onClick={start} className="inline-flex items-center gap-2 rounded-full bg-orange-500 px-4 py-2 text-[11px] font-bold uppercase tracking-widest text-slate-950" data-testid="cs-record-start"><Mic size={12} /> {T('Registra', 'Record')}</button>
          )}
        </div>
        {err && <p className="mt-3 text-sm text-rose-300" data-testid="cs-record-error">{err}</p>}
        {url && <audio controls src={url} className="mt-5 w-full" data-testid="cs-record-playback" />}
      </Card>
    </section>
  );
};
