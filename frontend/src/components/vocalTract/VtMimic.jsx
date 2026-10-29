import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { startVoiceTracker, formantsToTongue } from '../../lib/vocalTract/voiceTracker';

// Tongue plane: x = front(left)…back(right), y = close(top)…open(bottom)
const toXY = (ti, td) => ({ x: ((29 - ti) / 16.5) * 100, y: ((td - 2.05) / 1.45) * 100 });

export const VtMimic = ({ target, targetPosture, onFrame, onStart, lang }) => {
  const [on, setOn] = useState(false);
  const [err, setErr] = useState('');
  const [live, setLive] = useState(null);
  const [trail, setTrail] = useState([]);
  const stopRef = useRef(null);
  const smooth = useRef(null);
  const it = lang === 'it';

  const stop = () => { stopRef.current?.(); stopRef.current = null; setOn(false); onFrame(null); };
  useEffect(() => () => stopRef.current?.(), []);

  const start = async () => {
    setErr('');
    onStart?.();
    try {
      stopRef.current = await startVoiceTracker((f) => {
        if (!f.voiced || !f.f1) { onFrame({ voice: false }); return; }
        const t = formantsToTongue(f);
        const s = smooth.current ? { ti: smooth.current.ti * 0.6 + t.ti * 0.4, td: smooth.current.td * 0.6 + t.td * 0.4 } : t;
        smooth.current = s;
        onFrame({ ...s, frequency: f.f0, loudness: Math.min(1, f.rms * 9), voice: true });
        setLive({ ...s, f1: f.f1, f2: f.f2, f0: f.f0 });
        setTrail((tr) => [...tr.slice(-40), toXY(s.ti, s.td)]);
      });
      setOn(true);
    } catch (e) { setErr(it ? 'Microfono non disponibile o permesso negato' : 'Microphone unavailable or permission denied'); }
  };

  const tgt = targetPosture?.ti != null ? toXY(targetPosture.ti, targetPosture.td) : null;
  const cur = live ? toXY(live.ti, live.td) : null;
  const dist = tgt && cur ? Math.hypot(tgt.x - cur.x, tgt.y - cur.y) : null;
  const score = dist == null ? null : Math.max(0, Math.round(100 - dist * 1.6));

  return (
    <div className="space-y-3" data-testid="vt-mimic">
      <p className="text-xs text-cyan-100/80">
        {it ? 'Parla o tieni una vocale: il tratto vocale imita la tua lingua in tempo reale (stima da F1/F2 e altezza della voce). Usa le cuffie per evitare il ritorno audio.'
          : 'Speak or hold a vowel: the tract mimics your tongue in real time (estimated from F1/F2 and pitch). Use headphones to avoid feedback.'}
      </p>
      <button onClick={on ? stop : start} className={`w-full py-2.5 rounded-xl font-semibold flex items-center justify-center gap-2 ${on ? 'bg-rose-500 text-white' : 'bg-cyan-500 text-slate-950'}`} data-testid="vt-mimic-toggle">
        {on ? <><MicOff className="w-4 h-4" /> {it ? 'Ferma imitazione' : 'Stop mimic'}</> : <><Mic className="w-4 h-4" /> {it ? 'Attiva il microfono e imita' : 'Start mic mimic'}</>}
      </button>
      {err && <p className="text-xs text-rose-300" data-testid="vt-mimic-error">{err}</p>}
      <div className="relative aspect-[16/9] max-h-56 w-full rounded-xl bg-slate-950/70 border border-cyan-500/20 overflow-hidden" data-testid="vt-plane">
        <span className="absolute top-1 left-2 text-[9px] uppercase text-cyan-500/60">{it ? 'anteriore · chiusa' : 'front · close'}</span>
        <span className="absolute bottom-1 right-2 text-[9px] uppercase text-cyan-500/60">{it ? 'posteriore · aperta' : 'back · open'}</span>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
          <polygon points="4,4 96,4 96,96 40,96" fill="none" stroke="rgba(34,211,238,0.25)" strokeWidth="0.6" />
          {trail.length > 1 && <polyline points={trail.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="rgba(251,191,36,0.35)" strokeWidth="0.8" />}
        </svg>
        {tgt && <span className="absolute w-7 h-7 -ml-3.5 -mt-3.5 rounded-full border-2 border-cyan-300 flex items-center justify-center text-[10px] font-mono text-cyan-100" style={{ left: `${tgt.x}%`, top: `${tgt.y}%` }}>{target}</span>}
        {cur && <span className="absolute w-3.5 h-3.5 -ml-[7px] -mt-[7px] rounded-full bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.8)]" style={{ left: `${cur.x}%`, top: `${cur.y}%` }} data-testid="vt-live-dot" />}
      </div>
      {live && (
        <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
          <div className="rounded-lg bg-slate-900 p-1.5"><p className="text-cyan-400/70">F0</p><p className="font-mono text-white">{Math.round(live.f0)} Hz</p></div>
          <div className="rounded-lg bg-slate-900 p-1.5"><p className="text-cyan-400/70">F1</p><p className="font-mono text-white">{Math.round(live.f1)}</p></div>
          <div className="rounded-lg bg-slate-900 p-1.5"><p className="text-cyan-400/70">F2</p><p className="font-mono text-white">{Math.round(live.f2)}</p></div>
          <div className="rounded-lg bg-slate-900 p-1.5"><p className="text-cyan-400/70">{it ? 'Vicinanza' : 'Match'}</p><p className="font-mono text-amber-300" data-testid="vt-score">{score ?? '—'}%</p></div>
        </div>
      )}
    </div>
  );
};
