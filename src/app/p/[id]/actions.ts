"use server";

import { cleanCrop } from "@/lib/bento/layout";

import { redirect } from "next/navigation";
import { verifiedUser } from "@/lib/security/flow";
import { parseDoc, type BentoDoc } from "@/lib/bento/doc";

/* Saves for the project canvas. Row-level security decides who may write; this only shapes the data. */
export async function saveProjectBento(projectId: string, doc: BentoDoc) {
  const v = await verifiedUser();
  if (!v) redirect("/auth/continue");
  const { supabase } = v;
  // Only images from this project's moodboards may sit in its bento.
  const { data: boards } = await supabase.from("moodboards").select("id").eq("project_id", projectId);
  const ids = (boards ?? []).map((b) => b.id);
  const { data: imgs } = ids.length ? await supabase.from("images").select("id").in("moodboard_id", ids) : { data: [] };
  const valid = new Set((imgs ?? []).map((i) => i.id));
  const tiles = (doc.tiles ?? [])
    .filter((t) => valid.has(t.imageId))
    .map((t) => ({
      imageId: t.imageId,
      x: Math.max(0, Math.floor(t.x)),
      y: Math.max(0, Math.floor(t.y)),
      w: Math.min(4, Math.max(1, Math.floor(t.w))),
      h: Math.min(8, Math.max(1, Math.floor(t.h))),
      locked: !!t.locked,
      ...(cleanCrop(t.crop) ? { crop: cleanCrop(t.crop) } : {}),
    }));
  const { error } = await supabase
    .from("bentos")
    .update({ layout: { v: 1, seed: Math.floor(Number(doc.seed) || 1), tiles } })
    .eq("project_id", projectId);
  if (error) throw new Error("save_failed");
  await supabase.from("projects").update({ updated_at: new Date().toISOString() }).eq("id", projectId);
}

/** 44a: snapshot the project bento as a version, then lock it. Owners only (row-level security and the trigger). */
export async function lockDirection(projectId: string) {
  const v = await verifiedUser();
  if (!v) redirect("/auth/continue");
  const { supabase, user } = v;
  const { data: b } = await supabase.from("bentos").select("id, layout").eq("project_id", projectId).single();
  if (!b) throw new Error("not_found");
  const { data: ver, error } = await supabase
    .from("bento_versions")
    .insert({ bento_id: b.id, layout: b.layout, locked_by: user.id })
    .select("id, locked_at")
    .single();
  if (error || !ver) throw new Error("owner_only");
  const { error: e2 } = await supabase.from("bentos").update({ locked: true }).eq("id", b.id);
  if (e2) throw new Error("owner_only");
  const { data: prof } = await supabase.from("profiles").select("name").eq("user_id", user.id).maybeSingle();
  return { id: ver.id, lockedAt: ver.locked_at as string, by: prof?.name || user.email || "You", tiles: parseDoc(b.layout).tiles };
}

/** 45a: unlock. The version stays in History. */
export async function unlockDirection(projectId: string) {
  const v = await verifiedUser();
  if (!v) redirect("/auth/continue");
  const { data, error } = await v.supabase.from("bentos").update({ locked: false }).eq("project_id", projectId).select("id");
  if (error || !data?.length) throw new Error("owner_only");
}
