import React, { useEffect, useState } from 'react';
import { CalendarCheck } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { inputCls, weekly } from './api';

export const SchedulePanel = ({ survey, onSchedule, busy }) => {
  const best = [...survey.slots].sort((a, b) => b.count - a.count)[0];
  const [slotId, setSlotId] = useState(best?.id || '');
  const slot = survey.slots.find((s) => s.id === slotId);
  const [dates, setDates] = useState(Array(12).fill(''));
  const [links, setLinks] = useState(Array(12).fill(''));
  const setAt = (arr, fn, i, v) => fn(arr.map((x, j) => (j === i ? v : x)));
  useEffect(() => {
    if (!slot) return;
    const d = new Date(); d.setHours(12, 0, 0, 0);
    do { d.setDate(d.getDate() + 1); } while (d.getDay() !== (slot.day + 1) % 7);
    setDates(weekly(d.toISOString().slice(0, 10)));
  }, [slotId]); // eslint-disable-line
  const ready = slot && dates.every(Boolean);
  return (
    <div className="rounded-xl border border-violet-500/30 bg-slate-900/60 p-4" data-testid="gc-schedule-panel">
      <p className="text-sm text-slate-300 mb-2">1. Scegli la fascia</p>
      <div className="grid gap-2 sm:grid-cols-2 mb-4">
        {survey.slots.map((s) => (
          <label key={s.id} className={`flex items-center gap-2 rounded-lg border px-3 py-2 cursor-pointer ${slotId === s.id ? 'border-violet-400 bg-violet-500/10' : 'border-slate-700'}`} data-testid={`gc-sched-slot-${s.id}`}>
            <input type="radio" checked={slotId === s.id} onChange={() => setSlotId(s.id)} />
            <span className="text-sm text-white flex-1">{s.label}</span>
            <span className="text-xs text-slate-400">{s.count} · {s.pct}%</span>
          </label>
        ))}
      </div>
      <p className="text-sm text-slate-300 mb-2">2. Date delle 12 lezioni {slot && <span className="text-slate-500">(ore {slot.time}, 60 minuti)</span>}</p>
      <div className="flex items-center gap-2 mb-2">
        <span className="text-xs text-slate-400">Prima lezione</span>
        <input type="date" value={dates[0]} onChange={(e) => { setDates(weekly(e.target.value)); }} className={inputCls} data-testid="gc-sched-first" />
        <span className="text-xs text-slate-500">le altre si compilano ogni 7 giorni, poi puoi cambiarle</span>
      </div>
      <div className="grid gap-2 md:grid-cols-2">
        {dates.map((d, i) => (
          <div key={i} className="flex items-center gap-2" data-testid={`gc-sched-row-${i}`}>
            <span className="w-8 text-xs text-slate-400">#{i + 1}</span>
            <input type="date" value={d} onChange={(e) => setAt(dates, setDates, i, e.target.value)} className={inputCls} data-testid={`gc-sched-date-${i}`} />
            <input placeholder="Link diretta (anche dopo)" value={links[i]} onChange={(e) => setAt(links, setLinks, i, e.target.value)} className={`${inputCls} flex-1 min-w-0`} data-testid={`gc-sched-link-${i}`} />
          </div>
        ))}
      </div>
      <Button size="sm" disabled={!ready || busy} onClick={() => onSchedule(slotId, dates.map((date, i) => ({ date, time: slot.time, link: links[i] })))}
        className="mt-4 bg-violet-500 hover:bg-violet-400 text-white font-semibold" data-testid="gc-sched-confirm">
        <CalendarCheck className="w-4 h-4 mr-1" /> Fissa il calendario e manda «La tua classe è pronta»
      </Button>
    </div>
  );
};
