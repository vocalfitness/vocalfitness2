import React, { useRef, useState } from 'react';
import { Play, Pause } from 'lucide-react';
import { STATUS, mediaUrl } from './studioApi';

export const StatusChip = ({ status, testId }) => (
  <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${STATUS[status].cls}`} data-testid={testId}>
    {STATUS[status].label}
  </span>
);

export const PlayButton = ({ url, testId, onEnded }) => {
  const ref = useRef(null);
  const [on, setOn] = useState(false);
  if (!url) return <span className="w-8 h-8 inline-block" />;
  const toggle = () => {
    const a = ref.current;
    if (on) { a.pause(); a.currentTime = 0; setOn(false); return; }
    a.play().then(() => setOn(true)).catch(() => setOn(false));
  };
  return (
    <>
      <button onClick={toggle} className={`w-8 h-8 rounded-full inline-flex items-center justify-center transition-colors ${on ? 'bg-cyan-400 text-slate-900' : 'bg-slate-800 text-cyan-300 hover:bg-slate-700'}`} data-testid={testId} title="Ascolta">
        {on ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
      </button>
      <audio ref={ref} src={mediaUrl(url)} preload="none" onEnded={() => { setOn(false); onEnded?.(); }} />
    </>
  );
};

// Tiny per-dialect chips shown next to each text in the Testi step.
export const ClipDots = ({ clips }) => (
  <div className="flex gap-1.5 flex-wrap">
    {clips.map((c) => (
      <span key={c.key} className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${STATUS[c.status].cls}`} title={`${c.dialect}: ${STATUS[c.status].label}`} data-testid={`text-clip-${c.key}`}>
        {c.dialect} · {STATUS[c.status].label}
      </span>
    ))}
  </div>
);
