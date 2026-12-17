import random
import sqlite3
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from app_server import (
    build_mock_problem_plan,
    build_selected_mock_problem_plan,
    image_urls_from_json,
    mock_contest_score,
    mock_problem_topic,
    refresh_mock_contest_state,
)


def sample_problems(per_topic=4):
    records = []
    topics = {
        "geometry": "Geometry",
        "algebra": "Algebra",
        "number_theory": "Number Theory",
        "combinatorics": "Combinatorics",
    }
    for topic, domain in topics.items():
        for index in range(per_topic):
            records.append({
                "problem_id": f"{topic}-{index}",
                "title": f"IMO 202{index} P{index + 1}",
                "competition": "IMO",
                "domain": domain,
                "problem_type": "Proof only",
                "topics_json": f'["{domain}"]',
                "difficulty_score": 15 + index * 20 + list(topics).index(topic) * 2,
                "problem_text_en": "Prove the required statement.",
            })
    return records


class TestMockContestScoring(unittest.TestCase):
    def test_four_question_paper_has_maximum_28(self):
        ids = ["A", "B", "C", "D"]
        self.assertEqual(mock_contest_score(ids, {key: 7 for key in ids}), 28)

    def test_six_question_paper_has_maximum_42(self):
        ids = ["A", "B", "C", "D", "E", "F"]
        self.assertEqual(mock_contest_score(ids, {key: 7 for key in ids}), 42)

    def test_partial_marks_are_summed(self):
        self.assertEqual(
            mock_contest_score(["A", "B", "C", "D"], {
                "A": 7, "B": 5, "C": 2, "D": 0,
            }),
            14,
        )

    def test_missing_assessment_is_rejected(self):
        with self.assertRaises(ValueError):
            mock_contest_score(["A", "B"], {"A": 7})

    def test_extra_assessment_is_rejected(self):
        with self.assertRaises(ValueError):
            mock_contest_score(["A"], {"A": 7, "B": 0})

    def test_boolean_is_not_a_valid_mark(self):
        with self.assertRaises(ValueError):
            mock_contest_score(["A"], {"A": True})

    def test_mark_above_seven_is_rejected(self):
        with self.assertRaises(ValueError):
            mock_contest_score(["A"], {"A": 8})

    def test_empty_paper_is_rejected(self):
        with self.assertRaises(ValueError):
            mock_contest_score([], {})


class TestMockContestProblemSelection(unittest.TestCase):
    def test_topic_classifier_recognizes_four_olympiad_areas(self):
        self.assertEqual(mock_problem_topic("Geometry"), "geometry")
        self.assertEqual(mock_problem_topic("Algebra"), "algebra")
        self.assertEqual(mock_problem_topic("Number Theory"), "number_theory")
        self.assertEqual(mock_problem_topic("Combinatorics"), "combinatorics")

    def test_one_day_paper_has_one_problem_per_topic_in_ascending_order(self):
        plan = build_mock_problem_plan(sample_problems(), 1, random.Random(5))
        self.assertEqual(len(plan), 4)
        self.assertEqual({item["day_number"] for item in plan}, {1})
        self.assertCountEqual(
            [mock_problem_topic(item["domain"], item["problem_type"], item["topics_json"]) for item in plan],
            ["geometry", "algebra", "number_theory", "combinatorics"],
        )
        difficulties = [item["difficulty_score"] for item in plan]
        self.assertEqual(difficulties, sorted(difficulties))

    def test_two_day_paper_has_three_distinct_topics_per_day(self):
        plan = build_mock_problem_plan(sample_problems(5), 2, random.Random(17))
        self.assertEqual(len(plan), 6)
        self.assertEqual([sum(item["day_number"] == day for item in plan) for day in (1, 2)], [3, 3])
        all_ids = [item["problem_id"] for item in plan]
        self.assertEqual(len(set(all_ids)), 6)
        all_topics = {
            mock_problem_topic(item["domain"], item["problem_type"], item["topics_json"])
            for item in plan
        }
        self.assertEqual(all_topics, {"geometry", "algebra", "number_theory", "combinatorics"})
        for day in (1, 2):
            day_plan = [item for item in plan if item["day_number"] == day]
            day_topics = [
                mock_problem_topic(item["domain"], item["problem_type"], item["topics_json"])
                for item in day_plan
            ]
            self.assertEqual(len(set(day_topics)), 3)
            difficulties = [item["difficulty_score"] for item in day_plan]
            self.assertEqual(difficulties, sorted(difficulties))

    def test_missing_topic_pool_is_rejected_instead_of_randomly_substituting(self):
        only_geometry = [item for item in sample_problems() if item["domain"] == "Geometry"]
        with self.assertRaises(ValueError):
            build_mock_problem_plan(only_geometry, 1, random.Random(1))



class TestCustomMockSelection(unittest.TestCase):
    def test_one_day_preserves_exactly_four_selected_problems_in_order(self):
        rows = [{**row, "problem_text_en": "Prove the statement."} for row in sample_problems(3)]
        selected = [row["problem_id"] for row in rows[5:9]]
        plan = build_selected_mock_problem_plan(rows, selected, 1)
        self.assertEqual([item["problem_id"] for item in plan], selected)
        self.assertEqual([item["day_number"] for item in plan], [1, 1, 1, 1])

    def test_two_day_preserves_six_selected_problems_and_splits_three_per_day(self):
        rows = [{**row, "problem_text_en": "Prove the statement."} for row in sample_problems(3)]
        selected = [row["problem_id"] for row in rows[2:8]]
        plan = build_selected_mock_problem_plan(rows, selected, 2)
        self.assertEqual([item["problem_id"] for item in plan], selected)
        self.assertEqual([item["day_number"] for item in plan], [1, 1, 1, 2, 2, 2])

    def test_custom_mock_rejects_wrong_count_duplicates_unknown_ids_and_empty_statements(self):
        rows = [{**row, "problem_text_en": "Prove the statement."} for row in sample_problems(3)]
        selected = [row["problem_id"] for row in rows[:6]]
        with self.assertRaisesRegex(ValueError, "exactly 4"):
            build_selected_mock_problem_plan(rows, selected[:3], 1)
        with self.assertRaisesRegex(ValueError, "only be selected once"):
            build_selected_mock_problem_plan(rows, [selected[0], selected[0], *selected[2:4]], 1)
        with self.assertRaisesRegex(ValueError, "no longer available"):
            build_selected_mock_problem_plan(rows, [*selected[:5], "missing-id"], 2)
        rows[0]["problem_text_en"] = ""
        rows[0]["problem_text_original"] = ""
        with self.assertRaisesRegex(ValueError, "must have a statement"):
            build_selected_mock_problem_plan(rows, [rows[i]["problem_id"] for i in range(4)], 1)

    def test_image_names_are_returned_as_safe_first_party_urls(self):
        self.assertEqual(
            image_urls_from_json('["a1b2_1.png","c3d4_2.png","../bad.png","wrong.jpg"]'),
            ["/api/images/a1b2_1.png", "/api/images/c3d4_2.png"],
        )


class TestMockContestDayState(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.db.executescript("""
            CREATE TABLE mock_contests (
                id INTEGER PRIMARY KEY,
                status TEXT NOT NULL,
                submitted_at TEXT
            );
            CREATE TABLE mock_contest_days (
                id INTEGER PRIMARY KEY,
                contest_id INTEGER NOT NULL,
                day_number INTEGER NOT NULL,
                status TEXT NOT NULL,
                started_at TEXT,
                deadline_at TEXT,
                submitted_at TEXT,
                assessed_at TEXT
            );
            INSERT INTO mock_contests(id, status) VALUES (1, 'in_progress');
            INSERT INTO mock_contest_days(contest_id, day_number, status, submitted_at)
            VALUES (1, 1, 'submitted', '2026-12-16T08:00:00+00:00');
            INSERT INTO mock_contest_days(contest_id, day_number, status)
            VALUES (1, 2, 'not_started');
        """)

    def tearDown(self):
        self.db.close()

    def test_submitting_day_one_does_not_close_two_day_exam(self):
        days = refresh_mock_contest_state(self.db, 1)
        contest = self.db.execute(
            "SELECT status FROM mock_contests WHERE id=1"
        ).fetchone()
        self.assertEqual(contest["status"], "in_progress")
        self.assertEqual([day["status"] for day in days], ["submitted", "not_started"])

    def test_expired_second_day_closes_the_exam_for_review(self):
        self.db.execute(
            """
            UPDATE mock_contest_days
            SET status='in_progress', started_at='2000-01-01T00:00:00+00:00',
                deadline_at='2000-01-01T04:30:00+00:00'
            WHERE contest_id=1 AND day_number=2
            """
        )
        days = refresh_mock_contest_state(self.db, 1)
        contest = self.db.execute(
            "SELECT status, submitted_at FROM mock_contests WHERE id=1"
        ).fetchone()
        self.assertEqual(days[1]["status"], "expired")
        self.assertEqual(contest["status"], "submitted")
        self.assertIsNotNone(contest["submitted_at"])




if __name__ == "__main__":
    unittest.main()
