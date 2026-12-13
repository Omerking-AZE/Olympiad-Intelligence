import { useEffect, useState, type FormEvent } from "react";
import ProblemText from "./ProblemText";
import { useLanguage } from "../i18n";
import "./SolutionStudio.css";

type FeedbackStep = {
  step_number: number;
  verdict: "correct" | "partially_correct" | "incorrect" | "unclear";
  credit_percent: number;
  feedback: string;
};
type AiFeedback = {
  score: number;
  confidence: "low" | "medium" | "high";
  summary: string;
  steps: FeedbackStep[];
  strengths: string[];
  improvements: string[];
  next_hint: string;
  needs_human_review: boolean;
};
type Submission = {
  id: number;
  problem_id: string;
  solution_text: string;
  video_url?: string | null;
  ai_status: "graded" | "awaiting_ai_setup" | "ai_error" | "pending";
  ai_score?: number | null;
  ai_confidence?: "low" | "medium" | "high" | null;
  ai_feedback?: AiFeedback | null;
  created_at: string;
  visibility: "private" | "public_pending" | "public";
};
type Problem = {
  problem_id: string;
  title: string;
  competition?: string | null;
  country?: string | null;
  domain?: string | null;
  problem_type?: string | null;
  problem_text: string;
  difficulty_score: number;
  images?: string[];
};
type ChallengeResponse = {
  week_start: string;
  week_end: string;
  ends_at: string;
  problem: Problem;
  your_submissions: Array<{
    id: number;
    ai_status: string;
    ai_score: number | null;
    ai_confidence: string | null;
    created_at: string;
  }>;
};

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...init,
    headers: {
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || "The request could not be completed.");
  }
  return payload as T;
}

function FeedbackCard({ feedback, score }: { feedback: AiFeedback; score: number }) {
  const { t } = useLanguage();
  return (
    <section className="oi-solution-feedback" aria-live="polite">
      <div className="oi-solution-score">
        <div>
          <span className="oi-solution-kicker">{t("PROVISIONAL AI SCORE")}</span>
          <strong>{score}<small>/100</small></strong>
        </div>
        <span className={"oi-solution-confidence is-" + feedback.confidence}>
          {t("Confidence")}: {t(feedback.confidence)}
        </span>
      </div>
      <p className="oi-solution-summary">{feedback.summary}</p>
      {feedback.steps.length > 0 && (
        <div className="oi-solution-steps">
          <h4>{t("Step-by-step feedback")}</h4>
          {feedback.steps.map((step) => (
            <article className="oi-solution-step" key={step.step_number}>
              <div>
                <strong>{t("Step")} {step.step_number}</strong>
                <span className={"oi-solution-verdict is-" + step.verdict}>
                  {t(step.verdict.replaceAll("_", " "))}
                </span>
                <small>{step.credit_percent}% {t("credit for this step")}</small>
              </div>
              <p>{step.feedback}</p>
            </article>
          ))}
        </div>
      )}
      <div className="oi-solution-feedback-grid">
        {feedback.strengths.length > 0 && (
          <article>
            <h4>{t("What you did well")}</h4>
            <ul>{feedback.strengths.map((item, index) => <li key={index}>{item}</li>)}</ul>
          </article>
        )}
        {feedback.improvements.length > 0 && (
          <article>
            <h4>{t("What to improve")}</h4>
            <ul>{feedback.improvements.map((item, index) => <li key={index}>{item}</li>)}</ul>
          </article>
        )}
      </div>
      {feedback.next_hint && (
        <div className="oi-solution-next-hint">
          <strong>{t("A hint for your next attempt")}</strong>
          <p>{feedback.next_hint}</p>
        </div>
      )}
      {feedback.needs_human_review && (
        <p className="oi-solution-review-note">
          {t("This result is uncertain and should be checked by a human reviewer.")}
        </p>
      )}
      <p className="oi-solution-disclaimer">
        {t("AI feedback is an estimate for practice, not an official contest grade. It does not automatically change your skill rating.")}
      </p>
    </section>
  );
}

export function SolutionSubmission({ problemId }: { problemId: string }) {
  const { t } = useLanguage();
  const [solutionText, setSolutionText] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [previous, setPrevious] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    setSubmission(null);
    setError("");
    setMessage("");
    setSolutionText("");
    setVideoUrl("");
    setLoading(true);
    api<{ submissions: Submission[] }>("/api/solutions?problem_id=" + encodeURIComponent(problemId) + "&limit=5")
      .then((result) => {
        if (active) setPrevious(result.submissions);
      })
      .catch((reason) => {
        if (active) setError(reason instanceof Error ? reason.message : t("Your previous submissions could not be loaded."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [problemId, t]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    setSubmission(null);
    try {
      const result = await api<{ submission: Submission; message: string }>("/api/solutions", {
        method: "POST",
        body: JSON.stringify({
          problem_id: problemId,
          solution_text: solutionText,
          video_url: videoUrl.trim() || null,
        }),
      });
      setSubmission(result.submission);
      setPrevious((current) => [result.submission, ...current].slice(0, 5));
      setMessage(result.message);
      setSolutionText("");
      setVideoUrl("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t("Your solution could not be submitted."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="oi-solution-submit-panel">
      <div className="oi-solution-panel-heading">
        <div>
          <span className="oi-solution-kicker">{t("SHOW YOUR REASONING")}</span>
          <h3>{t("Submit your solution")}</h3>
          <p>{t("Write your proof or working. The AI reviewer will look for correct steps and award provisional partial credit.")}</p>
        </div>
        <span className="oi-solution-mark">∑</span>
      </div>
      <form onSubmit={submit}>
        <label>
          {t("Your solution")}
          <textarea
            value={solutionText}
            onChange={(event) => setSolutionText(event.target.value)}
            minLength={20}
            maxLength={20000}
            rows={8}
            required
            placeholder={t("Write your reasoning step by step. You can use equations and explain why each step is valid…")}
          />
          <small>{solutionText.length.toLocaleString()}/20,000</small>
        </label>
        <label>
          {t("Optional explanation video link")}
          <input
            type="url"
            value={videoUrl}
            onChange={(event) => setVideoUrl(event.target.value)}
            placeholder="https://youtu.be/…"
          />
          <small>{t("YouTube or Vimeo links only. Direct video-file uploads will be added after secure video storage is configured.")}</small>
        </label>
        <div className="oi-solution-submit-row">
          <span>{t("Up to 5 AI reviews per day. Your submissions are private by default.")}</span>
          <button type="submit" disabled={busy || solutionText.trim().length < 20}>
            {busy ? t("Reviewing…") : t("Submit for AI review")}
            <span aria-hidden="true">↗</span>
          </button>
        </div>
      </form>
      {error && <p className="oi-solution-error" role="alert">{error}</p>}
      {message && <p className="oi-solution-message" role="status">{message}</p>}
      {submission?.ai_feedback && submission.ai_score !== null && submission.ai_score !== undefined && (
        <FeedbackCard feedback={submission.ai_feedback} score={submission.ai_score} />
      )}
      {submission?.ai_status === "awaiting_ai_setup" && (
        <p className="oi-solution-pending">{t("Your solution is saved privately. The platform owner must connect the AI review service before a score can be generated.")}</p>
      )}
      {submission?.ai_status === "ai_error" && (
        <p className="oi-solution-pending">{t("Your solution is saved, but the AI service could not review it this time. Please try again later.")}</p>
      )}
      {loading && <p className="oi-solution-history-note">{t("Loading your previous submissions…")}</p>}
      {previous.length > 0 && (
        <details className="oi-solution-history">
          <summary>{t("Your previous submissions")} ({previous.length})</summary>
          {previous.map((item) => (
            <div className="oi-solution-history-row" key={item.id}>
              <span>{new Date(item.created_at).toLocaleString()}</span>
              <strong>
                {item.ai_score !== null && item.ai_score !== undefined
                  ? t("AI estimate") + ": " + item.ai_score + "/100"
                  : t(item.ai_status.replaceAll("_", " "))}
              </strong>
              {item.video_url && <a href={item.video_url} target="_blank" rel="noreferrer">{t("Video link")} ↗</a>}
            </div>
          ))}
        </details>
      )}
    </section>
  );
}

export default function WeeklyChallengePage({ onBrowseProblems }: { onBrowseProblems: () => void }) {
  const { t } = useLanguage();
  const [challenge, setChallenge] = useState<ChallengeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api<ChallengeResponse>("/api/weekly-challenge")
      .then((result) => { if (active) setChallenge(result); })
      .catch((reason) => {
        if (active) setError(reason instanceof Error ? reason.message : t("The weekly challenge could not be loaded."));
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [t]);

  if (loading) return <section className="oi-challenge-page"><p>{t("Loading this week's challenge…")}</p></section>;
  if (error || !challenge) return <section className="oi-challenge-page"><p className="oi-solution-error">{error || t("No challenge is available yet.")}</p></section>;

  const problem = challenge.problem;
  return (
    <section className="oi-challenge-page">
      <div className="oi-challenge-hero">
        <div>
          <span className="oi-solution-kicker">{t("WEEKLY OLYMPIAD CHALLENGE")}</span>
          <h1>{t("One problem. A week to think.")}</h1>
          <p>{t("Submit a proof or working, receive provisional partial credit, and learn which steps need attention.")}</p>
          <div className="oi-challenge-meta">
            <span>{t("Week of")} {challenge.week_start}</span>
            <span>{t("Ends")} {new Date(challenge.ends_at).toLocaleDateString()}</span>
          </div>
        </div>
        <div className="oi-challenge-orbit">∑</div>
      </div>
      <article className="oi-challenge-problem">
        <div className="oi-challenge-problem-top">
          <span>{problem.problem_id}</span>
          <span>{problem.domain || t("Mathematics")}</span>
          <span>{t("Difficulty")} {Math.round(problem.difficulty_score)}</span>
        </div>
        <h2>{problem.title}</h2>
        <p className="oi-challenge-source">
          {[problem.competition, problem.country].filter(Boolean).join(" · ")}
        </p>
        <div className="oi-challenge-statement">
          <ProblemText text={problem.problem_text} />
        </div>
        {problem.images?.length ? (
          <div className="oi-challenge-images">
            {problem.images.map((src) => <img key={src} src={src} alt={t("Problem figure")} loading="lazy" />)}
          </div>
        ) : null}
        <SolutionSubmission problemId={problem.problem_id} />
      </article>
      <div className="oi-challenge-footer">
        <p>{t("Weekly challenges are selected automatically from the existing problem bank. The same challenge remains active for every user during the UTC week.")}</p>
        <button type="button" onClick={onBrowseProblems}>{t("Explore all problems")} ↗</button>
      </div>
    </section>
  );
}
