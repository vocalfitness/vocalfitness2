import React, { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { BookOpen, AudioLines, GraduationCap, Presentation, Lock, ArrowRight, LogOut, FolderOpen, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import BACKEND_URL, { authHeaders } from '../lib/backend';

const ICON = { library: BookOpen, tool: AudioLines, lesson: GraduationCap, lecture: Presentation };
const ROLE = { subscriber: 'Abbonato', group: 'Corso di gruppo', individual: 'Lezioni individuali', lecture: 'Iscritto lecture', admin: 'Admin', manager: 'Manager', editor: 'Editor', collaborator: 'Collaboratore', lead_manager: 'Gestore lead' };
const MEMBER_AREA = new Set(['group', 'individual', 'admin', 'manager', 'editor', 'collaborator', 'lead_manager']);
const fmt = (d) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');

const Tile = ({ r, i }) => {
  const Icon = ICON[r.kind] || AudioLines;
  const upsell = r.status === 'upsell';
  return (
    <Link to={r.path} className={`group relative rounded-3xl border p-6 transition-colors ${upsell ? 'border-amber-400/30 bg-amber-400/5 hover:border-amber-300' : 'border-slate-800 bg-slate-900/60 hover:border-cyan-400/60'}`}
      style={{ animation: `fadeUp .5s ${i * 70}ms both` }} data-testid={`my-resource-${r.id}`}>
      <span className={`w-11 h-11 rounded-2xl flex items-center justify-center ${upsell ? 'bg-amber-400 text-slate-950' : 'bg-cyan-400/15 text-cyan-300'}`}>{upsell ? <Lock className="w-5 h-5" /> : <Icon className="w-5 h-5" />}</span>
      <p className="mt-5 text-lg font-bold text-white leading-snug">{r.label}</p>
      <p className={`mt-2 text-sm ${upsell ? 'text-amber-200/80' : 'text-slate-400'}`}>{upsell ? 'Non inclusa nel tuo abbonamento · scopri come sbloccarla' : 'Apri'}</p>
      <ArrowRight className="absolute top-6 right-6 w-4 h-4 text-slate-600 group-hover:text-cyan-300 transition-colors" />
    </Link>
  );
};

/** "Le mie risorse": the face of the resource registry — shows exactly what the registry opens for this user. */
export default function MyResourcesPage() {
  const { user, isAuthenticated, loading, logout } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState(null);
  const [myClass, setMyClass] = useState(null);
  useEffect(() => {
    if (!isAuthenticated) return;
    axios.get(`${BACKEND_URL}/api/resources/mine`, { headers: authHeaders() }).then((r) => setItems(r.data)).catch(() => setItems([]));
    axios.get(`${BACKEND_URL}/api/my-class`, { headers: authHeaders() }).then((r) => setMyClass(r.data.enrolled ? r.data : null)).catch(() => {});
  }, [isAuthenticated]);
  if (loading) return null;
  if (!isAuthenticated) return <Navigate to="/login?next=/lms" replace />;
  const exp = user?.access_expires_at;
  return (
    <div className="min-h-screen bg-[#04070d] text-white" data-testid="my-resources-page">
      <style>{'@keyframes fadeUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}'}</style>
      <div className="max-w-6xl mx-auto px-6 py-12 sm:py-16">
        <p className="text-cyan-300 text-xs uppercase tracking-[0.22em] font-bold">Vocal Fitness®</p>
        <h1 className="mt-3 text-4xl sm:text-5xl font-extrabold tracking-tight">Le mie risorse</h1>
        <div className="mt-10 grid lg:grid-cols-[1fr_300px] gap-6 items-start">
          <div className="grid sm:grid-cols-2 gap-4" data-testid="my-resources-grid">
            {!items && <Loader2 className="w-6 h-6 animate-spin text-cyan-300" />}
            {myClass && <Tile r={{ id: 'my-class', label: `La mia classe · ${myClass.class_name}`, kind: 'lesson', path: '/lms/la-mia-classe' }} i={0} />}
            {items && items.map((r, i) => <Tile key={r.id} r={r} i={i} />)}
            {items && <Tile r={{ id: 'transcriber', label: 'Trascrittore fonetico IPA', kind: 'tool', path: '/trascrizione-fonetica' }} i={items.length} />}
            {items && !items.length && <p className="text-slate-400 text-sm" data-testid="my-resources-empty">Al momento non hai risorse attive. Scrivi a admissions@vocalfitness.org.</p>}
          </div>
          <aside className="rounded-3xl border border-slate-800 bg-slate-900/60 p-6 space-y-4" data-testid="my-account-box">
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-500">Account</p>
              <p className="mt-1 font-semibold truncate" data-testid="my-account-name">{user?.full_name || user?.username}</p>
              <p className="text-sm text-slate-400 truncate">{user?.email || user?.username}</p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-500">Accesso</p>
              <p className="mt-1 text-sm" data-testid="my-account-role">{ROLE[user?.role] || user?.role}</p>
              <p className="text-sm text-slate-400" data-testid="my-account-expiry">{exp ? `Attivo fino al ${fmt(exp)}` : 'Senza scadenza'}</p>
            </div>
            {MEMBER_AREA.has(user?.role) && (
              <Link to="/area-clienti" className="flex items-center gap-2 text-sm font-semibold text-cyan-300 hover:text-white" data-testid="my-account-members-area"><FolderOpen className="w-4 h-4" /> Area Clienti · documenti e messaggi</Link>
            )}
            <p className="text-xs text-slate-500">Domande? admissions@vocalfitness.org</p>
            <button onClick={() => { logout(); navigate('/'); }} className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-full border border-slate-700 text-sm hover:border-rose-400 hover:text-rose-300 transition-colors" data-testid="my-account-logout"><LogOut className="w-4 h-4" /> Esci</button>
          </aside>
        </div>
      </div>
    </div>
  );
}
