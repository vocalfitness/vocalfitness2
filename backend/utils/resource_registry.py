"""Central resource registry: every gated resource declares its access rule here (deny by default)."""
import time
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional

from utils.access_rules import RESOURCE_ROLES, STAFF_ROLES, access_expired

PREMIUM_DEFAULT = sorted(RESOURCE_ROLES | STAFF_ROLES)
ACCESS_TYPES = ("public", "premium", "timed")
# Lectures: enrolled students + lesson clients included, subscribers see an upsell (rule v2).
LECTURE_RULE = {"access": "premium", "roles": ["lecture", "group", "individual", "collaborator", "editor", "manager"], "upsell_roles": ["subscriber"], "rule_v": 2}

# Post-lecture window: enrolled students get these resources for 48h after the lecture's end.
# Lectures without an end date (legacy, e.g. 4 Nov) keep what students had before: Lab + lessons.
WINDOW = timedelta(hours=48)
GRANT = {"lecture_grant": True, "grant_v": 3}
GRANT_LEGACY = {"lecture_grant": True, "lecture_legacy": True, "grant_v": 3}

DEFAULT_RESOURCES: List[dict] = [
    {"id": "library", "label": "Libreria fonetica", "kind": "library", "path": "/lms/phonemes", "access": "premium", "roles": PREMIUM_DEFAULT, **GRANT},
    {"id": "shadowing-lab", "label": "Shadowing Lab", "kind": "tool", "path": "/lms/shadowing", "access": "premium", "roles": PREMIUM_DEFAULT},
    {"id": "vocal-lab", "label": "Vocal Lab", "kind": "tool", "path": "/lms/vocal-lab", "access": "premium", "roles": PREMIUM_DEFAULT, **GRANT_LEGACY},
    {"id": "lesson-vowels", "label": "Lezione · Vocali RP e US", "kind": "lesson", "path": "/lezioni/vocali-rp-us", "access": "premium", "roles": PREMIUM_DEFAULT, "bundle": "lesson-vowels.js", **GRANT_LEGACY},
    {"id": "lesson-consonants", "label": "Lezione · Consonanti RP e US", "kind": "lesson", "path": "/lezioni/consonanti-rp-us", "access": "premium", "roles": PREMIUM_DEFAULT, "bundle": "lesson-consonants.js", **GRANT_LEGACY},
    {"id": "lesson-connected-speech", "label": "Lezione · Connected Speech", "kind": "lesson", "path": "/lezioni/connected-speech", "access": "premium", "roles": PREMIUM_DEFAULT, "bundle": "lesson-connected-speech.js", **GRANT_LEGACY},
    {"id": "card-u-foot", "label": "Scheda /ʊ/ FOOT", "kind": "card", "path": "/lms/phoneme/u-foot", "access": "public", "roles": []},
    {"id": "lecture-sound-of-authority", "label": "Lecture · The Sound of Authority", "kind": "lecture", "path": "/sound-of-authority", "slug": "sound-of-authority", **LECTURE_RULE},
]


def parse_dt(v) -> Optional[datetime]:
    if not v:
        return None
    try:
        d = datetime.fromisoformat(str(v).replace("Z", "+00:00"))
    except ValueError:
        return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def lecture_slug(res: dict) -> str:
    return res.get("slug") or res["id"].removeprefix("lecture-")


def slug_in(res: dict, user: Optional[dict]) -> bool:
    """Enrolled in this lecture (any role, e.g. a student who later subscribed) and not switched off by the admin."""
    slug = lecture_slug(res)
    return bool(user) and slug in (user.get("lectures") or []) and slug not in (user.get("lectures_disabled") or [])


class ResourceRegistry:
    def __init__(self, db):
        self.coll = db.resource_registry
        self._cache: Dict[str, dict] = {}
        self._at = 0.0

    async def seed(self) -> None:
        for r in DEFAULT_RESOURCES:
            await self.coll.update_one({"id": r["id"]}, {"$setOnInsert": {**r, "active": True, "builtin": True}}, upsert=True)
        await self.coll.update_many({"kind": "lecture", "rule_v": {"$exists": False}}, {"$set": LECTURE_RULE})
        for r in DEFAULT_RESOURCES:  # v3: lecture access to tools moves from the role list to the 48h grant
            if r.get("grant_v"):
                await self.coll.update_one({"id": r["id"], "grant_v": {"$exists": False}}, {"$set": {k: r[k] for k in ("lecture_grant", "grant_v") if k in r} | {"lecture_legacy": bool(r.get("lecture_legacy"))}, "$pull": {"roles": "lecture"}})
        self.invalidate()

    def invalidate(self) -> None:
        self._at = 0.0

    async def all(self) -> Dict[str, dict]:
        if time.time() - self._at > 30:
            self._cache = {d["id"]: d async for d in self.coll.find({}, {"_id": 0})}
            self._at = time.time()
        return self._cache

    def window(self, slug: str) -> dict:
        """Post-lecture phase for a lecture: legacy | live | window | expired."""
        res = self._cache.get(f"lecture-{slug}") or {}
        ends = parse_dt(res.get("ends_at"))
        if not ends:
            return {"phase": "legacy"}
        closes = ends + WINDOW
        now = datetime.now(timezone.utc)
        phase = "live" if now < ends else ("window" if now < closes else "expired")
        return {"phase": phase, "ends_at": ends.isoformat(), "closes_at": closes.isoformat(), "remaining_s": max(0, int((closes - now).total_seconds()))}

    def _granted(self, res: dict, user: dict) -> bool:
        if not res.get("lecture_grant"):
            return False
        off = set(user.get("lectures_disabled") or [])
        for slug in user.get("lectures") or []:
            lec = self._cache.get(f"lecture-{slug}")
            if slug in off or not lec or not lec.get("active", True):
                continue
            phase = self.window(slug)["phase"]
            if phase == "window" or (phase == "legacy" and res.get("lecture_legacy")):
                return True
        return False

    def allowed(self, res: Optional[dict], user: Optional[dict]) -> bool:
        if user and user.get("role") == "admin":
            return True
        if not res or not res.get("active", True):
            return False
        if res.get("access") == "public":
            return True
        if res.get("kind") == "lecture" and slug_in(res, user):
            return True
        role = (user or {}).get("role")
        if role == "lecture" and res.get("kind") != "lecture" and self._granted(res, user):
            return True
        if not role or role not in (res.get("roles") or []):
            return False
        if res.get("kind") == "lecture" and role == "lecture":
            return False
        return not (role in RESOURCE_ROLES and access_expired(user))

    def status(self, res: Optional[dict], user: Optional[dict]) -> str:
        """open | upsell (exists but must be unlocked) | closed."""
        if self.allowed(res, user):
            return "open"
        if res and res.get("active", True) and (user or {}).get("role") in (res.get("upsell_roles") or []):
            return "upsell"
        return "closed"

    async def lecture_status(self, slug: str, user: Optional[dict]) -> str:
        return self.status((await self.all()).get(f"lecture-{slug}"), user)

    async def by_path(self) -> Dict[str, str]:
        return {r["path"]: rid for rid, r in (await self.all()).items() if r.get("path")}

    async def can(self, resource_id: str, user: Optional[dict]) -> bool:
        return self.allowed((await self.all()).get(resource_id), user)

    async def card_resource(self, card_id: str) -> str:
        rid = f"card-{card_id}"
        return rid if rid in await self.all() else "library"

    async def access_map(self, user: Optional[dict]) -> Dict[str, bool]:
        return {rid: self.allowed(r, user) for rid, r in (await self.all()).items()}


registry: Optional[ResourceRegistry] = None


def init_registry(db) -> ResourceRegistry:
    global registry
    registry = ResourceRegistry(db)
    return registry
