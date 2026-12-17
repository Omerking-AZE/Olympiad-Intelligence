"""Security regression tests for external problem-image proxying."""
import sys
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.request import Request

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
import app_server


class FakeResponse:
    def __init__(self, content, final_url, content_length=None):
        self.content = content
        self.final_url = final_url
        self.headers = {}
        if content_length is not None:
            self.headers["Content-Length"] = str(content_length)

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def geturl(self):
        return self.final_url

    def read(self, limit=-1):
        return self.content[:limit] if limit >= 0 else self.content


class FakeOpener:
    def __init__(self, response):
        self.response = response
        self.request = None
        self.timeout = None

    def open(self, request, timeout):
        self.request = request
        self.timeout = timeout
        return self.response


class TestPdfImageProxySecurity(unittest.TestCase):
    def test_fetches_only_validated_hugging_face_raster_images(self):
        source = "https://datasets-server.huggingface.co/cached-assets/problem.png"
        png = b"\x89PNG\r\n\x1a\n" + b"test-png-bytes"
        opener = FakeOpener(FakeResponse(png, source))
        with patch("app_server.build_opener", return_value=opener):
            result = app_server.fetch_trusted_external_problem_image(source)
        self.assertEqual(result, (png, "image/png"))
        self.assertIsInstance(opener.request, Request)
        self.assertEqual(opener.timeout, 15)

    def test_rejects_untrusted_hosts_before_network_access(self):
        for source in (
            "https://example.com/problem.png",
            "http://huggingface.co/problem.png",
            "https://huggingface.co.evil.example/problem.png",
            "https://user:pass@huggingface.co/problem.png",
            "https://huggingface.co:8443/problem.png",
            "https://127.0.0.1/problem.png",
        ):
            with self.subTest(source=source), patch("app_server.build_opener") as build:
                self.assertIsNone(app_server.fetch_trusted_external_problem_image(source))
                build.assert_not_called()

    def test_rejects_redirect_targets_outside_hugging_face_before_following(self):
        handler = app_server._TrustedImageRedirectHandler()
        request = Request("https://huggingface.co/problem.png")
        blocked = handler.redirect_request(
            request, None, 302, "Found", {}, "http://127.0.0.1:8000/private"
        )
        allowed = handler.redirect_request(
            request, None, 302, "Found", {},
            "https://cdn-lfs.huggingface.co/problem.png"
        )
        self.assertIsNone(blocked)
        self.assertIsNotNone(allowed)

    def test_rejects_oversized_and_non_image_responses(self):
        source = "https://huggingface.co/problem.png"
        too_large = FakeOpener(FakeResponse(
            b"\x89PNG\r\n\x1a\n" + b"x" * 20,
            source,
            app_server.MAX_EXTERNAL_IMAGE_BYTES + 1,
        ))
        with patch("app_server.build_opener", return_value=too_large):
            self.assertIsNone(app_server.fetch_trusted_external_problem_image(source))

        invalid = FakeOpener(FakeResponse(b"<html>not an image</html>", source))
        with patch("app_server.build_opener", return_value=invalid):
            self.assertIsNone(app_server.fetch_trusted_external_problem_image(source))

    def test_rejects_redirected_final_url_outside_allowlist(self):
        source = "https://huggingface.co/problem.png"
        opener = FakeOpener(FakeResponse(
            b"\x89PNG\r\n\x1a\nimage",
            "https://example.com/redirected.png",
        ))
        with patch("app_server.build_opener", return_value=opener):
            self.assertIsNone(app_server.fetch_trusted_external_problem_image(source))


if __name__ == "__main__":
    unittest.main()
