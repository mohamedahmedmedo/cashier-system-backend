'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, X, Loader2, AlertCircle, RefreshCw } from 'lucide-react';
import { BrowserMultiFormatReader } from '@zxing/browser';

interface Props {
  onScan: (barcode: string) => void;
  onClose: () => void;
}

/**
 * Camera-based barcode scanner using ZXing.
 *
 * Fallback for environments without USB barcode scanners.
 * Works on mobile/tablet via rear camera.
 *
 * Supports: EAN-13, EAN-8, Code-128, Code-39, QR, etc.
 */
export function CameraBarcodeScanner({ onScan, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState<string | null>(null);
  const [scanning, setScanning] = useState(true);

  useEffect(() => {
    const reader = new BrowserMultiFormatReader();
    readerRef.current = reader;

    async function init() {
      try {
        // Get available cameras
        const allDevices = await BrowserMultiFormatReader.listVideoInputDevices();
        setDevices(allDevices);

        if (allDevices.length === 0) {
          setError('لا يوجد كاميرا متاحة');
          return;
        }

        // Prefer rear camera on mobile
        let selected = allDevices.find(d =>
          /back|rear|environment/i.test(d.label)
        );
        if (!selected) selected = allDevices[allDevices.length - 1];

        setActiveDeviceId(selected.deviceId);
        startScanning(selected.deviceId);
      } catch (err: any) {
        setError(`فشل الوصول للكاميرا: ${err.message}`);
      }
    }

    init();

    return () => {
      stopScanning();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function startScanning(deviceId: string) {
    setScanning(true);
    setError(null);

    const reader = readerRef.current;
    if (!reader || !videoRef.current) return;

    try {
      await reader.decodeFromVideoDevice(
        deviceId,
        videoRef.current,
        (result, err) => {
          if (result) {
            const barcode = result.getText();
            setScanning(false);
            stopScanning();
            onScan(barcode);
          }
        }
      );
    } catch (err: any) {
      setError(`فشل بدء المسح: ${err.message}`);
      setScanning(false);
    }
  }

  function stopScanning() {
    // BrowserMultiFormatReader doesn't expose reset(); stop the video tracks instead
    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
  }

  function switchCamera() {
    if (devices.length < 2) return;
    const currentIdx = devices.findIndex(d => d.deviceId === activeDeviceId);
    const nextIdx = (currentIdx + 1) % devices.length;
    const next = devices[nextIdx];
    stopScanning();
    setActiveDeviceId(next.deviceId);
    startScanning(next.deviceId);
  }

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col">
      <div className="bg-black/80 text-white p-4 flex items-center justify-between">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <Camera size={20} />
          مسح الباركود بالكاميرا
        </h2>
        <button onClick={onClose} className="p-2 hover:bg-white/10 rounded">
          <X size={20} />
        </button>
      </div>

      <div className="flex-1 relative flex items-center justify-center bg-black">
        {error ? (
          <div className="text-center text-white p-6 max-w-md">
            <AlertCircle size={48} className="mx-auto mb-3 text-red-400" />
            <p className="text-lg font-bold mb-2">خطأ في الكاميرا</p>
            <p className="text-sm text-slate-300">{error}</p>
            <button onClick={onClose} className="btn-secondary mt-4">
              إغلاق
            </button>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              className="w-full h-full object-cover"
              playsInline
              muted
            />

            {/* Overlay with scanning area */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="relative w-72 h-48">
                <div className="absolute inset-0 border-2 border-green-400 rounded-lg shadow-lg">
                  <div className="absolute inset-x-0 top-0 h-0.5 bg-green-400 animate-pulse shadow-[0_0_20px_4px_rgba(74,222,128,0.5)]" />
                </div>
                <p className="absolute -bottom-8 inset-x-0 text-center text-white text-sm bg-black/60 rounded py-1">
                  ضع الباركود داخل الإطار
                </p>
              </div>
            </div>

            {scanning && (
              <div className="absolute top-4 start-4 bg-black/60 text-white px-3 py-1.5 rounded-full flex items-center gap-2 text-sm">
                <Loader2 size={14} className="animate-spin" />
                جاري المسح...
              </div>
            )}
          </>
        )}
      </div>

      <div className="bg-black/80 text-white p-4 flex items-center justify-center gap-2">
        {devices.length > 1 && (
          <button
            onClick={switchCamera}
            className="btn-secondary !text-sm flex items-center gap-1"
          >
            <RefreshCw size={14} />
            تبديل الكاميرا
          </button>
        )}
        <button onClick={onClose} className="btn-secondary !text-sm">
          إلغاء
        </button>
      </div>
    </div>
  );
}