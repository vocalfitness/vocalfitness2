import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { GraduationCap, ChevronDown } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const API = process.env.REACT_APP_BACKEND_URL;

// Lectures available to signed-in portal users.
export const useLectures = () => {
  const { isAuthenticated, token } = useAuth();
  const [items, setItems] = useState([]);
  useEffect(() => {
    if (!isAuthenticated) { setItems([]); return; }
    axios.get(`${API}/api/lectures`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => setItems(r.data)).catch(() => setItems([]));
  }, [isAuthenticated, token]);
  return items;
};

export const LecturesMenu = ({ items, isItalian }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button onClick={() => setOpen(true)} className="flex items-center gap-1 text-slate-700 hover:text-blue-700 text-sm font-semibold tracking-wide" data-testid="navbar-lectures-link" aria-expanded={open}>
        <GraduationCap size={15} /> Lectures <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute left-0 top-full pt-3 w-80 z-50">
          <div className="rounded-2xl bg-white border border-slate-200 shadow-xl p-2" data-testid="navbar-lectures-menu">
            {items.map((l) => (
              <Link key={l.slug} to={`/${l.slug}`} onClick={() => setOpen(false)} className="block rounded-xl px-4 py-3 hover:bg-blue-50" data-testid={`navbar-lecture-${l.slug}`}>
                <p className="font-bold text-slate-900">{l.title}</p>
                <p className="text-xs text-slate-500">{(isItalian ? l.date.it : l.date.en)} · {isItalian ? l.venue.it : l.venue.en}</p>
              </Link>
            ))}
            {!items.length && <p className="px-4 py-3 text-sm text-slate-500">{isItalian ? 'Nessuna lecture disponibile' : 'No lectures available'}</p>}
          </div>
        </div>
      )}
    </div>
  );
};
