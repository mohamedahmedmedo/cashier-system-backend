'use client';

import { useEffect, useState } from 'react';
import { Wifi, WifiOff, RefreshCw, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useSync } from '@/hooks/useSync';

export function SyncStatus() {
  const sync = useSync();
  const [showDetails, setShowDetails] = useState(false);

  // Show sync toast on result
  useEffect(() => {
    if (!sync.lastResult) return;
    if (sync.lastResult.conflicts > 0 || sync.lastResult.failed > 0) {
      setShowDetails(true);
    }
  }, [sync.lastResult]);

  const hasPending = sync.queue.pending > 0;
  const hasFailed = sync.queue.failed > 0;
  const hasConflicts = sync.lastResult && sync.lastResult.conflicts > 0;

  let bgClass = 'bg-slate-100 border-slate-200';
  let icon = <Wifi size={14} className="text-green-600" />;
  let label = 'متصل';

  if (!sync.isOnline) {
    bgClass = 'bg-amber-50 border-amber-300';
    icon = <WifiOff size={14} className="text-amber-600" />;
    label = `أوفلاين · ${sync.queue.pending} عملية معلقة`;
  } else if (sync.isSyncing) {
    bgClass = 'bg-blue-50 border-blue-300';
    icon = <RefreshCw size={14} className="text-blue-600 animate-spin" />;
    label = 'جاري المزامنة...';
  } else if (hasFailed) {
    bgClass = 'bg-red-50 border-red-300';
    icon = <AlertTriangle size={14} className="text-red-600" />;
    label = `${sync.queue.failed} عملية فشلت`;
  } else if (hasPending) {
    bgClass = 'bg-blue-50 border-blue-300';
    icon = <RefreshCw size={14} className="text-blue-600" />;
    label = `${sync.queue.pending} عملية تنتظر المزامنة`;
  }

  return (
    <>
      <button
        onClick={() => setShowDetails(s => !s)}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-medium transition-colors hover:opacity-80 ${bgClass}`}
      >
        {icon}
        <span>{label}</span>
      </button>

      {showDetails && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setShowDetails(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-md"
            onClick={e => e.stopPropagation()}
          >
            <div className="p-6 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-lg font-bold">حالة المزامنة</h2>
              <button onClick={() => setShowDetails(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <StatBox label="متصلة" value={sync.isOnline ? '✓' : '✗'} color={sync.isOnline ? 'green' : 'red'} />
                <StatBox label="آخر مزامنة" value={sync.lastSyncAt ? new Date(sync.lastSyncAt).toLocaleTimeString('ar-EG') : '-'} />
                <StatBox label="معلقة" value={sync.queue.pending} color="amber" />
                <StatBox label="فشلت" value={sync.queue.failed} color="red" />
              </div>

              {sync.lastResult && (
                <div className="border-t border-slate-200 pt-3">
                  <h3 className="font-semibold mb-2">آخر نتيجة:</h3>
                  <div className="grid grid-cols-3 gap-2 text-sm">
                    <div className="text-green-700">✓ {sync.lastResult.synced}</div>
                    <div className="text-red-700">✗ {sync.lastResult.failed}</div>
                    <div className="text-amber-700">⚠ {sync.lastResult.conflicts}</div>
                  </div>

                  {sync.lastResult.errors.length > 0 && (
                    <details className="mt-3 text-xs">
                      <summary className="cursor-pointer text-slate-600">عرض الأخطاء</summary>
                      <div className="mt-2 p-2 bg-red-50 rounded text-red-800 max-h-32 overflow-auto">
                        {sync.lastResult.errors.map((e, i) => (
                          <div key={i} className="py-1">• {e}</div>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              )}

              <button
                onClick={async () => {
                  const r = await sync.sync();
                  if (r) {
                    alert(`تمت: ${r.synced} synced, ${r.failed} failed, ${r.conflicts} conflicts`);
                  }
                }}
                disabled={sync.isSyncing || !sync.isOnline}
                className="btn-primary w-full"
              >
                <RefreshCw size={16} className={sync.isSyncing ? 'animate-spin' : ''} />
                مزامنة الآن
              </button>

              {!sync.isOnline && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800">
                  📴 المزامنة هتبدأ تلقائياً لما النت يرجع.
                  كل عملية بتاخد رقم فريد (idempotency_key) عشان لو اتنفذت مرتين ما يحصلش تكرار.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function StatBox({ label, value, color }: { label: string; value: string | number; color?: 'green' | 'amber' | 'red' }) {
  const colors = {
    green: 'bg-green-50 text-green-700 border-green-200',
    amber: 'bg-amber-50 text-amber-700 border-amber-200',
    red: 'bg-red-50 text-red-700 border-red-200',
  };
  return (
    <div className={`p-3 rounded-lg border ${color ? colors[color] : 'bg-slate-50 border-slate-200'}`}>
      <div className="text-xs">{label}</div>
      <div className="text-lg font-bold mt-1">{value}</div>
    </div>
  );
}