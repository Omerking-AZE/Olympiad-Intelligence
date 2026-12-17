# Moderator operations

## Roles and assignments
- Administrator access continues to use the existing server-side administrator allowlist.
- A signed-in user may submit one pending moderator application. Applying does not grant any permissions.
- Only an administrator can approve/reject applications and assign/revoke queue access.
- Queue assignments are explicit and checked on every request. PR60 enables the `community_collections` queue only.
- Revoking the last active queue also revokes the application's moderator status. A user may apply again after rejection/revocation.

## Moderator queue scope
- Moderators may read only community collection reports in an explicitly assigned queue.
- Responses contain the report ID, collection ID/name, report reason/details, status, and created time.
- Responses intentionally omit reporter/owner IDs, display names, email addresses, profile data, notebook data, contest submissions, and unrelated account records.
- Moderators cannot act on reports where they are the reporter or collection owner.
- Allowed moderator decisions are dismiss and hide. Permanent deletion and all administrator endpoints remain unavailable to moderators.
- The pre-existing public collection report flow remains the user-facing report path.

## Appeals
- A collection owner may submit one appeal for each upheld hide action while the collection still exists.
- Appeals are visible to administrators, not to moderators.
- Only an administrator may accept/reject an appeal.
- An accepted appeal reverses the selected moderation event. A collection becomes public again only when no unreversed hide action remains for that collection.
- An appeal cannot restore a collection that was permanently deleted. The owner-facing interface explains this limitation.

## Audit
- Moderator applications, queue assignments/revocations, moderator report decisions, user appeals, and administrator appeal decisions are recorded in `moderation_action_log`.
- Existing administrator community-report decisions continue to be recorded in `admin_audit_log` and are also represented in the moderation log.
- Moderation events link to the originating report where available. Accepted appeals set `reversed_at`, so reversed events no longer count toward the repeat-offence restriction.

## Data migration and rollback
- New role, assignment, action-log, and appeal tables are additive and created by the existing idempotent `init_db()` path.
- Existing moderation events receive nullable `report_id` and `reversed_at` columns through additive migrations.
- No existing accounts, private notebooks, contest submissions, problem records, or ratings are rewritten.
- Rollback: revert PR60. The new role/appeal tables can remain unused; no production backfill is required.
