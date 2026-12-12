import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { displayName, initialsOf, listWorkspaces, planLabel, workspaceLabel, type Workspace } from "@/lib/data/workspace";
import { TopNav } from "./app";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";
import { NotificationsBell } from "./NotificationsBell";

/** Signed URLs for workspace logos (switcher squares, Workspace settings). */
export async function logoUrls(supabase: SupabaseClient, list: Pick<Workspace, "id" | "logo_path">[]) {
  const paths = list.map((w) => w.logo_path).filter((p): p is string => !!p);
  const { data } = paths.length ? await supabase.storage.from("images").createSignedUrls(paths, 60 * 60 * 6) : { data: [] };
  const byPath = new Map((data ?? []).map((s) => [s.path, s.signedUrl]));
  return new Map(list.map((w) => [w.id, w.logo_path ? (byPath.get(w.logo_path) ?? null) : null]));
}

/** The app's top bar with the workspace switcher, for Home, Projects and Settings. */
export async function AppHeader({
  supabase,
  user,
  current,
  workspaceId,
}: {
  supabase: SupabaseClient;
  user: User;
  current?: "home" | "projects" | "shared";
  workspaceId: string;
}) {
  const [{ data: profile }, all, { count }] = await Promise.all([
    supabase.from("profiles").select("name").eq("user_id", user.id).maybeSingle(),
    listWorkspaces(supabase, user.id),
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
  ]);
  const name = displayName(profile?.name, user.email);
  const logos = await logoUrls(supabase, all);
  const items = all.map((w) => ({ id: w.id, label: workspaceLabel(w, name), plan: planLabel(w.plan), kind: w.kind, logo: logos.get(w.id) ?? null }));
  const label = items.find((i) => i.id === workspaceId)?.label ?? "Workspace";
  return (
    <TopNav
      current={current}
      workspace={label}
      initials={initialsOf(name)}
      switcher={<WorkspaceSwitcher items={items} currentId={workspaceId} label={label} />}
      bell={<NotificationsBell userId={user.id} initialUnread={count ?? 0} />}
    />
  );
}
