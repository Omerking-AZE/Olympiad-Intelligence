# Platform Expansion — Product and Technical Specification

Status: approved product direction; implementation is staged and not yet shipped.
Last updated: 2026-12-14.

This document records the decisions approved during product planning. It is a specification, not a claim that these features are already implemented.

## Product direction

Olympiad Intelligence will grow from a problem bank and practice-rating workspace into an olympiad-mathematics preparation and community platform. The scope is olympiad mathematics only. Physics, general programming help, and unrelated general-purpose tutoring are out of scope.

The previously discussed general AI Tutor / AI Problem Tutor is deferred. Do not add a paid model gateway or make core product functionality depend on a per-token AI provider as part of this expansion. Prefer deterministic, testable recommendation and contest workflows. Any future AI proposal must be separately reviewed for quality, cost, privacy, and provider limits.

## Existing product constraints

- Preserve the existing eight skill dimensions: algebra, geometry, number theory, discrete mathematics, proof, reasoning, calculation, and case analysis.
- Preserve existing accounts, sessions, attempts, ratings, problem records, source attribution, and localization routes.
- Production data is in Turso/libSQL; local development uses SQLite through the shared store abstraction.
- Do not run destructive migrations or bulk rating recalculations as part of feature rollout.
- Keep uploads out of the Turso database. Use a durable object-storage provider only after its retention, access control, upload validation, and deletion behavior are configured.
- All new user-facing features must support the existing eight locales: en, es, tr, az, zh, ru, fr, de.
- The public site remains on the existing Vercel URL; no paid custom domain is required.
- User-facing claims, README, Privacy Policy, and Terms must distinguish shipped functionality from planned functionality.

## 1. Daily Problem

- One shared Daily Problem for all users, rolling over at 00:00 UTC.
- Show a countdown to the next problem.
- Users may mark the daily item as Solved, Attempted, or Skipped. Solved and Attempted count as participation; Skipped does not.
- Participation can count only once per UTC day.
- Maintain current streak, longest streak, participation history, milestone achievements (including 7, 30, 100, and 365 days), and shareable achievement cards.
- No separate personalized daily-practice feed. Users who want more practice can use the Problem Bank or create a Mock Contest.
- Public discussion: anyone can read; signed-in users can post. Support LaTeX in comments. Include reporting and moderation controls; do not allow image attachments in comments.
- Publish the previous day's verified official solution at the next 00:00 UTC rollover. If verification is incomplete, do not label an unverified answer as official.
- Streak and Daily Problem activity do not affect skill ratings.

## 2. Weekly Challenge

- One shared weekly challenge.
- Score on an integer 0–10 scale only; no half-points.
- Ranking uses competition-style tie handling: equal scores share a place and the next place skips accordingly. Submission speed does not break ties.
- Public leaderboard is opt-in. Display only display name, score, rank, and verification status; never expose email or private account fields.
- Submission images remain private. Close submissions when the challenge ends; retain required files only until assessment is complete and final results are announced, then automatically delete them. Keep only permitted result/history metadata afterward.
- Community solution comments can be discussed and liked. A potentially correct community solution reaches moderator review at a threshold that adapts to community size; likes alone never certify correctness.
- Include reporting, anti-abuse protections, and moderator/admin review.
- Rating impact: only verified contest results may affect skill ratings, and the rating policy must be calibrated and documented before enabling production updates.

## 3. Mock Contest Builder

Support these contest templates: IMO, IMO Shortlist, APMO, JBMO, EGMO, USAMO, USAJMO, AIME, AMC 10, AMC 12, HMMT, and Baltic Way, plus Custom format.

Two creation modes:
1. Official Past Papers: use correctly attributed, rights-reviewed past papers and preserve the original contest structure.
2. Custom Mock: select problems from the existing Problem Bank by topic, difficulty, count, and duration.

Both modes support:
- Online timed contest with countdown, question navigation, autosaved answers, and server-authoritative start/end timestamps.
- No pause. Refreshing or closing the browser must not reset or pause the clock. Expiration auto-submits.
- Printable PDF export, including a question paper and separate answer sheet; solutions only when legally available and verified.
- Per-question response editor supporting text, LaTeX, and optional handwritten image uploads.
- Private solution and image history retained in the user's account, with user-controlled deletion.
- Objective-answer contests can be auto-marked against trusted answer keys. Proof-based contests use the relevant official rubric where available; otherwise require moderator assessment. Users may request moderator review.
- Only verified and assessed mock results may affect skill ratings. Do not update ratings from unreviewed or self-reported scores.
- Review copyright/redistribution rights before including official papers, statements, figures, or solutions.

## 4. Custom Problem Sets and Community Collections

- Users can create multiple collections using only existing Problem Bank problems in the initial release.
- Collections are private by default. Owners may publish them.
- Other users can browse public collections, like them, filter/search by topic, difficulty, and competition, and copy a collection into their own library.
- Copying creates an independent snapshot. Later edits or deletion of the original must not alter the copy.
- Show collection creator, problem count, and topics.
- No comments on collections.
- Include Report, admin review, hide/delete actions, and restrictions for repeated abuse.
- User-created problem statements are deferred to a later, separately moderated feature.

## 5. Solution Notebook

- Users can create any number of notebooks, each with multiple pages.
- Editor supports keyboard text with mathematical LaTeX and freehand ink/drawing (mouse, stylus, or touch).
- Page backgrounds: squared (default), lined, dotted, and blank.
- Handwriting-style fonts and blue-ink visual theme.
- Font selection must be glyph-aware: Azerbaijani must correctly render Ə/ə, Ç/ç, Ş/ş, Ö/ö, Ğ/ğ, İ/i, I/ı; Turkish and all supported locales must have suitable glyph coverage. Do not rely on a font that silently falls back for key letters.
- Proposed font direction: Caveat for Azerbaijani; Kalam for suitable Latin-script locales; a Cyrillic-capable handwriting font for Russian; Ma Shan Zheng for Chinese, subject to a glyph-coverage test and license review. Use appropriate fallbacks for other locales.
- Users can share a page or entire notebook; sharing is off by default.
- Other users can copy a shared notebook as an independent snapshot.
- Export either the entire notebook or selected pages to PDF, preserving page background, text, ink, and mathematical notation.
- Users can edit and delete their own notebooks and pages.

## 6. Advanced Overview and recommendations

Overview should provide:
1. Rating progress across the eight skill areas.
2. Topic performance.
3. Difficulty analysis.
4. Activity calendar.
5. Problem statistics.
6. Contest performance.
7. Weakness analysis.
8. Personal records, including highest rating and longest streak.
9. Personalized Training Recommendations based on actual recorded evidence.

Support date-range filters and weekly/monthly views. Do not fabricate values where data is missing. Explain why each recommendation is shown. Recommendations should initially use deterministic rules and existing rating/attempt data, not a paid AI service.

## 7. Training Roadmap

- Users can create multiple independent roadmaps.
- At creation, collect target olympiad, exam date (or estimated timeframe), and available weekly study hours.
- Determine current level from existing skill ratings; do not ask the user to self-label as beginner/advanced. If evidence is insufficient, clearly mark the baseline as provisional and gather more practice data.
- Build a personalized topic sequence and weekly goals, with concrete problems selected from the Problem Bank.
- Adapt the plan as verified practice evidence changes: increase challenge in stronger areas and allocate additional practice to weaker areas.
- User retains control: add/remove/reorder topics, mark milestones complete, pause/resume a roadmap, and accept/reject suggested changes.
- Roadmaps must not change ratings by themselves.

## 8. Moderator roles

- Users can apply for moderator status.
- Only an administrator can approve or reject applications and assign/revoke moderator permissions.
- Moderators receive only the minimum access needed for assigned queues.
- Log moderation actions and provide report/appeal paths.
- Do not expose private notebooks, private contest submissions, email addresses, or unrelated account data to moderators.

## 9. Privacy, retention, and safety

Before enabling uploads or public sharing:
- Validate file type by content, size, dimensions, and safe decoding; reject executable or unsupported files.
- Use private object storage and short-lived signed access URLs; never expose raw private object keys.
- Enforce ownership/authorization server-side on every read, write, share, export, and delete.
- Define deletion schedules and verify automatic deletion with tests and operational logs.
- Avoid storing uploaded images in the application database.
- Keep private submissions private unless the user explicitly publishes them.
- Minimize personal data on leaderboards and make public visibility opt-in where specified.
- Add rate limits, abuse reporting, moderation audit logs, and safe text handling.
- Update Privacy Policy and Terms only when each feature is actually shipped; explain collected data, purposes, storage provider, retention, deletion, sharing, moderation, and age-related considerations accurately. Obtain appropriate legal review before broad launch.

## 10. Localization, README, and public communications

- Localize all new interface strings into en, es, tr, az, zh, ru, fr, and de.
- Preserve locale-prefixed URLs and existing language preference behavior.
- Update README feature tables and completion checklists only after implementation and tests are complete.
- Keep planned features clearly marked as planned until deployed.
- Update public Home/landing-page feature descriptions after the relevant feature is live.
- Update Privacy Policy and Terms to match actual shipped data practices, not aspirational behavior.

## 11. Rollout and pull-request strategy

Deliver small, independently testable PRs. Suggested sequence:
1. Review and reconcile the existing open PR #39 before merging: it currently introduces an AI Gateway-based solution-review path, which conflicts with the later approved direction to defer the general AI tutor and avoid a paid AI dependency. Do not merge #39 unchanged without an explicit product decision.
2. Inspect and harden the shared schema/migration and upload-storage foundations.
3. Daily Problem, UTC rollover, streaks, achievements, comments, moderation.
4. Weekly Challenge scoring, opt-in leaderboard, community solutions, review queue, retention.
5. Mock Contest engine and storage, then official-paper and PDF workflows.
6. Custom Problem Sets and Community Collections.
7. Solution Notebook editor, glyph-tested fonts, sharing, and PDF export.
8. Overview analytics and deterministic recommendations.
9. Training Roadmap.
10. Admin/moderator workflows, localization, public Home, README, Privacy Policy, and Terms updates.

Each PR must include:
- Focused backend/frontend tests and migration tests.
- Authorization and privacy tests for private data.
- Localization updates for all eight languages.
- A clear migration/rollback note.
- No production data migration or rating recalculation without a separate reviewed operation.
- CI passing before merge.

Do not claim any feature is implemented until the code, tests, and deployment are verified.
