"""Transcribe every TRAP clip (AmE + RP) with Whisper and compare with the Studio text. Read-only."""
import asyncio
import json
import os
import re
import sys

from dotenv import load_dotenv
from openai import AsyncOpenAI

load_dotenv('/app/backend/.env')
sys.path.insert(0, '/app/backend')
from storage_helper import init_storage, get_object  # noqa: E402


def read(path):
    p = f'/app/backend/uploads/{path}'
    if os.path.isfile(p):
        return open(p, 'rb').read()
    return get_object(path)[0]


state = json.load(open('/tmp/trap_state.json'))
client = AsyncOpenAI(api_key=os.environ['OPENAI_API_KEY'])
norm = lambda t: re.sub(r"[^a-z' ]", '', re.sub(r"\[([^\]|]+)\|[^\]]*\]", r"\1", t.lower())).split()  # noqa: E731


async def one(c):
    data = await asyncio.to_thread(read, c['url'][len('/api/uploads/'):])
    r = await client.audio.transcriptions.create(model='whisper-1', file=(c['key'] + '.mp3', data), language='en')
    heard = r.text.strip()
    ok = norm(heard) == norm(c['text']) if c['group'] != 'isolated' else True
    return c['key'], c['dialect'], c['text'], heard, ok, len(data)


async def main():
    res = await asyncio.gather(*[one(c) for c in state['clips']])
    bad = [r for r in res if not r[4]]
    for r in res:
        if r[0].startswith(('example', 'mnemonic', 'isolated')):
            print(f"{r[0]:<16} {r[3]!r}  ({r[5]//1024} KB)")
    print('--- non combacia (trascrizione diversa dal testo):')
    for r in bad:
        print(f"  {r[0]:<16} testo={r[2]!r} sentito={r[3]!r}")
    print(f"TOT {len(res)} · combaciano {len(res)-len(bad)} · da controllare {len(bad)}")

asyncio.run(main())
