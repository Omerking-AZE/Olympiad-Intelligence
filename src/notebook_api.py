"""Private, vector-based solution notebooks and explicit share links.

Notebook content is stored as text/LaTeX plus normalized vector strokes. No uploaded
images or external object storage are used by this feature.
"""
from datetime import datetime, timezone
import json
import math
import secrets

from platform_store import connect


ALLOWED_BACKGROUNDS = {"squared", "lined", "dotted", "blank"}
MAX_TITLE_LENGTH = 80
MAX_TEXT_LENGTH = 100_000
MAX_LATEX_LENGTH = 12_000
MAX_STROKES = 160
MAX_POINTS_PER_STROKE = 2_500
MAX_CONTENT_BYTES = 512_000
BLUE_INK = "#2563eb"


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def normalize_notebook_title(payload):
    if not isinstance(payload, dict):
        raise ValueError("A notebook title is required.")
    title = payload.get("title", "")
    if not isinstance(title, str):
        raise ValueError("Notebook title must be text.")
    title = " ".join(title.split())
    if not title or len(title) > MAX_TITLE_LENGTH:
        raise ValueError("Notebook title must contain 1 to 80 characters.")
    return title


def normalize_page_payload(payload):
    if not isinstance(payload, dict):
        raise ValueError("A page payload is required.")
    title = payload.get("title", "Untitled page")
    if not isinstance(title, str):
        raise ValueError("Page title must be text.")
    title = " ".join(title.split()) or "Untitled page"
    if len(title) > MAX_TITLE_LENGTH:
        raise ValueError("Page title must contain at most 80 characters.")

    background = payload.get("background", "squared")
    if background not in ALLOWED_BACKGROUNDS:
        raise ValueError("Choose a valid page background.")

    raw_content = payload.get("content", {})
    if not isinstance(raw_content, dict):
        raise ValueError("Page content must be an object.")
    text = raw_content.get("text", "")
    latex = raw_content.get("latex", "")
    strokes = raw_content.get("strokes", [])
    if not isinstance(text, str) or len(text) > MAX_TEXT_LENGTH:
        raise ValueError("Page text is too long or invalid.")
    if not isinstance(latex, str) or len(latex) > MAX_LATEX_LENGTH:
        raise ValueError("The mathematical expression is too long or invalid.")
    if not isinstance(strokes, list) or len(strokes) > MAX_STROKES:
        raise ValueError("This page contains too many pen strokes.")

    clean_strokes = []
    for stroke in strokes:
        if not isinstance(stroke, dict):
            raise ValueError("A pen stroke is invalid.")
        points = stroke.get("points", [])
        if not isinstance(points, list) or len(points) > MAX_POINTS_PER_STROKE:
            raise ValueError("A pen stroke contains too many points.")
        clean_points = []
        for point in points:
            if not isinstance(point, dict):
                raise ValueError("A pen point is invalid.")
            x, y = point.get("x"), point.get("y")
            if isinstance(x, bool) or isinstance(y, bool):
                raise ValueError("Pen coordinates must be numeric.")
            try:
                x_value, y_value = float(x), float(y)
            except (TypeError, ValueError) as error:
                raise ValueError("Pen coordinates must be numeric.") from error
            if not math.isfinite(x_value) or not math.isfinite(y_value):
                raise ValueError("Pen coordinates must be finite.")
            if not 0 <= x_value <= 1 or not 0 <= y_value <= 1:
                raise ValueError("Pen coordinates must stay inside the page.")
            clean_points.append({"x": round(x_value, 5), "y": round(y_value, 5)})
        if len(clean_points) >= 1:
            raw_width = stroke.get("width", 2.5)
            try:
                width = float(raw_width)
            except (TypeError, ValueError):
                width = 2.5
            if not math.isfinite(width):
                width = 2.5
            width = min(8.0, max(1.0, width))
            clean_strokes.append({
                "points": clean_points,
                "color": BLUE_INK,
                "width": round(width, 2),
            })

    content = {"text": text, "latex": latex, "strokes": clean_strokes}
    encoded = json.dumps(content, ensure_ascii=False, separators=(",", ":"))
    if len(encoded.encode("utf-8")) > MAX_CONTENT_BYTES:
        raise ValueError("This page is too large to save. Remove some text or pen strokes.")
    return title, background, content


def _decode_page(row):
    page = dict(row)
    try:
        page["content"] = json.loads(page.pop("content_json") or "{}")
    except (TypeError, json.JSONDecodeError):
        page["content"] = {"text": "", "latex": "", "strokes": []}
    page["has_shared_link"] = bool(page.get("share_token"))
    page.pop("share_token", None)
    return page


def _notebook_detail(db, notebook, public=False):
    notebook = dict(notebook)
    pages = db.execute(
        """
        SELECT id, page_number, title, background, content_json, visibility,
               share_token, created_at, updated_at
        FROM solution_notebook_pages
        WHERE notebook_id=?
        ORDER BY page_number, id
        """,
        (notebook["id"],),
    ).fetchall()
    result = {
        "id": int(notebook["id"]),
        "title": notebook["title"],
        "visibility": notebook["visibility"],
        "created_at": notebook["created_at"],
        "updated_at": notebook["updated_at"],
        "pages": [_decode_page(page) for page in pages],
    }
    if public:
        result["creator_name"] = notebook.get("creator_name", "Olympiad student")
    else:
        result["has_shared_link"] = bool(notebook["share_token"])
    return result


def _owned_notebook(db, notebook_id, user_id):
    return db.execute(
        """
        SELECT id, user_id, title, visibility, share_token, created_at, updated_at
        FROM solution_notebooks
        WHERE id=? AND user_id=?
        """,
        (notebook_id, user_id),
    ).fetchone()


def handle_notebook_get(handler, path):
    if path == "/api/notebooks":
        user_id = handler.require_user()
        if user_id is None:
            return True
        with connect() as db:
            rows = db.execute(
                """
                SELECT n.id, n.title, n.visibility, n.created_at, n.updated_at,
                       COUNT(p.id) AS page_count
                FROM solution_notebooks n
                LEFT JOIN solution_notebook_pages p ON p.notebook_id=n.id
                WHERE n.user_id=?
                GROUP BY n.id
                ORDER BY n.updated_at DESC, n.id DESC
                """,
                (user_id,),
            ).fetchall()
        handler.send_json(200, {"ok": True, "notebooks": [dict(row) for row in rows]})
        return True

    if path.startswith("/api/notebooks/"):
        parts = path.strip("/").split("/")
        if len(parts) != 3 or not parts[2].isdigit():
            handler.send_json(404, {"ok": False, "error": "Notebook not found."})
            return True
        user_id = handler.require_user()
        if user_id is None:
            return True
        with connect() as db:
            notebook = _owned_notebook(db, int(parts[2]), user_id)
            if not notebook:
                handler.send_json(404, {"ok": False, "error": "Notebook not found."})
                return True
            detail = _notebook_detail(db, notebook)
        handler.send_json(200, {"ok": True, "notebook": detail})
        return True

    if path.startswith("/api/shared-notebooks/"):
        token = path.removeprefix("/api/shared-notebooks/").strip("/")
        if not token or "/" in token or len(token) > 100:
            handler.send_json(404, {"ok": False, "error": "Shared notebook not found."})
            return True
        with connect() as db:
            notebook = db.execute(
                """
                SELECT n.id, n.title, n.visibility, n.share_token,
                       n.created_at, n.updated_at, u.display_name AS creator_name
                FROM solution_notebooks n
                JOIN users u ON u.id=n.user_id
                WHERE n.share_token=? AND n.visibility='shared'
                """,
                (token,),
            ).fetchone()
            if not notebook:
                handler.send_json(404, {"ok": False, "error": "This notebook is not shared or the link has expired."})
                return True
            detail = _notebook_detail(db, notebook, public=True)
        handler.send_json(200, {"ok": True, "notebook": detail})
        return True

    if path.startswith("/api/shared-pages/"):
        token = path.removeprefix("/api/shared-pages/").strip("/")
        if not token or "/" in token or len(token) > 100:
            handler.send_json(404, {"ok": False, "error": "Shared page not found."})
            return True
        with connect() as db:
            row = db.execute(
                """
                SELECT p.id, p.notebook_id, p.page_number, p.title, p.background,
                       p.content_json, p.visibility, p.share_token,
                       n.title AS notebook_title, u.display_name AS creator_name
                FROM solution_notebook_pages p
                JOIN solution_notebooks n ON n.id=p.notebook_id
                JOIN users u ON u.id=n.user_id
                WHERE p.share_token=? AND p.visibility='shared'
                """,
                (token,),
            ).fetchone()
            if not row:
                handler.send_json(404, {"ok": False, "error": "This page is not shared or the link has expired."})
                return True
            page = _decode_page(row)
            page["notebook_title"] = row["notebook_title"]
            page["creator_name"] = row["creator_name"]
        handler.send_json(200, {"ok": True, "page": page})
        return True

    return False


def handle_notebook_post(handler, path, payload):
    if not (path == "/api/notebooks" or path.startswith("/api/notebooks/") or path.startswith("/api/shared-notebooks/")):
        return False

    if path.startswith("/api/shared-notebooks/") and path.endswith("/copy"):
        parts = path.strip("/").split("/")
        if len(parts) != 4 or not parts[2] or len(parts[2]) > 100:
            handler.send_json(404, {"ok": False, "error": "Shared notebook not found."})
            return True
        user_id = handler.require_user()
        if user_id is None:
            return True
        created_at = now_iso()
        with connect() as db:
            source = db.execute(
                """
                SELECT id, title FROM solution_notebooks
                WHERE share_token=? AND visibility='shared'
                """,
                (parts[2],),
            ).fetchone()
            if not source:
                handler.send_json(404, {"ok": False, "error": "This notebook is not shared or the link has expired."})
                return True
            title = ("Copy of " + str(source["title"]))[:MAX_TITLE_LENGTH]
            cursor = db.execute(
                """
                INSERT INTO solution_notebooks(user_id, title, visibility, created_at, updated_at)
                VALUES (?, ?, 'private', ?, ?)
                """,
                (user_id, title, created_at, created_at),
            )
            copied_id = cursor.lastrowid
            pages = db.execute(
                """
                SELECT page_number, title, background, content_json
                FROM solution_notebook_pages
                WHERE notebook_id=?
                ORDER BY page_number, id
                """,
                (source["id"],),
            ).fetchall()
            for page in pages:
                db.execute(
                    """
                    INSERT INTO solution_notebook_pages(
                        notebook_id, page_number, title, background, content_json,
                        visibility, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, 'private', ?, ?)
                    """,
                    (
                        copied_id, page["page_number"], page["title"], page["background"],
                        page["content_json"], created_at, created_at,
                    ),
                )
        handler.send_json(201, {"ok": True, "notebook_id": copied_id, "title": title})
        return True

    if not path.startswith("/api/notebooks"):
        return False
    user_id = handler.require_user()
    if user_id is None:
        return True
    created_at = now_iso()

    if path == "/api/notebooks":
        try:
            title = normalize_notebook_title(payload)
        except ValueError as error:
            handler.send_json(400, {"ok": False, "error": str(error)})
            return True
        with connect() as db:
            cursor = db.execute(
                """
                INSERT INTO solution_notebooks(user_id, title, visibility, created_at, updated_at)
                VALUES (?, ?, 'private', ?, ?)
                """,
                (user_id, title, created_at, created_at),
            )
            notebook_id = cursor.lastrowid
            db.execute(
                """
                INSERT INTO solution_notebook_pages(
                    notebook_id, page_number, title, background, content_json,
                    visibility, created_at, updated_at
                ) VALUES (?, 1, 'Page 1', 'squared', ?, 'private', ?, ?)
                """,
                (notebook_id, json.dumps({"text": "", "latex": "", "strokes": []}), created_at, created_at),
            )
        handler.send_json(201, {"ok": True, "notebook_id": notebook_id})
        return True

    parts = path.strip("/").split("/")
    if len(parts) < 4 or parts[0:2] != ["api", "notebooks"] or not parts[2].isdigit():
        handler.send_json(404, {"ok": False, "error": "Notebook action not found."})
        return True
    notebook_id = int(parts[2])
    action = parts[3]

    with connect() as db:
        notebook = _owned_notebook(db, notebook_id, user_id)
        if not notebook:
            handler.send_json(404, {"ok": False, "error": "Notebook not found."})
            return True

        if action == "rename" and len(parts) == 4:
            try:
                title = normalize_notebook_title(payload)
            except ValueError as error:
                handler.send_json(400, {"ok": False, "error": str(error)})
                return True
            db.execute(
                "UPDATE solution_notebooks SET title=?, updated_at=? WHERE id=? AND user_id=?",
                (title, created_at, notebook_id, user_id),
            )
            handler.send_json(200, {"ok": True, "title": title})
            return True

        if action == "delete" and len(parts) == 4:
            db.execute(
                "DELETE FROM solution_notebooks WHERE id=? AND user_id=?",
                (notebook_id, user_id),
            )
            handler.send_json(200, {"ok": True})
            return True

        if action == "share" and len(parts) == 4:
            enabled = payload.get("enabled") is True
            token = (notebook["share_token"] or secrets.token_urlsafe(32)) if enabled else None
            db.execute(
                """
                UPDATE solution_notebooks SET visibility=?, share_token=?, updated_at=?
                WHERE id=? AND user_id=?
                """,
                ("shared" if enabled else "private", token, created_at, notebook_id, user_id),
            )
            handler.send_json(200, {"ok": True, "enabled": enabled, "share_token": token})
            return True

        if action == "pages" and len(parts) == 4:
            page_count = db.execute(
                "SELECT COUNT(*) FROM solution_notebook_pages WHERE notebook_id=?",
                (notebook_id,),
            ).fetchone()[0]
            if page_count >= 100:
                handler.send_json(400, {"ok": False, "error": "A notebook can contain at most 100 pages."})
                return True
            page_title = str(payload.get("title", "Page " + str(page_count + 1))).strip()[:MAX_TITLE_LENGTH] or "Page " + str(page_count + 1)
            background = payload.get("background", "squared")
            if background not in ALLOWED_BACKGROUNDS:
                handler.send_json(400, {"ok": False, "error": "Choose a valid page background."})
                return True
            db.execute(
                """
                INSERT INTO solution_notebook_pages(
                    notebook_id, page_number, title, background, content_json,
                    visibility, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, 'private', ?, ?)
                """,
                (
                    notebook_id, int(page_count) + 1, page_title, background,
                    json.dumps({"text": "", "latex": "", "strokes": []}),
                    created_at, created_at,
                ),
            )
            page_id = db.execute("SELECT last_insert_rowid()").fetchone()[0]
            db.execute("UPDATE solution_notebooks SET updated_at=? WHERE id=?", (created_at, notebook_id))
            handler.send_json(201, {"ok": True, "page_id": page_id})
            return True

        if action == "pages" and len(parts) == 6 and parts[4].isdigit():
            page_id = int(parts[4])
            page = db.execute(
                """
                SELECT id FROM solution_notebook_pages
                WHERE id=? AND notebook_id=?
                """,
                (page_id, notebook_id),
            ).fetchone()
            if not page:
                handler.send_json(404, {"ok": False, "error": "Page not found."})
                return True
            page_action = parts[5]
            if page_action == "save":
                try:
                    title, background, content = normalize_page_payload(payload)
                except ValueError as error:
                    handler.send_json(400, {"ok": False, "error": str(error)})
                    return True
                db.execute(
                    """
                    UPDATE solution_notebook_pages
                    SET title=?, background=?, content_json=?, updated_at=?
                    WHERE id=? AND notebook_id=?
                    """,
                    (
                        title, background, json.dumps(content, ensure_ascii=False, separators=(",", ":")),
                        created_at, page_id, notebook_id,
                    ),
                )
                db.execute("UPDATE solution_notebooks SET updated_at=? WHERE id=?", (created_at, notebook_id))
                handler.send_json(200, {"ok": True})
                return True

            if page_action == "delete":
                page_count = db.execute(
                    "SELECT COUNT(*) FROM solution_notebook_pages WHERE notebook_id=?",
                    (notebook_id,),
                ).fetchone()[0]
                if page_count <= 1:
                    handler.send_json(400, {"ok": False, "error": "A notebook must keep at least one page."})
                    return True
                db.execute(
                    "DELETE FROM solution_notebook_pages WHERE id=? AND notebook_id=?",
                    (page_id, notebook_id),
                )
                remaining = db.execute(
                    "SELECT id FROM solution_notebook_pages WHERE notebook_id=? ORDER BY page_number, id",
                    (notebook_id,),
                ).fetchall()
                for index, row in enumerate(remaining, start=1):
                    db.execute(
                        "UPDATE solution_notebook_pages SET page_number=? WHERE id=?",
                        (index, row["id"]),
                    )
                db.execute("UPDATE solution_notebooks SET updated_at=? WHERE id=?", (created_at, notebook_id))
                handler.send_json(200, {"ok": True})
                return True

            if page_action == "share":
                enabled = payload.get("enabled") is True
                row = db.execute(
                    "SELECT share_token FROM solution_notebook_pages WHERE id=? AND notebook_id=?",
                    (page_id, notebook_id),
                ).fetchone()
                token = (row["share_token"] or secrets.token_urlsafe(32)) if enabled else None
                db.execute(
                    """
                    UPDATE solution_notebook_pages SET visibility=?, share_token=?, updated_at=?
                    WHERE id=? AND notebook_id=?
                    """,
                    ("shared" if enabled else "private", token, created_at, page_id, notebook_id),
                )
                handler.send_json(200, {"ok": True, "enabled": enabled, "share_token": token})
                return True

    handler.send_json(404, {"ok": False, "error": "Notebook action not found."})
    return True
