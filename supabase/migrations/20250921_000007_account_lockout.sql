-- =====================================================
-- Migration 000007: Account lockout for failed logins
-- =====================================================
-- Adds last_failed_login_at, ensures schema supports
-- brute-force protection on a per-account basis.
-- =====================================================

alter table public.users
  add column if not exists last_failed_login_at timestamptz;

-- =====================================================
-- Reset failed_login_count and locked_until when last_login_at updates
-- (handled in app layer; this trigger is a safety net)
-- =====================================================

create or replace function public.reset_failed_login()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.last_login_at is distinct from old.last_login_at then
    new.failed_login_count := 0;
    new.locked_until := null;
    new.last_failed_login_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_reset_failed_login on public.users;
create trigger trg_reset_failed_login
  before update on public.users
  for each row execute function public.reset_failed_login();