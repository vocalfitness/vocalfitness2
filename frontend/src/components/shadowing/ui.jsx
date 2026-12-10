import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';

export const SH_BG = 'min-h-screen bg-[#0a0f1e] text-slate-100';

const scale = (curves, w, h, pad = 10) => {
  const ys = curves.flat().map((p) => p[1]);
  const lo = Math.min(...ys, -2), hi = Math.max(...ys, 2);
  return ([x, y]) => [pad + x * (w - 2 * pad), h - pad - ((y - lo) / (hi - lo || 1)) * (h - 2 * pad)];
};

const path = (pts, f) => pts.map((p, i) => `${i ? 'L' : 'M'}${f(p).map((v) => v.toFixed(1)).join(',')}`).join(' ');

const yAt = (pts, x) => {
  const k = pts.findIndex((p) => p[0] >= x);
  if (k < 0) return pts[pts.length - 1][1];
  if (k === 0) return pts[0][1];
  const [x0, y0] = pts[k - 1], [x1, y1] = pts[k];
  return y0 + ((y1 - y0) * (x - x0)) / ((x1 - x0) || 1);
};

export const Melody = ({ model = [], student, accentX, color = '#22d3ee', testid }) => {
  const w = 320, h = 90;
  const curves = [model, student].filter((c) => c && c.length);
  if (!curves.length) return <div className="h-[90px]" data-testid={testid} />;
  const f = scale(curves, w, h);
  const dot = accentX != null && model.length ? f([accentX, yAt(model, accentX)]) : null;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-24 w-full lg:h-44" data-testid={testid} aria-hidden>
      {model.length > 1 && <path d={path(model, f)} fill="none" stroke={student ? '#94a3b8' : color} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />}
      {student?.length > 1 && <path d={path(student, f)} fill="none" stroke="#fb923c" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />}
      {dot && <circle cx={dot[0]} cy={dot[1]} r="8" fill={student ? '#f8fafc' : '#fb923c'} />}
    </svg>
  );
};

export const fitSize = (words) => {
  const n = words.join(' ').length;
  return `calc(${n <= 22 ? 28 : n <= 36 ? 25 : n <= 55 ? 22 : n <= 80 ? 20 : 18}px * var(--sh-scale, 1))`;
};

export const Words = ({ words, accent, className = '' }) => (
  <p className={`font-extrabold leading-tight ${className}`} style={{ fontSize: fitSize(words) }} data-testid="sh-words">
    {words.map((w, i) => <React.Fragment key={i}><span className={i === accent ? 'text-orange-400' : ''}>{w}</span>{' '}</React.Fragment>)}
  </p>
);

export const TopBar = ({ to, back, right }) => (
  <div className="flex items-center justify-between py-5">
    <Link to={to} className="flex min-h-[44px] items-center gap-1 text-lg text-slate-300" data-testid="sh-back"><ChevronLeft className="h-5 w-5" />{back}</Link>
    <span className="text-right text-base text-slate-300" data-testid="sh-topbar-right">{right}</span>
  </div>
);

export const Bold = ({ text }) => text.split('**').map((t, i) => (i % 2 ? <b key={i}>{t}</b> : <span key={i}>{t}</span>));

export const BigButton = ({ tone = 'orange', className = '', ...p }) => {
  const c = { orange: 'bg-orange-400 text-slate-950', cyan: 'bg-cyan-400 text-slate-950', dark: 'bg-[#1e2a4a] text-slate-100', white: 'bg-slate-50 text-slate-950' }[tone];
  return <button type="button" {...p} className={`flex min-h-[56px] w-full items-center justify-center gap-3 rounded-2xl px-5 text-xl font-extrabold transition-opacity disabled:opacity-40 ${c} ${className}`} />;
};
