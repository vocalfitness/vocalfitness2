import React, { useRef, useState } from 'react';
import { Download, Upload, Loader2, ShieldCheck, AlertTriangle, Undo2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../ui/button';

const API = process.env.REACT_APP_BACKEND_URL;
const auth = () => ({ Authorization: `Bearer ${localStorage.getItem('vf_token') || ''}` });

const sendImport = async (file, dry) => {
  const f = new FormData();
  f.append('file', file);
  f.append('dry_run', dry ? '1' : '0');
  const r = await fetch(`${API}/api/admin/studio/import`, { method: 'POST', headers: auth(), body: f });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.detail || `Errore ${r.status}`);
  return d;
};

const Line = ({ label, before, after }) => (
  <div className="flex justify-between gap-3 text-sm py-1 border-b border-slate-800/70"><span className="text-slate-400">{label}</span><span className="text-white font-mono">{before ?? '—'} → <b className="text-cyan-200">{after}</b></span></div>
);
const clipTxt = (s) => (s ? `${s.clips.ok}/${s.clips_total} ok · ${s.clips.unverified} da ver. · ${s.clips.redo + s.clips.missing} da fare` : 'mai aperta');

export const BridgePanel = ({ cardId, onImported }) => {
  const input = useRef(null);
  const [busy, setBusy] = useState(null);
  const [plan, setPlan] = useState(null);

  const doExport = async () => {
    setBusy('export');
    try {
      const r = await fetch(`${API}/api/admin/studio/${cardId}/export`, { headers: auth() });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || 'Esportazione non riuscita');
      const name = (r.headers.get('Content-Disposition') || '').match(/filename="(.+)"/)?.[1] || `studio_${cardId}.json`;
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(await r.blob()), download: name });
      a.click(); URL.revokeObjectURL(a.href);
      toast.success('Pacchetto scaricato: ora importalo nello Studio di produzione');
    } catch (e) { toast.error(e.message); } finally { setBusy(null); }
  };
  const check = async (file) => {
    setBusy('check');
    try {
      const d = await sendImport(file, true);
      if (d.card_id !== cardId && !window.confirm(`Il pacchetto è della scheda ${d.card_id}, non di questa. Continuo con ${d.card_id}?`)) return;
      setPlan({ file, d });
    } catch (e) { toast.error(e.message); } finally { setBusy(null); }
  };
  const apply = async () => {
    setBusy('apply');
    try {
      const d = await sendImport(plan.file, false);
      toast.success(`Importata: ${d.files_verified} file verificati, backup salvato`);
      setPlan(null); onImported?.();
    } catch (e) { toast.error(e.message); } finally { setBusy(null); }
  };
  const undo = async () => {
    if (!window.confirm('Ripristino la scheda com\'era prima dell\'ultimo import?')) return;
    try {
      const r = await fetch(`${API}/api/admin/studio/${cardId}/restore-backup`, { method: 'POST', headers: auth() });
      const d = await r.json();
      if (!r.ok) throw new Error(d.detail);
      toast.success('Scheda ripristinata'); onImported?.();
    } catch (e) { toast.error(e.message); }
  };
  const d = plan?.d;
  return (
    <div className="flex flex-wrap gap-2" data-testid="studio-bridge">
      <Button size="sm" variant="outline" onClick={doExport} disabled={!!busy} className="border-slate-700 text-slate-200" data-testid="studio-export-btn">
        {busy === 'export' ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Download className="w-4 h-4 mr-1" />} Esporta per produzione
      </Button>
      <Button size="sm" variant="outline" onClick={() => input.current?.click()} disabled={!!busy} className="border-slate-700 text-slate-200" data-testid="studio-import-btn">
        {busy === 'check' ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Upload className="w-4 h-4 mr-1" />} Importa pacchetto
      </Button>
      <Button size="sm" variant="ghost" onClick={undo} className="text-slate-500 hover:text-amber-200" data-testid="studio-restore-btn"><Undo2 className="w-4 h-4 mr-1" /> Annulla ultimo import</Button>
      <input ref={input} type="file" accept="application/json,.json" className="hidden" data-testid="studio-import-file" onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) check(f); }} />
      {d && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" data-testid="studio-import-preview">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-5 space-y-3">
            <div className="flex items-center justify-between"><h3 className="text-white font-bold">Anteprima import · {d.card_id}</h3><button onClick={() => setPlan(null)} className="text-slate-400" data-testid="studio-import-cancel-x"><X className="w-5 h-5" /></button></div>
            <p className="text-xs text-slate-400">Esportato il {new Date(d.exported_at).toLocaleString('it-IT')} da {d.exported_by}. Questa è solo un'anteprima: non è ancora cambiato nulla.</p>
            <Line label="Audio" before={clipTxt(d.before)} after={clipTxt(d.after)} />
            <Line label="Frasi d'esempio cambiate" before="" after={d.examples_changed} />
            <Line label="Mnemonica cambiata" before="" after={d.mnemonic_changed ? 'sì' : 'no'} />
            <Line label="Parole comuni" before={d.words_before} after={d.words_after} />
            <Line label="Immagini cambiate" before="" after={d.images_changed.length ? d.images_changed.join(', ') : 'nessuna'} />
            <Line label="File nel pacchetto (verificati)" before="" after={d.files} />
            <Line label="Semaforo dopo l'import" before="" after={d.after.ready ? 'verde' : `${d.after.blockers.length} blocchi`} />
            {d.warning && <p className="text-sm text-amber-200 flex gap-2" data-testid="studio-import-warning"><AlertTriangle className="w-4 h-4 shrink-0" /> {d.warning}</p>}
            <p className="text-xs text-slate-400 flex gap-2"><ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" /> Lo stato di pubblicazione non cambia ({d.published ? 'pubblicata' : 'bozza'}). Prima di scrivere salvo un backup: "Annulla ultimo import" lo ripristina.</p>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setPlan(null)} className="text-slate-300" data-testid="studio-import-cancel">Annulla</Button>
              <Button onClick={apply} disabled={busy === 'apply'} className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold" data-testid="studio-import-confirm">
                {busy === 'apply' ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : null} Conferma import
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
