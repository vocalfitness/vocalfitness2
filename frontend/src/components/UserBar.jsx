import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LayoutGrid, LogOut, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const fmt = (d) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');

/** Thin bar for signed-in users on library / Lab / cards / lessons: home of resources + logout. */
export const UserBar = () => {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  if (!isAuthenticated || !user || window.self !== window.top) return null;
  const exp = user.access_expires_at;
  return (
    <div className="relative z-[60] bg-slate-950 border-b border-slate-800 text-[12px] text-slate-300" data-testid="user-bar">
      <div className="max-w-7xl mx-auto px-5 h-9 flex items-center gap-4">
        <Link to="/lms" className="inline-flex items-center gap-1.5 font-semibold text-cyan-300 hover:text-white" data-testid="user-bar-resources"><LayoutGrid className="w-3.5 h-3.5" /> Le mie risorse</Link>
        <span className="ml-auto inline-flex items-center gap-1.5 truncate" data-testid="user-bar-account"><UserRound className="w-3.5 h-3.5 text-slate-500" />{user.full_name || user.username}{exp && <span className="text-slate-500 hidden sm:inline">· accesso fino al {fmt(exp)}</span>}</span>
        <button onClick={() => { logout(); navigate('/'); }} className="inline-flex items-center gap-1 text-slate-400 hover:text-rose-300" data-testid="user-bar-logout"><LogOut className="w-3.5 h-3.5" /> Esci</button>
      </div>
    </div>
  );
};
