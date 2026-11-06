import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { Clock, Send } from 'lucide-react';

const API = process.env.REACT_APP_BACKEND_URL;
const PHASE = {
  legacy: 'Nessuna data di fine: regola precedente (Lab + lezioni restano agli iscritti)',
  live: 'Lecture in corso: risorse spente fino alla fine',
  window: 'Finestra 48h aperta: risorse accese',
  expired: 'Finestra chiusa: risorse spente, lecture attiva',
};
const SIMS = [['In corso (finisce tra 1h)', -1], ['Appena finita', 0.1], ['Avviso 24h', 25], ['Avviso 1h', 47.5], ['Scaduta', 49], ['Togli data di fine', null]];
const fmt = (iso) => (iso ? new Date(iso).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) : '—');

/** Admin: one clock per lecture (end date) + simulator to check every phase without waiting 48h. */
export const LectureWindowPanel = ({ slug, token }) => {
  const [w, setW] = useState(null);
  const h = { headers: { Authorization: `Bearer ${token}` } };
  const load = useCallback(() => axios.get(`${API}/api/admin/lectures/${slug}/window`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => setW(r.data)), [slug, token]);
  useEffect(() => { load(); }, [load]);
  const sim = async (hours) => {
    try { setW((await axios.put(`${API}/api/admin/lectures/${slug}/window/simulate`, { hours_since_end: hours }, h)).data); toast.success('Data di fine aggiornata'); } catch { toast.error('Operazione non riuscita'); }
  };
  const alerts = async () => {
    try { const r = await axios.post(`${API}/api/admin/lectures/${slug}/window/alerts`, {}, h); toast.success(`Avvisi inviati: ${r.data.sent}`); } catch { toast.error('Invio non riuscito'); }
  };
  if (!w) return null;
  const left = w.remaining_s != null ? `${Math.floor(w.remaining_s / 3600)}h ${Math.floor((w.remaining_s % 3600) / 60)}m` : '';
  return (
    <div className="rounded-2xl bg-white border border-slate-200 p-5" data-testid="lecture-window-panel">
      <div className="flex flex-wrap items-center gap-2">
        <Clock className="w-4 h-4 text-blue-600" />
        <p className="font-bold text-slate-900">Risorse post-lecture (48h)</p>
        <span className={`ml-2 px-2.5 py-0.5 rounded-full text-xs font-semibold ${w.phase === 'window' ? 'bg-emerald-100 text-emerald-800' : w.phase === 'expired' ? 'bg-rose-100 text-rose-800' : 'bg-slate-100 text-slate-700'}`} data-testid="lecture-window-phase">{PHASE[w.phase]}</span>
      </div>
      <p className="mt-2 text-sm text-slate-600" data-testid="lecture-window-times">
        Fine lecture: <b>{fmt(w.ends_at)}</b> · Risorse fino a: <b>{fmt(w.closes_at)}</b>{w.phase === 'window' && <> · restano <b>{left}</b></>}
      </p>
      <p className="mt-1 text-xs text-slate-500">La data di fine reale si imposta nel registro (Admin → Risorse). Avvisi automatici ogni 15 minuti, a 24h e a 1h dalla chiusura.</p>
      <p className="mt-1 text-xs font-semibold text-rose-600">Attenzione: simulando "Avviso 24h" o "Avviso 1h" le email partono davvero a tutti gli iscritti attivi della lecture.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <span className="text-xs font-semibold text-slate-500 self-center mr-1">Simula:</span>
        {SIMS.map(([label, hrs]) => (
          <button key={label} onClick={() => sim(hrs)} className="px-3 py-1.5 rounded-full border border-slate-300 text-xs font-semibold text-slate-700 hover:border-blue-500 hover:text-blue-700" data-testid={`lecture-window-sim-${hrs === null ? 'clear' : String(hrs).replace('.', '_')}`}>{label}</button>
        ))}
        <button onClick={alerts} className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-600 text-white text-xs font-semibold" data-testid="lecture-window-send-alerts"><Send className="w-3.5 h-3.5" /> Invia ora gli avvisi dovuti</button>
      </div>
    </div>
  );
};
