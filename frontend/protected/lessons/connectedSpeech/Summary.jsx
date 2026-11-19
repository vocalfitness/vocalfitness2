import React from 'react';
import { Printer } from 'lucide-react';
import { useT, useL } from '../../lib/lessonI18n';
import { Reveal, Head } from '../consonantTour/ui';
import { EXAMPLES, FAMILIES, PHENOMENA, ruleText } from './data';

export const PRINT_CSS = `@media print{body *{visibility:hidden!important}#cs-summary,#cs-summary *{visibility:visible!important}#cs-summary{position:absolute;inset:0 auto auto 0;width:100%;background:#fff!important;color:#000!important;padding:0!important;border:0!important}#cs-summary *{color:#000!important;background:transparent!important;border-color:#bbb!important;box-shadow:none!important}.cs-noprint{display:none!important}@page{margin:14mm}}`;

export const Summary = () => {
  const T = useT();
  const L = useL();
  return (
    <section className="py-10">
      <Head kicker={T('Scheda riassuntiva', 'Summary sheet')} title={T('Tutte le regole in una pagina', 'Every rule on one page')} sub={T('Stampala o salvala in PDF per ripassare.', 'Print it or save it as PDF for revision.')} />
      <Reveal>
        <div id="cs-summary" className="rounded-3xl border border-cyan-500/15 bg-slate-900/40 p-5 sm:p-8" data-testid="cs-summary">
          <div className="mb-5 flex items-center justify-between gap-3">
            <h3 className="text-xl font-black">Connected Speech · RP — Vocal Fitness®</h3>
            <button onClick={() => window.print()} className="cs-noprint inline-flex items-center gap-2 rounded-full bg-orange-500 px-4 py-2 text-[11px] font-bold uppercase tracking-widest text-slate-950" data-testid="cs-print"><Printer size={12} /> {T('Stampa / PDF', 'Print / PDF')}</button>
          </div>
          {FAMILIES.map((f) => (
            <div key={f.id} className="mb-5 break-inside-avoid">
              <div className="text-[11px] font-bold uppercase tracking-[0.25em] text-orange-400">{L(f.t)}</div>
              <table className="mt-2 w-full table-fixed text-left text-sm"><colgroup><col className="w-[30%]" /><col className="w-[36%]" /><col className="w-[34%]" /></colgroup>
                <tbody>
                  {PHENOMENA.filter((p) => p.family === f.id).map((p) => {
                    const ex = EXAMPLES.find((e) => e.ph === p.id);
                    return (
                      <tr key={p.id} className="border-t border-cyan-500/10 align-top">
                        <td className="py-2 pr-3 font-semibold text-white">{L(p.t)}</td>
                        <td className="ipa py-2 pr-3 text-cyan-200">{ruleText(p, L)}</td>
                        <td className="py-2 text-slate-300">{ex.text} <span className="ipa text-orange-300">{ex.conn}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}
          <p className="text-xs text-slate-500">{T('Simboli: # confine di parola · C consonante · V vocale · ∅ nessun suono · ‿ collegamento · p̚ nessun rilascio udibile · ː durata lunga.', 'Symbols: # word boundary · C consonant · V vowel · ∅ no sound · ‿ link · p̚ no audible release · ː long.')}</p>
        </div>
      </Reveal>
    </section>
  );
};
