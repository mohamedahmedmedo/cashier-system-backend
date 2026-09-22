'use client';

import { useState, useEffect } from 'react';
import { Printer, Usb, AlertCircle, Check } from 'lucide-react';
import { renderReceiptToCanvas, canvasToEscPosRaster, type ReceiptData } from '@/lib/printer';
import { isUSBSupported, requestPrinter, printBytes, connectAndClaim, getConnectedPrinters } from '@/lib/usb-printer';

interface Props {
  receipt: ReceiptData;
}

/**
 * Thermal printer integration via Web USB API.
 * 
 * Workflow:
 *  1. User clicks "طباعة على طابعة حرارية"
 *  2. Browser shows USB device picker
 *  3. We send ESC/POS commands to the printer
 *
 * Falls back to browser print if USB not supported.
 */
export function PrinterButton({ receipt }: Props) {
  const [supported, setSupported] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [lastPrinter, setLastPrinter] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    isUSBSupported().then(setSupported);
    const stored = localStorage.getItem('last_printer');
    if (stored) setLastPrinter(stored);
  }, []);

  async function handlePrint() {
    setPrinting(true);
    setSuccess(false);
    try {
      let device: USBDevice | null = null;

      // Try previously used printer first
      if (lastPrinter) {
        const devices = await getConnectedPrinters();
        device = devices.find(d => `${d.productName || ''} (${d.vendorId}:${d.productId})` === lastPrinter) ?? null;
      }

      // Otherwise prompt for new device
      if (!device) {
        const picked = await requestPrinter();
        if (!picked) throw new Error('لم يتم اختيار طابعة');
        device = picked;
        const label = `${device.productName || 'Unknown'} (${device.vendorId}:${device.productId})`;
        localStorage.setItem('last_printer', label);
        setLastPrinter(label);
      }

      // Render Arabic-safe raster receipt (canvas → 1-bit bitmap → ESC/POS)
      const canvas = renderReceiptToCanvas(receipt);
      const bytes = canvasToEscPosRaster(canvas);
      await connectAndClaim(device!);
      await printBytes(device!, bytes);

      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err: any) {
      console.error('[printer] failed', err);
      alert(`فشل الطباعة: ${err.message}\n\nهحول لطباعة المتصفاة العادية.`);
      window.print();
    } finally {
      setPrinting(false);
    }
  }

  if (!supported) {
    return (
      <div className="flex items-center gap-1 text-xs text-slate-400">
        <AlertCircle size={12} />
        الطابعة الحرارية غير مدعومة (Chrome فقط)
      </div>
    );
  }

  return (
    <button
      onClick={handlePrint}
      disabled={printing}
      className="btn-secondary flex-1 flex items-center justify-center gap-1.5"
      title={lastPrinter ?? 'اختار طابعة'}
    >
      {success ? <Check size={16} className="text-green-600" /> : <Usb size={16} />}
      {printing ? 'جاري...' : success ? 'تمت الطباعة' : 'طابعة حرارية'}
    </button>
  );
}