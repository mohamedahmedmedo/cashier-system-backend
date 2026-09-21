'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  ShieldCheck, ShieldAlert, Hash, ChevronDown, ChevronUp,
  RefreshCw, AlertTriangle, ScrollText,
} from 'lucide-react';
import { formatDate } from '@/lib/utils';

interface Verification {
  total_rows: number;
  valid_rows: number;
  first_broken_id: string | null;
  first_broken_at: string | null;
  errors: any[];
}

type VerificationResult = Verification | { error: string } | null;

interface AuditLog {
  id: string;
  action: string;
  table_name: string | null;
  record_id: string | null;
  created_at: string;
  prev_hash: string | null;
  row_hash: string | null;
  user: { full_name: string; username: string } | null;
  ip_address: string | null;
}

export function AuditVerifyView({
  verification,
  logs,
  days,
}: {
  verification: VerificationResult;
  logs: AuditLog[];
  days: number;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [expandedLog, setExpandedLog] = useState<string | null>(null);

  const isErrorState = !!verification && 'error' in verification;
  const validData: Verification | null =
    verification && !isErrorState ? (verification as Verification) : null;
  const isIntact = validData !== null && validData.first_broken_id === null;
  const errorCount = validData?.errors.length ?? 0;

  function verify() {
    startTransition(() => {
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck size={24} />
            سجل المراجعة
          </h1>
          <p className="text-slate-600 mt-1">
            التحقق من سلامة البيانات (مقاومة التلاعب)
          </p>
        </div>

        <div className="flex gap-2">
          {[1, 7, 30, 90].map(d => (
            <button
              key={d}
              onClick={() => router.push(`/audit?days=${d}`)}
              className={`btn-secondary !py-1.5 !text-sm ${
                days === d ? 'bg-brand-100 text-brand-700' : ''
              }`}
            >
              {d} يوم
            </button>
          ))}
          <button
            onClick={verify}
            disabled={isPending}
            className="btn-primary !py-1.5 !text-sm"
          >
            <RefreshCw size={14} className={isPending ? 'animate-spin' : ''} />
            تحقق الآن
          </button>
        </div>
      </div>

      {/* Chain status card */}
      {isErrorState ? (
        <div className="card border-red-200 bg-red-50">
          <div className="flex items-start gap-3">
            <AlertTriangle size={24} className="text-red-600 flex-shrink-0 mt-1" />
            <div>
              <h3 className="font-bold text-red-900">فشل التحقق</h3>
              <p className="text-sm text-red-700 mt-1">{(verification as { error: string }).error}</p>
            </div>
          </div>
        </div>
      ) : validData && (
        <div className={`card ${isIntact ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'}`}>
          <div className="flex items-start gap-3">
            {isIntact ? (
              <>
                <ShieldCheck size={32} className="text-green-600 flex-shrink-0" />
                <div className="flex-1">
                  <h3 className="font-bold text-green-900 text-lg">
                    ✓ السلسلة سليمة
                  </h3>
                  <p className="text-sm text-green-700 mt-1">
                    كل الـ {validData.total_rows} سجل في آخر {days} يوم
                    تم التحقق من hash وكلها متطابقة.
                  </p>
                </div>
              </>
            ) : (
              <>
                <ShieldAlert size={32} className="text-red-600 flex-shrink-0" />
                <div className="flex-1">
                  <h3 className="font-bold text-red-900 text-lg">
                    ⚠️ تم اكتشاف تلاعب!
                  </h3>
                  <p className="text-sm text-red-700 mt-1">
                    {errorCount} سجل مش متطابق. أول كسر في الـ chain:
                  </p>
                  <div className="mt-2 p-3 bg-white rounded border border-red-200">
                    <div className="text-xs">
                      <strong>Record ID:</strong> <code className="font-mono">{validData.first_broken_id?.slice(0, 16)}...</code>
                    </div>
                    {validData.first_broken_at && (
                      <div className="text-xs mt-1">
                        <strong>التاريخ:</strong> {formatDate(validData.first_broken_at)}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {errorCount > 0 && (
            <details className="mt-4">
              <summary className="cursor-pointer text-sm font-semibold text-red-800">
                عرض كل الأخطاء ({errorCount})
              </summary>
              <div className="mt-3 max-h-64 overflow-auto">
                {(validData.errors ?? []).map((err: any, i: number) => (
                  <div key={i} className="text-xs bg-white p-2 mb-2 rounded border border-red-100">
                    <div><strong>ID:</strong> <code className="font-mono">{err.id?.slice(0, 16)}...</code></div>
                    <div><strong>السبب:</strong> {err.reason}</div>
                    <div className="grid grid-cols-2 gap-2 mt-1">
                      <div><strong>المتوقع:</strong> <code className="font-mono text-[10px]">{err.expected?.slice(0, 16)}</code></div>
                      <div><strong>الفعلي:</strong> <code className="font-mono text-[10px]">{err.actual?.slice(0, 16)}</code></div>
                    </div>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      )}

      {/* Recent logs */}
      <div className="card !p-0 overflow-hidden">
        <div className="px-6 py-3 border-b border-slate-200 flex items-center gap-2">
          <ScrollText size={18} />
          <h3 className="font-bold text-slate-900">آخر السجلات ({logs.length})</h3>
        </div>
        <div className="overflow-auto max-h-[600px]">
          <table className="w-full text-sm font-mono">
            <thead className="bg-slate-50 text-slate-600 sticky top-0">
              <tr>
                <th className="text-start px-4 py-2 font-semibold">الوقت</th>
                <th className="text-start px-4 py-2 font-semibold">المستخدم</th>
                <th className="text-start px-4 py-2 font-semibold">العملية</th>
                <th className="text-start px-4 py-2 font-semibold">الجدول</th>
                <th className="text-start px-4 py-2 font-semibold">Hash</th>
                <th className="px-4 py-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {logs.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">لا توجد سجلات</td></tr>
              ) : logs.map(log => (
                <tr key={log.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2 text-xs">{formatDate(log.created_at)}</td>
                  <td className="px-4 py-2">{log.user?.full_name ?? 'النظام'}</td>
                  <td className="px-4 py-2 text-brand-600">{log.action}</td>
                  <td className="px-4 py-2 text-slate-600">{log.table_name ?? '-'}</td>
                  <td className="px-4 py-2 text-xs">
                    <div className="flex items-center gap-1">
                      <Hash size={10} className="text-slate-400" />
                      <code>{log.row_hash?.slice(0, 8) ?? '-'}</code>
                    </div>
                  </td>
                  <td className="px-4 py-2">
                    <button
                      onClick={() => setExpandedLog(expandedLog === log.id ? null : log.id)}
                      className="btn-ghost p-1"
                    >
                      {expandedLog === log.id ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}