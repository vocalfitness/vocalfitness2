import React, { useEffect, useState } from 'react';
import { Button } from '../../../components/ui/button';
import { errMsg } from './crmConstants';

const KEYS = [
  { id: 'online', label: 'One-to-one online' },
  { id: 'hybrid', label: 'Ibrido' },
  { id: 'account', label: 'Account creato da «Utenti»' },
];
const inp = 'w-full px-2 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white text-sm';

export const IndividualCopyEditor = ({ api, showToast }) => {
  const [copy, setCopy] = useState(null);
  const [key, setKey] = useState('online');
  useEffect(() => { api.get('/admin/individual/copy').then((r) => setCopy(r.data)).catch((e) => showToast('error', errMsg(e))); }, [api, showToast]);
  if (!copy) return <p className="text-xs text-slate-400">Caricamento testi…</p>;
  const set = (f, v) => setCopy({ ...copy, [key]: { ...copy[key], [f]: v } });
  const save = async () => {
    try { setCopy((await api.put('/admin/individual/copy', copy)).data); showToast('success', 'Testi salvati'); }
    catch (e) { showToast('error', errMsg(e)); }
  };
  return (
    <div className="space-y-2 border-t border-slate-700 pt-3" data-testid="individual-copy-editor">
      <div className="flex gap-1 flex-wrap">
        {KEYS.map((k) => (
          <button key={k.id} type="button" onClick={() => setKey(k.id)} className={`px-2.5 py-1 rounded-full text-xs ${key === k.id ? 'bg-emerald-500 text-slate-950 font-semibold' : 'text-slate-300 hover:bg-slate-800'}`} data-testid={`individual-copy-tab-${k.id}`}>{k.label}</button>
        ))}
      </div>
      <input value={copy[key].subject} onChange={(e) => set('subject', e.target.value)} className={inp} data-testid="individual-copy-subject" />
      <textarea value={copy[key].body} onChange={(e) => set('body', e.target.value)} rows={12} className={`${inp} font-mono text-xs`} data-testid="individual-copy-body" />
      <p className="text-[11px] text-slate-500">Segnaposto: {'{nome}'} {'{link_portale}'} {key !== 'account' && <>{'{formula}'} {'{scadenza}'} </>}· {'{accesso}'} su una riga da sola diventa il pulsante «Imposta la tua password» oppure «Accedi con il tuo account di sempre». Un campo svuotato torna al testo predefinito.</p>
      <div className="flex justify-end"><Button size="sm" onClick={save} className="bg-slate-700 hover:bg-slate-600" data-testid="individual-copy-save">Salva testi</Button></div>
    </div>
  );
};
