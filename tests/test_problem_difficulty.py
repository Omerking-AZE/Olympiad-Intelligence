import unittest

from src.problem_difficulty import (
    calibrate_peer_ratings,
    estimate_problem,
    estimate_problem_difficulty,
    parse_problem_number,
    parse_year,
)


class TestProblemDifficulty(unittest.TestCase):
    def base(self, **overrides):
        values = {
            "problem_id": "sample-1",
            "competition": "National Mathematical Olympiad 2025",
            "country": "Example",
            "domain": "Algebra",
            "problem_type": "Proof only",
            "problem_text": "Prove that the sum of two even integers is even.",
            "solution_text": "Let a=2m and b=2n. Therefore a+b=2(m+n), which is even.",
            "topics": ["Algebra"],
            "aops_match_status": "not_checked",
        }
        values.update(overrides)
        return values

    def test_rating_is_deterministic_and_one_decimal(self):
        first = estimate_problem(**self.base())
        second = estimate_problem(**self.base())
        self.assertEqual(first["rating"], second["rating"])
        self.assertEqual(first["rating"], round(first["rating"], 1))

    def test_rating_is_bounded_to_zero_through_one_hundred(self):
        result = estimate_problem(**self.base())
        self.assertGreaterEqual(result["rating"], 0.0)
        self.assertLessEqual(result["rating"], 100.0)

    def test_problem_position_changes_known_contest_prior(self):
        p1 = estimate_problem(**self.base(competition="IMO 2023", problem_number=1))
        p6 = estimate_problem(**self.base(competition="IMO 2023", problem_number=6))
        self.assertGreater(p6["rating"], p1["rating"])

    def test_higher_level_contest_has_higher_starting_prior(self):
        national = estimate_problem(**self.base(competition="National Mathematical Olympiad"))
        imo = estimate_problem(**self.base(competition="IMO 2023"))
        self.assertGreater(imo["rating"], national["rating"])

    def test_verified_aops_reference_is_saved_as_reference_not_numeric_source(self):
        result = estimate_problem(**self.base(
            competition="IMO 2023",
            problem_number=2,
            aops_match_status="matched",
            aops_reference_url="https://artofproblemsolving.com/wiki/index.php/2023_IMO_Problems/Problem_2",
        ))
        self.assertEqual(result["source"], "aops_reference_estimate")
        self.assertTrue(result["components"]["aops_reference_used"])
        self.assertIn("no public numeric Alcumus", result["components"]["aops_note"])

    def test_unmatched_candidate_does_not_claim_aops_source(self):
        result = estimate_problem(**self.base(
            aops_match_status="review",
            aops_reference_url="https://example.com/candidate",
        ))
        self.assertEqual(result["source"], "contest_estimate")
        self.assertFalse(result["components"]["aops_reference_used"])
        self.assertIsNone(result["aops_reference_url"])

    def test_peer_calibration_adds_only_a_small_adjustment(self):
        rows = [
            self.base(
                problem_id=f"imo-{index}",
                competition="IMO 2023",
                problem_number=index,
                solution_text="A short proof. " * (index * 5),
            )
            for index in range(1, 7)
        ]
        calibrated = calibrate_peer_ratings(rows)
        self.assertEqual(len(calibrated), 6)
        for value in calibrated.values():
            self.assertGreaterEqual(value["rating"], 0.0)
            self.assertLessEqual(value["rating"], 100.0)
            self.assertEqual(value["rating"], round(value["rating"], 1))
            self.assertLessEqual(abs(value["components"]["peer_adjustment"]), 3.0)

    def test_problem_score_only_compatibility_function(self):
        self.assertIsInstance(estimate_problem_difficulty(**self.base()), float)

    def test_year_and_number_parsing(self):
        self.assertEqual(parse_year("International Mathematical Olympiad 2024"), 2024)
        self.assertEqual(parse_problem_number("Problem 6"), 6)
        self.assertEqual(parse_problem_number("P3"), 3)
        self.assertIsNone(parse_problem_number("unknown"))


if __name__ == "__main__":
    unittest.main()
