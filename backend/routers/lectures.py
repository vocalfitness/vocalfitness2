"""Lectures (event pages) — content served only to signed-in portal users."""
import json
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException

DATA = Path(__file__).resolve().parent.parent / 'data' / 'lectures'


def _load(slug: str) -> dict:
    p = DATA / f'{slug}.json'
    if not p.is_file():
        raise HTTPException(404, 'Lecture non trovata')
    return json.loads(p.read_text(encoding='utf-8'))


def build_lectures_router(get_current_user) -> APIRouter:
    router = APIRouter(prefix='/lectures')

    @router.get('')
    async def list_lectures(_: dict = Depends(get_current_user)):
        out = []
        for p in sorted(DATA.glob('*.json')):
            d = json.loads(p.read_text(encoding='utf-8'))
            out.append({'slug': d['slug'], 'title': d['title'], 'tagline': d['tagline'], 'date': d['meta']['date'], 'venue': d['meta']['venue']})
        return out

    @router.get('/{slug}')
    async def get_lecture(slug: str, _: dict = Depends(get_current_user)):
        if not slug.replace('-', '').isalnum():
            raise HTTPException(404, 'Lecture non trovata')
        return _load(slug)

    return router
