import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Play, Mic, Square, Loader2, Check } from 'lucide-react';
import { authHeaders } from '../lib/backend';
import { useResourceAccess } from '../lib/useResourceAccess';
import LMSPremiumPaywall from '../components/LMSPremiumPaywall';
import { blobToWav } from '../lib/blobToWav';
import { LiveMicMeter } from '../components/levelTest/LiveMicMeter';
import { useCountdownRecorder } from '../components/proto/useCountdownRecorder';
import { SH_BG, TopBar, BigButton, Melody, Words, Bold, fitSize } from '../components/shadowing/ui';
import { FAIL, SLOW, studentMessage, withRetry } from '../components/shadowing/net';
import { SH_API } from './ShadowingHomePage';
import { ShadowingErrorBoundary, reportShadowingError } from '../components/shadowing/ErrorBoundary';
import { useWordCompare } from '../components/shadowing/useWordCompare';

const clean = (w) => w.replace(/[^\w'-]/g, '');

// Plays only [from, to] of the clip; re-seeks if the browser ignored the seek and stops by timer too (iOS Safari).
const playSpan = (a, from, to, rate = 1, pad = true) => new Promise((done) => {
  clearTimeout(a._stopTimer);
  cancelAnimationFrame(a._raf);
  a.pause();
  a.ontimeupdate = null;
  a.playbackRate = rate; a.defaultPlaybackRate = rate;
  a.preservesPitch = true; a.webkitPreservesPitch = true;
  const start = Math.max(0, pad ? from - 0.04 : from);
  const stopAt = pad ? to + 0.06 : to;
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true; a.pause(); a.ontimeupdate = null; clearTimeout(a._stopTimer); cancelAnimationFrame(a._raf); done();
  };
  const watch = () => {
    if (finished) return;
    if (a.currentTime < start - 0.25 || a.currentTime > stopAt + 1) a.currentTime = start;
    else if (a.currentTime >= stopAt - 0.012) { finish(); return; }
    a._raf = requestAnimationFrame(watch);
  };
  const go = () => {
    a.currentTime = start;
    a.play().then(() => {
      a.playbackRate = rate;
      a._raf = requestAnimationFrame(watch);
      a._stopTimer = setTimeout(finish, ((stopAt - start) / rate + 0.25) * 1000);
    }).catch(finish);
  };
  if (a.readyState >= 1) go(); else a.addEventListener('loadedmetadata', go, { once: true });
});

const DOT = { coincide: 'bg-cyan-400', 'da allenare': 'bg-orange-400' };

const History = ({ items }) => (items.length < 2 ? null : (
  <div className="mt-4 rounded-2xl bg-[#121a33] p-4" data-testid="sh-history">
    <p className="mb-3 text-lg font-extrabold">I tuoi tentativi su questo pezzo</p>
    <div className="grid grid-cols-[3.5rem_repeat(4,1fr)] items-center gap-y-2 text-center text-sm text-slate-400">
      <span />{CARDS.map(([k, l]) => <span key={k}>{l}</span>)}
      {items.map((h, i) => (
        <React.Fragment key={h.id}>
          <span className="text-left text-base text-slate-300" data-testid={`sh-history-${i}`}>{i + 1}°</span>
          {CARDS.map(([k]) => <span key={k} className={`mx-auto h-4 w-4 rounded-full ${DOT[h.cards[k]] || 'bg-slate-600'}`} />)}
        </React.Fragment>
      ))}
    </div>
    <p className="mt-3 text-sm text-slate-400">azzurro = come il modello · arancio = da allenare</p>
  </div>
));

const CARDS = [['pause', 'Pause'], ['accent', 'Accento'], ['melody', 'Melodia'], ['rhythm', 'Ritmo']];

const Progress = ({ n, i }) => (
  <div className="flex gap-2" data-testid="sh-progress">{Array.from({ length: n }, (_, k) => <span key={k} className={`h-2 flex-1 rounded-full ${k < i ? 'bg-cyan-400' : k === i ? 'bg-orange-400' : 'bg-[#26304f]'}`} />)}</div>
);

export const NavRow = ({ onPrev, onSkip, canPrev }) => (
  <div className="mt-6 lg:grid lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:gap-10" data-testid="sh-nav">
    <div className="grid grid-cols-2 gap-3 lg:col-start-2">
    <button type="button" onClick={onPrev} disabled={!canPrev} className="min-h-[48px] rounded-2xl border border-[#2c3a5e] px-3 text-base font-bold text-slate-300 disabled:opacity-30" data-testid="sh-prev">← Pezzo precedente</button>
    <button type="button" onClick={onSkip} className="min-h-[48px] rounded-2xl border border-[#2c3a5e] px-3 text-base font-bold text-slate-300" data-testid="sh-skip">Salta questo pezzo →</button>
    </div>
  </div>
);

const Listen = ({ piece, last, heard, onPlay, onRec }) => {
  const [ipa, setIpa] = useState(false);
  return (
    <div className="flex flex-1 flex-col lg:grid lg:flex-none lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:items-start lg:gap-10" data-testid="sh-listen">
      <div className="mt-5 rounded-3xl border border-[#26304f] bg-[#121a33] p-6 lg:p-10">
        <p className="text-sm font-extrabold uppercase tracking-[0.15em] text-slate-400">Ripeti questo pezzo</p>
        <Melody model={piece.melody} accentX={piece.accent_x} testid="sh-melody" />
        <Words words={piece.words} accent={piece.accent} />
        {ipa && <p className="mt-2 font-mono text-xl text-cyan-300" data-testid="sh-ipa">/{piece.ipa}/</p>}
        {piece.rule_accent != null && piece.rule_accent !== piece.accent && (
          <p className="mt-3 rounded-xl bg-[#1e2a4a] p-3 text-base text-slate-200" data-testid="sh-rule-diff">La regola mette l'accento su <b>{clean(piece.words[piece.rule_accent])}</b>; questa lettura lo mette su <b className="text-orange-300">{clean(piece.words[piece.accent])}</b>. Sono possibili entrambe: cambia cosa vuoi sottolineare.</p>
        )}
        <p className="mt-3 text-lg text-slate-300">{last ? 'Fine della frase: la voce si chiude qui.' : 'Poi pausa breve, e continua con il pezzo successivo.'}</p>
        <p className="mt-3 flex gap-5 text-base text-slate-300"><span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-orange-400" />accento</span><span className="flex items-center gap-2"><span className="h-1 w-6 rounded bg-cyan-400" />melodia</span></p>
      </div>
      <div className="flex flex-1 flex-col lg:mt-5">
      <div className="mt-6 space-y-4 lg:mt-0">
        <div className="flex items-center gap-4"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-cyan-400 text-lg font-extrabold text-slate-950">1</span>
          <BigButton tone="cyan" onClick={() => onPlay(1)} data-testid="sh-play"><Play className="h-6 w-6 fill-current" />Ascolta</BigButton></div>
        <div className="flex items-center gap-4"><span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lg font-extrabold text-slate-950 ${heard ? 'bg-orange-400' : 'bg-slate-600'}`}>2</span>
          <BigButton onClick={onRec} disabled={!heard} data-testid="sh-record"><Mic className="h-6 w-6" />Ora tu: registra</BigButton></div>
        {!heard && <p className="text-center text-base text-slate-400" data-testid="sh-record-hint">Prima ascolta il modello almeno una volta.</p>}
      </div>
      <div className="mt-auto flex justify-end gap-3 pt-10 lg:mt-6 lg:justify-start lg:pt-0">
        <button type="button" onClick={() => onPlay(0.75)} className="min-h-[48px] rounded-2xl border border-[#2c3a5e] px-5 text-lg font-bold text-slate-300" data-testid="sh-slow">Più lento</button>
        <button type="button" onClick={() => setIpa(!ipa)} className="min-h-[48px] rounded-2xl border border-[#2c3a5e] px-5 text-lg font-bold text-slate-300" data-testid="sh-show-ipa">{ipa ? 'Nascondi IPA' : 'Mostra IPA'}</button>
      </div>
      </div>
    </div>
  );
};

const Recording = ({ piece, rec, maxS }) => (
  <div className="flex flex-1 flex-col pt-6 lg:mx-auto lg:w-full lg:max-w-3xl" data-testid="sh-recording">
    <p className="text-center text-lg font-extrabold text-orange-400"><span className="mr-2 inline-block h-3 w-3 rounded-full bg-red-400" />{rec.phase === 'speak' ? 'Sto ascoltando…' : 'Preparati…'}</p>
    <div className="mt-5 rounded-3xl border border-[#26304f] bg-[#121a33] p-6">
      <p className="text-sm font-extrabold uppercase tracking-[0.15em] text-slate-400">Di' adesso</p>
      <Words words={piece.words} accent={piece.accent} />
    </div>
    <div className="mt-8 flex flex-col items-center">
      {rec.phase === 'speak'
        ? <><LiveMicMeter stream={rec.stream} bars={24} className="h-28 w-full" /><p className="mt-3 text-lg text-slate-300">Le barre seguono la tua voce</p></>
        : <span className="text-8xl font-extrabold text-cyan-300" data-testid="sh-countdown">{rec.phase}</span>}
    </div>
    <div className="mt-auto pt-10">
      {rec.phase === 'speak' && <>
        <div className="h-2 rounded-full bg-[#26304f]"><div className="h-2 rounded-full bg-orange-400" style={{ width: `${Math.max(0, 100 - (rec.left / maxS) * 100)}%` }} /></div>
        <p className="mt-3 text-center text-lg text-slate-400" data-testid="sh-autostop">Si ferma da solo tra {Math.max(0, Math.ceil(rec.left))} secondi</p>
      </>}
      <BigButton tone="white" className="mt-4" onClick={rec.stop} data-testid="sh-done"><Square className="h-5 w-5 fill-current" />{rec.phase === 'speak' ? 'Fatto' : 'Annulla'}</BigButton>
    </div>
  </div>
);

const Pill = ({ on, children, testid }) => (
  <span className={`rounded-full px-3 py-1 text-base font-extrabold transition-colors duration-150 ${on ? 'bg-cyan-400 text-slate-950' : 'bg-[#1e2a4a] text-slate-400'}`} data-testid={testid}>{children}</span>
);

const Result = ({ piece, res, onModel, onMine, onRetry, onNext, lastPiece, onWord, wordPhase, history }) => {
  if (!res.gate.ok) {
    return (
      <div className="flex flex-1 flex-col pt-6" data-testid="sh-gate">
        <h1 className="text-4xl font-extrabold">{res.gate.noisy ? 'Troppo rumore' : 'Ripetiamo'}</h1>
        <p className="mt-4 text-xl text-slate-200">{res.gate.message}</p>
        {[...res.gate.missing, ...res.gate.wrong].length > 0 && <p className="mt-3 text-lg text-orange-300" data-testid="sh-gate-words">Non ho sentito: <b>{[...res.gate.missing, ...res.gate.wrong].join(', ')}</b></p>}
        <div className="mt-auto pt-10"><BigButton onClick={onRetry} data-testid="sh-retry">Riprova</BigButton></div>
      </div>
    );
  }
  return (
    <div className="flex flex-1 flex-col lg:grid lg:flex-none lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:items-start lg:gap-10" data-testid="sh-result">
      <div>
      <h1 className="mt-2 text-4xl font-extrabold lg:mt-5" data-testid="sh-headline">{res.headline}</h1>
      <div className="mt-5 rounded-3xl border border-[#26304f] bg-[#121a33] p-5 lg:p-8">
        <Melody model={res.curves.model} student={res.curves.student} accentX={piece.accent_x} testid="sh-overlay" />
        <p className="font-extrabold leading-tight" style={{ fontSize: fitSize(piece.words) }} data-testid="sh-result-words">
          {piece.words.map((w, i) => <React.Fragment key={i}><button type="button" onClick={() => onWord(i)} data-testid={`sh-word-${i}`}
            className={`min-h-[44px] rounded-lg px-0.5 underline decoration-dotted decoration-2 underline-offset-8 active:bg-[#1e2a4a] ${i === piece.accent ? 'text-orange-400' : ''}`}>{w}</button>{' '}</React.Fragment>)}
        </p>
        <p className="mt-1 text-base text-slate-400">Tocca una parola: senti prima il modello, poi te.</p>
        <p className="mt-2 flex items-center gap-2" data-testid="sh-word-phase"><Pill on={wordPhase === 'model'} testid="sh-phase-model">Modello</Pill><span className="text-slate-500">→</span><Pill on={wordPhase === 'mine'} testid="sh-phase-mine">Tu</Pill></p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button type="button" onClick={onModel} className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-[#2c3a5e] text-lg font-bold" data-testid="sh-play-model"><span className="h-1 w-5 rounded bg-slate-400" /><Play className="h-5 w-5 fill-current" />Modello</button>
          <button type="button" onClick={onMine} className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-[#2c3a5e] text-lg font-bold" data-testid="sh-play-mine"><span className="h-1 w-5 rounded bg-orange-400" /><Play className="h-5 w-5 fill-current" />Tu</button>
        </div>
      </div>
      </div>
      <div className="flex flex-1 flex-col lg:mt-2">
      <div className="mt-4 grid grid-cols-2 gap-3 lg:mt-0">
        {CARDS.map(([k, l]) => {
          const v = res.cards[k];
          const bad = v === 'da allenare';
          return (
            <div key={k} className={`rounded-2xl p-4 ${bad ? 'border-2 border-orange-400 bg-[#2a1d12]' : 'bg-[#14223d]'}`} data-testid={`sh-card-${k}`}>
              <p className="text-lg font-extrabold">{l}</p>
              <p className={`text-lg font-bold lg:text-base ${bad ? 'text-orange-300' : v ? 'text-cyan-300' : 'text-slate-400'}`}>{bad ? 'Da allenare' : v ? <><Check className="inline h-5 w-5" /> Come il modello</> : 'Non misurabile'}</p>
              {k === 'accent' && <p className="text-sm text-slate-400">stima automatica</p>}
            </div>
          );
        })}
      </div>
      {res.tips.map((t, i) => (
        <div key={i} className="mt-3 flex gap-4 rounded-2xl bg-[#121a33] p-4 text-lg" data-testid={`sh-tip-${i}`}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-orange-400 font-extrabold text-slate-950">{i + 1}</span><p><Bold text={t} /></p>
        </div>
      ))}
      <History items={history} />
      <div className="mt-auto space-y-3 pt-8">
        <BigButton onClick={onRetry} data-testid="sh-retry">Riprova</BigButton>
        <BigButton tone="dark" onClick={onNext} data-testid="sh-next">{lastPiece ? 'Ho finito' : 'Pezzo successivo →'}</BigButton>
      </div>
      </div>
    </div>
  );
};

export default function ShadowingSessionPage() {
  const { src } = useParams();
  const nav = useNavigate();
  const access = useResourceAccess();
  const [les, setLes] = useState(null);
  const [pos, setPos] = useState([0, 0]);
  const [stage, setStage] = useState('listen');
  const [heard, setHeard] = useState(false);
  const [res, setRes] = useState(null);
  const [err, setErr] = useState('');
  const [history, setHistory] = useState([]);
  const [slow, setSlow] = useState(false);
  const audio = useRef(new Audio());
  const mine = useRef(null);
  const modelUrl = useRef(null);

  useEffect(() => {
    if (!access?.['shadowing-lab']) return;
    withRetry(() => axios.get(`${SH_API}/lesson/${src}`, { headers: authHeaders(), timeout: 20000 })).then(setLes).catch((e) => setErr(studentMessage(e)));
    withRetry(() => axios.get(`${SH_API}/audio/${src}`, { headers: authHeaders(), responseType: 'blob', timeout: 20000 })).then((b) => { modelUrl.current = URL.createObjectURL(b); audio.current.src = modelUrl.current; }).catch((e) => setErr(studentMessage(e)));
  }, [src, access]);

  const sentence = les?.sentences[pos[0]];
  const piece = sentence?.pieces[pos[1]];
  const maxS = piece ? piece.dur + 3 : 0;

  const playModel = (rate = 1) => {
    setErr('');
    const exact = piece.play_start != null;
    return playSpan(audio.current, exact ? piece.play_start : piece.start, exact ? piece.play_end : piece.end, rate, !exact).then(() => setHeard(true));
  };

  const send = async (blob, trimMs) => {
    setStage('wait'); setErr(''); setSlow(false);
    const slowTimer = setTimeout(() => setSlow(true), 10000);
    try {
      const wav = await blobToWav(blob, trimMs);
      mine.current = URL.createObjectURL(wav);
      const fd = new FormData();
      fd.append('src', src); fd.append('piece', piece.id); fd.append('file', wav, 'tentativo.wav');
      const data = await withRetry(() => axios.post(`${SH_API}/attempt`, fd, { headers: authHeaders(), timeout: 20000 }), () => setSlow(true));
      for (let i = 0; i < 100; i += 1) {
        await new Promise((r) => setTimeout(r, 1500));
        const j = await axios.get(`${SH_API}/attempts/${data.id}`, { headers: authHeaders(), timeout: 15000 }).then((r) => r.data).catch((pe) => {
          if (pe.response && pe.response.status < 500) throw pe;
          setSlow(true);
          return {};
        });
        if (j.status === 'done') {
          setRes(j.result); setStage('result');
          axios.get(`${SH_API}/attempts`, { params: { src, piece: piece.id }, headers: authHeaders() }).then((h) => setHistory(h.data)).catch(() => {});
          return;
        }
        if (j.status === 'failed') { setErr(j.error || FAIL); setStage('listen'); return; }
      }
      throw new Error('attempt polling timed out');
    } catch (e) {
      const status = e.response?.status;
      if (!status || status >= 500) reportShadowingError(e, { stage: `send${status ? `-${status}` : ''}`, src, piece: piece?.id });
      setErr(studentMessage(e)); setStage('listen');
    } finally { clearTimeout(slowTimer); }
  };
  const rec = useCountdownRecorder(maxS, send, (e) => { reportShadowingError(e, { stage: 'recorder', src, piece: piece?.id }); setErr('La registrazione si è interrotta: riprova.'); setStage('listen'); });
  const words = useWordCompare();
  const playWord = (i) => {
    audio.current.pause();
    words.play(modelUrl.current, res.word_times.model[i], mine.current, res.word_times.student[i])
      .catch((e) => reportShadowingError(e, { stage: 'word', src, piece: piece?.id }));
  };
  const record = () => { audio.current.pause(); setErr(''); setStage('rec'); rec.start().catch((e) => { reportShadowingError(e, { stage: 'mic', src, piece: piece?.id }); setErr('Non riesco ad accedere al microfono: controlla i permessi.'); setStage('listen'); }); };
  useEffect(() => { if (stage === 'rec' && rec.phase === null) setStage((s) => (s === 'rec' ? 'listen' : s)); }, [rec.phase]);

  const lastPiece = les && pos[0] === les.sentences.length - 1 && pos[1] === sentence.pieces.length - 1;
  const goTo = (p) => { rec.stop(); audio.current.pause(); setPos(p); setHeard(false); setRes(null); setHistory([]); setErr(''); setStage('listen'); };
  const next = () => {
    if (lastPiece) { nav('/lms/shadowing'); return; }
    goTo(pos[1] < sentence.pieces.length - 1 ? [pos[0], pos[1] + 1] : [pos[0] + 1, 0]);
  };
  const canPrev = pos[0] > 0 || pos[1] > 0;
  const prev = () => {
    if (!canPrev) return;
    goTo(pos[1] > 0 ? [pos[0], pos[1] - 1] : [pos[0] - 1, les.sentences[pos[0] - 1].pieces.length - 1]);
  };
  const retry = () => { setErr(''); setRes(null); setStage('listen'); };

  if (!access) return <div className={SH_BG} />;
  if (!access['shadowing-lab']) return <LMSPremiumPaywall variant="fullscreen" cardId="shadowing-lab" cardLabel="VocalFitness" labelPrefix="Shadowing Lab" />;
  return (
    <div className={SH_BG} data-testid="sh-session">
      <div className="mx-auto flex min-h-screen max-w-md flex-col px-5 pb-24 lg:max-w-[1100px] lg:px-10 lg:[--sh-scale:1.5]">
        {stage !== 'rec' && <TopBar to="/lms/shadowing" back={stage === 'result' ? 'Voci' : 'Voci'} right={les ? `${les.name} · ${les.accent}` : ''} />}
        {!les && !err && <Loader2 className="mx-auto mt-20 h-8 w-8 animate-spin text-cyan-300" />}
        <ShadowingErrorBoundary context={{ stage, src, piece: piece?.id }} onReset={() => { rec.stop(); retry(); }}
          onPrev={canPrev ? prev : null} onSkip={les ? next : null} onExit={() => nav('/lms/shadowing')}>
        {err && (
          <div className="mb-4 rounded-2xl bg-red-500/10 p-4" data-testid="sh-error-box">
            <p className="text-base text-red-300" data-testid="sh-error">{err}</p>
            {piece && stage === 'listen' && <button type="button" onClick={retry} className="mt-3 min-h-[44px] rounded-xl bg-orange-400 px-5 text-base font-extrabold text-slate-950" data-testid="sh-error-retry">Riprova</button>}
            {!les && <button type="button" onClick={() => nav('/lms/shadowing')} className="mt-3 min-h-[44px] rounded-xl border border-[#2c3a5e] px-5 text-base font-bold text-slate-200" data-testid="sh-error-exit">Torna alle voci</button>}
          </div>
        )}
        {piece && stage !== 'rec' && (
          <div className="space-y-3"><div className="flex justify-between text-lg text-slate-300"><span data-testid="sh-sentence-n">Frase {pos[0] + 1} di {les.sentences.length}</span><span data-testid="sh-piece-n">Pezzo {pos[1] + 1} di {sentence.pieces.length}</span></div><Progress n={les.sentences.length} i={pos[0]} /></div>
        )}
        {piece && stage === 'listen' && <Listen piece={piece} last={pos[1] === sentence.pieces.length - 1} heard={heard} onPlay={playModel} onRec={record} />}
        {piece && stage === 'rec' && <Recording piece={piece} rec={rec} maxS={maxS} />}
        {stage === 'wait' && <div className="mt-24 text-center" data-testid="sh-wait"><Loader2 className="mx-auto h-10 w-10 animate-spin text-cyan-300" /><p className="mt-4 text-xl text-slate-300" data-testid="sh-wait-msg">{slow ? SLOW : 'Confronto la tua voce con il modello…'}</p></div>}
        {piece && stage === 'result' && res && (
          <Result piece={piece} res={res} lastPiece={lastPiece} onWord={playWord} wordPhase={words.phase} history={history} onModel={() => playModel(1)} onMine={() => new Audio(mine.current).play()}
            onRetry={retry} onNext={next} />
        )}
        {piece && (stage === 'listen' || stage === 'result') && <NavRow onPrev={prev} onSkip={next} canPrev={canPrev} />}
        </ShadowingErrorBoundary>
      </div>
    </div>
  );
}
