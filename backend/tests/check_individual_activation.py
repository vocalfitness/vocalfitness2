"""Preview check: CRM «Attiva cliente individual» (online/ibrido, new/existing account) + «Utenti» create with setup link, never a password."""
import os, re, sys, uuid
from datetime import date, timedelta
from unittest.mock import patch
sys.path.insert(0, "/app/backend")
os.chdir("/app/backend")
from dotenv import load_dotenv; load_dotenv(".env")
from fastapi.testclient import TestClient
import server
from pymongo import MongoClient
from utils.security import get_password_hash

SENT = []
db = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
RES = []


def fake_send(to, subject, html, attachments=None):
    SENT.append((to, subject, html))
    return True


def check(name, cond, info=""):
    RES.append(cond)
    print(("PASS " if cond else "FAIL ") + name, info)


def mail_to(email):
    return next(m for m in reversed(SENT) if m[0] == email)


def link_token(html):
    m = re.search(r'reimposta-password\?token=([^&"]+)', html)
    return m.group(1) if m else ""


def main():
    c = TestClient(server.app); c.__enter__()
    tag = uuid.uuid4().hex[:6]
    admin = c.post("/api/auth/login", json={"username": "admin", "password": "VocalFitness2026!"}).json()
    H = {"Authorization": f"Bearer {admin.get('access_token') or admin.get('token')}"}
    exp = (date.today() + timedelta(days=180)).isoformat()
    sp = patch("routers.individual_activation.safe_send", fake_send)
    sp.start()

    def lead(email, name):
        lid = str(uuid.uuid4())
        db.bookings.insert_one({"id": lid, "name": name, "email": email, "status": "negotiation", "created_at": "2026-12-01T00:00:00+00:00"})
        return lid

    # 1. new client, online
    e1 = f"admissions+indnew{tag}@vocalfitness.org"; l1 = lead(e1, "Nuova Cliente")
    r = c.post(f"/api/admin/crm/leads/{l1}/activate-individual", json={"formula": "online", "access_expires_at": exp}, headers=H)
    check("nuovo online: attivazione 200", r.status_code == 200, r.text[:200])
    d = r.json()
    _, subj, html = mail_to(e1)
    check("nuovo online: oggetto predefinito", subj == "Benvenuto nel tuo percorso one-to-one · Vocal Fitness", subj)
    check("nuovo online: pulsante Imposta la tua password", "Imposta la tua password" in html and "7 giorni" in html)
    tok = link_token(html)
    t = db.password_reset_tokens.find_one({"user_id": d["user_id"], "kind": "setup"})
    check("nuovo online: link valido 7 giorni", round((t["expires_at"] - t["created_at"]).total_seconds() / 86400, 1) == 7.0)
    check("nuovo online: imposta password", c.post("/api/auth/reset-password", json={"token": tok, "new_password": "NuovaPass2026!"}).status_code == 200)
    check("nuovo online: link monouso", c.post("/api/auth/reset-password", json={"token": tok, "new_password": "AltraPass2026!"}).status_code == 400)
    lg = c.post("/api/auth/login", json={"username": e1, "password": "NuovaPass2026!"})
    u = db.users.find_one({"id": d["user_id"]})
    check("nuovo online: accesso + ruolo individual + scadenza", lg.status_code == 200 and u["role"] == "individual" and u["access_expires_at"] == exp, u["role"])
    acts = list(db.lead_activities.find({"lead_id": l1}))
    em = [a for a in acts if a["type"] == "email"]
    check("nuovo online: copia mail nel CRM", bool(em) and "Imposta la tua password" in em[0]["detail"] and em[0]["meta"]["template"] == "individual_online")
    check("nuovo online: attività attivazione + lead Vinto", any(a["type"] == "individual_activated" for a in acts) and db.bookings.find_one({"id": l1})["status"] == "won")
    check("nuovo online: notifica admin", any(m[0] == "admissions@vocalfitness.org" and e1 in m[1] for m in SENT))

    # 2. existing account, hybrid
    e2 = f"admissions+indold{tag}@vocalfitness.org"; uid = str(uuid.uuid4())
    db.users.insert_one({"id": uid, "username": e2, "email": e2, "full_name": "Cliente Esistente", "role": "subscriber",
                         "hashed_password": get_password_hash("VecchiaPass2026!"), "created_at": "2026-01-01T00:00:00+00:00", "last_login_at": "2026-11-01T10:00:00+00:00"})
    before = db.users.find_one({"id": uid})["hashed_password"]
    l2 = lead(e2, "Cliente Esistente")
    r = c.post(f"/api/admin/crm/leads/{l2}/activate-individual", json={"formula": "hybrid", "access_expires_at": exp}, headers=H)
    _, subj2, html2 = mail_to(e2)
    after = db.users.find_one({"id": uid})
    check("esistente ibrido: promosso", r.status_code == 200 and r.json()["account"] == "promosso" and after["role"] == "individual")
    check("esistente ibrido: oggetto predefinito", subj2 == "Benvenuto nel tuo percorso one-to-one ibrido · Vocal Fitness", subj2)
    check("esistente ibrido: password invariata + accesso", before == after["hashed_password"] and c.post("/api/auth/login", json={"username": e2, "password": "VecchiaPass2026!"}).status_code == 200)
    check("esistente ibrido: «account di sempre», nessun link", "account di sempre" in html2 and "Imposta la tua password" not in html2 and db.password_reset_tokens.count_documents({"user_id": uid}) == 0)

    # 2b. account created from «Utenti» this morning (old flow: password chosen by admin), never used, lead already Vinto
    e7 = f"admissions+indmai{tag}@vocalfitness.org"; uid7 = str(uuid.uuid4())
    db.users.insert_one({"id": uid7, "username": f"cliente{tag}", "email": e7, "full_name": "Cliente Mai Entrato", "role": "individual",
                         "hashed_password": get_password_hash("SceltaDaAdmin1!"), "created_at": "2026-12-16T08:00:00+00:00", "created_by": "admin"})
    l7 = lead(e7, "Cliente Mai Entrato"); db.bookings.update_one({"id": l7}, {"$set": {"status": "won"}})
    r = c.post(f"/api/admin/crm/leads/{l7}/activate-individual", json={"formula": "hybrid", "access_expires_at": exp}, headers=H)
    _, s7, h7 = mail_to(e7)
    check("mai usato + lead Vinto: attivazione 200", r.status_code == 200, r.json().get("account"))
    check("mai usato: oggetto ibrido + «12 lezioni»", s7 == "Benvenuto nel tuo percorso one-to-one ibrido · Vocal Fitness" and "Le 12 lezioni da 60 minuti" in h7)
    check("mai usato: «Imposta la tua password», non «account di sempre»", "Imposta la tua password" in h7 and "account di sempre" not in h7)
    tok7 = link_token(h7)
    check("mai usato: vecchia password valida prima del nuovo link", c.post("/api/auth/login", json={"username": f"cliente{tag}", "password": "SceltaDaAdmin1!"}).status_code == 200)
    db.users.update_one({"id": uid7}, {"$unset": {"last_login_at": ""}})
    check("mai usato: imposta password", c.post("/api/auth/reset-password", json={"token": tok7, "new_password": "MiaPass2026!"}).status_code == 200)
    check("mai usato: vecchia password non vale più", c.post("/api/auth/login", json={"username": f"cliente{tag}", "password": "SceltaDaAdmin1!"}).status_code == 401)
    lg7 = c.post("/api/auth/login", json={"username": f"cliente{tag}", "password": "MiaPass2026!"})
    check("mai usato: accede con la nuova + accesso registrato", lg7.status_code == 200 and bool(db.users.find_one({"id": uid7}).get("last_login_at")))
    check("mai usato: lead resta Vinto + copia mail nel CRM", db.bookings.find_one({"id": l7})["status"] == "won" and any(a["type"] == "email" and "Imposta la tua password" in a["detail"] for a in db.lead_activities.find({"lead_id": l7})))
    db.users.update_one({"id": uid7}, {"$unset": {"last_login_at": ""}})
    db.popup_views.insert_one({"user_id": uid7, "popup_id": "test", "at": "2026-12-16"})
    c.post(f"/api/admin/crm/leads/{l7}/activate-individual", json={"formula": "hybrid", "access_expires_at": exp}, headers=H)
    check("traccia di utilizzo (popup visto) → «account di sempre»", "account di sempre" in mail_to(e7)[2])
    db.popup_views.delete_many({"user_id": uid7, "popup_id": "test"})

    # 2c. same name, no email on the account → blocked, no duplicate
    uid8 = str(uuid.uuid4()); nm = f"Omonimo {tag}"
    db.users.insert_one({"id": uid8, "username": f"omonimo{tag}", "email": "", "full_name": nm, "role": "individual", "hashed_password": "x", "created_at": "2026-12-16"})
    l8 = lead(f"admissions+indomo{tag}@vocalfitness.org", nm)
    r8 = c.post(f"/api/admin/crm/leads/{l8}/activate-individual", json={"formula": "online", "access_expires_at": exp}, headers=H)
    check("account con stesso nome senza email → 409, nessun doppione", r8.status_code == 409 and db.users.count_documents({"full_name": nm}) == 1, r8.json().get("detail", "")[:90])

    # 2d. «Utenti» → Manda link per impostare la password
    r9 = c.post(f"/api/admin/users/{uid8}/send-setup-link", json={}, headers=H)
    check("Manda link: senza email → 422", r9.status_code == 422, r9.json().get("detail"))
    check("Manda link: email già usata → 409", c.post(f"/api/admin/users/{uid8}/send-setup-link", json={"email": e7}, headers=H).status_code == 409)
    e8 = f"admissions+indomo{tag}@vocalfitness.org"
    r9 = c.post(f"/api/admin/users/{uid8}/send-setup-link", json={"email": e8}, headers=H)
    _, s9, h9 = mail_to(e8)
    check("Manda link: email salvata + mail «account pronto» con link", r9.status_code == 200 and db.users.find_one({"id": uid8})["email"] == e8 and s9 == "Il tuo account Vocal Fitness è pronto" and bool(link_token(h9)))
    check("Manda link: copia nella scheda CRM", any(a["type"] == "email" and a["meta"].get("template") == "individual_account" for a in db.lead_activities.find({"lead_id": l8})))
    t9 = db.password_reset_tokens.find_one({"user_id": uid8, "kind": "setup", "used_at": None})
    check("Manda link: 7 giorni", round((t9["expires_at"] - t9["created_at"]).total_seconds() / 86400, 1) == 7.0)
    r10 = c.post(f"/api/admin/users/{uid7}/send-setup-link", json={}, headers=H)
    check("Manda link: utente con email → inviato", r10.status_code == 200 and r10.json()["email"] == e7)

    # 3. guards
    l3 = lead(e1, "x")
    check("senza scadenza → 422", c.post(f"/api/admin/crm/leads/{l3}/activate-individual", json={"formula": "online"}, headers=H).status_code == 422)
    check("scadenza passata → 422", c.post(f"/api/admin/crm/leads/{l3}/activate-individual", json={"formula": "online", "access_expires_at": "2020-01-01"}, headers=H).status_code == 422)
    e4 = f"admissions+staff{tag}@vocalfitness.org"
    db.users.insert_one({"id": str(uuid.uuid4()), "username": e4, "email": e4, "role": "editor", "hashed_password": "x", "created_at": "2026-01-01"})
    l4 = lead(e4, "Staff")
    st = c.post(f"/api/admin/crm/leads/{l4}/activate-individual", json={"formula": "online", "access_expires_at": exp}, headers=H).status_code
    check("email di un account staff → 409, ruolo invariato", st == 409 and db.users.find_one({"email": e4})["role"] == "editor", st)
    l4b = lead("admissions@vocalfitness.org", "Admin")
    before_roles = sorted(u["role"] for u in db.users.find({"$or": [{"email": "admissions@vocalfitness.org"}, {"username": "admissions@vocalfitness.org"}]}))
    st2 = c.post(f"/api/admin/crm/leads/{l4b}/activate-individual", json={"formula": "online", "access_expires_at": exp}, headers=H).status_code
    after_roles = sorted(u["role"] for u in db.users.find({"$or": [{"email": "admissions@vocalfitness.org"}, {"username": "admissions@vocalfitness.org"}]}))
    check("email condivisa con l'admin → 409, nessun account toccato", st2 == 409 and before_roles == after_roles, (st2, after_roles))
    db.bookings.delete_one({"id": l4b})

    # 4. editable copy without deploy
    cp = c.get("/api/admin/individual/copy", headers=H).json()
    cp["hybrid"]["subject"] = "OGGETTO MODIFICATO {nome}"
    c.put("/api/admin/individual/copy", json=cp, headers=H)
    l5 = lead(e2, "Cliente Esistente")
    c.post(f"/api/admin/crm/leads/{l5}/activate-individual", json={"formula": "hybrid", "access_expires_at": exp}, headers=H)
    check("testo modificato dall'admin usato subito", mail_to(e2)[1] == "OGGETTO MODIFICATO Cliente", mail_to(e2)[1])
    cp["hybrid"]["subject"] = ""
    back = c.put("/api/admin/individual/copy", json=cp, headers=H).json()
    check("campo svuotato → testo predefinito", back["hybrid"]["subject"].startswith("Benvenuto"))

    # 5. «Utenti» create: no password field, setup link
    e6 = f"admissions+usrnew{tag}@vocalfitness.org"
    r = c.post("/api/admin/users", json={"username": f"utente{tag}", "email": e6, "full_name": "Utente Nuovo", "role": "individual"}, headers=H)
    check("Utenti: creato senza password, mail inviata", r.status_code == 201 and r.json().get("setup_email_sent") is True, r.text[:150])
    _, s6, h6 = mail_to(e6)
    tok6 = link_token(h6)
    check("Utenti: mail con pulsante, frase scadenza una sola volta", "Imposta la tua password" in h6 and bool(tok6) and h6.count("Password dimenticata") == 1, s6)
    c.post("/api/auth/reset-password", json={"token": tok6, "new_password": "UtentePass2026!"})
    check("Utenti: accesso dopo il link", c.post("/api/auth/login", json={"username": f"utente{tag}", "password": "UtentePass2026!"}).status_code == 200)
    check("Utenti: senza email → 422", c.post("/api/admin/users", json={"username": f"noemail{tag}", "role": "individual"}, headers=H).status_code == 422)

    # no password ever in any mail
    leaked = [m[1] for m in SENT if any(p in m[2] for p in ("NuovaPass2026!", "VecchiaPass2026!", "UtentePass2026!", "SceltaDaAdmin1!", "MiaPass2026!"))]
    check("nessuna password in nessuna mail", not leaked, leaked)
    sp.stop()
    rx = {"$regex": f"^admissions\\+(ind|usr|staff).*{tag}"}
    ids = [u["id"] for u in db.users.find({"$or": [{"email": rx}, {"username": {"$in": [f"utente{tag}", f"cliente{tag}", f"omonimo{tag}"]}}]})]
    db.password_reset_tokens.delete_many({"user_id": {"$in": ids}}); db.users.delete_many({"id": {"$in": ids}})
    lids = [b["id"] for b in db.bookings.find({"email": rx})]
    db.lead_activities.delete_many({"lead_id": {"$in": lids}}); db.bookings.delete_many({"id": {"$in": lids}})
    print("CLEANUP users", len(ids), "leads", len(lids))
    print("ALL PASS" if all(RES) else f"FAILED {RES.count(False)}")


if __name__ == "__main__":
    main()
