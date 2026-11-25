import React, { useEffect, useState } from 'react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { Hero, Problem, Method, Includes, Audience, Teacher, Testimonials, Comparison } from '../components/groupCourse/Sections';
import { Offer, Faq, Closing } from '../components/groupCourse/Offer';
import { GC_CSS, Cta } from '../components/groupCourse/ui';
import { PRICE } from '../components/groupCourse/copy';

// Step B replaces this with the real checkout.
const onPay = () => 'Anteprima: il pagamento verrà attivato nel prossimo passo.';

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
      <Navbar />
      <Hero />
      <Problem />
      <Method />
      <Includes />
      <Audience />
      <Teacher />
      <Testimonials />
      <Comparison />
      <Offer onPay={onPay} />
      <Faq />
      <Closing />
      <Footer />
      <MobileBar />
    </div>
  );
}
