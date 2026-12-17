"""SQLite and Turso libSQL persistence for Olympiad Intelligence."""
from __future__ import annotations

import os
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.getenv("OI_DATA_DIR", ROOT / "data")).resolve()
DB_PATH = Path(os.getenv(
    "OI_DB_PATH", DATA_DIR / "olympiad_intelligence.sqlite3"
)).resolve()
IMAGE_DIR = DATA_DIR / "mathnet_images"

TURSO_URL = os.getenv("TURSO_DATABASE_URL", "").strip()
TURSO_TOKEN = os.getenv("TURSO_AUTH_TOKEN", "").strip()

SKILL_KEYS = (
    "algebra",
    "geometry",
    "number_theory",
    "discrete_mathematics",
    "proof",
    "reasoning",
    "calculation",
    "case_analysis",
)


class Row:
    """Provides sqlite3.Row-style named and positional access."""

    def __init__(self, description, values):
        self._columns = [column[0] for column in description]
        self._values = tuple(values)
        self._mapping = dict(zip(self._columns, self._values))

    def __getitem__(self, key):
        if isinstance(key, str):
            return self._mapping[key]
        return self._values[key]

    def __iter__(self):
        return iter(self._values)

    def keys(self):
        return self._columns


class Cursor:
    """Wraps libsql cursors with SQLite-compatible row access."""

    def __init__(self, cursor):
        self._cursor = cursor
        self.description = cursor.description
        self.lastrowid = getattr(cursor, "lastrowid", None)
        self.rowcount = getattr(cursor, "rowcount", -1)

    def fetchone(self):
        row = self._cursor.fetchone()
        if row is None:
            return None
        if self.description is None:
            return row
        return Row(self.description, row)

    def fetchall(self):
        rows = self._cursor.fetchall()
        if self.description is None:
            return rows
        return [Row(self.description, row) for row in rows]

    def __iter__(self):
        while True:
            row = self.fetchone()
            if row is None:
                break
            yield row


class TursoConnection:
    """Small DB-API compatibility layer around the libsql driver."""

    def __init__(self):
        import libsql

        self._db = libsql.connect(
            TURSO_URL,
            auth_token=TURSO_TOKEN,
        )
        self._db.execute("PRAGMA foreign_keys = ON")

    @staticmethod
    def _raise_compatible(error):
        message = str(error)
        if (
            "SQLITE_CONSTRAINT" in message
            or "constraint failed" in message.lower()
        ):
            raise sqlite3.IntegrityError(message) from error
        raise error

    def execute(self, sql, parameters=()):
        try:
            return Cursor(self._db.execute(sql, parameters))
        except ValueError as error:
            self._raise_compatible(error)

    def executemany(self, sql, parameters):
        try:
            return Cursor(self._db.executemany(sql, parameters))
        except ValueError as error:
            self._raise_compatible(error)

    def executescript(self, script):
        # The current schema contains simple SQL statements separated by ';'.
        for statement in script.split(";"):
            statement = statement.strip()
            if statement:
                self.execute(statement)

    def commit(self):
        self._db.commit()

    def rollback(self):
        self._db.rollback()

    def close(self):
        self._db.close()

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_value, traceback):
        try:
            if exc_type is None:
                self.commit()
            else:
                self.rollback()
        finally:
            self.close()
        return False


def connect():
    """Use Turso when configured; otherwise use local SQLite."""

    if TURSO_URL:
        if not TURSO_TOKEN:
            raise RuntimeError(
                "TURSO_AUTH_TOKEN is required when TURSO_DATABASE_URL is set."
            )
        return TursoConnection()

    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DB_PATH, timeout=30)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    connection.execute("PRAGMA busy_timeout = 30000")
    return connection


def init_db():
    """Create missing tables and indexes without deleting existing data."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    IMAGE_DIR.mkdir(parents=True, exist_ok=True)

    with connect() as db:
        db.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT NOT NULL UNIQUE COLLATE NOCASE,
                display_name TEXT NOT NULL,
                password_salt BLOB NOT NULL,
                password_hash BLOB NOT NULL,
                created_at TEXT NOT NULL,
                email_verified INTEGER NOT NULL DEFAULT 1,
                session_version INTEGER NOT NULL DEFAULT 0,
                google_sub TEXT,
                bio TEXT NOT NULL DEFAULT '',
                avatar_data TEXT,
                show_solved_on_card INTEGER NOT NULL DEFAULT 1,
                location_sharing_enabled INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS account_tokens (
                token_hash TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                purpose TEXT NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
                created_at INTEGER NOT NULL,
                expires_at INTEGER NOT NULL,
                used_at INTEGER
            );

            CREATE TABLE IF NOT EXISTS skill_ratings (
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                skill_key TEXT NOT NULL,
                rating REAL NOT NULL DEFAULT 55,
                attempts INTEGER NOT NULL DEFAULT 0,
                solved INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY (user_id, skill_key)
            );

            CREATE TABLE IF NOT EXISTS problems (
                problem_id TEXT PRIMARY KEY,
                dataset_id TEXT,
                title TEXT NOT NULL,
                country TEXT,
                competition TEXT,
                language TEXT,
                domain TEXT,
                problem_type TEXT,
                problem_text_original TEXT,
                problem_text_en TEXT,
                solution_text_original TEXT,
                solution_text_en TEXT,
                final_answer TEXT,
                source_booklet TEXT,
                booklet_source TEXT,
                topics_json TEXT NOT NULL DEFAULT '[]',
                images_json TEXT NOT NULL DEFAULT '[]',
                difficulty_score REAL NOT NULL DEFAULT 50.0,
                difficulty_source TEXT NOT NULL DEFAULT 'contest_estimate',
                difficulty_confidence REAL NOT NULL DEFAULT 0.25,
                difficulty_version INTEGER NOT NULL DEFAULT 1,
                difficulty_components_json TEXT NOT NULL DEFAULT '{}',
                aops_match_status TEXT NOT NULL DEFAULT 'not_checked',
                aops_reference_url TEXT,
                competition_year INTEGER,
                problem_number INTEGER,
                problem_section TEXT,
                translation_status TEXT NOT NULL DEFAULT 'pending',
                imported_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS attempts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                problem_id TEXT NOT NULL REFERENCES problems(problem_id) ON DELETE CASCADE,
                result TEXT NOT NULL CHECK (result IN ('solved', 'attempted')),
                skill_key TEXT NOT NULL,
                rating_before REAL,
                rating_after REAL NOT NULL,
                problem_difficulty_at_attempt REAL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS visitor_locations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                share_id_hash TEXT NOT NULL UNIQUE,
                user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                latitude REAL NOT NULL,
                longitude REAL NOT NULL,
                shared_at TEXT NOT NULL,
                expires_at INTEGER NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_visitor_locations_expires
                ON visitor_locations(expires_at);

            CREATE TABLE IF NOT EXISTS activity_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                event_type TEXT NOT NULL,
                details_json TEXT NOT NULL DEFAULT '{}',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS daily_problems (
                utc_date TEXT PRIMARY KEY,
                problem_id TEXT NOT NULL REFERENCES problems(problem_id) ON DELETE RESTRICT,
                official_solution_text TEXT,
                solution_verified_at TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS daily_participation (
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                utc_date TEXT NOT NULL REFERENCES daily_problems(utc_date) ON DELETE CASCADE,
                status TEXT NOT NULL CHECK (status IN ('solved', 'attempted', 'skipped')),
                created_at TEXT NOT NULL,
                PRIMARY KEY (user_id, utc_date)
            );

            CREATE INDEX IF NOT EXISTS idx_daily_participation_user_date
                ON daily_participation(user_id, utc_date);

            CREATE TABLE IF NOT EXISTS weekly_challenges (
                week_start TEXT PRIMARY KEY,
                week_end TEXT NOT NULL,
                problem_id TEXT NOT NULL REFERENCES problems(problem_id) ON DELETE RESTRICT,
                status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'finalized')),
                results_announced_at TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS weekly_submissions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                week_start TEXT NOT NULL REFERENCES weekly_challenges(week_start) ON DELETE CASCADE,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                solution_text TEXT NOT NULL DEFAULT '',
                images_json TEXT NOT NULL DEFAULT '[]',
                score INTEGER CHECK (score IS NULL OR score BETWEEN 0 AND 42),
                verification_status TEXT NOT NULL DEFAULT 'pending'
                    CHECK (verification_status IN ('pending', 'verified', 'rejected')),
                leaderboard_opt_in INTEGER NOT NULL DEFAULT 0 CHECK (leaderboard_opt_in IN (0, 1)),
                submitted_at TEXT NOT NULL,
                assessed_at TEXT,
                assessed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
                UNIQUE (week_start, user_id)
            );

            CREATE INDEX IF NOT EXISTS idx_weekly_submissions_week_score
                ON weekly_submissions(week_start, verification_status, score DESC);

            CREATE INDEX IF NOT EXISTS idx_weekly_submissions_user
                ON weekly_submissions(user_id, submitted_at DESC);

            CREATE TABLE IF NOT EXISTS mock_contests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                duration_minutes INTEGER NOT NULL DEFAULT 270,
                problem_count INTEGER NOT NULL,
                exam_days INTEGER NOT NULL DEFAULT 1 CHECK (exam_days IN (1, 2)),
                problem_ids_json TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'in_progress'
                    CHECK (status IN ('in_progress', 'submitted', 'evaluated', 'expired')),
                started_at TEXT NOT NULL,
                deadline_at TEXT NOT NULL,
                submitted_at TEXT,
                assessed_at TEXT,
                assessed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
                score INTEGER CHECK (score IS NULL OR score BETWEEN 0 AND 10),
                results_json TEXT NOT NULL DEFAULT '{}',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS mock_contest_days (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                contest_id INTEGER NOT NULL REFERENCES mock_contests(id) ON DELETE CASCADE,
                day_number INTEGER NOT NULL CHECK (day_number IN (1, 2)),
                status TEXT NOT NULL DEFAULT 'not_started'
                    CHECK (status IN ('not_started', 'in_progress', 'submitted', 'expired', 'evaluated')),
                started_at TEXT,
                deadline_at TEXT,
                submitted_at TEXT,
                assessed_at TEXT,
                UNIQUE (contest_id, day_number)
            );

            CREATE INDEX IF NOT EXISTS idx_mock_contest_days_status
                ON mock_contest_days(contest_id, status, day_number);

            CREATE TABLE IF NOT EXISTS mock_contest_answers (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                contest_id INTEGER NOT NULL REFERENCES mock_contests(id) ON DELETE CASCADE,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                problem_id TEXT NOT NULL REFERENCES problems(problem_id) ON DELETE RESTRICT,
                solution_text TEXT NOT NULL DEFAULT '',
                images_json TEXT NOT NULL DEFAULT '[]',
                day_number INTEGER NOT NULL DEFAULT 1 CHECK (day_number IN (1, 2)),
                score INTEGER CHECK (score IS NULL OR score BETWEEN 0 AND 7),
                is_correct INTEGER CHECK (is_correct IS NULL OR is_correct IN (0, 1)),
                assessed_at TEXT,
                UNIQUE (contest_id, problem_id)
            );

            CREATE INDEX IF NOT EXISTS idx_mock_contests_user_created
                ON mock_contests(user_id, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_mock_contests_status_deadline
                ON mock_contests(status, deadline_at);
            CREATE INDEX IF NOT EXISTS idx_mock_answers_user
                ON mock_contest_answers(user_id, contest_id);

            CREATE TABLE IF NOT EXISTS problem_sets (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                name TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                UNIQUE (user_id, name)
            );

            CREATE TABLE IF NOT EXISTS problem_set_items (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                set_id INTEGER NOT NULL REFERENCES problem_sets(id) ON DELETE CASCADE,
                problem_id TEXT NOT NULL REFERENCES problems(problem_id) ON DELETE CASCADE,
                position INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                UNIQUE (set_id, problem_id)
            );

            CREATE TABLE IF NOT EXISTS problem_set_likes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                set_id INTEGER NOT NULL REFERENCES problem_sets(id) ON DELETE CASCADE,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                created_at TEXT NOT NULL,
                UNIQUE (set_id, user_id)
            );

            CREATE TABLE IF NOT EXISTS problem_collection_reports (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                collection_id INTEGER NOT NULL,
                collection_name TEXT NOT NULL,
                collection_owner_user_id INTEGER NOT NULL,
                reporter_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                reason TEXT NOT NULL CHECK (reason IN ('spam', 'copyright', 'unsafe', 'harassment', 'other')),
                details TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'PENDING'
                    CHECK (status IN ('PENDING', 'IN_REVIEW', 'RESOLVED', 'REJECTED')),
                admin_note TEXT NOT NULL DEFAULT '',
                action TEXT,
                created_at TEXT NOT NULL,
                reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
                reviewed_at TEXT
            );

            CREATE TABLE IF NOT EXISTS collection_moderation_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                collection_id INTEGER NOT NULL,
                action TEXT NOT NULL CHECK (action IN ('hidden', 'deleted')),
                admin_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                created_at TEXT NOT NULL,
                report_id INTEGER REFERENCES problem_collection_reports(id) ON DELETE SET NULL,
                reversed_at TEXT
            );

            CREATE TABLE IF NOT EXISTS moderator_applications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                motivation TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'approved', 'rejected', 'revoked')),
                reviewer_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                reviewer_note TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL,
                reviewed_at TEXT,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS moderator_assignments (
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                queue_key TEXT NOT NULL CHECK (queue_key IN ('community_collections')),
                status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
                assigned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
                created_at TEXT NOT NULL,
                revoked_at TEXT,
                PRIMARY KEY (user_id, queue_key)
            );

            CREATE TABLE IF NOT EXISTS moderation_action_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                actor_role TEXT NOT NULL CHECK (actor_role IN ('admin', 'moderator', 'user')),
                action TEXT NOT NULL,
                target_type TEXT NOT NULL,
                target_id TEXT NOT NULL,
                details_json TEXT NOT NULL DEFAULT '{}',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS collection_moderation_appeals (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                moderation_event_id INTEGER NOT NULL REFERENCES collection_moderation_events(id) ON DELETE CASCADE,
                collection_id INTEGER NOT NULL,
                owner_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                appeal_text TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'accepted', 'rejected')),
                review_note TEXT NOT NULL DEFAULT '',
                reviewer_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                created_at TEXT NOT NULL,
                reviewed_at TEXT,
                UNIQUE (moderation_event_id)
            );

            CREATE TABLE IF NOT EXISTS collection_publish_restrictions (
                user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                restricted_until TEXT NOT NULL,
                strike_count INTEGER NOT NULL DEFAULT 0,
                reason TEXT NOT NULL DEFAULT '',
                updated_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_problem_sets_user_updated
                ON problem_sets(user_id, updated_at DESC);
            CREATE INDEX IF NOT EXISTS idx_problem_set_items_order
                ON problem_set_items(set_id, position, id);
            CREATE INDEX IF NOT EXISTS idx_problem_set_likes_set
                ON problem_set_likes(set_id, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_problem_collection_reports_status
                ON problem_collection_reports(status, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_problem_collection_reports_owner
                ON problem_collection_reports(collection_owner_user_id, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_problem_collection_reports_reporter
                ON problem_collection_reports(reporter_user_id, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_moderator_applications_status
                ON moderator_applications(status, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_moderator_applications_user
                ON moderator_applications(user_id, created_at DESC);
            CREATE UNIQUE INDEX IF NOT EXISTS idx_moderator_application_one_open_per_user
                ON moderator_applications(user_id) WHERE status IN ('pending', 'approved');
            CREATE INDEX IF NOT EXISTS idx_moderator_assignments_queue
                ON moderator_assignments(queue_key, status, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_moderation_action_log_created
                ON moderation_action_log(created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_moderation_action_log_target
                ON moderation_action_log(target_type, target_id, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_moderation_appeals_status
                ON collection_moderation_appeals(status, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_collection_moderation_user_date
                ON collection_moderation_events(user_id, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_problem_set_items_order
                ON problem_set_items(set_id, position, id);


            CREATE TABLE IF NOT EXISTS solution_notebooks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                title TEXT NOT NULL,
                visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'shared')),
                share_token TEXT UNIQUE,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS solution_notebook_pages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                notebook_id INTEGER NOT NULL REFERENCES solution_notebooks(id) ON DELETE CASCADE,
                page_number INTEGER NOT NULL,
                title TEXT NOT NULL DEFAULT 'Untitled page',
                background TEXT NOT NULL DEFAULT 'squared'
                    CHECK (background IN ('squared', 'lined', 'dotted', 'blank')),
                content_json TEXT NOT NULL DEFAULT '{"text":"","latex":"","strokes":[]}',
                visibility TEXT NOT NULL DEFAULT 'private'
                    CHECK (visibility IN ('private', 'shared')),
                share_token TEXT UNIQUE,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                UNIQUE (notebook_id, page_number)
            );

            CREATE INDEX IF NOT EXISTS idx_solution_notebooks_user_updated
                ON solution_notebooks(user_id, updated_at DESC);
            CREATE INDEX IF NOT EXISTS idx_solution_notebook_pages_order
                ON solution_notebook_pages(notebook_id, page_number, id);
            CREATE INDEX IF NOT EXISTS idx_solution_notebook_pages_share
                ON solution_notebook_pages(visibility, share_token);

            CREATE TABLE IF NOT EXISTS training_roadmaps (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                title TEXT NOT NULL,
                target_olympiad TEXT NOT NULL,
                exam_date TEXT,
                timeframe_weeks INTEGER,
                weekly_hours REAL NOT NULL CHECK (weekly_hours >= 1 AND weekly_hours <= 40),
                status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'completed')),
                baseline_status TEXT NOT NULL DEFAULT 'provisional'
                    CHECK (baseline_status IN ('provisional', 'established')),
                baseline_snapshot_json TEXT NOT NULL DEFAULT '{}',
                baseline_attempts INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS training_roadmap_topics (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                roadmap_id INTEGER NOT NULL REFERENCES training_roadmaps(id) ON DELETE CASCADE,
                skill_key TEXT NOT NULL,
                topic_name TEXT NOT NULL,
                difficulty_offset REAL NOT NULL DEFAULT 0
                    CHECK (difficulty_offset >= 0 AND difficulty_offset <= 20),
                position INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                UNIQUE (roadmap_id, skill_key, topic_name)
            );

            CREATE TABLE IF NOT EXISTS training_roadmap_milestones (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                roadmap_id INTEGER NOT NULL REFERENCES training_roadmaps(id) ON DELETE CASCADE,
                week_number INTEGER NOT NULL,
                week_start TEXT NOT NULL,
                title TEXT NOT NULL,
                focus_topics_json TEXT NOT NULL DEFAULT '[]',
                problem_ids_json TEXT NOT NULL DEFAULT '[]',
                target_hours REAL NOT NULL DEFAULT 1,
                status TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'completed')),
                completed_at TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                UNIQUE (roadmap_id, week_number)
            );

            CREATE TABLE IF NOT EXISTS training_roadmap_suggestions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                roadmap_id INTEGER NOT NULL REFERENCES training_roadmaps(id) ON DELETE CASCADE,
                suggestion_type TEXT NOT NULL,
                payload_json TEXT NOT NULL DEFAULT '{}',
                reason TEXT NOT NULL,
                evidence TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'accepted', 'rejected')),
                created_at TEXT NOT NULL,
                resolved_at TEXT
            );

            CREATE INDEX IF NOT EXISTS idx_training_roadmaps_user_updated
                ON training_roadmaps(user_id, updated_at DESC);
            CREATE INDEX IF NOT EXISTS idx_training_roadmap_topics_order
                ON training_roadmap_topics(roadmap_id, position, id);
            CREATE INDEX IF NOT EXISTS idx_training_roadmap_milestones_order
                ON training_roadmap_milestones(roadmap_id, week_number);
            CREATE INDEX IF NOT EXISTS idx_training_roadmap_suggestions_pending
                ON training_roadmap_suggestions(roadmap_id, status, created_at DESC);

            CREATE TABLE IF NOT EXISTS admin_audit_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                admin_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                action TEXT NOT NULL,
                target_type TEXT,
                target_id TEXT,
                details_json TEXT NOT NULL DEFAULT '{}',
                created_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_activity_events_user_created
                ON activity_events(user_id, created_at);
            CREATE INDEX IF NOT EXISTS idx_activity_events_type_created
                ON activity_events(event_type, created_at);
            CREATE INDEX IF NOT EXISTS idx_admin_audit_created
                ON admin_audit_log(created_at);
            CREATE INDEX IF NOT EXISTS idx_admin_audit_target
                ON admin_audit_log(target_type, target_id, created_at);
            CREATE INDEX IF NOT EXISTS idx_account_tokens_user_purpose_created
                ON account_tokens(user_id, purpose, created_at);
            CREATE INDEX IF NOT EXISTS idx_problems_domain ON problems(domain);
            CREATE INDEX IF NOT EXISTS idx_problems_language ON problems(language);
            CREATE INDEX IF NOT EXISTS idx_problems_competition ON problems(competition);
            CREATE INDEX IF NOT EXISTS idx_attempts_user_created ON attempts(user_id, created_at);
            CREATE INDEX IF NOT EXISTS idx_attempts_user_problem ON attempts(user_id, problem_id);
            CREATE UNIQUE INDEX IF NOT EXISTS idx_attempts_user_problem_unique
                ON attempts(user_id, problem_id);
            """
        )

        # Moderator role and appeal columns are additive for existing databases.
        moderation_event_columns = {
            row["name"] for row in db.execute("PRAGMA table_info(collection_moderation_events)").fetchall()
        }
        if "report_id" not in moderation_event_columns:
            db.execute("ALTER TABLE collection_moderation_events ADD COLUMN report_id INTEGER REFERENCES problem_collection_reports(id) ON DELETE SET NULL")
        if "reversed_at" not in moderation_event_columns:
            db.execute("ALTER TABLE collection_moderation_events ADD COLUMN reversed_at TEXT")

        # Community publishing is additive; existing collections remain private.
        problem_set_columns = {
            row["name"] for row in db.execute("PRAGMA table_info(problem_sets)").fetchall()
        }
        problem_set_migrations = {
            "visibility": "ALTER TABLE problem_sets ADD COLUMN visibility TEXT NOT NULL DEFAULT 'private'",
            "published_at": "ALTER TABLE problem_sets ADD COLUMN published_at TEXT",
            "moderation_status": "ALTER TABLE problem_sets ADD COLUMN moderation_status TEXT NOT NULL DEFAULT 'active'",
            "moderated_at": "ALTER TABLE problem_sets ADD COLUMN moderated_at TEXT",
        }
        for column, statement in problem_set_migrations.items():
            if column not in problem_set_columns:
                db.execute(statement)
        db.execute("CREATE INDEX IF NOT EXISTS idx_problem_sets_visibility ON problem_sets(visibility, published_at DESC)")

        # Problem difficulty metadata is additive so existing hosted databases
        # can be upgraded without recreating the problem bank.
        problem_columns = {
            row["name"] for row in db.execute("PRAGMA table_info(problems)").fetchall()
        }
        problem_migrations = {
            "difficulty_source": "ALTER TABLE problems ADD COLUMN difficulty_source TEXT NOT NULL DEFAULT 'contest_estimate'",
            "difficulty_confidence": "ALTER TABLE problems ADD COLUMN difficulty_confidence REAL NOT NULL DEFAULT 0.25",
            "difficulty_version": "ALTER TABLE problems ADD COLUMN difficulty_version INTEGER NOT NULL DEFAULT 1",
            "difficulty_components_json": "ALTER TABLE problems ADD COLUMN difficulty_components_json TEXT NOT NULL DEFAULT '{}'",
            "aops_match_status": "ALTER TABLE problems ADD COLUMN aops_match_status TEXT NOT NULL DEFAULT 'not_checked'",
            "aops_reference_url": "ALTER TABLE problems ADD COLUMN aops_reference_url TEXT",
            "competition_year": "ALTER TABLE problems ADD COLUMN competition_year INTEGER",
            "problem_number": "ALTER TABLE problems ADD COLUMN problem_number INTEGER",
            "problem_section": "ALTER TABLE problems ADD COLUMN problem_section TEXT",
        }
        for column, statement in problem_migrations.items():
            if column not in problem_columns:
                db.execute(statement)

        # Capture the student's skill immediately before an attempt and the
        # problem score used at that time. These observations support a later
        # empirical item-difficulty update without changing historical attempts.
        attempt_columns = {
            row["name"] for row in db.execute("PRAGMA table_info(attempts)").fetchall()
        }
        if "rating_before" not in attempt_columns:
            db.execute("ALTER TABLE attempts ADD COLUMN rating_before REAL")
        if "problem_difficulty_at_attempt" not in attempt_columns:
            db.execute("ALTER TABLE attempts ADD COLUMN problem_difficulty_at_attempt REAL")

        # Existing accounts predate email verification; keep them trusted so
        # current users are not unexpectedly locked out by this migration.
        user_columns = {
            row["name"] for row in db.execute("PRAGMA table_info(users)").fetchall()
        }
        if "email_verified" not in user_columns:
            db.execute(
                "ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 1"
            )
        if "session_version" not in user_columns:
            db.execute(
                "ALTER TABLE users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0"
            )
        if "google_sub" not in user_columns:
            db.execute("ALTER TABLE users ADD COLUMN google_sub TEXT")
        if "bio" not in user_columns:
            db.execute("ALTER TABLE users ADD COLUMN bio TEXT NOT NULL DEFAULT ''")
        if "avatar_data" not in user_columns:
            db.execute("ALTER TABLE users ADD COLUMN avatar_data TEXT")
        if "show_solved_on_card" not in user_columns:
            db.execute("ALTER TABLE users ADD COLUMN show_solved_on_card INTEGER NOT NULL DEFAULT 1")
        if "location_sharing_enabled" not in user_columns:
            db.execute("ALTER TABLE users ADD COLUMN location_sharing_enabled INTEGER NOT NULL DEFAULT 0")
        visitor_columns = {
            row["name"] for row in db.execute("PRAGMA table_info(visitor_locations)").fetchall()
        }
        if "user_id" not in visitor_columns:
            db.execute("ALTER TABLE visitor_locations ADD COLUMN user_id INTEGER REFERENCES users(id) ON DELETE SET NULL")
        db.execute("CREATE INDEX IF NOT EXISTS idx_visitor_locations_user ON visitor_locations(user_id)")
        mock_contest_columns = {
            row["name"] for row in db.execute("PRAGMA table_info(mock_contests)").fetchall()
        }
        if "exam_days" not in mock_contest_columns:
            db.execute("ALTER TABLE mock_contests ADD COLUMN exam_days INTEGER NOT NULL DEFAULT 1")
        mock_answer_columns = {
            row["name"] for row in db.execute("PRAGMA table_info(mock_contest_answers)").fetchall()
        }
        if "day_number" not in mock_answer_columns:
            db.execute("ALTER TABLE mock_contest_answers ADD COLUMN day_number INTEGER NOT NULL DEFAULT 1")
        if "score" not in mock_answer_columns:
            db.execute("ALTER TABLE mock_contest_answers ADD COLUMN score INTEGER")

        db.execute(
            "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub_unique "
            "ON users(google_sub) WHERE google_sub IS NOT NULL"
        )


def ensure_session_secret():
    """Use a stable configured secret in production."""
    configured_secret = os.getenv("OI_SESSION_SECRET")
    if configured_secret:
        return configured_secret.encode("utf-8")

    secret_dir = DATA_DIR / "security"
    secret_file = secret_dir / "session.key"
    secret_dir.mkdir(parents=True, exist_ok=True)

    try:
        if secret_file.exists():
            return secret_file.read_bytes()

        import secrets

        value = secrets.token_bytes(48)
        descriptor = os.open(
            secret_file,
            os.O_WRONLY | os.O_CREAT | os.O_EXCL,
            0o600,
        )
        with os.fdopen(descriptor, "wb") as handle:
            handle.write(value)

        return value
    except OSError:
        import secrets
        return secrets.token_bytes(48)
