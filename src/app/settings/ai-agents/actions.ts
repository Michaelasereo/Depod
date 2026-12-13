"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { verifiedUser } from "@/lib/security/flow";
import { needsBrief, writeBrief, type Target } from "@/lib/ai/brief";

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
