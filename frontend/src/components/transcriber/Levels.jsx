import React from 'react';
import { Lock } from 'lucide-react';
import { Cta } from '../groupCourse/ui';

export const LEVELS = [[1, 'Attento'], [2, 'Naturale'], [3, 'Veloce']];
export const LOCK_NOTE = 'Naturale e Veloce sono riservati agli abbonati. Attivali per sentire la differenza tra lo scritto e il parlato.';
export const EMPTY_NOTE = 'Scrivi una frase e guarda la sua trascrizione fonetica. Gli abbonati vedono anche come si lega e si riduce nel parlato naturale, su tre livelli di velocità.';
const POINTS = [
  'Legature, riduzioni e assimilazioni: come suonano le parole quando si incontrano',
  "I 3 livelli di parlato: dall'Attento al Veloce, con la tua frase che si trasforma sotto i tuoi occhi",
  'Trascrizione estesa fino a 5.000 caratteri, in RP e American',
];
const PRICES = ['Mensile 19 euro/mese', 'Annuale 149 euro/anno (invece di 228: due mesi gratis)'];
const goPlans = () => { window.location.href = '/abbonamento'; };

export const LevelSwitch = ({ mode, setMode, premium, available }) => {
  const pill = (active, off) => `inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-colors duration-200 ${active ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30' : off ? 'cursor-not-allowed text-slate-400' : 'text-slate-600 hover:text-slate-900'}`;
  return (
    <div data-testid="tr-levels">
      <div className="inline-flex max-w-full flex-wrap rounded-3xl border border-slate-200 bg-slate-50 p-1 sm:rounded-full">
        <button type="button" onClick={() => setMode('seg')} className={pill(mode === 'seg')} data-testid="tr-level-seg">Parola per parola</button>
        {LEVELS.map(([n, label]) => {
          const locked = !premium && n > 1;
          const soon = !locked && !available.includes(n);
          return (
            <button key={n} type="button" disabled={locked || soon} onClick={() => setMode(n)} title={locked ? LOCK_NOTE : soon ? 'In arrivo' : undefined}
              className={pill(mode === n, locked || soon)} data-testid={`tr-level-${n}`} data-locked={locked || undefined}>
              {locked && <Lock className="h-3 w-3" />}{label}{soon && <span className="font-normal"> · in arrivo</span>}
            </button>
          );
        })}
      </div>
      {!premium && <p className="mt-2 text-xs text-slate-500" data-testid="tr-levels-locked-note">{LOCK_NOTE}</p>}
    </div>
  );
};

export const CsUpsell = () => (
  <div className="relative overflow-hidden rounded-3xl bg-slate-950 p-7 text-white shadow-2xl shadow-blue-900/20 sm:p-10" data-testid="tr-cs-upsell">
    <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-blue-500/25 blur-3xl" />
    <div className="relative">
      <h3 className="max-w-2xl text-2xl font-black leading-tight tracking-tight sm:text-3xl" data-testid="tr-cs-upsell-title">Questo è come si scrive. Vuoi vedere come si PARLA davvero?</h3>
      <p className="mt-4 max-w-2xl text-sm leading-relaxed text-blue-100/80 sm:text-base">La trascrizione qui sopra è parola per parola. Ma nel parlato reale le parole si legano, si riducono, si trasformano. Sbloccalo:</p>
      <ul className="mt-6 space-y-3 text-sm sm:text-base">
        {POINTS.map((p) => <li key={p} className="flex gap-3"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400" />{p}</li>)}
      </ul>
      <div className="mt-8 flex flex-col gap-6 border-t border-white/10 pt-7 lg:flex-row lg:items-center lg:justify-between">
        <ul className="space-y-1.5 text-sm font-semibold text-blue-50 sm:text-base" data-testid="tr-cs-upsell-prices">
          {PRICES.map((p) => <li key={p}>{p}</li>)}
        </ul>
        <Cta onClick={goPlans} testid="tr-cs-upsell-cta" className="shrink-0">Attiva l'accesso completo</Cta>
      </div>
    </div>
  </div>
);
