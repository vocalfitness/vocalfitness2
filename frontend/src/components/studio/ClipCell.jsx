import React, { useEffect, useRef } from 'react';
import { Check, X, RefreshCw, Upload, Loader2, Mic, Scissors, Wand2 } from 'lucide-react';
import { StatusChip, PlayButton } from './StudioBits';

const Icon = ({ onClick, title, children, tone = 'hover:text-cyan-300', testId, disabled }) => (
  <button onClick={onClick} disabled={disabled} title={title} className={`p-1.5 rounded-md text-slate-400 ${tone} hover:bg-slate-800 disabled:opacity-30 transition-colors`} data-testid={testId}>{children}</button>
);

export const ClipCell = ({ clip, busy, current, onMark, onGenerate, onUpload, onExtract, onHd }) => {
  const file = useRef(null);
  const box = useRef(null);
  const k = clip.key;
  useEffect(() => { if (current) box.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, [current]);
  return (
    <div ref={box} className={`rounded-xl border px-3 py-2 transition-colors ${current ? 'border-cyan-400 bg-cyan-500/10' : 'border-slate-800 bg-slate-950/50'}`} data-testid={`clip-${k}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-slate-300">{clip.dialect}</span>
        <div className="flex items-center gap-1.5">
          {['upload', 'recorded'].includes(clip.source) && <span title="Tua registrazione" className="text-fuchsia-300" data-testid={`clip-rec-${k}`}><Mic className="w-3.5 h-3.5" /></span>}
          {clip.source === 'extracted' && <span title={clip.extracted ? `Estratto da «${clip.extracted.from}» · F1 ${clip.extracted.f1} · F2 ${clip.extracted.f2} Hz` : ''} className="text-[10px] font-semibold text-violet-300 whitespace-nowrap" data-testid={`clip-extracted-${k}`}>estratto da {clip.dialect === 'RP' ? 'George' : 'voce US'}{clip.extracted ? ` · «${clip.extracted.from}»` : ''}</span>}
          <StatusChip status={clip.status} testId={`clip-status-${k}`} />
        </div>
      </div>
      <p className={`mt-1 text-[10px] ${clip.compliant ? 'text-slate-500' : 'text-amber-300'}`} data-testid={`clip-meta-${k}`}>
        {clip.url ? <>{clip.voice || 'voce non registrata'}{clip.model && clip.model !== '—' ? ` · ${clip.model}` : ''}{clip.made_at ? ` · ${new Date(clip.made_at).toLocaleDateString('it-IT')}` : ''}{clip.deduced && clip.voice ? ' (dal nome file)' : ''}{!clip.compliant && (clip.voice ? ' · da rifare con la voce giusta' : ' · origine sconosciuta: ascolta e decidi')}</> : 'nessun file'}
      </p>
      {clip.origin && <p className={`text-[11px] font-semibold ${clip.origin === 'registrato da Steve' ? 'text-emerald-300' : clip.origin === 'ritagliato' ? 'text-violet-300' : clip.origin === 'manca' ? 'text-rose-300' : 'text-amber-300'}`} data-testid={`clip-origin-${k}`}>Fonema isolato: {clip.origin}</p>}
      {clip.made_from && <p className="mt-1 text-[11px] text-rose-200/80 line-clamp-2" data-testid={`clip-madefrom-${k}`}>Audio creato da: «{clip.made_from}»</p>}
      <div className="mt-1.5 flex items-center gap-0.5">
        <PlayButton url={clip.url} testId={`clip-play-${k}`} />
        <span className="flex-1" />
        {busy ? <Loader2 className="w-4 h-4 animate-spin text-cyan-300 mx-2" /> : (
          <>
            {clip.url && clip.status !== 'ok' && <Icon onClick={() => onMark([k], 'verified')} title="Combacia: conferma" tone="hover:text-emerald-300" testId={`clip-ok-${k}`}><Check className="w-4 h-4" /></Icon>}
            {clip.url && clip.status !== 'redo' && <Icon onClick={() => onMark([k], 'redo')} title="Sbagliato: da rifare" tone="hover:text-rose-300" testId={`clip-redo-${k}`}><X className="w-4 h-4" /></Icon>}
            {clip.group === 'isolated' && onHd && <Icon onClick={() => onHd(clip)} title="Ritaglia da parola h_d (Charsiu)" tone="hover:text-emerald-300" testId={`clip-hd-${k}`}><Wand2 className="w-4 h-4" /></Icon>}
            {clip.group === 'isolated' && <Icon onClick={() => onExtract(k)} title="Riserva: ritaglia da una parola" tone="hover:text-violet-300" testId={`clip-extract-${k}`}><Scissors className="w-4 h-4" /></Icon>}
            {clip.group !== 'isolated' && <Icon onClick={() => onGenerate([k])} title={clip.url ? 'Rigenera con ElevenLabs' : 'Genera con ElevenLabs'} testId={`clip-gen-${k}`}><RefreshCw className="w-4 h-4" /></Icon>}
            <Icon onClick={() => file.current?.click()} title={clip.group === 'isolated' ? 'Carica la registrazione di Steve' : 'Carica la tua registrazione'} tone="hover:text-fuchsia-300" testId={`clip-upload-${k}`}><Upload className="w-4 h-4" /></Icon>
            <input ref={file} type="file" accept="audio/*" className="hidden" onChange={(e) => { if (e.target.files[0]) onUpload(k, e.target.files[0]); e.target.value = ''; }} data-testid={`clip-file-${k}`} />
          </>
        )}
      </div>
    </div>
  );
};
