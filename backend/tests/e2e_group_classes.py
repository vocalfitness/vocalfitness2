"""Preview E2E for Speak Right 101 classes: simulated PayPal captures (PayPal API mocked in-process), bank enrollment,
duplicate payment, capacity rollover, survey, reminder, schedule (+.ics), daily reminder, «La mia classe»."""
import asyncio, os, sys, uuid
from datetime import datetime, timedelta
from unittest.mock import patch
sys.path.insert(0, "/app/backend")
os.chdir("/app/backend")
from dotenv import load_dotenv; load_dotenv(".env")
import httpx
from fastapi.testclient import TestClient
import server
from utils.security import get_password_hash, create_access_token  # noqa

def main():
    global c, H
    c = TestClient(server.app)
    c.__enter__()
    from pymongo import MongoClient
    sdb = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    TAG = sys.argv[1] if len(sys.argv) > 1 else "t1"
    mail = lambda k: f"admissions+sr101{TAG}{k}@vocalfitness.org"
    admin = c.post("/api/auth/login", json={"username": "admin", "password": "VocalFitness2026!"}).json()
    H = {"Authorization": f"Bearer {admin.get('access_token') or admin.get('token')}"}

    real_request = httpx.AsyncClient.request
    async def fake_request(self, method, url, **kw):
        url = str(url)
        if "paypal.com" not in url:
            return await real_request(self, method, url, **kw)
        req = httpx.Request(method, url)
        if url.endswith("/v1/oauth2/token"):
            return httpx.Response(200, json={"access_token": "x"}, request=req)
        if url.endswith("/v2/checkout/orders") and method == "POST":
            return httpx.Response(201, json={"id": f"SIM-{uuid.uuid4().hex[:10]}"}, request=req)
        if url.endswith("/capture"):
            return httpx.Response(201, json={"status": "COMPLETED", "payer": {"email_address": "buyer@example.com"}, "purchase_units": [{"payments": {"captures": [
                {"id": f"CAP-{uuid.uuid4().hex[:8]}", "status": "COMPLETED", "amount": {"value": "189.00", "currency_code": "EUR"}}]}}]}, request=req)
        return httpx.Response(404, request=req)

    def pay(name, email):
        with patch.object(httpx.AsyncClient, "request", fake_request), patch.dict(os.environ, {"PAYPAL_SECRET_SANDBOX": os.environ.get("PAYPAL_SECRET_SANDBOX") or "sim"}):
            oid = c.post("/api/group-course/order", json={"name": name, "email": email}).json()["id"]
            return c.post(f"/api/group-course/order/{oid}/capture").json()

    print("capacity ->", c.put("/api/admin/group-classes/settings", json={"capacity": 3}, headers=H).json())
    for k, n in [("a", "Anna Rossi"), ("b", "Bruno Verdi"), ("c", "Carla Neri"), ("d", "Dario Blu")]:
        print("PAY", n, pay(n, mail(k)))
    print("PAY again Anna (duplicate)", pay("Anna Rossi", mail("a")))
    print("BANK Elena", c.post("/api/admin/group-classes/enroll", json={"name": "Elena Gialli", "email": mail("e")}, headers=H).json())
    L = c.get("/api/admin/group-classes", headers=H).json()
    for x in L["classes"]:
        print(" ", x["name"], x["status_label"], x["enrolled"])
    print(" alerts:", [a["title"] for a in L["alerts"]])
    c1 = min((x for x in L["classes"] if x["status"] == "closed"), key=lambda x: x["number"])
    r = c.post(f"/api/admin/group-classes/{c1['id']}/start", json={"slots": [{"day": 1, "time": "19:00"}, {"day": 3, "time": "19:00"}, {"day": 5, "time": "18:00"}]}, headers=H).json()
    print("START", r["name"], r["status"], "survey mails:", r["survey_sent"])
    E = c.get(f"/api/admin/group-classes/{c1['id']}/enrollments", headers=H).json()
    toks = {e["email"]: sdb.group_enrollments.find_one({"id": e["id"]})["survey_token"] for e in E["items"]}
    s = [x["id"] for x in r["slots"]]
    picks = [[s[0], s[1]], [s[0]]]
    for (em, tok), p in zip(list(toks.items())[:2], picks):
        print("SURVEY", em, c.get(f"/api/group-survey/{tok}").json()["class_name"], "->", c.post(f"/api/group-survey/{tok}", json={"slot_ids": p}).json()["chosen"])
    print("REMIND", c.post(f"/api/admin/group-classes/{c1['id']}/survey/remind", headers=H).json())
    E = c.get(f"/api/admin/group-classes/{c1['id']}/enrollments", headers=H).json()
    print("SURVEY COUNTS", [(x["label"], x["count"], x["pct"]) for x in E["survey"]["slots"]], E["survey"]["answered"], "/", E["survey"]["total"])
    first = (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%d")
    lessons = [{"date": (datetime.now() + timedelta(days=1 + 7 * i)).strftime("%Y-%m-%d"), "time": "19:00", "link": "https://meet.vocalfitness.org/sr101-demo" if i == 0 else ""} for i in range(12)]
    r = c.post(f"/api/admin/group-classes/{c1['id']}/schedule", json={"slot_id": s[0], "lessons": lessons}, headers=H).json()
    print("SCHEDULE", r["status"], "ready mails:", r["ready_sent"])
    anna = sdb.users.find_one({"email": list(toks)[0]})
    sdb.users.update_one({"id": anna["id"]}, {"$set": {"hashed_password": get_password_hash("ProvaClasse2026!")}})
    tok = c.post("/api/auth/login", json={"username": anna["username"], "password": "ProvaClasse2026!"}).json()
    UA = {"Authorization": f"Bearer {tok.get('access_token') or tok.get('token')}"}
    mc = c.get("/api/my-class", headers=UA).json()
    print("MY CLASS", mc["class_name"], "|", mc["headline"], "| lessons", len(mc["lessons"]), "| next", mc["next"])
    sent = c.portal.call(server.group_classes_router.daily)
    print("DAILY REMINDERS sent:", sent)
    print("CSV first line:", c.get(f"/api/admin/group-classes/{c1['id']}/export.csv", headers=H).text.splitlines()[0][:120])
    print("ANNA LOGIN:", anna["username"], "ProvaClasse2026!")


if __name__ == "__main__":
    main()
