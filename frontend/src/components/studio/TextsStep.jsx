import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, Save, Loader2, Info } from 'lucide-react';
import { Button } from '../ui/button';
import { Textarea } from '../ui/textarea';
import { Input } from '../ui/input';
import { ClipDots } from './StudioBits';

const toDraft = (t) => ({
  examples: t.examples.map((e) => ({ text: e.text, highlights: e.highlights.join(', ') })),
  mnemonic: t.mnemonic,
  words: t.words.map((w, i) => ({ ...w, orig: i })),
  guide: t.guide,
});
const same = (a, b) => (a || '').trim().replace(/\s+/g, ' ') === (b || '').trim().replace(/\s+/g, ' ');

export const OnlyBadge = ({ word, dialects }) => {
  if (!word?.dialects || word.dialects.length === dialects.length) return null;
  const only = word.dialects[0];
  return (
    <span className="px-1.5 py-0.5 rounded border border-sky-500/40 bg-sky-500/10 text-sky-200 text-[10px] font-semibold" title={only === 'AmE' && word.rp ? `In RP si pronuncia ${word.rp}: non contiene il fonema della scheda` : 'Il fonema c\'è solo in questo dialetto'} data-testid={`only-badge-${word.w}`}>
      solo {only || '—'}{only === 'AmE' && word.rp ? ` · RP ${word.rp}` : ''}
    </span>
  );
};

const Block = ({ title, hint, children }) => (
  <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 space-y-3">
    <div>
      <h3 className="text-white font-bold">{title}</h3>
      {hint && <p className="text-xs text-slate-400 mt-0.5">{hint}</p>}
    </div>
    {children}
  </section>
);

export const TextsStep = ({ data, onSave, saving }) => {
  const [d, setD] = useState(() => toDraft(data.texts));
  useEffect(() => setD(toDraft(data.texts)), [data.texts]);
  const clipsOf = (group, index) => data.clips.filter((c) => c.group === group && c.index === index);
  const t = data.texts;

  const changed = useMemo(() => {
    let n = 0;
    d.examples.forEach((e, i) => { if (!same(e.text, t.examples[i]?.text) || !same(e.highlights, (t.examples[i]?.highlights || []).join(', '))) n += 1; });
    if (!same(d.mnemonic, t.mnemonic)) n += 1;
    d.words.forEach((w) => { if (w.orig === undefined || !same(w.w, t.words[w.orig]?.w)) n += 1; });
    if (d.words.length !== t.words.length) n += 1;
    if (!same(d.guide, t.guide)) n += 1;
    return n;
  }, [d, t]);

  const setEx = (i, k, v) => setD({ ...d, examples: d.examples.map((e, j) => (j === i ? { ...e, [k]: v } : e)) });
  const setW = (i, k, v) => setD({ ...d, words: d.words.map((w, j) => (j === i ? { ...w, [k]: v } : w)) });
  const save = () => onSave({
    examples: d.examples.map((e) => ({ text: e.text, highlights: e.highlights.split(',') })),
    mnemonic: d.mnemonic, guide: d.guide, words: d.words.map((w) => ({ w: w.w, ipa: w.ipa, orig: w.orig ?? null })),
  });

  return (
    <div className="space-y-5" data-testid="studio-texts-step">
      <Block title="Fonema isolato" hint="Si legge direttamente dal simbolo IPA: non si modifica qui.">
        <div className="flex items-center justify-between gap-3 flex-wrap"><span className="text-2xl text-white font-bold">{data.card.displayIpa}</span><ClipDots clips={clipsOf('isolated', 0)} /></div>
      </Block>
      <Block title="Frasi d'esempio" hint="Parole evidenziate: separate da virgola.">
        {d.examples.map((e, i) => (
          <div key={i} className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 flex-wrap"><span className="text-xs text-slate-400 font-semibold">Frase {i + 1}</span><ClipDots clips={clipsOf('examples', i)} /></div>
            <Input value={e.text} onChange={(ev) => setEx(i, 'text', ev.target.value)} className="bg-slate-950 border-slate-700 text-white" data-testid={`studio-example-${i}`} />
            <Input value={e.highlights} onChange={(ev) => setEx(i, 'highlights', ev.target.value)} placeholder="parole evidenziate" className="bg-slate-950 border-slate-800 text-slate-300 text-xs h-8" data-testid={`studio-example-hl-${i}`} />
          </div>
        ))}
      </Block>
      <Block title="Frase mnemonica" hint="Scrivi [parola|/ipa/] per dare la pronuncia esatta a una parola: la voce la rispetta e la scheda mostra l'IPA al passaggio del mouse.">
        <div className="flex justify-end"><ClipDots clips={clipsOf('mnemonic', 0)} /></div>
        <Textarea value={d.mnemonic} onChange={(e) => setD({ ...d, mnemonic: e.target.value })} rows={3} className="bg-slate-950 border-slate-700 text-white" data-testid="studio-mnemonic" />
      </Block>
      <Block title={`Parole comuni (${d.words.length})`} hint={`Almeno 20 valide per ogni dialetto (${Object.entries(data.summary.words_per_dialect || {}).map(([k, v]) => `${k} ${v}`).join(' · ')}). Le parole che in un dialetto cambiano vocale (BATH, LOT/CLOTH…) vengono mostrate solo nell'altro, in automatico.`}>
        <div className="space-y-1.5 max-h-[460px] overflow-y-auto pr-1">
          {d.words.map((w, i) => (
            <div key={`${w.orig}-${i}`} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:grid-cols-[180px_160px_minmax(0,1fr)_auto] gap-2 items-center">
              <Input value={w.w} onChange={(e) => setW(i, 'w', e.target.value)} className="bg-slate-950 border-slate-700 text-white h-8" data-testid={`studio-word-${i}`} />
              <Input value={w.ipa} onChange={(e) => setW(i, 'ipa', e.target.value)} className="bg-slate-950 border-slate-800 text-cyan-200 h-8 font-mono text-xs" data-testid={`studio-word-ipa-${i}`} />
              <div className="hidden sm:flex flex-wrap items-center gap-1.5">{w.orig !== undefined && <ClipDots clips={clipsOf('words', w.orig)} />}{w.orig !== undefined && <OnlyBadge word={t.words[w.orig]} dialects={data.card.dialects} />}</div>
              <button onClick={() => setD({ ...d, words: d.words.filter((_, j) => j !== i) })} className="text-slate-500 hover:text-rose-300 p-1" data-testid={`studio-word-del-${i}`} title="Rimuovi"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
        <Button variant="outline" size="sm" onClick={() => setD({ ...d, words: [...d.words, { w: '', ipa: '' }] })} className="border-slate-700 text-slate-200" data-testid="studio-word-add"><Plus className="w-4 h-4 mr-1" /> Aggiungi parola</Button>
      </Block>
      <Block title="Guida alla pronuncia" hint="Solo testo, senza audio.">
        <Textarea value={d.guide} onChange={(e) => setD({ ...d, guide: e.target.value })} rows={5} className="bg-slate-950 border-slate-700 text-white" data-testid="studio-guide" />
      </Block>
      <div className="sticky bottom-0 z-20 -mx-1 pl-16 sm:pl-4 pr-4 py-3 rounded-xl bg-slate-900/95 backdrop-blur border border-slate-700 flex flex-wrap items-center justify-between gap-3" data-testid="studio-texts-savebar">
        <span className="text-xs text-slate-300 flex items-center gap-1.5"><Info className="w-3.5 h-3.5 text-cyan-300" />
          {changed ? `${changed} modifiche non salvate. Gli audio dei testi cambiati diventeranno "Da rifare".` : 'Nessuna modifica.'}</span>
        <Button onClick={save} disabled={!changed || saving} className="bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold" data-testid="studio-texts-save">
          {saving ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Save className="w-4 h-4 mr-1" />} Salva testi
        </Button>
      </div>
    </div>
  );
};
