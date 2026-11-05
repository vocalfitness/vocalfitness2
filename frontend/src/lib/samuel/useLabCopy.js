import { useEffect, useState } from 'react';
import { getLmsContent, mergeLmsContent } from '../../data/lmsContent';

let pending = null;
const load = () => pending || (pending = fetch(`${process.env.REACT_APP_BACKEND_URL}/api/lms/copy`)
  .then((r) => (r.ok ? r.json() : {})).catch(() => ({}))
  .then((o) => mergeLmsContent(o, 'it').lab));

// Lab microcopy from the editable content store (defaults until the override resolves).
export const useLabCopy = () => {
  const [copy, setCopy] = useState(() => getLmsContent('it').lab);
  useEffect(() => { let on = true; load().then((c) => on && setCopy(c)); return () => { on = false; }; }, []);
  return copy;
};
