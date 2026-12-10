"""Prosody PREDICTED from text only (canonical v1.3, level 1): groups, nuclear accent, default tone. Never a measurement."""
import re

from utils.prosody_compare import is_function
from utils.transcriber import transcribe

STRANDED = {"do", "does", "did", "be", "have", "has", "had", "is", "are", "was", "were", "can", "will", "would", "should"}
WH = {"what", "who", "whom", "whose", "which", "where", "when", "why", "how"}
TOKEN = re.compile(r"[A-Za-z0-9']+|[,;:.!?—–]")


def predict(text: str, dialect: str) -> list:
    groups, cur = [], []
    sentence_first = None
    for tok in TOKEN.findall(text) + ["."]:
        if tok[0].isalnum() or tok[0] == "'":
            if sentence_first is None:
                sentence_first = tok.lower()
            cur.append(tok)
            continue
        if not cur:
            continue
        final = tok in ".!?"
        lex = [i for i, w in enumerate(cur) if not is_function(w) or (i == len(cur) - 1 and w.lower() in STRANDED)]
        acc = (lex or [len(cur) - 1])[-1]
        if tok == "?" and sentence_first in WH:
            tone, why = "fall", "domanda con «%s»: la voce scende" % sentence_first
        elif tok == "?":
            tone, why = "rise", "domanda sì/no: la voce sale" + (" (in americano spesso scende)" if dialect == "US" else "")
        elif not final:
            tone, why = "rise", "frase non finita: la voce sale"
        else:
            tone, why = "fall", "la voce scende"
        phrase = " ".join(cur)
        ipas = [t["ipa"] or "…" for t in transcribe(phrase + (tok if tok != "—" else ""), dialect, weak=True) if "ipa" in t]
        if len(ipas) == len(cur):
            ipas[acc] = next((t["ipa"] for t in transcribe(cur[acc], dialect) if t.get("ipa")), ipas[acc])
        ipa = " ".join(ipas)
        groups.append({"words": cur, "accent": acc, "tone": tone, "why": why, "ipa": ipa, "end": tok if tok != "." or text.rstrip().endswith(".") else ""})
        cur = []
        if final:
            sentence_first = None
    return groups
