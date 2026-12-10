"""Speak Right 101 group classes: editable email/page texts (content store defaults), rendering, dates in Rome time, .ics."""
import html
import re
import uuid
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

ROME = ZoneInfo("Europe/Rome")
LESSON_MIN = 60
WHATSAPP = "+39 351 576 5749"
DAYS = ["lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato", "domenica"]
MONTHS = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"]

FAQ_INTERACT = ("Sì. Durante la diretta puoi fare domande in chat, ogni lezione si chiude con uno spazio domande e risposte, e il Prof. Dapper "
                "invita alcuni studenti nel suo studio, in video e audio, per lavorare dal vivo sulla loro pronuncia.")

DEFAULT_COPY = {
    "faq": [
        ["Quando sono le lezioni?", "Giorni e orari si decidono con un sondaggio tra gli iscritti della tua classe, che ti mandiamo quando la classe è pronta."],
        ["E se non posso esserci?", "Ogni lezione viene registrata e la trovi sul portale subito dopo la diretta, da rivedere quando vuoi."],
        ["Posso interagire con il professore?", FAQ_INTERACT],
        ["Quante persone ci sono in classe?", "Fino a 100 studenti."],
    ],
    "welcome": {
        "subject": "Sei dentro! La tua classe Speak Right 101 si sta formando",
        "body": """Ciao {nome},

grazie per esserti iscritto al corso di gruppo Speak Right 101. Il pagamento è confermato e il tuo posto nella {classe} è riservato.

Sei in lista d'attesa: stiamo raccogliendo gli iscritti per formare la classe. Appena è pronta ti scriviamo per scegliere insieme giorni e orari delle lezioni, con un breve sondaggio.

Intanto hai già accesso completo al portale Vocal Fitness: {link_portale}. Puoi iniziare subito con Phonetic Lab, Vocal Lab e Shadowing Lab. Prima dell'inizio riceverai anche le istruzioni per la valutazione diagnostica gratuita.

{accesso}

Le risposte alle domande più frequenti:

Quando sono le lezioni? Giorni e orari si decidono con un sondaggio tra gli iscritti della tua classe, che ti mandiamo quando la classe è pronta.

E se non posso esserci? Ogni lezione viene registrata e la trovi sul portale subito dopo la diretta, da rivedere quando vuoi.

Posso interagire con il professore? """ + FAQ_INTERACT + """

Quante persone ci sono in classe? Fino a 100 studenti.

Lo stato della tua classe lo trovi sempre nella pagina «La mia classe» del portale: {link_mia_classe}.

Per qualsiasi domanda scrivici su WhatsApp: +39 351 576 5749.

A presto,
Prof. Steve Dapper""",
    },
    "survey": {
        "subject": "Scegli i tuoi orari · {classe} Speak Right 101",
        "body": """Ciao {nome},

la tua {classe} di Speak Right 101 sta per partire! Per fissare giorni e orari delle 12 lezioni ci serve sapere quando puoi esserci.

Apri il sondaggio e tocca tutte le fasce in cui sei disponibile (ora di Roma). Bastano pochi secondi, anche dal telefono: {link_sondaggio}

Ogni lezione dura 60 minuti e viene registrata: se una volta non puoi esserci, la rivedi sul portale.

A presto,
Prof. Steve Dapper""",
    },
    "survey_reminder": {
        "subject": "Manca solo la tua risposta · {classe} Speak Right 101",
        "body": """Ciao {nome},

stiamo fissando il calendario della tua {classe} e non abbiamo ancora le tue disponibilità.

Tocca le fasce in cui puoi esserci: ci vogliono pochi secondi. {link_sondaggio}

A presto,
Prof. Steve Dapper""",
    },
    "ready": {
        "subject": "La tua classe è pronta · {classe} Speak Right 101",
        "body": """Ciao {nome},

ci siamo: la tua {classe} di Speak Right 101 è pronta. Grazie per aver indicato le tue disponibilità.

Le lezioni sono il {giorno_ora} (ora di Roma), 60 minuti ciascuna. Ecco il calendario completo:

{calendario}

In allegato trovi il file del calendario: aprilo per aggiungere tutte le 12 lezioni al tuo calendario (Google, Apple o Outlook). Il giorno prima di ogni lezione ti mandiamo un promemoria con il link della diretta.

Prima della prima lezione: la valutazione diagnostica gratuita. È un breve incontro individuale per definire il tuo punto di partenza e il traguardo. Per prenotarla scrivici su WhatsApp al +39 351 576 5749 indicando nome e classe.

Calendario, link alle dirette e registrazioni li trovi sempre nella pagina «La mia classe»: {link_mia_classe}.

A presto,
Prof. Steve Dapper""",
    },
    "lesson_reminder": {
        "subject": "Domani la lezione {numero} di 12 · Speak Right 101",
        "body": """Ciao {nome},

domani, {data} alle {ora} (ora di Roma), c'è la lezione {numero} di 12 della tua {classe}.

Link della diretta: {link_diretta}

Entra qualche minuto prima per controllare audio e video. Se non puoi esserci, la registrazione sarà sul portale subito dopo: {link_mia_classe}

A presto,
Prof. Steve Dapper""",
    },
}

STATUS_LABEL = {"open": "Iscrizioni aperte", "closed": "Iscrizioni chiuse", "survey": "Sondaggio orari",
                "scheduled": "Calendario pronto", "running": "In corso", "done": "Conclusa"}


def merged_copy(override: dict | None) -> dict:
    out = {k: (dict(v) if isinstance(v, dict) else list(v)) for k, v in DEFAULT_COPY.items()}
    for k, v in (override or {}).items():
        if k in out and isinstance(out[k], dict) and isinstance(v, dict):
            out[k].update({kk: vv for kk, vv in v.items() if isinstance(vv, str) and vv.strip()})
        elif k == "faq" and isinstance(v, list) and v:
            out[k] = v
    return out


_URL = re.compile(r"(https?://[^\s<]+[^\s<.,;:!?)»])")


def render(tpl: dict, values: dict, html_values: dict | None = None) -> tuple:
    """Plain-text template → (subject, html, text). {key} from values (escaped) and html_values (raw HTML blocks)."""
    html_values = html_values or {}
    subject = tpl["subject"]
    for k, v in values.items():
        subject = subject.replace("{" + k + "}", str(v))
    text = tpl["body"]
    for k, v in values.items():
        text = text.replace("{" + k + "}", str(v))
    paras = []
    for block in re.split(r"\n\s*\n", text.strip()):
        key = block.strip()
        if key.startswith("{") and key.endswith("}") and key[1:-1] in html_values:
            if html_values[key[1:-1]]:
                paras.append(html_values[key[1:-1]])
            continue
        body = _URL.sub(r'<a href="\1" style="color:#2563eb">\1</a>', html.escape(block.strip())).replace("\n", "<br>")
        paras.append(f'<p style="margin:0 0 14px;line-height:1.6">{body}</p>')
    plain = re.sub(r"\n\s*\{(" + "|".join(map(re.escape, html_values)) + r")\}\s*\n", "\n", text) if html_values else text
    return subject, "".join(paras), plain


def rome_dt(date: str, time: str) -> datetime:
    return datetime.strptime(f"{date} {time}", "%Y-%m-%d %H:%M").replace(tzinfo=ROME)


def long_date(dt: datetime) -> str:
    return f"{DAYS[dt.weekday()]} {dt.day} {MONTHS[dt.month - 1]}"


def slot_label(slot: dict) -> str:
    return f"{DAYS[int(slot['day'])].capitalize()} ore {slot['time']}"


def calendar_html(lessons: list) -> str:
    rows = "".join(f'<tr><td style="padding:5px 14px 5px 0;color:#64748b">Lezione {i + 1}</td><td style="padding:5px 0"><b>{long_date(rome_dt(l["date"], l["time"])).capitalize()}</b>, ore {l["time"]}</td></tr>'
                   for i, l in enumerate(lessons))
    return f'<table style="border-collapse:collapse;margin:0 0 16px">{rows}</table>'


def ics(class_name: str, lessons: list, site: str) -> bytes:
    def utc(dt):
        return dt.astimezone(ZoneInfo("UTC")).strftime("%Y%m%dT%H%M%SZ")
    now = utc(datetime.now(ROME))
    out = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Vocal Fitness//Speak Right 101//IT", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"]
    for i, l in enumerate(lessons):
        start = rome_dt(l["date"], l["time"])
        uid = uuid.uuid5(uuid.NAMESPACE_URL, f"{class_name}-{i}-{l['date']}")
        out += ["BEGIN:VEVENT", f"UID:{uid}@vocalfitness.org", f"DTSTAMP:{now}",
                f"DTSTART:{utc(start)}", f"DTEND:{utc(start + timedelta(minutes=LESSON_MIN))}",
                f"SUMMARY:Speak Right 101 · Lezione {i + 1} di 12 ({class_name})",
                f"DESCRIPTION:Diretta con il Prof. Steve Dapper. Link della diretta e registrazioni: {site}/lms/la-mia-classe",
                f"URL:{site}/lms/la-mia-classe", "END:VEVENT"]
    out.append("END:VCALENDAR")
    return ("\r\n".join(out) + "\r\n").encode()
