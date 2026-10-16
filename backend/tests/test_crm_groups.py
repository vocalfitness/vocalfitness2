# CRM groups / resources / broadcast / admin notifications regression tests (iteration 47)
import os
import time
import uuid
from datetime import datetime, timezone

import pytest
import requests
from pymongo import MongoClient
from dotenv import load_dotenv

load_dotenv("/app/frontend/.env")
load_dotenv("/app/backend/.env")
BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
SUFFIX = uuid.uuid4().hex[:6]
PWD = "Xx123456!"


@pytest.fixture(scope="module")
def admin_headers():
    r = requests.post(f"{API}/auth/login", json={"username": "admin", "password": "VocalFitness2026!"})
    if r.status_code != 200:
        pytest.skip("admin login failed")
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture(scope="module")
def mongo():
    c = MongoClient(os.environ["MONGO_URL"])
    yield c[os.environ["DB_NAME"]]
    c.close()


@pytest.fixture(scope="module")
def env(admin_headers, mongo):
    """Create TEST users (email empty), private content; cleanup afterwards."""
    created = {"users": [], "groups": [], "content": []}

    def mk(role):
        r = requests.post(f"{API}/admin/users", headers=admin_headers, json={
            "username": f"TEST_{role}_{SUFFIX}_{len(created['users'])}", "password": PWD,
            "email": "", "full_name": f"TEST {role} {SUFFIX}", "role": role})
        assert r.status_code == 201, r.text
        created["users"].append(r.json()["id"])
        return r.json()

    data = {"c1": mk("client"), "c2": mk("client"), "lead": mk("lead"), "editor": mk("editor")}
    r = requests.post(f"{API}/admin/content", headers=admin_headers, json={
        "title": f"TEST_private_{SUFFIX}", "content_type": "link", "url": "https://example.com",
        "is_public": False})
    assert r.status_code == 201, r.text
    data["content"] = r.json()
    created["content"].append(r.json()["id"])
    data["created"] = created
    yield data
    for gid in created["groups"]:
        requests.delete(f"{API}/admin/groups/{gid}", headers=admin_headers)
    for cid in created["content"]:
        requests.delete(f"{API}/admin/content/{cid}", headers=admin_headers)
    mongo.messages.delete_many({"recipient_id": {"$in": created["users"]}})
    mongo.messages.delete_many({"sender_id": {"$in": created["users"]}})
    for uid in created["users"]:
        requests.delete(f"{API}/admin/users/{uid}", headers=admin_headers)
    mongo.bookings.delete_many({"name": {"$regex": "^TEST_"}})


def login(username):
    r = requests.post(f"{API}/auth/login", json={"username": username, "password": PWD})
    return r


# ---- auth guard ----
class TestAuthGuard:
    @pytest.mark.parametrize("method,path", [
        ("get", "/admin/groups"), ("post", "/admin/groups"), ("get", "/admin/resources"),
        ("post", "/admin/messages/broadcast"), ("get", "/admin/notifications"),
        ("post", "/admin/notifications/leads-seen")])
    def test_no_token(self, method, path):
        r = getattr(requests, method)(f"{API}{path}", json={})
        assert r.status_code in (401, 403)

    def test_client_token_forbidden(self, env):
        tok = login(env["c1"]["username"]).json()["access_token"]
        r = requests.get(f"{API}/admin/groups", headers={"Authorization": f"Bearer {tok}"})
        assert r.status_code in (401, 403)


# ---- groups CRUD ----
class TestGroups:
    def test_crud_and_members(self, admin_headers, env):
        name = f"TEST_Microsoft_{SUFFIX}"
        r = requests.post(f"{API}/admin/groups", headers=admin_headers, json={
            "name": name, "description": "d", "member_ids": [env["c1"]["id"], env["editor"]["id"]]})
        assert r.status_code == 201, r.text
        g = r.json()
        env["created"]["groups"].append(g["id"])
        assert g["member_ids"] == [env["c1"]["id"]], "staff must be excluded"
        assert g["member_count"] == 1 and "_id" not in g

        # duplicate case-insensitive
        r = requests.post(f"{API}/admin/groups", headers=admin_headers, json={"name": name.upper()})
        assert r.status_code == 409

        # list
        lst = requests.get(f"{API}/admin/groups", headers=admin_headers).json()
        assert any(x["id"] == g["id"] for x in lst)

        # add members (lead + c2 + editor)
        r = requests.post(f"{API}/admin/groups/{g['id']}/members", headers=admin_headers, json={
            "user_ids": [env["c2"]["id"], env["lead"]["id"], env["editor"]["id"]], "action": "add"})
        assert r.status_code == 200
        assert set(r.json()["member_ids"]) == {env["c1"]["id"], env["c2"]["id"], env["lead"]["id"]}

        # remove
        r = requests.post(f"{API}/admin/groups/{g['id']}/members", headers=admin_headers, json={
            "user_ids": [env["c2"]["id"]], "action": "remove"})
        assert set(r.json()["member_ids"]) == {env["c1"]["id"], env["lead"]["id"]}

        # update
        r = requests.put(f"{API}/admin/groups/{g['id']}", headers=admin_headers, json={
            "description": "updated", "member_ids": [env["c1"]["id"], env["c2"]["id"], env["lead"]["id"]]})
        assert r.status_code == 200 and r.json()["description"] == "updated"
        assert r.json()["member_count"] == 3
        env["group"] = r.json()

    def test_update_rename_to_duplicate(self, admin_headers, env):
        r = requests.post(f"{API}/admin/groups", headers=admin_headers, json={"name": f"TEST_other_{SUFFIX}"})
        assert r.status_code == 201
        gid = r.json()["id"]
        env["created"]["groups"].append(gid)
        r = requests.put(f"{API}/admin/groups/{gid}", headers=admin_headers,
                         json={"name": f"test_microsoft_{SUFFIX}"})
        print("rename to dup status:", r.status_code)
        assert r.status_code == 409, "PUT rename to existing name should be 409"

    def test_404s(self, admin_headers):
        assert requests.put(f"{API}/admin/groups/nope", headers=admin_headers, json={}).status_code == 404
        assert requests.delete(f"{API}/admin/groups/nope", headers=admin_headers).status_code == 404
        assert requests.post(f"{API}/admin/groups/nope/members", headers=admin_headers,
                             json={"user_ids": []}).status_code == 404

    def test_empty_name_422(self, admin_headers):
        assert requests.post(f"{API}/admin/groups", headers=admin_headers, json={"name": ""}).status_code == 422


# ---- resources ----
class TestResources:
    def test_list(self, admin_headers, env):
        r = requests.get(f"{API}/admin/resources", headers=admin_headers)
        assert r.status_code == 200
        items = r.json()
        kinds = {i["kind"] for i in items}
        assert {"content", "page"} <= kinds
        print("kinds:", kinds, "count", len(items))
        for i in items:
            assert {"id", "title", "subtitle", "is_public", "link", "kind"} <= set(i)
        c = next(i for i in items if i["id"] == env["content"]["id"])
        assert c["link"] == f"/area-clienti?risorsa={c['id']}" and c["is_public"] is False
        f = next((i for i in items if i["kind"] == "folder"), None)
        if f:
            assert f["link"] == f"/area-clienti?cartella={f['id']}"


# ---- broadcast ----
class TestBroadcast:
    def test_empty_message_400(self, admin_headers, env):
        r = requests.post(f"{API}/admin/messages/broadcast", headers=admin_headers,
                          json={"user_ids": [env["c1"]["id"]], "content": "  "})
        assert r.status_code == 400

    def test_no_recipients_400(self, admin_headers, env):
        r = requests.post(f"{API}/admin/messages/broadcast", headers=admin_headers,
                          json={"user_ids": [env["editor"]["id"]], "content": "hi"})
        assert r.status_code == 400

    def test_bad_resource_404(self, admin_headers, env):
        r = requests.post(f"{API}/admin/messages/broadcast", headers=admin_headers, json={
            "user_ids": [env["c1"]["id"]], "content": "x", "resource": {"kind": "content", "id": "nope"}})
        assert r.status_code == 404

    def test_access_denied_before_grant(self, env):
        tok = login(env["c2"]["username"]).json()["access_token"]
        r = requests.get(f"{API}/members/content/{env['content']['id']}", headers={"Authorization": f"Bearer {tok}"})
        assert r.status_code == 403

    def test_group_plus_user_dedup_with_resource_grant(self, admin_headers, env, mongo):
        g = env["group"]
        r = requests.post(f"{API}/admin/messages/broadcast", headers=admin_headers, json={
            "user_ids": [env["c1"]["id"], env["editor"]["id"]], "group_ids": [g["id"]],
            "content": "TEST_ broadcast", "content_html": "<p>TEST_ broadcast</p>",
            "resource": {"kind": "content", "id": env["content"]["id"]}, "grant_access": True})
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["sent"] == 3 and d["lead_count"] == 1 and d["access_granted"] is True
        rec = {m["recipient_id"] for m in d["messages"]}
        assert rec == {env["c1"]["id"], env["c2"]["id"], env["lead"]["id"]}
        m = d["messages"][0]
        assert m["message_type"] == "resource" and m["resource_kind"] == "content"
        assert m["resource_id"] == env["content"]["id"]
        assert m["resource_link"] == f"/area-clienti?risorsa={env['content']['id']}"
        assert m["resource_title"] == env["content"]["title"] and "_id" not in m
        doc = mongo.member_content.find_one({"id": env["content"]["id"]})
        assert set(rec) <= set(doc.get("assigned_users", []))
        # member access now 200
        tok = login(env["c2"]["username"]).json()["access_token"]
        h = {"Authorization": f"Bearer {tok}"}
        r = requests.get(f"{API}/members/content/{env['content']['id']}", headers=h)
        assert r.status_code == 200
        # member sees resource message
        msgs = requests.get(f"{API}/members/messages", headers=h).json()
        assert any(x.get("message_type") == "resource" and x.get("resource_id") == env["content"]["id"] for x in msgs)

    def test_page_resource_individual(self, admin_headers, env):
        r = requests.post(f"{API}/admin/messages/broadcast", headers=admin_headers, json={
            "user_ids": [env["c1"]["id"]], "content": "", "resource": {"kind": "page", "id": "risorse"}})
        assert r.status_code == 200
        d = r.json()
        assert d["sent"] == 1 and d["access_granted"] is False
        assert d["messages"][0]["resource_link"] == "/risorse"

    def test_plain_text_no_resource(self, admin_headers, env):
        r = requests.post(f"{API}/admin/messages/broadcast", headers=admin_headers, json={
            "user_ids": [env["c1"]["id"]], "content": "TEST_ plain"})
        assert r.status_code == 200
        assert r.json()["messages"][0]["message_type"] == "text"


# ---- notifications ----
class TestNotifications:
    def test_unread_flow(self, admin_headers, env):
        base = requests.get(f"{API}/admin/notifications", headers=admin_headers).json()
        for k in ("unread_messages", "conversations", "new_leads_count", "new_leads", "total"):
            assert k in base
        tok = login(env["c1"]["username"]).json()["access_token"]
        h = {"Authorization": f"Bearer {tok}"}
        for i in range(2):
            r = requests.post(f"{API}/members/messages", headers=h, json={"recipient_id": "admin", "content": f"TEST_ hello {i}"})
            assert r.status_code == 200, r.text
        n = requests.get(f"{API}/admin/notifications", headers=admin_headers).json()
        assert n["unread_messages"] == base["unread_messages"] + 2
        conv = next(c for c in n["conversations"] if c["user_id"] == env["c1"]["id"])
        assert conv["count"] == 2 and conv["preview"] == "TEST_ hello 1" and conv["role"] == "client"
        # open chat -> marks read
        r = requests.get(f"{API}/admin/messages/{env['c1']['id']}", headers=admin_headers)
        assert r.status_code == 200
        n2 = requests.get(f"{API}/admin/notifications", headers=admin_headers).json()
        assert n2["unread_messages"] == base["unread_messages"]
        assert not any(c["user_id"] == env["c1"]["id"] for c in n2["conversations"])

    def test_leads_seen(self, admin_headers, mongo):
        r = requests.post(f"{API}/admin/notifications/leads-seen", headers=admin_headers)
        assert r.status_code == 200
        time.sleep(0.5)
        assert requests.get(f"{API}/admin/notifications", headers=admin_headers).json()["new_leads_count"] == 0
        mongo.bookings.insert_one({"id": f"TEST_{SUFFIX}", "name": f"TEST_lead_{SUFFIX}", "email": "",
                                   "created_at": datetime.now(timezone.utc).isoformat(), "status": "new"})
        n = requests.get(f"{API}/admin/notifications", headers=admin_headers).json()
        assert n["new_leads_count"] == 1 and n["new_leads"][0]["id"] == f"TEST_{SUFFIX}"
        assert n["total"] == n["unread_messages"] + 1
