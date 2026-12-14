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
                "SELECT email_verified, session_version, google_sub FROM users WHERE email=?",
                ("existing@example.com",),
            ).fetchone()
        self.assertEqual(user["email_verified"], 1)
        self.assertEqual(user["session_version"], 0)
        self.assertIsNone(user["google_sub"])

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


    def test_google_email_authority_only_accepts_gmail_or_workspace(self):
        self.assertTrue(app_server.google_email_is_authoritative("student@gmail.com"))
        self.assertTrue(app_server.google_email_is_authoritative("student@school.edu", "school.edu"))
        self.assertFalse(app_server.google_email_is_authoritative("student@example.com"))
        self.assertFalse(app_server.google_email_is_authoritative("student@example.com", None))

    def test_google_signin_creates_a_verified_account_and_skill_ratings(self):
        identity = {
            "sub": "google-sub-new-student",
            "email": "google-new-student@gmail.com",
            "email_verified": True,
            "name": "Google Student",
        }
        user = app_server.resolve_google_account(identity)
        self.assertEqual(user["email"], identity["email"])
        self.assertEqual(user["display_name"], "Google Student")
        with connect() as db:
            stored = db.execute(
                "SELECT email_verified, google_sub FROM users WHERE id=?",
                (user["id"],),
            ).fetchone()
            skill_count = db.execute(
                "SELECT COUNT(*) FROM skill_ratings WHERE user_id=?",
                (user["id"],),
            ).fetchone()[0]
        self.assertEqual(stored["email_verified"], 1)
        self.assertEqual(stored["google_sub"], identity["sub"])
        self.assertEqual(skill_count, len(app_server.SKILL_KEYS))

    def test_google_signin_links_existing_unverified_account_and_revokes_old_verify_link(self):
        email = "pending-google-link@gmail.com"
        salt = b"pending-user-salt"
        with connect() as db:
            cursor = db.execute(
                """
                INSERT INTO users(
                    email, display_name, password_salt, password_hash,
                    created_at, email_verified
                ) VALUES (?, ?, ?, ?, ?, 0)
                """,
                (
                    email,
                    "Pending student",
                    salt,
                    app_server.password_digest("a-long-existing-password", salt),
                    "2026-01-01T00:00:00+00:00",
                ),
            )
            user_id = cursor.lastrowid
            verify_token = app_server.issue_account_token(
                db, user_id, "verify_email", app_server.ACCOUNT_LINK_TOKEN_SECONDS
            )
        linked = app_server.resolve_google_account({
            "sub": "google-sub-linked-student",
            "email": email,
            "email_verified": True,
            "name": "Pending student",
        })
        self.assertEqual(linked["id"], user_id)
        with connect() as db:
            stored = db.execute(
                "SELECT email_verified, google_sub FROM users WHERE id=?",
                (user_id,),
            ).fetchone()
            token = db.execute(
                "SELECT used_at FROM account_tokens WHERE token_hash=?",
                (app_server.account_token_hash(verify_token),),
            ).fetchone()
        self.assertEqual(stored["email_verified"], 1)
        self.assertEqual(stored["google_sub"], "google-sub-linked-student")
        self.assertIsNotNone(token["used_at"])

    def test_google_identity_without_verified_email_is_rejected(self):
        with self.assertRaises(ValueError):
            app_server.resolve_google_account({
                "sub": "google-sub-unverified",
                "email": "not-verified@gmail.com",
                "email_verified": False,
            })

    def test_google_identity_for_untrusted_external_email_is_rejected(self):
        with self.assertRaises(ValueError):
            app_server.resolve_google_account({
                "sub": "google-sub-external-email",
                "email": "student@example.com",
                "email_verified": True,
            })

    def test_google_subject_cannot_be_linked_to_two_profiles(self):
        first = app_server.resolve_google_account({
            "sub": "google-sub-unique",
            "email": "first-google-owner@gmail.com",
            "email_verified": True,
            "name": "First Owner",
        })
        with self.assertRaises(ValueError):
            app_server.resolve_google_account({
                "sub": "google-sub-different",
                "email": "first-google-owner@gmail.com",
                "email_verified": True,
                "name": "Different Owner",
            })
        same_google_user = app_server.resolve_google_account({
            "sub": "google-sub-unique",
            "email": "updated-google-owner@gmail.com",
            "email_verified": True,
            "name": "First Owner",
        })
        self.assertEqual(same_google_user["id"], first["id"])
        self.assertEqual(same_google_user["email"], "updated-google-owner@gmail.com")
        self.assertGreater(first["id"], 0)

    def test_google_client_id_configuration_is_optional(self):
        with patch.dict(os.environ, {"OI_GOOGLE_CLIENT_ID": ""}, clear=False):
            self.assertIsNone(app_server.google_client_id())
        with patch.dict(os.environ, {
            "OI_GOOGLE_CLIENT_ID": "123456789-example.apps.googleusercontent.com",
        }, clear=False):
            self.assertEqual(
                app_server.google_client_id(),
                "123456789-example.apps.googleusercontent.com",
            )


    def test_visitor_location_coordinates_are_reduced_to_approximate_grid(self):
        self.assertEqual(
            app_server.normalize_visitor_coordinates(40.7128, 49.8671),
            (40.7, 49.9),
        )

    def test_visitor_location_coordinates_reject_invalid_values(self):
        for latitude, longitude in (
            (91, 0),
            (0, 181),
            (float("nan"), 0),
            (True, 0),
            ("40.7", 49.9),
        ):
            with self.subTest(latitude=latitude, longitude=longitude):
                with self.assertRaises(ValueError):
                    app_server.normalize_visitor_coordinates(latitude, longitude)

    def test_admin_access_uses_explicit_email_allowlist(self):
        with patch.dict(os.environ, {
            "OI_ADMIN_EMAILS": " owner@example.com, ADMIN@example.com ",
        }, clear=False):
            self.assertTrue(app_server.is_admin_email("admin@example.com"))
            self.assertTrue(app_server.is_admin_email("OWNER@example.com"))
            self.assertFalse(app_server.is_admin_email("student@example.com"))

    def test_visitor_share_token_is_hashed_before_storage(self):
        token = "e31a1f10-72e1-4f43-8c32-9c31f4d5a126"
        digest = app_server.visitor_share_id_hash(token)
        self.assertEqual(len(digest), 64)
        self.assertNotEqual(digest, token)

    def test_visitor_locations_table_is_created(self):
        with connect() as db:
            tables = {
                row["name"] for row in db.execute(
                    "SELECT name FROM sqlite_master WHERE type='table'"
                ).fetchall()
            }
        self.assertIn("visitor_locations", tables)

    def test_activity_and_admin_audit_tables_are_created(self):
        with connect() as db:
            tables = {
                row["name"] for row in db.execute(
                    "SELECT name FROM sqlite_master WHERE type='table'"
                ).fetchall()
            }
        self.assertIn("activity_events", tables)
        self.assertIn("admin_audit_log", tables)

    def test_activity_events_store_structured_minimal_details(self):
        with connect() as db:
            user = db.execute(
                "SELECT id FROM users WHERE email=?",
                ("existing@example.com",),
            ).fetchone()
            app_server.record_activity(
                db, user["id"], "problem.solved",
                {"problem_id": "demo-001", "skill": "algebra"},
            )
            event = db.execute(
                """
                SELECT user_id, event_type, details_json
                FROM activity_events
                WHERE user_id=? AND event_type='problem.solved'
                ORDER BY id DESC LIMIT 1
                """,
                (user["id"],),
            ).fetchone()
        self.assertEqual(event["event_type"], "problem.solved")
        self.assertEqual(event["user_id"], user["id"])
        self.assertEqual(json.loads(event["details_json"]), {
            "problem_id": "demo-001", "skill": "algebra",
        })

    def test_admin_audit_event_is_persisted(self):
        with connect() as db:
            user = db.execute(
                "SELECT id FROM users WHERE email=?",
                ("existing@example.com",),
            ).fetchone()
            app_server.record_admin_audit(
                db, user["id"], "report.status_updated", "report", 17,
                {"status": "RESOLVED"},
            )
            event = db.execute(
                """
                SELECT action, target_type, target_id, details_json
                FROM admin_audit_log ORDER BY id DESC LIMIT 1
                """
            ).fetchone()
        self.assertEqual(event["action"], "report.status_updated")
        self.assertEqual(event["target_type"], "report")
        self.assertEqual(event["target_id"], "17")
        self.assertEqual(json.loads(event["details_json"]), {"status": "RESOLVED"})

    def test_admin_user_detail_route_matches_numeric_ids(self):
        match = app_server.re.fullmatch(r"/api/admin/users/(\d+)", "/api/admin/users/42")
        self.assertIsNotNone(match)
        self.assertEqual(match.group(1), "42")


if __name__ == "__main__":
    unittest.main()


class TestCompetitionFilterLabels(unittest.TestCase):
    def test_known_olympiad_names_are_normalized(self):
        cases = {
            "HMMT February 2025": "HMMT",
            "Harvard-MIT Mathematics Tournament (HMMT)": "HMMT",
            "International Mathematical Olympiad 2024": "IMO",
            "IMO Team Selection Test": "IMO TST",
            "AIME I 2023": "AIME",
            "USAJMO 2022": "USAJMO",
            "Junior Balkan Mathematical Olympiad": "JBMO",
        }
        for source, expected in cases.items():
            with self.subTest(source=source):
                self.assertEqual(app_server.competition_filter_label(source), expected)

    def test_unknown_contest_name_is_preserved(self):
        self.assertEqual(
            app_server.competition_filter_label("Regional Mathematics Challenge"),
            "Regional Mathematics Challenge",
        )



class TestDifficultyRangeParsing(unittest.TestCase):
    def test_all_ten_point_ranges_are_accepted_including_90_to_100(self):
        expected = [(lower, lower + 10) for lower in range(0, 100, 10)]
        actual = app_server.parse_difficulty_ranges(
            [f"{lower}-{lower + 10}" for lower in range(0, 100, 10)]
        )
        self.assertEqual(actual, expected)

    def test_duplicate_ranges_are_removed_and_sorted(self):
        self.assertEqual(
            app_server.parse_difficulty_ranges(["90-100", "0-10", "90-100"]),
            [(0, 10), (90, 100)],
        )

    def test_invalid_ranges_are_rejected(self):
        for value in ("90-99", "100-110", "not-a-range", "90–100"):
            with self.subTest(value=value):
                with self.assertRaises(ValueError):
                    app_server.parse_difficulty_ranges([value])
