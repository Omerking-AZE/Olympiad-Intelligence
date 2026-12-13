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
from urllib.request import Request, urlopen

from platform_store import DATA_DIR, DB_PATH, IMAGE_DIR, SKILL_KEYS, connect, ensure_session_secret, init_db
from solution_grading import grade_solution_with_ai, validate_video_url

HOST = os.getenv("OI_HOST", "127.0.0.1")
PORT = int(os.getenv("OI_PORT", "8000"))
SESSION_COOKIE = "oi_session"
SESSION_SECONDS = 7 * 24 * 60 * 60
ACCOUNT_LINK_TOKEN_SECONDS = 10 * 60
MAX_BODY_BYTES = 64 * 1024
MAX_PROFILE_BODY_BYTES = 512 * 1024
MAX_PROFILE_AVATAR_BYTES = 256 * 1024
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
        "difficulty_score": round(float(row["difficulty_score"] or 50), 1),
        "difficulty_fit": None,
        "student_skill": None,
        "adaptive_score": None,
        "translation_status": row["translation_status"],
        "display_language": "English" if is_english else row["language"],
        "is_machine_translated": row["translation_status"] == "machine_translated_review_needed",
        "images": ["/api/images/" + name for name in image_names],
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


def weekly_challenge_payload(user_id):
    """Return one stable, automatically selected problem for the current UTC week."""
    now = datetime.now(timezone.utc)
    week_start_date = now.date() - timedelta(days=now.weekday())
    week_start = week_start_date.isoformat()
    week_end = (week_start_date + timedelta(days=7)).isoformat()

    with connect() as db:
        challenge = db.execute(
            "SELECT problem_id FROM weekly_challenges WHERE week_start=?",
            (week_start,),
        ).fetchone()
        if not challenge:
            total = int(db.execute(
                "SELECT COUNT(*) FROM problems "
                "WHERE COALESCE(problem_text_en, problem_text_original, '') <> ''"
            ).fetchone()[0])
            if total <= 0:
                return None
            offset = int(hashlib.sha256(week_start.encode("utf-8")).hexdigest(), 16) % total
            chosen = db.execute(
                "SELECT problem_id FROM problems "
                "WHERE COALESCE(problem_text_en, problem_text_original, '') <> '' "
                "ORDER BY problem_id LIMIT 1 OFFSET ?",
                (offset,),
            ).fetchone()
            if not chosen:
                return None
            db.execute(
                "INSERT OR IGNORE INTO weekly_challenges(week_start, problem_id, created_at) "
                "VALUES (?, ?, ?)",
                (week_start, chosen["problem_id"], now_iso()),
            )
            challenge = db.execute(
                "SELECT problem_id FROM weekly_challenges WHERE week_start=?",
                (week_start,),
            ).fetchone()

        problem = db.execute(
            "SELECT * FROM problems WHERE problem_id=?",
            (challenge["problem_id"],),
        ).fetchone()
        if not problem:
            return None
        last = db.execute(
            "SELECT result FROM attempts WHERE user_id=? AND problem_id=?",
            (user_id, challenge["problem_id"]),
        ).fetchone()
        submissions = db.execute(
            "SELECT id, ai_status, ai_score, ai_confidence, created_at "
            "FROM solution_submissions WHERE user_id=? AND problem_id=? "
            "ORDER BY id DESC LIMIT 5",
            (user_id, challenge["problem_id"]),
        ).fetchall()
        problem_data = safe_problem(problem, user_id, db, last["result"] if last else None)

    return {
        "week_start": week_start,
        "week_end": week_end,
        "ends_at": week_end + "T00:00:00+00:00",
        "problem": problem_data,
        "your_submissions": [
            {
                "id": int(row["id"]),
                "ai_status": row["ai_status"],
                "ai_score": row["ai_score"],
                "ai_confidence": row["ai_confidence"],
                "created_at": row["created_at"],
            }
            for row in submissions
        ],
    }


def solution_submission_payload(row):
    try:
        feedback = json.loads(row["ai_feedback_json"]) if row["ai_feedback_json"] else None
    except (TypeError, json.JSONDecodeError):
        feedback = None
    return {
        "id": int(row["id"]),
        "problem_id": row["problem_id"],
        "solution_text": row["solution_text"],
        "video_url": row["video_url"],
        "ai_status": row["ai_status"],
        "ai_score": row["ai_score"],
        "ai_confidence": row["ai_confidence"],
        "ai_feedback": feedback,
        "created_at": row["created_at"],
        "visibility": row["visibility"],
    }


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
        if path == "/api/weekly-challenge":
            user_id = self.require_user()
            if user_id is None:
                return
            challenge = weekly_challenge_payload(user_id)
            if not challenge:
                self.send_json(404, {"ok": False, "error": "No challenge is available yet."})
                return
            self.send_json(200, challenge)
            return

        if path == "/api/solutions":
            user_id = self.require_user()
            if user_id is None:
                return
            params = parse_qs(parsed.query)
            problem_id = str((params.get("problem_id") or [""])[0]).strip()[:120]
            try:
                limit = min(max(int((params.get("limit") or ["10"])[0]), 1), 30)
            except ValueError:
                self.send_json(400, {"ok": False, "error": "Invalid pagination limit."})
                return
            with connect() as db:
                if problem_id:
                    rows = db.execute(
                        "SELECT * FROM solution_submissions "
                        "WHERE user_id=? AND problem_id=? ORDER BY id DESC LIMIT ?",
                        (user_id, problem_id, limit),
                    ).fetchall()
                else:
                    rows = db.execute(
                        "SELECT * FROM solution_submissions "
                        "WHERE user_id=? ORDER BY id DESC LIMIT ?",
                        (user_id, limit),
                    ).fetchall()
            self.send_json(200, {
                "submissions": [solution_submission_payload(row) for row in rows]
            })
            return

        if path == "/api/health":
            with connect() as db:
                count = db.execute("SELECT COUNT(*) FROM problems").fetchone()[0]
            self.send_json(200, {"ok": True, "problems": count, "database": str(DB_PATH.name)})
            return

        if path.startswith("/api/images/"):
            name = unquote(path.rsplit("/", 1)[-1])
            if not re.fullmatch(r"[A-Za-z0-9_-]{1,90}\.png", name):
                self.send_json(404, {"ok": False, "error": "Image not found"})
                return
            target = (IMAGE_DIR / name).resolve()
            if target.parent != IMAGE_DIR.resolve() or not target.is_file():
                self.send_json(404, {"ok": False, "error": "Image not found"})
                return
            content = target.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "image/png")
            self.send_header("Content-Length", str(len(content)))
            self.send_header("Cache-Control", "public, max-age=86400")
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
                    SELECT a.problem_id, a.result, a.skill_key, a.rating_after, a.created_at,
                           p.title, p.domain, p.competition, p.country, p.difficulty_score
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
                    "country": row["country"], "difficulty_score": round(float(row["difficulty_score"] or 50), 1),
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
            try:
                limit = min(max(int(params.get("limit", ["24"])[0]), 1), 50)
                offset = min(max(int(params.get("offset", ["0"])[0]), 0), 1000000)
            except ValueError:
                self.send_json(400, {"ok": False, "error": "Invalid pagination values."})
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
            if unseen:
                clauses.append(
                    "NOT EXISTS (SELECT 1 FROM attempts a WHERE a.user_id=? AND a.problem_id=problems.problem_id)"
                )
                values.append(user_id)
            where = " WHERE " + " AND ".join(clauses) if clauses else ""
            with connect() as db:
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
            self.send_json(200, {"problems": results, "total": total, "limit": limit, "offset": offset, "unseen": unseen})
            return

        self.send_json(404, {"ok": False, "error": "Not found"})

    def do_POST(self):
        if not self.origin_allowed():
            self.send_json(403, {"ok": False, "error": "Origin not allowed"})
            return
        path = urlparse(self.path).path
        try:
            body_limit = (
                MAX_PROFILE_BODY_BYTES if path == "/api/profile/update"
                else 96 * 1024 if path == "/api/solutions"
                else MAX_BODY_BYTES
            )
            payload = self.read_body(max_bytes=body_limit)
        except ValueError as error:
            self.send_json(400, {"ok": False, "error": str(error)})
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

        if path == "/api/solutions":
            user_id = self.require_user()
            if user_id is None:
                return
            problem_id = str(payload.get("problem_id", "")).strip()
            solution_text = str(payload.get("solution_text", "")).strip()
            if not re.fullmatch(r"[A-Za-z0-9._:-]{1,120}", problem_id):
                self.send_json(400, {"ok": False, "error": "Choose a valid problem."})
                return
            if not 20 <= len(solution_text) <= 20000:
                self.send_json(400, {"ok": False, "error": "A solution must contain between 20 and 20,000 characters."})
                return
            try:
                video_url = validate_video_url(payload.get("video_url"))
            except ValueError as error:
                self.send_json(400, {"ok": False, "error": str(error)})
                return

            created_at = now_iso()
            cutoff = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
            with connect() as db:
                problem = db.execute(
                    "SELECT problem_text_en, problem_text_original, solution_text_en, "
                    "solution_text_original, final_answer, domain FROM problems WHERE problem_id=?",
                    (problem_id,),
                ).fetchone()
                if not problem:
                    self.send_json(404, {"ok": False, "error": "Problem not found."})
                    return
                daily_count = int(db.execute(
                    "SELECT COUNT(*) FROM solution_submissions WHERE user_id=? AND created_at>=?",
                    (user_id, cutoff),
                ).fetchone()[0])
                if daily_count >= 3:
                    self.send_json(429, {
                        "ok": False,
                        "error": "You have reached today's solution-review limit. Try again tomorrow.",
                    })
                    return
                cursor = db.execute(
                    """
                    INSERT INTO solution_submissions(
                        user_id, problem_id, solution_text, video_url,
                        ai_status, visibility, created_at
                    ) VALUES (?, ?, ?, ?, 'pending', 'private', ?)
                    """,
                    (user_id, problem_id, solution_text, video_url, created_at),
                )
                submission_id = int(cursor.lastrowid)
                record_activity(db, user_id, "solution.submitted", {
                    "problem_id": problem_id,
                    "has_video_link": bool(video_url),
                })
                db.commit()
                problem_text = problem["problem_text_en"] or problem["problem_text_original"] or ""
                reference_solution = problem["solution_text_en"] or problem["solution_text_original"] or ""
                final_answer = problem["final_answer"] or ""
                domain = problem["domain"] or "Mathematics"

            ai_feedback = None
            ai_status = "awaiting_ai_setup"
            ai_score = None
            ai_confidence = None
            ai_model = None
            try:
                ai_feedback = grade_solution_with_ai(
                    problem_text=problem_text,
                    student_solution=solution_text,
                    reference_solution=reference_solution,
                    final_answer=final_answer,
                    domain=domain,
                )
                if ai_feedback is not None:
                    ai_status = "graded"
                    ai_score = int(ai_feedback["score"])
                    ai_confidence = ai_feedback["confidence"]
                    ai_model = os.getenv("OI_AI_MODEL", "openai/gpt-4o-mini").strip()
            except RuntimeError as error:
                print("[OI AI grading] Submission", submission_id, "could not be graded:", str(error))
                ai_status = "ai_error"

            feedback_json = (
                json.dumps(ai_feedback, ensure_ascii=False, separators=(",", ":"))
                if ai_feedback is not None else None
            )
            with connect() as db:
                db.execute(
                    """
                    UPDATE solution_submissions
                    SET ai_status=?, ai_score=?, ai_confidence=?, ai_feedback_json=?, ai_model=?
                    WHERE id=? AND user_id=?
                    """,
                    (ai_status, ai_score, ai_confidence, feedback_json, ai_model, submission_id, user_id),
                )
                row = db.execute(
                    "SELECT * FROM solution_submissions WHERE id=? AND user_id=?",
                    (submission_id, user_id),
                ).fetchone()
            self.send_json(201, {
                "ok": True,
                "submission": solution_submission_payload(row),
                "ai_enabled": ai_feedback is not None,
                "message": (
                    "Your solution was reviewed. The score is provisional feedback, not an official grade."
                    if ai_feedback is not None
                    else "Your solution was saved privately. AI review will be available after the platform's AI service is configured."
                ),
            })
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
                difficulty = min(max(float(problem["difficulty_score"] or 50), 1), 99)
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
                    INSERT INTO attempts(user_id, problem_id, result, skill_key, rating_after, created_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (user_id, problem_id, result, skill, updated, now_iso()),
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
