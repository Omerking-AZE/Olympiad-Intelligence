"""HTTP-level regression tests for API method dispatch."""
import json
import sys
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import urlopen

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from app_server import PlatformHandler


class TestGetRouteDispatch(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), PlatformHandler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.base_url = f"http://127.0.0.1:{cls.server.server_port}"

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=2)

    def test_profile_get_returns_auth_response_not_internal_server_error(self):
        try:
            with urlopen(self.base_url + "/api/profile", timeout=5) as response:
                status = response.status
                payload = json.loads(response.read())
        except HTTPError as error:
            status = error.code
            payload = json.loads(error.read())
        self.assertEqual(status, 401)
        self.assertEqual(payload.get("error"), "Please sign in to continue.")


if __name__ == "__main__":
    unittest.main()
