import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useLanguage } from "./i18n";
import "./TrainingRoadmap.css";

type RoadmapTopic = {
  id: number;
  skill_key: string;
  topic_name: string;
  position: number;
  difficulty_offset: number;
};
type RoadmapProblem = {
  problem_id: string;
  title: string;
  competition: string | null;
  domain: string | null;
  difficulty: number;
};
type RoadmapMilestone = {
  id: number;
  week_number: number;
  week_start: string;
  title: string;
  focus_topics: { skill_key: string; topic_name: string }[];
  target_hours: number;
  status: "pending" | "completed";
  completed_at: string | null;
  problems: RoadmapProblem[];
};
type RoadmapSuggestion = {
  id: number;
  suggestion_type: string;
  payload: { skill_key?: string; offset?: number };
  reason: string;
  evidence: string;
  status: "pending" | "accepted" | "rejected";
};
type TrainingRoadmap = {
  id: number;
  title: string;
  target_olympiad: string;
  exam_date: string | null;
  timeframe_weeks: number | null;
  weekly_hours: number;
  status: "active" | "paused" | "completed";
  baseline_status: "provisional" | "established";
  baseline_attempts: number;
  topics: RoadmapTopic[];
  milestones: RoadmapMilestone[];
  suggestions: RoadmapSuggestion[];
};
type RoadmapResponse = { ok: boolean; roadmaps: TrainingRoadmap[] };

const SKILL_OPTIONS = [
  ["algebra", "Algebra"], ["geometry", "Geometry"], ["number_theory", "Number theory"],
  ["discrete_mathematics", "Discrete mathematics"], ["proof", "Proof"],
  ["reasoning", "Reasoning"], ["calculation", "Calculation"], ["case_analysis", "Case analysis"],
];

async function roadmapRequest<T>(action?: Record<string, unknown>): Promise<T> {
  const response = await fetch("/api/training-roadmaps", {
    method: action ? "POST" : "GET",
    credentials: "same-origin",
    headers: action ? { "Content-Type": "application/json" } : undefined,
    body: action ? JSON.stringify(action) : undefined,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "Training roadmap request failed.");
  return payload as T;
}

function shortDate(value: string, locale: string) {
  const date = new Date(value + "T00:00:00Z");
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
}
function suggestionHeading(type: string, skillKey: string | undefined, t: (value: string) => string) {
  const skill = t(SKILL_OPTIONS.find(([key]) => key === skillKey)?.[1] || "this topic");
  if (type === "prioritize_topic") return t("Prioritize") + " " + skill;
  if (type === "add_topic") return t("Add") + " " + skill;
  return t("Increase challenge in") + " " + skill;
}

export default function TrainingRoadmap({ onProblemBank }: { onProblemBank: () => void }) {
  const { t, language } = useLanguage();
  const [roadmaps, setRoadmaps] = useState<TrainingRoadmap[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [title, setTitle] = useState("");
  const [target, setTarget] = useState("");
  const [olympiadQuery, setOlympiadQuery] = useState("");
  const [olympiadOptions, setOlympiadOptions] = useState<string[]>([]);
  const [olympiadLoading, setOlympiadLoading] = useState(false);
  const [examDate, setExamDate] = useState("");
  const [timeframeWeeks, setTimeframeWeeks] = useState("12");
  const [weeklyHours, setWeeklyHours] = useState("6");
  const [topicSkill, setTopicSkill] = useState("algebra");
  const [topicName, setTopicName] = useState("");

  const selected = useMemo(
    () => roadmaps.find((item) => item.id === selectedId) || roadmaps[0] || null,
    [roadmaps, selectedId],
  );

  async function refresh(showLoading = false) {
    if (showLoading) setLoading(true);
    try {
      const result = await roadmapRequest<RoadmapResponse>();
      setRoadmaps(result.roadmaps);
      setSelectedId((current) => current && result.roadmaps.some((item) => item.id === current)
        ? current : result.roadmaps[0]?.id ?? null);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Training roadmaps could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const query = olympiadQuery.trim();
    if (query.length < 2) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setOlympiadLoading(true);
      fetch("/api/training-roadmaps?competitions=1&q=" + encodeURIComponent(query), { credentials: "same-origin" })
        .then(async (response) => {
          const payload = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(payload.error || "Olympiad search failed.");
          return payload as { competitions?: string[] };
        })
        .then((payload) => { if (active) setOlympiadOptions(payload.competitions || []); })
        .catch(() => { if (active) setOlympiadOptions([]); })
        .finally(() => { if (active) setOlympiadLoading(false); });
    }, 180);
    return () => { active = false; window.clearTimeout(timer); };
  }, [olympiadQuery]);

  useEffect(() => {
    let active = true;
    roadmapRequest<RoadmapResponse>()
      .then((result) => {
        if (!active) return;
        setRoadmaps(result.roadmaps);
        setSelectedId(result.roadmaps[0]?.id ?? null);
      })
      .catch((reason) => {
        if (active) setError(reason instanceof Error ? reason.message : "Training roadmaps could not be loaded.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function perform(action: Record<string, unknown>, successMessage?: string) {
    if (saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await roadmapRequest(action);
      await refresh();
      if (successMessage) setNotice(t(successMessage));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The roadmap change could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function createRoadmap(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!target.trim()) {
      setError(t("Enter the olympiad you are preparing for."));
      return;
    }
    const action: Record<string, unknown> = {
      action: "create", title: title.trim(), target_olympiad: target.trim(),
      weekly_hours: Number(weeklyHours),
    };
    if (examDate) action.exam_date = examDate;
    else action.timeframe_weeks = Number(timeframeWeeks);
    await perform(action, "Training roadmap created.");
    setTitle("");
  }

  async function addTopic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const label = topicName.trim() || (SKILL_OPTIONS.find(([key]) => key === topicSkill)?.[1] || topicSkill);
    await perform({
      action: "add_topic", roadmap_id: selected.id,
      skill_key: topicSkill, topic_name: label,
    }, "Topic added.");
    setTopicName("");
  }

  async function moveTopic(index: number, direction: -1 | 1) {
    if (!selected) return;
    const topics = [...selected.topics];
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= topics.length) return;
    [topics[index], topics[targetIndex]] = [topics[targetIndex], topics[index]];
    await perform({
      action: "reorder_topics", roadmap_id: selected.id,
      topic_ids: topics.map((item) => item.id),
    }, "Topic order updated.");
  }

  if (loading && roadmaps.length === 0) {
    return <section className="oi-training-roadmap"><div className="oi-roadmap-empty">{t("Loading your training roadmaps…")}</div></section>;
  }

  return (
    <section className="oi-training-roadmap">
      <header className="oi-roadmap-heading">
        <div><span className="oi-eyebrow">{t("LONG-TERM OLYMPIAD PREPARATION")}</span><h1>{t("Training Roadmap")}</h1><p>{t("Build a flexible study plan from your recorded skill ratings and the problems in your bank.")}</p></div>
        <button type="button" className="oi-primary-cta compact" onClick={onProblemBank}>{t("Open Problem Bank ↗")}</button>
      </header>

      {error && <p className="oi-roadmap-error" role="alert">{t(error)}</p>}
      {notice && <p className="oi-roadmap-notice" role="status">{notice}</p>}

      <div className="oi-roadmap-layout">
        <aside className="oi-roadmap-sidebar">
          <div className="oi-roadmap-sidebar-heading"><div><span className="oi-eyebrow">{t("YOUR PLANS")}</span><h2>{t("My roadmaps")}</h2></div><span>{roadmaps.length}</span></div>
          {roadmaps.length === 0 ? <p className="oi-roadmap-muted">{t("You have not created a training roadmap yet.")}</p> :
            <div className="oi-roadmap-list">{roadmaps.map((item) => <button
              type="button" key={item.id}
              className={"oi-roadmap-list-item" + (selected?.id === item.id ? " active" : "")}
              onClick={() => setSelectedId(item.id)}
            ><strong>{item.title}</strong><span>{item.target_olympiad}</span><small>{t(item.status === "active" ? "Active" : item.status === "paused" ? "Paused" : "Completed")} · {item.weekly_hours} {t("h / week")}</small></button>)}</div>}
          <div className="oi-roadmap-create">
            <span className="oi-eyebrow">{t("NEW PLAN")}</span><h3>{t("Create a roadmap")}</h3>
            <form onSubmit={(event) => void createRoadmap(event)}>
              <label>{t("Roadmap title")}<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={80} placeholder={t("e.g. IMO 2027 preparation")} /></label>
              <div className="oi-roadmap-olympiad-search">
                <label htmlFor="oi-roadmap-olympiad">{t("Target olympiad")}</label>
                <input id="oi-roadmap-olympiad" value={olympiadQuery}
                  onChange={(event) => {
                    const value = event.target.value;
                    setOlympiadQuery(value);
                    setTarget("");
                    if (value.trim().length < 2) { setOlympiadOptions([]); setOlympiadLoading(false); }
                  }}
                  autoComplete="off" maxLength={80}
                  placeholder={t("Search IMO, JBMO, APMO, EGMO…")} />
                {target && <div className="oi-roadmap-selected-olympiad"><strong>{target}</strong><button type="button" onClick={() => { setTarget(""); setOlympiadQuery(""); setOlympiadOptions([]); setOlympiadLoading(false); }}>{t("Change")}</button></div>}
                {olympiadLoading && <small>{t("Searching olympiads…")}</small>}
                {!olympiadLoading && olympiadQuery.trim().length >= 2 && olympiadOptions.length > 0 && <div className="oi-roadmap-olympiad-results">
                  {olympiadOptions.map((competition) => <button type="button" key={competition} onClick={() => { setTarget(competition); setOlympiadQuery(competition); setOlympiadOptions([]); }}>{competition}</button>)}
                </div>}
                {!olympiadLoading && olympiadQuery.trim().length >= 2 && olympiadOptions.length === 0 && !target && <small>{t("No matching olympiad was found in the problem bank.")}</small>}
              </div>
              <label>{t("Exam date (optional)")}<input type="date" value={examDate} onChange={(event) => setExamDate(event.target.value)} min={new Date().toISOString().slice(0, 10)} /></label>
              {!examDate && <label>{t("Estimated timeframe")}<select value={timeframeWeeks} onChange={(event) => setTimeframeWeeks(event.target.value)}>{[4, 8, 12, 16, 20, 26, 39, 52].map((value) => <option key={value} value={value}>{value} {t("weeks")}</option>)}</select></label>}
              <label>{t("Available study time each week")}<div className="oi-roadmap-hours"><input type="number" min="1" max="40" step="0.5" value={weeklyHours} onChange={(event) => setWeeklyHours(event.target.value)} /><span>{t("hours / week")}</span></div></label>
              <button type="submit" className="oi-primary-cta compact" disabled={saving || !target}>{saving ? t("Saving…") : t("Create roadmap")}</button>
            </form>
          </div>
        </aside>

        <div className="oi-roadmap-main">
          {!selected ? <div className="oi-roadmap-empty"><strong>{t("Start with a clear target.")}</strong><p>{t("Create your first plan. Your current level will be estimated from actual practice, not a self-selected label.")}</p></div> : <>
            <article className="oi-panel oi-roadmap-overview-card">
              <div className="oi-roadmap-overview-top">
                <div><span className="oi-eyebrow">{t("PREPARATION TARGET")}</span><h2>{selected.title}</h2><p>{selected.target_olympiad}</p></div>
                <span className={"oi-roadmap-status " + selected.status}>{t(selected.status === "active" ? "Active" : selected.status === "paused" ? "Paused" : "Completed")}</span>
              </div>
              <div className="oi-roadmap-summary">
                <div><strong>{selected.exam_date ? shortDate(selected.exam_date, language) : selected.timeframe_weeks + " " + t("weeks")}</strong><span>{t(selected.exam_date ? "Exam date" : "Estimated timeframe")}</span></div>
                <div><strong>{selected.weekly_hours} h</strong><span>{t("Available each week")}</span></div>
                <div><strong>{selected.baseline_attempts}</strong><span>{t("Recorded attempts at baseline")}</span></div>
                <div><strong>{selected.topics.length}</strong><span>{t("Focus topics")}</span></div>
              </div>
              <div className="oi-roadmap-baseline">
                <span className={"oi-roadmap-baseline-badge " + selected.baseline_status}>{t(selected.baseline_status === "provisional" ? "Provisional baseline" : "Established baseline")}</span>
                <p>{t(selected.baseline_status === "provisional" ? "There is not yet enough recorded practice across different skills. This starting plan is provisional and will become more accurate as you practice." : "This plan uses your recorded skill ratings as its baseline. It can adapt as new practice evidence becomes available.")}</p>
              </div>
              <div className="oi-roadmap-actions">
                <button type="button" className="oi-secondary-cta" disabled={saving || selected.status === "completed"} onClick={() => void perform({ action: selected.status === "paused" ? "resume" : "pause", roadmap_id: selected.id }, selected.status === "paused" ? "Roadmap resumed." : "Roadmap paused.")}>{t(selected.status === "paused" ? "Resume plan" : "Pause plan")}</button>
                <button type="button" className="oi-secondary-cta" disabled={saving} onClick={() => void perform({ action: "refresh_suggestions", roadmap_id: selected.id }, "Training updates checked.")}>{t("Check for updates")}</button>
                <button type="button" className="oi-roadmap-danger" disabled={saving} onClick={() => { if (window.confirm(t("Delete this roadmap and its milestones?"))) void perform({ action: "delete", roadmap_id: selected.id }, "Roadmap deleted."); }}>{t("Delete roadmap")}</button>
              </div>
            </article>

            <article className="oi-panel oi-roadmap-panel">
              <div className="oi-roadmap-panel-heading"><div><span className="oi-eyebrow">{t("PERSONALIZED TOPIC SEQUENCE")}</span><h2>{t("Your focus areas")}</h2><p>{t("The order starts with lower measured ratings. You can change it at any time.")}</p></div></div>
              <div className="oi-roadmap-topic-list">{selected.topics.map((topic, index) => <div className="oi-roadmap-topic" key={topic.id}>
                <span className="oi-roadmap-topic-number">{String(index + 1).padStart(2, "0")}</span>
                <div><strong>{topic.topic_name}</strong><small>{t(SKILL_OPTIONS.find(([key]) => key === topic.skill_key)?.[1] || topic.skill_key)}{topic.difficulty_offset > 0 ? " · +" + topic.difficulty_offset + " " + t("difficulty offset") : ""}</small></div>
                <div className="oi-roadmap-topic-controls">
                  <button type="button" disabled={saving || index === 0} aria-label={t("Move topic up")} onClick={() => void moveTopic(index, -1)}>↑</button>
                  <button type="button" disabled={saving || index === selected.topics.length - 1} aria-label={t("Move topic down")} onClick={() => void moveTopic(index, 1)}>↓</button>
                  <button type="button" disabled={saving} aria-label={t("Remove topic")} onClick={() => void perform({ action: "remove_topic", roadmap_id: selected.id, topic_id: topic.id }, "Topic removed.")}>×</button>
                </div>
              </div>)}</div>
              <form className="oi-roadmap-add-topic" onSubmit={(event) => void addTopic(event)}>
                <label>{t("Skill area")}<select value={topicSkill} onChange={(event) => setTopicSkill(event.target.value)}>{SKILL_OPTIONS.map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}</select></label>
                <label>{t("Topic label")}<input value={topicName} onChange={(event) => setTopicName(event.target.value)} maxLength={80} placeholder={t("Optional, e.g. Modular arithmetic")} /></label>
                <button type="submit" className="oi-secondary-cta" disabled={saving}>{t("Add topic")}</button>
              </form>
            </article>

            <article className="oi-panel oi-roadmap-panel">
              <div className="oi-roadmap-panel-heading"><div><span className="oi-eyebrow">{t("WEEKLY MILESTONES")}</span><h2>{t("Your study plan")}</h2><p>{t("Each week includes focus areas and concrete problems from your Problem Bank.")}</p></div><span className="oi-roadmap-milestone-count">{selected.milestones.filter((item) => item.status === "completed").length}/{selected.milestones.length}</span></div>
              <div className="oi-roadmap-milestones">{selected.milestones.map((milestone) => <section className={"oi-roadmap-milestone" + (milestone.status === "completed" ? " completed" : "")} key={milestone.id}>
                <div className="oi-roadmap-milestone-top">
                  <div><span>{t("WEEK")} {milestone.week_number}</span><h3>{milestone.title}</h3><small>{shortDate(milestone.week_start, language)} · {milestone.target_hours} {t("hours target")}</small></div>
                  <label className="oi-roadmap-complete"><input type="checkbox" checked={milestone.status === "completed"} disabled={saving} onChange={(event) => void perform({ action: "milestone_status", roadmap_id: selected.id, milestone_id: milestone.id, status: event.target.checked ? "completed" : "pending" }, event.target.checked ? "Milestone completed." : "Milestone reopened.")} /><span>{t("Completed")}</span></label>
                </div>
                <div className="oi-roadmap-focus">{milestone.focus_topics.map((item) => <span key={item.skill_key}>{item.topic_name}</span>)}</div>
                {milestone.problems.length ? <div className="oi-roadmap-problems">{milestone.problems.map((problem) => <div key={problem.problem_id}>
                  <div><strong>{problem.title}</strong><small>{problem.competition || problem.domain || t("Olympiad mathematics")} · {t("Difficulty")} {problem.difficulty}</small></div>
                  <code>{problem.problem_id}</code>
                </div>)}</div> : <p className="oi-roadmap-muted">{t("No matching bank problems were found for this week's focus. Add another topic or browse the bank.")}</p>}
                {milestone.problems.length > 0 && <button type="button" className="oi-text-button" onClick={onProblemBank}>{t("Practice these topics in the Problem Bank ↗")}</button>}
              </section>)}</div>
            </article>

            <article className="oi-panel oi-roadmap-panel">
              <div className="oi-roadmap-panel-heading"><div><span className="oi-eyebrow">{t("ADAPTIVE PLAN UPDATES")}</span><h2>{t("Suggested adjustments")}</h2><p>{t("Nothing changes automatically. Accept or reject each suggestion.")}</p></div></div>
              {selected.suggestions.filter((item) => item.status === "pending").length === 0 ? <div className="oi-roadmap-empty compact">{t("No new evidence-based changes are waiting for your decision. Use Check for updates after recording more practice.")}</div> :
                <div className="oi-roadmap-suggestions">{selected.suggestions.filter((item) => item.status === "pending").map((suggestion) => <div key={suggestion.id} className="oi-roadmap-suggestion">
                  <span className="oi-eyebrow">{t("RECOMMENDED ADJUSTMENT")}</span>
                  <h3>{suggestionHeading(suggestion.suggestion_type, suggestion.payload.skill_key, t)}</h3>
                  <p>{t(suggestion.reason)}</p><small>{t("Evidence")}: {suggestion.evidence}</small>
                  <div><button type="button" className="oi-primary-cta compact" disabled={saving} onClick={() => void perform({ action: "suggestion_decision", roadmap_id: selected.id, suggestion_id: suggestion.id, decision: "accepted" }, "Suggestion accepted and plan updated.")}>{t("Accept change")}</button><button type="button" className="oi-secondary-cta" disabled={saving} onClick={() => void perform({ action: "suggestion_decision", roadmap_id: selected.id, suggestion_id: suggestion.id, decision: "rejected" }, "Suggestion rejected.")}>{t("Reject")}</button></div>
                </div>)}</div>}
            </article>
          </>}
        </div>
      </div>
    </section>
  );
}
