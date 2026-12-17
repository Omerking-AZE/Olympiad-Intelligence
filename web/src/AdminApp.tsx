import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { VisitorMap } from "./VisitorLocation";

type AdminUser = { id: number; email: string; display_name: string; is_admin: boolean };
type AdminTab = "overview" | "users" | "activity" | "reports" | "community" | "moderators" | "audit" | "visitors" | "dataset" | "system";
type DomainStat = { domain: string; count: number };
type Overview = {
  generated_at: string;
  metrics: {
    total_users: number; verified_users: number; signups_last_7_days: number;
    total_problems: number; pending_translations: number; recorded_attempts: number;
    shared_locations: number; active_users_last_7_days?: number;
    active_users_last_30_days?: number; activity_events_24h?: number; audit_events?: number; pending_reports?: number;
  };
  domains: DomainStat[];
  system: { api: string; database: string };
};
type PageInfo = { page: number; pages: number; per_page: number; total: number };
type UserRow = {
  id: number; email: string; display_name: string; created_at: string; email_verified: boolean;
  auth_provider: string; last_login: string | null; recorded_problems: number;
  solved_problems: number; last_activity: string | null; is_admin: boolean;
};
type UserDetail = {
  user: UserRow;
  profile: {
    overall_rating: number; tier: string; problems_attempted: number; problems_solved: number;
    skill_ratings: Record<string, number>; skill_attempts: Record<string, number>;
    strongest_skills: string[]; high_priority_weaknesses: string[];
  };
  recent_problems: Array<{
    problem_id: string; title: string; result: string; skill: string; rating_after: number;
    domain: string | null; country: string | null; competition: string | null; created_at: string;
  }>;
  activity: Array<{ id: number; event_type: string; details: Record<string, unknown>; created_at: string }>;
};
type ActivityItem = {
  id: number; event_type: string; details: Record<string, unknown>; created_at: string;
  user: { id: number; email: string; display_name: string } | null;
};
type ReportItem = {
  report_id: number; problem_id: string; issue_type: string; current_title: string;
  suggested_value: string; description: string; status: string; created_at: string;
  admin_note?: string; reporter?: { id: number; email: string; display_name: string } | null;
};
type CommunityReport = {
  report_id: number;
  collection_id: number;
  collection_name: string;
  collection_owner_user_id: number;
  reason: string;
  details: string;
  status: string;
  action?: string | null;
  admin_note: string;
  created_at: string;
  reporter_name?: string | null;
  reporter_email?: string | null;
  owner_name?: string | null;
  owner_email?: string | null;
};
type AuditItem = {
  id: number; action: string; target_type: string | null; target_id: string | null;
  details: Record<string, unknown>; created_at: string; admin_email: string | null; admin_name: string | null;
};
type ModeratorApplicationAdmin = {
  id: number; user_id: number; motivation: string; status: string; reviewer_note: string;
  created_at: string; reviewed_at: string | null; display_name: string; email: string;
};
type ModeratorAssignmentAdmin = {
  user_id: number; queue_key: string; queue_label: string; status: string;
  created_at: string; revoked_at: string | null; display_name: string; email: string;
};
type ModerationAuditAdmin = {
  id: number; actor_user_id: number | null; actor_role: string; actor_name: string | null;
  action: string; target_type: string; target_id: string; details: Record<string, unknown>; created_at: string;
};
type ModeratorManagement = {
  ok: boolean; applications: ModeratorApplicationAdmin[];
  assignments: ModeratorAssignmentAdmin[]; audit: ModerationAuditAdmin[];
};
type ModerationAppealAdmin = {
  appeal_id: number; moderation_event_id: number; collection_id: number; owner_user_id: number;
  appeal_text: string; status: string; review_note: string; created_at: string; reviewed_at: string | null;
  collection_name: string | null; owner_name: string; owner_email: string; action_date: string; report_id: number | null;
};
type SystemHealth = {
  checked_at: string; database: string; database_integrity: string; database_engine: string;
  database_size_bytes: number | null; feedback_store: string; feedback_size_bytes: number;
  counts: Record<string, number>; activity_retention_days: number;
};

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    credentials: "same-origin", cache: "no-store", ...init,
    headers: { ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "Request failed (" + response.status + ")");
  return payload as T;
}

function readTab(): AdminTab {
  const value = new URLSearchParams(window.location.search).get("tab");
  const tabs: AdminTab[] = ["overview", "users", "activity", "reports", "community", "moderators", "audit", "visitors", "dataset", "system"];
  return tabs.includes(value as AdminTab) ? value as AdminTab : "overview";
}
function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}
function compactDate(value?: string | null) {
  if (!value) return "Never";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}
function titleCase(value: string) {
  return value.replace(/[._-]/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}
function MetricCard({ label, value, detail, icon }: { label: string; value: number | string; detail: string; icon: string }) {
  return <article className="oi-admin-metric"><div className="oi-admin-metric-top"><span>{label}</span><b aria-hidden="true">{icon}</b></div><strong>{typeof value === "number" ? value.toLocaleString() : value}</strong><p>{detail}</p></article>;
}
function PageHeading({ kicker, title, copy, children }: { kicker: string; title: string; copy: string; children?: ReactNode }) {
  return <div className="oi-admin-page-heading"><div><span className="oi-admin-kicker">{kicker}</span><h1>{title}</h1><p>{copy}</p></div>{children}</div>;
}
function StatusPill({ children, positive = false }: { children: ReactNode; positive?: boolean }) {
  return <span className={"oi-admin-pill" + (positive ? " is-positive" : "")}>{children}</span>;
}
function EmptyState({ children }: { children: ReactNode }) {
  return <div className="oi-admin-empty-state">{children}</div>;
}

export default function AdminApp() {
  const [phase, setPhase] = useState<"checking" | "signed-out" | "forbidden" | "ready">("checking");
  const [user, setUser] = useState<AdminUser | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [overviewError, setOverviewError] = useState("");
  const [overviewBusy, setOverviewBusy] = useState(false);
  const [tab, setTab] = useState<AdminTab>(readTab);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [users, setUsers] = useState<UserRow[]>([]);
  const [usersPage, setUsersPage] = useState(1);
  const [usersPages, setUsersPages] = useState(1);
  const [usersTotal, setUsersTotal] = useState(0);
  const [userSearch, setUserSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [userFilter, setUserFilter] = useState("all");
  const [usersBusy, setUsersBusy] = useState(false);
  const [usersError, setUsersError] = useState("");
  const [selectedUser, setSelectedUser] = useState<number | null>(null);
  const [userDetail, setUserDetail] = useState<UserDetail | null>(null);
  const [detailBusy, setDetailBusy] = useState(false);

  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [activityPage, setActivityPage] = useState(1);
  const [activityPages, setActivityPages] = useState(1);
  const [activityTotal, setActivityTotal] = useState(0);
  const [activityBusy, setActivityBusy] = useState(false);
  const [activityError, setActivityError] = useState("");

  const [reports, setReports] = useState<ReportItem[]>([]);
  const [reportCounts, setReportCounts] = useState<Record<string, number>>({});
  const [reportFilter, setReportFilter] = useState("all");
  const [reportsBusy, setReportsBusy] = useState(false);
  const [reportsError, setReportsError] = useState("");
  const [reportEdits, setReportEdits] = useState<Record<number, { status: string; note: string }>>({});
  const [savingReport, setSavingReport] = useState<number | null>(null);

  const [communityReports, setCommunityReports] = useState<CommunityReport[]>([]);
  const [communityReportCounts, setCommunityReportCounts] = useState<Record<string, number>>({});
  const [communityReportsBusy, setCommunityReportsBusy] = useState(false);
  const [communityReportsError, setCommunityReportsError] = useState("");
  const [communityReportNotes, setCommunityReportNotes] = useState<Record<number, string>>({});
  const [communityReportBusyId, setCommunityReportBusyId] = useState<number | null>(null);

  const [moderatorManagement, setModeratorManagement] = useState<ModeratorManagement | null>(null);
  const [moderatorManagementBusy, setModeratorManagementBusy] = useState(false);
  const [moderatorManagementError, setModeratorManagementError] = useState("");
  const [moderatorActionBusyId, setModeratorActionBusyId] = useState<number | null>(null);
  const [moderatorReviewerNotes, setModeratorReviewerNotes] = useState<Record<number, string>>({});
  const [moderationAppeals, setModerationAppeals] = useState<ModerationAppealAdmin[]>([]);
  const [moderationAppealsBusy, setModerationAppealsBusy] = useState(false);
  const [moderationAppealsError, setModerationAppealsError] = useState("");
  const [appealReviewBusyId, setAppealReviewBusyId] = useState<number | null>(null);
  const [appealReviewerNotes, setAppealReviewerNotes] = useState<Record<number, string>>({});

  const [audit, setAudit] = useState<AuditItem[]>([]);
  const [auditPage, setAuditPage] = useState(1);
  const [auditPages, setAuditPages] = useState(1);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditBusy, setAuditBusy] = useState(false);
  const [auditError, setAuditError] = useState("");
  const [system, setSystem] = useState<SystemHealth | null>(null);
  const [systemBusy, setSystemBusy] = useState(false);
  const [systemError, setSystemError] = useState("");

  const loadOverview = useCallback(async () => {
    await Promise.resolve();
    setOverviewBusy(true);
    setOverviewError("");
    try {
      const result = await api<Overview>("/api/admin/overview");
      setOverview(result);
      setReportCounts((current) => ({ ...current, PENDING: result.metrics.pending_reports ?? current.PENDING ?? 0 }));
    } catch (reason) { setOverviewError(reason instanceof Error ? reason.message : "Dashboard data could not be loaded."); }
    finally { setOverviewBusy(false); }
  }, []);

  const loadUsers = useCallback(async () => {
    await Promise.resolve();
    setUsersBusy(true); setUsersError("");
    try {
      const params = new URLSearchParams({ page: String(usersPage), per_page: "25", status: userFilter });
      if (appliedSearch) params.set("q", appliedSearch);
      const result = await api<{ users: UserRow[] } & PageInfo>("/api/admin/users?" + params);
      setUsers(result.users); setUsersTotal(result.total); setUsersPages(result.pages);
    } catch (reason) { setUsersError(reason instanceof Error ? reason.message : "Users could not be loaded."); }
    finally { setUsersBusy(false); }
  }, [usersPage, userFilter, appliedSearch]);

  const loadActivity = useCallback(async () => {
    await Promise.resolve();
    setActivityBusy(true); setActivityError("");
    try {
      const result = await api<{ events: ActivityItem[] } & PageInfo>("/api/admin/activity?page=" + activityPage + "&per_page=50");
      setActivity(result.events); setActivityTotal(result.total); setActivityPages(result.pages);
    } catch (reason) { setActivityError(reason instanceof Error ? reason.message : "Activity could not be loaded."); }
    finally { setActivityBusy(false); }
  }, [activityPage]);

  const loadReports = useCallback(async () => {
    await Promise.resolve();
    setReportsBusy(true); setReportsError("");
    try {
      const result = await api<{ reports: ReportItem[]; status_counts: Record<string, number> }>("/api/admin/reports?status=" + reportFilter);
      setReports(result.reports); setReportCounts(result.status_counts);
      setReportEdits((current) => {
        const next = { ...current };
        result.reports.forEach((report) => {
          if (!next[report.report_id]) next[report.report_id] = { status: report.status, note: report.admin_note || "" };
        });
        return next;
      });
    } catch (reason) { setReportsError(reason instanceof Error ? reason.message : "Reports could not be loaded."); }
    finally { setReportsBusy(false); }
  }, [reportFilter]);

  const loadCommunityReports = useCallback(async () => {
    await Promise.resolve();
    setCommunityReportsBusy(true);
    setCommunityReportsError("");
    try {
      const result = await api<{ reports: CommunityReport[]; status_counts: Record<string, number> }>(
        "/api/admin/community-collection-reports?status=all"
      );
      setCommunityReports(result.reports);
      setCommunityReportCounts(result.status_counts);
      setCommunityReportNotes((current) => {
        const next = { ...current };
        result.reports.forEach((report) => {
          if (next[report.report_id] === undefined) next[report.report_id] = report.admin_note || "";
        });
        return next;
      });
    } catch (reason) {
      setCommunityReportsError(reason instanceof Error ? reason.message : "Community reports could not be loaded.");
    } finally {
      setCommunityReportsBusy(false);
    }
  }, []);

  const loadModeratorManagement = useCallback(async () => {
    await Promise.resolve();
    setModeratorManagementBusy(true); setModeratorManagementError("");
    try {
      const result = await api<ModeratorManagement>("/api/admin/moderators");
      setModeratorManagement(result);
    } catch (reason) {
      setModeratorManagementError(reason instanceof Error ? reason.message : "Moderator applications could not be loaded.");
    } finally { setModeratorManagementBusy(false); }
  }, []);

  const loadModerationAppeals = useCallback(async () => {
    await Promise.resolve();
    setModerationAppealsBusy(true); setModerationAppealsError("");
    try {
      const result = await api<{ appeals: ModerationAppealAdmin[] }>("/api/admin/moderation-appeals");
      setModerationAppeals(result.appeals);
    } catch (reason) {
      setModerationAppealsError(reason instanceof Error ? reason.message : "Moderation appeals could not be loaded.");
    } finally { setModerationAppealsBusy(false); }
  }, []);

  const loadAudit = useCallback(async () => {
    await Promise.resolve();
    setAuditBusy(true); setAuditError("");
    try {
      const result = await api<{ events: AuditItem[] } & PageInfo>("/api/admin/audit?page=" + auditPage);
      setAudit(result.events); setAuditTotal(result.total); setAuditPages(result.pages);
    } catch (reason) { setAuditError(reason instanceof Error ? reason.message : "Audit history could not be loaded."); }
    finally { setAuditBusy(false); }
  }, [auditPage]);

  const loadSystem = useCallback(async () => {
    await Promise.resolve();
    setSystemBusy(true); setSystemError("");
    try { setSystem(await api<SystemHealth>("/api/admin/system")); }
    catch (reason) { setSystemError(reason instanceof Error ? reason.message : "System checks could not be loaded."); }
    finally { setSystemBusy(false); }
  }, []);

  useEffect(() => {
    let active = true;
    api<AdminUser>("/api/me").then((session) => {
      if (!active) return;
      if (!session.is_admin) { setPhase("forbidden"); return; }
      setUser(session); setPhase("ready");
    }).catch(() => { if (active) setPhase("signed-out"); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (tab === "overview") url.searchParams.delete("tab");
    else url.searchParams.set("tab", tab);
    window.history.replaceState({}, "", url.pathname + url.search + url.hash);
  }, [tab]);

  useEffect(() => {
    if (phase !== "ready") return;
    const refreshTimer = window.setTimeout(() => {
      if (tab === "overview" || tab === "dataset") void loadOverview();
      if (tab === "users") void loadUsers();
      if (tab === "activity") void loadActivity();
      if (tab === "reports") void loadReports();
      if (tab === "community") void loadCommunityReports();
      if (tab === "moderators") { void loadModeratorManagement(); void loadModerationAppeals(); }
      if (tab === "audit") void loadAudit();
      if (tab === "system") void loadSystem();
    }, 0);
    return () => window.clearTimeout(refreshTimer);
  }, [phase, tab, loadOverview, loadUsers, loadActivity, loadReports, loadCommunityReports, loadModeratorManagement, loadModerationAppeals, loadAudit, loadSystem]);

  useEffect(() => {
    if (phase !== "ready" || tab !== "users" || selectedUser === null) return;
    let active = true;
    const loadDetail = async () => {
      await Promise.resolve();
      if (!active) return;
      setDetailBusy(true);
      try {
        const result = await api<UserDetail>("/api/admin/users/" + selectedUser);
        if (active) setUserDetail(result);
      } catch (reason) {
        if (active) setUsersError(reason instanceof Error ? reason.message : "Account details could not be loaded.");
      } finally {
        if (active) setDetailBusy(false);
      }
    };
    void loadDetail();
    return () => { active = false; };
  }, [phase, tab, selectedUser]);

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loginBusy) return;
    setLoginBusy(true); setLoginError("");
    try {
      await api<{ user: AdminUser }>("/api/auth/login", { method: "POST", body: JSON.stringify({ email: email.trim(), password }) });
      const session = await api<AdminUser>("/api/me");
      if (!session.is_admin) {
        await api("/api/auth/logout", { method: "POST", body: JSON.stringify({}) }).catch(() => undefined);
        setPhase("forbidden"); setLoginError("This account is not on the administrator allowlist.");
        setPassword(""); return;
      }
      setUser(session); setPassword(""); setPhase("ready");
    } catch (reason) { setLoginError(reason instanceof Error ? reason.message : "Sign-in could not be completed."); }
    finally { setLoginBusy(false); }
  }
  async function logout() {
    try { await api("/api/auth/logout", { method: "POST", body: JSON.stringify({}) }); } catch { /* Session may already be expired. */ }
    setUser(null); setPhase("signed-out"); setTab("overview");
  }
  function navigate(next: AdminTab) { setTab(next); setMobileNavOpen(false); setSelectedUser(null); }
  async function reviewCommunityReport(report: CommunityReport, action: "dismiss" | "hide" | "delete") {
    if (communityReportBusyId !== null) return;
    const confirmation = action === "delete"
      ? "Permanently delete this public collection and its saved entries?"
      : action === "hide"
        ? "Hide this collection from the public community?"
        : "Dismiss this report without changing the collection?";
    if (!window.confirm(confirmation)) return;
    setCommunityReportBusyId(report.report_id);
    setCommunityReportsError("");
    try {
      await api("/api/admin/community-collection-reports/action", {
        method: "POST",
        body: JSON.stringify({
          report_id: report.report_id,
          action,
          admin_note: communityReportNotes[report.report_id] || "",
        }),
      });
      await loadCommunityReports();
      void loadAudit();
      void loadOverview();
    } catch (reason) {
      setCommunityReportsError(reason instanceof Error ? reason.message : "Community report could not be reviewed.");
    } finally {
      setCommunityReportBusyId(null);
    }
  }

  async function reviewModeratorApplication(application: ModeratorApplicationAdmin, action: "approve" | "reject") {
    if (moderatorActionBusyId !== null) return;
    setModeratorActionBusyId(application.id); setModeratorManagementError("");
    try {
      await api("/api/admin/moderators/action", {
        method: "POST",
        body: JSON.stringify({
          action, application_id: application.id, queue_key: "community_collections",
          reviewer_note: moderatorReviewerNotes[application.id] || "",
        }),
      });
      await loadModeratorManagement();
      void loadAudit();
    } catch (reason) {
      setModeratorManagementError(reason instanceof Error ? reason.message : "Moderator application could not be reviewed.");
    } finally { setModeratorActionBusyId(null); }
  }

  async function revokeModeratorAssignment(assignment: ModeratorAssignmentAdmin) {
    if (moderatorActionBusyId !== null) return;
    if (!window.confirm("Revoke this moderator's access to the assigned queue?")) return;
    setModeratorActionBusyId(assignment.user_id); setModeratorManagementError("");
    try {
      await api("/api/admin/moderators/action", {
        method: "POST",
        body: JSON.stringify({ action: "revoke", user_id: assignment.user_id, queue_key: assignment.queue_key }),
      });
      await loadModeratorManagement();
      void loadAudit();
    } catch (reason) {
      setModeratorManagementError(reason instanceof Error ? reason.message : "Moderator access could not be revoked.");
    } finally { setModeratorActionBusyId(null); }
  }

  async function reviewModerationAppeal(appeal: ModerationAppealAdmin, decision: "accepted" | "rejected") {
    if (appealReviewBusyId !== null) return;
    if (decision === "accepted" && !window.confirm("Accept this appeal and reverse the selected moderation action? The collection is restored only after all upheld hide actions are reversed.")) return;
    setAppealReviewBusyId(appeal.appeal_id); setModerationAppealsError("");
    try {
      await api("/api/admin/moderation-appeals/action", {
        method: "POST",
        body: JSON.stringify({
          appeal_id: appeal.appeal_id, decision,
          review_note: appealReviewerNotes[appeal.appeal_id] || "",
        }),
      });
      await loadModerationAppeals();
      void loadAudit();
      void loadOverview();
    } catch (reason) {
      setModerationAppealsError(reason instanceof Error ? reason.message : "Appeal could not be reviewed.");
    } finally { setAppealReviewBusyId(null); }
  }

  async function updateReport(report: ReportItem) {
    const edit = reportEdits[report.report_id] || { status: report.status, note: report.admin_note || "" };
    setSavingReport(report.report_id); setReportsError("");
    try {
      await api("/api/admin/reports/update", {
        method: "POST", body: JSON.stringify({ report_id: report.report_id, status: edit.status, admin_note: edit.note }),
      });
      await loadReports();
      void loadAudit();
    } catch (reason) { setReportsError(reason instanceof Error ? reason.message : "Report could not be updated."); }
    finally { setSavingReport(null); }
  }

  const domains = useMemo(() => overview?.domains ?? [], [overview]);
  const tabTitles: Record<AdminTab, string> = {
    overview: "Overview", users: "Users & accounts", activity: "Activity timeline",
    reports: "Reports inbox", community: "Community review", moderators: "Moderators & appeals", audit: "Admin audit log", visitors: "Visitor intelligence",
    dataset: "Dataset health", system: "System health",
  };
  if (phase === "checking") return <main className="oi-admin-loading"><img className="oi-admin-mark" src="/favicon.svg" alt="Olympiad Intelligence" /><p>Restoring administrator session…</p></main>;
  if (phase !== "ready" || !user) {
    return <main className="oi-admin-auth-shell"><section className="oi-admin-login-card">
      <img className="oi-admin-mark" src="/favicon.svg" alt="Olympiad Intelligence" /><span className="oi-admin-kicker">OLYMPIAD INTELLIGENCE · PRIVATE</span>
      <h1>Administrator access</h1><p className="oi-admin-login-copy">Sign in with the account explicitly authorized for the administrator console.</p>
      {phase === "forbidden" && <div className="oi-admin-alert">This account is not authorized to use the administrator console. Sign out and use the designated administrator account.</div>}
      <form onSubmit={submitLogin} className="oi-admin-login-form">
        <label htmlFor="admin-email">Email address</label><input id="admin-email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
        <label htmlFor="admin-password">Password</label><input id="admin-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        {loginError && <p className="oi-admin-error" role="alert">{loginError}</p>}
        <button type="submit" disabled={loginBusy}>{loginBusy ? "Signing in…" : "Sign in securely"}</button>
      </form><a className="oi-admin-back-link" href="https://olympiad-intelligence.vercel.app/en">← Back to Olympiad Intelligence</a>
    </section></main>;
  }

  return <main className="oi-admin-shell">
    <aside className={"oi-admin-sidebar" + (mobileNavOpen ? " is-open" : "")}>
      <a className="oi-admin-brand" href="/en" aria-label="Admin overview"><img className="oi-admin-brand-mark" src="/favicon.svg" alt="" /><span><strong>OLYMPIAD</strong><small>INTELLIGENCE / ADMIN</small></span></a>
      <div className="oi-admin-sidebar-label">PLATFORM</div>
      <nav className="oi-admin-nav" aria-label="Administrator navigation">
        <button className={tab === "overview" ? "active" : ""} onClick={() => navigate("overview")}>Overview</button>
        <button className={tab === "users" ? "active" : ""} onClick={() => navigate("users")}>Users & accounts</button>
        <button className={tab === "activity" ? "active" : ""} onClick={() => navigate("activity")}>Activity timeline</button>
        <button className={tab === "reports" ? "active" : ""} onClick={() => navigate("reports")}>Reports inbox {((reportCounts.PENDING || 0) > 0) && <i>{reportCounts.PENDING}</i>}</button>
        <button className={tab === "community" ? "active" : ""} onClick={() => navigate("community")}>Community review {((communityReportCounts.PENDING || 0) > 0) && <i>{communityReportCounts.PENDING}</i>}</button>
        <button className={tab === "moderators" ? "active" : ""} onClick={() => navigate("moderators")}>Moderators & appeals</button>
        <button className={tab === "dataset" ? "active" : ""} onClick={() => navigate("dataset")}>Dataset health</button>
      </nav>
      <div className="oi-admin-sidebar-label">OPERATIONS</div>
      <nav className="oi-admin-nav" aria-label="Operations navigation">
        <button className={tab === "visitors" ? "active" : ""} onClick={() => navigate("visitors")}>Visitor map</button>
        <button className={tab === "audit" ? "active" : ""} onClick={() => navigate("audit")}>Admin audit log</button>
        <button className={tab === "system" ? "active" : ""} onClick={() => navigate("system")}>System health</button>
      </nav>
      <div className="oi-admin-sidebar-foot"><span>RESTRICTED CONSOLE</span><small>Every admin API request is authorized server-side.</small></div>
    </aside>

    <section className="oi-admin-main">
      <header className="oi-admin-topbar">
        <button type="button" className="oi-admin-mobile-toggle" onClick={() => setMobileNavOpen((open) => !open)} aria-label="Toggle navigation">☰</button>
        <div><span className="oi-admin-kicker">ADMIN CONTROL CENTER</span><strong>{tabTitles[tab]}</strong></div>
        <div className="oi-admin-account"><span><b>{user.display_name}</b><small>{user.email}</small></span><button type="button" onClick={logout}>Log out</button></div>
      </header>

      <div className="oi-admin-content">
        {tab === "overview" && <section>
          <PageHeading kicker="PLATFORM SNAPSHOT" title="Good to see you." copy="Operational signals and student engagement across Olympiad Intelligence.">
            <button type="button" className="oi-admin-refresh" onClick={() => void loadOverview()} disabled={overviewBusy}>{overviewBusy ? "Refreshing…" : "↻ Refresh data"}</button>
          </PageHeading>
          {overviewError && <div className="oi-admin-alert" role="alert">{overviewError}</div>}
          <div className="oi-admin-metrics-grid">
            <MetricCard label="TOTAL ACCOUNTS" value={overview?.metrics.total_users ?? "—"} detail={`${overview?.metrics.verified_users ?? 0} verified accounts`} icon="◎" />
            <MetricCard label="NEW THIS WEEK" value={overview?.metrics.signups_last_7_days ?? "—"} detail="Sign-ups in the last 7 days" icon="↗" />
            <MetricCard label="ACTIVE · 7 DAYS" value={overview?.metrics.active_users_last_7_days ?? "—"} detail={`${overview?.metrics.active_users_last_30_days ?? 0} active in 30 days`} icon="◌" />
            <MetricCard label="PROBLEMS IN BANK" value={overview?.metrics.total_problems ?? "—"} detail={`${overview?.metrics.pending_translations ?? 0} awaiting translation`} icon="∑" />
            <MetricCard label="RECORDED PRACTICE" value={overview?.metrics.recorded_attempts ?? "—"} detail="Distinct problem records" icon="⌁" />
          </div>
          <div className="oi-admin-metrics-grid oi-admin-metrics-grid-small oi-admin-secondary-metrics">
            <MetricCard label="EVENTS · 24 HOURS" value={overview?.metrics.activity_events_24h ?? "—"} detail="Account and learning activity" icon="◷" />
            <MetricCard label="PENDING REPORTS" value={overview?.metrics.pending_reports ?? reportCounts.PENDING ?? "—"} detail="Awaiting administrator review" icon="⚑" />
            <MetricCard label="SHARED AREAS" value={overview?.metrics.shared_locations ?? "—"} detail="Voluntary approximate locations" icon="⌖" />
          </div>
          <div className="oi-admin-overview-grid">
            <article className="oi-admin-panel">
              <div className="oi-admin-panel-heading"><div><span className="oi-admin-kicker">SERVICE STATUS</span><h2>Platform health</h2></div><StatusPill positive>Connected</StatusPill></div>
              <div className="oi-admin-health-row"><span>Backend API</span><b><i />{overview?.system.api ?? "Checking"}</b></div>
              <div className="oi-admin-health-row"><span>Database connection</span><b><i />{overview?.system.database ?? "Checking"}</b></div>
              <div className="oi-admin-health-row"><span>Admin authorization</span><b><i />Verified for this session</b></div>
              <p className="oi-admin-panel-foot">Updated {overview ? formatDate(overview.generated_at) : "—"}</p>
            </article>
            <article className="oi-admin-panel oi-admin-quick-panel">
              <span className="oi-admin-kicker">ADMIN WORKSPACE</span><h2>Account management</h2>
              <p>Open an account to review its profile, recorded problem outcomes, skill ratings and account activity.</p>
              <button type="button" onClick={() => navigate("users")}>Open user directory ↗</button>
            </article>
          </div>
        </section>}

        {tab === "users" && <section>
          <PageHeading kicker="ACCOUNT DIRECTORY" title="Users & accounts" copy="Search registered accounts and review their Olympiad Intelligence activity.">
            <a className="oi-admin-refresh oi-admin-link-button" href="/api/admin/export/users.csv">↓ Export CSV</a>
          </PageHeading>
          <div className="oi-admin-toolbar">
            <form className="oi-admin-search" onSubmit={(event) => { event.preventDefault(); setUsersPage(1); setAppliedSearch(userSearch.trim()); }}>
              <input value={userSearch} onChange={(event) => setUserSearch(event.target.value)} placeholder="Search by name, email or user ID…" aria-label="Search users" />
              <button type="submit">Search</button>
            </form>
            <select value={userFilter} onChange={(event) => { setUserFilter(event.target.value); setUsersPage(1); }} aria-label="Filter accounts">
              <option value="all">All accounts</option><option value="verified">Verified</option><option value="unverified">Unverified</option><option value="admins">Administrators</option>
            </select>
          </div>
          {usersError && <div className="oi-admin-alert" role="alert">{usersError}</div>}
          <article className="oi-admin-panel oi-admin-table-panel">
            <div className="oi-admin-panel-heading"><div><span className="oi-admin-kicker">REGISTERED MEMBERS</span><h2>{usersTotal.toLocaleString()} accounts</h2></div><span className="oi-admin-table-meta">{usersBusy ? "Loading…" : `Page ${usersPage} of ${usersPages}`}</span></div>
            <div className="oi-admin-table-wrap"><table className="oi-admin-table"><thead><tr><th>Account</th><th>Status</th><th>Provider</th><th>Problems</th><th>Last login</th><th>Registered</th></tr></thead><tbody>
              {users.map((item) => <tr key={item.id} onClick={() => { setUserDetail(null); setSelectedUser(item.id); }} className="oi-admin-clickable-row">
                <td><b>{item.display_name}</b><small>{item.email} · #{item.id}</small></td>
                <td><StatusPill positive={item.email_verified}>{item.email_verified ? "Verified" : "Unverified"}</StatusPill>{item.is_admin && <small className="oi-admin-admin-label">ADMIN</small>}</td>
                <td>{item.auth_provider}</td><td>{item.solved_problems}/{item.recorded_problems} solved</td>
                <td>{compactDate(item.last_login)}</td><td>{compactDate(item.created_at)}</td>
              </tr>)}
              {!usersBusy && users.length === 0 && <tr><td colSpan={6}><EmptyState>No accounts match this search.</EmptyState></td></tr>}
            </tbody></table></div>
            <div className="oi-admin-pagination"><span>{usersTotal.toLocaleString()} accounts</span><div><button disabled={usersPage <= 1} onClick={() => setUsersPage((p) => p - 1)}>← Previous</button><button disabled={usersPage >= usersPages} onClick={() => setUsersPage((p) => p + 1)}>Next →</button></div></div>
          </article>
          {selectedUser !== null && <div className="oi-admin-modal-backdrop" role="presentation" onClick={() => setSelectedUser(null)}>
            <section className="oi-admin-user-drawer" role="dialog" aria-modal="true" aria-label="User profile" onClick={(event) => event.stopPropagation()}>
              <div className="oi-admin-drawer-head"><div><span className="oi-admin-kicker">STUDENT ACCOUNT · #{selectedUser}</span><h2>{userDetail?.user.display_name || (detailBusy ? "Loading account…" : "Account details")}</h2></div><button type="button" onClick={() => setSelectedUser(null)} aria-label="Close account details">×</button></div>
              {detailBusy && <EmptyState>Loading student profile…</EmptyState>}
              {userDetail && userDetail.user.id === selectedUser && <>
                <div className="oi-admin-user-identity"><b>{userDetail.user.email}</b><span>{userDetail.user.email_verified ? "Verified" : "Unverified"} · {userDetail.user.auth_provider} sign-in · Joined {formatDate(userDetail.user.created_at)}</span></div>
                <div className="oi-admin-user-stats">
                  <div><small>Rating</small><b>{userDetail.profile.overall_rating}</b></div><div><small>Tier</small><b>{userDetail.profile.tier}</b></div>
                  <div><small>Recorded</small><b>{userDetail.profile.problems_attempted}</b></div><div><small>Solved</small><b>{userDetail.profile.problems_solved}</b></div>
                </div>
                <div className="oi-admin-drawer-section"><span className="oi-admin-kicker">SKILL RATINGS</span><div className="oi-admin-skill-list">
                  {Object.entries(userDetail.profile.skill_ratings || {}).map(([skill, rating]) => <div key={skill}><span>{titleCase(skill)}</span><div><i style={{ width: `${Math.max(0, Math.min(100, rating))}%` }} /></div><b>{rating}</b></div>)}
                </div></div>
                <div className="oi-admin-drawer-section"><span className="oi-admin-kicker">RECENT PRACTICE RECORDS</span>
                  {userDetail.recent_problems.length === 0 ? <EmptyState>No recorded problems yet.</EmptyState> : <div className="oi-admin-activity-list">
                    {userDetail.recent_problems.slice(0, 20).map((item, index) => <div className="oi-admin-activity-item" key={item.problem_id + index}>
                      <span className="oi-admin-activity-marker">{item.result === "solved" ? "✓" : "·"}</span><div><b>{item.title}</b><small>{item.problem_id} · {titleCase(item.skill)} · {item.domain || "Uncategorised"}</small></div><time>{formatDate(item.created_at)}</time>
                    </div>)}
                  </div>}
                </div>
                <div className="oi-admin-drawer-section"><span className="oi-admin-kicker">ACCOUNT ACTIVITY</span>
                  {userDetail.activity.length === 0 ? <EmptyState>New login and activity records will appear here. Earlier activity was not tracked.</EmptyState> : <div className="oi-admin-activity-list">
                    {userDetail.activity.map((item) => <div className="oi-admin-activity-item" key={item.id}><span className="oi-admin-activity-marker">◌</span><div><b>{titleCase(item.event_type)}</b><small>{Object.entries(item.details).map(([key, value]) => `${titleCase(key)}: ${String(value)}`).join(" · ")}</small></div><time>{formatDate(item.created_at)}</time></div>)}
                  </div>}
                </div>
              </>}
            </section>
          </div>}
        </section>}

        {tab === "activity" && <section>
          <PageHeading kicker="PLATFORM EVENT STREAM" title="Activity timeline" copy="Recent account and learning events recorded by the platform.">
            <a className="oi-admin-refresh oi-admin-link-button" href="/api/admin/export/activity.csv">↓ Export CSV</a>
          </PageHeading>
          {activityError && <div className="oi-admin-alert" role="alert">{activityError}</div>}
          <article className="oi-admin-panel">
            <div className="oi-admin-panel-heading"><div><span className="oi-admin-kicker">EVENTS</span><h2>{activityTotal.toLocaleString()} recorded events</h2></div><span className="oi-admin-table-meta">{activityBusy ? "Loading…" : `Page ${activityPage} / ${activityPages}`}</span></div>
            {activity.length === 0 && !activityBusy ? <EmptyState>New activity events will appear after users sign in and practise on the platform.</EmptyState> : <div className="oi-admin-activity-list">
              {activity.map((item) => <div className="oi-admin-activity-item" key={item.id}><span className="oi-admin-activity-marker">◌</span><div><b>{titleCase(item.event_type)}</b><small>{item.user ? <>{item.user.display_name} · {item.user.email} · #{item.user.id}</> : "Account no longer available"}</small><small>{Object.entries(item.details).map(([key, value]) => `${titleCase(key)}: ${String(value)}`).join(" · ")}</small></div><time>{formatDate(item.created_at)}</time></div>)}
            </div>}
            <div className="oi-admin-pagination"><span>Events are retained for 180 days.</span><div><button disabled={activityPage <= 1} onClick={() => setActivityPage((p) => p - 1)}>← Previous</button><button disabled={activityPage >= activityPages} onClick={() => setActivityPage((p) => p + 1)}>Next →</button></div></div>
          </article>
        </section>}


        {tab === "community" && <section>
          <PageHeading kicker="PUBLIC CONTENT MODERATION" title="Community collections" copy="Review reports about public collections. Hide content that violates platform rules or delete it when necessary.">
            <button type="button" className="oi-admin-refresh" onClick={() => void loadCommunityReports()} disabled={communityReportsBusy}>↻ Refresh queue</button>
          </PageHeading>
          <div className="oi-admin-report-counts">
            {["PENDING", "IN_REVIEW", "RESOLVED", "REJECTED"].map((status) => <div key={status}><b>{communityReportCounts[status] || 0}</b><span>{titleCase(status)}</span></div>)}
          </div>
          {communityReportsError && <div className="oi-admin-alert" role="alert">{communityReportsError}</div>}
          {communityReportsBusy && <EmptyState>Loading community reports…</EmptyState>}
          {!communityReportsBusy && communityReports.length === 0 && <EmptyState>No community collection reports have been submitted.</EmptyState>}
          <div className="oi-admin-community-list">
            {communityReports.map((report) => <article className="oi-admin-panel oi-admin-community-report" key={report.report_id}>
              <div className="oi-admin-report-head">
                <div><span className="oi-admin-kicker">COMMUNITY REPORT #{report.report_id} · {titleCase(report.reason)}</span><h2>{report.collection_name}</h2><p>Collection #{report.collection_id} · Submitted {formatDate(report.created_at)}</p></div>
                <StatusPill positive={report.status === "RESOLVED"}>{titleCase(report.status)}</StatusPill>
              </div>
              <div className="oi-admin-community-report-meta">
                <div><small>Collection owner</small><b>{report.owner_name || "Deleted account"}</b><span>{report.owner_email || "—"} · #{report.collection_owner_user_id}</span></div>
                <div><small>Reported by</small><b>{report.reporter_name || "Deleted account"}</b><span>{report.reporter_email || "—"}</span></div>
              </div>
              <div className="oi-admin-report-values"><div><small>Report details</small><p>{report.details || "No additional details supplied."}</p></div></div>
              {report.action && <p className="oi-admin-community-action-note">Previous action: {titleCase(report.action)}</p>}
              <label className="oi-admin-community-note">Internal moderation note
                <textarea rows={2} maxLength={1000} value={communityReportNotes[report.report_id] || ""} onChange={(event) => setCommunityReportNotes((current) => ({ ...current, [report.report_id]: event.target.value }))} placeholder="Record the reason for your decision…" />
              </label>
              {report.status !== "RESOLVED" && report.status !== "REJECTED" && <div className="oi-admin-community-actions">
                <button type="button" className="oi-admin-community-dismiss" disabled={communityReportBusyId !== null} onClick={() => void reviewCommunityReport(report, "dismiss")}>Dismiss report</button>
                <button type="button" className="oi-admin-community-hide" disabled={communityReportBusyId !== null} onClick={() => void reviewCommunityReport(report, "hide")}>Hide collection</button>
                <button type="button" className="oi-admin-community-delete" disabled={communityReportBusyId !== null} onClick={() => void reviewCommunityReport(report, "delete")}>Delete collection</button>
              </div>}
            </article>)}
          </div>
        </section>}

        {tab === "moderators" && <section>
          <PageHeading kicker="ROLE MANAGEMENT" title="Moderators & appeals" copy="Review applications, assign only the required community queue, revoke access, and decide owner appeals.">
            <button type="button" className="oi-admin-refresh" onClick={() => { void loadModeratorManagement(); void loadModerationAppeals(); }} disabled={moderatorManagementBusy || moderationAppealsBusy}>↻ Refresh moderation</button>
          </PageHeading>
          {moderatorManagementError && <div className="oi-admin-alert" role="alert">{moderatorManagementError}</div>}
          <article className="oi-admin-panel">
            <div className="oi-admin-panel-heading"><div><span className="oi-admin-kicker">ACCESS REQUESTS</span><h2>Moderator applications</h2></div><span className="oi-admin-table-meta">{moderatorManagementBusy ? "Loading…" : moderatorManagement?.applications.length ?? 0} applications</span></div>
            {moderatorManagement?.applications.filter((item) => item.status === "pending").length === 0 && !moderatorManagementBusy && <EmptyState>No pending moderator applications.</EmptyState>}
            <div className="oi-admin-community-list">{moderatorManagement?.applications.map((application) => <article className="oi-admin-panel oi-admin-community-report" key={application.id}>
              <div className="oi-admin-report-head"><div><span className="oi-admin-kicker">APPLICATION #{application.id} · USER #{application.user_id}</span><h2>{application.display_name}</h2><p>{application.email} · Submitted {formatDate(application.created_at)}</p></div><StatusPill positive={application.status === "approved"}>{titleCase(application.status)}</StatusPill></div>
              <div className="oi-admin-report-values"><div><small>Applicant statement</small><p>{application.motivation}</p></div></div>
              {application.reviewer_note && <p className="oi-admin-community-action-note">Review note: {application.reviewer_note}</p>}
              {application.status === "pending" && <>
                <label className="oi-admin-community-note">Administrator review note
                  <textarea rows={2} maxLength={1000} value={moderatorReviewerNotes[application.id] || ""} onChange={(event) => setModeratorReviewerNotes((current) => ({ ...current, [application.id]: event.target.value }))} placeholder="Optional reason for your decision…" />
                </label>
                <div className="oi-admin-community-actions">
                  <button type="button" className="oi-admin-community-dismiss" disabled={moderatorActionBusyId !== null} onClick={() => void reviewModeratorApplication(application, "reject")}>Reject application</button>
                  <button type="button" className="oi-admin-community-hide" disabled={moderatorActionBusyId !== null} onClick={() => void reviewModeratorApplication(application, "approve")}>Approve + assign Community queue</button>
                </div>
              </>}
            </article>)}</div>
          </article>

          <article className="oi-admin-panel">
            <div className="oi-admin-panel-heading"><div><span className="oi-admin-kicker">ACTIVE PERMISSIONS</span><h2>Queue assignments</h2></div><span className="oi-admin-table-meta">{moderatorManagement?.assignments.filter((item) => item.status === "active").length ?? 0} active</span></div>
            <div className="oi-admin-table-wrap"><table className="oi-admin-table"><thead><tr><th>Moderator</th><th>Assigned queue</th><th>Status</th><th>Assigned</th><th>Action</th></tr></thead><tbody>
              {moderatorManagement?.assignments.map((assignment) => <tr key={assignment.user_id + assignment.queue_key}>
                <td><b>{assignment.display_name}</b><small>{assignment.email} · #{assignment.user_id}</small></td>
                <td>{assignment.queue_label}</td><td><StatusPill positive={assignment.status === "active"}>{titleCase(assignment.status)}</StatusPill></td>
                <td>{formatDate(assignment.created_at)}</td>
                <td>{assignment.status === "active" ? <button type="button" className="oi-admin-community-dismiss" disabled={moderatorActionBusyId !== null} onClick={() => void revokeModeratorAssignment(assignment)}>Revoke access</button> : "—"}</td>
              </tr>)}
              {!moderatorManagementBusy && (moderatorManagement?.assignments.length ?? 0) === 0 && <tr><td colSpan={5}><EmptyState>No queue assignments yet.</EmptyState></td></tr>}
            </tbody></table></div>
          </article>

          <article className="oi-admin-panel">
            <div className="oi-admin-panel-heading"><div><span className="oi-admin-kicker">OWNER APPEALS</span><h2>Community moderation appeals</h2></div><span className="oi-admin-table-meta">{moderationAppealsBusy ? "Loading…" : moderationAppeals.length} appeals</span></div>
            {moderationAppealsError && <div className="oi-admin-alert" role="alert">{moderationAppealsError}</div>}
            {moderationAppeals.filter((item) => item.status === "pending").length === 0 && !moderationAppealsBusy && <EmptyState>No pending moderation appeals.</EmptyState>}
            <div className="oi-admin-community-list">{moderationAppeals.map((appeal) => <article className="oi-admin-panel oi-admin-community-report" key={appeal.appeal_id}>
              <div className="oi-admin-report-head"><div><span className="oi-admin-kicker">APPEAL #{appeal.appeal_id} · COLLECTION #{appeal.collection_id}</span><h2>{appeal.collection_name || "Deleted collection"}</h2><p>Owner: {appeal.owner_name} · {appeal.owner_email} · Submitted {formatDate(appeal.created_at)}</p></div><StatusPill positive={appeal.status === "accepted"}>{titleCase(appeal.status)}</StatusPill></div>
              <div className="oi-admin-report-values"><div><small>Appeal statement</small><p>{appeal.appeal_text}</p></div></div>
              {appeal.review_note && <p className="oi-admin-community-action-note">Review note: {appeal.review_note}</p>}
              {appeal.status === "pending" && <>
                <label className="oi-admin-community-note">Administrator review note
                  <textarea rows={2} maxLength={1000} value={appealReviewerNotes[appeal.appeal_id] || ""} onChange={(event) => setAppealReviewerNotes((current) => ({ ...current, [appeal.appeal_id]: event.target.value }))} placeholder="Optional reason for your decision…" />
                </label>
                <div className="oi-admin-community-actions">
                  <button type="button" className="oi-admin-community-dismiss" disabled={appealReviewBusyId !== null} onClick={() => void reviewModerationAppeal(appeal, "rejected")}>Reject appeal</button>
                  <button type="button" className="oi-admin-community-hide" disabled={appealReviewBusyId !== null} onClick={() => void reviewModerationAppeal(appeal, "accepted")}>Accept appeal</button>
                </div>
              </>}
            </article>)}</div>
          </article>

          <article className="oi-admin-panel">
            <div className="oi-admin-panel-heading"><div><span className="oi-admin-kicker">ACTION HISTORY</span><h2>Moderation audit</h2></div></div>
            <div className="oi-admin-activity-list">{(moderatorManagement?.audit || []).slice(0, 30).map((event) => <div className="oi-admin-activity-item" key={event.id}><span className="oi-admin-activity-marker">◌</span><div><b>{titleCase(event.action)}</b><small>{event.actor_name || "Deleted account"} · {event.actor_role} · {event.target_type} #{event.target_id}</small></div><time>{formatDate(event.created_at)}</time></div>)}
              {!moderatorManagementBusy && (moderatorManagement?.audit.length ?? 0) === 0 && <EmptyState>No moderation actions recorded yet.</EmptyState>}
            </div>
          </article>
        </section>}

        {tab === "reports" && <section>
          <PageHeading kicker="CONTENT QUALITY" title="Reports inbox" copy="Review student-submitted problem corrections and record their resolution.">
            <div className="oi-admin-heading-actions"><a className="oi-admin-refresh oi-admin-link-button" href="/api/admin/export/reports.csv">↓ Export CSV</a><button type="button" className="oi-admin-refresh" onClick={() => void loadReports()} disabled={reportsBusy}>↻ Refresh inbox</button></div>
          </PageHeading>
          <div className="oi-admin-report-counts">{["PENDING", "IN_REVIEW", "RESOLVED", "REJECTED"].map((status) => <button key={status} className={reportFilter.toUpperCase() === status ? "active" : ""} onClick={() => setReportFilter(status.toLowerCase())}><b>{reportCounts[status] || 0}</b><span>{titleCase(status)}</span></button>)}<button className={reportFilter === "all" ? "active" : ""} onClick={() => setReportFilter("all")}><b>{Object.values(reportCounts).reduce((a, b) => a + b, 0)}</b><span>All reports</span></button></div>
          {reportsError && <div className="oi-admin-alert" role="alert">{reportsError}</div>}
          {reportsBusy && <EmptyState>Loading reports…</EmptyState>}
          {!reportsBusy && reports.length === 0 && <EmptyState>No reports in this category.</EmptyState>}
          <div className="oi-admin-report-list">{reports.map((report) => {
            const edit = reportEdits[report.report_id] || { status: report.status, note: report.admin_note || "" };
            return <article className="oi-admin-panel oi-admin-report-card" key={report.report_id}>
              <div className="oi-admin-report-head"><div><span className="oi-admin-kicker">REPORT #{report.report_id + 1} · {titleCase(report.issue_type)}</span><h2>{report.current_title || report.problem_id}</h2><p>{report.problem_id} · Submitted {formatDate(report.created_at)}</p></div><StatusPill positive={report.status === "RESOLVED"}>{titleCase(report.status)}</StatusPill></div>
              <div className="oi-admin-report-values"><div><small>Suggested correction</small><b>{report.suggested_value || "—"}</b></div>{report.description && <div><small>Details</small><p>{report.description}</p></div>}</div>
              <div className="oi-admin-report-meta"><span>Submitted by: {report.reporter ? `${report.reporter.display_name} · ${report.reporter.email}` : "Guest / historical submission"}</span></div>
              <div className="oi-admin-report-controls"><label>Status<select value={edit.status} onChange={(event) => setReportEdits((current) => ({ ...current, [report.report_id]: { ...edit, status: event.target.value } }))}><option value="PENDING">Pending</option><option value="IN_REVIEW">In review</option><option value="RESOLVED">Resolved</option><option value="REJECTED">Rejected</option></select></label><label className="oi-admin-report-note">Internal note<textarea rows={2} value={edit.note} onChange={(event) => setReportEdits((current) => ({ ...current, [report.report_id]: { ...edit, note: event.target.value } }))} placeholder="Optional admin note…" /></label><button type="button" disabled={savingReport === report.report_id} onClick={() => void updateReport(report)}>{savingReport === report.report_id ? "Saving…" : "Save review"}</button></div>
            </article>;
          })}</div>
        </section>}

        {tab === "audit" && <section>
          <PageHeading kicker="SECURITY & ACCOUNTABILITY" title="Admin audit log" copy="A record of changes made through the administrator console.">
            <button type="button" className="oi-admin-refresh" onClick={() => void loadAudit()} disabled={auditBusy}>↻ Refresh log</button>
          </PageHeading>
          {auditError && <div className="oi-admin-alert" role="alert">{auditError}</div>}
          <article className="oi-admin-panel">
            <div className="oi-admin-panel-heading"><div><span className="oi-admin-kicker">ADMIN ACTIONS</span><h2>{auditTotal.toLocaleString()} audit events</h2></div></div>
            {audit.length === 0 ? <EmptyState>No administrator actions have been recorded yet. Future report reviews and admin operations will appear here.</EmptyState> : <div className="oi-admin-activity-list">
              {audit.map((item) => <div className="oi-admin-activity-item" key={item.id}><span className="oi-admin-activity-marker">✓</span><div><b>{titleCase(item.action)}</b><small>{item.admin_name || "Admin"} · {item.admin_email || "Unknown"} · {item.target_type || "platform"} {item.target_id ? `#${item.target_id}` : ""}</small><small>{Object.entries(item.details).map(([key, value]) => `${titleCase(key)}: ${String(value)}`).join(" · ")}</small></div><time>{formatDate(item.created_at)}</time></div>)}
            </div>}
            <div className="oi-admin-pagination"><span>Recorded administrator actions</span><div><button disabled={auditPage <= 1} onClick={() => setAuditPage((p) => p - 1)}>← Previous</button><button disabled={auditPage >= auditPages} onClick={() => setAuditPage((p) => p + 1)}>Next →</button></div></div>
          </article>
        </section>}

        {tab === "visitors" && <VisitorMap />}

        {tab === "dataset" && <section>
          <PageHeading kicker="CONTENT OPERATIONS" title="Dataset health" copy="Inspect dataset distribution and translation backlog.">
            <button type="button" className="oi-admin-refresh" onClick={() => void loadOverview()} disabled={overviewBusy}>{overviewBusy ? "Refreshing…" : "↻ Refresh data"}</button>
          </PageHeading>
          <div className="oi-admin-metrics-grid oi-admin-metrics-grid-small">
            <MetricCard label="TOTAL PROBLEMS" value={overview?.metrics.total_problems ?? "—"} detail="Across all domains" icon="∑" />
            <MetricCard label="PENDING TRANSLATIONS" value={overview?.metrics.pending_translations ?? "—"} detail="Awaiting translation" icon="文" />
            <MetricCard label="RECORDED ATTEMPTS" value={overview?.metrics.recorded_attempts ?? "—"} detail="Aggregate practice records" icon="⌁" />
          </div>
          <article className="oi-admin-panel oi-admin-domain-panel"><div className="oi-admin-panel-heading"><div><span className="oi-admin-kicker">PROBLEM DISTRIBUTION</span><h2>Domains represented</h2></div></div>
            {domains.length === 0 && <p className="oi-admin-empty">No dataset distribution is available yet.</p>}
            {domains.map((item) => { const maximum = Math.max(...domains.map((entry) => entry.count), 1); return <div className="oi-admin-domain-row" key={item.domain}><span>{item.domain}</span><div><i style={{ width: `${item.count / maximum * 100}%` }} /></div><b>{item.count.toLocaleString()}</b></div>; })}
          </article>
        </section>}

        {tab === "system" && <section>
          <PageHeading kicker="OPERATIONS" title="System health" copy="Backend database checks and platform storage diagnostics.">
            <button type="button" className="oi-admin-refresh" onClick={() => void loadSystem()} disabled={systemBusy}>{systemBusy ? "Checking…" : "↻ Run checks"}</button>
          </PageHeading>
          {systemError && <div className="oi-admin-alert" role="alert">{systemError}</div>}
          {system && <><div className="oi-admin-metrics-grid oi-admin-metrics-grid-small">
            <MetricCard label="DATABASE" value={system.database} detail={system.database_engine} icon="◉" />
            <MetricCard label="INTEGRITY" value={titleCase(system.database_integrity)} detail="Database quick check" icon="✓" />
            <MetricCard label="ACTIVITY RETENTION" value={`${system.activity_retention_days} days`} detail="Automatic retention window" icon="◷" />
          </div>
          <article className="oi-admin-panel oi-admin-domain-panel"><div className="oi-admin-panel-heading"><div><span className="oi-admin-kicker">STORAGE & DATA COUNTS</span><h2>Operational diagnostics</h2></div><span className="oi-admin-table-meta">Checked {formatDate(system.checked_at)}</span></div>
            <div className="oi-admin-system-grid">
              <div><small>Database size</small><b>{system.database_size_bytes === null ? "Managed externally" : `${(system.database_size_bytes / 1024 / 1024).toFixed(2)} MB`}</b></div>
              <div><small>Feedback store</small><b>{titleCase(system.feedback_store)}</b></div>
              <div><small>Feedback file</small><b>{(system.feedback_size_bytes / 1024).toFixed(1)} KB</b></div>
              {Object.entries(system.counts).map(([key, value]) => <div key={key}><small>{titleCase(key)}</small><b>{value.toLocaleString()}</b></div>)}
            </div>
          </article></>}
          {!system && !systemBusy && !systemError && <EmptyState>Run system checks to inspect the backend and storage.</EmptyState>}
        </section>}
      </div>
    </section>
  </main>;
}
