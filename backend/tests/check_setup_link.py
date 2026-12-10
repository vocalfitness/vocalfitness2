"""Preview check: new-account welcome mail carries a 7-day «Imposta la tua password» link and no password; link sets the password; login works."""
import os, re, sys
from unittest.mock import patch
sys.path.insert(0, "/app/backend")
os.chdir("/app/backend")
from dotenv import load_dotenv; load_dotenv(".env")
from fastapi.testclient import TestClient
import server

SENT = []


def fake_send(to, subject, html, attachments=None):
    SENT.append((to, subject, html))
    return True


def main():
    c = TestClient(server.app)
    c.__enter__()
    tag = sys.argv[1]
    admin = c.post("/api/auth/login", json={"username": "admin", "password": "VocalFitness2026!"}).json()
    H = {"Authorization": f"Bearer {admin.get('access_token') or admin.get('token')}"}
    email = f"admissions+sr101{tag}@vocalfitness.org"
    with patch("routers.group_classes.safe_send", fake_send):
        r = c.post("/api/admin/group-classes/enroll", json={"name": "Nuovo Account", "email": email}, headers=H).json()
    print("ENROLL", r)
    to, subj, html = next(m for m in SENT if m[0] == email)
    link = re.search(r'href="([^"]*reimposta-password\?token=[^"]+)"', html).group(1)
    print("SUBJECT", subj)
    print("HAS BUTTON", "Imposta la tua password" in html, "| mentions 7 giorni", "7 giorni" in html, "| 'password ' followed by value?", bool(re.search(r"password\s*[:·]\s*\w{8,}", html, re.I)))
    print("LINK", link.split("token=")[0] + "token=…&nuovo=1")
    token = re.search(r"token=([^&\"]+)", link).group(1)
    print("SET PASSWORD", c.post("/api/auth/reset-password", json={"token": token, "new_password": "NuovaPass2026!"}).json())
    print("REUSE LINK", c.post("/api/auth/reset-password", json={"token": token, "new_password": "AltraPass2026!"}).status_code)
    lg = c.post("/api/auth/login", json={"username": email, "password": "NuovaPass2026!"})
    print("LOGIN", lg.status_code)
    with patch("routers.group_classes.safe_send", fake_send):
        c.post("/api/admin/group-classes/enroll", json={"name": "Anna Rossi", "email": "admissions+sr101demoa@vocalfitness.org"}, headers=H)
    from pymongo import MongoClient
    db = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    u = db.users.find_one({"email": email}, {"_id": 0, "id": 1})
    tok = db.password_reset_tokens.find_one({"user_id": u["id"], "kind": "setup"}, {"_id": 0, "expires_at": 1, "created_at": 1})
    print("TOKEN VALID DAYS", round((tok["expires_at"] - tok["created_at"]).total_seconds() / 86400, 2))


if __name__ == "__main__":
    main()
