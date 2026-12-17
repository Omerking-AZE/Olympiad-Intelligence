import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

import platform_store
from moderation_api import (
    _active_assignment,
    admin_moderator_overview,
    admin_review_application,
    admin_review_appeal,
    admin_appeals,
    apply_for_moderator,
    get_moderation_home,
    handle_moderation_get,
    handle_moderation_post,
    list_moderator_queue,
    submit_appeal,
)


class FakeHandler:
    def __init__(self, user_id=None, admin_id=None):
        self.user_id_value = user_id
        self.admin_id = admin_id
        self.response = None

    def require_user(self):
        return self.user_id_value

    def require_admin(self):
        if self.admin_id is None:
            self.send_json(403, {"ok": False, "error": "Administrator access is required."})
            return None
        return self.admin_id

    def send_json(self, status, payload):
        self.response = (status, payload)


class TestModeratorRolesAndAppeals(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.previous = (platform_store.DATA_DIR, platform_store.DB_PATH, platform_store.IMAGE_DIR)
        root = Path(self.temp_dir.name)
        platform_store.DATA_DIR = root
        platform_store.DB_PATH = root / "moderation.sqlite3"
        platform_store.IMAGE_DIR = root / "images"
        platform_store.init_db()
        self.db = platform_store.connect()
        for email, name in (
            ("owner@example.test", "Collection Owner"),
            ("moderator@example.test", "Volunteer Moderator"),
            ("admin@example.test", "Platform Admin"),
            ("reporter@example.test", "Community Reporter"),
            ("unassigned@example.test", "Unassigned User"),
        ):
            self.db.execute(
                """
                INSERT INTO users(email, display_name, password_salt, password_hash, created_at)
                VALUES (?, ?, X'01', X'02', '2026-12-17T00:00:00+00:00')
                """,
                (email, name),
            )
        self.ids = {
            row["email"]: int(row["id"])
            for row in self.db.execute("SELECT id, email FROM users").fetchall()
        }
        self.owner = self.ids["owner@example.test"]
        self.moderator = self.ids["moderator@example.test"]
        self.admin = self.ids["admin@example.test"]
        self.reporter = self.ids["reporter@example.test"]
        self.unassigned = self.ids["unassigned@example.test"]
        self.collection_id = self.create_collection()
        self.report_id = self.create_report()
        self.db.commit()

    def tearDown(self):
        self.db.close()
        platform_store.DATA_DIR, platform_store.DB_PATH, platform_store.IMAGE_DIR = self.previous
        self.temp_dir.cleanup()

    def create_collection(self):
        cursor = self.db.execute(
            """
            INSERT INTO problem_sets(user_id, name, description, created_at, updated_at, visibility)
            VALUES (?, 'Olympiad geometry collection', 'A public set of geometry problems',
                    '2026-12-17T00:00:00+00:00', '2026-12-17T00:00:00+00:00', 'public')
            """,
            (self.owner,),
        )
        return int(cursor.lastrowid)

    def create_report(self):
        cursor = self.db.execute(
            """
            INSERT INTO problem_collection_reports(
                collection_id, collection_name, collection_owner_user_id,
                reporter_user_id, reason, details, status, created_at
            ) VALUES (?, 'Olympiad geometry collection', ?, ?, 'spam',
                      'This collection appears to contain duplicated entries.',
                      'PENDING', '2026-12-17T01:00:00+00:00')
            """,
            (self.collection_id, self.owner, self.reporter),
        )
        return int(cursor.lastrowid)

    def approve_moderator(self):
        application_id = apply_for_moderator(
            self.db, self.moderator,
            "I have experience helping students and can review reports fairly and consistently.",
        )
        self.db.commit()
        admin_review_application(
            self.db, self.admin,
            {"action": "approve", "application_id": application_id, "queue_key": "community_collections"},
        )
        self.db.commit()
        return application_id

    def test_schema_migrations_are_idempotent(self):
        platform_store.init_db()
        columns = {
            row["name"] for row in self.db.execute(
                "PRAGMA table_info(collection_moderation_events)"
            ).fetchall()
        }
        self.assertIn("report_id", columns)
        self.assertIn("reversed_at", columns)
        tables = {
            row["name"] for row in self.db.execute(
                "SELECT name FROM sqlite_master WHERE type='table'"
            ).fetchall()
        }
        self.assertTrue({
            "moderator_applications", "moderator_assignments",
            "moderation_action_log", "collection_moderation_appeals",
        }.issubset(tables))

    def test_moderator_application_requires_statement_and_blocks_duplicate_pending(self):
        with self.assertRaises(ValueError):
            apply_for_moderator(self.db, self.moderator, "Too short")
        application_id = apply_for_moderator(
            self.db, self.moderator,
            "I want to help keep the problem collections useful, respectful, and safe for students.",
        )
        with self.assertRaises(ValueError):
            apply_for_moderator(
                self.db, self.moderator,
                "I want to help keep the problem collections useful, respectful, and safe for students.",
            )
        self.assertGreater(application_id, 0)

    def test_approval_assigns_only_requested_queue_and_records_admin_audit(self):
        application_id = self.approve_moderator()
        self.assertTrue(_active_assignment(self.db, self.moderator, "community_collections"))
        self.assertFalse(_active_assignment(self.db, self.moderator, "weekly_submissions"))
        application = self.db.execute(
            "SELECT status FROM moderator_applications WHERE id=?", (application_id,)
        ).fetchone()
        self.assertEqual(application["status"], "approved")
        overview = admin_moderator_overview(self.db)
        self.assertTrue(any(item["user_id"] == self.moderator for item in overview["assignments"]))
        self.assertTrue(any(item["action"] == "moderator.application_approved" for item in overview["audit"]))

    def test_revoked_queue_access_takes_effect_immediately(self):
        self.approve_moderator()
        admin_review_application(
            self.db, self.admin,
            {"action": "revoke", "user_id": self.moderator, "queue_key": "community_collections"},
        )
        self.assertFalse(_active_assignment(self.db, self.moderator, "community_collections"))
        self.assertEqual(
            self.db.execute(
                "SELECT status FROM moderator_applications WHERE user_id=? ORDER BY id DESC LIMIT 1",
                (self.moderator,),
            ).fetchone()["status"],
            "revoked",
        )

    def test_moderator_queue_excludes_personal_identifiers_and_unrelated_data(self):
        self.approve_moderator()
        queue = list_moderator_queue(self.db, self.moderator, "ALL")
        self.assertEqual(len(queue), 1)
        self.assertEqual(queue[0]["report_id"], self.report_id)
        self.assertEqual(queue[0]["collection_name"], "Olympiad geometry collection")
        for forbidden in ("reporter_user_id", "collection_owner_user_id", "reporter_email", "owner_email", "email", "display_name"):
            self.assertNotIn(forbidden, queue[0])

    def test_unassigned_user_cannot_read_or_act_on_moderation_queue(self):
        get_handler = FakeHandler(user_id=self.unassigned)
        self.assertTrue(handle_moderation_get(get_handler, "/api/moderation/community-reports"))
        self.assertEqual(get_handler.response[0], 403)
        post_handler = FakeHandler(user_id=self.unassigned)
        self.assertTrue(handle_moderation_post(
            post_handler, "/api/moderation/community-reports/action",
            {"report_id": self.report_id, "action": "hide"},
        ))
        self.assertEqual(post_handler.response[0], 403)
        self.assertEqual(
            self.db.execute(
                "SELECT status FROM problem_collection_reports WHERE id=?", (self.report_id,)
            ).fetchone()["status"],
            "PENDING",
        )

    def test_non_moderation_get_routes_are_not_intercepted(self):
        handler = FakeHandler(user_id=None)
        self.assertFalse(handle_moderation_get(handler, "/api/health"))
        self.assertIsNone(handler.response)

    def test_non_moderation_post_routes_are_not_intercepted(self):
        handler = FakeHandler(user_id=None)
        self.assertFalse(handle_moderation_post(handler, "/api/auth/login", {}))
        self.assertIsNone(handler.response)

    def test_admin_moderator_management_endpoints_reject_non_admin_users(self):
        handler = FakeHandler(user_id=self.moderator)
        self.assertTrue(handle_moderation_get(handler, "/api/admin/moderators"))
        self.assertEqual(handler.response[0], 403)
        handler = FakeHandler(user_id=self.moderator)
        self.assertTrue(handle_moderation_post(
            handler, "/api/admin/moderators/action",
            {"action": "approve", "application_id": 1},
        ))
        self.assertEqual(handler.response[0], 403)

    def test_assigned_moderator_can_hide_but_cannot_delete(self):
        self.approve_moderator()
        handler = FakeHandler(user_id=self.moderator)
        self.assertTrue(handle_moderation_post(
            handler, "/api/moderation/community-reports/action",
            {"report_id": self.report_id, "action": "delete"},
        ))
        self.assertEqual(handler.response[0], 400)
        handler = FakeHandler(user_id=self.moderator)
        handle_moderation_post(
            handler, "/api/moderation/community-reports/action",
            {"report_id": self.report_id, "action": "hide", "note": "Reviewed against community rules."},
        )
        self.assertEqual(handler.response[0], 200)
        self.assertEqual(
            self.db.execute(
                "SELECT moderation_status FROM problem_sets WHERE id=?", (self.collection_id,)
            ).fetchone()["moderation_status"],
            "hidden",
        )
        event = self.db.execute(
            "SELECT report_id, reversed_at FROM collection_moderation_events WHERE collection_id=?",
            (self.collection_id,),
        ).fetchone()
        self.assertEqual(event["report_id"], self.report_id)
        self.assertIsNone(event["reversed_at"])
        log = self.db.execute(
            """
            SELECT actor_role, action FROM moderation_action_log
            WHERE target_type='community_collection_report' AND target_id=?
            ORDER BY id DESC LIMIT 1
            """,
            (str(self.report_id),),
        ).fetchone()
        self.assertEqual(log["actor_role"], "moderator")
        self.assertEqual(log["action"], "community_collection.report_reviewed")

    def test_moderators_cannot_review_reports_involving_their_own_account(self):
        self.approve_moderator()
        own_collection_cursor = self.db.execute(
            """
            INSERT INTO problem_sets(user_id, name, created_at, updated_at, visibility)
            VALUES (?, 'Moderator own public collection',
                    '2026-12-17T00:00:00+00:00', '2026-12-17T00:00:00+00:00', 'public')
            """,
            (self.moderator,),
        )
        own_collection_id = int(own_collection_cursor.lastrowid)
        owner_report = self.db.execute(
            """
            INSERT INTO problem_collection_reports(
                collection_id, collection_name, collection_owner_user_id,
                reporter_user_id, reason, details, status, created_at
            ) VALUES (?, 'Moderator own public collection', ?, ?, 'spam', 'Owner conflict',
                      'PENDING', '2026-12-17T02:00:00+00:00')
            """,
            (own_collection_id, self.moderator, self.reporter),
        )
        reporter_report = self.db.execute(
            """
            INSERT INTO problem_collection_reports(
                collection_id, collection_name, collection_owner_user_id,
                reporter_user_id, reason, details, status, created_at
            ) VALUES (?, 'Olympiad geometry collection', ?, ?, 'other', 'Reporter conflict',
                      'PENDING', '2026-12-17T02:00:00+00:00')
            """,
            (self.collection_id, self.owner, self.moderator),
        )
        self.db.commit()
        queue = list_moderator_queue(self.db, self.moderator, "ALL")
        self.assertEqual([item["report_id"] for item in queue], [self.report_id])
        for report_id in (int(owner_report.lastrowid), int(reporter_report.lastrowid)):
            handler = FakeHandler(user_id=self.moderator)
            handle_moderation_post(
                handler, "/api/moderation/community-reports/action",
                {"report_id": report_id, "action": "dismiss"},
            )
            self.assertEqual(handler.response[0], 403)

    def test_owner_can_appeal_hidden_collection_and_admin_can_restore_it(self):
        self.approve_moderator()
        review = FakeHandler(user_id=self.moderator)
        handle_moderation_post(
            review, "/api/moderation/community-reports/action",
            {"report_id": self.report_id, "action": "hide"},
        )
        event_id = int(self.db.execute(
            "SELECT id FROM collection_moderation_events WHERE collection_id=?",
            (self.collection_id,),
        ).fetchone()["id"])
        with self.assertRaises(LookupError):
            submit_appeal(self.db, self.reporter, event_id, "I am not the collection owner and should not submit.")
        appeal_id = submit_appeal(
            self.db, self.owner, event_id,
            "I believe this collection was hidden in error because the repeated entries were intentional practice variants.",
        )
        with self.assertRaises(ValueError):
            submit_appeal(
                self.db, self.owner, event_id,
                "I would like to appeal this moderation decision a second time.",
            )
        self.db.commit()
        listed = admin_appeals(self.db)["appeals"]
        self.assertTrue(any(item["appeal_id"] == appeal_id and item["status"] == "pending" for item in listed))
        admin_review_appeal(
            self.db, self.admin,
            {"appeal_id": appeal_id, "decision": "accepted", "review_note": "Reviewed; restore is appropriate."},
        )
        self.db.commit()
        collection = self.db.execute(
            "SELECT visibility, moderation_status FROM problem_sets WHERE id=?",
            (self.collection_id,),
        ).fetchone()
        self.assertEqual(collection["visibility"], "public")
        self.assertEqual(collection["moderation_status"], "active")
        self.assertIsNotNone(self.db.execute(
            "SELECT reversed_at FROM collection_moderation_events WHERE id=?", (event_id,)
        ).fetchone()["reversed_at"])

    def test_owner_appeal_endpoint_succeeds_and_is_audited(self):
        self.approve_moderator()
        review = FakeHandler(user_id=self.moderator)
        handle_moderation_post(
            review, "/api/moderation/community-reports/action",
            {"report_id": self.report_id, "action": "hide"},
        )
        event_id = int(self.db.execute(
            "SELECT id FROM collection_moderation_events WHERE collection_id=?",
            (self.collection_id,),
        ).fetchone()["id"])
        handler = FakeHandler(user_id=self.owner)
        handle_moderation_post(
            handler, "/api/moderation/appeals",
            {
                "moderation_event_id": event_id,
                "appeal_text": "The collection was hidden in error because the listed variants were intentionally included for extra practice.",
            },
        )
        self.assertEqual(handler.response[0], 201)
        self.assertTrue(handler.response[1]["ok"])
        logged = self.db.execute(
            """
            SELECT actor_role, action FROM moderation_action_log
            WHERE actor_user_id=? AND action='community_collection.appeal_submitted'
            """,
            (self.owner,),
        ).fetchone()
        self.assertEqual(logged["actor_role"], "user")

    def test_owner_cannot_appeal_deleted_collection(self):
        self.approve_moderator()
        handler = FakeHandler(user_id=self.moderator)
        handle_moderation_post(
            handler, "/api/moderation/community-reports/action",
            {"report_id": self.report_id, "action": "hide"},
        )
        event_id = int(self.db.execute(
            "SELECT id FROM collection_moderation_events WHERE collection_id=?",
            (self.collection_id,),
        ).fetchone()["id"])
        self.db.execute("DELETE FROM problem_sets WHERE id=?", (self.collection_id,))
        self.db.commit()
        with self.assertRaises(LookupError):
            submit_appeal(self.db, self.owner, event_id, "This should not be available because the collection was deleted.")

    def test_moderation_home_only_returns_current_users_application_and_appeals(self):
        self.approve_moderator()
        home = get_moderation_home(self.db, self.moderator)
        self.assertTrue(home["is_moderator"])
        self.assertEqual(home["application"]["status"], "approved")
        self.assertEqual(home["assignments"][0]["queue_key"], "community_collections")
        self.assertNotIn("email", json.dumps(home))
        self.assertNotIn("private_notebook", json.dumps(home))


if __name__ == "__main__":
    unittest.main()
