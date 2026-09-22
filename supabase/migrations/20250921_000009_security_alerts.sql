-- =====================================================
-- Migration 000009: Suspicious activity alerts
-- =====================================================
-- Detects brute-force login attempts, delete attempts on
-- protected tables, and unusual patterns. Calls a notify
-- function that the application can subscribe to.
-- =====================================================

-- =====================================================
-- 1. Helper function: emit a security alert
-- =====================================================
create or replace function public.emit_security_alert(
  p_alert_type text,
  p_severity text,
  p_message text,
  p_context jsonb default '{}'::jsonb
)
returns void
language plpgsql
as $$
begin
  -- Insert into a security_alerts table that the app polls
  insert into public.security_alerts(alert_type, severity, message, context)
  values (p_alert_type, p_severity, p_message, p_context);

  -- pg_notify so the app can LISTEN in real-time if it wants
  perform pg_notify('security_alert', json_build_object(
    'type', p_alert_type,
    'severity', p_severity,
    'message', p_message,
    'context', p_context,
    'at', extract(epoch from now())
  )::text);
end;
$$;

-- =====================================================
-- 2. Security alerts table
-- =====================================================
create table if not exists public.security_alerts (
  id uuid primary key default gen_random_uuid(),
  alert_type text not null,
  severity text not null check (severity in ('info','warning','critical')),
  message text not null,
  context jsonb default '{}'::jsonb,
  acknowledged boolean default false,
  acknowledged_by uuid references public.users(id),
  acknowledged_at timestamptz,
  created_at timestamptz default now()
);

create index on public.security_alerts (created_at desc);
create index on public.security_alerts (acknowledged);

alter table public.security_alerts enable row level security;

create policy "security_alerts_admin_read" on public.security_alerts
  for select to authenticated using (public.is_admin());

create policy "security_alerts_admin_ack" on public.security_alerts
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- =====================================================
-- 3. Trigger on audit_log: detect suspicious patterns
-- =====================================================
create or replace function public.detect_suspicious_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_recent_failed_logins integer;
  v_recent_delete_attempts integer;
  v_recent_role_changes integer;
  v_alert_msg text;
begin
  -- =====================================================
  -- A. Brute-force detection: auth.login.failed events
  -- =====================================================
  if new.action = 'auth.login.failed' then
    select count(*) into v_recent_failed_logins
    from public.audit_log
    where action = 'auth.login.failed'
      and created_at > now() - interval '5 minutes'
      and ip_address = new.ip_address;

    if v_recent_failed_logins >= 5 then
      v_alert_msg := format('🚨 Brute-force detected: %s failed logins from %s in last 5 min',
        v_recent_failed_logins, coalesce(new.ip_address::text, 'unknown'));

      insert into public.security_alerts(alert_type, severity, message, context)
      values (
        'brute_force',
        'critical',
        v_alert_msg,
        jsonb_build_object(
          'ip_address', new.ip_address,
          'failed_count', v_recent_failed_logins,
          'window_minutes', 5
        )
      );
    end if;
  end if;

  -- =====================================================
  -- B. Tampering attempt: DELETE on protected tables
  -- =====================================================
  if new.action like '%.delete' and new.table_name in ('sales','sale_items','shifts','audit_log','users') then
    v_alert_msg := format('⚠️ DELETE on protected table %s by user %s',
      new.table_name, coalesce(new.user_id::text, 'unknown'));

    insert into public.security_alerts(alert_type, severity, message, context)
    values (
      'protected_table_delete',
      'critical',
      v_alert_msg,
      jsonb_build_object(
        'table_name', new.table_name,
        'user_id', new.user_id,
        'record_id', new.record_id
      )
    );
  end if;

  -- =====================================================
  -- C. Role changes: track privilege escalation attempts
  -- =====================================================
  if new.action = 'users.update' and new.new_data is not null then
    if (new.new_data->>'role') is distinct from (new.old_data->>'role') then
      v_alert_msg := format('🔑 Role change: user %s role %s → %s',
        coalesce(new.record_id::text, 'unknown'),
        coalesce(new.old_data->>'role', '?'),
        coalesce(new.new_data->>'role', '?'));

      insert into public.security_alerts(alert_type, severity, message, context)
      values (
        'role_change',
        'warning',
        v_alert_msg,
        jsonb_build_object(
          'user_id', new.record_id,
          'changed_by', new.user_id,
          'old_role', new.old_data->>'role',
          'new_role', new.new_data->>'role'
        )
      );
    end if;
  end if;

  -- =====================================================
  -- D. Multiple login failures for same user (account targeting)
  -- =====================================================
  if new.action = 'auth.login.failed' and new.user_id is not null then
    select count(*) into v_recent_failed_logins
    from public.audit_log
    where action = 'auth.login.failed'
      and user_id = new.user_id
      and created_at > now() - interval '15 minutes';

    if v_recent_failed_logins >= 3 then
      v_alert_msg := format('🎯 Targeted attack on user account: %s failed attempts in 15 min',
        v_recent_failed_logins);

      insert into public.security_alerts(alert_type, severity, message, context)
      values (
        'account_targeted',
        'warning',
        v_alert_msg,
        jsonb_build_object(
          'user_id', new.user_id,
          'failed_count', v_recent_failed_logins
        )
      );
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_detect_suspicious_activity on public.audit_log;
create trigger trg_detect_suspicious_activity
  after insert on public.audit_log
  for each row execute function public.detect_suspicious_activity();