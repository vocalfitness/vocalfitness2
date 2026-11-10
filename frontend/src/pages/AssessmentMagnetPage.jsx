import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { ArrowLeft, ArrowRight, Loader2, CheckCircle2 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { COPY, PORTRAIT } from '../components/magnet/magnetCopy';
import { MagnetHero, DISPLAY } from '../components/magnet/MagnetHero';
import { STEPS, stepValid } from '../components/magnet/MagnetSteps';
import '../components/magnet/magnet.css';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const EMPTY = { name: '', email: '', englishLevel: '', goal: '', consent: false };

const Progress = ({ step }) => (
  <div className="flex gap-1.5" data-testid="magnet-progress">
    {STEPS.map((_, i) => (
      <div key={i} className="h-1 flex-1 rounded-full bg-white/20 overflow-hidden">
        <div className="h-full bg-white transition-[width] duration-500" style={{ width: i <= step ? '100%' : '0%' }} />
      </div>
    ))}
  </div>
);

const Done = ({ t, name }) => (
  <div className="text-center magnet-rise" data-testid="magnet-success">
    <CheckCircle2 className="w-16 h-16 text-[#FF6B2C] mx-auto" />
    <h2 className="mt-5 text-6xl uppercase text-white" style={DISPLAY}>{t.doneTitle}</h2>
    <p className="mt-4 text-white/80 text-base leading-relaxed">{t.doneText(name.split(' ')[0])}</p>
    <a href="/" className="mt-8 inline-flex px-6 py-3 rounded-full border border-white/30 text-white font-bold" data-testid="magnet-home-link">{t.doneCta}</a>
  </div>
);

const params = () => Object.fromEntries(new URLSearchParams(window.location.search));

export default function AssessmentMagnetPage() {
  const { language, setLanguage } = useLanguage();
  const lang = language === 'en' ? 'en' : 'it';
  const t = COPY[lang];
  const [started, setStarted] = useState(false);
  const [step, setStep] = useState(0);
  const [data, setData] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const set = (p) => setData((d) => ({ ...d, ...p }));
  const ok = stepValid(step, data);
  const Step = STEPS[step];

  useEffect(() => {
    const q = params();
    if (q.lang === 'en' || q.lang === 'it') setLanguage(q.lang);
    document.title = 'VocalFitness — Valutazione gratuita con Steve';
  }, []); // eslint-disable-line

  const submit = async () => {
    setBusy(true); setError('');
    const q = params();
    const utm = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'].filter((k) => q[k]).map((k) => `${k}=${q[k]}`).join(' ');
    try {
      await axios.post(`${API}/booking`, {
        name: data.name.trim(), email: data.email.trim().toLowerCase(), phone: '', sector: '', englishLevel: data.englishLevel,
        age: '', preferredDay: '', preferredTime: '', message: [data.goal, utm].filter(Boolean).join(' · '), motivation: data.goal,
        type: 'assessment', language: lang, source: 'instagram',
      });
      setDone(true);
    } catch { setError(t.error); } finally { setBusy(false); }
  };
  const next = () => { if (!ok) return; if (step < STEPS.length - 1) setStep(step + 1); else submit(); };

  if (!started) return <main className="bg-[#0A0A0C] min-h-[100svh]" data-testid="magnet-page"><MagnetHero t={t} lang={lang} setLang={setLanguage} onStart={() => setStarted(true)} /></main>;

  return (
    <main className="relative bg-[#0A0A0C] min-h-[100svh] overflow-hidden" data-testid="magnet-page">
      <img src={PORTRAIT} alt="" className="absolute inset-0 w-full h-full object-cover object-[50%_30%] opacity-25 blur-sm scale-110" />
      <div className="absolute inset-0 bg-[#0A0A0C]/70" />
      <div className="relative z-10 max-w-md mx-auto min-h-[100svh] flex flex-col px-6 pt-6 pb-8">
        {done ? <div className="flex-1 flex items-center"><Done t={t} name={data.name} /></div> : (
          <form className="flex-1 flex flex-col" onSubmit={(e) => { e.preventDefault(); next(); }} data-testid="magnet-form">
            <Progress step={step} />
            <p className="mt-8 text-[#FF6B2C] text-xs font-extrabold uppercase tracking-widest">{step + 1} / {STEPS.length}</p>
            <h2 key={step} className="mt-2 text-white uppercase text-4xl leading-none magnet-rise" style={DISPLAY} data-testid="magnet-step-title">{t.steps[step]}</h2>
            <div key={`s${step}`} className="mt-8 magnet-rise" style={{ animationDelay: '80ms' }}><Step t={t} data={data} set={set} /></div>
            {error && <p className="mt-4 text-rose-300 text-sm" data-testid="magnet-error">{error}</p>}
            <div className="mt-auto pt-8 flex items-center gap-3">
              <button type="button" onClick={() => (step ? setStep(step - 1) : setStarted(false))} className="w-14 h-14 shrink-0 rounded-full border border-white/25 text-white flex items-center justify-center" aria-label={t.back} data-testid="magnet-back-btn"><ArrowLeft className="w-5 h-5" /></button>
              <button type="submit" disabled={!ok || busy} className="flex-1 h-14 rounded-full bg-[#FF6B2C] text-black text-lg font-extrabold flex items-center justify-center gap-2 disabled:opacity-35 active:scale-[0.98] transition-[opacity,transform]" data-testid="magnet-next-btn">
                {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : step === STEPS.length - 1 ? t.send : <>{t.next} <ArrowRight className="w-5 h-5" /></>}
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
