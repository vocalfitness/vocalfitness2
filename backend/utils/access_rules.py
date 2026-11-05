"""Role sets + expiry rule (shared by the registry and the access helpers)."""
from datetime import datetime
from zoneinfo import ZoneInfo

STAFF_ROLES = {"collaborator", "editor", "manager", "admin"}
RESOURCE_ROLES = {"subscriber", "group", "individual"}
MEMBER_AREA_ROLES = STAFF_ROLES | {"group", "individual", "lead_manager"}


def access_expired(user: dict) -> bool:
    """Expiry is a calendar day (Europe/Rome): access closes the day after."""
    exp = (user.get("access_expires_at") or "")[:10]
    return bool(exp) and datetime.now(ZoneInfo("Europe/Rome")).date().isoformat() > exp
