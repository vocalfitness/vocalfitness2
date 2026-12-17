"""Vocal Tract Lab (Samuel-style) helpers: text-to-speech source, word-timed transcription, text→IPA."""
from __future__ import annotations

import asyncio
import hashlib
import io
import json
import re
from datetime import datetime, timezone

from bson.binary import Binary
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field, field_validator

from zoneinfo import ZoneInfo

from asr import whisper, with_openai_key
from utils.access import can

PHONES = ['p', 'b', 't', 'd', 'k', 'ɡ', 'm', 'n', 'ŋ', 'f', 'v', 'θ', 'ð', 's', 'z', 'ʃ', 'ʒ', 'h', 'tʃ', 'dʒ', 'l', 'r', 'j', 'w',
          'iː', 'i', 'ɪ', 'e', 'ɛ', 'æ', 'ʌ', 'ɒ', 'ɑ', 'ɑː', 'ɔ', 'ɔː', 'ʊ', 'u', 'uː', 'ə', 'ɜː', 'ɝ', 'ɚ',
          'eɪ', 'aɪ', 'ɔɪ', 'aʊ', 'əʊ', 'oʊ', 'ɪə', 'eə', 'ʊə']
VOICES = {'RP': 'fable', 'GA': 'alloy'}
MAX_CHARS = 300


def _not_blank(v: str) -> str:
    if not v.strip():
        raise ValueError('text is blank')
    return v.strip()


class TtsIn(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_CHARS)
    dialect: str = 'GA'
    speed: float = Field(default=1.0, ge=0.5, le=1.5)

    @field_validator('text')
    @classmethod
    def _clean(cls, v: str) -> str:
        return _not_blank(v)


class G2pIn(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_CHARS)
    dialect: str = 'GA'

    @field_validator('text')
    @classmethod
    def _clean(cls, v: str) -> str:
        return _not_blank(v)


# Estimated OpenAI list prices (USD) used only for the Lab's daily spending cap.
PRICE_WHISPER_MIN = 0.006
PRICE_GPT4O_IN, PRICE_GPT4O_OUT = 2.5e-6, 10e-6
PRICE_TTS_HD_CHAR = 30e-6
DEFAULT_DAILY_USD = 3.0
CAP_MSG = ('Il Laboratorio ha raggiunto il limite di utilizzo previsto per oggi. '
           'Torna domani: le frasi che hai già provato restano ascoltabili.')


def _today() -> str:
    return datetime.now(ZoneInfo('Europe/Rome')).date().isoformat()


class BudgetIn(BaseModel):
    daily_usd: float = Field(ge=0, le=1000)


def _hash(*parts) -> str:
    return hashlib.sha256('|'.join(map(str, parts)).encode()).hexdigest()


def build_vocal_lab_router(db, get_admin_user, get_current_user) -> APIRouter:
    router = APIRouter(prefix='/vocal-lab')

    async def lab_user(user: dict = Depends(get_current_user)) -> dict:
        if not await can("vocal-lab", user):
            raise HTTPException(403, 'Il Laboratorio è riservato agli abbonati')
        return user

    async def cap() -> float:
        doc = await db.lms_config.find_one({'key': 'vocal_lab_budget'}, {'_id': 0}) or {}
        return float(doc.get('daily_usd', DEFAULT_DAILY_USD))

    async def guard():
        spent = await db.vocal_lab_spend.find_one({'_id': _today()}) or {}
        if spent.get('usd', 0) >= await cap():
            raise HTTPException(429, CAP_MSG)

    async def spend(kind: str, usd: float):
        await db.vocal_lab_spend.update_one({'_id': _today()}, {'$inc': {'usd': usd, 'calls': 1, f'by.{kind}': usd}}, upsert=True)

    @router.get('/admin/budget')
    async def get_budget(_: dict = Depends(get_admin_user)):
        s = await db.vocal_lab_spend.find_one({'_id': _today()}) or {}
        return {'day': _today(), 'daily_usd': await cap(), 'spent_usd': round(s.get('usd', 0), 4),
                'calls': s.get('calls', 0), 'by': {k: round(v, 4) for k, v in (s.get('by') or {}).items()}}

    @router.put('/admin/budget')
    async def put_budget(body: BudgetIn, admin: dict = Depends(get_admin_user)):
        await db.lms_config.update_one({'key': 'vocal_lab_budget'}, {'$set': {
            'key': 'vocal_lab_budget', 'daily_usd': body.daily_usd, 'updated_at': datetime.now(timezone.utc).isoformat()}}, upsert=True)
        return await get_budget(admin)

    @router.post('/tts')
    async def tts(body: TtsIn, _: dict = Depends(lab_user)):
        from routers.shadowing import tts_audio
        from utils.studio_model import voice_for
        text = body.text.strip()
        accent = 'UK' if body.dialect == 'RP' else 'US'
        voice = voice_for('RP' if accent == 'UK' else 'AmE')
        h = _hash(text, voice, body.speed)
        hit = await db.vocal_lab_tts.find_one({'_id': h})
        if hit:
            return Response(content=bytes(hit['audio']), media_type='audio/mpeg')
        await guard()
        try:
            audio = await asyncio.to_thread(tts_audio, text, accent, body.speed)
        except Exception as exc:  # noqa: BLE001
            t = str(exc).lower()
            msg = 'Crediti ElevenLabs esauriti' if any(k in t for k in ('quota', 'credit', 'insufficient', '402')) else 'Voce sintetica non disponibile, riprova tra poco'
            raise HTTPException(502, msg)
        now = datetime.now(timezone.utc)
        await db.vocal_lab_tts.update_one({'_id': h}, {'$set': {
            'audio': Binary(audio), 'text': text, 'voice': voice, 'provider': 'elevenlabs', 'chars': len(text),
            'month': now.strftime('%Y-%m'), 'created_at': now.isoformat()}}, upsert=True)
        return Response(content=audio, media_type='audio/mpeg')

    @router.get('/admin/tts-usage')
    async def tts_usage(_: dict = Depends(get_admin_user)):
        rows = await db.vocal_lab_tts.aggregate([
            {'$match': {'provider': 'elevenlabs'}},
            {'$group': {'_id': '$month', 'chars': {'$sum': '$chars'}, 'clips': {'$sum': 1}}},
            {'$sort': {'_id': -1}}, {'$limit': 12}]).to_list(12)
        month = datetime.now(timezone.utc).strftime('%Y-%m')
        cur = next((r for r in rows if r['_id'] == month), {'chars': 0, 'clips': 0})
        return {'month': month, 'credits': cur['chars'], 'clips': cur['clips'],
                'history': [{'month': r['_id'], 'credits': r['chars'], 'clips': r['clips']} for r in rows]}

    @router.post('/transcribe')
    async def transcribe(file: UploadFile = File(...), prompt: str = Form(''), _: dict = Depends(lab_user)):
        data = await file.read()
        if not data or len(data) > 10 * 1024 * 1024:
            raise HTTPException(400, 'Audio vuoto o troppo grande')

        def opener():
            buf = io.BytesIO(data)
            buf.name = file.filename or 'clip.webm'
            return buf
        await guard()
        try:
            r = await whisper(opener, 'vocal_lab', language='en', response_format='verbose_json',
                              timestamp_granularities=['word'], prompt=prompt[:200] or None)
        except Exception:  # noqa: BLE001
            raise HTTPException(502, 'Trascrizione non disponibile, riprova tra poco')
        g = (lambda o, k: o.get(k) if isinstance(o, dict) else getattr(o, k, None))
        await spend('whisper', max(1.0, float(g(r, 'duration') or 0)) / 60 * PRICE_WHISPER_MIN)
        words = [{'word': g(w, 'word'), 'start': float(g(w, 'start')), 'end': float(g(w, 'end'))} for w in (g(r, 'words') or [])]
        return {'text': g(r, 'text'), 'words': words}

    @router.post('/g2p')
    async def g2p(body: G2pIn, _: dict = Depends(lab_user)):
        from emergentintegrations.llm.chat import LlmChat, UserMessage
        dialect = 'RP' if body.dialect == 'RP' else 'GA'
        text = body.text.strip()
        h = _hash('g2p-v4', text.lower(), dialect)
        hit = await db.vocal_lab_g2p.find_one({'_id': h}, {'_id': 0, 'words': 1})
        if hit:
            return {'words': hit['words'], 'dialect': dialect}
        accent = 'British Received Pronunciation (non-rhotic)' if dialect == 'RP' else 'General American (rhotic, use ɝ/ɚ for r-coloured vowels, oʊ, ɑ, ɔ, i, u, ɛ)'
        system = (f'You are a phonetician. Transcribe English text into broad IPA for {accent}. '
                  f'Use ONLY these phone symbols: {" ".join(PHONES)}. '
                  'Every phone is a separate array element from the list (in General American write post-vocalic r as a separate "r" after the vowel, e.g. your → j, ʊ, r). Reply with JSON only: {"words":[{"word":"hello","phones":["h","ə","l","oʊ"]}]} — one entry per word, in order, include EVERY word (also short function words like of, a, to, and), no punctuation entries.')
        await guard()
        try:
            raw = await with_openai_key('vocal_lab_g2p', lambda key: LlmChat(
                api_key=key, session_id=f'g2p-{h[:12]}', system_message=system).with_model('openai', 'gpt-4o').send_message(UserMessage(text=text)))
            await spend('ipa', (len(system) + len(text)) / 4 * PRICE_GPT4O_IN + len(raw) / 4 * PRICE_GPT4O_OUT)
            m = re.search(r'\{.*\}', raw, re.S)
            words = json.loads(m.group(0))['words']
        except Exception:  # noqa: BLE001
            raise HTTPException(502, 'Trascrizione IPA non disponibile, riprova tra poco')
        clean = [{'word': str(w.get('word', '')), 'phones': [p for p in w.get('phones', []) if p in PHONES]} for w in words]
        clean = [w for w in clean if w['phones']]
        await db.vocal_lab_g2p.update_one({'_id': h}, {'$set': {'words': clean, 'text': text, 'dialect': dialect}}, upsert=True)
        return {'words': clean, 'dialect': dialect}

    return router
