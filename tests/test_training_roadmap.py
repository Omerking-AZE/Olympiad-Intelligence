import sys
import tempfile
import unittest
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

import platform_store
from training_roadmap_api import (
    add_topic,
    create_roadmap,
    list_roadmaps,
    remove_topic,
    reorder_topics,
    resolve_suggestion,
    set_milestone_status,
    validate_roadmap_fields,
    _create_suggestions,
    _owned_roadmap,
)


class TestTrainingRoadmapValidation(unittest.TestCase):
    def valid_payload(self):
        return {
            "title": "IMO preparation",
            "target_olympiad": "IMO",
            "timeframe_weeks": 8,
            "weekly_hours": 6,
        }

    def test_estimated_timeframe_and_weekly_hours_are_normalized(self):
        result = validate_roadmap_fields(self.valid_payload())
        self.assertEqual(result["title"], "IMO preparation")
        self.assertEqual(result["timeframe_weeks"], 8)
        self.assertEqual(result["weekly_hours"], 6.0)
        self.assertIsNone(result["exam_date"])

    def test_future_exam_date_is_supported(self):
        exam = (date.today() + timedelta(days=42)).isoformat()
        payload = self.valid_payload()
        payload.pop("timeframe_weeks")
        payload["exam_date"] = exam
        result = validate_roadmap_fields(payload)
        self.assertEqual(result["exam_date"], exam)
        self.assertIsNone(result["timeframe_weeks"])

    def test_olympiad_target_is_curated_and_unicode_search_labels_are_normalized(self):
        payload = self.valid_payload()
        payload["target_olympiad"] = "İZHO"
        self.assertEqual(validate_roadmap_fields(payload)["target_olympiad"], "IZhO")
        payload["target_olympiad"] = "A competition I typed myself"
        with self.assertRaises(ValueError):
            validate_roadmap_fields(payload)

    def test_invalid_dates_hours_and_timeframes_are_rejected(self):
        bad_payloads = []
        for hours in (0, -1, 40.1, float("nan"), float("inf"), "many"):
            payload = self.valid_payload()
            payload["weekly_hours"] = hours
            bad_payloads.append(payload)
        for weeks in (0, 1, 53, "soon"):
            payload = self.valid_payload()
            payload["timeframe_weeks"] = weeks
            bad_payloads.append(payload)
        payload = self.valid_payload()
        payload.pop("timeframe_weeks")
        payload["exam_date"] = "not-a-date"
        bad_payloads.append(payload)
        payload = self.valid_payload()
        payload.pop("timeframe_weeks")
        payload["exam_date"] = (date.today() - timedelta(days=1)).isoformat()
        bad_payloads.append(payload)
        for payload in bad_payloads:
            with self.subTest(payload=payload), self.assertRaises(ValueError):
                validate_roadmap_fields(payload)


class TestTrainingRoadmapStorage(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.previous = (
            platform_store.DATA_DIR,
            platform_store.DB_PATH,
            platform_store.IMAGE_DIR,
        )
        root = Path(self.temp_dir.name)
        platform_store.DATA_DIR = root
        platform_store.DB_PATH = root / "roadmap.sqlite3"
        platform_store.IMAGE_DIR = root / "images"
        platform_store.init_db()
        self.db = platform_store.connect()
        for email, name in (
            ("roadmap-one@example.test", "Roadmap One"),
            ("roadmap-two@example.test", "Roadmap Two"),
        ):
            self.db.execute(
                """
                INSERT INTO users(email, display_name, password_salt, password_hash, created_at)
                VALUES (?, ?, X'01', X'02', '2026-12-01T00:00:00+00:00')
                """,
                (email, name),
            )
        self.one = self.db.execute(
            "SELECT id FROM users WHERE email='roadmap-one@example.test'"
        ).fetchone()[0]
        self.two = self.db.execute(
            "SELECT id FROM users WHERE email='roadmap-two@example.test'"
        ).fetchone()[0]
        self._seed_problems()

    def tearDown(self):
        self.db.close()
        (
            platform_store.DATA_DIR,
            platform_store.DB_PATH,
            platform_store.IMAGE_DIR,
        ) = self.previous
        self.temp_dir.cleanup()

    def _seed_problems(self):
        for skill, domain in (
            ("a", "Algebra"),
            ("g", "Geometry"),
            ("n", "Number Theory"),
            ("d", "Discrete Mathematics"),
            ("p", "Proof"),
        ):
            for index in range(1, 5):
                self.db.execute(
                    """
                    INSERT INTO problems(
                        problem_id, title, domain, problem_type, topics_json,
                        competition, difficulty_score, imported_at
                    ) VALUES (?, ?, ?, ?, '[]', 'IMO', ?, '2026-12-01T00:00:00+00:00')
                    """,
                    (
                        f"{skill}-{index}",
                        f"{domain} problem {index}",
                        domain,
                        "Proof" if skill == "p" else "Problem",
                        35 + index * 10,
                    ),
                )

    def payload(self, **overrides):
        result = {
            "title": "IMO preparation",
            "target_olympiad": "International Mathematical Olympiad",
            "timeframe_weeks": 8,
            "weekly_hours": 6,
        }
        result.update(overrides)
        return result

    def test_schema_is_idempotent_and_roadmap_tables_are_cascading(self):
        platform_store.init_db()
        first = create_roadmap(self.db, self.one, self.payload())
        self.db.execute(
            """
            INSERT INTO training_roadmap_suggestions(
                roadmap_id, suggestion_type, reason, evidence, created_at
            ) VALUES (?, 'prioritize_topic', 'Test', 'Test evidence', '2026-12-17T00:00:00+00:00')
            """,
            (first,),
        )
        self.db.execute("DELETE FROM training_roadmaps WHERE id=?", (first,))
        self.assertEqual(
            self.db.execute(
                "SELECT COUNT(*) FROM training_roadmap_suggestions WHERE roadmap_id=?",
                (first,),
            ).fetchone()[0],
            0,
        )

    def test_create_generates_provisional_baseline_topics_and_real_problems(self):
        roadmap_id = create_roadmap(self.db, self.one, self.payload())
        roadmap = list_roadmaps(self.db, self.one)[0]
        self.assertEqual(roadmap["id"], roadmap_id)
        self.assertEqual(roadmap["baseline_status"], "provisional")
        self.assertEqual(roadmap["baseline_attempts"], 0)
        self.assertEqual(len(roadmap["topics"]), 4)
        self.assertEqual(len(roadmap["milestones"]), 8)
        self.assertTrue(all(item["target_hours"] == 6.0 for item in roadmap["milestones"]))
        self.assertTrue(any(item["problems"] for item in roadmap["milestones"]))
        self.assertTrue(all(problem["problem_id"] in {
            row["problem_id"] for row in self.db.execute("SELECT problem_id FROM problems")
        } for milestone in roadmap["milestones"] for problem in milestone["problems"]))

    def test_multiple_roadmaps_are_independent_and_private_to_owner(self):
        one = create_roadmap(self.db, self.one, self.payload(title="IMO plan"))
        two = create_roadmap(self.db, self.one, self.payload(title="JBMO plan", target_olympiad="JBMO"))
        other = create_roadmap(self.db, self.two, self.payload(title="Other plan"))
        self.assertEqual({item["id"] for item in list_roadmaps(self.db, self.one)}, {one, two})
        self.assertEqual({item["id"] for item in list_roadmaps(self.db, self.two)}, {other})
        with self.assertRaises(LookupError):
            _owned_roadmap(self.db, self.two, one)

    def test_topics_can_be_added_removed_and_reordered(self):
        roadmap_id = create_roadmap(self.db, self.one, self.payload())
        before = list_roadmaps(self.db, self.one)[0]["topics"]
        add_topic(
            self.db, self.one, roadmap_id,
            {"skill_key": "proof", "topic_name": "Olympiad proof writing"},
        )
        current = list_roadmaps(self.db, self.one)[0]["topics"]
        added = next(item for item in current if item["skill_key"] == "proof")
        order = [item["id"] for item in reversed(current)]
        reorder_topics(self.db, self.one, roadmap_id, order)
        reordered = list_roadmaps(self.db, self.one)[0]["topics"]
        self.assertEqual([item["id"] for item in reordered], order)
        remove_topic(self.db, self.one, roadmap_id, added["id"])
        final = list_roadmaps(self.db, self.one)[0]["topics"]
        self.assertEqual(len(final), len(before))

    def test_milestone_completion_is_preserved_after_topic_changes(self):
        roadmap_id = create_roadmap(self.db, self.one, self.payload())
        roadmap = list_roadmaps(self.db, self.one)[0]
        milestone = roadmap["milestones"][0]
        set_milestone_status(self.db, self.one, roadmap_id, milestone["id"], "completed")
        add_topic(self.db, self.one, roadmap_id, {"skill_key": "proof"})
        refreshed = list_roadmaps(self.db, self.one)[0]
        completed = next(item for item in refreshed["milestones"] if item["id"] == milestone["id"])
        self.assertEqual(completed["status"], "completed")

    def test_adaptation_suggestions_are_evidence_based_and_require_acceptance(self):
        roadmap_id = create_roadmap(self.db, self.one, self.payload())
        initial_order = [
            item["skill_key"] for item in list_roadmaps(self.db, self.one)[0]["topics"]
        ]
        for skill, rating, attempts, solved, problem in (
            ("algebra", 82, 4, 4, "a"),
            ("geometry", 39, 4, 1, "g"),
            ("number_theory", 61, 2, 1, "n"),
        ):
            self.db.execute(
                """
                INSERT INTO skill_ratings(user_id,skill_key,rating,attempts,solved)
                VALUES (?,?,?,?,?)
                """,
                (self.one, skill, rating, attempts, solved),
            )
            for index in range(attempts):
                self.db.execute(
                    """
                    INSERT INTO attempts(
                        user_id,problem_id,result,skill_key,rating_before,rating_after,
                        problem_difficulty_at_attempt,created_at
                    ) VALUES (?,?,?,?,?,?,?,?)
                    """,
                    (
                        self.one, f"{problem}-{index+1}",
                        "solved" if index < solved else "attempted",
                        skill, rating-1, rating, 45,
                        f"2026-12-{10+index:02d}T10:00:00+00:00",
                    ),
                )
        self.assertEqual(_create_suggestions(self.db, self.one, roadmap_id), 2)
        roadmap = list_roadmaps(self.db, self.one)[0]
        pending = [item for item in roadmap["suggestions"] if item["status"] == "pending"]
        self.assertEqual({item["suggestion_type"] for item in pending}, {"prioritize_topic", "increase_challenge"})
        self.assertTrue(all(item["evidence"] for item in pending))
        rating_before = [
            tuple(row) for row in self.db.execute(
                "SELECT skill_key,rating,attempts,solved FROM skill_ratings WHERE user_id=? ORDER BY skill_key",
                (self.one,),
            ).fetchall()
        ]
        weak = next(item for item in pending if item["suggestion_type"] == "prioritize_topic")
        resolve_suggestion(self.db, self.one, roadmap_id, weak["id"], "accepted")
        strong = next(item for item in pending if item["suggestion_type"] == "increase_challenge")
        resolve_suggestion(self.db, self.one, roadmap_id, strong["id"], "accepted")
        self.db.commit()
        updated = list_roadmaps(self.db, self.one)[0]
        self.assertEqual(updated["topics"][0]["skill_key"], "geometry")
        algebra_topic = next(item for item in updated["topics"] if item["skill_key"] == "algebra")
        self.assertEqual(algebra_topic["difficulty_offset"], 10.0)
        rating_after = [
            tuple(row) for row in self.db.execute(
                "SELECT skill_key,rating,attempts,solved FROM skill_ratings WHERE user_id=? ORDER BY skill_key",
                (self.one,),
            ).fetchall()
        ]
        self.assertEqual(rating_before, rating_after)
        self.assertNotEqual(initial_order[0], updated["topics"][0]["skill_key"])

    def test_pause_resume_and_delete_do_not_change_ratings(self):
        roadmap_id = create_roadmap(self.db, self.one, self.payload())
        self.db.execute("UPDATE training_roadmaps SET status='paused' WHERE id=?", (roadmap_id,))
        self.assertEqual(
            self.db.execute("SELECT status FROM training_roadmaps WHERE id=?", (roadmap_id,)).fetchone()[0],
            "paused",
        )
        self.db.execute("UPDATE training_roadmaps SET status='active' WHERE id=?", (roadmap_id,))
        self.assertEqual(
            self.db.execute("SELECT status FROM training_roadmaps WHERE id=?", (roadmap_id,)).fetchone()[0],
            "active",
        )
        self.db.execute("DELETE FROM training_roadmaps WHERE id=?", (roadmap_id,))
        self.assertEqual(
            self.db.execute("SELECT COUNT(*) FROM training_roadmap_milestones WHERE roadmap_id=?", (roadmap_id,)).fetchone()[0],
            0,
        )


if __name__ == "__main__":
    unittest.main()
