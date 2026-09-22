'use server';

import { createClient } from '@/lib/supabase/server';
import { requireUser, requireAdmin } from '@/lib/auth';
import { revalidatePath } from 'next/cache';
import { sendTelegramNotification } from '@/lib/telegram';
import { sanitizeHtml } from '@/lib/rate-limit';
import { normalizeJoinedFields, normalizeJoinedFieldsSingle } from '@/lib/supabase/normalize';

// =====================================================
// ATTENDANCE
// =====================================================

export async function getMyAttendance(month: number, year: number) {
  const user = await requireUser();
  const supabase = await createClient();
  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 0);

  const { data, error } = await supabase
    .from('attendance')
    .select('*')
    .eq('user_id', user.id)
    .gte('date', start.toISOString().split('T')[0])
    .lte('date', end.toISOString().split('T')[0])
    .order('date', { ascending: false });

  if (error) return [];
  return data ?? [];
}

export async function getAllAttendance(filters: {
  user_id?: string;
  month?: number;
  year?: number;
} = {}) {
  await requireAdmin();
  const supabase = await createClient();

  let q = supabase
    .from('attendance')
    .select(`
      id, date, scheduled_in, scheduled_out, actual_in, actual_out,
      late_minutes, overtime_minutes, work_minutes, status, notes,
      user:users!inner(id, full_name, username)
    `)
    .order('date', { ascending: false })
    .limit(500);

  if (filters.user_id) q = q.eq('user_id', filters.user_id);
  if (filters.month && filters.year) {
    const start = new Date(filters.year, filters.month - 1, 1);
    const end = new Date(filters.year, filters.month, 0);
    q = q
      .gte('date', start.toISOString().split('T')[0])
      .lte('date', end.toISOString().split('T')[0]);
  }

  const { data, error } = await q;
  if (error) return [];
  return normalizeJoinedFields(data);
}

export async function markAttendance(input: {
  user_id: string;
  date: string;
  status: 'present' | 'late' | 'absent' | 'leave' | 'sick_leave' | 'absent_without_permission' | 'day_off';
  notes?: string;
}) {
  await requireAdmin();
  const supabase = await createClient();

  const { error } = await supabase
    .from('attendance')
    .upsert({
      user_id: input.user_id,
      date: input.date,
      status: input.status,
      notes: input.notes || null,
    }, { onConflict: 'user_id,date' });

  if (error) return { error: error.message };
  revalidatePath('/hr/attendance');
  return { success: true };
}

// =====================================================
// WORK SCHEDULES
// =====================================================

export async function getMySchedule() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data } = await supabase
    .from('work_schedules')
    .select('*')
    .eq('user_id', user.id)
    .order('day_of_week');
  return data ?? [];
}

export async function setMySchedule(schedule: Array<{
  day_of_week: number;
  scheduled_in?: string | null;
  scheduled_out?: string | null;
  is_day_off?: boolean;
}>) {
  const user = await requireUser();
  const supabase = await createClient();

  // Delete existing and recreate
  await supabase.from('work_schedules').delete().eq('user_id', user.id);

  const rows = schedule.map(s => ({
    user_id: user.id,
    day_of_week: s.day_of_week,
    scheduled_in: s.scheduled_in,
    scheduled_out: s.scheduled_out,
    is_day_off: s.is_day_off ?? false,
  })).filter(r => r.scheduled_in || r.is_day_off);

  if (rows.length > 0) {
    const { error } = await supabase.from('work_schedules').insert(rows);
    if (error) return { error: error.message };
  }

  revalidatePath('/hr/attendance');
  return { success: true };
}

// =====================================================
// LOANS
// =====================================================

export async function listMyLoans() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data } = await supabase
    .from('loans')
    .select('*, approved_by_user:users!loans_approved_by_fkey(full_name)')
    .eq('user_id', user.id)
    .order('requested_at', { ascending: false });
  return normalizeJoinedFields(data);
}

export async function listAllLoans(status?: string) {
  await requireAdmin();
  const supabase = await createClient();
  let q = supabase
    .from('loans')
    .select('*, user:users!loans_user_id_fkey(full_name, username), approved_by_user:users!loans_approved_by_fkey(full_name)')
    .order('requested_at', { ascending: false });

  if (status) q = q.eq('status', status);

  const { data, error } = await q;
  if (error) return [];
  return normalizeJoinedFields(data);
}

export async function requestLoan(input: {
  amount: number;
  monthly_deduction: number;
  reason?: string;
}) {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('request_loan', {
    p_user_id: user.id,
    p_amount: input.amount,
    p_monthly_deduction: input.monthly_deduction,
    p_reason: input.reason ?? null,
  });

  if (error) {
    if (error.message.includes('LOAN_LIMIT_EXCEEDED')) {
      return { error: 'وصلت للحد الأقصى للسلف. تواصل مع الأدمن.' };
    }
    if (error.message.includes('DEDUCTION_EXCEEDS_AMOUNT')) {
      return { error: 'القسط الشهري أكبر من قيمة السلفة' };
    }
    return { error: error.message };
  }

  sendTelegramNotification(
    `💰 <b>طلب سلفة جديدة</b>\n` +
    `الموظف: ${sanitizeHtml(user.full_name)}\n` +
    `المبلغ: ${Number(data.amount).toFixed(2)} ج.م\n` +
    `قسط شهري: ${Number(data.monthly_deduction).toFixed(2)} ج.م\n` +
    `${data.reason ? `السبب: ${sanitizeHtml(data.reason)}` : ''}`,
    { type: 'shift' }
  ).catch(console.error);

  revalidatePath('/hr/loans');
  return { success: true, loan: data };
}

export async function approveLoan(loanId: string, notes?: string) {
  const user = await requireAdmin();
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('approve_loan', {
    p_loan_id: loanId,
    p_approved_by: user.id,
    p_notes: notes ?? null,
  });

  if (error) return { error: error.message };

  sendTelegramNotification(
    `✅ <b>تمت الموافقة على سلفة</b>\n` +
    `المبلغ: ${Number(data.amount).toFixed(2)} ج.م`,
    { type: 'shift' }
  ).catch(console.error);

  revalidatePath('/hr/loans');
  return { success: true, loan: data };
}

export async function rejectLoan(loanId: string, notes?: string) {
  const user = await requireAdmin();
  const supabase = await createClient();

  const { error } = await supabase
    .from('loans')
    .update({ status: 'rejected', notes, approved_by: user.id, approved_at: new Date().toISOString() })
    .eq('id', loanId);

  if (error) return { error: error.message };

  revalidatePath('/hr/loans');
  return { success: true };
}

// =====================================================
// PAYROLLS
// =====================================================

export async function generatePayrolls(month: number, year: number) {
  await requireAdmin();
  const supabase = await createClient();

  // Get all active users
  const { data: users } = await supabase
    .from('users')
    .select('id, full_name')
    .eq('is_active', true);

  if (!users || users.length === 0) {
    return { success: true, generated: 0 };
  }

  let generated = 0;
  for (const u of users) {
    const { error } = await supabase.rpc('generate_payroll', {
      p_user_id: u.id,
      p_month: month,
      p_year: year,
    });
    if (!error) generated++;
  }

  revalidatePath('/hr/payrolls');
  return { success: true, generated };
}

export async function generateMyPayroll(month: number, year: number) {
  await requireAdmin();
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('generate_payroll', {
    p_user_id: (await requireUser()).id,
    p_month: month,
    p_year: year,
  });

  if (error) return { error: error.message };
  revalidatePath('/hr/payrolls');
  return { success: true, payroll: data };
}

export async function listPayrolls(filters: { month?: number; year?: number; user_id?: string } = {}) {
  const supabase = await createClient();

  let q = supabase
    .from('payrolls')
    .select(`
      id, user_id, month, year,
      base_salary, total_commission, total_overtime, total_bonuses,
      total_deductions, total_loan_payments, gross_salary, net_salary,
      working_days, present_days, late_count, absent_count, leave_days, total_sales,
      status, generated_at, approved_at, paid_at,
      user:users(full_name, username)
    `)
    .order('year', { ascending: false })
    .order('month', { ascending: false })
    .limit(200);

  if (filters.month) q = q.eq('month', filters.month);
  if (filters.year) q = q.eq('year', filters.year);
  if (filters.user_id) q = q.eq('user_id', filters.user_id);

  const { data, error } = await q;
  if (error) return [];
  return normalizeJoinedFields(data);
}

export async function getPayrollDetails(payrollId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('payrolls')
    .select(`
      *, user:users(full_name, username, phone, base_salary, commission_rate),
      items:payroll_items(*)
    `)
    .eq('id', payrollId)
    .maybeSingle();

  if (error || !data) return null;
  return normalizeJoinedFieldsSingle(data);
}

export async function approvePayroll(payrollId: string) {
  const user = await requireAdmin();
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('approve_payroll', {
    p_payroll_id: payrollId,
    p_approved_by: user.id,
  });

  if (error) return { error: error.message };
  revalidatePath('/hr/payrolls');
  return { success: true, payroll: data };
}

export async function markPayrollPaid(payrollId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('mark_payroll_paid', {
    p_payroll_id: payrollId,
  });

  if (error) return { error: error.message };
  revalidatePath('/hr/payrolls');
  return { success: true, payroll: data };
}

export async function cancelPayroll(payrollId: string) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase
    .from('payrolls')
    .update({ status: 'cancelled' })
    .eq('id', payrollId);
  if (error) return { error: error.message };
  revalidatePath('/hr/payrolls');
  return { success: true };
}

// =====================================================
// ATTENDANCE POLICY
// =====================================================

export async function getDefaultPolicy() {
  const supabase = await createClient();
  const { data } = await supabase
    .from('attendance_policy')
    .select('*')
    .eq('is_default', true)
    .maybeSingle();
  return data;
}

export async function updatePolicy(policyId: string, input: {
  grace_minutes?: number;
  late_deduction_per_hour?: number;
  max_late_count_for_streak?: number;
  late_streak_deduction_days?: number;
  absent_deduction_multiplier?: number;
  work_hours_per_day?: number;
  overtime_multiplier?: number;
}) {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase
    .from('attendance_policy')
    .update(input)
    .eq('id', policyId);
  if (error) return { error: error.message };
  revalidatePath('/hr/attendance');
  return { success: true };
}