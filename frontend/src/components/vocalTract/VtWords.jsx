import React, { useState } from 'react';
import { Play, Square } from 'lucide-react';
import { transcribe } from '../../lib/vocalTract/lexicon';
import { PHONES } from '../../lib/vocalTract/articulations';

const CHIPS = ['p', 'b', 't', 'd', 'k', 'ɡ', 'm', 'n', 'ŋ', 'f', 'v', 'θ', 'ð', 's', 'z', 'ʃ', 'ʒ', 'h', 'tʃ', 'dʒ', 'l', 'r', 'j', 'w',
  'iː', 'ɪ', 'e', 'æ', 'ʌ', 'ɒ', 'ɑː', 'ɔː', 'ʊ', 'uː', 'ə', 'ɜː', 'ɝ', 'ɚ', 'eɪ', 'aɪ', 'ɔɪ', 'aʊ', 'əʊ', 'oʊ'];

export const VtWords = ({ examples, dialect, target, activePhone, playing, rate, setRate, onPlay, onStop, lang }) => {
  const [word, setWord] = useState('');
  const [built, setBuilt] = useState([]);
  const [current, setCurrent] = useState(null);
  const it = lang === 'it';

  const play = (label, phones) => { setCurrent({ label, phones }); onPlay(phones); };
  const typed = word.trim() ? transcribe(word, dialect) : null;

  return (
    <div className="space-y-4" data-testid="vt-words">
      <div className="flex flex-wrap gap-2">
        {examples.map((w) => {
          const ph = transcribe(w, dialect);
          return (
            <button key={w} disabled={!ph} onClick={() => play(w, ph)}
              className="px-3 py-2 rounded-xl bg-cyan-500/10 border border-cyan-400/30 text-cyan-100 hover:bg-cyan-500/20 disabled:opacity-40 text-left"
              data-testid={`vt-word-${w}`}>
              <span className="block text-sm font-bold tracking-wide">{w}</span>
              <span className="block text-[11px] font-mono text-cyan-300/80">/{ph ? ph.join('') : '—'}/</span>
            </button>
          );
        })}
      </div>

      {current && (
        <div className="rounded-xl bg-slate-950/60 border border-cyan-500/20 p-3" data-testid="vt-timeline">
          <p className="text-[10px] uppercase tracking-widest text-cyan-400/70 mb-2">{current.label}</p>
          <div className="flex flex-wrap gap-1.5">
            {current.phones.map((p, i) => (
              <span key={`${p}-${i}`} className={`px-2.5 py-1 rounded-lg font-mono text-sm transition-colors ${playing && activePhone === i ? 'bg-amber-400 text-slate-950' : p === target ? 'bg-cyan-500/30 text-cyan-100' : 'bg-slate-800 text-slate-300'}`}>{p}</span>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input value={word} onChange={(e) => setWord(e.target.value)} placeholder={it ? 'Scrivi una parola della scheda…' : 'Type a card word…'}
          className="flex-1 min-w-[160px] px-3 py-2 rounded-lg bg-slate-950 border border-cyan-500/30 text-white text-sm" data-testid="vt-word-input" />
        <button disabled={!typed} onClick={() => play(word.toUpperCase(), typed)} className="px-3 py-2 rounded-lg bg-cyan-500 text-slate-950 text-sm font-semibold disabled:opacity-40" data-testid="vt-word-play">
          {it ? 'Pronuncia' : 'Say it'}
        </button>
        {word.trim() && !typed && <span className="text-[11px] text-amber-300">{it ? 'Parola non in dizionario: costruiscila qui sotto' : 'Not in lexicon: build it below'}</span>}
      </div>

      <div>
        <p className="text-[10px] uppercase tracking-widest text-cyan-400/70 mb-1.5">{it ? 'Costruisci una sequenza' : 'Build a sequence'}</p>
        <div className="flex flex-wrap gap-1">
          {CHIPS.filter((c) => PHONES[c]).map((c) => (
            <button key={c} onClick={() => setBuilt((b) => [...b, c])} className="w-9 h-8 rounded-md bg-slate-800 hover:bg-slate-700 text-cyan-100 font-mono text-sm" data-testid={`vt-chip-${c}`}>{c}</button>
          ))}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <span className="flex-1 min-h-[34px] px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 font-mono text-cyan-100" data-testid="vt-built">/{built.join('')}/</span>
          <button onClick={() => setBuilt((b) => b.slice(0, -1))} className="px-2 py-1.5 text-xs rounded bg-slate-800 text-slate-300" data-testid="vt-built-undo">⌫</button>
          <button disabled={!built.length} onClick={() => play(it ? 'Sequenza' : 'Sequence', built)} className="px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 text-sm font-semibold disabled:opacity-40" data-testid="vt-built-play">{it ? 'Suona' : 'Play'}</button>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <label className="flex-1 text-[11px] text-cyan-200/80">{it ? 'Velocità' : 'Speed'} ×{rate.toFixed(2)}
          <input type="range" min="0.35" max="1.5" step="0.05" value={rate} onChange={(e) => setRate(Number(e.target.value))} className="w-full accent-cyan-400" data-testid="vt-rate" />
        </label>
        {playing && <button onClick={onStop} className="px-3 py-1.5 rounded-lg bg-rose-500/80 text-white text-xs flex items-center gap-1" data-testid="vt-stop"><Square className="w-3 h-3" /> Stop</button>}
        {!playing && current && <button onClick={() => onPlay(current.phones)} className="px-3 py-1.5 rounded-lg bg-slate-800 text-cyan-100 text-xs flex items-center gap-1" data-testid="vt-replay"><Play className="w-3 h-3" /> {it ? 'Ripeti' : 'Replay'}</button>}
      </div>
    </div>
  );
};
