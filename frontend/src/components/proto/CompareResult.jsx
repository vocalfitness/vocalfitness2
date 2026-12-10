import React from 'react';

const Pill = ({ ok, children, testid }) => (
  <span data-testid={testid} className={`rounded px-2 py-0.5 text-xs font-semibold ${ok === null ? 'bg-slate-700 text-slate-300' : ok ? 'bg-emerald-700 text-emerald-50' : 'bg-orange-600 text-orange-50'}`}>{children}</span>
);

const outcomePill = (o, testid) => <Pill ok={o === null ? null : o === 'coincide'} testid={testid}>{o || 'non misurabile'}</Pill>;

const List = ({ label, items, cls }) => (
  <div className="text-xs"><span className="text-slate-400">{label}: </span>
    {items.length ? items.map((x) => <span key={x} className={`mr-1 rounded px-1.5 py-0.5 font-mono ${cls}`}>{x}</span>) : <span className="text-slate-500">nessuno</span>}
  </div>
);

const Tonality = ({ t }) => (
  <div className="rounded border border-slate-700 p-3" data-testid="cmp-tonality">
    <div className="mb-2 flex items-center gap-2"><b>1 · Tonality</b> (confini dei thought group) {outcomePill(t.outcome, 'cmp-tonality-outcome')}</div>
    <List label="confini del modello" items={t.model_boundaries} cls="bg-slate-800" />
    <List label="coincidono" items={t.matched} cls="bg-emerald-800" />
    <List label="mancanti (il modello spezza, tu no)" items={t.missing} cls="bg-orange-700" />
    <List label="in più (pausa dove il modello continua)" items={t.extra} cls="bg-orange-700" />
  </div>
);

const Tone = ({ t }) => (
  <div className="rounded border border-slate-700 p-3" data-testid="cmp-tone">
    <div className="mb-2 flex items-center gap-2"><b>3 · Tone</b> (direzione sul nucleo e nella coda) {outcomePill(t.outcome, 'cmp-tone-outcome')}</div>
    {t.groups.map((g, i) => (
      <div key={i} className="mb-1 text-xs" data-testid={`cmp-tone-group-${i}`}>
        <span className="text-slate-400">«{g.group}» · dalla sillaba tonica di <b className="text-slate-200">{g.tone_word}</b>: </span>
        modello <b>{g.model_it || '—'}</b> ({g.model.range_st ?? '—'} st) · tu <b>{g.student_it || '—'}</b> ({g.student.range_st ?? '—'} st)
        {' '}<Pill ok={g.same}>{g.same === null ? 'non misurabile' : g.same ? 'coincide' : 'da allenare'}</Pill>
        {g.range_ratio && <span className="ml-2 text-slate-400">escursione {Math.round(g.range_ratio * 100)}% del modello (mostrata, non conta)</span>}
        {g.fallback && <span className="ml-2 text-amber-300">(misurato dalla parola piena precedente: sull'ultima non c'è melodia)</span>}
        {g.note && <div className="text-slate-500">{g.note}</div>}
      </div>
    ))}
    <p className="mt-1 text-xs text-slate-500" data-testid="cmp-tone-limit">Limite noto: {t.known_limit}</p>
  </div>
);

const HOW = { measured: 'misurato', default: 'regola di default', contrastive: 'accento contrastivo' };

const Tonicity = ({ t }) => (
  <div className="rounded border border-dashed border-slate-600 p-3" data-testid="cmp-tonicity">
    <div className="mb-2 flex items-center gap-2"><b>2 · Tonicity</b> (accento nucleare) <span className="rounded bg-slate-700 px-2 py-0.5 text-xs">STIMA, può variare</span> {outcomePill(t.outcome, 'cmp-tonicity-outcome')}</div>
    {t.groups.map((g, i) => (
      <div key={i} className="mb-1 text-xs" data-testid={`cmp-tonicity-group-${i}`}>
        <span className="text-slate-400">«{g.group}»: </span>modello <b>{g.model}</b> ({HOW[g.model_how]}) · tu <b>{g.student}</b> ({HOW[g.student_how]})
        {' '}<Pill ok={g.same}>{g.same ? 'coincide' : 'da allenare'}</Pill>
      </div>
    ))}
  </div>
);

const Rhythm = ({ r }) => (
  <div className="rounded border border-slate-700 p-3 text-xs" data-testid="cmp-rhythm">
    <div className="mb-2 flex items-center gap-2 text-base"><b>4 · Ritmo</b> {outcomePill(r.outcome, 'cmp-rhythm-outcome')}</div>
    <p>vocale tonica / vocali atone: modello <b>{r.model.stressed_vs_weak ?? '—'}×</b> · tu <b>{r.student.stressed_vs_weak ?? '—'}×</b>{r.syllable_timed && <span className="ml-2 text-orange-300">«a sillabe uguali»: le atone non si comprimono</span>}</p>
    <p>parole funzione / parole piene (durata): modello <b>{r.model.function_vs_content ?? '—'}</b> · tu <b>{r.student.function_vs_content ?? '—'}</b>{r.function_words_heavy && <span className="ml-2 text-orange-300">parole funzione troppo lunghe</span>}</p>
    <p>parole funzione dette lunghe: {r.long_function_words.length ? r.long_function_words.join(', ') : 'nessuna'}</p>
  </div>
);

const Title = ({ seg }) => <p className="text-sm font-semibold text-slate-300" data-testid="cmp-result-segment">Tentativo sul segmento «{seg.text}»</p>;

export const CompareResult = ({ r }) => {
  if (!r.gate.ok) {
    return (
      <div className="rounded border border-orange-600 p-3 text-sm" data-testid="cmp-gate-fail">
        <Title seg={r.segment} />
        <p className="font-semibold text-orange-300">{r.gate.message}</p>
        {r.gate.missing.length > 0 && <p className="text-sm" data-testid="cmp-gate-missing">Parole mancanti: <b>{r.gate.missing.join(', ')}</b></p>}
        {r.gate.wrong.length > 0 && <p className="text-sm" data-testid="cmp-gate-wrong">Parole diverse: <b>{r.gate.wrong.join(', ')}</b></p>}
        <p className="text-xs text-slate-500">Ho sentito: «{r.gate.heard}» · contano solo le {r.gate.content_words} parole piene, tollerate {r.gate.allowed_wrong} diverse</p>
      </div>
    );
  }
  const c = r.comparison;
  return (
    <div className="space-y-2" data-testid="cmp-result">
      <Title seg={r.segment} />
      <p className="text-xs text-slate-400">Testo controllato: «{r.gate.heard}» (parole piene diverse {r.gate.wrong.length}/{r.gate.content_words}) ·
        mediana altezza modello {c.pitch_median_hz.model} Hz, tu {c.pitch_median_hz.student} Hz (curve in semitoni dalla propria mediana) ·
        durata tua / modello {c.time.total_ratio}× (tempo normalizzato parola per parola) · allineatore {r.student.metrics.aligner?.provider} {r.student.metrics.aligner?.total_s} s</p>
      <Tonality t={c.tonality} />
      {c.tonicity && <Tonicity t={c.tonicity} />}
      <Tone t={c.tone} />
      {c.rhythm && <Rhythm r={c.rhythm} />}
      <p className="text-xs text-slate-500">Così fa questo modello: non è «l'inglese giusto». Strumento tecnico admin: nessuna interfaccia studente.</p>
    </div>
  );
};
