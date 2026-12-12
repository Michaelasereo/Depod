"use server";

import { redirect } from "next/navigation";
import { verifiedUser } from "@/lib/security/flow";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { displayName } from "@/lib/data/workspace";
import { shareCol, shareState, type ShareKind } from "@/lib/data/share";

/*
 * 16 Share, link section. On: reuse the live link or make one. Off: revoke every live link,
 * so a copied link stops working at once (08 shows No access, 24).
 */
export async function setShareLink(kind: ShareKind, id: string, on: boolean) {
  const v = await verifiedUser();
  if (!v) redirect("/auth/continue");
  const { supabase, user } = v;
  if (kind !== "moodboard" && kind !== "project") throw new Error("bad_kind");
  const col = shareCol(kind);
  if (on) {
    const now = await shareState(supabase, kind, id);
    if (now.enabled) return now;
    const { error } = await supabase.from("share_links").insert({ [col]: id, created_by: user.id });
    if (error) throw new Error("share_failed");
  } else {
    const { error } = await supabase.from("share_links").update({ revoked: true }).eq(col, id).eq("revoked", false);
    if (error) throw new Error("share_failed");
  }
  return shareState(supabase, kind, id);
}

/** 16: the people section. Everyone in the workspace can see a moodboard or project there. */
export async function sharePeople(workspaceId: string) {
  const v = await verifiedUser();
  if (!v) redirect("/auth/continue");
  const { supabase, user } = v;
  const [{ data: ws }, { data: rows }] = await Promise.all([
    supabase.from("workspaces").select("kind").eq("id", workspaceId).maybeSingle(),
    supabase.from("members").select("user_id, role").eq("workspace_id", workspaceId),
  ]);
  if (!ws) return null;
  const admin = supabaseAdmin();
  const ids = (rows ?? []).map((r) => r.user_id);
  const { data: profiles } = ids.length ? await admin.from("profiles").select("user_id, name").in("user_id", ids) : { data: [] };
  const people = await Promise.all(
    (rows ?? []).map(async (r) => {
      const { data } = await admin.auth.admin.getUserById(r.user_id);
      const email = data.user?.email ?? "";
      return {
        userId: r.user_id,
        role: r.role as "owner" | "editor" | "viewer",
        email,
        name: displayName(profiles?.find((p) => p.user_id === r.user_id)?.name, email),
        you: r.user_id === user.id,
      };
    }),
  );
  const order = { owner: 0, editor: 1, viewer: 2 } as const;
  people.sort((a, b) => Number(b.you) - Number(a.you) || order[a.role] - order[b.role] || a.name.localeCompare(b.name));
  return { personal: ws.kind === "personal", isOwner: people.find((p) => p.you)?.role === "owner", people };
}
