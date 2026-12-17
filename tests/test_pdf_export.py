"""Regression tests for direct PDF generation."""
import base64
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from pdf_export import PdfExportError, build_pdf_document


class TestPdfExport(unittest.TestCase):
    def test_generates_a_pdf_without_browser_printing(self):
        content, filename = build_pdf_document({
            "filename": "Olympiad test",
            "kind": "problem_set",
            "pages": [{
                "blocks": [
                    {"type": "text", "text": "Olympiad Intelligence", "style": "title"},
                    {"type": "text", "text": "A math problem with x² + y² = 1.", "style": "normal"},
                ],
            }],
        })
        self.assertTrue(content.startswith(b"%PDF-"))
        self.assertEqual(filename, "Olympiad-test.pdf")

    def test_generates_pdf_with_embedded_png_image(self):
        png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j3p8AAAAASUVORK5CYII="
        content, _ = build_pdf_document({
            "filename": "image-test",
            "kind": "mock",
            "pages": [{
                "blocks": [
                    {"type": "text", "text": "Figure", "style": "heading"},
                    {"type": "image", "data": png, "mime": "image/png"},
                ],
            }],
        })
        self.assertTrue(content.startswith(b"%PDF-"))

    def test_rejects_empty_or_oversized_page_lists(self):
        with self.assertRaises(PdfExportError):
            build_pdf_document({"pages": []})
        with self.assertRaises(PdfExportError):
            build_pdf_document({"pages": [{}] * 81})

    def test_rejects_invalid_image_payload(self):
        with self.assertRaises(PdfExportError):
            build_pdf_document({
                "pages": [{
                    "blocks": [{
                        "type": "image",
                        "data": base64.b64encode(b"not an image").decode(),
                        "mime": "image/png",
                    }],
                }],
            })

    def test_sanitizes_download_filename(self):
        _, filename = build_pdf_document({
            "filename": "../../report | final",
            "pages": [{"blocks": [{"type": "text", "text": "ok"}]}],
        })
        self.assertEqual(filename, "report-final.pdf")


if __name__ == "__main__":
    unittest.main()
