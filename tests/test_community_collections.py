import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

import platform_store
from app_server import (
    collection_publish_restriction,
    community_difficulty_bounds,
    record_collection_moderation_strike,
)


class TestCommunityCollectionRules(unittest.TestCase):
    def test_difficulty_filters_map_to_non_overlapping_bands(self):
        self.assertEqual(community_difficulty_bounds("easy"), (0.0, 39.999999))
        self.assertEqual(community_difficulty_bounds("intermediate"), (40.0, 69.999999))
        self.assertEqual(community_difficulty_bounds("advanced"), (70.0, 100.0))
        self.assertIsNone(community_difficulty_bounds(""))
        with self.assertRaises(ValueError):
            community_difficulty_bounds("extreme")

    def test_owner_is_restricted_after_three_upheld_moderation_actions(self):
        with self.subTest("first two actions are warnings only"):
            self.assertIsNone(record_collection_moderation_strike(
                self.db, self.owner_id, 10, "hidden", self.admin_id
            )["restricted_until"])
            self.assertIsNone(record_collection_moderation_strike(
                self.db, self.owner_id, 11, "deleted", self.admin_id
            )["restricted_until"])
            self.assertIsNone(collection_publish_restriction(self.db, self.owner_id))

        result = record_collection_moderation_strike(
            self.db, self.owner_id, 12, "hidden", self.admin_id
        )
        self.assertEqual(result["strikes"], 3)
        self.assertIsNotNone(result["restricted_until"])
        self.assertIsNotNone(collection_publish_restriction(self.db, self.owner_id))

    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.previous = (platform_store.DATA_DIR, platform_store.DB_PATH, platform_store.IMAGE_DIR)
        root = Path(self.temp_dir.name)
        platform_store.DATA_DIR = root
        platform_store.DB_PATH = root / "test.sqlite3"
        platform_store.IMAGE_DIR = root / "images"
        platform_store.init_db()
        self.db = platform_store.connect()
        for email, name in (
            ("owner@example.test", "Owner"),
            ("admin@example.test", "Admin"),
            ("reader@example.test", "Reader"),
        ):
            self.db.execute(
                """
                INSERT INTO users(email, display_name, password_salt, password_hash, created_at)
                VALUES (?, ?, X'01', X'02', '2026-12-16T00:00:00+00:00')
                """,
                (email, name),
            )
        self.owner_id = self.db.execute(
            "SELECT id FROM users WHERE email='owner@example.test'"
        ).fetchone()[0]
        self.admin_id = self.db.execute(
            "SELECT id FROM users WHERE email='admin@example.test'"
        ).fetchone()[0]
        self.reader_id = self.db.execute(
            "SELECT id FROM users WHERE email='reader@example.test'"
        ).fetchone()[0]
        self.db.execute(
            "INSERT INTO problems(problem_id, title, domain, difficulty_score, imported_at) "
            "VALUES ('p-1', 'Sample problem', 'Geometry', 45, '2026-12-16')"
        )

    def tearDown(self):
        self.db.close()
        platform_store.DATA_DIR, platform_store.DB_PATH, platform_store.IMAGE_DIR = self.previous
        self.temp_dir.cleanup()

    def create_set(self, user_id, name):
        cursor = self.db.execute(
            """
            INSERT INTO problem_sets(user_id, name, created_at, updated_at)
            VALUES (?, ?, '2026-12-16T00:00:00+00:00', '2026-12-16T00:00:00+00:00')
            """,
            (user_id, name),
        )
        return cursor.lastrowid

    def test_existing_and_new_sets_remain_private_by_default(self):
        set_id = self.create_set(self.owner_id, "Private geometry")
        row = self.db.execute(
            "SELECT visibility, moderation_status FROM problem_sets WHERE id=?",
            (set_id,),
        ).fetchone()
        self.assertEqual(row["visibility"], "private")
        self.assertEqual(row["moderation_status"], "active")

    def test_likes_are_unique_per_user_and_collection(self):
        set_id = self.create_set(self.owner_id, "Public geometry")
        self.db.execute(
            "UPDATE problem_sets SET visibility='public' WHERE id=?",
            (set_id,),
        )
        self.db.execute(
            "INSERT INTO problem_set_likes(set_id, user_id, created_at) VALUES (?, ?, 'now')",
            (set_id, self.reader_id),
        )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                "INSERT INTO problem_set_likes(set_id, user_id, created_at) VALUES (?, ?, 'now')",
                (set_id, self.reader_id),
            )
        self.assertEqual(
            self.db.execute(
                "SELECT COUNT(*) FROM problem_set_likes WHERE set_id=?",
                (set_id,),
            ).fetchone()[0],
            1,
        )

    def test_copy_is_an_independent_snapshot_after_original_is_deleted(self):
        original_id = self.create_set(self.owner_id, "Original")
        self.db.execute(
            "INSERT INTO problem_set_items(set_id, problem_id, position, created_at) "
            "VALUES (?, 'p-1', 0, 'now')",
            (original_id,),
        )
        copy_id = self.create_set(self.reader_id, "Original (copy)")
        self.db.execute(
            "INSERT INTO problem_set_items(set_id, problem_id, position, created_at) "
            "SELECT ?, problem_id, position, 'now' FROM problem_set_items WHERE set_id=?",
            (copy_id, original_id),
        )
        self.db.execute("DELETE FROM problem_sets WHERE id=?", (original_id,))
        copied = self.db.execute(
            "SELECT problem_id FROM problem_set_items WHERE set_id=?",
            (copy_id,),
        ).fetchall()
        self.assertEqual([row["problem_id"] for row in copied], ["p-1"])

    def test_collection_reports_survive_collection_deletion_for_audit(self):
        set_id = self.create_set(self.owner_id, "Reported collection")
        self.db.execute(
            """
            INSERT INTO problem_collection_reports(
                collection_id, collection_name, collection_owner_user_id,
                reporter_user_id, reason, status, created_at
            ) VALUES (?, 'Reported collection', ?, ?, 'spam', 'PENDING', 'now')
            """,
            (set_id, self.owner_id, self.reader_id),
        )
        self.db.execute("DELETE FROM problem_sets WHERE id=?", (set_id,))
        report = self.db.execute(
            "SELECT collection_name, status FROM problem_collection_reports WHERE collection_id=?",
            (set_id,),
        ).fetchone()
        self.assertEqual(report["collection_name"], "Reported collection")
        self.assertEqual(report["status"], "PENDING")


if __name__ == "__main__":
    unittest.main()
