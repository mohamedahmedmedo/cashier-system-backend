import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { PushNotificationToggle } from '@/components/notifications/PushNotificationToggle';
import { ThemeToggle } from '@/components/theme/ThemeToggle';
import { ShopSettingsForm } from '@/components/settings/ShopSettingsForm';

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role !== 'super_admin') redirect('/');

  const supabase = await createClient();
  const { data: configs } = await supabase.from('system_config').select('*');

  const { data: prefs } = await supabase
    .from('notification_preferences')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  // Load shop settings for the form
  const { data: shopConfig } = await supabase
    .from('system_config')
    .select('key, value')
    .in('key', ['shop_name', 'shop_phone', 'receipt_footer']);

  const shopMap = new Map<string, string>();
  (shopConfig ?? []).forEach((row: { key: string; value: unknown }) => {
    try {
      const v = typeof row.value === 'string' ? JSON.parse(row.value) : String(row.value ?? '');
      shopMap.set(row.key, v);
    } catch {
      shopMap.set(row.key, String(row.value ?? ''));
    }
  });

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">إعدادات النظام</h1>
        <p className="text-slate-600 mt-1">متاح فقط للمدير العام</p>
      </div>

      {/* Shop info — printed on receipts */}
      <div className="card">
        <h2 className="font-bold text-slate-900 mb-3">🏪 بيانات المحل</h2>
        <p className="text-sm text-slate-600 mb-3">
          بتظهر في أعلى كل فاتورة مطبوعة. تتحدث مرة واحدة وتتخزن تلقائيًا.
        </p>
        <ShopSettingsForm
          initialShopName={shopMap.get('shop_name') ?? ''}
          initialShopPhone={shopMap.get('shop_phone') ?? ''}
          initialFooter={shopMap.get('receipt_footer') ?? ''}
        />
      </div>

      {/* Appearance */}
      <div className="card">
        <h2 className="font-bold text-slate-900 mb-3">🎨 المظهر</h2>
        <p className="text-sm text-slate-600 mb-3">اختار بين الفاتح أو الداكن أو حسب إعدادات النظام</p>
        <ThemeToggle />
      </div>

      {/* Push Notifications */}
      <div className="card">
        <h2 className="font-bold text-slate-900 mb-3">🔔 إشعارات المتصفح</h2>
        <p className="text-sm text-slate-600 mb-3">
          استقبل إشعارات حتى لما النافذة مقفولة. الإشعارات بتيجي مع إشعارات التليجرام.
        </p>
        <PushNotificationToggle />

        {prefs && (
          <div className="mt-4 pt-4 border-t border-slate-200 text-xs text-slate-600 space-y-1">
            <div>✓ المبيعات: {prefs.sale_notifications ? 'مفعل' : 'معطل'}</div>
            <div>✓ الاسترجاعات: {prefs.return_notifications ? 'مفعل' : 'معطل'}</div>
            <div>✓ الشيفتات: {prefs.shift_notifications ? 'مفعل' : 'معطل'}</div>
            {prefs.quiet_hours_start && prefs.quiet_hours_end && (
              <div>🌙 ساعات الصمت: {prefs.quiet_hours_start} - {prefs.quiet_hours_end}</div>
            )}
          </div>
        )}
      </div>

      {/* System config */}
      <div className="card">
        <h2 className="font-bold mb-4">⚙️ إعدادات النظام</h2>
        <dl className="space-y-3">
          {(configs ?? []).map(c => (
            <div key={c.key} className="flex justify-between text-sm border-b border-slate-100 pb-2">
              <dt className="text-slate-600 font-mono">{c.key}</dt>
              <dd className="font-mono">{JSON.stringify(c.value)}</dd>
            </div>
          ))}
        </dl>
      </div>

      {/* Telegram bot setup */}
      <div className="card bg-blue-50 border-blue-200">
        <h3 className="font-bold text-blue-900 mb-2">📱 إعداد بوت التليجرام</h3>
        <ol className="list-decimal list-inside space-y-1 text-sm text-blue-900">
          <li>افتح @BotFather في تليجرام</li>
          <li>اكتب /newbot واتبع الخطوات</li>
          <li>انسخ التوكن وحطه في env: TELEGRAM_BOT_TOKEN</li>
          <li>سجل الـ webhook: <code className="bg-blue-100 px-1 rounded">POST https://api.telegram.org/bot&lt;TOKEN&gt;/setWebhook?url=https://YOUR-APP.vercel.app/api/telegram/webhook</code></li>
          <li>الأدمنز يبعتوا /start → ينسخوا chat_id → يربطوه في صفحة الموظفين</li>
        </ol>
      </div>

      {/* VAPID setup */}
      <div className="card bg-purple-50 border-purple-200">
        <h3 className="font-bold text-purple-900 mb-2">🔐 إعداد VAPID (للإشعارات)</h3>
        <ol className="list-decimal list-inside space-y-1 text-sm text-purple-900">
          <li>من جهازك: <code className="bg-purple-100 px-1 rounded font-mono">npx web-push generate-vapid-keys</code></li>
          <li>انسخ الـ public + private keys</li>
          <li>حطهم في Vercel env: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT</li>
          <li>فعّل SW: NEXT_PUBLIC_ENABLE_SW=true</li>
          <li>الأدمنز يفتحوا صفحة الإعدادات ويضغطوا &#34;تفعيل الإشعارات&#34;</li>
        </ol>
      </div>
    </div>
  );
}