import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Loader2, Link2, UserPlus } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '../../components/ui/dialog';
import { ROLE_META } from './roleLabels';

const Account = ({ u, label, onPick, busy, current }) => (
  <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2" data-testid={`sub-match-account-${u.id}`}>
    <div className="min-w-0">
      <p className="text-sm text-white truncate">{u.email || u.username}</p>
      <p className="text-[11px] text-slate-400">{(ROLE_META[u.role] || [u.role])[0]}{u.full_name ? ` · ${u.full_name}` : ''}{u.score ? ` · somiglianza ${Math.round(u.score * 100)}%` : ''}</p>
    </div>
    {current ? <span className="shrink-0 px-2.5 py-1 rounded-full bg-slate-700 text-slate-300 text-xs" data-testid={`sub-match-current-${u.id}`}>collegato ora</span> : (
      <button onClick={() => onPick(u)} disabled={busy} className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500 text-slate-950 text-xs font-bold hover:bg-emerald-400 disabled:opacity-50" data-testid={`sub-match-pick-${u.id}`}>
        <Link2 className="w-3 h-3" /> {label}
      </button>
    )}
  </div>
);

// mode "activate": pending sub → pick existing account or create new; mode "link": repoint an already-active sub.
export const SubscriptionMatchDialog = ({ s, mode, open, onClose, backendUrl, token, showToast, onDone }) => {
  const [m, setM] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const h = { headers: { Authorization: `Bearer ${token}` } };
  const base = `${backendUrl}/api/admin/lms/subscriptions/${encodeURIComponent(s.subscription_id)}`;

  useEffect(() => {
    if (!open) return;
    setM(null); setErr('');
    axios.get(`${base}/matches`, h).then((r) => setM(r.data)).catch((e) => setErr(e.response?.data?.detail || 'Ricerca account non riuscita'));
  }, [open]);

  const run = async (path, payload, ok) => {
    setBusy(true);
    try {
      const r = await axios.post(`${base}/${path}`, payload, h);
      showToast('success', ok(r.data)); onClose(); onDone();
    } catch (e) { showToast('error', e.response?.data?.detail || 'Operazione non riuscita'); } finally { setBusy(false); }
  };
  const fmt = (d) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');
  const activated = (d) => `Account ${d.account} (${d.username}) · scade il ${fmt(d.access_expires_at)} · email ${d.activation_email_sent ? 'inviata' : 'NON inviata'}`;
  const pick = (u) => (mode === 'link'
    ? run('link', { user_id: u.id }, (d) => `Abbonamento collegato a ${d.username}`)
    : run('activate', { user_id: u.id }, activated));
  const others = m ? [m.exact, ...m.similar].filter(Boolean) : [];

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="bg-slate-800 border-slate-700 text-white max-w-lg" data-testid="sub-match-dialog">
        <DialogHeader>
          <DialogTitle>{mode === 'link' ? 'Collega a un account' : 'Attiva abbonamento'}</DialogTitle>
          <DialogDescription className="text-slate-400">Email nell'abbonamento: <span className="text-white font-mono" data-testid="sub-match-email">{s.email}</span></DialogDescription>
        </DialogHeader>
        {err ? <p className="text-sm text-rose-300" data-testid="sub-match-error">{err}</p> : !m ? <Loader2 className="w-5 h-5 animate-spin text-slate-400" /> : (
          <div className="space-y-3">
            {mode === 'activate' && m.exact && (
              <p className="text-xs text-emerald-300" data-testid="sub-match-exact-note">Trovato l'account con questa email: viene promosso a subscriber (le lecture restano), con nuova password via email.</p>
            )}
            {mode === 'activate' && !m.exact && (
              <p className="text-xs text-amber-300" data-testid="sub-match-none-note">Nessun account con questa email. {m.similar.length ? 'Ci sono account con email simile: forse è un errore di battitura.' : 'Nessun account simile.'}</p>
            )}
            {mode === 'link' && !others.length && <p className="text-xs text-slate-400" data-testid="sub-match-none-note">Nessun account con email uguale o simile.</p>}
            <div className="space-y-2">
              {others.map((u) => <Account key={u.id} u={u} busy={busy} onPick={pick} current={mode === 'link' && u.id === s.user_id} label={mode === 'link' ? 'Collega' : u === m.exact ? 'Attiva' : 'Collega e attiva'} />)}
            </div>
            {mode === 'activate' && !m.exact && (
              <button onClick={() => run('activate', { create_new: true }, activated)} disabled={busy} className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-600 text-sm text-slate-200 hover:bg-slate-700 disabled:opacity-50" data-testid="sub-match-create-new">
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />} Crea un account nuovo per {s.email}
              </button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
