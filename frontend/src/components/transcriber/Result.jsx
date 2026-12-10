import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Copy, Check, FileDown, Loader2, Lock, Pencil, RotateCcw } from 'lucide-react';
import BACKEND_URL, { authHeaders } from '../../lib/backend';
import { LevelSwitch } from './Levels';
import { ProsodyPane } from './ProsodyPane';

const MARK = {
  estimated: 'border-b-2 border-dotted border-blue-500 text-blue-800',
  uncertain: 'border-b-2 border-dashed border-amber-500 bg-amber-50 text-amber-900',
  missing: 'rounded bg-rose-50 px-1 text-rose-700',
};
const TITLE = { estimated: 'Stimata: RP ricavato dalla pronuncia americana', uncertain: 'Stimata, vocale incerta', missing: 'Non trovata nei dizionari' };
const IPA_FONT = { fontFamily: '"Gentium Plus","Charis SIL","Doulos SIL","Noto Sans","Segoe UI",system-ui,"VF IPA",sans-serif' };

const isWord = (t) => t.status !== undefined;
const lines = (tokens) => tokens.reduce((acc, t) => {
  if (!isWord(t) && t.text.includes('\n')) {
    const parts = t.text.split('\n');
    parts.forEach((p, i) => { if (p.trim()) acc[acc.length - 1].push({ text: p }); if (i < parts.length - 1) acc.push([]); });
  } else acc[acc.length - 1].push(t);
  return acc;
}, [[]]);
const punct = (t) => t.text.trim();
const LINK_TEXT = { cat: '‿', r: 'ɹ‿', ir: 'ɹ‿', j: 'ʲ', w: 'ʷ' };
const tied = (t) => ['cat', 'r', 'ir'].includes(t.link?.kind);
const LEVEL_TONE = { 1: 'text-blue-600', 2: 'text-teal-600', 3: 'text-amber-600' };
// Connected tokens → same shape as segmental ones; the space after a tie is dropped.
const flatten = (tokens) => tokens.reduce((acc, t) => {
  if (!isWord(t)) return acc.length && tied(acc[acc.length - 1]) ? acc : [...acc, t];
  return [...acc, { ...t, ipa: t.parts.map((p) => p.t).join('') || null }];
}, []);
export const plainIpa = (tokens) => tokens.map((t) => (isWord(t) ? (t.ipa || `[${t.text}]`) + (LINK_TEXT[t.link?.kind] || '') : t.text)).join('');

const Link = ({ link, onPick }) => {
  const glide = link.kind === 'j' || link.kind === 'w';
  const tone = glide ? 'relative -top-[0.45em] text-[0.72em] font-bold leading-none text-sky-500' : link.kind === 'ir' ? 'font-semibold text-rose-500' : 'font-semibold text-blue-600';
  return (
    <button type="button" onClick={() => onPick({ rule: link.rule })} data-testid={`tr-link-${link.kind}`} title="Tocca per la regola"
      className={`cursor-pointer transition-opacity duration-200 hover:opacity-70 ${tone}`}>
      {glide ? link.kind : LINK_TEXT[link.kind]}
    </button>
  );
};

const Part = ({ p, rules, onPick }) => {
  if (!p.rule) return p.t;
  const light = rules[p.rule]?.light;
  const tone = light ? 'text-sky-500' : LEVEL_TONE[rules[p.rule]?.level] || LEVEL_TONE[2];
  return (
    <button type="button" onClick={() => onPick({ rule: p.rule, was: p.was, now: p.t })} title="Tocca per la regola" data-testid={`tr-part-${p.rule}`}
      className={`cursor-pointer transition-opacity duration-200 hover:opacity-70 ${tone} ${p.gone ? 'text-[0.75em] leading-none line-through opacity-60' : light ? '' : 'font-semibold underline decoration-dotted decoration-1 underline-offset-4'}`}>
      {p.gone ? p.was : p.t}
    </button>
  );
};

const Ipa = ({ t, onPick, rules = {} }) => (
  <>
    <span className={MARK[t.status] || ''} title={TITLE[t.status]} data-testid={`tr-word-${t.status}`}>
      {t.parts?.length ? t.parts.map((p, i) => <Part key={i} p={p} rules={rules} onPick={onPick} />) : (t.ipa || t.text)}
    </span>
    {t.link && <Link link={t.link} onPick={onPick} />}
  </>
);

const Variant = ({ v, onPick }) => (
  <button type="button" onClick={() => onPick({ rule: v.rule })} data-testid="tr-variant" title="Tocca per la regola"
    className="rounded-full border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-500 transition-colors duration-200 hover:border-blue-500 hover:text-blue-700">anche /{v.ipa}/</button>
);

const RuleCard = ({ id, rule, was, now, onClose }) => (
  <div className="mt-6 rounded-2xl border border-blue-200 bg-blue-50/60 p-5" data-testid="tr-rule-card">
    <div className="flex items-start justify-between gap-4">
      <p className="text-sm font-bold text-slate-900">{rule.name} <span className={`ml-2 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${rule.fast ? 'text-amber-700' : 'text-blue-700'}`} data-testid="tr-rule-card-grade">{id} · {rule.grade}</span></p>
      <button type="button" onClick={onClose} className="text-xs font-semibold text-slate-500 hover:text-slate-900" data-testid="tr-rule-card-close">Chiudi</button>
    </div>
    {was !== undefined && <p className="mt-3 text-lg text-slate-900" style={IPA_FONT} data-testid="tr-rule-card-change">/{was}/ <span className="text-slate-400">→</span> {now ? `/${now}/` : <span className="text-slate-500">cade</span>}</p>}
    <p className="mt-2 text-sm leading-relaxed text-slate-600">{rule.text}</p>
    {rule.note && <p className={`mt-2 text-sm font-semibold ${id === 'LINK-02' ? 'text-rose-600' : 'text-sky-700'}`} data-testid="tr-rule-card-note">{rule.note}</p>}
  </div>
);

const RuleList = ({ tokens, rules, onPick }) => {
  const count = (id) => tokens.reduce((n, t) => n + (t.link?.rule === id) + (t.variant?.rule === id) + (t.parts || []).filter((p, i, a) => p.rule === id && !(p.gone && a.some((q) => q !== p && q.rule === id && !q.gone))).length, 0);
  const ids = Object.keys(rules).filter(count);
  if (!ids.length) return <p className="mt-6 text-sm text-slate-500" data-testid="tr-rules-none">In questa frase non scatta nessuna regola di connected speech.</p>;
  return (
    <div className="mt-6 flex flex-wrap items-center gap-2" data-testid="tr-rules-used">
      <span className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">In questa frase</span>
      {ids.map((id) => (
        <button key={id} type="button" onClick={() => onPick({ rule: id })} data-testid={`tr-rule-chip-${id}`}
          className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 transition-colors duration-200 hover:border-blue-500 hover:text-blue-700"><span className={`h-1.5 w-1.5 rounded-full bg-current ${id === 'LINK-02' ? 'text-rose-500' : rules[id].light ? 'text-sky-500' : LEVEL_TONE[rules[id].level]}`} />{rules[id].name} · {count(id)}</button>
      ))}
    </div>
  );
};

const Stacked = ({ tokens, onPick, rules }) => (
  <div className="space-y-5">
    {lines(tokens).map((line, li) => (
      <p key={li} className="flex flex-wrap items-start gap-x-3 gap-y-4">
        {line.map((t, i) => (isWord(t) ? (
          <span key={i} className="inline-flex flex-col items-center text-center">
            <span className="text-xl leading-tight text-slate-900 sm:text-2xl" style={IPA_FONT}><Ipa t={t} onPick={onPick} rules={rules} /></span>
            <span className="mt-1 text-xs text-slate-500">{t.text}</span>
            {t.variant && <span className="mt-1.5" style={IPA_FONT}><Variant v={t.variant} onPick={onPick} /></span>}
          </span>
        ) : punct(t) && <span key={i} className="-ml-2 self-start text-xl text-slate-400 sm:text-2xl">{punct(t)}</span>))}
      </p>
    ))}
  </div>
);

const Inline = ({ tokens, onPick, rules }) => (
  <div className="space-y-4 text-xl leading-loose text-slate-900 sm:text-2xl" style={IPA_FONT}>
    {lines(tokens).map((line, li) => (
      <p key={li}>{line.map((t, i) => (isWord(t) ? <React.Fragment key={i}><Ipa t={t} onPick={onPick} rules={rules} />{t.variant && <span className="mx-1 align-middle"><Variant v={t.variant} onPick={onPick} /></span>}</React.Fragment> : <span key={i} className="text-slate-400">{t.text}</span>))}</p>
    ))}
  </div>
);

const Legend = ({ tokens }) => {
  const n = (s) => tokens.filter((t) => t.status === s).length;
  const items = [['estimated', 'Stimata', 'RP ricavato dalla pronuncia americana'], ['uncertain', 'Stimata · incerta', 'la vocale non si può decidere con certezza'], ['missing', 'Non trovata', 'numeri, sigle o nomi assenti dai dizionari']];
  return (
    <ul className="mt-8 grid gap-3 border-t border-slate-100 pt-6 text-sm sm:grid-cols-3" data-testid="tr-legend">
      {items.map(([s, label, desc]) => (
        <li key={s} className="flex items-start gap-3" data-testid={`tr-legend-${s}`}>
          <span className={`mt-0.5 shrink-0 text-base ${MARK[s]}`} style={IPA_FONT}>{s === 'missing' ? '2024' : 'ˈwɜːd'}</span>
          <span className="text-slate-600"><b className="text-slate-900">{label}</b> <span className="text-slate-400">({n(s)})</span><br />{desc}</span>
        </li>
      ))}
    </ul>
  );
};

export const Result = ({ data, onPane }) => {
  const [view, setView] = useState('stacked');
  const [copied, setCopied] = useState(false);
  const [picked, setPicked] = useState(null);
  const levels = data.connected?.levels || {};
  const available = Object.keys(levels).map(Number);
  const [mode, setMode] = useState(available.includes(1) ? 1 : 'seg');
  const connected = mode !== 'seg' && levels[mode];
  const tokens = connected ? flatten(connected) : data.tokens;
  const rules = data.connected?.rules || {};
  const [edit, setEdit] = useState(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const [pane, setPane] = useState(available.includes(1) ? 'spoken' : 'ipa');
  useEffect(() => { setEdit(null); setPdfError(''); }, [data, mode]);
  useEffect(() => { if (onPane) onPane(pane); }, [pane, onPane]);
  const pdf = async () => {
    setPdfBusy(true);
    setPdfError('');
    try {
      const body = { text: data.text, dialect: data.dialect, weak: data.weak, mode: String(mode), ...(edit !== null ? { ipa: edit } : {}) };
      const res = await axios.post(`${BACKEND_URL}/api/transcriber/pdf`, body, { headers: authHeaders(), responseType: 'blob' });
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(res.data), download: 'trascrizione-fonetica.pdf' });
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e) {
      setPdfError(e.response?.status === 429 ? 'Troppe richieste: riprova tra un minuto.' : 'Esportazione non riuscita. Riprova tra poco.');
    } finally { setPdfBusy(false); }
  };
  const btn = 'inline-flex items-center gap-2 rounded-full border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 transition-colors duration-200 hover:border-blue-500 hover:text-blue-700';
  const copy = async () => {
    await navigator.clipboard.writeText(edit ?? plainIpa(tokens));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  const tab = (id, label) => (
    <button type="button" onClick={() => setView(id)} data-testid={`tr-view-${id}`}
      className={`rounded-full px-4 py-2 text-xs font-bold transition-colors duration-200 ${view === id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'}`}>{label}</button>
  );
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-blue-900/5 sm:p-8" data-testid="tr-result">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="rounded-full bg-blue-50 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-blue-700" data-testid="tr-result-dialect">{data.dialect === 'RP' ? 'British · RP' : 'American · GA'}</span>
          <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">{connected || data.weak ? 'Forme deboli' : 'Forme forti'}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-1">{tab('stacked', 'IPA + testo')}{tab('inline', 'Solo IPA')}</div>
          <button type="button" onClick={copy} data-testid="tr-copy" className={btn}>
            {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}{copied ? 'Copiato' : 'Copia'}
          </button>
          <button type="button" onClick={pdf} disabled={pdfBusy} data-testid="tr-pdf" className={btn}>
            {pdfBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}PDF
          </button>
          {data.premium ? (
            <button type="button" onClick={() => setEdit(edit === null ? plainIpa(tokens) : null)} data-testid="tr-edit" className={`${btn} ${edit !== null ? 'border-blue-500 text-blue-700' : ''}`}>
              {edit === null ? <Pencil className="h-4 w-4" /> : <RotateCcw className="h-4 w-4" />}{edit === null ? 'Modifica' : 'Ripristina'}
            </button>
          ) : (
            <a href="/abbonamento" title="La modifica dell'IPA è riservata agli abbonati." data-testid="tr-edit-locked" className={`${btn} text-slate-400`}><Lock className="h-3.5 w-3.5" />Modifica</a>
          )}
        </div>
      </div>
      <div className="mb-6 grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1" data-testid="tr-panes">
        {[['ipa', 'IPA'], ['spoken', 'Parlato'], ['prosody', 'Prosodia']].map(([k, l]) => (
          <button key={k} type="button" data-testid={`tr-pane-${k}`} className={`min-h-[48px] rounded-xl text-lg font-bold ${pane === k ? 'bg-white text-blue-700 shadow' : 'text-slate-600'}`}
            onClick={() => { setPane(k); setPicked(null); if (k === 'ipa') setMode('seg'); if (k === 'spoken' && mode === 'seg' && available.length) setMode(available[0]); }}>
            <span className="inline-flex items-center gap-1.5">{l}{k === 'prosody' && !data.premium && <Lock className="h-4 w-4" data-testid="tr-pane-prosody-lock" />}</span></button>
        ))}
      </div>
      {pane === 'prosody' ? <ProsodyPane text={data.text} dialect={data.dialect} premium={data.premium} /> : <>
      <div className="mb-8"><LevelSwitch mode={mode} setMode={(m) => { setMode(m); setPicked(null); setPane(m === 'seg' ? 'ipa' : 'spoken'); }} premium={data.premium} available={available} /></div>
      {mode === 3 && <p className="-mt-3 mb-7 inline-flex items-center gap-2 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800" data-testid="tr-fast-note"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" />Parlato veloce e informale: le forme in arancio sono possibili, non la norma.</p>}
      {pdfError && <p className="mb-5 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700" data-testid="tr-pdf-error">{pdfError}</p>}
      {edit !== null ? (
        <div data-testid="tr-edit-box">
          <textarea value={edit} onChange={(e) => setEdit(e.target.value)} rows={Math.max(3, Math.ceil(edit.length / 60))} spellCheck={false} data-testid="tr-edit-input" style={IPA_FONT}
            className="w-full resize-y rounded-2xl border border-blue-300 bg-blue-50/40 p-4 text-xl leading-loose text-slate-900 outline-none focus:border-blue-500 focus:bg-white sm:text-2xl" />
          <p className="mt-2 text-xs text-slate-500">Stai modificando l'IPA a mano: Copia e PDF usano il tuo testo. "Ripristina" torna alla trascrizione automatica.</p>
        </div>
      ) : <div data-testid="tr-output" data-mode={mode}>{view === 'stacked' ? <Stacked tokens={tokens} onPick={setPicked} rules={rules} /> : <Inline tokens={tokens} onPick={setPicked} rules={rules} />}</div>}
      {connected && edit === null && <RuleList tokens={tokens} rules={rules} onPick={setPicked} />}
      {connected && edit === null && picked && rules[picked.rule] && <RuleCard id={picked.rule} rule={rules[picked.rule]} was={picked.was} now={picked.now} onClose={() => setPicked(null)} />}
      <Legend tokens={tokens} />
      </>}
    </div>
  );
};
