import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { authHeaders } from '../backend';

const API = `${process.env.REACT_APP_BACKEND_URL}/api/vocal-lab`;
const ttsCache = new Map();
// Native-voice version of the user's own phrase, generated once per text + dialect.
export const ttsBlob = (text, dialect) => {
  const k = `${dialect}|${text}`;
  if (!ttsCache.has(k)) {
    ttsCache.set(k, axios.post(`${API}/tts`, { text, dialect }, { responseType: 'blob', headers: authHeaders() }).then((r) => r.data)
      .catch((e) => { ttsCache.delete(k); throw e; }));
  }
  return ttsCache.get(k);
};

const isAttempt = (c) => String(c?.label || '').startsWith('Tu · ');

// Reference list for the comparison: the phrase used above comes first, Steve's presets follow.
export const useCompareRefs = (lab, steveClips, copy) => {
  const [source, setSource] = useState(null);
  const c = lab.current;
  useEffect(() => { if (c && c.kind !== 'vf' && !isAttempt(c)) setSource(c); }, [c]);
  const refs = useMemo(() => {
    const presets = steveClips.map((p) => ({ ...p, key: p.url }));
    if (!source || presets.some((p) => p.url === source.url)) return presets;
    if (source.kind === 'mic') {
      if (source.transcript === '') return presets;
      const pending = source.transcript === undefined;
      return [{ key: `mic-${source.id}`, label: copy.activeRef, phrase: pending ? copy.transcribing : source.transcript, tts: pending ? null : source.transcript, pending }, ...presets];
    }
    return [{ key: `clip-${source.id}`, label: copy.activeRef, phrase: source.text || source.label, url: source.url }, ...presets];
  }, [source, steveClips, copy]);
  const preferred = source && (steveClips.find((p) => p.url === source.url)?.url || `${source.kind === 'mic' ? 'mic' : 'clip'}-${source.id}`);
  return { refs, preferred };
};
