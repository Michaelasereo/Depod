import "server-only";
import { after } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { parseDoc } from "@/lib/bento/doc";
import { BRIEFS_ENABLED, needsBrief, writeBrief, type Target } from "@/lib/ai/brief";

/*
 * What an agent may read (64). Everything here runs with the service role, so every read checks, explicitly:
 * the person turned this moodboard or project on (a project covers its moodboards), and they're still a member of its workspace.
 */

type Db = ReturnType<typeof supabaseAdmin>;

export async function allowed(db: Db, userId: string) {
  const [{ data: sources }, { data: members }] = await Promise.all([
    db.from("ai_sources").select("workspace_id, moodboard_id, project_id").eq("user_id", userId),
    db.from("members").select("workspace_id").eq("user_id", userId),
  ]);
  const inWs = new Set((members ?? []).map((m) => m.workspace_id));
  const live = (sources ?? []).filter((s) => inWs.has(s.workspace_id));
  return {
    boards: new Set(live.map((s) => s.moodboard_id).filter(Boolean) as string[]),
    projects: new Set(live.map((s) => s.project_id).filter(Boolean) as string[]),
    workspaces: inWs,
  };
}
type Allowed = Awaited<ReturnType<typeof allowed>>;

const canReadBoard = (a: Allowed, b: { id: string; project_id: string | null; workspace_id: string }) =>
  a.workspaces.has(b.workspace_id) && (a.boards.has(b.id) || (!!b.project_id && a.projects.has(b.project_id)));

/** Keeps briefs in step with their images; a stale one is rewritten after this response. */
async function freshen(targets: Target[]) {
  const stale: Target[] = [];
  for (const t of targets) if (await needsBrief(t)) stale.push(t);
  if (stale.length) after(() => Promise.all(stale.map(writeBrief)));
}

async function briefs(db: Db, boardIds: string[], projectIds: string[]) {
  const ors = [boardIds.length ? `moodboard_id.in.(${boardIds.join(",")})` : "", projectIds.length ? `project_id.in.(${projectIds.join(",")})` : ""].filter(Boolean);
  if (!ors.length) return new Map<string, { status: string; brief: string; palette: string[] }>();
  const { data } = await db.from("style_briefs").select("moodboard_id, project_id, status, brief, palette").or(ors.join(","));
  return new Map((data ?? []).map((b) => [(b.moodboard_id ?? b.project_id) as string, { status: b.status, brief: b.brief, palette: b.palette ?? [] }]));
}
const briefOut = (b?: { status: string; brief: string; palette: string[] }) =>
  !BRIEFS_ENABLED
    ? {}
    : !b || b.status === "writing"
    ? { style_brief: null, palette: b?.palette ?? [], note: "The style brief is being written. Ask again in a minute." }
    : b.status === "failed"
      ? { style_brief: null, palette: [], note: "Depod couldn't write a style brief for this one. Use the images." }
      : { style_brief: b.brief, palette: b.palette };

const reactionCounts = (rows: { moodboard_id: string; emoji: string }[], id: string) => {
  const out: Record<string, number> = {};
  for (const r of rows) if (r.moodboard_id === id) out[r.emoji] = (out[r.emoji] ?? 0) + 1;
  return out;
};

/** list_moodboards */
export async function listSources(userId: string) {
  const db = supabaseAdmin();
  const a = await allowed(db, userId);
  const [{ data: projects }, { data: boards }] = await Promise.all([
    a.projects.size ? db.from("projects").select("id, name, workspace_id").in("id", [...a.projects]) : Promise.resolve({ data: [] }),
    db
      .from("moodboards")
      .select("id, name, project_id, workspace_id")
      .or([a.boards.size ? `id.in.(${[...a.boards].join(",")})` : "", a.projects.size ? `project_id.in.(${[...a.projects].join(",")})` : ""].filter(Boolean).join(",") || "id.is.null"),
  ]);
  const visibleBoards = (boards ?? []).filter((b) => canReadBoard(a, b));
  const visibleProjects = (projects ?? []).filter((p) => a.workspaces.has(p.workspace_id));
  const ids = visibleBoards.map((b) => b.id);
  const [{ data: images }, { data: wss }, bmap] = await Promise.all([
    ids.length ? db.from("images").select("moodboard_id").in("moodboard_id", ids) : Promise.resolve({ data: [] }),
    db.from("workspaces").select("id, name").in("id", [...a.workspaces]),
    briefs(db, visibleBoards.filter((b) => a.boards.has(b.id)).map((b) => b.id), visibleProjects.map((p) => p.id)),
  ]);
  const wsName = new Map((wss ?? []).map((w) => [w.id, w.name]));
  const count = (id: string) => (images ?? []).filter((i) => i.moodboard_id === id).length;
  return {
    projects: visibleProjects.map((p) => ({
      id: p.id,
      name: p.name,
      workspace: wsName.get(p.workspace_id),
      moodboards: visibleBoards.filter((b) => b.project_id === p.id).map((b) => ({ id: b.id, name: b.name, image_count: count(b.id) })),
      ...briefOut(bmap.get(p.id)),
    })),
    // Moodboards turned on by themselves. One inside a project that's on is listed under that project only.
    moodboards: visibleBoards
      .filter((b) => a.boards.has(b.id) && !(b.project_id && a.projects.has(b.project_id)))
      .map((b) => ({ id: b.id, name: b.name, workspace: wsName.get(b.workspace_id), image_count: count(b.id), ...briefOut(bmap.get(b.id)) })),
  };
}

type Img = { id: string; name: string | null; file_path: string; width: number | null; height: number | null };

/** Images in order of importance: bento tiles (biggest, then top-left), then the rest. */
function rank(images: Img[], layout: unknown) {
  const tiles = [...parseDoc(layout).tiles].sort((a, b) => b.w * b.h - a.w * a.h || a.y - b.y || a.x - b.x);
  const byId = new Map(images.map((i) => [i.id, i]));
  const inBento = tiles.map((t) => byId.get(t.imageId)).filter(Boolean) as Img[];
  const rest = images.filter((i) => !tiles.some((t) => t.imageId === i.id));
  return { tiles, ordered: [...inBento, ...rest] };
}

async function signed(db: Db, paths: string[]) {
  if (!paths.length) return new Map<string, string>();
  const { data } = await db.storage.from("images").createSignedUrls(paths, 60 * 60);
  return new Map((data ?? []).map((s) => [s.path as string, s.signedUrl as string]));
}

/** get_moodboard */
export async function readMoodboard(userId: string, id: string) {
  const db = supabaseAdmin();
  const a = await allowed(db, userId);
  const { data: mb } = await db.from("moodboards").select("id, name, project_id, workspace_id").eq("id", id).maybeSingle();
  if (!mb || !canReadBoard(a, mb)) return null;
  await freshen([{ kind: "moodboard", id }]);
  const [{ data: images }, { data: bento }, { data: reactions }, bmap, { data: project }] = await Promise.all([
    db.from("images").select("id, name, file_path, width, height").eq("moodboard_id", id).order("created_at"),
    db.from("bentos").select("layout").eq("moodboard_id", id).maybeSingle(),
    db.from("reactions").select("moodboard_id, emoji").eq("moodboard_id", id),
    briefs(db, [id], []),
    mb.project_id && a.projects.has(mb.project_id) ? db.from("projects").select("id, name").eq("id", mb.project_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const { tiles, ordered } = rank(images ?? [], bento?.layout);
  const urls = await signed(db, ordered.map((i) => i.file_path));
  return {
    id: mb.id,
    name: mb.name,
    project: project ? { id: project.id, name: project.name } : null,
    ...briefOut(bmap.get(id)),
    reactions: reactionCounts(reactions ?? [], id),
    bento: {
      about: "The bento is the person's own pick and arrangement. Bigger tiles matter more. Grid units; x and y from the top-left.",
      tiles: tiles.map((t, i) => ({ rank: i + 1, image_id: t.imageId, x: t.x, y: t.y, w: t.w, h: t.h })),
    },
    images: ordered.map((i) => ({
      id: i.id,
      width: i.width,
      height: i.height,
      in_bento: tiles.some((t) => t.imageId === i.id),
      url: urls.get(i.file_path) ?? null,
    })),
    urls_expire_in: "1 hour",
  };
}

/** get_project */
export async function readProject(userId: string, id: string) {
  const db = supabaseAdmin();
  const a = await allowed(db, userId);
  const { data: p } = await db.from("projects").select("id, name, workspace_id").eq("id", id).maybeSingle();
  if (!p || !a.projects.has(id) || !a.workspaces.has(p.workspace_id)) return null;
  const { data: boards } = await db.from("moodboards").select("id, name").eq("project_id", id).order("created_at");
  const ids = (boards ?? []).map((b) => b.id);
  await freshen([{ kind: "project", id }]);
  const [{ data: images }, { data: bento }, { data: reactions }, bmap] = await Promise.all([
    ids.length ? db.from("images").select("id, name, file_path, width, height, moodboard_id").in("moodboard_id", ids) : Promise.resolve({ data: [] }),
    db.from("bentos").select("layout, locked").eq("project_id", id).maybeSingle(),
    ids.length ? db.from("reactions").select("moodboard_id, emoji").in("moodboard_id", ids) : Promise.resolve({ data: [] }),
    briefs(db, [], [id]),
  ]);
  const { tiles, ordered } = rank(images ?? [], bento?.layout);
  const direction = ordered.filter((i) => tiles.some((t) => t.imageId === i.id));
  const urls = await signed(db, direction.map((i) => i.file_path));
  return {
    id: p.id,
    name: p.name,
    ...briefOut(bmap.get(id)),
    direction: {
      about: bento?.locked
        ? "The team locked this bento as the chosen direction. Follow it over the individual moodboards."
        : "The project bento: the images picked from its moodboards so far. Not locked yet.",
      locked: !!bento?.locked,
      tiles: tiles.map((t, i) => ({ rank: i + 1, image_id: t.imageId, x: t.x, y: t.y, w: t.w, h: t.h })),
      images: direction.map((i) => ({ id: i.id, width: i.width, height: i.height, url: urls.get(i.file_path) ?? null })),
    },
    moodboards: (boards ?? []).map((b) => ({
      id: b.id,
      name: b.name,
      image_count: (images ?? []).filter((i) => i.moodboard_id === b.id).length,
      reactions: reactionCounts(reactions ?? [], b.id),
      read_with: "get_moodboard",
    })),
    urls_expire_in: "1 hour",
  };
}

const MAX_BYTES = 1_500_000;

/** view_images: the most important images as image content, so the agent can see them. */
export async function viewImages(userId: string, id: string, limit: number) {
  const board = await readMoodboard(userId, id);
  const project = board ? null : await readProject(userId, id);
  if (!board && !project) return null;
  const db = supabaseAdmin();
  const list = board ? board.images : project!.direction.images;
  const ids = list.slice(0, limit).map((i) => i.id);
  const { data: rows } = ids.length ? await db.from("images").select("id, file_path").in("id", ids) : { data: [] };
  const out: Array<{ id: string; data?: string; mimeType?: string; skipped?: string }> = [];
  for (const i of list.slice(0, limit)) {
    const path = rows?.find((r) => r.id === i.id)?.file_path;
    if (!path) continue;
    const { data: blob } = await db.storage.from("images").download(path);
    if (!blob) continue;
    if (blob.size > MAX_BYTES) {
      out.push({ id: i.id, skipped: "Too large to send inline; open its url instead." });
      continue;
    }
    const type = blob.type && blob.type.startsWith("image/") ? blob.type : "image/jpeg";
    out.push({ id: i.id, data: Buffer.from(await blob.arrayBuffer()).toString("base64"), mimeType: type });
  }
  return { name: board?.name ?? project!.name, images: out };
}
