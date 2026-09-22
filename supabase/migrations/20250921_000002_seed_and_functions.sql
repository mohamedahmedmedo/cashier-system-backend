-- =====================================================
-- SEED DATA - Initial admin user + categories + config
-- =====================================================
-- Run AFTER initial_schema migration and after you've
-- created the admin user via Supabase Auth dashboard
-- (Authentication → Users → Add user with email)
-- Then replace the uuid below with the actual user id.

-- =====================================================
-- 1. Categories
-- =====================================================
insert into public.categories (id, name) values
  ('11111111-1111-1111-1111-111111111111', 'تيشيرتات'),
  ('22222222-2222-2222-2222-222222222222', 'بناطيل'),
  ('33333333-3333-3333-3333-333333333333', 'جاكيتات'),
  ('44444444-4444-4444-4444-444444444444', 'أحذية'),
  ('55555555-5555-5555-5555-555555555555', 'إكسسوارات');

-- =====================================================
-- 2. System config defaults
-- =====================================================
insert into public.system_config (key, value) values
  ('shop_name', '"محل الملابس"'::jsonb),
  ('currency', '"EGP"'::jsonb),
  ('tax_rate', '0'::jsonb),
  ('low_stock_threshold', '3'::jsonb),
  ('max_cash_variance_alert', '50'::jsonb),
  ('invoice_prefix', '"INV-"'::jsonb),
  ('return_window_days', '14'::jsonb),
  ('telegram_enabled', 'false'::jsonb)
on conflict (key) do nothing;

-- =====================================================
-- 3. Trigger to create user profile on auth.users insert
-- =====================================================
-- This auto-creates a row in public.users when someone
-- is added to auth.users (so we don't manually sync)

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, username, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    coalesce((new.raw_user_meta_data->>'role')::user_role, 'cashier')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Drop existing trigger if it exists
drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =====================================================
-- 4. Function to generate sequential invoice numbers
-- =====================================================
create or replace function public.next_invoice_number()
returns text
language plpgsql
as $$
declare
  v_prefix text;
  v_count integer;
begin
  select value #>> '{}' into v_prefix
  from public.system_config where key = 'invoice_prefix';

  if v_prefix is null then
    v_prefix := 'INV-';
  end if;

  select count(*) + 1 into v_count from public.sales;

  return v_prefix || lpad(v_count::text, 6, '0');
end;
$$;

-- =====================================================
-- 5. Function to atomically open a shift
-- =====================================================
create or replace function public.open_shift(
  p_user_id uuid,
  p_device_id text,
  p_opening_cash numeric
)
returns public.shifts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shift public.shifts;
begin
  -- check no other open shift for this user
  if exists (
    select 1 from public.shifts where user_id = p_user_id and status = 'open'
  ) then
    raise exception 'USER_ALREADY_HAS_OPEN_SHIFT';
  end if;

  insert into public.shifts(user_id, device_id, opening_cash)
  values (p_user_id, p_device_id, p_opening_cash)
  returning * into v_shift;

  return v_shift;
end;
$$;

-- =====================================================
-- 6. Function to close a shift atomically
-- =====================================================
create or replace function public.close_shift(
  p_shift_id uuid,
  p_closing_cash_actual numeric,
  p_notes text default null
)
returns public.shifts
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shift public.shifts;
  v_expected numeric(10,2);
begin
  -- lock the shift row
  select * into v_shift from public.shifts where id = p_shift_id for update;

  if v_shift.id is null then
    raise exception 'SHIFT_NOT_FOUND';
  end if;

  if v_shift.status <> 'open' then
    raise exception 'SHIFT_ALREADY_CLOSED';
  end if;

  -- recompute totals from sales to prevent tampering
  select
    coalesce(sum(case when s.status in ('completed','partially_returned') then s.total - s.change_due else 0 end), 0)
    into v_expected
  from public.sales s
  where s.shift_id = p_shift_id;

  v_expected := v_shift.opening_cash + v_expected - v_shift.total_cash_out;

  update public.shifts set
    closed_at = now(),
    closing_cash_expected = v_expected,
    closing_cash_actual = p_closing_cash_actual,
    closing_cash_difference = p_closing_cash_actual - v_expected,
    status = 'closed',
    notes = coalesce(p_notes, notes),
    total_sales = (
      select coalesce(sum(total - change_due), 0)
      from public.sales
      where shift_id = p_shift_id and status in ('completed','partially_returned')
    )
  where id = p_shift_id
  returning * into v_shift;

  return v_shift;
end;
$$;

-- =====================================================
-- 7. Function to atomically create a sale
-- =====================================================
create or replace function public.create_sale(
  p_shift_id uuid,
  p_user_id uuid,
  p_customer_id uuid,
  p_items jsonb, -- [{product_id, quantity, unit_price, discount}]
  p_paid numeric,
  p_payment_method payment_method default 'cash',
  p_discount numeric default 0,
  p_tax numeric default 0,
  p_idempotency_key text default null
)
returns public.sales
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sale public.sales;
  v_subtotal numeric(10,2) := 0;
  v_invoice text;
  v_item jsonb;
  v_line_total numeric(10,2);
  v_change numeric(10,2);
  v_total numeric(10,2);
begin
  -- idempotency check
  if p_idempotency_key is not null then
    select * into v_sale from public.sales where idempotency_key = p_idempotency_key;
    if v_sale.id is not null then
      return v_sale;
    end if;
  end if;

  -- validate shift is open and belongs to user
  if not exists (
    select 1 from public.shifts where id = p_shift_id and user_id = p_user_id and status = 'open'
  ) then
    raise exception 'NO_OPEN_SHIFT_FOR_USER';
  end if;

  -- generate invoice number
  v_invoice := public.next_invoice_number();

  -- compute subtotal from items
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_line_total := (v_item->>'quantity')::int * (v_item->>'unit_price')::numeric - coalesce((v_item->>'discount')::numeric, 0);
    v_subtotal := v_subtotal + v_line_total;
  end loop;

  v_total := v_subtotal - p_discount + p_tax;
  v_change := p_paid - v_total;

  if v_change < 0 then
    raise exception 'INSUFFICIENT_PAYMENT';
  end if;

  -- create sale
  insert into public.sales(
    invoice_number, shift_id, user_id, customer_id,
    subtotal, discount, tax, total, paid, change_due,
    payment_method, idempotency_key
  ) values (
    v_invoice, p_shift_id, p_user_id, p_customer_id,
    v_subtotal, p_discount, p_tax, v_total, p_paid, v_change,
    p_payment_method, p_idempotency_key
  )
  returning * into v_sale;

  -- insert items (triggers will decrement stock)
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    insert into public.sale_items(sale_id, product_id, quantity, unit_price, discount, line_total)
    values (
      v_sale.id,
      (v_item->>'product_id')::uuid,
      (v_item->>'quantity')::int,
      (v_item->>'unit_price')::numeric,
      coalesce((v_item->>'discount')::numeric, 0),
      (v_item->>'quantity')::int * (v_item->>'unit_price')::numeric - coalesce((v_item->>'discount')::numeric, 0)
    );
  end loop;

  -- update customer total_purchases if customer exists
  if p_customer_id is not null then
    update public.customers
      set total_purchases = total_purchases + v_total
      where id = p_customer_id;
  end if;

  return v_sale;
end;
$$;

-- =====================================================
-- 8. Grant execute permissions
-- =====================================================
grant execute on function public.next_invoice_number() to authenticated;
grant execute on function public.open_shift(uuid, text, numeric) to authenticated;
grant execute on function public.close_shift(uuid, numeric, text) to authenticated;
grant execute on function public.create_sale(uuid, uuid, uuid, jsonb, numeric, payment_method, numeric, numeric, text) to authenticated;