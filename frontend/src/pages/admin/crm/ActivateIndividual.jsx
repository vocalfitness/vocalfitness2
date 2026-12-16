import React, { useState } from 'react';
import { UserCheck, PencilLine } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { errMsg, fmtDate } from './crmConstants';
import { IndividualCopyEditor } from './IndividualCopyEditor';

const FORMULAS = [{ id: 'online', label: 'One-to-one online' }, { id: 'hybrid', label: 'Ibrido' }];
const sel = 'w-full px-2 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white text-sm';

export const ActivateIndividual = ({ lead, api, showToast, onChanged }) => {
  const [formula, setFormula] = useState(lead.individual_formula || 'online');
  const [expires, setExpires] = useState('');
  const [busy, setBusy] = useState(false);
  const [editCopy, setEditCopy] = useState(false);
  const done = lead.actions_done?.individual_activated;

  const activate = async () => {
    if (!expires) { showToast('error', "Scegli la data di scadenza dell'accesso"); return; }
    if (!window.confirm(`Attivare ${lead.name || lead.email} come cliente individual (${FORMULAS.find((f) => f.id === formula).label}) fino al ${expires.split('-').reverse().join('/')}? Parte subito la mail di benvenuto.`)) return;
    setBusy(true);
    try {
      const { data } = await api.post(`/admin/crm/leads/${lead.id}/activate-individual`, { formula, access_expires_at: expires });
      showToast(data.email_sent ? 'success' : 'error', data.email_sent
        ? `Cliente attivato (account ${data.account}): mail di benvenuto inviata`
        : `Cliente attivato (account ${data.account}), ma la mail non è partita`);
      onChanged();
    } catch (e) { showToast('error', errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-3" data-testid="activate-individual-panel">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-emerald-200 flex items-center gap-1.5"><UserCheck className="w-4 h-4" /> Cliente pagante individual</p>
        <button type="button" onClick={() => setEditCopy((v) => !v)} className="text-xs text-slate-300 hover:text-white flex items-center gap-1" data-testid="individual-copy-toggle"><PencilLine className="w-3.5 h-3.5" /> Testi mail</button>
      </div>
      {done && <p className="text-xs text-emerald-300" data-testid="individual-activated-note">Già attivato il {fmtDate(done.at)}{done.by ? ` da ${done.by}` : ''}: puoi riattivarlo per cambiare formula o scadenza.</p>}
      <div className="grid grid-cols-2 gap-3">
        <label className="block"><span className="block text-[10px] uppercase tracking-widest text-slate-500 mb-1">Formula</span>
          <select value={formula} onChange={(e) => setFormula(e.target.value)} className={sel} data-testid="individual-formula-select">
            {FORMULAS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
          </select>
        </label>
        <label className="block"><span className="block text-[10px] uppercase tracking-widest text-slate-500 mb-1">Accesso fino al *</span>
          <input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} className={sel} data-testid="individual-expires-input" />
        </label>
      </div>
      <p className="text-[11px] text-slate-400">Nuovo cliente: riceve «Imposta la tua password» (link personale, 7 giorni, uso singolo). Chi ha già un account accede con quello di sempre: la sua password non cambia.</p>
      <div className="flex justify-end">
        <Button size="sm" disabled={busy || !lead.email} onClick={activate} className="bg-emerald-600 hover:bg-emerald-500" data-testid="activate-individual-btn">
          {busy ? 'Attivazione…' : 'Attiva e invia mail'}
        </Button>
      </div>
      {editCopy && <IndividualCopyEditor api={api} showToast={showToast} />}
    </div>
  );
};
