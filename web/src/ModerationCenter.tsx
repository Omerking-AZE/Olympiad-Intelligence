import { useEffect, useState, type FormEvent } from "react";
import { useLanguage } from "./i18n";
import "./ModerationCenter.css";

type ModerationApplication = {
  id: number; status: "pending" | "approved" | "rejected" | "revoked";
  motivation: string; reviewer_note: string; created_at: string; reviewed_at: string | null;
};
type AssignedQueue = { queue_key: string; label: string };
type Appeal = {
  moderation_event_id: number; collection_id: number; collection_name: string;
  action_date: string; appeal_id: number | null; appeal_text: string | null;
  appeal_status: "pending" | "accepted" | "rejected" | null;
  review_note: string | null; appeal_created_at: string | null; reviewed_at: string | null;
};
type ModerationHome = {
  ok: boolean; application: ModerationApplication | null;
  assignments: AssignedQueue[]; is_moderator: boolean; appeals: Appeal[];
};
type ModerationReport = {
  report_id: number; collection_id: number; collection_name: string;
  reason: string; details: string; status: string; created_at: string;
};
type QueueResponse = { ok: boolean; reports: ModerationReport[] };

async function moderationApi<T>(path: string, body?: Record<string, unknown>): Promise<T> {
  const response = await fetch(path, {
    method: body ? "POST" : "GET",
    credentials: "same-origin",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "Moderation request failed.");
  return payload as T;
}
function dateLabel(value: string, language: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString(language);
}

export default function ModerationCenter() {
  const { t, language } = useLanguage();
  const [home, setHome] = useState<ModerationHome | null>(null);
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [motivation, setMotivation] = useState("");
  const [appealTexts, setAppealTexts] = useState<Record<number, string>>({});
  const [noteTexts, setNoteTexts] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [queueLoading, setQueueLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [busyReport, setBusyReport] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    moderationApi<ModerationHome>("/api/moderation/me")
      .then((result) => { if (active) setHome(result); })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Moderation information could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!home?.is_moderator) return;
    let active = true;
    moderationApi<QueueResponse>("/api/moderation/community-reports?status=ALL")
      .then((result) => { if (active) setReports(result.reports); })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Assigned queue could not be loaded."); })
      .finally(() => { if (active) setQueueLoading(false); });
    return () => { active = false; };
  }, [home?.is_moderator]);

  async function reloadHome() {
    const result = await moderationApi<ModerationHome>("/api/moderation/me");
    setHome(result);
  }
  async function submitApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      await moderationApi("/api/moderator-applications", { action: "apply", motivation });
      await reloadHome();
      setMotivation("");
      setNotice(t("Moderator application submitted."));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Application could not be submitted.");
    } finally { setBusy(false); }
  }
  async function withdrawApplication() {
    setBusy(true); setError(""); setNotice("");
    try {
      await moderationApi("/api/moderator-applications", { action: "withdraw" });
      await reloadHome();
      setNotice(t("Application withdrawn."));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Application could not be withdrawn.");
    } finally { setBusy(false); }
  }
  async function submitAppeal(event: FormEvent<HTMLFormElement>, moderationEventId: number) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      await moderationApi("/api/moderation/appeals", {
        moderation_event_id: moderationEventId,
        appeal_text: appealTexts[moderationEventId] || "",
      });
      await reloadHome();
      setNotice(t("Appeal submitted for administrator review."));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Appeal could not be submitted.");
    } finally { setBusy(false); }
  }
  async function reviewReport(report: ModerationReport, action: "dismiss" | "hide") {
    if (action === "hide" && !window.confirm(t("Hide this public collection from the community?"))) return;
    setBusyReport(report.report_id); setError(""); setNotice("");
    try {
      await moderationApi("/api/moderation/community-reports/action", {
        report_id: report.report_id,
        action,
        note: noteTexts[report.report_id] || "",
      });
      const result = await moderationApi<QueueResponse>("/api/moderation/community-reports?status=ALL");
      setReports(result.reports);
      setNotice(t(action === "hide" ? "Collection hidden and report resolved." : "Report dismissed."));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Report could not be reviewed.");
    } finally { setBusyReport(null); }
  }

  if (loading) return <section className="oi-moderation-center"><div className="oi-moderation-empty">{t("Loading moderation centre…")}</div></section>;

  const application = home?.application;
  const canApply = !application || application.status === "rejected" || application.status === "revoked";

  return (
    <section className="oi-moderation-center">
      <header className="oi-moderation-heading">
        <div><span className="oi-eyebrow">{t("COMMUNITY SAFETY")}</span><h1>{t("Moderation centre")}</h1><p>{t("Apply for a community moderation role, review your permissions, and appeal a collection moderation decision.")}</p></div>
      </header>
      {error && <p className="oi-moderation-error" role="alert">{error}</p>}
      {notice && <p className="oi-moderation-notice" role="status">{notice}</p>}

      <article className="oi-panel oi-moderation-panel">
        <div className="oi-moderation-panel-heading"><div><span className="oi-eyebrow">{t("MODERATOR APPLICATION")}</span><h2>{t("Your application")}</h2></div>
          {application && <span className={"oi-moderation-status " + application.status}>{t(application.status === "pending" ? "Pending review" : application.status === "approved" ? "Approved" : application.status === "rejected" ? "Not approved" : "Withdrawn")}</span>}
        </div>
        {application && <div className="oi-moderation-application-state">
          <p>{t(application.status === "pending" ? "Your application is waiting for an administrator to review it." : application.status === "approved" ? "Your application was approved. Queue access is listed below and can be changed by an administrator." : application.status === "rejected" ? "Your last application was not approved. You may submit a new application." : "Your previous application was withdrawn or your access was revoked.")}</p>
          <small>{t("Submitted")}: {dateLabel(application.created_at, language)}{application.reviewed_at ? " · " + t("Reviewed") + ": " + dateLabel(application.reviewed_at, language) : ""}</small>
          {application.reviewer_note && <div className="oi-moderation-review-note"><strong>{t("Administrator note")}</strong><p>{application.reviewer_note}</p></div>}
          {application.status === "pending" && <button type="button" className="oi-secondary-cta" disabled={busy} onClick={() => void withdrawApplication()}>{t("Withdraw application")}</button>}
        </div>}
        {canApply && <form className="oi-moderation-apply-form" onSubmit={(event) => void submitApplication(event)}>
          <label>{t("Why would you like to help moderate the community?")}<textarea minLength={50} maxLength={1000} rows={4} required value={motivation} onChange={(event) => setMotivation(event.target.value)} placeholder={t("Describe your relevant experience, approach to fair decisions, and availability.")} /></label>
          <small>{t("Applications are reviewed by an administrator. Applying does not grant moderation access.")}</small>
          <button type="submit" className="oi-primary-cta compact" disabled={busy || motivation.trim().length < 50}>{busy ? t("Submitting…") : t("Submit moderator application")}</button>
        </form>}
      </article>

      <article className="oi-panel oi-moderation-panel">
        <div className="oi-moderation-panel-heading"><div><span className="oi-eyebrow">{t("ROLE PERMISSIONS")}</span><h2>{t("Assigned queues")}</h2></div></div>
        {home?.assignments.length ? <div className="oi-moderation-assignment-list">{home.assignments.map((item) => <div key={item.queue_key}><strong>{t(item.label)}</strong><span>{t("Active assignment")}</span></div>)}</div> :
          <div className="oi-moderation-empty compact">{t("No moderation queue is assigned to your account. Approved applications only receive access to queues explicitly assigned by an administrator.")}</div>}
        <p className="oi-moderation-privacy-note">{t("Moderators only see the reports in their assigned queue. Private notebooks, contest submissions, email addresses, and unrelated account information are not available here.")}</p>
      </article>

      {home?.appeals.length ? <article className="oi-panel oi-moderation-panel">
        <div className="oi-moderation-panel-heading"><div><span className="oi-eyebrow">{t("OWNER APPEALS")}</span><h2>{t("Your hidden collections")}</h2></div></div>
        <div className="oi-moderation-appeal-list">{home.appeals.map((appeal) => <div className="oi-moderation-appeal" key={appeal.moderation_event_id}>
          <div><strong>{appeal.collection_name}</strong><small>{t("Moderated")}: {dateLabel(appeal.action_date, language)}</small></div>
          {appeal.appeal_status ? <span className={"oi-moderation-status " + appeal.appeal_status}>{t(appeal.appeal_status === "pending" ? "Appeal pending" : appeal.appeal_status === "accepted" ? "Appeal accepted" : "Appeal rejected")}</span> :
            <form onSubmit={(event) => void submitAppeal(event, appeal.moderation_event_id)}>
              <label>{t("Explain why this moderation decision should be reconsidered")}<textarea minLength={30} maxLength={1000} rows={3} required value={appealTexts[appeal.moderation_event_id] || ""} onChange={(event) => setAppealTexts((current) => ({ ...current, [appeal.moderation_event_id]: event.target.value }))} /></label>
              <button type="submit" className="oi-secondary-cta" disabled={busy || (appealTexts[appeal.moderation_event_id] || "").trim().length < 30}>{t("Submit appeal")}</button>
            </form>}
          {appeal.review_note && <p className="oi-moderation-review-note">{appeal.review_note}</p>}
        </div>)}</div>
      </article> : <article className="oi-panel oi-moderation-panel"><div className="oi-moderation-panel-heading"><div><span className="oi-eyebrow">{t("OWNER APPEALS")}</span><h2>{t("Collection appeals")}</h2></div></div><p className="oi-moderation-muted">{t("If one of your public collections is hidden, an appeal option will appear here. Deleted collections cannot be restored through an appeal.")}</p></article>}

      {home?.is_moderator && <article className="oi-panel oi-moderation-panel">
        <div className="oi-moderation-panel-heading"><div><span className="oi-eyebrow">{t("ASSIGNED MODERATION QUEUE")}</span><h2>{t("Community collection reports")}</h2></div><button type="button" className="oi-secondary-cta" disabled={queueLoading} onClick={() => { setQueueLoading(true); void moderationApi<QueueResponse>("/api/moderation/community-reports?status=ALL").then((result) => setReports(result.reports)).catch((reason) => setError(reason instanceof Error ? reason.message : "Queue could not be refreshed.")).finally(() => setQueueLoading(false)); }}>{t("Refresh queue")}</button></div>
        {queueLoading && <div className="oi-moderation-empty compact">{t("Loading assigned reports…")}</div>}
        {!queueLoading && reports.length === 0 && <div className="oi-moderation-empty compact">{t("No reports are waiting in your assigned queue.")}</div>}
        <div className="oi-moderation-report-list">{reports.filter((item) => item.status === "PENDING" || item.status === "IN_REVIEW").map((report) => <article className="oi-moderation-report" key={report.report_id}>
          <div className="oi-moderation-report-head"><div><span className="oi-eyebrow">{t("REPORT")} #{report.report_id} · {t(report.reason)}</span><h3>{report.collection_name}</h3><small>{t("Collection")} #{report.collection_id} · {dateLabel(report.created_at, language)}</small></div><span className="oi-moderation-status pending">{t("Pending review")}</span></div>
          <p>{report.details || t("No additional details were supplied.")}</p>
          <label>{t("Review note (optional)")}<textarea rows={2} maxLength={800} value={noteTexts[report.report_id] || ""} onChange={(event) => setNoteTexts((current) => ({ ...current, [report.report_id]: event.target.value }))} /></label>
          <div className="oi-moderation-actions"><button type="button" className="oi-secondary-cta" disabled={busyReport !== null} onClick={() => void reviewReport(report, "dismiss")}>{t("Dismiss report")}</button><button type="button" className="oi-primary-cta compact" disabled={busyReport !== null} onClick={() => void reviewReport(report, "hide")}>{busyReport === report.report_id ? t("Saving…") : t("Hide collection")}</button></div>
        </article>)}</div>
        <p className="oi-moderation-privacy-note">{t("Moderator actions are recorded in the moderation audit log. Moderators cannot permanently delete community collections or access administrator tools.")}</p>
      </article>}
    </section>
  );
}
