"""Recalculate initial difficulty ratings for all imported MathNet problems.

Run from repository root:
    python src/recalculate_problem_difficulty.py

Safe to rerun: the estimator is deterministic and does not alter student attempts,
accounts, translations, or AI-review request data.
"""
from __future__ import annotations

import json

from platform_store import connect, init_db
from problem_difficulty import estimate_problem_difficulty


def main():
    init_db()
    batch = []
    updated = 0
    with connect() as db:
        rows = db.execute(
            """
            SELECT problem_id, competition, country, domain, problem_type,
                   problem_text_original, problem_text_en,
                   solution_text_original, solution_text_en, topics_json,
                   source_booklet, booklet_source
            FROM problems
            ORDER BY problem_id
            """
        )
        for row in rows:
            try:
                topics = json.loads(row["topics_json"] or "[]")
            except (TypeError, json.JSONDecodeError):
                topics = []
            score = estimate_problem_difficulty(
                problem_id=row["problem_id"],
                competition=row["competition"],
                country=row["country"],
                domain=row["domain"],
                problem_type=row["problem_type"],
                problem_text=row["problem_text_en"] or row["problem_text_original"],
                solution_text=row["solution_text_en"] or row["solution_text_original"],
                topics=topics,
                source_booklet=row["source_booklet"],
                booklet_source=row["booklet_source"],
            )
            batch.append((score, row["problem_id"]))
            if len(batch) >= 200:
                db.executemany(
                    "UPDATE problems SET difficulty_score=? WHERE problem_id=?",
                    batch,
                )
                db.commit()
                updated += len(batch)
                batch.clear()
                print(f"Updated {updated:,} problems")
        if batch:
            db.executemany(
                "UPDATE problems SET difficulty_score=? WHERE problem_id=?",
                batch,
            )
            db.commit()
            updated += len(batch)

        stats = db.execute(
            """
            SELECT COUNT(*) AS total, COUNT(DISTINCT difficulty_score) AS distinct_scores,
                   MIN(difficulty_score) AS min_score, MAX(difficulty_score) AS max_score,
                   AVG(difficulty_score) AS avg_score
            FROM problems
            """
        ).fetchone()

    print(
        f"Complete: {updated:,} rows; {stats['distinct_scores']:,} distinct scores; "
        f"range {stats['min_score']}–{stats['max_score']}; "
        f"mean {stats['avg_score']:.1f}"
    )


if __name__ == "__main__":
    main()
