import React, { useState } from 'react';
import axios from 'axios';
import { ShieldAlert, Loader2, Send } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../../components/ui/dialog';
import { RoleBadge } from './roleLabels';

// Admin re-enters own password; server lists accounts whose password equals it (never stored).
export const PasswordReuseCheck = ({ backendUrl, token, showToast }) => {
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(null);
  const [sent, setSent] = useState({});
  const [progress, setProgress] = useState(null);
  const h = { headers: { Authorization: `Bearer ${token}` } };
  const run = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const { job_id: id, total } = (await axios.post(`${backendUrl}/api/admin/security/password-reuse-check`, { password: pw }, h)).data;
      setPw(''); setProgress({ checked: 0, total });
      for (let i = 0; ; i += 1) {
        if (i > 400) throw new Error('Il controllo non risponde: riprova');
        await new Promise((r) => setTimeout(r, 1500));
        const job = (await axios.get(`${backendUrl}/api/admin/security/password-reuse-check/${id}`, h)).data;
        setProgress(job);
        if (job.status === 'error') throw new Error(job.error || 'Controllo interrotto');
        if (job.status === 'done') { setRes(job); break; }
      }
    } catch (x) { showToast('error', x.response?.data?.detail || x.message || 'Controllo non riuscito'); } finally { setBusy(false); setProgress(null); }
  };
  const sendReset = async (u) => {
    try { const r = await axios.post(`${backendUrl}/api/admin/security/send-reset/${u.id}`, {}, h); setSent((s) => ({ ...s, [u.id]: true })); showToast('success', `Link inviato a ${r.data.email}`); }
    catch (x) { showToast('error', x.response?.data?.detail || 'Invio non riuscito'); }
  };
  const close = () => { setOpen(false); setPw(''); setRes(null); setSent({}); };
  return (
    <>
      <button onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-500/40 text-rose-300 text-sm hover:bg-rose-500/10" data-testid="password-reuse-open">
        <ShieldAlert className="w-4 h-4" /> Controllo password
      </button>
      <Dialog open={open} onOpenChange={(v) => !v && close()}>
        <DialogContent className="bg-slate-800 border-slate-700 text-white max-w-lg" data-testid="password-reuse-dialog">
          <DialogHeader>
            <DialogTitle>Account con la tua password admin</DialogTitle>
            <DialogDescription className="text-slate-400">Inserisci la tua password admin: il server la confronta con tutti gli account e non la salva.</DialogDescription>
          </DialogHeader>
          {!res ? (
            <form onSubmit={run} className="space-y-3">
              <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" placeholder="La tua password admin" className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white" data-testid="password-reuse-input" />
              <button disabled={busy || !pw} className="w-full py-2 rounded-lg bg-rose-600 hover:bg-rose-500 font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-2" data-testid="password-reuse-run">
                {busy && <Loader2 className="w-4 h-4 animate-spin" />} {busy ? 'Controllo in corso…' : 'Controlla tutti gli account'}
              </button>
              {progress && (
                <div data-testid="password-reuse-progress">
                  <div className="h-2 rounded-full bg-slate-700 overflow-hidden"><div className="h-full bg-rose-500 transition-[width] duration-500" style={{ width: `${progress.total ? (100 * progress.checked) / progress.total : 0}%` }} /></div>
                  <p className="mt-1 text-xs text-slate-400">{progress.checked} / {progress.total} account controllati — lascia aperta questa finestra</p>
                </div>
              )}
            </form>
          ) : (
            <div className="space-y-3" data-testid="password-reuse-result">
              <p className="text-sm" data-testid="password-reuse-summary">
                Controllati <b>{res.total}</b> account · {res.matches.length ? <span className="text-rose-300 font-semibold">{res.matches.length} hanno la tua password</span> : <span className="text-emerald-300 font-semibold">nessuno ha la tua password</span>}
              </p>
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {res.matches.map((u) => (
                  <div key={u.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2" data-testid={`password-reuse-match-${u.id}`}>
                    <div className="min-w-0"><p className="text-sm truncate">{u.full_name || u.username}</p><p className="text-[11px] text-slate-400 truncate">{u.email || u.username}</p></div>
                    <div className="flex items-center gap-2 shrink-0"><RoleBadge user={u} />
                      <button onClick={() => sendReset(u)} disabled={sent[u.id]} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-cyan-500 text-slate-950 text-xs font-bold disabled:opacity-50" data-testid={`password-reuse-send-${u.id}`}>
                        <Send className="w-3 h-3" /> {sent[u.id] ? 'Inviato' : 'Invia link reset'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};
