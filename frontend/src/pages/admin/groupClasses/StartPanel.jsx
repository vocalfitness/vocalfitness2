import React, { useState } from 'react';
import { Plus, Trash2, Rocket } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { DAYS, inputCls } from './api';

export const StartPanel = ({ cls, onStart, busy }) => {
  const [slots, setSlots] = useState(cls.slots?.length ? cls.slots : [{ day: 1, time: '19:00' }]);
  const set = (i, k, v) => setSlots(slots.map((s, j) => (j === i ? { ...s, [k]: k === 'day' ? Number(v) : v } : s)));
  const again = cls.status === 'survey';
  return (
    <div className="rounded-xl border border-cyan-500/30 bg-slate-900/60 p-4" data-testid="gc-start-panel">
      <p className="text-sm text-slate-300 mb-3">
        {again ? 'Modifica le fasce del sondaggio (non viene mandata una nuova mail).' : 'Fasce proposte (ora di Roma). Le iscrizioni si chiudono e tutti gli iscritti ricevono la mail con il sondaggio.'}
      </p>
      <div className="space-y-2">
        {slots.map((s, i) => (
          <div key={i} className="flex gap-2 items-center" data-testid={`gc-slot-row-${i}`}>
            <select value={s.day} onChange={(e) => set(i, 'day', e.target.value)} className={inputCls} data-testid={`gc-slot-day-${i}`}>
              {DAYS.map((d, k) => <option key={d} value={k}>{d}</option>)}
            </select>
            <input type="time" value={s.time} onChange={(e) => set(i, 'time', e.target.value)} className={inputCls} data-testid={`gc-slot-time-${i}`} />
            <button type="button" onClick={() => setSlots(slots.filter((_, j) => j !== i))} disabled={slots.length < 2} className="p-2 text-slate-400 hover:text-rose-400 disabled:opacity-30" data-testid={`gc-slot-del-${i}`}><Trash2 className="w-4 h-4" /></button>
          </div>
        ))}
      </div>
      <div className="flex gap-2 mt-3">
        <Button size="sm" variant="outline" onClick={() => setSlots([...slots, { day: 3, time: '19:00' }])} className="border-slate-600 text-slate-200" data-testid="gc-slot-add"><Plus className="w-4 h-4 mr-1" /> Aggiungi fascia</Button>
        <Button size="sm" disabled={busy} onClick={() => onStart(slots)} className="bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold ml-auto" data-testid="gc-start-confirm">
          <Rocket className="w-4 h-4 mr-1" /> {again ? 'Salva fasce' : 'Fai partire e manda il sondaggio'}
        </Button>
      </div>
    </div>
  );
};
