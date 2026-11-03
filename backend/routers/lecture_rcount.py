"""Post-vocalic /r/ listening counter: first-attempt scoring, live class leaderboard, CRM results."""
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from routers.lectures import _load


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
        out.setdefault(r['user_id'], {})[r['clip_id']] = {k: r[k] for k in ('score', 'caught', 'real', 'taps')}
    return out


def build_lecture_rcount_router(db, get_current_user) -> APIRouter:
    router = APIRouter()

    def check(slug: str, user: dict) -> dict:
        d = _load(slug)
        if user.get('role') == 'lecture' and slug not in (user.get('lectures') or []):
            raise HTTPException(403, 'Non sei registrato a questa lecture')
        return d

    @router.post('/lectures/{slug}/rcount')
    async def submit(slug: str, body: RCountIn, user: dict = Depends(get_current_user)):
        v = r_clip(check(slug, user), body.clip_id)
        res = score_taps(v, body.taps)
        doc = {'slug': slug, 'clip_id': body.clip_id, 'user_id': user['id'], 'name': short_name(user.get('full_name') or user.get('username')),
               **{k: res[k] for k in ('score', 'caught', 'real', 'taps', 'missed')}, 'created_at': datetime.now(timezone.utc).isoformat()}
        r = await db.lecture_rcounts.update_one({'slug': slug, 'clip_id': body.clip_id, 'user_id': user['id']}, {'$setOnInsert': doc}, upsert=True)
        first = await db.lecture_rcounts.find_one({'slug': slug, 'clip_id': body.clip_id, 'user_id': user['id']}, {'_id': 0, 'user_id': 0})
        return {'counted': r.upserted_id is not None, 'attempt': res, 'first': first}

    @router.get('/lectures/{slug}/rcount/{clip_id}/leaderboard')
    async def leaderboard(slug: str, clip_id: str, user: dict = Depends(get_current_user)):
        r_clip(check(slug, user), clip_id)
        rows = await db.lecture_rcounts.find({'slug': slug, 'clip_id': clip_id}, {'_id': 0, 'missed': 0}) \
            .sort([('score', -1), ('created_at', 1)]).to_list(500)
        mine = next((i + 1 for i, x in enumerate(rows) if x['user_id'] == user['id']), None)
        return {'total': len(rows), 'my_rank': mine,
                'rows': [{'name': x['name'], 'score': x['score'], 'caught': x['caught'], 'real': x['real'], 'taps': x['taps']} for x in rows[:20]]}

    return router
