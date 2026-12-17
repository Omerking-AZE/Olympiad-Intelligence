import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from PIL import Image

from mathnet_image_fallback import restore_mathnet_image


class FakeResponse:
    def __init__(self, content):
        self.content = content

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def read(self, _limit=-1):
        return self.content


class TestMathNetImageFallback(unittest.TestCase):
    def png_bytes(self):
        buffer = io.BytesIO()
        Image.new("RGB", (3, 2), (24, 90, 180)).save(buffer, format="PNG")
        return buffer.getvalue()

    def test_rejects_untrusted_or_unrecognized_cache_names_without_network(self):
        with tempfile.TemporaryDirectory() as folder, patch("mathnet_image_fallback.urlopen") as fetch:
            for filename in ("../../secret.png", "bad/name_1.png", "abcd.png", "abcd_16.png", "abcd_0.png"):
                self.assertIsNone(restore_mathnet_image(filename, folder))
            fetch.assert_not_called()

    def test_restores_and_caches_an_official_mathnet_image(self):
        image_url = "https://datasets-server.huggingface.co/cached-assets/mathnet/figure.png"
        row = {"rows": [{"row": {"images": [{"src": image_url, "width": 3, "height": 2}]}}]}
        raw_image = self.png_bytes()
        with tempfile.TemporaryDirectory() as folder, patch(
            "mathnet_image_fallback.urlopen",
            side_effect=[FakeResponse(json.dumps(row).encode()), FakeResponse(raw_image)],
        ) as fetch:
            restored = restore_mathnet_image("a1b2_1.png", folder)
            self.assertIsNotNone(restored)
            self.assertTrue((Path(folder) / "a1b2_1.png").is_file())
            with Image.open(io.BytesIO(restored)) as image:
                self.assertEqual(image.format, "PNG")
                self.assertEqual(image.size, (3, 2))
            self.assertEqual(fetch.call_count, 2)
            self.assertEqual(restore_mathnet_image("a1b2_1.png", folder), restored)
            self.assertEqual(fetch.call_count, 2)

    def test_restores_images_for_long_importer_ids_and_huggingface_cdn_hosts(self):
        image_url = "https://cdn-lfs-us-1.huggingface.co/cached-assets/mathnet/figure.png"
        row = {"rows": [{"row": {"images": [{"src": image_url, "width": 3, "height": 2}]}}]}
        raw_image = self.png_bytes()
        filename = "mathnet_problem-42_1.png"
        with tempfile.TemporaryDirectory() as folder, patch(
            "mathnet_image_fallback.urlopen",
            side_effect=[FakeResponse(json.dumps(row).encode()), FakeResponse(raw_image)],
        ) as fetch:
            restored = restore_mathnet_image(filename, folder)
            self.assertIsNotNone(restored)
            self.assertTrue((Path(folder) / filename).is_file())
            self.assertEqual(fetch.call_count, 2)

    def test_rejects_untrusted_image_hosts(self):
        row = {"rows": [{"row": {"images": [{
            "src": "https://example.com/track.png", "width": 3, "height": 2
        }]}}]}
        with tempfile.TemporaryDirectory() as folder, patch(
            "mathnet_image_fallback.urlopen",
            return_value=FakeResponse(json.dumps(row).encode()),
        ) as fetch:
            self.assertIsNone(restore_mathnet_image("c3d4_1.png", folder))
            self.assertEqual(fetch.call_count, 1)


if __name__ == "__main__":
    unittest.main()
