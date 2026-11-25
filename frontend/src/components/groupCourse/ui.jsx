import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';

export const goOffer = () => document.getElementById('gc-offer')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

const IO_OPTS = { threshold: 0.12, rootMargin: "0px 0px -60px 0px" };
export const useInView = () => {
  const ref = useRef(null);
  const [v, setV] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const obs = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setV(true); obs.disconnect(); }
    }, IO_OPTS);
    obs.observe(node);
    return () => obs.disconnect();
  }, []);
  return [ref, v];
};

export const Reveal = ({ children, delay = 0, from = 'up', className = '', as: Tag = 'div', ...rest }) => {
  const [ref, v] = useInView();
  return (
    <Tag ref={ref} className={`gc-reveal gc-from-${from} ${v ? 'gc-in' : ''} ${className}`} style={{ transitionDelay: `${delay}ms` }} {...rest}>
      {children}
    </Tag>
  );
};

export const Eyebrow = ({ children, light, icon: Icon }) => (
  <div className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 border ${light ? 'bg-white/10 border-white/25' : 'bg-blue-50 border-blue-100'}`}>
    {Icon && <Icon className={`h-3.5 w-3.5 ${light ? 'text-blue-100' : 'text-blue-600'}`} />}
    <p className={`text-xs uppercase tracking-[0.25em] font-semibold ${light ? 'text-blue-50' : 'text-blue-600'}`}>{children}</p>
  </div>
);

export const H2 = ({ children, light, className = '' }) => (
  <h2 className={`text-3xl md:text-4xl lg:text-5xl font-black leading-tight tracking-tight ${light ? 'text-white' : 'text-slate-900'} ${className}`}>{children}</h2>
);

export const Grad = ({ children }) => (
  <span className="bg-gradient-to-r from-blue-700 via-blue-600 to-blue-500 bg-clip-text text-transparent">{children}</span>
);

export const Cta = ({ children, testid, onClick = goOffer, className = '' }) => (
  <button type="button" onClick={onClick} data-testid={testid}
    className={`gc-cta group inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 px-8 py-4 text-base font-bold text-white shadow-xl shadow-blue-600/30 transition-[transform,box-shadow,background-color] duration-300 hover:scale-[1.03] hover:shadow-blue-500/50 hover:from-blue-700 hover:to-blue-800 active:scale-[0.99] ${className}`}>
    <span className="gc-cta-sheen" aria-hidden="true" />
    <span className="relative">{children}</span>
    <ArrowRight className="relative h-5 w-5 transition-transform group-hover:translate-x-1" />
  </button>
);

export const GridBg = ({ opacity = 0.05, color = '37,99,235', size = 64 }) => (
  <div className="pointer-events-none absolute inset-0" style={{
    opacity,
    backgroundImage: `linear-gradient(to right, rgba(${color},0.5) 1px, transparent 1px), linear-gradient(to bottom, rgba(${color},0.5) 1px, transparent 1px)`,
    backgroundSize: `${size}px ${size}px`,
  }} />
);

export const WaveBars = ({ className = 'text-blue-600' }) => (
  <span className={`inline-flex items-center gap-[2px] ${className}`} aria-hidden="true">
    {[3, 4, 5, 3].map((h, i) => <span key={i} className={`gc-wave h-${h}`} style={{ animationDelay: `${i * 0.15}s` }} />)}
  </span>
);

export const GC_CSS = `
.gc-reveal{opacity:0;transition:opacity .8s ease,transform .9s cubic-bezier(.22,.61,.36,1);will-change:transform,opacity}
.gc-from-up{transform:translateY(44px)}.gc-from-left{transform:translateX(-56px)}.gc-from-right{transform:translateX(56px)}.gc-from-scale{transform:scale(.92)}
.gc-in{opacity:1;transform:none}
@keyframes gc-wave{0%,100%{transform:scaleY(.4)}50%{transform:scaleY(1)}}
.gc-wave{display:inline-block;width:4px;margin:0 2px;background:currentColor;border-radius:2px;animation:gc-wave 1.4s ease-in-out infinite}
@keyframes gc-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-14px)}}.gc-float{animation:gc-float 6s ease-in-out infinite}
@keyframes gc-gradient{0%,100%{background-position:0% 50%}50%{background-position:100% 50%}}.gc-gradient{background-size:200% 200%;animation:gc-gradient 10s ease infinite}
@keyframes gc-glow{0%,100%{box-shadow:0 0 30px rgba(37,99,235,.25)}50%{box-shadow:0 0 56px rgba(37,99,235,.5)}}.gc-glow{animation:gc-glow 3.5s ease-in-out infinite}
@keyframes gc-sheen{0%{transform:translateX(-120%) skewX(-18deg)}60%,100%{transform:translateX(320%) skewX(-18deg)}}
.gc-cta{position:relative;overflow:hidden}.gc-cta-sheen{position:absolute;top:0;left:0;width:35%;height:100%;background:linear-gradient(110deg,transparent,rgba(255,255,255,.35),transparent);animation:gc-sheen 3.2s ease-in-out infinite}
.gc-lift{transition:transform .4s ease,box-shadow .4s ease,border-color .4s ease}.gc-lift:hover{transform:translateY(-6px);box-shadow:0 24px 48px rgba(15,23,42,.10)}
.gc-portrait{transition:transform .7s cubic-bezier(.22,.61,.36,1),box-shadow .5s ease;box-shadow:0 22px 56px -8px rgba(37,99,235,.28),0 0 0 1px rgba(37,99,235,.12)}
.gc-portrait:hover{transform:translateY(-6px);box-shadow:0 30px 70px -12px rgba(37,99,235,.45),0 0 0 2px rgba(37,99,235,.35)}
.gc-portrait img{transition:transform 1.1s cubic-bezier(.22,.61,.36,1)}.gc-portrait:hover img{transform:scale(1.06)}
@media (prefers-reduced-motion:reduce){.gc-reveal{opacity:1;transform:none;transition:none}.gc-float,.gc-gradient,.gc-glow,.gc-wave,.gc-cta-sheen{animation:none}}
`;
