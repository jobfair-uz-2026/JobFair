/** HTML hisobotni chop etish oynasida ochadi: u yerda "PDF sifatida saqlash"ni tanlash mumkin.
 *  Brauzer shriftlari ishlatilgani uchun kirill harflari to'g'ri chiqadi. */
export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const CSS = `
  * { box-sizing: border-box; }
  body { font-family: 'Segoe UI', Roboto, Arial, sans-serif; color: #0f172a; margin: 24px; font-size: 12px; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  h2 { font-size: 15px; margin: 22px 0 8px; border-bottom: 2px solid #1d4ed8; padding-bottom: 4px; }
  .meta { color: #475569; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin: 6px 0; }
  th, td { border: 1px solid #cbd5e1; padding: 5px 7px; text-align: left; vertical-align: top; }
  th { background: #eff6ff; }
  dl { display: grid; grid-template-columns: 200px 1fr; gap: 4px 12px; margin: 0; }
  dt { color: #475569; } dd { margin: 0; white-space: pre-line; }
  .chart { break-inside: avoid; margin: 8px 0 16px; }
  .chart svg { max-width: 100%; height: auto; }
  .stats { display: flex; flex-wrap: wrap; gap: 8px; }
  .stat { border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 10px; min-width: 110px; }
  .stat b { font-size: 18px; display: block; }
  @page { margin: 14mm; }
`;

export function printHtml(title: string, body: string) {
  const iframe = document.createElement('iframe');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument!;
  doc.open();
  doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style></head><body>${body}</body></html>`);
  doc.close();
  const go = () => {
    iframe.contentWindow!.focus();
    iframe.contentWindow!.print();
    setTimeout(() => iframe.remove(), 60000);
  };
  setTimeout(go, 300);
}

/** Jadval HTML'i */
export function tableHtml(headers: string[], rows: (string | number | null)[][]) {
  return `<table><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${
    rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

/** Element ichidagi diagramma SVG'larini olish */
export function chartSvg(el: Element | null): string {
  const svg = el?.querySelector('svg.recharts-surface');
  return svg ? svg.outerHTML : '';
}

/** Diagrammani PNG rasm qilib yuklash */
export function downloadSvgAsPng(el: Element | null, fileName: string) {
  const svg = el?.querySelector('svg.recharts-surface') as SVGSVGElement | null;
  if (!svg) return;
  const { width, height } = svg.getBoundingClientRect();
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  const data = new XMLSerializer().serializeToString(clone);
  const img = new Image();
  img.onload = () => {
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = fileName;
    a.click();
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(data);
}
