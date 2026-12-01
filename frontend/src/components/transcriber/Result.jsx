import React, { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { LevelSwitch } from './Levels';

const MARK = {
  estimated: 'border-b-2 border-dotted border-blue-500 text-blue-800',
  uncertain: 'border-b-2 border-dashed border-amber-500 bg-amber-50 text-amber-900',
  missing: 'rounded bg-rose-50 px-1 text-rose-700',
};
const TITLE = { estimated: 'Stimata: RP ricavato dalla pronuncia americana', uncertain: 'Stimata, vocale incerta', missing: 'Non trovata nei dizionari' };
const IPA_FONT = { fontFamily: '"Gentium Plus","Charis SIL","Doulos SIL","Noto Sans","Segoe UI",system-ui,sans-serif' };

const isWord = (t) => t.status !== undefined;
const lines = (tokens) => tokens.reduce((acc, t) => {
  if (!isWord(t) && t.text.includes('\n')) {
    const parts = t.text.split('\n');
    parts.forEach((p, i) => { if (p.trim()) acc[acc.length - 1].push({ text: p }); if (i < parts.length - 1) acc.push([]); });
  } else acc[acc.length - 1].push(t);
  return acc;
}, [[]]);
const punct = (t) => t.text.trim();
const LINK_TEXT = { cat: '‿', r: 'ɹ‿', j: 'ʲ', w: 'ʷ' };
const tied = (t) => ['cat', 'r'].includes(t.link?.kind);
// Connected tokens → same shape as segmental ones; the space after a tie is dropped.
const flatten = (tokens) => tokens.reduce((acc, t) => {
  if (!isWord(t)) return acc.length && tied(acc[acc.length - 1]) ? acc : [...acc, t];
  return [...acc, { ...t, ipa: t.parts.map((p) => p.t).join('') || null }];
}, []);
export const plainIpa = (tokens) => tokens.map((t) => (isWord(t) ? (t.ipa || `[${t.text}]`) + (LINK_TEXT[t.link?.kind] || '') : t.text)).join('');

const Link = ({ link, onPick }) => {
  const glide = link.kind === 'j' || link.kind === 'w';
  return (
    <button type="button" onClick={() => onPick(link.rule)} data-testid={`tr-link-${link.kind}`} title="Tocca per la regola"
      className={`cursor-pointer transition-colors duration-200 hover:text-blue-800 ${glide ? 'align-super text-[0.72em] font-bold text-sky-500' : 'font-semibold text-blue-600'}`}>
      {glide ? link.kind : LINK_TEXT[link.kind]}
    </button>
  );
};

const Ipa = ({ t, onPick }) => (
  <>
    <span className={MARK[t.status] || ''} title={TITLE[t.status]} data-testid={`tr-word-${t.status}`}>{t.ipa || t.text}</span>
    {t.link && <Link link={t.link} onPick={onPick} />}
  </>
);

const RuleCard = ({ id, rule, onClose }) => (
  <div className="mt-6 rounded-2xl border border-blue-200 bg-blue-50/60 p-5" data-testid="tr-rule-card">
    <div className="flex items-start justify-between gap-4">
      <p className="text-sm font-bold text-slate-900">{rule.name} <span className="ml-2 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-700">{id} · {rule.grade}</span></p>
      <button type="button" onClick={onClose} className="text-xs font-semibold text-slate-500 hover:text-slate-900" data-testid="tr-rule-card-close">Chiudi</button>
    </div>
    <p className="mt-2 text-sm leading-relaxed text-slate-600">{rule.text}</p>
  </div>
);

const RuleList = ({ tokens, rules, onPick }) => {
  const count = (id) => tokens.filter((t) => t.link?.rule === id).length;
  const ids = Object.keys(rules).filter(count);
  if (!ids.length) return <p className="mt-6 text-sm text-slate-500" data-testid="tr-rules-none">In questa frase non ci sono legature tra le parole.</p>;
  return (
    <div className="mt-6 flex flex-wrap items-center gap-2" data-testid="tr-rules-used">
      <span className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">In questa frase</span>
      {ids.map((id) => (
        <button key={id} type="button" onClick={() => onPick(id)} data-testid={`tr-rule-chip-${id}`}
          className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 transition-colors duration-200 hover:border-blue-500 hover:text-blue-700">{rules[id].name} · {count(id)}</button>
      ))}
    </div>
  );
};

const Stacked = ({ tokens, onPick }) => (
  <div className="space-y-5">
    {lines(tokens).map((line, li) => (
      <p key={li} className="flex flex-wrap items-end gap-x-3 gap-y-4">
        {line.map((t, i) => (isWord(t) ? (
          <span key={i} className="inline-flex flex-col items-center text-center">
            <span className="text-xl leading-tight text-slate-900 sm:text-2xl" style={IPA_FONT}><Ipa t={t} onPick={onPick} /></span>
            <span className="mt-1 text-xs text-slate-500">{t.text}</span>
          </span>
        ) : punct(t) && <span key={i} className="-ml-2 self-start text-xl text-slate-400 sm:text-2xl">{punct(t)}</span>))}
      </p>
    ))}
  </div>
);

const Inline = ({ tokens, onPick }) => (
  <div className="space-y-4 text-xl leading-loose text-slate-900 sm:text-2xl" style={IPA_FONT}>
    {lines(tokens).map((line, li) => (
      <p key={li}>{line.map((t, i) => (isWord(t) ? <Ipa key={i} t={t} onPick={onPick} /> : <span key={i} className="text-slate-400">{t.text}</span>))}</p>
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

export const Result = ({ data }) => {
  const [view, setView] = useState('stacked');
  const [copied, setCopied] = useState(false);
  const [picked, setPicked] = useState(null);
  const levels = data.connected?.levels || {};
  const available = Object.keys(levels).map(Number);
  const [mode, setMode] = useState(available.includes(1) ? 1 : 'seg');
  const connected = mode !== 'seg' && levels[mode];
  const tokens = connected ? flatten(connected) : data.tokens;
  const rules = data.connected?.rules || {};
  const copy = async () => {
    await navigator.clipboard.writeText(plainIpa(tokens));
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
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-1">{tab('stacked', 'IPA + testo')}{tab('inline', 'Solo IPA')}</div>
          <button type="button" onClick={copy} data-testid="tr-copy"
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 transition-colors duration-200 hover:border-blue-500 hover:text-blue-700">
            {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}{copied ? 'Copiato' : 'Copia'}
          </button>
        </div>
      </div>
      <div className="mb-8"><LevelSwitch mode={mode} setMode={(m) => { setMode(m); setPicked(null); }} premium={data.premium} available={available} /></div>
      <div data-testid="tr-output" data-mode={mode}>{view === 'stacked' ? <Stacked tokens={tokens} onPick={setPicked} /> : <Inline tokens={tokens} onPick={setPicked} />}</div>
      {connected && <RuleList tokens={tokens} rules={rules} onPick={setPicked} />}
      {connected && picked && rules[picked] && <RuleCard id={picked} rule={rules[picked]} onClose={() => setPicked(null)} />}
      <Legend tokens={tokens} />
    </div>
  );
};
