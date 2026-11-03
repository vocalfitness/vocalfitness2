function DiphBlock({ list, sel, setSel, replay, setReplay, testPrefix, tone = 'orange' }) {
  const glide = { from: POS[sel.from], to: POS[sel.to] };
  const activeCls = tone === 'lime' ? 'border-lime-400 bg-lime-500/20 text-lime-200' : 'border-orange-400 bg-orange-500/20 text-orange-200';
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
      <Reveal className="order-2 lg:order-1">
        <div className="mb-4 flex flex-wrap gap-2">
          {list.map((d) => (
            <button key={d.id} data-testid={`${testPrefix}-chip-${d.id}`} onClick={() => { setSel(d); setReplay((r) => r + 1); }}
              className={`rounded-full border px-3.5 py-2 text-sm font-black transition-all duration-200 ${sel.id === d.id ? activeCls : 'border-cyan-500/25 bg-slate-900/60 text-cyan-200 hover:border-cyan-400/60'}`}>{d.ipa}</button>
          ))}
        </div>
        <div data-testid={`${testPrefix}-detail`} className={`rounded-2xl border bg-slate-900/70 p-6 ${tone === 'lime' ? 'border-lime-400/40' : 'border-orange-400/40'}`}>
          <div className="flex items-center gap-4">
            <span className={`text-4xl font-black ${tone === 'lime' ? 'text-lime-300' : 'text-orange-300'}`}>{sel.ipa}</span>
            <div>
              <div className="text-lg font-bold text-white">{sel.key}</div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-cyan-300/70">{sel.from} → {sel.to} · {sel.type === 'closing' ? 'chiudente' : 'centripeto'}</div>
            </div>
            <button onClick={() => setReplay((r) => r + 1)} data-testid={`${testPrefix}-replay`} className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 px-3 py-1.5 text-[11px] font-bold uppercase tracking-widest text-cyan-200 transition-colors hover:border-orange-400 hover:text-orange-200"><RotateCcw size={13} /> Rivedi</button>
          </div>
          <p className="mt-4 text-sm font-semibold text-slate-200">{sel.cls}</p>
          <div className="mt-4"><div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300/70">Articolazione</div><p className="mt-1 text-sm leading-relaxed text-slate-300">{sel.art}</p></div>
          <div className="mt-3"><div className="text-[10px] font-bold uppercase tracking-widest text-orange-300/80">Errore comune</div><p className="mt-1 text-sm leading-relaxed text-slate-300">{sel.err}</p></div>
          <div className="mt-4 rounded-xl border border-cyan-500/20 bg-slate-950/50 px-4 py-3"><div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Drill</div><p className="mt-1 font-mono text-base text-cyan-100">{sel.drill}</p></div>
        </div>
      </Reveal>
      <Reveal delay={100} className="order-1 rounded-3xl border border-cyan-500/15 bg-slate-900/40 p-5 lg:order-2">
        <div className="mx-auto aspect-[4/3] w-full max-w-md"><VowelQuad glide={glide} replayKey={replay} /></div>
        <p className="mt-3 text-center text-xs uppercase tracking-widest text-slate-500"><span className="text-cyan-300">●</span> inizio → <span className="text-orange-300">○</span> target · il primo elemento è il più lungo</p>
      </Reveal>
    </div>
  );
}
