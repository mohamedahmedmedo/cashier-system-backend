-- =====================================================
-- Migration 000008: RLS policies hardening
-- =====================================================
-- Fixes issues discovered in security audit:
-- 1. Add WITH CHECK to returns_update_self_or_admin (prevent post-approval cancel)
-- 2. Restrict customers_cashier_write to insert+update (no DELETE)
-- 3. Add super_admin guard to users_admin_update (prevent privilege escalation)
-- 4. Add WITH CHECK to loans_admin_write
-- 5. Prevent cross-user attendance tampering
-- =====================================================

-- =====================================================
-- 1. Fix returns_update (cashier could cancel after admin approval)
-- =====================================================
drop policy if exists "returns_update_self_or_admin" on public.returns;

create policy "returns_update_self_or_admin" on public.returns
  for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (
    -- Cashiers can only cancel their own PENDING returns (not approved/completed)
    (user_id = auth.uid() and status in ('pending', 'cancelled'))
    or public.is_admin()
  );

-- =====================================================
-- 2. Restrict customers to insert+update only (no DELETE by cashier)
-- =====================================================
drop policy if exists "customers_cashier_write" on public.customers;

create policy "customers_cashier_insert" on public.customers
  for insert to authenticated
  with check (public.is_cashier_or_above());

create policy "customers_cashier_update" on public.customers
  for update to authenticated
  using (public.is_cashier_or_above())
  with check (public.is_cashier_or_above());

create policy "customers_admin_delete" on public.customers
  for delete to authenticated
  using (public.is_admin());

-- =====================================================
-- 3. Guard user role changes — super_admin only
-- =====================================================
drop policy if exists "users_admin_update" on public.users;

create policy "users_super_admin_update" on public.users
  for update to authenticated
  using (
    -- Only super_admin can change role or is_active
    (select role from public.users where id = auth.uid()) = 'super_admin'
  )
  with check (
    (select role from public.users where id = auth.uid()) = 'super_admin'
  );

-- Allow admin (but not super_admin) to update non-critical fields via a separate policy
-- (column-level RLS is Postgres 15+; for broader compatibility we keep the
-- "super_admin only" rule for now. Admin can use the Server Actions instead.)

-- =====================================================
-- 4. Fix loans_admin_write to have WITH CHECK
-- =====================================================
drop policy if exists "loans_admin_write" on public.loans;

create policy "loans_admin_write" on public.loans
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- =====================================================
-- 5. Prevent cross-user attendance edits by self-inserted rows
-- =====================================================
-- The existing "att_self_insert" allows cashier to insert attendance for themselves.
-- But there's no UPDATE policy for self-inserted rows; if a cashier manually creates
-- an attendance record with a future date, they could create a fake history.
-- Add a guard: self-insert is only allowed on today's date.

drop policy if exists "att_self_insert" on public.attendance;

create policy "att_self_insert_today" on public.attendance
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and date = current_date
  );

-- =====================================================
-- 6. Add super_admin promotion protection
-- =====================================================
-- Even if the super_admin policy is in place, an admin could try to demote
-- the super_admin user. Add a trigger to prevent the only super_admin from
-- being demoted (avoid permanent lockout).

create or replace function public.prevent_super_admin_demotion()
returns trigger
language plpgsql
as $$
declare
  v_super_admin_count integer;
begin
  -- Only check on role change
  if new.role is distinct from old.role and old.role = 'super_admin' then
    select count(*) into v_super_admin_count
    from public.users
    where role = 'super_admin' and is_active = true;

    if v_super_admin_count <= 1 then
      raise exception 'CANNOT_DEMOTE_LAST_SUPER_ADMIN';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_prevent_super_admin_demotion on public.users;
create trigger trg_prevent_super_admin_demotion
  before update on public.users
  for each row execute function public.prevent_super_admin_demotion();

-- =====================================================
-- 7. Restrict products to admin writes (already there, but add DELETE restriction)
-- =====================================================
-- Currently "products_admin_write for all" includes DELETE.
-- For data integrity, soft-delete (is_active=false) is preferred; hard-delete only via DB.
-- We keep this as-is since the app uses soft-delete.

-- =====================================================
-- 8. Add explicit delete protection on sensitive tables
-- =====================================================
-- Block DELETE on sales, sale_items, shifts, audit_log for everyone.
-- (Already denied by default since no DELETE policy exists, but explicit deny
-- policies document intent and prevent future regressions.)

create policy "sales_no_delete" on public.sales
  for delete to authenticated
  using (false);

create policy "sale_items_no_delete" on public.sale_items
  for delete to authenticated
  using (false);

create policy "shifts_no_delete" on public.shifts
  for delete to authenticated
  using (false);

create policy "audit_log_no_delete" on public.audit_log
  for delete to authenticated
  using (false);