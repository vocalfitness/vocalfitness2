import { useEffect, useState } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import BACKEND_URL, { authHeaders } from './backend';

const cache = new Map();
const load = (token) => {
  if (!cache.has(token)) {
    cache.set(token, axios.get(`${BACKEND_URL}/api/resources/access`, { headers: authHeaders() })
      .then((r) => r.data).catch(() => { cache.delete(token); return {}; }));
  }
  return cache.get(token);
};

/** Registry access map for the current user ({resourceId: bool}); null while loading. Server decides — this only drives the UI. */
export const useResourceAccess = () => {
  const { token, loading } = useAuth();
  const [map, setMap] = useState(null);
  useEffect(() => {
    if (loading) return undefined;
    let on = true;
    setMap(null);
    load(token || 'anon').then((m) => on && setMap(m));
    return () => { on = false; };
  }, [token, loading]);
  return map;
};

export const cardOpen = (access, cardId) => Boolean(access && (access[`card-${cardId}`] ?? access.library));
