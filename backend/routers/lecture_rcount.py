"""Post-vocalic /r/ listening counter: first-attempt scoring, live class leaderboard, CRM results."""
import asyncio
import html as _html
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from routers.crm_common import safe_send
from routers.lectures import _load
from utils import resource_registry as rr


class RCountIn(BaseModel):
    clip_id: str = Field(min_length=1, max_length=80)
    taps: List[float] = Field(default_factory=list, max_length=500)


def r_clip(d: dict, clip_id: str) -> dict:
    v = next((x for x in d.get('videos', []) if x['id'] == clip_id and x.get('kind') == 'r'), None)
    if not v:
        raise HTTPException(404, 'Clip non trovata')
    return v


def score_taps(v: dict, taps: List[float]) -> dict:
    keys = [w for line in v.get('words', []) for w in line if w[2]]
    hit = set()
    for tp in sorted(taps):
        i = next((j for j, k in enumerate(keys) if j not in hit and tp - 2 <= k[0] <= tp + 0.3), None)
        if i is not None:
            hit.add(i)
    caught, real, n = len(hit), len(keys), len(taps)
    f1 = (2 * caught / (n + real)) if (n + real) else 0
    return {'caught': caught, 'real': real, 'taps': n, 'score': round(f1 * 100),
            'missed': [keys[j][1].strip('.,;:!?"') for j in range(real) if j not in hit]}


def short_name(full: str) -> str:
    parts = (full or '').split()
    if not parts:
        return 'Anonimo'
    return parts[0] if len(parts) == 1 else f'{parts[0]} {parts[-1][0].upper()}.'


async def rcount_by_user(db, slug: str) -> dict:
    out = {}
    async for r in db.lecture_rcounts.find({'slug': slug}, {'_id': 0}):
        out.setdefault(r['user_id'], {})[r['clip_id']] = {**{k: r[k] for k in ('score', 'caught', 'real', 'taps')}, 'summary_sent_at': r.get('summary_sent_at')}
    return out


def summary_html(d: dict, name: str, results: list, lang: str, site: str) -> tuple:
    it = lang != 'en'
    e = _html.escape
    p = lambda x: f'<p style="margin:0 0 14px;line-height:1.6">{x}</p>'
    blocks = ''
    for v, r in results:
        missed = list(dict.fromkeys(m.lower() for m in r.get('missed', [])))
        miss = ', '.join(f'<b>{e(m)}</b>' for m in missed) or ('nessuna, complimenti!' if it else 'none, well done!')
        blocks += (f'<div style="border:1px solid #e2e8f0;border-radius:12px;padding:14px 16px;margin:0 0 14px">'
                   f'<p style="margin:0 0 6px;font-weight:700">{e(v["label"])}</p>'
                   f'<p style="margin:0 0 6px">{"Punteggio" if it else "Score"}: <b>{r["score"]}/100</b> · '
                   f'{"/r/ prese" if it else "/r/ caught"}: {r["caught"]}/{r["real"]} · {"tocchi" if it else "taps"}: {r["taps"]}</p>'
                   f'<p style="margin:0">{"Le /r/ che ti sono sfuggite" if it else "The /r/ you missed"}: {miss}</p></div>')
    subj = f"{'Il tuo ascolto /r/' if it else 'Your /r/ listening'} · {d['title']}"
    body = (p(f"{'Ciao' if it else 'Hi'} {e(name)},")
            + p('ecco il risultato del tuo primo tentativo nel contatore delle /r/ dopo vocale:' if it
                else 'here is the result of your first attempt at counting post-vocalic /r/:')
            + blocks
            + p((f'Riascolta le clip e cerca le parole che ti sono sfuggite: <a href="{site}/{d["slug"]}#case-trump">apri la lecture</a>.') if it
                else f'Replay the clips and listen for the words you missed: <a href="{site}/{d["slug"]}#case-trump">open the lecture</a>.')
            + p('Prof. Steve Dapper · Vocal Fitness®'))
    return subj, body


def build_lecture_rcount_router(db, get_current_user, get_crm_user, site: str) -> APIRouter:
    router = APIRouter()
    site = site.rstrip('/')

    async def check(slug: str, user: dict) -> dict:
        d = _load(slug)
        if await rr.registry.lecture_status(slug, user) != 'open':
            raise HTTPException(403, 'Non hai accesso a questa lecture')
        return d

    @router.post('/lectures/{slug}/rcount')
    async def submit(slug: str, body: RCountIn, user: dict = Depends(get_current_user)):
        v = r_clip(await check(slug, user), body.clip_id)
        res = score_taps(v, body.taps)
        doc = {'slug': slug, 'clip_id': body.clip_id, 'user_id': user['id'], 'name': short_name(user.get('full_name') or user.get('username')),
               **{k: res[k] for k in ('score', 'caught', 'real', 'taps', 'missed')}, 'created_at': datetime.now(timezone.utc).isoformat()}
        r = await db.lecture_rcounts.update_one({'slug': slug, 'clip_id': body.clip_id, 'user_id': user['id']}, {'$setOnInsert': doc}, upsert=True)
        first = await db.lecture_rcounts.find_one({'slug': slug, 'clip_id': body.clip_id, 'user_id': user['id']}, {'_id': 0, 'user_id': 0})
        return {'counted': r.upserted_id is not None, 'attempt': res, 'first': first}

    @router.get('/lectures/{slug}/rcount/{clip_id}/leaderboard')
    async def leaderboard(slug: str, clip_id: str, user: dict = Depends(get_current_user)):
        r_clip(await check(slug, user), clip_id)
        admins = await db.users.distinct('id', {'role': 'admin'})
        rows = await db.lecture_rcounts.find({'slug': slug, 'clip_id': clip_id, 'user_id': {'$nin': admins}}, {'_id': 0, 'missed': 0}) \
            .sort([('score', -1), ('created_at', 1)]).to_list(500)
        mine = next((i + 1 for i, x in enumerate(rows) if x['user_id'] == user['id']), None)
        return {'total': len(rows), 'my_rank': mine,
                'rows': [{'name': x['name'], 'score': x['score'], 'caught': x['caught'], 'real': x['real'], 'taps': x['taps']} for x in rows[:20]]}

    @router.post('/admin/lectures/{slug}/rcount-summary')
    async def send_summaries(slug: str, resend: bool = False, _: dict = Depends(get_crm_user)):
        d = _load(slug)
        clips = {v['id']: v for v in d.get('videos', []) if v.get('kind') == 'r'}
        by_user = {}
        async for r in db.lecture_rcounts.find({'slug': slug}, {'_id': 0}):
            by_user.setdefault(r['user_id'], []).append(r)
        sem = asyncio.Semaphore(6)
        stats = {'sent': 0, 'failed': 0, 'skipped': 0}

        async def one(uid: str, rows: list):
            if not resend and all(r.get('summary_sent_at') for r in rows):
                stats['skipped'] += 1
                return
            u = await db.users.find_one({'id': uid}, {'_id': 0, 'email': 1, 'username': 1, 'full_name': 1, 'language': 1, 'role': 1})
            to = u and (u.get('email') or u.get('username'))
            if not u or u.get('role') == 'admin' or not to or '@' not in to:
                stats['skipped'] += 1
                return
            order = list(clips)
            results = [(clips[r['clip_id']], r) for r in sorted((r for r in rows if r['clip_id'] in clips), key=lambda r: order.index(r['clip_id']))]
            subj, html = summary_html(d, u.get('full_name') or '', results, u.get('language', 'it'), site)
            async with sem:
                ok = await asyncio.to_thread(safe_send, to, subj, html)
            if ok:
                stats['sent'] += 1
                await db.lecture_rcounts.update_many({'slug': slug, 'user_id': uid}, {'$set': {'summary_sent_at': datetime.now(timezone.utc).isoformat()}})
            else:
                stats['failed'] += 1

        await asyncio.gather(*(one(uid, rows) for uid, rows in by_user.items()))
        return stats

    return router
