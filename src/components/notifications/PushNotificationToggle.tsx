'use client';

import { Bell, BellOff, BellRing, Loader2, AlertCircle } from 'lucide-react';
import { usePushNotifications } from '@/hooks/usePushNotifications';

export function PushNotificationToggle() {
  const { state, subscribe, unsubscribe } = usePushNotifications();

  if (!state.supported) {
    return (
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <AlertCircle size={14} />
        الإشعارات غير مدعومة في هذا المتصفح
      </div>
    );
  }

  if (!state.vapidKey) {
    return (
      <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-3 text-xs text-amber-800 dark:text-amber-300">
        <div className="font-semibold mb-1">⚠️ VAPID keys مش متضبطة</div>
        <div>عشان الإشعارات تشتغل، حط الـ keys في Vercel env:</div>
        <pre className="mt-2 font-mono text-[10px] bg-amber-100 dark:bg-amber-900/40 p-2 rounded overflow-auto" dir="ltr">
{`VAPID_PUBLIC_KEY=...
VAPID_PRIVATE_KEY=...
VAPID_SUBJECT=mailto:admin@example.com`}
        </pre>
        <div className="mt-2">ولّدهم بـ: <code className="bg-amber-100 dark:bg-amber-900/40 px-1 rounded">npx web-push generate-vapid-keys</code></div>
      </div>
    );
  }

  if (state.subscribed) {
    return (
      <div className="flex items-center justify-between gap-3 p-3 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg">
        <div className="flex items-center gap-2 text-sm text-green-800 dark:text-green-300">
          <BellRing size={16} />
          <div>
            <div className="font-semibold">الإشعارات مفعلة ✓</div>
            <div className="text-xs opacity-75">هتوصلك إشعارات حتى لما تكون النافذة مقفولة</div>
          </div>
        </div>
        <button
          onClick={() => unsubscribe()}
          disabled={state.loading}
          className="btn-secondary !py-1.5 !text-sm"
        >
          {state.loading ? <Loader2 size={14} className="animate-spin" /> : <BellOff size={14} />}
          إلغاء
        </button>
      </div>
    );
  }

  if (state.permission === 'denied') {
    return (
      <div className="flex items-center gap-2 text-sm text-red-700 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-3">
        <BellOff size={16} />
        الإشعارات محظورة. فعّلها من إعدادات المتصفح.
      </div>
    );
  }

  return (
    <button
      onClick={() => subscribe()}
      disabled={state.loading}
      className="btn-primary w-full"
    >
      {state.loading ? (
        <Loader2 size={16} className="animate-spin" />
      ) : (
        <Bell size={16} />
      )}
      تفعيل الإشعارات
    </button>
  );
}