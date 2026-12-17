"""Hotspot layout for the shared rest-position header image (/media/sagittal-rest.webp).

Coordinates are 0..100 % of the 16:9 header box. Vowels keep their hotspot texts and only move
to the anatomy at rest; consonants get two hotspots (active + passive articulator).
"""
from typing import Any, Dict, List, Optional, Tuple

P: Dict[str, Tuple[float, float]] = {
    "upper-lip": (33.5, 52.5), "lower-lip": (33.5, 55.0), "lips": (32.8, 53.3),
    "upper-incisors": (36.0, 52.0), "lower-incisors": (36.7, 55.3), "alveolar": (36.9, 48.0), "postalveolar": (39.5, 46.9),
    "hard-palate": (43.75, 46.4), "velum": (49.7, 48.2), "apex": (37.4, 53.0),
    "blade": (39.9, 52.0), "dorsum": (45.0, 49.0), "dorsum-back": (47.2, 50.6),
    "pharynx": (50.1, 56.1), "larynx": (50.4, 73.0),
}

# vowel hotspot id prefix -> anatomy point (rest position)
VOWEL_PREFIX = [
    ("alveolar", "alveolar"), ("hard-pala", "hard-palate"), ("apex", "apex"), ("blade", "blade"),
    ("dorsum", "dorsum"), ("lip", "lips"), ("velum", "velum"), ("pharynx", "pharynx"), ("larynx", "larynx"),
]

PART = {  # point -> (it, en)
    "upper-lip": ("Labbro superiore", "Upper lip"), "lower-lip": ("Labbro inferiore", "Lower lip"),
    "lips": ("Labbra", "Lips"), "lower-incisors": ("Incisivi inferiori", "Lower incisors"), "upper-incisors": ("Incisivi superiori", "Upper incisors"),
    "alveolar": ("Cresta alveolare", "Alveolar ridge"), "postalveolar": ("Zona postalveolare", "Post-alveolar region"),
    "hard-palate": ("Palato duro", "Hard palate"), "velum": ("Velo (palato molle)", "Velum (soft palate)"),
    "apex": ("Apice della lingua", "Tongue tip"), "blade": ("Lama della lingua", "Tongue blade"),
    "dorsum": ("Dorso della lingua", "Tongue body"), "dorsum-back": ("Dorso posteriore", "Back of the tongue"),
    "larynx": ("Glottide", "Glottis"),
}

ART_IT = {"upper-lip": "il labbro superiore", "lower-lip": "il labbro inferiore", "lips": "le labbra",
          "upper-incisors": "gli incisivi superiori", "lower-incisors": "gli incisivi inferiori", "alveolar": "la cresta alveolare", "postalveolar": "la zona postalveolare",
          "hard-palate": "il palato duro", "velum": "il velo (palato molle)", "apex": "l'apice della lingua",
          "blade": "la lama della lingua", "dorsum": "il dorso della lingua", "dorsum-back": "il dorso posteriore della lingua",
          "larynx": "la glottide"}
FEM = {"alveolar", "postalveolar"}

# consonant card id -> [(point, role)] role: active | passive
CONS: Dict[str, List[Tuple[str, str]]] = {
    **{c: [("lower-lip", "active"), ("upper-lip", "passive")] for c in ("p-pen", "b-bin", "m-man")},
    **{c: [("lower-lip", "active"), ("upper-incisors", "passive")] for c in ("f-fan", "v-van")},
    **{c: [("apex", "active"), ("upper-incisors", "passive")] for c in ("th-thin", "dh-this")},
    **{c: [("apex", "active"), ("alveolar", "passive")] for c in ("t-ten", "d-din", "n-nun", "l-light")},
    **{c: [("blade", "active"), ("alveolar", "passive")] for c in ("s-sip", "z-zip")},
    **{c: [("blade", "active"), ("postalveolar", "passive")] for c in ("sh-ship", "zh-vision", "ch-church", "j-judge")},
    **{c: [("dorsum-back", "active"), ("velum", "passive")] for c in ("k-cat", "g-get", "ng-sing")},
    "y-yes": [("dorsum", "active"), ("hard-palate", "passive")],
    "r-red": [("apex", "active"), ("postalveolar", "passive")],
    "w-wet": [("lips", "active"), ("dorsum-back", "active")],
    "h-hat": [("larynx", "active")],
}

MANNER_IT = {"Plosive": "occlusiva", "Fricative": "fricativa", "Affricate": "affricata", "Nasal": "nasale",
             "Approximant": "approssimante", "Lateral approximant": "approssimante laterale"}
GESTURE = {  # manner -> (it, en) what the active articulator does
    "Plosive": ("chiude del tutto il passaggio contro", "makes a full closure against"),
    "Nasal": ("chiude la bocca contro", "closes the mouth against"),
    "Fricative": ("si avvicina lasciando una fessura stretta verso", "comes close, leaving a narrow gap, to"),
    "Affricate": ("chiude e poi rilascia in fessura contro", "closes and then releases into a narrow gap against"),
    "Approximant": ("si avvicina senza attrito verso", "moves towards, without friction,"),
    "Lateral approximant": ("tocca al centro, lasciando passare l'aria ai lati,", "touches in the middle, letting air flow at the sides,"),
}


def _bi(it: str, en: str) -> Dict[str, str]:
    return {"it": it, "en": en}


def _hs(hid: str, point: str, title_it: str, title_en: str, role_it: str, role_en: str, det_it: str, det_en: str) -> Dict[str, Any]:
    x, y = P[point]
    it, en = PART[point]
    return {"id": hid, "x": x, "y": y, "label": en, "labelLocalized": _bi(it, en), "title": title_en,
            "titleLocalized": _bi(title_it, title_en), "role": role_en, "roleLocalized": _bi(role_it, role_en),
            "detail": det_en, "detailLocalized": _bi(det_it, det_en)}


def consonant_hotspots(card_id: str, ipa: str, canon: Optional[Dict[str, Any]]) -> List[Dict[str, Any]]:
    pairs = CONS[card_id]
    manner = (canon or {}).get("manner", "")
    voiced = (canon or {}).get("voicing") == "Voiced"
    kind_it = f"{MANNER_IT.get(manner, manner.lower())} {'sonora' if voiced else 'sorda'}"
    kind_en = f"{'voiced' if voiced else 'voiceless'} {manner.lower()}"
    if card_id == "h-hat":
        return [_hs("glottis", "larynx", "Glottide aperta", "Open glottis", "Luogo dell'articolazione", "Place of articulation",
                    "Per /h/ le corde vocali restano aperte: l'aria passa libera e crea un leggero fruscio nella glottide. La bocca prende già la forma della vocale che segue.",
                    "For /h/ the vocal folds stay apart: air flows freely and makes a soft friction at the glottis. The mouth already takes the shape of the next vowel.")]
    if card_id == "w-wet":
        return [_hs("active-lips", "lips", "Labbra arrotondate", "Rounded lips", "Articolatore attivo", "Active articulator",
                    "Per /w/ le labbra si arrotondano e si avvicinano, senza toccarsi.", "For /w/ the lips round and come close, without touching."),
                _hs("active-dorsum", "dorsum-back", "Dorso verso il velo", "Back of the tongue towards the velum", "Articolatore attivo", "Active articulator",
                    "Allo stesso tempo il dorso si alza verso il velo: /w/ è un'approssimante labiovelare sonora.",
                    "At the same time the back of the tongue rises towards the velum: /w/ is a voiced labial-velar approximant.")]
    (a, _), (p, _) = pairs
    a_it, a_en = ART_IT[a], PART[a][1]
    p_it, p_en = ART_IT[p], PART[p][1]
    g_it, g_en = GESTURE.get(manner, ("si avvicina a", "moves towards"))
    if card_id == "r-red":
        g_it, g_en = "si alza e si piega leggermente all'indietro verso", "rises and curls slightly back towards"
    det_it = f"Per /{ipa}/ {a_it} {g_it} {p_it}: {kind_it}."
    det_en = f"For /{ipa}/ the {a_en.lower()} {g_en} the {p_en.lower()}: {kind_en}."
    if manner == "Lateral approximant":
        det_it = f"Per /{ipa}/ {a_it} tocca {p_it} al centro e lascia passare l'aria ai lati: {kind_it}."
        det_en = f"For /{ipa}/ the {a_en.lower()} touches the {p_en.lower()} in the middle and lets air flow at the sides: {kind_en}."
    pas_it = f"{p_it[0].upper()}{p_it[1:]} resta ferma: è il punto che {a_it} raggiunge per /{ipa}/." if p in FEM else f"{p_it[0].upper()}{p_it[1:]} resta{'no' if p == 'upper-incisors' else ''} ferm{'i' if p == 'upper-incisors' else 'o'}: è il punto che {a_it} raggiunge per /{ipa}/."
    pas_en = f"The {p_en.lower()} stays still: it is the target the {a_en.lower()} reaches for /{ipa}/."
    return [_hs("active-articulator", a, PART[a][0], a_en, "Articolatore attivo", "Active articulator", det_it, det_en),
            _hs("passive-articulator", p, PART[p][0], p_en, "Articolatore passivo", "Passive articulator", pas_it, pas_en)]


def vowel_hotspots(hotspots: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    out = []
    for h in hotspots or []:
        h = dict(h)
        for prefix, point in VOWEL_PREFIX:
            if h.get("id", "").startswith(prefix):
                h["x"], h["y"] = P[point]
                break
        out.append(h)
    return out
