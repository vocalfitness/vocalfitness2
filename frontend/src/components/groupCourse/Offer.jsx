import React, { useState } from 'react';
import { Lock, CreditCard, Landmark, MessageCircle, ChevronDown } from 'lucide-react';
import { suggestEmail } from '../../lib/emailTypo';
import { PRICE, FULL_PRICE, FAQ, waLink } from './copy';
import { SERIF, H2, Cta, Kicker } from './Sections';

const WA_TRANSFER = 'Ciao! Vorrei pagare il corso di gruppo Speak Right 101 (€189) con bonifico.';
const field = 'w-full rounded-xl border border-[#E4D6C3] bg-white px-4 py-3 text-base text-[#1E1A16] outline-none transition-colors focus:border-[#B4471F]';

export const Offer = ({ payment }) => {
  const [data, setData] = useState({ name: '', email: '' });
  const hint = suggestEmail(data.email);
  const ready = data.name.trim().length >= 2 && /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(data.email.trim());
  return (
    <section id="gc-offer" className="scroll-mt-6 bg-[#F1E6D6] py-20" data-testid="gc-offer">
      <div className="mx-auto max-w-3xl px-6 text-center">
        <Kicker><Lock className="mr-1 inline h-3.5 w-3.5 -translate-y-px" /> Offerta riservata ai follower</Kicker>
        <H2>Il tuo prezzo, perché mi segui.</H2>
      </div>
      <div className="mx-auto mt-10 max-w-xl px-6">
        <div className="rounded-[2rem] border-2 border-[#B4471F] bg-[#FBF6EE] p-8 shadow-[0_30px_60px_-30px_rgba(30,26,22,0.45)]" data-testid="gc-price-box">
          <p className="text-sm text-[#7A6E62]">Prezzo pieno del corso: <s data-testid="gc-full-price">€{FULL_PRICE}</s></p>
          <p className="mt-1 text-[#1E1A16]"><span className="text-sm font-bold uppercase tracking-widest text-[#B4471F]">Il tuo prezzo social</span></p>
          <p className="text-7xl leading-none text-[#1E1A16]" style={SERIF} data-testid="gc-price">€{PRICE}</p>
          <p className="mt-3 text-sm italic text-[#5A5047]">Risparmi €{FULL_PRICE - PRICE}. Riservato a chi mi segue su Instagram, Facebook e TikTok.</p>
          <p className="mt-5 border-t border-[#E4D6C3] pt-5 text-sm leading-relaxed text-[#3A332C]"><b>Cosa paghi una volta sola, cosa ottieni:</b> 12 lezioni dal vivo con me, le registrazioni da rivedere, accesso completo al portale, certificato, diagnostica gratuita.</p>

          <div className="mt-6 space-y-3 text-left">
            <input value={data.name} onChange={(e) => setData({ ...data, name: e.target.value })} placeholder="Nome e cognome" autoComplete="name" className={field} data-testid="gc-name-input" />
            <input type="email" inputMode="email" value={data.email} onChange={(e) => setData({ ...data, email: e.target.value })} placeholder="La tua email (qui ricevi l'accesso)" autoComplete="email" autoCapitalize="none" spellCheck={false} className={field} data-testid="gc-email-input" />
            {hint && <button type="button" onClick={() => setData({ ...data, email: hint })} className="text-left text-sm text-[#B4471F] underline underline-offset-4" data-testid="gc-email-suggestion">Intendevi {hint}? Tocca per correggere</button>}
          </div>
          <div className="mt-5" data-testid="gc-pay-area">{payment({ ...data, ready })}</div>
          <p className="mt-3 flex items-center justify-center gap-2 text-sm text-[#3A332C]"><CreditCard className="h-4 w-4 text-[#B4471F]" /> Carta di credito/debito o PayPal. <b>Accesso immediato.</b></p>

          <a href={waLink(WA_TRANSFER)} target="_blank" rel="noreferrer" className="mt-6 flex items-center justify-center gap-2 rounded-xl border border-[#25D366]/50 bg-[#25D366]/10 px-4 py-3 text-sm font-semibold text-[#1E1A16] transition-colors hover:bg-[#25D366]/20" data-testid="gc-transfer-whatsapp">
            <Landmark className="h-4 w-4" /> Preferisci il bonifico? Scrivici su WhatsApp
          </a>
          <p className="mt-2 text-center text-xs text-[#7A6E62]">Ti mandiamo i dati per il pagamento. Accesso entro 24h dalla ricezione.</p>
          <p className="mt-5 text-center text-xs text-[#7A6E62]">Pagamento sicuro. Prima di iniziare, valutazione diagnostica gratuita senza impegno.</p>
        </div>
      </div>
    </section>
  );
};

export const Faq = () => {
  const [open, setOpen] = useState(0);
  return (
    <section className="mx-auto max-w-3xl px-6 py-20" data-testid="gc-faq">
      <H2>Domande frequenti</H2>
      <div className="mt-8 divide-y divide-[#E4D6C3] rounded-2xl border border-[#E4D6C3] bg-white/70">
        {FAQ.map(([q, a], i) => (
          <div key={q}>
            <button onClick={() => setOpen(open === i ? -1 : i)} className="flex w-full items-center justify-between gap-4 p-5 text-left font-bold text-[#1E1A16]" data-testid={`gc-faq-${i}`}>
              {q} <ChevronDown className={`h-5 w-5 shrink-0 text-[#B4471F] transition-transform ${open === i ? 'rotate-180' : ''}`} />
            </button>
            {open === i && <p className="px-5 pb-5 text-base leading-relaxed text-[#3A332C]">{a}</p>}
          </div>
        ))}
      </div>
    </section>
  );
};

export const Closing = () => (
  <section className="bg-[#1E1A16] py-24 text-center text-[#FBF6EE]" data-testid="gc-closing">
    <div className="mx-auto max-w-3xl px-6">
      <H2 light>Tra sei mesi, come vuoi suonare?</H2>
      <p className="mt-6 text-lg leading-relaxed text-[#E9DFD2]">Puoi continuare a "cavartela" in inglese. Oppure, in 12 lezioni, puoi finalmente capire la meccanica dei suoni e allenarla, con il metodo che insegno all'università, a un prezzo che ho riservato solo a chi mi segue.</p>
      <div className="mt-10"><Cta testid="gc-final-cta">Prendi il tuo posto a €{PRICE}</Cta></div>
      <a href={waLink('Ciao! Ho una domanda sul corso di gruppo Speak Right 101.')} target="_blank" rel="noreferrer" className="mt-6 inline-flex items-center gap-2 text-sm text-[#BFB3A4] hover:text-white" data-testid="gc-question-whatsapp">
        <MessageCircle className="h-4 w-4" /> Hai dubbi? Scrivici su WhatsApp: +39 351 576 5749
      </a>
    </div>
  </section>
);
