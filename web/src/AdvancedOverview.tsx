import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { StudentIntelligence } from "./types/student";
import { useLanguage } from "./i18n";
import "./AdvancedOverview.css";

type OverviewSkill = {
  key: string; label: string; rating: number; total_attempts: number; total_solved: number;
  attempts: number; solved: number; solve_rate: number | null; rating_change: number | null; measured: boolean;
};
type OverviewPayload = {
  ok: boolean;
  range: { start: string; end: string; view: "weekly" | "monthly" };
  summary: { attempts: number; solved: number; attempted: number; solve_rate: number | null; active_days: number; average_difficulty: number | null; unique_topics: number };
  skills: OverviewSkill[];
  topics: { name: string; attempts: number; solved: number; solve_rate: number | null }[];
  difficulty: { label: string; attempts: number; solved: number; solve_rate: number | null }[];
  calendar: { date: string; count: number; attempts: number; daily: number; weekly: number; mock: number }[];
  activity_buckets: { key: string; label: string; count: number }[];
  contest_performance: { weekly: ContestScore[]; mock: ContestScore[] };
  weaknesses: { skill: string; label: string; rating: number; attempts: number; solved: number; solve_rate: number }[];
  records: { highest_rating: number | null; highest_rating_skill: string | null; highest_rating_date: string | null; current_streak: number; longest_streak: number; participation_days: number };
  recommendations: { kind: string; skill?: string; title: string; reason: string; evidence: string }[];
};
type ContestScore = { kind: string; date: string; label: string; score: number; maximum: number; score_out_of_10: number };

const SKILL_CODES: Record<string, string> = {
  algebra: "ALG", geometry: "GEO", number_theory: "NTH", discrete_mathematics: "DIS",
  proof: "PRO", reasoning: "REA", calculation: "CAL", case_analysis: "CAS",
};
const SKILL_NAMES: Record<string, string> = {
  algebra: "Algebra", geometry: "Geometry", number_theory: "Number theory",
  discrete_mathematics: "Discrete mathematics", proof: "Proof", reasoning: "Reasoning",
  calculation: "Calculation", case_analysis: "Case analysis",
};
const DAY_NAMES = ["M", "T", "W", "T", "F", "S", "S"];

function utcDateOffset(days: number) {
  const day = new Date();
  day.setUTCHours(0, 0, 0, 0);
  day.setUTCDate(day.getUTCDate() - days);
  return day.toISOString().slice(0, 10);
}
function displayDate(value: string, locale?: string) {
  const date = new Date(value + "T00:00:00Z");
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(locale, { day: "numeric", month: "short" });
}
function recommendationTitle(item: OverviewPayload["recommendations"][number], t: (value: string) => string) {
  const skill = item.skill ? t(SKILL_NAMES[item.skill] || item.skill) : "";
  switch (item.kind) {
    case "focus_skill": return t("Focus on a measured skill") + " · " + skill;
    case "explore_skill": return t("Explore an unmeasured skill") + " · " + skill;
    case "increase_challenge": return t("Gradually increase difficulty");
    case "review_method": return t("Review recent solution methods");
    case "build_evidence": return t("Build a clearer skill baseline");
    case "resume_practice": return t("Resume your practice");
    default: return t("Start recording your practice");
  }
}
function recommendationReason(kind: string, t: (value: string) => string) {
  switch (kind) {
    case "focus_skill": return t("This skill has the lowest rating among your areas with enough recorded attempts.");
    case "explore_skill": return t("No attempts are recorded here yet, so this is unmeasured rather than a confirmed weakness.");
    case "increase_challenge": return t("Your recorded solve rate is high, and your average difficulty leaves room to increase the challenge gradually.");
    case "review_method": return t("Your recent solve rate suggests reviewing core ideas before increasing difficulty.");
    case "build_evidence": return t("A little more recorded practice will make future recommendations more reliable.");
    case "resume_practice": return t("You have earlier practice records, but no attempts in the selected date range.");
    default: return t("There is not enough recorded practice to identify a reliable strength or weakness yet.");
  }
}

async function loadOverview(start: string, end: string, view: "weekly" | "monthly") {
  const params = new URLSearchParams({ start, end, view });
  const response = await fetch("/api/overview?" + params.toString(), { credentials: "same-origin" });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "Overview could not be loaded.");
  return payload as OverviewPayload;
}

export default function AdvancedOverview({ profile, onProblemBank }: {
  profile: StudentIntelligence;
  onProblemBank: () => void;
}) {
  const { t, language } = useLanguage();
  const [startDate, setStartDate] = useState(() => utcDateOffset(89));
  const [endDate, setEndDate] = useState(() => utcDateOffset(0));
  const [applied, setApplied] = useState({ start: utcDateOffset(89), end: utcDateOffset(0) });
  const [view, setView] = useState<"weekly" | "monthly">("weekly");
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ start: applied.start, end: applied.end, view });
    fetch("/api/overview?" + params.toString(), { credentials: "same-origin" })
      .then(async (response) => {
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || "Overview could not be loaded.");
        return payload as OverviewPayload;
      })
      .then((result) => {
        if (active) {
          setData(result);
          setError("");
        }
      })
      .catch((reason) => {
        if (active) setError(reason instanceof Error ? reason.message : "Overview could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [applied, view]);

  const maxBucket = useMemo(() => Math.max(1, ...(data?.activity_buckets.map((item) => item.count) || [1])), [data]);
  const maxDifficulty = useMemo(() => Math.max(1, ...(data?.difficulty.map((item) => item.attempts) || [1])), [data]);
  const calendarCells = useMemo(() => {
    if (!data?.calendar.length) return [];
    const first = new Date(data.calendar[0].date + "T00:00:00Z");
    const pad = (first.getUTCDay() + 6) % 7;
    return [...Array.from({ length: pad }, () => null), ...data.calendar];
  }, [data]);
  const highest = data?.records.highest_rating;

  function applyRange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (startDate > endDate) {
      setError(t("The start date must be on or before the end date."));
      return;
    }
    setLoading(true);
    setApplied({ start: startDate, end: endDate });
  }

  return (
    <section className="oi-advanced-overview">
      <header className="oi-advanced-heading">
        <div>
          <span className="oi-eyebrow">{t("PERSONAL PERFORMANCE")}</span>
          <h1>{t("Advanced Overview")}</h1>
          <p>{t("An evidence-based view of your practice, progress, and next steps.")}</p>
        </div>
        <button type="button" className="oi-primary-cta compact" onClick={onProblemBank}>{t("Open Problem Bank ↗")}</button>
      </header>

      <form className="oi-overview-filters" onSubmit={applyRange}>
        <label>{t("From")}<input type="date" value={startDate} max={endDate} onChange={(event) => setStartDate(event.target.value)} /></label>
        <label>{t("To")}<input type="date" value={endDate} min={startDate} onChange={(event) => setEndDate(event.target.value)} /></label>
        <div className="oi-overview-view-toggle" role="group" aria-label={t("Activity grouping")}>
          <button type="button" className={view === "weekly" ? "active" : ""} onClick={() => { setLoading(true); setView("weekly"); }}>{t("Weekly")}</button>
          <button type="button" className={view === "monthly" ? "active" : ""} onClick={() => { setLoading(true); setView("monthly"); }}>{t("Monthly")}</button>
        </div>
        <button type="submit" className="oi-secondary-cta" disabled={loading}>{t("Apply range")}</button>
      </form>

      {error && <p className="oi-overview-error" role="alert">{t(error)}</p>}
      {loading && !data ? <div className="oi-overview-empty" role="status">{t("Loading your overview…")}</div> : data && <>
        <div className="oi-overview-range-note">{displayDate(data.range.start, language)} – {displayDate(data.range.end, language)} · {t(view === "weekly" ? "Weekly activity" : "Monthly activity")}</div>

        <div className="oi-advanced-metrics">
          <article className="oi-advanced-metric featured"><span>{t("OVERALL RATING")}</span><strong>{profile.overall_rating}<small> OVR</small></strong><p>{profile.tier} · {t("personal practice index")}</p></article>
          <article className="oi-advanced-metric"><span>{t("PROBLEMS SOLVED")}</span><strong>{data.summary.solved}</strong><p>{data.summary.solve_rate === null ? t("No attempts in this range") : data.summary.solve_rate + "% " + t("solve rate")}</p></article>
          <article className="oi-advanced-metric"><span>{t("RECORDED ATTEMPTS")}</span><strong>{data.summary.attempts}</strong><p>{t("Unique problems in this range")}</p></article>
          <article className="oi-advanced-metric"><span>{t("ACTIVE DAYS")}</span><strong>{data.summary.active_days}</strong><p>{t("Days with recorded practice")}</p></article>
          <article className="oi-advanced-metric"><span>{t("AVERAGE DIFFICULTY")}</span><strong>{data.summary.average_difficulty ?? "—"}</strong><p>{t("Based on attempted problems")}</p></article>
        </div>

        <div className="oi-advanced-section-grid">
          <article className="oi-panel oi-advanced-panel">
            <div className="oi-advanced-panel-heading"><div><span className="oi-eyebrow">{t("RATING PROGRESS")}</span><h2>{t("Eight skill areas")}</h2></div><small>{t("Current rating and selected range change")}</small></div>
            <div className="oi-advanced-skills">
              {data.skills.map((skill) => <div className={"oi-advanced-skill" + (!skill.measured ? " unmeasured" : "")} key={skill.key}>
                <div className="oi-advanced-skill-top"><span className="oi-advanced-code">{SKILL_CODES[skill.key]}</span><strong>{t(skill.label)}</strong><b>{skill.measured ? Math.round(skill.rating) : "—"}</b></div>
                <div className="oi-advanced-track"><i style={{ width: (skill.measured ? Math.max(0, Math.min(100, skill.rating)) : 0) + "%" }} /></div>
                <small>{skill.measured ? skill.attempts + " " + t("attempts in range") + (skill.rating_change === null ? "" : " · " + (skill.rating_change > 0 ? "+" : "") + skill.rating_change) : t("Not measured yet")}</small>
              </div>)}
            </div>
          </article>

          <article className="oi-panel oi-advanced-panel">
            <div className="oi-advanced-panel-heading"><div><span className="oi-eyebrow">{t("WEAKNESS ANALYSIS")}</span><h2>{t("Areas to strengthen")}</h2></div></div>
            {data.weaknesses.length ? <div className="oi-advanced-weaknesses">{data.weaknesses.map((item) => <div key={item.skill}>
              <div><strong>{t(item.label)}</strong><b>{item.rating}</b></div>
              <p>{item.attempts} {t("total attempts")} · {item.solve_rate}% {t("solved")}</p>
            </div>)}</div> : <div className="oi-overview-empty compact">{t("Not enough recorded attempts to identify a reliable weakness. Unmeasured skills are not classified as weak.")}</div>}
          </article>
        </div>

        <div className="oi-advanced-section-grid">
          <article className="oi-panel oi-advanced-panel">
            <div className="oi-advanced-panel-heading"><div><span className="oi-eyebrow">{t("TOPIC PERFORMANCE")}</span><h2>{t("Practice by topic")}</h2></div></div>
            {data.topics.length ? <div className="oi-advanced-topic-list">{data.topics.map((topic) => <div key={topic.name}>
              <span>{topic.name}</span><strong>{topic.solved}/{topic.attempts}</strong><small>{topic.solve_rate}%</small>
              <div className="oi-advanced-track"><i style={{ width: topic.solve_rate + "%" }} /></div>
            </div>)}</div> : <div className="oi-overview-empty compact">{t("No topic data recorded in this date range.")}</div>}
          </article>

          <article className="oi-panel oi-advanced-panel">
            <div className="oi-advanced-panel-heading"><div><span className="oi-eyebrow">{t("DIFFICULTY ANALYSIS")}</span><h2>{t("Problems by difficulty")}</h2></div></div>
            <div className="oi-advanced-difficulty-list">{data.difficulty.map((item) => <div className="oi-advanced-difficulty" key={item.label}>
              <span>{item.label}</span><div className="oi-advanced-difficulty-track"><i style={{ width: (item.attempts / maxDifficulty * 100) + "%" }} /></div><strong>{item.attempts}</strong><small>{item.solve_rate === null ? "—" : item.solve_rate + "%"}</small>
            </div>)}</div>
          </article>
        </div>

        <article className="oi-panel oi-advanced-panel oi-advanced-activity">
          <div className="oi-advanced-panel-heading"><div><span className="oi-eyebrow">{t("ACTIVITY CALENDAR")}</span><h2>{t("Consistency over time")}</h2></div><span className="oi-advanced-total-activity">{data.summary.active_days} {t("active days")}</span></div>
          <div className="oi-advanced-calendar">
            <div className="oi-advanced-weekdays">{DAY_NAMES.map((day, index) => <span key={index}>{t(day)}</span>)}</div>
            <div className="oi-advanced-calendar-grid">{calendarCells.map((item, index) => item ? <span
              key={item.date}
              className={"oi-advanced-day level-" + (item.count === 0 ? 0 : item.count === 1 ? 1 : item.count <= 3 ? 2 : item.count <= 6 ? 3 : 4)}
              title={item.date + ": " + item.count + " " + t("activities")}
              aria-label={item.date + ": " + item.count + " " + t("activities")}
            /> : <span key={"pad-" + index} className="oi-advanced-day-placeholder" />)}</div>
          </div>
          <div className="oi-advanced-chart-heading">{t(view === "weekly" ? "Activities per week" : "Activities per month")}</div>
          {data.activity_buckets.length ? <div className="oi-advanced-bars">
            {data.activity_buckets.map((item) => <div className="oi-advanced-bar-column" key={item.key}>
              <div className="oi-advanced-bar-value">{item.count || ""}</div>
              <div className="oi-advanced-bar-track"><i style={{ height: (item.count / maxBucket * 100) + "%" }} /></div>
              <small>{item.label}</small>
            </div>)}
          </div> : <div className="oi-overview-empty compact">{t("No activity recorded in this date range.")}</div>}
        </article>

        <div className="oi-advanced-section-grid">
          <article className="oi-panel oi-advanced-panel">
            <div className="oi-advanced-panel-heading"><div><span className="oi-eyebrow">{t("CONTEST PERFORMANCE")}</span><h2>{t("Verified results")}</h2></div></div>
            <div className="oi-contest-results">
              <div><strong>{t("Weekly Challenge")}</strong><span>{data.contest_performance.weekly.length ? (data.contest_performance.weekly.reduce((sum, item) => sum + item.score, 0) / data.contest_performance.weekly.length).toFixed(1) + " / 42 " + t("average") : "—"}</span><small>{data.contest_performance.weekly.length} {t("verified results")}</small></div>
              <div><strong>{t("Mock Contest")}</strong><span>{data.contest_performance.mock.length ? (data.contest_performance.mock.reduce((sum, item) => sum + item.score, 0) / data.contest_performance.mock.length).toFixed(1) + " / 10 " + t("average") : "—"}</span><small>{data.contest_performance.mock.length} {t("evaluated results")}</small></div>
            </div>
            {(data.contest_performance.weekly.length > 0 || data.contest_performance.mock.length > 0) && <div className="oi-contest-history">
              {[...data.contest_performance.weekly, ...data.contest_performance.mock].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6).map((item) => <div key={item.kind + item.date + item.label}><span>{item.kind === "weekly" ? t("Weekly Challenge") : t("Mock Contest")}</span><b>{item.score}/{item.maximum}</b><small>{displayDate(item.date, language)}</small></div>)}
            </div>}
            <small className="oi-advanced-footnote">{t("Only verified Weekly Challenge scores and evaluated Mock Contest results are included.")}</small>
          </article>

          <article className="oi-panel oi-advanced-panel">
            <div className="oi-advanced-panel-heading"><div><span className="oi-eyebrow">{t("PERSONAL RECORDS")}</span><h2>{t("Your milestones")}</h2></div></div>
            <div className="oi-record-grid">
              <div><strong>{highest ?? "—"}</strong><span>{t("Highest recorded rating")}</span>{data.records.highest_rating_skill && <small>{t(SKILL_NAMES[data.records.highest_rating_skill] || data.records.highest_rating_skill)} · {data.records.highest_rating_date}</small>}</div>
              <div><strong>{data.records.longest_streak}</strong><span>{t("Longest Daily Problem streak")}</span><small>{data.records.participation_days} {t("participation days")}</small></div>
              <div><strong>{data.records.current_streak}</strong><span>{t("Current streak")}</span><small>{t("Daily Problem")}</small></div>
            </div>
          </article>
        </div>

        <article className="oi-panel oi-advanced-panel oi-advanced-recommendations">
          <div className="oi-advanced-panel-heading"><div><span className="oi-eyebrow">{t("PERSONALIZED TRAINING")}</span><h2>{t("Recommended next steps")}</h2></div><span className="oi-recommendation-label">{t("DETERMINISTIC · EVIDENCE-BASED")}</span></div>
          {data.recommendations.length ? <div className="oi-recommendation-grid">{data.recommendations.map((item, index) => <article key={item.kind + (item.skill || index)} className="oi-recommendation-card">
            <span className="oi-recommendation-number">0{index + 1}</span>
            <h3>{recommendationTitle(item, t)}</h3>
            <p>{recommendationReason(item.kind, t)}</p>
            <small>{t("Evidence")}: {item.evidence}</small>
            <button type="button" className="oi-text-button" onClick={onProblemBank}>{t("Open Problem Bank ↗")}</button>
          </article>)}</div> : <div className="oi-overview-empty compact">{t("No recommendation is available for this evidence yet.")}</div>}
          <p className="oi-advanced-footnote">{t("Recommendations use recorded practice and verified contest outcomes only. They do not change your ratings.")}</p>
        </article>
      </>}
    </section>
  );
}
