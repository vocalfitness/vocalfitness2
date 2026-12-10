import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { UserPlus, AlertTriangle, FileText, Save } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { gcApi, inputCls, fmt } from './groupClasses/api';
import { ClassCard } from './groupClasses/ClassCard';
import { CopyEditor } from './groupClasses/CopyEditor';

const AddEnrollee = ({ api, refresh, showToast }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [method, setMethod] = useState('bank');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      const r = await api.post('/enroll', { name, email, method });
      showToast(r.status === 'duplicate' ? `Già iscritto alla ${r.class}: non duplicato` : `Iscritto alla ${r.class} · mail di benvenuto inviata`, r.status === 'duplicate' ? 'error' : undefined);
      setName(''); setEmail(''); await refresh();
    } catch (e) { showToast(e.message, 'error'); }
    setBusy(false);
  };
  return (
    <div className="bg-slate-800 rounded-xl p-4 border border-slate-700 flex flex-wrap items-end gap-2" data-testid="gc-add">
      <div className="w-full text-sm font-semibold text-white flex items-center gap-2"><UserPlus className="w-4 h-4 text-amber-400" /> Aggiungi iscritto</div>
      <input placeholder="Nome e cognome" disabled={busy} value={name} onChange={(e) => setName(e.target.value)} className={`${inputCls} flex-1 min-w-[180px]`} data-testid="gc-add-name" />
      <input placeholder="Email" type="email" disabled={busy} value={email} onChange={(e) => setEmail(e.target.value)} className={`${inputCls} flex-1 min-w-[200px]`} data-testid="gc-add-email" />
      <select value={method} disabled={busy} onChange={(e) => setMethod(e.target.value)} className={inputCls} data-testid="gc-add-method">
        <option value="bank">Bonifico</option><option value="paypal">PayPal verificato a mano</option>
      </select>
      <Button disabled={busy || name.trim().length < 2 || !email.includes('@')} onClick={submit} className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold" data-testid="gc-add-submit">Aggiungi iscritto</Button>
    </div>
  );
};

export const AdminGroupClassesTab = ({ backendUrl, token, showToast: rawToast }) => {
  const toastRef = useRef(rawToast);
  toastRef.current = rawToast;
  const showToast = useCallback((msg, kind) => toastRef.current(kind === 'error' ? 'error' : 'success', msg), []);
  const api = useMemo(() => gcApi(backendUrl, token), [backendUrl, token]);
  const [state, setState] = useState(null);
  const [folders, setFolders] = useState([]);
  const [cap, setCap] = useState('');
  const [texts, setTexts] = useState(false);
  const refresh = useCallback(async () => {
    try { const d = await api.list(); setState(d); setCap(String(d.capacity)); } catch (e) { showToast(e.message, 'error'); }
  }, [api, showToast]);
  useEffect(() => { refresh(); api.folders().then(setFolders); }, [refresh, api]);
  if (!state) return null;
  return (
    <div className="space-y-5" data-testid="gc-tab">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-bold text-white">Speak Right 101 · Classi</h2>
        <div className="flex items-center gap-2 ml-auto">
          <span className="text-sm text-slate-400">Iscritti massimi per classe</span>
          <input value={cap} onChange={(e) => setCap(e.target.value.replace(/\D/g, ''))} className={`${inputCls} w-20`} data-testid="gc-capacity" />
          <Button size="sm" onClick={async () => { try { await api.put('/settings', { capacity: Number(cap) }); showToast('Capienza salvata'); refresh(); } catch (e) { showToast(e.message, 'error'); } }} className="bg-slate-700 hover:bg-slate-600 text-white" data-testid="gc-capacity-save"><Save className="w-4 h-4" /></Button>
          <Button size="sm" onClick={() => setTexts(!texts)} className="bg-slate-700 hover:bg-slate-600 text-white" data-testid="gc-texts-toggle"><FileText className="w-4 h-4 mr-1" /> {texts ? 'Torna alle classi' : 'Testi mail e pagina'}</Button>
        </div>
      </div>
      {texts ? <CopyEditor api={api} showToast={showToast} /> : (
        <>
          {state.alerts.length > 0 && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4" data-testid="gc-alerts">
              <div className="flex items-center gap-2 mb-2 text-rose-200 font-semibold"><AlertTriangle className="w-4 h-4" /> Pagamenti doppi da verificare
                <button onClick={async () => { await api.post('/alerts/seen'); refresh(); }} className="ml-auto text-xs text-rose-200 underline" data-testid="gc-alerts-seen">Segna come visti</button></div>
              {state.alerts.map((a) => <p key={a.id} className="text-sm text-rose-100" data-testid={`gc-alert-${a.id}`}>{a.title} · {a.email} · {fmt(a.at)}</p>)}
            </div>
          )}
          <AddEnrollee api={api} refresh={refresh} showToast={showToast} />
          {state.classes.length === 0 && <p className="text-slate-400" data-testid="gc-empty">Nessuna classe ancora: la Classe 1 si crea da sola al primo pagamento.</p>}
          {state.classes.map((c) => <ClassCard key={c.id} cls={c} capacity={state.capacity} api={api} folders={folders} refresh={refresh} showToast={showToast} />)}
        </>
      )}
    </div>
  );
};
