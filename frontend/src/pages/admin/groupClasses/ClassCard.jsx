import React, { useState } from 'react';
import { Lock, Rocket, Users, CalendarCheck, CheckCircle2 } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { STATUS_TONE } from './api';
import { StartPanel } from './StartPanel';
import { SchedulePanel } from './SchedulePanel';
import { LessonsPanel } from './LessonsPanel';
import { EnrollmentsPanel } from './EnrollmentsPanel';

export const ClassCard = ({ cls, capacity, api, folders, refresh, showToast }) => {
  const [panel, setPanel] = useState(null);
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const id = cls.id;
  const run = async (fn, ok) => {
    setBusy(true);
    try { const r = await fn(); if (ok) showToast(typeof ok === 'function' ? ok(r) : ok); await refresh(); return r; } catch (e) { showToast(e.message, 'error'); } finally { setBusy(false); }
    return null;
  };
  const load = async (p) => {
    if (panel === p) { setPanel(null); return; }
    if (p === 'list' || p === 'schedule') setData(await api.get(`/${id}/enrollments`).catch((e) => { showToast(e.message, 'error'); return null; }));
    setPanel(p);
  };
  const st = cls.status;
  return (
    <div className="bg-slate-800 rounded-xl p-5 border border-slate-700" data-testid={`gc-class-${cls.number}`}>
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-lg font-bold text-white">{cls.name}</h3>
        <span className={`text-xs px-2 py-1 rounded font-semibold ${STATUS_TONE[st]}`} data-testid={`gc-class-${cls.number}-status`}>{cls.status_label}</span>
        <span className="text-sm text-slate-300" data-testid={`gc-class-${cls.number}-count`}><Users className="inline w-4 h-4 mr-1" />{cls.enrolled} / {capacity}</span>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button size="sm" onClick={() => load('list')} className="bg-slate-700 hover:bg-slate-600 text-white" data-testid={`gc-class-${cls.number}-list`}>Iscritti e sondaggio</Button>
          {st === 'open' && <Button size="sm" disabled={busy} onClick={() => run(() => api.post(`/${id}/close`), 'Iscrizioni chiuse: i prossimi pagamenti vanno nella classe nuova')} className="bg-amber-600 hover:bg-amber-500 text-white" data-testid={`gc-class-${cls.number}-close`}><Lock className="w-4 h-4 mr-1" /> Chiudi iscrizioni</Button>}
          {['open', 'closed', 'survey'].includes(st) && <Button size="sm" onClick={() => load('start')} className="bg-cyan-600 hover:bg-cyan-500 text-white" data-testid={`gc-class-${cls.number}-start`}><Rocket className="w-4 h-4 mr-1" /> {st === 'survey' ? 'Modifica fasce' : 'Fai partire'}</Button>}
          {st === 'survey' && <Button size="sm" onClick={() => load('schedule')} className="bg-violet-600 hover:bg-violet-500 text-white" data-testid={`gc-class-${cls.number}-schedule`}><CalendarCheck className="w-4 h-4 mr-1" /> Fissa calendario</Button>}
          {['scheduled', 'running', 'done'].includes(st) && <Button size="sm" onClick={() => load('lessons')} className="bg-violet-600 hover:bg-violet-500 text-white" data-testid={`gc-class-${cls.number}-lessons`}><CalendarCheck className="w-4 h-4 mr-1" /> Lezioni e registrazioni</Button>}
          {['scheduled', 'running'].includes(st) && <Button size="sm" disabled={busy} onClick={() => window.confirm(`Segnare la ${cls.name} come conclusa?`) && run(() => api.put(`/${id}`, { status: 'done' }), 'Classe conclusa')} className="bg-slate-700 hover:bg-slate-600 text-white" data-testid={`gc-class-${cls.number}-done`}><CheckCircle2 className="w-4 h-4 mr-1" /> Concludi</Button>}
        </div>
      </div>
      <div className="mt-4 empty:hidden">
        {panel === 'list' && data && <EnrollmentsPanel data={data} busy={busy} onCsv={() => api.csv(id, cls.name).catch((e) => showToast(e.message, 'error'))}
          onRemind={async () => { const r = await run(() => api.post(`/${id}/survey/remind`), (x) => `Sollecito inviato a ${x.sent} iscritti`); if (r) setData(await api.get(`/${id}/enrollments`)); }} />}
        {panel === 'start' && <StartPanel cls={cls} busy={busy} onStart={async (slots) => { if (await run(() => api.post(`/${id}/start`, { slots }), (r) => (st === 'survey' ? 'Fasce aggiornate' : `Classe partita: sondaggio inviato a ${r.survey_sent} iscritti`))) setPanel(null); }} />}
        {panel === 'schedule' && data && <SchedulePanel survey={data.survey} busy={busy} onSchedule={async (slot_id, lessons) => { if (await run(() => api.post(`/${id}/schedule`, { slot_id, lessons }), (r) => `Calendario fissato: mail inviata a ${r.ready_sent} iscritti`)) setPanel(null); }} />}
        {panel === 'lessons' && <LessonsPanel cls={cls} folders={folders} busy={busy} onSave={(b) => run(() => api.put(`/${id}`, b), 'Salvato')} />}
      </div>
    </div>
  );
};
