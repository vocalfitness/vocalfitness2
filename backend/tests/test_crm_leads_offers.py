# CRM Lead pipeline / timeline / tasks / offers / public offer / roles regression tests (iteration 48)
import os
import uuid
from datetime import datetime, timezone, timedelta

import pytest
import requests
from pymongo import MongoClient
from dotenv import load_dotenv

load_dotenv("/app/frontend/.env")
load_dotenv("/app/backend/.env")
BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
SUF = uuid.uuid4().hex[:6]
STAGES = ["new", "contacted", "call_scheduled", "offer_sent", "negotiation", "won", "lost"]


def _login(u, p):
    r = requests.post(f"{API}/auth/login", json={"username": u, "password": p})
    if r.status_code != 200:
        pytest.skip(f"login failed {u}: {r.status_code}")
    return {"Authorization": f"Bearer {r.json()['access_token']}"}, r.json()["user"]


@pytest.fixture(scope="module")
def admin():
    return _login("admin", "VocalFitness2026!")


@pytest.fixture(scope="module")
def lm():
    return _login("test_leadmanager", "LeadMgr2026!")


@pytest.fixture(scope="module")
def client_h():
    return _login("mario.rossi", "VocalTest2026!")[0]


@pytest.fixture(scope="module")
def mongo():
    c = MongoClient(os.environ["MONGO_URL"])
    yield c[os.environ["DB_NAME"]]
    c.close()


@pytest.fixture(scope="module")
def leads(mongo, admin):
    """Insert TEST leads: unassigned, legacy 'pending', owned by admin."""
    now = datetime.now(timezone.utc).isoformat()
    ids = {"free": f"TEST-crm-free-{SUF}", "legacy": f"TEST-crm-legacy-{SUF}", "adminown": f"TEST-crm-adm-{SUF}"}
    mongo.bookings.insert_many([
        {"id": ids["free"], "name": f"TEST Free {SUF}", "email": f"free{SUF}@example.com", "status": "new", "created_at": now},
        {"id": ids["legacy"], "name": f"TEST Legacy {SUF}", "email": "", "status": "pending", "created_at": now},
        {"id": ids["adminown"], "name": f"TEST AdminOwn {SUF}", "email": "", "status": "new", "created_at": now,
         "owner_id": admin[1]["id"], "owner_name": "admin"},
    ])
    yield ids
    lid = list(ids.values())
    mongo.bookings.delete_many({"id": {"$in": lid}})
    mongo.lead_activities.delete_many({"lead_id": {"$in": lid}})
    mongo.lead_tasks.delete_many({"lead_id": {"$in": lid}})
    mongo.offers.delete_many({"lead_id": {"$in": lid}})
    mongo.offer_templates.delete_many({"name": {"$regex": "^TEST_"}})


# ---- Leads list / filters / normalization ----
class TestLeads:
    def test_list_normalized(self, admin, leads):
        r = requests.get(f"{API}/admin/leads", headers=admin[0], params={"search": SUF})
        assert r.status_code == 200
        items = {i["id"]: i for i in r.json()["items"]}
        assert set(leads.values()) <= set(items)
        for i in items.values():
            assert i["status"] in STAGES
            assert isinstance(i["actions_done"], dict)
            assert "open_tasks" in i and "next_task" in i and "overdue" in i
        assert items[leads["legacy"]]["status"] == "new"

    def test_filters(self, admin, leads):
        h = admin[0]
        r = requests.get(f"{API}/admin/leads", headers=h, params={"search": SUF, "owner": "me"}).json()
        assert [i["id"] for i in r["items"]] == [leads["adminown"]]
        r = requests.get(f"{API}/admin/leads", headers=h, params={"search": SUF, "owner": "none"}).json()
        assert leads["adminown"] not in [i["id"] for i in r["items"]]
        r = requests.get(f"{API}/admin/leads", headers=h, params={"search": SUF, "status": "new"}).json()
        assert leads["legacy"] in [i["id"] for i in r["items"]]  # legacy pending matched by 'new'

    def test_search_special_chars_no_500(self, admin):
        r = requests.get(f"{API}/admin/leads", headers=admin[0], params={"search": "(abc"})
        assert r.status_code != 500, "unescaped regex in search -> 500"

    def test_patch_and_timeline(self, admin, leads):
        h, lid = admin[0], leads["free"]
        assert requests.patch(f"{API}/admin/leads/{lid}", headers=h, json={"status": "bogus"}).status_code == 400
        assert requests.patch(f"{API}/admin/leads/{lid}", headers=h, json={"prospect_type": "bogus"}).status_code == 400
        r = requests.patch(f"{API}/admin/leads/{lid}", headers=h, json={
            "status": "contacted", "prospect_type": "corporate", "estimated_value": 1234,
            "internal_notes": "TEST note", "company": "TEST Acme"})
        assert r.status_code == 200
        d = r.json()
        assert d["status"] == "contacted" and d["prospect_type"] == "corporate" and d["company"] == "TEST Acme"
        g = requests.get(f"{API}/admin/leads/{lid}", headers=h).json()
        assert g["estimated_value"] == 1234 and g["internal_notes"] == "TEST note"
        tl = requests.get(f"{API}/admin/leads/{lid}/timeline", headers=h).json()
        types = [a["type"] for a in tl]
        assert "stage" in types and "update" in types and "created" in types

    def test_activities(self, admin, leads):
        h, lid = admin[0], leads["free"]
        assert requests.post(f"{API}/admin/leads/{lid}/activities", headers=h, json={"type": "xx"}).status_code == 400
        r = requests.post(f"{API}/admin/leads/{lid}/activities", headers=h, json={"type": "call", "detail": "TEST call"})
        assert r.status_code == 201 and r.json()["type"] == "call"
        r = requests.post(f"{API}/admin/leads/{lid}/activities", headers=h, json={"type": "note", "detail": "TEST n"})
        assert r.status_code == 201
        g = requests.get(f"{API}/admin/leads/{lid}", headers=h).json()
        assert "call" in g["actions_done"] and "note" not in g["actions_done"]
        tl = requests.get(f"{API}/admin/leads/{lid}/timeline", headers=h).json()
        assert any(a["type"] == "call" and a["detail"] == "TEST call" for a in tl)


# ---- Tasks ----
class TestTasks:
    def test_task_flow(self, admin, leads):
        h, lid = admin[0], leads["free"]
        assert requests.post(f"{API}/admin/leads/{lid}/tasks", headers=h, json={"title": "  "}).status_code == 400
        past = (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat()
        r = requests.post(f"{API}/admin/leads/{lid}/tasks", headers=h, json={"title": "TEST overdue", "due_at": past})
        assert r.status_code == 201
        tid = r.json()["id"]
        g = requests.get(f"{API}/admin/leads/{lid}", headers=h).json()
        assert g["overdue"] is True and g["open_tasks"] >= 1 and g["next_task"]["id"] == tid
        assert any(t["id"] == tid for t in requests.get(f"{API}/admin/leads/{lid}/tasks", headers=h).json())
        mine = requests.get(f"{API}/admin/lead-tasks", headers=h, params={"scope": "mine"}).json()
        assert any(t["id"] == tid for t in mine)
        allt = requests.get(f"{API}/admin/lead-tasks", headers=h, params={"scope": "all"}).json()
        assert any(t["id"] == tid for t in allt)
        n = requests.get(f"{API}/admin/notifications", headers=h).json()
        assert "tasks_due_count" in n and any(t["id"] == tid for t in n["tasks_due"]) or n["tasks_due_count"] > 6
        r = requests.patch(f"{API}/admin/lead-tasks/{tid}", headers=h, json={"done": True})
        assert r.status_code == 200 and r.json()["done"] is True
        tl = requests.get(f"{API}/admin/leads/{lid}/timeline", headers=h).json()
        assert any(a["type"] == "task_done" for a in tl)
        assert requests.get(f"{API}/admin/leads/{lid}", headers=h).json()["overdue"] is False
        assert requests.delete(f"{API}/admin/lead-tasks/{tid}", headers=h).status_code == 200
        assert requests.delete(f"{API}/admin/lead-tasks/{tid}", headers=h).status_code == 404


# ---- Offer templates and offers ----
class TestOffers:
    def test_templates_seed_and_crud(self, admin):
        h = admin[0]
        tpls = requests.get(f"{API}/admin/offer-templates", headers=h).json()
        assert {"privato", "gruppo", "asincrono", "corporate"} <= {t["prospect_type"] for t in tpls}
        r = requests.post(f"{API}/admin/offer-templates", headers=h, json={"name": f"TEST_tpl_{SUF}", "prospect_type": "gruppo",
                          "items": [{"description": "x", "qty": 2, "unit_price": 50}]})
        assert r.status_code == 201
        tid = r.json()["id"]
        assert requests.post(f"{API}/admin/offer-templates", headers=h, json={"name": "TEST_bad", "prospect_type": "zz"}).status_code == 400
        r = requests.put(f"{API}/admin/offer-templates/{tid}", headers=h, json={"name": f"TEST_tpl_{SUF}_u", "prospect_type": "gruppo", "items": []})
        assert r.status_code == 200 and r.json()["name"].endswith("_u")
        assert requests.delete(f"{API}/admin/offer-templates/{tid}", headers=h).status_code == 200
        assert tid not in [t["id"] for t in requests.get(f"{API}/admin/offer-templates", headers=h).json()]

    def test_offer_lifecycle(self, admin, leads, mongo):
        h, lid = admin[0], leads["free"]
        tpl = next(t for t in requests.get(f"{API}/admin/offer-templates", headers=h).json() if t["prospect_type"] == "corporate")
        r = requests.post(f"{API}/admin/leads/{lid}/offers", headers=h, json={"template_id": tpl["id"]})
        assert r.status_code == 201
        o = r.json()
        year = datetime.now(timezone.utc).year
        assert o["number"].startswith(f"VF-{year}-") and len(o["number"]) == len(f"VF-{year}-0000")
        assert "{{" not in o["intro"]
        if "{{company}}" in tpl["intro"]:
            assert "TEST Acme" in o["intro"]
        sub = sum(i["qty"] * i["unit_price"] for i in o["items"])
        assert o["subtotal"] == round(sub, 2)
        assert o["total"] == round((sub - o["discount"]) * (1 + o["vat_pct"] / 100), 2)
        assert requests.post(f"{API}/admin/leads/{lid}/offers", headers=h, json={"template_id": "nope"}).status_code == 404
        # update recalculates
        r = requests.put(f"{API}/admin/offers/{o['id']}", headers=h, json={
            "items": [{"description": "A", "qty": 2, "unit_price": 100}], "discount_pct": 10, "vat_pct": 22})
        assert r.status_code == 200
        u = r.json()
        assert (u["subtotal"], u["discount"], u["vat"], u["total"]) == (200, 20, 39.6, 219.6)
        assert requests.get(f"{API}/admin/leads/{lid}/offers", headers=h).json()[0]["total"] == 219.6
        # draft not public
        tok = o["public_token"]
        assert requests.get(f"{API}/offers/public/{tok}").status_code == 404
        mongo.offers.update_one({"id": o["id"]}, {"$set": {"status": "sent"}})
        p = requests.get(f"{API}/offers/public/{tok}")
        assert p.status_code == 200
        pd = p.json()
        assert pd["status"] == "viewed" and "lead_id" not in pd and "public_token" not in pd and "client_email" not in pd
        assert pd["total"] == 219.6
        tl = requests.get(f"{API}/admin/leads/{lid}/timeline", headers=h).json()
        assert any(a["type"] == "offer_viewed" for a in tl)
        n = requests.get(f"{API}/admin/notifications", headers=h).json()
        assert "offer_events" in n
        # accept
        assert requests.post(f"{API}/offers/public/{tok}/accept", json={"name": "T"}).status_code == 422
        r = requests.post(f"{API}/offers/public/{tok}/accept", json={"name": "TEST Signer"})
        assert r.status_code == 200 and r.json()["status"] == "accepted"
        g = requests.get(f"{API}/admin/leads/{lid}", headers=h).json()
        assert g["status"] == "won" and "offer_accepted" in g["actions_done"]
        assert requests.post(f"{API}/offers/public/{tok}/accept", json={"name": "TEST Signer"}).status_code == 400
        assert requests.put(f"{API}/admin/offers/{o['id']}", headers=h, json={"discount_pct": 0}).status_code == 400
        assert requests.get(f"{API}/offers/public/does-not-exist").status_code == 404

    def test_offer_decline(self, admin, leads, mongo):
        h, lid = admin[0], leads["legacy"]
        tpl = requests.get(f"{API}/admin/offer-templates", headers=h).json()[0]
        o = requests.post(f"{API}/admin/leads/{lid}/offers", headers=h, json={"template_id": tpl["id"]}).json()
        mongo.offers.update_one({"id": o["id"]}, {"$set": {"status": "sent"}})
        r = requests.post(f"{API}/offers/public/{o['public_token']}/decline", json={"reason": "TEST too expensive"})
        assert r.status_code == 200 and r.json()["status"] == "declined"
        assert requests.post(f"{API}/offers/public/{o['public_token']}/decline", json={}).status_code == 400
        tl = requests.get(f"{API}/admin/leads/{lid}/timeline", headers=h).json()
        assert any(a["type"] == "offer_declined" for a in tl)


# ---- Roles ----
class TestRoles:
    def test_lead_manager_scope(self, lm, admin, leads):
        h, me = lm
        r = requests.get(f"{API}/admin/leads", headers=h, params={"search": SUF})
        assert r.status_code == 200
        ids = [i["id"] for i in r.json()["items"]]
        assert leads["legacy"] in ids and leads["adminown"] not in ids
        assert requests.get(f"{API}/admin/leads/{leads['adminown']}", headers=h).status_code == 404
        # assign to other -> 403 ; to self -> ok
        assert requests.patch(f"{API}/admin/leads/{leads['legacy']}", headers=h, json={"owner_id": admin[1]["id"]}).status_code == 403
        r = requests.patch(f"{API}/admin/leads/{leads['legacy']}", headers=h, json={"owner_id": me["id"]})
        assert r.status_code == 200 and r.json()["owner_id"] == me["id"]
        r = requests.get(f"{API}/admin/leads", headers=h, params={"owner": "me", "search": SUF}).json()
        assert [i["id"] for i in r["items"]] == [leads["legacy"]]
        tl = requests.get(f"{API}/admin/leads/{leads['legacy']}/timeline", headers=admin[0]).json()
        assert any(a["type"] == "assigned" for a in tl)
        # CRM endpoints accessible
        for ep in ["/admin/offer-templates", "/admin/lead-tasks", "/admin/crm/team", "/admin/crm/stats"]:
            assert requests.get(f"{API}{ep}", headers=h).status_code == 200, ep
        r = requests.post(f"{API}/admin/leads/{leads['legacy']}/tasks", headers=h, json={"title": "TEST lm task"})
        assert r.status_code == 201 and r.json()["assignee_id"] == me["id"]
        # non-CRM admin endpoints forbidden
        assert requests.get(f"{API}/admin/users", headers=h).status_code == 403

    def test_client_forbidden(self, client_h, leads):
        for ep in ["/admin/leads", f"/admin/leads/{leads['free']}", "/admin/offer-templates", "/admin/lead-tasks", "/admin/crm/stats"]:
            assert requests.get(f"{API}{ep}", headers=client_h).status_code == 403, ep

    def test_unauth(self):
        assert requests.get(f"{API}/admin/leads").status_code in (401, 403)

    def test_cron_requires_secret(self):
        assert requests.post(f"{API}/cron/crm-digest").status_code == 401
        assert requests.post(f"{API}/cron/crm-digest", headers={"Authorization": "Bearer wrong"}).status_code == 401

    def test_existing_test_lead(self, admin):
        r = requests.get(f"{API}/admin/leads/test-crm-lead-1", headers=admin[0])
        assert r.status_code == 200 and r.json()["status"] in STAGES
