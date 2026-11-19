import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Link2, Scissors, Shuffle, Combine, Feather, Sparkles, Headphones, BookOpen } from 'lucide-react';
import { usePageMeta } from '../hooks/usePageMeta';
import { useT, useL, LangToggle } from '../lib/lessonI18n';
import { STYLES, Reveal, Kicker, Head } from './consonantTour/ui';
import { FAMILIES, PHENOMENA, IPA_FONT } from './connectedSpeech/data';
import { PhenomenonSection } from './connectedSpeech/Phenomenon';
import { Quiz, FindThePoint, RecordCompare } from './connectedSpeech/Exercises';
import { Summary, PRINT_CSS } from './connectedSpeech/Summary';

const ICONS = { linking: Link2, elision: Scissors, assimilation: Shuffle, juncture: Combine, reduction: Feather };
const go = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

const Hero = () => {
  const T = useT();
  return (
    <section className="pt-16 pb-12 text-center sm:pt-24">
      <Reveal>
        <Kicker>{T('RP · Fonetica della frase', 'RP · Phonetics of the phrase')}</Kicker>
        <h1 className="mx-auto max-w-4xl font-black leading-[1.05] tracking-tight">
          <span className="block text-2xl text-slate-300 sm:text-3xl lg:text-4xl">Connected Speech</span>
          <span className="mt-2 block bg-gradient-to-r from-orange-400 via-amber-300 to-orange-400 bg-clip-text text-4xl text-transparent sm:text-5xl lg:text-6xl">{T('Le parole non viaggiano da sole.', 'Words never travel alone.')}</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-base font-semibold text-white sm:text-lg">{T('Nel parlato spontaneo i confini di parola si dissolvono: suoni che si legano, cadono, si trasformano. Undici processi, regole precise, esempi in RP con la voce di riferimento della libreria.', 'In natural speech word boundaries dissolve: sounds link, drop and change. Eleven processes, precise rules, RP examples voiced by the library\'s reference speaker.')}</p>
        <button onClick={() => go('cs-map')} className="mt-8 inline-flex items-center gap-2 rounded-full bg-orange-500 px-7 py-3.5 text-sm font-bold uppercase tracking-wider text-slate-950 transition-transform hover:scale-105" data-testid="cs-start">{T('Inizia', 'Start')} <ArrowRight size={16} /></button>
      </Reveal>
    </section>
  );
};

const Intro = () => {
  const T = useT();
  return (
    <section className="py-10">
      <Head kicker={T('Il principio', 'The principle')} title={T('Forma di citazione e forma connessa', 'Citation form and connected form')} />
      <Reveal className="mx-auto grid max-w-4xl gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-cyan-500/15 bg-slate-900/50 p-6 text-sm leading-relaxed text-slate-300">
          {T(<>Il dizionario trascrive ogni parola <strong className="text-white">isolata</strong> (forma di citazione). Nella frase, l'inglese è <strong className="text-white">a isocronia accentuale</strong>: gli accenti cadono a intervalli percepiti come regolari e le sillabe intermedie si comprimono. La compressione produce i processi di questa lezione.</>, <>The dictionary transcribes each word <strong className="text-white">in isolation</strong> (citation form). In the phrase, English is <strong className="text-white">stress-timed</strong>: stresses fall at perceptually regular intervals and the syllables in between are compressed. That compression produces the processes in this lesson.</>)}
        </div>
        <div className="flex gap-3 rounded-2xl border border-orange-400/20 bg-orange-500/[0.05] p-6 text-sm leading-relaxed text-slate-300">
          <BookOpen size={18} className="mt-0.5 shrink-0 text-orange-400" />
          <p>{T(<>Ogni esempio ha due ascolti: <strong className="text-white">Separato</strong> (parola per parola) e <strong className="text-white">Collegato</strong> (velocità naturale). Sotto la frase: forma di citazione in grigio, forma connessa in arancione.</>, <>Each example has two recordings: <strong className="text-white">Separate</strong> (word by word) and <strong className="text-white">Connected</strong> (natural speed). Under the phrase: citation form in grey, connected form in orange.</>)}</p>
        </div>
      </Reveal>
    </section>
  );
};

const Map = () => {
  const T = useT();
  const L = useL();
  let n = 0;
  return (
    <section className="py-10" id="cs-map">
      <Head kicker={T('La mappa', 'The map')} title={T('Cinque famiglie, undici processi', 'Five families, eleven processes')} />
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {FAMILIES.map((f, i) => {
          const Icon = ICONS[f.id];
          return (
            <Reveal key={f.id} delay={i * 70}>
              <div className="h-full rounded-2xl border border-cyan-500/15 bg-slate-900/50 p-6" data-testid={`cs-family-${f.id}`}>
                <Icon size={22} className="text-orange-400" />
                <div className="mt-3 text-lg font-black text-white">{L(f.t)}</div>
                <p className="mt-1 text-sm text-slate-400">{L(f.d)}</p>
                <ul className="mt-4 space-y-1.5">
                  {PHENOMENA.filter((p) => p.family === f.id).map((p) => { n += 1; const k = n; return (
                    <li key={p.id}><button onClick={() => go(`cs-${p.id}`)} className="text-left text-sm text-cyan-200 hover:text-orange-300" data-testid={`cs-map-link-${p.id}`}><span className="mr-2 font-mono text-xs text-slate-500">{String(k).padStart(2, '0')}</span>{L(p.t)}</button></li>
                  ); })}
                </ul>
              </div>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
};

export default function ConnectedSpeechPage() {
  const T = useT();
  usePageMeta({ title: T('Connected Speech in RP: linking, elisione, assimilazione — Vocal Fitness®', 'Connected Speech in RP: linking, elision, assimilation — Vocal Fitness®'), canonicalPath: '/lezioni/connected-speech' });
  useEffect(() => { window.scrollTo(0, 0); }, []);
  const ordered = FAMILIES.flatMap((f) => PHENOMENA.filter((p) => p.family === f.id));
  return (
    <div className="relative min-h-screen bg-slate-950 text-white" data-testid="connected-speech-page">
      <style>{STYLES}</style><style>{IPA_FONT}</style><style>{PRINT_CSS}</style>
      <nav className="cs-noprint sticky top-0 z-40 border-b border-cyan-500/15 bg-slate-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link to="/lms" data-testid="cs-back-resources" className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-cyan-300/70 hover:text-orange-300"><ArrowLeft size={14} /> {T('Le mie risorse', 'My resources')}</Link>
          <div className="flex items-center gap-3">
            <button onClick={() => go('cs-quiz')} className="hidden text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-orange-300 sm:inline" data-testid="cs-nav-exercises">{T('Esercizi', 'Exercises')}</button>
            <LangToggle />
          </div>
        </div>
      </nav>
      <main className="relative z-10 mx-auto max-w-6xl px-4 pb-28 sm:px-6">
        <Hero />
        <Intro />
        <Map />
        {ordered.map((p, i) => <PhenomenonSection key={p.id} p={p} n={i + 1} />)}
        <Quiz />
        <FindThePoint />
        <RecordCompare />
        <Summary />
        <section className="cs-noprint py-12">
          <Reveal className="rounded-3xl border border-orange-400/30 bg-gradient-to-br from-slate-900 to-slate-950 p-10 text-center">
            <Sparkles className="mx-auto mb-4 text-orange-400" size={28} />
            <h2 className="text-2xl font-black tracking-tight sm:text-3xl">{T('Ascolta, collega, ripeti', 'Listen, link, repeat')}</h2>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Link to="/lezioni/vocali-rp-us" className="inline-flex items-center gap-2 rounded-full border border-cyan-400/40 px-7 py-4 text-sm font-bold uppercase tracking-wider text-cyan-100 hover:border-orange-400" data-testid="cs-vowels-link"><Headphones size={16} /> {T('Lezione sulle vocali', 'Vowel lesson')}</Link>
              <Link to="/lezioni/consonanti-rp-us" className="inline-flex items-center gap-2 rounded-full border border-cyan-400/40 px-7 py-4 text-sm font-bold uppercase tracking-wider text-cyan-100 hover:border-orange-400" data-testid="cs-consonants-link">{T('Lezione sulle consonanti', 'Consonant lesson')} <ArrowRight size={16} /></Link>
            </div>
          </Reveal>
        </section>
      </main>
    </div>
  );
}
