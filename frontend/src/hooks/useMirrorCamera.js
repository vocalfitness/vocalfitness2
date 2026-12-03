import { useCallback, useEffect, useRef, useState } from 'react';

// In-app browsers (Instagram, Facebook, TikTok…) often block the camera.
export const isInAppBrowser = () =>
  typeof navigator !== 'undefined' && /Instagram|FBAN|FBAV|FB_IAB|FBIOS|Messenger|TikTok|musical_ly|Line\//i.test(navigator.userAgent || '');

// Live front-camera mirror. PRIVACY: the stream is only ever attached to a <video>
// on this page — no frame is captured, stored or sent anywhere.
export const useMirrorCamera = () => {
  const [stream, setStream] = useState(null);
  const [status, setStatus] = useState('off'); // off | starting | on | denied | nocamera | busy | unsupported | error
  const streamRef = useRef(null);

  const stop = useCallback(() => {
    if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setStream(null);
    setStatus((s) => (s === 'on' || s === 'starting' ? 'off' : s));
  }, []);

  const start = useCallback(async () => {
    if (streamRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia) { setStatus('unsupported'); return; }
    setStatus('starting');
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = s;
      s.getVideoTracks().forEach((t) => { t.onended = () => { streamRef.current = null; setStream(null); setStatus('off'); }; });
      setStream(s);
      setStatus('on');
    } catch (err) {
      const n = err?.name;
      setStatus(n === 'NotAllowedError' || n === 'SecurityError' ? 'denied'
        : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'nocamera'
          : n === 'NotReadableError' || n === 'AbortError' ? 'busy' : 'error');
    }
  }, []);

  useEffect(() => {
    const off = () => { if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop()); };
    window.addEventListener('pagehide', off);
    return () => { window.removeEventListener('pagehide', off); off(); };
  }, []);

  return { stream, status, start, stop };
};
