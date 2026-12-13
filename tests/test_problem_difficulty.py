import unittest

from src.problem_difficulty import estimate_problem_difficulty


class TestProblemDifficulty(unittest.TestCase):
    def rate(self, **overrides):
        values = {
            "problem_id": "sample-1",
            "competition": "National Mathematical Olympiad",
            "country": "Example",
            "domain": "Algebra",
            "problem_type": "Proof only",
            "problem_text": "Prove that the sum of two even integers is even.",
            "solution_text": "Let a=2m and b=2n. Therefore a+b=2(m+n), which is even.",
            "topics": ["Algebra"],
        }
        values.update(overrides)
        return estimate_problem_difficulty(**values)

    def test_is_deterministic(self):
        self.assertEqual(self.rate(), self.rate())

    def test_is_bounded_to_problem_scale(self):
        self.assertGreaterEqual(self.rate(), 15)
        self.assertLessEqual(self.rate(), 98)

    def test_contest_anchor_changes_rating(self):
        national = self.rate(competition="National Mathematical Olympiad")
        imo = self.rate(competition="International Mathematical Olympiad")
        self.assertGreater(imo, national)

    def test_solution_structure_changes_rating(self):
        short = self.rate(solution_text="x=1")
        detailed = self.rate(
            solution_text=("We claim the following. " * 80)
            + "Suppose for contradiction. Therefore, by induction, hence the result."
        )
        self.assertNotEqual(short, detailed)

    def test_problem_ids_produce_fine_grained_scores(self):
        scores = {
            self.rate(problem_id=f"sample-{index}")
            for index in range(100)
        }
        self.assertGreater(len(scores), 80)


if __name__ == "__main__":
    unittest.main()
