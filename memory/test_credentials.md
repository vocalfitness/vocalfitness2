# Test Credentials — VocalFitness Platform

## Admin Account (PREVIEW)
- **Username**: `admin`
- **Password**: `VocalFitness2026!`
- **Login URL**: `/login`
- **Access**: full admin panel (CRM, messages, bookings, popup management)

## Client Account (test client)
- **Username**: `mario.rossi`
- **Password**: `VocalTest2026!`
- **Login URL**: `/login`
- **Access**: Members Area / client chat with admin
- **Role**: `client`

## Backend Environment Variables (PREVIEW `/app/backend/.env`)
- `MONGO_URL`, `DB_NAME` (protected, do not modify)
- `FRONTEND_URL=https://vocalfitness.org`
- `SMTP_*` (Zoho)
- `ADMIN_USERNAME=admin`
- `ADMIN_PASSWORD=VocalFitness2026!` — used by idempotent `seed_admin()` at backend startup
- `ADMIN_EMAIL=admissions@vocalfitness.org`
- `JWT_SECRET_KEY=...` — DO NOT rotate (would invalidate all sessions)

## Auth architecture notes (after 05/06/2026)
- `seed_admin()` runs at FastAPI startup (`/app/backend/server.py`). It is **idempotent**:
  - If admin row missing → creates it using `ADMIN_PASSWORD` env.
  - If admin row exists and password hash matches → no-op.
  - If env password rotated → refreshes the hash to the new env value.
  - If `ADMIN_PASSWORD` env unset → entire seed is skipped (no auto admin).
  - Never touches non-admin users.
- Tests: `/app/backend/tests/test_seed_admin.py` (5 tests).

## PRODUCTION recovery procedure (vocalfitness.org)
If admin login stops working in production:
1. Set in Emergent production env vars:
   - `ADMIN_USERNAME=admin`
   - `ADMIN_PASSWORD=<desired-admin-password>`
   - `ADMIN_EMAIL=admissions@vocalfitness.org`
   - `JWT_SECRET_KEY=<random-long-string-NEVER-rotate-after-first-set>`
2. Redeploy.
3. Backend startup will refresh the admin hash to match the env. Login with the env password.
4. Re-create lost client accounts from the admin panel (clients are NOT auto-seeded by design).

## Notes
- Onboarding Wizard (iteration 11) submits to `POST /api/booking` and stores extra structured fields:
  `role`, `nativeLanguage`, `motivation`, `source` ("onboarding_wizard" | "booking_form").
- Backward compatible: legacy `BookingFormModal` payload still works without those fields.
- Admin messages chat (since 05/06/2026) accepts `content_html` (rich text from TipTap editor)
  alongside legacy `content` plain text. Email notifications render HTML when available,
  fallback to escaped plain text + nl2br.

## MES Admin (pagina lead scuola di pianoforte)
- **URL**: `/mes-admin`
- **Password**: `MesPiano2026!` (env `MES_ADMIN_PASSWORD` in backend/.env)
- **Accesso**: tabella lead `mes_leads` (view + download CSV). Gate a password singola, confronto a tempo costante (hmac.compare_digest). Nessun account utente.
- **Endpoint**: `POST /api/mes/admin/leads` body `{"password":"..."}` → `{count, leads[]}`
- NB in PRODUZIONE: impostare `MES_ADMIN_PASSWORD` tra le env vars di produzione (altrimenti l'accesso è disabilitato: se la env non è impostata, l'endpoint risponde 401).

## Gestore lead (CRM) — test
- username: `test_leadmanager` / password: `LeadMgr2026!` · role `lead_manager` · accesso solo a `/crm` (lead assegnati a lui + non assegnati). Nessuna email (evita invii reali).

## Lecture-only account (role "lecture", self-registered via /sound-of-authority)
- Login: TEST_giulia.lecture@example.com (stored lowercase) / Lecture2026!
- Can open only /sound-of-authority (+ public LMS free card etc.); /api/members/* → 403; /area-clienti redirects to the lecture
- Register endpoint: POST /api/lectures/{slug}/register {full_name,email,password,degree_course,university}

## Role model v2 (2026-11-05)
- Roles: lead (no resources) · subscriber (library+Lab, expiry) · group (library+Lab+client area, expiry) · individual (library+Lab+client area) · lecture · staff (collaborator/editor/manager/admin).
- `mario.rossi` / `VocalTest2026!` is now role `individual` (migrated from client). Admin login: `admin` / `VocalFitness2026!`.
- Role/expiry matrix check: `python3 /app/backend/tests/check_block_b.py` (creates & deletes zz_b_* temp users).

## D1 test subscriber (preview)
- Username `admissions@vocalfitness.org` (role subscriber, expires 2026-12-06). Password generated at activation, sent ONLY by email to admissions@vocalfitness.org (not stored in clear).
