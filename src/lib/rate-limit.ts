import "server-only";
import { headers } from "next/headers";
import { supabaseAdmin } from "@/lib/supabase/admin";

/*
 * Counts hits per key in fixed windows, in the database (public.hit_rate_limits), so limits hold across every server instance.
 * Returns 0 when everyone is within their limit, otherwise the seconds until the window resets.
 * If the counter itself fails we let the request through: a broken limiter must not lock people out.
 */
export async function hitLimits(keys: string[], limits: number[], seconds: number): Promise<number> {
  try {
    const { data, error } = await supabaseAdmin().rpc("hit_rate_limits", { _keys: keys, _limits: limits, _seconds: seconds });
    if (error) throw error;
    return Number(data ?? 0);
  } catch (e) {
    console.error("rate limit check failed, letting the request through", e);
    return 0;
  }
}

/** The caller's address, for per-address limits. */
export async function callerAddress() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

export const waitText = (seconds: number) => {
  const mins = Math.max(1, Math.ceil(seconds / 60));
  return `${mins} minute${mins === 1 ? "" : "s"}`;
};
