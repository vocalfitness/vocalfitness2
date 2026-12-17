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
import { useT, useL, LangToggle } from '../lib/lessonI18n';


// x = arretramento (0 anteriore → 100 posteriore), y = altezza (0 chiusa → 100 aperta)
import { POS } from '../../src/components/vowelTract/vowelTractData';

const COL_LABEL = { 
  front: { it: 'Anteriore', en: 'Front' }, 
  central: { it: 'Centrale', en: 'Central' }, 
  back: { it: 'Posteriore', en: 'Back' } 
};

/* ------------------------------- RP data ------------------------------- */
const MONO = [
  { id: 'i', ipa: 'iː', key: 'eat', col: 'front', rounded: false, len: { it: 'lunga', en: 'long' }, open3: { it: 'Chiusa', en: 'Close' }, tense: { it: 'Tesa', en: 'Tense' },
    cls: { it: 'chiusa · anteriore · non arrotondata · lunga · tesa', en: 'close · front · unrounded · long · tense' },
    art: { it: 'Lingua alta e avanzata, labbra distese, mascella quasi chiusa, muscolatura in tensione.', en: 'Tongue high and forward, lips spread, jaw nearly closed, muscles tense.' },
    err: { it: 'Accorciarla e rilassarla in /ɪ/.', en: 'Shortening and laxing it to /ɪ/.' }, drill: 'eat / it · seat / sit' },
  { id: 'ih', ipa: 'ɪ', key: 'big', col: 'front', rounded: false, len: { it: 'breve', en: 'short' }, open3: { it: 'Chiusa', en: 'Close' }, tense: { it: 'Lassa', en: 'Lax' },
    cls: { it: 'quasi-chiusa · quasi-anteriore · non arrotondata · breve · lassa', en: 'near-close · near-front · unrounded · short · lax' },
    art: { it: 'Più bassa e rilassata di /iː/: lingua leggermente ritratta, labbra appena distese.', en: 'Lower and more lax than /iː/: tongue slightly retracted, lips barely spread.' },
    err: { it: 'Tenderla verso /iː/.', en: 'Tensing it towards /iː/.' }, drill: 'big / beg · bit / beat' },
  { id: 'e', ipa: 'e', key: 'ten', col: 'front', rounded: false, len: { it: 'breve', en: 'short' }, open3: { it: 'Semi-aperta', en: 'Mid' }, tense: { it: 'Lassa', en: 'Lax' },
    cls: { it: 'semi-aperta · anteriore · non arrotondata · breve · lassa', en: 'open-mid · front · unrounded · short · lax' },
    art: { it: 'Lingua avanzata e medio-alta, labbra leggermente distese, mascella semi-aperta.', en: 'Tongue forward and mid-high, lips slightly spread, jaw half-open.' },
    err: { it: 'Collassare verso /ɪ/ o /æ/.', en: 'Collapsing towards /ɪ/ or /æ/.' }, drill: 'pen / pin / pan' },
  { id: 'ae', ipa: 'æ', key: 'map', col: 'front', rounded: false, len: { it: 'breve', en: 'short' }, open3: { it: 'Aperta', en: 'Open' }, tense: { it: 'Lassa', en: 'Lax' },
    cls: { it: 'aperta · anteriore · non arrotondata · breve · lassa', en: 'open · front · unrounded · short · lax' },
    art: { it: 'Lingua bassa e avanzata, mascella aperta, labbra neutre.', en: 'Tongue low and forward, jaw open, lips neutral.' },
    err: { it: 'Alzarla verso /e/.', en: 'Raising it towards /e/.' }, drill: 'bat / bet · man / men' },
  { id: 'strut', ipa: 'ʌ', key: 'cup', col: 'central', rounded: false, len: { it: 'breve', en: 'short' }, open3: { it: 'Aperta', en: 'Open' }, tense: { it: 'Lassa', en: 'Lax' },
    cls: { it: 'aperta · centro-posteriore · non arrotondata · breve · lassa', en: 'open · central-back · unrounded · short · lax' },
    art: { it: 'Lingua medio-bassa e leggermente arretrata, labbra neutre, mascella semi-aperta.', en: 'Tongue mid-low and slightly retracted, lips neutral, jaw half-open.' },
    err: { it: 'Arrotondarla verso /ʊ/.', en: 'Rounding it towards /ʊ/.' }, drill: 'cup / cap · luck / lock' },
  { id: 'ah', ipa: 'ɑː', key: 'father', col: 'back', rounded: false, len: { it: 'lunga', en: 'long' }, open3: { it: 'Aperta', en: 'Open' }, tense: { it: 'Tesa', en: 'Tense' },
    cls: { it: 'aperta · posteriore · non arrotondata · lunga · tesa', en: 'open · back · unrounded · long · tense' },
    art: { it: 'Lingua bassa e arretrata, mascella larga, labbra neutre, suono teso e sostenuto.', en: 'Tongue low and back, jaw wide, lips neutral, sound tense and sustained.' },
    err: { it: 'Accorciarla o aggiungere /r/ rotico.', en: 'Shortening it or adding rhotic /r/.' }, drill: 'cart / cat · calm / come' },
  { id: 'lot', ipa: 'ɒ', key: 'dog', col: 'back', rounded: true, len: { it: 'breve', en: 'short' }, open3: { it: 'Aperta', en: 'Open' }, tense: { it: 'Lassa', en: 'Lax' },
    cls: { it: 'aperta · posteriore · arrotondata · breve · lassa', en: 'open · back · rounded · short · lax' },
    art: { it: 'Lingua bassa e posteriore, mascella aperta, labbra leggermente arrotondate.', en: 'Tongue low and back, jaw open, lips slightly rounded.' },
    err: { it: 'Non arrotondarla (→ /ɑ/ US).', en: 'Not rounding it (→ US /ɑ/).' }, drill: 'hot / hut · cot / caught' },
  { id: 'aw', ipa: 'ɔː', key: 'small', col: 'back', rounded: true, len: { it: 'lunga', en: 'long' }, open3: { it: 'Semi-aperta', en: 'Mid' }, tense: { it: 'Tesa', en: 'Tense' },
    cls: { it: 'semi-aperta · posteriore · arrotondata · lunga · tesa', en: 'open-mid · back · rounded · long · tense' },
    art: { it: 'Lingua medio-bassa e posteriore, labbra nettamente arrotondate e protruse.', en: 'Tongue mid-low and back, lips clearly rounded and protruded.' },
    err: { it: 'Dittongarla verso /əʊ/.', en: 'Diphthongising it towards /əʊ/.' }, drill: 'saw / so · talk / took' },
  { id: 'uh', ipa: 'ʊ', key: 'cook', col: 'back', rounded: true, len: { it: 'breve', en: 'short' }, open3: { it: 'Chiusa', en: 'Close' }, tense: { it: 'Lassa', en: 'Lax' },
    cls: { it: 'quasi-chiusa · quasi-posteriore · arrotondata · breve · lassa', en: 'near-close · near-back · rounded · short · lax' },
    art: { it: 'Lingua alta-posteriore ma rilassata, labbra arrotondate morbide.', en: 'Tongue high-back but lax, lips softly rounded.' },
    err: { it: 'Allungarla e tenderla in /uː/.', en: 'Lengthening and tensing it to /uː/.' }, drill: 'full / fool · look / Luke' },
  { id: 'u', ipa: 'uː', key: 'school', col: 'back', rounded: true, len: { it: 'lunga', en: 'long' }, open3: { it: 'Chiusa', en: 'Close' }, tense: { it: 'Tesa', en: 'Tense' },
    cls: { it: 'chiusa · posteriore · arrotondata · lunga · tesa', en: 'close · back · rounded · long · tense' },
    art: { it: 'Lingua alta e posteriore, labbra strette e arrotondate, tensione marcata.', en: 'Tongue high and back, lips tightly rounded, marked tension.' },
    err: { it: "L'RP moderno la anteriorizza: la mappa mostra il target classico posteriore.", en: 'Modern RP fronts it: the chart shows the classic back target.' },
    drill: 'pool / pull · food / foot' },
  { id: 'er', ipa: 'ɜː', key: 'work', col: 'central', rounded: false, len: { it: 'lunga', en: 'long' }, open3: { it: 'Semi-aperta', en: 'Mid' }, tense: { it: 'Tesa', en: 'Tense' },
    cls: { it: 'semi-aperta · centrale · non arrotondata · lunga · tesa', en: 'open-mid · central · unrounded · long · tense' },
    art: { it: 'Lingua centrale e media, labbra neutre, NESSUN colore /r/ in RP.', en: 'Tongue central and mid, lips neutral, NO /r/ colouring in RP.' },
    err: { it: 'Arrotondare o aggiungere colore rotico (quello è il GA /ɝ/).', en: 'Rounding or adding rhotic colouring (that is GA /ɝ/).' }, drill: 'bird / bud · turn / torn' },
  { id: 'schwa', ipa: 'ə', key: 'the', col: 'central', rounded: false, len: { it: 'brevissima', en: 'very short' }, open3: { it: 'Semi-aperta', en: 'Mid' }, tense: { it: 'Lassa', en: 'Lax' },
    cls: { it: 'media · centrale · non arrotondata · brevissima · lassa', en: 'mid · central · unrounded · very short · lax' },
    art: { it: 'Lingua rilassata al centro, mascella appena aperta: la vocale più frequente, solo in sillabe atone.', en: 'Tongue relaxed centrally, jaw barely open: the most frequent vowel, only in unstressed syllables.' },
    err: { it: 'Pronunciarla piena invece di ridurla.', en: 'Pronouncing it fully instead of reducing it.' }, drill: 'about · banana · teacher' },
];

const DIPH = [
  { id: 'ei', ipa: 'eɪ', key: 'day', type: 'closing', from: 'e', to: 'ɪ', cls: { it: 'scivola da medio-anteriore verso /ɪ/', en: 'glides from mid-front towards /ɪ/' },
    art: { it: 'Parti close-mid anteriore non arrotondata, sali e chiudi leggermente.', en: 'Start close-mid front unrounded, rise and close slightly.' }, err: { it: 'Un monottongo puro /eː/.', en: 'A pure monophthong /eː/.' }, drill: 'day / dare · late / let' },
  { id: 'ai', ipa: 'aɪ', key: 'wine', type: 'closing', from: 'a', to: 'ɪ', cls: { it: 'scivola da aperta verso /ɪ/', en: 'glides from open towards /ɪ/' },
    art: { it: 'Parti aperta centro-anteriore, la mascella si chiude durante il glide, labbra non arrotondate.', en: 'Start open centre-front, jaw closes during the glide, lips unrounded.' }, err: { it: 'Fermarsi a /a/.', en: 'Stopping at /a/.' }, drill: 'time / team · right / rate' },
  { id: 'oi', ipa: 'ɔɪ', key: 'boy', type: 'closing', from: 'ɔː', to: 'ɪ', cls: { it: 'scivola da posteriore arrotondata verso /ɪ/', en: 'glides from back rounded towards /ɪ/' },
    art: { it: 'Parti aperto-medio posteriore arrotondata, le labbra si distendono mentre la lingua avanza e sale.', en: 'Start open-mid back rounded, lips spread as tongue advances and rises.' }, err: { it: 'Eliminare il glide.', en: 'Eliminating the glide.' }, drill: 'toy / tie · coin / corn' },
  { id: 'au', ipa: 'aʊ', key: 'house', type: 'closing', from: 'a', to: 'ʊ', cls: { it: 'scivola da aperta verso /ʊ/', en: 'glides from open towards /ʊ/' },
    art: { it: 'Parti aperta centro-anteriore, arrotonda le labbra progressivamente verso /ʊ/.', en: 'Start open centre-front, round lips progressively towards /ʊ/.' }, err: { it: 'Una /a/ piatta senza arrotondamento.', en: 'A flat /a/ without rounding.' }, drill: 'now / no · down / done' },
  { id: 'ou', ipa: 'əʊ', key: 'old', type: 'closing', from: 'ə', to: 'ʊ', cls: { it: 'scivola da mid-centrale verso /ʊ/', en: 'glides from mid-central towards /ʊ/' },
    art: { it: 'Parti mid centrale non arrotondata; arrotonda le labbra mentre la lingua sale e arretra.', en: 'Start mid central unrounded; round lips as tongue rises and retracts.' }, err: { it: 'Una /oː/ pura stile US, non un glide.', en: 'A pure US-style /oː/, not a glide.' }, drill: 'go / gaw · boat / bought' },
  { id: 'ia', ipa: 'ɪə', key: 'beer', type: 'centring', from: 'ɪ', to: 'ə', cls: { it: 'glide centripeto da quasi-chiusa anteriore verso schwa', en: 'centring glide from near-close front towards schwa' },
    art: { it: 'Parti da /ɪ/, rilassa lingua e mascella verso /ə/, labbra verso neutro.', en: 'Start from /ɪ/, relax tongue and jaw towards /ə/, lips towards neutral.' }, err: { it: 'Inserire /r/ o appiattire a /iː/.', en: 'Inserting /r/ or flattening to /iː/.' }, drill: 'here / hair · ear / air' },
  { id: 'ea', ipa: 'eə', key: 'hair', type: 'centring', from: 'e', to: 'ə', cls: { it: 'glide centripeto da medio-anteriore verso schwa', en: 'centring glide from mid-front towards schwa' },
    art: { it: 'Parti aperto-medio anteriore, mascella semi-aperta, glide verso /ə/.', en: 'Start open-mid front, jaw half-open, glide towards /ə/.' }, err: { it: 'Un lungo monottongo /ɛː/ o finale rotico.', en: 'A long monophthong /ɛː/ or rhotic ending.' }, drill: 'care / car · there / their' },
  { id: 'ua', ipa: 'ʊə', key: 'sure', type: 'centring', from: 'ʊ', to: 'ə', cls: { it: 'glide centripeto da quasi-posteriore arrotondata verso schwa', en: 'centring glide from near-back rounded towards schwa' },
    art: { it: 'Parti da /ʊ/ arrotondata; rilassa le labbra a neutro su /ə/.', en: 'Start from rounded /ʊ/; relax lips to neutral on /ə/.' }, err: { it: 'Molti parlanti RP la sostituiscono con /ɔː/.', en: 'Many RP speakers replace it with /ɔː/.' }, drill: 'tour / tore · poor / pour' },
];

/* --------------------------- General American --------------------------- */
const GA_MONO = [
  { id: 'ga-i', ipa: 'i', key: 'FLEECE', col: 'front', rounded: false, len: { it: 'tesa', en: 'tense' }, open3: { it: 'Chiusa', en: 'Close' }, tense: { it: 'Tesa', en: 'Tense' },
    cls: { it: 'chiusa · anteriore · non arrotondata · tesa', en: 'close · front · unrounded · tense' },
    art: { it: 'Lingua alta e avanzata; in GA spesso leggermente dittongata [ij].', en: 'Tongue high and forward; in GA often slightly diphthongised [ij].' }, err: { it: 'Confonderla con /ɪ/.', en: 'Confusing it with /ɪ/.' }, drill: 'feel / fill · seat / sit' },
  { id: 'ga-ih', ipa: 'ɪ', key: 'KIT', col: 'front', rounded: false, len: { it: 'lassa', en: 'lax' }, open3: { it: 'Chiusa', en: 'Close' }, tense: { it: 'Lassa', en: 'Lax' },
    cls: { it: 'quasi-chiusa · anteriore · non arrotondata · lassa', en: 'near-close · front · unrounded · lax' },
    art: { it: 'Rilassata, più bassa e arretrata di /i/.', en: 'Lax, lower and more retracted than /i/.' }, err: { it: 'Tenderla a /i/.', en: 'Tensing it to /i/.' }, drill: 'sit / seat · bit / beat' },
  { id: 'ga-eh', ipa: 'ɛ', key: 'DRESS', col: 'front', rounded: false, len: { it: 'lassa', en: 'lax' }, open3: { it: 'Semi-aperta', en: 'Mid' }, tense: { it: 'Lassa', en: 'Lax' },
    cls: { it: 'semi-aperta · anteriore · non arrotondata · lassa', en: 'open-mid · front · unrounded · lax' },
    art: { it: 'Mascella semi-aperta, lingua medio-bassa avanzata.', en: 'Jaw half-open, tongue mid-low forward.' }, err: { it: 'Alzarla a /ɪ/.', en: 'Raising it to /ɪ/.' }, drill: 'bed / bad · pen / pan' },
  { id: 'ga-ae', ipa: 'æ', key: 'TRAP', col: 'front', rounded: false, len: { it: 'lassa', en: 'lax' }, open3: { it: 'Aperta', en: 'Open' }, tense: { it: 'Lassa', en: 'Lax' },
    cls: { it: 'aperta · anteriore · non arrotondata · lassa', en: 'open · front · unrounded · lax' },
    art: { it: 'Molto aperta e avanzata; in GA spesso tesa/allungata davanti a nasali (æ-tensing).', en: 'Very open and forward; in GA often tensed/lengthened before nasals (æ-tensing).' }, err: { it: 'Chiuderla a /ɛ/.', en: 'Closing it to /ɛ/.' }, drill: 'cat / cot · man / men' },
  { id: 'ga-ah', ipa: 'ɑ', key: 'LOT · PALM', col: 'back', rounded: false, len: { it: 'tesa', en: 'tense' }, open3: { it: 'Aperta', en: 'Open' }, tense: { it: 'Tesa', en: 'Tense' },
    cls: { it: 'aperta · posteriore · non arrotondata', en: 'open · back · unrounded' },
    art: { it: 'Lingua bassa e arretrata; in GA LOT e PALM coincidono.', en: 'Tongue low and back; in GA LOT and PALM merge.' }, err: { it: 'Arrotondarla (RP /ɒ/).', en: 'Rounding it (RP /ɒ/).' }, drill: 'cot / caught · hot / hut' },
  { id: 'ga-aw', ipa: 'ɔ', key: 'THOUGHT', col: 'back', rounded: true, len: { it: 'tesa', en: 'tense' }, open3: { it: 'Semi-aperta', en: 'Mid' }, tense: { it: 'Tesa', en: 'Tense' },
    cls: { it: 'semi-aperta · posteriore · arrotondata', en: 'open-mid · back · rounded' },
    art: { it: 'Posteriore arrotondata; per molti parlanti GA si fonde con /ɑ/ (cot–caught merger).', en: 'Back rounded; for many GA speakers merges with /ɑ/ (cot–caught merger).' }, err: { it: '—', en: '—' }, drill: 'caught / cot · dawn / don' },
  { id: 'ga-uh', ipa: 'ʊ', key: 'FOOT', col: 'back', rounded: true, len: { it: 'lassa', en: 'lax' }, open3: { it: 'Chiusa', en: 'Close' }, tense: { it: 'Lassa', en: 'Lax' },
    cls: { it: 'quasi-chiusa · posteriore · arrotondata · lassa', en: 'near-close · back · rounded · lax' },
    art: { it: 'Alta-posteriore rilassata, labbra morbide.', en: 'High-back lax, lips soft.' }, err: { it: 'Allungarla a /u/.', en: 'Lengthening it to /u/.' }, drill: 'full / fool · pull / pool' },
  { id: 'ga-u', ipa: 'u', key: 'GOOSE', col: 'back', rounded: true, len: { it: 'tesa', en: 'tense' }, open3: { it: 'Chiusa', en: 'Close' }, tense: { it: 'Tesa', en: 'Tense' },
    cls: { it: 'chiusa · posteriore · arrotondata · tesa', en: 'close · back · rounded · tense' },
    art: { it: 'Alta posteriore; GA spesso anteriorizza e dittonga [uw].', en: 'High back; GA often fronts and diphthongises [uw].' }, err: { it: 'Accorciarla a /ʊ/.', en: 'Shortening it to /ʊ/.' }, drill: 'pool / pull · Luke / look' },
  { id: 'ga-strut', ipa: 'ʌ', key: 'STRUT', col: 'central', rounded: false, len: { it: 'lassa', en: 'lax' }, open3: { it: 'Semi-aperta', en: 'Mid' }, tense: { it: 'Lassa', en: 'Lax' },
    cls: { it: 'semi-aperta · centrale · non arrotondata · lassa', en: 'open-mid · central · unrounded · lax' },
    art: { it: 'Centrale medio-bassa, rilassata.', en: 'Central mid-low, lax.' }, err: { it: 'Arrotondarla.', en: 'Rounding it.' }, drill: 'cup / cop · luck / lock' },
  { id: 'ga-schwa', ipa: 'ə', key: { it: 'COMMA (atona)', en: 'COMMA (unstressed)' }, col: 'central', rounded: false, len: { it: 'lassa', en: 'lax' }, open3: { it: 'Semi-aperta', en: 'Mid' }, tense: { it: 'Lassa', en: 'Lax' },
    cls: { it: 'media · centrale · non arrotondata · atona', en: 'mid · central · unrounded · unstressed' },
    art: { it: 'Schwa in sillabe non accentate: la vocale più frequente.', en: 'Schwa in unstressed syllables: the most frequent vowel.' }, err: { it: 'Pronunciarla piena.', en: 'Pronouncing it fully.' }, drill: 'about · sofa · support' },
  { id: 'ga-schwa', ipa: 'ə', key: { it: 'COMMA (atona)', en: 'COMMA (unstressed)' }, col: 'central', rounded: false, len: { it: 'lassa', en: 'lax' }, open3: { it: 'Semi-aperta', en: 'Mid' }, tense: { it: 'Lassa', en: 'Lax' },
    cls: { it: 'media · centrale · non arrotondata · atona', en: 'mid · central · unrounded · unstressed' },
    art: { it: 'Schwa in sillabe non accentate: la vocale più frequente.', en: 'Schwa in unstressed syllables: the most frequent vowel.' }, err: { it: 'Pronunciarla piena.', en: 'Pronouncing it fully.' }, drill: 'about · sofa · support' },
  { id: 'ga-schwa', ipa: 'ə', key: { it: 'commA (atona)', en: 'commA (unstressed)' }, col: 'central', rounded: false, len: { it: 'lassa', en: 'lax' }, open3: { it: 'Semi-aperta', en: 'Mid' }, tense: { it: 'Lassa', en: 'Lax' },
    cls: { it: 'media · centrale · non arrotondata · atona · senza colore /r/', en: 'mid · central · unrounded · unstressed · no r-colouring' },
    art: { it: 'Come in RP: lingua rilassata al centro, mascella appena aperta, nessuna retroflessione.', en: 'As in RP: tongue relaxed centrally, jaw barely open, no retroflexion.' },
    err: { it: 'Aggiungere un colore /r/ dove non c’è la r scritta.', en: 'Adding r-colouring where there is no written r.' }, drill: 'about · sofa · banana' },
];

const GA_RCOL = [
  { id: 'ga-nurse', ipa: 'ɝ', key: { it: 'NURSE (tonica)', en: 'NURSE (stressed)' }, col: 'central', rounded: false, len: { it: 'tesa', en: 'tense' }, open3: { it: 'Semi-aperta', en: 'Mid' }, tense: { it: 'Tesa', en: 'Tense' }, rcol: true,
    cls: { it: 'vocale rotica · tonica · mid-centrale r-colorata', en: 'rhotic vowel · stressed · mid-central r-coloured' },
    art: { it: 'Schwa r-colorato ACCENTATO: lingua centrale con retroflessione o bunching simultaneo — il colore /r/ è dentro la vocale, non una /r/ separata.', en: 'STRESSED r-coloured schwa: central tongue with simultaneous retroflexion or bunching — the /r/ colour is within the vowel, not a separate /r/.' },
    err: { it: 'Separare vocale + /r/ alla maniera RP /ɜː/ + r.', en: 'Separating vowel + /r/ in RP fashion /ɜː/ + r.' }, drill: 'nurse · bird · work · her' },
  { id: 'ga-letter', ipa: 'ɚ', key: { it: 'lettER (atona)', en: 'lettER (unstressed)' }, col: 'central', rounded: false, len: { it: 'lassa', en: 'lax' }, open3: { it: 'Semi-aperta', en: 'Mid' }, tense: { it: 'Lassa', en: 'Lax' }, rcol: true,
    cls: { it: 'vocale rotica · atona · schwa r-colorato', en: 'rhotic vowel · unstressed · r-coloured schwa' },
    art: { it: 'Versione NON accentata di /ɝ/: schwa r-colorato breve, tipico delle sillabe finali.', en: 'UNSTRESSED version of /ɝ/: short r-coloured schwa, typical of final syllables.' },
    err: { it: 'Ridurla a schwa puro /ə/ senza colore rotico.', en: 'Reducing it to pure schwa /ə/ without rhotic colouring.' }, drill: 'butter · teacher · standard · doctor' },
];

const GA_DIPH = [
  { id: 'ga-ei', ipa: 'eɪ', key: 'FACE', type: 'closing', from: 'e', to: 'ɪ', cls: { it: 'glide chiudente anteriore', en: 'closing front glide' },
    art: { it: 'Parti close-mid anteriore, sali verso /ɪ/.', en: 'Start close-mid front, rise towards /ɪ/.' }, err: { it: 'Monottongo /eː/.', en: 'Monophthong /eː/.' }, drill: 'face / fess · day / debt' },
  { id: 'ga-ou', ipa: 'oʊ', key: 'GOAT', type: 'closing', from: 'o', to: 'ʊ', cls: { it: 'onset posteriore arrotondato → /ʊ/', en: 'back rounded onset → /ʊ/' },
    art: { it: "Onset più posteriore e chiuso dell'RP /əʊ/; labbra arrotondate fin dall'inizio.", en: "Onset more back and close than RP /əʊ/; lips rounded from the start." }, err: { it: "Usare l'onset centrale RP /əʊ/.", en: 'Using RP central onset /əʊ/.' }, drill: 'go / gaw · boat / bought' },
  { id: 'ga-ai', ipa: 'aɪ', key: 'PRICE', type: 'closing', from: 'a', to: 'ɪ', cls: { it: 'apertura centrale → /ɪ/', en: 'central opening → /ɪ/' },
    art: { it: 'Parti aperta centro-anteriore, chiudi verso /ɪ/.', en: 'Start open centre-front, close towards /ɪ/.' }, err: { it: 'Fermarsi a /a/.', en: 'Stopping at /a/.' }, drill: 'price / press · time / Tim' },
  { id: 'ga-au', ipa: 'aʊ', key: 'MOUTH', type: 'closing', from: 'a', to: 'ʊ', cls: { it: 'apertura → arrotondamento /ʊ/', en: 'opening → /ʊ/ rounding' },
    art: { it: 'Parti aperta, arrotonda progressivamente verso /ʊ/.', en: 'Start open, round progressively towards /ʊ/.' }, err: { it: '/a/ piatta.', en: 'Flat /a/.' }, drill: 'now / know · loud / lewd' },
  { id: 'ga-oi', ipa: 'ɔɪ', key: 'CHOICE', type: 'closing', from: 'ɔ', to: 'ɪ', cls: { it: 'posteriore arrotondata → /ɪ/', en: 'back rounded → /ɪ/' },
    art: { it: 'Parti aperto-medio posteriore arrotondata, avanza e sali a /ɪ/.', en: 'Start open-mid back rounded, advance and rise to /ɪ/.' }, err: { it: 'Eliminare il glide.', en: 'Eliminating the glide.' }, drill: 'boy / bay · coin / cane' },
  { id: 'ga-near', ipa: 'ɪr', key: 'NEAR', type: 'centring', from: 'ɪ', to: 'r', cls: { it: '/ɪ/ → lingua raccolta verso /r/', en: '/ɪ/ → tongue bunching toward /r/' },
    art: { it: 'Parti come /ɪ/, poi la lingua sale e si raccoglie verso /r/.', en: 'Start as /ɪ/, then the tongue rises and bunches toward /r/.' }, err: { it: 'Dire /ɪə/ all’inglese.', en: 'Saying RP /ɪə/.' }, drill: 'near · beer · here' },
  { id: 'ga-square', ipa: 'ɛr', key: 'SQUARE', type: 'centring', from: 'ɛ', to: 'r', cls: { it: '/ɛ/ → lingua raccolta verso /r/', en: '/ɛ/ → tongue bunching toward /r/' },
    art: { it: 'Parti come /ɛ/, poi la lingua sale e si raccoglie verso /r/.', en: 'Start as /ɛ/, then the tongue rises and bunches toward /r/.' }, err: { it: 'Dire /eə/ all’inglese.', en: 'Saying RP /eə/.' }, drill: 'square · hair · care' },
  { id: 'ga-cure', ipa: 'ʊr', key: 'CURE', type: 'centring', from: 'ʊ', to: 'r', cls: { it: '/ʊ/ → lingua raccolta verso /r/', en: '/ʊ/ → tongue bunching toward /r/' },
    art: { it: 'Parti come /ʊ/, poi la lingua sale e si raccoglie verso /r/.', en: 'Start as /ʊ/, then the tongue rises and bunches toward /r/.' }, err: { it: 'Dire /ʊə/ all’inglese.', en: 'Saying RP /ʊə/.' }, drill: 'cure · tour · sure' },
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
  ['go', '/əʊ/', { it: '/oʊ/ — onset più chiuso', en: '/oʊ/ — closer onset' }],
  ['bath', '/ɑː/', '/æ/'],
  ['work', '/ɜː/', { it: '/ɝ/ — vocale rotica', en: '/ɝ/ — rhotic vowel' }],
  ['letter', '/ə/', { it: '/ɚ/ — schwa rotico', en: '/ɚ/ — rhotic schwa' }],
  ['beer · hair · sure', { it: 'dittonghi centripeti', en: 'centring diphthongs' }, { it: 'finali rotiche con /r/', en: 'rhotic endings with /r/' }],
];

const QUIZ = [
  { q: { it: 'RP · Chiusa, posteriore, arrotondata, lunga, tesa?', en: 'RP · Close, back, rounded, long, tense?' }, a: 'uː', opts: ['iː', 'uː', 'ɔː', 'ɑː'] },
  { q: { it: 'RP · Aperta, anteriore, non arrotondata, lassa?', en: 'RP · Open, front, unrounded, lax?' }, a: 'æ', opts: ['æ', 'e', 'ʌ', 'ɒ'] },
  { q: { it: 'RP · Media, centrale, non arrotondata, atona?', en: 'RP · Mid, central, unrounded, unstressed?' }, a: 'ə', opts: ['ɜː', 'ʌ', 'ə', 'ɪ'] },
  { q: { it: 'Tensione: quale coppia è tesa / lassa?', en: 'Tension: which pair is tense / lax?' }, a: 'iː–ɪ', opts: ['iː–ɪ', 'ɪ–iː', 'e–æ', 'ʌ–ɒ'] },
  { q: { it: 'GA · Vocale rotica TONICA di "nurse"?', en: 'GA · STRESSED rhotic vowel of "nurse"?' }, a: 'ɝ', opts: ['ɝ', 'ɚ', 'ɜː', 'ɔː'] },
  { q: { it: 'GA · Il dittongo di "goat"?', en: 'GA · The diphthong of "goat"?' }, a: 'oʊ', opts: ['əʊ', 'oʊ', 'ɔː', 'uː'] },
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

const Badge = ({ label, value, tone = 'cyan' }) => {
  const L = useL();
  return (
    <div className={`rounded-lg border px-2.5 py-1.5 ${tone === 'orange' ? 'border-orange-400/30 bg-orange-500/5' : 'border-cyan-500/20 bg-cyan-500/5'}`}>
      <div className="text-[9px] font-bold uppercase tracking-widest text-slate-500">{label}</div>
      <div className={`text-xs font-bold ${tone === 'orange' ? 'text-orange-200' : 'text-cyan-100'}`}>{L(value)}</div>
    </div>
  );
};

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
  const T = useT();
  const L = useL();
  const accent = v.rcol ? 'lime' : v.rounded ? 'orange' : 'cyan';
  const chip = v.rcol ? 'bg-lime-500/15 text-lime-300' : v.rounded ? 'bg-orange-500/15 text-orange-300' : 'bg-cyan-500/15 text-cyan-200';
  return (
    <div id={`rp-${v.id}`} data-testid={`vowel-card-${v.id}`}
      className={`scroll-mt-24 rounded-2xl border transition-all duration-300 ${open ? 'border-orange-400/60 bg-slate-900/80 shadow-[0_0_34px_-12px_rgba(251,146,60,0.5)]' : 'border-cyan-500/15 bg-slate-900/50 hover:border-cyan-400/40'}`}>
      <button onClick={onToggle} className="flex w-full items-center gap-4 px-5 py-4 text-left">
        <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-2xl font-black ${chip}`}>{v.ipa}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-bold text-white">{L(v.key)}</span>
          <span className="block truncate text-xs tracking-wider text-slate-400">{L(v.cls)}</span>
        </span>
        {v.rcol && <span className="hidden shrink-0 rounded-full bg-lime-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-lime-300 sm:inline">{T('r-colorata', 'r-coloured')}</span>}
        <ChevronDown size={18} className={`shrink-0 text-slate-400 transition-transform duration-300 ${open ? 'rotate-180 text-orange-300' : ''}`} />
      </button>
      <div className={`grid transition-all duration-300 ${open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
        <div className="overflow-hidden">
          <div className="space-y-4 px-5 pb-5 pt-1">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Badge label={T('Apertura', 'Opening')} value={v.open3} />
              <Badge label={T('Tensione', 'Tension')} value={v.tense} tone={L(v.tense) === 'Tesa' || L(v.tense) === 'Tense' ? 'orange' : 'cyan'} />
              <Badge label={T('Durata', 'Length')} value={v.len} />
              <Badge label={T('Labbra', 'Lips')} value={v.rounded ? T('Arrotondate', 'Rounded') : T('Distese', 'Spread')} tone={v.rounded ? 'orange' : 'cyan'} />
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300/70">{T('Articolazione', 'Articulation')}</div>
              <p className="mt-1 text-sm leading-relaxed text-slate-200">{L(v.art)}</p>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-orange-300/80">{T('Errore comune', 'Common error')}</div>
              <p className="mt-1 text-sm leading-relaxed text-slate-300">{L(v.err)}</p>
            </div>
            <div className="rounded-xl border border-cyan-500/20 bg-slate-950/50 px-4 py-3">
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{T('Drill · coppie minime', 'Drill · minimal pairs')}</div>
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
  const T = useT();
  const L = useL();
  usePageMeta({ title: T('Vocali RP e US: un tour segmentale — Vocal Fitness®', 'RP and US Vowels: a segmental tour — Vocal Fitness®'), canonicalPath: '/lezioni/vocali-rp-us' });

  useEffect(() => { window.scrollTo(0, 0); }, []);
  const [open, setOpen] = useState({});
  const toggle = (id) => setOpen((o) => ({ ...o, [id]: !o[id] }));
  const jumpTo = useCallback((id) => {
    setOpen((o) => ({ ...o, [id]: true }));
    requestAnimationFrame(() => { const el = document.getElementById(`rp-${id}`); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  }, []);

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
      <style>{`${STYLES}@keyframes vtBar{from{transform:scaleX(0)}to{transform:scaleX(1)}}.vt-bar{transform-origin:left;animation:vtBar 1s cubic-bezier(.2,.7,.2,1) both}.vt-reveal{opacity:0;transform:translateY(22px);transition:opacity .7s ease,transform .7s cubic-bezier(.2,.7,.2,1)}.vt-reveal.vt-in{opacity:1;transform:none}@media (prefers-reduced-motion:reduce){.vt-reveal{opacity:1;transform:none;transition:none}}`}</style>
      <div className="pointer-events-none fixed inset-0 z-0 opacity-[0.5]" style={{ backgroundImage: 'linear-gradient(rgba(34,211,238,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,0.5) 1px, transparent 1px)', backgroundSize: '44px 44px', maskImage: 'radial-gradient(ellipse at 50% 0%, black 25%, transparent 75%)', WebkitMaskImage: 'radial-gradient(ellipse at 50% 0%, black 25%, transparent 75%)' }} />

      <nav className="sticky top-0 z-40 border-b border-cyan-500/15 bg-slate-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link to="/" data-testid="vt-home-link" className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-cyan-300/70 transition-colors hover:text-orange-300"><ArrowLeft size={14} /> Vocal Fitness®</Link>
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">{T('Lezione · Fonetica articolatoria', 'Lesson · Articulatory phonetics')}</span>
          <div className="flex items-center gap-3">
            <Link to="/lezioni/consonanti-rp-us" data-testid="vt-consonants-link" className="hidden text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-orange-300 sm:inline">{T('Consonanti RP e US →', 'RP and US Consonants →')}</Link>
            <LangToggle />
          </div>
        </div>
      </nav>

      <main className="relative z-10 mx-auto max-w-6xl px-4 pb-28 sm:px-6">
        {/* HERO */}
        <section className="pt-16 pb-12 text-center sm:pt-24">
          <Reveal>
            <Kicker>{T('RP & General American · Un tour segmentale', 'RP & General American · A segmental tour')}</Kicker>
            <h1 className="mx-auto max-w-4xl font-black leading-[1.05] tracking-tight">
              <span className="block text-2xl text-slate-300 sm:text-3xl lg:text-4xl">{T('Vocali RP e US', 'RP and US Vowels')}</span>
              <span className="mt-2 block bg-gradient-to-r from-orange-400 via-amber-300 to-orange-400 bg-clip-text text-4xl text-transparent sm:text-5xl lg:text-6xl">{T('Posiziona. Modella. Senti il contrasto.', 'Position. Shape. Feel the contrast.')}</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base font-semibold text-white sm:text-lg">{T('Dalla griglia semplice al trapezoide IPA: altezza, apertura, arretramento, arrotondamento, durata e tensione — fino alle vocali rotiche del General American.', 'From simple grid to IPA trapezium: height, openness, backness, rounding, length and tension — through to the rhotic vowels of General American.')}</p>
          </Reveal>
          <Reveal delay={120} className="mx-auto mt-10 grid max-w-3xl gap-4 sm:grid-cols-3">
            {[
              { icon: Target, t: T('Classifica', 'Classify'), d: T('Altezza, apertura, arretramento, arrotondamento, durata, tensione.', 'Height, openness, backness, rounding, length, tension.') },
              { icon: GraduationCap, t: T('Produci', 'Produce'), d: T('Descrivi la postura di lingua, labbra e mascella per ogni fono.', 'Describe the posture of tongue, lips and jaw for each phone.') },
              { icon: Move, t: T('Confronta', 'Compare'), d: T('RP vs General American, incluse le vocali rotiche.', 'RP vs General American, including rhotic vowels.') },
            ].map((o) => (
              <div key={typeof o.t === 'string' ? o.t : o.t.it} className="rounded-2xl border border-cyan-500/15 bg-slate-900/50 p-5 text-left transition-all duration-300 hover:-translate-y-1 hover:border-orange-400/40">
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
            <Kicker>{T('Riferimento · Due viste', 'Reference · Two views')}</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">{T('Prima la griglia, poi il trapezoide', 'Grid first, then the trapezium')}</h2>
            <p className="mx-auto mt-3 max-w-2xl text-slate-400">{T('La griglia 3×4 semplifica l\'ingresso (chiuse · semi-aperte · aperte); il trapezoide IPA mostra la mappa completa con i suoni del Nord America. Tocca una vocale: la sezione della testa mostra lingua, labbra e mascella.', 'The 3×4 grid simplifies entry (close · mid · open); the IPA trapezium shows the complete map with North American sounds. Tap a vowel: the head section shows tongue, lips and jaw.')}</p>
          </Reveal>
          <Reveal><RefExplorer mono={MONO} diph={DIPH} ga={[...GA_MONO, ...GA_RCOL]} pos={POS} onJump={jumpTo} /></Reveal>
          <Reveal className="mx-auto mt-4 flex max-w-3xl items-start gap-3 rounded-2xl border border-orange-400/20 bg-orange-500/[0.05] p-4 text-sm text-slate-300">
            <BookOpen size={18} className="mt-0.5 shrink-0 text-orange-400" />
            <p>{T(<>La griglia è volutamente organizzata su <strong className="text-white">3 righe × 4 colonne</strong> per un primo approccio in <strong className="text-white">chiuse · semi-aperte · aperte</strong>, prima di introdurre il trapezoide. Impianto ispirato al lavoro di <a href="https://adrianunderhill.com/sound-foundations-the-book/" target="_blank" rel="noopener noreferrer" className="text-cyan-300 underline decoration-cyan-500/40 underline-offset-2 hover:text-orange-300">Adrian Underhill, <em>Sound Foundations</em></a>.</>, <>The grid is deliberately organised as <strong className="text-white">3 rows × 4 columns</strong> for an initial approach in <strong className="text-white">close · mid · open</strong>, before introducing the trapezium. Framework inspired by the work of <a href="https://adrianunderhill.com/sound-foundations-the-book/" target="_blank" rel="noopener noreferrer" className="text-cyan-300 underline decoration-cyan-500/40 underline-offset-2 hover:text-orange-300">Adrian Underhill, <em>Sound Foundations</em></a>.</>)}</p>
          </Reveal>
        </section>

        {/* SIX DIMENSIONS */}
        <section className="py-12">
          <Reveal className="mb-10 text-center">
            <Kicker>{T('Il metodo', 'The method')}</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">{T('Le dimensioni che classificano una vocale', 'The dimensions that classify a vowel')}</h2>
            <p className="mx-auto mt-3 max-w-2xl text-slate-400">{T('Di\' la classificazione prima della parola chiave.', 'Say the classification before the key word.')}</p>
          </Reveal>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { icon: Ruler, t: T('Altezza / Apertura', 'Height / Openness'), d: T('Quanto la lingua è vicina al palato: chiusa, semi-aperta, aperta.', 'How close the tongue is to the palate: close, mid, open.') },
              { icon: Move, t: T('Arretramento', 'Backness'), d: T('Parte anteriore, centrale o posteriore della lingua.', 'Front, central or back part of the tongue.') },
              { icon: Circle, t: T('Arrotondamento', 'Rounding'), d: T('Labbra arrotondate o distese.', 'Lips rounded or spread.') },
              { icon: Layers, t: T('Durata', 'Length'), d: T('Lunga (ː), breve o con glide (dittongo).', 'Long (ː), short or with glide (diphthong).') },
              { icon: Gauge, t: T('Tensione', 'Tension'), d: T('Tesa (muscolatura attiva, tipica delle lunghe) vs lassa (rilassata, centralizzata).', 'Tense (active musculature, typical of long vowels) vs lax (relaxed, centralised).') },
              { icon: Sparkles, t: T('Coloritura /r/', '/r/ colouring'), d: T('Solo in GA: le vocali rotiche /ɝ/ (tonica) e /ɚ/ (atona) incorporano la /r/.', 'Only in GA: the rhotic vowels /ɝ/ (stressed) and /ɚ/ (unstressed) incorporate the /r/.') },
            ].map((o, i) => (
              <Reveal key={typeof o.t === 'string' ? o.t : o.t.it} delay={i * 70}>
                <div className="group h-full rounded-2xl border border-cyan-500/15 bg-slate-900/50 p-6 transition-all duration-300 hover:border-cyan-400/50 hover:bg-slate-900/80">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-300 transition-colors group-hover:bg-orange-500/15 group-hover:text-orange-300"><o.icon size={20} /></div>
                  <div className="mt-4 text-lg font-black text-white">{o.t}</div>
                  <p className="mt-1 text-sm leading-relaxed text-slate-400">{o.d}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        <VowelDimensions mono={MONO} pos={POS} />

        {/* RP MAP */}
        <section className="py-12">
          <Reveal className="mb-8 text-center">
            <Kicker>{T('RP · La mappa', 'RP · The map')}</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">{T('Tocca un fono per saltarci dentro', 'Tap a phone to jump to its card')}</h2>
            <p className="mx-auto mt-3 max-w-2xl text-slate-400"><span className="text-cyan-300">●</span> {T('non arrotondata', 'unrounded')} · <span className="text-orange-300">●</span> {T('arrotondata', 'rounded')}.</p>
          </Reveal>
          <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
            <Reveal className="rounded-3xl border border-cyan-500/15 bg-slate-900/40 p-5">
              <div className="mx-auto aspect-[4/3] w-full max-w-md"><VowelQuad points={rpPoints} /></div>
              <p className="mt-3 text-center text-xs uppercase tracking-widest text-slate-500">{T('Schema della posizione linguale', 'Tongue position diagram')}</p>
            </Reveal>
            <Reveal delay={120} className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-3">
              {MONO.map((v) => (
                <button key={v.id} data-testid={`vowel-map-chip-${v.id}`} onClick={() => jumpTo(v.id)}
                  className={`group flex flex-col items-center justify-center rounded-xl border px-2 py-3 transition-all duration-200 hover:-translate-y-0.5 ${v.rounded ? 'border-orange-500/20 bg-orange-500/5 hover:border-orange-400/60' : 'border-cyan-500/20 bg-cyan-500/5 hover:border-cyan-400/60'}`}>
                  <span className={`text-xl font-black ${v.rounded ? 'text-orange-300' : 'text-cyan-200'}`}>{v.ipa}</span>
                  <span className="mt-0.5 text-[11px] font-semibold text-slate-400 group-hover:text-white">{L(v.key)}</span>
                </button>
              ))}
            </Reveal>
          </div>
        </section>

        {/* RP MONOPHTHONGS */}
        <section className="py-8">
          <Reveal className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <Kicker>{T('RP · Target stabili', 'RP · Stable targets')}</Kicker>
              <h2 className="text-3xl font-black tracking-tight sm:text-4xl"><span className="bg-gradient-to-r from-orange-400 to-amber-300 bg-clip-text text-transparent">12</span> {T('monottonghi', 'monophthongs')}</h2>
            </div>
            <button onClick={() => setOpen(MONO.every((v) => open[v.id]) ? {} : Object.fromEntries(MONO.map((v) => [v.id, true])))} data-testid="vt-toggle-all-mono"
              className="rounded-full border border-cyan-500/30 bg-slate-900/60 px-4 py-2 text-[11px] font-bold uppercase tracking-widest text-cyan-200 transition-colors hover:border-orange-400 hover:text-orange-200">{MONO.every((v) => open[v.id]) ? T('Comprimi tutto', 'Collapse all') : T('Espandi tutto', 'Expand all')}</button>
          </Reveal>
          {['front', 'central', 'back'].map((col) => (
            <div key={col} className="mb-8">
              <div className="mb-3 text-[11px] font-bold uppercase tracking-[0.3em] text-slate-500">{L(COL_LABEL[col])}</div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {MONO.filter((v) => v.col === col).map((v) => <Reveal key={v.id}><VowelCard v={v} open={!!open[v.id]} onToggle={() => toggle(v.id)} /></Reveal>)}
              </div>
            </div>
          ))}
        </section>

        {/* RP DIPHTHONGS */}
        <section id="rp-diphthongs" className="py-12">
          <Reveal className="mb-8 text-center">
            <Kicker>{T('RP · Target in movimento', 'RP · Targets in motion')}</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl"><span className="bg-gradient-to-r from-orange-400 to-amber-300 bg-clip-text text-transparent">8</span> {T('dittonghi che scivolano', 'gliding diphthongs')}</h2>
            <p className="mx-auto mt-3 max-w-2xl text-slate-400">{T('Tocca un dittongo e guarda il glide.', 'Tap a diphthong and watch the glide.')}</p>
          </Reveal>
          <DiphBlock list={DIPH} sel={selRP} setSel={setSelRP} replay={replayRP} setReplay={setReplayRP} testPrefix="diph" />
        </section>

        {/* GENERAL AMERICAN */}
        <section className="py-12">
          <Reveal className="mb-8 text-center">
            <Kicker>{T('General American · Il confronto completo', 'General American · The complete comparison')}</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">{T(<>Le vocali <span className="bg-gradient-to-r from-lime-400 to-emerald-300 bg-clip-text text-transparent">US</span></>, <>The <span className="bg-gradient-to-r from-lime-400 to-emerald-300 bg-clip-text text-transparent">US</span> vowels</>)}</h2>
            <p className="mx-auto mt-3 max-w-2xl text-slate-400">{T(<>GA è <strong className="text-white">rotica</strong> (la /r/ si pronuncia sempre), molti parlanti fondono LOT/THOUGHT (<em>cot–caught merger</em>) e possiede vere <strong className="text-white">vocali rotiche</strong>. Nel trapezoide i foni GA sono evidenziati in verde.</>, <>GA is <strong className="text-white">rhotic</strong> (/r/ is always pronounced), many speakers merge LOT/THOUGHT (<em>cot–caught merger</em>) and it has true <strong className="text-white">rhotic vowels</strong>. In the trapezium GA phones are highlighted in green.</>)}</p>
          </Reveal>

          <Reveal className="mb-10 overflow-hidden rounded-3xl border border-lime-400/20 bg-slate-900/40 p-5">
            <div className="mx-auto aspect-[4/3] w-full max-w-md"><VowelQuad points={gaPoints} /></div>
            <p className="mt-3 text-center text-xs uppercase tracking-widest text-slate-500"><span className="text-lime-400">●</span> {T('suoni del Nord America sul trapezoide', 'North American sounds on the trapezium')}</p>
          </Reveal>

          <div className="mb-4 text-[11px] font-bold uppercase tracking-[0.3em] text-slate-500">{T('Monottonghi GA', 'GA Monophthongs')}</div>
          <div className="mb-10 grid grid-cols-1 gap-3 md:grid-cols-2">
            {GA_MONO.map((v) => <Reveal key={v.id}><VowelCard v={v} open={!!open[v.id]} onToggle={() => toggle(v.id)} /></Reveal>)}
          </div>

          <div className="mb-4 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.3em] text-lime-300/80"><Sparkles size={14} /> {T('Vocali rotiche r-colored', 'R-coloured rhotic vowels')}</div>
          <div className="mb-6 grid grid-cols-1 gap-3 md:grid-cols-2">
            {GA_RCOL.map((v) => <Reveal key={v.id}><VowelCard v={v} open={!!open[v.id]} onToggle={() => toggle(v.id)} /></Reveal>)}
          </div>
          <Reveal className="mb-10 overflow-hidden rounded-2xl border border-lime-400/20 bg-slate-900/50">
            <div className="border-b border-lime-400/15 px-5 py-3 text-[11px] font-bold tracking-widest text-lime-300/80">{T('Sequenze rotiche GA (vocale + /r/)', 'GA rhotic sequences (vowel + /r/)')}</div>
            <table className="w-full text-left text-sm">
              <thead><tr className="text-[10px] uppercase tracking-wider text-slate-500"><th className="px-5 py-2 font-bold">IPA</th><th className="px-3 py-2 font-bold">{T('Set lessicale', 'Lexical set')}</th><th className="px-3 py-2 font-bold">{T('Esempi', 'Examples')}</th></tr></thead>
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

          <div className="mb-4 text-[11px] font-bold uppercase tracking-[0.3em] text-slate-500">{T('Dittonghi GA', 'GA Diphthongs')}</div>
          <DiphBlock list={GA_DIPH} sel={selGA} setSel={setSelGA} replay={replayGA} setReplay={setReplayGA} testPrefix="ga-diph" tone="lime" />
        </section>

        {/* RP vs US CONTRASTS */}
        <section className="py-12">
          <Reveal className="mb-8 text-center">
            <Kicker>{T('RP ↔ US · I contrasti chiave', 'RP ↔ US · Key contrasts')}</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">{T('Stessa parola, target diverso', 'Same word, different target')}</h2>
          </Reveal>
          <Reveal className="mx-auto max-w-3xl overflow-hidden rounded-2xl border border-orange-400/25 bg-slate-900/50">
            <table className="w-full text-left text-sm">
              <thead><tr className="text-[10px] uppercase tracking-wider text-slate-500"><th className="px-5 py-3 font-bold">{T('Parola', 'Word')}</th><th className="px-3 py-3 font-bold">RP</th><th className="px-3 py-3 font-bold">US</th></tr></thead>
              <tbody>
                {CONTRASTS.map((r) => (
                  <tr key={r[0]} className="border-t border-slate-800/80">
                    <td className="px-5 py-2.5 font-semibold text-white">{r[0]}</td>
                    <td className="px-3 py-2.5 font-mono text-cyan-200">{typeof r[1] === 'string' ? r[1] : L(r[1])}</td>
                    <td className="px-3 py-2.5 font-mono text-lime-200">{typeof r[2] === 'string' ? r[2] : L(r[2])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Reveal>
        </section>

        {/* QUIZ */}
        <section className="py-12">
          <Reveal className="mb-8 text-center">
            <Kicker>{T('Metti alla prova', 'Test yourself')}</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">{T('Quiz: nomina quella vocale', 'Quiz: name that vowel')}</h2>
          </Reveal>
          <div className="grid gap-4 md:grid-cols-2">
            {QUIZ.map((q, qi) => {
              const picked = answers[qi];
              return (
                <Reveal key={qi} delay={qi * 60}>
                  <div data-testid={`quiz-q-${qi}`} className="h-full rounded-2xl border border-cyan-500/15 bg-slate-900/50 p-5">
                    <div className="flex items-start gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-orange-500/15 text-sm font-black text-orange-300">{qi + 1}</span>
                      <p className="pt-1 text-base font-semibold text-white">{L(q.q)}</p>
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
            <div className="text-sm font-bold uppercase tracking-widest text-slate-400">{T('Punteggio', 'Score')}</div>
            <div data-testid="quiz-score" className="text-5xl font-black"><span className="bg-gradient-to-r from-orange-400 to-amber-300 bg-clip-text text-transparent">{score}</span><span className="text-slate-600"> / {QUIZ.length}</span></div>
            {answeredAll && <p className="text-sm text-slate-300" data-testid="quiz-result-msg">{score === QUIZ.length ? T('Perfetto! Classifichi come un fonetista. 🎯', 'Perfect! You classify like a phonetician. 🎯') : T('Buon inizio — rivedi i foni e riprova.', 'Good start — review the phones and try again.')}</p>}
            {Object.keys(answers).length > 0 && <button onClick={() => setAnswers({})} data-testid="quiz-reset" className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 px-5 py-2.5 text-[11px] font-bold uppercase tracking-widest text-cyan-200 transition-colors hover:border-orange-400 hover:text-orange-200"><RotateCcw size={14} /> {T('Ricomincia', 'Restart')}</button>}
          </Reveal>
        </section>

        {/* CTA */}
        <section className="py-12">
          <Reveal className="relative overflow-hidden rounded-3xl border border-orange-400/30 bg-gradient-to-br from-slate-900 to-slate-950 p-10 text-center">
            <Sparkles className="mx-auto mb-4 text-orange-400" size={28} />
            <h2 className="text-2xl font-black tracking-tight sm:text-3xl">{T('Classifica, senti, verifica — ogni giorno', 'Classify, feel, check — every day')}</h2>
            <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
              <button onClick={() => document.getElementById('rp-i')?.scrollIntoView({ behavior: 'smooth' })} data-testid="vt-back-to-map"
                className="inline-flex items-center gap-2 rounded-full bg-orange-500 px-8 py-4 text-sm font-bold uppercase tracking-wider text-slate-950 shadow-[0_0_32px_rgba(251,146,60,0.55)] transition-all duration-300 hover:scale-105 hover:bg-orange-400"><Flag size={18} /> {T('Torna ai foni', 'Back to phones')}</button>
              <Link to="/lezioni/consonanti-rp-us" data-testid="vt-consonants-cta" className="inline-flex items-center gap-2 rounded-full border border-cyan-400/40 bg-slate-900/80 px-7 py-4 text-sm font-bold uppercase tracking-wider text-cyan-100 transition-all duration-300 hover:scale-105 hover:border-orange-400">{T('Lezione sulle consonanti', 'Consonants lesson')} <ArrowRight size={18} /></Link>
              <Link to="/scopri-il-tuo-livello" data-testid="vt-level-test-link" className="inline-flex items-center gap-2 rounded-full border border-cyan-400/40 bg-slate-900/80 px-7 py-4 text-sm font-bold uppercase tracking-wider text-cyan-100 transition-all duration-300 hover:scale-105 hover:border-orange-400">{T('Fai il test di pronuncia', 'Take the pronunciation test')} <ArrowRight size={18} /></Link>
            </div>
          </Reveal>
        </section>
      </main>
    </div>
  );
}

/* ---------------------- diphthong block (RP + GA) ---------------------- */
function DiphBlock({ list, sel, setSel, replay, setReplay, testPrefix, tone = 'orange' }) {
  const L = useL();
  const T = useT();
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
              <div className="text-[11px] font-bold tracking-widest text-cyan-300/70">{sel.from} → {sel.to} · {sel.type === 'closing' ? T('chiudente', 'closing') : T('centripeto', 'centring')}</div>
            </div>
            <button onClick={() => setReplay((r) => r + 1)} data-testid={`${testPrefix}-replay`} className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 px-3 py-1.5 text-[11px] font-bold uppercase tracking-widest text-cyan-200 transition-colors hover:border-orange-400 hover:text-orange-200"><RotateCcw size={13} /> {T('Rivedi', 'Replay')}</button>
          </div>
          <p className="mt-4 text-sm font-semibold text-slate-200">{L(sel.cls)}</p>
          <div className="mt-4"><div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300/70">{T('Articolazione', 'Articulation')}</div><p className="mt-1 text-sm leading-relaxed text-slate-300">{L(sel.art)}</p></div>
          <div className="mt-3"><div className="text-[10px] font-bold uppercase tracking-widest text-orange-300/80">{T('Errore comune', 'Common error')}</div><p className="mt-1 text-sm leading-relaxed text-slate-300">{L(sel.err)}</p></div>
          <div className="mt-4 rounded-xl border border-cyan-500/20 bg-slate-950/50 px-4 py-3"><div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Drill</div><p className="mt-1 font-mono text-base text-cyan-100">{sel.drill}</p></div>
        </div>
      </Reveal>
      <Reveal delay={100} className="order-1 rounded-3xl border border-cyan-500/15 bg-slate-900/40 p-5 lg:order-2">
        <div className="mx-auto aspect-[4/3] w-full max-w-md"><VowelQuad glide={glide} replayKey={replay} /></div>
        <p className="mt-3 text-center text-xs uppercase tracking-widest text-slate-500"><span className="text-cyan-300">●</span> {T('inizio', 'start')} → <span className="text-orange-300">○</span> target · {T('il primo elemento è il più lungo', 'the first element is the longest')}</p>
      </Reveal>
    </div>
  );
}
