import React, { useEffect } from 'react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { GC_CSS } from '../components/groupCourse/ui';
import { Hero, Problem, Solution, Inside, Audience, VsApps, Teacher } from '../components/subscription/Sections';
import { Plans, Faq, Closing } from '../components/subscription/Plans';

export default function SubscriptionPage() {
  useEffect(() => {
    document.title = 'Abbonamento · Il Portale Vocal Fitness®';
    window.scrollTo(0, 0);
  }, []);
  return (
    <div className="min-h-screen overflow-x-hidden bg-white text-slate-900" data-testid="subscription-page">
      <style>{GC_CSS}</style>
      <Navbar />
      <Hero />
      <Problem />
      <Solution />
      <Inside />
      <Audience />
      <VsApps />
      <Teacher />
      <Plans />
      <Faq />
      <Closing />
      <Footer />
    </div>
  );
}
