/**
 * ESC/POS command builder for thermal receipt printers.
 *
 * Most thermal printers (58mm/80mm) accept ESC/POS commands via:
 *  - Web USB API (Chrome)
 *  - Web Bluetooth (less reliable)
 *  - Network printing (requires server-side proxy)
 *
 * This module generates the byte sequences. The actual transport
 * (USB/Bluetooth/Network) is handled separately.
 */

export interface ReceiptItem {
  name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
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
}

// ESC/POS command constants
const ESC = 0x1B;
const GS = 0x1D;
const LF = 0x0A;

const INIT = [ESC, 0x40]; // Initialize
const CUT = [GS, 0x56, 0x00]; // Full cut
const FEED_N = (n: number) => [ESC, 0x64, n]; // Feed n lines
const ALIGN_CENTER = [ESC, 0x61, 0x01];
const ALIGN_LEFT = [ESC, 0x61, 0x00];
const ALIGN_RIGHT = [ESC, 0x61, 0x02];
const BOLD_ON = [ESC, 0x45, 0x01];
const BOLD_OFF = [ESC, 0x45, 0x00];
const DOUBLE_SIZE_ON = [0x1D, 0x21, 0x11]; // 2x width + height
const DOUBLE_SIZE_OFF = [0x1D, 0x21, 0x00];
const UNDERLINE_ON = [ESC, 0x2D, 0x01];
const UNDERLINE_OFF = [ESC, 0x2D, 0x00];

/**
 * Build ESC/POS byte sequence for a receipt.
 * Assumes 32-character line width (typical for 58mm printers).
 * For 80mm printers, change LINE_WIDTH to 42.
 */
export function buildReceipt(data: ReceiptData, lineWidth = 32): Uint8Array {
  const chunks: number[][] = [];

  chunks.push(INIT);

  // Header
  chunks.push(ALIGN_CENTER);
  chunks.push(BOLD_ON);
  chunks.push(DOUBLE_SIZE_ON);
  chunks.push(stringToBytes('نظام الكاشير'));
  chunks.push([LF]);
  chunks.push(DOUBLE_SIZE_OFF);
  chunks.push(BOLD_OFF);
  chunks.push([LF]);
  chunks.push(stringToBytes('فاتورة بيع'));
  chunks.push([LF, LF]);

  chunks.push(ALIGN_LEFT);
  chunks.push(stringToBytes(divider('=', lineWidth)));
  chunks.push([LF]);

  chunks.push(stringToBytes(padBoth(`رقم الفاتورة: ${data.invoice_number}`, lineWidth)));
  chunks.push([LF]);
  chunks.push(stringToBytes(padBoth(`التاريخ: ${formatDate(data.created_at)}`, lineWidth)));
  chunks.push([LF]);
  chunks.push(stringToBytes(padBoth(`الكاشير: ${data.cashier_name}`, lineWidth)));
  chunks.push([LF]);
  if (data.customer_name) {
    chunks.push(stringToBytes(padBoth(`العميل: ${data.customer_name}`, lineWidth)));
    chunks.push([LF]);
  }
  chunks.push(stringToBytes(divider('-', lineWidth)));
  chunks.push([LF]);

  // Items
  for (const item of data.items) {
    chunks.push(BOLD_ON);
    chunks.push(stringToBytes(truncate(item.name, lineWidth)));
    chunks.push([LF]);
    chunks.push(BOLD_OFF);
    chunks.push(stringToBytes(
      `  ${item.quantity} × ${formatNumber(item.unit_price)} = ${formatNumber(item.line_total)}`.padEnd(lineWidth)
    ));
    chunks.push([LF]);
  }

  chunks.push(stringToBytes(divider('-', lineWidth)));
  chunks.push([LF]);

  // Totals
  chunks.push(stringToBytes(padBoth(`المجموع: ${formatNumber(data.subtotal)}`, lineWidth)));
  chunks.push([LF]);
  if (data.discount > 0) {
    chunks.push(stringToBytes(padBoth(`الخصم: -${formatNumber(data.discount)}`, lineWidth)));
    chunks.push([LF]);
  }
  chunks.push(BOLD_ON);
  chunks.push(DOUBLE_SIZE_ON);
  chunks.push(stringToBytes(padBoth(`الإجمالي: ${formatNumber(data.total)}`, lineWidth)));
  chunks.push([LF]);
  chunks.push(DOUBLE_SIZE_OFF);
  chunks.push(BOLD_OFF);
  chunks.push([LF]);

  chunks.push(stringToBytes(padBoth(`المدفوع: ${formatNumber(data.paid)}`, lineWidth)));
  chunks.push([LF]);
  chunks.push(stringToBytes(padBoth(`الباقي: ${formatNumber(data.change_due)}`, lineWidth)));
  chunks.push([LF]);
  chunks.push(stringToBytes(padBoth(`الدفع: ${paymentLabel(data.payment_method)}`, lineWidth)));
  chunks.push([LF]);

  chunks.push(stringToBytes(divider('=', lineWidth)));
  chunks.push([LF, LF]);

  // QR code — invoice verification data (UPOS + all standard ESC/POS printers)
  chunks.push(ALIGN_CENTER);
  chunks.push(buildQrCode(buildInvoiceQrPayload(data)));
  chunks.push([LF, LF]);
  chunks.push(stringToBytes('امسح للتحقق من الفاتورة'));
  chunks.push([LF]);

  // Footer
  chunks.push(ALIGN_CENTER);
  chunks.push(stringToBytes(data.footer_text ?? 'شكراً لتسوقك معنا 🌟'));
  chunks.push([LF, LF, LF, LF, LF]);

  chunks.push(CUT);

  return new Uint8Array(chunks.flat());
}

/**
 * Data encoded in the QR code — invoice verification payload.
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
 * ESC/POS QR code commands (works with UPOS, Xprinter, Epson, etc.):
 *   GS ( k with function codes 65/67/69/80/81 — Model 2 protocol.
 */
export function buildQrCode(text: string, moduleSize = 6): number[] {
  const data = Array.from(new TextEncoder().encode(text));
  const dataLen = data.length + 3;

  return [
    // 1. Select model 2
    GS, 0x28, 0x6B, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00,
    // 2. Set module size (1..16)
    GS, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x43, moduleSize,
    // 3. Error correction level M (48=H, 49=M, 50=L, 51=Q)
    GS, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x45, 0x31,
    // 4. Store data: pL pH (len + 3), function 80, '0'
    GS, 0x28, 0x6B, dataLen & 0xFF, (dataLen >> 8) & 0xFF, 0x31, 0x50, 0x30, ...data,
    // 5. Print the QR code: function 81
    GS, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x51, 0x30,
  ];
}

// Helpers
function stringToBytes(s: string): number[] {
  // Most thermal printers use CP437 or Windows-1252 for European chars.
  // For Arabic, you'd need a custom firmware or graphic mode.
  // For now, we use UTF-8 and hope the printer supports it.
  return Array.from(new TextEncoder().encode(s));
}

function padBoth(s: string, width: number): string {
  if (s.length >= width) return s.slice(0, width);
  const totalPad = width - s.length;
  const left = Math.floor(totalPad / 2);
  const right = totalPad - left;
  return ' '.repeat(left) + s + ' '.repeat(right);
}

function divider(char: string, width: number): string {
  return char.repeat(width);
}

function truncate(s: string, width: number): string {
  return s.length > width ? s.slice(0, width - 1) + '…' : s;
}

function formatNumber(n: number): string {
  return n.toFixed(2);
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' });
}

function paymentLabel(m: string): string {
  if (m === 'cash') return 'نقدي';
  if (m === 'card') return 'كارت';
  if (m === 'instapay') return 'إنستا باي';
  return m;
}