"""Recalculate all existing problem scores and match verified AoPS IMO references.

Run after building the compact AoPS catalog:
    python src/build_contest_catalog.py
    python src/recalculate_problem_difficulty.py

Only problem difficulty metadata is updated. Student accounts and attempts are
preserved. Student-attempt evidence is recorded separately for future IRT/Elo
calibration; it is intentionally not used in this initial scoring pass.
"""
from __future__ import annotations

import csv
import json
import re
import time
import unicodedata
from collections import Counter
from difflib import SequenceMatcher
from pathlib import Path

from platform_store import connect, init_db
from problem_difficulty import (
    DIFFICULTY_RATING_VERSION,
    calibrate_peer_ratings,
    competition_family,
    parse_year,
)

CATALOG_PATH = Path("data/metadata/external_problem_catalog.csv")
BATCH_SIZE = 25\nWRITE_RETRIES = 5
AOPS_MATCH_THRESHOLD = 0.93
AOPS_REVIEW_THRESHOLD = 0.78
AOPS_MATCH_MARGIN = 0.04


def normalize_match_text(value):
    text = str(value or "")
    text = unicodedata.normalize("NFKD", text)
    text = text.encode("ascii", "ignore").decode("ascii").lower()
    text = re.sub(r"!\[[^\]]*\]\([^)]+\)", " ", text)
    text = re.sub(r"\\begin\{[^}]+\}|\\end\{[^}]+\}", " ", text)
    text = re.sub(r"\\[a-zA-Z]+", " ", text)
    text = re.sub(r"[{}()\[\]$]", " ", text)
    text = re.sub(r"[^a-z0-9]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def token_jaccard(first, second):
    a = set(first.split())
    b = set(second.split())
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def similarity(first, second):
    if not first or not second:
        return 0.0
    sequence = SequenceMatcher(None, first, second, autojunk=False).ratio()
    jaccard = token_jaccard(first, second)
    return 0.72 * sequence + 0.28 * jaccard


def load_catalog():
    if not CATALOG_PATH.exists():
        print(f"AoPS catalog not found: {CATALOG_PATH}")
        print("Run python src/build_contest_catalog.py first; scores will still be estimated.")
        return {}
    grouped = {}
    with CATALOG_PATH.open("r", encoding="utf-8-sig", newline="") as handle:
        for row in csv.DictReader(handle):
            try:
                year = int(row.get("year") or 0)
                number = int(row.get("problem_number") or 0)
            except (TypeError, ValueError):
                continue
            text = normalize_match_text(row.get("problem_text"))
            if not text:
                continue
            grouped.setdefault(year, []).append({
                "year": year,
                "problem_number": number,
                "title": row.get("title") or f"IMO {year} P{number}",
                "problem_text": row.get("problem_text") or "",
                "normalized_text": text,
                "solutions_text": row.get("solutions_text") or "",
                "source_url": row.get("source_url") or "",
            })
    return grouped


def match_aops_reference(problem, catalog):
    competition = problem.get("competition") or ""
    family = competition_family(
        competition,
        problem.get("country"),
        problem.get("source_booklet"),
        problem.get("booklet_source"),
    )
    year = parse_year(competition, problem.get("competition_year"))
    if family != "imo" or year is None or year not in catalog:
        return {"status": "not_checked", "reference": None, "number": problem.get("problem_number"),
                "year": year, "solution": None, "match_score": None}

    statement = problem.get("problem_text_en") or problem.get("problem_text_original") or ""
    normalized = normalize_match_text(statement)
    if len(normalized) < 65:
        return {"status": "review", "reference": None, "number": problem.get("problem_number"),
                "year": year, "solution": None, "match_score": None}

    candidates = []
    for candidate in catalog[year]:
        score = similarity(normalized, candidate["normalized_text"])
        candidates.append((score, candidate))
    candidates.sort(key=lambda item: item[0], reverse=True)
    best_score, best = candidates[0]
    second_score = candidates[1][0] if len(candidates) > 1 else 0.0
    margin = best_score - second_score

    exact_identity = best_score >= AOPS_MATCH_THRESHOLD and (
        margin >= AOPS_MATCH_MARGIN or best_score >= 0.985
    )
    if exact_identity and best.get("source_url"):
        return {
            "status": "matched",
            "reference": best["source_url"],
            "number": best["problem_number"],
            "year": year,
            "solution": best.get("solutions_text") or None,
            "match_score": round(best_score, 4),
        }
    if best_score >= AOPS_REVIEW_THRESHOLD:
        return {
            "status": "review",
            "reference": None,
            "number": problem.get("problem_number"),
            "year": year,
            "solution": None,
            "match_score": round(best_score, 4),
        }
    return {
        "status": "no_match",
        "reference": None,
        "number": problem.get("problem_number"),
        "year": year,
        "solution": None,
        "match_score": round(best_score, 4),
    }


def main():
    init_db()
    catalog = load_catalog()
    records = []

    with connect() as db:
        rows = db.execute(
            """
            SELECT problem_id, competition, country, domain, problem_type,
                   problem_text_original, problem_text_en,
                   solution_text_original, solution_text_en, topics_json,
                   source_booklet, booklet_source, competition_year,
                   problem_number, problem_section, aops_reference_url,
                   aops_match_status
            FROM problems
            ORDER BY problem_id
            """
        ).fetchall()

    total = len(rows)
    print(f"Re-estimating {total:,} problem records")

    for index, row in enumerate(rows, start=1):
        try:
            topics = json.loads(row["topics_json"] or "[]")
        except (TypeError, json.JSONDecodeError):
            topics = []

        problem = {key: row[key] for key in row.keys()}
        match = match_aops_reference(problem, catalog) if catalog else {
            "status": problem.get("aops_match_status") or "not_checked",
            "reference": problem.get("aops_reference_url"),
            "number": problem.get("problem_number"),
            "year": parse_year(problem.get("competition"), problem.get("competition_year")),
            "solution": None,
            "match_score": None,
        }
        problem_number = match["number"]
        year = match["year"]

        records.append({
            "problem_id": row["problem_id"],
            "competition": row["competition"],
            "country": row["country"],
            "domain": row["domain"],
            "problem_type": row["problem_type"],
            "problem_text": row["problem_text_en"] or row["problem_text_original"],
            "solution_text": row["solution_text_en"] or row["solution_text_original"],
            "topics": topics,
            "source_booklet": row["source_booklet"],
            "booklet_source": row["booklet_source"],
            "year": year,
            "problem_number": problem_number,
            "section": row["problem_section"],
            "aops_reference_url": match["reference"],
            "aops_match_status": match["status"],
            "aops_solution_text": match["solution"],
            "_match_score": match["match_score"],
        })
        if index % 5000 == 0:
            print(f"Prepared {index:,}/{total:,}")

    estimates = calibrate_peer_ratings(records)
    updates = []
    match_counts = Counter()
    rating_buckets = Counter()

    for problem in records:
        estimate = estimates[problem["problem_id"]]
        match_counts[problem["aops_match_status"]] += 1
        rating_buckets[int(estimate["rating"] // 10) * 10] += 1
        components = dict(estimate["components"])
        if problem.get("_match_score") is not None:
            components["aops_text_match_score"] = problem["_match_score"]
        updates.append((
            estimate["rating"],
            estimate["source"],
            estimate["confidence"],
            DIFFICULTY_RATING_VERSION,
            json.dumps(components, ensure_ascii=False, separators=(",", ":")),
            estimate["aops_match_status"],
            estimate["aops_reference_url"],
            estimate["competition_year"],
            estimate["problem_number"],
            estimate["problem_section"],
            problem["problem_id"],
        ))

    update_sql = """
        UPDATE problems
        SET difficulty_score=?, difficulty_source=?, difficulty_confidence=?,
            difficulty_version=?, difficulty_components_json=?,
            aops_match_status=?, aops_reference_url=?, competition_year=?,
            problem_number=?, problem_section=?
        WHERE problem_id=?
    """

    # Turso's HTTP connection can close while a larger Hrana executemany request
    # is in flight. Small idempotent batches plus reconnect/retry make the
    # migration resumable: a failed batch can safely be submitted again.
    for start in range(0, len(updates), BATCH_SIZE):
        batch = updates[start:start + BATCH_SIZE]
        for attempt in range(1, WRITE_RETRIES + 1):
            db = None
            try:
                db = connect()
                db.executemany(update_sql, batch)
                db.commit()
                break
            except Exception as error:
                if db is not None:
                    try:
                        db.close()
                    except Exception:
                        pass
                if attempt == WRITE_RETRIES:
                    raise RuntimeError(
                        f"Could not write batch {start // BATCH_SIZE + 1} "
                        f"({start + 1}-{start + len(batch)} of {len(updates)}) "
                        f"after {WRITE_RETRIES} attempts: {error}"
                    ) from error
                delay = min(2 ** (attempt - 1), 16)
                print(
                    f"Batch {start // BATCH_SIZE + 1} connection/write failed "
                    f"(attempt {attempt}/{WRITE_RETRIES}); retrying in {delay}s: {error}"
                )
                time.sleep(delay)
            finally:
                if db is not None:
                    try:
                        db.close()
                    except Exception:
                        pass
        completed = min(start + len(batch), len(updates))
        if completed % 500 == 0 or completed == len(updates):
            print(f"Saved {completed:,}/{len(updates):,} problem ratings")

    with connect() as db:
        stats = db.execute(
            """
            SELECT COUNT(*) AS total,
                   COUNT(DISTINCT difficulty_score) AS distinct_scores,
                   MIN(difficulty_score) AS min_score,
                   MAX(difficulty_score) AS max_score,
                   AVG(difficulty_score) AS avg_score
            FROM problems
            """
        ).fetchone()

    print("\nAoPS matching:")
    for label, count in sorted(match_counts.items()):
        print(f"  {label}: {count:,}")
    print("\nDifficulty distribution (10-point bands):")
    for lower in range(0, 100, 10):
        print(f"  {lower:02d}-{lower + 9:02d}: {rating_buckets[lower]:,}")
    print(
        f"\nUpdated {stats['total']:,} rows | "
        f"{stats['distinct_scores']:,} distinct one-decimal ratings | "
        f"range {stats['min_score']:.1f}-{stats['max_score']:.1f} | "
        f"mean {stats['avg_score']:.1f}"
    )
    print("Accounts, student skill ratings, attempts and AI review data were not changed.")


if __name__ == "__main__":
    main()
