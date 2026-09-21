-- =====================================================
-- PHASE 3 MIGRATION
-- HR: Attendance, Loans, Payrolls
-- =====================================================

-- =====================================================
-- 1. CUSTOM TYPES
-- =====================================================
create type attendance_status as enum (
  'present', 'late', 'absent', 'leave', 'sick_leave', 'absent_without_permission', 'day_off'
);
create type loan_status as enum ('pending', 'approved', 'active', 'paid', 'rejected', 'cancelled');
create type payroll_status as enum ('draft', 'approved', 'paid', 'cancelled');
create type payroll_item_type as enum (
  'base_salary', 'commission', 'overtime', 'bonus',
  'late_deduction', 'absent_deduction', 'loan_payment', 'other_deduction', 'other_addition'
);

-- =====================================================
-- 2. ATTENDANCE POLICY
-- =====================================================
create table public.attendance_policy (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  is_default boolean default false,
  -- grace: أول 15 دقيقة بدون خصم
  grace_minutes integer default 15,
  -- بعد الـ grace، خصم per minute (or per hour)
  late_deduction_per_hour numeric(10,2) default 10.00,
  -- تأخير متتالي: لو وصل لعدد معين في الشهر → خصم يوم كامل
  max_late_count_for_streak integer default 3,
  -- نسبة خصم اليوم عند بلوغ الـ streak
  late_streak_deduction_days numeric(3,2) default 1.00,
  -- غياب بدون إذن = خصم X أيام (افتراضياً 2)
  absent_deduction_multiplier numeric(3,2) default 2.00,
  -- ساعات العمل المتوقعة في اليوم (لحساب overtime)
  work_hours_per_day numeric(4,2) default 8.00,
  -- سعر الساعة الإضافية (مثلاً 1.5x الراتب الأساسي)
  overtime_multiplier numeric(3,2) default 1.50,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Seed default policy
insert into public.attendance_policy (name, is_default)
values ('السياسة الافتراضية', true);

create trigger trg_attendance_policy_updated_at
  before update on public.attendance_policy
  for each row execute function public.set_updated_at();

-- Add policy_id to users
alter table public.users
  add column attendance_policy_id uuid references public.attendance_policy(id);

-- Default all existing users to the default policy
update public.users
set attendance_policy_id = (select id from public.attendance_policy where is_default limit 1)
where attendance_policy_id is null;

-- =====================================================
-- 3. WORK SCHEDULES (per user or default)
-- =====================================================
create table public.work_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  day_of_week int check (day_of_week between 0 and 6), -- 0 = Sunday
  scheduled_in time,
  scheduled_out time,
  is_day_off boolean default false,
  created_at timestamptz default now()
);

create index on work_schedules (user_id, day_of_week);

-- =====================================================
-- 4. ATTENDANCE
-- =====================================================
create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  date date not null,
  scheduled_in time,
  scheduled_out time,
  -- when actually clocked in/out (via shift open/close)
  actual_in timestamptz,
  actual_out timestamptz,
  -- derived
  late_minutes integer default 0,
  overtime_minutes integer default 0,
  work_minutes integer default 0,
  status attendance_status default 'present',
  notes text,
  shift_id uuid references public.shifts(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique(user_id, date)
);

create index on attendance (user_id, date desc);
create index on attendance (status);
create index on attendance (date);

create trigger trg_attendance_updated_at
  before update on public.attendance
  for each row execute function public.set_updated_at();

-- =====================================================
-- 5. LOANS
-- =====================================================
create table public.loans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id),
  amount numeric(10,2) not null check (amount > 0),
  monthly_deduction numeric(10,2) not null check (monthly_deduction > 0),
  remaining numeric(10,2) not null, -- المبلغ المتبقي للخصم
  total_paid numeric(10,2) default 0,
  reason text,
  status loan_status default 'pending',
  requested_at timestamptz default now(),
  approved_by uuid references public.users(id),
  approved_at timestamptz,
  completed_at timestamptz,
  notes text
);

create index on loans (user_id);
create index on loans (status);

-- =====================================================
-- 6. PAYROLLS
-- =====================================================
create table public.payrolls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id),
  month integer not null check (month between 1 and 12),
  year integer not null,
  -- computed
  base_salary numeric(10,2) default 0,
  total_commission numeric(10,2) default 0,
  total_overtime numeric(10,2) default 0,
  total_bonuses numeric(10,2) default 0,
  total_deductions numeric(10,2) default 0,  -- late + absent
  total_loan_payments numeric(10,2) default 0, -- loan deductions
  gross_salary numeric(10,2) default 0, -- قبل الخصومات
  net_salary numeric(10,2) default 0, -- بعد الخصومات
  -- meta
  working_days integer default 0,
  present_days integer default 0,
  late_count integer default 0,
  absent_count integer default 0,
  leave_days integer default 0,
  total_sales numeric(10,2) default 0,
  -- status
  status payroll_status default 'draft',
  generated_at timestamptz default now(),
  approved_by uuid references public.users(id),
  approved_at timestamptz,
  paid_at timestamptz,
  notes text,
  unique(user_id, month, year)
);

create index on payrolls (user_id, year desc, month desc);
create index on payrolls (status);

create table public.payroll_items (
  id uuid primary key default gen_random_uuid(),
  payroll_id uuid not null references public.payrolls(id) on delete cascade,
  type payroll_item_type not null,
  amount numeric(10,2) not null,
  description text,
  reference_id uuid, -- e.g. attendance id or loan id
  created_at timestamptz default now()
);

create index on payroll_items (payroll_id);

-- =====================================================
-- 7. RLS
-- =====================================================
alter table public.attendance_policy enable row level security;
alter table public.work_schedules enable row level security;
alter table public.attendance enable row level security;
alter table public.loans enable row level security;
alter table public.payrolls enable row level security;
alter table public.payroll_items enable row level security;

-- POLICIES

-- attendance_policy: admin manages, everyone reads
create policy "policy_read" on public.attendance_policy
  for select to authenticated using (true);

create policy "policy_admin_write" on public.attendance_policy
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- work_schedules: admin manages, self reads
create policy "schedule_read" on public.work_schedules
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "schedule_admin_write" on public.work_schedules
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- attendance: own or admin
create policy "att_read_own_or_admin" on public.attendance
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "att_admin_write" on public.attendance
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Allow self insert via shift open trigger
create policy "att_self_insert" on public.attendance
  for insert to authenticated
  with check (user_id = auth.uid());

-- loans: own reads, admin manages
create policy "loans_read_own_or_admin" on public.loans
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "loans_self_request" on public.loans
  for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending');

create policy "loans_admin_write" on public.loans
  for update to authenticated
  using (public.is_admin());

-- payrolls: own reads (limited), admin full
create policy "payroll_read_own_or_admin" on public.payrolls
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "payroll_admin_write" on public.payrolls
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "payroll_items_read" on public.payroll_items
  for select to authenticated
  using (
    exists (select 1 from public.payrolls p where p.id = payroll_id and (p.user_id = auth.uid() or public.is_admin()))
  );

create policy "payroll_items_admin_write" on public.payroll_items
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- =====================================================
-- 8. FUNCTIONS
-- =====================================================

-- Record attendance from shift open
create or replace function public.record_clock_in(
  p_user_id uuid,
  p_shift_id uuid,
  p_actual_in timestamptz default now()
)
returns public.attendance
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attendance public.attendance;
  v_date date := p_actual_in::date;
  v_day_of_week int := extract(dow from p_actual_in)::int;
  v_scheduled_in time;
  v_scheduled_out time;
  v_is_day_off boolean;
  v_policy public.attendance_policy;
  v_late_minutes integer := 0;
  v_status attendance_status;
  v_grace integer;
begin
  -- Get user's policy
  select ap.* into v_policy
  from public.attendance_policy ap
  join public.users u on u.attendance_policy_id = ap.id
  where u.id = p_user_id;

  if v_policy.id is null then
    select * into v_policy from public.attendance_policy where is_default limit 1;
  end if;

  -- Get today's schedule
  select scheduled_in, scheduled_out, is_day_off
    into v_scheduled_in, v_scheduled_out, v_is_day_off
  from public.work_schedules
  where user_id = p_user_id and day_of_week = v_day_of_week;

  -- Default schedule: 9 AM - 6 PM
  if v_scheduled_in is null and not coalesce(v_is_day_off, false) then
    v_scheduled_in := '09:00:00';
    v_scheduled_out := '18:00:00';
  end if;

  v_grace := coalesce(v_policy.grace_minutes, 15);

  -- Compute late minutes (ignore grace)
  if v_scheduled_in is not null and not v_is_day_off then
    v_late_minutes := greatest(0,
      extract(epoch from (p_actual_in::time - v_scheduled_in))::int / 60 - v_grace
    );
  end if;

  -- Determine status
  if v_is_day_off then
    v_status := 'day_off';
  elsif v_late_minutes > 0 then
    v_status := 'late';
  else
    v_status := 'present';
  end if;

  -- Upsert attendance
  insert into public.attendance(
    user_id, date, scheduled_in, scheduled_out,
    actual_in, late_minutes, status, shift_id
  ) values (
    p_user_id, v_date, v_scheduled_in, v_scheduled_out,
    p_actual_in, v_late_minutes, v_status, p_shift_id
  )
  on conflict (user_id, date) do update set
    actual_in = excluded.actual_in,
    late_minutes = excluded.late_minutes,
    status = excluded.status,
    shift_id = excluded.shift_id,
    updated_at = now()
  returning * into v_attendance;

  return v_attendance;
end;
$$;

-- Record clock out from shift close
create or replace function public.record_clock_out(
  p_user_id uuid,
  p_actual_out timestamptz default now()
)
returns public.attendance
language plpgsql
security definer
set search_path = public
as $$
declare
  v_attendance public.attendance;
  v_policy public.attendance_policy;
  v_work_hours numeric(4,2);
  v_overtime_minutes integer := 0;
  v_work_minutes integer := 0;
begin
  select * into v_attendance
  from public.attendance
  where user_id = p_user_id and date = p_actual_out::date
  for update;

  if v_attendance.id is null then
    return null;
  end if;

  select ap.* into v_policy
  from public.attendance_policy ap
  join public.users u on u.attendance_policy_id = ap.id
  where u.id = p_user_id;

  if v_policy.id is null then
    select * into v_policy from public.attendance_policy where is_default limit 1;
  end if;

  v_work_hours := coalesce(v_policy.work_hours_per_day, 8);

  -- Compute work duration
  if v_attendance.actual_in is not null then
    v_work_minutes := extract(epoch from (p_actual_out - v_attendance.actual_in))::int / 60;

    -- Overtime if worked more than schedule
    if v_attendance.scheduled_out is not null then
      v_overtime_minutes := greatest(0,
        extract(epoch from (p_actual_out::time - v_attendance.scheduled_out))::int / 60
      );
    end if;
  end if;

  update public.attendance set
    actual_out = p_actual_out,
    overtime_minutes = v_overtime_minutes,
    work_minutes = v_work_minutes,
    updated_at = now()
  where id = v_attendance.id
  returning * into v_attendance;

  return v_attendance;
end;
$$;

-- Request a loan
create or replace function public.request_loan(
  p_user_id uuid,
  p_amount numeric,
  p_monthly_deduction numeric,
  p_reason text default null
)
returns public.loans
language plpgsql
security definer
set search_path = public
as $$
declare
  v_loan public.loans;
  v_active_total numeric;
  v_max_outstanding numeric;
begin
  -- Validate
  if p_amount <= 0 or p_monthly_deduction <= 0 then
    raise exception 'INVALID_AMOUNT';
  end if;

  if p_monthly_deduction > p_amount then
    raise exception 'DEDUCTION_EXCEEDS_AMOUNT';
  end if;

  -- Check active outstanding balance
  select coalesce(sum(remaining), 0) into v_active_total
  from public.loans
  where user_id = p_user_id and status = 'active';

  -- Max outstanding = 2 months of base salary (configurable)
  v_max_outstanding := coalesce(
    (select (value #>> '{}')::numeric from public.system_config where key = 'max_loan_outstanding'),
    6000
  );

  if v_active_total + p_amount > v_max_outstanding then
    raise exception 'LOAN_LIMIT_EXCEEDED: current=%, requested=%, max=%', v_active_total, p_amount, v_max_outstanding;
  end if;

  insert into public.loans(user_id, amount, monthly_deduction, remaining, reason, status)
  values (p_user_id, p_amount, p_monthly_deduction, p_amount, p_reason, 'pending')
  returning * into v_loan;

  return v_loan;
end;
$$;

-- Approve a loan
create or replace function public.approve_loan(
  p_loan_id uuid,
  p_approved_by uuid,
  p_notes text default null
)
returns public.loans
language plpgsql
security definer
set search_path = public
as $$
declare
  v_loan public.loans;
begin
  select * into v_loan from public.loans where id = p_loan_id for update;
  if v_loan.id is null then raise exception 'LOAN_NOT_FOUND'; end if;
  if v_loan.status != 'pending' then raise exception 'LOAN_NOT_PENDING'; end if;

  update public.loans set
    status = 'active',
    approved_by = p_approved_by,
    approved_at = now(),
    notes = coalesce(p_notes, notes)
  where id = p_loan_id
  returning * into v_loan;

  return v_loan;
end;
$$;

-- Generate payroll for a user/month (creates a draft)
create or replace function public.generate_payroll(
  p_user_id uuid,
  p_month integer,
  p_year integer
)
returns public.payrolls
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payroll public.payrolls;
  v_user public.users;
  v_policy public.attendance_policy;
  v_period_start date := make_date(p_year, p_month, 1);
  v_period_end date := (v_period_start + interval '1 month - 1 day')::date;

  -- Aggregations
  v_working_days integer := 0;
  v_present_days integer := 0;
  v_late_count integer := 0;
  v_absent_count integer := 0;
  v_leave_days integer := 0;
  v_late_minutes_total integer := 0;
  v_overtime_minutes_total integer := 0;
  v_total_sales numeric(10,2) := 0;

  -- Money
  v_base_salary numeric(10,2) := 0;
  v_total_commission numeric(10,2) := 0;
  v_total_overtime numeric(10,2) := 0;
  v_total_bonuses numeric(10,2) := 0;
  v_total_deductions numeric(10,2) := 0;
  v_total_loan_payments numeric(10,2) := 0;
  v_gross numeric(10,2) := 0;
  v_net numeric(10,2) := 0;

  v_hourly_rate numeric(10,2);
  v_late_streak_threshold integer;
  v_late_streak_penalty_days numeric(3,2);
  v_absent_multiplier numeric(3,2);
  v_overtime_multiplier numeric(3,2);
begin
  -- Validate inputs
  if p_month < 1 or p_month > 12 then raise exception 'INVALID_MONTH'; end if;

  -- Check if payroll already exists
  select * into v_payroll
  from public.payrolls
  where user_id = p_user_id and month = p_month and year = p_year;

  if v_payroll.id is not null and v_payroll.status != 'draft' then
    raise exception 'PAYROLL_ALREADY_%', v_payroll.status;
  end if;

  -- Get user
  select * into v_user from public.users where id = p_user_id;
  if v_user.id is null then raise exception 'USER_NOT_FOUND'; end if;

  -- Get policy
  select ap.* into v_policy
  from public.attendance_policy ap
  where ap.id = v_user.attendance_policy_id or ap.is_default
  order by ap.is_default asc
  limit 1;

  -- Aggregate attendance
  select
    count(*) filter (where status in ('present','late','leave','sick_leave','day_off')),
    count(*) filter (where status = 'present'),
    count(*) filter (where status = 'late'),
    count(*) filter (where status in ('absent','absent_without_permission')),
    count(*) filter (where status in ('leave','sick_leave')),
    coalesce(sum(late_minutes), 0),
    coalesce(sum(overtime_minutes), 0)
  into v_working_days, v_present_days, v_late_count, v_absent_count, v_leave_days, v_late_minutes_total, v_overtime_minutes_total
  from public.attendance
  where user_id = p_user_id
    and date between v_period_start and v_period_end;

  -- Aggregate sales for commission
  select coalesce(sum(total - change_due), 0) into v_total_sales
  from public.sales
  where user_id = p_user_id
    and status in ('completed', 'partially_returned')
    and created_at >= v_period_start
    and created_at < (v_period_start + interval '1 month');

  -- Compute base salary
  v_base_salary := v_user.base_salary;

  -- Commission
  v_total_commission := v_total_sales * (v_user.commission_rate / 100.0);

  -- Overtime
  v_hourly_rate := v_base_salary / 30.0 / coalesce(v_policy.work_hours_per_day, 8);
  v_overtime_multiplier := coalesce(v_policy.overtime_multiplier, 1.5);
  v_total_overtime := round(v_overtime_minutes_total / 60.0 * v_hourly_rate * v_overtime_multiplier, 2);

  -- Deductions
  v_late_streak_threshold := coalesce(v_policy.max_late_count_for_streak, 3);
  v_late_streak_penalty_days := coalesce(v_policy.late_streak_deduction_days, 1);
  v_absent_multiplier := coalesce(v_policy.absent_deduction_multiplier, 2);

  -- Late minutes deduction: convert to hours * late_deduction_per_hour
  v_total_deductions := v_total_deductions +
    round(v_late_minutes_total / 60.0 * coalesce(v_policy.late_deduction_per_hour, 10), 2);

  -- Late streak penalty
  if v_late_count >= v_late_streak_threshold then
    v_total_deductions := v_total_deductions +
      (v_base_salary / 30.0) * v_late_streak_penalty_days;
  end if;

  -- Absent deduction
  v_total_deductions := v_total_deductions +
    (v_base_salary / 30.0) * v_absent_count * v_absent_multiplier;

  -- Active loans → auto-deduct
  select coalesce(sum(least(monthly_deduction, remaining)), 0)
    into v_total_loan_payments
  from public.loans
  where user_id = p_user_id and status = 'active';

  -- Compute gross/net
  v_gross := v_base_salary + v_total_commission + v_total_overtime + v_total_bonuses;
  v_net := v_gross - v_total_deductions - v_total_loan_payments;

  -- Insert/Update payroll
  if v_payroll.id is null then
    insert into public.payrolls(
      user_id, month, year,
      base_salary, total_commission, total_overtime, total_bonuses,
      total_deductions, total_loan_payments, gross_salary, net_salary,
      working_days, present_days, late_count, absent_count, leave_days, total_sales,
      status
    ) values (
      p_user_id, p_month, p_year,
      v_base_salary, v_total_commission, v_total_overtime, v_total_bonuses,
      v_total_deductions, v_total_loan_payments, v_gross, v_net,
      v_working_days, v_present_days, v_late_count, v_absent_count, v_leave_days, v_total_sales,
      'draft'
    )
    returning * into v_payroll;
  else
    update public.payrolls set
      base_salary = v_base_salary,
      total_commission = v_total_commission,
      total_overtime = v_total_overtime,
      total_bonuses = v_total_bonuses,
      total_deductions = v_total_deductions,
      total_loan_payments = v_total_loan_payments,
      gross_salary = v_gross,
      net_salary = v_net,
      working_days = v_working_days,
      present_days = v_present_days,
      late_count = v_late_count,
      absent_count = v_absent_count,
      leave_days = v_leave_days,
      total_sales = v_total_sales,
      generated_at = now(),
      status = 'draft'
    where id = v_payroll.id
    returning * into v_payroll;
  end if;

  -- Delete old items
  delete from public.payroll_items where payroll_id = v_payroll.id;

  -- Insert payroll items
  insert into public.payroll_items(payroll_id, type, amount, description) values
    (v_payroll.id, 'base_salary', v_base_salary, 'الراتب الأساسي'),
    (v_payroll.id, 'commission', v_total_commission, format('عمولة %% على %% مبيعات', v_user.commission_rate, v_total_sales)),
    (v_payroll.id, 'overtime', v_total_overtime, format('%% ساعة إضافية', v_overtime_minutes_total / 60.0));

  if v_late_minutes_total > 0 then
    insert into public.payroll_items(payroll_id, type, amount, description) values
      (v_payroll.id, 'late_deduction', -round(v_late_minutes_total / 60.0 * coalesce(v_policy.late_deduction_per_hour, 10), 2),
        format('تأخير %% دقيقة', v_late_minutes_total));
  end if;

  if v_late_count >= v_late_streak_threshold then
    insert into public.payroll_items(payroll_id, type, amount, description) values
      (v_payroll.id, 'other_deduction', -(v_base_salary / 30.0) * v_late_streak_penalty_days,
        format('خصم %% تأخيرات في الشهر', v_late_count));
  end if;

  if v_absent_count > 0 then
    insert into public.payroll_items(payroll_id, type, amount, description) values
      (v_payroll.id, 'absent_deduction', -(v_base_salary / 30.0) * v_absent_count * v_absent_multiplier,
        format('%% أيام غياب', v_absent_count));
  end if;

  if v_total_loan_payments > 0 then
    insert into public.payroll_items(payroll_id, type, amount, description) values
      (v_payroll.id, 'loan_payment', -v_total_loan_payments, 'سلف شهرية');
  end if;

  return v_payroll;
end;
$$;

-- Approve + pay payroll
create or replace function public.approve_payroll(
  p_payroll_id uuid,
  p_approved_by uuid
)
returns public.payrolls
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payroll public.payrolls;
  v_loan public.loans;
begin
  select * into v_payroll from public.payrolls where id = p_payroll_id for update;
  if v_payroll.id is null then raise exception 'PAYROLL_NOT_FOUND'; end if;
  if v_payroll.status != 'draft' then raise exception 'PAYROLL_NOT_DRAFT'; end if;

  -- Deduct from active loans
  for v_loan in
    select * from public.loans
    where user_id = v_payroll.user_id and status = 'active'
  loop
    update public.loans set
      remaining = greatest(0, remaining - least(monthly_deduction, remaining)),
      total_paid = total_paid + least(monthly_deduction, remaining)
    where id = v_loan.id;

    update public.loans set
      status = 'paid', completed_at = now()
    where id = v_loan.id and remaining = 0;
  end loop;

  update public.payrolls set
    status = 'approved',
    approved_by = p_approved_by,
    approved_at = now()
  where id = p_payroll_id
  returning * into v_payroll;

  return v_payroll;
end;
$$;

create or replace function public.mark_payroll_paid(
  p_payroll_id uuid
)
returns public.payrolls
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payroll public.payrolls;
begin
  select * into v_payroll from public.payrolls where id = p_payroll_id for update;
  if v_payroll.status != 'approved' then raise exception 'PAYROLL_NOT_APPROVED'; end if;

  update public.payrolls set status = 'paid', paid_at = now()
  where id = p_payroll_id
  returning * into v_payroll;

  return v_payroll;
end;
$$;

-- =====================================================
-- 9. GRANT EXECUTE
-- =====================================================
grant execute on function public.record_clock_in(uuid, uuid, timestamptz) to authenticated;
grant execute on function public.record_clock_out(uuid, timestamptz) to authenticated;
grant execute on function public.request_loan(uuid, numeric, numeric, text) to authenticated;
grant execute on function public.approve_loan(uuid, uuid, text) to authenticated;
grant execute on function public.generate_payroll(uuid, integer, integer) to authenticated;
grant execute on function public.approve_payroll(uuid, uuid) to authenticated;
grant execute on function public.mark_payroll_paid(uuid) to authenticated;

-- =====================================================
-- 10. TRIGGERS - auto-update loans when status changes
-- =====================================================
create trigger trg_loans_audit
  after insert or update on public.loans
  for each row execute function public.audit_trigger();

create trigger trg_payrolls_audit
  after insert or update on public.payrolls
  for each row execute function public.audit_trigger();

create trigger trg_attendance_audit
  after insert or update on public.attendance
  for each row execute function public.audit_trigger();

-- =====================================================
-- 11. SYSTEM CONFIG defaults
-- =====================================================
insert into public.system_config (key, value) values
  ('max_loan_outstanding', '6000'::jsonb)
on conflict (key) do nothing;