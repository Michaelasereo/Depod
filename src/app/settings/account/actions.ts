"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { verifiedUser } from "@/lib/security/flow";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { WS_COOKIE } from "@/lib/data/workspace";
import { needsConfirm } from "@/lib/security/confirm";

type Result = { ok: true } | { ok: false; error: string };

async function me() {
  const v = await verifiedUser();
  if (!v) redirect("/auth/continue");
  return v;
}

/** 11: name and photo. */
export async function updateProfile(patch: { name?: string; avatar?: string | null }): Promise<Result> {
  const { supabase, user } = await me();
  const row: { name?: string; avatar?: string | null } = {};
  if (patch.name !== undefined) row.name = patch.name.trim().slice(0, 80);
  if (patch.avatar !== undefined) row.avatar = patch.avatar;
  const { error } = await supabase.from("profiles").update(row).eq("user_id", user.id);
  if (error) return { ok: false, error: "failed" };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** 55: theme and the daily summary. */
export async function updatePreferences(patch: { theme?: "light" | "dark" | "system"; daily_summary?: boolean }): Promise<Result> {
  const { supabase, user } = await me();
  const { error } = await supabase.from("profiles").update(patch).eq("user_id", user.id);
  return error ? { ok: false, error: "failed" } : { ok: true };
}

/**
 * 56 Delete account. Blocked while you're the only owner of a team with other people in it.
 * Deletes your personal workspace and its files, your memberships, then the sign-in.
 */
export async function deleteAccount(confirmEmail: string): Promise<Result> {
  const { user } = await me();
  const gate = await needsConfirm(user.id);
  if (gate) return gate;
  if (!user.email || confirmEmail.trim().toLowerCase() !== user.email.toLowerCase()) return { ok: false, error: "email" };
  const admin = supabaseAdmin();

  const { data: mine } = await admin.from("members").select("workspace_id, role, workspaces!inner(kind)").eq("user_id", user.id);
  type Row = { workspace_id: string; role: string; workspaces: { kind: string } };
  const rows = (mine ?? []) as unknown as Row[];
  for (const r of rows.filter((x) => x.role === "owner" && x.workspaces.kind === "team")) {
    const { data: others } = await admin.from("members").select("user_id, role").eq("workspace_id", r.workspace_id).neq("user_id", user.id);
    if (others?.length && !others.some((o) => o.role === "owner")) return { ok: false, error: "only_owner" };
    if (!others?.length) await removeWorkspace(r.workspace_id);
  }
  for (const r of rows.filter((x) => x.workspaces.kind === "personal")) await removeWorkspace(r.workspace_id);

  await admin.from("members").delete().eq("user_id", user.id);
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return { ok: false, error: "failed" };
  (await cookies()).delete(WS_COOKIE);
  return { ok: true };
}

async function removeWorkspace(id: string) {
  const admin = supabaseAdmin();
  const bucket = admin.storage.from("images");
  // Files live under {workspace}/...; list two levels (folders, then files) and remove in batches.
  const walk = async (prefix: string): Promise<string[]> => {
    const { data } = await bucket.list(prefix, { limit: 1000 });
    const out: string[] = [];
    for (const f of data ?? []) {
      const path = `${prefix}/${f.name}`;
      if (f.id) out.push(path);
      else out.push(...(await walk(path)));
    }
    return out;
  };
  const paths = await walk(id);
  for (let i = 0; i < paths.length; i += 100) await bucket.remove(paths.slice(i, i + 100));
  await admin.from("workspaces").delete().eq("id", id);
}
