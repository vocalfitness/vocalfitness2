import React from 'react';
import { MONO } from './ui';

const currentLine = (lines, time) => {
  let idx = 0;
  lines.forEach((l, i) => { if (l[0][0] <= time + 0.05) idx = i; });
  return idx;
};

// Synced captions: current line large, target words highlighted as they are spoken.
export const LiveTranscript = ({ lines, time, started, focus, testid }) => {
  if (!lines?.length) return null;
  const li = started ? currentLine(lines, time) : 0;
  const line = lines[li];
  const keys = lines.flat().filter((w) => w[2]).map((w) => w[1].replace(/[.,;:!?"]/g, '').toLowerCase());
  const uniq = [...new Set(keys)];
  return (
    <div className="rounded-xl bg-black/40 border border-white/10 px-4 py-3" data-testid={testid}>
      <div className="flex items-center justify-between gap-3 mb-2">
        <span className="text-[10px] uppercase tracking-[0.2em] text-amber-300 font-bold" style={MONO}>{focus}</span>
        <span className="text-[10px] text-blue-100/50" style={MONO}>{started ? `${li + 1}/${lines.length}` : `${uniq.length} ×`}</span>
      </div>
      {started ? (
        <p className="text-base sm:text-lg leading-relaxed text-white/60 min-h-[3.5rem]" data-testid={`${testid}-line`}>
          {line.map(([t, w, k], i) => {
            const said = t <= time + 0.05;
            const cls = k ? (said ? 'text-slate-950 bg-amber-300 font-bold' : 'text-amber-200 underline decoration-amber-300/60 underline-offset-4')
              : (said ? 'text-white' : '');
            return <span key={`${t}-${i}`} className={`px-0.5 rounded transition-colors duration-150 ${cls}`} data-testid={k ? 'transcript-keyword' : undefined}>{w} </span>;
          })}
        </p>
      ) : (
        <p className="flex flex-wrap gap-1.5" data-testid={`${testid}-keywords`}>
          {uniq.map((w) => <span key={w} className="px-2 py-0.5 rounded-md bg-amber-300/15 text-amber-200 text-sm font-semibold">{w}</span>)}
        </p>
      )}
    </div>
  );
};
