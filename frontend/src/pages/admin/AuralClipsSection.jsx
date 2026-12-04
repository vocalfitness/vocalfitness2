import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { Button } from '../../components/ui/button';
import { Sparkles, CheckCircle2, Circle } from 'lucide-react';

// Step 3 (ascolto) clips: ship /ɪ/ · sheep /iː/ × RP (George) / US (Adam Radio Announcer).
export const AuralClipsSection = ({ backendUrl, token, showToast }) => {
  const [slots, setSlots] = useState([]);
  const [busy, setBusy] = useState('');
  const fullUrl = (u) => (u ? (u.startsWith('http') ? u : `${backendUrl}${u}`) : '');

  const load = useCallback(async () => {
    try { setSlots((await axios.get(`${backendUrl}/api/level-test/aural-clips`)).data.slots || []); }
    catch { showToast?.('Errore nel caricamento delle clip d\'ascolto', 'error'); }
  }, [backendUrl, showToast]);
  useEffect(() => { load(); }, [load]);

  const generate = async (s) => {
    const k = `${s.word}-${s.dialect}`;
    setBusy(k);
    try {
      await axios.post(`${backendUrl}/api/level-test/admin/aural-clips/generate`, { word: s.word, dialect: s.dialect },
        { headers: { Authorization: `Bearer ${token}` } });
      showToast?.(`Generato: ${s.word} ${s.dialect}`, 'success');
      load();
    } catch (e) { showToast?.(e?.response?.data?.detail || 'Generazione fallita', 'error'); }
    finally { setBusy(''); }
  };

  return (
    <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-4" data-testid="leveltest-aural-section">
      <h3 className="text-sm font-bold uppercase tracking-widest text-cyan-300">Step 3 · Ascolto (ship / sheep)</h3>
      <p className="text-xs text-slate-400 mb-3">RP = George · US = Adam Radio Announcer. Rigenerare conserva la versione precedente.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {slots.map((s) => {
          const k = `${s.word}-${s.dialect}`;
          const ready = s.state === 'ready';
          return (
            <div key={k} className="rounded-lg border border-slate-700 bg-slate-800/50 p-4" data-testid={`leveltest-aural-${k}`}>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-slate-700 text-white">{s.dialect === 'AmE' ? 'US' : 'RP'}</span>
                  <span className="text-white font-bold text-lg">{s.word}</span>
                  <span className="font-mono text-orange-400 text-sm">/{s.ipa}/</span>
                </div>
                {ready
                  ? <span className="flex items-center gap-1 text-emerald-400 text-xs font-bold"><CheckCircle2 className="w-4 h-4" /> PRONTO</span>
                  : <span className="flex items-center gap-1 text-amber-400 text-xs font-bold"><Circle className="w-4 h-4" /> DA GENERARE</span>}
              </div>
              {ready && <audio controls src={fullUrl(s.url)} className="w-full h-9 mb-3" data-testid={`leveltest-aural-audio-${k}`} />}
              <Button onClick={() => generate(s)} disabled={busy === k} data-testid={`leveltest-aural-generate-${k}`}
                className="w-full bg-gradient-to-r from-fuchsia-600 to-amber-500 hover:from-fuchsia-500 hover:to-amber-400 text-white text-xs font-bold">
                <Sparkles className="w-4 h-4 mr-1" /> {busy === k ? '...' : ready ? 'Rigenera EL' : 'Genera EL'}
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
