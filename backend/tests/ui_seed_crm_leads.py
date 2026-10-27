# Seed/cleanup TEST lead for CRM leads UI tests: python ui_seed_crm_leads.py seed|sent|cleanup
import os, sys
from datetime import datetime, timezone
from pymongo import MongoClient
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
db = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
LID = "TEST-ui-crm-lead"
if sys.argv[1] == "seed":
    db.bookings.delete_many({"id": LID})
    db.bookings.insert_one({"id": LID, "name": "TEST UI Kanban Lead", "email": "", "status": "new",
                            "created_at": datetime.now(timezone.utc).isoformat()})
    print("seeded", LID)
elif sys.argv[1] == "sent":
    o = db.offers.find_one({"lead_id": LID}, sort=[("created_at", -1)])
    db.offers.update_one({"_id": o["_id"]}, {"$set": {"status": "sent"}})
    print("TOKEN", o["public_token"], o["number"])
else:
    db.bookings.delete_many({"id": LID})
    for c in ("lead_activities", "lead_tasks", "offers"):
        print(c, db[c].delete_many({"lead_id": LID}).deleted_count)
    print("tpls", db.offer_templates.delete_many({"name": {"$regex": "^TEST_"}}).deleted_count)
