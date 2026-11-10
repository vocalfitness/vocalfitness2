import React from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { PORTRAIT } from './magnetCopy';

export const DISPLAY = { fontFamily: "'Anton', 'Barlow Condensed', sans-serif" };

export const MagnetHero = ({ t, onStart, lang, setLang }) => (
  <section className="relative min-h-[100svh] flex flex-col justify-end overflow-hidden" data-testid="magnet-hero">
    <img src={PORTRAIT} alt="Steve Dapper" className="absolute inset-0 w-full h-full object-cover object-[50%_30%] magnet-kenburns" />
    <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0C] via-[#0A0A0C]/70 to-transparent" />
    <button onClick={() => setLang(lang === 'it' ? 'en' : 'it')} className="absolute top-5 right-5 z-10 px-3 py-1.5 rounded-full bg-black/40 backdrop-blur-md border border-white/20 text-white text-xs font-bold" data-testid="magnet-lang-toggle">
      {lang === 'it' ? 'EN' : 'IT'}
    </button>
    <p className="absolute top-5 left-5 z-10 text-white text-sm font-extrabold tracking-[0.25em] uppercase">VocalFitness</p>

    <div className="relative z-10 px-6 pb-10 max-w-md w-full mx-auto">
      <p className="magnet-rise inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FF6B2C] text-black text-xs font-extrabold uppercase tracking-widest" data-testid="magnet-kicker">
        <Sparkles className="w-3.5 h-3.5" /> {t.kicker}
      </p>
      <h1 className="mt-4 text-white uppercase leading-[0.92] text-6xl" style={DISPLAY} data-testid="magnet-title">
        {t.title.map((l, i) => (
          <span key={l} className={`block magnet-rise ${i === 2 ? 'text-[#FF6B2C]' : ''}`} style={{ animationDelay: `${120 + i * 110}ms` }}>{l}</span>
        ))}
      </h1>
      <p className="mt-4 text-white/80 text-base leading-relaxed magnet-rise" style={{ animationDelay: '480ms' }}>{t.sub}</p>
      <ul className="mt-5 flex flex-wrap gap-2 magnet-rise" style={{ animationDelay: '580ms' }}>
        {t.perks.map((p) => <li key={p} className="px-3 py-1 rounded-full border border-white/25 text-white/90 text-xs font-semibold">{p}</li>)}
      </ul>
      <button onClick={onStart} className="mt-7 w-full flex items-center justify-center gap-2 py-4 rounded-full bg-white text-black text-lg font-extrabold magnet-rise magnet-pulse active:scale-[0.98] transition-transform" style={{ animationDelay: '680ms' }} data-testid="magnet-start-btn">
        {t.cta} <ArrowRight className="w-5 h-5" />
      </button>
    </div>
  </section>
);
