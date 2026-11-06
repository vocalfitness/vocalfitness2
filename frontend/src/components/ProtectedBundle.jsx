import React, { useEffect, useState } from 'react';
import * as ReactAll from 'react';
import * as JsxRuntime from 'react/jsx-runtime';
import * as RouterDom from 'react-router-dom';
import * as LanguageContext from '../context/LanguageContext';
import LMSPremiumPaywall from './LMSPremiumPaywall';
import BACKEND_URL, { authHeaders } from '../lib/backend';
import { useResourceAccess } from '../lib/useResourceAccess';
import { UserBar } from './UserBar';

window.__VF_SHARED = { react: ReactAll, 'react/jsx-runtime': JsxRuntime, 'react-router-dom': RouterDom, LanguageContext };

const loaded = {};
const loadBundle = (id) => {
  if (!loaded[id]) {
    loaded[id] = fetch(`${BACKEND_URL}/api/resources/${id}/bundle`, { headers: authHeaders(), cache: 'no-store' })
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.text(); })
      .then((code) => new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
        s.onload = () => { URL.revokeObjectURL(s.src); resolve(window.__VF_BUNDLES[id]); };
        s.onerror = reject;
        document.head.appendChild(s);
      }))
      .catch((e) => { delete loaded[id]; throw e; });
  }
  return loaded[id];
};

const Shell = ({ children, testid }) => <div className="min-h-screen bg-slate-950 flex items-center justify-center text-cyan-200/70 text-sm" data-testid={testid}>{children}</div>;

/** Renders a premium page whose code is served by the backend only to authorised users. */
export const ProtectedBundle = ({ id, label }) => {
  const access = useResourceAccess();
  const [Comp, setComp] = useState(null);
  const [failed, setFailed] = useState(false);
  const allowed = access?.[id];
  useEffect(() => {
    if (!allowed) return;
    loadBundle(id).then((c) => setComp(() => c)).catch(() => setFailed(true));
  }, [id, allowed]);
  if (!access) return <Shell testid="protected-loading">Caricamento…</Shell>;
  if (!allowed) return <LMSPremiumPaywall variant="fullscreen" cardId={id} cardLabel={label} labelPrefix="Lezione" />;
  if (failed) return <Shell testid="protected-error">Contenuto non disponibile al momento. Riprova tra poco.</Shell>;
  return Comp ? <><UserBar /><Comp /></> : <Shell testid="protected-loading">Caricamento…</Shell>;
};
