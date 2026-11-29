import hashlib
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest
from unittest.mock import MagicMock, patch

# Isolate this test module's API/database import from any developer database.
_TEST_DATA = tempfile.TemporaryDirectory(prefix="oi-auth-tests-")
os.environ["OI_DATA_DIR"] = _TEST_DATA.name
os.environ["OI_DB_PATH"] = str(Path(_TEST_DATA.name) / "test.sqlite3")
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

import app_server  # noqa: E402
from platform_store import DB_PATH, connect, init_db  # noqa: E402


class TestAccountSecurity(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # Simulate the original production schema to verify a non-destructive migration.
        with sqlite3.connect(DB_PATH) as db:
            db.execute(
                """
                CREATE TABLE users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
                    display_name TEXT NOT NULL,
                    password_salt BLOB NOT NULL,
                    password_hash BLOB NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
            )
            db.execute(
                """
                INSERT INTO users(
                    email, display_name, password_salt, password_hash, created_at
                ) VALUES (?, ?, ?, ?, ?)
                """,
                ("existing@example.com", "Existing user", b"salt", b"hash", "2026-01-01T00:00:00+00:00"),
            )
        init_db()

    def test_old_accounts_remain_verified_after_migration(self):
        with connect() as db:
            user = db.execute(
                "SELECT email_verified, session_version FROM users WHERE email=?",
                ("existing@example.com",),
            ).fetchone()
        self.assertEqual(user["email_verified"], 1)
        self.assertEqual(user["session_version"], 0)

    def test_verification_and_password_reset_links_use_ten_minutes(self):
        self.assertEqual(app_server.ACCOUNT_LINK_TOKEN_SECONDS, 10 * 60)
        with connect() as db:
            user = db.execute(
                "SELECT id FROM users WHERE email=?",
                ("existing@example.com",),
            ).fetchone()
            for purpose in ("verify_email", "reset_password"):
                token = app_server.issue_account_token(
                    db, user["id"], purpose, app_server.ACCOUNT_LINK_TOKEN_SECONDS
                )
                record = db.execute(
                    "SELECT created_at, expires_at FROM account_tokens WHERE token_hash=?",
                    (app_server.account_token_hash(token),),
                ).fetchone()
                self.assertEqual(record["expires_at"] - record["created_at"], 600)

    def test_account_tokens_table_is_created(self):
        with connect() as db:
            tables = {
                row["name"] for row in db.execute(
                    "SELECT name FROM sqlite_master WHERE type='table'"
                ).fetchall()
            }
        self.assertIn("account_tokens", tables)

    def test_session_round_trip_includes_version(self):
        token = app_server.make_session(42, 7)
        self.assertEqual(app_server.read_session(token), {"uid": 42, "ver": 7})

    def test_tampered_session_is_rejected(self):
        token = app_server.make_session(42, 0)
        body, signature = token.split(".", 1)
        tampered = body + "." + ("A" if signature[0] != "A" else "B") + signature[1:]
        self.assertIsNone(app_server.read_session(tampered))

    def test_password_hash_uses_salt(self):
        first = app_server.password_digest("a-long-password", b"first-salt")
        second = app_server.password_digest("a-long-password", b"second-salt")
        self.assertNotEqual(first, second)
        self.assertEqual(first, app_server.password_digest("a-long-password", b"first-salt"))

    def test_account_token_is_stored_as_a_hash(self):
        token = "not-a-real-token"
        expected = hashlib.sha256(token.encode("utf-8")).hexdigest()
        self.assertEqual(app_server.account_token_hash(token), expected)
        self.assertNotEqual(app_server.account_token_hash(token), token)

    def test_missing_gmail_script_configuration_is_not_ready(self):
        with patch.dict(os.environ, {
            "OI_GMAIL_SCRIPT_URL": "",
            "OI_GMAIL_SCRIPT_SECRET": "",
        }, clear=False):
            self.assertIsNone(app_server.email_api_configuration())

    def test_gmail_script_configuration_requires_https_and_strong_secret(self):
        with patch.dict(os.environ, {
            "OI_GMAIL_SCRIPT_URL": "https://script.google.com/macros/s/deployment-id/exec",
            "OI_GMAIL_SCRIPT_SECRET": "x" * 43,
        }, clear=False):
            config = app_server.email_api_configuration()
        self.assertEqual(
            config["endpoint"],
            "https://script.google.com/macros/s/deployment-id/exec",
        )
        self.assertEqual(config["secret"], "x" * 43)

        with patch.dict(os.environ, {
            "OI_GMAIL_SCRIPT_URL": "http://script.google.com/macros/s/deployment-id/exec",
            "OI_GMAIL_SCRIPT_SECRET": "x" * 43,
        }, clear=False):
            self.assertIsNone(app_server.email_api_configuration())

        with patch.dict(os.environ, {
            "OI_GMAIL_SCRIPT_URL": "https://example.org/macros/s/deployment-id/exec",
            "OI_GMAIL_SCRIPT_SECRET": "x" * 43,
        }, clear=False):
            self.assertIsNone(app_server.email_api_configuration())

    def test_account_email_posts_to_gmail_apps_script_over_https(self):
        response = MagicMock()
        response.__enter__.return_value.status = 200
        response.__enter__.return_value.read.return_value = b'{"ok":true}'
        secret = "test-secret-" + ("x" * 40)
        with patch.dict(os.environ, {
            "OI_GMAIL_SCRIPT_URL": "https://script.google.com/macros/s/deployment-id/exec",
            "OI_GMAIL_SCRIPT_SECRET": secret,
            "OI_PUBLIC_URL": "https://olympiad-intelligence.vercel.app",
        }, clear=False), patch.object(app_server, "urlopen", return_value=response) as send:
            app_server.send_account_email(
                "student@example.net", "Test Student", "verify_email", "sample-token"
            )

        request = send.call_args.args[0]
        self.assertEqual(
            request.full_url,
            "https://script.google.com/macros/s/deployment-id/exec",
        )
        self.assertEqual(request.method, "POST")
        payload = json.loads(request.data.decode("utf-8"))
        self.assertEqual(payload["secret"], secret)
        self.assertEqual(payload["to"], "student@example.net")
        self.assertIn(
            "https://olympiad-intelligence.vercel.app/?verify=sample-token",
            payload["text"],
        )
        self.assertIn("Verify email", payload["html"])


if __name__ == "__main__":
    unittest.main()
