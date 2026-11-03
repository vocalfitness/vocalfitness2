import React, { useState } from 'react';
import { Play } from 'lucide-react';
import { MONO } from './ui';

const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// Click-to-load YouTube clip (no third-party request until the user presses play).
export const VideoClip = ({ v, dark = true, t }) => {
  const [on, setOn] = useState(false);
  if (!v) return null;
  const q = new URLSearchParams({ autoplay: '1', rel: '0', start: String(v.start || 0) });
  if (v.end) q.set('end', String(v.end));
  return (
    <figure className="space-y-2" data-testid={`video-${v.id}`}>
      <div className="relative aspect-video rounded-2xl overflow-hidden bg-black border border-white/10 shadow-xl">
        {on ? (
          <iframe src={`https://www.youtube-nocookie.com/embed/${v.youtube}?${q}`} title={v.title} className="absolute inset-0 w-full h-full"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen data-testid={`video-iframe-${v.id}`} />
        ) : (
          <button onClick={() => setOn(true)} className="group absolute inset-0 w-full h-full" data-testid={`video-play-${v.id}`} aria-label={v.title}>
            <img src={`https://i.ytimg.com/vi/${v.youtube}/hqdefault.jpg`} alt="" className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="w-16 h-16 rounded-full bg-blue-600 group-hover:scale-110 transition-transform flex items-center justify-center shadow-2xl"><Play className="w-7 h-7 text-white fill-white ml-1" /></span>
            </span>
            <span className="absolute left-3 top-3 px-2.5 py-1 rounded-lg bg-black/70 text-white text-xs font-bold">{v.label}</span>
            {(v.start > 0 || v.end) && <span className="absolute right-3 bottom-3 px-2 py-1 rounded bg-black/70 text-white text-[11px]" style={MONO}>{fmt(v.start || 0)}{v.end ? ` – ${fmt(v.end)}` : ''}</span>}
          </button>
        )}
      </div>
      <figcaption className={`text-xs ${dark ? 'text-blue-100/70' : 'text-slate-500'}`}>
        <span className="font-semibold">{v.title}</span> · {t.source}: {v.channel} ·{' '}
        <a href={`https://www.youtube.com/watch?v=${v.youtube}&t=${v.start || 0}s`} target="_blank" rel="noopener noreferrer" className="underline" data-testid={`video-link-${v.id}`}>YouTube</a>
      </figcaption>
    </figure>
  );
};
