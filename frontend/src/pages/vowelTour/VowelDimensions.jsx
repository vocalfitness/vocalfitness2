import React, { useState } from 'react';
import { VowelHead, LipsFront } from './VowelHead';
import { Trapezoid } from './Trapezoid';
import { useT, useL } from '../../lib/lessonI18n';

const Pill = ({ on, onClick, children, testid }) => (
  <button onClick={onClick} data-testid={testid}
    className={`rounded-full px-4 py-2 text-[11px] font-bold uppercase tracking-widest transition-all ${on ? 'bg-orange-500 text-slate-950' : 'border border-cyan-500/25 bg-slate-900/60 text-cyan-200 hover:text-white hover:border-cyan-400/60'}`}>{children}</button>
);

const DIMS = [
  { id: 'height', kicker: { it: 'Dimensione 1 · Altezza / Apertura', en: 'Dimension 1 · Height / Openness' }, title: { it: 'Quanto sale la lingua', en: 'How high the tongue rises' }, sub: { it: 'La lingua si alza verso il palato e la mascella si chiude; scendendo, la mascella si apre.', en: 'The tongue rises towards the palate and the jaw closes; descending, the jaw opens.' },
    opts: [{ l: { it: 'Chiusa', en: 'Close' }, ipa: 'iː', key: 'eat', n: { it: 'Lingua alta, mascella quasi chiusa.', en: 'High tongue, jaw almost closed.' } }, { l: { it: 'Semi-aperta', en: 'Mid-open' }, ipa: 'e', key: 'ten', n: { it: 'Lingua a metà altezza, mascella semi-aperta.', en: 'Tongue at mid height, jaw half-open.' } }, { l: { it: 'Aperta', en: 'Open' }, ipa: 'æ', key: 'map', n: { it: 'Lingua bassa, mascella aperta.', en: 'Low tongue, jaw open.' } }] },
  { id: 'back', kicker: { it: 'Dimensione 2 · Arretramento', en: 'Dimension 2 · Backness' }, title: { it: 'Quale parte della lingua lavora', en: 'Which part of the tongue works' }, sub: { it: 'A parità di altezza, il punto più alto della lingua si sposta da davanti a dietro.', en: 'At the same height, the highest point of the tongue moves from front to back.' },
    opts: [{ l: { it: 'Anteriore', en: 'Front' }, ipa: 'e', key: 'ten', n: { it: 'Lavora la parte anteriore della lingua, sotto il palato duro.', en: 'The front part of the tongue works, under the hard palate.' } }, { l: { it: 'Centrale', en: 'Central' }, ipa: 'ɜː', key: 'bird', n: { it: 'Lingua in posizione neutra, al centro della bocca.', en: 'Tongue in neutral position, in the centre of the mouth.' } }, { l: { it: 'Posteriore', en: 'Back' }, ipa: 'ɔː', key: 'small', n: { it: 'Lavora il dorso, verso il velo.', en: 'The back works, towards the velum.' } }] },
  { id: 'round', kicker: { it: 'Dimensione 3 · Arrotondamento', en: 'Dimension 3 · Rounding' }, title: { it: 'Cosa fanno le labbra', en: 'What the lips do' }, sub: { it: 'Stessa altezza, labbra diverse: distese per le anteriori, arrotondate e protruse per molte posteriori.', en: 'Same height, different lips: spread for front vowels, rounded and protruded for many back vowels.' },
    opts: [{ l: { it: 'Distese', en: 'Spread' }, ipa: 'iː', key: 'eat', n: { it: 'Labbra distese, angoli tirati leggermente indietro.', en: 'Lips spread, corners pulled slightly back.' } }, { l: { it: 'Arrotondate', en: 'Rounded' }, ipa: 'uː', key: 'food', n: { it: 'Labbra arrotondate e protruse, apertura piccola.', en: 'Lips rounded and protruded, small opening.' } }] },
];

const DimBlock = ({ d, mono, pos }) => {
  const T = useT();
  const L = useL();
  const [i, setI] = useState(0);
  const o = d.opts[i];
  const v = mono.find((x) => x.ipa === o.ipa) || {};
  const pts = d.opts.map((x) => ({ key: x.ipa, ipa: x.ipa, x: pos[x.ipa][0], y: pos[x.ipa][1], rounded: (mono.find((m) => m.ipa === x.ipa) || {}).rounded }));
  return (
    <section className="py-12" data-testid={`vdim-${d.id}`}>
      <div className="mb-8 text-center">
        <p className="text-[11px] uppercase tracking-[0.3em] text-orange-400 font-bold mb-4">{L(d.kicker)}</p>
        <h2 className="text-3xl font-black tracking-tight sm:text-4xl">{L(d.title)}</h2>
        <p className="mx-auto mt-3 max-w-2xl text-slate-400">{L(d.sub)}</p>
      </div>
      <div className="mb-6 flex flex-wrap justify-center gap-2">{d.opts.map((x, k) => <Pill key={L(x.l)} on={i === k} onClick={() => setI(k)} testid={`vdim-${d.id}-btn-${k}`}>{L(x.l)} · {x.ipa}</Pill>)}</div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 items-center">
        <div className="min-w-0 rounded-3xl border border-cyan-500/15 bg-slate-900/40 p-5">
          <div className="mx-auto aspect-[17/20] w-full max-w-[240px]"><VowelHead pos={pos[o.ipa]} rounded={v.rounded} testid={`vdim-${d.id}-head`} /></div>
        </div>
        <div className="min-w-0 rounded-3xl border border-cyan-500/15 bg-slate-900/40 p-5">
          {d.id === 'round'
            ? <div className="mx-auto aspect-[8/5] w-full max-w-[260px]"><LipsFront rounded={!!v.rounded} /></div>
            : <div className="mx-auto aspect-square w-full max-w-[260px]"><Trapezoid points={pts} sel={o.ipa} onPick={(p) => setI(d.opts.findIndex((x) => x.ipa === p.ipa))} tid={`vdim-${d.id}-trap`} ptPrefix={`vdim-${d.id}-pt`} /></div>}
        </div>
        <div className="min-w-0 rounded-3xl border border-orange-400/25 bg-slate-900/60 p-5" data-testid={`vdim-${d.id}-detail`}>
          <p className="text-5xl font-black text-orange-300">{o.ipa}</p>
          <p className="mt-1 text-lg font-bold text-white">{L(o.l)} · <span className="text-slate-300">{o.key}</span></p>
          <p className="mt-2 text-sm text-slate-300">{L(o.n)}</p>
        </div>
      </div>
    </section>
  );
};

const LEN = [
  { w: 'bead', ipa: 'iː', v: 100, n: { it: 'lunga + consonante sonora', en: 'long + voiced consonant' } },
  { w: 'beat', ipa: 'iː', v: 66, n: { it: 'lunga accorciata prima di fortis', en: 'long shortened before fortis' } },
  { w: 'bid', ipa: 'ɪ', v: 48, n: { it: 'breve + sonora', en: 'short + voiced' } },
  { w: 'bit', ipa: 'ɪ', v: 32, n: { it: 'breve accorciata prima di fortis', en: 'short shortened before fortis' } },
];

// Length (with pre-fortis clipping) and tense vs lax centralisation.
const LengthTension = ({ pos }) => {
  const T = useT();
  const L = useL();
  const [k, setK] = useState(0);
  const pairs = [['iː', 'ɪ'], ['uː', 'ʊ']];
  const [a, b] = pairs[k];
  const pts = [a, b].map((x) => ({ key: x, ipa: x, x: pos[x][0], y: pos[x][1], rounded: x !== 'iː' && x !== 'ɪ' }));
  return (
    <section className="py-12" data-testid="vdim-length">
      <div className="mb-8 text-center">
        <p className="text-[11px] uppercase tracking-[0.3em] text-orange-400 font-bold mb-4">{T('Dimensione 4 · Durata e tensione', 'Dimension 4 · Length and tenseness')}</p>
        <h2 className="text-3xl font-black tracking-tight sm:text-4xl">{T('Lunghe, brevi, tese, lasse', 'Long, short, tense, lax')}</h2>
        <p className="mx-auto mt-3 max-w-2xl text-slate-400">{T('La durata cambia anche con la consonante che segue; le vocali lasse sono più centrali e rilassate delle tese.', 'Length also changes with the following consonant; lax vowels are more central and relaxed than tense vowels.')}</p>
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="min-w-0 rounded-3xl border border-cyan-500/15 bg-slate-900/40 p-5" data-testid="length-chart">
          <p className="mb-4 text-[11px] font-bold uppercase tracking-widest text-slate-400">{T('Durata relativa della vocale', 'Relative vowel length')}</p>
          <div className="space-y-3">
            {LEN.map((x, i) => (
              <div key={x.w}>
                <div className="flex justify-between text-xs"><span className="font-bold text-white">{x.w} <span className="font-mono text-cyan-200">/{x.ipa}/</span></span><span className="text-slate-400">{L(x.n)}</span></div>
                <div className="mt-1 h-3 rounded-full bg-slate-950/60 overflow-hidden"><div className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-orange-400 vt-bar" style={{ width: `${x.v}%`, animationDelay: `${i * 120}ms` }} /></div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-slate-400">{T(<>La vocale si accorcia prima di /p t k f θ s ʃ tʃ/ (fortis): è l'indizio principale per distinguere <i>seat</i> da <i>seed</i>.</>, <>The vowel shortens before /p t k f θ s ʃ tʃ/ (fortis): it is the main cue to distinguish <i>seat</i> from <i>seed</i>.</>)}</p>
        </div>
        <div className="min-w-0 rounded-3xl border border-cyan-500/15 bg-slate-900/40 p-5">
          <div className="mb-3 flex justify-center gap-2">{pairs.map(([x, y], i) => <Pill key={x} on={k === i} onClick={() => setK(i)} testid={`tense-btn-${i}`}>{x} {T('tesa', 'tense')} → {y} {T('lassa', 'lax')}</Pill>)}</div>
          <div className="mx-auto aspect-square w-full max-w-[260px]"><Trapezoid points={pts} sel={b} glide={{ from: pos[a], to: pos[b] }} onPick={() => {}} replayKey={k} tid="tense-trap" ptPrefix="tense-pt" /></div>
          <p className="mt-2 text-xs text-slate-400 text-center">{T('Dalla tesa alla lassa la lingua si abbassa e si centralizza, la muscolatura si rilassa.', 'From tense to lax the tongue lowers and centralises, the muscles relax.')}</p>
        </div>
      </div>
    </section>
  );
};

export const VowelDimensions = ({ mono, pos }) => (
  <>
    {DIMS.map((d) => <DimBlock key={d.id} d={d} mono={mono} pos={pos} />)}
    <LengthTension pos={pos} />
  </>
);
