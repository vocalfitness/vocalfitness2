"""Editable welcome emails for individual clients (one-to-one online / hybrid) and admin-created accounts."""
from utils.group_class_copy import MONTHS

FORMULAS = {"online": "one-to-one online", "hybrid": "ibrido"}

_CLOSE = """Per qualsiasi domanda scrivici su WhatsApp: +39 351 576 5749.

A presto,
Prof. Steve Dapper"""

DEFAULT_COPY = {
    "online": {
        "subject": "Benvenuto nel tuo percorso one-to-one online · Vocal Fitness",
        "body": """Ciao {nome},

benvenuto nel tuo percorso individuale one-to-one online con Vocal Fitness. Le lezioni si svolgono dal vivo in videochiamata: ti scriviamo a breve per fissare insieme la prima.

Da oggi hai accesso al portale Vocal Fitness ({link_portale}): libreria fonetica, Vocal Lab, Shadowing Lab e la tua area clienti. Il tuo accesso è attivo fino al {scadenza}.

{accesso}

""" + _CLOSE,
    },
    "hybrid": {
        "subject": "Benvenuto nel tuo percorso individuale ibrido · Vocal Fitness",
        "body": """Ciao {nome},

benvenuto nel tuo percorso individuale ibrido con Vocal Fitness: lezioni dal vivo con il Prof. Dapper, in presenza e online, e allenamento quotidiano sul portale. Ti scriviamo a breve per fissare insieme la prima lezione.

Da oggi hai accesso al portale Vocal Fitness ({link_portale}): libreria fonetica, Vocal Lab, Shadowing Lab e la tua area clienti. Il tuo accesso è attivo fino al {scadenza}.

{accesso}

""" + _CLOSE,
    },
    "account": {
        "subject": "Il tuo account Vocal Fitness è pronto",
        "body": """Ciao {nome},

abbiamo creato il tuo account sul portale Vocal Fitness ({link_portale}).

{accesso}

""" + _CLOSE,
    },
}


def merged_copy(override: dict | None) -> dict:
    out = {k: dict(v) for k, v in DEFAULT_COPY.items()}
    for k, v in (override or {}).items():
        if k in out and isinstance(v, dict):
            out[k].update({f: s for f, s in v.items() if f in ("subject", "body") and isinstance(s, str) and s.strip()})
    return out


def it_date(iso: str) -> str:
    y, m, d = (int(x) for x in iso[:10].split("-"))
    return f"{d} {MONTHS[m - 1]} {y}"
