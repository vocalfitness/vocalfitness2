"""Lecture follow-up: welcome email, attendees list/CSV, homework hand-in + review, free assessment offer."""
import asyncio
import csv
import hmac
import html as _html
import re
import io
import logging
import os
import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Optional
from zoneinfo import ZoneInfo

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, Field

from routers.crm_common import safe_send
from routers.lectures import DATA, _load
from routers.lecture_rcount import rcount_by_user
from utils import resource_registry as rr

logger = logging.getLogger(__name__)
ROME = ZoneInfo('Europe/Rome')
AUDIO_TYPES = {'audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'video/webm'}
MAX_AUDIO = 20 * 1024 * 1024


class Review(BaseModel):
    grade: int = Field(ge=1, le=5)
    comment: str = Field(min_length=1, max_length=4000)


class AssessmentIn(BaseModel):
    message: str = Field(default='', max_length=2000)
    availability: str = Field(default='', max_length=300)


def email_rx(email: str) -> dict:
    return {'$regex': f'^{re.escape(email)}$', '$options': 'i'}


def offer_open(d: dict) -> bool:
    ev = d['meta'].get('event_date')
    return bool(ev) and datetime.now(ROME).date() >= date.fromisoformat(ev) + timedelta(days=1)


OFFER_EMAIL_DAYS = (1, 2)  # email goes out only on day +1 or +2 after the event (Rome), never later


def offer_email_due(d: dict, today: date = None) -> bool:
    ev = d['meta'].get('event_date')
    if not ev:
        return False
    delta = ((today or datetime.now(ROME).date()) - date.fromisoformat(ev)).days
    return OFFER_EMAIL_DAYS[0] <= delta <= OFFER_EMAIL_DAYS[1]


def _p(text: str) -> str:
    return f'<p style="margin:0 0 14px;line-height:1.6">{text}</p>'


def _btn(url: str, label: str) -> str:
    return f'<p style="margin:22px 0"><a href="{url}" style="background:#2563eb;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:700">{label}</a></p>'


def welcome_html(d: dict, name: str, lang: str, site: str) -> tuple:
    it = lang != 'en'
    name = _html.escape(name)
    url = f"{site}/{d['slug']}"
    links = ''.join(
        f'<li style="margin-bottom:6px"><a href="{t["url"] if t["url"].startswith("http") else site + t["url"]}">{t["name"]}</a> — {t["desc"]["it" if it else "en"]}</li>'
        for t in d.get('tools', []))
    meta = d['meta']
    subj = f"{'Benvenuto a' if it else 'Welcome to'} {d['title']}"
    body = (_p(f"{'Ciao' if it else 'Hi'} {name},")
            + _p((f"la tua registrazione a <b>{d['title']}</b> è attiva. Ci vediamo il {meta['date']['it']}, {meta['time']}, {meta['venue']['it']}."
                  if it else f"your registration to <b>{d['title']}</b> is active. See you on {meta['date']['en']}, {meta['time']}, {meta['venue']['en']}."))
            + _btn(url, 'Apri la lecture' if it else 'Open the lecture')
            + _p('Risorse da esplorare in autonomia:' if it else 'Resources to explore on your own:')
            + f'<ul style="padding-left:18px">{links}</ul>'
            + _p('Accedi sempre con la tua email e la password scelta.' if it else 'Always log in with your email and chosen password.')
            + _p('Prof. Steve Dapper · Vocal Fitness®'))
    return subj, body


def offer_html(d: dict, name: str, lang: str, site: str) -> tuple:
    it = lang != 'en'
    name = _html.escape(name)
    url = f"{site}/{d['slug']}#offerta"
    subj = 'Una valutazione gratuita con Steve' if it else 'A free assessment with Steve'
    body = (_p(f"{'Ciao' if it else 'Hi'} {name},")
            + _p((f"grazie per aver partecipato a <b>{d['title']}</b>. Ti offro una valutazione gratuita della tua pronuncia inglese: partiamo dal tuo test di livello Vocal Fitness®, se l'hai già fatto, e ti dico su cosa lavorare."
                  if it else f"thank you for joining <b>{d['title']}</b>. I'd like to offer you a free assessment of your English pronunciation: we start from your Vocal Fitness® level test, if you have taken it, and I'll tell you what to work on."))
            + _btn(url, 'Richiedi la valutazione' if it else 'Request the assessment')
            + _p(f'<a href="{site}/scopri-il-tuo-livello">' + ('Fai prima il test di livello (5 minuti)' if it else 'Take the level test first (5 minutes)') + '</a>')
            + _p('Prof. Steve Dapper · Vocal Fitness®'))
    return subj, body


def review_html(d: dict, name: str, grade: int, comment: str, lang: str, site: str) -> tuple:
    it = lang != 'en'
    name, comment = _html.escape(name), _html.escape(comment)
    subj = f"{'Il tuo compito è stato valutato' if it else 'Your assignment has been reviewed'} · {d['title']}"
    body = (_p(f"{'Ciao' if it else 'Hi'} {name},") + _p(f"{'Voto' if it else 'Grade'}: <b>{grade}/5</b>")
            + _p(comment.replace('\n', '<br>')) + _btn(f"{site}/{d['slug']}#compito", 'Vedi il commento' if it else 'See the feedback'))
    return subj, body


def build_lecture_extras_router(db, get_current_user, get_crm_user, emergent_put, emergent_get, site: str) -> APIRouter:
    router = APIRouter()
    site = site.rstrip('/')

    async def lecture_for(slug: str, user: dict) -> dict:
        d = _load(slug)
        if await rr.registry.lecture_status(slug, user) != 'open':
            raise HTTPException(403, 'Non hai accesso a questa lecture')
        return d

    # ---------- student side ----------
    @router.get('/lectures/{slug}/me')
    async def my_status(slug: str, user: dict = Depends(get_current_user)):
        d = await lecture_for(slug, user)
        hw = await db.lecture_homework.find_one({'slug': slug, 'user_id': user['id']}, {'_id': 0, 'audio_path': 0})
        asm = await db.lecture_assessments.find_one({'slug': slug, 'user_id': user['id']}, {'_id': 0})
        lvl = await db.bookings.find_one({'email': email_rx(user.get('email') or user['username']), 'englishLevel': {'$nin': ['', None]}},
                                         {'_id': 0, 'englishLevel': 1, 'created_at': 1}, sort=[('created_at', -1)])
        is_admin = user.get('role') == 'admin'
        return {'homework': hw, 'assessment': asm, 'level_test': lvl, 'offer_open': offer_open(d), 'offer_preview': is_admin and not offer_open(d)}

    @router.post('/lectures/{slug}/homework')
    async def submit_homework(slug: str, analysis: str = Form(...), video_url: str = Form(...), audio: Optional[UploadFile] = File(None),
                              user: dict = Depends(get_current_user)):
        await lecture_for(slug, user)
        analysis, video_url = analysis.strip(), video_url.strip()
        if len(analysis) < 50 or len(analysis) > 6000:
            raise HTTPException(422, 'L’analisi deve avere tra 50 e 6000 caratteri')
        if not video_url.startswith(('http://', 'https://')) or len(video_url) > 500:
            raise HTTPException(422, 'Inserisci un link valido al video analizzato')
        prev = await db.lecture_homework.find_one({'slug': slug, 'user_id': user['id']}, {'_id': 0})
        if prev and prev.get('review'):
            raise HTTPException(409, 'Il compito è già stato valutato')
        doc = {'analysis': analysis, 'video_url': video_url, 'submitted_at': datetime.now(timezone.utc).isoformat()}
        if audio is not None and audio.filename:
            ctype = (audio.content_type or '').split(';')[0]
            if ctype not in AUDIO_TYPES:
                raise HTTPException(422, 'Formato audio non supportato')
            data = await audio.read()
            if not data or len(data) > MAX_AUDIO:
                raise HTTPException(422, 'Audio vuoto o oltre 20 MB')
            path = f"lecture-homework/{slug}/{uuid.uuid4()}{os.path.splitext(audio.filename)[1][:6] or '.webm'}"
            if not await asyncio.to_thread(emergent_put, path, data, ctype):
                raise HTTPException(502, 'Caricamento audio non riuscito, riprova')
            doc.update({'audio_path': path, 'audio_mime': ctype, 'audio_size': len(data)})
        elif not (prev and prev.get('audio_path')):
            raise HTTPException(422, 'Carica o registra la tua lettura')
        await db.lecture_homework.update_one(
            {'slug': slug, 'user_id': user['id']},
            {'$set': doc, '$setOnInsert': {'id': str(uuid.uuid4()), 'slug': slug, 'user_id': user['id'], 'name': user.get('full_name') or user['username'],
                                           'email': user.get('email') or user['username'], 'language': user.get('language', 'it')}},
            upsert=True)
        return await db.lecture_homework.find_one({'slug': slug, 'user_id': user['id']}, {'_id': 0, 'audio_path': 0})

    async def stream_audio(hw: dict) -> Response:
        if not hw or not hw.get('audio_path'):
            raise HTTPException(404, 'Audio non trovato')
        got = await asyncio.to_thread(emergent_get, hw['audio_path'])
        if not got:
            raise HTTPException(404, 'Audio non trovato')
        return Response(content=got[0], media_type=hw.get('audio_mime') or got[1])

    @router.get('/lectures/{slug}/homework/audio')
    async def my_audio(slug: str, user: dict = Depends(get_current_user)):
        return await stream_audio(await db.lecture_homework.find_one({'slug': slug, 'user_id': user['id']}, {'_id': 0}))

    @router.post('/lectures/{slug}/assessment', status_code=201)
    async def request_assessment(slug: str, body: AssessmentIn, user: dict = Depends(get_current_user)):
        d = await lecture_for(slug, user)
        if not offer_open(d) and user.get('role') != 'admin':
            raise HTTPException(403, 'La valutazione si può richiedere dal giorno dopo l’evento')
        if await db.lecture_assessments.find_one({'slug': slug, 'user_id': user['id']}, {'_id': 1}):
            raise HTTPException(409, 'Hai già richiesto la valutazione')
        email = user.get('email') or user['username']
        lvl = await db.bookings.find_one({'email': email_rx(email), 'englishLevel': {'$nin': ['', None]}}, {'_id': 0, 'englishLevel': 1}, sort=[('created_at', -1)])
        now = datetime.now(timezone.utc).isoformat()
        doc = {'id': str(uuid.uuid4()), 'slug': slug, 'user_id': user['id'], 'name': user.get('full_name') or user['username'], 'email': email,
               'message': body.message.strip(), 'availability': body.availability.strip(), 'level': (lvl or {}).get('englishLevel', ''),
               'status': 'requested', 'created_at': now}
        await db.lecture_assessments.insert_one(dict(doc))
        await db.bookings.update_one({'email': email, 'source': f'lecture:{slug}'}, {'$set': {'status': 'contacted', 'assessment_requested_at': now}})
        e = _html.escape
        note = f"Valutazione gratuita richiesta da {e(doc['name'])} ({e(email)}) · livello test: {e(doc['level'] or 'non svolto')}<br>{e(doc['availability'])}<br>{e(doc['message'])}"
        asyncio.create_task(asyncio.to_thread(safe_send, 'admissions@vocalfitness.org', f"Valutazione gratuita · {doc['name']}", note))
        return doc

    # ---------- CRM side ----------
    @router.get('/admin/lectures/{slug}/attendees')
    async def attendees(slug: str, _: dict = Depends(get_crm_user)):
        _load(slug)
        users = await db.users.find({'role': 'lecture', 'lectures': slug}, {'_id': 0, 'hashed_password': 0}).sort('created_at', -1).to_list(5000)
        hw = {h['user_id']: h async for h in db.lecture_homework.find({'slug': slug}, {'_id': 0, 'audio_path': 0})}
        asm = {a['user_id']: a async for a in db.lecture_assessments.find({'slug': slug}, {'_id': 0})}
        rc = await rcount_by_user(db, slug)
        return [{'id': u['id'], 'name': u.get('full_name', ''), 'email': u.get('email', ''), 'degree_course': u.get('degree_course', ''),
                 'university': u.get('university', ''), 'registered_at': u.get('created_at', ''),
                 'homework': bool(hw.get(u['id'])), 'homework_grade': (hw.get(u['id']) or {}).get('review', {}).get('grade'),
                 'assessment': (asm.get(u['id']) or {}).get('status', ''), 'rcount': rc.get(u['id'], {}),
                 'access_active': slug not in (u.get('lectures_disabled') or [])} for u in users]

    @router.put('/admin/lectures/{slug}/attendees/{user_id}/access')
    async def set_attendee_access(slug: str, user_id: str, body: dict, _: dict = Depends(get_crm_user)):
        _load(slug)
        op = '$pull' if body.get('active') else '$addToSet'
        res = await db.users.update_one({'id': user_id, 'role': 'lecture', 'lectures': slug}, {op: {'lectures_disabled': slug}})
        if not res.matched_count:
            raise HTTPException(404, 'Iscritto non trovato')
        return {'user_id': user_id, 'access_active': bool(body.get('active'))}

    @router.get('/admin/lectures/{slug}/attendees.csv')
    async def attendees_csv(slug: str, user: dict = Depends(get_crm_user)):
        rows = await attendees(slug, user)
        clips = [v for v in _load(slug).get('videos', []) if v.get('kind') == 'r']
        buf = io.StringIO()
        buf.write('\ufeff')
        w = csv.writer(buf, delimiter=';')
        w.writerow(['Nome', 'Email', 'Corso di laurea', 'Ateneo', 'Data registrazione', 'Compito consegnato', 'Voto compito', 'Valutazione richiesta'] + [f"Ascolto /r/ · {v['label']}" for v in clips])
        for r in rows:
            w.writerow([r['name'], r['email'], r['degree_course'], r['university'], r['registered_at'][:16].replace('T', ' '),
                        'sì' if r['homework'] else 'no', r['homework_grade'] or '', 'sì' if r['assessment'] else 'no']
                       + [(lambda x: f"{x['score']}/100 ({x['caught']}/{x['real']}, {x['taps']} tocchi)" if x else '')(r['rcount'].get(v['id'])) for v in clips])
        return StreamingResponse(iter([buf.getvalue()]), media_type='text/csv; charset=utf-8',
                                 headers={'Content-Disposition': f'attachment; filename="iscritti-{slug}.csv"'})

    @router.get('/admin/lectures/{slug}/homework')
    async def homework_list(slug: str, _: dict = Depends(get_crm_user)):
        return await db.lecture_homework.find({'slug': slug}, {'_id': 0, 'audio_path': 0}).sort('submitted_at', -1).to_list(5000)

    @router.get('/admin/lecture-homework/{hw_id}/audio')
    async def homework_audio(hw_id: str, _: dict = Depends(get_crm_user)):
        return await stream_audio(await db.lecture_homework.find_one({'id': hw_id}, {'_id': 0}))

    @router.put('/admin/lecture-homework/{hw_id}/review')
    async def review(hw_id: str, body: Review, user: dict = Depends(get_crm_user)):
        hw = await db.lecture_homework.find_one({'id': hw_id}, {'_id': 0})
        if not hw:
            raise HTTPException(404, 'Compito non trovato')
        rv = {'grade': body.grade, 'comment': body.comment.strip(), 'reviewed_at': datetime.now(timezone.utc).isoformat(), 'by': user.get('full_name') or user['username']}
        await db.lecture_homework.update_one({'id': hw_id}, {'$set': {'review': rv}})
        subj, html = review_html(_load(hw['slug']), hw['name'], body.grade, rv['comment'], hw.get('language', 'it'), site)
        asyncio.create_task(asyncio.to_thread(safe_send, hw['email'], subj, html))
        return {**{k: v for k, v in hw.items() if k != 'audio_path'}, 'review': rv}

    @router.get('/admin/lectures/{slug}/assessments')
    async def assessments(slug: str, _: dict = Depends(get_crm_user)):
        return await db.lecture_assessments.find({'slug': slug}, {'_id': 0}).sort('created_at', -1).to_list(5000)

    # ---------- cron: offer email the day after the event ----------
    async def send_offers() -> int:
        sent = 0
        for p in sorted(DATA.glob('*.json')):
            d = _load(p.stem)
            if not offer_email_due(d):
                continue
            async for u in db.users.find({'role': 'lecture', 'lectures': d['slug'], f"offer_sent.{d['slug']}": {'$exists': False}}, {'_id': 0}):
                subj, html = offer_html(d, u.get('full_name', ''), u.get('language', 'it'), site)
                if await asyncio.to_thread(safe_send, u.get('email') or u['username'], subj, html):
                    await db.users.update_one({'id': u['id']}, {'$set': {f"offer_sent.{d['slug']}": datetime.now(timezone.utc).isoformat()}})
                    sent += 1
        return sent

    @router.post('/cron/lecture-offers', status_code=202)
    async def cron_offers(request: Request, background: BackgroundTasks):
        # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
        secret = os.environ.get('WEBHOOK_CRON_SECRET', '')
        auth = request.headers.get('authorization', '')
        token = auth[7:] if auth.lower().startswith('bearer ') else ''
        if not secret or not token or not hmac.compare_digest(token, secret):
            raise HTTPException(401, 'Unauthorized')
        try:
            envelope = await request.json()
        except Exception:  # noqa: BLE001
            envelope = {}
        if not isinstance(envelope, dict):
            raise HTTPException(400, 'Invalid body')
        run_id = request.headers.get('x-webhook-id') or envelope.get('run_id') or datetime.now(timezone.utc).isoformat()[:13]
        res = await db.cron_runs.update_one({'id': f'lecture-offers:{run_id}'}, {'$setOnInsert': {'at': datetime.now(timezone.utc).isoformat()}}, upsert=True)
        if res.upserted_id is None:
            return {'accepted': True, 'duplicate': True}

        async def job():
            try:
                logger.info('lecture offers sent: %s', await send_offers())
            except Exception as exc:  # noqa: BLE001
                logger.error('lecture offers failed: %s', exc)
        background.add_task(job)
        return {'accepted': True}

    return router
