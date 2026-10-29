import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play, Waves, Sliders, Mic, BookOpen, Volume2, RotateCcw } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import useDialect from '../../hooks/useDialect';
import { BACKEND_URL } from '../../lib/backend';
import { PHONES, postureOf, symbolForCard, toSteps, isGlide } from '../../lib/vocalTract/articulations';
import { dialectSymbol } from '../../lib/vocalTract/lexicon';
import { VtControls } from './VtControls';
import { VtWords } from './VtWords';
import { VtMimic } from './VtMimic';

const IFRAME_URL = '/lms/vocal-lab/pink-trombone-original.html';
const TABS = [
  { id: 'phoneme', icon: Waves, it: 'Fonema', en: 'Phoneme' },
  { id: 'words', icon: BookOpen, it: 'Parole', en: 'Words' },
  { id: 'controls', icon: Sliders, it: 'Controlli', en: 'Controls' },
  { id: 'mimic', icon: Mic, it: 'Imita', en: 'Mimic' },
];
const KIND_LABEL = {
  v: ['Vocale breve', 'Short vowel'], vl: ['Vocale lunga', 'Long vowel'], d: ['Dittongo (glide)', 'Diphthong (glide)'],
  s: ['Occlusiva', 'Plosive'], a: ['Affricata', 'Affricate'], f: ['Fricativa', 'Fricative'], n: ['Nasale', 'Nasal'], x: ['Approssimante', 'Approximant'],
};

const usePinkTrombone = () => {
  const ref = useRef(null);
  const [ready, setReady] = useState(false);
  const [live, setLive] = useState(null);
  const [step, setStep] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const send = useCallback((msg) => ref.current?.contentWindow?.postMessage(msg, '*'), []);
  // Same-origin iframe: start the engine's audio inside the parent's click gesture and skip the splash screen.
  const ensureAudio = useCallback(() => {
    const w = ref.current?.contentWindow;
    try {
      if (!w.AudioSystem.started) { w.AudioSystem.started = true; w.AudioSystem.startSound(); }
      w.UI.inAboutScreen = false;
      if (w.AudioSystem.audioContext?.state === 'suspended') w.AudioSystem.audioContext.resume();
    } catch { /* iframe not ready yet */ }
  }, []);
  useEffect(() => {
    const onMsg = (ev) => {
      if (ev.source !== ref.current?.contentWindow) return;
      const d = ev.data || {};
      if (d.type === 'pt:ready' && d.v === 2) setReady(true);
      else if (d.type === 'pt:state') setLive(d.state);
      else if (d.type === 'pt:seq-step') { setStep(d.index); setPlaying(true); }
      else if (d.type === 'pt:seq-end') { setStep(-1); setPlaying(false); }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, []);
  return { ref, ready, live, step, playing, setPlaying, send, ensureAudio };
};

export const VocalTractLab = ({ phonemeId, phonemeIpa = '', examples = [], cardAudioByDialect = null }) => {
  const { language } = useLanguage();
  const lang = language === 'it' ? 'it' : 'en';
  const it = lang === 'it';
  const { dialect } = useDialect();
  const pt = usePinkTrombone();
  const [tab, setTab] = useState('phoneme');
  const [rate, setRate] = useState(0.8);
  const [voice, setVoice] = useState(true);
  const [stepMap, setStepMap] = useState([]);
  const audioRef = useRef(null);

  const target = useMemo(() => {
    const base = symbolForCard(phonemeIpa);
    return base ? dialectSymbol(base, dialect) : null;
  }, [phonemeIpa, dialect]);
  const info = target ? PHONES[target] : null;
  const posture = useMemo(() => (target ? postureOf(target) : null), [target]);

  const { send } = pt;
  const setPosture = useCallback((withVoice = false) => {
    if (posture) send({ type: 'pt:set-state', state: { ...posture, voice: withVoice && posture.voice, frequency: 120 }, transition: 260 });
  }, [posture, send]);

  // Auto-configure the tract for the card's phoneme (and on RP/GA switch).
  useEffect(() => { if (pt.ready) setPosture(false); }, [pt.ready, setPosture, phonemeId]);
  // After every played sequence, park the tract back on the card's posture.
  useEffect(() => { if (pt.ready && !pt.playing) setPosture(false); }, [pt.playing]); // eslint-disable-line

  const playPhones = (phones) => {
    pt.ensureAudio();
    const steps = toSteps(phones, { rate });
    const map = [];
    phones.forEach((p, i) => { const n = toSteps([p], { rate }).length; for (let k = 0; k < n; k++) map.push(i); });
    setStepMap(map);
    pt.setPlaying(true);
    pt.send({ type: 'pt:play', steps, transition: 55 / rate, release: true });
  };

  const playTarget = () => {
    if (!target) return;
    pt.ensureAudio();
    const k = info.kind;
    if (k === 's' || k === 'a') playPhones([target, 'ə']);
    else if (k === 'x' && (target === 'j' || target === 'w' || target === 'r')) playPhones([target, 'ɑː']);
    else {
      const steps = toSteps([target], { rate: 1 });
      steps[steps.length - 1].dur += isGlide(target) ? 250 : 700;
      setStepMap(steps.map(() => 0));
      pt.setPlaying(true);
      pt.send({ type: 'pt:play', steps, transition: 80, release: true });
    }
  };

  const playReference = () => {
    const branch = cardAudioByDialect?.[dialect] || cardAudioByDialect?.AmE || cardAudioByDialect?.RP;
    const url = branch?.isolated;
    if (!url) return;
    if (audioRef.current) audioRef.current.pause();
    audioRef.current = new Audio(url.startsWith('http') ? url : `${BACKEND_URL}${url}`);
    audioRef.current.play().catch(() => {});
  };

  const audioOff = pt.live && pt.live.audio !== 'running';
  const activePhone = pt.step >= 0 ? stepMap[pt.step] : -1;
  const hasRef = !!(cardAudioByDialect?.[dialect]?.isolated || cardAudioByDialect?.AmE?.isolated || cardAudioByDialect?.RP?.isolated);

  return (
    <div className="rounded-3xl border border-cyan-500/20 bg-slate-950/70 overflow-hidden" data-testid="vocal-tract-lab">
      <div className="px-5 py-4 border-b border-cyan-500/10 flex flex-wrap items-center gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.3em] text-cyan-400/70">Vocal Tract Lab</p>
          <p className="text-white font-semibold">{it ? 'Tratto vocale articolatorio' : 'Articulatory vocal tract'} · <span className="font-mono text-cyan-300" data-testid="vt-target">/{target || '—'}/</span> <span className="text-xs text-slate-400">{dialect === 'RP' ? 'RP' : 'General American'}</span></p>
        </div>
        {info && <span className="text-[11px] px-2 py-1 rounded-full bg-cyan-500/15 text-cyan-200">{KIND_LABEL[info.kind][it ? 0 : 1]}</span>}
        <span className={`ml-auto text-[11px] px-2 py-1 rounded-full ${pt.ready ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-800 text-slate-400'}`} data-testid="vt-ready">{pt.ready ? (it ? 'Modello pronto' : 'Model ready') : (it ? 'Caricamento…' : 'Loading…')}</span>
      </div>
      <div className="grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="relative bg-black/40 aspect-square lg:aspect-auto lg:min-h-[560px]">
          <iframe ref={pt.ref} src={IFRAME_URL} title="Pink Trombone" allow="autoplay" className="absolute inset-0 w-full h-full border-0" data-testid="vt-iframe" />
          {audioOff && (
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-amber-400 text-slate-950 text-xs font-semibold shadow-lg flex items-center gap-1.5" data-testid="vt-audio-hint">
              <Volume2 className="w-3.5 h-3.5" /> {it ? 'Premi «Pronuncia» o tocca il tratto vocale per attivare l’audio' : 'Press “Say” or tap the vocal tract to enable audio'}
            </div>
          )}
        </div>
        <div className="p-5 space-y-4 border-t lg:border-t-0 lg:border-l border-cyan-500/10">
          <div className="flex gap-1 bg-slate-900/80 rounded-full p-1">
            {TABS.map((t) => (
              <button key={t.id} onClick={() => setTab(t.id)} className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${tab === t.id ? 'bg-cyan-500 text-slate-950' : 'text-cyan-100/70 hover:text-white'}`} data-testid={`vt-tab-${t.id}`}>
                <t.icon className="w-3.5 h-3.5" /> {it ? t.it : t.en}
              </button>
            ))}
          </div>

          {tab === 'phoneme' && (
            <div className="space-y-3" data-testid="vt-phoneme-panel">
              <p className="text-sm text-cyan-100/80">
                {it ? 'Il tratto si è già posizionato sulla postura del fonema della scheda. Ascolta il modello, poi osserva lingua, labbra e velo.'
                  : 'The tract is already set to this card’s phoneme posture. Listen to the model, then watch tongue, lips and velum.'}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={playTarget} disabled={!pt.ready || !target} className="py-3 rounded-xl bg-cyan-500 text-slate-950 font-bold flex items-center justify-center gap-2 disabled:opacity-40" data-testid="vt-play-target">
                  <Play className="w-4 h-4" /> {it ? `Pronuncia /${target || ''}/` : `Say /${target || ''}/`}
                </button>
                <button onClick={() => setPosture(false)} disabled={!pt.ready} className="py-3 rounded-xl bg-slate-800 text-cyan-100 font-semibold flex items-center justify-center gap-2" data-testid="vt-reset-posture">
                  <RotateCcw className="w-4 h-4" /> {it ? 'Rimetti in posizione' : 'Reset posture'}
                </button>
              </div>
              {hasRef && <button onClick={playReference} className="w-full py-2 rounded-xl border border-cyan-500/30 text-cyan-200 text-sm" data-testid="vt-play-reference">{it ? 'Ascolta la voce di riferimento (Steve)' : 'Listen to the reference voice (Steve)'}</button>}
              {posture && (
                <div className="grid grid-cols-2 gap-2 text-[11px]" data-testid="vt-posture-facts">
                  {posture.ti != null && <Fact k={it ? 'Lingua' : 'Tongue'} v={`${posture.ti > 24 ? (it ? 'anteriore' : 'front') : posture.ti < 17 ? (it ? 'posteriore' : 'back') : (it ? 'centrale' : 'central')} · ${posture.td < 2.45 ? (it ? 'alta' : 'high') : posture.td > 3.1 ? (it ? 'bassa' : 'low') : (it ? 'media' : 'mid')}`} />}
                  <Fact k={it ? 'Labbra' : 'Lips'} v={(posture.c || []).some(([i, d]) => i >= 40.5 && d < 0.1) ? (it ? 'chiuse' : 'closed') : (posture.c || []).some(([i, d]) => i >= 40.5 && d < 1.1) ? (it ? 'arrotondate' : 'rounded') : (it ? 'neutre' : 'neutral')} />
                  <Fact k={it ? 'Velo' : 'Velum'} v={posture.velum ? (it ? 'aperto (nasale)' : 'open (nasal)') : (it ? 'chiuso (orale)' : 'closed (oral)')} />
                  <Fact k={it ? 'Voce' : 'Voice'} v={posture.voice ? (it ? 'sonora' : 'voiced') : (it ? 'sorda' : 'voiceless')} />
                </div>
              )}
            </div>
          )}
          {tab === 'words' && (
            <VtWords examples={examples} dialect={dialect} target={target} activePhone={activePhone} playing={pt.playing}
              rate={rate} setRate={setRate} onPlay={playPhones} onStop={() => { pt.send({ type: 'pt:stop' }); pt.setPlaying(false); setPosture(false); }} lang={lang} />
          )}
          {tab === 'controls' && (
            <VtControls live={pt.live} voice={voice} lang={lang}
              onChange={(state) => { pt.ensureAudio(); pt.send({ type: 'pt:set-state', state }); }}
              onVoice={(v) => { pt.ensureAudio(); setVoice(v); pt.send({ type: 'pt:set-state', state: { ...(pt.live || {}), voice: v } }); }} />
          )}
          {tab === 'mimic' && (
            <VtMimic target={target} targetPosture={posture} lang={lang} onStart={pt.ensureAudio}
              onFrame={(f) => (f ? pt.send({ type: 'pt:set-state', state: f.voice ? { ...f, c: [] } : { voice: false } }) : setPosture(false))} />
          )}
        </div>
      </div>
    </div>
  );
};

const Fact = ({ k, v }) => (
  <div className="rounded-lg bg-slate-900/80 border border-cyan-500/10 px-2.5 py-2">
    <p className="text-cyan-400/70 uppercase tracking-wider text-[9px]">{k}</p>
    <p className="text-white">{v}</p>
  </div>
);
