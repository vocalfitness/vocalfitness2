import React from 'react';

// Airstream channel: upper/lower articulators + animated air particles for each manner of articulation.
const CH = {
  plosive: { gap: 0, burst: true },
  affricate: { gap: 0, burst: true, fric: true },
  fricative: { gap: 3, fric: true },
  nasal: { gap: 0, nose: true },
  approximant: { gap: 14 },
  lateral: { gap: 0, lateral: true },
  tap: { gap: 10, tap: true },
};

const Particles = ({ path, n = 7, dur = 1.6, color = '#22d3ee', jitter }) => Array.from({ length: n }, (_, i) => (
  <circle key={i} r={jitter ? 1.3 : 1.6} fill={color} opacity="0.9">
    <animateMotion dur={`${dur}s`} repeatCount="indefinite" begin={`${(i * dur) / n}s`} path={path} />
    {jitter && <animate attributeName="r" values="1;2.2;0.8;1.6" dur="0.25s" repeatCount="indefinite" />}
  </circle>
));

export const MannerDiagram = ({ manner }) => {
  const c = CH[manner] || CH.approximant;
  const top = 50 - c.gap / 2;
  const bot = 50 + c.gap / 2;
  return (
    <svg viewBox="0 0 220 110" className="w-full h-full" data-testid={`manner-diagram-${manner}`} role="img" aria-label={manner}>
      <text x="6" y="12" fontSize="6" fill="#64748b" fontWeight="700">POLMONI →</text>
      <text x="166" y="12" fontSize="6" fill="#64748b" fontWeight="700">→ BOCCA</text>
      {/* channel walls */}
      <path d={`M0,30 L80,30 Q100,30 110,${top} L130,${top} Q140,30 160,30 L220,30`} fill="none" stroke="#e2e8f0" strokeWidth="2.4" className={c.tap ? 'ct-tap' : ''} />
      <path d={`M0,70 L80,70 Q100,70 110,${bot} L130,${bot} Q140,70 160,70 L220,70`} fill="none" stroke="#f472b6" strokeWidth="2.4" className={c.burst ? 'ct-release' : ''} />
      {c.nose && (
        <>
          <path d="M96,30 L96,8 L220,8" fill="none" stroke="rgba(34,211,238,0.5)" strokeWidth="1.4" />
          <text x="150" y="5" fontSize="6" fill="#22d3ee" fontWeight="700">NASO</text>
          <Particles path="M0,50 L92,50 L92,18 L220,18" n={8} dur={2} />
        </>
      )}
      {c.lateral && (
        <>
          <ellipse cx="120" cy="50" rx="10" ry="14" fill="#f472b6" opacity="0.5" />
          <Particles path="M0,50 L100,50 Q110,36 120,36 Q130,36 140,50 L220,50" n={6} dur={1.8} />
          <Particles path="M0,50 L100,50 Q110,64 120,64 Q130,64 140,50 L220,50" n={6} dur={1.8} color="#67e8f9" />
          <text x="104" y="90" fontSize="6" fill="#94a3b8">vista dall'alto: aria ai lati</text>
        </>
      )}
      {!c.nose && !c.lateral && c.gap > 0 && <Particles path="M0,50 L220,50" n={c.fric ? 10 : 7} dur={c.fric ? 1.2 : 1.8} jitter={c.fric} color={c.fric ? '#fb923c' : '#22d3ee'} />}
      {c.burst && <Particles path="M0,50 L110,50 L220,50" n={6} dur={1.6} color={c.fric ? '#fb923c' : '#fde047'} jitter={c.fric} />}
      {c.burst && <circle cx="132" cy="50" r="4" fill="none" stroke="#fde047" strokeWidth="1.2" className="ct-burst" />}
      <text x="110" y="104" fontSize="7" textAnchor="middle" fill="#cbd5e1" fontWeight="700">
        {{ plosive: 'chiusura → pressione → esplosione', affricate: 'chiusura → rilascio con attrito', fricative: 'restringimento → turbolenza', nasal: 'bocca chiusa · velo basso · aria dal naso', approximant: 'canale aperto · nessun attrito', lateral: 'contatto centrale · flusso laterale', tap: 'un solo colpo rapidissimo' }[manner]}
      </text>
    </svg>
  );
};
