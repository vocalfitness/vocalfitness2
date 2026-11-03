import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, MapPin, Wind, AudioWaveform, Gauge, Waves, SplitSquareHorizontal, Target, GraduationCap, Move, Table2, ScanFace, Sparkles, Flag, BookOpen } from 'lucide-react';
import { usePageMeta } from '../hooks/usePageMeta';
import { CONS, MANNER_ORDER, mannerOf } from './consonantTour/data';
import { STYLES, Reveal, Kicker, Head, ConsonantCard } from './consonantTour/ui';
import { ConsonantGrid } from './consonantTour/ConsonantGrid';
import { SagittalHead } from './consonantTour/SagittalHead';
import { PlaceSection, MannerSection, VoicingSection } from './consonantTour/Dimensions';
import { GASection, ContrastTable, Quiz } from './consonantTour/Sections';
import { useT, useL, LangToggle } from '../lib/lessonI18n';

const DIMS = [
  { icon: MapPin, t: { it: 'Luogo', en: 'Place' }, d: { it: 'Dove avviene il restringimento: dalle labbra alla glottide.', en: 'Where the constriction occurs: from the lips to the glottis.' } },
  { icon: Wind, t: { it: 'Modo', en: 'Manner' }, d: { it: 'Quanto si chiude il canale: occlusiva, fricativa, nasale, approssimante…', en: 'How much the channel closes: plosive, fricative, nasal, approximant…' } },
  { icon: AudioWaveform, t: { it: 'Sonorità', en: 'Voicing' }, d: { it: 'Le pliche vocali vibrano (sonora) o no (sorda).', en: 'The vocal folds vibrate (voiced) or not (voiceless).' } },
  { icon: Gauge, t: { it: 'Forza', en: 'Fortis/Lenis' }, d: { it: 'Fortis (sorde, aspirate, più energiche) vs lenis (sonore, più deboli).', en: 'Fortis (voiceless, aspirated, more energetic) vs lenis (voiced, weaker).' } },
  { icon: Waves, t: { it: 'Sonoranza', en: 'Sonorancy' }, d: { it: 'Ostruenti (rumore) vs sonoranti (risonanza: nasali, liquide, semivocali).', en: 'Obstruents (noise) vs sonorants (resonance: nasals, liquids, glides).' } },
  { icon: SplitSquareHorizontal, t: { it: 'Velo e corrente', en: 'Velum & airstream' }, d: { it: 'Orale o nasale (velo); centrale o laterale (/l/).', en: 'Oral or nasal (velum); central or lateral (/l/).' } },
];

export default function ConsonantTourPage() {
  const T = useT();
  const L = useL();
  usePageMeta({ title: T('Consonanti RP e US: luogo, modo, sonorità — Vocal Fitness®', 'RP & US Consonants: place, manner, voicing — Vocal Fitness®'), canonicalPath: '/lezioni/consonanti-rp-us' });
  useEffect(() => { window.scrollTo(0, 0); }, []);
  const [open, setOpen] = useState({});
  const [view, setView] = useState('grid');
  const toggle = (id) => setOpen((o) => ({ ...o, [id]: !o[id] }));
  const jumpTo = useCallback((id) => {
    setOpen((o) => ({ ...o, [id]: true }));
    requestAnimationFrame(() => document.getElementById(`ct-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  }, []);
  const allOpen = CONS.every((c) => open[c.id]);

  return (
    <div className="relative min-h-screen bg-slate-950 text-white" data-testid="consonant-tour-page">
      <style>{STYLES}</style>
      <div className="pointer-events-none fixed inset-0 z-0 opacity-[0.5]" style={{ backgroundImage: 'linear-gradient(rgba(34,211,238,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,0.5) 1px, transparent 1px)', backgroundSize: '44px 44px', maskImage: 'radial-gradient(ellipse at 50% 0%, black 25%, transparent 75%)', WebkitMaskImage: 'radial-gradient(ellipse at 50% 0%, black 25%, transparent 75%)' }} />
      <nav className="sticky top-0 z-40 border-b border-cyan-500/15 bg-slate-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link to="/" data-testid="ct-home-link" className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-cyan-300/70 transition-colors hover:text-orange-300"><ArrowLeft size={14} /> Vocal Fitness®</Link>
          <div className="flex items-center gap-3">
            <Link to="/lezioni/vocali-rp-us" data-testid="ct-vowels-link" className="text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-orange-300">{T('Lezione · Vocali RP e US →', 'Lesson · RP & US Vowels →')}</Link>
            <LangToggle />
          </div>
        </div>
      </nav>

      <main className="relative z-10 mx-auto max-w-6xl px-4 pb-28 sm:px-6">
        <section className="pt-16 pb-12 text-center sm:pt-24">
          <Reveal>
            <Kicker>{T('RP & General American · Un tour segmentale', 'RP & General American · A segmental tour')}</Kicker>
            <h1 className="mx-auto max-w-4xl font-black leading-[1.05] tracking-tight">
              <span className="block text-2xl text-slate-300 sm:text-3xl lg:text-4xl">{T('Consonanti RP e US', 'RP & US Consonants')}</span>
              <span className="mt-2 block bg-gradient-to-r from-orange-400 via-amber-300 to-orange-400 bg-clip-text text-4xl text-transparent sm:text-5xl lg:text-6xl">{T('Dove. Come. Con quanta voce.', 'Where. How. With how much voice.')}</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base font-semibold text-white sm:text-lg">{T(<>Luogo e modo di articolazione, sonorità e sonoranza: le 24 consonanti dell'RP e le realizzazioni tipiche del General American, dal flap di <i>water</i> alla /r/ rotica.</>, <>Place and manner of articulation, voicing and sonorancy: the 24 consonants of RP and the typical realisations of General American, from the flap in <i>water</i> to rhotic /r/.</>)}</p>
          </Reveal>
          <Reveal delay={120} className="mx-auto mt-10 grid max-w-3xl gap-4 sm:grid-cols-3">
            {[{ icon: Target, t: { it: 'Classifica', en: 'Classify' }, d: { it: 'Luogo, modo, sonorità: la descrizione in tre parole.', en: 'Place, manner, voicing: the three-word description.' } }, { icon: GraduationCap, t: { it: 'Produci', en: 'Produce' }, d: { it: 'Articolatore attivo, bersaglio e flusso d\'aria per ogni fono.', en: 'Active articulator, target and airflow for each sound.' } }, { icon: Move, t: { it: 'Confronta', en: 'Compare' }, d: { it: 'RP vs General American: flap, rotacismo, L scura, yod.', en: 'RP vs General American: flap, rhoticity, dark L, yod.' } }].map((o) => (
              <div key={L(o.t)} className="rounded-2xl border border-cyan-500/15 bg-slate-900/50 p-5 text-left transition-all duration-300 hover:-translate-y-1 hover:border-orange-400/40">
                <o.icon size={22} className="text-orange-400" />
                <div className="mt-3 text-sm font-black uppercase tracking-wider text-white">{L(o.t)}</div>
                <p className="mt-1 text-sm leading-relaxed text-slate-400">{L(o.d)}</p>
              </div>
            ))}
          </Reveal>
        </section>

        <section className="py-10">
          <Head kicker={T('Riferimento · Due viste', 'Reference · Two views')} title={T('Prima la tabella, poi la sezione', 'First the chart, then the section')} sub={T('La tabella IPA incrocia luogo e modo; la sezione sagittale mostra dove si trovano i luoghi nel tratto vocale. Tocca una consonante per aprirne la scheda.', 'The IPA chart crosses place and manner; the sagittal section shows where the places are located in the vocal tract. Tap a consonant to open its card.')} />
          <Reveal className="mx-auto mb-6 flex w-fit gap-2 rounded-full border border-cyan-500/20 bg-slate-900/60 p-1">
            <button data-testid="ref-toggle-grid" onClick={() => setView('grid')} className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[11px] font-bold uppercase tracking-widest transition-all ${view === 'grid' ? 'bg-orange-500 text-slate-950' : 'text-cyan-200 hover:text-white'}`}><Table2 size={14} /> {T('Tabella IPA', 'IPA Chart')}</button>
            <button data-testid="ref-toggle-head" onClick={() => setView('head')} className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[11px] font-bold uppercase tracking-widest transition-all ${view === 'head' ? 'bg-orange-500 text-slate-950' : 'text-cyan-200 hover:text-white'}`}><ScanFace size={14} /> {T('Sezione sagittale', 'Sagittal section')}</button>
          </Reveal>
          <Reveal className="rounded-3xl border border-cyan-500/15 bg-slate-900/40 p-4 sm:p-6">
            {view === 'grid' ? <ConsonantGrid onPick={jumpTo} /> : (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-[1fr_1fr] items-center">
                <div className="mx-auto aspect-[17/20] w-full max-w-sm"><SagittalHead labels testid="ref-head" /></div>
                <ol className="space-y-2 text-sm text-slate-300">
                  {T(
                    <>
                      {['Labbra · bilabiali', 'Labbro + denti · labiodentali', 'Denti · dentali', 'Cresta alveolare · alveolari', 'Dietro la cresta · postalveolari', 'Palato duro · palatali', 'Velo · velari', 'Glottide · glottidali'].map((x, i) => <li key={x} className="flex gap-3"><span className="font-mono text-orange-300">{i + 1}</span>{x}</li>)}
                    </>,
                    <>
                      {['Lips · bilabials', 'Lip + teeth · labiodentals', 'Teeth · dentals', 'Alveolar ridge · alveolars', 'Behind ridge · post-alveolars', 'Hard palate · palatals', 'Velum · velars', 'Glottis · glottals'].map((x, i) => <li key={x} className="flex gap-3"><span className="font-mono text-orange-300">{i + 1}</span>{x}</li>)}
                    </>
                  )}
                </ol>
              </div>
            )}
          </Reveal>
          <Reveal className="mx-auto mt-4 flex max-w-3xl items-start gap-3 rounded-2xl border border-orange-400/20 bg-orange-500/[0.05] p-4 text-sm text-slate-300">
            <BookOpen size={18} className="mt-0.5 shrink-0 text-orange-400" />
            <p>{T(<>Descrivi sempre una consonante in tre parole, <strong className="text-white">sonorità · luogo · modo</strong>: /d/ = <em>sonora alveolare occlusiva</em>. È la stessa logica della tabella IPA ufficiale.</>, <>Always describe a consonant in three words, <strong className="text-white">voicing · place · manner</strong>: /d/ = <em>voiced alveolar plosive</em>. It's the same logic as the official IPA chart.</>)}</p>
          </Reveal>
        </section>

        <section className="py-12">
          <Head kicker={T('Il metodo', 'The method')} title={T('Le dimensioni che classificano una consonante', 'The dimensions that classify a consonant')} sub={T("Di' la classificazione prima della parola chiave.", 'Say the classification before the key word.')} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {DIMS.map((o, i) => (
              <Reveal key={L(o.t)} delay={i * 70}>
                <div className="group h-full rounded-2xl border border-cyan-500/15 bg-slate-900/50 p-6 transition-all duration-300 hover:border-cyan-400/50 hover:bg-slate-900/80">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-300 transition-colors group-hover:bg-orange-500/15 group-hover:text-orange-300"><o.icon size={20} /></div>
                  <div className="mt-4 text-lg font-black text-white">{L(o.t)}</div>
                  <p className="mt-1 text-sm leading-relaxed text-slate-400">{L(o.d)}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        <PlaceSection onJump={jumpTo} />
        <MannerSection onJump={jumpTo} />
        <VoicingSection />

        <section className="py-8" id="ct-cards">
          <Reveal className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <Kicker>{T('RP · Il sistema completo', 'RP · The complete system')}</Kicker>
              <h2 className="text-3xl font-black tracking-tight sm:text-4xl"><span className="bg-gradient-to-r from-orange-400 to-amber-300 bg-clip-text text-transparent">24</span> {T('consonanti', 'consonants')}</h2>
            </div>
            <button onClick={() => setOpen(allOpen ? {} : Object.fromEntries(CONS.map((c) => [c.id, true])))} data-testid="ct-toggle-all"
              className="rounded-full border border-cyan-500/30 bg-slate-900/60 px-4 py-2 text-[11px] font-bold uppercase tracking-widest text-cyan-200 transition-colors hover:border-orange-400 hover:text-orange-200">{allOpen ? T('Comprimi tutto', 'Collapse all') : T('Espandi tutto', 'Expand all')}</button>
          </Reveal>
          {MANNER_ORDER.map((m) => (
            <div key={m} className="mb-8">
              <div className="mb-3 text-[11px] font-bold uppercase tracking-[0.3em] text-slate-500">{L(mannerOf(m).label)}</div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {CONS.filter((c) => c.manner === m).map((c) => <Reveal key={c.id}><ConsonantCard c={c} open={!!open[c.id]} onToggle={() => toggle(c.id)} /></Reveal>)}
              </div>
            </div>
          ))}
        </section>

        <GASection />
        <ContrastTable />
        <Quiz />

        <section className="py-12">
          <Reveal className="relative overflow-hidden rounded-3xl border border-orange-400/30 bg-gradient-to-br from-slate-900 to-slate-950 p-10 text-center">
            <Sparkles className="mx-auto mb-4 text-orange-400" size={28} />
            <h2 className="text-2xl font-black tracking-tight sm:text-3xl">{T('Dove, come, con quanta voce: ogni giorno', 'Where, how, with how much voice: every day')}</h2>
            <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
              <button onClick={() => document.getElementById('ct-place')?.scrollIntoView({ behavior: 'smooth' })} data-testid="ct-back-to-place"
                className="inline-flex items-center gap-2 rounded-full bg-orange-500 px-8 py-4 text-sm font-bold uppercase tracking-wider text-slate-950 shadow-[0_0_32px_rgba(251,146,60,0.55)] transition-all duration-300 hover:scale-105 hover:bg-orange-400"><Flag size={18} /> {T('Torna ai luoghi', 'Back to places')}</button>
              <Link to="/lezioni/vocali-rp-us" data-testid="ct-vowels-cta" className="inline-flex items-center gap-2 rounded-full border border-cyan-400/40 bg-slate-900/80 px-7 py-4 text-sm font-bold uppercase tracking-wider text-cyan-100 transition-all duration-300 hover:scale-105 hover:border-orange-400">{T('Lezione sulle vocali', 'Vowel lesson')} <ArrowRight size={18} /></Link>
              <Link to="/scopri-il-tuo-livello" data-testid="ct-level-test-link" className="inline-flex items-center gap-2 rounded-full border border-cyan-400/40 bg-slate-900/80 px-7 py-4 text-sm font-bold uppercase tracking-wider text-cyan-100 transition-all duration-300 hover:scale-105 hover:border-orange-400">{T('Fai il test di pronuncia', 'Take the pronunciation test')} <ArrowRight size={18} /></Link>
            </div>
          </Reveal>
        </section>
      </main>
    </div>
  );
}
