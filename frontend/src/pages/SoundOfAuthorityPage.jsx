import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Loader2 } from 'lucide-react';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { LectureUpsell } from '../components/lecture/LectureUpsell';
import { WindowBanner, ResourcesNotice } from '../components/lecture/WindowNotice';
import LMSPremiumPaywall from '../components/LMSPremiumPaywall';
import { useLanguage } from '../context/LanguageContext';
import { academicCredentials, methodDevelopment, appliedPractice, professorMedia } from '../data/professorBio';
import { Hero } from '../components/lecture/Hero';
import { PromiseSection as PromiseBlock, Why, LayersBlock } from '../components/lecture/Intro';
import { Agenda, Toolkit } from '../components/lecture/Agenda';
import { CaseTrump, CaseQueen, CaseBoardroom } from '../components/lecture/Cases';
import { Practice } from '../components/lecture/Practice';
import { Closing, Thanks } from '../components/lecture/Closing';
import { References } from '../components/lecture/References';
import { ToolsDock } from '../components/lecture/ToolsDock';
import { MONO } from '../components/lecture/ui';
import { LectureTeaser } from '../components/lecture/LectureTeaser';
import { HomeworkPanel } from '../components/lecture/HomeworkPanel';
import { AssessmentOffer } from '../components/lecture/AssessmentOffer';
import { LectureCountdown, CountdownBack, useUnlocked } from '../components/lecture/LectureCountdown';
import { WhoIsSpeaking } from '../components/lecture/WhoIsSpeaking';

const API = process.env.REACT_APP_BACKEND_URL;
// 4 Nov 2026, 14:30 CET (= 13:30 UTC)
const UNLOCK_AT = Date.parse('2026-11-04T13:30:00Z');

const T = {
  it: { date: 'Data', time: 'Orario', venue: 'Luogo', credits: 'Punti evento', promise: 'La promessa', contents: 'Contenuto del seminario', today: 'Oggi',
    toolkitTitle: 'Il kit per ascoltare una voce', case: 'Caso', fourThings: 'Quattro cose da ascoltare', relative: 'frequenza relativa, non percentuali', reading: 'La lettura comunicativa',
    activity: 'Attività', whyChanged: 'Perché è cambiato: da accento di classe a standard, e poi oltre', lessonFor: 'Lezione per chi comunica', openLab: 'Apri il Phonetic Lab', inside: 'Dentro ogni scheda',
    speaker: 'Il relatore', questions: 'Domande', thankYou: 'Grazie', furtherReading: 'Approfondimenti', resourcesTitle: 'Risorse e fonti', resourcesSub: 'Tutti i riferimenti bibliografici, gli strumenti e i link citati nel seminario.',
    source: 'Fonte', replaySegment: 'Riascolta il segmento', classroom: 'Modalità aula', exitClassroom: 'Esci dalla modalità aula', rTap: 'Ho sentito una /r/', rHint: 'Avvia il video e tocca a ogni /r/ dopo vocale', rYouCounted: 'Hai contato', rRealCount: 'erano', rCaught: 'Prese', rMissed: 'Mancate', rRetry: 'Riprova', rSavedFirst: 'Primo tentativo salvato in classifica:', rOnlyFirst: 'In classifica conta solo il primo tentativo:', lbShow: 'Classifica di aula', podiumOpen: 'Premia i vincitori', podiumEyebrow: 'Campioni di ascolto /r/', lbHide: 'Nascondi classifica', lbTitle: 'Classifica /r/', lbLive: 'live', lbEmpty: 'Ancora nessun risultato: guarda la clip e conta le /r/.', lbYou: 'La tua posizione:', lbRule: 'Punteggio 0–100: premia le /r/ prese e penalizza i tocchi a vuoto. Conta solo il primo tentativo.', pronOld: 'Anni ’50 · RP conservativo', pronNew: 'Oggi · SSBE', playSequence: 'Riproduci in fila: 1957 → 2015', nowPlaying: 'In riproduzione', compareBroadcasts: 'Ascolta e confronta: 1957 contro 2015 — concentrati su "happy", "had", "that"', search: 'Cerca autore, titolo, rivista…', all: 'Tutti', gSeminar: 'Seminario', gMethod: 'Metodo e piattaforma', gBackground: 'Fonetica di base', noResults: 'Nessun riferimento trovato.', tools: 'Strumenti e materiali', backToResources: 'Torna alle risorse della lecture', dockTab: 'STRUMENTI', dockTitle: 'Strumenti Vocal Fitness®', dockHint: 'Si aprono qui, senza lasciare la lecture. Premi R per aprire o chiudere il pannello.', dockFull: 'Apri a pagina intera', openInLab: 'Apri nel Vocal Tract Lab',
    nav: [['whois', 'Chi parla'], ['promise', 'Promessa'], ['agenda', 'Programma'], ['toolkit', 'Toolkit'], ['case-trump', 'Caso 1'], ['case-queen', 'Caso 2'], ['case-boardroom', 'Caso 3'], ['lab', 'Lab'], ['exercises', 'Esercizi'], ['speaker', 'Relatore'], ['compito', 'Compito'], ['resources', 'Risorse']] },
  en: { date: 'Date', time: 'Time', venue: 'Venue', credits: 'Event points', promise: 'The promise', contents: 'Seminar content', today: 'Today',
    toolkitTitle: 'The toolkit for listening to a voice', case: 'Case', fourThings: 'Four things to listen for', relative: 'relative frequency, not percentages', reading: 'The communicative reading',
    activity: 'Activity', whyChanged: 'Why it changed: how a class accent became a standard, then moved', lessonFor: 'Lesson for communicators', openLab: 'Open the Phonetic Lab', inside: 'Inside each card',
    speaker: 'The speaker', questions: 'Questions', thankYou: 'Thank you', furtherReading: 'Further reading', resourcesTitle: 'Resources and sources', resourcesSub: 'Every bibliographic reference, tool and link cited in the seminar.',
    source: 'Source', replaySegment: 'Replay segment', classroom: 'Classroom mode', exitClassroom: 'Exit classroom mode', rTap: 'I heard an /r/', rHint: 'Start the video and tap at every post-vocalic /r/', rYouCounted: 'You counted', rRealCount: 'there were', rCaught: 'Caught', rMissed: 'Missed', rRetry: 'Try again', rSavedFirst: 'First attempt saved to the ranking:', rOnlyFirst: 'Only your first attempt counts in the ranking:', lbShow: 'Class ranking', podiumOpen: 'Award the winners', podiumEyebrow: '/r/ listening champions', lbHide: 'Hide ranking', lbTitle: '/r/ ranking', lbLive: 'live', lbEmpty: 'No results yet: watch the clip and count the /r/.', lbYou: 'Your position:', lbRule: 'Score 0–100: rewards caught /r/ and penalises empty taps. Only the first attempt counts.', pronOld: '1950s · conservative RP', pronNew: 'Today · SSBE', playSequence: 'Play in sequence: 1957 → 2015', nowPlaying: 'Now playing', compareBroadcasts: 'Listen and compare: 1957 vs 2015 — focus on "happy", "had", "that"', search: 'Search author, title, journal…', all: 'All', gSeminar: 'Seminar', gMethod: 'Method & platform', gBackground: 'Phonetics background', noResults: 'No references found.', tools: 'Tools and materials', backToResources: 'Back to the lecture resources', dockTab: 'TOOLS', dockTitle: 'Vocal Fitness® tools', dockHint: 'They open here, without leaving the lecture. Press R to open or close the panel.', dockFull: 'Open full page', openInLab: 'Open in the Vocal Tract Lab',
    nav: [['whois', 'Who is speaking'], ['promise', 'Promise'], ['agenda', 'Programme'], ['toolkit', 'Toolkit'], ['case-trump', 'Case 1'], ['case-queen', 'Case 2'], ['case-boardroom', 'Case 3'], ['lab', 'Lab'], ['exercises', 'Exercises'], ['speaker', 'Speaker'], ['compito', 'Assignment'], ['resources', 'Resources']] },
};

const SectionNav = ({ t, language, setLanguage, me }) => (
  <div className="sticky top-16 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200" data-testid="lecture-section-nav">
    <div className="max-w-7xl mx-auto px-5 sm:px-8 flex items-center gap-2 py-2">
      <div className="flex-1 flex gap-1 overflow-x-auto no-scrollbar [mask-image:linear-gradient(to_right,black_88%,transparent)]">
        {[...(me && (me.offer_open || me.offer_preview) ? [['offerta', language === 'it' ? 'Valutazione gratuita' : 'Free assessment']] : []),
          ...t.nav.filter(([id]) => id !== 'compito' || me)].map(([id, l]) => <a key={id} href={`#${id}`} className="shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold text-slate-600 hover:bg-blue-50 hover:text-blue-700 transition-colors" data-testid={`lecture-nav-${id}`}>{l}</a>)}
      </div>
      <div className="flex rounded-full bg-slate-100 p-0.5 shrink-0" data-testid="language-selector-button">
        {['it', 'en'].map((l) => <button key={l} onClick={() => setLanguage(l)} data-testid={`lecture-lang-${l}`} className={`px-3 py-1 rounded-full text-xs font-bold uppercase transition-colors ${language === l ? 'bg-blue-600 text-white' : 'text-slate-600'}`} style={MONO}>{l}</button>)}
      </div>
    </div>
  </div>
);

export default function SoundOfAuthorityPage() {
  const { isAuthenticated, loading, token, logout, isAdmin } = useAuth();
  const unlocked = useUnlocked(UNLOCK_AT);
  const [showSignup, setShowSignup] = useState(false);
  const { language, setLanguage } = useLanguage();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [upsell, setUpsell] = useState(false);
  const [paywall, setPaywall] = useState(() => new URLSearchParams(window.location.search).has('abbonati'));
  const [me, setMe] = useState(null);
  const loadMe = () => axios.get(`${API}/api/lectures/sound-of-authority/me`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => setMe(r.data)).catch(() => setMe(null));

  useEffect(() => {
    if (!isAuthenticated) return;
    axios.get(`${API}/api/lectures/sound-of-authority`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => setD(r.data))
      .catch((e) => {
        if (e?.response?.status === 401) return logout();
        if (e?.response?.data?.detail === 'upsell') return setUpsell(true);
        return setErr(language === 'it' ? 'Non hai accesso a questa lecture.' : 'You do not have access to this lecture.');
      });
    loadMe();
    window.scrollTo(0, 0);
  }, [isAuthenticated, token]);

  useEffect(() => {
    const id = d && window.location.hash.slice(1);
    if (!id) return undefined;
    const tm = setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }), 300);
    return () => clearTimeout(tm);
  }, [d]);

  if (!loading && !isAuthenticated) {
    if (!unlocked && !showSignup) return <><Navbar /><LectureCountdown at={UNLOCK_AT} language={language} onSignup={() => setShowSignup(true)} /></>;
    return <>{!unlocked && <CountdownBack language={language} onClick={() => setShowSignup(false)} />}<LectureTeaser slug="sound-of-authority" language={language} portrait={professorMedia.portrait} t={T[language] || T.it} /></>;
  }
  if (!unlocked && !loading && !isAdmin()) return <><Navbar /><LectureCountdown at={UNLOCK_AT} language={language} signedIn /></>;
  if (upsell) return <><Navbar /><LectureUpsell title="The Sound of Authority" language={language} /></>;
  if (!d) {
    return (
      <div className="min-h-screen bg-[#040919] flex items-center justify-center text-blue-100" data-testid="lecture-loading">
        {err ? <p data-testid="lecture-error">{err}</p> : <Loader2 className="w-8 h-8 animate-spin" />}
      </div>
    );
  }
  const L = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o[language] ?? o.en : o);
  const t = T[language] || T.it;
  const [trump, queen, board] = d.cases;
  const bio = [academicCredentials, methodDevelopment, appliedPractice].map((b) => b[language] || b.en);

  return (
    <div className="bg-white" data-testid="sound-of-authority-page">
      <Navbar />
      <WindowBanner w={d.window} lang={language} onSubscribe={() => setPaywall(true)} />
      <Hero d={d} L={L} t={t} portrait={professorMedia.portrait} />
      <SectionNav t={t} language={language} setLanguage={setLanguage} me={me} />
      <AssessmentOffer slug="sound-of-authority" token={token} lang={language} status={me} onChange={loadMe} />
      <WhoIsSpeaking d={d} L={L} />
      <PromiseBlock d={d} L={L} t={t} />
      <Why d={d} L={L} />
      <LayersBlock d={d} L={L} />
      <Agenda d={d} L={L} t={t} />
      <Toolkit d={d} L={L} t={t} />
      <CaseTrump c={trump} L={L} t={t} slug="sound-of-authority" videos={(d.videos || []).filter((v) => v.case === "trump")} />
      <CaseQueen c={queen} L={L} t={t} videos={(d.videos || []).filter((v) => v.case === "queen")} />
      <CaseBoardroom c={board} L={L} t={t} />
      <Practice d={d} L={L} t={t} />
      <Closing d={d} L={L} t={t} bio={bio} video={professorMedia.video} />
      {me && <HomeworkPanel slug="sound-of-authority" token={token} lang={language} status={me} onChange={loadMe} />}
      <References d={d} L={L} t={t} notice={<ResourcesNotice w={d.window} lang={language} onSubscribe={() => setPaywall(true)} />} />
      <ToolsDock tools={d.tools || []} L={L} t={t} w={d.window} lang={language} onSubscribe={() => setPaywall(true)} />
      <Thanks d={d} L={L} t={t} />
      {paywall && <LMSPremiumPaywall variant="modal" cardId="lecture-window" cardLabel="VocalFitness" labelPrefix="Risorse" onClose={() => setPaywall(false)} />}
    </div>
  );
}
