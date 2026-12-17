import React from 'react';

export const FixedVoices = ({ testId = 'fixed-voices', className = '' }) => (
  <div className={`flex flex-wrap items-center gap-3 text-[11px] font-semibold ${className}`} data-testid={testId}>
    <span className="px-2 py-1 rounded-md bg-slate-900 border border-cyan-500/30 text-cyan-100" data-testid={`${testId}-ame`}>🇺🇸 Steve Dapper US · v4</span>
    <span className="px-2 py-1 rounded-md bg-slate-900 border border-violet-500/30 text-violet-100" data-testid={`${testId}-rp`}>🇬🇧 George</span>
    <span className="text-slate-500 font-normal">Voci fisse</span>
  </div>
);
