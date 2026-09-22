'use server';

import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { requireAdmin } from '@/lib/auth';
import { sendTelegramNotification } from '@/lib/telegram';
import { normalizeJoinedFields } from '@/lib/supabase/normalize';

interface SecurityAlert {
  id: string;
  alert_type: string;
  severity: 'info' | 'warning' | 'critical';
  message: string;
  context: Record<string, unknown>;
  acknowledged: boolean;
  created_at: string;
}

/**
 * Poll for unacknowledged security alerts and forward to Telegram.
 * Called by an admin or via a cron / heartbeat to dispatch alerts.
 */
export async function dispatchSecurityAlerts(): Promise<{ dispatched: number }> {
  await requireAdmin();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('security_alerts')
    .select('id, alert_type, severity, message, context, acknowledged, created_at')
    .eq('acknowledged', false)
    .order('created_at', { ascending: false })
    .limit(20);

  if (error || !data || data.length === 0) {
    return { dispatched: 0 };
  }

  const alerts = normalizeJoinedFields(data) as SecurityAlert[];

  // Group by severity for batched Telegram message
  const critical = alerts.filter((a) => a.severity === 'critical');
  const warning = alerts.filter((a) => a.severity === 'warning');
  const info = alerts.filter((a) => a.severity === 'info');

  let body = '';
  if (critical.length > 0) {
    body += `<b>🔴 Critical (${critical.length}):</b>\n`;
    critical.slice(0, 5).forEach((a) => { body += `• ${a.message}\n`; });
    body += '\n';
  }
  if (warning.length > 0) {
    body += `<b>🟡 Warning (${warning.length}):</b>\n`;
    warning.slice(0, 5).forEach((a) => { body += `• ${a.message}\n`; });
    body += '\n';
  }
  if (info.length > 0) {
    body += `<b>ℹ️ Info (${info.length}):</b>\n`;
    info.slice(0, 5).forEach((a) => { body += `• ${a.message}\n`; });
  }

  if (body) {
    await sendTelegramNotification(`🚨 <b>Security Alerts</b>\n\n${body}`, {
      type: 'shift',
    }).catch(console.error);
  }

  // Mark all dispatched as acknowledged
  const service = createServiceClient();
  const ids = alerts.map((a) => a.id);
  await service
    .from('security_alerts')
    .update({
      acknowledged: true,
      acknowledged_at: new Date().toISOString(),
    })
    .in('id', ids);

  return { dispatched: alerts.length };
}

export async function listSecurityAlerts(limit: number = 50): Promise<SecurityAlert[]> {
  await requireAdmin();
  const supabase = await createClient();
  const { data } = await supabase
    .from('security_alerts')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  return normalizeJoinedFields(data) as SecurityAlert[];
}

export async function acknowledgeSecurityAlert(id: string): Promise<{ ok: boolean }> {
  await requireAdmin();
  const service = createServiceClient();
  const { error } = await service
    .from('security_alerts')
    .update({
      acknowledged: true,
      acknowledged_at: new Date().toISOString(),
    })
    .eq('id', id);
  return { ok: !error };
}