export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

// Use this after running: supabase gen types typescript --project-id YOUR_ID
// For now, hand-rolled types matching the migrations.

export type UserRole = 'super_admin' | 'admin' | 'cashier' | 'viewer'
export type ShiftStatus = 'open' | 'closed' | 'audited'
export type SaleStatus = 'completed' | 'voided' | 'partially_returned' | 'fully_returned'
export type PaymentMethod = 'cash' | 'card' | 'instapay' | 'credit'

export interface User {
  id: string
  username: string
  full_name: string
  phone: string | null
  role: UserRole
  base_salary: number
  commission_rate: number
  telegram_chat_id: string | null
  is_active: boolean
  pin_hash: string | null
  last_login_at: string | null
  failed_login_count: number
  locked_until: string | null
  created_at: string
  updated_at: string
}

export interface Category {
  id: string
  name: string
  parent_id: string | null
  created_at: string
}

export interface Product {
  id: string
  sku: string
  barcode: string
  name: string
  description: string | null
  category_id: string | null
  size: string | null
  color: string | null
  price: number
  stock: number
  min_stock: number
  is_active: boolean
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface Shift {
  id: string
  user_id: string
  device_id: string
  opened_at: string
  opening_cash: number
  closed_at: string | null
  closing_cash_expected: number | null
  closing_cash_actual: number | null
  closing_cash_difference: number | null
  total_sales: number
  total_returns: number
  total_cash_in: number
  total_cash_out: number
  status: ShiftStatus
  notes: string | null
  closed_by: string | null
  created_at: string
}

export interface Customer {
  id: string
  name: string | null
  phone: string | null
  notes: string | null
  total_purchases: number
  created_at: string
}

export interface Sale {
  id: string
  invoice_number: string
  shift_id: string
  user_id: string
  customer_id: string | null
  subtotal: number
  discount: number
  tax: number
  total: number
  paid: number
  change_due: number
  payment_method: PaymentMethod
  status: SaleStatus
  idempotency_key: string | null
  client_created_at: string | null
  created_at: string
}

export interface SaleItem {
  id: string
  sale_id: string
  product_id: string
  quantity: number
  unit_price: number
  discount: number
  line_total: number
  created_at: string
}

export interface InventoryMovement {
  id: string
  product_id: string
  type: 'purchase' | 'sale' | 'return' | 'adjustment' | 'damage'
  quantity: number
  reference_type: string | null
  reference_id: string | null
  user_id: string | null
  notes: string | null
  created_at: string
}

export interface AuditLog {
  id: string
  user_id: string | null
  action: string
  table_name: string | null
  record_id: string | null
  old_data: Json | null
  new_data: Json | null
  ip_address: string | null
  user_agent: string | null
  device_id: string | null
  created_at: string
}

export interface SystemConfig {
  key: string
  value: Json
  updated_by: string | null
  updated_at: string
}