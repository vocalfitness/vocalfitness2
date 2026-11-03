import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Target, Layers, Ruler, Circle, GraduationCap,
  ChevronDown, Check, X, RotateCcw, Sparkles, Move, Flag, Gauge,
  BookOpen,
} from 'lucide-react';
import { usePageMeta } from '../hooks/usePageMeta';
import { STYLES } from './consonantTour/ui';
import { RefExplorer } from './vowelTour/RefExplorer';
import { VowelDimensions } from './vowelTour/VowelDimensions';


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
