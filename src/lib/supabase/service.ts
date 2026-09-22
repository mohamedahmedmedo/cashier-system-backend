import 'server-only';
import { createClient } from '@supabase/supabase-js';

/**
 * Service-role client for server-only operations that bypass RLS.
 * NEVER expose this to the browser.
 *
 * Used for:
 *  - Telegram bot webhooks (sending OTP, notifications)
 *  - Background jobs
 *  - Admin server actions that need to write audit logs from non-user contexts
 */
export function createServiceClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}