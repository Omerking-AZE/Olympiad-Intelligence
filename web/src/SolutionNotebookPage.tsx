import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { useLanguage } from "./i18n";
import { openPdfPrintWindow, printElementsAsPdf } from "./utils/downloadPdf";

type StrokePoint = { x: number; y: number };
type InkStroke = { points: StrokePoint[]; color: string; width: number };
type PageContent = { text: string; latex: string; strokes: InkStroke[] };
type NotebookPage = {
  id: number;
  page_number: number;
  title: string;
  background: "squared" | "lined" | "dotted" | "blank";
  content: PageContent;
  has_shared_link?: boolean;
};
type Notebook = {
  id: number;
  title: string;
  visibility: "private" | "shared";
  pages: NotebookPage[];
  has_shared_link?: boolean;
  creator_name?: string;
};
type NotebookSummary = {
  id: number;
  title: string;
  visibility: "private" | "shared";
  page_count: number;
  updated_at: string;
};
type ApiResult<T> = T & { ok: boolean; error?: string };

async function notebookApi<T>(path: string, init: RequestInit = {}): Promise<ApiResult<T>> {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...init,
    headers: { ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "The notebook request could not be completed.");
  return payload as ApiResult<T>;
}

const emptyContent = (): PageContent => ({ text: "", latex: "", strokes: [] });

function fontForLanguage(language: string) {
  if (language === "az" || language === "tr") return '"Caveat", "Noto Sans", "Segoe Print", cursive';
  if (language === "ru") return '"Neucha", "Noto Sans", cursive';
  if (language === "zh") return '"Ma Shan Zheng", "Noto Sans CJK SC", cursive';
  return '"Kalam", "Noto Sans", "Segoe Print", cursive';
}

function strokePath(points: StrokePoint[]) {
  return points.map((point, index) =>
    (index === 0 ? "M" : "L") + (point.x * 1000).toFixed(1) + " " + (point.y * 1414).toFixed(1),
  ).join(" ");
}

export default function SolutionNotebookPage() {
  const { t, language } = useLanguage();
  const [notebooks, setNotebooks] = useState<NotebookSummary[]>([]);
  const [notebook, setNotebook] = useState<Notebook | null>(null);
  const [sharedPage, setSharedPage] = useState<NotebookPage & { notebook_title?: string; creator_name?: string } | null>(null);
  const [draft, setDraft] = useState<PageContent>(emptyContent);
  const [pageTitle, setPageTitle] = useState("Page 1");
  const [background, setBackground] = useState<NotebookPage["background"]>("squared");
  const [selectedPageId, setSelectedPageId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [selectedForPdf, setSelectedForPdf] = useState<number[]>([]);
  const [pdfBusy, setPdfBusy] = useState(false);
  const pdfRootRef = useRef<HTMLDivElement>(null);
  const [inkMode, setInkMode] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const drawingRef = useRef(false);

  const query = useMemo(() => new URLSearchParams(window.location.search), []);
  const sharedNotebookToken = query.get("sharedNotebook");
  const sharedPageToken = query.get("sharedPage");
  const isSharedView = Boolean(sharedNotebookToken || sharedPageToken);

  const activePage = notebook?.pages.find((page) => page.id === selectedPageId) || null;
  const latexHtml = useMemo(() => {
    if (!draft.latex.trim()) return "";
    try {
      return katex.renderToString(draft.latex, { throwOnError: false, strict: "ignore", trust: false, output: "htmlAndMathml" });
    } catch {
      return "";
    }
  }, [draft.latex]);
  const sampleMathHtml = useMemo(() => katex.renderToString("x^2+y^2", {
    throwOnError: false, strict: "ignore", trust: false, output: "htmlAndMathml",
  }), []);

  const loadList = useCallback(async () => {
    const result = await notebookApi<{ notebooks: NotebookSummary[] }>("/api/notebooks");
    setNotebooks(result.notebooks || []);
  }, []);

  const openNotebook = useCallback(async (id: number) => {
    setLoading(true);
    try {
      const result = await notebookApi<{ notebook: Notebook }>(`/api/notebooks/${id}`);
      const loaded = result.notebook;
      setNotebook(loaded);
      const page = loaded.pages[0];
      setSelectedPageId(page?.id ?? null);
      setDraft(page?.content || emptyContent());
      setPageTitle(page?.title || "Page 1");
      setBackground(page?.background || "squared");
      setDirty(false);
      setSelectedForPdf([]);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Notebook could not be opened.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function initialise() {
      try {
        if (sharedNotebookToken) {
          const result = await notebookApi<{ notebook: Notebook }>(`/api/shared-notebooks/${encodeURIComponent(sharedNotebookToken)}`);
          if (!active) return;
          const loaded = result.notebook;
          setNotebook(loaded);
          const page = loaded.pages[0];
          setSelectedPageId(page?.id ?? null);
          setDraft(page?.content || emptyContent());
          setPageTitle(page?.title || "Page 1");
          setBackground(page?.background || "squared");
          setDirty(false);
        } else if (sharedPageToken) {
          const result = await notebookApi<{ page: NotebookPage & { notebook_title?: string; creator_name?: string } }>(
            `/api/shared-pages/${encodeURIComponent(sharedPageToken)}`,
          );
          if (!active) return;
          setSharedPage(result.page);
          setDraft(result.page.content || emptyContent());
          setPageTitle(result.page.title);
          setBackground(result.page.background);
        } else {
          await loadList();
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "Notebook could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void initialise();
    return () => { active = false; };
  }, [loadList, sharedNotebookToken, sharedPageToken]);

  const savePage = useCallback(async () => {
    if (!notebook || !selectedPageId || isSharedView || !dirty) return true;
    setSaving(true);
    try {
      await notebookApi(`/api/notebooks/${notebook.id}/pages/${selectedPageId}/save`, {
        method: "POST",
        body: JSON.stringify({ title: pageTitle, background, content: draft }),
      });
      setDirty(false);
      setNotebook((current) => current ? {
        ...current,
        updated_at: new Date().toISOString(),
        pages: current.pages.map((page) => page.id === selectedPageId
          ? { ...page, title: pageTitle, background, content: draft }
          : page),
      } : current);
      setNotebooks((current) => current.map((item) =>
        item.id === notebook.id ? { ...item, updated_at: new Date().toISOString() } : item,
      ));
      setSuccess(t("Saved"));
      window.setTimeout(() => setSuccess(""), 1800);
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Page could not be saved.");
      return false;
    } finally {
      setSaving(false);
    }
  }, [background, dirty, draft, isSharedView, notebook, pageTitle, selectedPageId, t]);

  useEffect(() => {
    if (!dirty || isSharedView) return;
    const timer = window.setTimeout(() => { void savePage(); }, 750);
    return () => window.clearTimeout(timer);
  }, [dirty, isSharedView, savePage]);

  function updateDraft(update: (current: PageContent) => PageContent) {
    setDraft((current) => update(current));
    setDirty(true);
  }

  async function createNotebook(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const title = newTitle.trim();
    if (!title) return;
    setBusy(true);
    try {
      const result = await notebookApi<{ notebook_id: number }>("/api/notebooks", {
        method: "POST", body: JSON.stringify({ title }),
      });
      setNewTitle("");
      await loadList();
      await openNotebook(result.notebook_id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Notebook could not be created.");
    } finally { setBusy(false); }
  }

  async function renameNotebook() {
    if (!notebook) return;
    const title = window.prompt(t("Notebook title"), notebook.title);
    if (title === null || !title.trim()) return;
    setBusy(true);
    try {
      await notebookApi(`/api/notebooks/${notebook.id}/rename`, { method: "POST", body: JSON.stringify({ title }) });
      setNotebook((current) => current ? { ...current, title: title.trim() } : current);
      setNotebooks((current) => current.map((item) => item.id === notebook.id ? { ...item, title: title.trim() } : item));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Notebook could not be renamed.");
    } finally { setBusy(false); }
  }

  async function deleteNotebook() {
    if (!notebook || !window.confirm(t("Delete this notebook and all its pages?"))) return;
    setBusy(true);
    try {
      await notebookApi(`/api/notebooks/${notebook.id}/delete`, { method: "POST", body: JSON.stringify({}) });
      setNotebook(null);
      setSelectedPageId(null);
      setDirty(false);
      await loadList();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Notebook could not be deleted.");
    } finally { setBusy(false); }
  }

  async function addPage() {
    if (!notebook) return;
    await savePage();
    setBusy(true);
    try {
      await notebookApi(`/api/notebooks/${notebook.id}/pages`, { method: "POST", body: JSON.stringify({}) });
      await openNotebook(notebook.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Page could not be added.");
    } finally { setBusy(false); }
  }

  async function choosePage(page: NotebookPage) {
    if (dirty) await savePage();
    setSelectedPageId(page.id);
    setDraft(page.content || emptyContent());
    setPageTitle(page.title);
    setBackground(page.background);
    setDirty(false);
  }

  async function removePage() {
    if (!notebook || !activePage || !window.confirm(t("Delete this page?"))) return;
    setBusy(true);
    try {
      await notebookApi(`/api/notebooks/${notebook.id}/pages/${activePage.id}/delete`, { method: "POST", body: JSON.stringify({}) });
      await openNotebook(notebook.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Page could not be deleted.");
    } finally { setBusy(false); }
  }

  async function shareNotebook() {
    if (!notebook) return;
    const enabled = !notebook.has_shared_link;
    setBusy(true);
    try {
      const result = await notebookApi<{ enabled: boolean; share_token: string | null }>(
        `/api/notebooks/${notebook.id}/share`, { method: "POST", body: JSON.stringify({ enabled }) },
      );
      setNotebook((current) => current ? { ...current, has_shared_link: result.enabled, visibility: result.enabled ? "shared" : "private" } : current);
      if (result.share_token) await copyShareLink("sharedNotebook", result.share_token);
      setSuccess(t(enabled ? "Share link ready" : "Sharing disabled"));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Sharing could not be changed.");
    } finally { setBusy(false); }
  }

  async function sharePage() {
    if (!notebook || !activePage) return;
    const enabled = !activePage.has_shared_link;
    setBusy(true);
    try {
      const result = await notebookApi<{ enabled: boolean; share_token: string | null }>(
        `/api/notebooks/${notebook.id}/pages/${activePage.id}/share`,
        { method: "POST", body: JSON.stringify({ enabled }) },
      );
      setNotebook((current) => current ? {
        ...current,
        pages: current.pages.map((page) => page.id === activePage.id ? { ...page, has_shared_link: result.enabled } : page),
      } : current);
      if (result.share_token) await copyShareLink("sharedPage", result.share_token);
      setSuccess(t(enabled ? "Page link ready" : "Page sharing disabled"));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Page sharing could not be changed.");
    } finally { setBusy(false); }
  }

  async function copyShareLink(key: "sharedNotebook" | "sharedPage", token: string) {
    const url = new URL(window.location.href);
    url.searchParams.set("tab", "notebooks");
    url.searchParams.delete("sharedNotebook");
    url.searchParams.delete("sharedPage");
    url.searchParams.set(key, token);
    try {
      await navigator.clipboard.writeText(url.toString());
      setSuccess(t("Link copied"));
    } catch {
      window.prompt(t("Copy this sharing link"), url.toString());
    }
  }

  async function copySharedNotebook() {
    if (!sharedNotebookToken) return;
    setBusy(true);
    try {
      const result = await notebookApi<{ notebook_id: number }>(
        `/api/shared-notebooks/${encodeURIComponent(sharedNotebookToken)}/copy`,
        { method: "POST", body: JSON.stringify({}) },
      );
      const url = new URL(window.location.href);
      url.searchParams.delete("sharedNotebook");
      url.searchParams.delete("sharedPage");
      window.history.replaceState({}, "", url.pathname + url.search + url.hash);
      setNotebook(null);
      await loadList();
      await openNotebook(result.notebook_id);
      setSuccess(t("Copied to your notebooks"));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Notebook could not be copied.");
    } finally { setBusy(false); }
  }

  function pointFromEvent(event: PointerEvent<SVGSVGElement>): StrokePoint {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  }

  function startInk(event: PointerEvent<SVGSVGElement>) {
    if (!inkMode || isSharedView || !notebook || (event.pointerType === "mouse" && event.button !== 0)) return;
    event.preventDefault();
    drawingRef.current = true;
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Continue drawing without capture when unsupported. */ }
    const point = pointFromEvent(event);
    updateDraft((current) => ({
      ...current,
      strokes: [...current.strokes, { points: [point], color: "#2563eb", width: 2.6 }],
    }));
  }

  function drawInk(event: PointerEvent<SVGSVGElement>) {
    if (!inkMode || !drawingRef.current || isSharedView) return;
    event.preventDefault();
    const point = pointFromEvent(event);
    updateDraft((current) => ({
      ...current,
      strokes: current.strokes.map((stroke, index) =>
        index === current.strokes.length - 1 ? { ...stroke, points: [...stroke.points, point].slice(0, 2500) } : stroke,
      ),
    }));
  }

  function endInk() { drawingRef.current = false; }

  async function undoInk() {
    updateDraft((current) => ({ ...current, strokes: current.strokes.slice(0, -1) }));
  }

  function clearInk() {
    if (!window.confirm(t("Clear all pen strokes on this page?"))) return;
    updateDraft((current) => ({ ...current, strokes: [] }));
  }

  async function preparePdf() {
    if (pdfBusy) return;
    setPdfBusy(true);
    setError("");
    let printWindow: Window | null = null;
    try {
      printWindow = openPdfPrintWindow();
      const saved = await savePage();
      if (saved === false) {
        if (!printWindow.closed) printWindow.close();
        return;
      }
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const root = pdfRootRef.current;
      if (!root) throw new Error("Notebook pages are not ready for PDF export.");
      const pages = Array.from(root.querySelectorAll<HTMLElement>(".oi-notebook-print-page"));
      await printElementsAsPdf(pages, notebook?.title || "solution-notebook", printWindow);
      printWindow = null;
    } catch (reason) {
      if (printWindow && !printWindow.closed) printWindow.close();
      setError(reason instanceof Error ? reason.message : t("PDF export failed."));
    } finally {
      setPdfBusy(false);
    }
  }

  if (loading) return <section className="oi-notebook-loading" role="status">{t("Loading notebooks…")}</section>;

  if (sharedPage) {
    return <section className="oi-notebook-page">
      <header className="oi-notebook-heading">
        <div><span className="oi-eyebrow">{t("SHARED SOLUTION PAGE")}</span><h1>{sharedPage.notebook_title || t("Shared page")}</h1><p>{sharedPage.creator_name || ""}</p></div>
        <a className="oi-notebook-back" href={window.location.pathname}>{t("Open Olympiad Intelligence")}</a>
      </header>
      <NotebookPaper pageTitle={pageTitle} background={background} text={draft.text} latexHtml={latexHtml} strokes={draft.strokes} printSelected />
    </section>;
  }

  if (isSharedView && notebook) {
    return <section className="oi-notebook-page">
      <header className="oi-notebook-heading">
        <div><span className="oi-eyebrow">{t("SHARED SOLUTION NOTEBOOK")}</span><h1>{notebook.title}</h1><p>{t("Shared by")} {notebook.creator_name}</p></div>
        <div className="oi-notebook-actions"><button type="button" className="oi-notebook-button primary" onClick={copySharedNotebook} disabled={busy}>{t("Copy to my notebooks")}</button></div>
      </header>
      <div className="oi-notebook-shared-pages">{notebook.pages.map((page) => <article key={page.id}>
        <h2>{page.title}</h2>
        <NotebookPaper pageTitle={page.title} background={page.background} text={page.content.text} latexHtml={page.content.latex ? katex.renderToString(page.content.latex, { throwOnError: false, strict: "ignore", trust: false }) : ""} strokes={page.content.strokes} printSelected />
      </article>)}</div>
    </section>;
  }

  if (!notebook) {
    return <section className="oi-notebook-page">
      <header className="oi-notebook-heading">
        <div><span className="oi-eyebrow">{t("YOUR MATHEMATICAL WORKSPACE")}</span><h1>{t("Solution Notebook")}</h1><p>{t("A private space for proofs, calculations, and mathematical ideas.")}</p></div>
        <div className="oi-notebook-symbol" aria-hidden="true">✎</div>
      </header>
      <form className="oi-notebook-create" onSubmit={createNotebook}>
        <label htmlFor="oi-notebook-title">{t("Create a notebook")}</label>
        <input id="oi-notebook-title" value={newTitle} onChange={(event) => setNewTitle(event.target.value)} maxLength={80} placeholder={t("e.g. Number Theory")}/>
        <button type="submit" className="oi-notebook-button primary" disabled={busy || !newTitle.trim()}>{t("Create notebook")}</button>
      </form>
      {error && <p className="oi-notebook-error" role="alert">{t(error)}</p>}
      <div className="oi-notebook-list">
        {notebooks.length === 0 ? <div className="oi-notebook-empty"><span>∑</span><strong>{t("Your first notebook starts here.")}</strong><p>{t("Create a notebook to keep your olympiad solutions and working in one place.")}</p></div> :
          notebooks.map((item) => <button key={item.id} className="oi-notebook-card" type="button" onClick={() => void openNotebook(item.id)}>
            <span className="oi-notebook-card-icon">▤</span><span className="oi-notebook-card-copy"><strong>{item.title}</strong><small>{item.page_count} {t("pages")} · {item.visibility === "shared" ? t("Shared") : t("Private")}</small></span><span className="oi-notebook-card-arrow">↗</span>
          </button>)}
      </div>
    </section>;
  }

  return <section className="oi-notebook-page">
    <header className="oi-notebook-heading">
      <div><span className="oi-eyebrow">{t("SOLUTION NOTEBOOK")}</span><h1>{notebook.title}</h1><p>{t("Capture a proof, sketch a construction, and keep every page together.")}</p></div>
      <div className="oi-notebook-actions">
        <button type="button" className="oi-notebook-button" onClick={() => { setNotebook(null); setDirty(false); void loadList(); }}>{t("All notebooks")}</button>
        <button type="button" className="oi-notebook-button" onClick={renameNotebook} disabled={busy}>{t("Rename")}</button>
        <button type="button" className="oi-notebook-button danger" onClick={deleteNotebook} disabled={busy}>{t("Delete")}</button>
      </div>
    </header>
    <div className="oi-notebook-layout">
      <aside className="oi-notebook-pages-panel">
        <div className="oi-notebook-panel-heading"><strong>{t("Pages")}</strong><button type="button" onClick={addPage} disabled={busy}>＋</button></div>
        {notebook.pages.map((page) => <button key={page.id} type="button" className={"oi-notebook-page-tab" + (page.id === selectedPageId ? " active" : "")} onClick={() => void choosePage(page)}>
          <span>{String(page.page_number).padStart(2, "0")}</span><strong>{page.title}</strong>{page.has_shared_link && <small>↗</small>}
        </button>)}
        <div className="oi-notebook-export-list">
          <span>{t("PDF pages")}</span>
          {notebook.pages.map((page) => <label key={page.id}><input type="checkbox" checked={selectedForPdf.includes(page.id)} onChange={(event) => setSelectedForPdf((current) => event.target.checked ? [...current, page.id] : current.filter((id) => id !== page.id))}/>{page.title}</label>)}
          <button type="button" onClick={() => void preparePdf()} disabled={pdfBusy || saving}>{pdfBusy ? t("Preparing PDF…") : t("Print / Save as PDF")}</button>
          <small>{t("Choose pages above or leave all unchecked to export the full notebook.")}</small>
          <small>{t("Use “Save as PDF” in the print dialog to download the paper.")}</small>
        </div>
      </aside>
      <div className="oi-notebook-editor">
        <div className="oi-notebook-toolbar">
          <input className="oi-notebook-page-title" aria-label={t("Page title")} value={pageTitle} onChange={(event) => { setPageTitle(event.target.value); setDirty(true); }}/>
          <select aria-label={t("Page background")} value={background} onChange={(event) => { setBackground(event.target.value as NotebookPage["background"]); setDirty(true); }}>
            <option value="squared">{t("Squared")}</option><option value="lined">{t("Lined")}</option><option value="dotted">{t("Dotted")}</option><option value="blank">{t("Blank")}</option>
          </select>
          <button type="button" aria-pressed={inkMode} className={inkMode ? "is-active" : ""} onClick={() => setInkMode((current) => !current)}>{inkMode ? t("Stop drawing") : t("Draw")}</button>
          <button type="button" onClick={sharePage} disabled={busy}>{activePage?.has_shared_link ? t("Stop sharing page") : t("Share page")}</button>
          <button type="button" onClick={shareNotebook} disabled={busy}>{notebook.has_shared_link ? t("Stop sharing notebook") : t("Share notebook")}</button>
          <button type="button" onClick={removePage} disabled={busy || notebook.pages.length <= 1}>{t("Delete page")}</button>
        </div>
        <div className="oi-notebook-paper-wrap">
          <div className="oi-notebook-paper" data-background={background}>
            <textarea className="oi-notebook-text" value={draft.text} onChange={(event) => updateDraft((current) => ({ ...current, text: event.target.value }))} placeholder={t("Write your proof or calculations here…")} aria-label={t("Notebook text")} style={{ fontFamily: fontForLanguage(language) }}/>
            <div className="oi-notebook-math-block">
              <label>{t("Mathematical notation · LaTeX")}</label>
              <textarea value={draft.latex} onChange={(event) => updateDraft((current) => ({ ...current, latex: event.target.value }))} placeholder={t("For example: \\frac{a}{b} = \\sum_{k=1}^{n} k")} aria-label={t("LaTeX expression")}/>
              {latexHtml && <div className="oi-notebook-math-preview" dangerouslySetInnerHTML={{ __html: latexHtml }}/>}
            </div>
            <svg ref={svgRef} className={"oi-notebook-ink-layer" + (inkMode ? " is-active" : "")} style={{ touchAction: "none", background: "transparent", opacity: 1 }} viewBox="0 0 1000 1414" preserveAspectRatio="none" aria-label={t("Freehand drawing area")} onPointerDown={startInk} onPointerMove={drawInk} onPointerUp={endInk} onPointerCancel={endInk} onLostPointerCapture={endInk}>
              {draft.strokes.map((stroke, index) => <path key={index} d={strokePath(stroke.points)} fill="none" stroke={stroke.color || "#2563eb"} strokeWidth={stroke.width || 2.6} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>)}
            </svg>
          </div>
        </div>
        <div className="oi-notebook-editor-footer">
          <div className="oi-notebook-sample"><span>{t("Handwriting sample")}</span><strong style={{ fontFamily: fontForLanguage(language) }}>A a&nbsp;&nbsp; B b&nbsp;&nbsp; C c</strong><span className="oi-notebook-sample-math" dangerouslySetInnerHTML={{ __html: sampleMathHtml }} /></div>
          <div className="oi-notebook-ink-actions"><button type="button" onClick={undoInk} disabled={!draft.strokes.length}>{t("Undo ink")}</button><button type="button" onClick={clearInk} disabled={!draft.strokes.length}>{t("Clear ink")}</button><span aria-live="polite">{saving ? t("Saving…") : dirty ? t("Unsaved changes") : success || t("All changes saved")}</span></div>
        </div>
        {error && <p className="oi-notebook-error" role="alert">{t(error)}</p>}
      </div>
    </div>
    <div className="oi-notebook-print-root" ref={pdfRootRef} aria-hidden="true">
      {notebook.pages.filter((page) => selectedForPdf.length === 0 || selectedForPdf.includes(page.id)).map((page) => <div className="oi-notebook-print-page" key={page.id}>
        <NotebookPaper pageTitle={page.title} background={page.background} text={page.content.text} latexHtml={page.content.latex ? katex.renderToString(page.content.latex, { throwOnError: false, strict: "ignore", trust: false }) : ""} strokes={page.content.strokes} printSelected/>
      </div>)}
    </div>
  </section>;
}

function NotebookPaper({ pageTitle, background, text, latexHtml, strokes, printSelected }: {
  pageTitle: string; background: string; text: string; latexHtml: string; strokes: InkStroke[]; printSelected: boolean;
}) {
  return <div className={"oi-notebook-paper oi-notebook-paper-preview" + (printSelected ? " print-selected" : "")} data-background={background}>
    <h2>{pageTitle}</h2>
    <div className="oi-notebook-paper-text">{text}</div>
    {latexHtml && <div className="oi-notebook-math-preview" dangerouslySetInnerHTML={{ __html: latexHtml }}/>}
    <svg className="oi-notebook-ink-layer" viewBox="0 0 1000 1414" preserveAspectRatio="none" aria-hidden="true">
      {strokes.map((stroke, index) => <path key={index} d={strokePath(stroke.points)} fill="none" stroke={stroke.color || "#2563eb"} strokeWidth={stroke.width || 2.6} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>)}
    </svg>
  </div>;
}
