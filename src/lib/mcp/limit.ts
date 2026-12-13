import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { CORS } from "@/lib/mcp/http";

/*
 * Rate limits for /mcp. Counted per minute, in the database, so they hold across every server instance.
 * Two counters per request: the token (or key) and the address it came from.
 * If the counter itself fails we let the request through: a broken limiter must not take the MCP down.
 */
const WINDOW_SECONDS = 60;
const PER_TOKEN = 120;
const PER_ADDRESS = 300;

function address(req: Request) {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || req.headers.get("x-real-ip") || "unknown";
}

function tokenKey(req: Request) {
  const token = req.headers.get("authorization")?.match(/^Bearer\s+(\S+)/i)?.[1];
  // Only a hash is kept, never the token itself. No token: the address counter is the only one that matters.
  return token ? `mcp:t:${createHash("sha256").update(token).digest("hex").slice(0, 32)}` : null;
}

/** Returns a 429 response when the caller is over the limit, otherwise null. */
export async function rateLimited(req: Request): Promise<Response | null> {
  const keys = [`mcp:ip:${address(req)}`];
  const limits = [PER_ADDRESS];
  const t = tokenKey(req);
  if (t) {
    keys.push(t);
    limits.push(PER_TOKEN);
  }
  try {
    const { data, error } = await supabaseAdmin().rpc("hit_rate_limits", { _keys: keys, _limits: limits, _seconds: WINDOW_SECONDS });
    if (error) throw error;
    const retry = Number(data ?? 0);
    if (retry > 0) {
      return new Response(
        JSON.stringify({ error: "rate_limited", error_description: `Too many requests. Try again in ${retry} seconds.` }),
        { status: 429, headers: { "content-type": "application/json", "cache-control": "no-store", "retry-after": String(retry), ...CORS } },
      );
    }
  } catch (e) {
    console.error("mcp rate limit check failed, letting the request through", e);
  }
  return null;
}
