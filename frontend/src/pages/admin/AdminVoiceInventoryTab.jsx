import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { RefreshCw } from 'lucide-react';
import { VoiceRegenPanel } from './VoiceRegenPanel';

const VOICE = { vecchia_voce: 'Vecchia voce (IT)', daniel: 'Daniel', steve_dapper_us: 'Steve Dapper US', adam_us: 'Adam Radio Announcer', george_rp: 'George', altro: 'Altro / registrazione' };
const ACC = { AmE: 'US', RP: 'RP', neutro: 'Senza accento' };
const RETIRED = ['vecchia_voce', 'daniel'];
// Neutral clips become two (US + RP), so they count double in the regeneration total.
const regenCount = (acc, n) => (acc === 'neutro' ? n * 2 : n);

const parse = (obj) => Object.entries(obj || {}).map(([k, n]) => {
  const [voice, acc, sec] = k.split('/');
  return { voice, acc, sec, n };
}).sort((a, b) => b.n - a.n);

const Table = ({ rows, testid, showSec }) => (
  <table className="w-full text-sm" data-testid={testid}>
    <thead><tr className="text-left text-slate-400 text-xs uppercase">
      <th className="py-2">Voce</th><th>Accento</th>{showSec && <th>Sezione</th>}<th className="text-right">Clip</th>
    </tr></thead>
    <tbody>{rows.map((r) => (
      <tr key={`${r.voice}-${r.acc}-${r.sec}`} className={`border-t border-slate-700 ${RETIRED.includes(r.voice) ? 'text-amber-300' : 'text-slate-200'}`}>
        <td className="py-1.5">{VOICE[r.voice] || r.voice}</td><td>{ACC[r.acc] || r.acc}</td>
        {showSec && <td>{r.sec.replace(/_/g, ' ')}</td>}<td className="text-right font-mono">{r.n}</td>
      </tr>))}</tbody>
  </table>
);

export const AdminVoiceInventoryTab = ({ backendUrl, token }) => {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try {
      const res = await axios.get(`${backendUrl}/api/admin/audio/voice-inventory`, { headers: { Authorization: `Bearer ${token}` } });
      setData(res.data);
    } catch (e) { setError(e?.response?.data?.detail || 'Caricamento non riuscito'); }
  }, [backendUrl, token]);
  useEffect(() => { load(); }, [load]);

  if (error) return <p className="text-red-400" data-testid="voice-inventory-error">{error}</p>;
  if (!data) return <p className="text-slate-400">Caricamento…</p>;
  const sections = parse(data.by_section);
  const retired = sections.filter((r) => RETIRED.includes(r.voice));
  const total = retired.reduce((s, r) => s + regenCount(r.acc, r.n), 0);
  const cards = Object.entries(data.cards_to_regenerate || {}).filter(([, per]) => Object.keys(per).some((k) => RETIRED.some((v) => k.startsWith(v))));

  return (
    <div className="space-y-6 text-white" data-testid="voice-inventory-tab">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Inventario voci</h2>
          <p className="text-sm text-slate-400">Sola lettura. Regola: RP = George, US = Steve Dapper US. In giallo le voci ritirate.</p>
        </div>
        <button onClick={load} data-testid="voice-inventory-refresh" className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-sm"><RefreshCw className="w-4 h-4" /> Aggiorna</button>
      </div>
      <div className="rounded-xl bg-amber-500/10 border border-amber-500/40 p-5" data-testid="voice-inventory-total">
        <div className="text-xs uppercase text-amber-300 font-bold">Clip da rigenerare</div>
        <div className="text-4xl font-black text-amber-300">{total}</div>
        <div className="text-xs text-slate-400 mt-1">Le clip senza accento contano doppio (diventano una US e una RP).</div>
      </div>
      <VoiceRegenPanel backendUrl={backendUrl} token={token} />
      <section className="rounded-xl bg-slate-800 p-5"><h3 className="font-bold mb-2">Da rigenerare, per accento e sezione</h3><Table rows={retired} showSec testid="voice-inventory-retired" /></section>
      <section className="rounded-xl bg-slate-800 p-5" data-testid="voice-inventory-cards">
        <h3 className="font-bold mb-2">Schede coinvolte ({cards.length})</h3>
        {cards.map(([id, per]) => (
          <div key={id} className="border-t border-slate-700 py-2 text-sm"><span className="font-mono text-cyan-300">{id}</span>{' '}
            <span className="text-slate-300">{Object.entries(per).filter(([k]) => RETIRED.some((v) => k.startsWith(v))).map(([k, n]) => { const [v, a, s] = k.split('/'); return `${VOICE[v]} ${ACC[a]} ${s.replace(/_/g, ' ')}: ${n}`; }).join(' · ')}</span>
          </div>))}
      </section>
      <section className="rounded-xl bg-slate-800 p-5"><h3 className="font-bold mb-2">Tutte le clip, per voce e accento</h3><Table rows={parse(data.totals)} testid="voice-inventory-totals" /></section>
    </div>
  );
};
