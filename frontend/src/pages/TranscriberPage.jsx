import React, { useEffect } from 'react';
import { BookOpenCheck, Languages, ShieldCheck } from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { GC_CSS, Reveal, Grad, GridBg, Cta, H2 } from '../components/groupCourse/ui';
import { Tool } from '../components/transcriber/Tool';

const TITLE = 'Trascrizione fonetica inglese (IPA) · British RP e American | Vocal Fitness®';
const DESC = "Trascrittore fonetico inglese gratuito: incolla un testo e ottieni la trascrizione IPA in British RP o American English, con forme deboli. Basato su dizionari di pronuncia, non sull'intelligenza artificiale.";
const POINTS = [
  [BookOpenCheck, 'Dizionari, non AI', 'Ogni parola viene dai dizionari di pronuncia: Britfone per il British RP, CMUdict per l’American. Stesso testo, stesso risultato.'],
  [ShieldCheck, 'Quello che non so, lo dichiaro', 'Se una parola manca nel dizionario britannico la stimo dall’americano e te lo segnalo. Se manca ovunque, resta evidenziata: nessuna pronuncia inventata.'],
  [Languages, 'Gli stessi simboli delle schede', 'La notazione è quella del Phonetic Lab: /e/ per DRESS, /ʌ/ per STRUT. Quello che leggi qui lo ritrovi nelle schede dei fonemi.'],
];

export default function TranscriberPage() {
  useEffect(() => {
    document.title = TITLE;
    const meta = document.querySelector('meta[name="description"]');
    const prev = meta?.getAttribute('content');
    meta?.setAttribute('content', DESC);
    window.scrollTo(0, 0);
    return () => { if (prev) meta.setAttribute('content', prev); };
  }, []);
  return (
    <div className="min-h-screen overflow-x-hidden bg-white text-slate-900" data-testid="transcriber-page">
      <style>{GC_CSS}</style>
      <Navbar />
      <section className="relative overflow-hidden pt-32 pb-20 lg:pb-28" data-testid="tr-hero">
        <div className="gc-gradient absolute inset-0 bg-gradient-to-br from-slate-50 via-blue-50/50 to-white" />
        <GridBg />
        <div className="absolute top-28 right-10 h-72 w-72 rounded-full bg-blue-400/15 blur-3xl" />
        <div className="relative z-10 mx-auto max-w-5xl px-6 lg:px-8">
          <Reveal from="left">
            <p className="mb-6 flex flex-wrap items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-blue-600"><span className="h-px w-10 bg-blue-600" /> Strumento gratuito · Vocal Fitness®</p>
            <h1 className="mb-6 text-4xl font-black leading-[1.05] tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">Trascrizione fonetica <Grad>inglese.</Grad></h1>
            <p className="mb-10 max-w-2xl text-base leading-relaxed text-slate-600 md:text-lg">Incolla un testo inglese e leggilo in IPA, in British RP o in American English, con le forme deboli che si usano davvero nel parlato.</p>
          </Reveal>
          <Reveal delay={150}><Tool /></Reveal>
        </div>
      </section>
      <section className="border-t border-slate-100 bg-slate-50 py-20" data-testid="tr-points">
        <div className="mx-auto grid max-w-6xl gap-6 px-6 md:grid-cols-3 lg:px-8">
          {POINTS.map(([Icon, title, body], i) => (
            <Reveal key={title} delay={i * 120} className="gc-lift rounded-3xl border border-slate-200 bg-white p-7">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-600"><Icon className="h-5 w-5" /></span>
              <h3 className="mt-5 text-lg font-bold text-slate-900">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{body}</p>
            </Reveal>
          ))}
        </div>
      </section>
      <section className="relative overflow-hidden bg-slate-950 py-20" data-testid="tr-closing">
        <GridBg opacity={0.08} color="56,189,248" />
        <Reveal className="relative z-10 mx-auto max-w-3xl px-6 text-left sm:text-center">
          <H2 light>Leggere l'IPA è il primo passo. Poi i suoni vanno allenati.</H2>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-blue-100/80 md:text-lg">Nel Portale Vocal Fitness trovi le schede di ogni fonema, il Vocal Lab e le lezioni. E qui trascrivi testi fino a 5.000 caratteri.</p>
          <div className="mt-9 flex flex-col gap-4 sm:flex-row sm:justify-center">
            <Cta onClick={() => { window.location.href = '/abbonamento'; }} testid="tr-closing-cta">Scopri l'abbonamento</Cta>
            <a href="/lms/phoneme/u-foot" className="inline-flex items-center justify-center rounded-xl border border-white/25 px-8 py-4 text-base font-bold text-white transition-colors duration-300 hover:bg-white/10" data-testid="tr-closing-foot">Prova la scheda gratuita /ʊ/ FOOT</a>
          </div>
        </Reveal>
      </section>
      <Footer />
    </div>
  );
}
