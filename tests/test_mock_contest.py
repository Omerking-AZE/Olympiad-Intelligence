import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from app_server import mock_contest_score


class TestMockContestScoring(unittest.TestCase):
    def test_all_correct_is_ten(self):
        self.assertEqual(
            mock_contest_score(["A", "B", "C", "D", "E"], {
                "A": True, "B": True, "C": True, "D": True, "E": True,
            }),
            10,
        )

    def test_half_correct_is_five(self):
        self.assertEqual(
            mock_contest_score(["A", "B", "C", "D"], {
                "A": True, "B": True, "C": False, "D": False,
            }),
            5,
        )

    def test_score_rounds_to_nearest_integer(self):
        self.assertEqual(
            mock_contest_score(["A", "B", "C"], {
                "A": True, "B": False, "C": False,
            }),
            3,
        )

    def test_missing_assessment_is_rejected(self):
        with self.assertRaises(ValueError):
            mock_contest_score(["A", "B"], {"A": True})

    def test_extra_assessment_is_rejected(self):
        with self.assertRaises(ValueError):
            mock_contest_score(["A"], {"A": True, "B": False})

    def test_non_boolean_assessment_is_rejected(self):
        with self.assertRaises(ValueError):
            mock_contest_score(["A"], {"A": 1})

    def test_empty_contest_is_rejected(self):
        with self.assertRaises(ValueError):
            mock_contest_score([], {})


if __name__ == "__main__":
    unittest.main()
