import { useEffect, useRef, useState, useCallback } from 'react';

let apiPromise;
const loadApi = () => {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (!apiPromise) {
    apiPromise = new Promise((resolve) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { if (prev) prev(); resolve(window.YT); };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      document.head.appendChild(s);
    });
  }
  return apiPromise;
};

// YouTube player bound to a [start, end] segment, with a live clock for transcript sync.
export const useYouTubeClip = ({ active, videoId, start = 0, end, onEnded }) => {
  const host = useRef(null);
  const player = useRef(null);
  const endedCb = useRef(onEnded);
  const [time, setTime] = useState(start);
  const [playing, setPlaying] = useState(false);
  endedCb.current = onEnded;

  useEffect(() => {
    if (!active || !host.current) return undefined;
    let cancelled = false;
    loadApi().then((YT) => {
      if (cancelled) return;
      player.current = new YT.Player(host.current, {
        videoId, host: 'https://www.youtube-nocookie.com',
        playerVars: { autoplay: 1, rel: 0, start, ...(end ? { end } : {}), playsinline: 1, modestbranding: 1 },
        events: { onStateChange: (e) => setPlaying(e.data === YT.PlayerState.PLAYING) },
      });
    });
    return () => { cancelled = true; player.current?.destroy?.(); player.current = null; };
  }, [active, videoId, start, end]);

  useEffect(() => {
    if (!playing) return undefined;
    const id = setInterval(() => {
      const t = player.current?.getCurrentTime?.() ?? 0;
      setTime(t);
      if (end && t >= end) {
        player.current.pauseVideo();
        setPlaying(false);
        endedCb.current?.();
      }
    }, 100);
    return () => clearInterval(id);
  }, [playing, end]);

  const replay = useCallback(() => {
    if (!player.current?.seekTo) return false;
    player.current.seekTo(start, true);
    player.current.playVideo();
    setTime(start);
    return true;
  }, [start]);

  return { host, time, playing, replay };
};
