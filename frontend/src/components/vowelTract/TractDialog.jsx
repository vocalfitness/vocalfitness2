import React, { useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { VowelTract } from './VowelTract';

export const TractDialog = ({ elements, symbol, dialect, onClose }) => {
  const [k, setK] = useState(1);
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4" onClick={onClose} data-testid="tract-dialog">
      <div className="relative w-full max-w-sm rounded-2xl border border-cyan-500/30 bg-slate-900 p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-semibold text-white">{symbol} · {dialect === 'AmE' ? '🇺🇸 AmE' : '🇬🇧 RP'}</p>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800" aria-label="Chiudi" data-testid="tract-dialog-close"><X className="w-4 h-4" /></button>
        </div>
        <div className="aspect-[17/20] w-full rounded-xl bg-slate-950"><VowelTract elements={elements} playKey={k} testid="tract-dialog-svg" /></div>
        <div className="mt-3 flex items-center justify-between">
          <p className="text-[11px] text-slate-400">Riposo → {elements.map((e) => `/${e}/`).join(' → ')} → riposo</p>
          <button type="button" onClick={() => setK((v) => v + 1)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 text-xs font-semibold" data-testid="tract-dialog-replay"><RotateCcw className="w-3.5 h-3.5" /> Riproduci</button>
        </div>
      </div>
    </div>
  );
};
