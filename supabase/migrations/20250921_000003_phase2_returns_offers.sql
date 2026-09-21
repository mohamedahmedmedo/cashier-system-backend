-- =====================================================
-- PHASE 2 MIGRATION
-- Returns, OTP, Offers, Telegram Recipients
-- =====================================================

-- =====================================================
-- 1. CUSTOM TYPES
-- =====================================================
create type return_type as enum ('refund','exchange');
create type return_status as enum ('pending','approved','rejected','completed','cancelled');
create type otp_type as enum ('return_approval','price_override','manual_discount','void_sale','shift_force_close');
create type offer_type as enum ('percentage','fixed_amount','buy_x_get_y');

-- =====================================================
-- 2. RETURNS
-- =====================================================
create table public.returns (
  id uuid primary key default gen_random_uuid(),
  return_number text unique not null,
  original_sale_id uuid not null references public.sales(id),
  shift_id uuid not null references public.shifts(id),
  user_id uuid not null references public.users(id),
  approved_by uuid references public.users(id),
  return_type return_type not null,
  refund_amount numeric(10,2) default 0,
  exchange_sale_id uuid references public.sales(id),
  otp_code text,
  status return_status default 'pending',
  reason text,
  created_at timestamptz default now(),
  approved_at timestamptz,
  completed_at timestamptz
);

create index on returns (return_number);
create index on returns (original_sale_id);
create index on returns (status);
create index on returns (created_at desc);

create table public.return_items (
  id uuid primary key default gen_random_uuid(),
  return_id uuid not null references public.returns(id) on delete cascade,
  sale_item_id uuid not null references public.sale_items(id),
  product_id uuid not null references public.products(id),
  quantity integer not null check (quantity > 0),
  unit_price numeric(10,2) not null,
  refund_amount numeric(10,2) not null,
  created_at timestamptz default now()
);

create index on return_items (return_id);

-- =====================================================
-- 3. OTP CODES
-- =====================================================
create table public.otp_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  type otp_type not null,
  payload jsonb,
  created_by_chat_id text,
  approved_by uuid references public.users(id),
  target_user_id uuid references public.users(id),
  used boolean default false,
  used_at timestamptz,
  expires_at timestamptz not null,
  created_at timestamptz default now()
);

create index on otp_codes (code) where not used;
create index on otp_codes (expires_at);

-- =====================================================
-- 4. OFFERS
-- =====================================================
create table public.offers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  type offer_type not null,
  value numeric(10,2) not null,
  min_quantity integer default 1,
  free_quantity integer default 0,
  applies_to text default 'cart' check (applies_to in ('cart','product','category')),
  valid_from date,
  valid_to date,
  valid_days int[], -- [0..6] for Sun..Sat (0 = Sunday)
  valid_time_from time,
  valid_time_to time,
  min_cart_total numeric(10,2) default 0,
  max_discount numeric(10,2),
  priority integer default 0,
  is_active boolean default true,
  created_by uuid references public.users(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index on offers (is_active, valid_from, valid_to);

create trigger trg_offers_updated_at
  before update on public.offers
  for each row execute function public.set_updated_at();

create table public.offer_targets (
  offer_id uuid not null references public.offers(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  category_id uuid references public.categories(id) on delete cascade,
  primary key (offer_id, product_id, category_id)
);

-- Add offer_id to sale_items
alter table public.sale_items
  add column offer_id uuid references public.offers(id);

-- =====================================================
-- 5. TELEGRAM RECIPIENTS
-- =====================================================
create table public.telegram_recipients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  chat_id text not null,
  label text,
  notify_on_sale boolean default true,
  notify_on_return boolean default true,
  notify_on_shift boolean default true,
  notify_on_low_stock boolean default true,
  notify_on_cash_variance boolean default true,
  is_active boolean default true,
  created_at timestamptz default now()
);

create unique index on telegram_recipients (chat_id);

-- =====================================================
-- 6. RLS
-- =====================================================
alter table public.returns enable row level security;
alter table public.return_items enable row level security;
alter table public.otp_codes enable row level security;
alter table public.offers enable row level security;
alter table public.offer_targets enable row level security;
alter table public.telegram_recipients enable row level security;

-- RETURNS: cashier sees own, admin sees all
create policy "returns_read_own_or_admin" on public.returns
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "returns_insert_self" on public.returns
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_cashier_or_above());

create policy "returns_update_self_or_admin" on public.returns
  for update to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "return_items_read" on public.return_items
  for select to authenticated
  using (
    exists (select 1 from public.returns r where r.id = return_id and (r.user_id = auth.uid() or public.is_admin()))
  );

create policy "return_items_insert" on public.return_items
  for insert to authenticated
  with check (
    exists (select 1 from public.returns r where r.id = return_id and (r.user_id = auth.uid() or public.is_admin()))
  );

-- OTP: only admins can read (cashier submits the code, admin approves)
create policy "otp_admin_all" on public.otp_codes
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Allow service role to insert (for bot generation)
grant usage on schema public to service_role;
grant all on public.otp_codes to service_role;

-- OFFERS: everyone authenticated reads, admin writes
create policy "offers_read_active" on public.offers
  for select to authenticated
  using (is_active = true or public.is_admin());

create policy "offers_admin_write" on public.offers
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "offer_targets_read" on public.offer_targets
  for select to authenticated using (true);

create policy "offer_targets_admin_write" on public.offer_targets
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- TELEGRAM RECIPIENTS: admin manages
create policy "tg_recipients_admin" on public.telegram_recipients
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant all on public.telegram_recipients to service_role;

-- =====================================================
-- 7. REALTIME
-- =====================================================
alter publication supabase_realtime add table public.returns;
alter publication supabase_realtime add table public.offers;

-- =====================================================
-- 8. FUNCTIONS
-- =====================================================

-- Generate next return number
create or replace function public.next_return_number()
returns text
language plpgsql
as $$
declare
  v_count integer;
begin
  select count(*) + 1 into v_count from public.returns;
  return 'RET-' || lpad(v_count::text, 6, '0');
end;
$$;

-- Atomic return creation with stock restoration
create or replace function public.create_return(
  p_original_sale_id uuid,
  p_shift_id uuid,
  p_user_id uuid,
  p_return_type return_type,
  p_items jsonb, -- [{sale_item_id, quantity}]
  p_reason text default null
)
returns public.returns
language plpgsql
security definer
set search_path = public
as $$
declare
  v_return public.returns;
  v_return_number text;
  v_original public.sales;
  v_item jsonb;
  v_sale_item public.sale_items;
  v_refund_total numeric(10,2) := 0;
  v_item_refund numeric(10,2);
  v_window_days int;
begin
  -- Validate sale exists
  select * into v_original from public.sales where id = p_original_sale_id;
  if v_original.id is null then
    raise exception 'SALE_NOT_FOUND';
  end if;

  -- Validate return window
  select (value #>> '{}')::int into v_window_days
  from public.system_config where key = 'return_window_days';
  v_window_days := coalesce(v_window_days, 14);

  if v_original.created_at < (now() - (v_window_days || ' days')::interval) then
    raise exception 'RETURN_WINDOW_EXPIRED: % days', v_window_days;
  end if;

  if v_original.status = 'fully_returned' then
    raise exception 'SALE_ALREADY_FULLY_RETURNED';
  end if;

  -- Validate shift
  if not exists (select 1 from public.shifts where id = p_shift_id and user_id = p_user_id and status = 'open') then
    raise exception 'NO_OPEN_SHIFT';
  end if;

  v_return_number := public.next_return_number();

  -- Create return record
  insert into public.returns(
    return_number, original_sale_id, shift_id, user_id,
    return_type, reason, status
  ) values (
    v_return_number, p_original_sale_id, p_shift_id, p_user_id,
    p_return_type, p_reason, 'pending'
  )
  returning * into v_return;

  -- Create return items + compute refund
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    -- Lock sale_item row
    select * into v_sale_item
    from public.sale_items
    where id = (v_item->>'sale_item_id')::uuid
    for update;

    if v_sale_item.id is null then
      raise exception 'SALE_ITEM_NOT_FOUND: %', v_item->>'sale_item_id';
    end if;

    if v_sale_item.sale_id != p_original_sale_id then
      raise exception 'SALE_ITEM_MISMATCH';
    end if;

    -- Check we haven't already returned more than sold
    if coalesce((
      select sum(ri.quantity)
      from public.return_items ri
      where ri.sale_item_id = v_sale_item.id
    ), 0) + (v_item->>'quantity')::int > v_sale_item.quantity then
      raise exception 'RETURN_EXCEEDS_ORIGINAL_QUANTITY';
    end if;

    v_item_refund := v_sale_item.unit_price * (v_item->>'quantity')::int - (v_sale_item.discount / v_sale_item.quantity * (v_item->>'quantity')::int);

    insert into public.return_items(
      return_id, sale_item_id, product_id, quantity, unit_price, refund_amount
    ) values (
      v_return.id, v_sale_item.id, v_sale_item.product_id,
      (v_item->>'quantity')::int, v_sale_item.unit_price, v_item_refund
    );

    v_refund_total := v_refund_total + v_item_refund;
  end loop;

  update public.returns set refund_amount = v_refund_total where id = v_return.id;

  return v_return;
end;
$$;

-- Approve a pending return with OTP, restore stock
create or replace function public.approve_return(
  p_return_id uuid,
  p_otp_code text,
  p_approved_by uuid
)
returns public.returns
language plpgsql
security definer
set search_path = public
as $$
declare
  v_return public.returns;
  v_otp public.otp_codes;
  v_item public.return_items;
begin
  -- Lock return
  select * into v_return from public.returns where id = p_return_id for update;

  if v_return.id is null then
    raise exception 'RETURN_NOT_FOUND';
  end if;

  if v_return.status != 'pending' then
    raise exception 'RETURN_NOT_PENDING: %', v_return.status;
  end if;

  -- Find matching OTP
  select * into v_otp
  from public.otp_codes
  where type = 'return_approval'
    and code = p_otp_code
    and not used
    and expires_at > now()
    and payload->>'return_id' = p_return_id::text
  order by created_at desc
  limit 1;

  if v_otp.id is null then
    raise exception 'INVALID_OR_EXPIRED_OTP';
  end if;

  -- Mark OTP used
  update public.otp_codes
  set used = true, used_at = now(), approved_by = p_approved_by
  where id = v_otp.id;

  -- Restore stock for each return item
  for v_item in select * from public.return_items where return_id = p_return_id
  loop
    update public.products
    set stock = stock + v_item.quantity
    where id = v_item.product_id;

    insert into public.inventory_movements(product_id, type, quantity, reference_type, reference_id, user_id)
    values (v_item.product_id, 'return', v_item.quantity, 'return', p_return_id, v_return.user_id);
  end loop;

  -- Update return status
  update public.returns set
    status = 'completed',
    approved_by = p_approved_by,
    approved_at = now(),
    completed_at = now(),
    otp_code = p_otp_code
  where id = p_return_id
  returning * into v_return;

  -- Update original sale status
  update public.sales set status = 'fully_returned'
  where id = v_return.original_sale_id
    and not exists (
      select 1 from public.sale_items si
      left join (
        select sale_item_id, sum(quantity) as returned_qty
        from public.return_items
        group by sale_item_id
      ) ri on ri.sale_item_id = si.id
      where si.sale_id = v_return.original_sale_id and coalesce(ri.returned_qty, 0) < si.quantity
    );

  -- Deduct from shift total_returns
  update public.shifts
  set total_returns = coalesce(total_returns, 0) + v_return.refund_amount
  where id = v_return.shift_id;

  return v_return;
end;
$$;

-- Reject return
create or replace function public.reject_return(
  p_return_id uuid,
  p_rejected_by uuid,
  p_reason text default null
)
returns public.returns
language plpgsql
security definer
set search_path = public
as $$
declare
  v_return public.returns;
begin
  select * into v_return from public.returns where id = p_return_id for update;

  if v_return.id is null then raise exception 'RETURN_NOT_FOUND'; end if;
  if v_return.status != 'pending' then raise exception 'RETURN_NOT_PENDING'; end if;

  update public.returns set
    status = 'rejected',
    approved_by = p_rejected_by,
    approved_at = now(),
    reason = coalesce(p_reason, reason)
  where id = p_return_id
  returning * into v_return;

  return v_return;
end;
$$;

-- Generate and store OTP for return approval
create or replace function public.generate_return_otp(
  p_return_id uuid,
  p_created_by_chat_id text default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_return public.returns;
begin
  select * into v_return from public.returns where id = p_return_id;
  if v_return.id is null then raise exception 'RETURN_NOT_FOUND'; end if;
  if v_return.status != 'pending' then raise exception 'RETURN_NOT_PENDING'; end if;

  -- Generate 6-digit code
  v_code := lpad(floor(random() * 1000000)::text, 6, '0');

  insert into public.otp_codes(
    code, type, payload, created_by_chat_id, target_user_id, expires_at
  ) values (
    v_code, 'return_approval',
    jsonb_build_object('return_id', p_return_id, 'refund_amount', v_return.refund_amount),
    p_created_by_chat_id,
    v_return.user_id,
    now() + interval '5 minutes'
  );

  return v_code;
end;
$$;

-- Compute best applicable offer for cart
create or replace function public.compute_offer_discount(
  p_user_id uuid,
  p_items jsonb, -- [{product_id, category_id, quantity, unit_price}]
  p_cart_subtotal numeric
)
returns table (
  offer_id uuid,
  offer_name text,
  discount_amount numeric
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_offer public.offers;
  v_total_discount numeric := 0;
  v_best_discount numeric := 0;
  v_best_offer_id uuid;
  v_best_offer_name text;
  v_now timestamp := now();
  v_dow int := extract(dow from v_now)::int;
  v_current_time time := v_now::time;
begin
  for v_offer in
    select * from public.offers
    where is_active = true
      and (valid_from is null or valid_from <= current_date)
      and (valid_to is null or valid_to >= current_date)
      and (valid_days is null or v_dow = any(valid_days))
      and (valid_time_from is null or valid_time_from <= v_current_time)
      and (valid_time_to is null or valid_time_to >= v_current_time)
      and (min_cart_total = 0 or min_cart_total <= p_cart_subtotal)
    order by priority desc, created_at desc
  loop
    v_total_discount := 0;

    if v_offer.type = 'percentage' then
      v_total_discount := p_cart_subtotal * v_offer.value / 100.0;
    elsif v_offer.type = 'fixed_amount' and p_cart_subtotal >= v_offer.min_cart_total then
      v_total_discount := v_offer.value;
    elsif v_offer.type = 'buy_x_get_y' then
      -- simplified: if any item has quantity >= min_quantity, discount that item's free quantity
      select coalesce(sum(
        floor((item->>'quantity')::int / v_offer.min_quantity) * v_offer.free_quantity * (item->>'unit_price')::numeric
      ), 0) into v_total_discount
      from jsonb_array_elements(p_items) item
      where exists (
        select 1 from public.offer_targets t
        where t.offer_id = v_offer.id and t.product_id = (item->>'product_id')::uuid
      );
    end if;

    if v_offer.max_discount is not null and v_total_discount > v_offer.max_discount then
      v_total_discount := v_offer.max_discount;
    end if;

    if v_total_discount > v_best_discount then
      v_best_discount := v_total_discount;
      v_best_offer_id := v_offer.id;
      v_best_offer_name := v_offer.name;
    end if;
  end loop;

  if v_best_discount > 0 then
    offer_id := v_best_offer_id;
    offer_name := v_best_offer_name;
    discount_amount := v_best_discount;
    return next;
  end if;
end;
$$;

-- Grant execute
grant execute on function public.next_return_number() to authenticated;
grant execute on function public.create_return(uuid, uuid, uuid, return_type, jsonb, text) to authenticated;
grant execute on function public.approve_return(uuid, text, uuid) to authenticated;
grant execute on function public.reject_return(uuid, uuid, text) to authenticated;
grant execute on function public.generate_return_otp(uuid, text) to authenticated;
grant execute on function public.compute_offer_discount(uuid, jsonb, numeric) to authenticated;

grant execute on function public.next_return_number() to service_role;
grant execute on function public.generate_return_otp(uuid, text) to service_role;
grant execute on function public.approve_return(uuid, text, uuid) to service_role;
grant execute on function public.reject_return(uuid, uuid, text) to service_role;