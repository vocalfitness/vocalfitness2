# RCA — vocalfitness-revamp: customers get 401 "Username o password non corretti" after previously working

READ-ONLY production diagnosis. Nothing was modified. Active run `52bcb391-ac4a-407a-ada9-25fdcad11b5e`, DB `vocalfitness-revamp-test_database`.

## Problem statement
Several customers can no longer log in — `POST /api/auth/login` returns 401 with credentials that previously worked. Admin frequently edits accounts in Admin > Utenti (role/expiry). Three hypotheses to evaluate: A (ex-lecture role change kills email login), B (admin edit modal autofill overwrites the customer password), C (subscription activation regenerates password).

## What I verified (evidence)

### Login logic — `backend/routers/auth.py` (L116-119), confirmed verbatim
```python
user = await db.users.find_one(
    {"$or": [{"username": credentials.username},
             {"email": credentials.username.strip().lower(), "role": "lecture"}]},
    {"_id": 0},
)
```
- Primary match on `username` is EXACT, CASE-SENSITIVE and UNTRIMMED (`credentials.username` as-is).
- The normalized-email fallback (`strip().lower()`) is gated on `role == "lecture"`. Once role is anything else, email login (or any casing/whitespace variant of the username) no longer resolves.

### Hypothesis A — PARTIALLY CONFIRMED (mechanism real; blast radius = 1 account in the cohort)
Cohort query (role in group/individual/subscriber/collaborator) returned **33 users**. Findings:
- usernames are all lowercase, no spaces/uppercase.
- **Only ONE account carries `source` starting with `lecture:`**: `stefano.tarantola@gmail.com` — `role="subscriber"`, `source="lecture:sound-of-authority"`, `username == email.lower()`, no `updated_at`.
  - This is the textbook A victim: while role was `lecture`, a login typed as `Stefano.tarantola@gmail.com` (iOS autocapitalize) or with a trailing space was rescued by the normalized-email fallback; now role is `subscriber`, the fallback is dead, so only the exact string `stefano.tarantola@gmail.com` works → 401 on any variant. REAL regression for this account.
- **All other 32 accounts (incl. `tristanofederica`) are NOT ex-lecture**: they have NO `source`, and `username` is a short handle (e.g. `tristanofederica`, `tazzari`, `anghelina`) that is NOT the email and NOT the lecture pattern (lecture signups have `username == full lowercased email`). So Hypothesis A does NOT explain the broad cohort.

`tristanofederica` specifically: `{username:"tristanofederica", email:"tristanofederica@gmail.com", role:"group", created_at:2026-09-28, no source, no updated_at}` → `username != email.lower()`, no uppercase/space, source does NOT start with `lecture:`. NOT an ex-lecture account.

### Hypothesis B — CONFIRMED mechanism (prime suspect for the short-username group/individual cohort)
Backend `server.py` `update_user` (PUT `/admin/users/{user_id}`):
```python
update_data = {k: v for k, v in update.model_dump().items() if v is not None}
if "password" in update_data and update_data["password"]:
    update_data["hashed_password"] = get_password_hash(update_data.pop("password"))
else:
    update_data.pop("password", None)
# $set update_data   (NOTE: does NOT set updated_at)
```
So ANY non-empty `password` in the PUT body overwrites the customer's `hashed_password`.

Frontend `frontend/src/pages/admin/AdminEditorModal.jsx`, edit-user branch (L283):
```jsx
<input type="password" value={formData.password || ''}
       onChange={e => setFormData({ ...formData, password: e.target.value })}
       placeholder="••••••••" />   // label: "Nuova Password (lascia vuoto per non cambiare)"
```
- The password input has **NO `autoComplete="new-password"` and NO `name`** (grep for autoComplete across the file = 0 hits). It is bound to `formData.password`, and `useAdminState.js` (L458-460) PUTs the WHOLE `formData` to `/api/admin/users/{id}`.
- Consequence: a browser/OS password manager (Safari/iOS, Chrome) can silently autofill the ADMIN's stored password into this field. The admin edits role/expiry, saves, and `formData.password` is now non-empty → backend overwrites the customer's password with the admin's. The customer's old password stops working — exactly the reported symptom. The "lascia vuoto" instruction cannot prevent autofill.
- `update_user` sets no `updated_at`, so these overwrites leave NO trace — consistent with all 33 cohort docs having no `updated_at`.

Limitation: bcrypt hashes are opaque and there is NO password-history or audit collection, so I cannot prove a specific overwrite event per user from the DB. This is a confirmed code-level root cause, not a per-event proof.

### Hypothesis C — RULED OUT for the reported roles
`backend/routers/paywall_activation.py` `activate` (POST `/admin/lms/subscriptions/{id}/activate`): for an existing user it DOES regenerate the password (`_password()` → `$set hashed_password`) and set `updated_at`, AND emails the new credentials. BUT:
```python
KEEP_ROLES = STAFF_ROLES | {"group", "individual", "lead_manager"}
...
if user and user.get("role") in KEEP_ROLES:
    raise HTTPException(409, "Esiste già un account ... gestiscilo dalla scheda utente")
```
→ For `group`/`individual` accounts the endpoint 409s and never touches them. It only resets accounts that are lecture/lead/subscriber at activation time, and it emails the new password (not a silent break). So C does not explain the group/individual customers' loss of access.

### (1) Login 401 logs
`fetch_app_logs` (filter `/api/auth/login`) over the max window the tool allows (1440 min / 24h — a 7-day Loki history is NOT available through this tool): **1× 401 and 1× 200** on `/api/auth/login` in the last 24h. The access-log lines are Uvicorn `"POST /api/auth/login HTTP/1.1" 401` only — they carry NO username and NO request body, so attempted usernames CANNOT be extracted from logs.

### (4) Login-attempt collection
38 collections total; there is NO general login/auth-attempt audit collection (only `lecture_signup_attempts`, which is lecture-signup specific). So there is no server-side record to correlate 401s with usernames.

## Root cause
Two independent, co-existing defects:
- **A (narrow):** email-fallback login is gated on `role=="lecture"`, so changing an ex-lecture account's role breaks email/case-variant login. Confirmed for 1 account (`stefano.tarantola@gmail.com`).
- **B (broad, prime suspect):** the admin edit-user modal's password field lacks `autoComplete="new-password"`, and the backend overwrites the password on any non-empty value — so browser autofill during routine role/expiry edits silently resets customers' passwords. Best fits the short-username group/individual cohort (incl. `tristanofederica`) reporting "previously working credentials now rejected."
- **C ruled out** for group/individual (KEEP_ROLES 409 guard; and it emails the new password anyway).

## Suggested fixes (NOT applied)
1. CODE (E1) — `backend/routers/auth.py` login: make the `username` match case-insensitive and trimmed, and/or apply the normalized-email fallback for ALL roles (not just `lecture`). Fixes A.
2. CODE (E1) — stop the silent password overwrite:
   - `frontend/src/pages/admin/AdminEditorModal.jsx`: add `autoComplete="new-password"` (and a dummy hidden username field / readonly-then-unlock trick) to the edit-user password input so password managers don't autofill it.
   - Harden `server.py update_user` to only change the password on an explicit intent flag (e.g. a separate "change password" action), not merely because a non-empty `password` is present. Fixes B.
3. USER (admin) — remediate already-damaged accounts: reset passwords for affected customers via Admin > Utenti and notify them; for `stefano.tarantola@gmail.com` tell them to log in with the exact lowercase `stefano.tarantola@gmail.com` (or give them a simpler username) until fix #1 ships. There is no audit trail, so affected users must be identified from customer reports.
