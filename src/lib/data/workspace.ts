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
};

/** The workspace chosen in the switcher (50) is kept in this cookie. */
export const WS_COOKIE = "depod_ws";

/** Every workspace the user belongs to, personal first. */
export async function listWorkspaces(supabase: SupabaseClient, userId: string): Promise<Workspace[]> {
  const { data } = await supabase
    .from("members")
    .select("role, workspaces!inner(id, name, kind, plan, seat_limit, trial_ends_at, logo_path, created_at)")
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
  (name && name.trim()) || (email ? email.split("@")[0].replace(/[._-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "there");

export { initialsOf } from "../format";

/** "Michael (personal)" for the personal workspace, the team name otherwise. */
export const workspaceLabel = (w: Pick<Workspace, "kind" | "name">, userName: string) =>
  w.kind === "personal" ? `${userName.split(" ")[0]} (personal)` : w.name;

export const planLabel = (p: Plan) => ({ free: "Free", pro: "Pro", team: "Team", enterprise: "Enterprise" })[p];
