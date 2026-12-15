"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { verifiedUser } from "@/lib/security/flow";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { currentWorkspace, displayName, WS_COOKIE, type Role } from "@/lib/data/workspace";
import { origin } from "@/lib/data/share";
import { inviteEmail, sendEmail } from "@/lib/email/send";
import { needsConfirm } from "@/lib/security/confirm";

/*
 * Phase 5a: workspaces, members and invites.
 * Row-level security and the seat trigger decide what's allowed; these shape the data and send the emails.
 */
export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const TRIAL_DAYS = 14;
const TRIAL_SEATS = 5;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function me() {
  const v = await verifiedUser();
  if (!v) redirect("/auth/continue");
  return v;
}

const errorOf = (message: string | undefined) =>
  message?.includes("seat_limit") ? "seat_limit" : message?.includes("personal_workspace") ? "personal" : message?.includes("Hand ownership") ? "last_owner" : "failed";

/** 50: pick the workspace Home, Projects and Settings show. */
export async function switchWorkspace(id: string) {
  const { supabase, user } = await me();
  const { data } = await supabase.from("members").select("workspace_id").eq("workspace_id", id).eq("user_id", user.id).maybeSingle();
  if (!data) return;
  (await cookies()).set(WS_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
}

/** 02b: a team workspace on a 14-day Team trial, then the invites. */
export async function createTeam(name: string, emails: string[]): Promise<Result<{ id: string; invited: number; skipped: string[] }>> {
  const { user } = await me();
  const clean = name.trim().slice(0, 80);
  if (!clean) return { ok: false, error: "name" };
  const admin = supabaseAdmin();
  const { data: ws, error } = await admin
    .from("workspaces")
    .insert({
      name: clean,
      kind: "team",
      plan: "team",
      owner_id: user.id,
      seat_limit: TRIAL_SEATS,
      trial_ends_at: new Date(Date.now() + TRIAL_DAYS * 864e5).toISOString(),
    })
    .select("id")
    .single();
  if (error || !ws) return { ok: false, error: "failed" };
  // The workspace trigger adds the owner only for signed-in inserts; make sure.
  await admin.from("members").upsert({ workspace_id: ws.id, user_id: user.id, role: "owner" }, { onConflict: "workspace_id,user_id" });
  await switchWorkspace(ws.id);
  const r = emails.length ? await inviteMembers(emails, "editor", ws.id) : { ok: true as const, invited: 0, skipped: [] };
  revalidatePath("/home");
  return { ok: true, id: ws.id, invited: r.ok ? r.invited : 0, skipped: r.ok ? r.skipped : emails };
}

/** 48a: invite by email. Each invite holds a seat (editors) until it's accepted or it expires. */
export async function inviteMembers(emails: string[], role: "editor" | "viewer", workspaceId?: string): Promise<Result<{ invited: number; skipped: string[] }>> {
  const { supabase, user } = await me();
  const ws = workspaceId ? { id: workspaceId } : await currentWorkspace(supabase, user.id);
  if (!ws) return { ok: false, error: "failed" };
  const { data: w } = await supabase.from("workspaces").select("name").eq("id", ws.id).maybeSingle();
  const { data: prof } = await supabase.from("profiles").select("name").eq("user_id", user.id).maybeSingle();
  const inviter = displayName(prof?.name, user.email).split(" ")[0];
  const base = await origin();

  // Skip people who are already members.
  const admin = supabaseAdmin();
  const { data: memberIds } = await admin.from("members").select("user_id").eq("workspace_id", ws.id);
  const memberEmails = new Set<string>();
  for (const m of memberIds ?? []) {
    const { data } = await admin.auth.admin.getUserById(m.user_id);
    if (data.user?.email) memberEmails.add(data.user.email.toLowerCase());
  }

  let invited = 0;
  const skipped: string[] = [];
  const list = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))];
  for (const email of list) {
    if (!EMAIL.test(email) || memberEmails.has(email)) {
      skipped.push(email);
      continue;
    }
    // A new invite replaces an old one for the same email.
    await supabase.from("invites").delete().eq("workspace_id", ws.id).ilike("email", email).is("accepted_at", null);
    const { data: inv, error } = await supabase.from("invites").insert({ workspace_id: ws.id, email, role, invited_by: user.id }).select("token").single();
    if (error || !inv) {
      if (errorOf(error?.message) === "seat_limit") return { ok: false, error: "seat_limit" };
      if (errorOf(error?.message) === "personal") return { ok: false, error: "personal" };
      skipped.push(email);
      continue;
    }
    await sendEmail(inviteEmail(email, { inviter, workspace: w?.name ?? "a workspace", role, url: `${base}/invite/${inv.token}` }));
    invited++;
  }
  revalidatePath("/settings/members");
  return { ok: true, invited, skipped };
}

export async function revokeInvite(id: string): Promise<Result> {
  const { supabase } = await me();
  const { error } = await supabase.from("invites").delete().eq("id", id);
  revalidatePath("/settings/members");
  return error ? { ok: false, error: "failed" } : { ok: true };
}

/** 49a: owners change roles. The last owner can't step down (the trigger says so). */
export async function changeRole(workspaceId: string, userId: string, role: Role): Promise<Result> {
  const { supabase, user } = await me();
  // Making someone an owner, or stepping an owner down, needs a fresh code. Editor and Viewer changes don't.
  const { data: current } = await supabase.from("members").select("role").eq("workspace_id", workspaceId).eq("user_id", userId).maybeSingle();
  if (role === "owner" || current?.role === "owner") {
    const gate = await needsConfirm(user.id);
    if (gate) return gate;
  }
  const { data, error } = await supabase.from("members").update({ role }).eq("workspace_id", workspaceId).eq("user_id", userId).select("user_id");
  revalidatePath("/settings/members");
  if (error) return { ok: false, error: errorOf(error.message) };
  return data?.length ? { ok: true } : { ok: false, error: "owner_only" };
}

/** 49b: owners remove someone. What they added stays. */
export async function removeMember(workspaceId: string, userId: string): Promise<Result> {
  const { supabase, user } = await me();
  const gate = await needsConfirm(user.id);
  if (gate) return gate;
  const { data, error } = await supabase.from("members").delete().eq("workspace_id", workspaceId).eq("user_id", userId).select("user_id");
  revalidatePath("/settings/members");
  if (error) return { ok: false, error: errorOf(error.message) };
  return data?.length ? { ok: true } : { ok: false, error: "owner_only" };
}

/** 49c: leave a team workspace, then back to the personal one. */
export async function leaveWorkspace(workspaceId: string): Promise<Result> {
  const { supabase, user } = await me();
  const { error } = await supabase.from("members").delete().eq("workspace_id", workspaceId).eq("user_id", user.id);
  if (error) return { ok: false, error: errorOf(error.message) };
  (await cookies()).delete(WS_COOKIE);
  revalidatePath("/home");
  return { ok: true };
}

/** 10: rename and logo. */
export async function updateWorkspace(workspaceId: string, patch: { name?: string; logo_path?: string | null }): Promise<Result> {
  const { supabase } = await me();
  const update: Record<string, unknown> = {};
  if (patch.name !== undefined) {
    const n = patch.name.trim().slice(0, 80);
    if (!n) return { ok: false, error: "name" };
    update.name = n;
  }
  if (patch.logo_path !== undefined) {
    if (patch.logo_path && !patch.logo_path.startsWith(`${workspaceId}/logo/`)) return { ok: false, error: "failed" };
    update.logo_path = patch.logo_path;
  }
  const { data, error } = await supabase.from("workspaces").update(update).eq("id", workspaceId).select("id");
  revalidatePath("/settings/workspace");
  if (error || !data?.length) return { ok: false, error: "owner_only" };
  return { ok: true };
}

/** 03 / 35b: accept. The invite must be live and for this account's email. */
export async function acceptInvite(token: string): Promise<Result<{ workspaceId: string }>> {
  const { user } = await me();
  const admin = supabaseAdmin();
  const { data: inv } = await admin.from("invites").select("id, workspace_id, email, role, expires_at, accepted_at").eq("token", token).maybeSingle();
  if (!inv || inv.accepted_at || new Date(inv.expires_at) < new Date()) return { ok: false, error: "expired" };
  if (inv.email.toLowerCase() !== (user.email ?? "").toLowerCase()) return { ok: false, error: "wrong_account" };
  const { data: existing } = await admin.from("members").select("role").eq("workspace_id", inv.workspace_id).eq("user_id", user.id).maybeSingle();
  // Free the invite's seat first, so the member takes it over.
  await admin.from("invites").update({ accepted_at: new Date().toISOString() }).eq("id", inv.id);
  if (!existing) {
    const { error } = await admin.from("members").insert({ workspace_id: inv.workspace_id, user_id: user.id, role: inv.role });
    if (error) {
      await admin.from("invites").update({ accepted_at: null }).eq("id", inv.id);
      return { ok: false, error: errorOf(error.message) };
    }
  }
  await switchWorkspace(inv.workspace_id);
  revalidatePath("/home");
  return { ok: true, workspaceId: inv.workspace_id };
}

export async function declineInvite(token: string): Promise<Result> {
  const { user } = await me();
  const admin = supabaseAdmin();
  const { data: inv } = await admin.from("invites").select("id, email").eq("token", token).maybeSingle();
  if (!inv || inv.email.toLowerCase() !== (user.email ?? "").toLowerCase()) return { ok: false, error: "failed" };
  await admin.from("invites").delete().eq("id", inv.id);
  return { ok: true };
}
