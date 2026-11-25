import React, { useRef, useState } from 'react';
import { Lock, CreditCard, Landmark, MessageCircle, ChevronDown, HelpCircle, ShieldCheck, ArrowRight } from 'lucide-react';
import { suggestEmail } from '../../lib/emailTypo';
import { PRICE, FULL_PRICE, FAQ, waLink } from './copy';
import { Reveal, Eyebrow, H2, Cta, GridBg } from './ui';
import { Checkout, Success } from './Checkout';

const WA_TRANSFER = 'Ciao! Vorrei pagare il corso di gruppo Speak Right 101 (€189) con bonifico.';
const field = 'w-full rounded-xl border border-slate-300 bg-white px-4 py-3.5 text-base text-slate-900 outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/15 disabled:bg-slate-50 disabled:text-slate-500';
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;

export const Offer = () => {
  const [data, setData] = useState({ name: '', email: '' });
  const [msg, setMsg] = useState('');
  const [buyer, setBuyer] = useState(null);
  const [result, setResult] = useState(null);
  const nameRef = useRef(null);
  const emailRef = useRef(null);
  const hint = suggestEmail(data.email);
  const set = (k) => (e) => { setData({ ...data, [k]: e.target.value }); setMsg(''); };
  const pay = () => {
    if (data.name.trim().length < 2) { setMsg('Inserisci nome e cognome per continuare.'); nameRef.current?.focus(); return; }
    if (!EMAIL_RE.test(data.email.trim())) { setMsg("Inserisci un'email valida: lì ricevi l'accesso."); emailRef.current?.focus(); return; }
    setBuyer({ name: data.name.trim(), email: data.email.trim().toLowerCase() });
  };
  return (
    <section id="gc-offer" className="relative scroll-mt-20 overflow-hidden bg-gradient-to-br from-blue-600 to-blue-800 py-20 lg:py-28" data-testid="gc-offer">
      <GridBg opacity={0.1} color="255,255,255" size={48} />
      <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-cyan-400/20 blur-3xl" />
      <div className="absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-blue-300/20 blur-3xl" />
      <div className="relative z-10 mx-auto max-w-6xl px-6 lg:px-8">
        <Reveal className="mx-auto mb-12 max-w-3xl text-center">
          <Eyebrow light icon={Lock}>Offerta riservata ai follower</Eyebrow>
          <H2 light className="mt-5">Il tuo prezzo, perché mi segui.</H2>
        </Reveal>
        <Reveal from="scale" delay={120} className="mx-auto max-w-xl">
          <div className="gc-glow rounded-3xl bg-white p-7 sm:p-9" data-testid="gc-price-box">
            <div className="flex items-end justify-between gap-4 border-b border-slate-100 pb-6">
              <div>
                <p className="text-sm text-slate-500">Prezzo pieno del corso: <s data-testid="gc-full-price">€{FULL_PRICE}</s></p>
                <p className="mt-2 text-xs font-bold uppercase tracking-[0.2em] text-blue-600">Il tuo prezzo social</p>
                <p className="bg-gradient-to-r from-blue-700 via-blue-600 to-blue-500 bg-clip-text text-7xl font-black leading-none tracking-tight text-transparent" data-testid="gc-price">€{PRICE}</p>
              </div>
              <span className="mb-2 shrink-0 rounded-full bg-blue-50 px-3 py-1.5 text-sm font-bold text-blue-700 ring-1 ring-blue-200">−€{FULL_PRICE - PRICE}</span>
            </div>
            <p className="mt-4 text-sm text-slate-500">Risparmi €{FULL_PRICE - PRICE}. Riservato a chi mi segue su Instagram, Facebook e TikTok.</p>
            <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-700"><b className="text-slate-900">Cosa paghi una volta sola, cosa ottieni:</b> 12 lezioni dal vivo con me, le registrazioni da rivedere, accesso completo al portale, certificato, diagnostica gratuita.</p>

            {result ? <Success result={result} /> : (<>
            <div className="mt-6 space-y-3">
              <input ref={nameRef} value={data.name} onChange={set('name')} placeholder="Nome e cognome" disabled={!!buyer} autoComplete="name" className={field} data-testid="gc-name-input" />
              <input ref={emailRef} type="email" inputMode="email" value={data.email} onChange={set('email')} placeholder="La tua email (qui ricevi l'accesso)" disabled={!!buyer} autoComplete="email" autoCapitalize="none" spellCheck={false} className={field} data-testid="gc-email-input" />
              {hint && !buyer && <button type="button" onClick={() => setData({ ...data, email: hint })} className="text-left text-sm font-medium text-blue-700 underline underline-offset-4 hover:text-blue-800" data-testid="gc-email-suggestion">Intendevi {hint}? Tocca per correggere</button>}
            </div>
            {buyer ? <Checkout buyer={buyer} onEdit={() => setBuyer(null)} onDone={setResult} /> : <div className="mt-5">
              <Cta onClick={pay} testid="gc-pay-button" className="w-full py-5 text-lg">Iscriviti ora a €{PRICE}</Cta>
              {msg && <p className="mt-3 text-center text-sm font-medium text-blue-700" role="status" data-testid="gc-pay-message">{msg}</p>}
            </div>}
            <p className="mt-4 flex flex-wrap items-center justify-center gap-x-2 text-sm text-slate-600"><CreditCard className="h-4 w-4 text-blue-600" /> Carta di credito/debito o PayPal. <b className="text-slate-900">Accesso immediato.</b></p>

            <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-[0.2em] text-slate-400"><span className="h-px flex-1 bg-slate-200" />oppure<span className="h-px flex-1 bg-slate-200" /></div>
            <a href={waLink(WA_TRANSFER)} target="_blank" rel="noreferrer" className="group flex items-center justify-center gap-2 rounded-xl border-2 border-slate-200 px-4 py-3.5 text-center text-sm font-semibold text-slate-700 transition-[border-color,background-color,color] duration-300 hover:border-[#25D366] hover:bg-[#25D366]/5 hover:text-slate-900" data-testid="gc-transfer-whatsapp">
              <Landmark className="h-4 w-4 shrink-0 text-[#1DA851]" /> Preferisci il bonifico? Scrivici su WhatsApp <ArrowRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1" />
            </a>
            <p className="mt-2 text-center text-xs text-slate-500">Ti mandiamo i dati per il pagamento. Accesso entro 24h dalla ricezione.</p>
            </>)}
            <p className="mt-6 flex items-center justify-center gap-2 border-t border-slate-100 pt-5 text-center text-xs text-slate-500"><ShieldCheck className="h-4 w-4 shrink-0 text-blue-600" /> Pagamento sicuro. Prima di iniziare, valutazione diagnostica gratuita senza impegno.</p>
          </div>
        </Reveal>
      </div>
    </section>
  );
};

export const Faq = () => {
  const [open, setOpen] = useState(0);
  return (
    <section className="bg-white py-20 lg:py-28" data-testid="gc-faq">
      <div className="mx-auto max-w-4xl px-6 lg:px-8">
        <Reveal className="mb-14 text-center"><Eyebrow icon={HelpCircle}>FAQ</Eyebrow><H2 className="mt-5">Domande frequenti</H2></Reveal>
        <div className="space-y-4">
          {FAQ.map(([q, a], i) => {
            const isOpen = open === i;
            return (
              <Reveal key={q} delay={i * 70}>
                <div className={`overflow-hidden rounded-2xl border bg-white transition-[border-color,box-shadow] duration-300 hover:border-blue-300 ${isOpen ? 'border-blue-400 shadow-lg shadow-blue-500/10' : 'border-slate-200'}`}>
                  <button type="button" onClick={() => setOpen(isOpen ? -1 : i)} aria-expanded={isOpen} className="flex w-full items-center justify-between gap-6 px-6 py-5 text-left sm:px-7 sm:py-6" data-testid={`gc-faq-${i}`}>
                    <h3 className="text-lg font-bold leading-snug text-slate-900 md:text-xl">{q}</h3>
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-[transform,background-color,color] duration-300 ${isOpen ? 'rotate-180 bg-blue-600 text-white' : 'bg-blue-50 text-blue-600'}`}><ChevronDown className="h-5 w-5" /></span>
                  </button>
                  <div className={`grid transition-[grid-template-rows,opacity] duration-500 ease-out ${isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                    <div className="overflow-hidden"><p className="px-6 pb-6 leading-relaxed text-slate-600 sm:px-7 md:text-lg">{a}</p></div>
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export const Closing = () => (
  <section className="relative overflow-hidden bg-slate-950 py-24 text-center lg:py-32" data-testid="gc-closing">
    <div className="pointer-events-none absolute inset-0" style={{ backgroundImage: 'linear-gradient(rgba(34,211,238,0.04) 1px, transparent 1px)', backgroundSize: '100% 4px' }} />
    <div className="absolute -top-32 -right-32 h-96 w-96 rounded-full bg-blue-500/20 blur-3xl" />
    <div className="absolute -bottom-32 -left-32 h-96 w-96 rounded-full bg-cyan-500/10 blur-3xl" />
    <div className="relative z-10 mx-auto max-w-3xl px-6">
      <Reveal><H2 light>Tra sei mesi, come vuoi suonare?</H2></Reveal>
      <Reveal delay={120}><p className="mt-6 text-lg leading-relaxed text-slate-300 md:text-xl">Puoi continuare a "cavartela" in inglese. Oppure, in 12 lezioni, puoi finalmente capire la meccanica dei suoni e allenarla, con il metodo che insegno all'università, a un prezzo che ho riservato solo a chi mi segue.</p></Reveal>
      <Reveal delay={240} className="mt-10"><Cta testid="gc-final-cta" className="w-full py-5 text-lg sm:w-auto">Prendi il tuo posto a €{PRICE}</Cta></Reveal>
      <Reveal delay={320}>
        <a href={waLink('Ciao! Ho una domanda sul corso di gruppo Speak Right 101.')} target="_blank" rel="noreferrer" className="mt-7 inline-flex items-center gap-2 text-sm text-slate-400 transition-colors hover:text-white" data-testid="gc-question-whatsapp">
          <MessageCircle className="h-4 w-4" /> Hai dubbi? Scrivici su WhatsApp: +39 351 576 5749
        </a>
      </Reveal>
    </div>
  </section>
);
