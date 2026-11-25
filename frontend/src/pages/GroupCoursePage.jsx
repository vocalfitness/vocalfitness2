import React, { useEffect, useState } from 'react';
import Footer from '../components/Footer';
import { Hero, Problem, Method, Includes, Audience, Teacher, Testimonials, Comparison } from '../components/groupCourse/Sections';
import { Offer, Faq, Closing } from '../components/groupCourse/Offer';
import { GC_CSS, Cta } from '../components/groupCourse/ui';
import { PRICE } from '../components/groupCourse/copy';

const LogoBar = () => (
  <header className="fixed inset-x-0 top-0 z-50 border-b border-slate-100/60 bg-white/85 backdrop-blur-md" data-testid="gc-logo-bar">
    <div className="mx-auto flex h-16 max-w-7xl items-center px-4 sm:px-6 lg:px-8">
      <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Torna in cima"
        className="inline-block bg-gradient-to-r from-blue-700 via-blue-600 to-blue-500 bg-clip-text text-2xl font-black tracking-tight text-transparent transition-transform duration-300 hover:scale-105" data-testid="gc-logo-top">
        VocalFitness
      </button>
    </div>
  </header>
);

const MobileBar = () => {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const offer = document.getElementById('gc-offer');
    let offerVisible = false;
    const obs = new IntersectionObserver(([e]) => { offerVisible = e.isIntersecting; update(); });
    const update = () => setShow(window.scrollY > 650 && !offerVisible);
    if (offer) obs.observe(offer);
    window.addEventListener('scroll', update, { passive: true });
    return () => { obs.disconnect(); window.removeEventListener('scroll', update); };
  }, []);
  return (
    <div className={`fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/90 p-3 backdrop-blur-xl transition-transform duration-500 md:hidden ${show ? 'translate-y-0' : 'translate-y-full'}`} data-testid="gc-mobile-bar">
      <Cta testid="gc-mobile-cta" className="w-full">Accedi al corso a €{PRICE}</Cta>
    </div>
  );
};

export default function GroupCoursePage() {
  useEffect(() => {
    document.title = 'Speak Right 101 · Corso di gruppo — Vocal Fitness®';
    let m = document.head.querySelector('meta[name="robots"]');
    const prev = m?.getAttribute('content');
    if (!m) { m = document.createElement('meta'); m.name = 'robots'; document.head.appendChild(m); }
    m.setAttribute('content', 'noindex, nofollow');
    window.scrollTo(0, 0);
    return () => { if (prev) m.setAttribute('content', prev); else m.remove(); };
  }, []);
  return (
    <div className="min-h-screen overflow-x-hidden bg-white text-slate-900" data-testid="group-course-page">
      <style>{GC_CSS}</style>
      <LogoBar />
      <Hero />
      <Problem />
      <Method />
      <Includes />
      <Audience />
      <Teacher />
      <Testimonials />
      <Comparison />
      <Offer />
      <Faq />
      <Closing />
      <Footer />
      <MobileBar />
    </div>
  );
}
