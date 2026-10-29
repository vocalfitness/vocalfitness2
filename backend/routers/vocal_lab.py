"""Vocal Tract Lab (Samuel-style) helpers: text-to-speech source, word-timed transcription, text→IPA."""
from __future__ import annotations

import hashlib
import io
import json
import os
import re
from datetime import datetime, timezone

from bson.binary import Binary
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field, field_validator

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


def _key() -> str:
    return os.environ['EMERGENT_LLM_KEY']


def _hash(*parts) -> str:
    return hashlib.sha256('|'.join(map(str, parts)).encode()).hexdigest()


def build_vocal_lab_router(db) -> APIRouter:
    router = APIRouter(prefix='/vocal-lab')

    @router.post('/tts')
    async def tts(body: TtsIn):
        from emergentintegrations.llm.openai import OpenAITextToSpeech
        text = body.text.strip()
        voice = VOICES.get(body.dialect, 'alloy')
        h = _hash(text, voice, body.speed)
        hit = await db.vocal_lab_tts.find_one({'_id': h})
        if hit:
            return Response(content=bytes(hit['audio']), media_type='audio/mpeg')
        try:
            audio = await OpenAITextToSpeech(api_key=_key()).generate_speech(
                text=text, model='tts-1-hd', voice=voice, speed=body.speed, response_format='mp3')
        except Exception as e:  # noqa: BLE001
            raise HTTPException(502, f'TTS non disponibile: {e}')
        await db.vocal_lab_tts.update_one({'_id': h}, {'$set': {
            'audio': Binary(audio), 'text': text, 'voice': voice, 'created_at': datetime.now(timezone.utc).isoformat()}}, upsert=True)
        return Response(content=audio, media_type='audio/mpeg')

    @router.post('/transcribe')
    async def transcribe(file: UploadFile = File(...), prompt: str = Form('')):
        from emergentintegrations.llm.openai import OpenAISpeechToText
        data = await file.read()
        if not data or len(data) > 10 * 1024 * 1024:
            raise HTTPException(400, 'Audio vuoto o troppo grande')
        buf = io.BytesIO(data)
        buf.name = file.filename or 'clip.webm'
        try:
            r = await OpenAISpeechToText(api_key=_key()).transcribe(
                file=buf, model='whisper-1', language='en', response_format='verbose_json',
                timestamp_granularities=['word'], prompt=prompt[:200] or None)
        except Exception as e:  # noqa: BLE001
            raise HTTPException(502, f'Trascrizione non disponibile: {e}')
        g = (lambda o, k: o.get(k) if isinstance(o, dict) else getattr(o, k, None))
        words = [{'word': g(w, 'word'), 'start': float(g(w, 'start')), 'end': float(g(w, 'end'))} for w in (g(r, 'words') or [])]
        return {'text': g(r, 'text'), 'words': words}

    @router.post('/g2p')
    async def g2p(body: G2pIn):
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
        chat = LlmChat(api_key=_key(), session_id=f'g2p-{h[:12]}', system_message=system).with_model('openai', 'gpt-4o')
        try:
            raw = await chat.send_message(UserMessage(text=text))
            m = re.search(r'\{.*\}', raw, re.S)
            words = json.loads(m.group(0))['words']
        except Exception as e:  # noqa: BLE001
            raise HTTPException(502, f'Trascrizione IPA non disponibile: {e}')
        clean = [{'word': str(w.get('word', '')), 'phones': [p for p in w.get('phones', []) if p in PHONES]} for w in words]
        clean = [w for w in clean if w['phones']]
        await db.vocal_lab_g2p.update_one({'_id': h}, {'$set': {'words': clean, 'text': text, 'dialect': dialect}}, upsert=True)
        return {'words': clean, 'dialect': dialect}

    return router
