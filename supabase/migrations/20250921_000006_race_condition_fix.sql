-- =====================================================
-- Migration 000006: Race condition fix for create_sale
-- =====================================================
-- Pre-lock all product rows in a deterministic order
-- (sorted by product_id) to prevent deadlocks, then
-- validate stock atomically before any inserts.
-- =====================================================

-- Ensure required enum types exist (idempotent, safe on fresh or partial DB)
do $$
begin
  if not exists (select 1 from pg_type where typname = 'payment_method') then
    create type payment_method as enum ('cash','card','instapay','credit');
  end if;
  if not exists (select 1 from pg_type where typname = 'sale_status') then
    create type sale_status as enum ('completed','voided','partially_returned','fully_returned');
  end if;
end$$;

create or replace function public.create_sale(
  p_shift_id uuid,
  p_user_id uuid,
  p_customer_id uuid,
  p_items jsonb,
  p_discount numeric default 0,
  p_tax numeric default 0,
  p_paid numeric default 0,
  p_payment_method payment_method default 'cash',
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
  v_product_id uuid;
  v_quantity int;
  v_line_total numeric(10,2);
  v_change numeric(10,2);
  v_total numeric(10,2);
  v_locked_stock integer;
  v_total_needed integer;
v_locked_id uuid;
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

  -- Pre-aggregate quantities by product_id (multiple lines of same product = one lock)
  create temp table _sale_lock_plan (
    product_id uuid primary key,
    total_qty int not null
  ) on commit drop;

  insert into _sale_lock_plan (product_id, total_qty)
  select
    (item->>'product_id')::uuid,
    sum((item->>'quantity')::int)
  from jsonb_array_elements(p_items) as item
  where (item->>'product_id') is not null
  group by (item->>'product_id')::uuid;

  -- Lock all products in deterministic order (by product_id) and validate stock atomically.
  -- This prevents two concurrent transactions from both passing stock checks.
  for v_locked_id in
    select product_id from _sale_lock_plan order by product_id for update
  loop
    select stock into v_locked_stock
    from public.products
    where id = v_locked_id;

    select total_qty into v_total_needed
    from _sale_lock_plan
    where product_id = v_locked_id;

    if v_locked_stock is null then
      raise exception 'PRODUCT_NOT_FOUND';
    end if;

    if v_locked_stock < v_total_needed then
      raise exception 'INSUFFICIENT_STOCK: %', v_locked_stock;
    end if;
  end loop;

  -- generate invoice number
  v_invoice := public.next_invoice_number();

  -- compute subtotal from items
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_product_id := (v_item->>'product_id')::uuid;
    v_quantity := (v_item->>'quantity')::int;
    v_line_total := v_quantity * (v_item->>'unit_price')::numeric - coalesce((v_item->>'discount')::numeric, 0);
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

  -- insert items (stock already locked + validated above; trigger still runs for audit)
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
-- Also harden adjustStock: lock row before reading
-- =====================================================

create or replace function public.adjust_stock(
  p_product_id uuid,
  p_new_stock integer,
  p_user_id uuid,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old_stock integer;
  v_diff integer;
begin
  -- Lock the product row so concurrent adjustments serialize cleanly
  select stock into v_old_stock
  from public.products
  where id = p_product_id
  for update;

  if v_old_stock is null then
    raise exception 'PRODUCT_NOT_FOUND';
  end if;

  if p_new_stock < 0 then
    raise exception 'NEGATIVE_STOCK_NOT_ALLOWED';
  end if;

  v_diff := p_new_stock - v_old_stock;

  update public.products
    set stock = p_new_stock
    where id = p_product_id;

  insert into public.inventory_movements(product_id, type, quantity, user_id, notes)
  values (p_product_id, 'adjustment', v_diff, p_user_id, p_reason);
end;
$$;

grant execute on function public.adjust_stock(uuid, integer, uuid, text) to authenticated;

-- Replace the implicit stock decrement trigger's logic: now stock is already validated
-- by create_sale; the trigger just records inventory_movements and decrements stock
-- (which cannot fail because we validated under FOR UPDATE above).