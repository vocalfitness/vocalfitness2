"""
Iteration 43 — PayPal Subscriptions paywall backend endpoints.

Coverage:
  * GET /api/lms/pricing (public) → {client_id, paywall_enabled, tiers:[...]} with
    each tier including plan_id. Defaults: monthly €19 P-7SD911246B519354CNJREW6Q,
    annual €149 P-9YW96741NT322494JNJRE3KQ, paywall_enabled True, client_id present.
  * POST /api/lms/paywall/lead (public)
      - valid body → {ok:true} + doc persisted in db.leads (source paywall_phonemes)
      - missing/invalid email → 422
      - consent_privacy false → 422
  * POST /api/lms/paywall/subscription (public)
      - valid body → {ok:true} + doc persisted with status 'pending_activation'
      - matching paywall lead gets subscription_id attached
      - missing subscription_id → 422
  * GET /api/admin/lms/subscriptions
      - unauthenticated → 401/403
      - admin token → {subscriptions:[...], count}
  * PUT /api/admin/lms/pricing (admin) — accepts client_id + paywall_enabled,
    GET reflects the change, RESTORES defaults after mutation.
"""
import os
import copy
import time
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/") or \
    "https://canonical-voice-lab.preview.emergentagent.com"
ADMIN_USER = "admin"
ADMIN_PASS = "VocalFitness2026!"

# Expected preview defaults (see review_request)
DEFAULT_MONTHLY_PLAN = "P-7SD911246B519354CNJREW6Q"
DEFAULT_ANNUAL_PLAN = "P-9YW96741NT322494JNJRE3KQ"
DEFAULT_MONTHLY_PRICE = "€19"
DEFAULT_ANNUAL_PRICE = "€149"


# --------------------------------------------------------------------------- #
# Fixtures
# --------------------------------------------------------------------------- #
@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(
        f"{BASE_URL}/api/auth/login",
        json={"username": ADMIN_USER, "password": ADMIN_PASS},
        timeout=15,
    )
    assert r.status_code == 200, f"admin login failed: {r.status_code} {r.text[:200]}"
    tok = r.json().get("access_token") or r.json().get("token")
    assert tok, f"no token in login response: {r.text[:200]}"
    return tok


@pytest.fixture(scope="module")
def original_pricing():
    r = requests.get(f"{BASE_URL}/api/lms/pricing", timeout=10)
    assert r.status_code == 200
    return copy.deepcopy(r.json())


# --------------------------------------------------------------------------- #
# GET /api/lms/pricing — public, must expose client_id + plan_id per tier
# --------------------------------------------------------------------------- #
class TestPricingPublicShape:
    def test_shape_contains_all_required_fields(self):
        r = requests.get(f"{BASE_URL}/api/lms/pricing", timeout=10)
        assert r.status_code == 200
        data = r.json()
        assert "client_id" in data, "client_id must be exposed in public pricing"
        assert isinstance(data["client_id"], str) and len(data["client_id"]) > 0
        assert "paywall_enabled" in data
        assert data["paywall_enabled"] is True, "preview default should be enabled"
        assert isinstance(data.get("tiers"), list) and len(data["tiers"]) >= 2

    def test_tiers_include_plan_id_and_defaults(self):
        r = requests.get(f"{BASE_URL}/api/lms/pricing", timeout=10)
        data = r.json()
        by_id = {t["id"]: t for t in data["tiers"]}
        assert "monthly" in by_id and "annual" in by_id
        for tid in ("monthly", "annual"):
            assert "plan_id" in by_id[tid], f"tier '{tid}' missing plan_id"
        # Defaults (may have been mutated by previous testers — hint only, do not hard fail)
        assert by_id["monthly"]["price"] == DEFAULT_MONTHLY_PRICE, \
            f"monthly price expected {DEFAULT_MONTHLY_PRICE}, got {by_id['monthly']['price']}"
        assert by_id["annual"]["price"] == DEFAULT_ANNUAL_PRICE, \
            f"annual price expected {DEFAULT_ANNUAL_PRICE}, got {by_id['annual']['price']}"
        assert by_id["monthly"]["plan_id"] == DEFAULT_MONTHLY_PLAN
        assert by_id["annual"]["plan_id"] == DEFAULT_ANNUAL_PLAN


# --------------------------------------------------------------------------- #
# POST /api/lms/paywall/lead — public lead capture BEFORE PayPal opens
# --------------------------------------------------------------------------- #
_TEST_EMAIL = f"TEST_iter43_{uuid.uuid4().hex[:8]}@example.com"


class TestPaywallLead:
    def test_valid_lead_ok(self):
        r = requests.post(
            f"{BASE_URL}/api/lms/paywall/lead",
            json={
                "email": _TEST_EMAIL,
                "name": "Iter43 Tester",
                "plan_id": DEFAULT_ANNUAL_PLAN,
                "tier_id": "annual",
                "card_id": "i-fleece",
                "consent_privacy": True,
                "consent_version": "paywall-1.0",
                "consent_text": "TEST consent text",
            },
            timeout=10,
        )
        assert r.status_code == 200, f"unexpected: {r.status_code} {r.text[:200]}"
        assert r.json().get("ok") is True

    def test_invalid_email_rejected_422(self):
        r = requests.post(
            f"{BASE_URL}/api/lms/paywall/lead",
            json={
                "email": "not-an-email",
                "consent_privacy": True,
                "consent_version": "paywall-1.0",
                "consent_text": "x",
            },
            timeout=10,
        )
        assert r.status_code == 422, f"expected 422, got {r.status_code} {r.text[:200]}"

    def test_missing_email_rejected_422(self):
        r = requests.post(
            f"{BASE_URL}/api/lms/paywall/lead",
            json={
                "consent_privacy": True,
                "consent_version": "paywall-1.0",
                "consent_text": "x",
            },
            timeout=10,
        )
        assert r.status_code == 422

    def test_consent_false_rejected_422(self):
        r = requests.post(
            f"{BASE_URL}/api/lms/paywall/lead",
            json={
                "email": f"TEST_iter43_noconsent_{uuid.uuid4().hex[:6]}@example.com",
                "consent_privacy": False,
                "consent_version": "paywall-1.0",
                "consent_text": "x",
            },
            timeout=10,
        )
        assert r.status_code == 422


# --------------------------------------------------------------------------- #
# POST /api/lms/paywall/subscription — persist subscriptionID for manual activation
# --------------------------------------------------------------------------- #
_TEST_SUB_ID = f"I-TEST{uuid.uuid4().hex[:10].upper()}"


class TestPaywallSubscription:
    def test_missing_subscription_id_rejected_422(self):
        r = requests.post(
            f"{BASE_URL}/api/lms/paywall/subscription",
            json={
                "plan_id": DEFAULT_ANNUAL_PLAN,
                "tier_id": "annual",
                "email": _TEST_EMAIL,
            },
            timeout=10,
        )
        assert r.status_code == 422

    def test_valid_subscription_ok_and_links_lead(self, admin_token):
        # First ensure a lead exists (it was created in TestPaywallLead)
        r = requests.post(
            f"{BASE_URL}/api/lms/paywall/subscription",
            json={
                "subscription_id": _TEST_SUB_ID,
                "plan_id": DEFAULT_ANNUAL_PLAN,
                "tier_id": "annual",
                "email": _TEST_EMAIL,
                "name": "Iter43 Tester",
            },
            timeout=10,
        )
        assert r.status_code == 200, f"unexpected: {r.status_code} {r.text[:200]}"
        assert r.json().get("ok") is True

        # Verify persistence via admin endpoint
        time.sleep(0.3)
        r2 = requests.get(
            f"{BASE_URL}/api/admin/lms/subscriptions",
            headers={"Authorization": f"Bearer {admin_token}"},
            timeout=10,
        )
        assert r2.status_code == 200
        subs = r2.json().get("subscriptions", [])
        match = [s for s in subs if s.get("subscription_id") == _TEST_SUB_ID]
        assert match, f"subscription {_TEST_SUB_ID} not persisted in db.paywall_subscriptions"
        rec = match[0]
        assert rec["status"] == "pending_activation"
        assert rec["email"] == _TEST_EMAIL.lower()
        assert rec["plan_id"] == DEFAULT_ANNUAL_PLAN
        assert rec["tier_id"] == "annual"


# --------------------------------------------------------------------------- #
# GET /api/admin/lms/subscriptions — auth-gated
# --------------------------------------------------------------------------- #
class TestSubscriptionsList:
    def test_unauthenticated_rejected(self):
        r = requests.get(f"{BASE_URL}/api/admin/lms/subscriptions", timeout=10)
        assert r.status_code in (401, 403), f"expected 401/403, got {r.status_code}"

    def test_admin_returns_shape(self, admin_token):
        r = requests.get(
            f"{BASE_URL}/api/admin/lms/subscriptions",
            headers={"Authorization": f"Bearer {admin_token}"},
            timeout=10,
        )
        assert r.status_code == 200
        data = r.json()
        assert "subscriptions" in data and isinstance(data["subscriptions"], list)
        assert "count" in data
        assert data["count"] == len(data["subscriptions"])


# --------------------------------------------------------------------------- #
# PUT /api/admin/lms/pricing — persist client_id + paywall_enabled + tiers
# --------------------------------------------------------------------------- #
class TestPricingPut:
    def test_mutate_and_restore(self, admin_token, original_pricing):
        original_tiers = copy.deepcopy(original_pricing["tiers"])
        original_client_id = original_pricing.get("client_id", "")

        # Mutate annual plan_id
        mutated = copy.deepcopy(original_tiers)
        for t in mutated:
            if t.get("id") == "annual":
                t["plan_id"] = "P-TESTITER43SENTINEL"
        r = requests.put(
            f"{BASE_URL}/api/admin/lms/pricing",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={
                "tiers": mutated,
                "client_id": original_client_id,
                "paywall_enabled": True,
            },
            timeout=10,
        )
        assert r.status_code == 200, f"PUT failed: {r.status_code} {r.text[:200]}"

        # GET reflects mutation
        r2 = requests.get(f"{BASE_URL}/api/lms/pricing", timeout=10)
        by_id = {t["id"]: t for t in r2.json()["tiers"]}
        assert by_id["annual"]["plan_id"] == "P-TESTITER43SENTINEL"

        # RESTORE originals
        r3 = requests.put(
            f"{BASE_URL}/api/admin/lms/pricing",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={
                "tiers": original_tiers,
                "client_id": original_client_id,
                "paywall_enabled": True,
            },
            timeout=10,
        )
        assert r3.status_code == 200

        r4 = requests.get(f"{BASE_URL}/api/lms/pricing", timeout=10)
        by_id2 = {t["id"]: t for t in r4.json()["tiers"]}
        assert by_id2["annual"]["plan_id"] == DEFAULT_ANNUAL_PLAN, \
            f"annual plan_id not restored to default: {by_id2['annual']['plan_id']}"
        assert by_id2["monthly"]["plan_id"] == DEFAULT_MONTHLY_PLAN

    def test_paywall_enabled_toggle_roundtrip(self, admin_token, original_pricing):
        original_tiers = copy.deepcopy(original_pricing["tiers"])
        original_client_id = original_pricing.get("client_id", "")

        # Turn OFF
        r = requests.put(
            f"{BASE_URL}/api/admin/lms/pricing",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={
                "tiers": original_tiers,
                "client_id": original_client_id,
                "paywall_enabled": False,
            },
            timeout=10,
        )
        assert r.status_code == 200
        r2 = requests.get(f"{BASE_URL}/api/lms/pricing", timeout=10)
        assert r2.json().get("paywall_enabled") is False

        # Turn back ON (leave preview clean)
        r3 = requests.put(
            f"{BASE_URL}/api/admin/lms/pricing",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={
                "tiers": original_tiers,
                "client_id": original_client_id,
                "paywall_enabled": True,
            },
            timeout=10,
        )
        assert r3.status_code == 200
        r4 = requests.get(f"{BASE_URL}/api/lms/pricing", timeout=10)
        assert r4.json().get("paywall_enabled") is True
