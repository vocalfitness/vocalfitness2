import React from 'react';
import axios from 'axios';
import { authHeaders } from '../../lib/backend';
import { SH_API } from '../../pages/ShadowingHomePage';

export const reportShadowingError = (error, info = {}) => {
  axios.post(`${SH_API}/client-error`, {
    message: String(error?.message || error).slice(0, 500), stack: String(error?.stack || '').slice(0, 2000),
    ua: navigator.userAgent, url: window.location.pathname, ...info,
  }, { headers: authHeaders() }).catch(() => {});
};

export class ShadowingErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { failed: false }; }

  static getDerivedStateFromError() { return { failed: true }; }

  componentDidCatch(error, info) { reportShadowingError(error, { ...this.props.context, component: String(info?.componentStack || '').slice(0, 1000) }); }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="mt-16 rounded-3xl border border-orange-400 bg-[#2a1d12] p-6 text-center" data-testid="sh-crash">
        <p className="text-2xl font-extrabold">Qualcosa non ha funzionato</p>
        <p className="mt-2 text-lg text-slate-300">Ho registrato il problema. Riprova questo pezzo.</p>
        <button type="button" data-testid="sh-crash-retry" onClick={() => { this.setState({ failed: false }); this.props.onReset(); }}
          className="mt-6 min-h-[56px] w-full rounded-2xl bg-orange-400 text-xl font-extrabold text-slate-950">Riprova</button>
      </div>
    );
  }
}
