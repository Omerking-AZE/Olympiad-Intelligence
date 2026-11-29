import hashlib
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest
from unittest.mock import patch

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

    def test_missing_smtp_configuration_is_not_ready(self):
        with patch.dict(os.environ, {
            "OI_SMTP_HOST": "",
            "OI_SMTP_FROM": "",
            "OI_SMTP_USERNAME": "",
            "OI_SMTP_PASSWORD": "",
        }, clear=False):
            self.assertIsNone(app_server.smtp_configuration())


if __name__ == "__main__":
    unittest.main()
