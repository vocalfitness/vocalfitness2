import React, { useEffect, useState } from 'react';
import { Check, X, Star, Quote, AudioLines, Mic, BookOpen, Waves, GraduationCap, Plus, Repeat, Smartphone, UserX, Dumbbell, Award, Users, Sparkles, Volume2 } from 'lucide-react';
import { Reveal, Eyebrow, H2, Grad, Cta, GridBg, WaveBars } from '../groupCourse/ui';
import { PORTRAIT, TESTIMONIALS } from '../groupCourse/copy';
import { FOOT_IMG, HOTSPOTS, PROBLEMS, INSIDE, AUDIENCE, VS_APPS } from './copy';

export const goPlans = () => document.getElementById('sub-plans')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
const INSIDE_ICONS = [AudioLines, Mic, BookOpen, Waves, GraduationCap, Plus];
const PROBLEM_ICONS = [Repeat, Smartphone, UserX];
const AUDIENCE_ICONS = [Award, Smartphone, Users];

const LabMock = () => {
  const [a, setA] = useState(0);
  useEffect(() => { const t = setInterval(() => setA((v) => (v + 1) % HOTSPOTS.length), 1800); return () => clearInterval(t); }, []);
  return (
    <a href="/lms/phoneme/u-foot" className="group block overflow-hidden rounded-3xl border border-cyan-500/20 bg-slate-950 shadow-2xl shadow-blue-900/30 transition-transform duration-500 hover:-translate-y-1.5" data-testid="sub-hero-lab-mock" aria-label="Apri la scheda gratuita /ʊ/ FOOT">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
        <div className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-rose-400/70" /><span className="h-2.5 w-2.5 rounded-full bg-amber-300/70" /><span className="h-2.5 w-2.5 rounded-full bg-emerald-400/70" /></div>
        <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-cyan-300">Phonetic Lab · /ʊ/ FOOT</p>
      </div>
      <div className="relative">
        <img src={FOOT_IMG} alt="Scheda fonetica /ʊ/ con hotspot anatomici" className="aspect-video w-full object-cover transition-transform duration-1000 group-hover:scale-105" />
        {HOTSPOTS.map(([label, x, y], i) => (
          <span key={label} className="absolute" style={{ left: `${x}%`, top: `${y}%` }}>
            <span className={`absolute -left-2 -top-2 h-4 w-4 rounded-full ${i === a ? 'bg-cyan-300' : 'bg-cyan-400/60'} ring-2 ring-white/70 transition-colors`} />
            {i === a && <span className="absolute -left-3 -top-3 h-6 w-6 animate-ping rounded-full bg-cyan-300/60" />}
            {i === a && <span className="absolute left-4 -top-3 whitespace-nowrap rounded-md bg-white px-2 py-1 text-[11px] font-semibold text-slate-900 shadow-lg" data-testid="sub-hero-hotspot-label">{label}</span>}
          </span>
        ))}
      </div>
      <div className="flex items-center justify-between gap-4 px-5 py-4">
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-white"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600"><Volume2 className="h-4 w-4" /></span><WaveBars className="text-cyan-300" /></span>
        <span className="rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-300">Scheda gratuita</span>
      </div>
    </a>
  );
};

export const Hero = () => (
  <section className="relative overflow-hidden pt-32 pb-20 lg:pb-28" data-testid="sub-hero">
    <div className="gc-gradient absolute inset-0 bg-gradient-to-br from-slate-50 via-blue-50/50 to-white" />
    <GridBg />
    <div className="absolute top-32 right-10 h-72 w-72 rounded-full bg-blue-400/15 blur-3xl" />
    <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-14 px-6 lg:grid-cols-12 lg:px-8">
      <div className="lg:col-span-6">
        <Reveal from="left">
          <p className="mb-6 flex flex-wrap items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-blue-600" data-testid="sub-hero-kicker"><span className="h-px w-10 bg-blue-600" /> Il Portale Vocal Fitness · Accesso completo</p>
          <h1 className="mb-8 text-4xl font-black leading-[1.05] tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">La pronuncia è un muscolo. <Grad>Allenala ogni giorno.</Grad></h1>
        </Reveal>
        <Reveal from="left" delay={120}>
          <p className="mb-10 max-w-2xl text-lg leading-relaxed text-slate-600 md:text-xl">Un corso ti insegna il metodo. Ma il metodo, se non lo alleni, lo perdi. Il Portale Vocal Fitness è la tua palestra vocale sempre aperta: Phonetic Lab, Vocal Lab, lezioni, connected speech e lectures, per allenare i suoni dell'inglese quando vuoi, al tuo ritmo. A partire da €19 al mese.</p>
        </Reveal>
        <Reveal delay={240}>
          <Cta onClick={goPlans} testid="sub-hero-cta" className="w-full py-5 sm:w-auto">Attiva l'accesso completo</Cta>
          <p className="mt-5 text-xs uppercase tracking-[0.18em] text-slate-500">€19/mese oppure €149/anno (risparmi il 35%) · Disdici quando vuoi</p>
        </Reveal>
      </div>
      <Reveal from="right" delay={200} className="lg:col-span-6"><div className="gc-float"><LabMock /></div></Reveal>
    </div>
  </section>
);

const IconCard = ({ icon: Icon, title, children, testid, big }) => (
  <div className="gc-lift group h-full rounded-2xl border border-slate-200 bg-white p-7 hover:border-blue-400" data-testid={testid}>
    <div className={`mb-5 flex items-center justify-center rounded-xl transition-colors duration-300 ${big ? 'h-12 w-12 bg-gradient-to-br from-blue-500 to-blue-600 shadow-md shadow-blue-500/20 group-hover:scale-110 transition-transform' : 'h-12 w-12 bg-blue-50 group-hover:bg-blue-600'}`}>
      <Icon className={`h-6 w-6 ${big ? 'text-white' : 'text-blue-600 transition-colors duration-300 group-hover:text-white'}`} />
    </div>
    <h3 className="mb-2 text-lg font-bold text-slate-900">{title}</h3>
    <p className="leading-relaxed text-slate-600">{children}</p>
  </div>
);

export const Problem = () => (
  <section className="bg-white py-20 lg:py-28" data-testid="sub-problem">
    <div className="mx-auto max-w-6xl px-6 lg:px-8">
      <Reveal className="mb-12 text-center"><H2>Hai imparato. Ma stai mantenendo?</H2></Reveal>
      <div className="grid gap-6 md:grid-cols-3">
        {PROBLEMS.map(([t, d], i) => <Reveal key={t} delay={i * 120}><IconCard icon={PROBLEM_ICONS[i]} title={t} testid={`sub-problem-${i}`}>{d}</IconCard></Reveal>)}
      </div>
      <Reveal delay={200}><p className="mx-auto mt-12 max-w-3xl rounded-2xl border-l-4 border-blue-600 bg-blue-50/60 p-6 text-lg leading-relaxed text-slate-700">Il problema non è che non puoi. È che ti manca il posto giusto dove allenarti, ogni giorno, con un metodo vero. <b className="text-slate-900">Quel posto ora esiste.</b></p></Reveal>
    </div>
  </section>
);

export const Solution = () => (
  <section className="relative overflow-hidden bg-slate-950 py-20 text-center lg:py-28" data-testid="sub-solution">
    <div className="pointer-events-none absolute inset-0" style={{ backgroundImage: 'linear-gradient(rgba(34,211,238,0.04) 1px, transparent 1px)', backgroundSize: '100% 4px' }} />
    <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-blue-500/20 blur-3xl" />
    <div className="absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-cyan-500/10 blur-3xl" />
    <div className="relative z-10 mx-auto max-w-3xl px-6">
      <Reveal><div className="mb-6 inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-4 py-1.5"><Dumbbell className="h-3.5 w-3.5 text-cyan-300" /><span className="text-[10px] font-bold uppercase tracking-[0.25em] text-cyan-300">Il portale</span></div></Reveal>
      <Reveal delay={80}><H2 light>La tua palestra vocale, <span className="text-cyan-300">sempre aperta.</span></H2></Reveal>
      <Reveal delay={180}><p className="mt-6 text-lg leading-relaxed text-slate-300 md:text-xl">Il Portale Vocal Fitness è il mio metodo, trasformato in uno strumento di allenamento che porti sempre con te. Non lezioni preregistrate da guardare passivamente: strumenti interattivi che ti fanno <i className="text-white">lavorare</i> sui suoni, vedere la tua voce, correggere, ripetere. Allenamento vero, basato sulla scienza della fonetica articolatoria, quando e quanto vuoi.</p></Reveal>
    </div>
  </section>
);

export const Inside = () => (
  <section className="relative overflow-hidden bg-gradient-to-b from-white via-blue-50/40 to-white py-20 lg:py-28" data-testid="sub-inside">
    <div className="absolute top-10 right-1/4 h-96 w-96 rounded-full bg-blue-400/10 blur-3xl" />
    <div className="relative z-10 mx-auto max-w-6xl px-6 lg:px-8">
      <Reveal className="mb-14 text-center"><Eyebrow icon={Sparkles}>Accesso completo</Eyebrow><H2 className="mt-5">Cosa alleni, ogni giorno</H2></Reveal>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {INSIDE.map(([t, d], i) => (
          <Reveal key={t} delay={(i % 3) * 120}>
            <div className="relative h-full">
              <IconCard icon={INSIDE_ICONS[i]} title={t} testid={`sub-inside-${i}`} big>{d}</IconCard>
            </div>
          </Reveal>
        ))}
      </div>
      <Reveal delay={150}><p className="mt-12 text-center text-xl font-bold text-slate-900 md:text-2xl">Tutto questo, aggiornato e in crescita, <Grad>per meno di quanto spendi in caffè in un mese.</Grad></p></Reveal>
    </div>
  </section>
);

export const Audience = () => (
  <section className="bg-white py-20 lg:py-28" data-testid="sub-audience">
    <div className="mx-auto max-w-6xl px-6 lg:px-8">
      <Reveal className="mb-14 text-center"><H2>Fatto per chi fa sul serio</H2></Reveal>
      <div className="grid gap-6 md:grid-cols-3">
        {AUDIENCE.map(([t, d], i) => <Reveal key={t} delay={i * 120}><IconCard icon={AUDIENCE_ICONS[i]} title={t} testid={`sub-audience-${i}`}>{d}</IconCard></Reveal>)}
      </div>
    </div>
  </section>
);

export const VsApps = () => (
  <section className="bg-gradient-to-b from-white via-slate-50 to-white py-20 lg:py-28" data-testid="sub-vs">
    <div className="mx-auto max-w-5xl px-6 lg:px-8">
      <Reveal className="mb-12 text-center"><H2>Non è un'altra app di inglese.</H2></Reveal>
      <Reveal className="hidden md:block">
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-blue-500/5">
          <table className="w-full" data-testid="sub-vs-table">
            <thead><tr className="border-b border-slate-200 bg-gradient-to-r from-slate-50 to-blue-50/60">
              <th className="w-1/4 px-6 py-5" />
              <th className="px-6 py-5 text-left font-black text-blue-700"><span className="flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-600"><Check className="h-4 w-4 text-white" /></span>Portale Vocal Fitness</span></th>
              <th className="px-6 py-5 text-left font-semibold text-slate-500"><span className="flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-200"><X className="h-4 w-4 text-slate-500" /></span>App di inglese (Duolingo, Elsa…)</span></th>
            </tr></thead>
            <tbody>{VS_APPS.map(([k, a, b], i) => (
              <tr key={k} className={`border-b border-slate-100 transition-colors last:border-0 hover:bg-blue-50/40 ${i % 2 ? 'bg-slate-50/30' : ''}`}>
                <td className="px-6 py-5 text-sm font-semibold text-slate-600">{k}</td>
                <td className="px-6 py-5 font-medium text-slate-900"><span className="flex items-start gap-2.5"><Check className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />{a}</span></td>
                <td className="px-6 py-5 text-slate-500"><span className="flex items-start gap-2.5"><X className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" />{b}</span></td>
              </tr>))}
            </tbody>
          </table>
        </div>
      </Reveal>
      <div className="space-y-4 md:hidden">
        {VS_APPS.map(([k, a, b], i) => (
          <Reveal key={k} delay={i * 80}>
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" data-testid={`sub-vs-mobile-${i}`}>
              <p className="border-b border-slate-100 bg-slate-50 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">{k}</p>
              <div className="space-y-3 p-5 text-sm">
                <p className="flex gap-3 text-slate-900"><Check className="h-5 w-5 shrink-0 text-blue-600" /><span><b className="block text-xs uppercase tracking-wider text-blue-700">Portale Vocal Fitness</b>{a}</span></p>
                <p className="flex gap-3 text-slate-500"><X className="h-5 w-5 shrink-0 text-slate-400" /><span><b className="block text-xs uppercase tracking-wider">App di inglese</b>{b}</span></p>
              </div>
            </div>
          </Reveal>
        ))}
      </div>
      <Reveal delay={150}><p className="mt-10 text-center text-xl font-bold text-slate-900 md:text-2xl">Le app ti fanno giocare. <Grad>Vocal Fitness ti fa allenare.</Grad></p></Reveal>
    </div>
  </section>
);

export const Teacher = () => {
  const quotes = TESTIMONIALS.filter(([, n]) => ['Raffaele Gaito', 'Alvin Chea'].includes(n));
  return (
    <section className="bg-white py-20 lg:py-28" data-testid="sub-teacher">
      <div className="mx-auto max-w-6xl px-6 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-3">
          <Reveal from="left"><div className="gc-portrait mx-auto max-w-xs overflow-hidden rounded-3xl border-2 border-white lg:max-w-none"><img src={PORTRAIT} alt="Prof. Steve Dapper" className="aspect-[3/4] w-full object-cover object-top" /></div></Reveal>
          <Reveal from="right" delay={120} className="lg:col-span-2">
            <p className="mb-4 text-xs font-semibold uppercase tracking-[0.25em] text-blue-600">Dietro il portale</p>
            <H2 className="mb-6">Prof. Steve Dapper</H2>
            <p className="mb-4 text-lg leading-relaxed text-slate-600">Lecturer internazionale di Fonetica Articolatoria Inglese. Insegna all'Università eCampus e al CLA, Centro Linguistico di Ateneo dell'Università dell'Insubria. Collaboratore scientifico presso il Laboratorio di Fonetica LFSAG dell'Università di Torino. Fondatore del metodo Vocal Fitness®.</p>
            <p className="text-lg leading-relaxed text-slate-600">Ogni strumento del portale nasce dal mio metodo: <b className="text-slate-900">la stessa fonetica che insegno all'università e ai dirigenti</b>, resa uno strumento che alleni da solo, ogni giorno.</p>
          </Reveal>
        </div>
        <div className="mt-14 grid gap-6 md:grid-cols-2">
          {quotes.map(([q, n, r], i) => (
            <Reveal key={n} delay={i * 140}>
              <figure className="gc-lift relative h-full rounded-2xl border border-slate-200 bg-white p-8 hover:border-blue-400" data-testid={`sub-testimonial-${i}`}>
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
};
