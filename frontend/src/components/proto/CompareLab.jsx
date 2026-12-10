import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { blobToWav } from '../../lib/blobToWav';
import { CompareResult } from './CompareResult';
import { useCountdownRecorder } from './useCountdownRecorder';

export const CompareLab = ({ api, headers }) => {
  const [samples, setSamples] = useState([]);
  const [sid, setSid] = useState('');
  const [segs, setSegs] = useState([]);
  const [segId, setSegId] = useState('');
  const [src, setSrc] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [open, setOpen] = useState(null);
  const [err, setErr] = useState('');
  const audio = useRef(null);
  const seg = segs.find((s) => s.id === segId);

  const loadJobs = async () => setJobs((await axios.get(`${api}/jobs?kind=compare`, { headers })).data);
  useEffect(() => { axios.get(`${api}/samples`, { headers }).then((r) => { setSamples(r.data); setSid(r.data[0]?.id || ''); }); loadJobs(); }, []);
  useEffect(() => {
    if (!sid) return;
    axios.get(`${api}/samples/${sid}/segments`, { headers }).then((r) => { setSegs(r.data); setSegId(r.data[0]?.id || ''); });
    axios.get(`${api}/audio/${sid}`, { headers, responseType: 'blob' }).then((r) => setSrc(URL.createObjectURL(r.data)));
  }, [sid]);
  useEffect(() => {
    if (!jobs.some((j) => j.status === 'running')) return undefined;
    const t = setTimeout(() => loadJobs().catch(() => {}), 2500);
    return () => clearTimeout(t);
  }, [jobs]);

  const send = async (blob, trimMs) => {
    setErr('');
    try {
      const wav = await blobToWav(blob, trimMs);
      const fd = new FormData();
      fd.append('sid', sid); fd.append('segment', segId); fd.append('file', wav, 'tentativo.wav');
      await axios.post(`${api}/compare`, fd, { headers });
      await loadJobs();
    } catch (e) { setErr(e.response?.data?.detail || e.message); }
  };
  const rec = useCountdownRecorder(seg ? seg.dur + 3 : 0, send);
  const busy = rec.phase !== null;

  const playModel = () => {
    const a = audio.current;
    a.currentTime = seg.start;
    a.ontimeupdate = () => { if (a.currentTime >= seg.end) a.pause(); };
    a.play();
  };
  const openJob = async (j) => setOpen((await axios.get(`${api}/jobs/${j.id}`, { headers })).data);

  return (
    <div className="mb-6 rounded border border-cyan-800 p-3" data-testid="cmp-lab">
      <h2 className="mb-2 text-lg font-semibold">Confronto studente / modello · blocco 1 (tonality + tone)</h2>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <select value={sid} onChange={(e) => { setSid(e.target.value); setOpen(null); }} disabled={busy} className="rounded bg-slate-800 px-2 py-1 text-sm" data-testid="cmp-sample">
          {samples.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <select value={segId} onChange={(e) => { setSegId(e.target.value); setOpen(null); }} disabled={busy} className="max-w-xl rounded bg-slate-800 px-2 py-1 text-sm" data-testid="cmp-segment">
          {segs.map((s) => <option key={s.id} value={s.id}>{s.kind === 'group' ? 'Thought group' : 'Frase intera'} · {s.dur} s · {s.text}</option>)}
        </select>
      </div>
      {seg && (
        <div className="mb-3 rounded bg-slate-900 p-4" data-testid="cmp-segment-card" key={`${sid}-${segId}`}>
          <p className="mb-1 text-sm text-slate-400" data-testid="cmp-instruction">Ascolta il modello, poi premi Registra e ripeti queste parole imitando melodia e pause.</p>
          <p className="text-3xl font-semibold leading-snug text-white" data-testid="cmp-segment-text">{seg.text}</p>
          <p className="mb-3 font-mono text-lg text-cyan-300" data-testid="cmp-segment-ipa">/{seg.ipa}/</p>
          <div className="flex flex-wrap items-center gap-2">
            <audio ref={audio} src={src} className="hidden" />
            <button onClick={playModel} disabled={busy} className="rounded bg-slate-700 px-3 py-1 text-sm" data-testid="cmp-play-model">Ascolta il modello ({seg.dur} s)</button>
            {!busy
              ? <button onClick={() => rec.start().catch((e) => setErr(e.message))} className="rounded bg-orange-600 px-3 py-1 text-sm text-white" data-testid="cmp-record">Registra (max {Math.round(seg.dur + 3)} s)</button>
              : rec.phase === 'speak'
                ? <button onClick={rec.stop} className="rounded bg-red-600 px-3 py-1 text-sm text-white" data-testid="cmp-stop">Parla! · Stop · {Math.max(0, rec.left).toFixed(1)} s</button>
                : <span className="rounded bg-amber-500 px-4 py-1 text-2xl font-bold text-black" data-testid="cmp-countdown">{rec.phase}</span>}
            {err && <span className="text-sm text-red-400" data-testid="cmp-error">{String(err)}</span>}
          </div>
        </div>
      )}
      <div className="mb-3" data-testid="cmp-jobs">
        {jobs.map((j) => (
          <button key={j.id} onClick={() => openJob(j)} disabled={j.status === 'running'} data-testid={`cmp-job-${j.id}`}
            className="mb-1 mr-2 rounded bg-slate-800 px-2 py-1 text-left text-xs disabled:opacity-60">
            {j.sid} · {j.name.slice(0, 40)} · {j.status === 'running' ? 'in corso…' : j.status === 'done' ? 'pronto' : `errore: ${j.error}`}
          </button>
        ))}
      </div>
      {open?.status === 'done' && <CompareResult r={open.result} />}
    </div>
  );
};
