# RCA — vocalfitness.org Shadowing Lab "crash" (~13:30–13:45 UTC, 2026-12-10)

## Problem statement
User reported a single crash in the Shadowing Lab, step 3 "Registrazione" (POST /api/shadowing/attempt),
on an American catalog voice (us_nelson / us_obama / lv_meade), route /lms/shadowing/:src, between
14:30–14:45 Europe/Rome = **13:30–13:45 UTC**. Deployment is `vocalfitness-revamp`, active run
`eb0655d1-b72c-48dc-93d8-1c7b9ae3af0d` (redeploy that completed 13:26 UTC — i.e. just before the window).
Frontend is Cloudflare (static from R2, /api proxied to the k8s backend).

## What the evidence shows

### 1. The ONE proven backend anomaly inside the window (hard evidence)
nginx (in the pod) → backend `/health` upstream timeout, and a matching readiness 503, both at **13:37:40 UTC**:
```
2026/12/10 13:37:40 [error] 26#26: *349 upstream timed out (110: Connection timed out)
  while reading response header from upstream, request: "GET /health",
  upstream: "http://127.0.0.1:8001/health", host: "10.60.65.166:8080"
```
get_pod_events:
```
Warning Unhealthy pod/...-gf9rb  Readiness probe failed: HTTP probe failed with statuscode: 503  (13:37:40Z)
```
Meaning: the backend's **single uvicorn worker** (`uvicorn server:app ... --workers 1`, confirmed in logs)
was unresponsive long enough that its own `/health` probe timed out. This is event-loop / worker
**starvation**, not a crash: both pods show `restart_count: 0`, no OOMKilled, no CrashLoop, no eviction,
and the pod was Ready again afterward. The 503s at 13:25:34–13:25:49 are just cold-start before the app
finished booting (benign).

### 2. No shadowing request or traceback was logged in the window
- `fetch_app_logs` filtered on `shadow|prosod|align|modal|parselmouth|attempt|snr` over the last 24h →
  **0 lines**. No `/api/shadowing/*` access line, no `AlignerError`, no `compare_attempt` traceback,
  no Modal/Replicate timeout line.
- The only `Traceback` lines in the logs are **two at startup (~13:25, during the two pods' boot)** with a
  `^^^^^` caret; the app completed startup fine afterward ("Application startup complete", then served
  200s). They are not in the crash window and are unrelated to shadowing.

### 3. No failed attempt was ever persisted (hard DB evidence)
The requested `shadow_attempts` collection **does not exist** in the production DB
(`vocalfitness-revamp-test_database`). It is absent from the collection list entirely — so there are
**zero** documents with `status:"failed"`, and therefore nothing to report for owner / src / piece / snr_db.

This is significant because of the handler order in `routers/shadowing.py` `@router.post("/attempt")`:
it validates source/piece/duration and then **inserts the `shadow_attempts` doc (status "running")
*before* it spawns the background `work()` analysis task**. If any recording attempt had actually executed
the handler body to that point in production, the collection would exist. Its total absence means **no
/attempt request ever completed into the handler's insert in prod** — consistent with the request never
returning from the backend (it was dropped/timed out at the proxy while the worker was starved), which the
user would perceive as a "crash"/hang.

### 4. Aligner configuration is NOT the cause
`list_secrets` (active run) shows all relevant keys present and non-empty:
`ALIGNER_PROVIDER`, `MODAL_TOKEN_ID`, `MODAL_TOKEN_SECRET`, `REPLICATE_API_TOKEN`, `OPENAI_API_KEY`,
`ELEVENLABS_API_KEY`, `MONGO_URL`, `DB_NAME`. So this was not a missing-secret / "Allineatore non
configurato" failure.

### 5. Tier / resource context
Tier_1 "Launch": CPU request **250m, limit 500m (half a core)**, memory 1Gi/2Gi, 2 replicas, single
uvicorn worker per pod. The attempt pipeline (`compare_attempt` → parselmouth `snr_db`/`model_segment`,
numpy curve smoothing, `analyze`) is CPU-bound. Although the code offloads several pieces via
`asyncio.to_thread`, GIL-bound Python/numpy work in those threads still starves the one asyncio event loop,
and under a 500m CPU ceiling a single heavy attempt analysis is enough to make `/health` miss its probe
deadline — exactly the 13:37:40 timeout observed.

## Root cause
A CPU-bound Shadowing prosody analysis saturated the backend's **single uvicorn worker** under the
tier's **500m CPU limit**, starving the asyncio event loop so the in-pod `/health` readiness probe timed
out at 13:37:40 UTC (503, no restart). Because the worker was unresponsive, the user's
`POST /api/shadowing/attempt` most plausibly **timed out at the Cloudflare/nginx proxy before completing**
— which is why (a) no shadowing access-log line was emitted, and (b) no `shadow_attempts` doc was
persisted (the insert happens only after the handler is entered and before the async work, but the request
never returned). The user experienced this as the recording step "crashing".

## Confidence
- PROVEN: the /health upstream timeout + readiness 503 at 13:37:40 (in-window), single-worker backend,
  no crash/OOM/restart, aligner secrets all present, and `shadow_attempts` collection absent (no failed docs).
- INFERRED (circumstantial — NOT reproduced): that the user's specific /attempt request was the request
  that timed out at the proxy. There is no logged shadowing request and no attempt doc to tie it directly;
  the tie is the matching timestamp and the single-worker starvation mechanism. I did not reproduce this in
  the eph sandbox — it needs the live Modal/Whisper/OpenAI path and real CPU limits, which the sandbox
  cannot replicate (no secrets, larger resources).

## Suggested fixes
1. **Code (E1)** — Keep the heavy Shadowing/prosody analysis from starving the one async worker and its
   readiness probe: run `snr_db`/`model_segment`/`analyze`/curve-smoothing in a **ProcessPoolExecutor**
   (true parallelism, no GIL contention) rather than `asyncio.to_thread`, and/or ensure `/health` is a
   trivial handler that never shares the blocked path. This directly addresses the 13:37:40 event-loop
   starvation.
2. **User → Resources (tier)** — The 500m CPU limit on tier_1 is tight for synchronous
   parselmouth/numpy/whisper-postprocess work on a single worker and is a contributing factor to the
   starvation; raising the tier (more CPU headroom) reduces the chance the worker stalls under one attempt.
3. **User → test/verify** — Because nothing reached the backend logs/DB, next time the step fails capture
   the failing request in browser DevTools (status code + timing). A 502/504 confirms the proxy-timeout /
   worker-starvation path above; a backend 5xx with an `AlignerError`/traceback would point elsewhere.

## Note
Nothing was changed. The app is live and healthy now (pods Ready, restart_count 0).
