export default function VowelTourPage() {
  usePageMeta({ title: 'Vocali RP e US: un tour segmentale — Vocal Fitness®', canonicalPath: '/lezioni/vocali-rp-us' });

  useEffect(() => { window.scrollTo(0, 0); }, []);
  const [open, setOpen] = useState({});
  const toggle = (id) => setOpen((o) => ({ ...o, [id]: !o[id] }));
  const jumpTo = useCallback((id) => {
    setOpen((o) => ({ ...o, [id]: true }));
    requestAnimationFrame(() => { const el = document.getElementById(`rp-${id}`); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  }, []);

  const [selRP, setSelRP] = useState(DIPH[0]);
  const [replayRP, setReplayRP] = useState(0);
  const [selGA, setSelGA] = useState(GA_DIPH[0]);
  const [replayGA, setReplayGA] = useState(0);

  const [answers, setAnswers] = useState({});
  const score = QUIZ.reduce((s, q, i) => s + (answers[i] === q.a ? 1 : 0), 0);
  const answeredAll = Object.keys(answers).length === QUIZ.length;

  const rpPoints = MONO.map((v) => ({ ipa: v.ipa, x: POS[v.ipa][0], y: POS[v.ipa][1], rounded: v.rounded }));
  const gaPoints = [...GA_MONO, ...GA_RCOL].map((v) => ({ ipa: v.ipa, x: POS[v.ipa][0], y: POS[v.ipa][1], rounded: v.rounded, hl: true }));

  return (
    <div className="relative min-h-screen bg-slate-950 text-white">
      <style>{`${STYLES}@keyframes vtBar{from{transform:scaleX(0)}to{transform:scaleX(1)}}.vt-bar{transform-origin:left;animation:vtBar 1s cubic-bezier(.2,.7,.2,1) both}.vt-reveal{opacity:0;transform:translateY(22px);transition:opacity .7s ease,transform .7s cubic-bezier(.2,.7,.2,1)}.vt-reveal.vt-in{opacity:1;transform:none}@media (prefers-reduced-motion:reduce){.vt-reveal{opacity:1;transform:none;transition:none}}`}</style>
      <div className="pointer-events-none fixed inset-0 z-0 opacity-[0.5]" style={{ backgroundImage: 'linear-gradient(rgba(34,211,238,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,0.5) 1px, transparent 1px)', backgroundSize: '44px 44px', maskImage: 'radial-gradient(ellipse at 50% 0%, black 25%, transparent 75%)', WebkitMaskImage: 'radial-gradient(ellipse at 50% 0%, black 25%, transparent 75%)' }} />

      <nav className="sticky top-0 z-40 border-b border-cyan-500/15 bg-slate-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link to="/" data-testid="vt-home-link" className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-cyan-300/70 transition-colors hover:text-orange-300"><ArrowLeft size={14} /> Vocal Fitness®</Link>
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Lezione · Fonetica articolatoria</span>
          <Link to="/lezioni/consonanti-rp-us" data-testid="vt-consonants-link" className="hidden text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-orange-300 sm:inline">Consonanti RP e US →</Link>
        </div>
      </nav>

      <main className="relative z-10 mx-auto max-w-6xl px-4 pb-28 sm:px-6">
        {/* HERO */}
        <section className="pt-16 pb-12 text-center sm:pt-24">
          <Reveal>
            <Kicker>RP & General American · Un tour segmentale</Kicker>
            <h1 className="mx-auto max-w-4xl font-black leading-[1.05] tracking-tight">
              <span className="block text-2xl text-slate-300 sm:text-3xl lg:text-4xl">Vocali RP e US</span>
              <span className="mt-2 block bg-gradient-to-r from-orange-400 via-amber-300 to-orange-400 bg-clip-text text-4xl text-transparent sm:text-5xl lg:text-6xl">Posiziona. Modella. Senti il contrasto.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-base font-semibold text-white sm:text-lg">Dalla griglia semplice al trapezoide IPA: altezza, apertura, arretramento, arrotondamento, durata e tensione — fino alle vocali rotiche del General American.</p>
          </Reveal>
          <Reveal delay={120} className="mx-auto mt-10 grid max-w-3xl gap-4 sm:grid-cols-3">
            {[
              { icon: Target, t: 'Classifica', d: 'Altezza, apertura, arretramento, arrotondamento, durata, tensione.' },
              { icon: GraduationCap, t: 'Produci', d: 'Descrivi la postura di lingua, labbra e mascella per ogni fono.' },
              { icon: Move, t: 'Confronta', d: 'RP vs General American, incluse le vocali rotiche.' },
            ].map((o) => (
              <div key={o.t} className="rounded-2xl border border-cyan-500/15 bg-slate-900/50 p-5 text-left transition-all duration-300 hover:-translate-y-1 hover:border-orange-400/40">
                <o.icon size={22} className="text-orange-400" />
                <div className="mt-3 text-sm font-black uppercase tracking-wider text-white">{o.t}</div>
                <p className="mt-1 text-sm leading-relaxed text-slate-400">{o.d}</p>
              </div>
            ))}
          </Reveal>
        </section>

        {/* REFERENCE CHARTS */}
        <section className="py-10">
          <Reveal className="mb-6 text-center">
            <Kicker>Riferimento · Due viste</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">Prima la griglia, poi il trapezoide</h2>
            <p className="mx-auto mt-3 max-w-2xl text-slate-400">La griglia 3×4 semplifica l'ingresso (chiuse · semi-aperte · aperte); il trapezoide IPA mostra la mappa completa con i suoni del Nord America. Tocca una vocale: la sezione della testa mostra lingua, labbra e mascella.</p>
          </Reveal>
          <Reveal><RefExplorer mono={MONO} diph={DIPH} ga={[...GA_MONO, ...GA_RCOL]} pos={POS} onJump={jumpTo} /></Reveal>
          <Reveal className="mx-auto mt-4 flex max-w-3xl items-start gap-3 rounded-2xl border border-orange-400/20 bg-orange-500/[0.05] p-4 text-sm text-slate-300">
            <BookOpen size={18} className="mt-0.5 shrink-0 text-orange-400" />
            <p>La griglia è volutamente organizzata su <strong className="text-white">3 righe × 4 colonne</strong> per un primo approccio in <strong className="text-white">chiuse · semi-aperte · aperte</strong>, prima di introdurre il trapezoide. Impianto ispirato al lavoro di <a href="https://adrianunderhill.com/sound-foundations-the-book/" target="_blank" rel="noopener noreferrer" className="text-cyan-300 underline decoration-cyan-500/40 underline-offset-2 hover:text-orange-300">Adrian Underhill, <em>Sound Foundations</em></a>.</p>
          </Reveal>
        </section>

        {/* SIX DIMENSIONS */}
        <section className="py-12">
          <Reveal className="mb-10 text-center">
            <Kicker>Il metodo</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">Le dimensioni che classificano una vocale</h2>
            <p className="mx-auto mt-3 max-w-2xl text-slate-400">Di' la classificazione prima della parola chiave.</p>
          </Reveal>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { icon: Ruler, t: 'Altezza / Apertura', d: 'Quanto la lingua è vicina al palato: chiusa, semi-aperta, aperta.' },
              { icon: Move, t: 'Arretramento', d: 'Parte anteriore, centrale o posteriore della lingua.' },
              { icon: Circle, t: 'Arrotondamento', d: 'Labbra arrotondate o distese.' },
              { icon: Layers, t: 'Durata', d: 'Lunga (ː), breve o con glide (dittongo).' },
              { icon: Gauge, t: 'Tensione', d: 'Tesa (muscolatura attiva, tipica delle lunghe) vs lassa (rilassata, centralizzata).' },
              { icon: Sparkles, t: 'Coloritura /r/', d: 'Solo in GA: le vocali rotiche /ɝ/ (tonica) e /ɚ/ (atona) incorporano la /r/.' },
            ].map((o, i) => (
              <Reveal key={o.t} delay={i * 70}>
                <div className="group h-full rounded-2xl border border-cyan-500/15 bg-slate-900/50 p-6 transition-all duration-300 hover:border-cyan-400/50 hover:bg-slate-900/80">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-300 transition-colors group-hover:bg-orange-500/15 group-hover:text-orange-300"><o.icon size={20} /></div>
                  <div className="mt-4 text-lg font-black text-white">{o.t}</div>
                  <p className="mt-1 text-sm leading-relaxed text-slate-400">{o.d}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        <VowelDimensions mono={MONO} pos={POS} />

        {/* RP MAP */}
        <section className="py-12">
          <Reveal className="mb-8 text-center">
            <Kicker>RP · La mappa</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">Tocca un fono per saltarci dentro</h2>
            <p className="mx-auto mt-3 max-w-2xl text-slate-400"><span className="text-cyan-300">●</span> non arrotondata · <span className="text-orange-300">●</span> arrotondata.</p>
          </Reveal>
          <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
            <Reveal className="rounded-3xl border border-cyan-500/15 bg-slate-900/40 p-5">
              <div className="mx-auto aspect-[4/3] w-full max-w-md"><VowelQuad points={rpPoints} /></div>
              <p className="mt-3 text-center text-xs uppercase tracking-widest text-slate-500">Schema della posizione linguale</p>
            </Reveal>
            <Reveal delay={120} className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-3">
              {MONO.map((v) => (
                <button key={v.id} data-testid={`vowel-map-chip-${v.id}`} onClick={() => jumpTo(v.id)}
                  className={`group flex flex-col items-center justify-center rounded-xl border px-2 py-3 transition-all duration-200 hover:-translate-y-0.5 ${v.rounded ? 'border-orange-500/20 bg-orange-500/5 hover:border-orange-400/60' : 'border-cyan-500/20 bg-cyan-500/5 hover:border-cyan-400/60'}`}>
                  <span className={`text-xl font-black ${v.rounded ? 'text-orange-300' : 'text-cyan-200'}`}>{v.ipa}</span>
                  <span className="mt-0.5 text-[11px] font-semibold text-slate-400 group-hover:text-white">{v.key}</span>
                </button>
              ))}
            </Reveal>
          </div>
        </section>

        {/* RP MONOPHTHONGS */}
        <section className="py-8">
          <Reveal className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <Kicker>RP · Target stabili</Kicker>
              <h2 className="text-3xl font-black tracking-tight sm:text-4xl"><span className="bg-gradient-to-r from-orange-400 to-amber-300 bg-clip-text text-transparent">12</span> monottonghi</h2>
            </div>
            <button onClick={() => setOpen(MONO.every((v) => open[v.id]) ? {} : Object.fromEntries(MONO.map((v) => [v.id, true])))} data-testid="vt-toggle-all-mono"
              className="rounded-full border border-cyan-500/30 bg-slate-900/60 px-4 py-2 text-[11px] font-bold uppercase tracking-widest text-cyan-200 transition-colors hover:border-orange-400 hover:text-orange-200">{MONO.every((v) => open[v.id]) ? 'Comprimi tutto' : 'Espandi tutto'}</button>
          </Reveal>
          {['front', 'central', 'back'].map((col) => (
            <div key={col} className="mb-8">
              <div className="mb-3 text-[11px] font-bold uppercase tracking-[0.3em] text-slate-500">{COL_LABEL[col]}</div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {MONO.filter((v) => v.col === col).map((v) => <Reveal key={v.id}><VowelCard v={v} open={!!open[v.id]} onToggle={() => toggle(v.id)} /></Reveal>)}
              </div>
            </div>
          ))}
        </section>

        {/* RP DIPHTHONGS */}
        <section id="rp-diphthongs" className="py-12">
          <Reveal className="mb-8 text-center">
            <Kicker>RP · Target in movimento</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl"><span className="bg-gradient-to-r from-orange-400 to-amber-300 bg-clip-text text-transparent">8</span> dittonghi che scivolano</h2>
            <p className="mx-auto mt-3 max-w-2xl text-slate-400">Tocca un dittongo e guarda il glide.</p>
          </Reveal>
          <DiphBlock list={DIPH} sel={selRP} setSel={setSelRP} replay={replayRP} setReplay={setReplayRP} testPrefix="diph" />
        </section>

        {/* GENERAL AMERICAN */}
        <section className="py-12">
          <Reveal className="mb-8 text-center">
            <Kicker>General American · Il confronto completo</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">Le vocali <span className="bg-gradient-to-r from-lime-400 to-emerald-300 bg-clip-text text-transparent">US</span></h2>
            <p className="mx-auto mt-3 max-w-2xl text-slate-400">GA è <strong className="text-white">rotica</strong> (la /r/ si pronuncia sempre), molti parlanti fondono LOT/THOUGHT (<em>cot–caught merger</em>) e possiede vere <strong className="text-white">vocali rotiche</strong>. Nel trapezoide i foni GA sono evidenziati in verde.</p>
          </Reveal>

          <Reveal className="mb-10 overflow-hidden rounded-3xl border border-lime-400/20 bg-slate-900/40 p-5">
            <div className="mx-auto aspect-[4/3] w-full max-w-md"><VowelQuad points={gaPoints} /></div>
            <p className="mt-3 text-center text-xs uppercase tracking-widest text-slate-500"><span className="text-lime-400">●</span> suoni del Nord America sul trapezoide</p>
          </Reveal>

          <div className="mb-4 text-[11px] font-bold uppercase tracking-[0.3em] text-slate-500">Monottonghi GA</div>
          <div className="mb-10 grid grid-cols-1 gap-3 md:grid-cols-2">
            {GA_MONO.map((v) => <Reveal key={v.id}><VowelCard v={v} open={!!open[v.id]} onToggle={() => toggle(v.id)} /></Reveal>)}
          </div>

          <div className="mb-4 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.3em] text-lime-300/80"><Sparkles size={14} /> Vocali rotiche r-colored</div>
          <div className="mb-6 grid grid-cols-1 gap-3 md:grid-cols-2">
            {GA_RCOL.map((v) => <Reveal key={v.id}><VowelCard v={v} open={!!open[v.id]} onToggle={() => toggle(v.id)} /></Reveal>)}
          </div>
          <Reveal className="mb-10 overflow-hidden rounded-2xl border border-lime-400/20 bg-slate-900/50">
            <div className="border-b border-lime-400/15 px-5 py-3 text-[11px] font-bold uppercase tracking-widest text-lime-300/80">Sequenze rotiche GA (vocale + /r/)</div>
            <table className="w-full text-left text-sm">
              <thead><tr className="text-[10px] uppercase tracking-wider text-slate-500"><th className="px-5 py-2 font-bold">IPA</th><th className="px-3 py-2 font-bold">Set lessicale</th><th className="px-3 py-2 font-bold">Esempi</th></tr></thead>
              <tbody>
                {RHOTIC.map((r) => (
                  <tr key={r[0]} className="border-t border-slate-800/80">
                    <td className="px-5 py-2.5 font-mono text-base text-lime-200">{r[0]}</td>
                    <td className="px-3 py-2.5 font-semibold text-white">{r[1]}</td>
                    <td className="px-3 py-2.5 font-mono text-cyan-100">{r[2]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Reveal>

          <div className="mb-4 text-[11px] font-bold uppercase tracking-[0.3em] text-slate-500">Dittonghi GA</div>
          <DiphBlock list={GA_DIPH} sel={selGA} setSel={setSelGA} replay={replayGA} setReplay={setReplayGA} testPrefix="ga-diph" tone="lime" />
        </section>

        {/* RP vs US CONTRASTS */}
        <section className="py-12">
          <Reveal className="mb-8 text-center">
            <Kicker>RP ↔ US · I contrasti chiave</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">Stessa parola, target diverso</h2>
          </Reveal>
          <Reveal className="mx-auto max-w-3xl overflow-hidden rounded-2xl border border-orange-400/25 bg-slate-900/50">
            <table className="w-full text-left text-sm">
              <thead><tr className="text-[10px] uppercase tracking-wider text-slate-500"><th className="px-5 py-3 font-bold">Parola</th><th className="px-3 py-3 font-bold">RP</th><th className="px-3 py-3 font-bold">US</th></tr></thead>
              <tbody>
                {CONTRASTS.map((r) => (
                  <tr key={r[0]} className="border-t border-slate-800/80">
                    <td className="px-5 py-2.5 font-semibold text-white">{r[0]}</td>
                    <td className="px-3 py-2.5 font-mono text-cyan-200">{r[1]}</td>
                    <td className="px-3 py-2.5 font-mono text-lime-200">{r[2]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Reveal>
        </section>

        {/* QUIZ */}
        <section className="py-12">
          <Reveal className="mb-8 text-center">
            <Kicker>Metti alla prova</Kicker>
            <h2 className="text-3xl font-black tracking-tight sm:text-4xl">Quiz: nomina quella vocale</h2>
          </Reveal>
          <div className="grid gap-4 md:grid-cols-2">
            {QUIZ.map((q, qi) => {
              const picked = answers[qi];
              return (
                <Reveal key={qi} delay={qi * 60}>
                  <div data-testid={`quiz-q-${qi}`} className="h-full rounded-2xl border border-cyan-500/15 bg-slate-900/50 p-5">
                    <div className="flex items-start gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-orange-500/15 text-sm font-black text-orange-300">{qi + 1}</span>
                      <p className="pt-1 text-base font-semibold text-white">{q.q}</p>
                    </div>
                    <div className="mt-4 grid grid-cols-4 gap-2">
                      {q.opts.map((o, oi) => {
                        const isPicked = picked === o; const isCorrect = o === q.a;
                        let cls = 'border-cyan-500/25 bg-slate-950/40 text-cyan-100 hover:border-cyan-400/60';
                        if (picked) { if (isCorrect) cls = 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'; else if (isPicked) cls = 'border-red-400/70 bg-red-500/15 text-red-200'; else cls = 'border-slate-700/60 bg-slate-950/30 text-slate-500'; }
                        return (
                          <button key={o} data-testid={`quiz-${qi}-opt-${oi}`} disabled={!!picked} onClick={() => setAnswers((a) => ({ ...a, [qi]: o }))}
                            className={`relative flex items-center justify-center rounded-xl border px-1 py-2.5 font-mono text-base transition-all duration-200 ${cls}`}>
                            {o}
                            {picked && isCorrect && <Check size={13} className="absolute right-1 top-1 text-emerald-300" />}
                            {picked && isPicked && !isCorrect && <X size={13} className="absolute right-1 top-1 text-red-300" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </Reveal>
              );
            })}
          </div>
          <Reveal className="mt-8 flex flex-col items-center gap-4 rounded-2xl border border-cyan-500/15 bg-slate-900/60 p-6 text-center">
            <div className="text-sm font-bold uppercase tracking-widest text-slate-400">Punteggio</div>
            <div data-testid="quiz-score" className="text-5xl font-black"><span className="bg-gradient-to-r from-orange-400 to-amber-300 bg-clip-text text-transparent">{score}</span><span className="text-slate-600"> / {QUIZ.length}</span></div>
            {answeredAll && <p className="text-sm text-slate-300" data-testid="quiz-result-msg">{score === QUIZ.length ? 'Perfetto! Classifichi come un fonetista. 🎯' : 'Buon inizio — rivedi i foni e riprova.'}</p>}
            {Object.keys(answers).length > 0 && <button onClick={() => setAnswers({})} data-testid="quiz-reset" className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 px-5 py-2.5 text-[11px] font-bold uppercase tracking-widest text-cyan-200 transition-colors hover:border-orange-400 hover:text-orange-200"><RotateCcw size={14} /> Ricomincia</button>}
          </Reveal>
        </section>

        {/* CTA */}
        <section className="py-12">
          <Reveal className="relative overflow-hidden rounded-3xl border border-orange-400/30 bg-gradient-to-br from-slate-900 to-slate-950 p-10 text-center">
            <Sparkles className="mx-auto mb-4 text-orange-400" size={28} />
            <h2 className="text-2xl font-black tracking-tight sm:text-3xl">Classifica, senti, verifica — ogni giorno</h2>
            <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
              <button onClick={() => document.getElementById('rp-i')?.scrollIntoView({ behavior: 'smooth' })} data-testid="vt-back-to-map"
                className="inline-flex items-center gap-2 rounded-full bg-orange-500 px-8 py-4 text-sm font-bold uppercase tracking-wider text-slate-950 shadow-[0_0_32px_rgba(251,146,60,0.55)] transition-all duration-300 hover:scale-105 hover:bg-orange-400"><Flag size={18} /> Torna ai foni</button>
              <Link to="/lezioni/consonanti-rp-us" data-testid="vt-consonants-cta" className="inline-flex items-center gap-2 rounded-full border border-cyan-400/40 bg-slate-900/80 px-7 py-4 text-sm font-bold uppercase tracking-wider text-cyan-100 transition-all duration-300 hover:scale-105 hover:border-orange-400">Lezione sulle consonanti <ArrowRight size={18} /></Link>
              <Link to="/scopri-il-tuo-livello" data-testid="vt-level-test-link" className="inline-flex items-center gap-2 rounded-full border border-cyan-400/40 bg-slate-900/80 px-7 py-4 text-sm font-bold uppercase tracking-wider text-cyan-100 transition-all duration-300 hover:scale-105 hover:border-orange-400">Fai il test di pronuncia <ArrowRight size={18} /></Link>
            </div>
          </Reveal>
        </section>
      </main>
    </div>
  );
}

/* ---------------------- diphthong block (RP + GA) ---------------------- */
