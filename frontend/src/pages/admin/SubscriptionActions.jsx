import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Button } from '../../components/ui/button';
import { Zap, FlaskConical, Loader2, EyeOff, Link2 } from 'lucide-react';
import { SubscriptionMatchDialog } from './SubscriptionMatchDialog';

export const usePendingSubs = (backendUrl, token) => {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!token) return;
    axios.get(`${backendUrl}/api/admin/lms/subscriptions/pending-count`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => setN(r.data.pending || 0)).catch(() => {});
  }, [backendUrl, token]);
  return [n, setN];
};

export const PendingBadge = ({ n, testId }) => (n > 0 ? (
  <span title={`${n} da attivare`} className="ml-2 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[11px] font-bold" data-testid={testId}>{n}</span>
) : null);

export const HideSubButton = ({ s, backendUrl, token, showToast, onDone }) => {
  const hide = async () => {
    if (!window.confirm(`Nascondo l'abbonamento ${s.subscription_id} (${s.email})?\n\nResta nel database ma non compare più qui né nel conteggio da attivare.`)) return;
    try {
      await axios.post(`${backendUrl}/api/admin/lms/subscriptions/${encodeURIComponent(s.subscription_id)}/hide`, {}, { headers: { Authorization: `Bearer ${token}` } });
      showToast('success', 'Abbonamento nascosto'); onDone();
    } catch (e) { showToast('error', e.response?.data?.detail || 'Errore'); }
  };
  return (
    <button onClick={hide} title="Nascondi (residuo di test)" className="ml-2 inline-flex items-center text-slate-500 hover:text-rose-300 align-middle" data-testid={`admin-sub-hide-${s.subscription_id}`}>
      <EyeOff className="w-3.5 h-3.5" />
    </button>
  );
};

const fmt = (d) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');
const PLAN = { monthly: 'Mensile', annual: 'Annuale' };

const TestActivateButton = ({ s, backendUrl, token, showToast, onDone }) => {
  const [busy, setBusy] = useState(false);
  const go = async () => {
    const plan = PLAN[s.tier_id] || s.tier_id || s.plan_id;
    if (!window.confirm(`Attivo ${s.email} come subscriber (${plan})?\n\nCreo o promuovo l'account, imposto la scadenza, genero la password e invio l'email con le credenziali a ${s.email}.`)) return;
    setBusy(true);
    try {
      const r = await axios.post(`${backendUrl}/api/admin/lms/subscriptions/${encodeURIComponent(s.subscription_id)}/activate`, {}, { headers: { Authorization: `Bearer ${token}` } });
      showToast('success', `Account ${r.data.account} (${r.data.username}) · scade il ${fmt(r.data.access_expires_at)} · email ${r.data.activation_email_sent ? 'inviata' : 'NON inviata'}`);
      onDone();
    } catch (e) { showToast('error', e.response?.data?.detail || 'Attivazione non riuscita'); } finally { setBusy(false); }
  };
  return (
    <button onClick={go} disabled={busy} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500 text-slate-950 font-bold hover:bg-emerald-400 disabled:opacity-50" data-testid={`admin-sub-activate-${s.subscription_id}`}>
      {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Zap className="w-3 h-3" />} Attiva
    </button>
  );
};

const MatchButton = ({ s, mode, ...p }) => {
  const [open, setOpen] = useState(false);
  const activate = mode === 'activate';
  return (
    <>
      <button onClick={() => setOpen(true)} title={activate ? undefined : 'Collega a un altro account'} className={activate ? 'inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500 text-slate-950 font-bold hover:bg-emerald-400' : 'ml-2 inline-flex items-center text-slate-500 hover:text-cyan-300 align-middle'} data-testid={`admin-sub-${activate ? 'activate' : 'link'}-${s.subscription_id}`}>
        {activate ? <><Zap className="w-3 h-3" /> Attiva</> : <Link2 className="w-3.5 h-3.5" />}
      </button>
      {open && <SubscriptionMatchDialog s={s} mode={mode} open={open} onClose={() => setOpen(false)} {...p} />}
    </>
  );
};

export const SubStatus = ({ s, ...p }) => (s.status === 'pending_activation'
  ? <span className="inline-flex items-center gap-2"><span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300">da attivare</span>{s.test ? <TestActivateButton s={s} {...p} /> : <MatchButton s={s} mode="activate" {...p} />}</span>
  : <span className="inline-flex items-center"><span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300" data-testid={`admin-sub-active-${s.subscription_id}`}>attivo · scade {fmt(s.access_expires_at)}{s.activation_email_sent === false ? ' · email non inviata' : ''}</span>{!s.test && <MatchButton s={s} mode="link" {...p} />}</span>);

export const TestSubCreator = ({ backendUrl, token, showToast, onDone }) => {
  const [email, setEmail] = useState('admissions@vocalfitness.org');
  const [tier, setTier] = useState('monthly');
  const create = async () => {
    try {
      await axios.post(`${backendUrl}/api/admin/lms/subscriptions/test`, { email, tier_id: tier }, { headers: { Authorization: `Bearer ${token}` } });
      showToast('success', `Abbonamento di test creato per ${email}`); onDone();
    } catch (e) { showToast('error', e.response?.data?.detail || 'Errore'); }
  };
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 text-xs" data-testid="admin-test-sub-creator">
      <FlaskConical className="w-3.5 h-3.5 text-violet-300" /><span className="text-slate-400">Abbonamento di test (senza PayPal), solo verso una tua casella:</span>
      <input value={email} onChange={(e) => setEmail(e.target.value)} className="px-2 py-1 rounded bg-slate-900 border border-slate-600 text-white w-56" data-testid="admin-test-sub-email" />
      <select value={tier} onChange={(e) => setTier(e.target.value)} className="px-2 py-1 rounded bg-slate-900 border border-slate-600 text-white" data-testid="admin-test-sub-tier">
        <option value="monthly">Mensile</option><option value="annual">Annuale</option>
      </select>
      <Button onClick={create} className="h-7 px-3 text-xs bg-violet-600 hover:bg-violet-500" data-testid="admin-test-sub-create">Crea</Button>
    </div>
  );
};
