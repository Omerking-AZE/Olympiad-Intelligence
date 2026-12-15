import sqlite3
import sys
import unittest
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from app_server import ensure_weekly_challenge, weekly_leaderboard, weekly_period


class TestWeeklyChallenge(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.db.executescript("""
            CREATE TABLE problems (problem_id TEXT PRIMARY KEY);
            CREATE TABLE daily_problems (
                utc_date TEXT PRIMARY KEY,
                problem_id TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE weekly_challenges (
                week_start TEXT PRIMARY KEY,
                week_end TEXT NOT NULL,
                problem_id TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'open',
                results_announced_at TEXT,
                created_at TEXT NOT NULL
            );
            CREATE TABLE users (
                id INTEGER PRIMARY KEY,
                display_name TEXT NOT NULL,
                email TEXT NOT NULL
            );
            CREATE TABLE weekly_submissions (
                id INTEGER PRIMARY KEY,
                week_start TEXT NOT NULL,
                user_id INTEGER NOT NULL,
                solution_text TEXT NOT NULL,
                score INTEGER,
                verification_status TEXT NOT NULL,
                leaderboard_opt_in INTEGER NOT NULL
            );
            INSERT INTO problems(problem_id) VALUES ('P1'), ('P2'), ('P3');
            INSERT INTO users(id, display_name, email) VALUES
                (1, 'Alpha', 'alpha@example.com'),
                (2, 'Beta', 'beta@example.com'),
                (3, 'Hidden', 'hidden@example.com');
        """)

    def tearDown(self):
        self.db.close()

    def test_week_runs_monday_to_next_monday_utc(self):
        start, end = weekly_period(datetime(2026, 12, 14, 12, tzinfo=timezone.utc))
        self.assertEqual(start, "2026-12-14")
        self.assertEqual(end, "2026-12-21")

    def test_sunday_belongs_to_week_starting_previous_monday(self):
        start, end = weekly_period(datetime(2026, 12, 20, 23, 59, tzinfo=timezone.utc))
        self.assertEqual(start, "2026-12-14")
        self.assertEqual(end, "2026-12-21")

    def test_weekly_problem_is_persisted_for_shared_week(self):
        first = ensure_weekly_challenge(self.db, "2026-12-14", "2026-12-21")
        second = ensure_weekly_challenge(self.db, "2026-12-14", "2026-12-21")
        self.assertEqual(first, second)
        rows = self.db.execute("SELECT COUNT(*) FROM weekly_challenges").fetchone()[0]
        self.assertEqual(rows, 1)

    def test_week_uses_monday_daily_problem_if_already_persisted(self):
        self.db.execute(
            "INSERT INTO daily_problems(utc_date, problem_id, created_at) VALUES ('2026-12-14', 'P2', 'now')"
        )
        ensure_weekly_challenge(self.db, "2026-12-14", "2026-12-21")
        row = self.db.execute("SELECT problem_id FROM weekly_challenges").fetchone()
        self.assertEqual(row["problem_id"], "P2")

    def test_leaderboard_is_hidden_until_results_are_finalized(self):
        self.db.execute(
            "INSERT INTO weekly_challenges(week_start, week_end, problem_id, status, created_at) VALUES ('2026-12-14', '2026-12-21', 'P1', 'closed', 'now')"
        )
        self.db.execute(
            "UPDATE weekly_challenges SET status='closed' WHERE week_start='2026-12-14'"
        )
        self.assertEqual(weekly_leaderboard(self.db, "2026-12-14"), [])

    def test_leaderboard_only_shows_opted_in_verified_entries_and_competition_ranks(self):
        self.db.execute(
            "INSERT INTO weekly_challenges(week_start, week_end, problem_id, status, created_at) VALUES ('2026-12-14', '2026-12-21', 'P1', 'finalized', 'now')"
        )
        self.db.executemany(
            """
            INSERT INTO weekly_submissions(
                id, week_start, user_id, solution_text, score,
                verification_status, leaderboard_opt_in
            ) VALUES (?, '2026-12-14', ?, 'private solution', ?, ?, ?)
            """,
            [
                (1, 1, 10, "verified", 1),
                (2, 2, 10, "verified", 1),
                (3, 3, 9, "verified", 0),
                (4, 3, 8, "pending", 1),
            ],
        )
        result = weekly_leaderboard(self.db, "2026-12-14")
        self.assertEqual(len(result), 2)
        self.assertEqual([row["rank"] for row in result], [1, 1])
        self.assertEqual([row["score"] for row in result], [10, 10])
        self.assertNotIn("email", result[0])
        self.assertNotIn("solution_text", result[0])


if __name__ == "__main__":
    unittest.main()
