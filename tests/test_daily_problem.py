import sqlite3
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from app_server import daily_streak_payload, ensure_daily_problem


class TestDailyProblem(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.db.executescript("""
            CREATE TABLE problems (problem_id TEXT PRIMARY KEY);
            CREATE TABLE daily_problems (
                utc_date TEXT PRIMARY KEY,
                problem_id TEXT NOT NULL,
                official_solution_text TEXT,
                solution_verified_at TEXT,
                created_at TEXT NOT NULL
            );
            CREATE TABLE daily_participation (
                user_id INTEGER NOT NULL,
                utc_date TEXT NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL,
                PRIMARY KEY (user_id, utc_date)
            );
            INSERT INTO problems(problem_id) VALUES ('A'), ('B'), ('C');
        """)

    def tearDown(self):
        self.db.close()

    def test_daily_problem_is_persisted_and_shared_for_a_date(self):
        first = ensure_daily_problem(self.db, "2026-12-14")
        second = ensure_daily_problem(self.db, "2026-12-14")
        self.assertEqual(first, second)
        self.assertEqual(
            self.db.execute("SELECT COUNT(*) FROM daily_problems").fetchone()[0],
            1,
        )

    def test_different_dates_are_persisted_independently(self):
        ensure_daily_problem(self.db, "2026-12-14")
        ensure_daily_problem(self.db, "2026-12-15")
        self.assertEqual(
            self.db.execute("SELECT COUNT(*) FROM daily_problems").fetchone()[0],
            2,
        )

    def test_no_problem_bank_returns_none(self):
        self.db.execute("DELETE FROM problems")
        self.assertIsNone(ensure_daily_problem(self.db, "2026-12-14"))

    def test_streak_ignores_skipped_days(self):
        self.db.executemany(
            """
            INSERT INTO daily_participation(user_id, utc_date, status, created_at)
            VALUES (1, ?, ?, ?)
            """,
            [
                ("2026-12-12", "solved", "2026-12-12T10:00:00+00:00"),
                ("2026-12-13", "skipped", "2026-12-13T10:00:00+00:00"),
                ("2026-12-14", "attempted", "2026-12-14T10:00:00+00:00"),
            ],
        )
        result = daily_streak_payload(self.db, 1, "2026-12-14")
        self.assertEqual(result["current"], 1)
        self.assertEqual(result["longest"], 1)
        self.assertEqual(result["participation_days"], 2)

    def test_yesterday_participation_keeps_streak_until_today_is_recorded(self):
        self.db.execute(
            """
            INSERT INTO daily_participation(user_id, utc_date, status, created_at)
            VALUES (1, '2026-12-13', 'solved', '2026-12-13T10:00:00+00:00')
            """
        )
        result = daily_streak_payload(self.db, 1, "2026-12-14")
        self.assertEqual(result["current"], 1)


if __name__ == "__main__":
    unittest.main()
