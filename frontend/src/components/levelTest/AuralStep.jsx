import React, { useEffect, useRef, useState } from 'react';
import { Volume2, Check, X, ListMusic } from 'lucide-react';
import { AURAL_QUESTION, evaluateAural } from '../../lib/levelTestEngine';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const full = (u) => (u && !u.startsWith('http') ? `${BACKEND_URL}${u}` : u);
const OPTIONS = [
  { ipa: AURAL_QUESTION.ipaA, word: AURAL_QUESTION.wordA },
  { ipa: AURAL_QUESTION.ipaB, word: AURAL_QUESTION.wordB },
];
const ipaOf = (word) => OPTIONS.find((o) => o.word === word)?.ipa;

// Step 3 — the word is drawn at random per test run (parent), played in RP (George);
// one locked answer; then RP/US comparison of both words. Soft: outside the CEFR score.
export const AuralStep = ({ copy, sessionId, word, result, onResult }) => {
  const [clips, setClips] = useState({});
  const [playing, setPlaying] = useState('');
  const [heard, setHeard] = useState(!!result);
  const audioRef = useRef(null);

  useEffect(() => {
    fetch(`${BACKEND_URL}/api/level-test/aural-clips`).then((r) => r.json()).then((d) => {
      const m = {};
      (d.slots || []).forEach((s) => { if (s.url) m[s.word] = { ...(m[s.word] || {}), [s.dialect]: s.url }; });
      setClips(m);
    }).catch(() => {});
    return () => audioRef.current?.pause();
  }, []);

  const play = (urls, key) => {
    audioRef.current?.pause();
    const queue = urls.filter(Boolean).map(full);
    if (!queue.length) return;
    setPlaying(key);
    const next = (i) => {
      if (i >= queue.length) { setPlaying(''); return; }
      const a = new Audio(queue[i]);
      audioRef.current = a;
      a.onended = () => setTimeout(() => next(i + 1), 450);
      a.onerror = () => setPlaying('');
      a.play().catch(() => setPlaying(''));
    };
    next(0);
  };

  const pick = async (ipa) => {
    if (result) return;
    const local = { played: word, played_ipa: ipaOf(word), picked_ipa: ipa, correct: evaluateAural(word, ipa).correct };
    onResult(local);
    try {
      const r = await fetch(`${BACKEND_URL}/api/level-test/session/aural`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId, played: word, picked: ipa }),
      });
      if (r.ok) onResult(await r.json());
    } catch (e) { /* the local result still drives the UI */ }
  };

  const target = clips[word]?.RP;
  const shown = result || null;
  return (
    <div data-testid="lt-aural-step">
      <button onClick={() => { setHeard(true); play([target], 'q'); }} disabled={!target} data-testid="lt-aural-play"
        className={`mt-8 inline-flex items-center gap-3 px-7 py-4 rounded-full bg-slate-900/80 border text-cyan-100 font-bold uppercase tracking-wider text-sm transition-all hover:scale-105 disabled:opacity-40 disabled:hover:scale-100 ${playing === 'q' ? 'border-orange-400' : 'border-cyan-500/40 hover:border-orange-400'}`}>
        <Volume2 size={18} className={playing === 'q' ? 'animate-pulse text-orange-300' : ''} /> {!target ? 'Audio in caricamento…' : heard ? copy.replay : 'Ascolta'}
      </button>
      <p className="mt-8 text-sm text-slate-300 font-semibold">{heard ? copy.prompt : 'Premi Ascolta, poi scegli il suono che hai sentito.'}</p>
      <div className="mt-5 grid grid-cols-2 gap-4 max-w-md mx-auto">
        {OPTIONS.map((opt) => {
          const sel = shown?.picked_ipa === opt.ipa;
          const isPlayed = shown && shown.played_ipa === opt.ipa;
          const tone = !shown ? 'border-cyan-500/25 bg-slate-900/50 hover:border-cyan-400/70'
            : isPlayed ? 'border-emerald-400 bg-emerald-500/10' : sel ? 'border-orange-400 bg-orange-500/10' : 'border-slate-700 bg-slate-900/40 opacity-60';
          return (
            <button key={opt.ipa} onClick={() => pick(opt.ipa)} disabled={!!shown || !heard} data-testid={`lt-aural-option-${opt.ipa}`}
              className={`p-5 rounded-xl border-2 transition-all duration-300 disabled:cursor-default ${tone} ${sel ? 'scale-105' : ''}`}>
              <div className={`font-mono text-3xl ${isPlayed ? 'text-emerald-300' : sel ? 'text-orange-400' : 'text-cyan-200'}`}>/{opt.ipa}/</div>
              <div className="mt-2 text-xs uppercase tracking-widest text-slate-400 font-bold">{opt.word}</div>
            </button>
          );
        })}
      </div>
      {shown && (
        <>
          <p className={`mt-6 inline-flex items-center gap-2 text-sm font-bold ${shown.correct ? 'text-emerald-400' : 'text-orange-300'}`} data-testid="lt-aural-feedback">
            {shown.correct ? <Check size={16} /> : <X size={16} />}
            {shown.correct ? `Giusto, era ${shown.played} /${shown.played_ipa}/` : `Era ${shown.played} /${shown.played_ipa}/`}
          </p>
          <div className="mt-6 max-w-md mx-auto rounded-2xl border border-cyan-500/25 bg-slate-900/50 p-5" data-testid="lt-aural-compare">
            <div className="text-xs font-bold uppercase tracking-widest text-cyan-200 mb-1">Senti la differenza</div>
            <div className="text-xs text-slate-400 mb-4">ship /ɪ/ è breve e rilassata, sheep /iː/ è lunga e tesa. Ascoltale una dopo l'altra.</div>
            {[['RP', 'Britannico'], ['AmE', 'Americano']].map(([d, label]) => (
              <div key={d} className="flex items-center gap-2 mb-2 last:mb-0">
                <span className="w-24 text-left text-[11px] uppercase tracking-widest font-bold text-slate-400">{label}</span>
                {OPTIONS.map((o) => (
                  <button key={o.word} onClick={() => play([clips[o.word]?.[d]], `${d}-${o.word}`)} disabled={!clips[o.word]?.[d]}
                    data-testid={`lt-aural-compare-${d}-${o.word}`}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full border text-sm font-bold transition-colors disabled:opacity-40 ${playing === `${d}-${o.word}` ? 'border-orange-400 text-orange-200' : 'border-cyan-400/40 text-cyan-200 hover:text-white'}`}>
                    <Volume2 size={14} /> {o.word}
                  </button>
                ))}
                <button onClick={() => play(OPTIONS.map((o) => clips[o.word]?.[d]), `${d}-seq`)} title="Una dopo l'altra"
                  data-testid={`lt-aural-compare-${d}-seq`}
                  className={`px-3 py-2 rounded-full border transition-colors ${playing === `${d}-seq` ? 'border-orange-400 text-orange-200' : 'border-slate-600 text-slate-300 hover:text-white'}`}>
                  <ListMusic size={15} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
