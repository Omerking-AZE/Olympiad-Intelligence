"""Evidence-based personal overview analytics and deterministic recommendations."""
from __future__ import annotations

import json
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from urllib.parse import parse_qs

from platform_store import SKILL_KEYS, connect


SKILL_LABELS = {
    "algebra": "Algebra",
    "geometry": "Geometry",
    "number_theory": "Number theory",
    "discrete_mathematics": "Discrete mathematics",
    "proof": "Proof",
    "reasoning": "Reasoning",
    "calculation": "Calculation",
    "case_analysis": "Case analysis",
}
DIFFICULTY_BANDS = (
    ("0–39", 0.0, 40.0),
    ("40–59", 40.0, 60.0),
    ("60–79", 60.0, 80.0),
    ("80–100", 80.0, 101.0),
)


def parse_overview_dates(query_string):
    """Validate an explicit inclusive UTC date range; default to the last 90 days."""
    params = parse_qs(query_string or "")
    today = datetime.now(timezone.utc).date()
    default_end = today
    default_start = today - timedelta(days=89)
    try:
        start_raw = (params.get("start") or [default_start.isoformat()])[0]
        end_raw = (params.get("end") or [default_end.isoformat()])[0]
        start = date.fromisoformat(start_raw)
        end = date.fromisoformat(end_raw)
    except (TypeError, ValueError):
        raise ValueError("Choose valid start and end dates.")
    if start.isoformat() != start_raw or end.isoformat() != end_raw:
        raise ValueError("Dates must use YYYY-MM-DD.")
    if start > end:
        raise ValueError("The start date must be on or before the end date.")
    if (end - start).days > 1095:
        raise ValueError("Choose a date range of three years or less.")
    view = (params.get("view") or ["weekly"])[0].strip().lower()
    if view not in {"weekly", "monthly"}:
        raise ValueError("Choose a weekly or monthly activity view.")
    return start, end, view


def _safe_topics(raw, fallback):
    try:
        topics = json.loads(raw or "[]")
    except (TypeError, json.JSONDecodeError):
        topics = []
    if not isinstance(topics, list):
        topics = []
    clean = []
    for topic in topics:
        if isinstance(topic, str):
            value = " ".join(topic.split())[:80]
            if value and value.casefold() not in {item.casefold() for item in clean}:
                clean.append(value)
    if not clean and fallback:
        clean.append(" ".join(str(fallback).split())[:80])
    return clean[:8]


def _streak_records(db, user_id):
    rows = db.execute(
        """
        SELECT utc_date FROM daily_participation
        WHERE user_id=? AND status IN ('solved', 'attempted')
        ORDER BY utc_date
        """,
        (user_id,),
    ).fetchall()
    dates = []
    for row in rows:
        try:
            dates.append(date.fromisoformat(str(row["utc_date"])))
        except ValueError:
            continue
    longest = 0
    run = 0
    previous = None
    for day in dates:
        run = run + 1 if previous and (day - previous).days == 1 else 1
        longest = max(longest, run)
        previous = day
    date_set = set(dates)
    current_day = datetime.now(timezone.utc).date()
    if current_day not in date_set:
        current_day -= timedelta(days=1)
    current = 0
    while current_day in date_set:
        current += 1
        current_day -= timedelta(days=1)
    return {"current_streak": current, "longest_streak": longest, "participation_days": len(date_set)}


def _period_key(day, view):
    if view == "monthly":
        return day.strftime("%Y-%m")
    return (day - timedelta(days=day.weekday())).isoformat()


def _period_label(key, view):
    if view == "monthly":
        year, month = (int(part) for part in key.split("-"))
        return date(year, month, 1).strftime("%b %Y")
    return date.fromisoformat(key).strftime("%b %d")


def build_overview_payload(db, user_id, start, end, view="weekly"):
    """Build a user-scoped overview from real attempts and verified contest records."""
    if not isinstance(start, date) or not isinstance(end, date) or start > end:
        raise ValueError("A valid date range is required.")
    if view not in {"weekly", "monthly"}:
        raise ValueError("Choose a weekly or monthly activity view.")

    start_at = start.isoformat() + "T00:00:00+00:00"
    end_at = (end + timedelta(days=1)).isoformat() + "T00:00:00+00:00"

    attempt_rows = db.execute(
        """
        SELECT a.id, a.problem_id, a.result, a.skill_key, a.rating_before,
               a.rating_after, a.problem_difficulty_at_attempt, a.created_at,
               p.title, p.domain, p.competition, p.topics_json, p.difficulty_score
        FROM attempts a
        LEFT JOIN problems p ON p.problem_id=a.problem_id
        WHERE a.user_id=? AND a.created_at>=? AND a.created_at<?
        ORDER BY a.created_at, a.id
        """,
        (user_id, start_at, end_at),
    ).fetchall()

    attempts = [dict(row) for row in attempt_rows]
    total_attempts = len(attempts)
    solved = sum(1 for item in attempts if item["result"] == "solved")
    attempted_only = total_attempts - solved
    difficulties = []
    daily_counts = defaultdict(lambda: defaultdict(int))
    topic_counts = defaultdict(lambda: {"attempts": 0, "solved": 0})
    skill_period = {
        key: {"attempts": 0, "solved": 0, "first_rating": None, "last_rating": None}
        for key in SKILL_KEYS
    }
    difficulty_stats = {
        label: {"attempts": 0, "solved": 0}
        for label, _, _ in DIFFICULTY_BANDS
    }

    for item in attempts:
        try:
            day = date.fromisoformat(str(item["created_at"])[:10])
        except ValueError:
            continue
        day_key = day.isoformat()
        daily_counts[day_key]["attempts"] += 1

        skill = item["skill_key"]
        if skill in skill_period:
            stats = skill_period[skill]
            stats["attempts"] += 1
            stats["solved"] += int(item["result"] == "solved")
            if stats["first_rating"] is None and item["rating_before"] is not None:
                stats["first_rating"] = float(item["rating_before"])
            stats["last_rating"] = float(item["rating_after"])

        raw_difficulty = item["problem_difficulty_at_attempt"]
        if raw_difficulty is None:
            raw_difficulty = item["difficulty_score"]
        try:
            difficulty = min(100.0, max(0.0, float(raw_difficulty)))
        except (TypeError, ValueError):
            difficulty = None
        if difficulty is not None:
            difficulties.append(difficulty)
            for label, lower, upper in DIFFICULTY_BANDS:
                if lower <= difficulty < upper:
                    difficulty_stats[label]["attempts"] += 1
                    difficulty_stats[label]["solved"] += int(item["result"] == "solved")
                    break

        for topic in _safe_topics(item["topics_json"], item["domain"]):
            topic_counts[topic]["attempts"] += 1
            topic_counts[topic]["solved"] += int(item["result"] == "solved")

    daily_rows = db.execute(
        """
        SELECT utc_date, status FROM daily_participation
        WHERE user_id=? AND utc_date>=? AND utc_date<=?
        """,
        (user_id, start.isoformat(), end.isoformat()),
    ).fetchall()
    for row in daily_rows:
        daily_counts[str(row["utc_date"])]["daily"] += 1

    weekly_rows = db.execute(
        """
        SELECT submitted_at FROM weekly_submissions
        WHERE user_id=? AND verification_status='verified'
          AND submitted_at>=? AND submitted_at<?
        """,
        (user_id, start_at, end_at),
    ).fetchall()
    for row in weekly_rows:
        daily_counts[str(row["submitted_at"])[:10]]["weekly"] += 1

    mock_rows = db.execute(
        """
        SELECT assessed_at, score FROM mock_contests
        WHERE user_id=? AND status='evaluated' AND assessed_at IS NOT NULL
          AND assessed_at>=? AND assessed_at<?
        """,
        (user_id, start_at, end_at),
    ).fetchall()
    for row in mock_rows:
        daily_counts[str(row["assessed_at"])[:10]]["mock"] += 1

    calendar = []
    buckets = defaultdict(int)
    cursor = start
    while cursor <= end:
        key = cursor.isoformat()
        values = daily_counts.get(key, {})
        count = sum(int(value) for value in values.values())
        calendar.append({
            "date": key,
            "count": count,
            "attempts": int(values.get("attempts", 0)),
            "daily": int(values.get("daily", 0)),
            "weekly": int(values.get("weekly", 0)),
            "mock": int(values.get("mock", 0)),
        })
        buckets[_period_key(cursor, view)] += count
        cursor += timedelta(days=1)

    activity_buckets = [
        {"key": key, "label": _period_label(key, view), "count": count}
        for key, count in sorted(buckets.items())
    ]
    active_days = sum(1 for item in calendar if item["count"] > 0)

    skills_rows = db.execute(
        """
        SELECT skill_key, rating, attempts, solved
        FROM skill_ratings WHERE user_id=?
        """,
        (user_id,),
    ).fetchall()
    skill_current = {
        row["skill_key"]: {
            "rating": round(float(row["rating"]), 1),
            "total_attempts": int(row["attempts"]),
            "total_solved": int(row["solved"]),
        }
        for row in skills_rows if row["skill_key"] in SKILL_KEYS
    }
    skills = []
    for key in SKILL_KEYS:
        current = skill_current.get(key, {"rating": 55.0, "total_attempts": 0, "total_solved": 0})
        period = skill_period[key]
        delta = None
        if period["first_rating"] is not None and period["last_rating"] is not None:
            delta = round(period["last_rating"] - period["first_rating"], 1)
        skills.append({
            "key": key,
            "label": SKILL_LABELS[key],
            "rating": current["rating"],
            "total_attempts": current["total_attempts"],
            "total_solved": current["total_solved"],
            "attempts": period["attempts"],
            "solved": period["solved"],
            "solve_rate": round(period["solved"] / period["attempts"] * 100, 1) if period["attempts"] else None,
            "rating_change": delta,
            "measured": current["total_attempts"] > 0,
        })

    topics = []
    for name, stats in sorted(topic_counts.items(), key=lambda pair: (-pair[1]["attempts"], pair[0].casefold()))[:10]:
        topics.append({
            "name": name,
            "attempts": stats["attempts"],
            "solved": stats["solved"],
            "solve_rate": round(stats["solved"] / stats["attempts"] * 100, 1) if stats["attempts"] else None,
        })

    difficulty = [
        {
            "label": label,
            "attempts": stats["attempts"],
            "solved": stats["solved"],
            "solve_rate": round(stats["solved"] / stats["attempts"] * 100, 1) if stats["attempts"] else None,
        }
        for label, stats in difficulty_stats.items()
    ]

    weekly_performance = db.execute(
        """
        SELECT week_start, score, submitted_at
        FROM weekly_submissions
        WHERE user_id=? AND verification_status='verified' AND score IS NOT NULL
          AND submitted_at>=? AND submitted_at<?
        ORDER BY submitted_at DESC
        LIMIT 30
        """,
        (user_id, start_at, end_at),
    ).fetchall()
    mock_performance = db.execute(
        """
        SELECT id, score, assessed_at, problem_count, exam_days
        FROM mock_contests
        WHERE user_id=? AND status='evaluated' AND assessed_at IS NOT NULL AND score IS NOT NULL
          AND assessed_at>=? AND assessed_at<?
        ORDER BY assessed_at DESC
        LIMIT 30
        """,
        (user_id, start_at, end_at),
    ).fetchall()

    daily_scores = []
    for row in weekly_performance:
        daily_scores.append({
            "kind": "weekly",
            "date": str(row["submitted_at"])[:10],
            "label": str(row["week_start"]),
            "score": int(row["score"]),
            "maximum": 42,
            "score_out_of_10": round(int(row["score"]) / 42 * 10, 2),
        })
    for row in mock_performance:
        daily_scores.append({
            "kind": "mock",
            "date": str(row["assessed_at"])[:10],
            "label": "Mock #" + str(row["id"]),
            "score": int(row["score"]),
            "maximum": 10,
            "score_out_of_10": round(int(row["score"]), 2),
        })
    daily_scores.sort(key=lambda item: item["date"], reverse=True)

    highest = db.execute(
        """
        SELECT skill_key, rating_after, created_at
        FROM attempts WHERE user_id=?
        ORDER BY rating_after DESC, created_at ASC LIMIT 1
        """,
        (user_id,),
    ).fetchone()
    streak = _streak_records(db, user_id)

    measured_all = [item for item in skills if item["measured"]]
    weaknesses = [
        {
            "skill": item["key"],
            "label": item["label"],
            "rating": item["rating"],
            "attempts": item["total_attempts"],
            "solved": item["total_solved"],
            "solve_rate": round(item["total_solved"] / item["total_attempts"] * 100, 1),
        }
        for item in sorted(
            (item for item in measured_all if item["total_attempts"] >= 3),
            key=lambda item: (item["rating"], item["total_solved"] / max(1, item["total_attempts"]), item["key"]),
        )[:4]
    ]

    recommendations = []
    if not total_attempts:
        if measured_all:
            lifetime_attempts = sum(item["total_attempts"] for item in measured_all)
            recommendations.append({
                "kind": "resume_practice",
                "title": "Resume your practice",
                "reason": "You have earlier practice records, but no attempts in the selected date range.",
                "evidence": str(lifetime_attempts) + " total attempts recorded before or outside this period.",
            })
        else:
            recommendations.append({
                "kind": "get_started",
                "title": "Record your first problem attempt",
                "reason": "There is not enough recorded practice to identify a reliable strength or weakness yet.",
                "evidence": "No problem attempts are recorded in this date range.",
            })
    elif not measured_all:
        recommendations.append({
            "kind": "build_evidence",
            "title": "Build your skill baseline",
            "reason": "Record a few attempts so the overview can identify which mathematical areas need attention.",
            "evidence": str(total_attempts) + " attempts in the selected date range.",
        })
    else:
        eligible = [item for item in measured_all if item["total_attempts"] >= 3]
        if eligible:
            weakest = min(eligible, key=lambda item: (item["rating"], item["total_solved"] / max(1, item["total_attempts"]), item["key"]))
            average_rating = sum(item["rating"] for item in measured_all) / len(measured_all)
            if weakest["rating"] <= average_rating - 2:
                recommendations.append({
                    "kind": "focus_skill",
                    "skill": weakest["key"],
                    "title": "Give " + weakest["label"] + " some focused practice",
                    "reason": "This is your lowest-rated measured skill, at least two points below your average measured rating.",
                    "evidence": str(weakest["rating"]) + " rating · " + str(weakest["total_attempts"]) + " attempts · " + str(weakest["solve_rate"]) + "% solved.",
                })
        unmeasured = next((item for item in skills if not item["measured"]), None)
        if unmeasured:
            recommendations.append({
                "kind": "explore_skill",
                "skill": unmeasured["key"],
                "title": "Explore " + unmeasured["label"],
                "reason": "No attempts are recorded for this skill, so it is unmeasured rather than a confirmed weakness.",
                "evidence": "0 recorded attempts in this skill.",
            })
        if total_attempts >= 5 and difficulties:
            solve_rate = solved / total_attempts
            mean_difficulty = sum(difficulties) / len(difficulties)
            if solve_rate >= 0.75 and mean_difficulty < 85:
                recommendations.append({
                    "kind": "increase_challenge",
                    "title": "Try a slightly higher difficulty",
                    "reason": "Your recorded solve rate is high, and your average attempted difficulty leaves room to increase the challenge gradually.",
                    "evidence": str(round(solve_rate * 100, 1)) + "% solved · average difficulty " + str(round(mean_difficulty, 1)) + ".",
                })
            elif solve_rate <= 0.35:
                recommendations.append({
                    "kind": "review_method",
                    "title": "Review solution methods in your recent topics",
                    "reason": "A lower solve rate suggests reviewing the key ideas before increasing difficulty.",
                    "evidence": str(round(solve_rate * 100, 1)) + "% solved across " + str(total_attempts) + " attempts.",
                })
    recommendations = recommendations[:3]

    return {
        "ok": True,
        "range": {"start": start.isoformat(), "end": end.isoformat(), "view": view},
        "summary": {
            "attempts": total_attempts,
            "solved": solved,
            "attempted": attempted_only,
            "solve_rate": round(solved / total_attempts * 100, 1) if total_attempts else None,
            "active_days": active_days,
            "average_difficulty": round(sum(difficulties) / len(difficulties), 1) if difficulties else None,
            "unique_topics": len(topic_counts),
        },
        "skills": skills,
        "topics": topics,
        "difficulty": difficulty,
        "calendar": calendar,
        "activity_buckets": activity_buckets,
        "contest_performance": {
            "weekly": [item for item in daily_scores if item["kind"] == "weekly"][:30],
            "mock": [item for item in daily_scores if item["kind"] == "mock"],
        },
        "weaknesses": weaknesses,
        "records": {
            "highest_rating": round(float(highest["rating_after"]), 1) if highest else None,
            "highest_rating_skill": highest["skill_key"] if highest else None,
            "highest_rating_date": str(highest["created_at"])[:10] if highest else None,
            **streak,
        },
        "recommendations": recommendations,
    }


def handle_overview_get(handler, query_string):
    user_id = handler.require_user()
    if user_id is None:
        return True
    try:
        start, end, view = parse_overview_dates(query_string)
        with connect() as db:
            payload = build_overview_payload(db, user_id, start, end, view)
    except ValueError as error:
        handler.send_json(400, {"ok": False, "error": str(error)})
        return True
    handler.send_json(200, payload)
    return True
