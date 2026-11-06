import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Play, X, SkipForward, RotateCcw, Square, CheckCheck } from 'lucide-react';
import { Button } from '../ui/button';
import { mediaUrl } from './studioApi';

/** Plays every "Da verificare" clip in a row. X = wrong. At the end: confirm the right ones, flag the wrong ones. */
export const ReviewPlayer = ({ queue, onCurrent, onApply, onClose }) => {
  const audio = useRef(null);
  const [i, setI] = useState(0);
  const [wrong, setWrong] = useState(() => new Set());
  const [stopped, setStopped] = useState(false);
  const done = stopped || i >= queue.length;
  const cur = queue[i];

  useEffect(() => { onCurrent(done ? null : cur?.key); }, [cur, done, onCurrent]);
  useEffect(() => {
    if (done || !audio.current) return;
    audio.current.src = mediaUrl(cur.url);
    audio.current.play().catch(() => {});
  }, [i, cur, done]);

  const next = useCallback(() => setI((x) => Math.min(x + 1, queue.length)), [queue.length]);
  const flag = useCallback(() => { if (!done) { setWrong((w) => new Set(w).add(cur.key)); next(); } }, [cur, done, next]);
  const replay = () => { if (audio.current) { audio.current.currentTime = 0; audio.current.play().catch(() => {}); } };

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'x' || e.key === 'X') flag();
      if (e.key === 'r' || e.key === 'R') replay();
      if (e.key === 'ArrowRight') next();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flag, next]);

  // Only clips actually heard (before the current one) count as right.
  const right = queue.filter((c, j) => j < i && !wrong.has(c.key)).map((c) => c.key);
  return (
    <div className="sticky top-2 z-30 rounded-2xl border border-cyan-500/50 bg-slate-950/95 backdrop-blur p-4 shadow-2xl shadow-cyan-500/10" data-testid="review-player">
      <audio ref={audio} onEnded={() => setTimeout(next, 450)} />
      {!done ? (
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-cyan-300 font-bold"><Play className="w-4 h-4 animate-pulse" /> {i + 1}/{queue.length}</div>
          <div className="flex-1 min-w-[200px]">
            <div className="text-white font-semibold truncate" data-testid="review-current-text">{cur.label}</div>
            <div className="text-xs text-slate-400">{cur.dialect} · {cur.source === 'upload' ? 'tua registrazione' : 'ElevenLabs'} — se non combacia premi X</div>
          </div>
          <Button onClick={flag} className="bg-rose-500 hover:bg-rose-400 text-white font-bold" data-testid="review-wrong-btn"><X className="w-4 h-4 mr-1" /> Sbagliato (X)</Button>
          <Button variant="outline" onClick={replay} className="border-slate-600 text-slate-200" data-testid="review-replay-btn"><RotateCcw className="w-4 h-4 mr-1" /> Riascolta (R)</Button>
          <Button variant="outline" onClick={next} className="border-slate-600 text-slate-200" data-testid="review-next-btn"><SkipForward className="w-4 h-4 mr-1" /> Giusto, avanti</Button>
          <Button variant="ghost" onClick={() => { audio.current?.pause(); setStopped(true); }} className="text-slate-400" data-testid="review-stop-btn"><Square className="w-4 h-4 mr-1" /> Fine</Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <CheckCheck className="w-5 h-5 text-emerald-300" />
          <div className="flex-1 text-white" data-testid="review-summary">Ascoltati {right.length + wrong.size} su {queue.length}: <b className="text-emerald-300">{right.length} giusti</b> · <b className="text-rose-300">{wrong.size} sbagliati</b></div>
          <Button onClick={() => onApply(right, [...wrong])} disabled={!right.length && !wrong.size} className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold" data-testid="review-apply-btn">Conferma giusti e segna sbagliati</Button>
          <Button variant="ghost" onClick={onClose} className="text-slate-400" data-testid="review-close-btn">Annulla</Button>
        </div>
      )}
    </div>
  );
};
