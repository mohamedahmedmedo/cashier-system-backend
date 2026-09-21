-- =====================================================
-- PHASE 5 MIGRATION
-- Audit Log Hash Chain + Push Subscriptions
-- =====================================================

-- =====================================================
-- 1. ADD HASH COLUMNS TO audit_log
-- =====================================================
alter table public.audit_log
  add column if not exists prev_hash text,
  add column if not exists row_hash text,
  add column if not exists hash_algo text default 'sha256';

create index if not exists idx_audit_log_created on public.audit_log (created_at, id);

-- =====================================================
-- 2. HASH CHAIN TRIGGER
-- Each new audit log row computes its hash from:
--   - prev_hash (the hash of the previous row)
--   - canonical JSON of (action, table_name, record_id, new_data, user_id, created_at)
-- =====================================================
create or replace function public.compute_audit_row_hash()
returns trigger
language plpgsql
as $$
declare
  v_prev_hash text;
  v_payload text;
  v_hash text;
begin
  -- Get previous hash (most recent row by created_at)
  select row_hash into v_prev_hash
  from public.audit_log
  where id <> new.id
  order by created_at desc, id desc
  limit 1;

  if v_prev_hash is null then
    v_prev_hash := 'genesis';
  end if;

  -- Build canonical payload (deterministic JSON)
  v_payload := jsonb_build_object(
    'id', new.id,
    'user_id', new.user_id,
    'action', new.action,
    'table_name', new.table_name,
    'record_id', new.record_id,
    'old_data', new.old_data,
    'new_data', new.new_data,
    'created_at', new.created_at,
    'prev_hash', v_prev_hash
  )::text;

  -- SHA-256 hash using pgcrypto
  v_hash := encode(digest(v_payload, 'sha256'), 'hex');

  new.prev_hash := v_prev_hash;
  new.row_hash := v_hash;
  new.hash_algo := 'sha256';

  return new;
end;
$$;

drop trigger if exists trg_audit_log_hash on public.audit_log;
create trigger trg_audit_log_hash
  before insert on public.audit_log
  for each row execute function public.compute_audit_row_hash();

-- =====================================================
-- 3. VERIFY CHAIN FUNCTION
-- Walks the audit log chronologically and verifies each row's hash.
-- Returns the first broken row id (or NULL if all valid).
-- =====================================================
create or replace function public.verify_audit_chain(
  p_from_date timestamptz default now() - interval '7 days',
  p_to_date timestamptz default now(),
  out total_rows int,
  out valid_rows int,
  out first_broken_id uuid,
  out first_broken_at timestamptz,
  out errors jsonb
)
language plpgsql
stable
as $$
declare
  r record;
  v_prev text := 'genesis';
  v_payload text;
  v_expected text;
  v_broken_count int := 0;
  v_errs jsonb := '[]'::jsonb;
begin
  total_rows := 0;
  valid_rows := 0;
  first_broken_id := null;
  first_broken_at := null;

  for r in
    select id, user_id, action, table_name, record_id, old_data, new_data, created_at, prev_hash, row_hash
    from public.audit_log
    where created_at between p_from_date and p_to_date
    order by created_at asc, id asc
  loop
    total_rows := total_rows + 1;

    -- Verify prev_hash matches
    if r.prev_hash is distinct from v_prev then
      v_broken_count := v_broken_count + 1;
      if first_broken_id is null then
        first_broken_id := r.id;
        first_broken_at := r.created_at;
      end if;
      v_errs := v_errs || jsonb_build_object(
        'id', r.id,
        'reason', 'prev_hash mismatch',
        'expected', v_prev,
        'actual', r.prev_hash
      );
      continue;
    end if;

    -- Recompute hash
    v_payload := jsonb_build_object(
      'id', r.id,
      'user_id', r.user_id,
      'action', r.action,
      'table_name', r.table_name,
      'record_id', r.record_id,
      'old_data', r.old_data,
      'new_data', r.new_data,
      'created_at', r.created_at,
      'prev_hash', v_prev
    )::text;

    v_expected := encode(digest(v_payload, 'sha256'), 'hex');

    if v_expected <> r.row_hash then
      v_broken_count := v_broken_count + 1;
      if first_broken_id is null then
        first_broken_id := r.id;
        first_broken_at := r.created_at;
      end if;
      v_errs := v_errs || jsonb_build_object(
        'id', r.id,
        'reason', 'row_hash mismatch',
        'expected', v_expected,
        'actual', r.row_hash
      );
      continue;
    end if;

    valid_rows := valid_rows + 1;
    v_prev := r.row_hash;
  end loop;

  errors := v_errs;
end;
$$;

grant execute on function public.verify_audit_chain(timestamptz, timestamptz) to authenticated;

-- =====================================================
-- 4. PUSH SUBSCRIPTIONS
-- =====================================================
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  user_agent text,
  is_active boolean default true,
  created_at timestamptz default now(),
  last_used_at timestamptz
);

create unique index on push_subscriptions (endpoint);

alter table public.push_subscriptions enable row level security;

create policy "push_subs_own_or_admin" on public.push_subscriptions
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "push_subs_self_write" on public.push_subscriptions
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant all on public.push_subscriptions to service_role;

-- =====================================================
-- 5. NOTIFICATION PREFERENCES
-- =====================================================
create table public.notification_preferences (
  user_id uuid primary key references public.users(id) on delete cascade,
  push_enabled boolean default true,
  sale_notifications boolean default true,
  return_notifications boolean default true,
  shift_notifications boolean default true,
  low_stock_notifications boolean default true,
  cash_variance_notifications boolean default true,
  quiet_hours_start time,
  quiet_hours_end time,
  updated_at timestamptz default now()
);

alter table public.notification_preferences enable row level security;

create policy "notif_prefs_own" on public.notification_preferences
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create trigger trg_notif_prefs_updated
  before update on public.notification_preferences
  for each row execute function public.set_updated_at();

-- =====================================================
-- 6. SYSTEM CONFIG for VAPID
-- =====================================================
insert into public.system_config (key, value) values
  ('vapid_public_key', '""'::jsonb),
  ('vapid_private_key', '""'::jsonb),
  ('vapid_subject', '"mailto:admin@example.com"'::jsonb)
on conflict (key) do nothing;