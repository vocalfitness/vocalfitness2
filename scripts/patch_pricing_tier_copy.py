"""One-off: update the pricing content-store tier DISPLAY copy to the final
Copy 2/3 wording, preserving plan_ids and client_ids. Idempotent."""
import asyncio, os
from motor.motor_asyncio import AsyncIOMotorClient

MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "test_database")

DISPLAY = {
    "monthly": {"label": "MENSILE", "price": "€19", "period": "/mese",
                "sub": "Rinnovo automatico, disdici quando vuoi", "badge": "", "highlight": False},
    "annual": {"label": "ANNUALE", "price": "€149", "period": "/anno",
               "sub": "€12,40 al mese · risparmi il 35%", "badge": "PIÙ SCELTO", "highlight": True},
}


async def main():
    db = AsyncIOMotorClient(MONGO_URL)[DB_NAME]
    doc = await db.lms_config.find_one({"key": "pricing"})
    if not doc or not isinstance(doc.get("tiers"), list):
        print("No pricing doc/tiers — nothing to patch (defaults will apply).")
        return
    tiers = doc["tiers"]
    for t in tiers:
        d = DISPLAY.get(t.get("id"))
        if d:
            t.update(d)  # preserves plan_id_live/sandbox already in t
    await db.lms_config.update_one({"key": "pricing"}, {"$set": {"tiers": tiers}})
    print("Patched tiers:", [(t.get("id"), t.get("label"), t.get("period"), t.get("badge")) for t in tiers])


if __name__ == "__main__":
    asyncio.run(main())
