import React, { useEffect, useRef, useState } from 'react';
import { PayPalScriptProvider, PayPalButtons } from '@paypal/react-paypal-js';
import { Check, ShieldCheck, CreditCard, CheckCircle2, MessageCircle, ChevronDown, HelpCircle, Zap } from 'lucide-react';
import { BACKEND_URL } from '../../lib/backend';
import { suggestEmail } from '../../lib/emailTypo';
import { getLmsContent, mergeLmsContent } from '../../data/lmsContent';
import { Reveal, Eyebrow, H2, Cta, GridBg } from '../groupCourse/ui';
import { waLink } from '../groupCourse/copy';
import { PLANS, FAQ } from './copy';
import { goPlans } from './Sections';

const field = 'w-full rounded-xl border border-slate-300 bg-white px-4 py-3.5 text-base text-slate-900 outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/15';
const EMAIL_RE = /^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/;
const CONSENT_VERSION = 'paywall-1.0';
const json = (body) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

// Same PayPal subscription flow as the Lab paywall: /api/lms/pricing plans + /api/lms/paywall/{lead,subscription}.
const useSubscriptionConfig = () => {
  const [cfg, setCfg] = useState({ tiers: [], clientId: '', enabled: true, environment: '' });
  const [copy, setCopy] = useState(() => getLmsContent('it').paywall);
  useEffect(() => {
    fetch(`${BACKEND_URL}/api/lms/pricing`).then((r) => r.json()).then((d) => setCfg({ tiers: d.tiers || [], clientId: d.client_id || '', enabled: d.paywall_enabled !== false, environment: d.environment })).catch(() => {});
    fetch(`${BACKEND_URL}/api/lms/copy`).then((r) => r.json()).then((o) => setCopy(mergeLmsContent(o, 'it').paywall)).catch(() => {});
  }, []);
  return { ...cfg, copy };
};

const Checkout = ({ plan, tier, cfg }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [msg, setMsg] = useState('');
  const [paid, setPaid] = useState(false);
  const clean = email.trim();
  const hint = suggestEmail(clean);
  const valid = EMAIL_RE.test(clean) && consent;
  const { copy } = cfg;
  const fill = (s = '') => s.replace(/\{piano\}/g, tier?.label || plan.label).replace(/\{email\}/g, clean).replace(/\{N\}/g, '');

  const saveLead = async () => {
    setMsg('');
    const r = await fetch(`${BACKEND_URL}/api/lms/paywall/lead`, json({ email: clean, name: name.trim() || null, card_id: 'abbonamento-page', tier_id: tier.id, plan_id: tier.plan_id, consent_privacy: consent, consent_version: CONSENT_VERSION, consent_text: copy.consent }));
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || 'Salvataggio contatto non riuscito');
  };
  const saveSubscription = (subscriptionID) => fetch(`${BACKEND_URL}/api/lms/paywall/subscription`, json({ subscription_id: subscriptionID, plan_id: tier.plan_id, tier_id: tier.id, email: clean, name: name.trim() || null }));

  if (paid) {
    return (
      <div className="py-4 text-center" data-testid="sub-checkout-success">
        <span className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-blue-600 shadow-lg shadow-blue-600/30"><CheckCircle2 className="h-9 w-9 text-white" /></span>
        <h3 className="text-2xl font-black text-slate-900">{copy.success?.header}</h3>
        <p className="mt-3 whitespace-pre-line leading-relaxed text-slate-600">{fill(copy.success?.body)}</p>
      </div>
    );
  }
  return (
    <div data-testid="sub-checkout">
      <p className="mb-4 text-sm text-slate-600">Piano scelto: <b className="text-slate-900" data-testid="sub-checkout-plan">{plan.label} · {plan.price} {plan.period}</b></p>
      {cfg.environment === 'sandbox' && <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800" data-testid="sub-sandbox-badge">Modalità di prova (Sandbox): nessun addebito reale.</p>}
      <div className="space-y-3">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Il tuo nome (facoltativo)" maxLength={120} autoComplete="name" className={field} data-testid="sub-name-input" />
        <input type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="La tua email" maxLength={180} autoComplete="email" autoCapitalize="none" spellCheck={false} className={field} data-testid="sub-email-input" />
        {hint && <button type="button" onClick={() => setEmail(hint)} className="text-left text-sm font-medium text-blue-700 underline underline-offset-4" data-testid="sub-email-suggestion">Intendevi {hint}? Tocca per correggere</button>}
        <label className="flex cursor-pointer select-none items-start gap-2.5" data-testid="sub-consent-label">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-blue-600" data-testid="sub-consent-checkbox" />
          <span className="text-xs leading-relaxed text-slate-500">Acconsento al trattamento dei miei dati personali secondo l'<a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-blue-700 underline underline-offset-2">Informativa sulla Privacy</a>.</span>
        </label>
      </div>
      {!valid && <p className="mt-4 flex items-center gap-1.5 text-xs text-slate-500" data-testid="sub-gate-hint"><ShieldCheck className="h-3.5 w-3.5" />{copy.gateHint}</p>}
      {msg && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800" data-testid="sub-pay-notice">{msg}</p>}
      <div className={`mt-4 min-h-[52px] transition-opacity ${valid ? '' : 'opacity-60'}`} data-testid="sub-paypal">
        {cfg.clientId && tier?.plan_id ? (
          <PayPalScriptProvider options={{ 'client-id': cfg.clientId, vault: true, intent: 'subscription', locale: 'it_IT' }}>
            <PayPalButtons
              style={{ layout: 'vertical', shape: 'rect', label: 'subscribe', height: 48 }}
              disabled={!valid}
              forceReRender={[tier.plan_id, valid]}
              createSubscription={async (data, actions) => { await saveLead(); return actions.subscription.create({ plan_id: tier.plan_id }); }}
              onApprove={async (data) => { try { await saveSubscription(data.subscriptionID); } catch { /* lead saved */ } setPaid(true); }}
              onCancel={() => setMsg(copy.cancel)}
              onError={() => setMsg(copy.error)}
            />
          </PayPalScriptProvider>
        ) : <p className="text-xs text-slate-500">Caricamento del metodo di pagamento…</p>}
      </div>
    </div>
  );
};

export const Plans = () => {
  const cfg = useSubscriptionConfig();
  const [chosen, setChosen] = useState(null);
  const panel = useRef(null);
  const choose = (id) => { setChosen(id); setTimeout(() => panel.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60); };
  const plan = PLANS.find((p) => p.id === chosen);
  return (
    <section id="sub-plans" className="relative scroll-mt-20 overflow-hidden bg-gradient-to-br from-blue-600 to-blue-800 py-20 lg:py-28" data-testid="sub-plans">
      <GridBg opacity={0.1} color="255,255,255" size={48} />
      <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-cyan-400/20 blur-3xl" />
      <div className="absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-blue-300/20 blur-3xl" />
      <div className="relative z-10 mx-auto max-w-5xl px-6 lg:px-8">
        <Reveal className="mb-12 text-center"><Eyebrow light icon={Zap}>Attiva ora</Eyebrow><H2 light className="mt-5">Scegli il tuo passo.</H2></Reveal>
        {!cfg.enabled ? (
          <div className="mx-auto max-w-xl rounded-3xl bg-white p-8 text-center" data-testid="sub-disabled"><p className="font-bold text-slate-900">{cfg.copy.disabledHeader}</p><p className="mt-2 text-slate-600">{cfg.copy.disabledBody}</p></div>
        ) : (
          <div className="grid items-stretch gap-6 md:grid-cols-2">
            {PLANS.map((p, i) => {
              const hot = p.id === 'annual';
              const active = chosen === p.id;
              return (
                <Reveal key={p.id} from="scale" delay={i * 140}>
                  <div className={`relative flex h-full flex-col rounded-3xl bg-white p-8 transition-[transform,box-shadow] duration-300 hover:-translate-y-1.5 ${hot ? 'gc-glow ring-4 ring-cyan-300/60' : 'shadow-xl'} ${active ? 'ring-4 ring-blue-300' : ''}`} data-testid={`sub-plan-${p.id}`}>
                    {p.badge && <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gradient-to-r from-blue-600 to-blue-700 px-4 py-1.5 text-[11px] font-bold tracking-wider text-white shadow-lg" data-testid="sub-plan-badge">{p.badge}</span>}
                    <p className="text-xs font-bold uppercase tracking-[0.25em] text-blue-600">{p.label}</p>
                    <p className="mt-3 flex items-baseline gap-1"><span className="bg-gradient-to-r from-blue-700 via-blue-600 to-blue-500 bg-clip-text text-6xl font-black tracking-tight text-transparent">{p.price}</span><span className="text-lg font-semibold text-slate-500">{p.period}</span></p>
                    <p className="mt-2 min-h-[1.5rem] text-sm italic text-slate-500">{p.note}</p>
                    <ul className="mb-8 mt-5 flex-1 space-y-3">{p.perks.map((k) => <li key={k} className="flex items-start gap-3 text-slate-700"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600"><Check className="h-3 w-3 text-white" /></span>{k}</li>)}</ul>
                    <Cta onClick={() => choose(p.id)} testid={`sub-plan-${p.id}-cta`} className="w-full">{p.cta}</Cta>
                  </div>
                </Reveal>
              );
            })}
          </div>
        )}
        {plan && (
          <div ref={panel} className="gc-reveal gc-in mx-auto mt-8 max-w-xl rounded-3xl bg-white p-7 shadow-2xl sm:p-9" data-testid="sub-checkout-panel">
            <Checkout key={plan.id} plan={plan} tier={cfg.tiers.find((t) => t.id === plan.id)} cfg={cfg} />
          </div>
        )}
        <Reveal delay={200}><p className="mt-8 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-sm text-blue-50"><CreditCard className="h-4 w-4" /> Pagamento sicuro con carta o PayPal. Attivazione immediata. Disdici quando vuoi, nessun vincolo.</p></Reveal>
      </div>
    </section>
  );
};

export const Faq = () => {
  const [open, setOpen] = useState(0);
  return (
    <section className="bg-white py-20 lg:py-28" data-testid="sub-faq">
      <div className="mx-auto max-w-4xl px-6 lg:px-8">
        <Reveal className="mb-14 text-center"><Eyebrow icon={HelpCircle}>FAQ</Eyebrow><H2 className="mt-5">Domande frequenti</H2></Reveal>
        <div className="space-y-4">
          {FAQ.map(([q, a], i) => {
            const isOpen = open === i;
            return (
              <Reveal key={q} delay={i * 70}>
                <div className={`overflow-hidden rounded-2xl border bg-white transition-[border-color,box-shadow] duration-300 hover:border-blue-300 ${isOpen ? 'border-blue-400 shadow-lg shadow-blue-500/10' : 'border-slate-200'}`}>
                  <button type="button" onClick={() => setOpen(isOpen ? -1 : i)} aria-expanded={isOpen} className="flex w-full items-center justify-between gap-6 px-6 py-5 text-left sm:px-7 sm:py-6" data-testid={`sub-faq-${i}`}>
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
  <section className="relative overflow-hidden bg-slate-950 py-24 text-center lg:py-32" data-testid="sub-closing">
    <div className="pointer-events-none absolute inset-0" style={{ backgroundImage: 'linear-gradient(rgba(34,211,238,0.04) 1px, transparent 1px)', backgroundSize: '100% 4px' }} />
    <div className="absolute -top-32 -right-32 h-96 w-96 rounded-full bg-blue-500/20 blur-3xl" />
    <div className="absolute -bottom-32 -left-32 h-96 w-96 rounded-full bg-cyan-500/10 blur-3xl" />
    <div className="relative z-10 mx-auto max-w-3xl px-6">
      <Reveal><H2 light>La voce che vuoi non arriva da sola. <span className="text-cyan-300">Si allena.</span></H2></Reveal>
      <Reveal delay={120}><p className="mt-6 text-lg leading-relaxed text-slate-300 md:text-xl">Puoi continuare a sperare che la pronuncia migliori da sé. Oppure puoi iniziare ad allenarla, oggi, con il metodo che insegno all'università, a meno di un caffè alla settimana.</p></Reveal>
      <Reveal delay={240} className="mt-10"><Cta onClick={goPlans} testid="sub-final-cta" className="w-full py-5 text-lg sm:w-auto">Attiva il tuo accesso</Cta></Reveal>
      <Reveal delay={320}>
        <a href={waLink("Ciao! Ho una domanda sull'abbonamento al Portale Vocal Fitness.")} target="_blank" rel="noreferrer" className="mt-7 inline-flex items-center gap-2 text-sm text-slate-400 transition-colors hover:text-white" data-testid="sub-question-whatsapp">
          <MessageCircle className="h-4 w-4" /> Hai domande? Scrivici su WhatsApp: +39 351 576 5749
        </a>
      </Reveal>
    </div>
  </section>
);
