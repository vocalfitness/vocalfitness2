"""Preview check: simulated PayPal monthly/annual subscriptions → activation for new and existing customers, no password in mail."""
import os, re, sys, uuid
from unittest.mock import patch
sys.path.insert(0, "/app/backend")
os.chdir("/app/backend")
from dotenv import load_dotenv; load_dotenv(".env")
from fastapi.testclient import TestClient
import server
from pymongo import MongoClient

SENT = []
SECRET = "Gen3rataSegreta9XQ"
db = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]


def fake_send(to, subject, html, attachments=None):
    SENT.append((to, subject, html))
    return True


def simulate(c, H, email, tier, **act):
    sub_id = f"I-SIMUL{uuid.uuid4().hex[:8].upper()}"
    with patch("routers.paywall_activation.safe_send", fake_send), patch("routers.paywall_activation._password", lambda: SECRET):
        r = c.post("/api/lms/paywall/subscription", json={"subscription_id": sub_id, "tier_id": tier, "email": email, "name": "Cliente Prova"})
        assert r.status_code == 200, r.text
        a = c.post(f"/api/admin/lms/subscriptions/{sub_id}/activate", json=act, headers=H)
    assert a.status_code == 200, a.text
    return a.json(), next(m for m in reversed(SENT) if m[0] == email)


def no_password(html, *pws):
    return not any(p in html for p in pws + (SECRET,))


def main():
    c = TestClient(server.app); c.__enter__()
    tag = uuid.uuid4().hex[:6]
    admin = c.post("/api/auth/login", json={"username": "admin", "password": "VocalFitness2026!"}).json()
    H = {"Authorization": f"Bearer {admin.get('access_token') or admin.get('token')}"}
    ok = True
    for tier in ("monthly", "annual"):
        # new customer
        email = f"admissions+paynew{tier}{tag}@vocalfitness.org"
        res, (_, subj, html) = simulate(c, H, email, tier, create_new=True)
        link = re.search(r'href="([^"]*reimposta-password\?token=[^"]+)"', html)
        token = re.search(r"token=([^&\"]+)", link.group(1)).group(1) if link else ""
        setp = c.post("/api/auth/reset-password", json={"token": token, "new_password": "NuovaPass2026!"}).status_code
        login = c.post("/api/auth/login", json={"username": email, "password": "NuovaPass2026!"})
        role = (login.json().get("user") or {}).get("role") if login.status_code == 200 else None
        t = db.password_reset_tokens.find_one({"user_id": res["user_id"], "kind": "setup"})
        days = round((t["expires_at"] - t["created_at"]).total_seconds() / 86400, 1)
        r1 = dict(account=res["account"], plan=res["plan"], expires=res["access_expires_at"], button="Imposta la tua password" in html,
                  no_pw=no_password(html), set_pw=setp, login=login.status_code, role=role, link_days=days)
        print(f"NUOVO {tier}:", r1)
        ok &= r1["account"] == "creato" and r1["button"] and r1["no_pw"] and setp == 200 and login.status_code == 200 and days == 7.0
        # existing customer
        email2 = f"admissions+payold{tier}{tag}@vocalfitness.org"
        uid = str(uuid.uuid4())
        db.users.insert_one({"id": uid, "username": email2, "email": email2, "full_name": "Cliente Esistente", "role": "client",
                             "hashed_password": server.get_password_hash("VecchiaPass2026!") if hasattr(server, "get_password_hash") else __import__("auth").get_password_hash("VecchiaPass2026!"),
                             "created_at": "2026-01-01T00:00:00+00:00"})
        before = db.users.find_one({"id": uid})["hashed_password"]
        res2, (_, subj2, html2) = simulate(c, H, email2, tier)
        after = db.users.find_one({"id": uid})
        login_old = c.post("/api/auth/login", json={"username": email2, "password": "VecchiaPass2026!"}).status_code
        r2 = dict(account=res2["account"], plan=res2["plan"], role=after["role"], expires=after.get("access_expires_at"),
                  hash_unchanged=before == after["hashed_password"], button="Imposta la tua password" in html2,
                  account_di_sempre="account di sempre" in html2, no_pw=no_password(html2, "VecchiaPass2026!"), login_old=login_old,
                  setup_tokens=db.password_reset_tokens.count_documents({"user_id": uid}))
        print(f"ESISTENTE {tier}:", r2)
        ok &= r2["account"] == "promosso" and r2["role"] == "subscriber" and r2["hash_unchanged"] and not r2["button"] and r2["no_pw"] and login_old == 200 and r2["setup_tokens"] == 0
    print("ALL PASS" if ok else "FAILED")


if __name__ == "__main__":
    main()
