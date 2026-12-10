import React, { useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { BACKEND_URL } from '../lib/backend';

const API = `${BACKEND_URL}/api/proto/prosody`;

const ClipMarker = ({ clip, headers, showAuto, onSaved }) => {
  const [marks, setMarks] = useState(new Set(clip.marks || []));
  const [src, setSrc] = useState(null);
  const audio = useRef(null);
  useEffect(() => { axios.get(`${API}/audio/${clip.id}`, { headers, responseType: 'blob' }).then((r) => setSrc(URL.createObjectURL(r.data))); }, [clip.id]);

  const toggle = async (i) => {
    const next = new Set(marks);
    next.has(i) ? next.delete(i) : next.add(i);
    setMarks(next);
    await axios.put(`${API}/calibration/marks/${clip.id}`, { gaps: [...next] }, { headers });
    onSaved();
  };
  const playFrom = (w) => { audio.current.currentTime = Math.max(0, w.start - 0.05); audio.current.play(); };
  const auto = new Set(clip.active);

  return (
    <div className="mb-4 rounded border border-slate-700 p-3" data-testid={`calib-clip-${clip.id}`}>
      <div className="mb-2 flex items-center justify-between">
        <b className="text-sm">{clip.label}</b>
        <span className="text-xs text-slate-400" data-testid={`calib-count-${clip.id}`}>{marks.size ? `${marks.size} confini segnati` : 'non ancora segnata'}</span>
      </div>
      <audio ref={audio} src={src} controls className="mb-2 h-8 w-full" data-testid={`calib-audio-${clip.id}`} />
      <div className="flex flex-wrap items-center gap-y-2 text-lg leading-relaxed">
        {clip.words.map((w, i) => (
          <React.Fragment key={i}>
            <button onClick={() => playFrom(w)} className="rounded px-1 hover:bg-slate-700" data-testid={`calib-word-${clip.id}-${i}`}>{w.word}{w.punct}</button>
            {i < clip.words.length - 1 && (
              <button onClick={() => toggle(i)} data-testid={`calib-gap-${clip.id}-${i}`} title="Segna o togli un confine qui"
                className={`mx-0.5 h-7 w-3 rounded-sm ${marks.has(i) ? 'bg-amber-400' : showAuto && auto.has(i) ? 'bg-cyan-800' : 'bg-slate-800 hover:bg-slate-600'}`}>
                {marks.has(i) ? '‖' : ''}
              </button>
            )}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};

const Score = ({ s }) => <span className="font-mono">{s.matched} coincidono · {s.missed} mancanti · {s.extra} in più</span>;

export default function ProtoCalibrationPage() {
  const { token, isAdmin: adminFn, loading } = useAuth();
  const isAdmin = adminFn();
  const [data, setData] = useState(null);
  const [fit, setFit] = useState(null);
  const [showAuto, setShowAuto] = useState(false);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const headers = { Authorization: `Bearer ${token}` };
  const load = () => axios.get(`${API}/calibration`, { headers }).then((r) => setData(r.data)).catch((e) => setErr(e.message));
  useEffect(() => { if (token && isAdmin) load(); }, [token, isAdmin]);

  const run = async (what) => {
    setBusy(what); setErr('');
    try {
      if (what === 'fit') setFit((await axios.post(`${API}/calibration/fit`, {}, { headers })).data);
      else { await axios.post(`${API}/calibration/apply`, fit.cfg, { headers }); await load(); }
    } catch (e) { setErr(e.response?.data?.detail || e.message); }
    setBusy('');
  };

  if (loading) return null;
  if (!isAdmin) return <Navigate to="/login" replace />;
  return (
    <div className="min-h-screen bg-slate-950 px-4 py-6 text-slate-200" data-testid="calib-page">
      <h1 className="text-2xl font-bold">Taratura dei confini dei thought group</h1>
      <p className="mb-3 text-sm text-slate-400">Ascolta ogni clip (clic su una parola = ascolto da lì) e clicca lo spazio tra due parole dove senti un confine. I segni si salvano da soli.
        Regola misurata: confine se pausa lunga, oppure pausa breve + reset del pitch, oppure reset del pitch molto netto.</p>
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded border border-slate-700 p-3">
        <label className="text-sm"><input type="checkbox" checked={showAuto} onChange={(e) => setShowAuto(e.target.checked)} className="mr-1" data-testid="calib-show-auto" />mostra i confini automatici attuali (azzurro)</label>
        <button onClick={() => run('fit')} disabled={!!busy} className="rounded bg-cyan-700 px-3 py-1 text-sm" data-testid="calib-fit">{busy === 'fit' ? 'Calcolo…' : 'Calcola la taratura sui miei segni'}</button>
        {data?.cfg && <span className="text-xs text-slate-400" data-testid="calib-current-cfg">Soglie in uso: pausa lunga ≥ {data.cfg.p_long} s · pausa breve ≥ {data.cfg.p_short} s con reset ≥ {data.cfg.reset} st · reset da solo ≥ {data.cfg.reset_only} st</span>}
        {!data?.cfg && <span className="text-xs text-slate-400">Soglie in uso: regola precedente (solo pause ≥ 0,15 s)</span>}
        {err && <span className="text-sm text-red-400" data-testid="calib-error">{String(err)}</span>}
      </div>
      {fit && (
        <div className="mb-4 rounded border border-cyan-700 p-3 text-sm" data-testid="calib-fit-result">
          <p className="mb-1">Soglie proposte: pausa lunga ≥ <b>{fit.cfg.p_long} s</b> · pausa breve ≥ <b>{fit.cfg.p_short} s</b> con reset ≥ <b>{fit.cfg.reset} st</b> · reset da solo ≥ <b>{fit.cfg.reset_only === 99 ? 'disattivato' : `${fit.cfg.reset_only} st`}</b></p>
          <table className="mb-2 text-xs"><thead><tr className="text-slate-400"><th className="pr-4 text-left">clip</th><th className="pr-4 text-left">segnati</th><th className="pr-4 text-left">prima (solo pause)</th><th className="pr-4 text-left">dopo la taratura</th><th className="text-left">dopo, soglie tarate sulle altre clip</th></tr></thead>
            <tbody>
              {fit.rows.map((r) => <tr key={r.id}><td className="pr-4">{r.id}</td><td className="pr-4">{r.marked}</td><td className="pr-4"><Score s={r.before} /></td><td className="pr-4"><Score s={r.after} /></td><td><Score s={r.held_out} /></td></tr>)}
              <tr className="font-bold" data-testid="calib-fit-total"><td className="pr-4">totale</td><td className="pr-4">{fit.total.marked}</td><td className="pr-4"><Score s={fit.total.before} /></td><td className="pr-4"><Score s={fit.total.after} /></td><td><Score s={fit.total.held_out} /></td></tr>
            </tbody></table>
          <p className="mb-2 text-xs text-slate-400">L'ultima colonna misura ogni clip con soglie tarate solo sulle altre: dice quanto la taratura regge su una clip nuova.</p>
          <button onClick={() => run('apply')} disabled={!!busy} className="rounded bg-amber-500 px-3 py-1 text-sm font-semibold text-black" data-testid="calib-apply">{busy === 'apply' ? 'Applico e ricalcolo le clip…' : 'Applica queste soglie'}</button>
        </div>
      )}
      {data?.clips.map((c) => <ClipMarker key={c.id} clip={c} headers={headers} showAuto={showAuto} onSaved={() => setFit(null)} />)}
    </div>
  );
}
