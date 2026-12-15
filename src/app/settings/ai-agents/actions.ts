"use server";

import { needsConfirm } from "@/lib/security/confirm";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { verifiedUser } from "@/lib/security/flow";
import { needsBrief, writeBrief, type Target } from "@/lib/ai/brief";
import { hashKey, newKey } from "@/lib/mcp/keys";
import { supabaseAdmin } from "@/lib/supabase/admin";

/* 64a / 64d: Available to AI switches and style briefs. Row-level security decides who may; this only shapes the data. */

async function me() {
  const v = await verifiedUser();
  if (!v) redirect("/auth/continue?next=/settings/ai-agents");
  return v;
}
const col = (t: Target) => (t.kind === "moodboard" ? "moodboard_id" : "project_id");
const valid = (t: Target) => (t.kind === "moodboard" || t.kind === "project") && typeof t.id === "string" && /^[0-9a-f-]{36}$/i.test(t.id);

export async function setAvailable(target: Target, on: boolean): Promise<{ ok: boolean }> {
  if (!valid(target)) return { ok: false };
  const { supabase, user } = await me();
  const table = target.kind === "moodboard" ? "moodboards" : "projects";
  // Reading through the person's own client proves they can see it.
  const { data: item } = await supabase.from(table).select("workspace_id").eq("id", target.id).maybeSingle();
  if (!item) return { ok: false };
  if (on) {
    const { error } = await supabase.from("ai_sources").insert({ user_id: user.id, workspace_id: item.workspace_id, [col(target)]: target.id });
    if (error && error.code !== "23505") return { ok: false };
    if (await needsBrief(target)) after(() => writeBrief(target));
  } else {
    const { error } = await supabase.from("ai_sources").delete().eq("user_id", user.id).eq(col(target), target.id);
    if (error) return { ok: false };
  }
  revalidatePath("/settings/ai-agents");
  return { ok: true };
}

/** 64d Save brief: editors only (row-level security). Depod stops rewriting an edited brief. */
export async function saveBrief(target: Target, brief: string): Promise<{ ok: boolean }> {
  if (!valid(target)) return { ok: false };
  const { supabase } = await me();
  const { data, error } = await supabase
    .from("style_briefs")
    .update({ brief: brief.trim().slice(0, 2000), edited: true, updated_at: new Date().toISOString() })
    .eq(col(target), target.id)
    .select("id");
  if (error || !data?.length) return { ok: false };
  revalidatePath("/settings/ai-agents");
  return { ok: true };
}

/** 64d Rewrite from images: editors only. Replaces an edited brief on purpose. */
export async function rewriteBrief(target: Target): Promise<{ ok: boolean }> {
  if (!valid(target)) return { ok: false };
  const { supabase } = await me();
  // Proves edit rights through row-level security before spending a model call.
  const { data } = await supabase.from("style_briefs").update({ updated_at: new Date().toISOString() }).eq(col(target), target.id).select("id");
  if (!data?.length) return { ok: false };
  if (await needsBrief(target, true)) after(() => writeBrief(target));
  revalidatePath("/settings/ai-agents");
  return { ok: true };
}

/* 64b / 64c Access keys. Created by the server so only the hash is stored; the key is returned once. */
export async function createAccessKey(name: string): Promise<{ ok: true; key: string } | { ok: false; error: string }> {
  const { user } = await me();
  const gate = await needsConfirm(user.id);
  if (gate) return gate;
  const clean = name.trim().slice(0, 60);
  if (!clean) return { ok: false, error: "Give the key a name." };
  const db = supabaseAdmin();
  const { count } = await db.from("access_keys").select("id", { count: "exact", head: true }).eq("user_id", user.id).is("revoked_at", null);
  if ((count ?? 0) >= 20) return { ok: false, error: "You have 20 keys. Revoke one to make another." };
  const key = newKey();
  const { error } = await db.from("access_keys").insert({ user_id: user.id, name: clean, hash: hashKey(key), last4: key.slice(-4) });
  if (error) return { ok: false, error: "We couldn't create the key. Try again." };
  revalidatePath("/settings/ai-agents");
  return { ok: true, key };
}

export async function revokeAccessKey(id: string): Promise<{ ok: boolean }> {
  const { supabase } = await me();
  const { data, error } = await supabase.from("access_keys").update({ revoked_at: new Date().toISOString() }).eq("id", id).is("revoked_at", null).select("id");
  if (error || !data?.length) return { ok: false };
  revalidatePath("/settings/ai-agents");
  return { ok: true };
}

/* 64a Connected agents: Disconnect ends the connection; its tokens stop working at once. */
export async function disconnectAgent(id: string): Promise<{ ok: boolean }> {
  const { supabase } = await me();
  const { data, error } = await supabase.from("agent_connections").update({ revoked_at: new Date().toISOString() }).eq("id", id).is("revoked_at", null).select("id");
  if (error || !data?.length) return { ok: false };
  revalidatePath("/settings/ai-agents");
  return { ok: true };
}
