const Reveal = ({ children, className = '', delay = 0 }) => {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect(); } }, { threshold: 0.1 });
    io.observe(el); return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`vt-reveal ${shown ? 'vt-in' : ''} ${className}`} style={{ transitionDelay: `${delay}ms` }}>{children}</div>;
};

const Kicker = ({ children }) => <p className="text-[11px] uppercase tracking-[0.3em] text-orange-400 font-bold mb-4">{children}</p>;

const Badge = ({ label, value, tone = 'cyan' }) => (
  <div className={`rounded-lg border px-2.5 py-1.5 ${tone === 'orange' ? 'border-orange-400/30 bg-orange-500/5' : 'border-cyan-500/20 bg-cyan-500/5'}`}>
    <div className="text-[9px] font-bold uppercase tracking-widest text-slate-500">{label}</div>
    <div className={`text-xs font-bold ${tone === 'orange' ? 'text-orange-200' : 'text-cyan-100'}`}>{value}</div>
  </div>
);

/* --------------------------- interactive quad --------------------------- */
const QUAD = 'M12,8 L88,8 L74,92 L26,92 Z';
function VowelQuad({ points = [], glide = null, replayKey = 0 }) {
  const [dot, setDot] = useState(glide ? glide.from : null);
  useEffect(() => {
    if (!glide) return;
    setDot(glide.from);
    const t = setTimeout(() => setDot(glide.to), 60);
    return () => clearTimeout(t);
  }, [glide, replayKey]);
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
      <path d={QUAD} fill="rgba(34,211,238,0.04)" stroke="rgba(34,211,238,0.25)" strokeWidth="0.6" />
      {[8, 36, 64, 92].map((y) => <line key={y} x1="12" y1={y} x2="88" y2={y} stroke="rgba(148,163,184,0.10)" strokeWidth="0.3" />)}
      {points.map((p) => (
        <g key={p.ipa}>
          <circle cx={p.x} cy={p.y} r="2.2" fill={p.hl ? 'rgba(163,230,53,0.95)' : p.rounded ? 'rgba(251,146,60,0.9)' : 'rgba(34,211,238,0.9)'} />
          <text x={p.x} y={p.y - 3.5} fontSize="4.5" textAnchor="middle" fill="#e2e8f0" style={{ fontWeight: 700 }}>{p.ipa}</text>
        </g>
      ))}
      {glide && (
        <>
          <line x1={glide.from[0]} y1={glide.from[1]} x2={glide.to[0]} y2={glide.to[1]} stroke="rgba(251,146,60,0.45)" strokeWidth="0.9" strokeDasharray="2 2" />
          <circle cx={glide.from[0]} cy={glide.from[1]} r="2" fill="rgba(34,211,238,0.9)" />
          <circle cx={glide.to[0]} cy={glide.to[1]} r="2.6" fill="none" stroke="rgba(251,146,60,0.9)" strokeWidth="0.8" />
          {dot && <circle cx={dot[0]} cy={dot[1]} r="2.8" fill="#fb923c" style={{ transition: 'cx 1.3s cubic-bezier(.4,0,.2,1), cy 1.3s cubic-bezier(.4,0,.2,1)', filter: 'drop-shadow(0 0 4px rgba(251,146,60,0.9))' }} />}
        </>
      )}
    </svg>
  );
}

/* ------------------------------- vowel card ------------------------------- */
function VowelCard({ v, open, onToggle }) {
  const accent = v.rcol ? 'lime' : v.rounded ? 'orange' : 'cyan';
  const chip = v.rcol ? 'bg-lime-500/15 text-lime-300' : v.rounded ? 'bg-orange-500/15 text-orange-300' : 'bg-cyan-500/15 text-cyan-200';
  return (
    <div id={`rp-${v.id}`} data-testid={`vowel-card-${v.id}`}
      className={`scroll-mt-24 rounded-2xl border transition-all duration-300 ${open ? 'border-orange-400/60 bg-slate-900/80 shadow-[0_0_34px_-12px_rgba(251,146,60,0.5)]' : 'border-cyan-500/15 bg-slate-900/50 hover:border-cyan-400/40'}`}>
      <button onClick={onToggle} className="flex w-full items-center gap-4 px-5 py-4 text-left">
        <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl text-2xl font-black ${chip}`}>{v.ipa}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-bold text-white">{v.key}</span>
          <span className="block truncate text-xs uppercase tracking-wider text-slate-400">{v.cls}</span>
        </span>
        {v.rcol && <span className="hidden shrink-0 rounded-full bg-lime-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-lime-300 sm:inline">r-colored</span>}
        <ChevronDown size={18} className={`shrink-0 text-slate-400 transition-transform duration-300 ${open ? 'rotate-180 text-orange-300' : ''}`} />
      </button>
      <div className={`grid transition-all duration-300 ${open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
        <div className="overflow-hidden">
          <div className="space-y-4 px-5 pb-5 pt-1">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Badge label="Apertura" value={v.open3} />
              <Badge label="Tensione" value={v.tense} tone={v.tense === 'Tesa' ? 'orange' : 'cyan'} />
              <Badge label="Durata" value={v.len} />
              <Badge label="Labbra" value={v.rounded ? 'Arrotondate' : 'Distese'} tone={v.rounded ? 'orange' : 'cyan'} />
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300/70">Articolazione</div>
              <p className="mt-1 text-sm leading-relaxed text-slate-200">{v.art}</p>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-orange-300/80">Errore comune</div>
              <p className="mt-1 text-sm leading-relaxed text-slate-300">{v.err}</p>
            </div>
            <div className="rounded-xl border border-cyan-500/20 bg-slate-950/50 px-4 py-3">
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Drill · coppie minime</div>
              <p className="mt-1 font-mono text-base text-cyan-100">{v.drill}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* --------------------------------- Page ---------------------------------- */
