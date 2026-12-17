import json
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

import platform_store
from notebook_api import normalize_notebook_title, normalize_page_payload


class TestNotebookValidation(unittest.TestCase):
    def test_notebook_title_is_trimmed(self):
        self.assertEqual(normalize_notebook_title({"title": "  Geometry   notes "}), "Geometry notes")

    def test_notebook_title_is_bounded(self):
        for value in ("", " " * 4, "x" * 81):
            with self.subTest(value=value), self.assertRaises(ValueError):
                normalize_notebook_title({"title": value})

    def test_notebook_title_must_be_text(self):
        with self.assertRaises(ValueError):
            normalize_notebook_title({"title": 42})

    def test_page_defaults_to_squared_and_empty_content(self):
        title, background, content = normalize_page_payload({})
        self.assertEqual(title, "Untitled page")
        self.assertEqual(background, "squared")
        self.assertEqual(content, {"text": "", "latex": "", "strokes": []})

    def test_only_known_page_backgrounds_are_accepted(self):
        for background in ("squared", "lined", "dotted", "blank"):
            self.assertEqual(normalize_page_payload({"background": background})[1], background)
        with self.assertRaises(ValueError):
            normalize_page_payload({"background": "image"})

    def test_invalid_or_out_of_bounds_pen_points_are_rejected(self):
        invalid_points = [
            {"x": -0.1, "y": 0.2},
            {"x": 0.2, "y": 1.1},
            {"x": float("nan"), "y": 0.4},
            {"x": "left", "y": 0.4},
        ]
        for point in invalid_points:
            with self.subTest(point=point), self.assertRaises(ValueError):
                normalize_page_payload({"content": {"strokes": [{"points": [point]}]}})

    def test_pen_color_is_forced_to_blue_and_width_is_bounded(self):
        _, _, content = normalize_page_payload({
            "content": {"strokes": [{
                "color": "#000000", "width": 99,
                "points": [{"x": 0.2, "y": 0.4}, {"x": 0.3, "y": 0.5}],
            }]}
        })
        self.assertEqual(content["strokes"][0]["color"], "#2563eb")
        self.assertEqual(content["strokes"][0]["width"], 8.0)

    def test_text_and_latex_limits_are_enforced(self):
        with self.assertRaises(ValueError):
            normalize_page_payload({"content": {"text": "x" * 100_001}})
        with self.assertRaises(ValueError):
            normalize_page_payload({"content": {"latex": "x" * 12_001}})

    def test_too_many_strokes_are_rejected(self):
        with self.assertRaises(ValueError):
            normalize_page_payload({"content": {"strokes": [{"points": []}] * 161}})


class TestNotebookSchema(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.previous = (platform_store.DATA_DIR, platform_store.DB_PATH, platform_store.IMAGE_DIR)
        root = Path(self.temp_dir.name)
        platform_store.DATA_DIR = root
        platform_store.DB_PATH = root / "notebooks.sqlite3"
        platform_store.IMAGE_DIR = root / "images"
        platform_store.init_db()
        self.db = platform_store.connect()
        for email, name in (("one@example.test", "One"), ("two@example.test", "Two")):
            self.db.execute(
                """
                INSERT INTO users(email, display_name, password_salt, password_hash, created_at)
                VALUES (?, ?, X'01', X'02', '2026-12-17T00:00:00+00:00')
                """,
                (email, name),
            )
        self.one = self.db.execute("SELECT id FROM users WHERE email='one@example.test'").fetchone()[0]
        self.two = self.db.execute("SELECT id FROM users WHERE email='two@example.test'").fetchone()[0]

    def tearDown(self):
        self.db.close()
        platform_store.DATA_DIR, platform_store.DB_PATH, platform_store.IMAGE_DIR = self.previous
        self.temp_dir.cleanup()

    def create_notebook(self, user_id, title="Solutions"):
        now = "2026-12-17T00:00:00+00:00"
        return self.db.execute(
            """
            INSERT INTO solution_notebooks(user_id, title, created_at, updated_at)
            VALUES (?, ?, ?, ?)
            """,
            (user_id, title, now, now),
        ).lastrowid

    def test_notebooks_are_private_by_default_and_scoped_to_owner(self):
        notebook_id = self.create_notebook(self.one)
        row = self.db.execute(
            "SELECT visibility, share_token FROM solution_notebooks WHERE id=? AND user_id=?",
            (notebook_id, self.one),
        ).fetchone()
        self.assertEqual(row["visibility"], "private")
        self.assertIsNone(row["share_token"])
        self.assertIsNone(self.db.execute(
            "SELECT id FROM solution_notebooks WHERE id=? AND user_id=?",
            (notebook_id, self.two),
        ).fetchone())

    def test_pages_cascade_when_notebook_is_deleted(self):
        notebook_id = self.create_notebook(self.one)
        self.db.execute(
            """
            INSERT INTO solution_notebook_pages(notebook_id, page_number, created_at, updated_at)
            VALUES (?, 1, 'now', 'now')
            """,
            (notebook_id,),
        )
        self.db.execute("DELETE FROM solution_notebooks WHERE id=?", (notebook_id,))
        self.assertEqual(
            self.db.execute("SELECT COUNT(*) FROM solution_notebook_pages WHERE notebook_id=?", (notebook_id,)).fetchone()[0],
            0,
        )

    def test_share_tokens_must_be_unique(self):
        first, second = self.create_notebook(self.one, "First"), self.create_notebook(self.two, "Second")
        self.db.execute("UPDATE solution_notebooks SET visibility='shared', share_token='opaque-token' WHERE id=?", (first,))
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE solution_notebooks SET visibility='shared', share_token='opaque-token' WHERE id=?", (second,))

    def test_schema_initialization_is_idempotent(self):
        platform_store.init_db()
        self.assertEqual(
            self.db.execute("SELECT COUNT(*) FROM solution_notebooks").fetchone()[0],
            0,
        )

    def test_existing_page_content_is_json_and_private(self):
        notebook_id = self.create_notebook(self.one)
        self.db.execute(
            """
            INSERT INTO solution_notebook_pages(
                notebook_id, page_number, content_json, created_at, updated_at
            ) VALUES (?, 1, ?, 'now', 'now')
            """,
            (notebook_id, json.dumps({"text": "Proof", "latex": "x^2", "strokes": []})),
        )
        page = self.db.execute(
            "SELECT visibility, content_json FROM solution_notebook_pages WHERE notebook_id=?",
            (notebook_id,),
        ).fetchone()
        self.assertEqual(page["visibility"], "private")
        self.assertEqual(json.loads(page["content_json"])["text"], "Proof")


if __name__ == "__main__":
    unittest.main()
