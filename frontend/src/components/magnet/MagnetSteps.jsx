import React from 'react';
import { Check } from 'lucide-react';
import { suggestEmail } from '../../lib/emailTypo';

const input = 'w-full bg-transparent border-b-2 border-white/30 focus:border-[#FF6B2C] outline-none text-2xl font-semibold text-white placeholder-white/30 py-3 transition-colors';

const Chip = ({ active, onClick, children, testid }) => (
  <button type="button" onClick={onClick} data-testid={testid}
    className={`w-full text-left px-4 py-3.5 rounded-2xl border text-base font-semibold flex items-center justify-between gap-3 transition-[background-color,border-color,transform] duration-200 active:scale-[0.98] ${active ? 'bg-[#FF6B2C] border-[#FF6B2C] text-black' : 'bg-white/5 border-white/15 text-white hover:border-white/40'}`}>
    <span>{children}</span>{active && <Check className="w-5 h-5 shrink-0" />}
  </button>
);

export const NameStep = ({ t, data, set }) => (
  <input autoFocus value={data.name} onChange={(e) => set({ name: e.target.value })} placeholder={t.namePh} autoComplete="name" className={input} data-testid="magnet-name-input" />
);

export const EmailStep = ({ t, data, set }) => {
  const hint = suggestEmail(data.email);
  return (
    <div>
      <input autoFocus type="email" inputMode="email" value={data.email} onChange={(e) => set({ email: e.target.value })} placeholder={t.emailPh} autoComplete="email" className={input} data-testid="magnet-email-input" />
      {hint && (
        <button type="button" onClick={() => set({ email: hint })} className="mt-4 text-[#FFB38A] text-base text-left underline underline-offset-4" data-testid="magnet-email-suggestion">{t.emailHint(hint)}</button>
      )}
    </div>
  );
};

export const LevelStep = ({ t, data, set }) => (
  <div className="grid grid-cols-2 gap-2.5">
    {t.levels.map(([v, l]) => (
      <Chip key={v} active={data.englishLevel === v} onClick={() => set({ englishLevel: v })} testid={`magnet-level-${v}`}>
        <span className="block text-lg font-extrabold">{v}</span><span className="block text-xs font-medium opacity-80">{l}</span>
      </Chip>
    ))}
  </div>
);

export const GoalStep = ({ t, data, set }) => (
  <div className="space-y-2.5">
    {t.goals.map((g, i) => (
      <Chip key={g} active={data.goal === g} onClick={() => set({ goal: g })} testid={`magnet-goal-${i}`}>{g}</Chip>
    ))}
    <label className="flex items-start gap-3 pt-3 text-sm text-white/70" data-testid="magnet-consent-label">
      <input type="checkbox" checked={data.consent} onChange={(e) => set({ consent: e.target.checked })} className="mt-0.5 w-5 h-5 accent-[#FF6B2C]" data-testid="magnet-consent-checkbox" />
      <span>{t.consent}<a href="/privacy" target="_blank" rel="noreferrer" className="underline">{t.privacy}</a></span>
    </label>
  </div>
);

export const STEPS = [NameStep, EmailStep, LevelStep, GoalStep];

export const stepValid = (i, d) => [
  d.name.trim().length >= 2,
  /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(d.email.trim()),
  !!d.englishLevel,
  !!d.goal && d.consent,
][i];
