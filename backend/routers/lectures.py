"""Lectures (event pages) — content served only to signed-in portal users; admins tune video clip times."""
import asyncio
import copy
import json
import logging
import os
import re
import smtplib
import uuid
from datetime import datetime, timedelta, timezone
from email.mime.text import MIMEText
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, field_validator, model_validator

from utils import resource_registry as rr
from utils.security import create_access_token, get_password_hash

logger = logging.getLogger(__name__)
EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")
PUBLIC_KEYS = ('slug', 'title', 'subtitle', 'tagline', 'meta', 'speaker', 'promise')

DATA = Path(__file__).resolve().parent.parent / 'data' / 'lectures'


class ClipTimes(BaseModel):
    start: int = Field(ge=0, le=6 * 3600)
    end: Optional[int] = Field(default=None, ge=1, le=6 * 3600)

    @model_validator(mode='after')
    def _order(self):
        if self.end is not None and self.end <= self.start:
            raise ValueError('end must be after start')
        return self


class LectureSignup(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(max_length=200)
    password: str = Field(min_length=8, max_length=128)
    degree_course: str = Field(min_length=2, max_length=200)
    university: str = Field(min_length=2, max_length=200)
    language: str = 'it'

    @field_validator('full_name', 'degree_course', 'university')
    @classmethod
    def _strip(cls, v: str) -> str:
        if len(v.strip()) < 2:
            raise ValueError('campo obbligatorio')
        return v.strip()

    @field_validator('email')
    @classmethod
    def _email(cls, v: str) -> str:
        v = v.strip().lower()
        if not EMAIL_RE.match(v):
            raise ValueError('Email non valida')
        return v


def _notify(lead: dict, title: str) -> None:
    pw = os.environ.get('SMTP_PASSWORD')
    if not pw:
        logger.info('SMTP not configured — lecture signup notification skipped')
        return
    user = os.environ.get('SMTP_USER')
    body = (f"Nuova registrazione alla lecture \"{title}\"\n\nNome: {lead['name']}\nEmail: {lead['email']}\n"
            f"Corso di laurea: {lead['degree_course']}\nAteneo: {lead['university']}\n")
    msg = MIMEText(body, 'plain', 'utf-8')
    msg['Subject'] = "Nuova registrazione Lecture · " + " ".join(str(lead['name']).split())
    msg['From'] = user
    msg['To'] = 'admissions@vocalfitness.org'
    with smtplib.SMTP(os.environ.get('SMTP_SERVER'), int(os.environ.get('SMTP_PORT', '587'))) as srv:
        srv.starttls()
        srv.login(user, pw)
        srv.send_message(msg)


def _load(slug: str) -> dict:
    if not slug.replace('-', '').isalnum():
        raise HTTPException(404, 'Lecture non trovata')
    p = DATA / f'{slug}.json'
    if not p.is_file():
        raise HTTPException(404, 'Lecture non trovata')
    return json.loads(p.read_text(encoding='utf-8'))


def build_lectures_router(db, get_current_user, get_admin_user) -> APIRouter:
    router = APIRouter()

    async def with_clip_times(d: dict) -> dict:
        saved = {s['clip_id']: s async for s in db.lecture_clip_settings.find({'slug': d['slug']}, {'_id': 0})}
        for v in d.get('videos', []):
            s = saved.get(v['id'])
            if s:
                v['start'], v['end'] = s['start'], s.get('end')
        return d

    def summaries():
        out = []
        for p in sorted(DATA.glob('*.json')):
            d = json.loads(p.read_text(encoding='utf-8'))
            out.append({'slug': d['slug'], 'title': d['title'], 'tagline': d['tagline'], 'subtitle': d['subtitle'],
                        'date': d['meta']['date'], 'time': d['meta']['time'], 'venue': d['meta']['venue']})
        return out

    async def gate(slug: str, user: dict) -> None:
        st = await rr.registry.lecture_status(slug, user)
        if st == 'upsell':
            raise HTTPException(403, 'upsell')
        if st != 'open':
            raise HTTPException(403, 'Non hai accesso a questa lecture')

    @router.get('/lectures/public')
    async def public_lectures():
        return summaries()

    @router.get('/lectures/public/{slug}')
    async def public_lecture(slug: str):
        d = _load(slug)
        return {k: d[k] for k in PUBLIC_KEYS}

    @router.post('/lectures/{slug}/register', status_code=201)
    async def register(slug: str, body: LectureSignup, request: Request):
        d = _load(slug)
        if not (await rr.registry.all()).get(f'lecture-{slug}', {}).get('active'):
            raise HTTPException(403, 'Le iscrizioni a questa lecture sono chiuse')
        hops = [h.strip() for h in request.headers.get('x-forwarded-for', '').split(',') if h.strip()]
        ip = hops[-1] if hops else (request.client.host if request.client else '')
        since = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
        if await db.lecture_signup_attempts.count_documents({'ip': ip, 'at': {'$gte': since}}) >= 10:
            raise HTTPException(429, 'Troppi tentativi, riprova tra un\'ora')
        now = datetime.now(timezone.utc).isoformat()
        await db.lecture_signup_attempts.insert_one({'ip': ip, 'at': now})
        if await db.users.find_one({'$or': [{'email': body.email}, {'username': body.email}]}, {'_id': 1}):
            raise HTTPException(409, 'Esiste già un account con questa email: accedi con le tue credenziali')
        user = {
            'id': str(uuid.uuid4()), 'username': body.email, 'email': body.email, 'full_name': body.full_name,
            'hashed_password': get_password_hash(body.password), 'role': 'lecture', 'is_admin': False, 'is_active': True,
            'degree_course': body.degree_course, 'university': body.university, 'lectures': [slug],
            'source': f'lecture:{slug}', 'created_at': now, 'language': 'en' if body.language == 'en' else 'it',
        }
        await db.users.insert_one(dict(user))
        lead = {
            'id': str(uuid.uuid4()), 'name': body.full_name, 'email': body.email, 'phone': '', 'sector': 'education',
            'englishLevel': '', 'age': '', 'preferredDay': '', 'preferredTime': '', 'type': 'lecture', 'language': body.language,
            'status': 'new', 'created_at': now, 'email_sent': False, 'role': 'Studente', 'nativeLanguage': '', 'motivation': '',
            'source': f'lecture:{slug}', 'degree_course': body.degree_course, 'university': body.university,
            'message': f"Registrazione alla lecture \"{d['title']}\" · Corso: {body.degree_course} · Ateneo: {body.university}",
            'user_id': user['id'],
        }
        try:
            await asyncio.to_thread(_notify, lead, d['title'])
            lead['email_sent'] = True
        except Exception as exc:  # noqa: BLE001
            logger.error('lecture signup notification failed: %s', exc)
        await db.bookings.insert_one(dict(lead))
        from routers.crm_common import safe_send
        from routers.lecture_extras import welcome_html
        subj, html = welcome_html(d, body.full_name, user['language'], os.environ['FRONTEND_URL'].rstrip('/'))
        asyncio.create_task(asyncio.to_thread(safe_send, body.email, subj, html))
        token = create_access_token(data={'sub': user['username']})
        return {'access_token': token, 'token_type': 'bearer', 'user': {
            'id': user['id'], 'username': user['username'], 'email': user['email'], 'full_name': user['full_name'],
            'role': 'lecture', 'created_at': now}}

    @router.get('/lectures')
    async def list_lectures(user: dict = Depends(get_current_user)):
        out = []
        for x in summaries():
            st = await rr.registry.lecture_status(x['slug'], user)
            if st != 'closed':
                out.append({**x, 'status': st})
        return out

    @router.get('/lectures/{slug}')
    async def get_lecture(slug: str, user: dict = Depends(get_current_user)):
        _load(slug)
        await gate(slug, user)
        d = copy.deepcopy(await with_clip_times(_load(slug)))
        paths = await rr.registry.by_path()
        for tool in d.get('tools', []):
            rid = paths.get(tool.get('url'))
            if rid:
                tool['resource'], tool['open'] = rid, await rr.registry.can(rid, user)
        d['window'] = rr.registry.window(slug)
        return d

    @router.get('/admin/lectures/{slug}/clips')
    async def get_clips(slug: str, _: dict = Depends(get_admin_user)):
        d = await with_clip_times(_load(slug))
        return {'slug': slug, 'title': d['title'], 'videos': d.get('videos', [])}

    @router.put('/admin/lectures/{slug}/clips/{clip_id}')
    async def set_clip(slug: str, clip_id: str, body: ClipTimes, admin: dict = Depends(get_admin_user)):
        d = _load(slug)
        if not any(v['id'] == clip_id for v in d.get('videos', [])):
            raise HTTPException(404, 'Clip non trovata')
        await db.lecture_clip_settings.update_one(
            {'slug': slug, 'clip_id': clip_id},
            {'$set': {'start': body.start, 'end': body.end, 'updated_by': admin.get('username'), 'updated_at': datetime.now(timezone.utc).isoformat()}},
            upsert=True)
        return {'clip_id': clip_id, 'start': body.start, 'end': body.end}

    return router
