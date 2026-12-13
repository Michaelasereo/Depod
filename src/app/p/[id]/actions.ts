"use server";

import { cleanCrop } from "@/lib/bento/layout";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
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

/** 47a: a moodboard in the picker. `fromProject` names the project it would leave. */
export type AddCandidate = { id: string; name: string; imageCount: number; fromProject: string | null; thumbs: string[] };

/** 47a: moodboards in this project's workspace that aren't in it yet. Loaded when the dialog opens. */
export async function listAddCandidates(projectId: string): Promise<AddCandidate[]> {
  const v = await verifiedUser();
  if (!v) redirect(`/auth/continue?next=/p/${projectId}`);
  const { supabase } = v;
  const { data: project } = await supabase.from("projects").select("workspace_id").eq("id", projectId).maybeSingle();
  if (!project) return [];
  const [{ data: boards }, { data: projects }] = await Promise.all([
    supabase.from("moodboards").select("id, name, project_id, updated_at").eq("workspace_id", project.workspace_id).order("updated_at", { ascending: false }),
    supabase.from("projects").select("id, name").eq("workspace_id", project.workspace_id),
  ]);
  const others = (boards ?? []).filter((b) => b.project_id !== projectId);
  if (!others.length) return [];
  const ids = others.map((b) => b.id);
  const [{ data: images }, { data: bentos }] = await Promise.all([
    supabase.from("images").select("id, moodboard_id, file_path").in("moodboard_id", ids),
    supabase.from("bentos").select("moodboard_id, layout").in("moodboard_id", ids),
  ]);
  // Thumbnails: the first three tiles of each bento, or its first references (same rule as Home cards).
  const pathOf = new Map((images ?? []).map((i) => [i.id, i.file_path]));
  const thumbs = new Map<string, string[]>();
  for (const b of others) {
    const doc = parseDoc(bentos?.find((x) => x.moodboard_id === b.id)?.layout);
    const fromBento = [...doc.tiles].sort((a, c) => a.y - c.y || a.x - c.x).map((t) => pathOf.get(t.imageId));
    const fromRefs = (images ?? []).filter((i) => i.moodboard_id === b.id).map((i) => i.file_path);
    thumbs.set(b.id, [...new Set([...fromBento, ...fromRefs].filter(Boolean) as string[])].slice(0, 3));
  }
  const paths = [...new Set([...thumbs.values()].flat())];
  const { data: signed } = paths.length ? await supabase.storage.from("images").createSignedUrls(paths, 60 * 60) : { data: [] };
  const urlOf = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  const projectName = new Map((projects ?? []).map((p) => [p.id, p.name]));
  return others.map((b) => ({
    id: b.id,
    name: b.name,
    imageCount: (images ?? []).filter((i) => i.moodboard_id === b.id).length,
    fromProject: b.project_id ? projectName.get(b.project_id) ?? "another project" : null,
    thumbs: (thumbs.get(b.id) ?? []).map((p) => urlOf.get(p) ?? "").filter(Boolean),
  }));
}

/** 47a: move the picked moodboards into this project. Only boards from the same workspace; row-level security decides who may. */
export async function addMoodboardsToProject(projectId: string, ids: string[]): Promise<{ ok: boolean }> {
  const v = await verifiedUser();
  if (!v) redirect(`/auth/continue?next=/p/${projectId}`);
  const { supabase } = v;
  const clean = [...new Set(ids)].filter((id) => typeof id === "string").slice(0, 200);
  if (!clean.length) return { ok: true };
  const { data: project } = await supabase.from("projects").select("workspace_id").eq("id", projectId).maybeSingle();
  if (!project) return { ok: false };
  const { data, error } = await supabase
    .from("moodboards")
    .update({ project_id: projectId })
    .in("id", clean)
    .eq("workspace_id", project.workspace_id)
    .select("id");
  if (error || (data ?? []).length !== clean.length) return { ok: false };
  revalidatePath(`/p/${projectId}`);
  revalidatePath("/home");
  revalidatePath("/projects");
  return { ok: true };
}
