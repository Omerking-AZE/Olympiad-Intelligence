const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
function encode(value: string): Uint8Array { return new TextEncoder().encode(value); }
function join(parts: Uint8Array[]): Uint8Array {
  const size = parts.reduce((total, part) => total + part.length, 0);
  const result = new Uint8Array(size); let offset = 0;
  for (const part of parts) { result.set(part, offset); offset += part.length; }
  return result;
}
function computedClone(source: HTMLElement, target: HTMLElement) {
  const computed = window.getComputedStyle(source);
  for (let i = 0; i < computed.length; i += 1) { const property = computed.item(i); target.style.setProperty(property, computed.getPropertyValue(property), computed.getPropertyPriority(property)); }
  target.style.setProperty("box-sizing", "border-box"); target.style.setProperty("animation", "none"); target.style.setProperty("transition", "none"); target.style.setProperty("transform", "none"); target.style.setProperty("overflow", "visible");
  Array.from(source.children).forEach((child, index) => {
    const cloned = target.children.item(index);
    if (child instanceof HTMLElement && cloned instanceof HTMLElement) computedClone(child, cloned);
    else if (child instanceof SVGElement && cloned instanceof SVGElement) { const css = window.getComputedStyle(child); for (let i = 0; i < css.length; i += 1) cloned.style.setProperty(css.item(i), css.getPropertyValue(css.item(i))); }
  });
}
async function waitForImages(root: HTMLElement) {
  await Promise.all(Array.from(root.querySelectorAll("img")).map(async (image) => {
    if (image.complete && image.naturalWidth > 0) return;
    await new Promise<void>((resolve) => { image.addEventListener("load", () => resolve(), { once: true }); image.addEventListener("error", () => resolve(), { once: true }); });
  }));
}
async function renderElement(element: HTMLElement): Promise<Uint8Array> {
  const width = Math.max(1, Math.ceil(element.scrollWidth || element.getBoundingClientRect().width));
  const height = Math.max(1, Math.ceil(element.scrollHeight || element.getBoundingClientRect().height));
  const clone = element.cloneNode(true) as HTMLElement; computedClone(element, clone);
  clone.style.setProperty("display", "block"); clone.style.setProperty("position", "relative"); clone.style.setProperty("width", width + "px"); clone.style.setProperty("height", height + "px"); clone.style.setProperty("min-height", height + "px"); clone.style.setProperty("max-height", "none"); clone.style.setProperty("margin", "0");
  clone.querySelectorAll("textarea,input,select,button").forEach((control) => {
    const replacement = document.createElement("div");
    replacement.textContent = control instanceof HTMLTextAreaElement || control instanceof HTMLInputElement ? control.value : control instanceof HTMLSelectElement ? control.selectedOptions[0]?.textContent || "" : "";
    replacement.style.cssText = "white-space:pre-wrap;color:#1e3a8a;font:inherit;"; control.replaceWith(replacement);
  });
  const wrapper = document.createElement("div"); wrapper.setAttribute("xmlns", "http://www.w3.org/1999/xhtml"); wrapper.style.width = width + "px"; wrapper.style.height = height + "px"; wrapper.style.overflow = "visible"; wrapper.append(clone);
  const serialized = new XMLSerializer().serializeToString(wrapper);
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '"><foreignObject width="100%" height="100%">' + serialized + '</foreignObject></svg>';
  const source = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const image = new Image(); image.decoding = "async"; image.src = source;
    await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error("This page could not be rendered for PDF export.")); });
    const scale = Math.min(1600 / width, 2200 / height); const canvas = document.createElement("canvas"); canvas.width = 1600; canvas.height = 2200;
    const context = canvas.getContext("2d"); if (!context) throw new Error("PDF export is unavailable in this browser.");
    context.fillStyle = "#ffffff"; context.fillRect(0, 0, canvas.width, canvas.height); const drawWidth = width * scale; const drawHeight = height * scale; context.drawImage(image, (1600 - drawWidth) / 2, (2200 - drawHeight) / 2, drawWidth, drawHeight);
    const blob = await new Promise<Blob>((resolve, reject) => { canvas.toBlob((result) => result ? resolve(result) : reject(new Error("The PDF page could not be encoded.")), "image/jpeg", 0.94); });
    return new Uint8Array(await blob.arrayBuffer());
  } finally { URL.revokeObjectURL(source); }
}
function buildPdf(images: Uint8Array[]): Blob {
  const objects: Uint8Array[] = []; const pageIds = images.map((_, index) => 3 + index * 3);
  objects.push(encode("<< /Type /Catalog /Pages 2 0 R >>")); objects.push(encode("<< /Type /Pages /Kids [" + pageIds.map((id) => id + " 0 R").join(" ") + "] /Count " + images.length + " >>"));
  images.forEach((image, index) => {
    const pageId = pageIds[index]; const imageId = pageId + 1; const contentId = pageId + 2;
    objects[pageId - 1] = encode("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + PAGE_WIDTH + " " + PAGE_HEIGHT + "] /Resources << /XObject << /Im" + (index + 1) + " " + imageId + " 0 R >> >> /Contents " + contentId + " 0 R >>");
    objects[imageId - 1] = join([encode("<< /Type /XObject /Subtype /Image /Width 1600 /Height 2200 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + image.length + " >>\nstream\n"), image, encode("\nendstream")]);
    const content = encode("q\n" + PAGE_WIDTH + " 0 0 " + PAGE_HEIGHT + " 0 0 cm\n/Im" + (index + 1) + " Do\nQ");
    objects[contentId - 1] = join([encode("<< /Length " + content.length + " >>\nstream\n"), content, encode("\nendstream")]);
  });
  const chunks: Uint8Array[] = [encode("%PDF-1.4\n%OI\n")]; const offsets = [0]; let length = chunks[0].length;
  objects.forEach((object, index) => { offsets.push(length); const wrapped = join([encode((index + 1) + " 0 obj\n"), object, encode("\nendobj\n")]); chunks.push(wrapped); length += wrapped.length; });
  const xrefOffset = length; let xref = "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  offsets.slice(1).forEach((offset) => { xref += String(offset).padStart(10, "0") + " 00000 n \n"; });
  xref += "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xrefOffset + "\n%%EOF"; chunks.push(encode(xref));
  const bytes = join(chunks);
  return new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
}
export async function downloadElementsAsPdf(elements: HTMLElement[], filename: string) {
  if (!elements.length) throw new Error("There are no pages to export.");
  await Promise.all(elements.map(waitForImages)); const images: Uint8Array[] = [];
  for (const element of elements) images.push(await renderElement(element));
  const pdf = buildPdf(images); const url = URL.createObjectURL(pdf);
  try { const anchor = document.createElement("a"); anchor.href = url; anchor.download = filename.toLowerCase().endsWith(".pdf") ? filename : filename + ".pdf"; document.body.append(anchor); anchor.click(); anchor.remove(); }
  finally { window.setTimeout(() => URL.revokeObjectURL(url), 1500); }
}