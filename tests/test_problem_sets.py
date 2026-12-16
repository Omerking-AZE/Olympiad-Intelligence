import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

import platform_store
from app_server import normalize_problem_set_fields


class TestProblemSetValidation(unittest.TestCase):
    def test_name_is_trimmed_and_internal_whitespace_is_normalized(self):
        self.assertEqual(
            normalize_problem_set_fields({"name": "  Number   Theory  ", "description": "  primes  "}),
            ("Number Theory", "primes"),
        )

    def test_name_must_have_between_three_and_eighty_characters(self):
        for name in ("", "ab", "x" * 81):
            with self.subTest(name=name), self.assertRaises(ValueError):
                normalize_problem_set_fields({"name": name})

    def test_name_must_be_text(self):
        with self.assertRaises(ValueError):
            normalize_problem_set_fields({"name": 123})

    def test_description_has_a_length_limit(self):
        with self.assertRaises(ValueError):
            normalize_problem_set_fields({"name": "Geometry", "description": "x" * 281})

    def test_missing_description_defaults_to_empty(self):
        self.assertEqual(
            normalize_problem_set_fields({"name": "Geometry"}),
            ("Geometry", ""),
        )


class TestProblemSetSchema(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.previous = (platform_store.DATA_DIR, platform_store.DB_PATH, platform_store.IMAGE_DIR)
        root = Path(self.temp_dir.name)
        platform_store.DATA_DIR = root
        platform_store.DB_PATH = root / "test.sqlite3"
        platform_store.IMAGE_DIR = root / "images"
        platform_store.init_db()
        self.db = platform_store.connect()
        self.db.execute(
            """
            INSERT INTO users(email, display_name, password_salt, password_hash, created_at)
            VALUES ('one@example.test', 'One', X'01', X'02', '2026-12-16T00:00:00+00:00')
            """
        )
        self.user_one = self.db.execute("SELECT id FROM users WHERE email='one@example.test'").fetchone()[0]
        self.db.execute(
            """
            INSERT INTO users(email, display_name, password_salt, password_hash, created_at)
            VALUES ('two@example.test', 'Two', X'01', X'02', '2026-12-16T00:00:00+00:00')
            """
        )
        self.user_two = self.db.execute("SELECT id FROM users WHERE email='two@example.test'").fetchone()[0]
        self.db.execute(
            "INSERT INTO problems(problem_id, title, imported_at) VALUES ('p-1', 'Sample problem', '2026-12-16')"
        )

    def tearDown(self):
        self.db.close()
        platform_store.DATA_DIR, platform_store.DB_PATH, platform_store.IMAGE_DIR = self.previous
        self.temp_dir.cleanup()

    def test_problem_sets_are_scoped_to_their_owner(self):
        self.db.execute(
            "INSERT INTO problem_sets(user_id, name, created_at, updated_at) VALUES (?, 'Private', 'now', 'now')",
            (self.user_one,),
        )
        self.assertEqual(
            self.db.execute("SELECT COUNT(*) FROM problem_sets WHERE user_id=?", (self.user_two,)).fetchone()[0],
            0,
        )

    def test_problem_set_names_are_unique_per_user_but_not_between_users(self):
        self.db.execute(
            "INSERT INTO problem_sets(user_id, name, created_at, updated_at) VALUES (?, 'Algebra', 'now', 'now')",
            (self.user_one,),
        )
        self.db.execute(
            "INSERT INTO problem_sets(user_id, name, created_at, updated_at) VALUES (?, 'Algebra', 'now', 'now')",
            (self.user_two,),
        )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                "INSERT INTO problem_sets(user_id, name, created_at, updated_at) VALUES (?, 'Algebra', 'now', 'now')",
                (self.user_one,),
            )

    def test_items_reject_duplicates_and_cascade_when_set_is_deleted(self):
        cursor = self.db.execute(
            "INSERT INTO problem_sets(user_id, name, created_at, updated_at) VALUES (?, 'Geometry', 'now', 'now')",
            (self.user_one,),
        )
        set_id = cursor.lastrowid
        self.db.execute(
            "INSERT INTO problem_set_items(set_id, problem_id, position, created_at) VALUES (?, 'p-1', 0, 'now')",
            (set_id,),
        )
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute(
                "INSERT INTO problem_set_items(set_id, problem_id, position, created_at) VALUES (?, 'p-1', 1, 'now')",
                (set_id,),
            )
        self.db.execute("DELETE FROM problem_sets WHERE id=?", (set_id,))
        self.assertEqual(
            self.db.execute("SELECT COUNT(*) FROM problem_set_items WHERE set_id=?", (set_id,)).fetchone()[0],
            0,
        )

    def test_user_deletion_cascades_private_sets(self):
        self.db.execute(
            "INSERT INTO problem_sets(user_id, name, created_at, updated_at) VALUES (?, 'Combinatorics', 'now', 'now')",
            (self.user_one,),
        )
        self.db.execute("DELETE FROM users WHERE id=?", (self.user_one,))
        self.assertEqual(
            self.db.execute("SELECT COUNT(*) FROM problem_sets WHERE user_id=?", (self.user_one,)).fetchone()[0],
            0,
        )


if __name__ == "__main__":
    unittest.main()
