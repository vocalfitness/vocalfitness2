import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Upload, Loader2 } from 'lucide-react';
import BACKEND_URL, { authHeaders } from '../lib/backend';
import { useResourceAccess } from '../lib/useResourceAccess';
import LMSPremiumPaywall from '../components/LMSPremiumPaywall';
import { SH_BG, TopBar, BigButton } from '../components/shadowing/ui';
import { fileToWav } from '../lib/blobToWav';

export const SH_API = `${BACKEND_URL}/api/shadowing`;

export const pollSource = async (id, onFail) => {
  for (let i = 0; i < 120; i += 1) {
    const { data } = await axios.get(`${SH_API}/sources/${id}`, { headers: authHeaders() });
    if (data.status === 'ready') return true;
    if (data.status === 'failed') { onFail(data.error || 'Preparazione non riuscita'); return false; }
    await new Promise((r) => setTimeout(r, 2000));
  }
  onFail('Preparazione troppo lunga: riprova.');
  return false;
};

const ClipCard = ({ c, first, onStart }) => (
  <div className="flex flex-col rounded-3xl border border-[#26304f] bg-[#121a33] p-6" data-testid={`sh-clip-${c.id}`}>
    <div className="flex items-start justify-between gap-3">
      <div>
        <p className="text-2xl font-extrabold">{c.name}</p>
        <p className="text-lg text-slate-300">{c.desc}</p>
      </div>
      <span className={`rounded-full border-2 px-3 py-1 text-sm font-extrabold uppercase ${c.level === 'facile' ? 'border-cyan-400 text-cyan-300' : 'border-orange-400 text-orange-300'}`}>{c.level}</span>
    </div>
    <p className="mt-3 text-base text-slate-400 lg:mb-4">{c.sentences} frasi · circa {c.minutes} minuti</p>
    <BigButton tone={first ? 'orange' : 'dark'} className="mt-4 lg:mt-auto" onClick={onStart} data-testid={`sh-start-${c.id}`}>Inizia</BigButton>
  </div>
);

export default function ShadowingHomePage() {
  const access = useResourceAccess();
  const nav = useNavigate();
  const [accent, setAccent] = useState(() => localStorage.getItem('vf_sh_accent') || 'RP');
  const [clips, setClips] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const fileRef = useRef(null);

  useEffect(() => {
    if (!access?.['shadowing-lab']) return;
    localStorage.setItem('vf_sh_accent', accent);
    setClips(null);
    axios.get(`${SH_API}/clips?accent=${accent}`, { headers: authHeaders() }).then((r) => setClips(r.data)).catch(() => setErr('Non riesco a caricare le voci'));
  }, [accent, access]);

  const upload = async (file) => {
    if (!file) return;
    setBusy(true); setErr('');
    try {
      const fd = new FormData();
      const wav = await fileToWav(file).catch(() => { throw new Error('Questo file non si legge: prova con un mp3 o mp4'); });
      fd.append('file', wav, `${file.name.replace(/\.[^.]+$/, '')}.wav`); fd.append('accent', accent);
      const { data } = await axios.post(`${SH_API}/upload`, fd, { headers: authHeaders() });
      if (await pollSource(data.id, setErr)) nav(`/lms/shadowing/${data.id}`);
    } catch (e) { setErr(e.response?.data?.detail || e.message || 'Caricamento non riuscito'); }
    setBusy(false);
    fileRef.current.value = '';
  };

  if (!access) return <div className={SH_BG} />;
  if (!access['shadowing-lab']) return <LMSPremiumPaywall variant="fullscreen" cardId="shadowing-lab" cardLabel="VocalFitness" labelPrefix="Shadowing Lab" />;
  return (
    <div className={SH_BG} data-testid="sh-home">
      <div className="mx-auto max-w-md px-5 pb-10 lg:max-w-[1100px] lg:px-10">
        <TopBar to="/lms" back="Portale" right={<span className="text-sm font-extrabold uppercase tracking-[0.2em] text-cyan-300">Shadowing Lab</span>} />
        <h1 className="mt-4 text-4xl font-extrabold leading-tight sm:text-5xl">Imita una voce vera</h1>
        <p className="mt-3 text-lg text-slate-300">Ascolti una frase, la ripeti, e ti diciamo cosa cambiare. Una frase alla volta.</p>
        <div className="mt-6 grid grid-cols-2 gap-1 rounded-2xl bg-[#121a33] p-1.5 lg:max-w-md" data-testid="sh-accent">
          {[['RP', 'Britannico'], ['US', 'Americano']].map(([k, l]) => (
            <button key={k} type="button" onClick={() => setAccent(k)} data-testid={`sh-accent-${k}`}
              className={`min-h-[52px] rounded-xl text-xl font-extrabold transition-colors ${accent === k ? 'bg-cyan-400 text-slate-950' : 'text-slate-300'}`}>{l}</button>
          ))}
        </div>
        <div className="mt-6 grid gap-5 lg:grid-cols-2 xl:grid-cols-3" data-testid="sh-clip-grid">
          {!clips && <Loader2 className="mx-auto h-8 w-8 animate-spin text-cyan-300 lg:col-span-full" />}
          {clips?.map((c, i) => <ClipCard key={c.id} c={c} first={i === 0} onStart={() => nav(`/lms/shadowing/${c.id}`)} />)}
          <button type="button" onClick={() => fileRef.current.click()} disabled={busy} data-testid="sh-upload"
            className="flex w-full items-center gap-4 rounded-3xl border-2 border-dashed border-[#2c3a5e] p-5 text-left lg:col-span-full">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#1e2a4a]">{busy ? <Loader2 className="h-7 w-7 animate-spin text-cyan-300" /> : <Upload className="h-7 w-7 text-cyan-300" />}</span>
            <span><span className="block text-xl font-extrabold">{busy ? 'Sto preparando il tuo audio…' : 'Usa un tuo audio'}</span><span className="text-base text-slate-400">mp3 o mp4, massimo 60 secondi</span></span>
          </button>
          <input ref={fileRef} type="file" accept="audio/*,video/mp4,.mp3,.mp4,.m4a" className="hidden" onChange={(e) => upload(e.target.files[0])} data-testid="sh-upload-input" />
          {err && <p className="rounded-2xl bg-red-500/10 p-4 text-base text-red-300 lg:col-span-full" data-testid="sh-error">{err}</p>}
        </div>
      </div>
    </div>
  );
}
