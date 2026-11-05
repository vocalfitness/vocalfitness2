import React, { useEffect, useRef, useState } from 'react';
import { Hand, Waves, Mic2, Sparkles, Brain } from 'lucide-react';
import { useLabCopy } from '../../lib/samuel/useLabCopy';
import { ReplayButton } from './TransportPanel';

const PX = 600;
const DOCK = 132;

// Mobile only: dock the tract to the top while the user scrolls the lab below it.
const useDock = (slotRef, labRef) => {
  const [dock, setDock] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    let out = false, inLab = false;
    const upd = () => setDock(mq.matches && out && inLab);
    const a = new IntersectionObserver(([e]) => { out = !e.isIntersecting && e.boundingClientRect.top < 0; upd(); });
    const b = new IntersectionObserver(([e]) => { inLab = e.isIntersecting; upd(); }, { rootMargin: '-160px 0px 0px 0px' });
    a.observe(slotRef.current);
    if (labRef?.current) b.observe(labRef.current);
    mq.addEventListener('change', upd);
    return () => { a.disconnect(); b.disconnect(); mq.removeEventListener('change', upd); };
  }, [slotRef, labRef]);
  return dock;
};

export const TractStage = ({ lab, compact, onReady, labRef }) => {
  const { eng, mode, setMode, status, modelReady } = lab;
  const copy = useLabCopy();
  const hostRef = useRef(null);
  const wrapRef = useRef(null);
  const slotRef = useRef(null);
  const dock = useDock(slotRef, labRef);
  const [scale, setScale] = useState(1);
  const [ready, setReady] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const [wobble, setWobble] = useState(false);
  const [manual, setManual] = useState(false);

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setScale(Math.min(1, e.contentRect.width / PX)));
    ro.observe(slotRef.current);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let dead = false;
    const host = hostRef.current;
    import('../../lib/samuel/engine').then(({ loadPinkTrombone }) => loadPinkTrombone()).then(() => {
      if (dead || host.firstChild) return;
      const el = document.createElement('pink-trombone');
      host.appendChild(el);
      eng.init(el).then(() => { if (dead) eng.destroy(); else { setReady(true); onReady?.(); } });
    });
    return () => { dead = true; eng.destroy(); };
  }, [eng]);

  useEffect(() => {
    const el = hostRef.current?.firstChild;
    if (!el || !ready) return;
    el.interactive = manual;
    const onBox = (ev) => {
      ev.preventDefault();
      const { frequency, tenseness } = ev.detail || {};
      if (frequency !== undefined && tenseness !== undefined) eng.voice(frequency, tenseness);
    };
    el.addEventListener('voicebox', onBox);
    return () => el.removeEventListener('voicebox', onBox);
  }, [manual, ready, eng]);

  const toggleManual = () => {
    if (manual) { setManual(false); eng.endVoice(); return; }
    lab.stopAll(); setManual(true); eng.resume(); eng.startVoice();
  };
  const toggleVoice = () => { eng.setVoiceOn(!voiceOn); setVoiceOn(!voiceOn); };
  const toggleWobble = () => { eng.resume(); eng.setWobble(!wobble); setWobble(!wobble); };

  const Pill = ({ on, onClick, icon: I, children, id }) => (
    <button onClick={onClick} data-testid={id} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${on ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-cyan-100 hover:bg-slate-700'}`}>
      <I className="w-3.5 h-3.5" /> {children}
    </button>
  );

  return (
    <div className="space-y-3" data-testid="samuel-tract-stage">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-full bg-slate-900 border border-cyan-500/25 p-1" data-testid="samuel-mode-switch">
          <button onClick={() => setMode('samuel')} title={copy.modeSamuelHint} data-testid="mode-samuel" className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold transition-colors ${mode === 'samuel' ? 'bg-cyan-400 text-slate-950' : 'text-cyan-200'}`}><Brain className="w-3.5 h-3.5" /> Samuel · neurale</button>
          <button onClick={() => setMode('vf')} title={copy.modeVfHint} data-testid="mode-vf" className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold transition-colors ${mode === 'vf' ? 'bg-amber-400 text-slate-950' : 'text-cyan-200'}`}><Sparkles className="w-3.5 h-3.5" /> VocalFitness · fonetico</button>
        </div>
        <span className={`ml-auto text-[11px] px-2 py-1 rounded-full ${ready && modelReady ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-800 text-slate-400'}`} data-testid="samuel-ready">
          {ready && modelReady ? 'Modello pronto' : 'Caricamento modello…'}
        </span>
      </div>
      <p className="text-[11px] leading-snug text-cyan-100/70 -mt-1" data-testid="samuel-mode-hint">{mode === 'samuel' ? copy.modeSamuelHint : copy.modeVfHint}</p>
      <div ref={slotRef} className="w-full" style={{ height: PX * scale, maxWidth: compact ? 520 : 600 }}>
        <div ref={wrapRef} data-testid="samuel-tract-wrap" style={dock ? { width: DOCK, height: DOCK } : undefined}
          className={`overflow-hidden bg-white ${dock ? 'fixed top-2 left-2 z-[61] rounded-xl shadow-2xl ring-1 ring-cyan-400/50' : 'relative w-full h-full rounded-2xl'}`}>
          <div ref={hostRef} className="relative origin-top-left" style={{ width: PX, height: PX, transform: `scale(${dock ? DOCK / PX : scale})` }} data-testid="samuel-tract" />
          {status && !dock && (
            <div className="absolute inset-x-0 top-1/3 flex justify-center pointer-events-none">
              <span className="px-4 py-2 rounded-full bg-slate-950/85 text-amber-300 text-sm font-semibold" data-testid="samuel-status">{status}</span>
            </div>
          )}
        </div>
      </div>
      {dock && (
        <div className="fixed top-0 inset-x-0 z-[60] bg-slate-950/95 backdrop-blur-md border-b border-cyan-500/25 flex flex-col justify-center gap-1.5 pr-3" style={{ height: DOCK + 16, paddingLeft: DOCK + 20 }} data-testid="samuel-dock-bar">
          <ReplayButton lab={lab} id="dock-replay" className="w-fit" />
          <span className="text-[11px] text-cyan-200/80 truncate" data-testid="dock-clip-label">{status || lab.current?.label || ''}</span>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Pill on={manual} onClick={toggleManual} icon={Hand} id="toggle-manual">{manual ? 'Controllo manuale attivo' : 'Controllo manuale'}</Pill>
        <Pill on={!voiceOn} onClick={toggleVoice} icon={Mic2} id="toggle-voice">{voiceOn ? 'Disattiva voce' : 'Voce disattivata'}</Pill>
        <Pill on={wobble} onClick={toggleWobble} icon={Waves} id="toggle-wobble">{wobble ? 'Vibrato attivo' : 'Vibrato'}</Pill>
      </div>
      {manual && <p className="text-[11px] text-cyan-200/70">Trascina la lingua e le costrizioni sul tratto e la barra «voicebox» per intonare: così vedi quanto è difficile.</p>}
    </div>
  );
};
