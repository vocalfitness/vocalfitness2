import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { Plus, Save, Trash2 } from 'lucide-react';

const ROLES = ['subscriber', 'group', 'individual', 'lecture', 'collaborator', 'editor', 'manager'];
const ACCESS = { public: 'Pubblica', premium: 'Premium', timed: 'A tempo' };
const KINDS = { tool: 'Strumento', lesson: 'Lezione', lecture: 'Lecture', card: 'Scheda', library: 'Libreria' };
const pad = (n) => String(n).padStart(2, '0');
const toLocal = (iso) => { if (!iso) return ''; const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const EMPTY = { id: '', label: '', kind: 'tool', path: '', slug: '', access: 'premium', roles: ['subscriber', 'group', 'individual'], upsell_roles: [], active: true };

const Row = ({ r, onSave, onDelete, isNew }) => {
  const [f, setF] = useState(r);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const toggleRole = (role) => set('roles', f.roles.includes(role) ? f.roles.filter((x) => x !== role) : [...f.roles, role]);
  const toggleUpsell = (role) => set('upsell_roles', f.upsell_roles.includes(role) ? f.upsell_roles.filter((x) => x !== role) : [...f.upsell_roles, role]);
  const tid = isNew ? 'new' : r.id;
  return (
    <tr className="border-t border-slate-700/60 align-top" data-testid={`resource-row-${tid}`}>
      <td className="p-2">
        {isNew ? <input value={f.id} onChange={(e) => set('id', e.target.value.toLowerCase())} placeholder="id-risorsa" className="w-36 px-2 py-1 bg-slate-900 border border-slate-600 rounded text-xs" data-testid="resource-new-id" />
          : <code className="text-xs text-cyan-300">{r.id}</code>}
        <input value={f.label} onChange={(e) => set('label', e.target.value)} placeholder="Nome" className="mt-1 w-44 px-2 py-1 bg-slate-900 border border-slate-600 rounded text-xs" data-testid={`resource-label-${tid}`} />
        <input value={f.path} onChange={(e) => set('path', e.target.value)} placeholder="/percorso" className="mt-1 w-44 px-2 py-1 bg-slate-900 border border-slate-600 rounded text-[11px] text-slate-400" data-testid={`resource-path-${tid}`} />
      </td>
      <td className="p-2">
        <select value={f.access} onChange={(e) => set('access', e.target.value)} className="px-2 py-1 bg-slate-900 border border-slate-600 rounded text-xs" data-testid={`resource-access-${tid}`}>
          {Object.entries(ACCESS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        {isNew ? (
          <select value={f.kind} onChange={(e) => set('kind', e.target.value)} className="mt-1 block px-2 py-1 bg-slate-900 border border-slate-600 rounded text-xs" data-testid="resource-new-kind">
            {Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        ) : <p className="mt-1 text-[11px] text-slate-500">{KINDS[f.kind] || f.kind}</p>}
      </td>
      <td className="p-2">
        <div className={`flex flex-wrap gap-1 max-w-xs ${f.access === 'public' ? 'opacity-40 pointer-events-none' : ''}`}>
          {ROLES.map((role) => (
            <button key={role} type="button" onClick={() => toggleRole(role)} data-testid={`resource-role-${tid}-${role}`}
              className={`px-2 py-0.5 rounded-full text-[11px] border ${f.roles.includes(role) ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100' : 'border-slate-600 text-slate-500'}`}>{role}</button>
          ))}
        </div>
        {f.kind === 'lecture' && (
          <div className="mt-2 flex flex-wrap items-center gap-1 max-w-xs" data-testid={`resource-upsell-${tid}`}>
            <span className="text-[10px] uppercase tracking-wider text-amber-300/80 mr-1">Upsell</span>
            {ROLES.map((role) => (
              <button key={role} type="button" onClick={() => toggleUpsell(role)} data-testid={`resource-upsell-${tid}-${role}`}
                className={`px-2 py-0.5 rounded-full text-[11px] border ${f.upsell_roles.includes(role) ? 'bg-amber-500/20 border-amber-400 text-amber-100' : 'border-slate-700 text-slate-600'}`}>{role}</button>
            ))}
          </div>
        )}
        {f.kind === 'lecture' ? (
          <label className="mt-2 block text-[11px] text-slate-400">Fine lecture (le 48h partono da qui)
            <input type="datetime-local" value={toLocal(f.ends_at)} onChange={(e) => set('ends_at', e.target.value ? new Date(e.target.value).toISOString() : '')} className="mt-1 block px-2 py-1 bg-slate-900 border border-slate-600 rounded text-xs text-white" data-testid={`resource-ends-${tid}`} />
          </label>
        ) : (
          <label className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-400">
            <input type="checkbox" checked={!!f.lecture_grant} onChange={(e) => set('lecture_grant', e.target.checked)} data-testid={`resource-grant-${tid}`} /> Inclusa nelle 48h post-lecture
          </label>
        )}
      </td>
      <td className="p-2 text-center">
        <input type="checkbox" checked={f.active} onChange={(e) => set('active', e.target.checked)} data-testid={`resource-active-${tid}`} />
      </td>
      <td className="p-2 whitespace-nowrap">
        <button onClick={() => onSave(f)} className="p-1.5 rounded bg-cyan-600 hover:bg-cyan-500 mr-1" data-testid={`resource-save-${tid}`}>{isNew ? <Plus className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}</button>
        {!isNew && !r.builtin && <button onClick={() => onDelete(r.id)} className="p-1.5 rounded bg-rose-600/70 hover:bg-rose-500" data-testid={`resource-delete-${tid}`}><Trash2 className="w-3.5 h-3.5" /></button>}
      </td>
    </tr>
  );
};

export const AdminResourcesTab = ({ backendUrl, token, showToast }) => {
  const [rows, setRows] = useState([]);
  const [rev, setRev] = useState(0);
  const h = { headers: { Authorization: `Bearer ${token}` } };
  const load = useCallback(() => axios.get(`${backendUrl}/api/admin/resource-registry`, { headers: { Authorization: `Bearer ${token}` } })
    .then((r) => { setRows(r.data); setRev((x) => x + 1); }), [backendUrl, token]);
  useEffect(() => { load(); }, [load]);
  const save = async (f) => {
    try {
      const { id, label, kind, path, access, roles, active, upsell_roles: upsellRoles, slug, ends_at: endsAt, lecture_grant: grant } = f;
      await axios.put(`${backendUrl}/api/admin/resource-registry/${id}`, { label, kind, path, access, roles, active, upsell_roles: upsellRoles, slug: kind === 'lecture' ? (slug || id.replace(/^lecture-/, '')) : '', ends_at: kind === 'lecture' ? (endsAt || '') : '', lecture_grant: kind !== 'lecture' && !!grant }, h);
      showToast('success', 'Registro aggiornato'); load();
    } catch (e) { showToast('error', e.response?.data?.detail || 'Salvataggio fallito'); }
  };
  const del = async (id) => {
    if (!window.confirm(`Eliminare la risorsa "${id}" dal registro? Diventerà chiusa per tutti.`)) return;
    try { await axios.delete(`${backendUrl}/api/admin/resource-registry/${id}`, h); showToast('success', 'Risorsa eliminata'); load(); } catch (e) { showToast('error', e.response?.data?.detail || 'Errore'); }
  };
  return (
    <div className="space-y-4" data-testid="admin-resources-tab">
      <div>
        <h2 className="text-xl font-bold text-white">Registro risorse</h2>
        <p className="text-sm text-slate-400 mt-1">Ogni risorsa del sito decide qui chi entra. Una risorsa non registrata o disattivata è chiusa per tutti. L'admin vede sempre tutto. Le date di scadenza di subscriber e group valgono ovunque.</p>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-700 bg-slate-800/50">
        <table className="w-full text-sm text-slate-200">
          <thead className="text-xs text-slate-400 text-left"><tr><th className="p-2">Risorsa</th><th className="p-2">Accesso</th><th className="p-2">Ruoli che la vedono</th><th className="p-2">Attiva</th><th className="p-2" /></tr></thead>
          <tbody>
            {rows.map((r) => <Row key={`${r.id}-${rev}`} r={{ ...EMPTY, ...r }} onSave={save} onDelete={del} />)}
            <Row key={`new-${rev}`} r={EMPTY} onSave={save} isNew />
          </tbody>
        </table>
      </div>
    </div>
  );
};
