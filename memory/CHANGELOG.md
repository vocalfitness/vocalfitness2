# CHANGELOG

### 09/09/2026 · MES Music and English School — Landing pianoforte (FATTO, testing agent 100% ✅)
- Nuova landing one-page premium a `/mes-pianoforte` (standalone, FUORI dal menu del sito). Componente `pages/MesPianoLanding.jsx`, rotta in `App.js`.
- Obiettivo: lead generation corsi di pianoforte per bambini (Legnano, da ottobre 2026).
- Sezioni: hero (immagine cinematografica + Ken Burns + fallback), Percorsi (4-6 gruppo 15€/45min · 6+ individuale 25€/50min), Perché MES (Maestra Licia Luana Morelli), Metodo (Faber + propedeutica), Come si svolgono (lun-gio 16-19), Prezzi + prima lezione gratuita, Open Day, Elementi di fiducia, FAQ accordion, Contatti + form. Sticky CTA mobile, anchor nav one-page, scroll-reveal.
- Art direction: avorio caldo #F7F1E6, blu notte #14213D, teal/petrolio #0E4C4C/#14746F, oro #C9A24B; serif editoriale.
- Backend: `POST /api/mes/lead` (routers/leads_forms.py) → salva in `db.mes_leads` (parent_name, child_name, child_age, phone, email, interest, message, source). Verificato curl 201 + testing agent E2E.
- Immagini: generate AI (hero, gruppo, individuale, ritratto Maestra evocativo, tastiera) — sostituibili. Logo MES reale dagli asset.
- SEGNAPOSTO da aggiornare: numero telefono/WhatsApp (attualmente `+393000000000` placeholder cliccabile), foto reale della Maestra Licia (l'utente ce l'ha, da caricare).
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
