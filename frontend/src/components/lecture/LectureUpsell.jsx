import React from 'react';
import { Link } from 'react-router-dom';
import { Lock, Mail, ArrowLeft } from 'lucide-react';

const COPY = {
  it: { kicker: 'Lecture riservata', title: 'Questa lecture non è inclusa nel tuo abbonamento', body: 'Il tuo abbonamento comprende libreria fonetica e Laboratorio. Le lecture sono incluse nei percorsi con lezioni (individuali o di gruppo): scrivimi e ti dico come sbloccarla.', cta: 'Scrivimi per sbloccarla', back: 'Torna alla libreria' },
  en: { kicker: 'Members-only lecture', title: 'This lecture is not included in your subscription', body: 'Your subscription covers the phonetic library and the Lab. Lectures are included in coached programmes (one-to-one or group): write to me and I will tell you how to unlock it.', cta: 'Email me to unlock it', back: 'Back to the library' },
};

/** Shown to subscribers: the lecture exists, opening it needs an upgrade (direct contact). */
export const LectureUpsell = ({ title, language }) => {
  const t = COPY[language] || COPY.it;
  const mail = `mailto:admissions@vocalfitness.org?subject=${encodeURIComponent(`Sblocco lecture · ${title}`)}`;
  return (
    <div className="min-h-screen bg-[#040919] text-blue-50 flex items-center justify-center px-5" data-testid="lecture-upsell">
      <div className="max-w-xl w-full rounded-3xl border border-blue-400/25 bg-slate-950/70 p-8 sm:p-10">
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-2xl bg-amber-400 text-slate-950 flex items-center justify-center"><Lock className="w-5 h-5" /></span>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300">{t.kicker}</p>
        </div>
        <p className="mt-5 text-sm text-blue-200/80">{title}</p>
        <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold leading-tight">{t.title}</h1>
        <p className="mt-4 text-sm sm:text-base text-blue-100/80 leading-relaxed">{t.body}</p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <a href={mail} className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-amber-400 text-slate-950 font-bold hover:bg-amber-300 transition-colors" data-testid="lecture-upsell-contact"><Mail className="w-4 h-4" /> {t.cta}</a>
          <Link to="/lms/phonemes" className="inline-flex items-center gap-1.5 text-sm text-blue-200 hover:text-white" data-testid="lecture-upsell-back"><ArrowLeft className="w-4 h-4" /> {t.back}</Link>
        </div>
      </div>
    </div>
  );
};
