# Seed/cleanup helper for CRM groups UI tests: python ui_seed_crm.py seed|cleanup
import json, os, sys, requests
from dotenv import load_dotenv
load_dotenv("/app/frontend/.env")
API = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") + "/api"
F = "/tmp/crm_seed.json"
h = {"Authorization": "Bearer " + requests.post(f"{API}/auth/login", json={"username": "admin", "password": "VocalFitness2026!"}).json()["access_token"]}
if sys.argv[1] == "seed":
    out = {"users": []}
    for i, role in enumerate(["client", "client", "lead"]):
        r = requests.post(f"{API}/admin/users", headers=h, json={"username": f"TEST_ui_{role}_{i}", "password": "Xx123456!", "email": "", "full_name": f"TEST UI {role} {i}", "role": role})
        print(r.status_code, r.text[:100])
        out["users"].append(r.json())
    r = requests.post(f"{API}/admin/content", headers=h, json={"title": "TEST_UI_private_link", "content_type": "link", "url": "https://example.com/test", "is_public": False})
    out["content"] = r.json()
    r = requests.post(f"{API}/admin/content", headers=h, json={"title": "TEST_UI_private_video", "content_type": "video", "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ", "is_public": False})
    out["video"] = r.json()
    json.dump(out, open(F, "w"))
    print(json.dumps({"users": [(u["id"], u["username"]) for u in out["users"]], "content": out["content"]["id"], "video": out["video"]["id"]}))
else:
    out = json.load(open(F))
    for u in out["users"]:
        print(requests.delete(f"{API}/admin/users/{u['id']}", headers=h).status_code)
    for c in (out["content"], out["video"]):
        print(requests.delete(f"{API}/admin/content/{c['id']}", headers=h).status_code)
    for g in requests.get(f"{API}/admin/groups", headers=h).json():
        if g["name"].startswith("TEST_"):
            print("del group", g["name"], requests.delete(f"{API}/admin/groups/{g['id']}", headers=h).status_code)
    from pymongo import MongoClient
    load_dotenv("/app/backend/.env")
    db = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    ids = [u["id"] for u in out["users"]]
    print(db.messages.delete_many({"$or": [{"recipient_id": {"$in": ids}}, {"sender_id": {"$in": ids}}]}).deleted_count)
