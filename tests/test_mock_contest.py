import random
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from app_server import (
    build_mock_problem_plan,
    mock_contest_score,
    mock_problem_topic,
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


if __name__ == "__main__":
    unittest.main()
