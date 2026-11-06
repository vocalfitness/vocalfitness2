import React, { useState } from 'react';
import axios from 'axios';
import { Button } from '../../components/ui/button';
import { Zap, FlaskConical, Loader2 } from 'lucide-react';

const fmt = (d) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');
const PLAN = { monthly: 'Mensile', annual: 'Annuale' };

const ActivateButton = ({ s, backendUrl, token, showToast, onDone }) => {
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

export const SubStatus = ({ s, ...p }) => (s.status === 'pending_activation'
  ? <span className="inline-flex items-center gap-2"><span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300">da attivare</span><ActivateButton s={s} {...p} /></span>
  : <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300" data-testid={`admin-sub-active-${s.subscription_id}`}>attivo · scade {fmt(s.access_expires_at)}{s.activation_email_sent === false ? ' · email non inviata' : ''}</span>);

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
