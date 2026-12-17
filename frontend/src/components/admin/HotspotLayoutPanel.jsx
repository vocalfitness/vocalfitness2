import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';

const API = process.env.REACT_APP_BACKEND_URL;
const headers = () => ({ Authorization: `Bearer ${localStorage.getItem('vf_token') || ''}`, 'Content-Type': 'application/json' });

export const HotspotLayoutPanel = ({ onDone }) => {
  const [backups, setBackups] = useState([]);
  const [busy, setBusy] = useState(false);
  const load = () => fetch(`${API}/api/admin/phonemes/hotspot-layout/status`, { headers: headers() }).then((r) => r.json()).then((d) => setBackups(d.backups || [])).catch(() => {});
  useEffect(() => { load(); }, []);

  const run = async (path, confirmMsg) => {
    if (!window.confirm(confirmMsg)) return;
    setBusy(true);
    try {
      const r = await fetch(`${API}/api/admin/phonemes/hotspot-layout/${path}`, { method: 'POST', headers: headers(), body: '{}' });
      const d = await r.json();
      if (!r.ok) throw new Error(d.detail || 'Errore');
      toast.success(path === 'apply' ? `Posizioni applicate a ${d.moved} schede (salvataggio ${d.batch_id})` : `Ripristinate ${d.restored} schede (salvataggio ${d.batch_id})`);
      load(); onDone?.();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  const last = backups[0];

  return (
    <div className="mb-6 rounded-xl border border-cyan-500/30 bg-slate-900/60 p-4 flex flex-wrap items-center gap-3" data-testid="hotspot-layout-panel">
      <div className="flex-1 min-w-[240px]">
        <p className="text-sm font-bold text-white">Hotspot sull'immagine unica</p>
        <p className="text-xs text-slate-400" data-testid="hotspot-layout-last">
          {last ? `Ultimo salvataggio: ${new Date(last.created_at).toLocaleString('it-IT')} · ${last.count} schede${last.restored_at ? ' · ripristinato' : ''}` : 'Nessun salvataggio ancora.'}
        </p>
      </div>
      <button type="button" disabled={busy} onClick={() => run('apply', 'Applico le nuove posizioni degli hotspot a tutte le schede? Le coordinate attuali vengono salvate prima.')}
        className="px-3 py-2 rounded-lg bg-cyan-500 text-slate-950 text-sm font-semibold disabled:opacity-50" data-testid="hotspot-layout-apply">
        Applica posizioni hotspot all'immagine unica
      </button>
      <button type="button" disabled={busy || !last} onClick={() => run('restore', "Ripristino su tutte le schede le coordinate di prima della prima applicazione?")}
        className="px-3 py-2 rounded-lg border border-slate-600 text-slate-200 text-sm disabled:opacity-40" data-testid="hotspot-layout-restore">
        Ripristina coordinate precedenti
      </button>
    </div>
  );
};
