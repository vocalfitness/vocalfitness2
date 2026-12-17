const API = process.env.REACT_APP_BACKEND_URL;
const auth = () => ({ Authorization: `Bearer ${localStorage.getItem('vf_token') || ''}` });

async function call(path, { method = 'GET', body, form } = {}) {
  const headers = auth();
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${API}/api/admin/studio${path}`, { method, headers, body: form || (body ? JSON.stringify(body) : undefined) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.detail || `Errore ${res.status}`);
  return data;
}

export const studioApi = {
  get: (id) => call(`/${id}`),
  overview: () => call('/overview'),
  settings: () => call('/settings'),
  voiceTest: (dialect, text) => call('/voice-test', { method: 'POST', body: { dialect, text } }),
  voices: () => fetch(`${API}/api/admin/elevenlabs/voices`, { headers: auth() }).then((r) => r.json()),
  extractHd: (id, dialect) => call(`/${id}/isolated/${dialect}/extract-hd`, { method: 'POST' }),
  saveIdentity: (id, body) => call(`/${id}/identity`, { method: 'PUT', body }),
  saveTexts: (id, body) => call(`/${id}/texts`, { method: 'PUT', body }),
  mark: (id, keys, state) => call(`/${id}/clips/mark`, { method: 'POST', body: { keys, state } }),
  extract: (id, key, body) => call(`/${id}/clips/${key}/extract`, { method: 'POST', body }),
  generate: (id, keys) => call(`/${id}/clips/generate`, { method: 'POST', body: { keys } }),
  generateJob: (id, keys) => call(`/${id}/clips/generate-job`, { method: 'POST', body: { keys } }),
  job: (jobId) => fetch(`${API}/api/admin/studio-jobs/${jobId}`, { headers: auth() }).then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.detail || `Errore ${r.status}`); return d; }),
  labUsage: () => fetch(`${API}/api/vocal-lab/admin/tts-usage`, { headers: auth() }).then((r) => (r.ok ? r.json() : null)),
  uploadClip: (id, key, file) => { const f = new FormData(); f.append('file', file); return call(`/${id}/clips/${key}/upload`, { method: 'POST', form: f }); },
  uploadImage: (id, slot, file) => { const f = new FormData(); f.append('file', file); return call(`/${id}/images/${slot}/upload`, { method: 'POST', form: f }); },
  generateImage: (id, slot, prompt) => call(`/${id}/images/${slot}/generate`, { method: 'POST', body: { prompt } }),
  removeImage: (id, slot) => call(`/${id}/images/${slot}`, { method: 'DELETE' }),
  publish: (id, published) => call(`/${id}/publish`, { method: 'POST', body: { published } }),
};

export const mediaUrl = (u) => (u && u.startsWith('/') ? `${API}${u}` : u);

export const STATUS = {
  ok: { label: 'Combacia', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' },
  redo: { label: 'Da rifare', cls: 'bg-rose-500/15 text-rose-300 border-rose-500/40' },
  unverified: { label: 'Da verificare', cls: 'bg-amber-500/15 text-amber-200 border-amber-500/40' },
  missing: { label: 'Manca', cls: 'bg-slate-700/40 text-slate-400 border-slate-600' },
};
