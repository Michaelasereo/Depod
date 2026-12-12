"use server";

import { verifiedUser } from "@/lib/security/flow";

export type Note = { id: string; text: string; href: string; read: boolean; createdAt: string; actor: string | null };

/** 26 Notifications: the latest 30, newest first. */
export async function listNotifications(): Promise<{ notes: Note[]; names: Record<string, string> }> {
  const v = await verifiedUser();
  if (!v) return { notes: [], names: {} };
  const { data } = await v.supabase.from("notifications").select("id, text, href, read_at, created_at, actor_id").order("created_at", { ascending: false }).limit(30);
  const actors = [...new Set((data ?? []).map((n) => n.actor_id).filter(Boolean))] as string[];
  const { data: named } = actors.length ? await v.supabase.rpc("people_names", { ids: actors }) : { data: [] };
  return {
    notes: (data ?? []).map((n) => ({ id: n.id, text: n.text, href: n.href, read: !!n.read_at, createdAt: n.created_at, actor: n.actor_id })),
    names: Object.fromEntries(((named ?? []) as { user_id: string; name: string }[]).map((n) => [n.user_id, n.name])),
  };
}

export async function markRead(id?: string) {
  const v = await verifiedUser();
  if (!v) return;
  const q = v.supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
  await (id ? q.eq("id", id) : q.eq("user_id", v.user.id));
}
