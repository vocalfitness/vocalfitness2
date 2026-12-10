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

  go(fn) { this.setState({ failed: false }); if (fn) fn(); }

  componentDidCatch(error, info) { reportShadowingError(error, { ...this.props.context, component: String(info?.componentStack || '').slice(0, 1000) }); }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="mt-16 rounded-3xl border border-orange-400 bg-[#2a1d12] p-6 text-center" data-testid="sh-crash">
        <p className="text-2xl font-extrabold">Qualcosa non ha funzionato</p>
        <p className="mt-2 text-lg text-slate-300">Ho registrato il problema. Riprova questo pezzo.</p>
        <button type="button" data-testid="sh-crash-retry" onClick={() => this.go(this.props.onReset)}
          className="mt-6 min-h-[56px] w-full rounded-2xl bg-orange-400 text-xl font-extrabold text-slate-950">Riprova</button>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <button type="button" data-testid="sh-crash-prev" disabled={!this.props.onPrev} onClick={() => this.go(this.props.onPrev)}
            className="min-h-[48px] rounded-2xl border border-[#2c3a5e] px-3 text-base font-bold text-slate-200 disabled:opacity-30">← Pezzo precedente</button>
          <button type="button" data-testid="sh-crash-skip" disabled={!this.props.onSkip} onClick={() => this.go(this.props.onSkip)}
            className="min-h-[48px] rounded-2xl border border-[#2c3a5e] px-3 text-base font-bold text-slate-200 disabled:opacity-30">Salta questo pezzo →</button>
        </div>
        <button type="button" data-testid="sh-crash-exit" onClick={this.props.onExit}
          className="mt-3 min-h-[48px] w-full rounded-2xl border border-[#2c3a5e] text-base font-bold text-slate-200">Torna alle voci</button>
      </div>
    );
  }
}
