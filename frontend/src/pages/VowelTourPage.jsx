import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Target, Layers, Ruler, Circle, GraduationCap,
  ChevronDown, Check, X, RotateCcw, Play, Sparkles, Move, Flag,
} from 'lucide-react';
import { usePageMeta } from '../hooks/usePageMeta';

/* ----------------------------- Content data ----------------------------- */
// x = arretramento (0 anteriore → 100 posteriore), y = altezza (0 chiusa → 100 aperta)
const POS = {
  'iː': [8, 8], 'ɪ': [24, 22], 'e': [22, 44], 'æ': [26, 82],
  'ʌ': [60, 62], 'ɑː': [82, 90], 'ɒ': [85, 86], 'ɔː': [88, 60],
  'ʊ': [72, 24], 'uː': [90, 10], 'ɜː': [50, 46], 'ə': [52, 46],
  a: [40, 88],
};

const MONO = [
  { id: 'i', ipa: 'iː', key: 'eat', col: 'front', rounded: false, len: 'lunga',
    cls: 'chiusa · anteriore · non arrotondata · lunga',
    art: 'Lingua alta e avanzata, labbra distese, mascella quasi chiusa.',
    err: 'Accorciarla in /ɪ/.', drill: 'eat / it · seat / sit' },
  { id: 'ih', ipa: 'ɪ', key: 'big', col: 'front', rounded: false, len: 'breve',
    cls: 'quasi-chiusa · quasi-anteriore · non arrotondata · breve',
    art: 'Lingua leggermente più bassa e rilassata di /iː/, labbra appena distese.',
    err: 'Tenderla verso /iː/.', drill: 'big / beg · bit / beat' },
  { id: 'e', ipa: 'e', key: 'ten', col: 'front', rounded: false, len: 'breve',
    cls: 'semi-chiusa → media · anteriore · non arrotondata · breve',
    art: 'Lingua avanzata e medio-alta, labbra leggermente distese, mascella semi-aperta.',
    err: 'Collassare verso /ɪ/ o /æ/.', drill: 'pen / pin / pan' },
  { id: 'ae', ipa: 'æ', key: 'map', col: 'front', rounded: false, len: 'breve',
    cls: 'quasi-aperta · anteriore · non arrotondata · breve',
    art: 'Lingua bassa e avanzata, mascella aperta, labbra neutre o appena distese.',
    err: 'Alzarla verso /e/.', drill: 'bat / bet · man / men' },
  { id: 'strut', ipa: 'ʌ', key: 'cup', col: 'central', rounded: false, len: 'breve',
    cls: 'semi-aperta · centro-posteriore · non arrotondata · breve',
    art: 'Lingua medio-bassa e leggermente arretrata, labbra neutre, mascella semi-aperta.',
    err: 'Arrotondarla verso /ʊ/.', drill: 'cup / cap · luck / lock' },
  { id: 'ah', ipa: 'ɑː', key: 'father', col: 'back', rounded: false, len: 'lunga',
    cls: 'aperta · posteriore · non arrotondata · lunga',
    art: 'Lingua bassa e arretrata, mascella larga, labbra neutre.',
    err: 'Accorciarla o aggiungere /r/ rotico.', drill: 'cart / cat · calm / come' },
  { id: 'lot', ipa: 'ɒ', key: 'dog', col: 'back', rounded: true, len: 'breve',
    cls: 'aperta · posteriore · arrotondata · breve',
    art: 'Lingua bassa e posteriore, mascella aperta, labbra leggermente arrotondate.',
    err: 'Non arrotondarla (→ /ɑ/).', drill: 'hot / hut · cot / caught' },
  { id: 'aw', ipa: 'ɔː', key: 'small', col: 'back', rounded: true, len: 'lunga',
    cls: 'semi-aperta · posteriore · arrotondata · lunga',
    art: 'Lingua medio-bassa e posteriore, labbra nettamente arrotondate, mascella semi-aperta.',
    err: 'Dittongarla verso /əʊ/.', drill: 'saw / so · talk / took' },
  { id: 'uh', ipa: 'ʊ', key: 'cook', col: 'back', rounded: true, len: 'breve',
    cls: 'quasi-chiusa · quasi-posteriore · arrotondata · breve',
    art: 'Lingua alta-posteriore ma rilassata, labbra arrotondate morbide.',
    err: 'Allungarla in /uː/.', drill: 'full / fool · look / Luke' },
  { id: 'u', ipa: 'uː', key: 'school', col: 'back', rounded: true, len: 'lunga',
    cls: 'chiusa · posteriore · arrotondata · lunga',
    art: 'Lingua alta e posteriore, labbra strette e arrotondate, mascella quasi chiusa.',
    err: "L'RP moderno spesso la anteriorizza: la mappa mostra il target classico posteriore.",
    drill: 'pool / pull · food / foot' },
  { id: 'er', ipa: 'ɜː', key: 'work', col: 'central', rounded: false, len: 'lunga',
    cls: 'semi-aperta · centrale · non arrotondata · lunga',
    art: 'Lingua centrale e media, labbra neutre, nessun /r/ in RP.',
    err: 'Arrotondare o aggiungere colore rotico.', drill: 'bird / bud · turn / torn' },
  { id: 'schwa', ipa: 'ə', key: 'the', col: 'central', rounded: false, len: 'brevissima',
    cls: 'media · centrale · non arrotondata · brevissima',
    art: 'Lingua rilassata al centro, mascella appena aperta, labbra neutre.',
    err: 'Compare solo in sillabe non accentate: è la vocale più frequente in inglese.',
    drill: 'about · banana · teacher' },
];

const DIPH = [
  { id: 'ei', ipa: 'eɪ', key: 'day', type: 'closing', from: 'e', to: 'ɪ',
    cls: 'scivola da medio-anteriore verso /ɪ/',
    art: 'Parti close-mid anteriore non arrotondata, sali e chiudi leggermente.',
    err: 'Un monottongo puro /eː/.', drill: 'day / dare · late / let' },
  { id: 'ai', ipa: 'aɪ', key: 'wine', type: 'closing', from: 'a', to: 'ɪ',
    cls: 'scivola da aperta verso /ɪ/',
    art: 'Parti aperta centro-anteriore, la mascella si chiude durante il glide, labbra non arrotondate.',
    err: 'Fermarsi a /a/.', drill: 'time / team · right / rate' },
  { id: 'oi', ipa: 'ɔɪ', key: 'boy', type: 'closing', from: 'ɔː', to: 'ɪ',
    cls: 'scivola da posteriore arrotondata verso /ɪ/',
    art: 'Parti aperto-medio posteriore arrotondata, le labbra si distendono mentre la lingua avanza e sale.',
    err: 'Eliminare il glide.', drill: 'toy / tie · coin / corn' },
  { id: 'au', ipa: 'aʊ', key: 'house', type: 'closing', from: 'a', to: 'ʊ',
    cls: 'scivola da aperta verso /ʊ/',
    art: 'Parti aperta centro-anteriore, arrotonda le labbra progressivamente verso /ʊ/.',
    err: 'Una /a/ piatta senza arrotondamento.', drill: 'now / no · down / done' },
  { id: 'ou', ipa: 'əʊ', key: 'old', type: 'closing', from: 'ə', to: 'ʊ',
    cls: 'scivola da mid-centrale verso /ʊ/',
    art: 'Parti mid centrale non arrotondata; arrotonda le labbra mentre la lingua sale e arretra.',
    err: 'Una /oː/ pura (stile US), non un glide.', drill: 'go / gaw · boat / bought' },
  { id: 'ia', ipa: 'ɪə', key: 'beer', type: 'centring', from: 'ɪ', to: 'ə',
    cls: 'glide centripeto da quasi-chiusa anteriore verso schwa',
    art: 'Parti da /ɪ/, rilassa lingua e mascella verso /ə/, labbra verso neutro.',
    err: 'Inserire /r/ o appiattire a /iː/.', drill: 'here / hair · ear / air' },
  { id: 'ea', ipa: 'eə', key: 'hair', type: 'centring', from: 'e', to: 'ə',
    cls: 'glide centripeto da medio-anteriore verso schwa',
    art: 'Parti aperto-medio anteriore, mascella semi-aperta, glide verso /ə/.',
    err: 'Un lungo monottongo /ɛː/ o finale rotico.', drill: 'care / car · there / their' },
  { id: 'ua', ipa: 'ʊə', key: 'sure', type: 'centring', from: 'ʊ', to: 'ə',
    cls: 'glide centripeto da quasi-posteriore arrotondata verso schwa',
    art: 'Parti da /ʊ/ arrotondata; rilassa le labbra a neutro su /ə/.',
    err: 'Molti parlanti RP la sostituiscono con /ɔː/.', drill: 'tour / tore · poor / pour' },
];

const US_CLASS = [
  ['/ɛ/', 'Semi-aperta', 'Anteriore', 'Non arrotondata'],
  ['/o/', 'Semi-chiusa', 'Posteriore', 'Arrotondata'],
  ['/ɑ/', 'Aperta', 'Posteriore', 'Non arrotondata'],
  ['/ʌ/', 'Semi-aperta', 'Posteriore*', 'Non arrotondata'],
  ['/ɔ/', 'Semi-aperta', 'Posteriore', 'Arrotondata'],
  ['/ə/', 'Media', 'Centrale', 'Non arrotondata'],
];

const CONTRASTS = [
  ['lot', '/ɒ/', '/ɑ/'],
  ['go', '/əʊ/', '/oʊ/ — onset più chiuso'],
  ['bath', '/ɑː/', '/æ/'],
  ['work', '/ɜː/', '/ɝ/ — vocale rotica'],
  ['beer · hair · sure', 'dittonghi centripeti', 'finali rotiche con /r/'],
];

const QUIZ = [
  { q: 'Chiusa, posteriore, arrotondata, lunga?', a: 'uː', opts: ['iː', 'uː', 'ɔː', 'ɑː'] },
  { q: 'Aperta, anteriore, non arrotondata?', a: 'æ', opts: ['æ', 'e', 'ʌ', 'ɒ'] },
  { q: 'Media, centrale, non arrotondata, breve?', a: 'ə', opts: ['ɜː', 'ʌ', 'ə', 'ɪ'] },
  { q: 'Semi-aperta, posteriore, arrotondata, lunga?', a: 'ɔː', opts: ['ɔː', 'ɒ', 'uː', 'ɑː'] },
];

const COL_LABEL = { front: 'Anteriore', central: 'Centrale', back: 'Posteriore' };

/* ----------------------------- Small helpers ----------------------------- */
const Reveal = ({ children, className = '', delay = 0 }) => {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect(); } },
      { threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`vt-reveal ${shown ? 'vt-in' : ''} ${className}`} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
};

const Kicker = ({ children }) => (
  <p className="text-[11px] uppercase tracking-[0.3em] text-orange-400 font-bold mb-4">{children}</p>
);

/* ------------------------- Interactive vowel quad ------------------------- */
const QUAD = 'M12,8 L88,8 L74,92 L26,92 Z';

function VowelQuad({ points = [], glide = null, replayKey = 0 }) {
  // glide = { from:[x,y], to:[x,y] }; animate a dot along it.
  const [dot, setDot] = useState(glide ? glide.from : null);
  useEffect(() => {
    if (!glide) return;
    setDot(glide.from);
    const t = setTimeout(() => setDot(glide.to), 60);
    return () => clearTimeout(t);
  }, [glide, replayKey]);

  return (
    <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
      <path d={QUAD} fill="rgba(34,211,238,0.04)" stroke="rgba(34,211,238,0.25)" strokeWidth="0.6" />
      {/* light guide rows */}
      {[8, 36, 64, 92].map((y) => (
        <line key={y} x1="12" y1={y} x2="88" y2={y} stroke="rgba(148,163,184,0.10)" strokeWidth="0.3" />
      ))}
      {points.map((p) => (
        <g key={p.ipa}>
          <circle cx={p.x} cy={p.y} r="2.2" fill={p.rounded ? 'rgba(251,146,60,0.9)' : 'rgba(34,211,238,0.9)'} />
          <text x={p.x} y={p.y - 3.5} fontSize="4.5" textAnchor="middle" fill="#e2e8f0" style={{ fontWeight: 700 }}>{p.ipa}</text>
        </g>
      ))}
      {glide && (
        <>
          <line x1={glide.from[0]} y1={glide.from[1]} x2={glide.to[0]} y2={glide.to[1]}
            stroke="rgba(251,146,60,0.45)" strokeWidth="0.9" strokeDasharray="2 2" />
          <circle cx={glide.from[0]} cy={glide.from[1]} r="2" fill="rgba(34,211,238,0.9)" />
          <circle cx={glide.to[0]} cy={glide.to[1]} r="2.6" fill="none" stroke="rgba(251,146,60,0.9)" strokeWidth="0.8" />
          {dot && (
            <circle cx={dot[0]} cy={dot[1]} r="2.8" fill="#fb923c"
              style={{ transition: 'cx 1.3s cubic-bezier(.4,0,.2,1), cy 1.3s cubic-bezier(.4,0,.2,1)', filter: 'drop-shadow(0 0 4px rgba(251,146,60,0.9))' }} />
          )}
        </>
      )}
    </svg>
  );
}

/* ------------------------------- Vowel card ------------------------------- */
function VowelCard({ v, open, onToggle }) {
  return (
    <div
      id={`rp-${v.id}`}
      data-testid={`vowel-card-${v.id}`}
      className={`scroll-mt-24 rounded-2xl border transition-all duration-300 ${open ? 'border-orange-400/60 bg-slate-900/80 shadow-[0_0_34px_-12px_rgba(251,146,60,0.5)]' : 'border-cyan-500/15 bg-slate-900/50 hover:border-cyan-400/40'}`}
    >
      <button onClick={onToggle} className="flex w-full items-center gap-4 px-5 py-4 text-left">
        <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-2xl font-black ${v.rounded ? 'bg-orange-500/15 text-orange-300' : 'bg-cyan-500/15 text-cyan-200'}`}>
          {v.ipa}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-bold text-white">{v.key}</span>
          <span className="block truncate text-xs uppercase tracking-wider text-slate-400">{v.cls}</span>
        </span>
        <ChevronDown size={18} className={`shrink-0 text-slate-400 transition-transform duration-300 ${open ? 'rotate-180 text-orange-300' : ''}`} />
      </button>
      <div className={`grid transition-all duration-300 ${open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
        <div className="overflow-hidden">
          <div className="space-y-4 px-5 pb-5 pt-1">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300/70">Articolazione</div>
              <p className="mt-1 text-sm leading-relaxed text-slate-200">{v.art}</p>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-orange-300/80">Errore comune</div>
              <p className="mt-1 text-sm leading-relaxed text-slate-300">{v.err}</p>
            </div>
            <div className="rounded-xl border border-cyan-500/20 bg-slate-950/50 px-4 py-3">
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Drill · coppie minime</div>
              <p className="mt-1 font-mono text-base text-cyan-100">{v.drill}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* --------------------------------- Page ---------------------------------- */
export default function VowelTourPage() {
  usePageMeta({ title: 'Vocali RP e US: un tour segmentale — Vocal Fitness®', canonicalPath: '/lezioni/vocali-rp-us' });

  const [open, setOpen] = useState({}); // id -> bool
  const toggle = (id) => setOpen((o) => ({ ...o, [id]: !o[id] }));
  const jumpTo = useCallback((id) => {
    setOpen((o) => ({ ...o, [id]: true }));
    requestAnimationFrame(() => {
      const el = document.getElementById(`rp-${id}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }, []);

  const [selDiph, setSelDiph] = useState(DIPH[0]);
  const [replay, setReplay] = useState(0);

  const [answers, setAnswers] = useState({}); // qi -> opt
  const score = QUIZ.reduce((s, q, i) => s + (answers[i] === q.a ? 1 : 0), 0);
  const answeredAll = Object.keys(answers).length === QUIZ.length;

  const monoPoints = MONO.map((v) => ({ ipa: v.ipa, x: POS[v.ipa][0], y: POS[v.ipa][1], rounded: v.rounded }));
  const glide = { from: POS[selDiph.from], to: POS[selDiph.to] };

  return (
    <div className="relative min-h-screen bg-slate-950 text-white">
      <style>{`
        .vt-reveal{opacity:0;transform:translateY(22px);transition:opacity .7s ease,transform .7s cubic-bezier(.2,.7,.2,1)}
        .vt-reveal.vt-in{opacity:1;transform:none}
        @media (prefers-reduced-motion: reduce){.vt-reveal{opacity:1;transform:none;transition:none}}
      `}</style>

      {/* grid background */}
      <div className="pointer-events-none fixed inset-0 z-0 opacity-[0.5]" style={{
        backgroundImage: 'linear-gradient(rgba(34,211,238,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,0.5) 1px, transparent 1px)',
        backgroundSize: '44px 44px', maskImage: 'radial-gradient(ellipse at 50% 0%, black 25%, transparent 75%)',
        WebkitMaskImage: 'radial-gradient(ellipse at 50% 0%, black 25%, transparent 75%)',
      }} />

      {/* top bar */}
      <nav className="sticky top-0 z-40 border-b border-cyan-500/15 bg-slate-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link to="/" data-testid="vt-home-link" className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-cyan-300/70 transition-colors hover:text-orange-300">
            <ArrowLeft size={14} /> Vocal Fitness®
          </Link>
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Lezione · Fonetica articolatoria</span>
        </div>
      </nav>

      <main className="relative z-10 mx-auto max-w-6xl px-4 pb-28 sm:px-6">
        {/* ============================= HERO ============================= */}
        <section className="pt-16 pb-14 text-center sm:pt-24">
          <Reveal>
            <Kicker>RP · Un tour segmentale</Kicker>
            <h1 className="mx-auto max-w-4xl font-black leading-[1.05] tracking-tight">
              <span className="block text-2xl text-slate-300 sm:text-3xl lg:text-4xl">Vocali RP e US</span>
              <span className="mt-2 block bg-gradient-to-r from-orange-400 via-amber-300 to-orange-400 bg-clip-text text-4xl text-transparent sm:text-5xl lg:text-6xl">
                Posiziona la lingua. Modella le labbra. Senti il contrasto.
              </span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base font-semibold text-white sm:text-lg">
              I target tradizionali dell'RP, a confronto con l'inglese nordamericano.
            </p>
          </Reveal>
          <Reveal delay={120} className="mx-auto mt-10 grid max-w-3xl gap-4 sm:grid-cols-3">
            {[
              { icon: Target, t: 'Classifica', d: 'Ogni vocale per altezza, arretramento, arrotondamento e durata.' },
              { icon: GraduationCap, t: 'Produci', d: 'Descrivi la postura di lingua, labbra e mascella per ogni fono RP.' },
              { icon: Move, t: 'Confronta', d: 'Nomina i contrasti chiave tra RP e US.' },
            ].map((o) => (
              <div key={o.t} className="rounded-2xl border border-cyan-500/15 bg-slate-900/50 p-5 text-left transition-all duration-300 hover:-translate-y-1 hover:border-orange-400/40">
                <o.icon size={22} className="text-orange-400" />
                <div className="mt-3 text-sm font-black uppercase tracking-wider text-white">{o.t}</div>
                <p className="mt-1 text-sm leading-relaxed text-slate-400">{o.d}</p>
              </div>
            ))}
          </Reveal>
        </section>

        {/* ===================== FOUR QUESTIONS ===================== */}
        <section className="py-14">
          <Reveal className="mb-10 text-center">
            <Kicker>Il metodo</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">Quattro domande classificano ogni vocale</h2>
            <p className="mx-auto mt-3 max-w-2xl text-slate-400">Di' la classificazione prima di dire la parola chiave.</p>
          </Reveal>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: Ruler, t: 'Altezza', d: 'Quanto la lingua è vicina al palato.' },
              { icon: Move, t: 'Arretramento', d: 'Parte anteriore, centrale o posteriore della lingua.' },
              { icon: Circle, t: 'Arrotondamento', d: 'Labbra arrotondate o distese.' },
              { icon: Layers, t: 'Durata', d: 'Lunga (ː), breve o con glide.' },
            ].map((o, i) => (
              <Reveal key={o.t} delay={i * 90}>
                <div className="group h-full rounded-2xl border border-cyan-500/15 bg-slate-900/50 p-6 transition-all duration-300 hover:border-cyan-400/50 hover:bg-slate-900/80">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-300 transition-colors group-hover:bg-orange-500/15 group-hover:text-orange-300">
                    <o.icon size={20} />
                  </div>
                  <div className="mt-4 text-lg font-black text-white">{o.t}</div>
                  <p className="mt-1 text-sm leading-relaxed text-slate-400">{o.d}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ===================== RP MAP (HUB) ===================== */}
        <section className="py-14">
          <Reveal className="mb-8 text-center">
            <Kicker>La mappa RP</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">Tocca un fono per saltarci dentro</h2>
            <p className="mx-auto mt-3 max-w-2xl text-slate-400">Da chiusa a aperta · da anteriore a posteriore. <span className="text-cyan-300">●</span> non arrotondata · <span className="text-orange-300">●</span> arrotondata.</p>
          </Reveal>
          <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
            {/* interactive quad */}
            <Reveal className="rounded-3xl border border-cyan-500/15 bg-slate-900/40 p-5">
              <div className="mx-auto aspect-[4/3] w-full max-w-md">
                <VowelQuad points={monoPoints} />
              </div>
              <p className="mt-3 text-center text-xs uppercase tracking-widest text-slate-500">Schema della posizione linguale (non la bocca)</p>
            </Reveal>
            {/* chips */}
            <Reveal delay={120} className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-3">
              {MONO.map((v) => (
                <button
                  key={v.id}
                  data-testid={`vowel-map-chip-${v.id}`}
                  onClick={() => jumpTo(v.id)}
                  className={`group flex flex-col items-center justify-center rounded-xl border px-2 py-3 transition-all duration-200 hover:-translate-y-0.5 ${v.rounded ? 'border-orange-500/20 bg-orange-500/5 hover:border-orange-400/60' : 'border-cyan-500/20 bg-cyan-500/5 hover:border-cyan-400/60'}`}
                >
                  <span className={`text-xl font-black ${v.rounded ? 'text-orange-300' : 'text-cyan-200'}`}>{v.ipa}</span>
                  <span className="mt-0.5 text-[11px] font-semibold text-slate-400 group-hover:text-white">{v.key}</span>
                </button>
              ))}
            </Reveal>
          </div>
        </section>

        {/* ===================== MONOPHTHONGS ===================== */}
        <section className="py-10">
          <Reveal className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <Kicker>RP · Target stabili</Kicker>
              <h2 className="text-3xl font-black tracking-tight sm:text-4xl">
                <span className="bg-gradient-to-r from-orange-400 to-amber-300 bg-clip-text text-transparent">12</span> monottonghi
              </h2>
              <p className="mt-2 max-w-xl text-slate-400">Mantieni una sola qualità vocalica per tutta la sillaba.</p>
            </div>
            <button
              onClick={() => setOpen(MONO.every((v) => open[v.id]) ? {} : Object.fromEntries(MONO.map((v) => [v.id, true])))}
              data-testid="vt-toggle-all-mono"
              className="rounded-full border border-cyan-500/30 bg-slate-900/60 px-4 py-2 text-[11px] font-bold uppercase tracking-widest text-cyan-200 transition-colors hover:border-orange-400 hover:text-orange-200"
            >
              {MONO.every((v) => open[v.id]) ? 'Comprimi tutto' : 'Espandi tutto'}
            </button>
          </Reveal>
          {['front', 'central', 'back'].map((col) => (
            <div key={col} className="mb-8">
              <div className="mb-3 text-[11px] font-bold uppercase tracking-[0.3em] text-slate-500">{COL_LABEL[col]}</div>
              <div className="grid gap-3 md:grid-cols-2">
                {MONO.filter((v) => v.col === col).map((v) => (
                  <Reveal key={v.id}><VowelCard v={v} open={!!open[v.id]} onToggle={() => toggle(v.id)} /></Reveal>
                ))}
              </div>
            </div>
          ))}
        </section>

        {/* ===================== DIPHTHONGS ===================== */}
        <section className="py-14">
          <Reveal className="mb-8 text-center">
            <Kicker>RP · Target in movimento</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">
              <span className="bg-gradient-to-r from-orange-400 to-amber-300 bg-clip-text text-transparent">8</span> dittonghi che scivolano
            </h2>
            <p className="mx-auto mt-3 max-w-2xl text-slate-400">Una sillaba, qualità vocalica che cambia. Tocca un dittongo e guarda il glide.</p>
          </Reveal>
          <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
            {/* chips + detail */}
            <Reveal className="order-2 lg:order-1">
              <div className="mb-4 flex flex-wrap gap-2">
                {DIPH.map((d) => (
                  <button
                    key={d.id}
                    data-testid={`diph-chip-${d.id}`}
                    onClick={() => { setSelDiph(d); setReplay((r) => r + 1); }}
                    className={`rounded-full border px-3.5 py-2 text-sm font-black transition-all duration-200 ${selDiph.id === d.id ? 'border-orange-400 bg-orange-500/20 text-orange-200' : 'border-cyan-500/25 bg-slate-900/60 text-cyan-200 hover:border-cyan-400/60'}`}
                  >
                    {d.ipa}
                  </button>
                ))}
              </div>
              <div data-testid="diph-detail" className="rounded-2xl border border-orange-400/40 bg-slate-900/70 p-6">
                <div className="flex items-center gap-4">
                  <span className="text-4xl font-black text-orange-300">{selDiph.ipa}</span>
                  <div>
                    <div className="text-lg font-bold text-white">{selDiph.key}</div>
                    <div className="text-[11px] font-bold uppercase tracking-widest text-cyan-300/70">
                      {selDiph.from} → {selDiph.to} · {selDiph.type === 'closing' ? 'chiudente' : 'centripeto'}
                    </div>
                  </div>
                  <button onClick={() => setReplay((r) => r + 1)} data-testid="diph-replay"
                    className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 px-3 py-1.5 text-[11px] font-bold uppercase tracking-widest text-cyan-200 transition-colors hover:border-orange-400 hover:text-orange-200">
                    <RotateCcw size={13} /> Rivedi
                  </button>
                </div>
                <p className="mt-4 text-sm font-semibold text-slate-200">{selDiph.cls}</p>
                <div className="mt-4">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300/70">Articolazione</div>
                  <p className="mt-1 text-sm leading-relaxed text-slate-300">{selDiph.art}</p>
                </div>
                <div className="mt-3">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-orange-300/80">Errore comune</div>
                  <p className="mt-1 text-sm leading-relaxed text-slate-300">{selDiph.err}</p>
                </div>
                <div className="mt-4 rounded-xl border border-cyan-500/20 bg-slate-950/50 px-4 py-3">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Drill</div>
                  <p className="mt-1 font-mono text-base text-cyan-100">{selDiph.drill}</p>
                </div>
              </div>
            </Reveal>
            {/* animated quad */}
            <Reveal delay={100} className="order-1 rounded-3xl border border-cyan-500/15 bg-slate-900/40 p-5 lg:order-2">
              <div className="mx-auto aspect-[4/3] w-full max-w-md">
                <VowelQuad glide={glide} replayKey={replay} />
              </div>
              <p className="mt-3 text-center text-xs uppercase tracking-widest text-slate-500">
                <span className="text-cyan-300">●</span> inizio → <span className="text-orange-300">○</span> target · il primo elemento è il più lungo
              </p>
            </Reveal>
          </div>
        </section>

        {/* ===================== US COMPARISON ===================== */}
        <section className="py-14">
          <Reveal className="mb-8 text-center">
            <Kicker>Inglese nordamericano · Confronto</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">Le vocali US sulla carta IPA</h2>
            <p className="mx-auto mt-3 max-w-2xl text-slate-400">Stesso spazio articolatorio. Target d'accento diversi.</p>
          </Reveal>
          <div className="grid gap-6 lg:grid-cols-2">
            <Reveal className="overflow-hidden rounded-2xl border border-cyan-500/15 bg-slate-900/50">
              <div className="border-b border-cyan-500/15 px-5 py-3 text-[11px] font-bold uppercase tracking-widest text-cyan-300/70">Classificazione US · stesse 4 domande</div>
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="text-[10px] uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-2 font-bold">Fono</th><th className="px-3 py-2 font-bold">Altezza</th><th className="px-3 py-2 font-bold">Arretr.</th><th className="px-3 py-2 font-bold">Arroton.</th>
                  </tr>
                </thead>
                <tbody>
                  {US_CLASS.map((r) => (
                    <tr key={r[0]} className="border-t border-slate-800/80">
                      <td className="px-5 py-2.5 font-mono text-base text-orange-200">{r[0]}</td>
                      <td className="px-3 py-2.5 text-slate-300">{r[1]}</td>
                      <td className="px-3 py-2.5 text-slate-300">{r[2]}</td>
                      <td className="px-3 py-2.5 text-slate-300">{r[3]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="px-5 py-3 text-xs text-slate-500">*Il simbolo /ʌ/ è posteriore; nella STRUT US è spesso centrale.</div>
            </Reveal>
            <Reveal delay={100} className="overflow-hidden rounded-2xl border border-orange-400/25 bg-slate-900/50">
              <div className="border-b border-orange-400/20 px-5 py-3 text-[11px] font-bold uppercase tracking-widest text-orange-300/80">5 contrasti RP → US da sentire e produrre</div>
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="text-[10px] uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-2 font-bold">Parola</th><th className="px-3 py-2 font-bold">RP</th><th className="px-3 py-2 font-bold">US</th>
                  </tr>
                </thead>
                <tbody>
                  {CONTRASTS.map((r) => (
                    <tr key={r[0]} className="border-t border-slate-800/80">
                      <td className="px-5 py-2.5 font-semibold text-white">{r[0]}</td>
                      <td className="px-3 py-2.5 font-mono text-cyan-200">{r[1]}</td>
                      <td className="px-3 py-2.5 font-mono text-orange-200">{r[2]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="px-5 py-3 text-xs text-slate-500">Pronuncia ogni parola due volte, cambiando solo il target d'accento.</div>
            </Reveal>
          </div>
        </section>

        {/* ===================== QUIZ ===================== */}
        <section className="py-14">
          <Reveal className="mb-8 text-center">
            <Kicker>Metti alla prova</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">Quiz: nomina quella vocale</h2>
            <p className="mx-auto mt-3 max-w-2xl text-slate-400">Impegnati in una risposta prima di controllare.</p>
          </Reveal>
          <div className="grid gap-4 md:grid-cols-2">
            {QUIZ.map((q, qi) => {
              const picked = answers[qi];
              return (
                <Reveal key={qi} delay={qi * 70}>
                  <div data-testid={`quiz-q-${qi}`} className="h-full rounded-2xl border border-cyan-500/15 bg-slate-900/50 p-5">
                    <div className="flex items-start gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-orange-500/15 text-sm font-black text-orange-300">{qi + 1}</span>
                      <p className="pt-1 text-base font-semibold text-white">{q.q}</p>
                    </div>
                    <div className="mt-4 grid grid-cols-4 gap-2">
                      {q.opts.map((o, oi) => {
                        const isPicked = picked === o;
                        const isCorrect = o === q.a;
                        let cls = 'border-cyan-500/25 bg-slate-950/40 text-cyan-100 hover:border-cyan-400/60';
                        if (picked) {
                          if (isCorrect) cls = 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200';
                          else if (isPicked) cls = 'border-red-400/70 bg-red-500/15 text-red-200';
                          else cls = 'border-slate-700/60 bg-slate-950/30 text-slate-500';
                        }
                        return (
                          <button
                            key={o}
                            data-testid={`quiz-${qi}-opt-${oi}`}
                            disabled={!!picked}
                            onClick={() => setAnswers((a) => ({ ...a, [qi]: o }))}
                            className={`relative flex items-center justify-center rounded-xl border py-2.5 font-mono text-lg transition-all duration-200 ${cls}`}
                          >
                            {o}
                            {picked && isCorrect && <Check size={13} className="absolute right-1 top-1 text-emerald-300" />}
                            {picked && isPicked && !isCorrect && <X size={13} className="absolute right-1 top-1 text-red-300" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </Reveal>
              );
            })}
          </div>
          {/* score bar */}
          <Reveal className="mt-8 flex flex-col items-center gap-4 rounded-2xl border border-cyan-500/15 bg-slate-900/60 p-6 text-center">
            <div className="text-sm font-bold uppercase tracking-widest text-slate-400">Punteggio</div>
            <div data-testid="quiz-score" className="text-5xl font-black">
              <span className="bg-gradient-to-r from-orange-400 to-amber-300 bg-clip-text text-transparent">{score}</span>
              <span className="text-slate-600"> / {QUIZ.length}</span>
            </div>
            {answeredAll && (
              <p className="text-sm text-slate-300" data-testid="quiz-result-msg">
                {score === QUIZ.length ? 'Perfetto! Classifichi come un fonetista. 🎯' : 'Buon inizio — rivedi i foni e riprova.'}
              </p>
            )}
            {Object.keys(answers).length > 0 && (
              <button onClick={() => setAnswers({})} data-testid="quiz-reset"
                className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 px-5 py-2.5 text-[11px] font-bold uppercase tracking-widest text-cyan-200 transition-colors hover:border-orange-400 hover:text-orange-200">
                <RotateCcw size={14} /> Ricomincia
              </button>
            )}
          </Reveal>
        </section>

        {/* ===================== CLOSING CTA ===================== */}
        <section className="py-14">
          <Reveal className="relative overflow-hidden rounded-3xl border border-orange-400/30 bg-gradient-to-br from-slate-900 to-slate-950 p-10 text-center">
            <Sparkles className="mx-auto mb-4 text-orange-400" size={28} />
            <h2 className="text-2xl font-black tracking-tight sm:text-3xl">Torna alla mappa e allenati ogni giorno</h2>
            <div className="mx-auto mt-8 grid max-w-3xl gap-4 sm:grid-cols-3">
              {[
                ['01', 'Classifica', 'Classifica prima di pronunciare.'],
                ['02', 'Senti e verifica', 'Senti lingua e labbra, poi controlla con specchio e registrazione.'],
                ['03', 'Rivedi', 'Torna alla mappa per allenare qualsiasi fono.'],
              ].map((s) => (
                <div key={s[0]} className="rounded-2xl border border-cyan-500/15 bg-slate-900/60 p-5 text-left">
                  <div className="text-2xl font-black text-orange-300/80">{s[0]}</div>
                  <div className="mt-1 text-sm font-black uppercase tracking-wider text-white">{s[1]}</div>
                  <p className="mt-1 text-sm text-slate-400">{s[2]}</p>
                </div>
              ))}
            </div>
            <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
              <button onClick={() => document.getElementById('rp-i')?.scrollIntoView({ behavior: 'smooth' })} data-testid="vt-back-to-map"
                className="inline-flex items-center gap-2 rounded-full bg-orange-500 px-8 py-4 text-sm font-bold uppercase tracking-wider text-slate-950 shadow-[0_0_32px_rgba(251,146,60,0.55)] transition-all duration-300 hover:scale-105 hover:bg-orange-400">
                <Flag size={18} /> Torna ai foni
              </button>
              <Link to="/scopri-il-tuo-livello" data-testid="vt-level-test-link"
                className="inline-flex items-center gap-2 rounded-full border border-cyan-400/40 bg-slate-900/80 px-7 py-4 text-sm font-bold uppercase tracking-wider text-cyan-100 transition-all duration-300 hover:scale-105 hover:border-orange-400">
                Fai il test di pronuncia <ArrowRight size={18} />
              </Link>
            </div>
          </Reveal>
        </section>
      </main>
    </div>
  );
}
