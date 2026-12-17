"""Private, adaptive training roadmaps built from olympiad practice evidence."""
from __future__ import annotations

import json
import math
import re
import sqlite3
import unicodedata
from urllib.parse import parse_qs
from datetime import date, datetime, timedelta, timezone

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
DEFAULT_TOPIC_ORDER = ("algebra", "geometry", "number_theory", "discrete_mathematics")
MIN_BASELINE_ATTEMPTS = 6
MAX_ROADMAP_WEEKS = 52

OLYMPIAD_ALIASES = {
    "IMO": ("imo", "international mathematical olympiad"),
    "JBMO": ("jbmo", "junior balkan mathematical olympiad"),
    "BMO": ("bmo", "balkan mathematical olympiad", "balkan mo"),
    "APMO": ("apmo", "asia pacific mathematical olympiad"),
    "EGMO": ("egmo", "european girls mathematical olympiad"),
    "IZhO": ("izho", "international zhautykov olympiad", "zhoutykov olympiad"),
    "USAMO": ("usamo", "usa mathematical olympiad"),
    "USAJMO": ("usajmo", "usa junior mathematical olympiad"),
    "RMM": ("rmm", "romanian master of mathematics"),
    "HMMT": ("hmmt", "harvard-mit mathematics tournament"),
    "AMC 10": ("amc 10", "american mathematics competitions 10"),
    "AMC 12": ("amc 12", "american mathematics competitions 12"),
}



def _now():
    return datetime.now(timezone.utc)


def _now_iso():
    return _now().isoformat()


def _json_load(value, fallback):
    try:
        result = json.loads(value or "")
    except (TypeError, json.JSONDecodeError):
        return fallback
    return result


def _normalize_title(value, field="Roadmap title"):
    if not isinstance(value, str):
        raise ValueError(field + " is required.")
    normalized = " ".join(value.split())
    if not 3 <= len(normalized) <= 80:
        raise ValueError(field + " must be between 3 and 80 characters.")
    if any(ord(char) < 32 for char in normalized):
        raise ValueError(field + " contains unsupported characters.")
    return normalized


def _fold_competition_text(value):
    normalized = " ".join(str(value or "").split()).casefold().replace("ı", "i")
    decomposed = unicodedata.normalize("NFKD", normalized)
    return "".join(char for char in decomposed if not unicodedata.combining(char))


def _normalize_olympiad(value):
    """Accept only curated competition labels, never arbitrary free text."""
    normalized = _fold_competition_text(value)
    for label, aliases in OLYMPIAD_ALIASES.items():
        if normalized in (_fold_competition_text(label), *(_fold_competition_text(item) for item in aliases)):
            return label
    raise ValueError("Choose an olympiad from the search results.")


def _competition_group(value):
    text = _fold_competition_text(value)
    for label, aliases in OLYMPIAD_ALIASES.items():
        if any(alias in text for alias in aliases):
            return label
    return None


def _catalog_olympiads(db, query):
    needle = _fold_competition_text(query)
    if len(needle) < 2:
        return []
    rows = db.execute(
        """SELECT competition, title, source_booklet, booklet_source
           FROM problems WHERE competition IS NOT NULL LIMIT 10000"""
    ).fetchall()
    available = set()
    for row in rows:
        combined = " ".join(str(row[key] or "") for key in (
            "competition", "title", "source_booklet", "booklet_source"
        ))
        label = _competition_group(combined)
        if label:
            available.add(label)
    return [
        label for label in OLYMPIAD_ALIASES
        if label in available and (
            needle in _fold_competition_text(label)
            or any(needle in _fold_competition_text(alias) for alias in OLYMPIAD_ALIASES[label])
        )
    ][:12]


def _competition_clause(target_olympiad):
    label = _normalize_olympiad(target_olympiad)
    aliases = OLYMPIAD_ALIASES[label]
    combined = (
        "lower(COALESCE(competition,'') || ' ' || COALESCE(title,'') || ' ' || "
        "COALESCE(source_booklet,'') || ' ' || COALESCE(booklet_source,''))"
    )
    conditions = [combined + " LIKE ?" for _ in aliases]
    return "(" + " OR ".join(conditions) + ")", ["%" + alias + "%" for alias in aliases]


def validate_roadmap_fields(payload, creating=True):
    """Validate title, target, exam timeframe, and weekly availability."""
    title_value = payload.get("title", "")
    title = _normalize_title(title_value) if str(title_value or "").strip() else ""
    target = payload.get("target_olympiad", "")
    if not isinstance(target, str):
        raise ValueError("Choose a target olympiad.")
    target = _normalize_olympiad(target)

    exam_raw = payload.get("exam_date")
    timeframe_raw = payload.get("timeframe_weeks")
    exam_date = None
    timeframe = None
    if exam_raw not in (None, ""):
        if not isinstance(exam_raw, str):
            raise ValueError("Enter a valid exam date.")
        try:
            exam_date = date.fromisoformat(exam_raw)
        except ValueError as error:
            raise ValueError("Enter a valid exam date.") from error
        if exam_date.isoformat() != exam_raw or exam_date <= _now().date():
            raise ValueError("The exam date must be a future date in YYYY-MM-DD format.")
        if exam_date > _now().date() + timedelta(days=MAX_ROADMAP_WEEKS * 7):
            raise ValueError("Choose an exam date within the next 52 weeks.")
    else:
        try:
            timeframe = int(timeframe_raw)
        except (TypeError, ValueError) as error:
            raise ValueError("Enter an exam date or an estimated timeframe.") from error
        if isinstance(timeframe_raw, bool) or not 2 <= timeframe <= MAX_ROADMAP_WEEKS:
            raise ValueError("The estimated timeframe must be between 2 and 52 weeks.")

    try:
        weekly_hours = float(payload.get("weekly_hours"))
    except (TypeError, ValueError) as error:
        raise ValueError("Weekly study hours must be a number.") from error
    if not math.isfinite(weekly_hours) or not 1 <= weekly_hours <= 40:
        raise ValueError("Weekly study time must be between 1 and 40 hours.")

    if not title and creating:
        title = target + " preparation"
    return {
        "title": title,
        "target_olympiad": target,
        "exam_date": exam_date.isoformat() if exam_date else None,
        "timeframe_weeks": timeframe,
        "weekly_hours": round(weekly_hours, 1),
    }


def _rating_snapshot(db, user_id):
    rows = db.execute(
        """
        SELECT skill_key, rating, attempts, solved
        FROM skill_ratings WHERE user_id=?
        """,
        (user_id,),
    ).fetchall()
    ratings = {
        key: {"rating": 55.0, "attempts": 0, "solved": 0}
        for key in SKILL_KEYS
    }
    for row in rows:
        key = row["skill_key"]
        if key in ratings:
            ratings[key] = {
                "rating": round(float(row["rating"]), 1),
                "attempts": int(row["attempts"]),
                "solved": int(row["solved"]),
            }
    total = db.execute(
        "SELECT COUNT(*) FROM attempts WHERE user_id=?", (user_id,)
    ).fetchone()[0]
    measured = sum(1 for value in ratings.values() if value["attempts"] > 0)
    provisional = int(total) < MIN_BASELINE_ATTEMPTS or measured < 3
    return {
        "ratings": ratings,
        "attempts": int(total),
        "measured_skills": measured,
        "status": "provisional" if provisional else "established",
    }


def _skill_problem_filter(skill_key):
    filters = {
        "algebra": ("lower(COALESCE(domain,'')) LIKE '%algebra%'", []),
        "geometry": ("lower(COALESCE(domain,'')) LIKE '%geometry%'", []),
        "number_theory": ("lower(COALESCE(domain,'')) LIKE '%number%'", []),
        "discrete_mathematics": (
            "(lower(COALESCE(domain,'')) LIKE '%discrete%' OR lower(COALESCE(domain,'')) LIKE '%combinator%')",
            [],
        ),
        "proof": (
            "(lower(COALESCE(domain,'')) LIKE '%proof%' OR lower(COALESCE(problem_type,'')) LIKE '%proof%')",
            [],
        ),
        "reasoning": (
            "(lower(COALESCE(domain,'')) NOT LIKE '%geometry%' AND "
            "lower(COALESCE(domain,'')) NOT LIKE '%number%' AND "
            "lower(COALESCE(domain,'')) NOT LIKE '%algebra%' AND "
            "lower(COALESCE(domain,'')) NOT LIKE '%discrete%' AND "
            "lower(COALESCE(domain,'')) NOT LIKE '%combinator%')",
            [],
        ),
        "calculation": ("lower(COALESCE(domain,'')) LIKE '%algebra%'", []),
        "case_analysis": (
            "(lower(COALESCE(domain,'')) LIKE '%discrete%' OR lower(COALESCE(domain,'')) LIKE '%combinator%')",
            [],
        ),
    }
    return filters.get(skill_key, ("1=0", []))


def _problem_pool(db, user_id, skill_key, target_rating, excluded_ids=(), target_olympiad=None):
    where, values = _skill_problem_filter(skill_key)
    target = max(0.0, min(100.0, float(target_rating)))
    excluded = set(str(value) for value in excluded_ids)
    contest_sql, contest_values = _competition_clause(target_olympiad) if target_olympiad else ("1=1", [])
    rows = db.execute(
        """
        SELECT problem_id, title, competition, domain, difficulty_score
        FROM problems
        WHERE """ + where + """
        AND """ + contest_sql + """
        AND NOT EXISTS (
            SELECT 1 FROM attempts a
            WHERE a.user_id=? AND a.problem_id=problems.problem_id
        )
        ORDER BY ABS(difficulty_score-?), problem_id
        LIMIT 80
        """,
        [*values, *contest_values, user_id, target],
    ).fetchall()
    if not rows:
        rows = db.execute(
            """
            SELECT problem_id, title, competition, domain, difficulty_score
            FROM problems WHERE """ + where + """
            AND """ + contest_sql + """
            ORDER BY ABS(difficulty_score-?), problem_id
            LIMIT 80
            """,
            [*values, *contest_values, target],
        ).fetchall()
    return [
        {
            "problem_id": str(row["problem_id"]),
            "title": str(row["title"]),
            "competition": row["competition"],
            "domain": row["domain"],
            "difficulty": round(float(row["difficulty_score"]), 1),
        }
        for row in rows if str(row["problem_id"]) not in excluded
    ]


def _initial_skills(snapshot):
    measured = [
        key for key, item in snapshot["ratings"].items()
        if item["attempts"] > 0
    ]
    unmeasured = [key for key in DEFAULT_TOPIC_ORDER if key not in measured]
    ordered = sorted(
        measured,
        key=lambda key: (
            snapshot["ratings"][key]["rating"],
            snapshot["ratings"][key]["attempts"],
            key,
        ),
    ) + unmeasured
    return ordered[:4]


def _roadmap_week_count(roadmap):
    if roadmap["exam_date"]:
        days = (date.fromisoformat(roadmap["exam_date"]) - _now().date()).days
        return max(1, min(MAX_ROADMAP_WEEKS, math.ceil(days / 7)))
    return max(2, min(MAX_ROADMAP_WEEKS, int(roadmap["timeframe_weeks"] or 8)))


def _milestone_problem_selection(db, user_id, topics, snapshot, base_difficulty, target_olympiad, used_ids=()):
    chosen = []
    for topic in topics:
        skill = topic["skill_key"]
        rating_info = snapshot["ratings"].get(skill, {"rating": 55, "attempts": 0})
        rating = max(35.0, min(90.0, float(base_difficulty) + (float(rating_info["rating"]) - 55.0) * 0.15 + float(topic.get("difficulty_offset", 0))))
        pool = _problem_pool(db, user_id, skill, rating, [*used_ids, *chosen], target_olympiad)
        if pool:
            chosen.append(pool[0]["problem_id"])
        if len(chosen) >= 4:
            break
    return chosen


def _generate_milestones(db, user_id, roadmap_id, weekly_hours, start_date=None):
    roadmap = db.execute(
        "SELECT * FROM training_roadmaps WHERE id=? AND user_id=?",
        (roadmap_id, user_id),
    ).fetchone()
    if not roadmap:
        return
    topics = [
        dict(row) for row in db.execute(
            "SELECT * FROM training_roadmap_topics WHERE roadmap_id=? ORDER BY position, id",
            (roadmap_id,),
        ).fetchall()
    ]
    snapshot = _rating_snapshot(db, user_id)
    today = start_date or _now().date()
    week_count = _roadmap_week_count(roadmap)
    used_ids = []
    active_milestones = db.execute(
        """
        SELECT id, week_number FROM training_roadmap_milestones
        WHERE roadmap_id=? AND status='pending' AND week_start>=?
        """,
        (roadmap_id, today.isoformat()),
    ).fetchall()
    for milestone in active_milestones:
        db.execute("DELETE FROM training_roadmap_milestones WHERE id=?", (milestone["id"],))

    for week in range(1, week_count + 1):
        week_start = today + timedelta(days=(week - 1) * 7)
        if roadmap["exam_date"] and week_start > date.fromisoformat(roadmap["exam_date"]):
            break
        focus = []
        if topics:
            first = (week - 1) % len(topics)
            focus = [topics[first]]
            if len(topics) > 1:
                second = (first + 1) % len(topics)
                if second != first:
                    focus.append(topics[second])
        difficulty_progress = 40.0 if week_count <= 1 else 40.0 + 42.0 * (week - 1) / (week_count - 1)
        problem_ids = _milestone_problem_selection(
            db, user_id, focus, snapshot, difficulty_progress, roadmap["target_olympiad"], used_ids
        )
        used_ids.extend(problem_ids)
        title = "Week " + str(week) + " · " + (
            " / ".join(topic["topic_name"] for topic in focus) if focus else "Independent practice"
        )
        existing = db.execute(
            """
            SELECT id FROM training_roadmap_milestones
            WHERE roadmap_id=? AND week_number=? AND status='completed'
            """,
            (roadmap_id, week),
        ).fetchone()
        if existing:
            continue
        now = _now_iso()
        db.execute(
            """
            INSERT INTO training_roadmap_milestones(
                roadmap_id, week_number, week_start, title, focus_topics_json,
                problem_ids_json, target_hours, status, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
            """,
            (
                roadmap_id, week, week_start.isoformat(), title,
                json.dumps(focus, ensure_ascii=False),
                json.dumps(problem_ids, ensure_ascii=False),
                float(weekly_hours), now, now,
            ),
        )


def _store_baseline(db, user_id, roadmap_id):
    snapshot = _rating_snapshot(db, user_id)
    db.execute(
        """
        UPDATE training_roadmaps
        SET baseline_status=?, baseline_snapshot_json=?, baseline_attempts=?, updated_at=?
        WHERE id=? AND user_id=?
        """,
        (
            snapshot["status"], json.dumps(snapshot["ratings"], ensure_ascii=False),
            snapshot["attempts"], _now_iso(), roadmap_id, user_id,
        ),
    )


def _create_suggestions(db, user_id, roadmap_id):
    roadmap = db.execute(
        "SELECT * FROM training_roadmaps WHERE id=? AND user_id=?",
        (roadmap_id, user_id),
    ).fetchone()
    if not roadmap:
        raise ValueError("Training roadmap not found.")
    snapshot = _rating_snapshot(db, user_id)
    pending_count = db.execute(
        "SELECT COUNT(*) FROM training_roadmap_suggestions WHERE roadmap_id=? AND status='pending'",
        (roadmap_id,),
    ).fetchone()[0]
    if pending_count:
        return 0
    if snapshot["attempts"] <= int(roadmap["baseline_attempts"]):
        return 0

    topic_rows = db.execute(
        "SELECT skill_key FROM training_roadmap_topics WHERE roadmap_id=?",
        (roadmap_id,),
    ).fetchall()
    current_skills = {row["skill_key"] for row in topic_rows}
    measured = [
        (key, value) for key, value in snapshot["ratings"].items()
        if value["attempts"] >= 3
    ]
    if not measured:
        _store_baseline(db, user_id, roadmap_id)
        return 0

    average = sum(value["rating"] for _, value in measured) / len(measured)
    weak = sorted(
        [(key, value) for key, value in measured if value["rating"] <= average - 3],
        key=lambda item: (item[1]["rating"], item[0]),
    )
    strong = sorted(
        [(key, value) for key, value in measured if value["rating"] >= average + 5 and value["solved"] / max(1, value["attempts"]) >= 0.7],
        key=lambda item: (-item[1]["rating"], item[0]),
    )
    now = _now_iso()
    created = 0
    for skill, values in weak[:1]:
        suggestion_type = "prioritize_topic" if skill in current_skills else "add_topic"
        reason = "Your " + SKILL_LABELS[skill] + " rating is below your measured-skill average. More focused practice may help strengthen this area."
        evidence = (
            str(values["rating"]) + " rating, " + str(values["attempts"]) + " recorded attempts, "
            + str(round(values["solved"] / max(1, values["attempts"]) * 100, 1)) + "% solved."
        )
        db.execute(
            """
            INSERT INTO training_roadmap_suggestions(
                roadmap_id, suggestion_type, payload_json, reason, evidence, created_at
            ) VALUES (?, ?, ?, ?, ?, ?)
            """,
            (roadmap_id, suggestion_type, json.dumps({"skill_key": skill}), reason, evidence, now),
        )
        created += 1
    for skill, values in strong[:1]:
        existing_offset = db.execute(
            """
            SELECT difficulty_offset FROM training_roadmap_topics
            WHERE roadmap_id=? AND skill_key=? ORDER BY position LIMIT 1
            """,
            (roadmap_id, skill),
        ).fetchone()
        offset = float(existing_offset["difficulty_offset"]) if existing_offset else 0.0
        if offset >= 20:
            continue
        reason = "Your " + SKILL_LABELS[skill] + " results are consistently strong. A modest difficulty increase could keep this area challenging."
        evidence = (
            str(values["rating"]) + " rating, " + str(values["attempts"]) + " recorded attempts, "
            + str(round(values["solved"] / max(1, values["attempts"]) * 100, 1)) + "% solved."
        )
        db.execute(
            """
            INSERT INTO training_roadmap_suggestions(
                roadmap_id, suggestion_type, payload_json, reason, evidence, created_at
            ) VALUES (?, 'increase_challenge', ?, ?, ?, ?)
            """,
            (roadmap_id, json.dumps({"skill_key": skill, "offset": 10}), reason, evidence, now),
        )
        created += 1
    _store_baseline(db, user_id, roadmap_id)
    return created


def create_roadmap(db, user_id, payload):
    fields = validate_roadmap_fields(payload)
    snapshot = _rating_snapshot(db, user_id)
    now = _now_iso()
    cursor = db.execute(
        """
        INSERT INTO training_roadmaps(
            user_id, title, target_olympiad, exam_date, timeframe_weeks, weekly_hours,
            status, baseline_status, baseline_snapshot_json, baseline_attempts,
            created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?)
        """,
        (
            user_id, fields["title"], fields["target_olympiad"], fields["exam_date"],
            fields["timeframe_weeks"], fields["weekly_hours"], snapshot["status"],
            json.dumps(snapshot["ratings"], ensure_ascii=False), snapshot["attempts"], now, now,
        ),
    )
    roadmap_id = cursor.lastrowid
    for position, skill in enumerate(_initial_skills(snapshot)):
        db.execute(
            """
            INSERT INTO training_roadmap_topics(
                roadmap_id, skill_key, topic_name, position, created_at
            ) VALUES (?, ?, ?, ?, ?)
            """,
            (roadmap_id, skill, SKILL_LABELS[skill], position, now),
        )
    _generate_milestones(db, user_id, roadmap_id, fields["weekly_hours"])
    db.commit()
    return int(roadmap_id)


def _owned_roadmap(db, user_id, roadmap_id):
    row = db.execute(
        "SELECT * FROM training_roadmaps WHERE id=? AND user_id=?",
        (roadmap_id, user_id),
    ).fetchone()
    if not row:
        raise LookupError("Training roadmap not found.")
    return row


def _roadmap_details(db, user_id, roadmap):
    roadmap_id = int(roadmap["id"])
    topics = [
        dict(row) for row in db.execute(
            "SELECT * FROM training_roadmap_topics WHERE roadmap_id=? ORDER BY position, id",
            (roadmap_id,),
        ).fetchall()
    ]
    milestone_rows = [
        dict(row) for row in db.execute(
            """
            SELECT * FROM training_roadmap_milestones
            WHERE roadmap_id=? ORDER BY week_number
            """,
            (roadmap_id,),
        ).fetchall()
    ]
    problem_ids = []
    for milestone in milestone_rows:
        ids = _json_load(milestone.get("problem_ids_json"), [])
        if isinstance(ids, list):
            problem_ids.extend(str(value) for value in ids[:8])
    problem_map = {}
    if problem_ids:
        unique_ids = list(dict.fromkeys(problem_ids))[:300]
        placeholders = ",".join("?" for _ in unique_ids)
        problem_rows = db.execute(
            """
            SELECT problem_id, title, competition, domain, difficulty_score
            FROM problems WHERE problem_id IN (""" + placeholders + ")",
            unique_ids,
        ).fetchall()
        problem_map = {
            row["problem_id"]: {
                "problem_id": row["problem_id"],
                "title": row["title"],
                "competition": row["competition"],
                "domain": row["domain"],
                "difficulty": round(float(row["difficulty_score"]), 1),
            }
            for row in problem_rows
        }
    milestones = []
    for item in milestone_rows:
        focus = _json_load(item.get("focus_topics_json"), [])
        ids = _json_load(item.get("problem_ids_json"), [])
        item["focus_topics"] = focus if isinstance(focus, list) else []
        item["problem_ids"] = ids if isinstance(ids, list) else []
        item["problems"] = [problem_map[value] for value in item["problem_ids"] if value in problem_map]
        item.pop("focus_topics_json", None)
        item.pop("problem_ids_json", None)
        milestones.append(item)
    suggestions = [
        dict(row) for row in db.execute(
            """
            SELECT id, suggestion_type, payload_json, reason, evidence, status, created_at
            FROM training_roadmap_suggestions
            WHERE roadmap_id=? ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC
            """,
            (roadmap_id,),
        ).fetchall()
    ]
    for item in suggestions:
        item["payload"] = _json_load(item.pop("payload_json", "{}"), {})
    baseline = _json_load(roadmap["baseline_snapshot_json"], {})
    return {
        **dict(roadmap),
        "baseline_snapshot": baseline,
        "topics": topics,
        "milestones": milestones,
        "suggestions": suggestions,
    }


def list_roadmaps(db, user_id):
    roadmaps = db.execute(
        """
        SELECT * FROM training_roadmaps WHERE user_id=?
        ORDER BY CASE status WHEN 'active' THEN 0 WHEN 'paused' THEN 1 ELSE 2 END,
                 updated_at DESC, id DESC
        """,
        (user_id,),
    ).fetchall()
    return [_roadmap_details(db, user_id, row) for row in roadmaps]


def _refresh_future_milestones(db, user_id, roadmap_id):
    roadmap = _owned_roadmap(db, user_id, roadmap_id)
    _generate_milestones(db, user_id, roadmap_id, float(roadmap["weekly_hours"]))


def update_roadmap(db, user_id, roadmap_id, payload):
    roadmap = _owned_roadmap(db, user_id, roadmap_id)
    fields = validate_roadmap_fields(payload, creating=False)
    db.execute(
        """
        UPDATE training_roadmaps SET title=?, target_olympiad=?, exam_date=?,
            timeframe_weeks=?, weekly_hours=?, updated_at=?
        WHERE id=? AND user_id=?
        """,
        (
            fields["title"] or roadmap["title"], fields["target_olympiad"],
            fields["exam_date"], fields["timeframe_weeks"], fields["weekly_hours"],
            _now_iso(), roadmap_id, user_id,
        ),
    )
    _refresh_future_milestones(db, user_id, roadmap_id)


def add_topic(db, user_id, roadmap_id, payload):
    _owned_roadmap(db, user_id, roadmap_id)
    skill = str(payload.get("skill_key", "")).strip()
    if skill not in SKILL_KEYS:
        raise ValueError("Choose a valid skill area.")
    topic = _normalize_title(payload.get("topic_name", SKILL_LABELS[skill]), "Topic name")
    if len(topic) > 80:
        raise ValueError("Topic name must be 80 characters or fewer.")
    position = db.execute(
        "SELECT COALESCE(MAX(position), -1)+1 FROM training_roadmap_topics WHERE roadmap_id=?",
        (roadmap_id,),
    ).fetchone()[0]
    try:
        db.execute(
            """
            INSERT INTO training_roadmap_topics(
                roadmap_id, skill_key, topic_name, position, created_at
            ) VALUES (?, ?, ?, ?, ?)
            """,
            (roadmap_id, skill, topic, position, _now_iso()),
        )
    except sqlite3.IntegrityError as error:
        raise ValueError("That topic is already in this roadmap.") from error
    _refresh_future_milestones(db, user_id, roadmap_id)


def remove_topic(db, user_id, roadmap_id, topic_id):
    _owned_roadmap(db, user_id, roadmap_id)
    cursor = db.execute(
        "DELETE FROM training_roadmap_topics WHERE id=? AND roadmap_id=?",
        (topic_id, roadmap_id),
    )
    if cursor.rowcount != 1:
        raise LookupError("Roadmap topic not found.")
    rows = db.execute(
        "SELECT id FROM training_roadmap_topics WHERE roadmap_id=? ORDER BY position, id",
        (roadmap_id,),
    ).fetchall()
    for position, row in enumerate(rows):
        db.execute("UPDATE training_roadmap_topics SET position=? WHERE id=?", (position, row["id"]))
    _refresh_future_milestones(db, user_id, roadmap_id)


def reorder_topics(db, user_id, roadmap_id, topic_ids):
    _owned_roadmap(db, user_id, roadmap_id)
    if not isinstance(topic_ids, list) or not topic_ids or len(topic_ids) > len(SKILL_KEYS) + 8:
        raise ValueError("Choose a valid topic order.")
    try:
        normalized = [int(value) for value in topic_ids]
    except (TypeError, ValueError) as error:
        raise ValueError("Choose a valid topic order.") from error
    if len(set(normalized)) != len(normalized):
        raise ValueError("A topic can appear only once in the order.")
    existing = [
        int(row["id"]) for row in db.execute(
            "SELECT id FROM training_roadmap_topics WHERE roadmap_id=?",
            (roadmap_id,),
        ).fetchall()
    ]
    if set(existing) != set(normalized):
        raise ValueError("The topic order must include every current topic exactly once.")
    for position, topic_id in enumerate(normalized):
        db.execute(
            "UPDATE training_roadmap_topics SET position=? WHERE id=? AND roadmap_id=?",
            (position, topic_id, roadmap_id),
        )
    _refresh_future_milestones(db, user_id, roadmap_id)


def set_milestone_status(db, user_id, roadmap_id, milestone_id, status):
    _owned_roadmap(db, user_id, roadmap_id)
    if status not in {"pending", "completed"}:
        raise ValueError("Choose a valid milestone status.")
    completed_at = _now_iso() if status == "completed" else None
    cursor = db.execute(
        """
        UPDATE training_roadmap_milestones
        SET status=?, completed_at=?, updated_at=?
        WHERE id=? AND roadmap_id=?
        """,
        (status, completed_at, _now_iso(), milestone_id, roadmap_id),
    )
    if cursor.rowcount != 1:
        raise LookupError("Roadmap milestone not found.")


def resolve_suggestion(db, user_id, roadmap_id, suggestion_id, decision):
    _owned_roadmap(db, user_id, roadmap_id)
    if decision not in {"accepted", "rejected"}:
        raise ValueError("Choose accept or reject.")
    row = db.execute(
        """
        SELECT * FROM training_roadmap_suggestions
        WHERE id=? AND roadmap_id=? AND status='pending'
        """,
        (suggestion_id, roadmap_id),
    ).fetchone()
    if not row:
        raise LookupError("Pending roadmap suggestion not found.")
    payload = _json_load(row["payload_json"], {})
    if decision == "accepted":
        skill = payload.get("skill_key")
        if skill not in SKILL_KEYS:
            raise ValueError("The suggested skill is no longer valid.")
        topic = db.execute(
            """
            SELECT * FROM training_roadmap_topics
            WHERE roadmap_id=? AND skill_key=? ORDER BY position LIMIT 1
            """,
            (roadmap_id, skill),
        ).fetchone()
        if row["suggestion_type"] == "add_topic" and not topic:
            add_topic(db, user_id, roadmap_id, {"skill_key": skill, "topic_name": SKILL_LABELS[skill]})
        elif row["suggestion_type"] == "prioritize_topic" and topic:
            topics = db.execute(
                "SELECT id FROM training_roadmap_topics WHERE roadmap_id=? ORDER BY position, id",
                (roadmap_id,),
            ).fetchall()
            ordered = [int(topic["id"])] + [int(item["id"]) for item in topics if int(item["id"]) != int(topic["id"])]
            reorder_topics(db, user_id, roadmap_id, ordered)
        elif row["suggestion_type"] == "increase_challenge":
            if topic:
                offset = min(20.0, float(topic["difficulty_offset"]) + float(payload.get("offset", 10)))
                db.execute(
                    "UPDATE training_roadmap_topics SET difficulty_offset=? WHERE id=?",
                    (offset, topic["id"]),
                )
            else:
                add_topic(db, user_id, roadmap_id, {"skill_key": skill, "topic_name": SKILL_LABELS[skill]})
                topic = db.execute(
                    "SELECT id FROM training_roadmap_topics WHERE roadmap_id=? AND skill_key=? ORDER BY position LIMIT 1",
                    (roadmap_id, skill),
                ).fetchone()
                db.execute(
                    "UPDATE training_roadmap_topics SET difficulty_offset=10 WHERE id=?",
                    (topic["id"],),
                )
        _refresh_future_milestones(db, user_id, roadmap_id)
    db.execute(
        """
        UPDATE training_roadmap_suggestions
        SET status=?, resolved_at=? WHERE id=? AND roadmap_id=?
        """,
        (decision, _now_iso(), suggestion_id, roadmap_id),
    )
    pending = db.execute(
        "SELECT COUNT(*) FROM training_roadmap_suggestions WHERE roadmap_id=? AND status='pending'",
        (roadmap_id,),
    ).fetchone()[0]
    if not pending:
        _store_baseline(db, user_id, roadmap_id)


def handle_training_roadmap_get(handler, query_string=""):
    user_id = handler.require_user()
    if user_id is None:
        return
    query = parse_qs(query_string or "")
    if "competitions" in query:
        search = str((query.get("q") or [""])[0])[:80]
        with connect() as db:
            competitions = _catalog_olympiads(db, search)
        handler.send_json(200, {"ok": True, "competitions": competitions})
        return
    with connect() as db:
        payload = {"ok": True, "roadmaps": list_roadmaps(db, user_id)}
    handler.send_json(200, payload)


def handle_training_roadmap_post(handler, payload):
    user_id = handler.require_user()
    if user_id is None:
        return True
    if not isinstance(payload, dict):
        handler.send_json(400, {"ok": False, "error": "Invalid roadmap request."})
        return True
    action = str(payload.get("action", "")).strip().lower()
    try:
        with connect() as db:
            if action == "create":
                roadmap_id = create_roadmap(db, user_id, payload)
                result = {"roadmap_id": roadmap_id}
            else:
                try:
                    roadmap_id = int(payload.get("roadmap_id"))
                except (TypeError, ValueError) as error:
                    raise ValueError("A valid roadmap is required.") from error
                _owned_roadmap(db, user_id, roadmap_id)
                if action == "update":
                    update_roadmap(db, user_id, roadmap_id, payload)
                    result = {}
                elif action in {"pause", "resume"}:
                    status = "paused" if action == "pause" else "active"
                    db.execute(
                        "UPDATE training_roadmaps SET status=?, updated_at=? WHERE id=? AND user_id=?",
                        (status, _now_iso(), roadmap_id, user_id),
                    )
                    result = {}
                elif action == "delete":
                    db.execute("DELETE FROM training_roadmaps WHERE id=? AND user_id=?", (roadmap_id, user_id))
                    result = {}
                elif action == "add_topic":
                    add_topic(db, user_id, roadmap_id, payload)
                    result = {}
                elif action == "remove_topic":
                    remove_topic(db, user_id, roadmap_id, int(payload.get("topic_id")))
                    result = {}
                elif action == "reorder_topics":
                    reorder_topics(db, user_id, roadmap_id, payload.get("topic_ids"))
                    result = {}
                elif action == "milestone_status":
                    set_milestone_status(
                        db, user_id, roadmap_id, int(payload.get("milestone_id")),
                        str(payload.get("status", "")),
                    )
                    result = {}
                elif action == "refresh_suggestions":
                    result = {"created": _create_suggestions(db, user_id, roadmap_id)}
                elif action == "suggestion_decision":
                    resolve_suggestion(
                        db, user_id, roadmap_id, int(payload.get("suggestion_id")),
                        str(payload.get("decision", "")),
                    )
                    result = {}
                else:
                    raise ValueError("Unknown training roadmap action.")
            db.commit()
            refreshed = next(
                (item for item in list_roadmaps(db, user_id) if int(item["id"]) == int(result.get("roadmap_id", roadmap_id if action != "create" else -1))),
                None,
            )
        handler.send_json(200 if action != "create" else 201, {"ok": True, **result, "roadmap": refreshed})
    except ValueError as error:
        handler.send_json(400, {"ok": False, "error": str(error)})
        return True
    except LookupError as error:
        handler.send_json(404, {"ok": False, "error": str(error)})
        return True
    except sqlite3.IntegrityError:
        handler.send_json(409, {"ok": False, "error": "This roadmap change conflicts with existing data."})
        return True
    return True
