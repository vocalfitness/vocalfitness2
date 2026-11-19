import React, { useEffect, useState } from 'react';
import { Play, Snail, Volume2 } from 'lucide-react';
import { useT, useL } from '../../lib/lessonI18n';
import { Reveal } from '../consonantTour/ui';
import { EXAMPLES, ruleText } from './data';

const BASE = `${window.location.origin}/api/resources/lesson-connected-speech/audio`;
const player = typeof Audio !== 'undefined' ? new Audio() : null;
const blobs = new Map();
let listeners = [];
const emit = (key) => listeners.forEach((f) => f(key));
if (player) { player.onended = () => emit(null); }

// Audio is gated by the server: fetch it with the session token, then play the blob.
const load = async (key) => {
  if (!blobs.has(key)) {
    const token = localStorage.getItem('vf_token');
    const r = await fetch(`${BASE}/${key}.mp3`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!r.ok) throw new Error(String(r.status));
    blobs.set(key, URL.createObjectURL(await r.blob()));
  }
  return blobs.get(key);
};

export const play = async (id, kind = 'nat') => {
  if (!player) return;
  const key = `${id}-${kind}`;
  player.pause();
  emit(key);
  try { player.src = await load(key); await player.play(); } catch { emit('error'); }
};

export const usePlaying = () => {
  const [k, setK] = useState(null);
  useEffect(() => { listeners.push(setK); return () => { listeners = listeners.filter((f) => f !== setK); }; }, []);
  return k;
};

const PlayBtn = ({ id, kind, playing }) => {
  const T = useT();
  const on = playing === `${id}-${kind}`;
  const Icon = kind === 'slow' ? Snail : Play;
  return (
    <button onClick={() => play(id, kind)} data-testid={`cs-play-${kind}-${id}`} aria-label={kind === 'slow' ? T('Parola per parola', 'Word by word') : T('Naturale', 'Natural')}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest transition-colors ${on ? 'border-orange-400 bg-orange-500 text-slate-950' : 'border-cyan-500/30 text-cyan-200 hover:border-orange-400 hover:text-orange-200'}`}>
      {on ? <Volume2 size={12} /> : <Icon size={12} />} {kind === 'slow' ? T('Separato', 'Separate') : T('Collegato', 'Connected')}
    </button>
  );
};

export const ExampleRow = ({ ex, playing }) => (
  <div className="flex flex-col gap-3 rounded-xl border border-cyan-500/10 bg-slate-950/50 px-4 py-3 sm:flex-row sm:items-center" data-testid={`cs-example-${ex.id}`}>
    <div className="min-w-0 flex-1">
      <p className="text-base font-bold text-white">{ex.text}</p>
      <p className="ipa mt-1 text-sm"><span className="text-slate-500">{ex.cit}</span> <span className="mx-1 text-slate-600">→</span> <span className="text-orange-300">{ex.conn}</span></p>
    </div>
    <div className="flex shrink-0 gap-2"><PlayBtn id={ex.id} kind="slow" playing={playing} /><PlayBtn id={ex.id} kind="nat" playing={playing} /></div>
  </div>
);

const Box = ({ label, children, tone }) => (
  <div className={`rounded-xl border p-4 ${tone === 'orange' ? 'border-orange-400/25 bg-orange-500/[0.05]' : 'border-cyan-500/15 bg-slate-900/50'}`}>
    <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-slate-500">{label}</div>
    <p className="ipa mt-1.5 text-sm leading-relaxed text-slate-300">{children}</p>
  </div>
);

export const PhenomenonSection = ({ p, n }) => {
  const T = useT();
  const L = useL();
  const playing = usePlaying();
  return (
    <section id={`cs-${p.id}`} className="scroll-mt-24 py-10" data-testid={`cs-section-${p.id}`}>
      <Reveal className="rounded-3xl border border-cyan-500/15 bg-slate-900/40 p-5 sm:p-8">
        <div className="flex flex-wrap items-baseline gap-3">
          <span className="font-mono text-sm text-orange-400">{String(n).padStart(2, '0')}</span>
          <h3 className="text-2xl font-black tracking-tight sm:text-3xl">{L(p.t)}</h3>
        </div>
        <p className="ipa mt-3 inline-block rounded-lg border border-cyan-500/20 bg-slate-950/70 px-3 py-1.5 text-sm text-cyan-200" data-testid={`cs-rule-${p.id}`}>{ruleText(p, L)}</p>
        <p className="ipa mt-4 max-w-3xl text-base leading-relaxed text-slate-200">{L(p.d)}</p>
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          <Box label={T('Perché succede', 'Why it happens')}>{L(p.why)}</Box>
          <Box label={T('Per chi parla italiano', 'For Italian speakers')} tone="orange">{L(p.tip)}</Box>
        </div>
        {playing === 'error' && <p className="mt-4 text-sm text-rose-300" data-testid={`cs-audio-error-${p.id}`}>{T('Audio non disponibile: ricarica la pagina o accedi di nuovo.', 'Audio unavailable: reload the page or sign in again.')}</p>}
        <div className="mt-6 space-y-2">
          {EXAMPLES.filter((e) => e.ph === p.id).map((ex) => <ExampleRow key={ex.id} ex={ex} playing={playing} />)}
        </div>
      </Reveal>
    </section>
  );
};
