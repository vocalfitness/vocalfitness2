"""Post-lecture 48h window: alert emails (24h / 1h before resources switch off), cron, admin simulator."""
import asyncio
import hmac
import logging
import os
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from routers.crm_common import safe_send
from routers.lecture_extras import _btn, _p
from routers.lectures import _load
from utils import resource_registry as rr

logger = logging.getLogger(__name__)
_html = __import__('html')


def alert_html(d: dict, name: str, lang: str, site: str, key: str) -> tuple:
    it = lang != 'en'
    name = _html.escape(name)
    when = ('tra 24 ore' if key == '24h' else "tra un'ora") if it else ('in 24 hours' if key == '24h' else 'in one hour')
    subj = (f"Le tue risorse Vocal Fitness si spengono {when}" if it else f"Your Vocal Fitness resources switch off {when}")
    body = (_p(f"{'Ciao' if it else 'Hi'} {name},")
            + _p((f"con <b>{d['title']}</b> hai avuto accesso a libreria fonetica, Vocal Lab e alle lezioni su vocali e consonanti. L'accesso incluso nella lecture <b>si spegne {when}</b>."
                  if it else f"with <b>{d['title']}</b> you got access to the phonetic library, the Vocal Lab and the vowel and consonant lessons. The access included with the lecture <b>switches off {when}</b>."))
            + _p('Abbonati per tenerle: continui da dove sei arrivato, la lecture resta comunque tua.' if it else 'Subscribe to keep them: you carry on where you left off, and the lecture stays yours.')
            + _btn(f"{site}/{d['slug']}?abbonati=1", 'Abbonati e tieni le risorse' if it else 'Subscribe and keep the resources')
            + _p('Prof. Steve Dapper · Vocal Fitness®'))
    return subj, body


class InboxIn(BaseModel):
    email: str = Field('', max_length=200, pattern=r'^$|^[^@\s]+@[^@\s]+\.[^@\s]+$')


class SimulateIn(BaseModel):
    hours_since_end: float | None = Field(None, ge=-240, le=240)


def build_lecture_window_router(db, get_crm_user, site: str) -> APIRouter:
    router = APIRouter()

    async def send_alerts() -> int:
        sent = 0
        for res in list((await rr.registry.all()).values()):
            if res.get('kind') != 'lecture' or not res.get('active', True):
                continue
            slug = rr.lecture_slug(res)
            w = rr.registry.window(slug)
            if w['phase'] != 'window' or w['remaining_s'] > 86400:
                continue
            key = '1h' if w['remaining_s'] <= 3600 else '24h'
            mark = f"{w['ends_at']}|{key}"
            try:
                d = _load(slug)
            except HTTPException:
                continue
            if res.get('simulated'):
                sent += await simulate_alerts(d, slug, key, mark)
                continue
            q = {'role': 'lecture', 'lectures': slug, 'lectures_disabled': {'$ne': slug}, f'window_alerts.{slug}': {'$ne': mark}}
            async for u in db.users.find(q, {'_id': 0}):
                subj, html = alert_html(d, u.get('full_name', ''), u.get('language', 'it'), site, key)
                if await asyncio.to_thread(safe_send, u.get('email') or u['username'], subj, html):
                    await db.users.update_one({'id': u['id']}, {'$addToSet': {f'window_alerts.{slug}': mark}})
                    sent += 1
        return sent

    async def simulate_alerts(d: dict, slug: str, key: str, mark: str) -> int:
        """Simulated end date: nothing reaches attendees. Log what would go out; one sample to the test inbox."""
        if await db.lecture_alert_previews.find_one({'slug': slug, 'mark': mark}):
            return 0
        q = {'role': 'lecture', 'lectures': slug, 'lectures_disabled': {'$ne': slug}}
        users = await db.users.find(q, {'_id': 0, 'full_name': 1, 'email': 1, 'username': 1, 'language': 1}).to_list(5000)
        subj, html = alert_html(d, users[0].get('full_name', '') if users else 'Test', 'it', site, key)
        inbox = ((await db.lms_config.find_one({'key': 'lecture_test_inbox'}, {'_id': 0})) or {}).get('value', '')
        delivered = bool(inbox) and await asyncio.to_thread(safe_send, inbox, f'[SIMULAZIONE · {len(users)} destinatari non contattati] {subj}', html)
        await db.lecture_alert_previews.insert_one({'slug': slug, 'mark': mark, 'key': key, 'subject': subj, 'at': datetime.now(timezone.utc).isoformat(),
                                                    'would_reach': [u.get('email') or u['username'] for u in users], 'test_inbox': inbox if delivered else ''})
        return 0

    @router.post('/cron/lecture-alerts', status_code=202)
    async def cron_alerts(request: Request, background: BackgroundTasks):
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
        run_id = request.headers.get('x-webhook-id') or envelope.get('run_id') or datetime.now(timezone.utc).isoformat()[:16]
        res = await db.cron_runs.update_one({'id': f'lecture-alerts:{run_id}'}, {'$setOnInsert': {'at': datetime.now(timezone.utc).isoformat()}}, upsert=True)
        if res.upserted_id is None:
            return {'accepted': True, 'duplicate': True}

        async def job():
            try:
                logger.info('lecture window alerts sent: %s', await send_alerts())
            except Exception as exc:  # noqa: BLE001
                logger.error('lecture window alerts failed: %s', exc)
        background.add_task(job)
        return {'accepted': True}

    @router.get('/admin/lectures/{slug}/window')
    async def get_window(slug: str, _: dict = Depends(get_crm_user)):
        reg = (await rr.registry.all()).get(f'lecture-{slug}') or {}
        return {**rr.registry.window(slug), 'simulated': bool(reg.get('simulated'))}

    @router.get('/admin/lectures/{slug}/window/previews')
    async def previews(slug: str, _: dict = Depends(get_crm_user)):
        inbox = ((await db.lms_config.find_one({'key': 'lecture_test_inbox'}, {'_id': 0})) or {}).get('value', '')
        items = await db.lecture_alert_previews.find({'slug': slug}, {'_id': 0}).sort('at', -1).to_list(50)
        return {'test_inbox': inbox, 'items': items}

    @router.put('/admin/lectures/window/test-inbox')
    async def set_inbox(body: InboxIn, _: dict = Depends(get_crm_user)):
        await db.lms_config.update_one({'key': 'lecture_test_inbox'}, {'$set': {'value': body.email.strip()}}, upsert=True)
        return {'test_inbox': body.email.strip()}

    @router.put('/admin/lectures/{slug}/window/simulate')
    async def simulate(slug: str, body: SimulateIn, _: dict = Depends(get_crm_user)):
        """Moves the lecture end so all phases can be checked; null = no end date (legacy rule)."""
        _load(slug)
        ends = '' if body.hours_since_end is None else (datetime.now(timezone.utc) - timedelta(hours=body.hours_since_end)).isoformat()
        r = await rr.registry.coll.update_one({'id': f'lecture-{slug}'}, {'$set': {'ends_at': ends, 'simulated': bool(ends)}})
        if not r.matched_count:
            raise HTTPException(404, 'Lecture non registrata')
        rr.registry.invalidate()
        await rr.registry.all()
        return {**rr.registry.window(slug), 'simulated': bool(ends)}

    @router.post('/admin/lectures/{slug}/window/alerts')
    async def run_alerts(slug: str, _: dict = Depends(get_crm_user)):
        _load(slug)
        return {'sent': await send_alerts()}

    return router
