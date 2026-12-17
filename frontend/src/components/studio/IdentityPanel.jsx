import React, { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../ui/button';
import { studioApi } from './studioApi';

export const IdentityPanel = ({ data, cardId, setData }) => {
  const init = data.card.displayIpaByDialect || {};
  const [sym, setSym] = useState({ AmE: init.AmE || '', RP: init.RP || '' });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { setData(await studioApi.saveIdentity(cardId, { displayIpaByDialect: sym })); toast.success('Simboli salvati'); }
    catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-3" data-testid="studio-identity">
      <p className="text-xs uppercase tracking-widest text-slate-500 font-bold w-full">Identità · simbolo mostrato allo studente</p>
      {data.card.dialects.map((d) => (
        <label key={d} className="text-sm text-slate-300">
          <span className="block text-[11px] text-slate-500 mb-1">{d === 'AmE' ? '🇺🇸 AmE' : '🇬🇧 RP'}</span>
          <input value={sym[d]} onChange={(e) => setSym({ ...sym, [d]: e.target.value })} className="w-28 px-2 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-white font-mono" data-testid={`studio-symbol-${d}`} />
        </label>
      ))}
      <Button size="sm" onClick={save} disabled={busy} className="bg-slate-700 hover:bg-slate-600" data-testid="studio-symbol-save">Salva simboli</Button>
    </div>
  );
};
