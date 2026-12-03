import React, { useEffect, useRef } from 'react';
import { Camera, CameraOff, Loader2 } from 'lucide-react';
import { isInAppBrowser } from '../../hooks/useMirrorCamera';

const MESSAGES = {
  denied: "Hai negato l'accesso alla telecamera. Per usare lo specchio consentilo dalle impostazioni del browser (icona accanto all'indirizzo) e riprova, oppure prosegui senza.",
  nocamera: 'Non troviamo una telecamera su questo dispositivo. Puoi proseguire il test senza specchio.',
  busy: "La telecamera è già in uso da un'altra app. Chiudila e riprova, oppure prosegui senza.",
  unsupported: 'Questo browser non permette di usare la telecamera. Apri il test in Chrome o Safari, oppure prosegui senza.',
  error: 'Non riusciamo ad accendere la telecamera. Riprova, oppure prosegui senza.',
};
export const IN_APP_HINT = "Stai usando il browser interno di un'app (es. Instagram o Facebook), che spesso blocca la telecamera. Per lo specchio apri il link in Safari o Chrome: menu ⋯ → \"Apri nel browser\".";

// Live mirror. The <video> only displays the local stream — nothing is captured or sent.
export const MirrorVideo = ({ stream, className = '' }) => {
  const ref = useRef(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return undefined;
    v.srcObject = stream || null;
    const resume = () => { if (stream && v.paused) v.play().catch(() => {}); };
    if (stream) resume();
    v.addEventListener('pause', resume);
    return () => v.removeEventListener('pause', resume);
  }, [stream]);
  return (
    <video ref={ref} autoPlay playsInline muted disablePictureInPicture data-testid="lt-mirror-video"
      className={`w-full h-full object-cover ${className}`} style={{ transform: 'scaleX(-1)' }} />
  );
};

export const MirrorStatus = ({ status, compact = false }) => {
  if (status === 'starting') {
    return <div className="flex flex-col items-center gap-2 text-cyan-300/80" data-testid="lt-mirror-starting"><Loader2 size={compact ? 22 : 36} className="animate-spin" /><span className="text-[11px] uppercase tracking-widest font-bold">Accensione…</span></div>;
  }
  const msg = MESSAGES[status];
  return (
    <div className="flex flex-col items-center gap-3 text-slate-400 px-5 text-center" data-testid={`lt-mirror-status-${status}`}>
      {msg ? <CameraOff size={compact ? 22 : 40} className="text-orange-400/80" /> : <CameraOff size={compact ? 22 : 44} />}
      {msg ? <p className="text-xs leading-relaxed text-slate-300 max-w-xs">{msg}</p>
        : <span className="text-[11px] uppercase tracking-widest font-bold">Telecamera spenta</span>}
      {msg && isInAppBrowser() && <p className="text-[11px] leading-relaxed text-orange-300 max-w-xs" data-testid="lt-mirror-inapp-hint">{IN_APP_HINT}</p>}
    </div>
  );
};

// Small mirror shown while the student pronounces the phonemes.
export const MirrorPip = ({ camera }) => (
  <div className="mx-auto w-full max-w-[200px] md:max-w-none md:w-64 shrink-0" data-testid="lt-mirror-pip">
    <div className="relative aspect-[4/3] rounded-xl overflow-hidden border border-cyan-500/30 bg-slate-900/60 flex items-center justify-center">
      {camera.status === 'on' ? <MirrorVideo stream={camera.stream} /> : <MirrorStatus status={camera.status} compact />}
    </div>
    {camera.status !== 'on' && camera.status !== 'starting' && (
      <button onClick={camera.start} data-testid="lt-mirror-pip-enable"
        className="mt-2 inline-flex items-center gap-2 text-[11px] uppercase tracking-widest font-bold text-cyan-300 hover:text-orange-300 transition-colors">
        <Camera size={13} /> Accendi lo specchio
      </button>
    )}
  </div>
);
