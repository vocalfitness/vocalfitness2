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
        {g.note && <div className="text-slate-500">{g.note}</div>}
      </div>
    ))}
  </div>
);

export const CompareResult = ({ r }) => {
  if (!r.gate.ok) {
    return (
      <div className="rounded border border-orange-600 p-3 text-sm" data-testid="cmp-gate-fail">
        <p className="font-semibold text-orange-300">{r.gate.message}</p>
        <p className="text-xs text-slate-400">Ho sentito: «{r.gate.heard}» · parole mancanti o diverse {Math.round(r.gate.error_rate * 100)}% (limite 20%)
          {r.gate.missing.length ? ` · mancanti: ${r.gate.missing.join(', ')}` : ''}{r.gate.wrong.length ? ` · diverse: ${r.gate.wrong.join(', ')}` : ''}</p>
      </div>
    );
  }
  const c = r.comparison;
  return (
    <div className="space-y-2" data-testid="cmp-result">
      <p className="text-xs text-slate-400">Testo controllato: «{r.gate.heard}» ({Math.round(r.gate.error_rate * 100)}% parole diverse) ·
        mediana altezza modello {c.pitch_median_hz.model} Hz, tu {c.pitch_median_hz.student} Hz (curve in semitoni dalla propria mediana) ·
        durata tua / modello {c.time.total_ratio}× (tempo normalizzato parola per parola) · allineatore {r.student.metrics.aligner?.provider} {r.student.metrics.aligner?.total_s} s</p>
      <Tonality t={c.tonality} />
      <Tone t={c.tone} />
      <p className="text-xs text-slate-500">Così fa questo modello: non è «l'inglese giusto». Tonicity e ritmo arrivano nel blocco 2.</p>
    </div>
  );
};
