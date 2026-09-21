'use client';

import { useState, useTransition, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, Calendar, Settings, AlertCircle } from 'lucide-react';
import { formatDate } from '@/lib/utils';
import { markAttendance, updatePolicy } from '@/app/actions/hr';

interface AttendanceRecord {
  id: string;
  date: string;
  scheduled_in: string | null;
  scheduled_out: string | null;
  actual_in: string | null;
  actual_out: string | null;
  late_minutes: number;
  overtime_minutes: number;
  work_minutes: number;
  status: string;
  notes: string | null;
  user?: { id: string; full_name: string; username: string };
}

interface Policy {
  id: string;
  grace_minutes: number;
  late_deduction_per_hour: number;
  max_late_count_for_streak: number;
  late_streak_deduction_days: number;
  absent_deduction_multiplier: number;
  work_hours_per_day: number;
  overtime_multiplier: number;
}

const STATUS_LABELS: Record<string, { label: string; class: string }> = {
  present: { label: 'حاضر', class: 'badge-success' },
  late: { label: 'متأخر', class: 'badge-warning' },
  absent: { label: 'غياب', class: 'badge-danger' },
  absent_without_permission: { label: 'غياب بدون إذن', class: 'badge-danger' },
  leave: { label: 'إجازة', class: 'badge-info' },
  sick_leave: { label: 'إجازة مرضية', class: 'badge-info' },
  day_off: { label: 'إجازة أسبوعية', class: 'badge-neutral' },
};

const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

export function AttendanceView({
  myAttendance,
  allAttendance,
  isAdmin,
  policy,
  month,
  year,
}: {
  myAttendance: AttendanceRecord[];
  allAttendance: AttendanceRecord[];
  isAdmin: boolean;
  policy: Policy | null;
  month: number;
  year: number;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [editingPolicy, setEditingPolicy] = useState(false);
  const [policyDraft, setPolicyDraft] = useState<Policy | null>(policy);

  function navigateMonth(delta: number) {
    let m = month + delta;
    let y = year;
    if (m < 1) { m = 12; y--; }
    if (m > 12) { m = 1; y++; }
    router.push(`/hr/attendance?month=${m}&year=${y}`);
  }

  // Stats
  const stats = useMemo(() => {
    const present = myAttendance.filter(a => a.status === 'present' || a.status === 'late').length;
    const late = myAttendance.filter(a => a.status === 'late').length;
    const absent = myAttendance.filter(a => a.status === 'absent' || a.status === 'absent_without_permission').length;
    const leave = myAttendance.filter(a => a.status === 'leave' || a.status === 'sick_leave').length;
    const totalLateMinutes = myAttendance.reduce((sum, a) => sum + a.late_minutes, 0);
    const totalOvertime = myAttendance.reduce((sum, a) => sum + a.overtime_minutes, 0);

    return { present, late, absent, leave, totalLateMinutes, totalOvertime };
  }, [myAttendance]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Calendar size={24} />
            الحضور والانصراف
          </h1>
          <p className="text-slate-600 mt-1">
            {isAdmin ? 'كل الموظفين' : 'سجل حضورك'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isAdmin && policy && (
            <button
              onClick={() => { setEditingPolicy(true); setPolicyDraft(policy); }}
              className="btn-secondary"
            >
              <Settings size={14} />
              السياسة
            </button>
          )}
        </div>
      </div>

      <div className="card flex items-center justify-between">
        <button onClick={() => navigateMonth(-1)} className="btn-ghost p-2">
          <ChevronRight size={18} />
        </button>
        <h2 className="text-lg font-bold text-slate-900">
          {MONTHS_AR[month - 1]} {year}
        </h2>
        <button onClick={() => navigateMonth(1)} className="btn-ghost p-2">
          <ChevronLeft size={18} />
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <StatBox label="حضور" value={stats.present} color="green" />
        <StatBox label="تأخير" value={stats.late} color="amber" />
        <StatBox label="غياب" value={stats.absent} color="red" />
        <StatBox label="إجازات" value={stats.leave} color="blue" />
        <StatBox label="دقائق تأخير" value={stats.totalLateMinutes} color="slate" />
      </div>

      {policy && (
        <div className="card !p-4 bg-blue-50 border-blue-200">
          <h3 className="font-semibold text-blue-900 mb-2 text-sm">📋 السياسة المطبقة</h3>
          <div className="text-xs text-blue-800 grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>سماح: {policy.grace_minutes} دقيقة</div>
            <div>خصم/ساعة تأخير: {policy.late_deduction_per_hour} ج.م</div>
            <div>بعد {policy.max_late_count_for_streak} تأخيرات: خصم {policy.late_streak_deduction_days} يوم</div>
            <div>غياب بدون إذن = {policy.absent_deduction_multiplier}× يوم</div>
          </div>
        </div>
      )}

      <div className="card !p-0 overflow-hidden">
        {isAdmin ? <AllAttendanceTable records={allAttendance} /> : <MyAttendanceTable records={myAttendance} />}
      </div>

      {editingPolicy && policyDraft && (
        <PolicyDialog
          policy={policyDraft}
          onClose={() => setEditingPolicy(false)}
          onSave={(data) => {
            startTransition(async () => {
              const result = await updatePolicy(policyDraft.id, data);
              if (result.error) alert(result.error);
              else {
                setEditingPolicy(false);
                router.refresh();
              }
            });
          }}
        />
      )}
    </div>
  );
}

function StatBox({ label, value, color }: { label: string; value: number; color: 'green' | 'amber' | 'red' | 'blue' | 'slate' }) {
  const colors = {
    green: 'bg-green-50 text-green-700 border-green-200',
    amber: 'bg-amber-50 text-amber-700 border-amber-200',
    red: 'bg-red-50 text-red-700 border-red-200',
    blue: 'bg-blue-50 text-blue-700 border-blue-200',
    slate: 'bg-slate-50 text-slate-700 border-slate-200',
  };
  return (
    <div className={`rounded-lg border p-3 ${colors[color]}`}>
      <div className="text-xs">{label}</div>
      <div className="text-2xl font-bold">{value}</div>
    </div>
  );
}

function MyAttendanceTable({ records }: { records: AttendanceRecord[] }) {
  if (records.length === 0) {
    return (
      <div className="p-12 text-center text-slate-400">
        لا توجد سجلات حضور لهذا الشهر
      </div>
    );
  }

  return (
    <table className="w-full text-sm">
      <thead className="bg-slate-50 text-slate-600">
        <tr>
          <th className="text-start px-4 py-3 font-semibold">التاريخ</th>
          <th className="text-start px-4 py-3 font-semibold">الميعاد</th>
          <th className="text-start px-4 py-3 font-semibold">الحضور</th>
          <th className="text-start px-4 py-3 font-semibold">الانصراف</th>
          <th className="text-center px-4 py-3 font-semibold">تأخير</th>
          <th className="text-center px-4 py-3 font-semibold">حالة</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-200">
        {records.map(r => (
          <tr key={r.id} className="hover:bg-slate-50">
            <td className="px-4 py-3">{formatDate(r.date)}</td>
            <td className="px-4 py-3 text-slate-600">
              {r.scheduled_in?.slice(0, 5) ?? '-'}-{r.scheduled_out?.slice(0, 5) ?? '-'}
            </td>
            <td className="px-4 py-3">
              {r.actual_in ? new Date(r.actual_in).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) : '-'}
            </td>
            <td className="px-4 py-3">
              {r.actual_out ? new Date(r.actual_out).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) : '-'}
            </td>
            <td className="px-4 py-3 text-center">
              {r.late_minutes > 0 ? <span className="text-amber-600 font-semibold">{r.late_minutes} د</span> : '-'}
            </td>
            <td className="px-4 py-3 text-center">
              <span className={STATUS_LABELS[r.status]?.class ?? 'badge-neutral'}>
                {STATUS_LABELS[r.status]?.label ?? r.status}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function AllAttendanceTable({ records }: { records: AttendanceRecord[] }) {
  if (records.length === 0) {
    return (
      <div className="p-12 text-center text-slate-400">
        لا توجد سجلات حضور لهذا الشهر
      </div>
    );
  }

  return (
    <table className="w-full text-sm">
      <thead className="bg-slate-50 text-slate-600">
        <tr>
          <th className="text-start px-4 py-3 font-semibold">الموظف</th>
          <th className="text-start px-4 py-3 font-semibold">التاريخ</th>
          <th className="text-center px-4 py-3 font-semibold">تأخير</th>
          <th className="text-center px-4 py-3 font-semibold">حالة</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-200">
        {records.map(r => (
          <tr key={r.id} className="hover:bg-slate-50">
            <td className="px-4 py-3 font-medium">{r.user?.full_name ?? '-'}</td>
            <td className="px-4 py-3 text-slate-600">{r.date}</td>
            <td className="px-4 py-3 text-center">
              {r.late_minutes > 0 ? <span className="text-amber-600 font-semibold">{r.late_minutes} د</span> : '-'}
            </td>
            <td className="px-4 py-3 text-center">
              <span className={STATUS_LABELS[r.status]?.class ?? 'badge-neutral'}>
                {STATUS_LABELS[r.status]?.label ?? r.status}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function PolicyDialog({
  policy, onClose, onSave,
}: { policy: Policy; onClose: () => void; onSave: (data: Partial<Policy>) => void }) {
  const [graceMinutes, setGraceMinutes] = useState(policy.grace_minutes);
  const [lateDeduction, setLateDeduction] = useState(policy.late_deduction_per_hour);
  const [maxLate, setMaxLate] = useState(policy.max_late_count_for_streak);
  const [streakDays, setStreakDays] = useState(policy.late_streak_deduction_days);
  const [absentMult, setAbsentMult] = useState(policy.absent_deduction_multiplier);
  const [workHours, setWorkHours] = useState(policy.work_hours_per_day);
  const [overtimeMult, setOvertimeMult] = useState(policy.overtime_multiplier);

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg" onClick={e => e.stopPropagation()}>
        <div className="p-6 border-b border-slate-200 flex items-center gap-2">
          <Settings size={20} />
          <h2 className="text-xl font-bold">سياسة الحضور</h2>
        </div>
        <form
          onSubmit={e => {
            e.preventDefault();
            onSave({
              grace_minutes: graceMinutes,
              late_deduction_per_hour: lateDeduction,
              max_late_count_for_streak: maxLate,
              late_streak_deduction_days: streakDays,
              absent_deduction_multiplier: absentMult,
              work_hours_per_day: workHours,
              overtime_multiplier: overtimeMult,
            });
          }}
          className="p-6 space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">سماح (دقيقة)</label>
              <input type="number" value={graceMinutes} onChange={e => setGraceMinutes(parseInt(e.target.value) || 0)} className="input" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">خصم/ساعة تأخير</label>
              <input type="number" step="0.01" value={lateDeduction} onChange={e => setLateDeduction(parseFloat(e.target.value) || 0)} className="input" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">حد التأخيرات للخصم</label>
              <input type="number" value={maxLate} onChange={e => setMaxLate(parseInt(e.target.value) || 0)} className="input" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">أيام خصم الـ streak</label>
              <input type="number" step="0.5" value={streakDays} onChange={e => setStreakDays(parseFloat(e.target.value) || 0)} className="input" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">مضاعف خصم الغياب</label>
              <input type="number" step="0.1" value={absentMult} onChange={e => setAbsentMult(parseFloat(e.target.value) || 0)} className="input" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ساعات العمل/يوم</label>
              <input type="number" step="0.5" value={workHours} onChange={e => setWorkHours(parseFloat(e.target.value) || 0)} className="input" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">مضاعف الإضافي</label>
              <input type="number" step="0.1" value={overtimeMult} onChange={e => setOvertimeMult(parseFloat(e.target.value) || 0)} className="input" />
            </div>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800 flex gap-2">
            <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
            <span>التغييرات بتطبق على حساب المرتبات الجديد. المرتبات القديمة مش هتتأثر.</span>
          </div>

          <div className="flex gap-2 justify-end">
            <button type="button" onClick={onClose} className="btn-secondary">إلغاء</button>
            <button type="submit" className="btn-primary">حفظ</button>
          </div>
        </form>
      </div>
    </div>
  );
}