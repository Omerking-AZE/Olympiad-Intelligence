import json
import sqlite3
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path
from urllib.parse import urlencode

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

import platform_store
from overview_api import build_overview_payload, parse_overview_dates


class TestOverviewDateFilters(unittest.TestCase):
    def test_default_range_is_90_days_and_weekly(self):
        start, end, view = parse_overview_dates("")
        self.assertEqual((end - start).days, 89)
        self.assertEqual(view, "weekly")

    def test_explicit_range_and_monthly_view(self):
        start, end, view = parse_overview_dates(urlencode({
            "start": "2026-12-01", "end": "2026-12-31", "view": "monthly"
        }))
        self.assertEqual(start.isoformat(), "2026-12-01")
        self.assertEqual(end.isoformat(), "2026-12-31")
        self.assertEqual(view, "monthly")

    def test_invalid_or_oversized_ranges_are_rejected(self):
        for query in (
            "start=2026-13-01&end=2026-12-31",
            "start=2026-12-31&end=2026-12-01",
            "start=2020-01-01&end=2026-12-31",
            "start=2026-12-01&end=2026-12-31&view=quarterly",
        ):
            with self.subTest(query=query), self.assertRaises(ValueError):
                parse_overview_dates(query)


class TestOverviewAnalytics(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.previous = (platform_store.DATA_DIR, platform_store.DB_PATH, platform_store.IMAGE_DIR)
        root = Path(self.temp_dir.name)
        platform_store.DATA_DIR = root
        platform_store.DB_PATH = root / "overview.sqlite3"
        platform_store.IMAGE_DIR = root / "images"
        platform_store.init_db()
        self.db = platform_store.connect()
        for email, name in (("one@example.test", "One"), ("two@example.test", "Two")):
            self.db.execute(
                """
                INSERT INTO users(email, display_name, password_salt, password_hash, created_at)
                VALUES (?, ?, X'01', X'02', '2026-12-01T00:00:00+00:00')
                """,
                (email, name),
            )
        self.one = self.db.execute("SELECT id FROM users WHERE email='one@example.test'").fetchone()[0]
        self.two = self.db.execute("SELECT id FROM users WHERE email='two@example.test'").fetchone()[0]
        self._problem("p1", "Algebra 1", "algebra", '["Equations", "Inequalities"]')
        self._problem("p2", "Algebra 2", "algebra", '["Equations"]')
        self._problem("p3", "Geometry 1", "geometry", '["Triangles"]')
        self._problem("p4", "Number theory 1", "number_theory", '["Divisibility"]')
        self._problem("p5", "Geometry 2", "geometry", '["Triangles"]')
        self._problem("p6", "Geometry 3", "geometry", '["Triangles"]')
        self._attempt(self.one, "p1", "solved", "algebra", 61, 2026, 12, 1, 60)
        self._attempt(self.one, "p2", "attempted", "algebra", 59, 2026, 12, 2, 61)
        self._attempt(self.one, "p3", "solved", "geometry", 66, 2026, 12, 2, 64)
        self._attempt(self.one, "p4", "attempted", "number_theory", 54, 2026, 12, 4, 52)
        self._attempt(self.one, "p5", "attempted", "geometry", 52, 2026, 12, 5, 50)
        self._attempt(self.one, "p6", "attempted", "geometry", 53, 2026, 12, 6, 51)
        self._attempt(self.two, "p1", "solved", "algebra", 99, 2026, 12, 2, 98)
        self.db.execute(
            "INSERT INTO skill_ratings(user_id,skill_key,rating,attempts,solved) VALUES (?,?,?,?,?)",
            (self.one, "algebra", 59, 2, 1),
        )
        self.db.execute(
            "INSERT INTO skill_ratings(user_id,skill_key,rating,attempts,solved) VALUES (?,?,?,?,?)",
            (self.one, "geometry", 53, 3, 1),
        )
        self.db.execute(
            "INSERT INTO skill_ratings(user_id,skill_key,rating,attempts,solved) VALUES (?,?,?,?,?)",
            (self.one, "number_theory", 54, 1, 0),
        )
        for day in ("2026-12-01", "2026-12-02"):
            self.db.execute(
                "INSERT INTO daily_problems(utc_date,problem_id,created_at) VALUES (?,?,?)",
                (day, "p1", day + "T00:00:00+00:00"),
            )
            self.db.execute(
                "INSERT INTO daily_participation(user_id,utc_date,status,created_at) VALUES (?,?,?,?)",
                (self.one, day, "solved", day + "T12:00:00+00:00"),
            )
        self.db.execute(
            """
            INSERT INTO weekly_challenges(week_start,week_end,problem_id,created_at)
            VALUES ('2026-12-01','2026-12-07','p1','2026-12-01T00:00:00+00:00')
            """
        )
        self.db.execute(
            """
            INSERT INTO weekly_submissions(week_start,user_id,score,verification_status,submitted_at)
            VALUES ('2026-12-01',?,30,'verified','2026-12-03T12:00:00+00:00')
            """,
            (self.one,),
        )
        self.db.execute(
            """
            INSERT INTO weekly_submissions(week_start,user_id,score,verification_status,submitted_at)
            VALUES ('2026-12-01',?,42,'pending','2026-12-03T12:00:00+00:00')
            """,
            (self.two,),
        )
        self.db.execute(
            """
            INSERT INTO mock_contests(
                user_id,duration_minutes,problem_count,exam_days,problem_ids_json,status,
                started_at,deadline_at,submitted_at,assessed_at,score,created_at
            ) VALUES (?,270,4,1,'["p1","p2","p3","p4"]','evaluated',
                      '2026-12-04T00:00:00+00:00','2026-12-04T04:30:00+00:00',
                      '2026-12-04T04:00:00+00:00','2026-12-04T05:00:00+00:00',
                      7,'2026-12-04T00:00:00+00:00')
            """,
            (self.one,),
        )

    def tearDown(self):
        self.db.close()
        platform_store.DATA_DIR, platform_store.DB_PATH, platform_store.IMAGE_DIR = self.previous
        self.temp_dir.cleanup()

    def _problem(self, problem_id, title, domain, topics):
        self.db.execute(
            """
            INSERT INTO problems(problem_id,title,domain,topics_json,imported_at)
            VALUES (?,?,?,?,?)
            """,
            (problem_id, title, domain, topics, "2026-12-01T00:00:00+00:00"),
        )

    def _attempt(self, user_id, problem_id, result, skill, rating_after, year, month, day, difficulty):
        stamp = f"{year:04d}-{month:02d}-{day:02d}T10:00:00+00:00"
        self.db.execute(
            """
            INSERT INTO attempts(
                user_id,problem_id,result,skill_key,rating_before,rating_after,
                problem_difficulty_at_attempt,created_at
            ) VALUES (?,?,?,?,?,?,?,?)
            """,
            (user_id, problem_id, result, skill, rating_after - 2, rating_after, difficulty, stamp),
        )

    def test_overview_is_user_scoped_and_uses_real_attempts(self):
        data = build_overview_payload(
            self.db, self.one, date(2026, 12, 1), date(2026, 12, 31), "weekly"
        )
        self.assertEqual(data["summary"]["attempts"], 6)
        self.assertEqual(data["summary"]["solved"], 2)
        self.assertEqual(data["summary"]["solve_rate"], 33.3)
        self.assertEqual(data["skills"][0]["attempts"], 2)
        self.assertEqual(data["records"]["highest_rating"], 66.0)
        self.assertEqual(data["records"]["longest_streak"], 2)
        self.assertEqual(len(data["topics"]), 4)
        self.assertEqual(len(data["contest_performance"]["weekly"]), 1)
        self.assertEqual(len(data["contest_performance"]["mock"]), 1)
        self.assertNotIn(99, [item["rating"] for item in data["skills"]])

    def test_date_filter_excludes_out_of_range_attempts(self):
        data = build_overview_payload(
            self.db, self.one, date(2026, 12, 2), date(2026, 12, 2), "monthly"
        )
        self.assertEqual(data["summary"]["attempts"], 2)
        self.assertEqual(len(data["calendar"]), 1)
        self.assertEqual(data["range"]["view"], "monthly")

    def test_unmeasured_skills_are_not_reported_as_weaknesses(self):
        data = build_overview_payload(
            self.db, self.one, date(2026, 12, 1), date(2026, 12, 31), "weekly"
        )
        unknown_keys = {item["key"] for item in data["skills"] if not item["measured"]}
        weakness_keys = {item["skill"] for item in data["weaknesses"]}
        self.assertTrue(unknown_keys.isdisjoint(weakness_keys))
        self.assertTrue(any(item["kind"] == "explore_skill" for item in data["recommendations"]))
        self.assertTrue(any(item["kind"] == "focus_skill" and item["skill"] == "geometry" for item in data["recommendations"]))

    def test_weekly_and_monthly_activity_buckets_are_available(self):
        weekly = build_overview_payload(
            self.db, self.one, date(2026, 12, 1), date(2026, 12, 31), "weekly"
        )
        monthly = build_overview_payload(
            self.db, self.one, date(2026, 12, 1), date(2026, 12, 31), "monthly"
        )
        self.assertGreaterEqual(len(weekly["activity_buckets"]), 2)
        self.assertEqual(len(monthly["activity_buckets"]), 1)
        self.assertEqual(monthly["activity_buckets"][0]["label"], "Dec 2026")

    def test_no_attempt_data_does_not_invent_weaknesses_or_records(self):
        other = build_overview_payload(
            self.db, 99999, date(2026, 12, 1), date(2026, 12, 31), "weekly"
        )
        self.assertEqual(other["summary"]["attempts"], 0)
        self.assertEqual(other["weaknesses"], [])
        self.assertIsNone(other["records"]["highest_rating"])


if __name__ == "__main__":
    unittest.main()
