type PdfTextStyle = "normal" | "title" | "heading" | "subheading" | "small" | "center";
type PdfBlock =
  | { type: "text"; text: string; style: PdfTextStyle }
  | { type: "image"; data: string; mime: string }
  | { type: "writing_space" };
type PdfStroke = { points: number[][]; color: string; width: number };
type PdfPage = { blocks: PdfBlock[]; background: string; strokes: PdfStroke[] };

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_TOTAL_IMAGE_BYTES = 16 * 1024 * 1024;

function latexToReadableText(value: string): string {
  const symbols: Record<string, string> = {
    "\\cdot": "·", "\\times": "×", "\\div": "÷", "\\leq": "≤", "\\le": "≤",
    "\\geq": "≥", "\\ge": "≥", "\\neq": "≠", "\\ne": "≠", "\\infty": "∞",
    "\\pi": "π", "\\alpha": "α", "\\beta": "β", "\\gamma": "γ", "\\theta": "θ",
    "\\lambda": "λ", "\\mu": "μ", "\\sigma": "σ", "\\sum": "∑", "\\prod": "∏",
    "\\int": "∫", "\\pm": "±", "\\mp": "∓", "\\approx": "≈", "\\equiv": "≡",
    "\\in": "∈", "\\notin": "∉", "\\subset": "⊂", "\\subseteq": "⊆",
    "\\cup": "∪", "\\cap": "∩", "\\emptyset": "∅", "\\ldots": "…", "\\dots": "…",
    "\\rightarrow": "→", "\\to": "→", "\\leftarrow": "←", "\\Rightarrow": "⇒",
    "\\forall": "∀", "\\exists": "∃", "\\angle": "∠", "\\triangle": "△",
    "\\perp": "⊥", "\\parallel": "∥", "\\cdots": "⋯", "\\circ": "°",
  };
  let result = value.replace(/\r?\n/g, " ");
  for (const [latex, symbol] of Object.entries(symbols)) result = result.replaceAll(latex, symbol);
  result = result
    .replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "($1)/($2)")
    .replace(/\\sqrt\s*\{([^{}]*)\}/g, "√($1)")
    .replace(/\\(?:left|right|displaystyle|textstyle|mathrm|mathbf|mathit|operatorname)\b/g, "")
    .replace(/\\(?:begin|end)\s*\{[^{}]*\}/g, "")
    .replace(/\\[a-zA-Z]+/g, "")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return result || value;
}

function imageText(image: HTMLImageElement): string {
  return image.alt ? "[Image: " + image.alt + "]" : "";
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)));
  }
  return btoa(binary);
}

async function imageBlock(image: HTMLImageElement): Promise<{ block: PdfBlock | null; bytes: number }> {
  const source = image.currentSrc || image.src;
  if (!source) return { block: null, bytes: 0 };
  try {
    const parsed = new URL(source, window.location.href);
    const requestUrl = parsed.origin === window.location.origin || parsed.protocol === "data:"
      ? parsed.href
      : "/api/images/proxy?url=" + encodeURIComponent(parsed.href);
    const response = await fetch(requestUrl, { credentials: "same-origin", cache: "force-cache" });
    if (!response.ok) return { block: null, bytes: 0 };
    const blob = await response.blob();
    const mime = blob.type.toLowerCase().split(";")[0];
    if (mime !== "image/png" && mime !== "image/jpeg") return { block: null, bytes: 0 };
    if (blob.size <= 0 || blob.size > MAX_IMAGE_BYTES) return { block: null, bytes: 0 };
    return {
      block: { type: "image", data: arrayBufferToBase64(await blob.arrayBuffer()), mime },
      bytes: blob.size,
    };
  } catch {
    return { block: null, bytes: 0 };
  }
}

function strokesFromSvg(svg: SVGSVGElement): PdfStroke[] {
  const result: PdfStroke[] = [];
  const number = "[-+]?(?:\\d+\\.?\\d*|\\.\\d+)";
  const commandPattern = new RegExp("([ML])\\s*(" + number + ")[ ,]+(" + number + ")", "gi");
  for (const path of Array.from(svg.querySelectorAll("path"))) {
    const d = path.getAttribute("d") || "";
    const points: number[][] = [];
    let match: RegExpExecArray | null;
    commandPattern.lastIndex = 0;
    while ((match = commandPattern.exec(d)) !== null && points.length < 1200) {
      const x = Number(match[2]);
      const y = Number(match[3]);
      if (Number.isFinite(x) && Number.isFinite(y)) points.push([x, y]);
    }
    if (points.length >= 2) {
      result.push({
        points,
        color: path.getAttribute("stroke") || "#2563eb",
        width: Number(path.getAttribute("stroke-width") || 2.6),
      });
    }
  }
  return result;
}

function styleForElement(element: Element, inherited: PdfTextStyle): PdfTextStyle {
  const tag = element.tagName.toUpperCase();
  if (tag === "H1") return "title";
  if (tag === "H2") return "heading";
  if (tag === "H3" || tag === "H4") return "subheading";
  if (tag === "SMALL" || element.classList.contains("oi-mock-pdf-source")) return "small";
  if (element.classList.contains("oi-mock-pdf-header")) return "center";
  return inherited;
}

async function collectPage(root: HTMLElement): Promise<{ page: PdfPage; imageBytes: number }> {
  const blocks: PdfBlock[] = [];
  const strokes: PdfStroke[] = [];
  let imageBytes = 0;
  let buffer = "";
  let bufferStyle: PdfTextStyle = "normal";

  const flush = () => {
    const text = buffer.replace(/[ \t]+\n/g, "\n").trim();
    if (text) blocks.push({ type: "text", text, style: bufferStyle });
    buffer = "";
    bufferStyle = "normal";
  };

  const visit = async (node: Node, inherited: PdfTextStyle = "normal"): Promise<void> => {
    if (node.nodeType === Node.TEXT_NODE) {
      if (!buffer) bufferStyle = inherited;
      buffer += node.textContent || "";
      return;
    }
    if (!(node instanceof Element)) return;

    if (node instanceof HTMLImageElement) {
      flush();
      const resolved = await imageBlock(node);
      if (resolved.block) {
        blocks.push(resolved.block);
        imageBytes += resolved.bytes;
      } else if (imageText(node)) {
        blocks.push({ type: "text", text: imageText(node), style: "small" });
      }
      return;
    }
    if (node instanceof SVGSVGElement) {
      flush();
      strokes.push(...strokesFromSvg(node));
      return;
    }
    if (node.classList.contains("katex")) {
      const annotation = node.querySelector('annotation[encoding="application/x-tex"]');
      const value = annotation?.textContent || node.textContent || "";
      if (!buffer) bufferStyle = inherited;
      buffer += latexToReadableText(value);
      return;
    }
    if (node.tagName === "BR") {
      buffer += "\n";
      return;
    }
    if (node instanceof HTMLElement && node.classList.contains("oi-mock-pdf-writing-space")) {
      flush();
      blocks.push({ type: "writing_space" });
      return;
    }

    const tag = node.tagName.toUpperCase();
    const isBlock = ["ARTICLE", "HEADER", "FOOTER", "SECTION", "DIV", "P", "H1", "H2", "H3", "H4", "UL", "OL", "LI"].includes(tag);
    if (isBlock) flush();
    const nextStyle = styleForElement(node, inherited);
    for (const child of Array.from(node.childNodes)) await visit(child, nextStyle);
    if (isBlock) flush();
  };

  for (const child of Array.from(root.childNodes)) await visit(child);
  flush();

  const paper = root.querySelector<HTMLElement>(".oi-notebook-paper-preview");
  return {
    page: { blocks, background: paper?.dataset.background || "blank", strokes: strokes.slice(0, 1000) },
    imageBytes,
  };
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename.toLowerCase().endsWith(".pdf") ? filename : filename + ".pdf";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function downloadElementsAsPdf(
  elements: HTMLElement[],
  filename: string,
  kind: "mock" | "problem_set" | "notebook",
): Promise<void> {
  if (!elements.length) throw new Error("There are no pages to export.");
  const pages: PdfPage[] = [];
  let totalImageBytes = 0;

  for (const element of elements) {
    const collected = await collectPage(element);
    totalImageBytes += collected.imageBytes;
    if (totalImageBytes > MAX_TOTAL_IMAGE_BYTES) {
      throw new Error("The selected pages contain too many images. Export a smaller group at a time.");
    }
    pages.push(collected.page);
  }

  const response = await fetch("/api/pdf/export", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename, kind, pages }),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({})) as { error?: string };
    throw new Error(payload.error || "PDF export failed.");
  }

  const pdf = await response.blob();
  if (pdf.type !== "application/pdf" || pdf.size < 5) {
    throw new Error("The server returned an invalid PDF file.");
  }
  triggerBlobDownload(pdf, filename);
}
