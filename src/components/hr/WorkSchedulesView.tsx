'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Clock, Save } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

interface User {
  id: string;
  full_name: string;
  username: string;
  role: string;
}

interface ScheduleRow {
  day_of_week: number;
  scheduled_in: string | null;
  scheduled_out: string | null;
  is_day_off: boolean;
}

const DAY_LABELS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

const DEFAULT_SCHEDULE: ScheduleRow[] = Array.from({ length: 7 }, (_, i) => ({
  day_of_week: i,
  scheduled_in: i < 5 ? '09:00' : null,
  scheduled_out: i < 5 ? '18:00' : null,
  is_day_off: i >= 5, // Fri + Sat off
}));

export function WorkSchedulesView({
  users,
  selectedUserId,
  schedule,
}: {
  users: User[];
  selectedUserId: string | undefined;
  schedule: ScheduleRow[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [draft, setDraft] = useState<ScheduleRow[]>(() => {
    // Merge DB schedule with defaults
    const map = new Map(schedule.map(s => [s.day_of_week, s]));
    return DEFAULT_SCHEDULE.map(d => map.get(d.day_of_week) ?? d);
  });
  const [message, setMessage] = useState<string | null>(null);

  function updateDay(dayOfWeek: number, patch: Partial<ScheduleRow>) {
    setDraft(prev => prev.map(d =>
      d.day_of_week === dayOfWeek ? { ...d, ...patch } : d
    ));
  }

  function applyWeekdays() {
    setDraft(prev => prev.map(d => ({
      ...d,
      scheduled_in: d.day_of_week < 5 ? '09:00' : d.scheduled_in,
      scheduled_out: d.day_of_week < 5 ? '18:00' : d.scheduled_out,
      is_day_off: d.day_of_week >= 5,
    })));
  }

  function applySplit() {
    setDraft([
      { day_of_week: 0, scheduled_in: '09:00', scheduled_out: '18:00', is_day_off: false },
      { day_of_week: 1, scheduled_in: '09:00', scheduled_out: '18:00', is_day_off: false },
      { day_of_week: 2, scheduled_in: '09:00', scheduled_out: '18:00', is_day_off: false },
      { day_of_week: 3, scheduled_in: '09:00', scheduled_out: '18:00', is_day_off: false },
      { day_of_week: 4, scheduled_in: '09:00', scheduled_out: '13:00', is_day_off: false },
      { day_of_week: 5, scheduled_in: null, scheduled_out: null, is_day_off: true },
      { day_of_week: 6, scheduled_in: null, scheduled_out: null, is_day_off: true },
    ]);
  }

  async function save() {
    if (!selectedUserId) return;
    setMessage(null);

    const supabase = createClient();

    // Delete existing for this user
    await supabase.from('work_schedules').delete().eq('user_id', selectedUserId);

    // Insert new ones (skip fully-off days with no times)
    const rows = draft
      .filter(d => d.is_day_off || (d.scheduled_in && d.scheduled_out))
      .map(d => ({
        user_id: selectedUserId,
        day_of_week: d.day_of_week,
        scheduled_in: d.scheduled_in,
        scheduled_out: d.scheduled_out,
        is_day_off: d.is_day_off,
      }));

    if (rows.length > 0) {
      const { error } = await supabase.from('work_schedules').insert(rows);
      if (error) {
        setMessage(`❌ فشل الحفظ: ${error.message}`);
        return;
      }
    }

    setMessage('✅ تم حفظ جدول العمل');
    setTimeout(() => setMessage(null), 3000);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Clock size={24} />
            جداول العمل
          </h1>
          <p className="text-slate-600 mt-1">
            حدد ساعات العمل لكل موظف (يحسب منها التأخير تلقائياً)
          </p>
        </div>
      </div>

      <div className="card flex flex-col sm:flex-row gap-3">
        <label className="text-sm font-medium text-slate-700">الموظف:</label>
        <select
          value={selectedUserId ?? ''}
          onChange={e => router.push(`/hr/schedules?user_id=${e.target.value}`)}
          className="input flex-1"
        >
          {users.length === 0 ? (
            <option value="">لا يوجد موظفين</option>
          ) : (
            users.map(u => (
              <option key={u.id} value={u.id}>
                {u.full_name} (@{u.username})
              </option>
            ))
          )}
        </select>

        <div className="flex gap-2">
          <button onClick={applyWeekdays} className="btn-secondary !text-sm">
            Mon-Fri 9-6
          </button>
          <button onClick={applySplit} className="btn-secondary !text-sm">
            Mon-Thu 9-6 + Fri 9-1
          </button>
        </div>
      </div>

      <div className="card !p-0 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th className="text-start px-4 py-3 font-semibold">اليوم</th>
              <th className="text-center px-4 py-3 font-semibold">إجازة</th>
              <th className="text-start px-4 py-3 font-semibold">من</th>
              <th className="text-start px-4 py-3 font-semibold">إلى</th>
              <th className="text-end px-4 py-3 font-semibold">ساعات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {draft.map(day => {
              const hours = day.scheduled_in && day.scheduled_out
                ? computeHours(day.scheduled_in, day.scheduled_out)
                : 0;
              return (
                <tr key={day.day_of_week} className={day.is_day_off ? 'bg-slate-50' : ''}>
                  <td className="px-4 py-3 font-medium">
                    {DAY_LABELS[day.day_of_week]}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <input
                      type="checkbox"
                      checked={day.is_day_off}
                      onChange={e => updateDay(day.day_of_week, { is_day_off: e.target.checked })}
                      className="w-4 h-4"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="time"
                      value={day.scheduled_in ?? ''}
                      disabled={day.is_day_off}
                      onChange={e => updateDay(day.day_of_week, { scheduled_in: e.target.value || null })}
                      className="input !py-1 !text-sm disabled:opacity-50"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="time"
                      value={day.scheduled_out ?? ''}
                      disabled={day.is_day_off}
                      onChange={e => updateDay(day.day_of_week, { scheduled_out: e.target.value || null })}
                      className="input !py-1 !text-sm disabled:opacity-50"
                    />
                  </td>
                  <td className="px-4 py-3 text-end">
                    {day.is_day_off ? (
                      <span className="text-slate-400">—</span>
                    ) : (
                      <span className="font-bold text-brand-700">{hours.toFixed(1)} س</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="bg-slate-50 font-bold">
            <tr>
              <td className="px-4 py-3" colSpan={4}>إجمالي ساعات الأسبوع</td>
              <td className="px-4 py-3 text-end text-brand-700">
                {draft
                  .filter(d => !d.is_day_off && d.scheduled_in && d.scheduled_out)
                  .reduce((sum, d) => sum + computeHours(d.scheduled_in!, d.scheduled_out!), 0)
                  .toFixed(1)} س
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {message && (
        <div className={`rounded-lg p-3 text-sm ${
          message.startsWith('✅') ? 'bg-green-50 text-green-800 border border-green-200' : 'bg-red-50 text-red-800 border border-red-200'
        }`}>
          {message}
        </div>
      )}

      <div className="flex justify-end">
        <button
          onClick={save}
          disabled={isPending || !selectedUserId}
          className="btn-primary !py-2.5 !text-base"
        >
          <Save size={16} />
          {isPending ? 'جاري الحفظ...' : 'حفظ جدول العمل'}
        </button>
      </div>

      <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-3 text-xs text-blue-900 dark:text-blue-200">
        💡 <strong>إزاي بيحسب:</strong> لما الموظف يفتح شفت، النظام بيقارن وقت الفتح بالـ scheduled_in.
        لو بعد grace period (15 دقيقة افتراضياً) → يحسبه متأخر.
        أيام الإجازة ما بتتحسبش في التأخير.
      </div>
    </div>
  );
}

function computeHours(from: string, to: string): number {
  const [fh, fm] = from.split(':').map(Number);
  const [th, tm] = to.split(':').map(Number);
  const fromMin = fh * 60 + fm;
  const toMin = th * 60 + tm;
  return Math.max(0, (toMin - fromMin) / 60);
}