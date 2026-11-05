import { useEffect, useState } from 'react';

const cache = new Map();
// True when the URL answers with real audio bytes; cached per session.
const reachable = (url) => {
  if (!cache.has(url)) {
    cache.set(url, fetch(url, { headers: { Range: 'bytes=0-1023' } })
      .then(async (r) => r.ok && (await r.arrayBuffer()).byteLength > 0 && !/text\/html|json/.test(r.headers.get('content-type') || ''))
      .catch(() => false));
  }
  return cache.get(url);
};

// Reference clips without empty / missing / unreachable entries: bad slots simply disappear.
export const useReachableClips = (clips) => {
  const [ok, setOk] = useState([]);
  const key = JSON.stringify(clips.filter((c) => c.url && String(c.url).trim()));
  useEffect(() => {
    let live = true;
    const valid = JSON.parse(key);
    Promise.all(valid.map((c) => reachable(c.url))).then((res) => { if (live) setOk(valid.filter((_, i) => res[i])); });
    return () => { live = false; };
  }, [key]);
  return ok;
};
