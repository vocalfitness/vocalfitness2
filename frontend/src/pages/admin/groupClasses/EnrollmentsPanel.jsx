import React from 'react';
import { Download, BellRing } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { fmt } from './api';

const SurveyBars = ({ survey }) => (
  <div className="space-y-2" data-testid="gc-survey-results">
    <p className="text-sm text-slate-300">Risposte al sondaggio: <b className="text-white">{survey.answered}</b> su {survey.total}</p>
    {survey.slots.map((s) => (
      <div key={s.id} data-testid={`gc-survey-slot-${s.id}`}>
        <div className="flex justify-between text-xs text-slate-300"><span>{s.label}</span><span>{s.count} iscritti · {s.pct}%</span></div>
        <div className="h-2 rounded bg-slate-700 overflow-hidden"><div className="h-full bg-cyan-400" style={{ width: `${s.pct}%` }} /></div>
      </div>
    ))}
  </div>
);

export const EnrollmentsPanel = ({ data, onCsv, onRemind, busy }) => (
  <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-4 space-y-4" data-testid="gc-enrollments-panel">
    {data.class.slots.length > 0 && <SurveyBars survey={data.survey} />}
    <div className="flex flex-wrap gap-2">
      <Button size="sm" onClick={onCsv} className="bg-slate-700 hover:bg-slate-600 text-white" data-testid="gc-csv"><Download className="w-4 h-4 mr-1" /> Esporta CSV</Button>
      {data.class.status === 'survey' && (
        <Button size="sm" disabled={busy || data.survey.answered === data.survey.total} onClick={onRemind} className="bg-cyan-600 hover:bg-cyan-500 text-white" data-testid="gc-remind">
          <BellRing className="w-4 h-4 mr-1" /> Sollecita chi non ha risposto ({data.survey.total - data.survey.answered})
        </Button>
      )}
    </div>
    <div className="overflow-x-auto">
      <table className="w-full text-sm" data-testid="gc-enrollments-table">
        <thead><tr className="text-left text-xs uppercase tracking-wider text-slate-500">
          <th className="py-2 pr-3">Iscritto</th><th className="py-2 pr-3">Iscrizione</th><th className="py-2 pr-3">Metodo</th><th className="py-2 pr-3">Mail inviate</th><th className="py-2">Sondaggio</th>
        </tr></thead>
        <tbody>
          {data.items.map((e) => (
            <tr key={e.id} className="border-t border-slate-800 align-top" data-testid={`gc-enr-${e.id}`}>
              <td className="py-2 pr-3"><p className="text-white">{e.name}</p><p className="text-xs text-slate-400">{e.email}</p></td>
              <td className="py-2 pr-3 text-slate-300 whitespace-nowrap">{fmt(e.enrolled_at)}</td>
              <td className="py-2 pr-3 text-slate-300">{e.method === 'bank' ? 'Bonifico' : 'PayPal/carta'}</td>
              <td className="py-2 pr-3 text-xs text-slate-300">{(e.emails || []).map((m, i) => <p key={i} className={m.ok ? '' : 'text-rose-400'}>{m.subject} · {fmt(m.at)}{m.ok ? '' : ' (non inviata)'}</p>)}</td>
              <td className="py-2 text-xs text-slate-300">{e.survey_labels.length ? e.survey_labels.join(', ') : <span className="text-slate-500">—</span>}</td>
            </tr>
          ))}
          {!data.items.length && <tr><td colSpan={5} className="py-4 text-center text-slate-500">Nessun iscritto</td></tr>}
        </tbody>
      </table>
    </div>
  </div>
);
