import React, { useEffect, useState } from 'react';
import { Clock, Sparkles, Lock } from 'lucide-react';

const C = {
  it: {
    live: 'Libreria fonetica, Vocal Lab e lezioni si accendono alla fine della lecture, per 48 ore.',
    expired: 'Le risorse erano incluse nella tua lecture e ora sono scadute. Abbonati per riaverle: la lecture resta tua.',
    subscribe: 'Abbonati e riaverle', keep: 'Abbonati e tienile',
    banner: (left) => `Le risorse incluse nella lecture si spengono tra ${left}.`,
    bannerSub: 'Libreria, Vocal Lab e lezioni: abbonati per non perderle.',
    h: (n) => (n === 1 ? '1 ora' : `${n} ore`), m: (n) => (n === 1 ? '1 minuto' : `${n} minuti`),
  },
  en: {
    live: 'The phonetic library, the Vocal Lab and the lessons switch on when the lecture ends, for 48 hours.',
    expired: 'These resources were included with your lecture and have now expired. Subscribe to get them back: the lecture stays yours.',
    subscribe: 'Subscribe to get them back', keep: 'Subscribe and keep them',
    banner: (left) => `The resources included with the lecture switch off in ${left}.`,
    bannerSub: 'Library, Vocal Lab and lessons: subscribe so you do not lose them.',
    h: (n) => (n === 1 ? '1 hour' : `${n} hours`), m: (n) => (n === 1 ? '1 minute' : `${n} minutes`),
  },
};

const useRemaining = (w) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(id); }, []);
  return w?.closes_at ? Math.max(0, Math.round((new Date(w.closes_at).getTime() - now) / 1000)) : null;
};

/** Top banner in the last 24h of the post-lecture window (stronger in the last hour). */
export const WindowBanner = ({ w, lang, onSubscribe }) => {
  const t = C[lang] || C.it;
  const left = useRemaining(w);
  if (w?.phase !== 'window' || left === null || left > 86400 || left === 0) return null;
  const urgent = left <= 3600;
  const label = left >= 3600 ? t.h(Math.floor(left / 3600)) : t.m(Math.max(1, Math.ceil(left / 60)));
  return (
    <div className={`sticky top-16 z-[150] ${urgent ? 'bg-rose-600' : 'bg-amber-400'} ${urgent ? 'text-white' : 'text-slate-950'}`} data-testid={urgent ? 'window-banner-1h' : 'window-banner-24h'}>
      <div className="max-w-6xl mx-auto px-5 py-3 flex flex-wrap items-center gap-3">
        <Clock className="w-5 h-5 shrink-0" />
        <p className="text-sm font-bold">{t.banner(label)} <span className="font-medium opacity-80">{t.bannerSub}</span></p>
        <button onClick={onSubscribe} className={`ml-auto px-4 py-1.5 rounded-full text-sm font-bold ${urgent ? 'bg-white text-rose-700' : 'bg-slate-950 text-amber-300'}`} data-testid="window-banner-subscribe">{t.keep}</button>
      </div>
    </div>
  );
};

/** Replaces the switched-off resources in the toolkit: before the end (live) or after the 48h (expired). */
export const ResourcesNotice = ({ w, lang, onSubscribe, dark }) => {
  const t = C[lang] || C.it;
  if (!['live', 'expired'].includes(w?.phase)) return null;
  const expired = w.phase === 'expired';
  return (
    <div className={`rounded-2xl p-5 border ${dark ? 'bg-white/5 border-amber-300/40 text-white' : 'bg-amber-50 border-amber-300 text-slate-900'}`} data-testid={expired ? 'resources-expired-upsell' : 'resources-live-notice'}>
      <div className="flex items-start gap-3">
        {expired ? <Lock className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" /> : <Sparkles className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />}
        <p className="text-sm leading-relaxed">{expired ? t.expired : t.live}</p>
      </div>
      {expired && <button onClick={onSubscribe} className="mt-4 px-4 py-2 rounded-full bg-amber-400 text-slate-950 text-sm font-bold hover:bg-amber-300" data-testid="resources-expired-subscribe">{t.subscribe}</button>}
    </div>
  );
};
