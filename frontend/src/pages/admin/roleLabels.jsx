import React from 'react';
import { accessExpired, RESOURCE_ROLES } from '../../data/phonemeCatalogue';

export const ROLE_META = {
  lead: ['📝 Lead', 'bg-yellow-500/20 text-yellow-300'],
  subscriber: ['💳 Subscriber', 'bg-emerald-500/20 text-emerald-300'],
  group: ['👥 Group', 'bg-sky-500/20 text-sky-300'],
  individual: ['👤 Individual', 'bg-blue-500/20 text-blue-300'],
  lecture: ['🎓 Lecture', 'bg-indigo-500/20 text-indigo-300'],
  collaborator: ['🤝 Collaboratore', 'bg-cyan-500/20 text-cyan-300'],
  lead_manager: ['📇 Gestore lead', 'bg-amber-500/20 text-amber-300'],
  editor: ['✏️ Editor', 'bg-purple-500/20 text-purple-300'],
  manager: ['📊 Manager', 'bg-orange-500/20 text-orange-300'],
  admin: ['🔐 Admin', 'bg-red-500/20 text-red-300'],
};

const fmt = (d) => d.slice(0, 10).split('-').reverse().join('/');

export const RoleBadge = ({ user }) => {
  const [label, cls] = ROLE_META[user.role] || [user.role, 'bg-slate-500/20 text-slate-300'];
  const exp = RESOURCE_ROLES.has(user.role) && user.access_expires_at;
  const expired = exp && accessExpired(user);
  return (
    <span className="inline-flex flex-col gap-0.5" data-testid={`user-role-badge-${user.id}`}>
      <span className={`px-2 py-1 rounded text-xs font-medium w-fit ${cls}`}>{label}</span>
      {exp && <span className={`text-[10px] ${expired ? 'text-rose-400 font-semibold' : 'text-slate-400'}`}>{expired ? `scaduto il ${fmt(exp)}` : `scade il ${fmt(exp)}`}</span>}
    </span>
  );
};
