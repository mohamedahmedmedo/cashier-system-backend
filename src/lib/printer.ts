/**
 * Thermal receipt printing — Canvas raster mode.
 *
 * WHY RASTER: Arabic text via ESC/POS text mode requires special code pages
 * that most printers (UPOS/Xprinter) don't support. Rendering the receipt to
 * a canvas and printing it as a bitmap (ESC * / GS v 0 raster mode) works on
 * ALL thermal printers and renders Arabic 100% correctly.
 */

export interface ReceiptItem {
  name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface ReceiptShopInfo {
  shop_name: string;
  shop_phone: string;
}

export interface ReceiptData {
  invoice_number: string;
  created_at: string;
  cashier_name: string;
  customer_name?: string;
  items: ReceiptItem[];
  subtotal: number;
  discount: number;
  total: number;
  paid: number;
  change_due: number;
  payment_method: string;
  footer_text?: string;
  shop?: ReceiptShopInfo;
}

// ==================== Canvas rendering (Arabic-safe) ====================

/**
 * Render the full receipt to a canvas sized for 58mm (384px) or
 * 80mm (576px) thermal printers.
 */
export function renderReceiptToCanvas(data: ReceiptData, widthPx = 384): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;

  // Fixed layout metrics
  const PAD = 12;
  const LINE = 20;
  const TITLE_SIZE = 24;
  const BODY_SIZE = 14;

  // Measure height first with a temp canvas
  const measurer = document.createElement('canvas').getContext('2d')!;
  measurer.font = `${BODY_SIZE}px Arial`;
  const lineHeightOf = (s: string) => Math.max(LINE, Math.ceil(measurer.measureText(s).width / (widthPx - PAD * 2)) * LINE);

  let y = 0;
  const itemsLines = data.items.reduce((acc, it) => acc + 1 + lineHeightOf(it.name) / LINE, 0);
  const estimatedHeight = 260 + itemsLines * LINE + (data.shop ? 30 : 0);

  canvas.width = widthPx;
  canvas.height = Math.ceil(estimatedHeight);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#000000';

  // ── Shop header (name + phone) ──
  y += 34;
  ctx.font = `bold ${TITLE_SIZE}px Arial, sans-serif`;
  ctx.fillText(data.shop?.shop_name || 'المحل', canvas.width / 2, y);

  if (data.shop?.shop_phone) {
    y += 22;
    ctx.font = `${BODY_SIZE + 1}px Arial, sans-serif`;
    ctx.fillText(`📞 ${data.shop.shop_phone}`, canvas.width / 2, y);
  }

  y += 26;
  ctx.font = `${BODY_SIZE}px Arial, sans-serif`;
  ctx.fillText('فاتورة بيع', canvas.width / 2, y);

  y += 24;
  ctx.fillText(divider('=', (widthPx - PAD * 2) / 7), canvas.width / 2, y);

  // ── Meta info (right-aligned labels with values) ──
  ctx.font = `${BODY_SIZE}px Arial, sans-serif`;
  const meta: [string, string][] = [
    ['رقم الفاتورة', data.invoice_number],
    ['التاريخ', formatDateTime(data.created_at)],
    ['الكاشير', data.cashier_name],
  ];
  if (data.customer_name) meta.push(['العميل', data.customer_name]);

  for (const [label, value] of meta) {
    y += LINE;
    ctx.textAlign = 'right';
    ctx.fillText(`${label}: ${value}`, canvas.width - PAD, y);
  }

  y += LINE;
  ctx.fillText(divider('-', (widthPx - PAD * 2) / 7), canvas.width - PAD, y);

  // ── Items ──
  for (const item of data.items) {
    // Item name (may wrap)
    ctx.textAlign = 'right';
    ctx.font = 'bold 14px Arial, sans-serif';
    const wrapped = wrapText(ctx, item.name, canvas.width - PAD * 2);
    for (const line of wrapped) {
      y += LINE;
      ctx.fillText(line, canvas.width - PAD, y);
    }
    // qty × price = total (left side)
    y += LINE;
    ctx.font = '14px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      `${item.quantity} × ${formatN(item.unit_price)} = ${formatN(item.line_total)}`,
      PAD, y
    );
  }

  y += LINE;
  ctx.textAlign = 'right';
  ctx.fillText(divider('-', (widthPx - PAD * 2) / 7), canvas.width - PAD, y);

  // ── Totals ──
  const totalRows: [string, string, boolean][] = [
    ['المجموع', formatN(data.subtotal), false],
  ];
  if (data.discount > 0) totalRows.push(['الخصم', `-${formatN(data.discount)}`, false]);
  totalRows.push(['المدفوع', formatN(data.paid), false]);
  totalRows.push(['الباقي', formatN(data.change_due), false]);

  for (const [label, value, big] of totalRows) {
    y += LINE;
    ctx.font = `${big ? 'bold 16px' : '14px'} Arial, sans-serif`;
    ctx.fillText(`${label}:`, canvas.width - PAD, y);
    ctx.textAlign = 'left';
    ctx.fillText(value, PAD, y);
    ctx.textAlign = 'right';
  }

  // Grand total — bigger
  y += LINE + 8;
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText(`الإجمالي: ${formatN(data.total)} ج.م`, canvas.width - PAD, y);

  y += LINE + 6;
  ctx.font = '14px Arial, sans-serif';
  ctx.fillText(divider('=', (widthPx - PAD * 2) / 7), canvas.width - PAD, y);

  // ── Payment method ──
  y += LINE;
  ctx.fillText(`الدفع: ${paymentLabel(data.payment_method)}`, canvas.width - PAD, y);

  // ── Footer ──
  ctx.textAlign = 'center';
  y += LINE + 10;
  ctx.fillText(data.footer_text ?? 'شكراً لتسوقك معنا', canvas.width / 2, y);

  // Trim canvas to actual used height
  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = canvas.width;
  finalCanvas.height = y + 30;
  const fctx = finalCanvas.getContext('2d')!;
  fctx.fillStyle = '#ffffff';
  fctx.fillRect(0, 0, finalCanvas.width, finalCanvas.height);
  fctx.drawImage(canvas, 0, 0);

  return finalCanvas;
}

// ==================== ESC/POS raster encoding ====================

/**
 * Convert a canvas to ESC/POS raster bitmap (GS v 0).
 * Compatible with UPOS, Xprinter, Epson, Goojprt, and all thermal printers.
 */
export function canvasToEscPosRaster(canvas: HTMLCanvasElement): Uint8Array {
  const ctx = canvas.getContext('2d')!;
  const { width, height } = canvas;
  const imgData = ctx.getImageData(0, 0, width, height);

  // Dither to 1-bit
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const r = imgData.data[i * 4];
    const g = imgData.data[i * 4 + 1];
    const b = imgData.data[i * 4 + 2];
    gray[i] = (r * 0.299 + g * 0.587 + b * 0.114) > 128 ? 255 : 0;
  }

  // Floyd–Steinberg dithering for crisp output
  const dithered = new Uint8Array(gray);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const old = dithered[idx];
      const newV = old > 128 ? 255 : 0;
      const err = old - newV;
      dithered[idx] = newV;

      if (x + 1 < width) dithered[idx + 1] += err * 7 / 16;
      if (y + 1 < height && x > 0) dithered[idx + width - 1] += err * 3 / 16;
      if (y + 1 < height) dithered[idx + width] += err * 5 / 16;
      if (y + 1 < height && x + 1 < width) dithered[idx + width + 1] += err * 1 / 16;
    }
  }

  // Pack bits: 1 = black (printed), ESC/POS expects MSB-first
  const bytesPerRow = Math.ceil(width / 8);
  const bitmap = new Uint8Array(bytesPerRow * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (dithered[y * width + x] === 0) {
        bitmap[y * bytesPerRow + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
  }

  // ESC/POS commands
  const ESC = 0x1B, GS = 0x1D;
  const out: number[] = [
    ESC, 0x40,             // init
    ESC, 0x61, 0x00,       // align left
    GS, 0x76, 0x30, 0x00,  // GS v 0 — raster bit image
    width & 0xFF, (width >> 8) & 0xFF,   // width in bytes (low, high)
    height & 0xFF, (height >> 8) & 0xFF, // height in dots (low, high)
  ];

  // Append bitmap bytes
  const result = new Uint8Array(out.length + bitmap.length);
  result.set(out, 0);
  result.set(bitmap, out.length);

  // Feed + cut
  const tail = [0x0A, 0x0A, 0x0A, 0x1D, 0x56, 0x00];
  const final = new Uint8Array(result.length + tail.length);
  final.set(result, 0);
  final.set(tail, result.length);

  return final;
}

// ==================== Text helpers ====================

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function formatN(n: number): string {
  return n.toFixed(2);
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' });
}

function paymentLabel(m: string): string {
  if (m === 'cash') return 'نقدي';
  if (m === 'card') return 'كارت';
  if (m === 'instapay') return 'إنستا باي';
  return m;
}

function divider(char: string, count: number): string {
  return char.repeat(Math.max(8, Math.floor(count)));
}

/**
 * Payload encoded in the QR code — invoice verification data.
 */
export function buildInvoiceQrPayload(data: ReceiptData): string {
  return JSON.stringify({
    inv: data.invoice_number,
    t: data.created_at,
    total: data.total,
    cashier: data.cashier_name,
  });
}

/**
 * Legacy text-mode builder (kept for non-Arabic fallback printing).
 * Most Arabic receipt printing should use renderReceiptToCanvas + raster.
 */
export function buildReceipt(data: ReceiptData, lineWidth = 32): Uint8Array {
  // Text-mode fallback: ASCII-only receipt for compatibility
  const chunks: number[][] = [];
  const ESC = 0x1B, GS = 0x1D, LF = 0x0A;
  const ALIGN_CENTER = [ESC, 0x61, 0x01];
  const ALIGN_LEFT = [ESC, 0x61, 0x00];

  chunks.push(ESC, 0x40);
  chunks.push(...ALIGN_CENTER);
  chunks.push(stringToBytes('===== RECEIPT ====='));
  chunks.push([LF]);
  chunks.push(stringToBytes(data.invoice_number));
  chunks.push([LF]);
  chunks.push(...ALIGN_LEFT);
  chunks.push(stringToBytes(`TOTAL: ${formatN(data.total)} EGP`));
  chunks.push([LF]);
  chunks.push([LF, LF, LF]);
  chunks.push(GS, 0x56, 0x00);

  return new Uint8Array(chunks.flat());
}

function stringToBytes(s: string): number[] {
  return Array.from(new TextEncoder().encode(s));
}