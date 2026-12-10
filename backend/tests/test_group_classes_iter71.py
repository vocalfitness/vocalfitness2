"""Speak Right 101 group classes — read-only regression checks (iteration 71). No mails sent, no data written."""
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"


def _login(u, p):
    r = requests.post(f"{API}/auth/login", json={"username": u, "password": p})
    if r.status_code != 200:
        pytest.skip(f"login failed for {u}")
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture(scope="module")
def admin():
    return _login("admin", "VocalFitness2026!")


@pytest.fixture(scope="module")
def anna():
    return _login("admissions+sr101t1a@vocalfitness.org", "ProvaClasse2026!")


# Admin list: classes, capacity, labels
def test_list_classes(admin):
    d = requests.get(f"{API}/admin/group-classes", headers=admin).json()
    assert d["capacity"] == 3
    by = {c["name"]: c for c in d["classes"]}
    assert by["Classe 1"]["status"] in ("scheduled", "running") and by["Classe 1"]["enrolled"] == 3
    assert "Classe 2" in by and by["Classe 2"]["enrolled"] == 3
    assert all("_id" not in c for c in d["classes"])


# Auth guards
def test_admin_guard_no_token():
    assert requests.get(f"{API}/admin/group-classes").status_code in (401, 403)


def test_admin_guard_student(anna):
    assert requests.get(f"{API}/admin/group-classes", headers=anna).status_code in (401, 403)


# Enrollments never leak survey_token
def test_enrollments_no_token(admin):
    d = requests.get(f"{API}/admin/group-classes", headers=admin).json()
    c1 = next(c for c in d["classes"] if c["name"] == "Classe 1")
    e = requests.get(f"{API}/admin/group-classes/{c1['id']}/enrollments", headers=admin).json()
    assert len(e["items"]) == 3
    assert all("survey_token" not in i for i in e["items"])
    assert e["survey"]["total"] == 3


# CSV export
def test_csv(admin):
    d = requests.get(f"{API}/admin/group-classes", headers=admin).json()
    c1 = next(c for c in d["classes"] if c["name"] == "Classe 1")
    r = requests.get(f"{API}/admin/group-classes/{c1['id']}/export.csv", headers=admin)
    assert r.status_code == 200 and "text/csv" in r.headers["content-type"]
    assert r.text.lstrip("\ufeff").startswith("Nome;Email;Classe")


# Validation
def test_enroll_validation(admin):
    r = requests.post(f"{API}/admin/group-classes/enroll", headers=admin, json={"name": "x", "email": "bad"})
    assert r.status_code == 422


def test_settings_validation(admin):
    r = requests.put(f"{API}/admin/group-classes/settings", headers=admin, json={"capacity": 0})
    assert r.status_code == 422


def test_survey_bad_token():
    assert requests.get(f"{API}/group-survey/does-not-exist").status_code == 404


# Student "La mia classe"
def test_my_class(anna):
    d = requests.get(f"{API}/my-class", headers=anna).json()
    assert d["enrolled"] is True and d["class_name"] == "Classe 1"
    assert len(d["lessons"]) == 12
    assert d["headline"].startswith("Prossima lezione:")
    assert len(d["faq"]) == 4


def test_my_class_requires_auth():
    assert requests.get(f"{API}/my-class").status_code in (401, 403)
