"""Dry-run of the lecture-offers cron at several dates: real DB + real cron route, emails NEVER sent (safe_send stubbed)."""
import os
import sys
from datetime import date, datetime
from unittest.mock import patch
from zoneinfo import ZoneInfo

sys.path.insert(0, '/app/backend')
from dotenv import load_dotenv  # noqa: E402

load_dotenv('/app/backend/.env')
from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from motor.motor_asyncio import AsyncIOMotorClient  # noqa: E402

import routers.lecture_extras as le  # noqa: E402

for ev_day, expect in [(4, False), (5, True), (6, True), (7, False), (30, False)]:
    assert le.offer_email_due({'meta': {'event_date': '2026-11-04'}}, date(2026, 11, ev_day)) is expect, ev_day
assert le.offer_email_due({'meta': {}}) is False
print('window +1..+2: 4/11 no · 5/11 si · 6/11 si · 7/11 no · 30/11 no  OK')

sent = []


class FakeDT(datetime):
    now_val = None

    @classmethod
    def now(cls, tz=None):
        return cls.now_val.astimezone(tz) if tz else cls.now_val


def run(when: datetime) -> list:
    sent.clear()
    FakeDT.now_val = when
    app = FastAPI()
    with TestClient(app) as c:
        db = AsyncIOMotorClient(os.environ['MONGO_URL'])[os.environ['DB_NAME']]
        app.include_router(le.build_lecture_extras_router(db, lambda: None, lambda: None, None, None, 'https://x'), prefix='/api')
        with patch.object(le, 'safe_send', lambda to, s, h: sent.append(to) or False), patch.object(le, 'datetime', FakeDT):
            r = c.post('/api/cron/lecture-offers', json={'run_id': f'dry-{when.isoformat()}'},
                       headers={'Authorization': f"Bearer {os.environ['WEBHOOK_CRON_SECRET']}"})
            assert r.status_code == 202, r.text
    return list(sent)


R = ZoneInfo('Europe/Rome')
for label, when in [('CONTROLLO 6/11 ore 10 (dentro finestra, email bloccate dallo stub)', datetime(2026, 11, 6, 10, 0, tzinfo=R)),
                    ('7/11 ore 10 (prossimo giro reale)', datetime(2026, 11, 7, 10, 0, tzinfo=R)),
                    ('30/11 ore 10 (deploy settimane dopo)', datetime(2026, 11, 30, 10, 0, tzinfo=R))]:
    print(label, '-> destinatari:', run(when) or 'NESSUNO')
