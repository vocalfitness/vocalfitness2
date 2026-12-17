import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { TractSvg, VowelTract, withJaw } from './VowelTract';
import { CARD_TRACT, REST, target } from './vowelTractData';

const CARDS = [['i-fleece', 'FLEECE'], ['i-kit', 'KIT'], ['e-dress', 'DRESS'], ['ae-trap', 'TRAP'], ['ah-strut', 'STRUT'],
  ['o-lot', 'LOT'], ['a-palm', 'PALM'], ['o-thought', 'THOUGHT'], ['u-foot', 'FOOT'], ['u-goose', 'GOOSE'],
  ['er-nurse', 'NURSE'], ['schwa', 'schwa'], ['ei-face', 'FACE'], ['ai-price', 'PRICE'], ['oi-choice', 'CHOICE'],
  ['ou-goat', 'GOAT'], ['au-mouth', 'MOUTH'], ['ie-near', 'NEAR'], ['ee-square', 'SQUARE'], ['ue-cure', 'CURE']];

const Frame = ({ s, label, testid }) => (
  <div className="w-36 text-center" data-testid={testid}>
    <div className="aspect-[17/20] rounded-lg bg-slate-950 border border-slate-800"><TractSvg state={withJaw(s)} /></div>
    <p className="mt-1 text-[11px] text-slate-400">{label}</p>
  </div>
);

export default function TractPreviewPage() {
  const [play, setPlay] = useState(0);
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen bg-slate-950" />;
  if (user?.role !== 'admin') return <div className="min-h-screen bg-slate-950 text-white p-10" data-testid="tract-preview-denied">Accesso riservato agli admin. <Link to="/login" className="text-cyan-300 underline">Login</Link></div>;
  return (
    <div className="min-h-screen bg-slate-950 text-white p-6 space-y-6" data-testid="tract-preview-page">
      <div className="flex items-center gap-4">
        <h1 className="text-2xl font-bold">Animazioni della lingua · 20 vocali</h1>
        <button type="button" onClick={() => setPlay((p) => p + 1)} className="px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 font-semibold" data-testid="tract-preview-play">▶ Riproduci tutte</button>
      </div>
      {CARDS.map(([id, name]) => ['AmE', 'RP'].map((d) => {
        const els = CARD_TRACT[id][d];
        return (
          <div key={id + d} className="flex flex-wrap items-end gap-3 border-b border-slate-800 pb-4" data-testid={`tract-row-${id}-${d}`}>
            <p className="w-32 font-semibold">{name} · {d}<br /><span className="text-cyan-300 font-mono">/{els.join(' → ')}/</span></p>
            <Frame s={REST} label="riposo" testid={`tract-f-${id}-${d}-rest`} />
            {els.map((e, i) => <Frame key={e} s={target(e)} label={`${i + 1}° · /${e}/`} testid={`tract-f-${id}-${d}-${i}`} />)}
            <Frame s={REST} label="ritorno" testid={`tract-f-${id}-${d}-back`} />
            <div className="w-36"><div className="aspect-[17/20] rounded-lg bg-slate-900 border border-cyan-700"><VowelTract elements={els} playKey={play} /></div><p className="mt-1 text-[11px] text-cyan-300">animazione</p></div>
          </div>
        );
      }))}
    </div>
  );
}
