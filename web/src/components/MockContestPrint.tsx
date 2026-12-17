import { createPortal } from "react-dom";
import ProblemText from "./ProblemText";
import { useRef, useState } from "react";
import { useLanguage } from "../i18n";
import { openPdfPrintWindow, printElementsAsPdf } from "../utils/downloadPdf";
import "./MockContestPrint.css";

type PrintableQuestion = {
  problem_id: string;
  title: string;
  competition: string | null;
  domain: string;
  problem_text: string;
  images: string[];
  source_booklet: string | null;
};

type MockContestPrintProps = {
  dayNumber: number;
  examDays: number;
  questions: PrintableQuestion[];
};

export default function MockContestPrint({
  dayNumber,
  examDays,
  questions,
}: MockContestPrintProps) {
  const { t } = useLanguage();
  const pdfRootRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function exportPdf() {
    if (busy) return;
    setBusy(true);
    setError("");
    let printWindow: Window | null = null;
    try {
      printWindow = openPdfPrintWindow();
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const root = pdfRootRef.current;
      if (!root) throw new Error("The mock contest paper is not ready for PDF export.");
      await printElementsAsPdf(
        Array.from(root.querySelectorAll<HTMLElement>(".oi-mock-pdf-page")),
        "olympiad-intelligence-mock-contest",
        printWindow,
      );
      printWindow = null;
    } catch (reason) {
      if (printWindow && !printWindow.closed) printWindow.close();
      setError(reason instanceof Error ? reason.message : t("PDF export failed."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="oi-mock-print-actions">
        <button type="button" onClick={() => void exportPdf()} disabled={busy}>
          {busy ? t("Preparing PDF…") : t("Print / Save as PDF")}
        </button>
        <span className="oi-mock-print-hint">{t("Use “Save as PDF” in the print dialog to download the paper.")}</span>
        {error && <span role="alert">{error}</span>}
      </div>

      {createPortal(
        <div className="oi-mock-print-document" aria-hidden="true">
        <header className="oi-mock-print-header">
          <p className="oi-mock-print-brand">{t("Olympiad Intelligence")}</p>
          <h1>{t("Mock Contest — Question Paper")}</h1>
          <p>{t("Day")} {dayNumber} / {examDays}</p>
          <p>{t("Time limit")}: {t("4 hours 30 minutes")}</p>
          <p>{t("Write your answers on the separate answer sheets.")}</p>
        </header>

        <main className="oi-mock-print-questions">
          {questions.map((question, index) => (
            <article className="oi-mock-print-question" key={question.problem_id}>
              <div className="oi-mock-print-question-heading">
                <h2>{t("Question")} {index + 1}</h2>
                <span>{t(question.domain)}</span>
              </div>
              <h3>{question.title}</h3>
              {(question.competition || question.source_booklet) && (
                <p className="oi-mock-print-source">
                  {t("Source")}: {[question.competition, question.source_booklet]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
              <ProblemText text={question.problem_text} />
              {question.images.map((source, imageIndex) => (
                <img
                  className="oi-mock-print-figure"
                  key={source + imageIndex}
                  src={source}
                  alt={t("Problem illustration")}
                />
              ))}
            </article>
          ))}
        </main>

        <section className="oi-mock-print-answer-section">
          {questions.map((question, index) => (
            <article className="oi-mock-print-answer-page" key={question.problem_id}>
              <header className="oi-mock-print-header oi-mock-print-answer-header">
                <p className="oi-mock-print-brand">{t("Olympiad Intelligence")}</p>
                <h1>{t("Answer Sheet")}</h1>
                <p>{t("Day")} {dayNumber} / {examDays}</p>
                <p>{t("Student name")}: ______________________________________________</p>
              </header>
              <div className="oi-mock-print-question-heading">
                <h2>{t("Question")} {index + 1}</h2>
                <span>{t(question.domain)}</span>
              </div>
              <p>{question.title}</p>
              <p className="oi-mock-print-answer-hint">
                {t("Write your complete proof or solution below.")}
              </p>
              <div className="oi-mock-print-writing-space" />
            </article>
          ))}
        </section>
        </div>,
        document.body,
      )}
      {createPortal(
        <div className="oi-mock-pdf-root" ref={pdfRootRef} aria-hidden="true">
          {questions.map((question, index) => (
            <article className="oi-mock-pdf-page" key={"question-" + question.problem_id}>
              <header className="oi-mock-pdf-header">
                <p className="oi-mock-pdf-brand">{t("Olympiad Intelligence")}</p>
                <h1>{t("Mock Contest — Question Paper")}</h1>
                <p>{t("Day")} {dayNumber} / {examDays} · {t("Question")} {index + 1}</p>
                <p>{t("Time limit")}: {t("4 hours 30 minutes")}</p>
              </header>
              <h2>{question.title}</h2>
              <p className="oi-mock-pdf-source">{[question.competition, question.source_booklet].filter(Boolean).join(" · ")}</p>
              <ProblemText text={question.problem_text} />
              {question.images.map((source, imageIndex) => <img className="oi-mock-pdf-figure" key={source + imageIndex} src={source} alt={t("Problem illustration")} loading="eager" decoding="async" />)}
            </article>
          ))}
          {questions.map((question, index) => (
            <article className="oi-mock-pdf-page oi-mock-pdf-answer" key={"answer-" + question.problem_id}>
              <header className="oi-mock-pdf-header">
                <p className="oi-mock-pdf-brand">{t("Olympiad Intelligence")}</p>
                <h1>{t("Answer Sheet")}</h1>
                <p>{t("Day")} {dayNumber} / {examDays}</p>
                <p>{t("Student name")}: ______________________________________________</p>
              </header>
              <h2>{t("Question")} {index + 1}</h2>
              <p>{question.title}</p>
              <p>{t("Write your complete proof or solution below.")}</p>
              <div className="oi-mock-pdf-writing-space" />
            </article>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
