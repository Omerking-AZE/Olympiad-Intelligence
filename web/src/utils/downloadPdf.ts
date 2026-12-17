function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character] || character);
}

function safePrintClone(source: HTMLElement): HTMLElement {
  const clone = source.cloneNode(true) as HTMLElement;
  clone.querySelectorAll("script, iframe, object, embed, base, meta").forEach((node) => node.remove());

  const elements = [clone, ...Array.from(clone.querySelectorAll("*"))];
  for (const element of elements) {
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase();
      if (name.startsWith("on") || name === "srcdoc") {
        element.removeAttribute(attribute.name);
        continue;
      }
      if (["src", "href", "xlink:href", "action", "formaction"].includes(name) &&
        /^\s*javascript:/i.test(attribute.value)) {
        element.removeAttribute(attribute.name);
      }
    }
  }
  clone.querySelectorAll("video").forEach((video) => {
    video.removeAttribute("autoplay");
    video.removeAttribute("controls");
    video.removeAttribute("src");
    video.querySelectorAll("source, track").forEach((sourceNode) => sourceNode.remove());
  });
  return clone;
}

/** Open synchronously inside the button handler to avoid popup blockers. */
export function openPdfPrintWindow(): Window {
  const printWindow = window.open("about:blank", "_blank");
  if (!printWindow) {
    throw new Error("The print window was blocked. Allow pop-ups for Olympiad Intelligence and try again.");
  }
  printWindow.document.open();
  printWindow.document.write(
    "<!doctype html><html><head><meta charset=\"utf-8\"><title>Preparing PDF…</title></head>" +
    "<body style=\"font:16px system-ui;padding:32px;color:#1f2937\">Preparing print preview…</body></html>",
  );
  printWindow.document.close();
  return printWindow;
}

function waitForStylesheet(link: HTMLLinkElement, timeoutMs: number): Promise<void> {
  if (link.sheet) return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      link.removeEventListener("load", finish);
      link.removeEventListener("error", finish);
      resolve();
    };
    const timeout = window.setTimeout(finish, timeoutMs);
    link.addEventListener("load", finish, { once: true });
    link.addEventListener("error", finish, { once: true });
    if (link.sheet) finish();
  });
}

function waitForPrintImage(image: HTMLImageElement, timeoutMs: number): Promise<void> {
  image.loading = "eager";
  return new Promise((resolve) => {
    if (image.complete) {
      if (image.naturalWidth === 0) image.dataset.pdfImageError = "true";
      resolve();
      return;
    }
    let settled = false;
    const finish = (failed: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      image.removeEventListener("load", onLoad);
      image.removeEventListener("error", onError);
      if (failed) image.dataset.pdfImageError = "true";
      resolve();
    };
    const onLoad = () => finish(false);
    const onError = () => finish(true);
    const timeout = window.setTimeout(() => finish(false), timeoutMs);
    image.addEventListener("load", onLoad, { once: true });
    image.addEventListener("error", onError, { once: true });
    if (image.complete) finish(image.naturalWidth === 0);
  });
}

function markUnavailableImages(documentToPrint: Document) {
  documentToPrint.querySelectorAll<HTMLImageElement>("img[data-pdf-image-error='true']").forEach((image) => {
    const placeholder = documentToPrint.createElement("span");
    placeholder.className = "oi-pdf-image-unavailable";
    placeholder.textContent = image.alt
      ? "Image unavailable: " + image.alt
      : "Image unavailable";
    image.replaceWith(placeholder);
  });
}

export async function printElementsAsPdf(
  elements: HTMLElement[],
  filename: string,
  printWindow: Window,
): Promise<void> {
  if (!elements.length) throw new Error("There are no pages to export.");
  if (printWindow.closed) throw new Error("The print window was closed before the PDF was ready.");

  const printDocument = printWindow.document;
  const wrapper = document.createElement("main");
  wrapper.setAttribute("data-pdf-print-root", "true");

  // Keep the feature-specific hidden-root class so its page styles still apply,
  // then reset the root positioning in the print document.
  const sourceParent = elements[0].parentElement;
  if (sourceParent?.className) wrapper.className = sourceParent.className;
  elements.forEach((element) => wrapper.append(safePrintClone(element)));

  const stylesheetLinks = Array.from(
    document.querySelectorAll<HTMLLinkElement>('link[rel~="stylesheet"][href]'),
  ).map((link) =>
    '<link rel="stylesheet" media="all" href="' + escapeHtml(link.href) + '">',
  ).join("\n");

  const inlineStyles = Array.from(document.querySelectorAll("style"))
    .map((style) => style.outerHTML)
    .join("\n");

  const safeTitle = filename.replace(/\.pdf$/i, "").replace(/[\\/:*?"<>|]/g, "-").slice(0, 120) || "Olympiad Intelligence";
  const printOverrides = [
    "@page { size: A4 portrait; margin: 0; }",
    "html, body { margin: 0 !important; padding: 0 !important; min-width: 0 !important; background: #fff !important; }",
    "body { color: #111; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }",
    "[data-pdf-print-root], .oi-mock-pdf-root, .oi-custom-set-pdf-root, .oi-notebook-print-root { display:block!important; position:static!important; left:auto!important; top:auto!important; right:auto!important; bottom:auto!important; width:210mm!important; height:auto!important; min-height:0!important; max-height:none!important; margin:0 auto!important; padding:0!important; visibility:visible!important; opacity:1!important; z-index:auto!important; pointer-events:auto!important; overflow:visible!important; }",
    ".oi-mock-pdf-page, .oi-custom-set-pdf-page, .oi-notebook-print-page { box-sizing:border-box!important; width:210mm!important; min-height:297mm!important; break-after:page!important; page-break-after:always!important; -webkit-print-color-adjust:exact!important; print-color-adjust:exact!important; }",
    ".oi-notebook-print-page { height:297mm!important; }",
    ".oi-mock-pdf-page:last-child, .oi-custom-set-pdf-page:last-child, .oi-notebook-print-page:last-child { break-after:auto!important; page-break-after:auto!important; }",
    "img { max-width:100%; -webkit-print-color-adjust:exact; print-color-adjust:exact; }",
    ".oi-pdf-image-unavailable { display:block; margin:12px 0; padding:10px; border:1px dashed #b45309; color:#92400e; background:#fffbeb; font:12px/1.4 system-ui,sans-serif; }",
    "@media screen { body { background:#e5e7eb!important; padding:20px 0!important; } [data-pdf-print-root],.oi-mock-pdf-root,.oi-custom-set-pdf-root,.oi-notebook-print-root { box-shadow:0 8px 28px rgba(0,0,0,.12); } }",
    "@media print { html,body { width:210mm!important; margin:0!important; padding:0!important; } [data-pdf-print-root],.oi-mock-pdf-root,.oi-custom-set-pdf-root,.oi-notebook-print-root { box-shadow:none!important; } }",
  ].join("\n");

  const html = "<!doctype html><html><head><meta charset=\"utf-8\">" +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<base href="' + escapeHtml(document.baseURI) + '">' +
    "<title>" + escapeHtml(safeTitle) + "</title>" +
    stylesheetLinks + inlineStyles +
    "<style>" + printOverrides + "</style></head><body>" +
    wrapper.outerHTML + "</body></html>";

  printDocument.open();
  printDocument.write(html);
  printDocument.close();

  const stylesheetPromises = Array.from(
    printDocument.querySelectorAll<HTMLLinkElement>('link[rel~="stylesheet"]'),
  ).map((link) => waitForStylesheet(link, 8000));
  await Promise.all(stylesheetPromises);

  try {
    await Promise.race([
      printDocument.fonts.ready,
      new Promise<void>((resolve) => window.setTimeout(resolve, 12000)),
    ]);
  } catch {
    // The browser can print with fallback fonts when a web font is unavailable.
  }

  await Promise.all(Array.from(printDocument.images).map((image) => waitForPrintImage(image, 18000)));
  markUnavailableImages(printDocument);

  if (printWindow.closed) throw new Error("The print window was closed before the PDF was ready.");
  printWindow.document.title = safeTitle;
  printWindow.addEventListener("afterprint", () => {
    if (!printWindow.closed) printWindow.close();
  }, { once: true });
  printWindow.focus();
  printWindow.print();
}
