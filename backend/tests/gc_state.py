"""Speak Right 101 group classes: quick admin API state check (read-only)."""
import os, sys, requests
BASE = os.environ["REACT_APP_BACKEND_URL"].rstrip("/")
r = requests.post(f"{BASE}/api/auth/login", json={"username": "admin", "password": "VocalFitness2026!"})
print("login", r.status_code)
tok = r.json().get("access_token")
H = {"Authorization": f"Bearer {tok}"}
d = requests.get(f"{BASE}/api/admin/group-classes", headers=H).json()
print("capacity", d["capacity"], "alerts", len(d["alerts"]))
for c in d["classes"]:
    print(c["number"], c["name"], c["status"], c["status_label"], c["enrolled"], "slots", c.get("slots"), "lessons", len(c["lessons"]))
if len(sys.argv) > 1:
    for c in d["classes"]:
        if str(c["number"]) == sys.argv[1]:
            e = requests.get(f"{BASE}/api/admin/group-classes/{c['id']}/enrollments", headers=H).json()
            print(e["survey"])
            for i in e["items"]:
                print(i["name"], i["email"], i["method"], [m["key"] for m in i["emails"]], i["survey_labels"])
