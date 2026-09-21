-- =====================================================
-- CASHIER SYSTEM - INITIAL SCHEMA (PHASE 1 MVP)
-- =====================================================
-- Run this in Supabase SQL Editor as the first migration
-- It contains ALL schema for Phase 1 (auth, products, shifts, sales, audit)

-- =====================================================
-- 0. EXTENSIONS
-- =====================================================
create extension if not exists "pgcrypto";
create extension if not exists "uuid-ossp";

-- =====================================================
-- 1. CUSTOM TYPES
-- =====================================================
create type user_role as enum ('super_admin','admin','cashier','viewer');
create type shift_status as enum ('open','closed','audited');
create type sale_status as enum ('completed','voided','partially_returned','fully_returned');
create type payment_method as enum ('cash','card','instapay','credit');

-- =====================================================
-- 2. AUTH-LINKED PROFILE TABLE
-- =====================================================
-- We use Supabase Auth (auth.users) + this profile table for app data
-- passwords are stored in auth.users, but we keep bcrypt hashes here for
-- legacy/PIN-based quick login support

create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  full_name text not null,
  phone text,
  role user_role not null default 'cashier',
  base_salary numeric(10,2) default 0,
  commission_rate numeric(5,2) default 0, -- percent
  telegram_chat_id text,
  is_active boolean default true,
  pin_hash text, -- bcrypt of PIN for quick-shift
  last_login_at timestamptz,
  failed_login_count int default 0,
  locked_until timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index on users (username);
create index on users (role);

-- =====================================================
-- 3. CATEGORIES & PRODUCTS
-- =====================================================
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  parent_id uuid references public.categories(id) on delete set null,
  created_at timestamptz default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  sku text unique not null,
  barcode text unique not null,
  name text not null,
  description text,
  category_id uuid references public.categories(id) on delete set null,
  size text,
  color text,
  price numeric(10,2) not null check (price >= 0),
  stock integer not null default 0 check (stock >= 0),
  min_stock integer default 3,
  is_active boolean default true,
  created_by uuid references public.users(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index on products (barcode);
create index on products (category_id);
create index on products (is_active);

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id),
  type text not null check (type in ('purchase','sale','return','adjustment','damage')),
  quantity integer not null,
  reference_type text,
  reference_id uuid,
  user_id uuid references public.users(id),
  notes text,
  created_at timestamptz default now()
);

create index on inventory_movements (product_id, created_at desc);

-- =====================================================
-- 4. SHIFTS
-- =====================================================
create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id),
  device_id text not null,
  opened_at timestamptz default now(),
  opening_cash numeric(10,2) not null check (opening_cash >= 0),
  closed_at timestamptz,
  closing_cash_expected numeric(10,2),
  closing_cash_actual numeric(10,2),
  closing_cash_difference numeric(10,2),
  total_sales numeric(10,2) default 0,
  total_returns numeric(10,2) default 0,
  total_cash_in numeric(10,2) default 0,
  total_cash_out numeric(10,2) default 0,
  status shift_status default 'open',
  notes text,
  closed_by uuid references public.users(id),
  created_at timestamptz default now()
);

-- A user can have only ONE open shift at a time
create unique index one_open_shift_per_user
  on public.shifts (user_id)
  where status = 'open';

create index on shifts (opened_at desc);
create index on shifts (status);

-- =====================================================
-- 5. CUSTOMERS (minimal for Phase 1)
-- =====================================================
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  name text,
  phone text,
  notes text,
  total_purchases numeric(10,2) default 0,
  created_at timestamptz default now()
);

create index on customers (phone);

-- =====================================================
-- 6. SALES
-- =====================================================
create table public.sales (
  id uuid primary key default gen_random_uuid(),
  invoice_number text unique not null,
  shift_id uuid not null references public.shifts(id),
  user_id uuid not null references public.users(id),
  customer_id uuid references public.customers(id),
  subtotal numeric(10,2) not null,
  discount numeric(10,2) default 0,
  tax numeric(10,2) default 0,
  total numeric(10,2) not null,
  paid numeric(10,2) not null,
  change_due numeric(10,2) default 0,
  payment_method payment_method default 'cash',
  status sale_status default 'completed',
  idempotency_key text unique,
  client_created_at timestamptz,
  created_at timestamptz default now()
);

create index on sales (invoice_number);
create index on sales (shift_id);
create index on sales (user_id);
create index on sales (created_at desc);

create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  product_id uuid not null references public.products(id),
  quantity integer not null default 1 check (quantity > 0),
  unit_price numeric(10,2) not null,
  discount numeric(10,2) default 0,
  line_total numeric(10,2) not null,
  created_at timestamptz default now()
);

create index on sale_items (sale_id);

-- =====================================================
-- 7. AUDIT LOG
-- =====================================================
create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id),
  action text not null,
  table_name text,
  record_id uuid,
  old_data jsonb,
  new_data jsonb,
  ip_address inet,
  user_agent text,
  device_id text,
  created_at timestamptz default now()
);

create index on audit_log (user_id, created_at desc);
create index on audit_log (action);

-- =====================================================
-- 8. SYSTEM CONFIG
-- =====================================================
create table public.system_config (
  key text primary key,
  value jsonb not null,
  updated_by uuid references public.users(id),
  updated_at timestamptz default now()
);

-- =====================================================
-- 9. HELPER FUNCTIONS
-- =====================================================

-- Get the current user's role from the JWT-linked profile
create or replace function public.current_user_role()
returns user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.users where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select role in ('admin','super_admin') from public.users where id = auth.uid()),
    false
  );
$$;

create or replace function public.is_cashier_or_above()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select role in ('cashier','admin','super_admin') from public.users where id = auth.uid()),
    false
  );
$$;

-- =====================================================
-- 10. TRIGGER: Update updated_at on row change
-- =====================================================
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_users_updated_at
  before update on public.users
  for each row execute function public.set_updated_at();

create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

-- =====================================================
-- 11. TRIGGER: Decrement stock on sale_items insert
-- =====================================================
create or replace function public.handle_sale_item_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_product_price numeric(10,2);
  v_stock integer;
begin
  -- lock product row to prevent race conditions
  select price, stock into v_product_price, v_stock
  from public.products
  where id = new.product_id
  for update;

  if v_stock < new.quantity then
    raise exception 'INSUFFICIENT_STOCK: %', v_stock;
  end if;

  update public.products
    set stock = stock - new.quantity
    where id = new.product_id;

  insert into public.inventory_movements(product_id, type, quantity, reference_type, reference_id, user_id)
  values (new.product_id, 'sale', -new.quantity, 'sale', new.sale_id,
          (select user_id from public.sales where id = new.sale_id));

  return new;
end;
$$;

create trigger trg_sale_item_insert
  after insert on public.sale_items
  for each row execute function public.handle_sale_item_insert();

-- =====================================================
-- 12. AUDIT TRIGGERS
-- =====================================================
create or replace function public.audit_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.audit_log(action, table_name, record_id, new_data)
    values (tg_table_name || '.insert', tg_table_name, new.id, to_jsonb(new));
    return new;
  elsif tg_op = 'UPDATE' then
    insert into public.audit_log(action, table_name, record_id, old_data, new_data)
    values (tg_table_name || '.update', tg_table_name, new.id, to_jsonb(old), to_jsonb(new));
    return new;
  elsif tg_op = 'DELETE' then
    insert into public.audit_log(action, table_name, record_id, old_data)
    values (tg_table_name || '.delete', tg_table_name, old.id, to_jsonb(old));
    return old;
  end if;
  return null;
end;
$$;

-- apply on critical tables
create trigger trg_users_audit
  after insert or update or delete on public.users
  for each row execute function public.audit_trigger();

create trigger trg_products_audit
  after insert or update or delete on public.products
  for each row execute function public.audit_trigger();

create trigger trg_shifts_audit
  after insert or update on public.shifts
  for each row execute function public.audit_trigger();

create trigger trg_sales_audit
  after insert or update on public.sales
  for each row execute function public.audit_trigger();

-- =====================================================
-- 13. ROW LEVEL SECURITY (RLS)
-- =====================================================
alter table public.users enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.shifts enable row level security;
alter table public.customers enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.audit_log enable row level security;
alter table public.system_config enable row level security;

-- USERS policies
create policy "users_select_self_or_admin" on public.users
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

create policy "users_admin_insert" on public.users
  for insert to authenticated
  with check (public.is_admin());

create policy "users_admin_update" on public.users
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- CATEGORIES - everyone authenticated can read, only admin writes
create policy "categories_read_all" on public.categories
  for select to authenticated using (true);

create policy "categories_admin_write" on public.categories
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- PRODUCTS - cashier reads, admin writes
create policy "products_read_all" on public.products
  for select to authenticated using (true);

create policy "products_admin_write" on public.products
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- INVENTORY MOVEMENTS - read all, write via triggers only
create policy "inv_mov_read" on public.inventory_movements
  for select to authenticated using (public.is_admin());

-- SHIFTS - own shift or admin
create policy "shifts_read_own_or_admin" on public.shifts
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "shifts_insert_own" on public.shifts
  for insert to authenticated
  with check (user_id = auth.uid());

create policy "shifts_update_own_or_admin" on public.shifts
  for update to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- CUSTOMERS - cashier can read/write, admin too
create policy "customers_read_all" on public.customers
  for select to authenticated using (true);

create policy "customers_cashier_write" on public.customers
  for all to authenticated using (public.is_cashier_or_above()) with check (public.is_cashier_or_above());

-- SALES - own sales or admin
create policy "sales_read_own_or_admin" on public.sales
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "sales_insert_self" on public.sales
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_cashier_or_above());

create policy "sales_admin_update" on public.sales
  for update to authenticated
  using (public.is_admin());

-- SALE ITEMS - tied to sales access
create policy "sale_items_read" on public.sale_items
  for select to authenticated
  using (
    exists (select 1 from public.sales s where s.id = sale_id and (s.user_id = auth.uid() or public.is_admin()))
  );

create policy "sale_items_insert" on public.sale_items
  for insert to authenticated
  with check (
    exists (select 1 from public.sales s where s.id = sale_id and s.user_id = auth.uid())
  );

-- AUDIT LOG - admin only
create policy "audit_admin_read" on public.audit_log
  for select to authenticated using (public.is_admin());

-- SYSTEM CONFIG - admin only
create policy "config_admin_all" on public.system_config
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- =====================================================
-- 14. ENABLE REALTIME for relevant tables
-- =====================================================
alter publication supabase_realtime add table public.products;
alter publication supabase_realtime add table public.sales;
alter publication supabase_realtime add table public.shifts;

-- =====================================================
-- DONE
-- =====================================================