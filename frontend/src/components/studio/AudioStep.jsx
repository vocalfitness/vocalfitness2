import React, { useEffect, useMemo, useState } from 'react';
import { Headphones, Wand2, Loader2, Settings2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../ui/button';
import { studioApi, STATUS } from './studioApi';
import { ClipCell } from './ClipCell';
import { ReviewPlayer } from './ReviewPlayer';

const GROUP_LABEL = { isolated: 'Fonema isolato', examples: 'Frasi d\'esempio', mnemonic: 'Mnemonica', words: 'Parole comuni' };
const FILTERS = ['all', 'unverified', 'redo', 'missing', 'ok'];

const VoicePicker = ({ dialects }) => {
  const [voices, setVoices] = useState([]);
  const [cfg, setCfg] = useState(null);
  useEffect(() => { studioApi.voices().then((v) => setVoices(v.voices || [])); studioApi.settings().then(setCfg); }, []);
  if (!cfg) return null;
  const save = async (k, v) => { setCfg(await studioApi.saveSettings({ ...cfg, [k]: v })); toast.success('Voce salvata: vale per tutte le schede'); };
  return (
    <div className="flex flex-wrap gap-4 rounded-xl border border-slate-800 bg-slate-900/50 p-3" data-testid="studio-voices">
      {dialects.map((d) => (
        <label key={d} className="text-xs text-slate-400 flex items-center gap-2">Voce {d}
          <select value={cfg[`voice_${d}`]} onChange={(e) => save(`voice_${d}`, e.target.value)} className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-sm text-white" data-testid={`studio-voice-${d}`}>
            {voices.map((v) => <option key={v.voice_id} value={v.voice_id}>{v.name} {v.labels?.accent ? `· ${v.labels.accent}` : ''}</option>)}
          </select>
        </label>
      ))}
      <span className="text-[11px] text-slate-500 self-center">Una sola voce per dialetto, uguale per tutte le schede.</span>
    </div>
  );
};

export const AudioStep = ({ data, setData, cardId }) => {
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState(new Set());
  const [review, setReview] = useState(null);
  const [current, setCurrent] = useState(null);
  const [progress, setProgress] = useState(null);
  const [showVoices, setShowVoices] = useState(false);
  const clips = data.clips;
  const counts = data.summary.clips;

  const rows = useMemo(() => {
    const m = new Map();
    clips.forEach((c) => {
      const id = `${c.group}-${c.index}`;
      if (!m.has(id)) m.set(id, { id, group: c.group, label: c.label, ipa: c.ipa, clips: [] });
      m.get(id).clips.push(c);
    });
    return [...m.values()].filter((r) => filter === 'all' || r.clips.some((c) => c.status === filter));
  }, [clips, filter]);

  const toGenerate = clips.filter((c) => c.status === 'missing' || (c.status === 'redo' && c.source !== 'upload'));
  const recRedo = clips.filter((c) => c.status === 'redo' && c.source === 'upload').length;
  const chars = toGenerate.reduce((n, c) => n + c.text.length, 0);

  const run = async (keys, fn) => {
    setBusy((b) => new Set([...b, ...keys]));
    try { setData(await fn()); } catch (e) { toast.error(e.message); } finally { setBusy((b) => { const n = new Set(b); keys.forEach((k) => n.delete(k)); return n; }); }
  };
  const mark = (keys, state) => run(keys, () => studioApi.mark(cardId, keys, state));
  const upload = (key, file) => run([key], () => studioApi.uploadClip(cardId, key, file));
  const generate = async (keys) => {
    const sel = clips.filter((c) => keys.includes(c.key));
    const n = sel.reduce((t, c) => t + c.text.length, 0);
    const by = ['AmE', 'RP'].map((d) => `${d}: ${sel.filter((c) => c.dialect === d).length}`).join(' · ');
    if (keys.length > 1 && !window.confirm(`Genero ${keys.length} audio con ElevenLabs (${by}).\n\nCosto stimato: circa ${n} caratteri = ~${n} crediti ElevenLabs.\nLe tue registrazioni non vengono toccate.`)) return;
    setProgress({ done: 0, total: keys.length, errors: 0 });
    for (let i = 0; i < keys.length; i += 3) {
      const part = keys.slice(i, i + 3);
      setBusy(new Set(part));
      try {
        const res = await studioApi.generate(cardId, part);
        setData(res);
        setProgress((p) => ({ ...p, done: Math.min(p.total, i + part.length), errors: p.errors + (res.errors?.length || 0) }));
      } catch (e) { toast.error(e.message); break; }
    }
    setBusy(new Set());
    setProgress((p) => { if (p?.errors) toast.error(`${p.errors} audio non generati: riprova su quelle righe`); else toast.success('Audio generati'); return null; });
  };
  const applyReview = async (right, wrong) => {
    try {
      if (right.length) setData(await studioApi.mark(cardId, right, 'verified'));
      if (wrong.length) setData(await studioApi.mark(cardId, wrong, 'redo'));
      toast.success(`${right.length} confermati · ${wrong.length} da rifare`);
      setReview(null); setCurrent(null);
    } catch (e) { toast.error(e.message); }
  };

  return (
    <div className="space-y-4" data-testid="studio-audio-step">
      {review && <ReviewPlayer queue={review} onCurrent={setCurrent} onApply={applyReview} onClose={() => { setReview(null); setCurrent(null); }} />}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setReview(clips.filter((c) => c.status === 'unverified'))} disabled={!counts.unverified || !!review} className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold" data-testid="studio-review-start">
          <Headphones className="w-4 h-4 mr-1.5" /> Ascolta in sequenza i da verificare ({counts.unverified})
        </Button>
        <Button onClick={() => generate(toGenerate.map((c) => c.key))} disabled={!toGenerate.length || !!progress} className="bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold" data-testid="studio-generate-all">
          {progress ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Wand2 className="w-4 h-4 mr-1.5" />}
          {progress ? `Genero ${progress.done}/${progress.total}…` : `Genera mancanti e da rifare (${toGenerate.length}${toGenerate.length ? ` · ~${chars} crediti` : ''})`}
        </Button>
        <Button variant="outline" onClick={() => setShowVoices((v) => !v)} className="border-slate-700 text-slate-300" data-testid="studio-voices-toggle"><Settings2 className="w-4 h-4 mr-1.5" /> Voci</Button>
      </div>
      {recRedo > 0 && <p className="text-xs text-fuchsia-200" data-testid="studio-rec-redo">{recRedo} tue registrazioni sono da rifare: non le rigenero da solo. Registrale di nuovo (⬆) o generale riga per riga (↻).</p>}
      {showVoices && <VoicePicker dialects={data.card.dialects} />}
      <div className="flex flex-wrap gap-1.5" data-testid="studio-audio-filters">
        {FILTERS.map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${filter === f ? 'bg-white text-slate-900 border-white' : 'border-slate-700 text-slate-300 hover:border-slate-500'}`} data-testid={`studio-filter-${f}`}>
            {f === 'all' ? `Tutti (${data.summary.clips_total})` : `${STATUS[f].label} (${counts[f]})`}
          </button>
        ))}
      </div>
      <div className="space-y-2">
        {rows.map((r, n) => (
          <div key={r.id}>
            {(n === 0 || rows[n - 1].group !== r.group) && <h3 className="text-xs uppercase tracking-widest text-slate-500 font-bold mt-4 mb-2">{GROUP_LABEL[r.group]}</h3>}
            <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-3 items-start rounded-xl border border-slate-800/70 bg-slate-900/40 p-3" data-testid={`studio-row-${r.id}`}>
              <div className="min-w-0">
                <div className="text-white font-medium break-words">{r.label}</div>
                {r.ipa && <div className="text-xs text-cyan-300 font-mono">{r.ipa}</div>}
              </div>
              <div className={`grid gap-2 ${r.clips.length > 1 ? 'sm:grid-cols-2' : ''}`}>
                {r.clips.map((c) => <ClipCell key={c.key} clip={c} busy={busy.has(c.key)} current={current === c.key} onMark={mark} onGenerate={generate} onUpload={upload} />)}
              </div>
            </div>
          </div>
        ))}
        {!rows.length && <p className="text-slate-400 text-sm py-6 text-center" data-testid="studio-audio-empty">Nessun audio in questo stato.</p>}
      </div>
    </div>
  );
};
