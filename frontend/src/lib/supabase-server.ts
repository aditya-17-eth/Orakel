import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-only Supabase admin client. `contract_events` is RLS-locked to the
 * service_role, so the browser can never read it directly — every indexed read
 * flows through a Next.js route handler holding this key.
 *
 * Returns null when Supabase is not configured, so read-only pages degrade to
 * empty states instead of throwing.
 */
let cached: SupabaseClient | null | undefined;

export function getSupabaseAdmin(): SupabaseClient | null {
  if (cached !== undefined) return cached;

  // Server-only, so the unprefixed SUPABASE_URL is preferred; fall back to the
  // NEXT_PUBLIC_ name for older env files.
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    cached = null;
    return null;
  }

  cached = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cached;
}

// Re-exported from the network preset so indexed reads filter on exactly the
// contract the rest of the app is pointed at. Switching NETWORK therefore
// isolates the two networks' rows automatically — no migration or wipe needed.
export { CONTRACT_ID } from "./networks";
