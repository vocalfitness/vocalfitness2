import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { Play, RotateCcw, ListChecks } from 'lucide-react';

const WAVES = [
  { n: 1, label: 'Test di livello' }, { n: 2, label: 'Vocali core' },
  { n: 3, label: 'Consonanti' }, { n: 4, label: 'Varianti -ame e resto' },
];
const VOICE = { '6GbJjwgR': 'Steve Dapper US', JBFqnCBs: 'George', wBXNqKUA: 'Adam Radio Announcer' };
const fmt = (iso) => (iso ? new Date(iso).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');

const Clip = ({ c, base, onRestore }) => (
  <div className="grid grid-cols-12 gap-2 items-center border-t border-slate-700 py-2 text-xs" data-testid={`regen-clip-${c.id}`}>
    <div className="col-span-3"><span className="font-mono text-cyan-300">{c.card_id}</span><div className="text-slate-400">{c.key} · {c.text}</div></div>
    <div className="col-span-1">{VOICE[(c.voice || '').slice(0, 8)] || c.voice}</div>
    <div className="col-span-3">{c.old_url ? <audio controls preload="none" src={`${base}${c.old_url}`} className="h-8 w-full" /> : <span className="text-slate-500">nessun originale</span>}</div>
    <div className="col-span-3">{c.status === 'done' ? <audio controls preload="none" src={`${base}${c.new_url}`} className="h-8 w-full" /> : <span className="text-red-400">{c.error || c.status}</span>}</div>
    <div className="col-span-2 text-right">
      {c.restored ? <span className="text-amber-300">ripristinata</span> : c.status === 'done' && (
        <button onClick={() => onRestore([c.id])} data-testid={`regen-restore-clip-${c.id}`} className="px-2 py-1 rounded bg-slate-700 hover:bg-slate-600">Ripristina</button>)}
    </div>
  </div>
);

export const VoiceRegenPanel = ({ backendUrl, token }) => {
  const h = { headers: { Authorization: `Bearer ${token}` } };
  const [plans, setPlans] = useState({});
  const [jobs, setJobs] = useState([]);
  const [open, setOpen] = useState(null);
  const [clips, setClips] = useState([]);
  const [msg, setMsg] = useState('');

  const loadJobs = useCallback(async () => {
    const r = await axios.get(`${backendUrl}/api/admin/audio/regen/jobs`, h); setJobs(r.data.jobs || []);
  }, [backendUrl, token]); // eslint-disable-line
  const loadClips = useCallback(async (id) => {
    const r = await axios.get(`${backendUrl}/api/admin/audio/regen/jobs/${id}/clips`, h); setClips(r.data.clips || []);
  }, [backendUrl, token]); // eslint-disable-line

  useEffect(() => { loadJobs(); }, [loadJobs]);
  const running = jobs.some((j) => j.status === 'running');
  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => { loadJobs(); if (open) loadClips(open); }, 3000);
    return () => clearInterval(id);
  }, [running, open, loadJobs, loadClips]);

  const preview = async (n) => {
    const r = await axios.get(`${backendUrl}/api/admin/audio/regen/plan?wave=${n}`, h);
    setPlans((p) => ({ ...p, [n]: r.data }));
  };
  const start = async (n) => {
    if (!window.confirm(`Avviare l'ondata ${n}? Ogni originale viene salvato e si può ripristinare.`)) return;
    try { await axios.post(`${backendUrl}/api/admin/audio/regen/start`, { wave: n }, h); setMsg(''); loadJobs(); }
    catch (e) { setMsg(e?.response?.data?.detail || 'Avvio non riuscito'); }
  };
  const restore = async (jobId, ids) => {
    const all = ids == null;
    if (all && !window.confirm("Ripristinare TUTTE le clip di questa ondata agli originali?")) return;
    const r = await axios.post(`${backendUrl}/api/admin/audio/regen/restore`, { job_id: jobId, clip_ids: ids ?? null }, h);
    setMsg(`Ripristinate ${r.data.restored} clip`); loadJobs(); loadClips(jobId);
  };
  const toggle = (id) => { setOpen(open === id ? null : id); if (open !== id) loadClips(id); };

  return (
    <section className="rounded-xl bg-slate-800 p-5 space-y-5" data-testid="voice-regen-panel">
      <div>
        <h3 className="font-bold text-lg">Rigenerazione a ondate</h3>
        <p className="text-sm text-slate-400">US → Steve Dapper US (test di livello: Adam Radio Announcer), RP → George. Prima di sostituire, ogni scheda e ogni clip originale vengono salvate: puoi ripristinare una clip o l'intera ondata.</p>
      </div>
      {msg && <p className="text-amber-300 text-sm" data-testid="voice-regen-msg">{msg}</p>}
      <div className="grid md:grid-cols-4 gap-3">
        {WAVES.map((w) => (
          <div key={w.n} className="rounded-lg bg-slate-900 p-4 space-y-2" data-testid={`regen-wave-${w.n}`}>
            <div className="text-xs uppercase text-slate-400 font-bold">Ondata {w.n}</div>
            <div className="font-semibold">{w.label}</div>
            {plans[w.n] && <div className="text-sm text-amber-300" data-testid={`regen-wave-${w.n}-count`}>{plans[w.n].clips} clip in {plans[w.n].cards} schede</div>}
            <div className="flex gap-2">
              <button onClick={() => preview(w.n)} data-testid={`regen-wave-${w.n}-preview`} className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-slate-700 hover:bg-slate-600 text-xs"><ListChecks className="w-3 h-3" /> Conta</button>
              <button onClick={() => start(w.n)} disabled={running} data-testid={`regen-wave-${w.n}-start`} className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-xs font-bold"><Play className="w-3 h-3" /> Avvia</button>
            </div>
          </div>))}
      </div>
      <div data-testid="regen-jobs">
        <h4 className="font-semibold mb-2">Ondate eseguite</h4>
        {jobs.length === 0 && <p className="text-sm text-slate-500">Nessuna ondata ancora eseguita.</p>}
        {jobs.map((j) => (
          <div key={j.id} className="border-t border-slate-700 py-3" data-testid={`regen-job-${j.id}`}>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span className="font-bold">Ondata {j.wave} · {j.label}</span>
              <span className={j.status === 'running' ? 'text-cyan-300' : j.status === 'finished' ? 'text-emerald-400' : 'text-red-400'}>
                {j.status === 'running' ? 'in corso' : j.status === 'finished' ? 'completata' : j.status}</span>
              <span>{j.done}/{j.total} rigenerate · {j.errors} errori · {j.restored} ripristinate</span>
              <span className="text-slate-500">{fmt(j.started_at)}</span>
              <button onClick={() => toggle(j.id)} data-testid={`regen-job-open-${j.id}`} className="ml-auto px-3 py-1 rounded bg-slate-700 hover:bg-slate-600 text-xs">{open === j.id ? 'Chiudi' : 'Ascolta e verifica'}</button>
              <button onClick={() => restore(j.id, null)} data-testid={`regen-job-restore-${j.id}`} className="inline-flex items-center gap-1 px-3 py-1 rounded bg-red-700 hover:bg-red-600 text-xs"><RotateCcw className="w-3 h-3" /> Ripristina ondata</button>
            </div>
            {open === j.id && (
              <div className="mt-2">
                <div className="grid grid-cols-12 gap-2 text-[11px] uppercase text-slate-400"><div className="col-span-3">Clip</div><div className="col-span-1">Voce</div><div className="col-span-3">Originale</div><div className="col-span-3">Nuova</div></div>
                {clips.map((c) => <Clip key={c.id} c={c} base={backendUrl} onRestore={(ids) => restore(j.id, ids)} />)}
              </div>)}
          </div>))}
      </div>
    </section>
  );
};
