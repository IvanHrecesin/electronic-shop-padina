import JsBarcode from 'jsbarcode';
import { isValidGtin } from '@/services/validation';

export interface LabelData {
  name: string;
  brand?: string | null;
  model?: string | null;
  sku: string;
  ean?: string | null;
  price: string;
  oldPrice?: string | null;
  specs: string[];
  company: string;
}

/** Renders a barcode SVG (EAN-13/EAN-8 when valid, CODE128 otherwise). */
export function barcodeSvg(code: string): string {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const format = isValidGtin(code) && code.length === 13 ? 'EAN13' : isValidGtin(code) && code.length === 8 ? 'EAN8' : 'CODE128';
  JsBarcode(svg, code, { format, height: 48, width: 1.6, fontSize: 13, margin: 0, displayValue: true });
  return svg.outerHTML;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Opens a print window with a shelf label (70 x 50 mm). */
export function printLabel(d: LabelData, copies = 1) {
  const code = d.ean || d.sku;
  const label = `
    <div class="label">
      <div class="top"><span class="company">${esc(d.company)}</span><span class="sku">${esc(d.sku)}</span></div>
      <div class="name">${esc(d.brand ? `${d.brand} ` : '')}${esc(d.name)}</div>
      ${d.model ? `<div class="model">${esc(d.model)}</div>` : ''}
      <ul>${d.specs.slice(0, 4).map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
      <div class="bottom">
        <div class="code">${barcodeSvg(code)}</div>
        <div class="price">${d.oldPrice ? `<s>${esc(d.oldPrice)}</s>` : ''}<b>${esc(d.price)}</b></div>
      </div>
    </div>`;
  const w = window.open('', '_blank', 'width=480,height=600');
  if (!w) return false;
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(d.sku)}</title><style>
    @page { size: 70mm 50mm; margin: 0 }
    * { box-sizing: border-box } body { margin: 0; font-family: system-ui, 'Segoe UI', sans-serif; color: #111 }
    .label { width: 70mm; height: 50mm; padding: 3mm; display: flex; flex-direction: column; page-break-after: always; overflow: hidden }
    .top { display: flex; justify-content: space-between; font-size: 7pt; color: #555 }
    .name { font-weight: 700; font-size: 10pt; line-height: 1.15; margin-top: 1mm; max-height: 2.4em; overflow: hidden }
    .model { font-size: 8pt; color: #444 }
    ul { margin: 1mm 0 0; padding-left: 3.5mm; font-size: 7pt; line-height: 1.25; flex: 1 }
    .bottom { display: flex; align-items: flex-end; justify-content: space-between; gap: 2mm }
    .code svg { max-width: 34mm; height: auto }
    .price { text-align: right } .price b { display: block; font-size: 15pt } .price s { font-size: 8pt; color: #666 }
  </style></head><body>${label.repeat(Math.max(1, Math.min(50, copies)))}<script>window.onload=()=>{window.print();}</script></body></html>`);
  w.document.close();
  return true;
}
