import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { blobToWav } from '../../lib/blobToWav';
import { CompareResult } from './CompareResult';

const useRecorder = (maxS, onDone) => {
  const [left, setLeft] = useState(null);
  const ref = useRef({});
  const stop = () => { const r = ref.current; if (r.mr?.state === 'recording') r.mr.stop(); clearInterval(r.tick); };
  const start = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const mr = new MediaRecorder(stream);
    const chunks = [];
    mr.ondataavailable = (e) => chunks.push(e.data);
    mr.onstop = () => { stream.getTracks().forEach((t) => t.stop()); setLeft(null); onDone(new Blob(chunks, { type: mr.mimeType })); };
    const t0 = Date.now();
    ref.current = { mr, tick: setInterval(() => { const l = maxS - (Date.now() - t0) / 1000; setLeft(l); if (l <= 0) stop(); }, 100) };
    setLeft(maxS);
    mr.start();
  };
  useEffect(() => stop, []);
  return { left, start, stop };
};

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

  const send = async (blob) => {
    setErr('');
    try {
      const wav = await blobToWav(blob, 0);
      const fd = new FormData();
      fd.append('sid', sid); fd.append('segment', segId); fd.append('file', wav, 'tentativo.wav');
      await axios.post(`${api}/compare`, fd, { headers });
      await loadJobs();
    } catch (e) { setErr(e.response?.data?.detail || e.message); }
  };
  const rec = useRecorder(seg ? seg.dur + 3 : 0, send);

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
        <select value={sid} onChange={(e) => setSid(e.target.value)} className="rounded bg-slate-800 px-2 py-1 text-sm" data-testid="cmp-sample">
          {samples.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <select value={segId} onChange={(e) => setSegId(e.target.value)} className="max-w-xl rounded bg-slate-800 px-2 py-1 text-sm" data-testid="cmp-segment">
          {segs.map((s) => <option key={s.id} value={s.id}>{s.kind === 'group' ? 'Thought group' : 'Frase intera'} · {s.dur} s · {s.text}</option>)}
        </select>
      </div>
      {seg && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <audio ref={audio} src={src} className="hidden" />
          <button onClick={playModel} className="rounded bg-slate-700 px-3 py-1 text-sm" data-testid="cmp-play-model">Ascolta il modello</button>
          {rec.left === null
            ? <button onClick={() => rec.start().catch((e) => setErr(e.message))} className="rounded bg-orange-600 px-3 py-1 text-sm text-white" data-testid="cmp-record">Registra (max {Math.round(seg.dur + 3)} s)</button>
            : <button onClick={rec.stop} className="rounded bg-red-600 px-3 py-1 text-sm text-white" data-testid="cmp-stop">Stop · {Math.max(0, rec.left).toFixed(1)} s</button>}
          <span className="text-xs text-slate-400">«{seg.text}»</span>
          {err && <span className="text-sm text-red-400" data-testid="cmp-error">{String(err)}</span>}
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
