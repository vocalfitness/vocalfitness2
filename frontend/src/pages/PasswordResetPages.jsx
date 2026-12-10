import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { Loader2, Lock, Mail, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { BACKEND_URL } from '../lib/backend';

const field = 'w-full pl-11 pr-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white placeholder-blue-300/50 focus:outline-none focus:ring-2 focus:ring-blue-400';
const btn = 'w-full py-3 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-semibold disabled:opacity-50 flex items-center justify-center gap-2';
const errText = (e) => (typeof e.response?.data?.detail === 'string' ? e.response.data.detail : 'Operazione non riuscita, riprova');

const Shell = ({ title, children }) => (
  <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 flex items-center justify-center p-4">
    <div className="w-full max-w-md bg-white/10 backdrop-blur-lg rounded-2xl p-8 border border-white/20">
      <Link to="/login" className="inline-flex items-center gap-1 text-sm text-blue-300 hover:text-white" data-testid="auth-back-to-login"><ArrowLeft className="w-4 h-4" /> Torna al login</Link>
      <h1 className="mt-4 text-2xl font-bold text-white">{title}</h1>
      <div className="mt-6">{children}</div>
    </div>
  </div>
);

const Done = ({ text, testid }) => (
  <div className="text-center" data-testid={testid}>
    <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
    <p className="mt-4 text-blue-100">{text}</p>
  </div>
);

export const ForgotPasswordPage = () => {
  const [identifier, setIdentifier] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { setMsg((await axios.post(`${BACKEND_URL}/api/auth/forgot-password`, { identifier })).data.message); } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };
  return (
    <Shell title="Password dimenticata">
      {msg ? <Done text={msg} testid="forgot-password-done" /> : (
        <form onSubmit={submit} className="space-y-5">
          <p className="text-blue-200 text-sm">Scrivi lo username o l'email del tuo account: ti inviamo un link per scegliere una nuova password.</p>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-blue-400" />
            <input value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="Username o email" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username" required className={field} data-testid="forgot-password-identifier" />
          </div>
          {err && <p className="text-rose-300 text-sm" data-testid="forgot-password-error">{err}</p>}
          <button disabled={busy || !identifier.trim()} className={btn} data-testid="forgot-password-submit">{busy && <Loader2 className="w-4 h-4 animate-spin" />} Invia il link</button>
        </form>
      )}
    </Shell>
  );
};

export const ResetPasswordPage = () => {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const first = params.get('nuovo') === '1';
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const mismatch = pw2 && pw !== pw2;
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { setMsg((await axios.post(`${BACKEND_URL}/api/auth/reset-password`, { token, new_password: pw })).data.message); } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };
  if (!token) return <Shell title="Link non valido"><p className="text-blue-200" data-testid="reset-password-no-token">Il link è incompleto. <Link to="/password-dimenticata" className="underline">Richiedine uno nuovo</Link>.</p></Shell>;
  return (
    <Shell title={first ? 'Imposta la tua password' : 'Scegli una nuova password'}>
      {msg ? (
        <div><Done text={msg} testid="reset-password-done" /><Link to="/login" className={`${btn} mt-6`} data-testid="reset-password-go-login">Vai al login</Link></div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {[[pw, setPw, first ? 'Password (min. 8 caratteri)' : 'Nuova password (min. 8 caratteri)', 'reset-password-new'], [pw2, setPw2, first ? 'Ripeti la password' : 'Ripeti la nuova password', 'reset-password-confirm']].map(([v, set, ph, id]) => (
            <div key={id}>
              <label htmlFor={id} className="block text-blue-200 text-sm mb-1">{ph}</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-blue-400" />
                <input id={id} type="password" value={v} onChange={(e) => set(e.target.value)} autoComplete="new-password" minLength={8} required className={field} data-testid={id} />
              </div>
            </div>
          ))}
          {mismatch && <p className="text-amber-300 text-sm" data-testid="reset-password-mismatch">Le due password non coincidono</p>}
          {err && <p className="text-rose-300 text-sm" data-testid="reset-password-error">{err} {err.includes('scaduto') && <Link to="/password-dimenticata" className="underline font-semibold" data-testid="reset-password-new-link">Chiedi un nuovo link</Link>}</p>}
          <button disabled={busy || pw.length < 8 || pw !== pw2} className={btn} data-testid="reset-password-submit">{busy && <Loader2 className="w-4 h-4 animate-spin" />} {first ? 'Salva la password' : 'Salva la nuova password'}</button>
        </form>
      )}
    </Shell>
  );
};
