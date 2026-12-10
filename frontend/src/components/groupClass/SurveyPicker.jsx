import React, { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';

// One tap per slot; saves the whole selection.
export const SurveyPicker = ({ slots, chosen, onSave }) => {
  const [sel, setSel] = useState(chosen || []);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(chosen?.length ? 'saved' : '');
  const toggle = (id) => { setMsg(''); setSel(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]); };
  const save = async () => {
    setBusy(true);
    try { await onSave(sel); setMsg('saved'); } catch (e) { setMsg(e.response?.data?.detail || 'Qualcosa non ha funzionato. Riprova.'); }
    setBusy(false);
  };
  return (
    <div data-testid="survey-picker">
      <p className="text-base text-slate-600">Tocca tutte le fasce in cui puoi esserci (ora di Roma). Ogni lezione dura 60 minuti.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {slots.map((s) => {
          const on = sel.includes(s.id);
          return (
            <button key={s.id} type="button" onClick={() => toggle(s.id)} aria-pressed={on}
              className={`flex min-h-[56px] items-center gap-3 rounded-2xl border-2 px-4 text-left text-lg font-bold transition-colors duration-150 ${on ? 'border-blue-600 bg-blue-50 text-blue-900' : 'border-slate-200 bg-white text-slate-800 hover:border-blue-300'}`}
              data-testid={`survey-slot-${s.id}`}>
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 ${on ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300'}`}>{on && <Check className="h-5 w-5" />}</span>
              {s.label}
            </button>
          );
        })}
      </div>
      <button type="button" onClick={save} disabled={busy || !sel.length}
        className="mt-5 flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 text-lg font-extrabold text-white transition-opacity disabled:opacity-40 sm:w-auto sm:px-10"
        data-testid="survey-save">
        {busy && <Loader2 className="h-5 w-5 animate-spin" />}Invia le mie disponibilità
      </button>
      {msg === 'saved' && <p className="mt-3 rounded-xl bg-emerald-50 px-4 py-3 text-base text-emerald-800" data-testid="survey-saved">Grazie! Le tue disponibilità sono salvate. Puoi cambiarle finché il sondaggio è aperto.</p>}
      {msg && msg !== 'saved' && <p className="mt-3 rounded-xl bg-rose-50 px-4 py-3 text-base text-rose-700" data-testid="survey-error">{msg}</p>}
    </div>
  );
};
