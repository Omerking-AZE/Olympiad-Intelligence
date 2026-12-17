"""Direct, popup-free PDF generation for Olympiad Intelligence exports."""
from __future__ import annotations

import base64
import binascii
import io
import re
from pathlib import Path
from xml.sax.saxutils import escape

import reportlab
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Flowable, Image, PageBreak, Paragraph, SimpleDocTemplate, Spacer

MAX_PAGES = 80
MAX_BLOCKS = 5000
MAX_TEXT_CHARS = 220_000
MAX_IMAGE_BYTES = 8 * 1024 * 1024
MAX_TOTAL_IMAGE_BYTES = 16 * 1024 * 1024
MAX_STROKES_PER_PAGE = 1000
MAX_POINTS_PER_STROKE = 1200


class PdfExportError(ValueError):
    """Raised when an export payload is invalid or exceeds safe limits."""


def _register_font_family() -> str:
    """Use ReportLab's bundled Vera fonts, with core-font fallback."""
    font_dir = Path(reportlab.__file__).resolve().parent / "fonts"
    paths = {
        "normal": font_dir / "Vera.ttf",
        "bold": font_dir / "VeraBd.ttf",
        "italic": font_dir / "VeraIt.ttf",
        "bold_italic": font_dir / "VeraBI.ttf",
    }
    if all(path.is_file() for path in paths.values()):
        try:
            if "OI-Vera" not in pdfmetrics.getRegisteredFontNames():
                pdfmetrics.registerFont(TTFont("OI-Vera", str(paths["normal"])))
                pdfmetrics.registerFont(TTFont("OI-Vera-Bold", str(paths["bold"])))
                pdfmetrics.registerFont(TTFont("OI-Vera-Italic", str(paths["italic"])))
                pdfmetrics.registerFont(TTFont("OI-Vera-BoldItalic", str(paths["bold_italic"])))
                pdfmetrics.registerFontFamily(
                    "OI-Vera",
                    normal="OI-Vera",
                    bold="OI-Vera-Bold",
                    italic="OI-Vera-Italic",
                    boldItalic="OI-Vera-BoldItalic",
                )
            return "OI-Vera"
        except Exception:
            pass
    return "Helvetica"


FONT_NAME = _register_font_family()


def _filename(value: object) -> str:
    stem = str(value or "olympiad-intelligence").strip()
    stem = re.sub(r"\.pdf$", "", stem, flags=re.IGNORECASE)
    stem = re.sub(r"[^A-Za-z0-9._-]+", "-", stem).strip("-._")
    return (stem[:80] or "olympiad-intelligence") + ".pdf"


def _hex_color(value: object, fallback: str = "#2563eb") -> colors.Color:
    raw = str(value or "")
    if not re.fullmatch(r"#[0-9a-fA-F]{6}", raw):
        raw = fallback
    return colors.HexColor(raw)


def _paragraph_styles() -> dict[str, ParagraphStyle]:
    base = {"fontName": FONT_NAME, "textColor": colors.HexColor("#182230"), "wordWrap": "CJK"}
    return {
        "normal": ParagraphStyle(
            "OINormal", **base, fontSize=9.5, leading=14, spaceAfter=7, alignment=TA_LEFT
        ),
        "title": ParagraphStyle(
            "OITitle", **base, fontSize=18, leading=23, spaceAfter=10,
            alignment=TA_CENTER, textColor=colors.HexColor("#172033"),
        ),
        "heading": ParagraphStyle(
            "OIHeading", **base, fontSize=14, leading=18, spaceBefore=7,
            spaceAfter=8, textColor=colors.HexColor("#172033"),
        ),
        "subheading": ParagraphStyle(
            "OISubheading", **base, fontSize=11, leading=15, spaceBefore=4,
            spaceAfter=6, textColor=colors.HexColor("#172033"),
        ),
        "small": ParagraphStyle(
            "OISmall", **base, fontSize=8, leading=11, spaceAfter=5,
            textColor=colors.HexColor("#586579"),
        ),
        "center": ParagraphStyle(
            "OICenter", **base, fontSize=9.5, leading=14, spaceAfter=6, alignment=TA_CENTER
        ),
    }


class WritingLines(Flowable):
    """Light answer-sheet rules that stay in the generated PDF."""

    def __init__(self, requested_height: float = 420, spacing: float = 23):
        super().__init__()
        self.requested_height = max(40, min(float(requested_height), 620))
        self.spacing = max(12, min(float(spacing), 36))
        self.width = 0
        self.height = 0

    def wrap(self, available_width, available_height):
        self.width = available_width
        self.height = max(36, min(self.requested_height, available_height))
        return self.width, self.height

    def draw(self):
        self.canv.saveState()
        self.canv.setStrokeColor(colors.HexColor("#cbd5e1"))
        self.canv.setLineWidth(0.45)
        y = self.height - 7
        while y > 4:
            self.canv.line(0, y, self.width, y)
            y -= self.spacing
        self.canv.restoreState()


def _image_flowable(block: dict, available_width: float):
    encoded = block.get("data")
    mime = str(block.get("mime") or "").lower()
    if not isinstance(encoded, str) or mime not in {"image/png", "image/jpeg"}:
        raise PdfExportError("A PDF image had an unsupported format.")
    try:
        raw = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError) as error:
        raise PdfExportError("A PDF image could not be decoded.") from error
    if not raw or len(raw) > MAX_IMAGE_BYTES:
        raise PdfExportError("A PDF image exceeded the allowed size.")
    if mime == "image/png" and not raw.startswith(b"\x89PNG\r\n\x1a\n"):
        raise PdfExportError("A PDF image was not a valid PNG.")
    if mime == "image/jpeg" and not raw.startswith(b"\xff\xd8\xff"):
        raise PdfExportError("A PDF image was not a valid JPEG.")
    try:
        image = Image(
            io.BytesIO(raw),
            width=available_width,
            height=118 * mm,
            kind="proportional",
            hAlign="CENTER",
        )
    except Exception as error:
        raise PdfExportError("A problem image could not be embedded in the PDF.") from error
    image.hAlign = "CENTER"
    image.spaceBefore = 5
    image.spaceAfter = 9
    return image


def _draw_notebook_background(canvas, page_info: dict, page_width: float, page_height: float):
    background = str(page_info.get("background") or "blank")
    canvas.saveState()
    if background in {"squared", "lined", "dotted"}:
        canvas.setStrokeColor(colors.HexColor("#d5deed"))
        canvas.setFillColor(colors.HexColor("#c9d4e4"))
        canvas.setLineWidth(0.35)
        if background == "squared":
            gap = 18
            x = 0.0
            while x <= page_width:
                canvas.line(x, 0, x, page_height)
                x += gap
            y = 0.0
            while y <= page_height:
                canvas.line(0, y, page_width, y)
                y += gap
        elif background == "lined":
            y = 0.0
            while y <= page_height:
                canvas.line(0, y, page_width, y)
                y += 18
        else:
            y = 7.0
            while y <= page_height:
                x = 7.0
                while x <= page_width:
                    canvas.circle(x, y, 0.65, stroke=0, fill=1)
                    x += 13.5
                y += 13.5

    for stroke in page_info.get("strokes", []):
        points = stroke.get("points")
        if not isinstance(points, list) or len(points) < 2 or len(points) > MAX_POINTS_PER_STROKE:
            continue
        path = canvas.beginPath()
        try:
            first_x = float(points[0][0]) / 1000 * page_width
            first_y = page_height - float(points[0][1]) / 1414 * page_height
            path.moveTo(first_x, first_y)
            for point in points[1:]:
                x = float(point[0]) / 1000 * page_width
                y = page_height - float(point[1]) / 1414 * page_height
                path.lineTo(x, y)
            canvas.setStrokeColor(_hex_color(stroke.get("color")))
            canvas.setLineWidth(max(0.6, min(float(stroke.get("width") or 2.6), 8.0)))
            canvas.setLineCap(1)
            canvas.setLineJoin(1)
            canvas.drawPath(path, stroke=1, fill=0)
        except (TypeError, ValueError, IndexError):
            continue
    canvas.restoreState()


def build_pdf_document(payload: object) -> tuple[bytes, str]:
    """Build an A4 PDF from validated text/image blocks and return bytes plus filename."""
    if not isinstance(payload, dict):
        raise PdfExportError("The PDF export request was invalid.")
    pages = payload.get("pages")
    if not isinstance(pages, list) or not pages or len(pages) > MAX_PAGES:
        raise PdfExportError("The PDF must contain between 1 and 80 pages.")

    filename = _filename(payload.get("filename"))
    kind = str(payload.get("kind") or "document")
    total_blocks = 0
    total_text = 0
    total_image_bytes = 0
    clean_pages: list[dict] = []

    for page in pages:
        if not isinstance(page, dict):
            raise PdfExportError("A PDF page was invalid.")
        blocks = page.get("blocks", [])
        if not isinstance(blocks, list):
            raise PdfExportError("A PDF page contained invalid content.")
        strokes = page.get("strokes", [])
        if not isinstance(strokes, list) or len(strokes) > MAX_STROKES_PER_PAGE:
            raise PdfExportError("A notebook page contained too many pen strokes.")
        clean_strokes = []
        for stroke in strokes:
            if not isinstance(stroke, dict):
                continue
            points = stroke.get("points")
            if not isinstance(points, list) or len(points) < 2 or len(points) > MAX_POINTS_PER_STROKE:
                continue
            safe_points = []
            for point in points:
                if not isinstance(point, (list, tuple)) or len(point) != 2:
                    continue
                try:
                    x, y = float(point[0]), float(point[1])
                except (TypeError, ValueError):
                    continue
                if 0 <= x <= 1000 and 0 <= y <= 1414:
                    safe_points.append([x, y])
            if len(safe_points) >= 2:
                clean_strokes.append({
                    "points": safe_points,
                    "color": str(stroke.get("color") or "#2563eb")[:20],
                    "width": stroke.get("width", 2.6),
                })

        safe_blocks = []
        for block in blocks:
            total_blocks += 1
            if total_blocks > MAX_BLOCKS or not isinstance(block, dict):
                raise PdfExportError("The PDF contains too much content.")
            block_type = block.get("type")
            if block_type == "text":
                text = block.get("text")
                if not isinstance(text, str):
                    continue
                total_text += len(text)
                if total_text > MAX_TEXT_CHARS:
                    raise PdfExportError("The PDF text exceeds the allowed size.")
                safe_blocks.append({
                    "type": "text",
                    "text": text[:MAX_TEXT_CHARS],
                    "style": str(block.get("style") or "normal")[:20],
                })
            elif block_type == "image":
                encoded = block.get("data")
                if not isinstance(encoded, str):
                    continue
                try:
                    decoded_length = len(base64.b64decode(encoded, validate=True))
                except (binascii.Error, ValueError) as error:
                    raise PdfExportError("A PDF image could not be decoded.") from error
                if decoded_length > MAX_IMAGE_BYTES:
                    raise PdfExportError("A PDF image exceeded the allowed size.")
                total_image_bytes += decoded_length
                if total_image_bytes > MAX_TOTAL_IMAGE_BYTES:
                    raise PdfExportError(
                        "The combined problem images exceed the PDF size limit. Export fewer problems at a time."
                    )
                safe_blocks.append({
                    "type": "image",
                    "data": encoded,
                    "mime": block.get("mime"),
                })
            elif block_type == "writing_space":
                safe_blocks.append({"type": "writing_space"})
        clean_pages.append({
            "blocks": safe_blocks,
            "background": str(page.get("background") or "blank"),
            "strokes": clean_strokes,
        })

    buffer = io.BytesIO()
    page_width, page_height = A4
    margin = 15 * mm
    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=margin,
        leftMargin=margin,
        topMargin=15 * mm,
        bottomMargin=15 * mm,
        title=filename[:-4],
        author="Olympiad Intelligence",
        pageCompression=1,
    )
    styles = _paragraph_styles()
    available_width = page_width - 2 * margin
    story = []

    for page_index, page in enumerate(clean_pages):
        blocks = page["blocks"]
        if not blocks:
            story.append(Paragraph("Olympiad Intelligence", styles["title"]))
            story.append(Spacer(1, 10))
        for block in blocks:
            block_type = block["type"]
            if block_type == "text":
                text = str(block["text"]).replace("\r\n", "\n").replace("\r", "\n")
                safe_text = escape(text).replace("\n", "<br/>")
                if safe_text.strip():
                    style = styles.get(block["style"], styles["normal"])
                    story.append(Paragraph(safe_text, style))
            elif block_type == "image":
                story.append(_image_flowable(block, available_width))
            elif block_type == "writing_space":
                story.append(Spacer(1, 7))
                story.append(WritingLines())

        if page_index < len(clean_pages) - 1:
            story.append(PageBreak())

    if not story:
        story = [Paragraph("Olympiad Intelligence", styles["title"])]

    def draw_page(canvas, doc):
        if kind == "notebook" and 0 <= doc.page - 1 < len(clean_pages):
            _draw_notebook_background(canvas, clean_pages[doc.page - 1], page_width, page_height)
        canvas.saveState()
        canvas.setFont(FONT_NAME if FONT_NAME != "Helvetica" else "Helvetica", 7)
        canvas.setFillColor(colors.HexColor("#64748b"))
        canvas.drawCentredString(page_width / 2, 7 * mm, f"Olympiad Intelligence  ·  {doc.page}")
        canvas.restoreState()

    try:
        document.build(story, onFirstPage=draw_page, onLaterPages=draw_page)
        result = buffer.getvalue()
    except Exception as error:
        raise PdfExportError("The PDF could not be generated. Check the exported content and try again.") from error
    if not result.startswith(b"%PDF-"):
        raise PdfExportError("The PDF generator returned an invalid document.")
    return result, filename
