import React, { useEffect, useState } from 'react';
import { PayPalScriptProvider, PayPalButtons } from '@paypal/react-paypal-js';
import { CheckCircle2, Loader2, AlertTriangle, Mail, Pencil } from 'lucide-react';
import { BACKEND_URL } from '../../lib/backend';

const API = `${BACKEND_URL}/api/group-course`;

const post = async (url, body) => {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.detail || 'Errore di rete, riprova');
  return j;
};

export const Success = ({ result }) => (
  <div className="py-4 text-center" data-testid="gc-pay-success">
    <span className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-blue-600 shadow-lg shadow-blue-600/30"><CheckCircle2 className="h-9 w-9 text-white" /></span>
    <h3 className="text-2xl font-black text-slate-900">Benvenuto in Speak Right 101!</h3>
    <p className="mt-3 leading-relaxed text-slate-600">
      {result.status === 'already_active'
        ? 'Pagamento ricevuto. Il tuo account Vocal Fitness è già attivo: continua ad accedere come sempre.'
        : result.status === 'pending_review'
          ? 'Pagamento ricevuto, PayPal lo sta ancora verificando. Ti attiviamo l\'accesso appena viene confermato.'
          : 'Pagamento confermato: il tuo accesso completo al portale è già attivo.'}
    </p>
    {result.class && (
      <p className="mt-3 leading-relaxed text-slate-600" data-testid="gc-pay-success-class">
        Il tuo posto nella <b>{result.class}</b> è riservato. Sei in lista d'attesa: quando la classe è pronta ti chiediamo le tue disponibilità per fissare giorni e orari.
      </p>
    )}
    <p className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-800" data-testid="gc-pay-success-email">
      <Mail className="h-4 w-4 shrink-0" />
      {result.new_account ? 'Le tue credenziali sono in arrivo a ' : 'Ti abbiamo scritto a '}<b>{result.email}</b>
    </p>
    {result.status !== 'pending_review' && (
      <a href="/login" className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 px-6 py-4 font-bold text-white shadow-xl shadow-blue-600/30 transition-transform duration-300 hover:scale-[1.02]" data-testid="gc-pay-success-login">Accedi al portale</a>
    )}
  </div>
);

export const Checkout = ({ buyer, onEdit, onDone }) => {
  const [cfg, setCfg] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    fetch(`${API}/config`).then((r) => r.json()).then(setCfg).catch(() => setErr('Pagamento non disponibile al momento, riprova o scrivici su WhatsApp.'));
  }, []);

  return (
    <div className="mt-5 rounded-2xl border border-blue-100 bg-blue-50/40 p-4" data-testid="gc-checkout">
      <div className="mb-4 flex items-center justify-between gap-3 text-sm">
        <span className="min-w-0 truncate text-slate-600">Iscrizione per <b className="text-slate-900">{buyer.email}</b></span>
        <button type="button" onClick={onEdit} className="inline-flex shrink-0 items-center gap-1 font-semibold text-blue-700 hover:text-blue-800" data-testid="gc-checkout-edit"><Pencil className="h-3.5 w-3.5" /> Modifica</button>
      </div>
      {cfg?.environment === 'sandbox' && <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800" data-testid="gc-sandbox-badge">Modalità di prova (Sandbox): nessun addebito reale.</p>}
      {!cfg && !err && <p className="flex items-center justify-center gap-2 py-6 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carico il pagamento sicuro…</p>}
      {cfg?.client_id && (
        <PayPalScriptProvider options={{ clientId: cfg.client_id, currency: cfg.currency, intent: 'capture', components: 'buttons', locale: 'it_IT' }}>
          <div className={busy ? 'pointer-events-none opacity-50' : ''} data-testid="gc-paypal-buttons">
            <PayPalButtons
              style={{ layout: 'vertical', shape: 'rect', label: 'pay', height: 48 }}
              forceReRender={[buyer.email]}
              createOrder={async () => { setErr(''); return (await post(`${API}/order`, buyer)).id; }}
              onApprove={async ({ orderID }) => {
                setBusy(true);
                try { onDone(await post(`${API}/order/${orderID}/capture`)); } catch (e) { setErr(e.message); } finally { setBusy(false); }
              }}
              onError={(e) => setErr(e?.message?.includes('non') ? e.message : 'Il pagamento non è andato a buon fine. Nessun addebito: riprova o scrivici su WhatsApp.')}
            />
          </div>
        </PayPalScriptProvider>
      )}
      {busy && <p className="mt-2 flex items-center justify-center gap-2 text-sm font-medium text-blue-700"><Loader2 className="h-4 w-4 animate-spin" /> Confermo il pagamento e attivo il tuo accesso…</p>}
      {err && <p className="mt-3 flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert" data-testid="gc-checkout-error"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{err}</p>}
    </div>
  );
};
