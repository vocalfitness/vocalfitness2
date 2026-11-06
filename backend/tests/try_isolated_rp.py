"""Try a few ways to get a clean isolated /æ/ from George. Writes only to /tmp. ~1-3 credits per try."""
import os
import sys

import requests
from dotenv import load_dotenv
from openai import OpenAI

load_dotenv('/app/backend/.env')
sys.path.insert(0, '/app/backend')
from utils.studio_model import voice_for  # noqa: E402

KEY = os.environ['ELEVENLABS_API_KEY']
VOICE = voice_for('RP')
oa = OpenAI(api_key=os.environ['OPENAI_API_KEY'])
VARIANTS = [
    ('multi_v2 ph=æ surface a', 'eleven_multilingual_v2', '<phoneme alphabet="ipa" ph="æ">a</phoneme>'),
    ('flash_v2 ph=æ', 'eleven_flash_v2', '<phoneme alphabet="ipa" ph="æ">æ</phoneme>'),
    ('turbo_v2 ph=æ surface a', 'eleven_turbo_v2', '<phoneme alphabet="ipa" ph="æ">a</phoneme>'),
    ('multi_v2 ph=æː', 'eleven_multilingual_v2', '<phoneme alphabet="ipa" ph="æː">a</phoneme>'),
    ('flash_v2 ph=æː', 'eleven_flash_v2', '<phoneme alphabet="ipa" ph="æː">a</phoneme>'),
]
for i, (name, model, text) in enumerate(VARIANTS):
    r = requests.post(f'https://api.elevenlabs.io/v1/text-to-speech/{VOICE}?output_format=mp3_44100_128',
                      headers={'xi-api-key': KEY}, json={'text': text, 'model_id': model,
                      'voice_settings': {'stability': 0.42, 'similarity_boost': 0.88, 'style': 0.05, 'use_speaker_boost': True}}, timeout=60)
    if r.status_code != 200:
        print(name, 'ERR', r.status_code, r.text[:120]); continue
    open(f'/tmp/iso_{i}.mp3', 'wb').write(r.content)
    t = oa.audio.transcriptions.create(model='whisper-1', file=('a.mp3', r.content), language='en').text
    print(f'{i} {name:<28} {len(r.content)//1024:>3} KB  ~{len(r.content)/16000:.2f}s  heard={t!r}')
