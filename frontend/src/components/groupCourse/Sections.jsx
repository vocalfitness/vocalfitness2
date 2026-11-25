import React, { useEffect, useState } from 'react';
import {
  Check, X, Star, Quote, Microscope, Music, Dumbbell, Wind, AudioWaveform, Link2,
  Briefcase, GraduationCap, Languages, Mic2, RotateCcw, Smartphone, Video, Users, Award, FlaskConical,
} from 'lucide-react';
import { PORTRAIT, PRICE, FULL_PRICE, PROBLEMS, PILLARS, LIVE_INCLUDES, PORTAL_INCLUDES, AUDIENCE, TESTIMONIALS, COMPARISON } from './copy';
import { Reveal, Eyebrow, H2, Grad, Cta, GridBg, WaveBars } from './ui';

const PILLAR_ICONS = [Microscope, Music, Dumbbell, Wind, AudioWaveform, Link2];
const PROBLEM_ICONS = [Mic2, RotateCcw, Smartphone];
const AUDIENCE_ICONS = [Briefcase, GraduationCap, Languages];

export const Hero = () => {
  const [y, setY] = useState(0);
  useEffect(() => {
    const on = () => setY(window.scrollY);
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <section className="relative flex min-h-[92vh] items-center overflow-hidden pt-28 pb-20" data-testid="gc-hero">
      <div className="absolute inset-0 bg-gradient-to-br from-slate-50 via-blue-50/50 to-white gc-gradient" />
      <GridBg />
      <div className="absolute top-32 right-10 h-72 w-72 rounded-full bg-blue-400/15 blur-3xl" style={{ transform: `translateY(${y * 0.12}px)` }} />
      <div className="absolute bottom-10 left-10 h-56 w-56 rounded-full bg-blue-300/15 blur-3xl" style={{ transform: `translateY(${y * -0.16}px)` }} />
      <div className="relative z-10 mx-auto grid w-full max-w-7xl items-center gap-14 px-6 lg:grid-cols-12 lg:px-8">
        <div className="lg:col-span-7">
          <Reveal from="left">
            <p className="mb-6 flex flex-wrap items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-blue-600" data-testid="gc-hero-kicker">
              <span className="h-px w-10 bg-blue-600" /> Offerta riservata · Solo per chi mi segue <WaveBars />
            </p>
            <h1 className="mb-8 text-4xl font-black leading-[1.05] tracking-tight text-slate-900 sm:text-5xl lg:text-6xl xl:text-7xl">
              Sai l'inglese. <span className="block">Ma non lo <Grad>suoni</Grad>.</span>
            </h1>
          </Reveal>
          <Reveal from="left" delay={120}>
            <p className="mb-10 max-w-2xl text-lg leading-relaxed text-slate-600 md:text-xl">C'è una differenza enorme tra conoscere l'inglese e farlo <i>suonare come l'inglese</i>. Nessuna scuola te l'ha mai insegnata, perché non è grammatica, è <b className="text-slate-900">scienza dei suoni</b>. In 12 lezioni ti porto dentro il mio metodo: fonetica articolatoria, prosodia e biomeccanica vocale. Lo stesso protocollo che uso con dirigenti, atenei e studenti da tutta Europa.</p>
          </Reveal>
          <Reveal delay={260}>
            <Cta testid="gc-hero-cta" className="w-full py-5 sm:w-auto">Accedi al corso a €{PRICE}</Cta>
            <p className="mt-5 text-xs uppercase tracking-[0.18em] text-slate-500">Prezzo pieno <s>€{FULL_PRICE}</s> · Riservato ai follower · Accesso completo al portale incluso</p>
          </Reveal>
        </div>
        <Reveal from="right" delay={200} className="lg:col-span-5">
          <div className="relative mx-auto max-w-sm lg:max-w-none">
            <div className="gc-portrait overflow-hidden rounded-3xl border-4 border-white bg-white">
              <img src={PORTRAIT} alt="Prof. Steve Dapper" className="aspect-[4/5] w-full object-cover object-top lg:aspect-auto lg:h-[520px]" data-testid="gc-hero-portrait" />
            </div>
            <div className="absolute -top-5 -right-3 z-20 rounded-2xl border border-slate-100 bg-white p-4 shadow-2xl sm:-right-5" data-testid="gc-hero-price-badge">
              <p className="text-[10px] uppercase tracking-widest text-slate-400 line-through">€{FULL_PRICE}</p>
              <p className="text-3xl font-black text-blue-600">€{PRICE}</p>
              <p className="mt-0.5 text-[10px] uppercase tracking-widest text-slate-500">Prezzo social</p>
            </div>
            <div className="gc-float absolute -bottom-5 -left-3 z-20 flex items-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-blue-700 px-5 py-3 text-xs font-semibold text-white shadow-2xl sm:-left-5">
              <Video className="h-4 w-4" /> 12 lezioni dal vivo · 60 min
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
};

export const Problem = () => (
  <section className="bg-white py-20 lg:py-28" data-testid="gc-problem">
    <div className="mx-auto max-w-5xl px-6 lg:px-8">
      <Reveal className="mb-12 text-center"><H2>Ti riconosci?</H2></Reveal>
      <div className="grid gap-5 md:grid-cols-3">
        {PROBLEMS.map((p, i) => {
          const Icon = PROBLEM_ICONS[i];
          return (
            <Reveal key={i} delay={i * 120}>
              <div className="gc-lift group h-full rounded-2xl border border-slate-200 bg-white p-7 hover:border-blue-400" data-testid={`gc-problem-${i}`}>
                <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 transition-colors duration-300 group-hover:bg-blue-600">
                  <Icon className="h-6 w-6 text-blue-600 transition-colors duration-300 group-hover:text-white" />
                </div>
                <p className="leading-relaxed text-slate-600">{p}</p>
              </div>
            </Reveal>
          );
        })}
      </div>
      <Reveal delay={200}>
        <p className="mx-auto mt-12 max-w-3xl rounded-2xl border-l-4 border-blue-600 bg-blue-50/60 p-6 text-lg leading-relaxed text-slate-700">Non è colpa tua. Nessuno ti ha mai spiegato <i>dove va la lingua</i>, <i>come vibra la voce</i>, <i>perché l'italiano ha 7 vocali e l'inglese britannico ne ha 20.</i> La pronuncia non si impara ascoltando. Si impara <b className="text-slate-900">capendo la meccanica</b>, e allenandola.</p>
      </Reveal>
    </div>
  </section>
);

export const Method = () => (
  <section className="relative overflow-hidden bg-gradient-to-b from-white via-blue-50/40 to-white py-20 lg:py-28" data-testid="gc-method">
    <div className="absolute top-0 left-1/4 h-96 w-96 rounded-full bg-blue-400/10 blur-3xl" />
    <div className="relative z-10 mx-auto max-w-6xl px-6 lg:px-8">
      <Reveal className="mx-auto mb-14 max-w-3xl text-center">
        <Eyebrow icon={FlaskConical}>Metodo Vocal Fitness®</Eyebrow>
        <H2 className="mt-5 mb-6">Non un corso d'inglese. <Grad>Una scienza dei suoni.</Grad></H2>
        <p className="text-lg leading-relaxed text-slate-600">Mi chiamo Steve Dapper. Lecturer internazionale di Fonetica Articolatoria Inglese, insegno all'Università eCampus e al CLA, Centro Linguistico di Ateneo dell'Università dell'Insubria, e collaboro col Laboratorio di Fonetica LFSAG dell'Università di Torino. Ho passato anni a studiare <i>fisicamente</i> come si producono i suoni dell'inglese, e ho costruito un metodo, <b className="text-slate-900">Vocal Fitness®</b>, che tratta la pronuncia come si tratta un muscolo: con la biomeccanica, non con la ripetizione.</p>
      </Reveal>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {PILLARS.map(([t, d], i) => {
          const Icon = PILLAR_ICONS[i];
          return (
            <Reveal key={t} delay={(i % 3) * 120}>
              <div className="gc-lift group relative h-full overflow-hidden rounded-2xl border border-slate-200 bg-white p-7 hover:border-blue-400" data-testid={`gc-pillar-${i}`}>
                <span className="absolute top-5 right-6 text-4xl font-black text-slate-100 transition-colors duration-500 group-hover:text-blue-100">{String(i + 1).padStart(2, '0')}</span>
                <div className="relative mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 shadow-md shadow-blue-500/20 transition-transform duration-500 group-hover:rotate-3 group-hover:scale-110">
                  <Icon className="h-6 w-6 text-white" />
                </div>
                <h3 className="relative mb-2 text-lg font-bold text-slate-900">{t}</h3>
                <p className="relative text-sm leading-relaxed text-slate-600">{d}</p>
                <span className="absolute bottom-0 left-0 h-1 w-0 bg-gradient-to-r from-blue-500 to-blue-700 transition-[width] duration-500 group-hover:w-full" />
              </div>
            </Reveal>
          );
        })}
      </div>
    </div>
  </section>
);

export const Includes = () => (
  <section className="bg-white py-20 lg:py-28" data-testid="gc-includes">
    <div className="mx-auto max-w-6xl px-6 lg:px-8">
      <Reveal className="mb-14 text-center"><Eyebrow icon={Users}>Corso di gruppo</Eyebrow><H2 className="mt-5">Cosa include il corso di gruppo</H2></Reveal>
      <div className="grid items-stretch gap-8 lg:grid-cols-2">
        <div className="space-y-3">
          {LIVE_INCLUDES.map(([b, t], i) => (
            <Reveal key={i} from="left" delay={i * 90}>
              <div className="flex gap-4 rounded-xl border border-blue-100 bg-blue-50/50 px-5 py-4 transition-colors duration-300 hover:border-blue-300 hover:bg-blue-50" data-testid={`gc-include-${i}`}>
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600"><Check className="h-4 w-4 text-white" /></span>
                <span className="leading-relaxed text-slate-700">{b}{t}</span>
              </div>
            </Reveal>
          ))}
        </div>
        <Reveal from="right" delay={150}>
          <div className="relative h-full overflow-hidden rounded-3xl border border-cyan-500/20 bg-slate-950 p-8 text-white shadow-2xl shadow-blue-900/20" data-testid="gc-portal-box">
            <div className="pointer-events-none absolute inset-0" style={{ backgroundImage: 'linear-gradient(rgba(34,211,238,0.05) 1px, transparent 1px)', backgroundSize: '100% 4px' }} />
            <div className="absolute -top-24 -right-24 h-72 w-72 rounded-full bg-cyan-500/15 blur-3xl" />
            <div className="relative">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1.5">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-400" />
                <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-cyan-300">Portale Vocal Fitness</p>
              </div>
              <p className="text-lg leading-relaxed text-slate-100">E in più, <b className="text-cyan-300">accesso completo a tutto il portale Vocal Fitness</b> per tutta la durata del corso:</p>
              <ul className="mt-6 space-y-3">
                {PORTAL_INCLUDES.map(([t, d]) => (
                  <li key={t} className="rounded-xl border border-white/10 bg-white/[0.03] p-4 transition-colors duration-300 hover:border-cyan-400/40 hover:bg-white/[0.06]"><b className="text-white">{t}</b> <span className="text-cyan-100/70">{d}</span></li>
                ))}
              </ul>
              <p className="mt-6 text-sm text-cyan-100/70">Da solo, l'accesso al portale è un abbonamento. Qui è <b className="text-white">incluso.</b></p>
            </div>
          </div>
        </Reveal>
      </div>
    </div>
  </section>
);

export const Audience = () => (
  <section className="bg-gradient-to-b from-white via-blue-50/40 to-white py-20 lg:py-28" data-testid="gc-audience">
    <div className="mx-auto max-w-6xl px-6 lg:px-8">
      <Reveal className="mb-14 text-center"><H2>Per chi è questo corso</H2></Reveal>
      <div className="grid gap-6 md:grid-cols-3">
        {AUDIENCE.map(([t, d], i) => {
          const Icon = AUDIENCE_ICONS[i];
          return (
            <Reveal key={t} delay={i * 120}>
              <div className="gc-lift group h-full rounded-2xl border border-slate-200 bg-white p-8 hover:border-blue-400" data-testid={`gc-audience-${i}`}>
                <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 transition-colors duration-300 group-hover:bg-blue-600">
                  <Icon className="h-7 w-7 text-blue-600 transition-colors duration-300 group-hover:text-white" />
                </div>
                <h3 className="mb-2 text-xl font-bold text-slate-900">{t}</h3>
                <p className="leading-relaxed text-slate-600">{d}</p>
              </div>
            </Reveal>
          );
        })}
      </div>
      <Reveal delay={150}><p className="mx-auto mt-12 max-w-3xl text-center text-lg leading-relaxed text-slate-600">Un solo filo ti unisce a tutti loro: <i className="text-slate-900">sai l'inglese, ma non lo suoni ancora come vorresti.</i> È esattamente ciò che risolviamo.</p></Reveal>
    </div>
  </section>
);

export const Teacher = () => (
  <section className="bg-white py-20 lg:py-28" data-testid="gc-teacher">
    <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 lg:grid-cols-3 lg:px-8">
      <Reveal from="left" className="lg:col-span-1">
        <div className="gc-portrait mx-auto max-w-xs overflow-hidden rounded-3xl border-2 border-white lg:max-w-none">
          <img src={PORTRAIT} alt="Prof. Steve Dapper" className="aspect-[3/4] w-full object-cover object-top" data-testid="gc-teacher-portrait" />
        </div>
      </Reveal>
      <Reveal from="right" delay={120} className="lg:col-span-2">
        <p className="mb-4 text-xs font-semibold uppercase tracking-[0.25em] text-blue-600">Chi ti guida</p>
        <H2 className="mb-6">Prof. Steve Dapper</H2>
        <p className="mb-4 text-lg leading-relaxed text-slate-600">Lecturer internazionale di Fonetica Articolatoria Inglese. Insegna all'Università eCampus e al CLA, Centro Linguistico di Ateneo dell'Università dell'Insubria. Collaboratore scientifico presso il Laboratorio di Fonetica LFSAG dell'Università di Torino. Certified coach in biomeccanica e condizionamento corporeo (Università di Tampa, Florida). Fondatore del metodo Vocal Fitness®.</p>
        <p className="mb-7 text-lg leading-relaxed text-slate-600">Ho insegnato a dirigenti di multinazionali, atenei e centinaia di persone che, come te, sapevano l'inglese ma volevano <i className="text-slate-900">suonarlo davvero.</i></p>
        <div className="flex flex-wrap gap-2">
          {['Università eCampus', "CLA · Università dell'Insubria", 'LFSAG · Università di Torino', 'University of Tampa'].map((c) => (
            <span key={c} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-1.5 text-sm text-slate-600 transition-colors duration-300 hover:border-blue-500 hover:text-blue-700"><Award className="h-3.5 w-3.5 text-blue-600" />{c}</span>
          ))}
        </div>
      </Reveal>
    </div>
  </section>
);

export const Testimonials = () => (
  <section className="relative overflow-hidden bg-gradient-to-b from-white via-slate-50 to-white py-20 lg:py-28" data-testid="gc-testimonials">
    <GridBg opacity={0.03} color="15,23,42" size={56} />
    <div className="relative z-10 mx-auto max-w-6xl px-6 lg:px-8">
      <Reveal className="mb-14 text-center"><Eyebrow icon={Star}>Voci dal metodo</Eyebrow><H2 className="mt-5">Cosa dicono di me</H2></Reveal>
      <div className="grid gap-6 md:grid-cols-2">
        {TESTIMONIALS.map(([q, n, r], i) => (
          <Reveal key={n} delay={(i % 2) * 140}>
            <figure className="gc-lift relative h-full rounded-2xl border border-slate-200 bg-white p-8 hover:border-blue-400" data-testid={`gc-testimonial-${i}`}>
              <Quote className="absolute top-6 right-6 h-10 w-10 text-blue-100" />
              <div className="flex gap-0.5 text-blue-600">{[0, 1, 2, 3, 4].map((s) => <Star key={s} className="h-4 w-4 fill-current" />)}</div>
              <blockquote className="mt-4 leading-relaxed text-slate-700">"{q}"</blockquote>
              <figcaption className="mt-6 flex items-center gap-3 border-t border-slate-100 pt-5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-sm font-bold text-white">{n.split(' ').map((w) => w[0]).join('')}</span>
                <span><span className="block font-bold text-slate-900">{n}</span><span className="text-sm text-slate-500">{r}</span></span>
              </figcaption>
            </figure>
          </Reveal>
        ))}
      </div>
    </div>
  </section>
);

export const Comparison = () => (
  <section className="bg-white py-20 lg:py-28" data-testid="gc-comparison">
    <div className="mx-auto max-w-5xl px-6 lg:px-8">
      <Reveal className="hidden md:block">
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-blue-500/5">
          <table className="w-full" data-testid="gc-comparison-table">
            <thead>
              <tr className="border-b border-slate-200 bg-gradient-to-r from-slate-50 to-blue-50/60">
                <th className="w-1/4 px-6 py-5" />
                <th className="px-6 py-5 text-left text-base font-black text-blue-700"><span className="flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-600"><Check className="h-4 w-4 text-white" /></span>Vocal Fitness</span></th>
                <th className="px-6 py-5 text-left text-base font-semibold text-slate-500"><span className="flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-200"><X className="h-4 w-4 text-slate-500" /></span>Corso d'inglese tradizionale</span></th>
              </tr>
            </thead>
            <tbody>
              {COMPARISON.map(([k, a, b], i) => (
                <tr key={k} className={`border-b border-slate-100 transition-colors last:border-0 hover:bg-blue-50/40 ${i % 2 ? 'bg-slate-50/30' : 'bg-white'}`}>
                  <td className="px-6 py-5 text-sm font-semibold text-slate-600">{k}</td>
                  <td className="px-6 py-5 font-medium text-slate-900"><span className="flex items-start gap-2.5"><Check className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" /><span>{a}</span></span></td>
                  <td className="px-6 py-5 text-slate-500"><span className="flex items-start gap-2.5"><X className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" /><span>{b}</span></span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Reveal>
      <div className="space-y-4 md:hidden">
        {COMPARISON.map(([k, a, b], i) => (
          <Reveal key={k} delay={i * 80}>
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" data-testid={`gc-comparison-mobile-${i}`}>
              <p className="border-b border-slate-100 bg-slate-50 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">{k}</p>
              <div className="space-y-3 p-5 text-sm">
                <p className="flex gap-3 text-slate-900"><Check className="h-5 w-5 shrink-0 text-blue-600" /><span><b className="block text-xs uppercase tracking-wider text-blue-700">Vocal Fitness</b>{a}</span></p>
                <p className="flex gap-3 text-slate-500 opacity-80"><X className="h-5 w-5 shrink-0 text-slate-400" /><span><b className="block text-xs uppercase tracking-wider">Corso d'inglese tradizionale</b>{b}</span></p>
              </div>
            </div>
          </Reveal>
        ))}
      </div>
      <Reveal delay={150}><p className="mt-10 text-center text-xl font-bold text-slate-900 md:text-2xl">Vocal Fitness non sostituisce il tuo inglese. <Grad>Lo fa suonare vero.</Grad></p></Reveal>
    </div>
  </section>
);
