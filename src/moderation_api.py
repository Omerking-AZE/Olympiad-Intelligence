"""Role-scoped community moderation, applications, appeals, and audit records."""
from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timedelta, timezone

from platform_store import connect


QUEUE_LABELS = {"community_collections": "Community collections"}
APPLICATION_STATUSES = {"pending", "approved", "rejected", "revoked"}
APPEAL_STATUSES = {"pending", "accepted", "rejected"}


def _now():
    return datetime.now(timezone.utc)


def _now_iso():
    return _now().isoformat()


def _clean_text(value, maximum, field, minimum=0):
    if not isinstance(value, str):
        raise ValueError(field + " must be text.")
    cleaned = " ".join(value.split())
    if len(cleaned) < minimum or len(cleaned) > maximum:
        if minimum:
            raise ValueError(field + " must be between " + str(minimum) + " and " + str(maximum) + " characters.")
        raise ValueError(field + " must be " + str(maximum) + " characters or fewer.")
    if any(ord(char) < 32 and char not in "\t\n" for char in cleaned):
        raise ValueError(field + " contains unsupported characters.")
    return cleaned


def _json(value):
    try:
        result = json.loads(value or "{}")
    except (TypeError, json.JSONDecodeError):
        return {}
    return result if isinstance(result, dict) else {}


def _active_assignment(db, user_id, queue_key):
    if queue_key not in QUEUE_LABELS:
        return False
    row = db.execute(
        """
        SELECT 1
        FROM moderator_applications a
        JOIN moderator_assignments m ON m.user_id=a.user_id
        WHERE a.user_id=? AND a.status='approved'
          AND m.queue_key=? AND m.status='active'
        LIMIT 1
        """,
        (user_id, queue_key),
    ).fetchone()
    return row is not None


def _require_queue(handler, db, user_id, queue_key):
    if not _active_assignment(db, user_id, queue_key):
        handler.send_json(403, {"ok": False, "error": "You are not assigned to this moderation queue."})
        return False
    return True


def _audit(db, actor_id, actor_role, action, target_type, target_id, details=None):
    if actor_role not in {"admin", "moderator", "user"}:
        raise ValueError("Invalid moderation actor.")
    db.execute(
        """
        INSERT INTO moderation_action_log(
            actor_user_id, actor_role, action, target_type, target_id,
            details_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (
            actor_id, actor_role, action, target_type, str(target_id),
            json.dumps(details or {}, ensure_ascii=False), _now_iso(),
        ),
    )


def _record_strike(db, owner_id, collection_id, action, actor_id, actor_role, report_id):
    if action != "hidden":
        raise ValueError("Only hide actions create a community moderation strike.")
    created_at = _now_iso()
    db.execute(
        """
        INSERT INTO collection_moderation_events(
            user_id, collection_id, action, admin_user_id, created_at, report_id
        ) VALUES (?, ?, 'hidden', ?, ?, ?)
        """,
        (owner_id, collection_id, actor_id, created_at, report_id),
    )
    cutoff = (_now() - timedelta(days=180)).isoformat()
    strikes = int(db.execute(
        """
        SELECT COUNT(*) FROM collection_moderation_events
        WHERE user_id=? AND reversed_at IS NULL AND created_at>=?
        """,
        (owner_id, cutoff),
    ).fetchone()[0])
    restricted_until = None
    if strikes >= 3:
        restricted_until = (_now() + timedelta(days=30)).isoformat()
        db.execute(
            """
            INSERT INTO collection_publish_restrictions(
                user_id, restricted_until, strike_count, reason, updated_at
            ) VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET
                restricted_until=excluded.restricted_until,
                strike_count=excluded.strike_count,
                reason=excluded.reason,
                updated_at=excluded.updated_at
            """,
            (
                owner_id, restricted_until, strikes,
                "Repeated community collection policy violations", created_at,
            ),
        )
    _audit(db, actor_id, actor_role, "community_collection.hidden", "collection", collection_id, {
        "report_id": report_id, "owner_user_id": owner_id,
        "strikes": strikes, "restricted_until": restricted_until,
    })
    return {"strikes": strikes, "restricted_until": restricted_until}


def _application_view(row):
    if row is None:
        return None
    return {
        "id": int(row["id"]),
        "status": row["status"],
        "motivation": row["motivation"],
        "reviewer_note": row["reviewer_note"],
        "created_at": row["created_at"],
        "reviewed_at": row["reviewed_at"],
    }


def get_moderation_home(db, user_id):
    application = db.execute(
        """
        SELECT id, status, motivation, reviewer_note, created_at, reviewed_at
        FROM moderator_applications WHERE user_id=?
        ORDER BY created_at DESC, id DESC LIMIT 1
        """,
        (user_id,),
    ).fetchone()
    assignments = [
        {"queue_key": row["queue_key"], "label": QUEUE_LABELS.get(row["queue_key"], row["queue_key"])}
        for row in db.execute(
            """
            SELECT queue_key FROM moderator_assignments
            WHERE user_id=? AND status='active' ORDER BY queue_key
            """,
            (user_id,),
        ).fetchall()
        if row["queue_key"] in QUEUE_LABELS
    ]
    appeal_rows = db.execute(
        """
        SELECT e.id AS moderation_event_id, e.collection_id, s.name AS collection_name,
               e.created_at AS action_date, e.action,
               a.id AS appeal_id, a.appeal_text, a.status AS appeal_status,
               a.review_note, a.created_at AS appeal_created_at, a.reviewed_at
        FROM collection_moderation_events e
        JOIN problem_sets s ON s.id=e.collection_id AND s.user_id=e.user_id
        LEFT JOIN collection_moderation_appeals a ON a.moderation_event_id=e.id
        WHERE e.user_id=? AND e.action='hidden' AND e.reversed_at IS NULL
        ORDER BY e.created_at DESC, e.id DESC LIMIT 30
        """,
        (user_id,),
    ).fetchall()
    appeals = [
        {
            "moderation_event_id": int(row["moderation_event_id"]),
            "collection_id": int(row["collection_id"]),
            "collection_name": row["collection_name"],
            "action_date": row["action_date"],
            "appeal_id": int(row["appeal_id"]) if row["appeal_id"] else None,
            "appeal_text": row["appeal_text"],
            "appeal_status": row["appeal_status"],
            "review_note": row["review_note"],
            "appeal_created_at": row["appeal_created_at"],
            "reviewed_at": row["reviewed_at"],
        }
        for row in appeal_rows
    ]
    return {
        "ok": True,
        "application": _application_view(application),
        "assignments": assignments,
        "is_moderator": bool(assignments and application and application["status"] == "approved"),
        "appeals": appeals,
    }


def list_moderator_queue(db, user_id, status="PENDING"):
    if status not in {"ALL", "PENDING", "IN_REVIEW"}:
        raise ValueError("Choose a valid queue status.")
    rows = db.execute(
        """
        SELECT r.id AS report_id, r.collection_id, r.collection_name,
               r.reason, r.details, r.status, r.created_at
        FROM problem_collection_reports r
        WHERE (?='ALL' OR r.status=?)
          AND r.collection_owner_user_id<>?
          AND (r.reporter_user_id IS NULL OR r.reporter_user_id<>?)
        ORDER BY CASE r.status WHEN 'PENDING' THEN 0 ELSE 1 END,
                 r.created_at ASC, r.id ASC
        LIMIT 100
        """,
        (status, status, user_id, user_id),
    ).fetchall()
    # Deliberately exclude reporter/owner names, IDs, email addresses, profiles,
    # private content, and any contest/notebook data from moderator responses.
    return [dict(row) for row in rows]


def apply_for_moderator(db, user_id, motivation):
    text = _clean_text(motivation, 1000, "Application statement", minimum=50)
    existing = db.execute(
        """
        SELECT id FROM moderator_applications
        WHERE user_id=? AND status IN ('pending', 'approved')
        ORDER BY id DESC LIMIT 1
        """,
        (user_id,),
    ).fetchone()
    if existing:
        raise ValueError("You already have a pending or approved moderator application.")
    now = _now_iso()
    cursor = db.execute(
        """
        INSERT INTO moderator_applications(user_id, motivation, status, created_at, updated_at)
        VALUES (?, ?, 'pending', ?, ?)
        """,
        (user_id, text, now, now),
    )
    application_id = int(cursor.lastrowid)
    _audit(db, user_id, "user", "moderator.application_submitted", "moderator_application", application_id)
    return application_id


def withdraw_application(db, user_id):
    cursor = db.execute(
        """
        UPDATE moderator_applications
        SET status='revoked', updated_at=?
        WHERE id=(
            SELECT id FROM moderator_applications
            WHERE user_id=? AND status='pending'
            ORDER BY id DESC LIMIT 1
        )
        """,
        (_now_iso(), user_id),
    )
    if cursor.rowcount != 1:
        raise LookupError("No pending moderator application was found.")
    row = db.execute(
        "SELECT id FROM moderator_applications WHERE user_id=? AND status='revoked' ORDER BY updated_at DESC, id DESC LIMIT 1",
        (user_id,),
    ).fetchone()
    if row:
        _audit(db, user_id, "user", "moderator.application_withdrawn", "moderator_application", row["id"])


def submit_appeal(db, user_id, event_id, appeal_text):
    try:
        event_id = int(event_id)
    except (TypeError, ValueError) as error:
        raise ValueError("A valid moderation event is required.") from error
    message = _clean_text(appeal_text, 1000, "Appeal statement", minimum=30)
    event = db.execute(
        """
        SELECT e.id, e.collection_id, s.name
        FROM collection_moderation_events e
        JOIN problem_sets s ON s.id=e.collection_id AND s.user_id=e.user_id
        WHERE e.id=? AND e.user_id=? AND e.action='hidden' AND e.reversed_at IS NULL
        """,
        (event_id, user_id),
    ).fetchone()
    if not event:
        raise LookupError("This hidden collection is not eligible for an appeal.")
    existing = db.execute(
        "SELECT id FROM collection_moderation_appeals WHERE moderation_event_id=?",
        (event_id,),
    ).fetchone()
    if existing:
        raise ValueError("An appeal has already been submitted for this moderation action.")
    now = _now_iso()
    cursor = db.execute(
        """
        INSERT INTO collection_moderation_appeals(
            moderation_event_id, collection_id, owner_user_id, appeal_text, status, created_at
        ) VALUES (?, ?, ?, ?, 'pending', ?)
        """,
        (event_id, event["collection_id"], user_id, message, now),
    )
    return int(cursor.lastrowid)


def _owned_application(db, application_id):
    try:
        application_id = int(application_id)
    except (TypeError, ValueError) as error:
        raise ValueError("A valid moderator application is required.") from error
    row = db.execute(
        "SELECT * FROM moderator_applications WHERE id=?",
        (application_id,),
    ).fetchone()
    if not row:
        raise LookupError("Moderator application not found.")
    return row


def _assign_queue(db, user_id, queue_key, admin_id):
    if queue_key not in QUEUE_LABELS:
        raise ValueError("This moderation queue is not available for assignment.")
    approved = db.execute(
        "SELECT 1 FROM moderator_applications WHERE user_id=? AND status='approved' LIMIT 1",
        (user_id,),
    ).fetchone()
    if not approved:
        raise ValueError("Approve a moderator application before assigning a queue.")
    now = _now_iso()
    db.execute(
        """
        INSERT INTO moderator_assignments(user_id, queue_key, status, assigned_by, created_at)
        VALUES (?, ?, 'active', ?, ?)
        ON CONFLICT(user_id, queue_key) DO UPDATE SET
            status='active', assigned_by=excluded.assigned_by,
            created_at=excluded.created_at, revoked_at=NULL
        """,
        (user_id, queue_key, admin_id, now),
    )
    _audit(db, admin_id, "admin", "moderator.queue_assigned", "moderator", user_id, {
        "queue_key": queue_key,
    })


def admin_moderator_overview(db):
    application_rows = db.execute(
        """
        SELECT a.id, a.user_id, a.motivation, a.status, a.reviewer_note,
               a.created_at, a.reviewed_at,
               u.display_name, u.email
        FROM moderator_applications a
        JOIN users u ON u.id=a.user_id
        ORDER BY CASE a.status WHEN 'pending' THEN 0 ELSE 1 END,
                 a.created_at DESC, a.id DESC LIMIT 100
        """
    ).fetchall()
    assignment_rows = db.execute(
        """
        SELECT m.user_id, m.queue_key, m.status, m.created_at, m.revoked_at,
               m.assigned_by, u.display_name, u.email
        FROM moderator_assignments m JOIN users u ON u.id=m.user_id
        ORDER BY CASE m.status WHEN 'active' THEN 0 ELSE 1 END, m.created_at DESC
        LIMIT 100
        """
    ).fetchall()
    audit_rows = db.execute(
        """
        SELECT l.id, l.actor_user_id, l.actor_role, l.action, l.target_type,
               l.target_id, l.details_json, l.created_at, u.display_name
        FROM moderation_action_log l LEFT JOIN users u ON u.id=l.actor_user_id
        ORDER BY l.created_at DESC, l.id DESC LIMIT 100
        """
    ).fetchall()
    return {
        "ok": True,
        "applications": [dict(row) for row in application_rows],
        "assignments": [
            {**dict(row), "queue_label": QUEUE_LABELS.get(row["queue_key"], row["queue_key"])}
            for row in assignment_rows
        ],
        "audit": [
            {
                "id": row["id"], "actor_user_id": row["actor_user_id"],
                "actor_role": row["actor_role"], "actor_name": row["display_name"],
                "action": row["action"], "target_type": row["target_type"],
                "target_id": row["target_id"], "details": _json(row["details_json"]),
                "created_at": row["created_at"],
            }
            for row in audit_rows
        ],
    }


def admin_review_application(db, admin_id, payload):
    action = str(payload.get("action", "")).strip().lower()
    if action not in {"approve", "reject", "assign", "revoke"}:
        raise ValueError("Choose a valid moderator management action.")
    now = _now_iso()
    if action in {"approve", "reject"}:
        row = _owned_application(db, payload.get("application_id"))
        if row["status"] != "pending":
            raise ValueError("This moderator application is no longer pending.")
        note = _clean_text(payload.get("reviewer_note") or "", 1000, "Review note")
        status = "approved" if action == "approve" else "rejected"
        db.execute(
            """
            UPDATE moderator_applications
            SET status=?, reviewer_user_id=?, reviewer_note=?, reviewed_at=?, updated_at=?
            WHERE id=? AND status='pending'
            """,
            (status, admin_id, note, now, now, row["id"]),
        )
        _audit(db, admin_id, "admin", "moderator.application_" + status, "moderator_application", row["id"], {
            "user_id": row["user_id"], "queue_key": payload.get("queue_key") if action == "approve" else None,
        })
        if action == "approve":
            _assign_queue(
                db, int(row["user_id"]),
                str(payload.get("queue_key", "community_collections")).strip(),
                admin_id,
            )
        return

    try:
        target_user_id = int(payload.get("user_id"))
    except (TypeError, ValueError) as error:
        raise ValueError("A valid moderator account is required.") from error
    queue_key = str(payload.get("queue_key", "community_collections")).strip()
    if queue_key not in QUEUE_LABELS:
        raise ValueError("Choose an available moderation queue.")
    if action == "assign":
        _assign_queue(db, target_user_id, queue_key, admin_id)
        return
    cursor = db.execute(
        """
        UPDATE moderator_assignments SET status='revoked', revoked_at=?
        WHERE user_id=? AND queue_key=? AND status='active'
        """,
        (now, target_user_id, queue_key),
    )
    if cursor.rowcount != 1:
        raise LookupError("An active queue assignment was not found.")
    active_count = db.execute(
        "SELECT COUNT(*) FROM moderator_assignments WHERE user_id=? AND status='active'",
        (target_user_id,),
    ).fetchone()[0]
    if active_count == 0:
        db.execute(
            """
            UPDATE moderator_applications SET status='revoked', updated_at=?
            WHERE user_id=? AND status='approved'
            """,
            (now, target_user_id),
        )
    _audit(db, admin_id, "admin", "moderator.queue_revoked", "moderator", target_user_id, {
        "queue_key": queue_key,
    })


def admin_appeals(db):
    rows = db.execute(
        """
        SELECT a.id AS appeal_id, a.moderation_event_id, a.collection_id,
               a.owner_user_id, a.appeal_text, a.status, a.review_note,
               a.created_at, a.reviewed_at, s.name AS collection_name,
               u.display_name AS owner_name, u.email AS owner_email,
               e.created_at AS action_date, e.report_id
        FROM collection_moderation_appeals a
        JOIN collection_moderation_events e ON e.id=a.moderation_event_id
        LEFT JOIN problem_sets s ON s.id=a.collection_id
        JOIN users u ON u.id=a.owner_user_id
        ORDER BY CASE a.status WHEN 'pending' THEN 0 ELSE 1 END,
                 a.created_at DESC, a.id DESC LIMIT 100
        """
    ).fetchall()
    return {"ok": True, "appeals": [dict(row) for row in rows]}


def admin_review_appeal(db, admin_id, payload):
    try:
        appeal_id = int(payload.get("appeal_id"))
    except (TypeError, ValueError) as error:
        raise ValueError("A valid appeal ID is required.") from error
    decision = str(payload.get("decision", "")).strip().lower()
    if decision not in {"accepted", "rejected"}:
        raise ValueError("Choose accept or reject.")
    note = _clean_text(payload.get("review_note") or "", 1000, "Review note")
    appeal = db.execute(
        """
        SELECT a.*, e.action, e.reversed_at, e.user_id AS owner_user_id
        FROM collection_moderation_appeals a
        JOIN collection_moderation_events e ON e.id=a.moderation_event_id
        WHERE a.id=?
        """,
        (appeal_id,),
    ).fetchone()
    if not appeal:
        raise LookupError("Moderation appeal not found.")
    if appeal["status"] != "pending":
        raise ValueError("This appeal has already been reviewed.")
    if decision == "accepted":
        if appeal["action"] != "hidden" or appeal["reversed_at"] is not None:
            raise ValueError("This moderation action cannot be reversed.")
        collection = db.execute(
            "SELECT id FROM problem_sets WHERE id=? AND user_id=?",
            (appeal["collection_id"], appeal["owner_user_id"]),
        ).fetchone()
        if not collection:
            raise ValueError("The collection no longer exists and cannot be restored.")
        db.execute(
            "UPDATE collection_moderation_events SET reversed_at=? WHERE id=?",
            (_now_iso(), appeal["moderation_event_id"]),
        )
        remaining_actions = int(db.execute(
            """
            SELECT COUNT(*) FROM collection_moderation_events
            WHERE collection_id=? AND action='hidden' AND reversed_at IS NULL
            """,
            (appeal["collection_id"],),
        ).fetchone()[0])
        restored = remaining_actions == 0
        if restored:
            db.execute(
                """
                UPDATE problem_sets
                SET visibility='public', moderation_status='active', moderated_at=NULL
                WHERE id=? AND user_id=?
                """,
                (appeal["collection_id"], appeal["owner_user_id"]),
            )
        cutoff = (_now() - timedelta(days=180)).isoformat()
        strikes = int(db.execute(
            """
            SELECT COUNT(*) FROM collection_moderation_events
            WHERE user_id=? AND reversed_at IS NULL AND created_at>=?
            """,
            (appeal["owner_user_id"], cutoff),
        ).fetchone()[0])
        if strikes < 3:
            db.execute(
                "DELETE FROM collection_publish_restrictions WHERE user_id=?",
                (appeal["owner_user_id"],),
            )
        else:
            db.execute(
                """
                UPDATE collection_publish_restrictions SET strike_count=?, updated_at=?
                WHERE user_id=?
                """,
                (strikes, _now_iso(), appeal["owner_user_id"]),
            )
    db.execute(
        """
        UPDATE collection_moderation_appeals
        SET status=?, review_note=?, reviewer_user_id=?, reviewed_at=?
        WHERE id=?
        """,
        (decision, note, admin_id, _now_iso(), appeal_id),
    )
    _audit(db, admin_id, "admin", "community_collection.appeal_" + decision, "moderation_appeal", appeal_id, {
        "collection_id": appeal["collection_id"],
        "owner_user_id": appeal["owner_user_id"],
        "collection_restored": bool(decision == "accepted" and restored),
    })


def handle_moderation_get(handler, path, query_string=""):
    user_paths = {"/api/moderation/me", "/api/moderation/community-reports"}
    admin_paths = {"/api/admin/moderators", "/api/admin/moderation-appeals"}
    if path not in user_paths and path not in admin_paths:
        return False
    if path in admin_paths:
        user_id = handler.require_admin()
    else:
        user_id = handler.require_user()
    if user_id is None:
        return True
    try:
        with connect() as db:
            if path == "/api/moderation/me":
                payload = get_moderation_home(db, user_id)
            elif path == "/api/moderation/community-reports":
                if not _require_queue(handler, db, user_id, "community_collections"):
                    return True
                from urllib.parse import parse_qs
                status = str((parse_qs(query_string).get("status") or ["PENDING"])[0]).upper()
                payload = {
                    "ok": True,
                    "queue": "community_collections",
                    "reports": list_moderator_queue(db, user_id, status),
                }
            elif path == "/api/admin/moderators":
                payload = admin_moderator_overview(db)
            else:
                payload = admin_appeals(db)
    except ValueError as error:
        handler.send_json(400, {"ok": False, "error": str(error)})
        return True
    handler.send_json(200, payload)
    return True


def handle_moderation_post(handler, path, payload):
    user_paths = {"/api/moderator-applications", "/api/moderation/appeals", "/api/moderation/community-reports/action"}
    admin_paths = {"/api/admin/moderators/action", "/api/admin/moderation-appeals/action"}
    if path not in user_paths and path not in admin_paths:
        return False
    if path in user_paths:
        user_id = handler.require_user()
        if user_id is None:
            return True
    else:
        user_id = None
    try:
        with connect() as db:
            if path == "/api/moderator-applications":
                if payload.get("action", "apply") == "withdraw":
                    withdraw_application(db, user_id)
                    result = {}
                else:
                    application_id = apply_for_moderator(db, user_id, payload.get("motivation"))
                    result = {"application_id": application_id}
            elif path == "/api/moderation/appeals":
                appeal_id = submit_appeal(
                    db, user_id, payload.get("moderation_event_id"), payload.get("appeal_text"),
                )
                result = {"appeal_id": appeal_id}
                _audit(db, user_id, "user", "community_collection.appeal_submitted", "moderation_event", payload.get("moderation_event_id"), {
                    "appeal_id": appeal_id,
                })
            elif path == "/api/moderation/community-reports/action":
                if not _require_queue(handler, db, user_id, "community_collections"):
                    return True
                try:
                    report_id = int(payload.get("report_id"))
                except (TypeError, ValueError) as error:
                    raise ValueError("A valid report ID is required.") from error
                action = str(payload.get("action", "")).strip().lower()
                note = _clean_text(payload.get("note", ""), 800, "Moderation note")
                if action not in {"dismiss", "hide"}:
                    raise ValueError("Moderators may dismiss or hide a community collection report.")
                report = db.execute(
                    """
                    SELECT id, collection_id, collection_owner_user_id, reporter_user_id, status
                    FROM problem_collection_reports WHERE id=?
                    """,
                    (report_id,),
                ).fetchone()
                if not report:
                    raise LookupError("Community report not found.")
                if report["status"] in {"RESOLVED", "REJECTED"}:
                    raise ValueError("This report has already been reviewed.")
                if report["collection_owner_user_id"] == user_id or report["reporter_user_id"] == user_id:
                    handler.send_json(403, {"ok": False, "error": "You cannot review a report involving your own account."})
                    return True
                strike = None
                if action == "hide":
                    cursor = db.execute(
                        """
                        UPDATE problem_sets SET visibility='hidden', moderation_status='hidden', moderated_at=?
                        WHERE id=? AND user_id=? AND visibility='public'
                        """,
                        (_now_iso(), report["collection_id"], report["collection_owner_user_id"]),
                    )
                    if cursor.rowcount != 1:
                        raise ValueError("This collection is no longer available to hide.")
                    strike = _record_strike(
                        db, report["collection_owner_user_id"], report["collection_id"],
                        "hidden", user_id, "moderator", report_id,
                    )
                status = "REJECTED" if action == "dismiss" else "RESOLVED"
                db.execute(
                    """
                    UPDATE problem_collection_reports
                    SET status=?, action=?, admin_note=?, reviewed_by=?, reviewed_at=?
                    WHERE id=?
                    """,
                    (status, action, note, user_id, _now_iso(), report_id),
                )
                _audit(db, user_id, "moderator", "community_collection.report_reviewed", "community_collection_report", report_id, {
                    "action": action, "queue_key": "community_collections",
                    "collection_id": report["collection_id"],
                    "strikes": strike["strikes"] if strike else None,
                })
                result = {"report_id": report_id, "status": status, "action": action}
            elif path == "/api/admin/moderators/action":
                admin_id = handler.require_admin()
                if admin_id is None:
                    return True
                admin_review_application(db, admin_id, payload)
                result = {}
            elif path == "/api/admin/moderation-appeals/action":
                admin_id = handler.require_admin()
                if admin_id is None:
                    return True
                admin_review_appeal(db, admin_id, payload)
                result = {}
            else:
                return False
        handler.send_json(201 if path in {"/api/moderator-applications", "/api/moderation/appeals"} and payload.get("action") not in {"withdraw"} else 200, {"ok": True, **result})
    except ValueError as error:
        handler.send_json(400, {"ok": False, "error": str(error)})
    except LookupError as error:
        handler.send_json(404, {"ok": False, "error": str(error)})
    except sqlite3.IntegrityError:
        handler.send_json(409, {"ok": False, "error": "This moderation request conflicts with existing data."})
    return True
