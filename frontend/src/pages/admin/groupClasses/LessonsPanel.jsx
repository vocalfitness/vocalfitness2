import React, { useState } from 'react';
import { Save } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { inputCls } from './api';

export const LessonsPanel = ({ cls, folders, onSave, busy }) => {
  const [links, setLinks] = useState(cls.lessons.map((l) => l.link || ''));
  const [folder, setFolder] = useState(cls.recordings_folder_id || '');
  return (
    <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-4" data-testid="gc-lessons-panel">
      {cls.lessons.length > 0 && <p className="text-sm text-slate-300 mb-2">Calendario e link delle dirette (il promemoria parte alle 10:00 del giorno prima, solo se il link c'è)</p>}
      <div className="grid gap-2 md:grid-cols-2">
        {cls.lessons.map((l, i) => (
          <div key={i} className="flex items-center gap-2" data-testid={`gc-lesson-${i}`}>
            <span className="w-40 shrink-0 whitespace-nowrap text-xs text-slate-300">#{i + 1} · {new Date(`${l.date}T12:00:00`).toLocaleDateString('it-IT', { weekday: 'short', day: '2-digit', month: 'short' })} {l.time}</span>
            <input value={links[i]} placeholder="Link diretta" onChange={(e) => setLinks(links.map((x, j) => (j === i ? e.target.value : x)))} className={`${inputCls} flex-1 min-w-0`} data-testid={`gc-lesson-link-${i}`} />
            {l.reminder_sent_at && <span className="text-[10px] text-emerald-400">promemoria ✓</span>}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 mt-3">
        <span className="text-xs text-slate-400">Cartella registrazioni</span>
        <select value={folder} onChange={(e) => setFolder(e.target.value)} className={inputCls} data-testid="gc-rec-folder">
          <option value="">— nessuna —</option>
          {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
        <Button size="sm" disabled={busy} onClick={() => onSave({ lesson_links: links, recordings_folder_id: folder })} className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold ml-auto" data-testid="gc-lessons-save">
          <Save className="w-4 h-4 mr-1" /> Salva
        </Button>
      </div>
    </div>
  );
};
