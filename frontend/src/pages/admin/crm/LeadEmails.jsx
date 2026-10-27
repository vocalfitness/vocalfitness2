import React, { useState } from 'react';
import { Send, CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { EMAIL_TEMPLATES, fmtDate, errMsg } from './crmConstants';

export const LeadEmails = ({ api, lead, showToast, onChanged }) => {
  const [busy, setBusy] = useState('');
  const send = async (tpl) => {
    const already = lead.actions_done?.[`email_${tpl.key}`];
    const q = already
      ? `"${tpl.label}" è già stata inviata il ${fmtDate(already.at)}. Inviarla di nuovo a ${lead.email}?`
      : `Inviare "${tpl.label}" a ${lead.email}?`;
    if (!window.confirm(q)) return;
    setBusy(tpl.key);
    try {
      const r = await api.post(`/admin/leads/${lead.id}/email`, { template: tpl.key, language: 'it' });
      showToast('success', `Email inviata: ${r.subject}`);
      onChanged();
    } catch (e) { showToast('error', errMsg(e, 'Invio fallito')); }
    setBusy('');
  };
  return (
    <div className="space-y-3" data-testid="lead-emails">
      <p className="text-[11px] text-slate-500">Variabili sostituite in automatico: {'{{name}}, {{englishLevel}}, {{role}}, {{sector}}'}</p>
      {EMAIL_TEMPLATES.map((tpl) => {
        const done = lead.actions_done?.[`email_${tpl.key}`];
        return (
          <div key={tpl.key} className={`flex items-center gap-3 p-3 rounded-xl border ${done ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-slate-700 bg-slate-800/50'}`} data-testid={`email-tpl-${tpl.key}`}>
            {done ? <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" /> : <Send className="w-5 h-5 text-slate-500 flex-shrink-0" />}
            <div className="flex-1 min-w-0">
              <p className="text-sm text-white font-medium">{tpl.label}</p>
              <p className="text-[11px] text-slate-400" data-testid={`email-tpl-status-${tpl.key}`}>
                {done ? `Inviata ${fmtDate(done.at)}${done.by ? ` da ${done.by}` : ''}` : 'Non ancora inviata'}
              </p>
            </div>
            <Button size="sm" onClick={() => send(tpl)} disabled={!!busy || !lead.email} className={done ? 'bg-slate-700 hover:bg-slate-600' : 'bg-blue-600 hover:bg-blue-500'} data-testid={`lead-template-${tpl.key}`}>
              {busy === tpl.key ? <Loader2 className="w-4 h-4 animate-spin" /> : done ? 'Invia di nuovo' : 'Invia'}
            </Button>
          </div>
        );
      })}
      <a href={`mailto:${lead.email}`} className="block text-center text-xs text-slate-400 hover:text-white pt-1">Apri il tuo client email (poi registra l'invio nella Timeline)</a>
    </div>
  );
};
