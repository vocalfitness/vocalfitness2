"""PDF export of a transcription (Gentium Plus embedded: full IPA coverage, SIL Open Font License)."""
from datetime import datetime
from io import BytesIO
from pathlib import Path
from xml.sax.saxutils import escape
from zoneinfo import ZoneInfo

from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer

FONTS = Path(__file__).resolve().parent.parent / "data" / "fonts"
pdfmetrics.registerFont(TTFont("Gentium", str(FONTS / "GentiumPlus-Regular.ttf")))
pdfmetrics.registerFont(TTFont("Gentium-Bold", str(FONTS / "GentiumPlus-Bold.ttf")))
pdfmetrics.registerFontFamily("Gentium", normal="Gentium", bold="Gentium-Bold", italic="Gentium", boldItalic="Gentium-Bold")

BLUE, INK, MUTED = HexColor("#2563eb"), HexColor("#0f172a"), HexColor("#64748b")
S = {
    "brand": ParagraphStyle("brand", fontName="Gentium-Bold", fontSize=11, textColor=BLUE, leading=14),
    "title": ParagraphStyle("title", fontName="Gentium-Bold", fontSize=20, textColor=INK, leading=25, spaceAfter=2),
    "meta": ParagraphStyle("meta", fontName="Gentium", fontSize=10, textColor=MUTED, leading=13),
    "label": ParagraphStyle("label", fontName="Gentium-Bold", fontSize=9, textColor=BLUE, leading=12, spaceBefore=14, spaceAfter=4),
    "text": ParagraphStyle("text", fontName="Gentium", fontSize=12, textColor=INK, leading=18),
    "ipa": ParagraphStyle("ipa", fontName="Gentium", fontSize=15, textColor=INK, leading=25),
    "rule": ParagraphStyle("rule", fontName="Gentium", fontSize=10, textColor=INK, leading=14, spaceAfter=5),
    "foot": ParagraphStyle("foot", fontName="Gentium", fontSize=8.5, textColor=MUTED, leading=11),
}
LEVELS = {"seg": "Parola per parola", "1": "Attento", "2": "Naturale", "3": "Veloce"}


def _para(text: str) -> str:
    return escape(text).replace("\n", "<br/>")


def build_pdf(text: str, ipa: str, dialect: str, mode: str, rules: dict, edited: bool, weak: bool) -> bytes:
    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm, topMargin=18 * mm, bottomMargin=16 * mm,
                            title="Trascrizione fonetica · Vocal Fitness", author="Vocal Fitness")
    when = datetime.now(ZoneInfo("Europe/Rome")).strftime("%d/%m/%Y")
    forms = "forme deboli" if weak or mode != "seg" else "forme forti"
    meta = f"{'British · RP' if dialect == 'RP' else 'American · GA'} · {LEVELS[mode]} · {forms} · {when}" + (" · IPA modificata a mano" if edited else "")
    flow = [Paragraph("VOCAL FITNESS®", S["brand"]), Paragraph("Trascrizione fonetica inglese", S["title"]), Paragraph(meta, S["meta"]),
            Spacer(1, 6), HRFlowable(width="100%", color=HexColor("#e2e8f0"), thickness=0.7),
            Paragraph("TESTO", S["label"]), Paragraph(_para(text), S["text"]),
            Paragraph("TRASCRIZIONE IPA", S["label"]), Paragraph(_para(ipa), S["ipa"])]
    if rules and not edited:
        flow.append(Paragraph("REGOLE IN QUESTA FRASE", S["label"]))
        for rid, r in rules.items():
            note = f" <i>{escape(r['note'])}</i>" if r.get("note") else ""
            flow.append(Paragraph(f"<b>{escape(r['name'])}</b> ({rid} · {escape(r['grade'])}). {escape(r['text'])}{note}", S["rule"]))
    notes = ["Le parole tra parentesi quadre non sono nei dizionari di pronuncia e non sono state trascritte."] if "[" in ipa else []
    if mode != "seg":
        notes.append("‿ lega due parole · ʲ ʷ sono glide di transizione.")
    flow += [Spacer(1, 14), HRFlowable(width="100%", color=HexColor("#e2e8f0"), thickness=0.7), Spacer(1, 5),
             Paragraph(" ".join(notes + ["Dizionari: Britfone (RP), CMUdict (American). vocalfitness.org/trascrizione-fonetica"]), S["foot"])]
    doc.build(flow)
    return buf.getvalue()
