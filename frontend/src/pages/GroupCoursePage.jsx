import React, { useEffect } from 'react';
import Footer from '../components/Footer';
import { Hero, Problem, Method, Includes, Audience, Teacher, Testimonials, Comparison } from '../components/groupCourse/Sections';
import { Offer, Faq, Closing } from '../components/groupCourse/Offer';

const CSS = '@keyframes gc-rise{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}.gc-rise{animation:gc-rise .7s cubic-bezier(.2,.8,.2,1) both}@media (prefers-reduced-motion:reduce){.gc-rise{animation:none}}';

// Payment buttons arrive in step B; until then the box shows a neutral placeholder.
const PaymentPlaceholder = ({ ready }) => (
  <button disabled className="w-full rounded-full bg-[#B4471F] py-4 text-base font-bold text-white opacity-50" data-testid="gc-pay-placeholder">
    {ready ? 'Iscriviti ora a €189' : 'Inserisci nome ed email per iscriverti'}
  </button>
);

export default function GroupCoursePage() {
  useEffect(() => {
    document.title = 'Speak Right 101 · Corso di gruppo — Vocal Fitness®';
    const m = document.createElement('meta');
    m.name = 'robots'; m.content = 'noindex';
    document.head.appendChild(m);
    return () => m.remove();
  }, []);
  return (
    <main className="min-h-screen bg-[#FBF6EE]" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }} data-testid="group-course-page">
      <style>{CSS}</style>
      <Hero />
      <Problem />
      <Method />
      <Includes />
      <Audience />
      <Teacher />
      <Testimonials />
      <Comparison />
      <Offer payment={(p) => <PaymentPlaceholder {...p} />} />
      <Faq />
      <Closing />
      <Footer />
    </main>
  );
}
