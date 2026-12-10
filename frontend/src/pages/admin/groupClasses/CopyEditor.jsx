import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { inputCls } from './api';

const KEYS = [
  ['welcome', 'Benvenuto (subito dopo il pagamento)', '{nome} {classe} {link_portale} {link_mia_classe} {accesso}'],
  ['survey', 'Sondaggio orari', '{nome} {classe} {link_sondaggio}'],
  ['survey_reminder', 'Sollecito sondaggio', '{nome} {classe} {link_sondaggio}'],
  ['ready', 'La tua classe è pronta (con .ics)', '{nome} {classe} {giorno_ora} {calendario} {link_mia_classe}'],
  ['lesson_reminder', 'Promemoria del giorno prima', '{nome} {classe} {numero} {data} {ora} {link_diretta} {link_mia_classe}'],
];

export const CopyEditor = ({ api, showToast }) => {
  const [copy, setCopy] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get('/copy').then(setCopy).catch((e) => showToast(e.message, 'error')); }, [api, showToast]);
  if (!copy) return null;
  const set = (k, f, v) => setCopy({ ...copy, [k]: { ...copy[k], [f]: v } });
  const save = async () => {
    setBusy(true);
    try { setCopy(await api.put('/copy', copy)); showToast('Testi salvati'); } catch (e) { showToast(e.message, 'error'); }
    setBusy(false);
  };
  return (
    <div className="space-y-5" data-testid="gc-copy-editor">
      {KEYS.map(([k, label, vars]) => (
        <div key={k} className="rounded-xl border border-slate-700 bg-slate-900/60 p-4">
          <p className="font-semibold text-white">{label}</p>
          <p className="text-xs text-slate-500 mb-2">Segnaposto: {vars}. Righe vuote = nuovo paragrafo.</p>
          <input value={copy[k].subject} onChange={(e) => set(k, 'subject', e.target.value)} className={`${inputCls} w-full mb-2`} data-testid={`gc-copy-${k}-subject`} />
          <textarea value={copy[k].body} onChange={(e) => set(k, 'body', e.target.value)} rows={10} className={`${inputCls} w-full font-mono text-xs leading-relaxed`} data-testid={`gc-copy-${k}-body`} />
        </div>
      ))}
      <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-4">
        <p className="font-semibold text-white mb-2">Domande frequenti della pagina «La mia classe»</p>
        {copy.faq.map(([q, a], i) => (
          <div key={i} className="mb-3" data-testid={`gc-copy-faq-${i}`}>
            <input value={q} onChange={(e) => setCopy({ ...copy, faq: copy.faq.map((f, j) => (j === i ? [e.target.value, f[1]] : f)) })} className={`${inputCls} w-full mb-1`} />
            <textarea value={a} rows={2} onChange={(e) => setCopy({ ...copy, faq: copy.faq.map((f, j) => (j === i ? [f[0], e.target.value] : f)) })} className={`${inputCls} w-full text-xs`} />
          </div>
        ))}
      </div>
      <Button disabled={busy} onClick={save} className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold" data-testid="gc-copy-save"><Save className="w-4 h-4 mr-1" /> Salva testi</Button>
    </div>
  );
};
