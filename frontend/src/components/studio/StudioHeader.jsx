import React from 'react';
import { CheckCircle2, AlertTriangle, Type, Volume2, Image as ImageIcon, ShieldCheck } from 'lucide-react';

const Stat = ({ icon, label, value, tone, testId }) => (
  <div className="rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3 sm:min-w-[150px]" data-testid={testId}>
    <div className="flex items-center gap-2 text-[11px] uppercase tracking-widest text-slate-400 font-semibold">{icon}{label}</div>
    <div className={`mt-1 text-xl font-bold ${tone}`}>{value}</div>
  </div>
);

export const StudioHeader = ({ data, overview }) => {
  const { summary: s, card } = data;
  const textsOk = Object.values(s.texts).filter(Boolean).length;
  const c = s.clips;
  return (
    <div className="space-y-4" data-testid="studio-header">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-xs uppercase tracking-[0.25em] text-cyan-300 font-bold">Studio scheda</div>
          <h1 className="text-4xl sm:text-5xl font-black text-white mt-1" data-testid="studio-title">
            {card.displayIpa} <span className="text-slate-400 text-2xl font-semibold">{card.examples.join(' · ')}</span>
          </h1>
          <div className="mt-2 flex flex-wrap gap-2 text-xs">
            <span className="px-2 py-0.5 rounded-full border border-cyan-500/40 text-cyan-200" data-testid="studio-dialects">Dialetti: {card.dialects.join(' + ')}</span>
            <span className={`px-2 py-0.5 rounded-full border ${card.published ? 'border-emerald-500/40 text-emerald-300' : 'border-slate-600 text-slate-400'}`}>{card.published ? 'Pubblicata' : 'Bozza'}</span>
            {overview && <span className="px-2 py-0.5 rounded-full border border-slate-600 text-slate-300" data-testid="studio-verified-cards">Schede verificate: {overview.verified}/{overview.total}</span>}
          </div>
        </div>
        <div className={`flex items-center gap-2 rounded-xl px-4 py-3 border font-bold ${s.ready ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300' : 'border-amber-500/50 bg-amber-500/10 text-amber-200'}`} data-testid="studio-traffic-light">
          {s.ready ? <CheckCircle2 className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
          {s.ready ? 'Pronta da pubblicare' : s.blockers.length === 1 ? 'Manca 1 cosa' : `Mancano ${s.blockers.length} cose`}
        </div>
      </div>
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-3">
        <Stat icon={<Type className="w-3.5 h-3.5" />} label="Testi" value={`${textsOk}/4`} tone={textsOk === 4 ? 'text-emerald-300' : 'text-amber-200'} testId="studio-stat-texts" />
        <Stat icon={<Volume2 className="w-3.5 h-3.5" />} label="Audio combaciano" value={`${c.ok}/${s.clips_total}`} tone={c.ok === s.clips_total ? 'text-emerald-300' : 'text-white'} testId="studio-stat-audio" />
        <Stat icon={<ShieldCheck className="w-3.5 h-3.5" />} label="Da verificare" value={c.unverified} tone={c.unverified ? 'text-amber-200' : 'text-emerald-300'} testId="studio-stat-unverified" />
        <Stat icon={<AlertTriangle className="w-3.5 h-3.5" />} label="Da rifare · Mancanti" value={`${c.redo} · ${c.missing}`} tone={c.redo + c.missing ? 'text-rose-300' : 'text-emerald-300'} testId="studio-stat-redo" />
        <Stat icon={<ImageIcon className="w-3.5 h-3.5" />} label="Immagini" value={`${s.images_have}/${s.images_total}`} tone="text-white" testId="studio-stat-images" />
      </div>
    </div>
  );
};
