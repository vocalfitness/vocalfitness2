import React, { useRef, useState } from 'react';
import { Upload, Sparkles, Trash2, Loader2, ImageOff } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../ui/button';
import { Textarea } from '../ui/textarea';
import { studioApi, mediaUrl } from './studioApi';

const defaultPrompt = (card, slot) => {
  const view = { sideView: 'mid-sagittal cross-section of the head (side view)', frontView: 'front view of the mouth and lips', frontViewClean: 'tightly cropped front view of the lips only', articulatory: 'clear articulatory diagram' }[slot.slot];
  return `Educational phonetics illustration, ${view}, showing the exact articulation of the English vowel/consonant /${card.ipa}/ as in "${card.examples.join('", "')}". Accurate tongue, jaw and lip position. Clean flat style, navy background, no text labels.`;
};

const Slot = ({ slot, card, cardId, setData }) => {
  const file = useRef(null);
  const [busy, setBusy] = useState(false);
  const [ai, setAi] = useState(false);
  const [prompt, setPrompt] = useState(() => defaultPrompt(card, slot));
  const act = async (fn, ok) => { setBusy(true); try { setData(await fn()); toast.success(ok); } catch (e) { toast.error(e.message); } finally { setBusy(false); } };
  const replaceOk = () => !slot.url || window.confirm('Sostituisco l\'immagine attuale?');
  const missing = slot.required && !slot.url;
  return (
    <div className={`rounded-2xl border p-4 space-y-3 ${missing ? 'border-rose-500/50 bg-rose-500/5' : 'border-slate-800 bg-slate-900/50'}`} data-testid={`studio-image-${slot.slot}`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-white font-bold text-sm">{slot.label}</h3>
        <span className={`text-[11px] font-semibold ${missing ? 'text-rose-300' : slot.url ? 'text-emerald-300' : 'text-slate-500'}`}>{slot.url ? 'Presente' : slot.required ? 'Obbligatoria · manca' : 'Facoltativa'}</span>
      </div>
      <div className="aspect-video rounded-xl bg-slate-950 border border-slate-800 overflow-hidden flex items-center justify-center">
        {busy ? <Loader2 className="w-6 h-6 animate-spin text-cyan-300" /> : slot.url ? <img src={mediaUrl(slot.url)} alt={slot.label} className="w-full h-full object-contain" /> : <ImageOff className="w-8 h-8 text-slate-700" />}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => replaceOk() && file.current?.click()} disabled={busy} className="bg-slate-800 hover:bg-slate-700 text-white" data-testid={`studio-image-upload-${slot.slot}`}><Upload className="w-4 h-4 mr-1" /> Carica</Button>
        <Button size="sm" onClick={() => setAi((v) => !v)} disabled={busy} className="bg-fuchsia-600/80 hover:bg-fuchsia-500 text-white" data-testid={`studio-image-ai-toggle-${slot.slot}`}><Sparkles className="w-4 h-4 mr-1" /> Genera con AI</Button>
        {slot.url && <Button size="sm" variant="ghost" onClick={() => window.confirm('Tolgo questa immagine dalla scheda?') && act(() => studioApi.removeImage(cardId, slot.slot), 'Immagine rimossa')} disabled={busy} className="text-slate-400 hover:text-rose-300" data-testid={`studio-image-remove-${slot.slot}`}><Trash2 className="w-4 h-4" /></Button>}
        <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" data-testid={`studio-image-file-${slot.slot}`}
          onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) act(() => studioApi.uploadImage(cardId, slot.slot, f), 'Immagine caricata'); }} />
      </div>
      {ai && (
        <div className="space-y-2">
          <Textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={4} className="bg-slate-950 border-slate-700 text-slate-200 text-xs" data-testid={`studio-image-prompt-${slot.slot}`} />
          <Button size="sm" onClick={() => replaceOk() && act(() => studioApi.generateImage(cardId, slot.slot, prompt), 'Immagine generata')} disabled={busy || !prompt.trim()} className="bg-fuchsia-500 hover:bg-fuchsia-400 text-white font-bold" data-testid={`studio-image-generate-${slot.slot}`}>
            {busy ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Sparkles className="w-4 h-4 mr-1" />} Genera (≈ 20 secondi)
          </Button>
        </div>
      )}
    </div>
  );
};

export const ImagesStep = ({ data, setData, cardId }) => (
  <div className="grid md:grid-cols-2 gap-4" data-testid="studio-images-step">
    {data.images.map((s) => <Slot key={s.slot} slot={s} card={data.card} cardId={cardId} setData={setData} />)}
  </div>
);
