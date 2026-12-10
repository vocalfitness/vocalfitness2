import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { ArrowLeft, CalendarDays, Loader2, PlayCircle, Radio, Users } from 'lucide-react';
import BACKEND_URL, { authHeaders } from '../lib/backend';
import { SurveyPicker } from '../components/groupClass/SurveyPicker';

const API = `${BACKEND_URL}/api/my-class`;
const Card = ({ title, icon: Icon, children, testid }) => (
  <section className="rounded-3xl bg-white p-5 shadow-sm sm:p-7" data-testid={testid}>
    {title && <h2 className="mb-4 flex items-center gap-2 text-lg font-extrabold text-slate-900">{Icon && <Icon className="h-5 w-5 text-blue-600" />}{title}</h2>}
    {children}
  </section>
);

const Lessons = ({ lessons }) => (
  <ol className="divide-y divide-slate-100" data-testid="mc-lessons">
    {lessons.map((l) => (
      <li key={l.n} className={`flex items-center gap-3 py-2.5 text-base ${l.past ? 'text-slate-400' : 'text-slate-800'}`} data-testid={`mc-lesson-${l.n}`}>
        <span className="w-8 shrink-0 text-sm font-bold text-blue-600">{l.n}</span><span className="flex-1">{l.label}</span>
        {l.past && <span className="text-xs">fatta</span>}
      </li>
    ))}
  </ol>
);

const Faq = ({ faq }) => (
  <div className="space-y-4" data-testid="mc-faq">
    {faq.map(([q, a]) => <div key={q}><p className="font-bold text-slate-900">{q}</p><p className="mt-1 text-base leading-relaxed text-slate-600">{a}</p></div>)}
  </div>
);

const NextLive = ({ next, testid }) => (
  <Card title="Prossima diretta" icon={Radio} testid={testid}>
    <p className="text-xl font-extrabold text-slate-900">Lezione {next.n} · {next.label}</p>
    {next.link ? <a href={next.link} target="_blank" rel="noreferrer" className="mt-4 flex min-h-[56px] items-center justify-center rounded-2xl bg-blue-600 text-lg font-extrabold text-white" data-testid={`${testid}-link`}>Entra nella diretta</a>
      : <p className="mt-3 text-base text-slate-600">Il link arriva anche per mail il giorno prima della lezione.</p>}
  </Card>
);

export default function MyClassPage() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => axios.get(API, { headers: authHeaders() }).then((r) => setD(r.data))
    .catch((e) => setErr(e.response?.status === 401 ? 'login' : 'Qualcosa non ha funzionato. Riprova.')), []);
  useEffect(() => { load(); }, [load]);
  return (
    <div className="min-h-screen bg-slate-50" data-testid="my-class-page">
      <div className="mx-auto max-w-md px-5 pb-16 pt-6 lg:max-w-[1100px] lg:px-10">
        <Link to="/lms" className="inline-flex min-h-[44px] items-center gap-1 text-base font-semibold text-slate-600" data-testid="mc-back"><ArrowLeft className="h-5 w-5" /> Portale</Link>
        <p className="mt-4 text-sm font-bold uppercase tracking-widest text-blue-600">Speak Right 101 · La mia classe</p>
        {!d && !err && <Loader2 className="mt-10 h-8 w-8 animate-spin text-blue-600" />}
        {err === 'login' && <p className="mt-6 text-base">Accedi per vedere la tua classe. <Link to="/login" className="font-bold text-blue-600">Accedi</Link></p>}
        {err && err !== 'login' && <p className="mt-6 rounded-2xl bg-rose-50 p-5 text-rose-700">{err}</p>}
        {d && !d.enrolled && (
          <div className="mt-6 space-y-5"><Card testid="mc-not-enrolled"><p className="text-base text-slate-700">Non risulti iscritto a una classe del corso di gruppo. <Link to="/corso-gruppo" className="font-bold text-blue-600">Scopri Speak Right 101</Link></p></Card></div>
        )}
        {d?.enrolled && (
          <>
            <h1 className="mt-2 text-4xl font-black text-slate-900 sm:text-5xl" data-testid="mc-class-name">{d.class_name}</h1>
            <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-blue-600/10 px-4 py-2 text-base font-bold text-blue-800" data-testid="mc-headline">{d.headline}</p>
            <div className="mt-8 grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
              <div className="space-y-5">
                {d.next && <div className="lg:hidden"><NextLive next={d.next} testid="mc-next" /></div>}
                {d.survey && <Card title="Scegli i tuoi orari" icon={CalendarDays} testid="mc-survey"><SurveyPicker slots={d.survey.slots} chosen={d.survey.chosen} onSave={(ids) => axios.post(`${API}/survey`, { slot_ids: ids }, { headers: authHeaders() }).then(load)} /></Card>}
                {['open', 'closed'].includes(d.status) && (
                  <Card title="La tua classe si sta formando" icon={Users} testid="mc-forming">
                    <p className="text-base leading-relaxed text-slate-600">Stiamo raccogliendo gli iscritti. Appena la classe è pronta ti scriviamo per scegliere insieme giorni e orari, con un breve sondaggio. Intanto puoi allenarti con <Link to="/lms/phonemes" className="font-bold text-blue-600">Phonetic Lab</Link>, <Link to="/lms/vocal-lab" className="font-bold text-blue-600">Vocal Lab</Link> e <Link to="/lms/shadowing" className="font-bold text-blue-600">Shadowing Lab</Link>.</p>
                  </Card>
                )}
                {d.lessons.length > 0 && <Card title="Calendario delle 12 lezioni (ora di Roma)" icon={CalendarDays} testid="mc-calendar"><Lessons lessons={d.lessons} /></Card>}
                {d.recordings.length > 0 && (
                  <Card title="Registrazioni" icon={PlayCircle} testid="mc-recordings">
                    <div className="grid gap-3 sm:grid-cols-2">
                      {d.recordings.map((r) => (
                        <a key={r.id} href={r.url} target="_blank" rel="noreferrer" className="group overflow-hidden rounded-2xl border border-slate-200" data-testid={`mc-rec-${r.id}`}>
                          {r.thumbnail_url && <img src={r.thumbnail_url} alt="" className="aspect-video w-full object-cover transition-transform duration-300 group-hover:scale-105" />}
                          <p className="p-3 text-sm font-semibold text-slate-800">{r.title}</p>
                        </a>
                      ))}
                    </div>
                  </Card>
                )}
              </div>
              <div className="space-y-5">
                {d.next && <div className="hidden lg:block"><NextLive next={d.next} testid="mc-next-desktop" /></div>}
                <Card title="Domande frequenti" testid="mc-faq-card"><Faq faq={d.faq} /></Card>
                <p className="text-center text-sm text-slate-500">Per qualsiasi domanda scrivici su <a href="https://wa.me/393515765749" className="font-bold text-blue-600">WhatsApp: +39 351 576 5749</a></p>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
