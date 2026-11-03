import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Target, Layers, Ruler, Circle, GraduationCap,
  ChevronDown, Check, X, RotateCcw, Sparkles, Move, Flag, Gauge,
  LayoutGrid, Triangle, BookOpen,
} from 'lucide-react';
import { usePageMeta } from '../hooks/usePageMeta';

/* reference charts (immagini ufficiali Vocal Fitness) */
const CHART_SIMPLE = 'https://customer-assets-4nw71qhi.emergentagent.net/job_3466f891-9364-4da2-b820-b9fab48b4f44/artifacts/2e96fb89b040a843_vowel_chart_vf_mono_diph_sounds.webp';
const CHART_TRAPEZOID = 'https://customer-assets-4nw71qhi.emergentagent.net/job_3466f891-9364-4da2-b820-b9fab48b4f44/artifacts/a7e49cf3727329db_Vowel_Position.webp';

// x = arretramento (0 anteriore → 100 posteriore), y = altezza (0 chiusa → 100 aperta)
const POS = {
  'iː': [8, 8], 'ɪ': [24, 22], 'e': [22, 44], 'æ': [26, 82], 'ʌ': [60, 62],
  'ɑː': [82, 90], 'ɒ': [85, 86], 'ɔː': [88, 60], 'ʊ': [72, 24], 'uː': [90, 10],
  'ɜː': [50, 46], 'ə': [52, 46], a: [40, 88],
  // General American
  i: [8, 8], u: [90, 12], 'ɛ': [22, 58], 'ɑ': [80, 90], 'ɔ': [88, 62],
  o: [88, 42], 'ɝ': [52, 52], 'ɚ': [56, 54],
};

const COL_LABEL = { front: 'Anteriore', central: 'Centrale', back: 'Posteriore' };

/* ------------------------------- RP data ------------------------------- */
const MONO = [
  { id: 'i', ipa: 'iː', key: 'eat', col: 'front', rounded: false, len: 'lunga', open3: 'Chiusa', tense: 'Tesa',
    cls: 'chiusa · anteriore · non arrotondata · lunga · tesa',
    art: 'Lingua alta e avanzata, labbra distese, mascella quasi chiusa, muscolatura in tensione.',
    err: 'Accorciarla e rilassarla in /ɪ/.', drill: 'eat / it · seat / sit' },
  { id: 'ih', ipa: 'ɪ', key: 'big', col: 'front', rounded: false, len: 'breve', open3: 'Chiusa', tense: 'Lassa',
    cls: 'quasi-chiusa · quasi-anteriore · non arrotondata · breve · lassa',
    art: 'Più bassa e rilassata di /iː/: lingua leggermente ritratta, labbra appena distese.',
    err: 'Tenderla verso /iː/.', drill: 'big / beg · bit / beat' },
  { id: 'e', ipa: 'e', key: 'ten', col: 'front', rounded: false, len: 'breve', open3: 'Semi-aperta', tense: 'Lassa',
    cls: 'semi-aperta · anteriore · non arrotondata · breve · lassa',
    art: 'Lingua avanzata e medio-alta, labbra leggermente distese, mascella semi-aperta.',
    err: 'Collassare verso /ɪ/ o /æ/.', drill: 'pen / pin / pan' },
  { id: 'ae', ipa: 'æ', key: 'map', col: 'front', rounded: false, len: 'breve', open3: 'Aperta', tense: 'Lassa',
    cls: 'aperta · anteriore · non arrotondata · breve · lassa',
    art: 'Lingua bassa e avanzata, mascella aperta, labbra neutre.',
    err: 'Alzarla verso /e/.', drill: 'bat / bet · man / men' },
  { id: 'strut', ipa: 'ʌ', key: 'cup', col: 'central', rounded: false, len: 'breve', open3: 'Aperta', tense: 'Lassa',
    cls: 'aperta · centro-posteriore · non arrotondata · breve · lassa',
    art: 'Lingua medio-bassa e leggermente arretrata, labbra neutre, mascella semi-aperta.',
    err: 'Arrotondarla verso /ʊ/.', drill: 'cup / cap · luck / lock' },
  { id: 'ah', ipa: 'ɑː', key: 'father', col: 'back', rounded: false, len: 'lunga', open3: 'Aperta', tense: 'Tesa',
    cls: 'aperta · posteriore · non arrotondata · lunga · tesa',
    art: 'Lingua bassa e arretrata, mascella larga, labbra neutre, suono teso e sostenuto.',
    err: 'Accorciarla o aggiungere /r/ rotico.', drill: 'cart / cat · calm / come' },
  { id: 'lot', ipa: 'ɒ', key: 'dog', col: 'back', rounded: true, len: 'breve', open3: 'Aperta', tense: 'Lassa',
    cls: 'aperta · posteriore · arrotondata · breve · lassa',
    art: 'Lingua bassa e posteriore, mascella aperta, labbra leggermente arrotondate.',
    err: 'Non arrotondarla (→ /ɑ/ US).', drill: 'hot / hut · cot / caught' },
  { id: 'aw', ipa: 'ɔː', key: 'small', col: 'back', rounded: true, len: 'lunga', open3: 'Semi-aperta', tense: 'Tesa',
    cls: 'semi-aperta · posteriore · arrotondata · lunga · tesa',
    art: 'Lingua medio-bassa e posteriore, labbra nettamente arrotondate e protruse.',
    err: 'Dittongarla verso /əʊ/.', drill: 'saw / so · talk / took' },
  { id: 'uh', ipa: 'ʊ', key: 'cook', col: 'back', rounded: true, len: 'breve', open3: 'Chiusa', tense: 'Lassa',
    cls: 'quasi-chiusa · quasi-posteriore · arrotondata · breve · lassa',
    art: 'Lingua alta-posteriore ma rilassata, labbra arrotondate morbide.',
    err: 'Allungarla e tenderla in /uː/.', drill: 'full / fool · look / Luke' },
  { id: 'u', ipa: 'uː', key: 'school', col: 'back', rounded: true, len: 'lunga', open3: 'Chiusa', tense: 'Tesa',
    cls: 'chiusa · posteriore · arrotondata · lunga · tesa',
    art: 'Lingua alta e posteriore, labbra strette e arrotondate, tensione marcata.',
    err: "L'RP moderno la anteriorizza: la mappa mostra il target classico posteriore.",
    drill: 'pool / pull · food / foot' },
  { id: 'er', ipa: 'ɜː', key: 'work', col: 'central', rounded: false, len: 'lunga', open3: 'Semi-aperta', tense: 'Tesa',
    cls: 'semi-aperta · centrale · non arrotondata · lunga · tesa',
    art: 'Lingua centrale e media, labbra neutre, NESSUN colore /r/ in RP.',
    err: 'Arrotondare o aggiungere colore rotico (quello è il GA /ɝ/).', drill: 'bird / bud · turn / torn' },
  { id: 'schwa', ipa: 'ə', key: 'the', col: 'central', rounded: false, len: 'brevissima', open3: 'Semi-aperta', tense: 'Lassa',
    cls: 'media · centrale · non arrotondata · brevissima · lassa',
    art: 'Lingua rilassata al centro, mascella appena aperta: la vocale più frequente, solo in sillabe atone.',
    err: 'Pronunciarla piena invece di ridurla.', drill: 'about · banana · teacher' },
];

const DIPH = [
  { id: 'ei', ipa: 'eɪ', key: 'day', type: 'closing', from: 'e', to: 'ɪ', cls: 'scivola da medio-anteriore verso /ɪ/',
    art: 'Parti close-mid anteriore non arrotondata, sali e chiudi leggermente.', err: 'Un monottongo puro /eː/.', drill: 'day / dare · late / let' },
  { id: 'ai', ipa: 'aɪ', key: 'wine', type: 'closing', from: 'a', to: 'ɪ', cls: 'scivola da aperta verso /ɪ/',
    art: 'Parti aperta centro-anteriore, la mascella si chiude durante il glide, labbra non arrotondate.', err: 'Fermarsi a /a/.', drill: 'time / team · right / rate' },
  { id: 'oi', ipa: 'ɔɪ', key: 'boy', type: 'closing', from: 'ɔː', to: 'ɪ', cls: 'scivola da posteriore arrotondata verso /ɪ/',
    art: 'Parti aperto-medio posteriore arrotondata, le labbra si distendono mentre la lingua avanza e sale.', err: 'Eliminare il glide.', drill: 'toy / tie · coin / corn' },
  { id: 'au', ipa: 'aʊ', key: 'house', type: 'closing', from: 'a', to: 'ʊ', cls: 'scivola da aperta verso /ʊ/',
    art: 'Parti aperta centro-anteriore, arrotonda le labbra progressivamente verso /ʊ/.', err: 'Una /a/ piatta senza arrotondamento.', drill: 'now / no · down / done' },
  { id: 'ou', ipa: 'əʊ', key: 'old', type: 'closing', from: 'ə', to: 'ʊ', cls: 'scivola da mid-centrale verso /ʊ/',
    art: 'Parti mid centrale non arrotondata; arrotonda le labbra mentre la lingua sale e arretra.', err: 'Una /oː/ pura stile US, non un glide.', drill: 'go / gaw · boat / bought' },
  { id: 'ia', ipa: 'ɪə', key: 'beer', type: 'centring', from: 'ɪ', to: 'ə', cls: 'glide centripeto da quasi-chiusa anteriore verso schwa',
    art: 'Parti da /ɪ/, rilassa lingua e mascella verso /ə/, labbra verso neutro.', err: 'Inserire /r/ o appiattire a /iː/.', drill: 'here / hair · ear / air' },
  { id: 'ea', ipa: 'eə', key: 'hair', type: 'centring', from: 'e', to: 'ə', cls: 'glide centripeto da medio-anteriore verso schwa',
    art: 'Parti aperto-medio anteriore, mascella semi-aperta, glide verso /ə/.', err: 'Un lungo monottongo /ɛː/ o finale rotico.', drill: 'care / car · there / their' },
  { id: 'ua', ipa: 'ʊə', key: 'sure', type: 'centring', from: 'ʊ', to: 'ə', cls: 'glide centripeto da quasi-posteriore arrotondata verso schwa',
    art: 'Parti da /ʊ/ arrotondata; rilassa le labbra a neutro su /ə/.', err: 'Molti parlanti RP la sostituiscono con /ɔː/.', drill: 'tour / tore · poor / pour' },
];

/* --------------------------- General American --------------------------- */
const GA_MONO = [
  { id: 'ga-i', ipa: 'i', key: 'FLEECE', col: 'front', rounded: false, len: 'tesa', open3: 'Chiusa', tense: 'Tesa',
    cls: 'chiusa · anteriore · non arrotondata · tesa',
    art: 'Lingua alta e avanzata; in GA spesso leggermente dittongata [ij].', err: 'Confonderla con /ɪ/.', drill: 'feel / fill · seat / sit' },
  { id: 'ga-ih', ipa: 'ɪ', key: 'KIT', col: 'front', rounded: false, len: 'lassa', open3: 'Chiusa', tense: 'Lassa',
    cls: 'quasi-chiusa · anteriore · non arrotondata · lassa',
    art: 'Rilassata, più bassa e arretrata di /i/.', err: 'Tenderla a /i/.', drill: 'sit / seat · bit / beat' },
  { id: 'ga-eh', ipa: 'ɛ', key: 'DRESS', col: 'front', rounded: false, len: 'lassa', open3: 'Semi-aperta', tense: 'Lassa',
    cls: 'semi-aperta · anteriore · non arrotondata · lassa',
    art: 'Mascella semi-aperta, lingua medio-bassa avanzata.', err: 'Alzarla a /ɪ/.', drill: 'bed / bad · pen / pan' },
  { id: 'ga-ae', ipa: 'æ', key: 'TRAP', col: 'front', rounded: false, len: 'lassa', open3: 'Aperta', tense: 'Lassa',
    cls: 'aperta · anteriore · non arrotondata · lassa',
    art: 'Molto aperta e avanzata; in GA spesso tesa/allungata davanti a nasali (æ-tensing).', err: 'Chiuderla a /ɛ/.', drill: 'cat / cot · man / men' },
  { id: 'ga-ah', ipa: 'ɑ', key: 'LOT · PALM', col: 'back', rounded: false, len: 'tesa', open3: 'Aperta', tense: 'Tesa',
    cls: 'aperta · posteriore · non arrotondata',
    art: 'Lingua bassa e arretrata; in GA LOT e PALM coincidono.', err: 'Arrotondarla (RP /ɒ/).', drill: 'cot / caught · hot / hut' },
  { id: 'ga-aw', ipa: 'ɔ', key: 'THOUGHT', col: 'back', rounded: true, len: 'tesa', open3: 'Semi-aperta', tense: 'Tesa',
    cls: 'semi-aperta · posteriore · arrotondata',
    art: 'Posteriore arrotondata; per molti parlanti GA si fonde con /ɑ/ (cot–caught merger).', err: '—', drill: 'caught / cot · dawn / don' },
  { id: 'ga-uh', ipa: 'ʊ', key: 'FOOT', col: 'back', rounded: true, len: 'lassa', open3: 'Chiusa', tense: 'Lassa',
    cls: 'quasi-chiusa · posteriore · arrotondata · lassa',
    art: 'Alta-posteriore rilassata, labbra morbide.', err: 'Allungarla a /u/.', drill: 'full / fool · pull / pool' },
  { id: 'ga-u', ipa: 'u', key: 'GOOSE', col: 'back', rounded: true, len: 'tesa', open3: 'Chiusa', tense: 'Tesa',
    cls: 'chiusa · posteriore · arrotondata · tesa',
    art: 'Alta posteriore; GA spesso anteriorizza e dittonga [uw].', err: 'Accorciarla a /ʊ/.', drill: 'pool / pull · Luke / look' },
  { id: 'ga-strut', ipa: 'ʌ', key: 'STRUT', col: 'central', rounded: false, len: 'lassa', open3: 'Semi-aperta', tense: 'Lassa',
    cls: 'semi-aperta · centrale · non arrotondata · lassa',
    art: 'Centrale medio-bassa, rilassata.', err: 'Arrotondarla.', drill: 'cup / cop · luck / lock' },
  { id: 'ga-schwa', ipa: 'ə', key: 'COMMA (atona)', col: 'central', rounded: false, len: 'lassa', open3: 'Semi-aperta', tense: 'Lassa',
    cls: 'media · centrale · non arrotondata · atona',
    art: 'Schwa in sillabe non accentate: la vocale più frequente.', err: 'Pronunciarla piena.', drill: 'about · sofa · support' },
];

const GA_RCOL = [
  { id: 'ga-nurse', ipa: 'ɝ', key: 'NURSE (tonica)', col: 'central', rounded: false, len: 'tesa', open3: 'Semi-aperta', tense: 'Tesa', rcol: true,
    cls: 'vocale rotica · tonica · mid-centrale r-colorata',
    art: 'Schwa r-colorato ACCENTATO: lingua centrale con retroflessione o bunching simultaneo — il colore /r/ è dentro la vocale, non una /r/ separata.',
    err: 'Separare vocale + /r/ alla maniera RP /ɜː/ + r.', drill: 'nurse · bird · work · her' },
  { id: 'ga-letter', ipa: 'ɚ', key: 'lettER (atona)', col: 'central', rounded: false, len: 'lassa', open3: 'Semi-aperta', tense: 'Lassa', rcol: true,
    cls: 'vocale rotica · atona · schwa r-colorato',
    art: 'Versione NON accentata di /ɝ/: schwa r-colorato breve, tipico delle sillabe finali.',
    err: 'Ridurla a schwa puro /ə/ senza colore rotico.', drill: 'butter · teacher · standard · doctor' },
];

const GA_DIPH = [
  { id: 'ga-ei', ipa: 'eɪ', key: 'FACE', type: 'closing', from: 'e', to: 'ɪ', cls: 'glide chiudente anteriore',
    art: 'Parti close-mid anteriore, sali verso /ɪ/.', err: 'Monottongo /eː/.', drill: 'face / fess · day / debt' },
  { id: 'ga-ou', ipa: 'oʊ', key: 'GOAT', type: 'closing', from: 'o', to: 'ʊ', cls: 'onset posteriore arrotondato → /ʊ/',
    art: "Onset più posteriore e chiuso dell'RP /əʊ/; labbra arrotondate fin dall'inizio.", err: "Usare l'onset centrale RP /əʊ/.", drill: 'go / gaw · boat / bought' },
  { id: 'ga-ai', ipa: 'aɪ', key: 'PRICE', type: 'closing', from: 'a', to: 'ɪ', cls: 'apertura centrale → /ɪ/',
    art: 'Parti aperta centro-anteriore, chiudi verso /ɪ/.', err: 'Fermarsi a /a/.', drill: 'price / press · time / Tim' },
  { id: 'ga-au', ipa: 'aʊ', key: 'MOUTH', type: 'closing', from: 'a', to: 'ʊ', cls: 'apertura → arrotondamento /ʊ/',
    art: 'Parti aperta, arrotonda progressivamente verso /ʊ/.', err: '/a/ piatta.', drill: 'now / know · loud / lewd' },
  { id: 'ga-oi', ipa: 'ɔɪ', key: 'CHOICE', type: 'closing', from: 'ɔ', to: 'ɪ', cls: 'posteriore arrotondata → /ɪ/',
    art: 'Parti aperto-medio posteriore arrotondata, avanza e sali a /ɪ/.', err: 'Eliminare il glide.', drill: 'boy / bay · coin / cane' },
];

const RHOTIC = [
  ['/ɑr/', 'START', 'car · hard · park'],
  ['/ɔr/', 'NORTH · FORCE', 'for · more · door'],
  ['/ɪr/', 'NEAR', 'here · beer · clear'],
  ['/ɛr/', 'SQUARE', 'hair · care · there'],
  ['/ʊr/', 'CURE', 'tour · pure · sure'],
];

const CONTRASTS = [
  ['lot', '/ɒ/', '/ɑ/'],
  ['go', '/əʊ/', '/oʊ/ — onset più chiuso'],
  ['bath', '/ɑː/', '/æ/'],
  ['work', '/ɜː/', '/ɝ/ — vocale rotica'],
  ['letter', '/ə/', '/ɚ/ — schwa rotico'],
  ['beer · hair · sure', 'dittonghi centripeti', 'finali rotiche con /r/'],
];

const QUIZ = [
  { q: 'RP · Chiusa, posteriore, arrotondata, lunga, tesa?', a: 'uː', opts: ['iː', 'uː', 'ɔː', 'ɑː'] },
  { q: 'RP · Aperta, anteriore, non arrotondata, lassa?', a: 'æ', opts: ['æ', 'e', 'ʌ', 'ɒ'] },
  { q: 'RP · Media, centrale, non arrotondata, atona?', a: 'ə', opts: ['ɜː', 'ʌ', 'ə', 'ɪ'] },
  { q: 'Tensione: quale coppia è tesa / lassa?', a: 'iː–ɪ', opts: ['iː–ɪ', 'ɪ–iː', 'e–æ', 'ʌ–ɒ'] },
  { q: 'GA · Vocale rotica TONICA di "nurse"?', a: 'ɝ', opts: ['ɝ', 'ɚ', 'ɜː', 'ɔː'] },
  { q: 'GA · Il dittongo di "goat"?', a: 'oʊ', opts: ['əʊ', 'oʊ', 'ɔː', 'uː'] },
];

/* ------------------------------ helpers ------------------------------ */
const Reveal = ({ children, className = '', delay = 0 }) => {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect(); } }, { threshold: 0.1 });
    io.observe(el); return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`vt-reveal ${shown ? 'vt-in' : ''} ${className}`} style={{ transitionDelay: `${delay}ms` }}>{children}</div>;
};

const Kicker = ({ children }) => <p className="text-[11px] uppercase tracking-[0.3em] text-orange-400 font-bold mb-4">{children}</p>;

const Badge = ({ label, value, tone = 'cyan' }) => (
  <div className={`rounded-lg border px-2.5 py-1.5 ${tone === 'orange' ? 'border-orange-400/30 bg-orange-500/5' : 'border-cyan-500/20 bg-cyan-500/5'}`}>
    <div className="text-[9px] font-bold uppercase tracking-widest text-slate-500">{label}</div>
    <div className={`text-xs font-bold ${tone === 'orange' ? 'text-orange-200' : 'text-cyan-100'}`}>{value}</div>
  </div>
);

/* --------------------------- interactive quad --------------------------- */
const QUAD = 'M12,8 L88,8 L74,92 L26,92 Z';
function VowelQuad({ points = [], glide = null, replayKey = 0 }) {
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
      {[8, 36, 64, 92].map((y) => <line key={y} x1="12" y1={y} x2="88" y2={y} stroke="rgba(148,163,184,0.10)" strokeWidth="0.3" />)}
      {points.map((p) => (
        <g key={p.ipa}>
          <circle cx={p.x} cy={p.y} r="2.2" fill={p.hl ? 'rgba(163,230,53,0.95)' : p.rounded ? 'rgba(251,146,60,0.9)' : 'rgba(34,211,238,0.9)'} />
          <text x={p.x} y={p.y - 3.5} fontSize="4.5" textAnchor="middle" fill="#e2e8f0" style={{ fontWeight: 700 }}>{p.ipa}</text>
        </g>
      ))}
      {glide && (
        <>
          <line x1={glide.from[0]} y1={glide.from[1]} x2={glide.to[0]} y2={glide.to[1]} stroke="rgba(251,146,60,0.45)" strokeWidth="0.9" strokeDasharray="2 2" />
          <circle cx={glide.from[0]} cy={glide.from[1]} r="2" fill="rgba(34,211,238,0.9)" />
          <circle cx={glide.to[0]} cy={glide.to[1]} r="2.6" fill="none" stroke="rgba(251,146,60,0.9)" strokeWidth="0.8" />
          {dot && <circle cx={dot[0]} cy={dot[1]} r="2.8" fill="#fb923c" style={{ transition: 'cx 1.3s cubic-bezier(.4,0,.2,1), cy 1.3s cubic-bezier(.4,0,.2,1)', filter: 'drop-shadow(0 0 4px rgba(251,146,60,0.9))' }} />}
        </>
      )}
    </svg>
  );
}

/* ------------------------------- vowel card ------------------------------- */
function VowelCard({ v, open, onToggle }) {
  const accent = v.rcol ? 'lime' : v.rounded ? 'orange' : 'cyan';
  const chip = v.rcol ? 'bg-lime-500/15 text-lime-300' : v.rounded ? 'bg-orange-500/15 text-orange-300' : 'bg-cyan-500/15 text-cyan-200';
  return (
    <div id={`rp-${v.id}`} data-testid={`vowel-card-${v.id}`}
      className={`scroll-mt-24 rounded-2xl border transition-all duration-300 ${open ? 'border-orange-400/60 bg-slate-900/80 shadow-[0_0_34px_-12px_rgba(251,146,60,0.5)]' : 'border-cyan-500/15 bg-slate-900/50 hover:border-cyan-400/40'}`}>
      <button onClick={onToggle} className="flex w-full items-center gap-4 px-5 py-4 text-left">
        <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-2xl font-black ${chip}`}>{v.ipa}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-bold text-white">{v.key}</span>
          <span className="block truncate text-xs uppercase tracking-wider text-slate-400">{v.cls}</span>
        </span>
        {v.rcol && <span className="hidden shrink-0 rounded-full bg-lime-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-lime-300 sm:inline">r-colored</span>}
        <ChevronDown size={18} className={`shrink-0 text-slate-400 transition-transform duration-300 ${open ? 'rotate-180 text-orange-300' : ''}`} />
      </button>
      <div className={`grid transition-all duration-300 ${open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
        <div className="overflow-hidden">
          <div className="space-y-4 px-5 pb-5 pt-1">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Badge label="Apertura" value={v.open3} />
              <Badge label="Tensione" value={v.tense} tone={v.tense === 'Tesa' ? 'orange' : 'cyan'} />
              <Badge label="Durata" value={v.len} />
              <Badge label="Labbra" value={v.rounded ? 'Arrotondate' : 'Distese'} tone={v.rounded ? 'orange' : 'cyan'} />
            </div>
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

  useEffect(() => { window.scrollTo(0, 0); }, []);
  const [open, setOpen] = useState({});
  const toggle = (id) => setOpen((o) => ({ ...o, [id]: !o[id] }));
  const jumpTo = useCallback((id) => {
    setOpen((o) => ({ ...o, [id]: true }));
    requestAnimationFrame(() => { const el = document.getElementById(`rp-${id}`); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  }, []);

  const [ref, setRef] = useState('simple'); // simple | trapezoid
  const [selRP, setSelRP] = useState(DIPH[0]);
  const [replayRP, setReplayRP] = useState(0);
  const [selGA, setSelGA] = useState(GA_DIPH[0]);
  const [replayGA, setReplayGA] = useState(0);

  const [answers, setAnswers] = useState({});
  const score = QUIZ.reduce((s, q, i) => s + (answers[i] === q.a ? 1 : 0), 0);
  const answeredAll = Object.keys(answers).length === QUIZ.length;

  const rpPoints = MONO.map((v) => ({ ipa: v.ipa, x: POS[v.ipa][0], y: POS[v.ipa][1], rounded: v.rounded }));
  const gaPoints = [...GA_MONO, ...GA_RCOL].map((v) => ({ ipa: v.ipa, x: POS[v.ipa][0], y: POS[v.ipa][1], rounded: v.rounded, hl: true }));

  return (
    <div className="relative min-h-screen bg-slate-950 text-white">
      <style>{`.vt-reveal{opacity:0;transform:translateY(22px);transition:opacity .7s ease,transform .7s cubic-bezier(.2,.7,.2,1)}.vt-reveal.vt-in{opacity:1;transform:none}@media (prefers-reduced-motion:reduce){.vt-reveal{opacity:1;transform:none;transition:none}}`}</style>
      <div className="pointer-events-none fixed inset-0 z-0 opacity-[0.5]" style={{ backgroundImage: 'linear-gradient(rgba(34,211,238,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,0.5) 1px, transparent 1px)', backgroundSize: '44px 44px', maskImage: 'radial-gradient(ellipse at 50% 0%, black 25%, transparent 75%)', WebkitMaskImage: 'radial-gradient(ellipse at 50% 0%, black 25%, transparent 75%)' }} />

      <nav className="sticky top-0 z-40 border-b border-cyan-500/15 bg-slate-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link to="/" data-testid="vt-home-link" className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-cyan-300/70 transition-colors hover:text-orange-300"><ArrowLeft size={14} /> Vocal Fitness®</Link>
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Lezione · Fonetica articolatoria</span>
          <Link to="/lezioni/consonanti-rp-us" data-testid="vt-consonants-link" className="hidden text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-orange-300 sm:inline">Consonanti RP e US →</Link>
        </div>
      </nav>

      <main className="relative z-10 mx-auto max-w-6xl px-4 pb-28 sm:px-6">
        {/* HERO */}
        <section className="pt-16 pb-12 text-center sm:pt-24">
          <Reveal>
            <Kicker>RP & General American · Un tour segmentale</Kicker>
            <h1 className="mx-auto max-w-4xl font-black leading-[1.05] tracking-tight">
              <span className="block text-2xl text-slate-300 sm:text-3xl lg:text-4xl">Vocali RP e US</span>
              <span className="mt-2 block bg-gradient-to-r from-orange-400 via-amber-300 to-orange-400 bg-clip-text text-4xl text-transparent sm:text-5xl lg:text-6xl">Posiziona. Modella. Senti il contrasto.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base font-semibold text-white sm:text-lg">Dalla griglia semplice al trapezoide IPA: altezza, apertura, arretramento, arrotondamento, durata e tensione — fino alle vocali rotiche del General American.</p>
          </Reveal>
          <Reveal delay={120} className="mx-auto mt-10 grid max-w-3xl gap-4 sm:grid-cols-3">
            {[
              { icon: Target, t: 'Classifica', d: 'Altezza, apertura, arretramento, arrotondamento, durata, tensione.' },
              { icon: GraduationCap, t: 'Produci', d: 'Descrivi la postura di lingua, labbra e mascella per ogni fono.' },
              { icon: Move, t: 'Confronta', d: 'RP vs General American, incluse le vocali rotiche.' },
            ].map((o) => (
              <div key={o.t} className="rounded-2xl border border-cyan-500/15 bg-slate-900/50 p-5 text-left transition-all duration-300 hover:-translate-y-1 hover:border-orange-400/40">
                <o.icon size={22} className="text-orange-400" />
                <div className="mt-3 text-sm font-black uppercase tracking-wider text-white">{o.t}</div>
                <p className="mt-1 text-sm leading-relaxed text-slate-400">{o.d}</p>
              </div>
            ))}
          </Reveal>
        </section>

        {/* REFERENCE CHARTS */}
        <section className="py-10">
          <Reveal className="mb-6 text-center">
            <Kicker>Riferimento · Due viste</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">Prima la griglia, poi il trapezoide</h2>
            <p className="mx-auto mt-3 max-w-2xl text-slate-400">La griglia 3×4 semplifica l'ingresso (chiuse · semi-aperte · aperte); il trapezoide IPA mostra la mappa completa con evidenziati i suoni del Nord America.</p>
          </Reveal>
          <Reveal className="mx-auto mb-6 flex w-fit gap-2 rounded-full border border-cyan-500/20 bg-slate-900/60 p-1">
            <button data-testid="ref-toggle-simple" onClick={() => setRef('simple')} className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[11px] font-bold uppercase tracking-widest transition-all ${ref === 'simple' ? 'bg-orange-500 text-slate-950' : 'text-cyan-200 hover:text-white'}`}><LayoutGrid size={14} /> Griglia semplice</button>
            <button data-testid="ref-toggle-trapezoid" onClick={() => setRef('trapezoid')} className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[11px] font-bold uppercase tracking-widest transition-all ${ref === 'trapezoid' ? 'bg-orange-500 text-slate-950' : 'text-cyan-200 hover:text-white'}`}><Triangle size={14} /> Trapezoide IPA</button>
          </Reveal>
          <Reveal className="overflow-hidden rounded-3xl border border-cyan-500/15 bg-white p-4 sm:p-6">
            <img src={ref === 'simple' ? CHART_SIMPLE : CHART_TRAPEZOID} alt={ref === 'simple' ? 'Griglia semplice: 12 monottonghi e 8 dittonghi' : 'Trapezoide IPA delle vocali con suoni nordamericani evidenziati'} className="mx-auto max-h-[520px] w-full object-contain" data-testid="ref-chart-img" />
          </Reveal>
          <Reveal className="mx-auto mt-4 flex max-w-3xl items-start gap-3 rounded-2xl border border-orange-400/20 bg-orange-500/[0.05] p-4 text-sm text-slate-300">
            <BookOpen size={18} className="mt-0.5 shrink-0 text-orange-400" />
            <p>La griglia è volutamente organizzata su <strong className="text-white">3 righe × 4 colonne</strong> per un primo approccio in <strong className="text-white">chiuse · semi-aperte · aperte</strong>, prima di introdurre il trapezoide. Impianto ispirato al lavoro di <a href="https://adrianunderhill.com/sound-foundations-the-book/" target="_blank" rel="noopener noreferrer" className="text-cyan-300 underline decoration-cyan-500/40 underline-offset-2 hover:text-orange-300">Adrian Underhill, <em>Sound Foundations</em></a>.</p>
          </Reveal>
        </section>

        {/* SIX DIMENSIONS */}
        <section className="py-12">
          <Reveal className="mb-10 text-center">
            <Kicker>Il metodo</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">Le dimensioni che classificano una vocale</h2>
            <p className="mx-auto mt-3 max-w-2xl text-slate-400">Di' la classificazione prima della parola chiave.</p>
          </Reveal>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { icon: Ruler, t: 'Altezza / Apertura', d: 'Quanto la lingua è vicina al palato: chiusa, semi-aperta, aperta.' },
              { icon: Move, t: 'Arretramento', d: 'Parte anteriore, centrale o posteriore della lingua.' },
              { icon: Circle, t: 'Arrotondamento', d: 'Labbra arrotondate o distese.' },
              { icon: Layers, t: 'Durata', d: 'Lunga (ː), breve o con glide (dittongo).' },
              { icon: Gauge, t: 'Tensione', d: 'Tesa (muscolatura attiva, tipica delle lunghe) vs lassa (rilassata, centralizzata).' },
              { icon: Sparkles, t: 'Coloritura /r/', d: 'Solo in GA: le vocali rotiche /ɝ/ (tonica) e /ɚ/ (atona) incorporano la /r/.' },
            ].map((o, i) => (
              <Reveal key={o.t} delay={i * 70}>
                <div className="group h-full rounded-2xl border border-cyan-500/15 bg-slate-900/50 p-6 transition-all duration-300 hover:border-cyan-400/50 hover:bg-slate-900/80">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-300 transition-colors group-hover:bg-orange-500/15 group-hover:text-orange-300"><o.icon size={20} /></div>
                  <div className="mt-4 text-lg font-black text-white">{o.t}</div>
                  <p className="mt-1 text-sm leading-relaxed text-slate-400">{o.d}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* RP MAP */}
        <section className="py-12">
          <Reveal className="mb-8 text-center">
            <Kicker>RP · La mappa</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">Tocca un fono per saltarci dentro</h2>
            <p className="mx-auto mt-3 max-w-2xl text-slate-400"><span className="text-cyan-300">●</span> non arrotondata · <span className="text-orange-300">●</span> arrotondata.</p>
          </Reveal>
          <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
            <Reveal className="rounded-3xl border border-cyan-500/15 bg-slate-900/40 p-5">
              <div className="mx-auto aspect-[4/3] w-full max-w-md"><VowelQuad points={rpPoints} /></div>
              <p className="mt-3 text-center text-xs uppercase tracking-widest text-slate-500">Schema della posizione linguale</p>
            </Reveal>
            <Reveal delay={120} className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-3">
              {MONO.map((v) => (
                <button key={v.id} data-testid={`vowel-map-chip-${v.id}`} onClick={() => jumpTo(v.id)}
                  className={`group flex flex-col items-center justify-center rounded-xl border px-2 py-3 transition-all duration-200 hover:-translate-y-0.5 ${v.rounded ? 'border-orange-500/20 bg-orange-500/5 hover:border-orange-400/60' : 'border-cyan-500/20 bg-cyan-500/5 hover:border-cyan-400/60'}`}>
                  <span className={`text-xl font-black ${v.rounded ? 'text-orange-300' : 'text-cyan-200'}`}>{v.ipa}</span>
                  <span className="mt-0.5 text-[11px] font-semibold text-slate-400 group-hover:text-white">{v.key}</span>
                </button>
              ))}
            </Reveal>
          </div>
        </section>

        {/* RP MONOPHTHONGS */}
        <section className="py-8">
          <Reveal className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <Kicker>RP · Target stabili</Kicker>
              <h2 className="text-3xl font-black tracking-tight sm:text-4xl"><span className="bg-gradient-to-r from-orange-400 to-amber-300 bg-clip-text text-transparent">12</span> monottonghi</h2>
            </div>
            <button onClick={() => setOpen(MONO.every((v) => open[v.id]) ? {} : Object.fromEntries(MONO.map((v) => [v.id, true])))} data-testid="vt-toggle-all-mono"
              className="rounded-full border border-cyan-500/30 bg-slate-900/60 px-4 py-2 text-[11px] font-bold uppercase tracking-widest text-cyan-200 transition-colors hover:border-orange-400 hover:text-orange-200">{MONO.every((v) => open[v.id]) ? 'Comprimi tutto' : 'Espandi tutto'}</button>
          </Reveal>
          {['front', 'central', 'back'].map((col) => (
            <div key={col} className="mb-8">
              <div className="mb-3 text-[11px] font-bold uppercase tracking-[0.3em] text-slate-500">{COL_LABEL[col]}</div>
              <div className="grid gap-3 md:grid-cols-2">
                {MONO.filter((v) => v.col === col).map((v) => <Reveal key={v.id}><VowelCard v={v} open={!!open[v.id]} onToggle={() => toggle(v.id)} /></Reveal>)}
              </div>
            </div>
          ))}
        </section>

        {/* RP DIPHTHONGS */}
        <section id="rp-diphthongs" className="py-12">
          <Reveal className="mb-8 text-center">
            <Kicker>RP · Target in movimento</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl"><span className="bg-gradient-to-r from-orange-400 to-amber-300 bg-clip-text text-transparent">8</span> dittonghi che scivolano</h2>
            <p className="mx-auto mt-3 max-w-2xl text-slate-400">Tocca un dittongo e guarda il glide.</p>
          </Reveal>
          <DiphBlock list={DIPH} sel={selRP} setSel={setSelRP} replay={replayRP} setReplay={setReplayRP} testPrefix="diph" />
        </section>

        {/* GENERAL AMERICAN */}
        <section className="py-12">
          <Reveal className="mb-8 text-center">
            <Kicker>General American · Il confronto completo</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">Le vocali <span className="bg-gradient-to-r from-lime-400 to-emerald-300 bg-clip-text text-transparent">US</span></h2>
            <p className="mx-auto mt-3 max-w-2xl text-slate-400">GA è <strong className="text-white">rotica</strong> (la /r/ si pronuncia sempre), molti parlanti fondono LOT/THOUGHT (<em>cot–caught merger</em>) e possiede vere <strong className="text-white">vocali rotiche</strong>. Nel trapezoide i foni GA sono evidenziati in verde.</p>
          </Reveal>

          <Reveal className="mb-10 overflow-hidden rounded-3xl border border-lime-400/20 bg-slate-900/40 p-5">
            <div className="mx-auto aspect-[4/3] w-full max-w-md"><VowelQuad points={gaPoints} /></div>
            <p className="mt-3 text-center text-xs uppercase tracking-widest text-slate-500"><span className="text-lime-400">●</span> suoni del Nord America sul trapezoide</p>
          </Reveal>

          <div className="mb-4 text-[11px] font-bold uppercase tracking-[0.3em] text-slate-500">Monottonghi GA</div>
          <div className="mb-10 grid gap-3 md:grid-cols-2">
            {GA_MONO.map((v) => <Reveal key={v.id}><VowelCard v={v} open={!!open[v.id]} onToggle={() => toggle(v.id)} /></Reveal>)}
          </div>

          <div className="mb-4 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.3em] text-lime-300/80"><Sparkles size={14} /> Vocali rotiche r-colored</div>
          <div className="mb-6 grid gap-3 md:grid-cols-2">
            {GA_RCOL.map((v) => <Reveal key={v.id}><VowelCard v={v} open={!!open[v.id]} onToggle={() => toggle(v.id)} /></Reveal>)}
          </div>
          <Reveal className="mb-10 overflow-hidden rounded-2xl border border-lime-400/20 bg-slate-900/50">
            <div className="border-b border-lime-400/15 px-5 py-3 text-[11px] font-bold uppercase tracking-widest text-lime-300/80">Sequenze rotiche GA (vocale + /r/)</div>
            <table className="w-full text-left text-sm">
              <thead><tr className="text-[10px] uppercase tracking-wider text-slate-500"><th className="px-5 py-2 font-bold">IPA</th><th className="px-3 py-2 font-bold">Set lessicale</th><th className="px-3 py-2 font-bold">Esempi</th></tr></thead>
              <tbody>
                {RHOTIC.map((r) => (
                  <tr key={r[0]} className="border-t border-slate-800/80">
                    <td className="px-5 py-2.5 font-mono text-base text-lime-200">{r[0]}</td>
                    <td className="px-3 py-2.5 font-semibold text-white">{r[1]}</td>
                    <td className="px-3 py-2.5 font-mono text-cyan-100">{r[2]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Reveal>

          <div className="mb-4 text-[11px] font-bold uppercase tracking-[0.3em] text-slate-500">Dittonghi GA</div>
          <DiphBlock list={GA_DIPH} sel={selGA} setSel={setSelGA} replay={replayGA} setReplay={setReplayGA} testPrefix="ga-diph" tone="lime" />
        </section>

        {/* RP vs US CONTRASTS */}
        <section className="py-12">
          <Reveal className="mb-8 text-center">
            <Kicker>RP ↔ US · I contrasti chiave</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">Stessa parola, target diverso</h2>
          </Reveal>
          <Reveal className="mx-auto max-w-3xl overflow-hidden rounded-2xl border border-orange-400/25 bg-slate-900/50">
            <table className="w-full text-left text-sm">
              <thead><tr className="text-[10px] uppercase tracking-wider text-slate-500"><th className="px-5 py-3 font-bold">Parola</th><th className="px-3 py-3 font-bold">RP</th><th className="px-3 py-3 font-bold">US</th></tr></thead>
              <tbody>
                {CONTRASTS.map((r) => (
                  <tr key={r[0]} className="border-t border-slate-800/80">
                    <td className="px-5 py-2.5 font-semibold text-white">{r[0]}</td>
                    <td className="px-3 py-2.5 font-mono text-cyan-200">{r[1]}</td>
                    <td className="px-3 py-2.5 font-mono text-lime-200">{r[2]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Reveal>
        </section>

        {/* QUIZ */}
        <section className="py-12">
          <Reveal className="mb-8 text-center">
            <Kicker>Metti alla prova</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">Quiz: nomina quella vocale</h2>
          </Reveal>
          <div className="grid gap-4 md:grid-cols-2">
            {QUIZ.map((q, qi) => {
              const picked = answers[qi];
              return (
                <Reveal key={qi} delay={qi * 60}>
                  <div data-testid={`quiz-q-${qi}`} className="h-full rounded-2xl border border-cyan-500/15 bg-slate-900/50 p-5">
                    <div className="flex items-start gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-orange-500/15 text-sm font-black text-orange-300">{qi + 1}</span>
                      <p className="pt-1 text-base font-semibold text-white">{q.q}</p>
                    </div>
                    <div className="mt-4 grid grid-cols-4 gap-2">
                      {q.opts.map((o, oi) => {
                        const isPicked = picked === o; const isCorrect = o === q.a;
                        let cls = 'border-cyan-500/25 bg-slate-950/40 text-cyan-100 hover:border-cyan-400/60';
                        if (picked) { if (isCorrect) cls = 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'; else if (isPicked) cls = 'border-red-400/70 bg-red-500/15 text-red-200'; else cls = 'border-slate-700/60 bg-slate-950/30 text-slate-500'; }
                        return (
                          <button key={o} data-testid={`quiz-${qi}-opt-${oi}`} disabled={!!picked} onClick={() => setAnswers((a) => ({ ...a, [qi]: o }))}
                            className={`relative flex items-center justify-center rounded-xl border px-1 py-2.5 font-mono text-base transition-all duration-200 ${cls}`}>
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
          <Reveal className="mt-8 flex flex-col items-center gap-4 rounded-2xl border border-cyan-500/15 bg-slate-900/60 p-6 text-center">
            <div className="text-sm font-bold uppercase tracking-widest text-slate-400">Punteggio</div>
            <div data-testid="quiz-score" className="text-5xl font-black"><span className="bg-gradient-to-r from-orange-400 to-amber-300 bg-clip-text text-transparent">{score}</span><span className="text-slate-600"> / {QUIZ.length}</span></div>
            {answeredAll && <p className="text-sm text-slate-300" data-testid="quiz-result-msg">{score === QUIZ.length ? 'Perfetto! Classifichi come un fonetista. 🎯' : 'Buon inizio — rivedi i foni e riprova.'}</p>}
            {Object.keys(answers).length > 0 && <button onClick={() => setAnswers({})} data-testid="quiz-reset" className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 px-5 py-2.5 text-[11px] font-bold uppercase tracking-widest text-cyan-200 transition-colors hover:border-orange-400 hover:text-orange-200"><RotateCcw size={14} /> Ricomincia</button>}
          </Reveal>
        </section>

        {/* CTA */}
        <section className="py-12">
          <Reveal className="relative overflow-hidden rounded-3xl border border-orange-400/30 bg-gradient-to-br from-slate-900 to-slate-950 p-10 text-center">
            <Sparkles className="mx-auto mb-4 text-orange-400" size={28} />
            <h2 className="text-2xl font-black tracking-tight sm:text-3xl">Classifica, senti, verifica — ogni giorno</h2>
            <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
              <button onClick={() => document.getElementById('rp-i')?.scrollIntoView({ behavior: 'smooth' })} data-testid="vt-back-to-map"
                className="inline-flex items-center gap-2 rounded-full bg-orange-500 px-8 py-4 text-sm font-bold uppercase tracking-wider text-slate-950 shadow-[0_0_32px_rgba(251,146,60,0.55)] transition-all duration-300 hover:scale-105 hover:bg-orange-400"><Flag size={18} /> Torna ai foni</button>
              <Link to="/lezioni/consonanti-rp-us" data-testid="vt-consonants-cta" className="inline-flex items-center gap-2 rounded-full border border-cyan-400/40 bg-slate-900/80 px-7 py-4 text-sm font-bold uppercase tracking-wider text-cyan-100 transition-all duration-300 hover:scale-105 hover:border-orange-400">Lezione sulle consonanti <ArrowRight size={18} /></Link>
              <Link to="/scopri-il-tuo-livello" data-testid="vt-level-test-link" className="inline-flex items-center gap-2 rounded-full border border-cyan-400/40 bg-slate-900/80 px-7 py-4 text-sm font-bold uppercase tracking-wider text-cyan-100 transition-all duration-300 hover:scale-105 hover:border-orange-400">Fai il test di pronuncia <ArrowRight size={18} /></Link>
            </div>
          </Reveal>
        </section>
      </main>
    </div>
  );
}

/* ---------------------- diphthong block (RP + GA) ---------------------- */
function DiphBlock({ list, sel, setSel, replay, setReplay, testPrefix, tone = 'orange' }) {
  const glide = { from: POS[sel.from], to: POS[sel.to] };
  const activeCls = tone === 'lime' ? 'border-lime-400 bg-lime-500/20 text-lime-200' : 'border-orange-400 bg-orange-500/20 text-orange-200';
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
      <Reveal className="order-2 lg:order-1">
        <div className="mb-4 flex flex-wrap gap-2">
          {list.map((d) => (
            <button key={d.id} data-testid={`${testPrefix}-chip-${d.id}`} onClick={() => { setSel(d); setReplay((r) => r + 1); }}
              className={`rounded-full border px-3.5 py-2 text-sm font-black transition-all duration-200 ${sel.id === d.id ? activeCls : 'border-cyan-500/25 bg-slate-900/60 text-cyan-200 hover:border-cyan-400/60'}`}>{d.ipa}</button>
          ))}
        </div>
        <div data-testid={`${testPrefix}-detail`} className={`rounded-2xl border bg-slate-900/70 p-6 ${tone === 'lime' ? 'border-lime-400/40' : 'border-orange-400/40'}`}>
          <div className="flex items-center gap-4">
            <span className={`text-4xl font-black ${tone === 'lime' ? 'text-lime-300' : 'text-orange-300'}`}>{sel.ipa}</span>
            <div>
              <div className="text-lg font-bold text-white">{sel.key}</div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-cyan-300/70">{sel.from} → {sel.to} · {sel.type === 'closing' ? 'chiudente' : 'centripeto'}</div>
            </div>
            <button onClick={() => setReplay((r) => r + 1)} data-testid={`${testPrefix}-replay`} className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 px-3 py-1.5 text-[11px] font-bold uppercase tracking-widest text-cyan-200 transition-colors hover:border-orange-400 hover:text-orange-200"><RotateCcw size={13} /> Rivedi</button>
          </div>
          <p className="mt-4 text-sm font-semibold text-slate-200">{sel.cls}</p>
          <div className="mt-4"><div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300/70">Articolazione</div><p className="mt-1 text-sm leading-relaxed text-slate-300">{sel.art}</p></div>
          <div className="mt-3"><div className="text-[10px] font-bold uppercase tracking-widest text-orange-300/80">Errore comune</div><p className="mt-1 text-sm leading-relaxed text-slate-300">{sel.err}</p></div>
          <div className="mt-4 rounded-xl border border-cyan-500/20 bg-slate-950/50 px-4 py-3"><div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Drill</div><p className="mt-1 font-mono text-base text-cyan-100">{sel.drill}</p></div>
        </div>
      </Reveal>
      <Reveal delay={100} className="order-1 rounded-3xl border border-cyan-500/15 bg-slate-900/40 p-5 lg:order-2">
        <div className="mx-auto aspect-[4/3] w-full max-w-md"><VowelQuad glide={glide} replayKey={replay} /></div>
        <p className="mt-3 text-center text-xs uppercase tracking-widest text-slate-500"><span className="text-cyan-300">●</span> inizio → <span className="text-orange-300">○</span> target · il primo elemento è il più lungo</p>
      </Reveal>
    </div>
  );
}
