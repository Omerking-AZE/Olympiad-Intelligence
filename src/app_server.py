"""Local account, personalized rating, and problem-bank API for Olympiad Intelligence.

Development: python src/app_server.py
The Vite dev server proxies /api requests to this service.
"""
from __future__ import annotations

import base64
import csv
import hashlib
import io
import hmac
import json
import math
import os
import re
import secrets
import sqlite3
import time
from datetime import datetime, timedelta, timezone
from html import escape as html_escape
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, quote, unquote, urlparse
from urllib.request import HTTPRedirectHandler, Request, build_opener, urlopen

from platform_store import DATA_DIR, DB_PATH, IMAGE_DIR, SKILL_KEYS, connect, ensure_session_secret, init_db
from notebook_api import handle_notebook_get, handle_notebook_post
from overview_api import handle_overview_get
from training_roadmap_api import handle_training_roadmap_get, handle_training_roadmap_post
from moderation_api import handle_moderation_get, handle_moderation_post
from mathnet_image_fallback import restore_mathnet_image
from pdf_export import PdfExportError, build_pdf_document

HOST = os.getenv("OI_HOST", "127.0.0.1")
PORT = int(os.getenv("OI_PORT", "8000"))
SESSION_COOKIE = "oi_session"
SESSION_SECONDS = 7 * 24 * 60 * 60
ACCOUNT_LINK_TOKEN_SECONDS = 10 * 60
MAX_BODY_BYTES = 64 * 1024
MAX_PROFILE_BODY_BYTES = 512 * 1024
MAX_PROFILE_AVATAR_BYTES = 256 * 1024
MAX_EXTERNAL_IMAGE_BYTES = 8 * 1024 * 1024
MAX_WEEKLY_BODY_BYTES = 5 * 1024 * 1024
MAX_NOTEBOOK_BODY_BYTES = 640 * 1024
MAX_PDF_EXPORT_BODY_BYTES = 24 * 1024 * 1024
SECRET = ensure_session_secret()
ALLOWED_ORIGINS = {
    item.strip().rstrip("/")
    for item in os.getenv(
        "OI_ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if item.strip()
}
VISITOR_LOCATION_CONSENT_VERSION = "approx-location-v1"
VISITOR_LOCATION_RETENTION_SECONDS = 30 * 24 * 60 * 60


def competition_filter_label(value):
    """Group contest records into stable, recognizable filter labels."""
    original = str(value or "").strip()
    if not original:
        return ""
    normalized = re.sub(r"\s+", " ", original).upper()
    patterns = (
        ("IMO TST", r"\bIMO\b.*\b(TST|TEAM SELECTION|SHORTLIST)\b|\b(TST|TEAM SELECTION|SHORTLIST)\b.*\bIMO\b"),
        ("HMMT", r"\bHMMT\b"),
        ("USAJMO", r"\bUSAJMO\b"),
        ("USAMO", r"\bUSAMO\b"),
        ("AMC 8", r"\bAMC\s*8\b"),
        ("AMC 10", r"\bAMC\s*10\b"),
        ("AMC 12", r"\bAMC\s*12\b"),
        ("AIME", r"\bAIME\b"),
        ("JBMO", r"\bJBMO\b|JUNIOR BALKAN MATHEMATICAL"),
        ("EGMO", r"\bEGMO\b|EUROPEAN GIRLS"),
        ("APMO", r"\bAPMO\b|ASIA PACIFIC MATHEMATICAL"),
        ("RMM", r"\bRMM\b|ROMANIAN MASTER OF MATHEMATICS"),
        ("PUMaC", r"\bPUMAC\b"),
        ("ARML", r"\bARML\b"),
        ("Putnam", r"\bPUTNAM\b"),
        ("Balkan MO", r"\bBALKAN\b"),
        ("IMO", r"\bIMO\b|INTERNATIONAL MATHEMATICAL OLYMPIAD"),
    )
    for label, pattern in patterns:
        if re.search(pattern, normalized):
            return label
    return original


def parse_difficulty_ranges(raw_values):
    """Parse supported ten-point difficulty bands, including the 90-100 band."""
    parsed = []
    for raw_range in list(raw_values or [])[:10]:
        match = re.fullmatch(r"(\d{1,3})-(\d{1,3})", str(raw_range).strip())
        if not match:
            raise ValueError("Invalid difficulty range.")
        lower, upper = int(match.group(1)), int(match.group(2))
        if lower not in range(0, 100, 10) or upper != lower + 10:
            raise ValueError("Invalid difficulty range.")
        parsed.append((lower, upper))
    return sorted(set(parsed))



def admin_email_allowlist():
    """Return the explicitly configured admin account email addresses."""
    return {
        item.strip().lower()
        for item in os.getenv("OI_ADMIN_EMAILS", "").split(",")
        if item.strip()
    }


def is_admin_email(email):
    normalized = str(email or "").strip().lower()
    return bool(normalized and normalized in admin_email_allowlist())


def visitor_share_id_hash(share_id):
    return hashlib.sha256(str(share_id).encode("utf-8")).hexdigest()


def normalize_visitor_coordinates(latitude, longitude):
    """Validate coordinates and reduce them to an approximate ~10 km grid."""
    if isinstance(latitude, bool) or not isinstance(latitude, (int, float)):
        raise ValueError("Latitude must be a number.")
    if isinstance(longitude, bool) or not isinstance(longitude, (int, float)):
        raise ValueError("Longitude must be a number.")
    if not math.isfinite(latitude) or not math.isfinite(longitude):
        raise ValueError("Coordinates must be finite numbers.")
    if not -90 <= latitude <= 90 or not -180 <= longitude <= 180:
        raise ValueError("Coordinates are outside valid geographic ranges.")
    return round(float(latitude), 1), round(float(longitude), 1)


def utc_date_string():
    return datetime.now(timezone.utc).date().isoformat()


def ensure_daily_problem(db, utc_date):
    """Persist one deterministic, shared problem for each UTC date."""
    existing = db.execute(
        "SELECT problem_id FROM daily_problems WHERE utc_date=?",
        (utc_date,),
    ).fetchone()
    if existing:
        return existing["problem_id"]

    count = int(db.execute("SELECT COUNT(*) FROM problems").fetchone()[0])
    if count < 1:
        return None
    offset = int(hashlib.sha256(utc_date.encode("ascii")).hexdigest()[:16], 16) % count
    chosen = db.execute(
        "SELECT problem_id FROM problems ORDER BY problem_id LIMIT 1 OFFSET ?",
        (offset,),
    ).fetchone()
    if not chosen:
        return None
    db.execute(
        """
        INSERT OR IGNORE INTO daily_problems(utc_date, problem_id, created_at)
        VALUES (?, ?, ?)
        """,
        (utc_date, chosen["problem_id"], now_iso()),
    )
    row = db.execute(
        "SELECT problem_id FROM daily_problems WHERE utc_date=?",
        (utc_date,),
    ).fetchone()
    return row["problem_id"] if row else None


def weekly_period(now=None):
    """Return the current Monday 00:00 UTC to next Monday period."""
    current = now or datetime.now(timezone.utc)
    current = current.astimezone(timezone.utc)
    start = (current.date() - timedelta(days=current.weekday()))
    end = start + timedelta(days=7)
    return start.isoformat(), end.isoformat()


def ensure_weekly_challenge(db, week_start, week_end):
    existing = db.execute(
        "SELECT week_start FROM weekly_challenges WHERE week_start=?",
        (week_start,),
    ).fetchone()
    if existing:
        return existing["week_start"]
    daily = db.execute(
        "SELECT problem_id FROM daily_problems WHERE utc_date=?",
        (week_start,),
    ).fetchone()
    if daily:
        problem_id = daily["problem_id"]
    else:
        count = int(db.execute("SELECT COUNT(*) FROM problems").fetchone()[0])
        if count < 1:
            return None
        offset = int(hashlib.sha256(("weekly:" + week_start).encode("ascii")).hexdigest()[:16], 16) % count
        chosen = db.execute(
            "SELECT problem_id FROM problems ORDER BY problem_id LIMIT 1 OFFSET ?",
            (offset,),
        ).fetchone()
        if not chosen:
            return None
        problem_id = chosen["problem_id"]
    db.execute(
        """
        INSERT OR IGNORE INTO weekly_challenges(week_start, week_end, problem_id, created_at)
        VALUES (?, ?, ?, ?)
        """,
        (week_start, week_end, problem_id, now_iso()),
    )
    if datetime.now(timezone.utc).date().isoformat() >= week_end:
        db.execute(
            "UPDATE weekly_challenges SET status='closed' WHERE week_start=? AND status='open'",
            (week_start,),
        )
    return week_start


def weekly_leaderboard(db, week_start):
    published = db.execute(
        "SELECT status FROM weekly_challenges WHERE week_start=?",
        (week_start,),
    ).fetchone()
    if not published or published["status"] != "finalized":
        return []
    rows = db.execute(
        """
        SELECT u.display_name, s.score, s.verification_status
        FROM weekly_submissions s
        JOIN users u ON u.id=s.user_id
        WHERE s.week_start=? AND s.leaderboard_opt_in=1
          AND s.verification_status='verified' AND s.score IS NOT NULL
        ORDER BY s.score DESC, u.display_name COLLATE NOCASE ASC
        """,
        (week_start,),
    ).fetchall()
    result = []
    previous_score = None
    rank = 0
    for index, row in enumerate(rows, start=1):
        score = int(row["score"])
        if score != previous_score:
            rank = index
            previous_score = score
        result.append({
            "display_name": row["display_name"],
            "score": score,
            "rank": rank,
            "verification_status": "verified",
        })
    return result


MOCK_TOPICS = ("geometry", "algebra", "number_theory", "combinatorics")


def mock_problem_topic(domain, problem_type="", topics_json="[]"):
    """Map MathNet topic metadata to one of the four olympiad problem areas."""
    values = [str(domain or ""), str(problem_type or "")]
    try:
        parsed_topics = json.loads(topics_json or "[]") if isinstance(topics_json, str) else topics_json
        if isinstance(parsed_topics, list):
            values.extend(str(item) for item in parsed_topics if item)
    except (TypeError, json.JSONDecodeError):
        values.append(str(topics_json or ""))
    text = " | ".join(values).lower().replace("_", " ").replace("-", " ")
    patterns = {
        "geometry": (r"\bgeometry\b", r"\bgeom\b", r"\bhəndəsə\b"),
        "algebra": (r"\balgebra\b", r"\balg\b", r"\bcebir\b"),
        "number_theory": (
            r"\bnumber\s+theory\b", r"\btheory\s+of\s+numbers\b",
            r"\bnt\b", r"\bədədlər\s+nəzəriyyəsi\b",
        ),
        "combinatorics": (
            r"\bcombinatorics\b", r"\bcombinatorial\b",
            r"\bdiscrete\s+mathematics\b", r"\bkombinatorika\b",
        ),
    }
    for topic in MOCK_TOPICS:
        if any(re.search(pattern, text) for pattern in patterns[topic]):
            return topic
    return None


def mock_problem_source_rank(problem):
    """Prefer actual IMO/TST material, then other named olympiad papers."""
    source = " ".join(str(problem.get(key) or "") for key in (
        "competition", "title", "source_booklet", "booklet_source"
    )).lower()
    if (
        re.search(r"\bimo\b", source)
        or "international mathematical olympiad" in source
        or re.search(r"\btst\b", source)
        or "team selection test" in source
        or "selection test" in source
    ):
        return 0
    if "olympiad" in source or "olympiad" in str(problem.get("competition") or "").lower():
        return 1
    return 2


def _mock_pick_percentile(candidates, percentile, rng):
    ordered = sorted(
        candidates,
        key=lambda item: (float(item.get("difficulty_score") or 0), str(item.get("problem_id") or "")),
    )
    if not ordered:
        raise ValueError("No problems are available for this topic.")
    center = round((len(ordered) - 1) * percentile)
    spread = max(1, round(len(ordered) * 0.06))
    low = max(0, center - spread)
    high = min(len(ordered), center + spread + 1)
    return rng.choice(ordered[low:high])


def build_mock_problem_plan(problem_rows, exam_days, rng=None):
    """Build a topic-balanced TST/IMO-style paper in ascending difficulty order."""
    if exam_days not in (1, 2):
        raise ValueError("A mock exam must contain one or two days.")
    picker = rng or secrets.SystemRandom()
    pools = {topic: [] for topic in MOCK_TOPICS}
    for source_row in problem_rows:
        problem = dict(source_row)
        topic = mock_problem_topic(
            problem.get("domain"), problem.get("problem_type"), problem.get("topics_json")
        )
        if topic:
            problem["_source_rank"] = mock_problem_source_rank(problem)
            pools[topic].append(problem)

    if any(not pools[topic] for topic in MOCK_TOPICS):
        missing = [topic for topic in MOCK_TOPICS if not pools[topic]]
        raise ValueError("The problem bank is missing these topic groups: " + ", ".join(missing))

    # Use IMO/TST records wherever they cover the required topic counts.
    if exam_days == 1:
        preferred = {
            topic: [item for item in pools[topic] if item["_source_rank"] == 0]
            for topic in MOCK_TOPICS
        }
        candidates = {
            topic: preferred[topic] if preferred[topic] else pools[topic]
            for topic in MOCK_TOPICS
        }
        percentiles = [0.15, 0.40, 0.65, 0.90]
        topic_order = list(MOCK_TOPICS)
        picker.shuffle(topic_order)
        chosen = [
            _mock_pick_percentile(candidates[topic], percentile, picker)
            for topic, percentile in zip(topic_order, percentiles)
        ]
        chosen.sort(key=lambda item: (float(item.get("difficulty_score") or 0), str(item.get("problem_id") or "")))
        return [{"day_number": 1, **{key: value for key, value in item.items() if not key.startswith("_")}} for item in chosen]

    duplicate_options = []
    for first_index, first_topic in enumerate(MOCK_TOPICS):
        for second_topic in MOCK_TOPICS[first_index + 1:]:
            if len(pools[first_topic]) >= 2 and len(pools[second_topic]) >= 2:
                first_imo = sum(item["_source_rank"] == 0 for item in pools[first_topic])
                second_imo = sum(item["_source_rank"] == 0 for item in pools[second_topic])
                duplicate_options.append((first_imo + second_imo, first_topic, second_topic))
    if not duplicate_options:
        raise ValueError("There are not enough distinct problems to build a two-day mock exam.")
    best_rank = max(option[0] for option in duplicate_options)
    best_pairs = [(first, second) for rank, first, second in duplicate_options if rank == best_rank]
    duplicate_topics = list(picker.choice(best_pairs))
    single_topics = [topic for topic in MOCK_TOPICS if topic not in duplicate_topics]

    picks_by_topic = {}
    for topic in duplicate_topics:
        preferred = [item for item in pools[topic] if item["_source_rank"] == 0]
        candidates = preferred if len(preferred) >= 2 else pools[topic]
        ordered = sorted(
            candidates,
            key=lambda item: (float(item.get("difficulty_score") or 0), str(item.get("problem_id") or "")),
        )
        first = _mock_pick_percentile(ordered, 0.35, picker)
        remaining = [item for item in ordered if item["problem_id"] != first["problem_id"]]
        second = _mock_pick_percentile(remaining, 0.65, picker)
        picks_by_topic[topic] = [first, second]

    for topic in single_topics:
        preferred = [item for item in pools[topic] if item["_source_rank"] == 0]
        candidates = preferred if preferred else pools[topic]
        picks_by_topic[topic] = [_mock_pick_percentile(candidates, 0.50, picker)]

    days = [
        [picks_by_topic[duplicate_topics[0]][0], picks_by_topic[duplicate_topics[1]][0],
         picks_by_topic[single_topics[0]][0]],
        [picks_by_topic[duplicate_topics[0]][1], picks_by_topic[duplicate_topics[1]][1],
         picks_by_topic[single_topics[1]][0]],
    ]
    result = []
    for day_number, day_problems in enumerate(days, start=1):
        day_problems.sort(
            key=lambda item: (float(item.get("difficulty_score") or 0), str(item.get("problem_id") or ""))
        )
        result.extend({
            "day_number": day_number,
            **{key: value for key, value in item.items() if not key.startswith("_")},
        } for item in day_problems)
    return result


def build_selected_mock_problem_plan(problem_rows, selected_ids, exam_days):
    """Build a mock paper from exactly the problem IDs chosen by the student."""
    if type(exam_days) is not int or exam_days not in (1, 2):
        raise ValueError("A mock exam must contain one or two days.")
    expected = 4 if exam_days == 1 else 6
    if not isinstance(selected_ids, list) or len(selected_ids) != expected:
        raise ValueError(f"Select exactly {expected} problems for this mock exam.")
    if any(not isinstance(problem_id, str) or not problem_id.strip() for problem_id in selected_ids):
        raise ValueError("Every selected problem must have a valid ID.")
    if len(set(selected_ids)) != expected:
        raise ValueError("A problem can only be selected once.")

    available = {str(dict(row).get("problem_id")): dict(row) for row in problem_rows}
    missing = [problem_id for problem_id in selected_ids if problem_id not in available]
    if missing:
        raise ValueError("One or more selected problems are no longer available.")
    plan = []
    for index, problem_id in enumerate(selected_ids):
        problem = available[problem_id]
        statement = problem.get("problem_text_en") or problem.get("problem_text_original") or ""
        if not str(statement).strip():
            raise ValueError("Every selected problem must have a statement.")
        plan.append({
            "day_number": 1 if exam_days == 1 or index < 3 else 2,
            **problem,
        })
    return plan


def mock_contest_score(problem_ids, results):
    """Sum the official-style 0–7 mark awarded to each problem."""
    if not isinstance(problem_ids, list) or not problem_ids:
        raise ValueError("A mock contest must contain at least one problem.")
    if not isinstance(results, dict) or set(results) != set(problem_ids):
        raise ValueError("Every mock contest problem must be assessed.")
    if any(type(results[problem_id]) is not int or not 0 <= results[problem_id] <= 7 for problem_id in problem_ids):
        raise ValueError("Each problem score must be a whole number from 0 to 7.")
    return sum(results[problem_id] for problem_id in problem_ids)


def refresh_mock_contest_state(db, contest_id):
    """Expire elapsed day sessions and close an exam after every day is submitted."""
    now = datetime.now(timezone.utc)
    days = db.execute(
        "SELECT day_number, status, deadline_at FROM mock_contest_days WHERE contest_id=? ORDER BY day_number",
        (contest_id,),
    ).fetchall()
    for day in days:
        if day["status"] == "in_progress" and day["deadline_at"]:
            if now >= datetime.fromisoformat(day["deadline_at"]):
                db.execute(
                    "UPDATE mock_contest_days SET status='expired', submitted_at=? "
                    "WHERE contest_id=? AND day_number=? AND status='in_progress'",
                    (now.isoformat(), contest_id, day["day_number"]),
                )
    days = db.execute(
        "SELECT day_number, status, started_at, deadline_at, submitted_at "
        "FROM mock_contest_days WHERE contest_id=? ORDER BY day_number",
        (contest_id,),
    ).fetchall()
    if days and all(day["status"] in {"submitted", "expired", "evaluated"} for day in days):
        db.execute(
            "UPDATE mock_contests SET status='submitted', submitted_at=COALESCE(submitted_at, ?) "
            "WHERE id=? AND status='in_progress'",
            (now.isoformat(), contest_id),
        )
    return [dict(day) for day in days]


def daily_streak_payload(db, user_id, today):
    rows = db.execute(
        """
        SELECT utc_date FROM daily_participation
        WHERE user_id=? AND status IN ('solved', 'attempted')
        ORDER BY utc_date DESC
        """,
        (user_id,),
    ).fetchall()
    dates = {row["utc_date"] for row in rows}
    current = datetime.strptime(today, "%Y-%m-%d").date()
    if current.isoformat() not in dates:
        current = current.fromordinal(current.toordinal() - 1)
    streak = 0
    while current.isoformat() in dates:
        streak += 1
        current = current.fromordinal(current.toordinal() - 1)
    longest = 0
    run = 0
    previous = None
    for value in sorted(dates):
        day = datetime.strptime(value, "%Y-%m-%d").date()
        run = run + 1 if previous and (day - previous).days == 1 else 1
        longest = max(longest, run)
        previous = day
    return {"current": streak, "longest": longest, "participation_days": len(dates)}


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def b64url(data):
    return base64.urlsafe_b64encode(data).decode("ascii").rstrip("=")


def make_session(user_id, session_version=0):
    payload = json.dumps(
        {
            "uid": int(user_id),
            "ver": int(session_version),
            "exp": int(time.time()) + SESSION_SECONDS,
        },
        separators=(",", ":"),
    ).encode("utf-8")
    body = b64url(payload)
    signature = b64url(hmac.new(SECRET, body.encode("ascii"), hashlib.sha256).digest())
    return body + "." + signature


def read_session(token):
    """Return verified session claims; old sessions default to version zero."""
    try:
        body, signature = token.split(".", 1)
        expected = b64url(hmac.new(SECRET, body.encode("ascii"), hashlib.sha256).digest())
        if not hmac.compare_digest(signature, expected):
            return None
        payload = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return {
            "uid": int(payload["uid"]),
            "ver": int(payload.get("ver", 0)),
        }
    except (ValueError, TypeError, KeyError, json.JSONDecodeError):
        return None


def email_api_configuration():
    """Return the Google Apps Script email relay configuration, or None."""
    endpoint = os.getenv("OI_GMAIL_SCRIPT_URL", "").strip()
    secret = os.getenv("OI_GMAIL_SCRIPT_SECRET", "").strip()
    parsed = urlparse(endpoint)
    valid_path = re.fullmatch(r"/macros/s/[^/]+/exec", parsed.path or "")
    if (
        parsed.scheme != "https"
        or parsed.hostname != "script.google.com"
        or not valid_path
        or len(secret) < 32
    ):
        return None
    return {"endpoint": endpoint, "secret": secret}


def account_token_hash(token):
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def issue_account_token(db, user_id, purpose, lifetime_seconds):
    token = secrets.token_urlsafe(32)
    now = int(time.time())
    db.execute(
        "UPDATE account_tokens SET used_at=? WHERE user_id=? AND purpose=? AND used_at IS NULL",
        (now, user_id, purpose),
    )
    db.execute(
        """
        INSERT INTO account_tokens(token_hash, user_id, purpose, created_at, expires_at)
        VALUES (?, ?, ?, ?, ?)
        """,
        (account_token_hash(token), user_id, purpose, now, now + lifetime_seconds),
    )
    return token


def token_requests_allowed(db, user_id, purpose, limit=3):
    cutoff = int(time.time()) - 3600
    row = db.execute(
        "SELECT COUNT(*) FROM account_tokens WHERE user_id=? AND purpose=? AND created_at>=?",
        (user_id, purpose, cutoff),
    ).fetchone()
    return int(row[0]) < limit


def send_account_email(recipient, display_name, purpose, token):
    """Send account email through a private Google Apps Script HTTPS relay."""
    config = email_api_configuration()
    if not config:
        raise RuntimeError("Gmail email delivery is not configured.")

    base_url = os.getenv(
        "OI_PUBLIC_URL", "https://olympiad-intelligence.vercel.app"
    ).strip().rstrip("/")
    if purpose == "verify_email":
        action = "verify"
        subject = "Verify your Olympiad Intelligence email"
        heading = "Verify your email address"
        intro = "Confirm your email address to activate your Olympiad Intelligence account."
        button = "Verify email"
        lifetime = "This link expires in 10 minutes and can only be used once."
    elif purpose == "reset_password":
        action = "reset"
        subject = "Reset your Olympiad Intelligence password"
        heading = "Reset your password"
        intro = "We received a request to reset the password for your Olympiad Intelligence account."
        button = "Choose a new password"
        lifetime = "This link expires in 10 minutes and can only be used once."
    else:
        raise ValueError("Unknown account email purpose.")

    link = f"{base_url}/?{action}={quote(token, safe='')}"
    safe_name = html_escape(display_name or "there")
    safe_link = html_escape(link, quote=True)
    html_content = f"""<!doctype html>
<html><body style="margin:0;padding:32px;background:#090d18;color:#f1f4ff;font-family:Arial,sans-serif">
  <div style="max-width:560px;margin:auto;padding:32px;border:1px solid #29334a;border-radius:18px;background:#111a2b">
    <p style="color:#b39aff;font-size:12px;letter-spacing:2px">OLYMPIAD INTELLIGENCE</p>
    <h1 style="font-size:24px">{heading}</h1>
    <p>Hello {safe_name},</p>
    <p style="color:#c3cce0;line-height:1.7">{intro}</p>
    <p style="margin:28px 0"><a href="{safe_link}" style="padding:13px 20px;border-radius:9px;background:#b39aff;color:#111528;text-decoration:none;font-weight:bold">{button}</a></p>
    <p style="color:#97a5bf;font-size:12px">{lifetime}</p>
    <p style="color:#97a5bf;font-size:12px">If you did not request this, you can ignore this message.</p>
  </div>
</body></html>"""
    text_content = (
        f"Hello {display_name or 'there'},\n\n{intro}\n\n{link}\n\n{lifetime}\n"
        "If you did not request this, you can ignore this message.\n\n"
        "Olympiad Intelligence"
    )
    payload = {
        "secret": config["secret"],
        "to": recipient,
        "subject": subject,
        "text": text_content,
        "html": html_content,
    }
    request = Request(
        config["endpoint"],
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        method="POST",
    )

    try:
        with urlopen(request, timeout=25) as response:
            status = int(response.status)
            response_body = response.read(16 * 1024)
        if not 200 <= status < 300:
            raise RuntimeError(f"Gmail email relay failed (HTTP {status}).")
        result = json.loads(response_body.decode("utf-8"))
        if not isinstance(result, dict) or result.get("ok") is not True:
            error = result.get("error", "Email relay did not confirm delivery.") if isinstance(result, dict) else "Invalid email relay response."
            raise RuntimeError(str(error)[:200])
    except HTTPError as error:
        raise RuntimeError(f"Gmail email relay rejected the request (HTTP {error.code}).") from None
    except URLError as error:
        raise RuntimeError("Could not connect to the Gmail email relay over HTTPS.") from error
    except (TimeoutError, OSError) as error:
        raise RuntimeError("The Gmail email relay connection failed.") from error
    except (UnicodeDecodeError, json.JSONDecodeError) as error:
        raise RuntimeError("Gmail email relay returned an invalid response.") from error


def google_client_id():
    """Return the public Google OAuth web client ID configured for this API."""
    value = os.getenv("OI_GOOGLE_CLIENT_ID", "").strip()
    return value if value and len(value) <= 255 else None


def verify_google_id_token(credential, client_id):
    """Verify a Google Identity Services ID token against this app's client ID."""
    try:
        from google.auth.transport.requests import Request as GoogleRequest
        from google.oauth2 import id_token
    except ImportError as error:
        raise RuntimeError("Google sign-in dependencies are not installed.") from error

    try:
        identity = id_token.verify_oauth2_token(
            credential,
            GoogleRequest(),
            client_id,
            clock_skew_in_seconds=10,
        )
    except ValueError as error:
        raise ValueError("Google could not verify this sign-in. Please try again.") from error
    except Exception as error:
        raise RuntimeError("Could not reach Google's identity service. Please try again.") from error

    if identity.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
        raise ValueError("Google returned an invalid identity issuer.")
    if identity.get("aud") != client_id:
        raise ValueError("Google returned an identity for a different application.")
    return identity


def google_email_is_authoritative(email, hosted_domain=None):
    """Only auto-verify Google identities for Gmail or verified Workspace accounts."""
    normalized = str(email or "").strip().lower()
    if normalized.endswith("@gmail.com"):
        return True
    domain = normalized.rsplit("@", 1)[-1] if "@" in normalized else ""
    hosted = str(hosted_domain or "").strip().lower()
    return bool(domain and hosted)


def resolve_google_account(identity):
    """Create or safely link a local account for a verified Google identity."""
    email = str(identity.get("email", "")).strip().lower()
    subject = str(identity.get("sub", "")).strip()
    hosted_domain = identity.get("hd")
    email_verified = identity.get("email_verified")
    if email_verified is not True and str(email_verified).lower() != "true":
        raise ValueError("Google has not verified this email address.")
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email) or len(email) > 254:
        raise ValueError("Google returned an invalid email address.")
    if not subject or len(subject) > 255:
        raise ValueError("Google returned an invalid account identifier.")
    if not google_email_is_authoritative(email, hosted_domain):
        raise ValueError(
            "Automatic verification is supported for Gmail and Google Workspace accounts. "
            "Use regular sign-up to verify other email providers."
        )

    display_name = str(identity.get("name") or "").strip()[:60]
    if len(display_name) < 2:
        display_name = email.split("@", 1)[0][:60] or "Student"

    now = int(time.time())
    with connect() as db:
        user = db.execute(
            "SELECT id, email, display_name, google_sub, session_version "
            "FROM users WHERE google_sub=?",
            (subject,),
        ).fetchone()

        if user:
            collision = db.execute(
                "SELECT id FROM users WHERE email=?",
                (email,),
            ).fetchone()
            if collision and int(collision["id"]) != int(user["id"]):
                raise ValueError(
                    "This Google email is already attached to a different Olympiad Intelligence account."
                )
            if user["email"].lower() != email:
                db.execute(
                    "UPDATE users SET email=?, email_verified=1 WHERE id=?",
                    (email, user["id"]),
                )
            user_id = int(user["id"])
        else:
            user = db.execute(
                "SELECT id, email, display_name, google_sub, session_version "
                "FROM users WHERE email=?",
                (email,),
            ).fetchone()

            if user:
                linked_subject = user["google_sub"]
                if linked_subject and linked_subject != subject:
                    raise ValueError(
                        "This email is already linked to another Google account."
                    )
                user_id = int(user["id"])
                db.execute(
                    "UPDATE users SET google_sub=?, email_verified=1 WHERE id=?",
                    (subject, user_id),
                )
                db.execute(
                    "UPDATE account_tokens SET used_at=? "
                    "WHERE user_id=? AND purpose='verify_email' AND used_at IS NULL",
                    (now, user_id),
                )
            else:
                salt = secrets.token_bytes(16)
                unusable_password = secrets.token_urlsafe(48)
                digest = password_digest(unusable_password, salt)
                cursor = db.execute(
                    """
                    INSERT INTO users(
                        email, display_name, password_salt, password_hash,
                        created_at, email_verified, google_sub
                    ) VALUES (?, ?, ?, ?, ?, 1, ?)
                    """,
                    (email, display_name, salt, digest, now_iso(), subject),
                )
                user_id = int(cursor.lastrowid)
                record_activity(db, user_id, "account.created", {"provider": "google"})
                db.executemany(
                    "INSERT INTO skill_ratings(user_id, skill_key, rating) VALUES (?, ?, 55)",
                    [(user_id, skill) for skill in SKILL_KEYS],
                )

        account = db.execute(
            "SELECT id, email, display_name, session_version FROM users WHERE id=?",
            (user_id,),
        ).fetchone()

    return {
        "id": int(account["id"]),
        "email": account["email"],
        "display_name": account["display_name"],
        "session_version": int(account["session_version"]),
    }


def password_digest(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 310_000)


def rating_tier(rating):
    if rating >= 95:
        return "ICON"
    if rating >= 90:
        return "ELITE"
    if rating >= 85:
        return "SPECIAL"
    if rating >= 80:
        return "RARE"
    if rating >= 70:
        return "SILVER"
    return "BRONZE"


def skill_for_domain(domain, problem_type=None):
    value = str(domain or "").lower()
    if "geometry" in value:
        return "geometry"
    if "number" in value:
        return "number_theory"
    if "discrete" in value or "combinator" in value:
        return "discrete_mathematics"
    if "algebra" in value:
        return "algebra"
    if "proof" in str(problem_type or "").lower():
        return "proof"
    return "reasoning"


def image_urls_from_json(value):
    """Convert stored dataset filenames to same-origin, cacheable image URLs."""
    try:
        names = json.loads(value or "[]") if isinstance(value, str) else value
    except (TypeError, json.JSONDecodeError):
        names = []
    if not isinstance(names, list):
        return []
    result = []
    for item in names:
        name = str(item or "")
        if re.fullmatch(r"[A-Za-z0-9_-]{1,90}\.png", name):
            result.append("/api/images/" + quote(name))
    return result


def is_trusted_external_problem_image_url(raw_url):
    """Return whether a URL is an HTTPS Hugging Face image endpoint."""
    try:
        value = str(raw_url or "")
        parsed = urlparse(value)
        host = (parsed.hostname or "").lower()
        allowed_host = (
            host == "huggingface.co" or host.endswith(".huggingface.co")
            or host == "hf.co" or host.endswith(".hf.co")
        )
        return bool(
            len(value) <= 4096
            and parsed.scheme == "https"
            and allowed_host
            and not parsed.username
            and not parsed.password
            and parsed.port is None
        )
    except (TypeError, ValueError):
        return False


class _TrustedImageRedirectHandler(HTTPRedirectHandler):
    """Reject redirect targets before urllib makes a request to them."""

    def redirect_request(self, request, response, code, message, headers, new_url):
        if not is_trusted_external_problem_image_url(new_url):
            return None
        return super().redirect_request(request, response, code, message, headers, new_url)


def fetch_trusted_external_problem_image(raw_url):
    """Fetch a bounded raster image from Hugging Face without following unsafe redirects."""
    if not is_trusted_external_problem_image_url(raw_url):
        return None
    try:
        request = Request(str(raw_url), headers={
            "Accept": "image/avif,image/webp,image/png,image/jpeg,*/*;q=0.5",
            "User-Agent": "OlympiadIntelligence/1.0",
        })
        opener = build_opener(_TrustedImageRedirectHandler())
        with opener.open(request, timeout=15) as response:
            if not is_trusted_external_problem_image_url(response.geturl()):
                return None
            content_length = response.headers.get("Content-Length") if hasattr(response, "headers") else None
            if content_length:
                try:
                    if int(content_length) > MAX_EXTERNAL_IMAGE_BYTES:
                        return None
                except ValueError:
                    return None
            content = response.read(MAX_EXTERNAL_IMAGE_BYTES + 1)
        if not content or len(content) > MAX_EXTERNAL_IMAGE_BYTES:
            return None
        if content.startswith(b"\x89PNG\r\n\x1a\n"):
            mime = "image/png"
        elif content.startswith(b"\xff\xd8\xff"):
            mime = "image/jpeg"
        elif content.startswith(b"RIFF") and content[8:12] == b"WEBP":
            mime = "image/webp"
        elif content.startswith((b"GIF87a", b"GIF89a")):
            mime = "image/gif"
        else:
            return None
        return content, mime
    except (HTTPError, URLError, TimeoutError, OSError, ValueError, TypeError):
        return None


def safe_problem(row, user_id, db, last_result=None):
    try:
        topics = json.loads(row["topics_json"] or "[]")
    except (TypeError, json.JSONDecodeError):
        topics = []
    try:
        image_names = json.loads(row["images_json"] or "[]")
    except (TypeError, json.JSONDecodeError):
        image_names = []
    statement = row["problem_text_en"] or row["problem_text_original"] or ""
    statement = re.sub(r"!\\[[^\\]]*\\]\\(attached_image_\\d+\.png\\)", "", statement).strip()
    is_english = bool(row["problem_text_en"])
    try:
        difficulty_components = json.loads(row["difficulty_components_json"] or "{}")
    except (TypeError, json.JSONDecodeError):
        difficulty_components = {}
    stored_difficulty = row["difficulty_score"]
    return {
        "id": row["problem_id"],
        "problem_id": row["problem_id"],
        "title": row["title"] or "Olympiad problem",
        "competition": row["competition"],
        "country": row["country"],
        "language": row["language"],
        "domain": row["domain"] or "Mathematics",
        "target_domain": row["domain"] or "Mathematics",
        "problem_type": row["problem_type"] or "Olympiad problem",
        "problem_text": statement,
        "problem_markdown": statement,
        "difficulty_score": round(float(stored_difficulty if stored_difficulty is not None else 50.0), 1),
        "difficulty_source": row["difficulty_source"],
        "difficulty_confidence": round(float(row["difficulty_confidence"] or 0.0), 2),
        "difficulty_components": difficulty_components,
        "aops_match_status": row["aops_match_status"],
        "aops_reference_url": row["aops_reference_url"],
        "difficulty_fit": None,
        "student_skill": None,
        "adaptive_score": None,
        "translation_status": row["translation_status"],
        "display_language": "English" if is_english else row["language"],
        "is_machine_translated": row["translation_status"] == "machine_translated_review_needed",
        "images": image_urls_from_json(image_names),
        "topics": topics,
        "last_result": last_result,
        "final_answer": row["final_answer"],
        "source": "MathNet",
        "source_booklet": row["source_booklet"],
        "booklet_source": row["booklet_source"],
    }


def profile_payload(user_id, db):
    user = db.execute(
        """
        SELECT id, email, display_name, created_at, bio, avatar_data,
               show_solved_on_card, location_sharing_enabled
        FROM users WHERE id=?
        """,
        (user_id,),
    ).fetchone()
    if not user:
        return None

    ratings = {key: 55.0 for key in SKILL_KEYS}
    attempts_by_skill = {key: 0 for key in SKILL_KEYS}
    for row in db.execute(
        "SELECT skill_key, rating, attempts FROM skill_ratings WHERE user_id=?",
        (user_id,),
    ):
        if row["skill_key"] in ratings:
            ratings[row["skill_key"]] = float(row["rating"])
            attempts_by_skill[row["skill_key"]] = int(row["attempts"])

    total = db.execute(
        "SELECT COUNT(*) AS attempts, SUM(CASE WHEN result='solved' THEN 1 ELSE 0 END) AS solved "
        "FROM attempts WHERE user_id=?",
        (user_id,),
    ).fetchone()
    overall = round(sum(ratings.values()) / len(SKILL_KEYS))
    measured = [key for key in SKILL_KEYS if attempts_by_skill[key] > 0]
    strongest = sorted(measured, key=lambda key: ratings[key], reverse=True)[:3]
    weakest = sorted(measured, key=lambda key: ratings[key])[:4]
    unknown = [key for key in SKILL_KEYS if attempts_by_skill[key] == 0]

    return {
        "student_id": str(user["id"]),
        "student_name": user["display_name"],
        "email": user["email"],
        "bio": user["bio"] or "",
        "avatar_data": user["avatar_data"],
        "show_solved_on_card": bool(user["show_solved_on_card"]),
        "location_sharing_enabled": bool(user["location_sharing_enabled"]),
        "created_at": user["created_at"],
        "is_demo": False,
        "overall_rating": overall,
        "tier": rating_tier(overall),
        "problems_attempted": int(total["attempts"] or 0),
        "problems_solved": int(total["solved"] or 0),
        "achievement": "Build your record one problem at a time",
        "strongest_skills": strongest,
        "high_priority_weaknesses": weakest[:2],
        "medium_priority_weaknesses": weakest[2:],
        "unknown_skills": unknown,
        "skill_ratings": {key: round(value) for key, value in ratings.items()},
        "skill_attempts": attempts_by_skill,
    }


def record_activity(db, user_id, event_type, details=None):
    """Store a minimal product event without secrets, IPs, or device fingerprints."""
    if not user_id or not re.fullmatch(r"[a-z][a-z0-9_.-]{1,79}", str(event_type or "")):
        return
    safe_details = details if isinstance(details, dict) else {}
    encoded = json.dumps(safe_details, ensure_ascii=False, separators=(",", ":"))
    if len(encoded) > 2000:
        encoded = "{}"
    db.execute(
        "INSERT INTO activity_events(user_id, event_type, details_json, created_at) VALUES (?, ?, ?, ?)",
        (int(user_id), str(event_type), encoded, now_iso()),
    )


def record_admin_audit(db, admin_user_id, action, target_type=None, target_id=None, details=None):
    safe_details = details if isinstance(details, dict) else {}
    encoded = json.dumps(safe_details, ensure_ascii=False, separators=(",", ":"))
    if len(encoded) > 2000:
        encoded = "{}"
    db.execute(
        """
        INSERT INTO admin_audit_log(
            admin_user_id, action, target_type, target_id, details_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?)
        """,
        (int(admin_user_id), str(action)[:100], str(target_type)[:60] if target_type else None,
         str(target_id)[:120] if target_id is not None else None, encoded, now_iso()),
    )


def normalize_problem_set_fields(payload):
    """Validate and normalize a private problem-set name and description."""
    raw_name = payload.get("name")
    if not isinstance(raw_name, str):
        raise ValueError("A problem set name is required.")
    name = " ".join(raw_name.split())
    if len(name) < 3 or len(name) > 80:
        raise ValueError("Problem set name must be between 3 and 80 characters.")
    if any(ord(character) < 32 for character in name):
        raise ValueError("Problem set name contains unsupported characters.")

    raw_description = payload.get("description", "")
    if raw_description is None:
        raw_description = ""
    if not isinstance(raw_description, str):
        raise ValueError("Description must be text.")
    description = raw_description.strip()
    if len(description) > 280:
        raise ValueError("Description must be 280 characters or fewer.")
    return name, description


def community_difficulty_bounds(value):
    """Return an inclusive difficulty band used by public collection filters."""
    bands = {
        "easy": (0.0, 39.999999),
        "intermediate": (40.0, 69.999999),
        "advanced": (70.0, 100.0),
    }
    normalized = str(value or "").strip().lower()
    if not normalized:
        return None
    if normalized not in bands:
        raise ValueError("Choose a valid difficulty filter.")
    return bands[normalized]


def collection_publish_restriction(db, user_id):
    row = db.execute(
        "SELECT restricted_until FROM collection_publish_restrictions WHERE user_id=?",
        (user_id,),
    ).fetchone()
    if not row:
        return None
    try:
        restricted_until = datetime.fromisoformat(row["restricted_until"])
    except (TypeError, ValueError):
        return None
    if restricted_until.tzinfo is None:
        restricted_until = restricted_until.replace(tzinfo=timezone.utc)
    return restricted_until.isoformat() if restricted_until > datetime.now(timezone.utc) else None


def record_collection_moderation_strike(db, user_id, collection_id, action, admin_user_id, report_id=None):
    """Record an upheld moderation action and temporarily block repeated abusers."""
    if action not in {"hidden", "deleted"}:
        raise ValueError("Invalid moderation action.")
    created_at = now_iso()
    db.execute(
        """
        INSERT INTO collection_moderation_events(user_id, collection_id, action, admin_user_id, created_at, report_id)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (user_id, collection_id, action, admin_user_id, created_at, report_id),
    )
    cutoff = (datetime.now(timezone.utc) - timedelta(days=180)).isoformat()
    strikes = db.execute(
        "SELECT COUNT(*) FROM collection_moderation_events WHERE user_id=? AND created_at>=? AND reversed_at IS NULL",
        (user_id, cutoff),
    ).fetchone()[0]
    restricted_until = None
    if strikes >= 3:
        restricted_until = (datetime.now(timezone.utc) + timedelta(days=30)).isoformat()
        db.execute(
            """
            INSERT INTO collection_publish_restrictions(user_id, restricted_until, strike_count, reason, updated_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET
                restricted_until=excluded.restricted_until,
                strike_count=excluded.strike_count,
                reason=excluded.reason,
                updated_at=excluded.updated_at
            """,
            (user_id, restricted_until, strikes, "Repeated community collection policy violations", created_at),
        )
    return {"strikes": int(strikes), "restricted_until": restricted_until}


def public_collection_topics(rows):
    topics = set()
    for row in rows:
        domain = str(row.get("domain") or "").strip()
        if domain:
            topics.add(domain.replace("_", " ").title())
        try:
            parsed = json.loads(row.get("topics_json") or "[]")
        except (TypeError, json.JSONDecodeError):
            parsed = []
        if isinstance(parsed, list):
            topics.update(str(item).strip() for item in parsed if isinstance(item, str) and item.strip())
    return sorted(topics, key=str.casefold)[:20]


class PlatformHandler(BaseHTTPRequestHandler):
    server_version = "OlympiadIntelligence/1.0"

    def send_json(self, status, payload, extra_headers=None):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "same-origin")
        origin = self.headers.get("Origin", "").rstrip("/")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        for key, value in (extra_headers or {}).items():
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(body)

    def send_cookie(self, token, clear=False):
        secure = "; Secure" if os.getenv("OI_COOKIE_SECURE", "0") == "1" else ""
        if clear:
            value = f"{SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0{secure}"
        else:
            value = (
                f"{SESSION_COOKIE}={token}; Path=/; HttpOnly; SameSite=Lax; "
                f"Max-Age={SESSION_SECONDS}{secure}"
            )
        return {"Set-Cookie": value}

    def read_body(self, max_bytes=MAX_BODY_BYTES):
        content_type = self.headers.get("Content-Type", "").split(";")[0].strip().lower()
        if content_type != "application/json":
            raise ValueError("Content-Type must be application/json")
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError as error:
            raise ValueError("Invalid content length") from error
        if length <= 0 or length > max_bytes:
            raise ValueError("Request body is empty or too large")
        try:
            data = json.loads(self.rfile.read(length).decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as error:
            raise ValueError("Invalid JSON body") from error
        if not isinstance(data, dict):
            raise ValueError("Expected a JSON object")
        return data

    def user_id(self):
        cookie = SimpleCookie()
        try:
            cookie.load(self.headers.get("Cookie", ""))
            morsel = cookie.get(SESSION_COOKIE)
            claims = read_session(morsel.value) if morsel else None
            if not claims:
                return None
            with connect() as db:
                user = db.execute(
                    "SELECT email_verified, session_version FROM users WHERE id=?",
                    (claims["uid"],),
                ).fetchone()
            if not user:
                return None
            if not int(user["email_verified"]) or int(user["session_version"]) != claims["ver"]:
                return None
            return claims["uid"]
        except Exception:
            return None

    def require_user(self):
        user_id = self.user_id()
        if not user_id:
            self.send_json(401, {"ok": False, "error": "Please sign in to continue."})
            return None
        return user_id

    def user_is_admin(self, user_id):
        with connect() as db:
            user = db.execute("SELECT email FROM users WHERE id=?", (user_id,)).fetchone()
        return bool(user and is_admin_email(user["email"]))

    def require_admin(self):
        user_id = self.require_user()
        if user_id is None:
            return None
        if not self.user_is_admin(user_id):
            self.send_json(403, {"ok": False, "error": "Administrator access is required."})
            return None
        return user_id

    def send_csv(self, filename, headings, rows):
        def safe_cell(value):
            if isinstance(value, str) and value.lstrip().startswith(("=", "+", "-", "@")):
                return "'" + value
            return value

        buffer = io.StringIO()
        writer = csv.writer(buffer)
        writer.writerow(headings)
        for row in rows:
            writer.writerow([safe_cell(value) for value in row])
        body = buffer.getvalue().encode("utf-8-sig")
        self.send_response(200)
        self.send_header("Content-Type", "text/csv; charset=utf-8")
        self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "private, no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def origin_allowed(self):
        origin = self.headers.get("Origin", "").rstrip("/")
        return not origin or origin in ALLOWED_ORIGINS

    def do_OPTIONS(self):
        if not self.origin_allowed():
            self.send_json(403, {"ok": False, "error": "Origin not allowed"})
            return
        self.send_response(204)
        origin = self.headers.get("Origin", "").rstrip("/")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Credentials", "true")
        self.send_header("Access-Control-Max-Age", "600")
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        if handle_moderation_get(self, path, parsed.query):
            return
        if path == "/api/overview":
            handle_overview_get(self, parsed.query)
            return
        if path == "/api/training-roadmaps":
            handle_training_roadmap_get(self, parsed.query)
            return
        if handle_notebook_get(self, path):
            return
        if path == "/api/health":
            with connect() as db:
                count = db.execute("SELECT COUNT(*) FROM problems").fetchone()[0]
            self.send_json(200, {"ok": True, "problems": count, "database": str(DB_PATH.name)})
            return

        if path == "/api/admin/weekly-challenge/submissions":
            admin_id = self.require_admin()
            if admin_id is None:
                return
            query = parse_qs(parsed.query)
            week_start = str((query.get("week_start") or [""])[0])
            if not week_start:
                week_start, _ = weekly_period()
            try:
                datetime.strptime(week_start, "%Y-%m-%d")
            except ValueError:
                self.send_json(400, {"ok": False, "error": "A valid week start date is required."})
                return
            with connect() as db:
                rows = db.execute(
                    """
                    SELECT s.id, s.user_id, u.display_name, s.solution_text, s.images_json,
                           s.score, s.verification_status, s.leaderboard_opt_in,
                           s.submitted_at, s.assessed_at
                    FROM weekly_submissions s
                    JOIN users u ON u.id=s.user_id
                    WHERE s.week_start=?
                    ORDER BY s.submitted_at ASC
                    """,
                    (week_start,),
                ).fetchall()
                submissions = [
                    {**dict(row), "images": json.loads(row["images_json"] or "[]")}
                    for row in rows
                ]
            self.send_json(200, {"ok": True, "week_start": week_start, "submissions": submissions})
            return

        if path == "/api/community-collections":
            params = parse_qs(parsed.query)
            query = str((params.get("q") or [""])[0]).strip()[:120]
            topic = str((params.get("topic") or [""])[0]).strip()[:80]
            competition = str((params.get("competition") or [""])[0]).strip()[:100]
            difficulty = str((params.get("difficulty") or [""])[0]).strip().lower()
            sort = str((params.get("sort") or ["popular"])[0]).strip().lower()
            if sort not in {"popular", "recent"}:
                sort = "popular"
            try:
                difficulty_bounds = community_difficulty_bounds(difficulty)
                page = max(1, min(100000, int((params.get("page") or ["1"])[0])))
                per_page = max(1, min(50, int((params.get("per_page") or ["24"])[0])))
            except ValueError:
                self.send_json(400, {"ok": False, "error": "Invalid collection filters or pagination."})
                return

            user_id = self.user_id()
            clauses = ["s.visibility='public'", "s.moderation_status='active'"]
            values = []
            if query:
                pattern = "%" + query + "%"
                clauses.append(
                    "(s.name LIKE ? OR s.description LIKE ? OR u.display_name LIKE ? OR EXISTS ("
                    "SELECT 1 FROM problem_set_items qi JOIN problems qp ON qp.problem_id=qi.problem_id "
                    "WHERE qi.set_id=s.id AND (qp.title LIKE ? OR qp.competition LIKE ? OR qp.domain LIKE ?)))"
                )
                values.extend([pattern] * 6)
            if topic:
                pattern = "%" + topic + "%"
                clauses.append(
                    "EXISTS (SELECT 1 FROM problem_set_items ti JOIN problems tp ON tp.problem_id=ti.problem_id "
                    "WHERE ti.set_id=s.id AND (tp.domain LIKE ? OR tp.topics_json LIKE ?))"
                )
                values.extend([pattern, pattern])
            if competition:
                clauses.append(
                    "EXISTS (SELECT 1 FROM problem_set_items ci JOIN problems cp ON cp.problem_id=ci.problem_id "
                    "WHERE ci.set_id=s.id AND cp.competition LIKE ?)"
                )
                values.append("%" + competition + "%")
            if difficulty_bounds:
                clauses.append(
                    "EXISTS (SELECT 1 FROM problem_set_items di JOIN problems dp ON dp.problem_id=di.problem_id "
                    "WHERE di.set_id=s.id AND dp.difficulty_score>=? AND dp.difficulty_score<=?)"
                )
                values.extend(difficulty_bounds)

            where = " WHERE " + " AND ".join(clauses)
            order = "likes_count DESC, s.published_at DESC, s.id DESC" if sort == "popular" else "s.published_at DESC, s.id DESC"
            with connect() as db:
                total = db.execute(
                    "SELECT COUNT(*) FROM problem_sets s JOIN users u ON u.id=s.user_id" + where,
                    values,
                ).fetchone()[0]
                rows = db.execute(
                    """
                    SELECT s.id, s.name, s.description, u.display_name AS creator_name,
                           s.published_at, COUNT(DISTINCT i.id) AS problem_count,
                           COUNT(DISTINCT l.user_id) AS likes_count,
                           AVG(p.difficulty_score) AS average_difficulty,
                           GROUP_CONCAT(DISTINCT p.domain) AS domains,
                           MAX(CASE WHEN l.user_id=? THEN 1 ELSE 0 END) AS liked_by_me
                    FROM problem_sets s
                    JOIN users u ON u.id=s.user_id
                    LEFT JOIN problem_set_items i ON i.set_id=s.id
                    LEFT JOIN problems p ON p.problem_id=i.problem_id
                    LEFT JOIN problem_set_likes l ON l.set_id=s.id
                    """ + where + """
                    GROUP BY s.id
                    ORDER BY """ + order + """
                    LIMIT ? OFFSET ?
                    """,
                    [user_id, *values, per_page, (page - 1) * per_page],
                ).fetchall()
                collections = []
                for row in rows:
                    item = dict(row)
                    item["topics"] = sorted({
                        value.replace("_", " ").title()
                        for value in str(item.pop("domains") or "").split(",")
                        if value.strip()
                    }, key=str.casefold)
                    item["liked_by_me"] = bool(item["liked_by_me"])
                    item["average_difficulty"] = round(float(item["average_difficulty"] or 0), 1)
                    collections.append(item)
            self.send_json(200, {
                "ok": True, "collections": collections, "total": int(total),
                "page": page, "per_page": per_page,
                "pages": max(1, (total + per_page - 1) // per_page),
            })
            return

        if path.startswith("/api/community-collections/"):
            parts = path.strip("/").split("/")
            if len(parts) == 3 and parts[2].isdigit():
                collection_id = int(parts[2])
                user_id = self.user_id()
                with connect() as db:
                    collection = db.execute(
                        """
                        SELECT s.id, s.name, s.description, s.published_at,
                               u.display_name AS creator_name,
                               COUNT(DISTINCT i.id) AS problem_count,
                               COUNT(DISTINCT l.user_id) AS likes_count,
                               AVG(p.difficulty_score) AS average_difficulty,
                               MAX(CASE WHEN l.user_id=? THEN 1 ELSE 0 END) AS liked_by_me
                        FROM problem_sets s
                        JOIN users u ON u.id=s.user_id
                        LEFT JOIN problem_set_items i ON i.set_id=s.id
                        LEFT JOIN problems p ON p.problem_id=i.problem_id
                        LEFT JOIN problem_set_likes l ON l.set_id=s.id
                        WHERE s.id=? AND s.visibility='public' AND s.moderation_status='active'
                        GROUP BY s.id
                        """,
                        (user_id, collection_id),
                    ).fetchone()
                    if not collection:
                        self.send_json(404, {"ok": False, "error": "Public collection not found."})
                        return
                    items = db.execute(
                        """
                        SELECT i.problem_id, i.position, p.title, p.competition, p.domain,
                               p.topics_json, p.difficulty_score
                        FROM problem_set_items i
                        JOIN problems p ON p.problem_id=i.problem_id
                        WHERE i.set_id=?
                        ORDER BY i.position, i.id
                        """,
                        (collection_id,),
                    ).fetchall()
                item_rows = [dict(item) for item in items]
                detail = dict(collection)
                detail["liked_by_me"] = bool(detail["liked_by_me"])
                detail["average_difficulty"] = round(float(detail["average_difficulty"] or 0), 1)
                detail["topics"] = public_collection_topics(item_rows)
                detail["items"] = [
                    {key: value for key, value in item.items() if key != "topics_json"}
                    for item in item_rows
                ]
                self.send_json(200, {"ok": True, "collection": detail})
                return
            self.send_json(404, {"ok": False, "error": "Public collection not found."})
            return

        if path == "/api/admin/community-collection-reports":
            admin_id = self.require_admin()
            if admin_id is None:
                return
            status = str((parse_qs(parsed.query).get("status") or ["all"])[0]).strip().upper()
            if status not in {"ALL", "PENDING", "IN_REVIEW", "RESOLVED", "REJECTED"}:
                self.send_json(400, {"ok": False, "error": "Invalid moderation status."})
                return
            with connect() as db:
                rows = db.execute(
                    """
                    SELECT r.id AS report_id, r.collection_id, r.collection_name,
                           r.collection_owner_user_id, r.reason, r.details, r.status,
                           r.admin_note, r.action, r.created_at, r.reviewed_at,
                           reporter.display_name AS reporter_name, reporter.email AS reporter_email,
                           owner.display_name AS owner_name, owner.email AS owner_email
                    FROM problem_collection_reports r
                    LEFT JOIN users reporter ON reporter.id=r.reporter_user_id
                    LEFT JOIN users owner ON owner.id=r.collection_owner_user_id
                    WHERE (?='ALL' OR r.status=?)
                    ORDER BY r.created_at DESC, r.id DESC
                    LIMIT 100
                    """,
                    (status, status),
                ).fetchall()
                status_counts = {
                    key: db.execute(
                        "SELECT COUNT(*) FROM problem_collection_reports WHERE status=?",
                        (key,),
                    ).fetchone()[0]
                    for key in ("PENDING", "IN_REVIEW", "RESOLVED", "REJECTED")
                }
                reports = [dict(row) for row in rows]
            self.send_json(200, {
                "ok": True, "reports": reports, "status_counts": status_counts,
            })
            return

        if path == "/api/problem-sets":
            user_id = self.require_user()
            if user_id is None:
                return
            with connect() as db:
                rows = db.execute(
                    """
                    SELECT s.id, s.name, s.description, s.created_at, s.updated_at,
                           s.visibility, s.published_at, COUNT(i.id) AS items_count
                    FROM problem_sets s
                    LEFT JOIN problem_set_items i ON i.set_id=s.id
                    WHERE s.user_id=?
                    GROUP BY s.id
                    ORDER BY s.updated_at DESC, s.id DESC
                    """,
                    (user_id,),
                ).fetchall()
                sets = [dict(row) for row in rows]
            self.send_json(200, {"ok": True, "sets": sets})
            return

        if path == "/api/problem-sets/search":
            user_id = self.require_user()
            if user_id is None:
                return
            params = parse_qs(parsed.query)
            query = str((params.get("q") or [""])[0]).strip()[:120]
            with connect() as db:
                if query:
                    pattern = "%" + query + "%"
                    rows = db.execute(
                        """
                        SELECT problem_id, title, competition, domain, difficulty_score
                        FROM problems
                        WHERE COALESCE(problem_text_en, problem_text_original, '') <> ''
                          AND (title LIKE ? OR competition LIKE ? OR domain LIKE ?
                               OR problem_id LIKE ?)
                        ORDER BY CASE WHEN title LIKE ? THEN 0 ELSE 1 END,
                                 title COLLATE NOCASE, problem_id
                        LIMIT 15
                        """,
                        (pattern, pattern, pattern, pattern, pattern),
                    ).fetchall()
                else:
                    rows = db.execute(
                        """
                        SELECT problem_id, title, competition, domain, difficulty_score
                        FROM problems
                        WHERE COALESCE(problem_text_en, problem_text_original, '') <> ''
                        ORDER BY imported_at DESC, problem_id
                        LIMIT 15
                        """
                    ).fetchall()
            self.send_json(200, {"ok": True, "problems": [dict(row) for row in rows]})
            return

        if path.startswith("/api/problem-sets/"):
            user_id = self.require_user()
            if user_id is None:
                return
            parts = path.strip("/").split("/")
            if len(parts) == 3 and parts[2].isdigit():
                set_id = int(parts[2])
                with connect() as db:
                    problem_set = db.execute(
                        """
                        SELECT id, name, description, created_at, updated_at, visibility, published_at
                        FROM problem_sets WHERE id=? AND user_id=?
                        """,
                        (set_id, user_id),
                    ).fetchone()
                    if not problem_set:
                        self.send_json(404, {"ok": False, "error": "Problem set not found."})
                        return
                    items = db.execute(
                        """
                        SELECT i.problem_id, i.position, p.title, p.competition, p.domain,
                               p.difficulty_score, p.problem_text_en, p.problem_text_original,
                               p.images_json, p.source_booklet, p.booklet_source
                        FROM problem_set_items i
                        JOIN problems p ON p.problem_id=i.problem_id
                        WHERE i.set_id=?
                        ORDER BY i.position, i.id
                        """,
                        (set_id,),
                    ).fetchall()
                detailed_items = []
                for item in items:
                    entry = dict(item)
                    english_statement = entry.pop("problem_text_en", None)
                    original_statement = entry.pop("problem_text_original", None)
                    entry["problem_text"] = english_statement or original_statement or ""
                    entry["images"] = image_urls_from_json(entry.pop("images_json", "[]"))
                    booklet = entry.pop("source_booklet", None) or entry.pop("booklet_source", None)
                    entry.pop("booklet_source", None)
                    entry["source_booklet"] = booklet
                    detailed_items.append(entry)
                self.send_json(200, {
                    "ok": True, "set": dict(problem_set),
                    "items": detailed_items,
                })
                return
            self.send_json(404, {"ok": False, "error": "Problem set not found."})
            return

        if path == "/api/mock-contests/problem-options":
            user_id = self.require_user()
            if user_id is None:
                return
            params = parse_qs(parsed.query)
            query = str((params.get("q") or [""])[0]).strip()[:120]
            try:
                limit = min(80, max(10, int((params.get("limit") or ["60"])[0])))
            except (TypeError, ValueError):
                limit = 60
            with connect() as db:
                if query:
                    pattern = "%" + query + "%"
                    rows = db.execute(
                        """
                        SELECT problem_id, title, competition, domain, difficulty_score,
                               problem_text_en, problem_text_original, images_json
                        FROM problems
                        WHERE COALESCE(problem_text_en, problem_text_original, '') <> ''
                          AND (problem_id LIKE ? OR title LIKE ? OR competition LIKE ? OR domain LIKE ?)
                        ORDER BY difficulty_score ASC, title COLLATE NOCASE, problem_id
                        LIMIT ?
                        """,
                        (pattern, pattern, pattern, pattern, limit),
                    ).fetchall()
                else:
                    rows = db.execute(
                        """
                        SELECT problem_id, title, competition, domain, difficulty_score,
                               problem_text_en, problem_text_original, images_json
                        FROM problems
                        WHERE COALESCE(problem_text_en, problem_text_original, '') <> ''
                        ORDER BY difficulty_score ASC, title COLLATE NOCASE, problem_id
                        LIMIT ?
                        """,
                        (limit,),
                    ).fetchall()
            options = []
            for row in rows:
                item = dict(row)
                statement = item.pop("problem_text_en", None) or item.pop("problem_text_original", None) or ""
                item.pop("problem_text_original", None)
                item["problem_text"] = statement
                item["images"] = image_urls_from_json(item.pop("images_json", "[]"))
                item["difficulty_score"] = round(float(item.get("difficulty_score") or 0), 1)
                options.append(item)
            self.send_json(200, {"ok": True, "problems": options, "count": len(options)})
            return

        if path == "/api/mock-contests":
            user_id = self.require_user()
            if user_id is None:
                return
            with connect() as db:
                rows = db.execute(
                    """
                    SELECT id, duration_minutes, problem_count, exam_days, status, started_at,
                           deadline_at, submitted_at, assessed_at, score
                    FROM mock_contests WHERE user_id=?
                    ORDER BY created_at DESC LIMIT 30
                    """,
                    (user_id,),
                ).fetchall()
                contests = []
                for row in rows:
                    item = dict(row)
                    item["days"] = refresh_mock_contest_state(db, item["id"])
                    refreshed = db.execute(
                        "SELECT status, submitted_at FROM mock_contests WHERE id=?",
                        (item["id"],),
                    ).fetchone()
                    item["status"] = refreshed["status"]
                    item["submitted_at"] = refreshed["submitted_at"]
                    contests.append(item)
            self.send_json(200, {"ok": True, "contests": contests})
            return

        if path.startswith("/api/mock-contests/") and path.endswith("/questions"):
            user_id = self.require_user()
            if user_id is None:
                return
            try:
                contest_id = int(path.split("/")[3])
                day_number = int((parse_qs(parsed.query).get("day") or ["1"])[0])
            except (ValueError, IndexError):
                self.send_json(400, {"ok": False, "error": "A valid contest and day are required."})
                return
            if day_number not in (1, 2):
                self.send_json(400, {"ok": False, "error": "Choose Day 1 or Day 2."})
                return
            with connect() as db:
                contest = db.execute(
                    "SELECT * FROM mock_contests WHERE id=? AND user_id=?",
                    (contest_id, user_id),
                ).fetchone()
                if not contest:
                    self.send_json(404, {"ok": False, "error": "Mock contest not found."})
                    return
                days = refresh_mock_contest_state(db, contest_id)
                day = next((item for item in days if item["day_number"] == day_number), None)
                if not day:
                    self.send_json(404, {"ok": False, "error": "This contest does not contain that day."})
                    return
                if day["status"] != "in_progress":
                    self.send_json(409, {"ok": False, "error": "This exam day has not started or has already ended."})
                    return
                answers = db.execute(
                    """
                    SELECT a.problem_id, a.solution_text, a.images_json, a.score, a.is_correct,
                           p.title, p.competition, p.domain, p.problem_text_en, p.problem_text_original,
                           p.images_json AS problem_images, p.difficulty_score, p.source_booklet, p.booklet_source
                    FROM mock_contest_answers a
                    JOIN problems p ON p.problem_id=a.problem_id
                    WHERE a.contest_id=? AND a.user_id=? AND a.day_number=?
                    ORDER BY a.id ASC
                    """,
                    (contest_id, user_id, day_number),
                ).fetchall()
                questions = []
                for answer in answers:
                    questions.append({
                        "problem_id": answer["problem_id"],
                        "title": answer["title"],
                        "competition": answer["competition"],
                        "domain": answer["domain"],
                        "problem_text": answer["problem_text_en"] or answer["problem_text_original"] or "",
                        "images": image_urls_from_json(answer["problem_images"]),
                        "difficulty_score": answer["difficulty_score"],
                        "source_booklet": answer["source_booklet"] or answer["booklet_source"],
                        "solution_text": answer["solution_text"] if day["status"] == "in_progress" else "",
                        "solution_images": json.loads(answer["images_json"] or "[]") if day["status"] == "in_progress" else [],
                        "score": answer["score"] if contest["status"] == "evaluated" else None,
                    })
                day = next((item for item in refresh_mock_contest_state(db, contest_id) if item["day_number"] == day_number), day)
            self.send_json(200, {
                "ok": True,
                "contest": {
                    "id": contest["id"], "exam_days": contest["exam_days"],
                    "duration_minutes": contest["duration_minutes"],
                    "problem_count": contest["problem_count"], "status": contest["status"],
                    "score": contest["score"],
                },
                "day": day,
                "questions": questions,
            })
            return

        if path == "/api/weekly-challenge":
            now = datetime.now(timezone.utc)
            week_start, week_end = weekly_period(now)
            user_id = self.user_id()
            with connect() as db:
                ensure_weekly_challenge(db, week_start, week_end)
                challenge = db.execute(
                    """
                    SELECT c.week_start, c.week_end, c.status, c.results_announced_at,
                           p.problem_id, p.title, p.competition, p.domain, p.problem_text_en,
                           p.problem_text_original, p.language, p.images_json, p.difficulty_score,
                           p.source_booklet, p.booklet_source
                    FROM weekly_challenges c JOIN problems p ON p.problem_id=c.problem_id
                    WHERE c.week_start=?
                    """,
                    (week_start,),
                ).fetchone()
                if not challenge:
                    self.send_json(503, {"ok": False, "error": "Weekly Challenge is not available yet."})
                    return
                submission = None
                if user_id:
                    submission = db.execute(
                        """
                        SELECT id, solution_text, images_json, score, verification_status, leaderboard_opt_in,
                               submitted_at, assessed_at
                        FROM weekly_submissions WHERE week_start=? AND user_id=?
                        """,
                        (week_start, user_id),
                    ).fetchone()
                leaderboard = weekly_leaderboard(db, week_start)
                self.send_json(200, {
                    "ok": True,
                    "week_start": week_start,
                    "week_end": week_end,
                    "next_reset_at": datetime.combine(
                        datetime.strptime(week_end, "%Y-%m-%d").date(),
                        datetime.min.time(), tzinfo=timezone.utc
                    ).isoformat(),
                    "status": challenge["status"],
                    "problem": {
                        "problem_id": challenge["problem_id"],
                        "title": challenge["title"],
                        "competition": challenge["competition"],
                        "domain": challenge["domain"],
                        "problem_text": challenge["problem_text_en"] or challenge["problem_text_original"] or "",
                        "images": image_urls_from_json(challenge["images_json"]),
                        "difficulty_score": challenge["difficulty_score"],
                        "source_booklet": challenge["source_booklet"] or challenge["booklet_source"],
                    },
                    "submission": ({**dict(submission), "images": json.loads(submission["images_json"] or "[]")} if submission else None),
                    "leaderboard": leaderboard,
                    "leaderboard_count": len(leaderboard),
                    "leaderboard_opt_in": bool(submission["leaderboard_opt_in"]) if submission else False,
                })
            return

        if path == "/api/daily-problem":
            today = utc_date_string()
            user_id = self.user_id()
            with connect() as db:
                problem_id = ensure_daily_problem(db, today)
                if not problem_id:
                    self.send_json(503, {"ok": False, "error": "Daily Problem is not available yet."})
                    return
                problem_row = db.execute(
                    "SELECT * FROM problems WHERE problem_id=?",
                    (problem_id,),
                ).fetchone()
                participation = None
                streak = {"current": 0, "longest": 0, "participation_days": 0}
                if user_id:
                    row = db.execute(
                        "SELECT status FROM daily_participation WHERE user_id=? AND utc_date=?",
                        (user_id, today),
                    ).fetchone()
                    participation = row["status"] if row else None
                    streak = daily_streak_payload(db, user_id, today)
                previous_date = (datetime.strptime(today, "%Y-%m-%d").date()
                                 - timedelta(days=1)).isoformat()
                previous = db.execute(
                    """
                    SELECT official_solution_text, solution_verified_at
                    FROM daily_problems WHERE utc_date=?
                    """,
                    (previous_date,),
                ).fetchone()
                previous_solution = None
                if previous and previous["official_solution_text"] and previous["solution_verified_at"]:
                    previous_solution = {
                        "date": previous_date,
                        "text": previous["official_solution_text"],
                        "verified_at": previous["solution_verified_at"],
                    }
                self.send_json(200, {
                    "ok": True,
                    "utc_date": today,
                    "next_reset_at": (datetime.now(timezone.utc).replace(
                        hour=0, minute=0, second=0, microsecond=0
                    ) + timedelta(days=1)).isoformat(),
                    "problem": safe_problem(problem_row, user_id, db) if problem_row else None,
                    "participation": participation,
                    "streak": streak,
                    "previous_official_solution": previous_solution,
                })
            return

        if path.startswith("/api/images/"):
            if path == "/api/images/proxy":
                source_url = str((parse_qs(parsed.query).get("url") or [""])[0])
                fetched_image = fetch_trusted_external_problem_image(source_url)
                if not fetched_image:
                    self.send_json(404, {"ok": False, "error": "Trusted problem image is unavailable."})
                    return
                content, content_type = fetched_image
                etag = '"' + hashlib.sha256(content).hexdigest() + '"'
                if self.headers.get("If-None-Match") == etag:
                    self.send_response(304)
                    self.send_header("Cache-Control", "public, max-age=31536000, s-maxage=31536000, immutable")
                    self.send_header("Vercel-CDN-Cache-Control", "public, s-maxage=31536000, stale-while-revalidate=86400")
                    self.send_header("ETag", etag)
                    self.end_headers()
                    return
                self.send_response(200)
                self.send_header("Content-Type", content_type)
                self.send_header("Content-Length", str(len(content)))
                self.send_header("Cache-Control", "public, max-age=31536000, s-maxage=31536000, immutable")
                self.send_header("Vercel-CDN-Cache-Control", "public, s-maxage=31536000, stale-while-revalidate=86400")
                self.send_header("ETag", etag)
                self.send_header("X-Content-Type-Options", "nosniff")
                self.end_headers()
                self.wfile.write(content)
                return
            name = unquote(path.rsplit("/", 1)[-1])
            if not re.fullmatch(r"[A-Za-z0-9_-]{1,90}\.png", name):
                self.send_json(404, {"ok": False, "error": "Image not found"})
                return
            target = (IMAGE_DIR / name).resolve()
            if target.parent != IMAGE_DIR.resolve():
                self.send_json(404, {"ok": False, "error": "Image not found"})
                return
            try:
                if target.is_file():
                    content = target.read_bytes()
                else:
                    content = restore_mathnet_image(name, IMAGE_DIR)
            except OSError:
                content = None
            if not content:
                self.send_json(404, {"ok": False, "error": "Image not found"})
                return
            etag = '"' + hashlib.sha256(content).hexdigest() + '"'
            if self.headers.get("If-None-Match") == etag:
                self.send_response(304)
                self.send_header("Vercel-CDN-Cache-Control", "public, s-maxage=31536000, stale-while-revalidate=86400")
                self.send_header("Cache-Control", "public, max-age=31536000, s-maxage=31536000, stale-while-revalidate=86400, immutable")
                self.send_header("ETag", etag)
                self.end_headers()
                return
            self.send_response(200)
            self.send_header("Content-Type", "image/png")
            self.send_header("Content-Length", str(len(content)))
            self.send_header("Vercel-CDN-Cache-Control", "public, s-maxage=31536000, stale-while-revalidate=86400")
            self.send_header("Cache-Control", "public, max-age=31536000, s-maxage=31536000, stale-while-revalidate=86400, immutable")
            self.send_header("ETag", etag)
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(content)
            return

        if path == "/api/auth/google/config":
            client_id = google_client_id()
            self.send_json(200, {
                "enabled": bool(client_id),
                "client_id": client_id,
            })
            return

        if path == "/api/admin/users":
            admin_id = self.require_admin()
            if admin_id is None:
                return
            query = parse_qs(parsed.query)
            search = str((query.get("q") or [""])[0]).strip()[:120]
            status = str((query.get("status") or ["all"])[0]).strip().lower()
            try:
                page = max(1, min(100000, int((query.get("page") or ["1"])[0])))
                per_page = max(10, min(100, int((query.get("per_page") or ["25"])[0])))
            except ValueError:
                self.send_json(400, {"ok": False, "error": "Invalid pagination."})
                return
            where = []
            parameters = []
            if search:
                where.append("(u.email LIKE ? OR u.display_name LIKE ? OR CAST(u.id AS TEXT)=?)")
                parameters.extend((f"%{search}%", f"%{search}%", search))
            if status == "verified":
                where.append("u.email_verified=1")
            elif status == "unverified":
                where.append("u.email_verified=0")
            elif status == "admins":
                admin_emails = sorted(admin_email_allowlist())
                if not admin_emails:
                    where.append("1=0")
                else:
                    where.append("LOWER(u.email) IN (" + ",".join("?" for _ in admin_emails) + ")")
                    parameters.extend(admin_emails)
            elif status != "all":
                self.send_json(400, {"ok": False, "error": "Invalid account filter."})
                return
            clause = " WHERE " + " AND ".join(where) if where else ""
            with connect() as db:
                total = int(db.execute("SELECT COUNT(*) FROM users u" + clause, parameters).fetchone()[0])
                rows = db.execute(
                    """
                    SELECT u.id, u.email, u.display_name, u.created_at, u.email_verified,
                           CASE WHEN u.google_sub IS NULL THEN 'Email' ELSE 'Google' END AS auth_provider,
                           (SELECT MAX(e.created_at) FROM activity_events e
                             WHERE e.user_id=u.id AND e.event_type IN ('auth.login.success','auth.login.google')) AS last_login,
                           (SELECT COUNT(*) FROM attempts a WHERE a.user_id=u.id) AS recorded_problems,
                           (SELECT COALESCE(SUM(CASE WHEN a.result='solved' THEN 1 ELSE 0 END),0)
                              FROM attempts a WHERE a.user_id=u.id) AS solved_problems,
                           MAX(
                             COALESCE((SELECT MAX(e.created_at) FROM activity_events e WHERE e.user_id=u.id),''),
                             COALESCE((SELECT MAX(a.created_at) FROM attempts a WHERE a.user_id=u.id),'')
                           ) AS last_activity
                    FROM users u
                    """ + clause + """
                    ORDER BY u.created_at DESC, u.id DESC LIMIT ? OFFSET ?
                    """,
                    parameters + [per_page, (page - 1) * per_page],
                ).fetchall()
            self.send_json(200, {
                "users": [{
                    "id": int(row["id"]), "email": row["email"], "display_name": row["display_name"],
                    "created_at": row["created_at"], "email_verified": bool(row["email_verified"]),
                    "auth_provider": row["auth_provider"], "last_login": row["last_login"],
                    "recorded_problems": int(row["recorded_problems"] or 0),
                    "solved_problems": int(row["solved_problems"] or 0),
                    "last_activity": row["last_activity"] or None,
                    "is_admin": is_admin_email(row["email"]),
                } for row in rows],
                "page": page, "per_page": per_page, "total": total,
                "pages": max(1, (total + per_page - 1) // per_page),
            })
            return

        user_detail_match = re.fullmatch(r"/api/admin/users/(\d+)", path)
        if user_detail_match:
            admin_id = self.require_admin()
            if admin_id is None:
                return
            target_user_id = int(user_detail_match.group(1))
            with connect() as db:
                account = db.execute(
                    "SELECT id, email, display_name, created_at, email_verified, google_sub FROM users WHERE id=?",
                    (target_user_id,),
                ).fetchone()
                if not account:
                    self.send_json(404, {"ok": False, "error": "Account not found."})
                    return
                profile = profile_payload(target_user_id, db)
                attempts = db.execute(
                    """
                    SELECT a.problem_id, a.result, a.skill_key, a.rating_after, a.created_at,
                           p.title, p.domain, p.country, p.competition
                    FROM attempts a LEFT JOIN problems p ON p.problem_id=a.problem_id
                    WHERE a.user_id=? ORDER BY a.created_at DESC, a.id DESC LIMIT 100
                    """,
                    (target_user_id,),
                ).fetchall()
                events = db.execute(
                    """
                    SELECT id, event_type, details_json, created_at
                    FROM activity_events WHERE user_id=?
                    ORDER BY created_at DESC, id DESC LIMIT 100
                    """,
                    (target_user_id,),
                ).fetchall()
            self.send_json(200, {
                "user": {
                    "id": int(account["id"]), "email": account["email"],
                    "display_name": account["display_name"], "created_at": account["created_at"],
                    "email_verified": bool(account["email_verified"]),
                    "auth_provider": "Google" if account["google_sub"] else "Email",
                    "is_admin": is_admin_email(account["email"]),
                },
                "profile": profile,
                "recent_problems": [{
                    "problem_id": row["problem_id"], "title": row["title"] or row["problem_id"],
                    "result": row["result"], "skill": row["skill_key"],
                    "rating_after": round(float(row["rating_after"]), 1),
                    "domain": row["domain"], "country": row["country"],
                    "competition": row["competition"], "created_at": row["created_at"],
                } for row in attempts],
                "activity": [{
                    "id": int(row["id"]), "event_type": row["event_type"],
                    "details": json.loads(row["details_json"] or "{}"),
                    "created_at": row["created_at"],
                } for row in events],
            })
            return

        if path == "/api/admin/activity":
            admin_id = self.require_admin()
            if admin_id is None:
                return
            query = parse_qs(parsed.query)
            event_type = str((query.get("type") or [""])[0]).strip()[:80]
            try:
                page = max(1, min(100000, int((query.get("page") or ["1"])[0])))
                per_page = max(10, min(100, int((query.get("per_page") or ["50"])[0])))
            except ValueError:
                self.send_json(400, {"ok": False, "error": "Invalid pagination."})
                return
            where = " WHERE e.event_type=?" if event_type else ""
            params = [event_type] if event_type else []
            with connect() as db:
                total = int(db.execute("SELECT COUNT(*) FROM activity_events e" + where, params).fetchone()[0])
                rows = db.execute(
                    """
                    SELECT e.id, e.event_type, e.details_json, e.created_at,
                           u.id AS user_id, u.email, u.display_name
                    FROM activity_events e LEFT JOIN users u ON u.id=e.user_id
                    """ + where + """
                    ORDER BY e.created_at DESC, e.id DESC LIMIT ? OFFSET ?
                    """,
                    params + [per_page, (page - 1) * per_page],
                ).fetchall()
            self.send_json(200, {
                "events": [{
                    "id": int(row["id"]), "event_type": row["event_type"],
                    "details": json.loads(row["details_json"] or "{}"),
                    "created_at": row["created_at"],
                    "user": ({
                        "id": int(row["user_id"]), "email": row["email"],
                        "display_name": row["display_name"],
                    } if row["user_id"] is not None else None),
                } for row in rows],
                "page": page, "per_page": per_page, "total": total,
                "pages": max(1, (total + per_page - 1) // per_page),
            })
            return

        if path == "/api/admin/reports":
            admin_id = self.require_admin()
            if admin_id is None:
                return
            query = parse_qs(parsed.query)
            status = str((query.get("status") or ["all"])[0]).strip().upper()
            try:
                page = max(1, min(100000, int((query.get("page") or ["1"])[0])))
                per_page = max(10, min(100, int((query.get("per_page") or ["50"])[0])))
            except ValueError:
                self.send_json(400, {"ok": False, "error": "Invalid pagination."})
                return
            requests_file = DATA_DIR / "feedback" / "edit_requests.json"
            try:
                reports = json.loads(requests_file.read_text(encoding="utf-8")) if requests_file.exists() else []
                if not isinstance(reports, list):
                    reports = []
            except (OSError, json.JSONDecodeError):
                self.send_json(500, {"ok": False, "error": "Could not read the reports inbox."})
                return
            filtered = [(index, report) for index, report in enumerate(reports)
                        if isinstance(report, dict) and (status == "ALL" or str(report.get("status", "PENDING")).upper() == status)]
            filtered.sort(key=lambda item: str(item[1].get("created_at", "")), reverse=True)
            selected = filtered[(page - 1) * per_page:page * per_page]
            reporter_ids = sorted({int(item[1]["reporter_user_id"]) for item in selected
                                   if item[1].get("reporter_user_id") is not None})
            reporters = {}
            if reporter_ids:
                with connect() as db:
                    placeholders = ",".join("?" for _ in reporter_ids)
                    reporters = {int(row["id"]): {"id": int(row["id"]), "email": row["email"],
                                  "display_name": row["display_name"]}
                                 for row in db.execute(
                                     f"SELECT id, email, display_name FROM users WHERE id IN ({placeholders})",
                                     reporter_ids,
                                 ).fetchall()}
            self.send_json(200, {
                "reports": [{
                    **report, "report_id": index,
                    "status": str(report.get("status", "PENDING")).upper(),
                    "reporter": reporters.get(int(report["reporter_user_id"]))
                               if report.get("reporter_user_id") is not None else None,
                } for index, report in selected],
                "page": page, "per_page": per_page, "total": len(filtered),
                "pages": max(1, (len(filtered) + per_page - 1) // per_page),
                "status_counts": {
                    key: sum(1 for item in reports if isinstance(item, dict)
                             and str(item.get("status", "PENDING")).upper() == key)
                    for key in ("PENDING", "IN_REVIEW", "RESOLVED", "REJECTED")
                },
            })
            return

        if path == "/api/admin/audit":
            admin_id = self.require_admin()
            if admin_id is None:
                return
            try:
                page = max(1, min(100000, int((parse_qs(parsed.query).get("page") or ["1"])[0])))
            except ValueError:
                self.send_json(400, {"ok": False, "error": "Invalid pagination."})
                return
            per_page = 50
            with connect() as db:
                total = int(db.execute("SELECT COUNT(*) FROM admin_audit_log").fetchone()[0])
                rows = db.execute(
                    """
                    SELECT a.id, a.action, a.target_type, a.target_id, a.details_json, a.created_at,
                           u.email AS admin_email, u.display_name AS admin_name
                    FROM admin_audit_log a LEFT JOIN users u ON u.id=a.admin_user_id
                    ORDER BY a.created_at DESC, a.id DESC LIMIT ? OFFSET ?
                    """,
                    (per_page, (page - 1) * per_page),
                ).fetchall()
            self.send_json(200, {
                "events": [{
                    "id": int(row["id"]), "action": row["action"], "target_type": row["target_type"],
                    "target_id": row["target_id"], "details": json.loads(row["details_json"] or "{}"),
                    "created_at": row["created_at"], "admin_email": row["admin_email"],
                    "admin_name": row["admin_name"],
                } for row in rows],
                "page": page, "per_page": per_page, "total": total,
                "pages": max(1, (total + per_page - 1) // per_page),
            })
            return

        if path == "/api/admin/system":
            admin_id = self.require_admin()
            if admin_id is None:
                return
            try:
                with connect() as db:
                    db.execute("SELECT 1").fetchone()
                    integrity = (
                        "managed"
                        if os.getenv("TURSO_DATABASE_URL")
                        else db.execute("PRAGMA quick_check").fetchone()[0]
                    )
                    tables = {row["name"] for row in db.execute(
                        "SELECT name FROM sqlite_master WHERE type='table'"
                    ).fetchall()}
                    table_counts = {}
                    for table in ("users", "problems", "attempts", "activity_events", "admin_audit_log"):
                        if table in tables:
                            table_counts[table] = int(db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0])
                feedback_file = DATA_DIR / "feedback" / "edit_requests.json"
                self.send_json(200, {
                    "checked_at": now_iso(),
                    "database": "connected",
                    "database_integrity": (
                        "managed" if str(integrity).lower() == "managed"
                        else "ok" if str(integrity).lower() == "ok" else "warning"
                    ),
                    "database_engine": "Turso libSQL" if os.getenv("TURSO_DATABASE_URL") else "SQLite",
                    "database_size_bytes": DB_PATH.stat().st_size if DB_PATH.exists() else None,
                    "feedback_store": "available" if not feedback_file.exists() or feedback_file.is_file() else "warning",
                    "feedback_size_bytes": feedback_file.stat().st_size if feedback_file.is_file() else 0,
                    "counts": table_counts,
                    "activity_retention_days": 180,
                })
            except Exception:
                self.send_json(503, {"ok": False, "error": "System health check could not complete."})
            return

        if path == "/api/admin/export/users.csv":
            admin_id = self.require_admin()
            if admin_id is None:
                return
            with connect() as db:
                rows = db.execute(
                    """
                    SELECT u.id, u.email, u.display_name, u.email_verified, u.created_at,
                           CASE WHEN u.google_sub IS NULL THEN 'Email' ELSE 'Google' END,
                           (SELECT MAX(e.created_at) FROM activity_events e
                             WHERE e.user_id=u.id AND e.event_type IN ('auth.login.success','auth.login.google')),
                           (SELECT COUNT(*) FROM attempts a WHERE a.user_id=u.id),
                           (SELECT COALESCE(SUM(CASE WHEN a.result='solved' THEN 1 ELSE 0 END),0)
                              FROM attempts a WHERE a.user_id=u.id)
                    FROM users u ORDER BY u.created_at DESC LIMIT 100000
                    """
                ).fetchall()
            self.send_csv("oi-users.csv",
                ["User ID", "Email", "Display name", "Verified", "Registered", "Sign-in provider", "Last login", "Recorded problems", "Solved"],
                [[row[i] for i in range(9)] for row in rows])
            return

        if path == "/api/admin/export/reports.csv":
            admin_id = self.require_admin()
            if admin_id is None:
                return
            requests_file = DATA_DIR / "feedback" / "edit_requests.json"
            try:
                reports = json.loads(requests_file.read_text(encoding="utf-8")) if requests_file.exists() else []
            except (OSError, json.JSONDecodeError):
                reports = []
            if not isinstance(reports, list):
                reports = []
            rows = []
            for index, report in enumerate(reports):
                if not isinstance(report, dict):
                    continue
                rows.append([
                    index, report.get("problem_id", ""), report.get("issue_type", ""),
                    report.get("current_title", ""), report.get("suggested_value", ""),
                    report.get("description", ""), report.get("status", "PENDING"),
                    report.get("created_at", ""), report.get("reporter_user_id", ""),
                    report.get("reviewed_at", ""), report.get("admin_note", ""),
                ])
            self.send_csv(
                "oi-reports.csv",
                ["Report ID", "Problem ID", "Type", "Current title", "Suggested correction",
                 "Description", "Status", "Submitted", "Reporter user ID", "Reviewed at", "Admin note"],
                rows,
            )
            return

        if path == "/api/admin/export/activity.csv":
            admin_id = self.require_admin()
            if admin_id is None:
                return
            with connect() as db:
                rows = db.execute(
                    """
                    SELECT e.id, e.event_type, u.id, u.email, u.display_name,
                           e.details_json, e.created_at
                    FROM activity_events e LEFT JOIN users u ON u.id=e.user_id
                    ORDER BY e.created_at DESC, e.id DESC LIMIT 100000
                    """
                ).fetchall()
            self.send_csv("oi-activity.csv",
                ["Event ID", "Event", "User ID", "Email", "Display name", "Details", "Date"],
                [[row[i] for i in range(7)] for row in rows])
            return

        if path == "/api/admin/overview":
            user_id = self.require_admin()
            if user_id is None:
                return

            now = int(time.time())
            seven_days_ago = datetime.fromtimestamp(
                now - 7 * 24 * 60 * 60, timezone.utc
            ).isoformat()
            with connect() as db:
                db.execute(
                    "DELETE FROM visitor_locations WHERE expires_at <= ?",
                    (now,),
                )
                metrics = {
                    "total_users": int(db.execute(
                        "SELECT COUNT(*) FROM users"
                    ).fetchone()[0]),
                    "verified_users": int(db.execute(
                        "SELECT COUNT(*) FROM users WHERE email_verified=1"
                    ).fetchone()[0]),
                    "signups_last_7_days": int(db.execute(
                        "SELECT COUNT(*) FROM users WHERE created_at >= ?",
                        (seven_days_ago,),
                    ).fetchone()[0]),
                    "total_problems": int(db.execute(
                        "SELECT COUNT(*) FROM problems"
                    ).fetchone()[0]),
                    "pending_translations": int(db.execute(
                        "SELECT COUNT(*) FROM problems WHERE translation_status='pending'"
                    ).fetchone()[0]),
                    "recorded_attempts": int(db.execute(
                        "SELECT COUNT(*) FROM attempts"
                    ).fetchone()[0]),
                    "shared_locations": int(db.execute(
                        "SELECT COUNT(*) FROM visitor_locations"
                    ).fetchone()[0]),
                    "active_users_last_7_days": int(db.execute(
                        "SELECT COUNT(DISTINCT user_id) FROM activity_events WHERE created_at>=?",
                        (datetime.fromtimestamp(now - 7 * 24 * 60 * 60, timezone.utc).isoformat(),),
                    ).fetchone()[0]),
                    "active_users_last_30_days": int(db.execute(
                        "SELECT COUNT(DISTINCT user_id) FROM activity_events WHERE created_at>=?",
                        (datetime.fromtimestamp(now - 30 * 24 * 60 * 60, timezone.utc).isoformat(),),
                    ).fetchone()[0]),
                    "activity_events_24h": int(db.execute(
                        "SELECT COUNT(*) FROM activity_events WHERE created_at>=?",
                        (datetime.fromtimestamp(now - 24 * 60 * 60, timezone.utc).isoformat(),),
                    ).fetchone()[0]),
                    "audit_events": int(db.execute("SELECT COUNT(*) FROM admin_audit_log").fetchone()[0]),
                }
                db.execute(
                    "DELETE FROM activity_events WHERE created_at < ?",
                    (datetime.fromtimestamp(now - 180 * 24 * 60 * 60, timezone.utc).isoformat(),),
                )
                domain_rows = db.execute(
                    """
                    SELECT COALESCE(NULLIF(TRIM(domain), ''), 'Uncategorized') AS domain,
                           COUNT(*) AS count
                    FROM problems
                    GROUP BY COALESCE(NULLIF(TRIM(domain), ''), 'Uncategorized')
                    ORDER BY count DESC, domain ASC
                    LIMIT 8
                    """
                ).fetchall()

            feedback_file = DATA_DIR / "feedback" / "edit_requests.json"
            try:
                feedback_rows = json.loads(feedback_file.read_text(encoding="utf-8")) if feedback_file.exists() else []
                metrics["pending_reports"] = sum(
                    1 for item in feedback_rows if isinstance(item, dict)
                    and str(item.get("status", "PENDING")).upper() == "PENDING"
                ) if isinstance(feedback_rows, list) else 0
            except (OSError, json.JSONDecodeError):
                metrics["pending_reports"] = 0

            self.send_json(200, {
                "generated_at": now_iso(),
                "metrics": metrics,
                "domains": [
                    {"domain": row["domain"], "count": int(row["count"])}
                    for row in domain_rows
                ],
                "system": {
                    "api": "operational",
                    "database": "connected",
                },
            })
            return

        if path == "/api/admin/visitor-locations":
            user_id = self.require_user()
            if user_id is None:
                return
            if not self.user_is_admin(user_id):
                self.send_json(403, {"ok": False, "error": "Administrator access is required."})
                return
            now = int(time.time())
            with connect() as db:
                db.execute("DELETE FROM visitor_locations WHERE expires_at <= ?", (now,))
                rows = db.execute(
                    """
                    SELECT id, latitude, longitude, shared_at
                    FROM visitor_locations
                    ORDER BY shared_at DESC
                    LIMIT 500
                    """
                ).fetchall()
            locations = [
                {
                    "id": int(row["id"]),
                    "latitude": float(row["latitude"]),
                    "longitude": float(row["longitude"]),
                    "shared_at": row["shared_at"],
                }
                for row in rows
            ]
            self.send_json(200, {
                "locations": locations,
                "count": len(locations),
                "retention_days": 30,
                "precision": "approximate_10km",
            })
            return

        user_id = self.require_user()
        if user_id is None:
            return

        if path == "/api/me":
            with connect() as db:
                user = db.execute(
                    "SELECT id, email, display_name FROM users WHERE id=?",
                    (user_id,),
                ).fetchone()
            if not user:
                self.send_json(401, {"ok": False, "error": "Session expired."})
            else:
                self.send_json(200, {
                    "id": user["id"],
                    "email": user["email"],
                    "display_name": user["display_name"],
                    "is_admin": is_admin_email(user["email"]),
                })
            return

        if path == "/api/profile":
            with connect() as db:
                payload = profile_payload(user_id, db)
            if payload:
                self.send_json(200, payload)
            else:
                self.send_json(404, {"ok": False, "error": "Profile not found."})
            return

        if path == "/api/profile/problems":
            result_filter = str((parse_qs(parsed.query).get("result") or ["solved"])[0]).strip().lower()
            if result_filter not in {"solved", "attempted", "all"}:
                self.send_json(400, {"ok": False, "error": "Invalid problem filter."})
                return
            params = parse_qs(parsed.query)
            try:
                limit = min(max(int((params.get("limit") or ["50"])[0]), 1), 100)
                offset = min(max(int((params.get("offset") or ["0"])[0]), 0), 1000000)
            except ValueError:
                self.send_json(400, {"ok": False, "error": "Invalid pagination values."})
                return
            where = "a.user_id=?"
            values = [user_id]
            if result_filter != "all":
                where += " AND a.result=?"
                values.append(result_filter)
            with connect() as db:
                total = int(db.execute(
                    "SELECT COUNT(*) FROM attempts a WHERE " + where, values
                ).fetchone()[0])
                rows = db.execute(
                    """
                    SELECT a.problem_id, a.result, a.skill_key, a.rating_before, a.rating_after,
                           a.problem_difficulty_at_attempt, a.created_at,
                           p.title, p.domain, p.competition, p.country, p.difficulty_score,
                           p.difficulty_source, p.difficulty_confidence, p.aops_reference_url
                    FROM attempts a JOIN problems p ON p.problem_id=a.problem_id
                    WHERE """ + where + """
                    ORDER BY a.created_at DESC, a.id DESC LIMIT ? OFFSET ?
                    """,
                    values + [limit, offset],
                ).fetchall()
            self.send_json(200, {
                "problems": [{
                    "problem_id": row["problem_id"], "title": row["title"],
                    "result": row["result"], "skill": row["skill_key"],
                    "rating_after": round(float(row["rating_after"]), 1),
                    "domain": row["domain"], "competition": row["competition"],
                    "country": row["country"],
                    "difficulty_score": round(float(row["difficulty_score"] if row["difficulty_score"] is not None else 50.0), 1),
                    "difficulty_source": row["difficulty_source"],
                    "difficulty_confidence": round(float(row["difficulty_confidence"] or 0.0), 2),
                    "aops_reference_url": row["aops_reference_url"],
                    "rating_before": round(float(row["rating_before"]), 1) if row["rating_before"] is not None else None,
                    "created_at": row["created_at"],
                } for row in rows],
                "total": total, "limit": limit, "offset": offset, "result": result_filter,
            })
            return

        if path == "/api/progression":
            with connect() as db:
                rows = db.execute(
                    """
                    SELECT rating_after, created_at, id
                    FROM attempts WHERE user_id=?
                    ORDER BY id DESC LIMIT 25
                    """,
                    (user_id,),
                ).fetchall()
            data = [
                {
                    "id": row["id"],
                    "date": row["created_at"][:10],
                    "rating": round(row["rating_after"]),
                    "attempts": index + 1,
                }
                for index, row in enumerate(reversed(rows))
            ]
            self.send_json(200, data)
            return

        if path == "/api/problems":
            params = parse_qs(parsed.query)
            query = (params.get("search", [""])[0] or "").strip()[:160]
            domain = (params.get("domain", [""])[0] or "").strip()[:80]
            language = (params.get("language", [""])[0] or "").strip()[:40]
            selected_competitions = [
                str(value).strip()[:100]
                for value in params.get("competition", [])
                if str(value).strip()
            ][:30]
            rating_range_values = params.get("rating_range", [])[:10]
            try:
                limit = min(max(int(params.get("limit", ["24"])[0]), 1), 50)
                offset = min(max(int(params.get("offset", ["0"])[0]), 0), 1000000)
            except ValueError:
                self.send_json(400, {"ok": False, "error": "Invalid pagination values."})
                return

            try:
                rating_ranges = parse_difficulty_ranges(rating_range_values)
            except ValueError:
                self.send_json(400, {"ok": False, "error": "Invalid difficulty range."})
                return

            unseen = params.get("unseen", ["1"])[0] != "0"
            clauses = []
            values = []
            if query:
                pattern = f"%{query}%"
                clauses.append(
                    "(problem_text_en LIKE ? OR problem_text_original LIKE ? OR competition LIKE ? "
                    "OR country LIKE ? OR title LIKE ?)"
                )
                values.extend([pattern] * 5)
            if domain:
                clauses.append("domain LIKE ?")
                values.append(f"%{domain}%")
            if language:
                clauses.append("language LIKE ?")
                values.append(f"%{language}%")
            if rating_ranges:
                range_clauses = []
                for lower, upper in rating_ranges:
                    upper_operator = "<=" if upper == 100 else "<"
                    range_clauses.append(
                        f"(difficulty_score >= ? AND difficulty_score {upper_operator} ?)"
                    )
                    values.extend([lower, upper])
                clauses.append("(" + " OR ".join(range_clauses) + ")")
            if unseen:
                clauses.append(
                    "NOT EXISTS (SELECT 1 FROM attempts a WHERE a.user_id=? AND a.problem_id=problems.problem_id)"
                )
                values.append(user_id)

            with connect() as db:
                # Map human-friendly contest families (IMO, HMMT, AIME, etc.)
                # back to the exact source labels stored in the problem bank.
                competition_map = {}
                competition_rows = db.execute(
                    "SELECT DISTINCT competition FROM problems "
                    "WHERE competition IS NOT NULL AND TRIM(competition) != '' "
                    "ORDER BY competition COLLATE NOCASE"
                ).fetchall()
                for competition_row in competition_rows:
                    raw_competition = str(competition_row["competition"]).strip()
                    label = competition_filter_label(raw_competition)
                    if label:
                        competition_map.setdefault(label, []).append(raw_competition)

                if selected_competitions:
                    matching_values = sorted({
                        raw_value
                        for label in selected_competitions
                        for raw_value in competition_map.get(label, [])
                    })
                    if matching_values:
                        placeholders = ",".join("?" for _ in matching_values)
                        clauses.append(f"competition IN ({placeholders})")
                        values.extend(matching_values)
                    else:
                        clauses.append("1 = 0")

                where = " WHERE " + " AND ".join(clauses) if clauses else ""
                total = db.execute("SELECT COUNT(*) FROM problems" + where, values).fetchone()[0]
                rows = db.execute(
                    """
                    SELECT * FROM problems
                    """ + where + """
                    ORDER BY abs((rowid * 1103515245 + ?) % 2147483647), rowid
                    LIMIT ? OFFSET ?
                    """,
                    [*values, int(user_id) * 12345, limit, offset],
                ).fetchall()
                # Fetch every displayed problem's attempt status in one query.
                # This avoids one database round-trip per problem on the remote Turso database.
                problem_ids = [row["problem_id"] for row in rows]
                last_results = {}
                if problem_ids:
                    placeholders = ",".join("?" for _ in problem_ids)
                    attempt_rows = db.execute(
                        f"SELECT problem_id, result FROM attempts "
                        f"WHERE user_id=? AND problem_id IN ({placeholders})",
                        [user_id, *problem_ids],
                    ).fetchall()
                    last_results = {
                        attempt["problem_id"]: attempt["result"]
                        for attempt in attempt_rows
                    }
                results = [
                    safe_problem(row, user_id, db, last_results.get(row["problem_id"]))
                    for row in rows
                ]

            self.send_json(200, {
                "problems": results,
                "total": total,
                "limit": limit,
                "offset": offset,
                "unseen": unseen,
                "competitions": sorted(competition_map, key=str.casefold),
            })
            return

        self.send_json(404, {"ok": False, "error": "Not found"})

    def do_POST(self):
        if not self.origin_allowed():
            self.send_json(403, {"ok": False, "error": "Origin not allowed"})
            return
        path = urlparse(self.path).path
        try:
            body_limit = MAX_PDF_EXPORT_BODY_BYTES if path == "/api/pdf/export" else MAX_PROFILE_BODY_BYTES if path == "/api/profile/update" else MAX_WEEKLY_BODY_BYTES if path in {"/api/weekly-challenge/submit", "/api/mock-contests/save-answer"} else MAX_NOTEBOOK_BODY_BYTES if path.startswith(("/api/notebooks", "/api/shared-notebooks/")) else MAX_BODY_BYTES
            payload = self.read_body(max_bytes=body_limit)
        except ValueError as error:
            self.send_json(400, {"ok": False, "error": str(error)})
            return

        if path == "/api/pdf/export":
            if self.require_user() is None:
                return
            try:
                pdf_bytes, filename = build_pdf_document(payload)
            except PdfExportError as error:
                self.send_json(400, {"ok": False, "error": str(error)})
                return
            except Exception:
                self.send_json(500, {"ok": False, "error": "The PDF could not be generated. Please try again."})
                return
            self.send_response(200)
            self.send_header("Content-Type", "application/pdf")
            self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
            self.send_header("Content-Length", str(len(pdf_bytes)))
            self.send_header("Cache-Control", "private, no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Referrer-Policy", "same-origin")
            self.end_headers()
            self.wfile.write(pdf_bytes)
            return

        # Keep write-only feature handlers inside do_POST. Calling these from
        # do_GET referenced an undefined payload and turned ordinary API reads
        # (including /api/profile) into HTTP 500/502 responses.
        if handle_moderation_post(self, path, payload):
            return
        if handle_notebook_post(self, path, payload):
            return
        if path == "/api/training-roadmaps":
            handle_training_roadmap_post(self, payload)
            return

        if path.startswith("/api/community-collections/"):
            parts = path.strip("/").split("/")
            if len(parts) != 4 or not parts[2].isdigit():
                self.send_json(404, {"ok": False, "error": "Public collection not found."})
                return
            collection_id = int(parts[2])
            action = parts[3]
            user_id = self.require_user()
            if user_id is None:
                return

            if action == "like":
                with connect() as db:
                    collection = db.execute(
                        "SELECT id FROM problem_sets WHERE id=? AND visibility='public' AND moderation_status='active'",
                        (collection_id,),
                    ).fetchone()
                    if not collection:
                        self.send_json(404, {"ok": False, "error": "Public collection not found."})
                        return
                    existing = db.execute(
                        "SELECT id FROM problem_set_likes WHERE set_id=? AND user_id=?",
                        (collection_id, user_id),
                    ).fetchone()
                    if existing:
                        db.execute("DELETE FROM problem_set_likes WHERE id=?", (existing["id"],))
                        liked = False
                    else:
                        db.execute(
                            "INSERT INTO problem_set_likes(set_id, user_id, created_at) VALUES (?, ?, ?)",
                            (collection_id, user_id, now_iso()),
                        )
                        liked = True
                    likes_count = db.execute(
                        "SELECT COUNT(*) FROM problem_set_likes WHERE set_id=?",
                        (collection_id,),
                    ).fetchone()[0]
                self.send_json(200, {"ok": True, "liked": liked, "likes_count": likes_count})
                return

            if action == "copy":
                created_at = now_iso()
                with connect() as db:
                    source = db.execute(
                        """
                        SELECT id, user_id, name, description
                        FROM problem_sets
                        WHERE id=? AND visibility='public' AND moderation_status='active'
                        """,
                        (collection_id,),
                    ).fetchone()
                    if not source:
                        self.send_json(404, {"ok": False, "error": "Public collection not found."})
                        return
                    base_name = str(source["name"])[:68].rstrip() + " (copy)"
                    copied_name = base_name
                    suffix = 2
                    while db.execute(
                        "SELECT 1 FROM problem_sets WHERE user_id=? AND name=?",
                        (user_id, copied_name),
                    ).fetchone():
                        ending = f" ({suffix})"
                        copied_name = base_name[:80 - len(ending)].rstrip() + ending
                        suffix += 1
                    cursor = db.execute(
                        """
                        INSERT INTO problem_sets(user_id, name, description, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?)
                        """,
                        (user_id, copied_name, str(source["description"] or "")[:280], created_at, created_at),
                    )
                    new_set_id = cursor.lastrowid
                    source_items = db.execute(
                        "SELECT problem_id, position FROM problem_set_items WHERE set_id=? ORDER BY position, id",
                        (collection_id,),
                    ).fetchall()
                    for item in source_items:
                        db.execute(
                            """
                            INSERT INTO problem_set_items(set_id, problem_id, position, created_at)
                            VALUES (?, ?, ?, ?)
                            """,
                            (new_set_id, item["problem_id"], item["position"], created_at),
                        )
                    record_activity(db, user_id, "problem_set.copied_from_community", {
                        "set_id": new_set_id, "source_collection_id": collection_id,
                    })
                self.send_json(201, {"ok": True, "set_id": new_set_id, "name": copied_name, "items_count": len(source_items)})
                return

            if action == "report":
                reason = str(payload.get("reason", "")).strip().lower()
                details = str(payload.get("details", "")).strip()
                allowed_reasons = {"spam", "copyright", "unsafe", "harassment", "other"}
                if reason not in allowed_reasons or len(details) > 800:
                    self.send_json(400, {"ok": False, "error": "Choose a valid report reason and keep details within 800 characters."})
                    return
                now = datetime.now(timezone.utc)
                now_value = now.isoformat()
                cutoff = (now - timedelta(hours=24)).isoformat()
                with connect() as db:
                    collection = db.execute(
                        """
                        SELECT id, user_id, name FROM problem_sets
                        WHERE id=? AND visibility='public' AND moderation_status='active'
                        """,
                        (collection_id,),
                    ).fetchone()
                    if not collection:
                        self.send_json(404, {"ok": False, "error": "Public collection not found."})
                        return
                    if int(collection["user_id"]) == int(user_id):
                        self.send_json(400, {"ok": False, "error": "You cannot report your own collection."})
                        return
                    pending = db.execute(
                        """
                        SELECT id FROM problem_collection_reports
                        WHERE collection_id=? AND reporter_user_id=? AND status IN ('PENDING', 'IN_REVIEW')
                        """,
                        (collection_id, user_id),
                    ).fetchone()
                    if pending:
                        self.send_json(409, {"ok": False, "error": "You already have an open report for this collection."})
                        return
                    daily_count = db.execute(
                        "SELECT COUNT(*) FROM problem_collection_reports WHERE reporter_user_id=? AND created_at>=?",
                        (user_id, cutoff),
                    ).fetchone()[0]
                    if daily_count >= 5:
                        self.send_json(429, {"ok": False, "error": "You have reached the daily collection-report limit."})
                        return
                    db.execute(
                        """
                        INSERT INTO problem_collection_reports(
                            collection_id, collection_name, collection_owner_user_id,
                            reporter_user_id, reason, details, status, created_at
                        ) VALUES (?, ?, ?, ?, ?, ?, 'PENDING', ?)
                        """,
                        (collection_id, collection["name"], collection["user_id"], user_id, reason, details, now_value),
                    )
                    record_activity(db, user_id, "community_collection.reported", {
                        "collection_id": collection_id, "reason": reason,
                    })
                self.send_json(201, {"ok": True})
                return

            self.send_json(404, {"ok": False, "error": "Community collection action not found."})
            return

        if path == "/api/problem-sets":
            user_id = self.require_user()
            if user_id is None:
                return
            try:
                name, description = normalize_problem_set_fields(payload)
            except ValueError as error:
                self.send_json(400, {"ok": False, "error": str(error)})
                return
            created_at = now_iso()
            try:
                with connect() as db:
                    cursor = db.execute(
                        """
                        INSERT INTO problem_sets(user_id, name, description, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?)
                        """,
                        (user_id, name, description, created_at, created_at),
                    )
                    set_id = cursor.lastrowid
                    record_activity(db, user_id, "problem_set.created", {"set_id": set_id})
            except sqlite3.IntegrityError:
                self.send_json(409, {"ok": False, "error": "A problem set with this name already exists."})
                return
            self.send_json(201, {"ok": True, "set_id": set_id})
            return

        if path.startswith("/api/problem-sets/"):
            user_id = self.require_user()
            if user_id is None:
                return
            parts = path.strip("/").split("/")
            if len(parts) < 4 or not parts[2].isdigit():
                self.send_json(404, {"ok": False, "error": "Problem set not found."})
                return
            set_id = int(parts[2])
            action = parts[3]

            if action == "publish" and len(parts) == 4:
                with connect() as db:
                    problem_set = db.execute(
                        "SELECT id, visibility, moderation_status FROM problem_sets WHERE id=? AND user_id=?",
                        (set_id, user_id),
                    ).fetchone()
                    if not problem_set:
                        self.send_json(404, {"ok": False, "error": "Problem set not found."})
                        return
                    if problem_set["visibility"] == "hidden" or problem_set["moderation_status"] != "active":
                        self.send_json(403, {"ok": False, "error": "This collection cannot be republished after moderator action."})
                        return
                    restricted_until = collection_publish_restriction(db, user_id)
                    if restricted_until:
                        self.send_json(403, {
                            "ok": False,
                            "error": "Community publishing is temporarily restricted until " + restricted_until + ".",
                        })
                        return
                    item_count = db.execute(
                        "SELECT COUNT(*) FROM problem_set_items WHERE set_id=?",
                        (set_id,),
                    ).fetchone()[0]
                    if item_count < 1:
                        self.send_json(400, {"ok": False, "error": "Add at least one Problem Bank problem before publishing."})
                        return
                    published_at = now_iso()
                    db.execute(
                        """
                        UPDATE problem_sets
                        SET visibility='public', published_at=?, updated_at=?
                        WHERE id=? AND user_id=?
                        """,
                        (published_at, published_at, set_id, user_id),
                    )
                    record_activity(db, user_id, "problem_set.published", {"set_id": set_id})
                self.send_json(200, {"ok": True, "visibility": "public", "published_at": published_at})
                return

            if action == "unpublish" and len(parts) == 4:
                with connect() as db:
                    cursor = db.execute(
                        """
                        UPDATE problem_sets SET visibility='private', updated_at=?
                        WHERE id=? AND user_id=? AND visibility='public'
                        """,
                        (now_iso(), set_id, user_id),
                    )
                    if cursor.rowcount == 0:
                        current = db.execute(
                            "SELECT visibility FROM problem_sets WHERE id=? AND user_id=?",
                            (set_id, user_id),
                        ).fetchone()
                        if not current:
                            self.send_json(404, {"ok": False, "error": "Problem set not found."})
                            return
                        if current["visibility"] == "hidden":
                            self.send_json(403, {"ok": False, "error": "This collection is hidden by an administrator."})
                            return
                    record_activity(db, user_id, "problem_set.unpublished", {"set_id": set_id})
                self.send_json(200, {"ok": True, "visibility": "private"})
                return

            if action == "update" and len(parts) == 4:
                try:
                    name, description = normalize_problem_set_fields(payload)
                except ValueError as error:
                    self.send_json(400, {"ok": False, "error": str(error)})
                    return
                try:
                    with connect() as db:
                        cursor = db.execute(
                            """
                            UPDATE problem_sets SET name=?, description=?, updated_at=?
                            WHERE id=? AND user_id=?
                            """,
                            (name, description, now_iso(), set_id, user_id),
                        )
                        if cursor.rowcount == 0:
                            self.send_json(404, {"ok": False, "error": "Problem set not found."})
                            return
                except sqlite3.IntegrityError:
                    self.send_json(409, {"ok": False, "error": "A problem set with this name already exists."})
                    return
                self.send_json(200, {"ok": True})
                return

            if action == "delete" and len(parts) == 4:
                with connect() as db:
                    cursor = db.execute(
                        "DELETE FROM problem_sets WHERE id=? AND user_id=?",
                        (set_id, user_id),
                    )
                    if cursor.rowcount == 0:
                        self.send_json(404, {"ok": False, "error": "Problem set not found."})
                        return
                    record_activity(db, user_id, "problem_set.deleted", {"set_id": set_id})
                self.send_json(200, {"ok": True})
                return

            if action == "items" and len(parts) == 4:
                problem_id = payload.get("problem_id")
                if not isinstance(problem_id, str) or not problem_id.strip():
                    self.send_json(400, {"ok": False, "error": "Choose a valid Problem Bank problem."})
                    return
                problem_id = problem_id.strip()[:160]
                with connect() as db:
                    problem_set = db.execute(
                        "SELECT id FROM problem_sets WHERE id=? AND user_id=?",
                        (set_id, user_id),
                    ).fetchone()
                    if not problem_set:
                        self.send_json(404, {"ok": False, "error": "Problem set not found."})
                        return
                    problem = db.execute(
                        "SELECT problem_id FROM problems WHERE problem_id=?",
                        (problem_id,),
                    ).fetchone()
                    if not problem:
                        self.send_json(404, {"ok": False, "error": "Problem not found in the Problem Bank."})
                        return
                    existing = db.execute(
                        "SELECT id FROM problem_set_items WHERE set_id=? AND problem_id=?",
                        (set_id, problem_id),
                    ).fetchone()
                    if existing:
                        self.send_json(409, {"ok": False, "error": "This problem is already in the set."})
                        return
                    item_count = db.execute(
                        "SELECT COUNT(*) FROM problem_set_items WHERE set_id=?",
                        (set_id,),
                    ).fetchone()[0]
                    if item_count >= 250:
                        self.send_json(409, {"ok": False, "error": "A problem set can contain up to 250 problems."})
                        return
                    next_position = db.execute(
                        "SELECT COALESCE(MAX(position), -1) + 1 FROM problem_set_items WHERE set_id=?",
                        (set_id,),
                    ).fetchone()[0]
                    db.execute(
                        """
                        INSERT INTO problem_set_items(set_id, problem_id, position, created_at)
                        VALUES (?, ?, ?, ?)
                        """,
                        (set_id, problem_id, next_position, now_iso()),
                    )
                    db.execute(
                        "UPDATE problem_sets SET updated_at=? WHERE id=? AND user_id=?",
                        (now_iso(), set_id, user_id),
                    )
                self.send_json(201, {"ok": True})
                return

            if action == "items" and len(parts) == 5 and parts[4] == "remove":
                problem_id = payload.get("problem_id")
                if not isinstance(problem_id, str) or not problem_id.strip():
                    self.send_json(400, {"ok": False, "error": "Choose a valid Problem Bank problem."})
                    return
                problem_id = problem_id.strip()[:160]
                with connect() as db:
                    problem_set = db.execute(
                        "SELECT id FROM problem_sets WHERE id=? AND user_id=?",
                        (set_id, user_id),
                    ).fetchone()
                    if not problem_set:
                        self.send_json(404, {"ok": False, "error": "Problem set not found."})
                        return
                    item = db.execute(
                        "SELECT position FROM problem_set_items WHERE set_id=? AND problem_id=?",
                        (set_id, problem_id),
                    ).fetchone()
                    if not item:
                        self.send_json(404, {"ok": False, "error": "Problem not found in this set."})
                        return
                    db.execute(
                        "DELETE FROM problem_set_items WHERE set_id=? AND problem_id=?",
                        (set_id, problem_id),
                    )
                    db.execute(
                        """
                        UPDATE problem_set_items SET position=position-1
                        WHERE set_id=? AND position>?
                        """,
                        (set_id, item["position"]),
                    )
                    db.execute(
                        "UPDATE problem_sets SET updated_at=? WHERE id=? AND user_id=?",
                        (now_iso(), set_id, user_id),
                    )
                self.send_json(200, {"ok": True})
                return

            self.send_json(404, {"ok": False, "error": "Problem set action not found."})
            return

        if path == "/api/mock-contests/start":
            user_id = self.require_user()
            if user_id is None:
                return
            exam_days = payload.get("exam_days")
            if type(exam_days) is not int or exam_days not in (1, 2):
                self.send_json(400, {"ok": False, "error": "Choose a one-day or two-day mock exam."})
                return
            total_questions = 4 if exam_days == 1 else 6
            selected_ids = payload.get("problem_ids")
            if selected_ids is not None and (
                not isinstance(selected_ids, list)
                or len(selected_ids) != total_questions
                or any(not isinstance(problem_id, str) for problem_id in selected_ids)
                or len(set(selected_ids)) != total_questions
            ):
                self.send_json(400, {"ok": False, "error": f"Select exactly {total_questions} different problems."})
                return
            started = datetime.now(timezone.utc)
            deadline = started + timedelta(minutes=270)
            with connect() as db:
                active = db.execute(
                    "SELECT id FROM mock_contests WHERE user_id=? AND status='in_progress'",
                    (user_id,),
                ).fetchone()
                if active:
                    refresh_mock_contest_state(db, active["id"])
                    active_status = db.execute(
                        "SELECT status FROM mock_contests WHERE id=?",
                        (active["id"],),
                    ).fetchone()
                    if active_status and active_status["status"] == "in_progress":
                        self.send_json(409, {"ok": False, "error": "Finish your current mock exam before starting another."})
                        return
                problem_rows = db.execute(
                    """
                    SELECT problem_id, title, competition, domain, problem_type, topics_json,
                           difficulty_score, source_booklet, booklet_source,
                           problem_text_en, problem_text_original, images_json
                    FROM problems
                    WHERE COALESCE(problem_text_en, problem_text_original, '') <> ''
                    """
                ).fetchall()
                try:
                    if selected_ids is not None:
                        plan = build_selected_mock_problem_plan(problem_rows, selected_ids, exam_days)
                    else:
                        plan = build_mock_problem_plan(problem_rows, exam_days)
                except ValueError as error:
                    self.send_json(400 if selected_ids is not None else 503, {"ok": False, "error": str(error)})
                    return
                problem_ids = [item["problem_id"] for item in plan]
                cursor = db.execute(
                    """
                    INSERT INTO mock_contests(
                        user_id, duration_minutes, problem_count, exam_days, problem_ids_json,
                        status, started_at, deadline_at, created_at
                    ) VALUES (?, 270, ?, ?, ?, 'in_progress', ?, ?, ?)
                    """,
                    (
                        user_id, total_questions, exam_days, json.dumps(problem_ids),
                        started.isoformat(), deadline.isoformat(), now_iso(),
                    ),
                )
                contest_id = cursor.lastrowid
                for day_number in range(1, exam_days + 1):
                    if day_number == 1:
                        db.execute(
                            """
                            INSERT INTO mock_contest_days(
                                contest_id, day_number, status, started_at, deadline_at
                            ) VALUES (?, ?, 'in_progress', ?, ?)
                            """,
                            (contest_id, day_number, started.isoformat(), deadline.isoformat()),
                        )
                    else:
                        db.execute(
                            "INSERT INTO mock_contest_days(contest_id, day_number, status) VALUES (?, ?, 'not_started')",
                            (contest_id, day_number),
                        )
                for item in plan:
                    db.execute(
                        """
                        INSERT INTO mock_contest_answers(
                            contest_id, user_id, problem_id, day_number
                        ) VALUES (?, ?, ?, ?)
                        """,
                        (contest_id, user_id, item["problem_id"], item["day_number"]),
                    )
                record_activity(db, user_id, "mock_contest.started", {
                    "contest_id": contest_id, "exam_days": exam_days,
                    "problem_count": total_questions, "minutes_per_day": 270,
                })
            self.send_json(201, {
                "ok": True, "contest_id": contest_id, "exam_days": exam_days,
                "day_number": 1, "deadline_at": deadline.isoformat(),
            })
            return

        if path == "/api/mock-contests/start-day":
            user_id = self.require_user()
            if user_id is None:
                return
            try:
                contest_id = int(payload.get("contest_id"))
                day_number = int(payload.get("day_number"))
            except (TypeError, ValueError):
                self.send_json(400, {"ok": False, "error": "A valid contest and day are required."})
                return
            if day_number not in (1, 2):
                self.send_json(400, {"ok": False, "error": "Choose Day 1 or Day 2."})
                return
            with connect() as db:
                contest = db.execute(
                    "SELECT exam_days, status FROM mock_contests WHERE id=? AND user_id=?",
                    (contest_id, user_id),
                ).fetchone()
                if not contest:
                    self.send_json(404, {"ok": False, "error": "Mock exam not found."})
                    return
                if contest["status"] != "in_progress" or day_number > int(contest["exam_days"]):
                    self.send_json(409, {"ok": False, "error": "This exam day is not available."})
                    return
                days = refresh_mock_contest_state(db, contest_id)
                day = next(item for item in days if item["day_number"] == day_number)
                if day["status"] == "in_progress":
                    self.send_json(200, {"ok": True, "deadline_at": day["deadline_at"], "day_number": day_number})
                    return
                if day["status"] != "not_started":
                    self.send_json(409, {"ok": False, "error": "This exam day has already ended."})
                    return
                if day_number == 2:
                    first_day = next(item for item in days if item["day_number"] == 1)
                    if first_day["status"] not in {"submitted", "expired"}:
                        self.send_json(409, {"ok": False, "error": "Submit Day 1 before starting Day 2."})
                        return
                started = datetime.now(timezone.utc)
                deadline = started + timedelta(minutes=270)
                db.execute(
                    """
                    UPDATE mock_contest_days
                    SET status='in_progress', started_at=?, deadline_at=?
                    WHERE contest_id=? AND day_number=? AND status='not_started'
                    """,
                    (started.isoformat(), deadline.isoformat(), contest_id, day_number),
                )
                record_activity(db, user_id, "mock_contest.day_started", {
                    "contest_id": contest_id, "day_number": day_number,
                })
            self.send_json(200, {"ok": True, "deadline_at": deadline.isoformat(), "day_number": day_number})
            return

        if path == "/api/mock-contests/save-answer":
            user_id = self.require_user()
            if user_id is None:
                return
            try:
                contest_id = int(payload.get("contest_id"))
                day_number = int(payload.get("day_number"))
            except (TypeError, ValueError):
                self.send_json(400, {"ok": False, "error": "A valid contest and day are required."})
                return
            problem_id = str(payload.get("problem_id", "")).strip()
            solution = payload.get("solution_text", "")
            images = payload.get("images", [])
            if day_number not in (1, 2) or not problem_id or not isinstance(solution, str) or len(solution) > 30000:
                self.send_json(400, {"ok": False, "error": "Check the exam day, problem, and solution text."})
                return
            if not isinstance(images, list) or len(images) > 3:
                self.send_json(400, {"ok": False, "error": "Upload no more than three images per answer."})
                return
            for image_data in images:
                if not isinstance(image_data, str) or len(image_data) > 1400000:
                    self.send_json(400, {"ok": False, "error": "Each image must be 1 MB or smaller."})
                    return
                match = re.fullmatch(r"data:image/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})", image_data)
                if not match:
                    self.send_json(400, {"ok": False, "error": "Use PNG, JPEG, or WebP images."})
                    return
                try:
                    data = base64.b64decode(match.group(2), validate=True)
                except (ValueError, base64.binascii.Error):
                    self.send_json(400, {"ok": False, "error": "An image could not be read."})
                    return
                if len(data) > 1024 * 1024:
                    self.send_json(400, {"ok": False, "error": "Each image must be 1 MB or smaller."})
                    return
            with connect() as db:
                contest = db.execute(
                    "SELECT status FROM mock_contests WHERE id=? AND user_id=?",
                    (contest_id, user_id),
                ).fetchone()
                if not contest:
                    self.send_json(404, {"ok": False, "error": "Mock exam not found."})
                    return
                days = refresh_mock_contest_state(db, contest_id)
                day = next((item for item in days if item["day_number"] == day_number), None)
                if not day or day["status"] != "in_progress":
                    self.send_json(409, {"ok": False, "error": "This exam day is not active."})
                    return
                cursor = db.execute(
                    """
                    UPDATE mock_contest_answers
                    SET solution_text=?, images_json=?
                    WHERE contest_id=? AND user_id=? AND day_number=? AND problem_id=?
                    """,
                    (solution, json.dumps(images), contest_id, user_id, day_number, problem_id),
                )
                if cursor.rowcount == 0:
                    self.send_json(404, {"ok": False, "error": "Question not found in this exam day."})
                    return
            self.send_json(200, {"ok": True})
            return

        if path == "/api/mock-contests/submit-day":
            user_id = self.require_user()
            if user_id is None:
                return
            try:
                contest_id = int(payload.get("contest_id"))
                day_number = int(payload.get("day_number"))
            except (TypeError, ValueError):
                self.send_json(400, {"ok": False, "error": "A valid contest and day are required."})
                return
            if day_number not in (1, 2):
                self.send_json(400, {"ok": False, "error": "Choose Day 1 or Day 2."})
                return
            with connect() as db:
                contest = db.execute(
                    "SELECT status FROM mock_contests WHERE id=? AND user_id=?",
                    (contest_id, user_id),
                ).fetchone()
                if not contest:
                    self.send_json(404, {"ok": False, "error": "Mock exam not found."})
                    return
                if contest["status"] != "in_progress":
                    self.send_json(409, {"ok": False, "error": "This mock exam has already ended."})
                    return
                days = refresh_mock_contest_state(db, contest_id)
                day = next((item for item in days if item["day_number"] == day_number), None)
                if day and day["status"] == "expired":
                    current = db.execute(
                        "SELECT status FROM mock_contests WHERE id=?",
                        (contest_id,),
                    ).fetchone()
                    record_activity(db, user_id, "mock_contest.day_expired", {
                        "contest_id": contest_id, "day_number": day_number,
                        "exam_status": current["status"],
                    })
                    self.send_json(200, {
                        "ok": True, "day_status": "expired",
                        "exam_status": current["status"], "days": days,
                    })
                    return
                if not day or day["status"] != "in_progress":
                    self.send_json(409, {"ok": False, "error": "This exam day is not active."})
                    return
                db.execute(
                    """
                    UPDATE mock_contest_days SET status='submitted', submitted_at=?
                    WHERE contest_id=? AND day_number=? AND status='in_progress'
                    """,
                    (now_iso(), contest_id, day_number),
                )
                days = refresh_mock_contest_state(db, contest_id)
                current = db.execute(
                    "SELECT status FROM mock_contests WHERE id=?",
                    (contest_id,),
                ).fetchone()
                record_activity(db, user_id, "mock_contest.day_submitted", {
                    "contest_id": contest_id, "day_number": day_number,
                    "exam_status": current["status"],
                })
            self.send_json(200, {
                "ok": True, "day_status": "submitted", "exam_status": current["status"],
                "days": days,
            })
            return

        if path == "/api/admin/mock-contests/submissions":
            admin_id = self.require_admin()
            if admin_id is None:
                return
            with connect() as db:
                rows = db.execute(
                    """
                    SELECT c.id, c.user_id, u.display_name, c.problem_ids_json, c.status,
                           c.duration_minutes, c.problem_count, c.exam_days, c.started_at, c.submitted_at
                    FROM mock_contests c JOIN users u ON u.id=c.user_id
                    WHERE c.status='submitted'
                    ORDER BY c.submitted_at ASC
                    LIMIT 100
                    """
                ).fetchall()
                result = []
                for row in rows:
                    days = db.execute(
                        """
                        SELECT day_number, status, started_at, deadline_at, submitted_at
                        FROM mock_contest_days WHERE contest_id=? ORDER BY day_number
                        """,
                        (row["id"],),
                    ).fetchall()
                    answers = db.execute(
                        """
                        SELECT a.problem_id, a.day_number, a.solution_text, a.images_json,
                               p.title, p.competition, p.domain, p.problem_text_en,
                               p.problem_text_original, p.images_json AS problem_images,
                               p.difficulty_score
                        FROM mock_contest_answers a
                        JOIN problems p ON p.problem_id=a.problem_id
                        WHERE a.contest_id=? AND a.user_id=?
                        ORDER BY a.day_number, a.id
                        """,
                        (row["id"], row["user_id"]),
                    ).fetchall()
                    result.append({
                        **dict(row),
                        "problem_ids": json.loads(row["problem_ids_json"]),
                        "days": [dict(day) for day in days],
                        "answers": [{
                            **dict(answer),
                            "images": json.loads(answer["images_json"] or "[]"),
                            "problem_images": json.loads(answer["problem_images"] or "[]"),
                        } for answer in answers],
                    })
            self.send_json(200, {"ok": True, "submissions": result})
            return

        if path == "/api/admin/mock-contests/assess":
            admin_id = self.require_admin()
            if admin_id is None:
                return
            try:
                contest_id = int(payload.get("contest_id"))
                scores = payload.get("scores")
            except (TypeError, ValueError):
                self.send_json(400, {"ok": False, "error": "A valid contest ID is required."})
                return
            if not isinstance(scores, dict):
                self.send_json(400, {"ok": False, "error": "Provide a 0–7 score for every problem."})
                return
            with connect() as db:
                contest = db.execute(
                    "SELECT user_id, problem_ids_json, status, problem_count FROM mock_contests WHERE id=?",
                    (contest_id,),
                ).fetchone()
                if not contest or contest["status"] != "submitted":
                    self.send_json(404, {"ok": False, "error": "Submitted mock exam not found."})
                    return
                problem_ids = json.loads(contest["problem_ids_json"])
                try:
                    total_score = mock_contest_score(problem_ids, scores)
                except ValueError as error:
                    self.send_json(400, {"ok": False, "error": str(error)})
                    return
                now = now_iso()
                for problem_id in problem_ids:
                    db.execute(
                        """
                        UPDATE mock_contest_answers
                        SET score=?, is_correct=?, assessed_at=?
                        WHERE contest_id=? AND problem_id=?
                        """,
                        (
                            scores[problem_id],
                            1 if scores[problem_id] == 7 else 0,
                            now,
                            contest_id,
                            problem_id,
                        ),
                    )
                db.execute(
                    """
                    UPDATE mock_contest_days SET status='evaluated', assessed_at=?
                    WHERE contest_id=? AND status IN ('submitted', 'expired')
                    """,
                    (now, contest_id),
                )
                db.execute(
                    """
                    UPDATE mock_contests
                    SET status='evaluated', score=?, results_json=?, assessed_at=?, assessed_by=?
                    WHERE id=?
                    """,
                    (total_score, json.dumps(scores), now, admin_id, contest_id),
                )
                record_admin_audit(
                    db, admin_id, "mock_contest.assessed", "mock_contest", contest_id,
                    {"score": total_score, "maximum": int(contest["problem_count"]) * 7},
                )
                record_activity(db, contest["user_id"], "mock_contest.evaluated", {
                    "contest_id": contest_id, "score": total_score,
                    "maximum": int(contest["problem_count"]) * 7,
                })
            self.send_json(200, {
                "ok": True, "contest_id": contest_id,
                "score": total_score, "maximum_score": int(contest["problem_count"]) * 7,
            })
            return

        if path == "/api/admin/weekly-challenge/assess":
            admin_id = self.require_admin()
            if admin_id is None:
                return
            try:
                submission_id = int(payload.get("submission_id"))
            except (TypeError, ValueError):
                self.send_json(400, {"ok": False, "error": "A valid submission ID is required."})
                return
            decision = str(payload.get("decision", "")).strip().lower()
            score = payload.get("score")
            if decision not in {"verified", "rejected"}:
                self.send_json(400, {"ok": False, "error": "Choose verified or rejected."})
                return
            if decision == "verified" and (isinstance(score, bool) or not isinstance(score, int) or not 0 <= score <= 10):
                self.send_json(400, {"ok": False, "error": "Verified scores must be whole numbers from 0 to 10."})
                return
            if decision == "rejected":
                score = None
            with connect() as db:
                row = db.execute(
                    "SELECT week_start, user_id FROM weekly_submissions WHERE id=?",
                    (submission_id,),
                ).fetchone()
                if not row:
                    self.send_json(404, {"ok": False, "error": "Submission not found."})
                    return
                db.execute(
                    """
                    UPDATE weekly_submissions
                    SET score=?, verification_status=?, assessed_at=?, assessed_by=?
                    WHERE id=?
                    """,
                    (score, decision, now_iso(), admin_id, submission_id),
                )
                record_admin_audit(
                    db, admin_id, "weekly_challenge.submission_assessed",
                    "weekly_submission", submission_id,
                    {"decision": decision, "score": score, "week_start": row["week_start"]},
                )
                record_activity(db, row["user_id"], "weekly_challenge.assessed", {
                    "week_start": row["week_start"], "verification_status": decision,
                })
            self.send_json(200, {"ok": True, "submission_id": submission_id,
                                 "verification_status": decision, "score": score})
            return

        if path == "/api/admin/weekly-challenge/announce-results":
            admin_id = self.require_admin()
            if admin_id is None:
                return
            try:
                week_start = str(payload.get("week_start", ""))
                datetime.strptime(week_start, "%Y-%m-%d")
            except (TypeError, ValueError):
                self.send_json(400, {"ok": False, "error": "A valid week start date is required."})
                return
            with connect() as db:
                challenge = db.execute(
                    "SELECT status, week_end FROM weekly_challenges WHERE week_start=?",
                    (week_start,),
                ).fetchone()
                if not challenge:
                    self.send_json(404, {"ok": False, "error": "Weekly Challenge not found."})
                    return
                if datetime.now(timezone.utc).date().isoformat() < challenge["week_end"]:
                    self.send_json(409, {"ok": False, "error": "Results cannot be announced before the challenge closes."})
                    return
                pending = db.execute(
                    """
                    SELECT COUNT(*) AS total FROM weekly_submissions
                    WHERE week_start=? AND verification_status='pending'
                    """,
                    (week_start,),
                ).fetchone()["total"]
                if pending:
                    self.send_json(409, {"ok": False, "error": "Assess all submitted solutions before announcing results."})
                    return
                db.execute(
                    """
                    UPDATE weekly_challenges
                    SET status='finalized', results_announced_at=?
                    WHERE week_start=?
                    """,
                    (now_iso(), week_start),
                )
                db.execute(
                    "UPDATE weekly_submissions SET images_json='[]' WHERE week_start=?",
                    (week_start,),
                )
                record_admin_audit(
                    db, admin_id, "weekly_challenge.results_announced",
                    "weekly_challenge", week_start,
                )
            self.send_json(200, {"ok": True, "week_start": week_start, "status": "finalized"})
            return

        if path == "/api/weekly-challenge/submit":
            user_id = self.require_user()
            if user_id is None:
                return
            solution = payload.get("solution_text", "")
            if not isinstance(solution, str) or len(solution.strip()) < 1 or len(solution) > 30000:
                self.send_json(400, {"ok": False, "error": "Write a solution between 1 and 30,000 characters."})
                return
            images = payload.get("images", [])
            if not isinstance(images, list) or len(images) > 3:
                self.send_json(400, {"ok": False, "error": "Upload no more than three solution images."})
                return
            for image_data in images:
                if not isinstance(image_data, str) or len(image_data) > 1400000:
                    self.send_json(400, {"ok": False, "error": "Each solution image must be 1 MB or smaller."})
                    return
                image_match = re.fullmatch(r"data:image/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})", image_data)
                if not image_match:
                    self.send_json(400, {"ok": False, "error": "Use PNG, JPEG, or WebP solution images."})
                    return
                try:
                    image_bytes = base64.b64decode(image_match.group(2), validate=True)
                except (ValueError, base64.binascii.Error):
                    self.send_json(400, {"ok": False, "error": "A solution image could not be read."})
                    return
                if len(image_bytes) > 1024 * 1024:
                    self.send_json(400, {"ok": False, "error": "Each solution image must be 1 MB or smaller."})
                    return
            opt_in = payload.get("leaderboard_opt_in", False)
            if not isinstance(opt_in, bool):
                self.send_json(400, {"ok": False, "error": "Invalid leaderboard preference."})
                return
            week_start, week_end = weekly_period()
            with connect() as db:
                ensure_weekly_challenge(db, week_start, week_end)
                challenge = db.execute(
                    "SELECT status FROM weekly_challenges WHERE week_start=?",
                    (week_start,),
                ).fetchone()
                if not challenge or challenge["status"] != "open" or datetime.now(timezone.utc).date().isoformat() >= week_end:
                    self.send_json(409, {"ok": False, "error": "This Weekly Challenge is closed."})
                    return
                db.execute(
                    """
                    INSERT INTO weekly_submissions(
                        week_start, user_id, solution_text, images_json, leaderboard_opt_in, submitted_at
                    ) VALUES (?, ?, ?, ?, ?, ?)
                    ON CONFLICT(week_start, user_id) DO UPDATE SET
                        solution_text=excluded.solution_text,
                        images_json=excluded.images_json,
                        leaderboard_opt_in=excluded.leaderboard_opt_in,
                        submitted_at=excluded.submitted_at,
                        score=NULL, verification_status='pending',
                        assessed_at=NULL, assessed_by=NULL
                    """,
                    (week_start, user_id, solution.strip(), json.dumps(images), int(opt_in), now_iso()),
                )
                record_activity(db, user_id, "weekly_challenge.submitted", {
                    "week_start": week_start,
                    "leaderboard_opt_in": opt_in,
                })
            self.send_json(200, {"ok": True, "week_start": week_start, "verification_status": "pending"})
            return

        if path == "/api/weekly-challenge/leaderboard-preference":
            user_id = self.require_user()
            if user_id is None:
                return
            opt_in = payload.get("leaderboard_opt_in")
            if not isinstance(opt_in, bool):
                self.send_json(400, {"ok": False, "error": "Invalid leaderboard preference."})
                return
            week_start, _ = weekly_period()
            with connect() as db:
                cursor = db.execute(
                    """
                    UPDATE weekly_submissions SET leaderboard_opt_in=?
                    WHERE week_start=? AND user_id=?
                    """,
                    (int(opt_in), week_start, user_id),
                )
                if cursor.rowcount < 1:
                    self.send_json(404, {"ok": False, "error": "Submit a solution before changing this preference."})
                    return
                record_activity(db, user_id, "weekly_challenge.leaderboard_preference", {
                    "week_start": week_start, "leaderboard_opt_in": opt_in,
                })
            self.send_json(200, {"ok": True, "leaderboard_opt_in": opt_in})
            return

        if path == "/api/daily-problem/participation":
            user_id = self.require_user()
            if user_id is None:
                return
            status = str(payload.get("status", "")).strip().lower()
            if status not in {"solved", "attempted", "skipped"}:
                self.send_json(400, {"ok": False, "error": "Choose Solved, Attempted, or Skipped."})
                return
            today = utc_date_string()
            with connect() as db:
                problem_id = ensure_daily_problem(db, today)
                if not problem_id:
                    self.send_json(503, {"ok": False, "error": "Daily Problem is not available yet."})
                    return
                db.execute(
                    """
                    INSERT INTO daily_participation(user_id, utc_date, status, created_at)
                    VALUES (?, ?, ?, ?)
                    ON CONFLICT(user_id, utc_date) DO UPDATE SET
                        status=excluded.status
                    """,
                    (user_id, today, status, now_iso()),
                )
                record_activity(db, user_id, "daily_problem.participation", {
                    "date": today, "status": status,
                })
                streak = daily_streak_payload(db, user_id, today)
            self.send_json(200, {
                "ok": True, "utc_date": today, "status": status, "streak": streak,
            })
            return

        if path == "/api/profile/update":
            user_id = self.require_user()
            if user_id is None:
                return
            display_name = str(payload.get("display_name", "")).strip()
            bio = str(payload.get("bio", "")).strip()
            if not 2 <= len(display_name) <= 48:
                self.send_json(400, {"ok": False, "error": "Name must contain between 2 and 48 characters."})
                return
            if len(bio) > 180:
                self.send_json(400, {"ok": False, "error": "Bio must be 180 characters or fewer."})
                return
            show_solved = payload.get("show_solved_on_card", True)
            if not isinstance(show_solved, bool):
                self.send_json(400, {"ok": False, "error": "Invalid player card preference."})
                return

            avatar_value = payload.get("avatar_data", "__keep__")
            if avatar_value != "__keep__" and avatar_value is not None:
                if not isinstance(avatar_value, str) or len(avatar_value) > 360000:
                    self.send_json(400, {"ok": False, "error": "Profile image is too large. Choose a smaller image."})
                    return
                match = re.fullmatch(r"data:image/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})", avatar_value)
                if not match:
                    self.send_json(400, {"ok": False, "error": "Use a PNG, JPEG or WebP profile image."})
                    return
                try:
                    image_bytes = base64.b64decode(match.group(2), validate=True)
                except (ValueError, base64.binascii.Error):
                    self.send_json(400, {"ok": False, "error": "The profile image could not be read."})
                    return
                if len(image_bytes) > MAX_PROFILE_AVATAR_BYTES:
                    self.send_json(400, {"ok": False, "error": "Profile image must be 256 KB or smaller."})
                    return
                image_type = match.group(1)
                valid_image = (
                    image_type == "png" and image_bytes.startswith(b"\x89PNG\r\n\x1a\n")
                    or image_type == "jpeg" and image_bytes.startswith(b"\xff\xd8\xff")
                    or image_type == "webp" and image_bytes.startswith(b"RIFF") and image_bytes[8:12] == b"WEBP"
                )
                if not valid_image:
                    self.send_json(400, {"ok": False, "error": "The image content does not match its file type."})
                    return
            with connect() as db:
                previous = db.execute(
                    "SELECT display_name, bio, avatar_data, show_solved_on_card FROM users WHERE id=?",
                    (user_id,),
                ).fetchone()
                if not previous:
                    self.send_json(404, {"ok": False, "error": "Profile not found."})
                    return
                if avatar_value == "__keep__":
                    avatar_value = previous["avatar_data"]
                db.execute(
                    """
                    UPDATE users SET display_name=?, bio=?, avatar_data=?, show_solved_on_card=?
                    WHERE id=?
                    """,
                    (display_name, bio, avatar_value, 1 if show_solved else 0, user_id),
                )
                changed = {
                    "name": previous["display_name"] != display_name,
                    "bio": (previous["bio"] or "") != bio,
                    "avatar": previous["avatar_data"] != avatar_value,
                    "card_preference": bool(previous["show_solved_on_card"]) != show_solved,
                }
                record_activity(db, user_id, "profile.updated", changed)
                profile = profile_payload(user_id, db)
            self.send_json(200, {"ok": True, "profile": profile})
            return

        if path == "/api/profile/location-sharing":
            user_id = self.require_user()
            if user_id is None:
                return
            enabled = payload.get("enabled")
            if not isinstance(enabled, bool):
                self.send_json(400, {"ok": False, "error": "Choose whether to enable location sharing."})
                return
            if enabled:
                try:
                    latitude, longitude = normalize_visitor_coordinates(
                        payload.get("latitude"), payload.get("longitude")
                    )
                except ValueError as error:
                    self.send_json(400, {"ok": False, "error": str(error)})
                    return
            with connect() as db:
                if enabled:
                    db.execute("DELETE FROM visitor_locations WHERE user_id=?", (user_id,))
                    db.execute("UPDATE users SET location_sharing_enabled=1 WHERE id=?", (user_id,))
                    db.execute(
                        """
                        INSERT INTO visitor_locations(
                            share_id_hash, user_id, latitude, longitude, shared_at, expires_at
                        ) VALUES (?, ?, ?, ?, ?, ?)
                        """,
                        (
                            visitor_share_id_hash(secrets.token_urlsafe(32)), user_id,
                            latitude, longitude, now_iso(), int(time.time()) + VISITOR_LOCATION_RETENTION_SECONDS,
                        ),
                    )
                else:
                    db.execute("UPDATE users SET location_sharing_enabled=0 WHERE id=?", (user_id,))
                    db.execute("DELETE FROM visitor_locations WHERE user_id=?", (user_id,))
            self.send_json(200, {
                "ok": True, "location_sharing_enabled": enabled,
                "retention_days": 30, "precision": "approximate_10km",
            })
            return

        if path == "/api/visitor-locations":
            share_id = str(payload.get("share_id", "")).strip().lower()
            if not re.fullmatch(
                r"[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}",
                share_id,
            ):
                self.send_json(400, {"ok": False, "error": "Invalid sharing token."})
                return
            if payload.get("consent_version") != VISITOR_LOCATION_CONSENT_VERSION:
                self.send_json(400, {"ok": False, "error": "Please review the location-sharing notice and try again."})
                return
            try:
                latitude, longitude = normalize_visitor_coordinates(
                    payload.get("latitude"),
                    payload.get("longitude"),
                )
            except ValueError as error:
                self.send_json(400, {"ok": False, "error": str(error)})
                return

            now = int(time.time())
            with connect() as db:
                db.execute("DELETE FROM visitor_locations WHERE expires_at <= ?", (now,))
                db.execute(
                    """
                    INSERT INTO visitor_locations(
                        share_id_hash, latitude, longitude, shared_at, expires_at
                    ) VALUES (?, ?, ?, ?, ?)
                    ON CONFLICT(share_id_hash) DO UPDATE SET
                        latitude=excluded.latitude,
                        longitude=excluded.longitude,
                        shared_at=excluded.shared_at,
                        expires_at=excluded.expires_at
                    """,
                    (
                        visitor_share_id_hash(share_id),
                        latitude,
                        longitude,
                        now_iso(),
                        now + VISITOR_LOCATION_RETENTION_SECONDS,
                    ),
                )
                db.execute(
                    """
                    DELETE FROM visitor_locations
                    WHERE id NOT IN (
                        SELECT id FROM visitor_locations
                        ORDER BY shared_at DESC, id DESC
                        LIMIT 500
                    )
                    """
                )
            self.send_json(201, {
                "ok": True,
                "retention_days": 30,
                "precision": "approximate_10km",
            })
            return

        if path == "/api/visitor-locations/delete":
            share_id = str(payload.get("share_id", "")).strip().lower()
            if not re.fullmatch(
                r"[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}",
                share_id,
            ):
                self.send_json(400, {"ok": False, "error": "Invalid sharing token."})
                return
            with connect() as db:
                db.execute(
                    "DELETE FROM visitor_locations WHERE share_id_hash=?",
                    (visitor_share_id_hash(share_id),),
                )
            self.send_json(200, {"ok": True})
            return

        if path == "/api/admin/community-collection-reports/action":
            admin_id = self.require_admin()
            if admin_id is None:
                return
            try:
                report_id = int(payload.get("report_id"))
            except (TypeError, ValueError):
                self.send_json(400, {"ok": False, "error": "A valid community report ID is required."})
                return
            action = str(payload.get("action", "")).strip().lower()
            note = str(payload.get("admin_note", "")).strip()
            if action not in {"dismiss", "hide", "delete"} or len(note) > 1000:
                self.send_json(400, {"ok": False, "error": "Choose a valid review action and note."})
                return
            with connect() as db:
                report = db.execute(
                    """
                    SELECT id, collection_id, collection_owner_user_id, collection_name,
                           reporter_user_id, status
                    FROM problem_collection_reports WHERE id=?
                    """,
                    (report_id,),
                ).fetchone()
                if not report:
                    self.send_json(404, {"ok": False, "error": "Community collection report not found."})
                    return
                if report["status"] in {"RESOLVED", "REJECTED"}:
                    self.send_json(409, {"ok": False, "error": "This report has already been reviewed."})
                    return
                moderation = None
                owner_exists = db.execute(
                    "SELECT id FROM users WHERE id=?",
                    (report["collection_owner_user_id"],),
                ).fetchone() is not None
                if action == "hide":
                    cursor = db.execute(
                        """
                        UPDATE problem_sets
                        SET visibility='hidden', moderation_status='hidden', moderated_at=?
                        WHERE id=? AND user_id=?
                        """,
                        (now_iso(), report["collection_id"], report["collection_owner_user_id"]),
                    )
                    if cursor.rowcount > 0 and owner_exists:
                        moderation = record_collection_moderation_strike(
                            db, report["collection_owner_user_id"], report["collection_id"], "hidden", admin_id, report_id,
                        )
                elif action == "delete":
                    cursor = db.execute(
                        "DELETE FROM problem_sets WHERE id=? AND user_id=?",
                        (report["collection_id"], report["collection_owner_user_id"]),
                    )
                    if cursor.rowcount > 0 and owner_exists:
                        moderation = record_collection_moderation_strike(
                            db, report["collection_owner_user_id"], report["collection_id"], "deleted", admin_id,
                        )
                status = "REJECTED" if action == "dismiss" else "RESOLVED"
                db.execute(
                    """
                    UPDATE problem_collection_reports
                    SET status=?, action=?, admin_note=?, reviewed_by=?, reviewed_at=?
                    WHERE id=?
                    """,
                    (status, action, note, admin_id, now_iso(), report_id),
                )
                record_admin_audit(
                    db, admin_id, "community_collection.report_reviewed",
                    "community_collection_report", report_id,
                    {
                        "action": action, "collection_id": report["collection_id"],
                        "owner_user_id": report["collection_owner_user_id"],
                        "restricted_until": moderation["restricted_until"] if moderation else None,
                        "strikes": moderation["strikes"] if moderation else None,
                    },
                )
                db.execute(
                    """
                    INSERT INTO moderation_action_log(
                        actor_user_id, actor_role, action, target_type, target_id,
                        details_json, created_at
                    ) VALUES (?, 'admin', 'community_collection.report_reviewed',
                              'community_collection_report', ?, ?, ?)
                    """,
                    (
                        admin_id, str(report_id),
                        json.dumps({"action": action, "collection_id": report["collection_id"]}, ensure_ascii=False),
                        now_iso(),
                    ),
                )
                if report["reporter_user_id"]:
                    record_activity(db, report["reporter_user_id"], "community_collection.report_reviewed", {
                        "report_id": report_id, "status": status,
                    })
            self.send_json(200, {
                "ok": True, "report_id": report_id, "status": status,
                "action": action,
                "publish_restriction": moderation["restricted_until"] if moderation else None,
            })
            return

        if path == "/api/admin/reports/update":
            admin_id = self.require_admin()
            if admin_id is None:
                return
            try:
                report_id = int(payload.get("report_id"))
            except (TypeError, ValueError):
                self.send_json(400, {"ok": False, "error": "A valid report ID is required."})
                return
            status = str(payload.get("status", "")).strip().upper()
            note = str(payload.get("admin_note", "")).strip()
            if status not in {"PENDING", "IN_REVIEW", "RESOLVED", "REJECTED"} or len(note) > 1000:
                self.send_json(400, {"ok": False, "error": "Invalid report status or note."})
                return
            requests_file = DATA_DIR / "feedback" / "edit_requests.json"
            try:
                reports = json.loads(requests_file.read_text(encoding="utf-8")) if requests_file.exists() else []
                if not isinstance(reports, list) or report_id < 0 or report_id >= len(reports) or not isinstance(reports[report_id], dict):
                    self.send_json(404, {"ok": False, "error": "Report not found."})
                    return
                report = reports[report_id]
                report["status"] = status
                report["admin_note"] = note
                report["reviewed_by"] = int(admin_id)
                report["reviewed_at"] = now_iso()
                requests_file.parent.mkdir(parents=True, exist_ok=True)
                temporary = requests_file.with_suffix(".tmp")
                temporary.write_text(json.dumps(reports, ensure_ascii=False, indent=2), encoding="utf-8")
                temporary.replace(requests_file)
            except (OSError, json.JSONDecodeError):
                self.send_json(500, {"ok": False, "error": "Unable to update the report."})
                return
            with connect() as db:
                record_admin_audit(
                    db, admin_id, "report.status_updated", "report", report_id,
                    {"status": status},
                )
                if report.get("reporter_user_id"):
                    record_activity(
                        db, report["reporter_user_id"], "feedback.status_updated",
                        {"report_id": report_id, "status": status},
                    )
            self.send_json(200, {"ok": True, "report_id": report_id, "status": status})
            return

        if path == "/api/auth/google":
            client_id = google_client_id()
            if not client_id:
                self.send_json(503, {
                    "ok": False,
                    "error": "Google sign-in is not configured yet.",
                })
                return

            credential = str(payload.get("credential", "")).strip()
            if not credential or len(credential) > 12000:
                self.send_json(400, {
                    "ok": False,
                    "error": "Google sign-in did not return a valid credential.",
                })
                return

            try:
                identity = verify_google_id_token(credential, client_id)
            except ValueError as error:
                self.send_json(401, {"ok": False, "error": str(error)})
                return
            except RuntimeError as error:
                self.send_json(503, {"ok": False, "error": str(error)})
                return

            try:
                user = resolve_google_account(identity)
            except ValueError as error:
                self.send_json(403, {"ok": False, "error": str(error)})
                return
            except sqlite3.IntegrityError:
                self.send_json(409, {
                    "ok": False,
                    "error": "This Google account is already linked to another profile.",
                })
                return

            with connect() as db:
                record_activity(db, user["id"], "auth.login.google", {})
            self.send_json(
                200,
                {
                    "ok": True,
                    "user": {
                        "id": user["id"],
                        "email": user["email"],
                        "display_name": user["display_name"],
                    },
                },
                self.send_cookie(make_session(user["id"], user["session_version"])),
            )
            return

        if path == "/api/auth/signup":
            name = str(payload.get("name", "")).strip()
            email = str(payload.get("email", "")).strip().lower()
            password = str(payload.get("password", ""))
            if len(name) < 2 or len(name) > 60:
                self.send_json(400, {"ok": False, "error": "Name must be between 2 and 60 characters."})
                return
            if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email) or len(email) > 254:
                self.send_json(400, {"ok": False, "error": "Enter a valid email address."})
                return
            if len(password) < 10 or len(password) > 200:
                self.send_json(400, {"ok": False, "error": "Use a password with at least 10 characters."})
                return
            if not email_api_configuration():
                self.send_json(503, {"ok": False, "error": "Email delivery is not configured yet. Please try again later."})
                return

            salt = secrets.token_bytes(16)
            digest = password_digest(password, salt)
            with connect() as db:
                try:
                    cursor = db.execute(
                        """
                        INSERT INTO users(
                            email, display_name, password_salt, password_hash,
                            created_at, email_verified
                        ) VALUES (?, ?, ?, ?, ?, 0)
                        """,
                        (email, name, salt, digest, now_iso()),
                    )
                    user_id = cursor.lastrowid
                    db.executemany(
                        "INSERT INTO skill_ratings(user_id, skill_key, rating) VALUES (?, ?, 55)",
                        [(user_id, skill) for skill in SKILL_KEYS],
                    )
                    record_activity(db, user_id, "account.created", {"provider": "email"})
                    token = issue_account_token(db, user_id, "verify_email", ACCOUNT_LINK_TOKEN_SECONDS)
                except sqlite3.IntegrityError:
                    self.send_json(409, {"ok": False, "error": "An account with that email already exists."})
                    return
            try:
                send_account_email(email, name, "verify_email", token)
            except Exception as error:
                print("[OI Auth] Verification email delivery failed:", str(error))
                self.send_json(503, {
                    "ok": False,
                    "error": "Your account was created, but the verification email could not be sent. Use the resend option after email delivery is restored.",
                })
                return
            self.send_json(201, {
                "ok": True,
                "email_verification_required": True,
                "message": "Account created. Check your email to verify your address before signing in.",
            })
            return

        if path == "/api/auth/verify-email":
            token = str(payload.get("token", "")).strip()
            if not token or len(token) > 200:
                self.send_json(400, {"ok": False, "error": "This verification link is invalid or has expired."})
                return
            now = int(time.time())
            with connect() as db:
                record = db.execute(
                    """
                    SELECT token_hash, user_id, expires_at, used_at
                    FROM account_tokens WHERE token_hash=? AND purpose='verify_email'
                    """,
                    (account_token_hash(token),),
                ).fetchone()
                if not record or record["used_at"] is not None or int(record["expires_at"]) < now:
                    self.send_json(400, {"ok": False, "error": "This verification link is invalid or has expired."})
                    return
                db.execute(
                    "UPDATE users SET email_verified=1 WHERE id=?",
                    (record["user_id"],),
                )
                record_activity(db, record["user_id"], "account.email_verified", {})
                db.execute(
                    "UPDATE account_tokens SET used_at=? WHERE token_hash=?",
                    (now, record["token_hash"]),
                )
                user = db.execute(
                    "SELECT id, email, display_name, session_version FROM users WHERE id=?",
                    (record["user_id"],),
                ).fetchone()
            with connect() as db:
                record_activity(db, user["id"], "auth.login.success", {"method": "email_verification"})
            self.send_json(
                200,
                {"ok": True, "message": "Email verified successfully.", "user": {
                    "id": user["id"], "email": user["email"], "display_name": user["display_name"]
                }},
                self.send_cookie(make_session(user["id"], user["session_version"])),
            )
            return

        if path == "/api/auth/resend-verification":
            email = str(payload.get("email", "")).strip().lower()
            if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email) or len(email) > 254:
                self.send_json(400, {"ok": False, "error": "Enter a valid email address."})
                return
            if not email_api_configuration():
                self.send_json(503, {"ok": False, "error": "Email delivery is temporarily unavailable."})
                return
            with connect() as db:
                user = db.execute(
                    "SELECT id, email, display_name FROM users WHERE email=? AND email_verified=0",
                    (email,),
                ).fetchone()
                token = None
                if user and token_requests_allowed(db, user["id"], "verify_email"):
                    token = issue_account_token(db, user["id"], "verify_email", ACCOUNT_LINK_TOKEN_SECONDS)
            if user and token:
                try:
                    send_account_email(user["email"], user["display_name"], "verify_email", token)
                except Exception as error:
                    print("[OI Auth] Verification resend failed:", str(error))
            self.send_json(200, {
                "ok": True,
                "message": "If that address belongs to an unverified account, a verification link has been sent.",
            })
            return

        if path == "/api/auth/forgot-password":
            email = str(payload.get("email", "")).strip().lower()
            if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email) or len(email) > 254:
                self.send_json(400, {"ok": False, "error": "Enter a valid email address."})
                return
            if not email_api_configuration():
                self.send_json(503, {"ok": False, "error": "Password recovery email is temporarily unavailable."})
                return
            with connect() as db:
                user = db.execute(
                    "SELECT id, email, display_name FROM users WHERE email=? AND email_verified=1",
                    (email,),
                ).fetchone()
                token = None
                if user and token_requests_allowed(db, user["id"], "reset_password"):
                    token = issue_account_token(db, user["id"], "reset_password", ACCOUNT_LINK_TOKEN_SECONDS)
            if user and token:
                try:
                    send_account_email(user["email"], user["display_name"], "reset_password", token)
                except Exception as error:
                    print("[OI Auth] Password reset email delivery failed:", str(error))
            # Do not reveal whether an account exists for the supplied address.
            self.send_json(200, {
                "ok": True,
                "message": "If a verified account uses that email, a password reset link has been sent.",
            })
            return

        if path == "/api/auth/reset-password":
            token = str(payload.get("token", "")).strip()
            password = str(payload.get("password", ""))
            if not token or len(token) > 200:
                self.send_json(400, {"ok": False, "error": "This password reset link is invalid or has expired."})
                return
            if len(password) < 10 or len(password) > 200:
                self.send_json(400, {"ok": False, "error": "Use a password with at least 10 characters."})
                return
            now = int(time.time())
            salt = secrets.token_bytes(16)
            digest = password_digest(password, salt)
            with connect() as db:
                record = db.execute(
                    """
                    SELECT token_hash, user_id, expires_at, used_at
                    FROM account_tokens WHERE token_hash=? AND purpose='reset_password'
                    """,
                    (account_token_hash(token),),
                ).fetchone()
                if not record or record["used_at"] is not None or int(record["expires_at"]) < now:
                    self.send_json(400, {"ok": False, "error": "This password reset link is invalid or has expired."})
                    return
                db.execute(
                    """
                    UPDATE users
                    SET password_salt=?, password_hash=?, session_version=session_version+1
                    WHERE id=?
                    """,
                    (salt, digest, record["user_id"]),
                )
                db.execute(
                    "UPDATE account_tokens SET used_at=? WHERE user_id=? AND purpose='reset_password' AND used_at IS NULL",
                    (now, record["user_id"]),
                )
                record_activity(db, record["user_id"], "account.password_reset", {})
            self.send_json(200, {
                "ok": True,
                "message": "Your password has been reset. You can now sign in with your new password.",
            })
            return

        if path == "/api/auth/login":
            email = str(payload.get("email", "")).strip().lower()
            password = str(payload.get("password", ""))
            with connect() as db:
                user = db.execute(
                    """
                    SELECT id, email, display_name, password_salt, password_hash,
                           email_verified, session_version
                    FROM users WHERE email=?
                    """,
                    (email,),
                ).fetchone()
            if not user or not hmac.compare_digest(
                password_digest(password, user["password_salt"]),
                user["password_hash"],
            ):
                self.send_json(401, {"ok": False, "error": "Email or password is incorrect."})
                return
            if not int(user["email_verified"]):
                self.send_json(403, {
                    "ok": False,
                    "code": "email_not_verified",
                    "error": "Please verify your email address before signing in.",
                })
                return
            with connect() as db:
                record_activity(db, user["id"], "auth.login.success", {"method": "email"})
            self.send_json(
                200,
                {"ok": True, "user": {"id": user["id"], "email": user["email"], "display_name": user["display_name"]}},
                self.send_cookie(make_session(user["id"], user["session_version"])),
            )
            return

        if path == "/api/auth/logout":
            session_user_id = self.user_id()
            if session_user_id:
                with connect() as db:
                    record_activity(db, session_user_id, "auth.logout", {})
            self.send_json(200, {"ok": True}, self.send_cookie("", clear=True))
            return

        if path == "/api/attempts":
            user_id = self.require_user()
            if user_id is None:
                return
            problem_id = str(payload.get("problem_id", "")).strip()
            result = str(payload.get("result", "")).strip().lower()
            if not problem_id or result not in {"solved", "attempted"}:
                self.send_json(400, {"ok": False, "error": "Choose a valid problem and result."})
                return
            with connect() as db:
                existing_attempt = db.execute(
                    "SELECT id FROM attempts WHERE user_id=? AND problem_id=?",
                    (user_id, problem_id),
                ).fetchone()
                if existing_attempt:
                    self.send_json(409, {"ok": False, "error": "You have already recorded this problem."})
                    return
                problem = db.execute(
                    "SELECT domain, problem_type, difficulty_score FROM problems WHERE problem_id=?",
                    (problem_id,),
                ).fetchone()
                if not problem:
                    self.send_json(404, {"ok": False, "error": "Problem not found."})
                    return
                skill = skill_for_domain(problem["domain"], problem["problem_type"])
                current = db.execute(
                    "SELECT rating, attempts FROM skill_ratings WHERE user_id=? AND skill_key=?",
                    (user_id, skill),
                ).fetchone()
                if not current:
                    current_rating, prior_attempts = 55.0, 0
                    db.execute(
                        "INSERT INTO skill_ratings(user_id, skill_key, rating, attempts, solved) VALUES (?, ?, 55, 0, 0)",
                        (user_id, skill),
                    )
                else:
                    current_rating = float(current["rating"])
                    prior_attempts = int(current["attempts"])
                raw_difficulty = problem["difficulty_score"]
                difficulty = min(100.0, max(0.0, float(raw_difficulty if raw_difficulty is not None else 50.0)))
                expected = 1.0 / (1.0 + math.pow(10.0, (difficulty - current_rating) / 20.0))
                outcome = 1.0 if result == "solved" else 0.5
                k_factor = max(4.0, 14.0 / math.sqrt(prior_attempts + 1))
                updated = min(99.0, max(25.0, current_rating + k_factor * (outcome - expected)))
                db.execute(
                    """
                    UPDATE skill_ratings
                    SET rating=?, attempts=attempts+1,
                        solved=solved+?
                    WHERE user_id=? AND skill_key=?
                    """,
                    (updated, 1 if result == "solved" else 0, user_id, skill),
                )
                db.execute(
                    """
                    INSERT INTO attempts(
                        user_id, problem_id, result, skill_key, rating_before,
                        rating_after, problem_difficulty_at_attempt, created_at
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (user_id, problem_id, result, skill, current_rating, updated, difficulty, now_iso()),
                )
                record_activity(
                    db, user_id, "problem.solved" if result == "solved" else "problem.attempted",
                    {"problem_id": problem_id, "skill": skill},
                )
                db.commit()
                profile = profile_payload(user_id, db)
            self.send_json(201, {"ok": True, "skill": skill, "rating": updated, "profile": profile})
            return

        if path == "/api/reports":
            fields = {
                "problem_id": 120,
                "current_title": 300,
                "suggested_value": 500,
                "description": 2000,
            }
            cleaned = {}
            for field, maximum in fields.items():
                value = str(payload.get(field, "")).strip()
                if field != "description" and not value:
                    self.send_json(400, {"ok": False, "error": f"{field} is required"})
                    return
                if len(value) > maximum:
                    self.send_json(400, {"ok": False, "error": f"{field} exceeds {maximum} characters"})
                    return
                cleaned[field] = value
            issue_type = str(payload.get("issue_type", "")).strip()
            if issue_type not in {"competition", "year", "problem_number", "wrong_problem", "other"}:
                self.send_json(400, {"ok": False, "error": "Invalid issue_type"})
                return
            if not re.fullmatch(r"[A-Za-z0-9._:-]{1,120}", cleaned["problem_id"]):
                self.send_json(400, {"ok": False, "error": "Invalid problem_id"})
                return
            feedback_dir = DATA_DIR / "feedback"
            feedback_dir.mkdir(parents=True, exist_ok=True)
            requests_file = feedback_dir / "edit_requests.json"
            try:
                reports = json.loads(requests_file.read_text(encoding="utf-8")) if requests_file.exists() else []
                if not isinstance(reports, list) or len(reports) >= 10000:
                    reports = []
                reporter_user_id = self.user_id()
                report = {
                    **cleaned,
                    "issue_type": issue_type,
                    "created_at": now_iso(),
                    "status": "PENDING",
                    "reporter_user_id": int(reporter_user_id) if reporter_user_id else None,
                }
                reports.append(report)
                temporary = requests_file.with_suffix(".tmp")
                temporary.write_text(json.dumps(reports, ensure_ascii=False, indent=2), encoding="utf-8")
                temporary.replace(requests_file)
                if reporter_user_id:
                    with connect() as db:
                        record_activity(db, reporter_user_id, "feedback.submitted", {
                            "problem_id": cleaned["problem_id"], "issue_type": issue_type,
                        })
            except (OSError, json.JSONDecodeError):
                self.send_json(500, {"ok": False, "error": "Unable to save report"})
                return
            self.send_json(201, {"ok": True, "report": {key: value for key, value in report.items() if key != "reporter_user_id"}})
            return

        self.send_json(404, {"ok": False, "error": "Not found"})

    def log_message(self, format_string, *args):
        print("[OI API]", format_string % args)


def main():
    init_db()
    server = ThreadingHTTPServer((HOST, PORT), PlatformHandler)
    print(f"Olympiad Intelligence API listening on http://{HOST}:{PORT}")
    print(f"SQLite database: {DB_PATH}")
    print("Local development only: add HTTPS, a production database, password reset, and rate limiting before public deployment.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping Olympiad Intelligence API.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
