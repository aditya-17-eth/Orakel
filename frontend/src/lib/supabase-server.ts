import { indexConfig } from "./index-config";
import { IS_P1 } from "./networks";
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

  const settings = indexConfig(process.env, IS_P1);
  if (!settings) {
    cached = null;
    return null;
  }

  cached = createClient(settings.url, settings.key, {
    global: {
      fetch: (input, init) => {
        const timeout = AbortSignal.timeout(8000);
        const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
        return fetch(input, { ...init, signal, cache: "no-store", redirect: "error" });
      },
    },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cached;
}

// Re-exported from the network preset so indexed reads filter on exactly the
// contract the rest of the app is pointed at. Switching NETWORK therefore
// isolates the two networks' rows automatically — no migration or wipe needed.
export { CONTRACT_ID } from "./networks";
