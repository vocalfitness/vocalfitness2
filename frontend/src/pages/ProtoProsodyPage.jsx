import React, { useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { BACKEND_URL } from '../lib/backend';
import { fileToWav } from '../lib/blobToWav';
import { ProsodyChart } from '../components/proto/ProsodyChart';
import { CompareLab } from '../components/proto/CompareLab';

const API = `${BACKEND_URL}/api/proto/prosody`;
const MAX_CLIP_S = 60;

const Metric = ({ k, v }) => (
  <div className="rounded bg-slate-800 px-2 py-1 text-xs"><span className="text-slate-400">{k}: </span><span className="font-mono text-slate-100">{v}</span></div>
);

const Metrics = ({ m, degraded }) => (
  <div className="flex flex-wrap gap-1.5" data-testid="proto-metrics">
    <Metric k="Praat" v={`${m.praat_ms} ms`} /><Metric k="Whisper" v={`${m.whisper_ms} ms`} />
    <Metric k="F0 mediana" v={`${m.median_hz} Hz (${m.floor_hz}–${m.ceil_hz})`} />
    <Metric k="salti >3st grezzo → tarato → pulito" v={`${m.jumps_raw} → ${m.jumps_fitted} → ${m.jumps_clean} / ${m.voiced_pairs}`} />
    <Metric k="pause" v={`${m.pauses} (${m.pauses_at_punct} su punteggiatura; punteggiatura totale ${m.punct_total})`} />
    <Metric k="scarto bordi parola vs silenzio" v={`mediana ${m.boundary_offset_median_ms} ms, p90 ${m.boundary_offset_p90_ms} ms`} />
    <Metric k="parole quasi nel silenzio" v={`${m.words_mostly_silent}/${m.words}`} />
    {!m.aligned && <Metric k="sillabe: picchi = attese" v={`${m.multi_syl_peaks_match}/${m.multi_syl_words} polisillabi`} />}
    <Metric k="accenti" v={degraded ? 'non disponibili' : `${m.accents} (${m.accents_on_function_words} su parole funzione${m.accented_function_words?.length ? `: ${m.accented_function_words.join(', ')}` : ''})`} />
    <Metric k="parole a durata zero" v={m.zero_dur_words} />
    {m.aligned && <Metric k="vocali su tratto sonoro" v={`${m.vowels_voiced}/${m.vowels}`} />}
    {m.aligned && <Metric k="fonemi sotto 30 ms" v={`${m.phones_under_30ms}/${m.phones}`} />}
    {m.aligned && <Metric k="scarto da Whisper" v={`mediana ${m.vs_whisper_median_ms} ms`} />}
    {m.aligner && <Metric k="allineatore" v={`calcolo ${m.aligner.infer_s} s per ${m.aligner.audio_s} s audio${m.aligner.total_s ? `, totale chiamata ${m.aligner.total_s} s` : ''}`} />}
  </div>
);

const Clip = ({ title, data, src, testid }) => {
  const audio = useRef(null);
  const [t, setT] = useState(0);
  useEffect(() => {
    const id = setInterval(() => audio.current && !audio.current.paused && setT(audio.current.currentTime), 50);
    return () => clearInterval(id);
  }, []);
  const seek = (x) => { if (audio.current) { audio.current.currentTime = x; audio.current.play(); } };
  return (
    <section className="mb-10 rounded-lg border border-slate-700 bg-slate-900 p-4" data-testid={testid}>
      <h2 className="mb-2 text-base font-semibold text-slate-100">{title}</h2>
      {src && <audio ref={audio} src={src} controls className="mb-2 h-8 w-full" data-testid={`${testid}-audio`} />}
      {data.degraded && <p className="mb-2 rounded bg-amber-900/50 px-3 py-2 text-sm text-amber-200" data-testid={`${testid}-degraded`}>Allineatore esterno non raggiungibile: intonazione, pause e fine gruppo sono misurate; accenti e sillabe non disponibili.</p>}
      <Metrics m={data.metrics} degraded={data.degraded} />
      <ProsodyChart data={data} time={t} onSeek={seek} />
    </section>
  );
};

export default function ProtoProsodyPage() {
  const { token, isAdmin: adminFn, loading } = useAuth();
  const isAdmin = adminFn();
  const [clips, setClips] = useState([]);
  const [up, setUp] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [dialect, setDialect] = useState('RP');
  const [mode, setMode] = useState('aligned');
  const headers = { Authorization: `Bearer ${token}` };

  useEffect(() => {
    if (!token || !isAdmin) return;
    setClips([]);
    (async () => {
      const { data: list } = await axios.get(`${API}/samples`, { headers });
      for (const s of list) {
        const [d, a] = await Promise.all([
          axios.get(`${API}/samples/${s.id}?mode=${mode}`, { headers }),
          axios.get(`${API}/audio/${s.id}`, { headers, responseType: 'blob' }),
        ]);
        setClips((p) => [...p, { ...s, data: d.data, src: URL.createObjectURL(a.data) }]);
      }
    })().catch((e) => setErr(e.message));
  }, [token, isAdmin, mode]);

  const [jobs, setJobs] = useState([]);
  const loadJobs = async () => setJobs((await axios.get(`${API}/jobs`, { headers })).data);
  useEffect(() => { if (token && isAdmin) loadJobs().catch(() => {}); }, [token, isAdmin]);
  useEffect(() => {
    if (!jobs.some((j) => j.status === 'running')) return undefined;
    const t = setTimeout(() => loadJobs().catch(() => {}), 2500);
    return () => clearTimeout(t);
  }, [jobs]);

  const openJob = async (j) => {
    const { data } = await axios.get(`${API}/jobs/${j.id}`, { headers });
    if (data.status === 'done') setUp({ label: `Analisi ${j.name} · ${j.dialect} · ${j.provider || 'nessun allineatore'}`, data: data.result, src: null });
  };

  const upload = async (file) => {
    if (!file) return;
    setBusy(true); setErr('');
    try {
      const wav = await fileToWav(file).catch(() => { throw new Error('Questo browser non riesce a leggere il file'); });
      const head = new DataView(await wav.slice(0, 44).arrayBuffer());
      const seconds = (wav.size - 44) / head.getUint32(28, true);
      if (seconds > MAX_CLIP_S + 0.5) throw new Error(`La clip dura ${Math.round(seconds)} secondi: il limite è ${MAX_CLIP_S} secondi. Taglia la parte che ti interessa e ricaricala.`);
      const fd = new FormData();
      fd.append('file', wav, `${file.name.replace(/\.[^.]+$/, '')}.wav`); fd.append('dialect', dialect);
      await axios.post(`${API}/analyze`, fd, { headers });
      await loadJobs();
    } catch (e) { setErr(e.response?.data?.detail || e.message); }
    setBusy(false);
  };

  if (loading) return null;
  if (!isAdmin) return <Navigate to="/login" replace />;
  return (
    <div className="min-h-screen bg-slate-950 px-4 py-6 text-slate-200" data-testid="proto-prosody-page">
      <h1 className="text-2xl font-bold">Prototipo tecnico · prosodia misurata dal segnale</h1>
      <p className="mb-3 text-sm text-slate-400">Solo anteprima, solo admin. Punti azzurri = pitch pulito (semitoni dalla mediana del parlante), punti grigi = pitch grezzo, area = intensità, bande rosse = pause misurate, ● = accento, ◆ = ultimo accento del gruppo, tacche = confini di sillaba (piene = misurati, tratteggiate = stimati).</p>
      <a href="/proto/prosodia/taratura" className="mb-3 inline-block text-sm text-cyan-400 underline" data-testid="proto-calib-link">Taratura dei confini dei thought group →</a>
      <CompareLab api={API} headers={headers} />
      <div className="mb-3 flex gap-2" data-testid="proto-mode">
        {[['aligned', 'Tempi: allineatore (calcolo locale salvato)'], ['live', 'Tempi: allineatore esterno, dal vivo'], ['whisper', 'Tempi: Whisper']].map(([k, l]) => (
          <button key={k} onClick={() => setMode(k)} data-testid={`proto-mode-${k}`}
            className={`rounded px-3 py-1 text-sm ${mode === k ? 'bg-cyan-600 text-white' : 'bg-slate-800 text-slate-300'}`}>{l}</button>
        ))}
      </div>
      <div className="mb-6 flex flex-wrap items-center gap-3 rounded border border-slate-700 p-3">
        <select value={dialect} onChange={(e) => setDialect(e.target.value)} className="rounded bg-slate-800 px-2 py-1 text-sm" data-testid="proto-dialect">
          <option value="RP">RP</option><option value="US">US</option>
        </select>
        <input type="file" accept="audio/*,video/*" title="Massimo 60 secondi" onChange={(e) => upload(e.target.files[0])} className="text-sm" data-testid="proto-upload-input" />
        <span className="text-xs text-slate-400" data-testid="proto-limit-hint">Massimo 60 secondi</span>
        {busy && <span className="text-sm text-amber-300" data-testid="proto-busy">Invio…</span>}
        {err && <span className="text-sm text-red-400" data-testid="proto-error">{String(err)}</span>}
      </div>
      <div className="mb-6 rounded border border-slate-700 p-3" data-testid="proto-jobs">
        <p className="mb-2 text-sm text-slate-400">Analisi in coda: puoi chiudere la pagina, il risultato resta qui.</p>
        {jobs.map((j) => (
          <button key={j.id} onClick={() => openJob(j)} disabled={j.status !== 'done'} data-testid={`proto-job-${j.id}`}
            className="mr-2 mb-2 rounded bg-slate-800 px-3 py-1 text-left text-xs disabled:opacity-60">
            {j.name} · {j.dialect} · {j.status === 'running' ? 'in corso…' : j.status === 'done' ? 'pronta' : `errore: ${j.error}`}
          </button>
        ))}
      </div>
      {up && <Clip title={up.label} data={up.data} src={up.src} testid="proto-clip-upload" />}
      {clips.map((c) => <Clip key={c.id} title={c.label} data={c.data} src={c.src} testid={`proto-clip-${c.id}`} />)}
    </div>
  );
}
