import unittest

from src.solution_grading import validate_grade_payload, validate_video_url


class TestSolutionGradingHelpers(unittest.TestCase):
    def test_accepts_youtube_and_vimeo_links(self):
        self.assertEqual(
            validate_video_url("https://youtu.be/example123"),
            "https://youtu.be/example123",
        )
        self.assertEqual(
            validate_video_url("https://vimeo.com/123456"),
            "https://vimeo.com/123456",
        )

    def test_rejects_non_https_video_links(self):
        with self.assertRaises(ValueError):
            validate_video_url("http://youtu.be/example123")

    def test_rejects_lookalike_video_domains(self):
        with self.assertRaises(ValueError):
            validate_video_url("https://youtube.com.example.org/video")

    def test_empty_video_url_is_optional(self):
        self.assertIsNone(validate_video_url(""))

    def test_grade_payload_keeps_partial_credit_and_bounds_strings(self):
        result = validate_grade_payload({
            "score": 65,
            "confidence": "medium",
            "summary": "A valid start with a gap near the end.",
            "steps": [{
                "step_number": 1,
                "verdict": "partially_correct",
                "credit_percent": 70,
                "feedback": "The setup is sound.",
            }],
            "strengths": ["Good equation setup."],
            "improvements": ["Justify the final implication."],
            "next_hint": "Revisit the last equivalence.",
            "needs_human_review": False,
        })
        self.assertEqual(result["score"], 65)
        self.assertEqual(result["steps"][0]["verdict"], "partially_correct")
        self.assertEqual(result["steps"][0]["credit_percent"], 70)

    def test_grade_payload_rejects_scores_outside_range(self):
        with self.assertRaises(ValueError):
            validate_grade_payload({
                "score": 101,
                "confidence": "high",
                "steps": [],
            })


if __name__ == "__main__":
    unittest.main()
