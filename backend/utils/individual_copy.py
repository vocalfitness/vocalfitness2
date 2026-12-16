"""Editable welcome emails for individual clients (one-to-one online / hybrid) and admin-created accounts."""
from utils.group_class_copy import MONTHS

FORMULAS = {"online": "one-to-one online", "hybrid": "ibrido"}

_CLOSE = """Per qualsiasi domanda scrivici su WhatsApp: +39 351 576 5749.

A presto,
Prof. Steve Dapper"""

DEFAULT_COPY = {
    "online": {
        "subject": "Benvenuto nel tuo percorso one-to-one · Vocal Fitness",
        "body": """Ciao {nome},

benvenuto nel tuo percorso individuale one-to-one online con Vocal Fitness. Da qui in avanti lavoriamo solo su di te: sui suoni che ti mancano, sul tuo ritmo e su come suona il tuo inglese.

Le 12 lezioni da 60 minuti si svolgono dal vivo in videochiamata. Ti scriviamo a breve su WhatsApp per fissare insieme la prima.

Intanto hai già accesso completo al portale: libreria fonetica, Vocal Lab, Shadowing Lab, le lezioni, il trascrittore fonetico e la tua area clienti, con i materiali che preparo per te e la chat diretta con me. Il tuo accesso è attivo fino al {scadenza}.

{accesso}

""" + _CLOSE,
    },
    "hybrid": {
        "subject": "Benvenuto nel tuo percorso one-to-one ibrido · Vocal Fitness",
        "body": """Ciao {nome},

benvenuto nel tuo percorso individuale one-to-one ibrido con Vocal Fitness. Da qui in avanti lavoriamo solo su di te: sui suoni che ti mancano, sul tuo ritmo e su come suona il tuo inglese.

Le 12 lezioni da 60 minuti si svolgono dal vivo, in presenza e online, secondo il calendario che concordiamo insieme. Ti scriviamo a breve su WhatsApp per fissare la prima.

Intanto hai già accesso completo al portale: libreria fonetica, Vocal Lab, Shadowing Lab, le lezioni, il trascrittore fonetico e la tua area clienti, con i materiali che preparo per te e la chat diretta con me. Il tuo accesso è attivo fino al {scadenza}.

{accesso}

""" + _CLOSE,
    },
    "account": {
        "subject": "Il tuo account Vocal Fitness è pronto",
        "body": """Ciao {nome},

il tuo account sul portale Vocal Fitness è pronto. Per entrare imposta la tua password con il pulsante qui sotto: il link vale 7 giorni e si usa una volta sola.

{accesso}

Se il link scade, nella pagina di accesso scegli «Password dimenticata?» e te ne mandiamo uno nuovo.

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
