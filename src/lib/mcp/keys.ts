import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";

/* Access keys (64b, 64c). The key is shown once; Depod keeps only its SHA-256 hash. */

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
export const KEY_PREFIX = "dpd_";

export const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

export function newKey() {
  // 40 characters from a 62-letter alphabet (~238 bits). Rejection sampling keeps it unbiased.
  let out = "";
  while (out.length < 40) {
    for (const b of randomBytes(64)) {
      if (b < 248 && out.length < 40) out += ALPHABET[b % 62];
    }
  }
  return KEY_PREFIX + out;
}

/** The person a key belongs to, or null. Notes when it was last used (at most every five minutes). */
export async function verifyKey(key: string | undefined): Promise<{ userId: string; keyId: string } | null> {
  if (!key || !key.startsWith(KEY_PREFIX) || key.length !== KEY_PREFIX.length + 40) return null;
  const db = supabaseAdmin();
  const { data } = await db.from("access_keys").select("id, user_id, revoked_at, last_used_at").eq("hash", hashKey(key)).maybeSingle();
  if (!data || data.revoked_at) return null;
  if (!data.last_used_at || Date.now() - new Date(data.last_used_at).getTime() > 5 * 60_000) {
    await db.from("access_keys").update({ last_used_at: new Date().toISOString() }).eq("id", data.id);
  }
  return { userId: data.user_id, keyId: data.id };
}
