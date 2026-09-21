'use server';

import { createClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { normalizeJoinedFields } from '@/lib/supabase/normalize';

export async function verifyAuditChain(days: number = 7) {
  await requireAdmin();
  const supabase = await createClient();

  const from = new Date();
  from.setDate(from.getDate() - days);
  const to = new Date();

  const { data, error } = await supabase.rpc('verify_audit_chain', {
    p_from_date: from.toISOString(),
    p_to_date: to.toISOString(),
  });

  if (error) return { error: error.message };

  return data as {
    total_rows: number;
    valid_rows: number;
    first_broken_id: string | null;
    first_broken_at: string | null;
    errors: any[];
  };
}

export async function getAuditLogDetails(filters: {
  action?: string;
  table_name?: string;
  user_id?: string;
  from_date?: string;
  to_date?: string;
  limit?: number;
} = {}) {
  await requireAdmin();
  const supabase = await createClient();

  let q = supabase
    .from('audit_log')
    .select(`
      id, action, table_name, record_id, old_data, new_data, ip_address,
      user_agent, device_id, created_at, prev_hash, row_hash,
      user:users(full_name, username)
    `)
    .order('created_at', { ascending: false })
    .limit(filters.limit ?? 200);

  if (filters.action) q = q.eq('action', filters.action);
  if (filters.table_name) q = q.eq('table_name', filters.table_name);
  if (filters.user_id) q = q.eq('user_id', filters.user_id);
  if (filters.from_date) q = q.gte('created_at', filters.from_date);
  if (filters.to_date) q = q.lte('created_at', filters.to_date);

  const { data, error } = await q;
  if (error) return [];
  return normalizeJoinedFields(data);
}