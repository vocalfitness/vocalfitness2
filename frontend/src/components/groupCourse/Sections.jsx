import React from 'react';
import { ArrowRight, Check, Star, Quote } from 'lucide-react';
import { PORTRAIT, PRICE, FULL_PRICE, PROBLEMS, PILLARS, LIVE_INCLUDES, PORTAL_INCLUDES, AUDIENCE, TESTIMONIALS, COMPARISON } from './copy';

export const SERIF = { fontFamily: "'Fraunces', Georgia, serif" };
export const goOffer = () => document.getElementById('gc-offer')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

export const Kicker = ({ children, light }) => <p className={`text-xs font-bold uppercase tracking-[0.3em] ${light ? 'text-[#F2B880]' : 'text-[#B4471F]'}`}>{children}</p>;
export const H2 = ({ children, light }) => <h2 className={`mt-3 text-3xl leading-tight sm:text-4xl lg:text-5xl ${light ? 'text-[#FBF6EE]' : 'text-[#1E1A16]'}`} style={SERIF}>{children}</h2>;

export const Cta = ({ children, testid, onClick = goOffer }) => (
  <button onClick={onClick} data-testid={testid} className="group inline-flex items-center gap-3 rounded-full bg-[#B4471F] px-8 py-4 text-base font-bold text-white shadow-[0_12px_30px_-10px_rgba(180,71,31,0.7)] transition-[transform,background-color] duration-200 hover:-translate-y-0.5 hover:bg-[#9A3B18]">
    {children} <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
  </button>
);

export const Hero = () => (
  <section className="relative overflow-hidden bg-[#1E1A16] text-[#FBF6EE]" data-testid="gc-hero">
    <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-16 lg:grid-cols-[1.15fr_0.85fr] lg:py-24">
      <div className="gc-rise">
        <span className="inline-block rounded-full border border-[#F2B880]/40 bg-[#F2B880]/10 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.25em] text-[#F2B880]" data-testid="gc-hero-kicker">Offerta riservata · Solo per chi mi segue</span>
        <h1 className="mt-6 text-5xl leading-[1.02] sm:text-6xl lg:text-7xl" style={SERIF}>Sai l'inglese. Ma non lo <em className="text-[#F2B880]">suoni</em>.</h1>
        <p className="mt-6 max-w-xl text-base leading-relaxed text-[#E9DFD2] sm:text-lg">C'è una differenza enorme tra conoscere l'inglese e farlo <i>suonare come l'inglese</i>. Nessuna scuola te l'ha mai insegnata, perché non è grammatica, è <b className="text-white">scienza dei suoni</b>. In 12 lezioni ti porto dentro il mio metodo: fonetica articolatoria, prosodia e biomeccanica vocale. Lo stesso protocollo che uso con dirigenti, atenei e studenti da tutta Europa.</p>
        <div className="mt-8"><Cta testid="gc-hero-cta">Accedi al corso a €{PRICE}</Cta></div>
        <p className="mt-4 text-sm text-[#BFB3A4]">Prezzo pieno €{FULL_PRICE} · Riservato ai follower · Accesso completo al portale incluso</p>
      </div>
      <div className="relative mx-auto w-full max-w-sm gc-rise" style={{ animationDelay: '150ms' }}>
        <div className="absolute -inset-3 rotate-2 rounded-[2rem] bg-[#B4471F]/40" />
        <img src={PORTRAIT} alt="Prof. Steve Dapper" className="relative aspect-[4/5] w-full rounded-[2rem] object-cover object-top" />
      </div>
    </div>
  </section>
);

export const Problem = () => (
  <section className="mx-auto max-w-4xl px-6 py-20" data-testid="gc-problem">
    <H2>Ti riconosci?</H2>
    <ul className="mt-8 space-y-4">
      {PROBLEMS.map((p, i) => <li key={i} className="rounded-2xl border border-[#E4D6C3] bg-white/70 p-5 text-base leading-relaxed text-[#3A332C]">{p}</li>)}
    </ul>
    <p className="mt-8 text-lg leading-relaxed text-[#3A332C]">Non è colpa tua. Nessuno ti ha mai spiegato <i>dove va la lingua</i>, <i>come vibra la voce</i>, <i>perché l'italiano ha 7 vocali e l'inglese britannico ne ha 20.</i> La pronuncia non si impara ascoltando. Si impara <b>capendo la meccanica</b>, e allenandola.</p>
  </section>
);

export const Method = () => (
  <section className="bg-[#F1E6D6] py-20" data-testid="gc-method">
    <div className="mx-auto max-w-6xl px-6">
      <H2>Non un corso d'inglese. Una scienza dei suoni.</H2>
      <p className="mt-6 max-w-3xl text-base leading-relaxed text-[#3A332C] sm:text-lg">Mi chiamo Steve Dapper. Lecturer internazionale di Fonetica Articolatoria Inglese, insegno all'Università eCampus e al CLA, Centro Linguistico di Ateneo dell'Università dell'Insubria, e collaboro col Laboratorio di Fonetica LFSAG dell'Università di Torino. Ho passato anni a studiare <i>fisicamente</i> come si producono i suoni dell'inglese, e ho costruito un metodo, <b>Vocal Fitness®</b>, che tratta la pronuncia come si tratta un muscolo: con la biomeccanica, non con la ripetizione.</p>
      <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {PILLARS.map(([t, d], i) => (
          <div key={t} className="rounded-2xl bg-[#FBF6EE] p-6 shadow-[0_1px_0_#E4D6C3]">
            <span className="text-3xl text-[#B4471F]" style={SERIF}>{String(i + 1).padStart(2, '0')}</span>
            <p className="mt-3 font-bold text-[#1E1A16]">{t}</p>
            <p className="mt-2 text-sm leading-relaxed text-[#5A5047]">{d}</p>
          </div>
        ))}
      </div>
    </div>
  </section>
);

export const Includes = () => (
  <section className="mx-auto max-w-6xl px-6 py-20" data-testid="gc-includes">
    <H2>Cosa include il corso di gruppo</H2>
    <div className="mt-10 grid gap-8 lg:grid-cols-2">
      <ul className="space-y-4">
        {LIVE_INCLUDES.map(([b, t], i) => <li key={i} className="flex gap-3 text-base leading-relaxed text-[#3A332C]"><Check className="mt-1 h-5 w-5 shrink-0 text-[#B4471F]" /><span>{b}{t}</span></li>)}
      </ul>
      <div className="rounded-3xl bg-[#1E1A16] p-8 text-[#FBF6EE]">
        <p className="text-lg leading-relaxed">E in più, <b className="text-[#F2B880]">accesso completo a tutto il portale Vocal Fitness</b> per tutta la durata del corso:</p>
        <ul className="mt-6 space-y-4">
          {PORTAL_INCLUDES.map(([t, d]) => <li key={t} className="border-l-2 border-[#F2B880]/60 pl-4"><b>{t}</b> <span className="text-[#D9CDBF]">{d}</span></li>)}
        </ul>
        <p className="mt-6 text-sm text-[#BFB3A4]">Da solo, l'accesso al portale è un abbonamento. Qui è <b className="text-white">incluso.</b></p>
      </div>
    </div>
  </section>
);

export const Audience = () => (
  <section className="bg-[#F1E6D6] py-20" data-testid="gc-audience">
    <div className="mx-auto max-w-6xl px-6">
      <H2>Per chi è questo corso</H2>
      <div className="mt-10 grid gap-5 md:grid-cols-3">
        {AUDIENCE.map(([t, d]) => <div key={t} className="rounded-2xl bg-[#FBF6EE] p-6"><p className="text-xl text-[#1E1A16]" style={SERIF}>{t}</p><p className="mt-3 text-sm leading-relaxed text-[#5A5047]">{d}</p></div>)}
      </div>
      <p className="mt-10 max-w-3xl text-lg leading-relaxed text-[#3A332C]">Un solo filo ti unisce a tutti loro: <i>sai l'inglese, ma non lo suoni ancora come vorresti.</i> È esattamente ciò che risolviamo.</p>
    </div>
  </section>
);

export const Teacher = () => (
  <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-20 md:grid-cols-[0.8fr_1.2fr]" data-testid="gc-teacher">
    <img src={PORTRAIT} alt="Prof. Steve Dapper" className="aspect-[3/4] w-full rounded-[2rem] object-cover object-top" />
    <div>
      <H2>Chi ti guida</H2>
      <p className="mt-6 text-2xl text-[#B4471F]" style={SERIF}>Prof. Steve Dapper</p>
      <p className="mt-4 text-base leading-relaxed text-[#3A332C]">Lecturer internazionale di Fonetica Articolatoria Inglese. Insegna all'Università eCampus e al CLA, Centro Linguistico di Ateneo dell'Università dell'Insubria. Collaboratore scientifico presso il Laboratorio di Fonetica LFSAG dell'Università di Torino. Certified coach in biomeccanica e condizionamento corporeo (Università di Tampa, Florida). Fondatore del metodo Vocal Fitness®.</p>
      <p className="mt-4 text-base leading-relaxed text-[#3A332C]">Ho insegnato a dirigenti di multinazionali, atenei e centinaia di persone che, come te, sapevano l'inglese ma volevano <i>suonarlo davvero.</i></p>
    </div>
  </section>
);

export const Testimonials = () => (
  <section className="bg-[#1E1A16] py-20" data-testid="gc-testimonials">
    <div className="mx-auto max-w-6xl px-6">
      <Kicker light>Voci dal metodo</Kicker>
      <H2 light>Cosa dicono di me</H2>
      <div className="mt-10 grid gap-5 md:grid-cols-2">
        {TESTIMONIALS.map(([q, n, r]) => (
          <figure key={n} className="rounded-2xl border border-white/10 bg-white/[0.04] p-7">
            <Quote className="h-6 w-6 text-[#F2B880]" />
            <blockquote className="mt-3 text-base italic leading-relaxed text-[#E9DFD2]">"{q}"</blockquote>
            <figcaption className="mt-5"><div className="flex gap-0.5 text-[#F2B880]">{[0, 1, 2, 3, 4].map((s) => <Star key={s} className="h-4 w-4 fill-current" />)}</div><p className="mt-2 font-bold text-white">{n}</p><p className="text-sm text-[#BFB3A4]">{r}</p></figcaption>
          </figure>
        ))}
      </div>
    </div>
  </section>
);

export const Comparison = () => (
  <section className="mx-auto max-w-5xl px-6 py-20" data-testid="gc-comparison">
    <div className="overflow-x-auto rounded-3xl border border-[#E4D6C3] bg-white/70">
      <table className="w-full min-w-[560px] text-left text-sm sm:text-base">
        <thead><tr className="border-b border-[#E4D6C3]"><th className="p-5" /><th className="p-5 text-[#B4471F]">Vocal Fitness</th><th className="p-5 text-[#5A5047]">Corso d'inglese tradizionale</th></tr></thead>
        <tbody>{COMPARISON.map(([k, a, b]) => <tr key={k} className="border-b border-[#EFE4D5] last:border-0"><td className="p-5 font-bold text-[#1E1A16]">{k}</td><td className="p-5 text-[#3A332C]">{a}</td><td className="p-5 text-[#7A6E62]">{b}</td></tr>)}</tbody>
      </table>
    </div>
    <p className="mt-8 text-center text-xl text-[#1E1A16]" style={SERIF}>Vocal Fitness non sostituisce il tuo inglese. <b>Lo fa suonare vero.</b></p>
  </section>
);
