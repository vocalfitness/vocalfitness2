import React from 'react';

const ROW_S = 6.5, W = 1800, H = 262, PITCH_H = 150, TOP = 18, WORD_Y = 200, ST = 12;
const ARROW = { fall: '↘', rise: '↗', level: '→' };

const Row = ({ data, t0, time, onSeek }) => {
  const t1 = t0 + ROW_S;
  const x = (t) => ((t - t0) / ROW_S) * W;
  const y = (st) => TOP + PITCH_H / 2 - (Math.max(-ST, Math.min(ST, st)) / ST) * (PITCH_H / 2);
  const inRow = (t) => t >= t0 && t < t1;
  const { pitch, intensity, words, pauses, groups } = data;
  const area = intensity.t.map((t, i) => [t, intensity.db[i]]).filter(([t]) => inRow(t))
    .map(([t, db]) => `${x(t).toFixed(1)},${(TOP + PITCH_H - Math.max(0, (db - (intensity.max - 40)) / 40) * 45).toFixed(1)}`);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full rounded bg-slate-950" data-testid="proto-chart-row">
      {[-ST, -6, 0, 6, ST].map((s) => (
        <g key={s}><line x1="0" x2={W} y1={y(s)} y2={y(s)} stroke={s === 0 ? '#475569' : '#1e293b'} strokeDasharray={s === 0 ? '' : '4 4'} />
          <text x="4" y={y(s) - 2} fontSize="11" fill="#64748b">{s > 0 ? `+${s}` : s} st</text></g>
      ))}
      {area.length > 1 && <polygon points={`${area[0].split(',')[0]},${TOP + PITCH_H} ${area.join(' ')} ${area[area.length - 1].split(',')[0]},${TOP + PITCH_H}`} fill="#f59e0b" opacity="0.18" />}
      {pauses.filter((p) => p.end > t0 && p.start < t1).map((p) => (
        <g key={p.start}><rect x={x(Math.max(p.start, t0))} y={TOP} width={x(Math.min(p.end, t1)) - x(Math.max(p.start, t0))} height={H - TOP - 8} fill="#ef4444" opacity="0.16" />
          <text x={x(Math.max(p.start, t0)) + 3} y={TOP + 12} fontSize="12" fill="#fca5a5">{p.dur}s</text></g>
      ))}
      {pitch.raw_t.map((t, i) => inRow(t) && <circle key={`r${i}`} cx={x(t)} cy={y(pitch.raw_st[i])} r="1.6" fill="#64748b" />)}
      {pitch.t.map((t, i) => inRow(t) && <circle key={`p${i}`} cx={x(t)} cy={y(pitch.st[i])} r="2.3" fill="#38bdf8" />)}
      {groups.filter((g) => inRow(g.end)).map((g) => g.contour && (
        <text key={g.end} x={x(g.end) - 4} y={TOP + PITCH_H + 16} fontSize="18" fill="#a7f3d0" textAnchor="end">{ARROW[g.contour]}</text>
      ))}
      {words.filter((w) => inRow(w.start)).map((w) => (
        <g key={w.start} onClick={() => onSeek(w.start)} style={{ cursor: 'pointer' }}>
          <rect x={x(w.start)} y={WORD_Y - 14} width={Math.max(2, x(w.end) - x(w.start))} height="42" fill={w.accent ? '#0e7490' : '#1e293b'} opacity={w.silent_frac > 0.4 ? 0.4 : 0.9} stroke="#334155" />
          {w.syl.map((s) => <line key={s} x1={x(s)} x2={x(s)} y1={WORD_Y - 14} y2={WORD_Y + 28} stroke="#f8fafc" strokeWidth="1" strokeDasharray={w.syl_how === 'estimated' ? '3 3' : ''} opacity="0.6" />)}
          <text x={x(w.start) + 2} y={WORD_Y + 1} fontSize="13" fill={w.function ? '#94a3b8' : '#f8fafc'} fontWeight={w.accent ? 700 : 400}>{w.word}{w.punct}</text>
          <text x={x(w.start) + 2} y={WORD_Y + 20} fontSize="12" fill="#7dd3fc" fontFamily="'VF IPA', 'Gentium Plus', serif">{w.ipa || '?'}</text>
          {(w.phones || []).map((ph) => (
            <g key={ph.start + ph.p}><line x1={x(ph.start)} x2={x(ph.start)} y1={WORD_Y + 28} y2={WORD_Y + 36} stroke="#64748b" />
              <text x={(x(ph.start) + x(ph.end)) / 2} y={WORD_Y + 44} fontSize="9" textAnchor="middle" fill={ph.stress === 1 ? '#fbbf24' : ph.stress === null ? '#64748b' : '#cbd5e1'}>{ph.p}</text></g>
          ))}
          {w.accent && <text x={(x(w.start) + x(w.end)) / 2} y={TOP - 3} fontSize="15" textAnchor="middle" fill={w.tonic ? '#fbbf24' : '#e2e8f0'}>{w.tonic ? '◆' : '●'}</text>}
        </g>
      ))}
      {inRow(time) && <line x1={x(time)} x2={x(time)} y1="0" y2={H} stroke="#22c55e" strokeWidth="2" />}
      <text x={W - 4} y={H - 4} fontSize="11" fill="#64748b" textAnchor="end">{t0.toFixed(1)}–{t1.toFixed(1)} s</text>
    </svg>
  );
};

export const ProsodyChart = ({ data, time, onSeek }) => (
  <div data-testid="proto-chart">
    {Array.from({ length: Math.ceil(data.duration / ROW_S) }, (_, i) => <Row key={i} data={data} t0={i * ROW_S} time={time} onSeek={onSeek} />)}
  </div>
);
