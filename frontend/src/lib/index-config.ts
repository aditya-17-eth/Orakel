// The testnet key is scoped to the known Mumbai origin. Never combine it
// with the legacy URL, even when both environments are present.
const mumbai = "https://wjgrcwrzolutluwdinwn.supabase.co";
export function indexConfig(env: Record<string, string | undefined>, p1: boolean) {
  const pinned = env.VALANTYR_SUPABASE_SECRET_KEY?.trim();
  if (p1 && env.VALANTYR_SUPABASE_SECRET_KEY !== undefined) {
    return pinned && /^sb_secret_[a-zA-Z0-9_-]{20,}$/.test(pinned)
      ? { url: mumbai, key: pinned } : null;
  }
  const url = (env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL)?.trim();
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  try {
    const origin = new URL(url);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
    if (origin.username || origin.password || origin.href !== origin.origin + "/" ||
        !(origin.protocol === "https:" || (local && origin.protocol === "http:"))) return null;
    // Never send P1 data to the former organization's hosted database.
    if (p1 && !local && origin.origin !== mumbai) return null;
    return { url: origin.origin, key };
  } catch {
    return null;
  }
}
