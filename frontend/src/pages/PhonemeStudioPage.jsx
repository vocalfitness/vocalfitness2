import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft, Loader2, Settings } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { studioApi } from '../components/studio/studioApi';
import { StudioHeader } from '../components/studio/StudioHeader';
import { TextsStep } from '../components/studio/TextsStep';
import { AudioStep } from '../components/studio/AudioStep';
import { ImagesStep } from '../components/studio/ImagesStep';
import { PublishStep } from '../components/studio/PublishStep';
import { BridgePanel } from '../components/studio/BridgePanel';
import { IdentityPanel } from '../components/studio/IdentityPanel';

const STEPS = [
  { id: 'texts', n: 1, label: 'Testi' },
  { id: 'audio', n: 2, label: 'Audio' },
  { id: 'images', n: 3, label: 'Immagini' },
  { id: 'publish', n: 4, label: 'Pubblica' },
];

const stepBadge = (id, s) => ({
  texts: Object.values(s.texts).filter((x) => !x).length,
  audio: s.clips.unverified + s.clips.redo + s.clips.missing,
  images: s.blockers.filter((b) => b.startsWith("Manca l'immagine")).length,
  publish: s.ready ? 0 : s.blockers.length,
}[id]);

export default function PhonemeStudioPage() {
  const { id } = useParams();
  const { user, loading } = useAuth();
  const [data, setData] = useState(null);
  const [overview, setOverview] = useState(null);
  const [step, setStep] = useState('audio');
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => studioApi.get(id).then(setData).catch((e) => toast.error(e.message)), [id]);
  useEffect(() => { if (user?.role === 'admin') { load(); studioApi.overview().then(setOverview).catch(() => {}); } }, [user, load]);
  const verifiedNow = data?.summary?.verified;
  useEffect(() => { if (verifiedNow !== undefined) studioApi.overview().then(setOverview).catch(() => {}); }, [verifiedNow]);

  const saveTexts = async (body) => {
    setSaving(true);
    try { setData(await studioApi.saveTexts(id, body)); toast.success('Testi salvati'); } catch (e) { toast.error(e.message); } finally { setSaving(false); }
  };

  if (loading) return null;
  if (user?.role !== 'admin') return <div className="min-h-screen bg-slate-950 text-white p-10">Accesso riservato agli admin. <Link to="/login" className="text-cyan-300 underline">Login</Link></div>;

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-200" data-testid="phoneme-studio-page">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-28 space-y-6">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <Link to="/admin/phonemes" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white" data-testid="studio-back-link"><ArrowLeft className="w-4 h-4" /> Schede</Link>
          <Link to={`/admin/phonemes/${id}`} className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-300" data-testid="studio-advanced-link"><Settings className="w-3.5 h-3.5" /> Avanzate (editor completo)</Link>
        </div>
        {!data ? <Loader2 className="w-8 h-8 animate-spin text-cyan-300" /> : (
          <>
            <StudioHeader data={data} overview={overview} />
            <BridgePanel cardId={id} onImported={load} />
            <IdentityPanel key={data.card.id + JSON.stringify(data.card.displayIpaByDialect)} data={data} cardId={id} setData={setData} />
            <nav className="grid grid-cols-2 sm:grid-cols-4 gap-2" data-testid="studio-steps">
              {STEPS.map((s) => {
                const n = stepBadge(s.id, data.summary);
                return (
                  <button key={s.id} onClick={() => setStep(s.id)} className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${step === s.id ? 'border-cyan-400 bg-cyan-500/10' : 'border-slate-800 bg-slate-900/40 hover:border-slate-600'}`} data-testid={`studio-step-${s.id}`}>
                    <span className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-black ${step === s.id ? 'bg-cyan-400 text-slate-950' : 'bg-slate-800 text-slate-300'}`}>{s.n}</span>
                    <span className="font-bold text-white flex-1">{s.label}</span>
                    {n > 0 ? <span className="min-w-[22px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[11px] font-bold flex items-center justify-center">{n}</span> : <span className="text-emerald-300 text-xs font-bold">✓</span>}
                  </button>
                );
              })}
            </nav>
            {step === 'texts' && <TextsStep data={data} onSave={saveTexts} saving={saving} />}
            {step === 'audio' && <AudioStep data={data} setData={setData} cardId={id} />}
            {step === 'images' && <ImagesStep data={data} setData={setData} cardId={id} />}
            {step === 'publish' && <PublishStep data={data} setData={setData} cardId={id} />}
          </>
        )}
      </div>
    </div>
  );
}
