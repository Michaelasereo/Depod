import "server-only";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Plan } from "./plans";

export type Role = "owner" | "editor" | "viewer";
export type Workspace = {
  id: string;
  name: string;
  kind: "personal" | "team";
  plan: Plan;
  role: Role;
  seat_limit: number | null;
  trial_ends_at: string | null;
  logo_path: string | null;
  billing_status: "none" | "active" | "past_due" | "read_only";
  billing_interval: "month" | "year" | null;
  renews_at: string | null;
  grace_until: string | null;
  cancel_at_period_end: boolean;
  card_brand: string | null;
  card_last4: string | null;
  card_exp: string | null;
};

/** The workspace chosen in the switcher (50) is kept in this cookie. */
export const WS_COOKIE = "depod_ws";

/** Every workspace the user belongs to, personal first. */
export async function listWorkspaces(supabase: SupabaseClient, userId: string): Promise<Workspace[]> {
  const { data } = await supabase
    .from("members")
    .select(
      "role, workspaces!inner(id, name, kind, plan, seat_limit, trial_ends_at, logo_path, billing_status, billing_interval, renews_at, grace_until, cancel_at_period_end, card_brand, card_last4, card_exp, created_at)",
    )
    .eq("user_id", userId);
  type Row = { role: Role; workspaces: Omit<Workspace, "role"> & { created_at: string } };
  return ((data ?? []) as unknown as Row[])
    .map((r) => ({ ...r.workspaces, role: r.role }))
    .sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "personal" ? -1 : 1));
}

/** The workspace Home, Projects and Settings show: the switcher's choice, or the personal one. */
export async function currentWorkspace(supabase: SupabaseClient, userId: string): Promise<Workspace | null> {
  const all = await listWorkspaces(supabase, userId);
  const chosen = (await cookies()).get(WS_COOKIE)?.value;
  return all.find((w) => w.id === chosen) ?? all.find((w) => w.kind === "personal") ?? all[0] ?? null;
}

export const displayName = (name: string | null | undefined, email: string | null | undefined) =>
  (name && name.trim()) ||
  (email
    ? email
        .split("@")[0]
        .replace(/[._-]+/g, " ")
        .replace(/\b\w/g, (c) => c.toUpperCase())
    : "there");

export { initialsOf } from "../format";

/** "Michael (personal)" for the personal workspace, the team name otherwise. */
export const workspaceLabel = (w: Pick<Workspace, "kind" | "name">, userName: string) =>
  w.kind === "personal" ? `${userName.split(" ")[0]} (personal)` : w.name;

export const planLabel = (p: Plan) => ({ free: "Free", pro: "Pro", team: "Team", enterprise: "Enterprise" })[p];

/** Team features (roles, comments, reactions, direction) are on for team workspaces on Team or Enterprise, trial included. */
export const isCollab = (w: Pick<Workspace, "kind" | "plan">) => w.kind === "team" && (w.plan === "team" || w.plan === "enterprise");

export const daysLeft = (iso: string | null) => (iso ? Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 864e5)) : 0);

/** "3 Dec" or "26 Dec 2026". */
export const shortDate = (iso: string | null, year = false) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" }) : "";

/** Which plan notice (51a, 51b, 52a, 52b) the workspace shows, if any. */
export function noticeFor(w: Workspace, label: string) {
  if (w.billing_status === "read_only") return { kind: "read_only" as const, workspace: label };
  if (w.billing_status === "past_due") return { kind: "grace" as const, by: shortDate(w.grace_until) };
  if (w.kind === "team" && w.plan === "team" && w.billing_status === "none" && w.trial_ends_at && new Date(w.trial_ends_at) > new Date())
    return { kind: "trial" as const, days: daysLeft(w.trial_ends_at) };
  if (w.kind === "team" && w.plan === "free" && w.trial_ends_at && new Date(w.trial_ends_at) <= new Date())
    return { kind: "trial_ended" as const, workspace: label };
  return null;
}
