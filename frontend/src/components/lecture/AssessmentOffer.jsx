import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { Gift, Loader2, CheckCircle2, Gauge } from 'lucide-react';
import { FONT, MONO } from './ui';

const API = process.env.REACT_APP_BACKEND_URL;

export const AssessmentOffer = ({ slug, token, lang, status, onChange }) => {
  const it = lang !== 'en';
  const [availability, setAvailability] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!status || !(status.offer_open || status.offer_preview)) return null;
  const done = status.assessment;
  const send = async () => {
    setBusy(true); setErr('');
    try { await axios.post(`${API}/api/lectures/${slug}/assessment`, { availability, message }, { headers: { Authorization: `Bearer ${token}` } }); onChange(); }
    catch (e) { setErr(typeof e.response?.data?.detail === 'string' ? e.response.data.detail : (it ? 'Richiesta non riuscita' : 'Request failed')); } finally { setBusy(false); }
  };
  return (
    <section id="offerta" className="bg-gradient-to-br from-blue-700 via-blue-600 to-cyan-500 text-white scroll-mt-28" data-testid="assessment-offer">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 py-16 grid lg:grid-cols-[1.2fr_1fr] gap-10 items-center">
        <div>
          {status.offer_preview && <span className="inline-block mb-3 px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-xs font-bold" data-testid="assessment-preview-badge">{it ? 'Anteprima admin · visibile agli iscritti dal giorno dopo l’evento' : 'Admin preview · visible to attendees from the day after the event'}</span>}
          <p className="text-xs uppercase tracking-[0.25em] text-blue-100 flex items-center gap-2" style={MONO}><Gift className="w-4 h-4" /> {it ? 'Per chi ha partecipato' : 'For attendees'}</p>
          <p className="mt-3 text-4xl lg:text-5xl font-extrabold leading-tight" style={FONT}>{it ? 'Una valutazione gratuita con Steve' : 'A free assessment with Steve'}</p>
          <p className="mt-4 text-blue-50/90 max-w-xl">{it ? 'Partiamo dal tuo test di livello Vocal Fitness®, se l’hai fatto, e Steve ti dice su quali suoni e su quale prosodia lavorare.' : 'We start from your Vocal Fitness® level test, if you have taken it, and Steve tells you which sounds and prosody to work on.'}</p>
          <div className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2 text-sm" data-testid="assessment-level">
            <Gauge className="w-4 h-4" />
            {status.level_test ? <span>{it ? 'Il tuo livello dal test' : 'Your level from the test'}: <b>{status.level_test.englishLevel}</b></span>
              : <Link to="/scopri-il-tuo-livello" className="underline font-semibold" data-testid="assessment-take-test">{it ? 'Non hai ancora fatto il test: fallo ora (5 minuti)' : "You haven't taken the test yet: take it now (5 minutes)"}</Link>}
          </div>
        </div>
        <div className="rounded-3xl bg-white text-slate-900 p-6 shadow-2xl">
          {done ? (
            <p className="flex items-start gap-2 font-semibold text-emerald-700" data-testid="assessment-done"><CheckCircle2 className="w-5 h-5 shrink-0" /> {it ? 'Richiesta inviata: Steve ti scriverà per fissare la valutazione.' : 'Request sent: Steve will write to you to schedule the assessment.'}</p>
          ) : (
            <div className="space-y-3">
              <input value={availability} onChange={(e) => setAvailability(e.target.value)} placeholder={it ? 'Quando sei disponibile? (es. martedì pomeriggio)' : 'When are you available? (e.g. Tuesday afternoon)'} className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm" data-testid="assessment-availability" />
              <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} placeholder={it ? 'Su cosa vorresti lavorare? (facoltativo)' : 'What would you like to work on? (optional)'} className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm" data-testid="assessment-message" />
              {err && <p className="text-sm text-rose-600" data-testid="assessment-error">{err}</p>}
              <button onClick={send} disabled={busy} className="w-full py-3 rounded-xl bg-blue-600 text-white font-bold flex items-center justify-center gap-2 disabled:opacity-50" data-testid="assessment-submit">
                {busy && <Loader2 className="w-4 h-4 animate-spin" />} {it ? 'Richiedi la valutazione gratuita' : 'Request the free assessment'}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
