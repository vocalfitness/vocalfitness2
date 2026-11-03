# CHANGELOG

### 09/09/2026 · MES Music and English School — Landing pianoforte (FATTO, testing agent 100% ✅)
- Nuova landing one-page premium a `/mes-pianoforte` (standalone, FUORI dal menu del sito). Componente `pages/MesPianoLanding.jsx`, rotta in `App.js`.
- Obiettivo: lead generation corsi di pianoforte per bambini (Legnano, da ottobre 2026).
- Sezioni: hero (immagine cinematografica + Ken Burns + fallback), Percorsi (4-6 gruppo 15€/45min · 6+ individuale 25€/50min), Perché MES (Maestra Licia Luana Morelli), Metodo (Faber + propedeutica), Come si svolgono (lun-gio 16-19), Prezzi + prima lezione gratuita, Open Day, Elementi di fiducia, FAQ accordion, Contatti + form. Sticky CTA mobile, anchor nav one-page, scroll-reveal.
- Art direction: avorio caldo #F7F1E6, blu notte #14213D, teal/petrolio #0E4C4C/#14746F, oro #C9A24B; serif editoriale.
- Backend: `POST /api/mes/lead` (routers/leads_forms.py) → salva in `db.mes_leads` (parent_name, child_name, child_age, phone, email, interest, message, source). Verificato curl 201 + testing agent E2E.
- Immagini: generate AI (hero, gruppo, individuale, ritratto Maestra evocativo, tastiera) — sostituibili. Logo MES reale dagli asset.
- SEGNAPOSTO da aggiornare: numero telefono/WhatsApp (attualmente `+393000000000` placeholder cliccabile), TELEFONO REALE inserito: +39 344 734 1134.
- Testing: `/app/test_reports/iteration_46.json` — frontend 100%, nessun bug.

### 09/09/2026 · Object Storage migration — 5 flussi upload (pre-deploy blocker risolto ✅)
- Migrati a Emergent Object Storage (sorgente di verità, no scritture persistenti sul pod): uploads.py (upload file + thumbnail custom), popups.py (media popup), phoneme_recordings.py (registrazioni studente), elevenlabs.py (upload audio manuale).
- Pattern: leggi bytes → put_object (storage_helper) → per elaborazione (PIL/ffmpeg thumbnail) tempfile effimero in /tmp; serve endpoint legge da storage con cache locale on-read (invariato).
- Rimosse le scritture locali flagged (open(...,'wb')/shutil) e i fallback su disco; rimossi import inutilizzati (shutil, THUMBNAILS_DIR).
- Backend riavvia correttamente ("Emergent Object Storage initialized"), endpoint funzionanti.
- NB: la delete di un upload ora è un no-op sui file locali (i file vivono in storage) — miglioria futura: delete anche da storage/soft-delete DB. Storage stats basate su UPLOADS_DIR riportano ~0 in deploy (cosmetico).

### 09/09/2026 · MES landing — ritratto reale Maestra Licia (somiglianza totale ✅)
- Sostituito il ritratto AI (che invecchiava/distorceva la Maestra) con un RITOCCO LEGGERO della sua foto reale (base: IMG_1032 caricata dall'utente).
- Approccio: image-editing preservando il volto al 100% (stessa età, stessi tratti, nessun ringiovanimento); modificati solo sfondo (bokeh caldo elegante), luce e color grading professionale.
- Aggiornato `IMG.teacher` in `pages/MesPianoLanding.jsx`. Verificato via screenshot: somiglianza fedele, integrazione premium con sezione navy + badge "30+".
- Variante alternativa disponibile (sfondo neutro pulito) se l'utente preferisce.

### 09/09/2026 · MES landing — sezione "L'aula a Legnano" (foto reali aula Syrinx)
- Rielaborate con AI le 2 foto reali dell'aula (base IMG_6789, IMG_6788): portate a 4 tastiere digitali su stand a X, luce dim → calda/accogliente, rimossi scopa/cavi/disordine, aggiunto decoro discreto (pianta, stampa chiave di violino, lampade).
- Aula 1 rifinita: rimossi il mobile beige nel vano porta a destra e la sedia di legno (richiesta utente).
- Nuova sezione `#aula` "L'aula di pianoforte a Legnano" con mini-galleria 2 foto (aspect 3/2, caption), inserita tra "Come si svolgono" e "Prezzi" in `MesPianoLanding.jsx`. Aggiunta voce "L'aula" alla nav.
- IMG.aula1 / IMG.aula2 in `IMG`. Verificato via screenshot.

### 09/09/2026 · MES landing — hero video fly-in nell'aula
- Sostituita l'immagine hero statica con il video fly-in fornito dall'utente (esterno → ingresso → aula con Licia che insegna). Referenziato da CDN customer-assets (uiueclan_flying-scene-into-class.mp4, 9s, 1280x720, ~6MB).
- Comportamento (scelte utente): autoPlay + muted + playsInline, NESSUN loop → play una volta e si ferma sul frame finale (aula). Muto sempre.
- Poster = ultimo frame estratto dal video stesso via ffmpeg (imageio-ffmpeg), salvato in `frontend/public/mes-hero-poster.jpg` — nessuna generazione AI, somiglianza di Licia identica al video.
- Fallback accessibilità: `prefers-reduced-motion: reduce` → mostra il poster statico invece del video. Mantenuti i gradienti navy per leggibilità di titolo/CTA. Rimosso Ken Burns sull'hero.
- Verificato via screenshot: video si ferma sull'aula, testo leggibile.

### 09/09/2026 · MES landing — volto Licia nelle foto dei Percorsi
- Face-swap AI: nelle 2 foto AI dei percorsi (gruppo + individuale) sostituito il volto dell'insegnante inventata con quello di Licia (riferimenti: IMG_1032 reale + ritratto approvato), massima attenzione alla somiglianza.
- Mantenuti invariati scena, posa, abiti, mani, bambini, ambiente e luce; cambiati solo volto+capelli dell'adulta.
- Aggiornati IMG.group / IMG.individual in `MesPianoLanding.jsx`. Verificato via screenshot. (IMG.keys = dettaglio meccanica, nessun volto, non toccato.)

### 09/09/2026 · MES landing — pulsante audio hero
- Aggiunto toggle audio sull'hero (in basso a destra): "Ascolta l'aula" (muto) ↔ "Audio attivo" (audio on), icone VolumeX/Volume2.
- Logica: al primo click attiva l'audio; se il fly-in è già terminato, riparte da capo con il suono; secondo click rimette il muto. Nascosto in prefers-reduced-motion.
- videoRef + stato soundOn in `MesPianoLanding.jsx`. Verificato via screenshot + check muted=false.

### 15/09/2026 · MES landing — numero di contatto reale
- Sostituito il placeholder +393000000000 con il numero reale +39 344 734 1134 in WHATSAPP (wa.me/393447341134) e PHONE (tel:+393447341134); numero mostrato anche nel testo dei contatti (telefono + WhatsApp). Verificato via screenshot.

### 15/09/2026 · MES — notifiche email lead + pagina admin /mes-admin
- Notifica email: ogni nuovo lead (POST /api/mes/lead) invia una mail HTML a info@mesmusicandenglish.it con CC a licialuanamorelli@gmail.com, riusando SMTP Zoho (admissions@vocalfitness.org). Invio non-bloccante via asyncio.to_thread; se fallisce non blocca il salvataggio. Reply-To = email del genitore. Testato invio reale (SENT OK).
- Endpoint admin: POST /api/mes/admin/leads protetto da password singola (env MES_ADMIN_PASSWORD, hmac.compare_digest) → ritorna tutti i mes_leads (created_at desc). Verificato 401/200 via curl.
- Pagina /mes-admin (MesAdmin.jsx): login a password (sessionStorage), tabella lead + Scarica CSV + Aggiorna + Esci. Rotta in App.js. noindex via usePageMeta. Verificato via screenshot (6 righe).
- .env: aggiunta MES_ADMIN_PASSWORD="MesPiano2026!" (preview). In produzione va impostata tra le env vars.

### 15/09/2026 · MES admin — badge "Nuovo" (lead non letti)
- Stato lead lato server: campo status ('new' default → 'read'). Nuovo endpoint POST /api/mes/admin/leads/{id}/read (password) segna letto by id.
- /mes-admin: pallino oro + sfondo dorato tenue + pulsante "Nuovo · segna letto" per i lead 'new'; "✓ Letto" per gli altri; contatore "N nuovi" nell'header. Aggiornamento ottimistico con rollback su errore. Verificato via screenshot (6→5 nuovi dopo mark-read).
- REDEPLOY avviato (update app VocalFitness). PROMEMORIA: impostare MES_ADMIN_PASSWORD tra le env di produzione (altrimenti /mes-admin → 401).

### 15/09/2026 · MES admin — eliminazione lead (selezione + bulk delete)
- Backend: POST /api/mes/admin/leads/delete {password, ids[]} → delete_many by id (password hmac.compare_digest). Verificato: 401 pwd errata, deleted:0 id inesistente, ciclo crea→elimina deleted:1.
- Frontend /mes-admin: checkbox per riga + "seleziona tutti", pulsante rosso "Elimina selezionati (N)" con conferma window.confirm; rimozione ottimistica dalla tabella; selezione azzerata al logout. Verificato via screenshot.
- NB: queste modifiche (delete) + WhatsApp non sono ancora in produzione: serve un nuovo redeploy.

### 25/09/2026 · VocalFitness — utenze onboarding wizard come LEAD (non client)
- CAUSA: /api/booking con source=onboarding_wizard creava l'utenza con role="client" → appariva "Cliente" nel tab Utenti e poteva accedere all'Area Clienti via magic-link, pur non avendo pagato (carrello non attivo).
- FIX (solo da ora in avanti; utenti esistenti NON migrati per scelta utente):
  - role dell'utenza creata dal wizard → "lead" (frontend AdminUsersTab già mostra badge "📝 Lead").
  - Rimosso magic-link: email onboarding sostituita con "grazie, ti ricontattiamo" senza link d'accesso (it/en).
  - Blocco accesso lead: /auth/login e /auth/magic ritornano 403 se role=="lead".
- Verificato: submit wizard → role lead; login lead → 403; test data ripulito.
- NB: modifiche in preview → richiedono un REDEPLOY per andare in produzione. Diventeranno "client" solo dopo il pagamento dal carrello (da costruire).

### 28/09/2026 · VocalFitness — blocco /level-test solo su host di anteprima
- Motivo: il link di PREVIEW /level-test era stato condiviso per errore a un cliente.
- App.js: route /level-test avvolta in LevelTestRoute → se hostname include 'preview.emergentagent.com' mostra "Pagina non disponibile" (data-testid level-test-unavailable); in produzione resta LevelTestPage attiva. /scopri-il-tuo-livello invariato ovunque.
- Verificato via screenshot: preview /level-test bloccato; preview /scopri-il-tuo-livello funzionante.

### 07/10/2026 · VocalFitness — pagina lezione "Vocali RP e US" (/lezioni/vocali-rp-us)
- Nuova pagina pubblica standalone basata sul doc Gamma "RP and US Vowels: A Segmental Tour", ricostruita in stile sito (slate-950, kicker arancio, titoli gradient orange→amber, accenti ciano, griglia di sfondo).
- Interattiva/classroom: hero + obiettivi; sezione "4 domande"; MAPPA RP cliccabile (chip → scroll+espandi scheda); 12 monottonghi in schede espandibili (articolazione/errore/drill) con espandi-tutto; 8 dittonghi con quadrilatero IPA animato (glide inizio→target via transizione SVG); confronto US (tabelle classificazione + 5 contrasti); QUIZ "nomina la vocale" con punteggio live e reset; CTA finale → /scopri-il-tuo-livello.
- Componente pages/VowelTourPage.jsx (contenuti in dati inline, sub-componenti Reveal/VowelQuad/VowelCard). Rotta in App.js. UI in italiano, simboli/parole-esempio in inglese. Nessun audio (per ora). Verificato via screenshot (map→card, diphthong glide, quiz scoring).

### 07/10/2026 · VowelTourPage — potenziamento didattico (RP + General American completo)
- Aggiunte dimensioni esplicite Apertura (open3: chiusa/semi-aperta/aperta) e Tensione (tense/lax) su ogni scheda (badge Apertura/Tensione/Durata/Labbra); metodo ampliato a 6 dimensioni (incl. coloritura /r/).
- Riferimento in alto a 2 viste commutabili con le CHART UFFICIALI dell'utente: griglia semplice 3×4 (vowel_chart_vf_mono_diph_sounds.webp) e trapezoide IPA con GA evidenziato (Vowel_Position.webp) + nota didattica Underhill (Sound Foundations).
- Sezione General American completa: 10 monottonghi GA, vocali rotiche r-colored /ɝ/ (tonica) e /ɚ/ (atona), tabella sequenze rotiche (/ɑr ɔr ɪr ɛr ʊr/), 5 dittonghi GA con glide animato; trapezoide GA con highlight verde.
- Contrasti RP↔US estesi (6 righe), quiz esteso a 6 domande. Sub-componente DiphBlock riusato per RP e GA. Verificato via screenshot (toggle ref, badge apertura/tensione, GA r-colored, GA diphthong glide).


### 16/10/2026 · CRM — Gruppi utenti, link diretti a risorse, invio multiplo, notifiche admin (FATTO, testato ✅ iter 47)
- **Gruppi** (`routers/crm_groups.py`, collezione `user_groups`): CRUD + aggiunta/rimozione membri (lead e clienti; staff escluso), nome univoco (409). Tab admin **Gruppi** con editor (ricerca per nome/email/azienda, "Seleziona risultati"). Tab **Utenti**: ricerca, filtro per gruppo, selezione multipla → "Aggiungi a gruppo", colonna chip gruppi. Cancellando un utente viene tolto dai gruppi.
- **Risorse linkabili** `GET /api/admin/resources`: cartelle, contenuti, schede fonema pubblicate, pagine sito (lezione vocali, libreria fonemi, risorse, level test, Speak Right 101). Deep link: `/area-clienti?risorsa=<id>` / `?cartella=<id>` (redirect a `/login?next=` se non loggato, poi apre la risorsa).
- **Invio multiplo** `POST /api/admin/messages/broadcast`: utenti + gruppi (dedup), testo rich + risorsa opzionale; se riservata concede accesso automatico (`assigned_users`). Un messaggio per ogni chat + email con bottone "Apri la risorsa". Lead: solo email (non possono fare login). Chat singola: nuovo tipo **Risorsa**. Card risorsa cliccabile in chat admin e area clienti.
- **Notifiche admin** `GET /api/admin/notifications` + `POST .../leads-seen`: campanella flottante (basso-sinistra, solo admin, tutte le pagine), polling 20s, toast "Nuovo messaggio da X"/"Nuovo lead", prefisso (N) nel titolo scheda, notifiche desktop opzionali; click → `/admin?tab=messaging&user=<id>` o Lead Inbox. Lead "visti" all'apertura della Lead Inbox. Chat aperta si aggiorna da sola.
- NB produzione: al primo accesso tutti i lead esistenti appaiono come "nuovi" → "Segna come visti".


### 16/10/2026 · Navigazione backend — barra admin + link "Vocal Fitness LMS" contestuale (FATTO, verificato a video ✅)
- `hooks/useBackendHome.js`: admin → `/admin`, utente loggato → `/area-clienti`, visitatore → `/`. Applicato a "Vocal Fitness LMS" in `PhonemeCardPage` e `PhonemeLibraryPage`.
- `components/admin/AdminTopBar.jsx` (montata in App.js, solo admin, tutte le pagine): Pannello Admin · Messaggi (badge non letti) · Gruppi · Lead (badge nuovi) · Phoneme CMS · Libreria LMS · Area Clienti · Sito pubblico. Link tab via `/admin?tab=messaging|groups|leads`. Barra fissa 36px: `body.has-admin-bar` aggiunge padding-top e sposta a 36px gli header `.sticky.top-0`/`.fixed.top-0` (App.css).


### 16/10/2026 · Ricerca rapida admin (FATTO, verificato a video ✅)
- `GET /api/admin/search?q=` (min 2 caratteri, solo admin): utenti (nome/username/email/azienda/telefono), gruppi, lead Lead Inbox (bookings), risorse (cartelle, contenuti, fonemi, pagine).
- `components/admin/AdminSearchPalette.jsx`: pulsante nella barra admin + scorciatoia **Ctrl/Cmd+K**, risultati raggruppati, frecce + Invio. Utente → chat; gruppo → tab Gruppi con card evidenziata (`?group=`); lead → Lead Inbox con scheda aperta (`?lead=`); risorsa → link diretto.


### 27/10/2026 · CRM Lead completo (FATTO, testato ✅ iter 48 — backend 14/14 dopo fix, frontend OK)
- **Pipeline 7 fasi** (`crm_common.STAGES`): new → contacted → call_scheduled → offer_sent → negotiation → won / lost. Migrazione all'avvio: pending→new, qualified→call_scheduled, closed→lost. Nuovi lead da form = `new`.
- **Azioni fatte** `bookings.actions_done.{email_welcome|email_followup|email_proposal|call|meeting|whatsapp|offer_sent|offer_viewed|offer_accepted}` = {at, by} (+ backfill dai vecchi `touches`). Badge sulle card, elenco con data/autore nel drawer, stato "Inviata il … da …" sui template email.
- **Timeline** collezione `lead_activities` (cambi fase/responsabile/tipo, email, note, telefonate, task, offerte). `GET/POST /admin/leads/{id}/timeline|activities`.
- **Prossime azioni** collezione `lead_tasks` (scadenza, assegnatario) + Agenda; ritardi in rosso; nella campanella admin (`tasks_due`).
- **Ruolo `lead_manager`** ("Gestore lead (solo CRM)" nell'editor utente): dipendenza `get_crm_user`, vede lead assegnati a sé + non assegnati, area `/crm`; `/area-clienti` → `/crm`. Listini modificabili solo dall'admin.
- **Offerte**: `offer_templates` (4 di default con PREZZI DI ESEMPIO: privato, gruppo, asincrono, corporate), `offers` numerate VF-AAAA-NNNN, editor righe/sconto/IVA, invio email con link → pagina pubblica `/offerta/:token` (Scarica PDF via stampa, Accetto / Non mi interessa). Aperta/accettata/rifiutata → timeline + campanella + email ad admin e responsabile. Accettata → fase Vinto.
- **Riepilogo giornaliero** cron `.emergent/crons.yml` `crm-daily-digest` 08:00 Europe/Rome → `POST /api/cron/crm-digest` (Bearer WEBHOOK_CRON_SECRET) a admin e gestori lead con email.
- Frontend: `pages/admin/crm/*` (LeadsCrm kanban/lista, LeadDrawer a tab), `OfferPublicPage.jsx`, `CrmPage.jsx`. Vecchio `AdminLeadsTab.jsx` rimosso.


### 27/10/2026 · CRM — template email modificabili + responsabili (FATTO, verificato da me ✅)
- Collezione `email_templates` (seed: welcome, followup, proposal in italiano). `GET/POST/PUT/DELETE /api/admin/email-templates` (modifica solo admin). `POST /admin/leads/{id}/email/preview` → oggetto/testo con variabili ({{name}} {{englishLevel}} {{role}} {{sector}} {{company}} {{email}}). Invio con oggetto/testo modificati solo per quel lead; `actions_done.email_<key>` con `label`.
- UI tab Email: anteprima di ogni template, "Anteprima e invia" (EmailComposeDialog), "Email libera", "Gestisci template" (EmailTemplatesDialog).
- Responsabili: ora anche ruolo `collaborator` (accesso CRM `/crm` limitato ai SOLI lead assegnati a lui; bottone "I miei lead" nell'Area Clienti). `lead_manager` = assegnati + non assegnati. Suggerimento nel drawer se non ci sono altri membri del team.


## 2026-06 — Vocal Tract Lab v2 (Pink Trombone) stabilizzato
- Audio: AudioContext avviato/ripreso dentro il click (Pronuncia/tocco), verificato state=running
- Rimossa splash 'about' del Pink Trombone all'avvio: la postura del fonema è subito visibile
- Fix loop infinito di riposizionamento (set-state silenziosi, posture memoizzata), Stop/Ripeti corretti
- Postura di reset completa (lingua neutra + tenseness) anche per le consonanti
- vt-bridge.js usa i globali del motore via window (lint ok)
- Test: iteration_49 + verifica manuale post-fix

## 2026-06 — Vocal Tract Lab v3: Samuel × VocalFitness
- Modello neurale Samuel (hf:vvolhejn/samuel, GPL-3.0) esportato in ONNX (14MB, parità 0.0) ed eseguito nel browser (onnxruntime-web, /lms/samuel/)
- Pink Trombone programmabile di Samuel (zakaton fork) al posto del vecchio iframe; motore a traiettorie (speak/scrub/speed/manuale/voce/vibrato/registrazione video+audio)
- Input: microfono live con VAD (pappagallo), registra, clip di Steve, testo→OpenAI TTS (tts-1-hd) → Samuel
- Modalità VocalFitness fonetica: Whisper (timestamp per parola) + g2p (gpt-4o, cache Mongo, override lessico) → articolazione canonica allineata
- Analisi: trapezio vocalico vivo (click/drag, punto clip, segui la mia voce), spettrogramma + F1/F2 + timeline IPA, 8 traiettorie, confronto con Steve (DTW formanti, punteggio)
- Download ultima/tutte (zip) in video o audio
- Pagina /lms/vocal-lab + versione compatta in ogni scheda (postura del fonema auto-impostata)
- Backend: /api/vocal-lab/tts, /transcribe, /g2p (routers/vocal_lab.py)
- Test: iteration_50 (backend 15/16, frontend ~90%) → fix: testo vuoto 422, g2p qualità, mobile overflow, auto-postura con audio sospeso, etichette clip

## 2026-11 — Lecture "The Sound of Authority" (/sound-of-authority)
- Pagina evento bilingue IT/EN (contenuti dal copione + locandina, 4 nov 2026, Aula 7 TM Varese), riservata agli utenti con account
- Contenuti serviti da backend protetto: GET /api/lectures, GET /api/lectures/{slug} (routers/lectures.py, data/lectures/*.json)
- Menu "Lectures" nel Navbar (solo dopo login, dropdown + mobile) e pulsante nell'Area Clienti
- Sezioni: hero, promessa, perché la voce, 3 livelli, programma, toolkit (IPA, lexical sets, prosodia), 3 casi, metodo, Phonetic Lab, quiz d'ascolto, Level Test, 4 esercizi, compito, takeaway, relatore, 25 riferimenti con ricerca/filtri e DOI, 8 strumenti, link
- Test: iteration_51 (backend 100%, frontend 92%) → corretti menu hover/click, header Area Clienti su mobile, scroll in cima, token scaduto → login

## 2026-11 — Clip video nei casi (Sound of Authority)
- Video YouTube (click-to-load, youtube-nocookie): Trump MSG 2024 (WFAA), Obama Inaugural 2009 (Obama White House), Christmas Broadcast 1957 e 2015 (The Royal Family)
- Tempi inizio/fine modificabili in /admin/lectures (PUT /api/admin/lectures/{slug}/clips/{clip_id}, collection lecture_clip_settings); link Lectures nella barra admin
- Nota: nel browser headless di test YouTube mostra "Video unavailable" (blocco IP datacenter); da verificare in un browser reale

## 2026-11 — Lectures come magnet di registrazione
- Menu "Lectures" visibile a tutti: anteprima al passaggio del mouse (GET /api/lectures/public), click → modulo di registrazione (nome, email, password, corso di laurea, ateneo, privacy)
- POST /api/lectures/{slug}/register: crea utente ruolo "lecture" (username = email) + lead nel CRM (bookings, source lecture:<slug>) + email a admissions@; limite 10/ora per IP
- /sound-of-authority da anonimo mostra un'anteprima (hero + promessa + registrazione); da registrato la pagina completa
- Ruolo "lecture": solo le lectures a cui è iscritto; /api/members/* (cartelle, contenuti, messaggi, popup) → 403; /area-clienti reindirizza alla lecture; Navbar "Le mie Lectures"; login anche con email
- Test: iteration_52 (100% / 100%) + fix rate-limit IP, messaggi/popup bloccati, testo anteprima

## 2026-11 — Follow-up lecture (benvenuto, iscritti, compiti, valutazione)
- Email di benvenuto alla registrazione (link lecture + risorse), via Zoho SMTP
- /admin/lectures: tab Iscritti (tabella + CSV ; con BOM per Excel), Compiti (testo, link video, audio da object storage, voto 1–5 + commento → email allo studente), Valutazioni, Clip video
- Pagina lecture: sezione "Compito" (testo, link video, registra/carica audio ≤20MB) con esito della revisione; riquadro "Valutazione gratuita con Steve" dal 5/11/2026 (admin vede anteprima), livello dal test se presente
- Cron lecture-offers (10:00 Europe/Rome) invia l'offerta il giorno dopo l'evento, una volta per iscritto
- Backend: routers/lecture_extras.py · Test iteration_53 100%/100% + escape HTML nelle email, ricerca livello case-insensitive
