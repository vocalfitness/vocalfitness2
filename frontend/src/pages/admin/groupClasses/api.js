import axios from 'axios';

export const DAYS = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'];
export const STATUS_TONE = {
  open: 'bg-emerald-500/15 text-emerald-300', closed: 'bg-amber-500/15 text-amber-300', survey: 'bg-cyan-500/15 text-cyan-300',
  scheduled: 'bg-violet-500/15 text-violet-300', running: 'bg-blue-500/15 text-blue-300', done: 'bg-slate-600/40 text-slate-300',
};
export const inputCls = 'bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-amber-400 outline-none';

export const gcApi = (backendUrl, token) => {
  const h = { headers: { Authorization: `Bearer ${token}` } };
  const base = `${backendUrl}/api/admin/group-classes`;
  const err = (e) => { throw new Error(e.response?.data?.detail || e.message); };
  return {
    list: () => axios.get(base, h).then((r) => r.data).catch(err),
    get: (path) => axios.get(`${base}${path}`, h).then((r) => r.data).catch(err),
    post: (path, body = {}) => axios.post(`${base}${path}`, body, h).then((r) => r.data).catch(err),
    put: (path, body) => axios.put(`${base}${path}`, body, h).then((r) => r.data).catch(err),
    folders: () => axios.get(`${backendUrl}/api/admin/folders`, h).then((r) => r.data).catch(() => []),
    csv: async (id, name) => {
      const r = await axios.get(`${base}/${id}/export.csv`, { ...h, responseType: 'blob' }).catch(err);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(r.data);
      a.download = `SpeakRight101_${name.replace(/\s/g, '_')}.csv`;
      a.click();
    },
  };
};

export const fmt = (iso) => (iso ? new Date(iso).toLocaleString('it-IT', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');

export const weekly = (first, n = 12) => {
  if (!first) return Array(n).fill('');
  const d0 = new Date(`${first}T12:00:00`);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(d0); d.setDate(d0.getDate() + 7 * i);
    return d.toISOString().slice(0, 10);
  });
};
