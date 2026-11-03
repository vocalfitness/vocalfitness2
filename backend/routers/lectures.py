"""Lectures (event pages) — content served only to signed-in portal users; admins tune video clip times."""
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator

DATA = Path(__file__).resolve().parent.parent / 'data' / 'lectures'


class ClipTimes(BaseModel):
    start: int = Field(ge=0, le=6 * 3600)
    end: Optional[int] = Field(default=None, ge=1, le=6 * 3600)

    @model_validator(mode='after')
    def _order(self):
        if self.end is not None and self.end <= self.start:
            raise ValueError('end must be after start')
        return self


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

    @router.get('/lectures')
    async def list_lectures(_: dict = Depends(get_current_user)):
        out = []
        for p in sorted(DATA.glob('*.json')):
            d = json.loads(p.read_text(encoding='utf-8'))
            out.append({'slug': d['slug'], 'title': d['title'], 'tagline': d['tagline'], 'date': d['meta']['date'], 'venue': d['meta']['venue']})
        return out

    @router.get('/lectures/{slug}')
    async def get_lecture(slug: str, _: dict = Depends(get_current_user)):
        return await with_clip_times(_load(slug))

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
