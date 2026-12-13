import "server-only";
import { createHash } from "node:crypto";
import { generateText, Output } from "ai";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { parseDoc } from "@/lib/bento/doc";

/*
 * Style briefs (64d): what AI agents read about a moodboard or project.
 * Written from the images, most important first: bento tiles (biggest, then top-left), then the rest of the references.
 * Runs on the server with the service role, after the response, so turning a board on never waits for the model.
 */

export type Target = { kind: "moodboard" | "project"; id: string };

/** Style briefs are paused ("Coming soon" in Settings). Turn this on to write briefs again; nothing else needs to change. */
export const BRIEFS_ENABLED = false;

const MODEL = "anthropic/claude-haiku-5.5";
const MAX_IMAGES = 12;

type Source = { workspaceId: string; name: string; paths: string[]; count: number; key: string };

/** The images a brief is written from, and a key that changes when they do. */
export async function briefSource(target: Target): Promise<Source | null> {
  const db = supabaseAdmin();
  const ordered = (layout: unknown, pathOf: Map<string, string>) =>
    [...parseDoc(layout).tiles]
      .sort((a, b) => b.w * b.h - a.w * a.h || a.y - b.y || a.x - b.x)
      .map((t) => pathOf.get(t.imageId))
      .filter(Boolean) as string[];

  if (target.kind === "moodboard") {
    const { data: mb } = await db.from("moodboards").select("name, workspace_id").eq("id", target.id).maybeSingle();
    if (!mb) return null;
    const [{ data: images }, { data: bento }] = await Promise.all([
      db.from("images").select("id, file_path").eq("moodboard_id", target.id).order("created_at"),
      db.from("bentos").select("layout").eq("moodboard_id", target.id).maybeSingle(),
    ]);
    const pathOf = new Map((images ?? []).map((i) => [i.id, i.file_path]));
    const all = [...new Set([...ordered(bento?.layout, pathOf), ...(images ?? []).map((i) => i.file_path)])];
    return finish(mb.workspace_id, mb.name, all, images?.length ?? 0);
  }

  const { data: p } = await db.from("projects").select("name, workspace_id").eq("id", target.id).maybeSingle();
  if (!p) return null;
  const { data: boards } = await db.from("moodboards").select("id").eq("project_id", target.id);
  const ids = (boards ?? []).map((b) => b.id);
  const [{ data: images }, { data: bentos }] = await Promise.all([
    ids.length ? db.from("images").select("id, file_path, moodboard_id").in("moodboard_id", ids).order("created_at") : Promise.resolve({ data: [] }),
    db.from("bentos").select("layout, project_id, moodboard_id").or(`project_id.eq.${target.id}${ids.length ? `,moodboard_id.in.(${ids.join(",")})` : ""}`),
  ]);
  const pathOf = new Map((images ?? []).map((i) => [i.id, i.file_path]));
  // The project bento (the chosen direction) leads; then each moodboard's bento; then everything else.
  const projectBento = (bentos ?? []).find((b) => b.project_id === target.id);
  const boardBentos = (bentos ?? []).filter((b) => b.moodboard_id);
  const all = [
    ...new Set([
      ...ordered(projectBento?.layout, pathOf),
      ...boardBentos.flatMap((b) => ordered(b.layout, pathOf)),
      ...(images ?? []).map((i) => i.file_path),
    ]),
  ];
  return finish(p.workspace_id, p.name, all, images?.length ?? 0);
}

function finish(workspaceId: string, name: string, all: string[], count: number): Source {
  const paths = all.slice(0, MAX_IMAGES);
  const key = createHash("sha256").update(paths.join("|")).digest("hex").slice(0, 32);
  return { workspaceId, name, paths, count, key };
}

const col = (t: Target) => (t.kind === "moodboard" ? "moodboard_id" : "project_id");

/**
 * Makes sure a brief exists and matches the images.
 * Returns true when a rewrite should run (the caller schedules `writeBrief` with `after`).
 * An edited brief is kept unless `force`.
 */
export async function needsBrief(target: Target, force = false): Promise<boolean> {
  if (!BRIEFS_ENABLED) return false;
  const db = supabaseAdmin();
  const src = await briefSource(target);
  if (!src) return false;
  const { data: row } = await db.from("style_briefs").select("id, status, edited, source_key, updated_at").eq(col(target), target.id).maybeSingle();
  // A brief stuck "writing" for over five minutes is treated as failed and retried.
  const stuck = row?.status === "writing" && Date.now() - new Date(row.updated_at).getTime() > 5 * 60_000;
  if (row && !force && !stuck) {
    if (row.status === "writing") return false;
    if (row.edited) return false;
    if (row.source_key === src.key && row.status === "ready") return false;
  }
  const fields = { status: "writing", source_key: src.key, image_count: src.count, updated_at: new Date().toISOString(), ...(force ? { edited: false } : {}) };
  if (row) await db.from("style_briefs").update(fields).eq("id", row.id);
  else await db.from("style_briefs").insert({ workspace_id: src.workspaceId, [col(target)]: target.id, ...fields });
  return true;
}

const schema = z.object({
  palette: z.array(z.string().regex(/^#[0-9A-Fa-f]{6}$/)).min(3).max(8).describe("The 5 or 6 colours that define the mood, most prominent first, as #RRGGBB"),
  brief: z
    .string()
    .describe(
      "60 to 90 words a designer or an AI agent could design from: overall feel, colour, materials and texture, light, type, layout and space, and what to avoid. Plain sentences, no headings, no lists, no hex codes.",
    ),
});

/** Writes the brief with the model. Safe to call from `after`; failures are recorded, never thrown. */
export async function writeBrief(target: Target): Promise<void> {
  if (!BRIEFS_ENABLED) return;
  const db = supabaseAdmin();
  try {
    const src = await briefSource(target);
    if (!src) return;
    if (!src.paths.length) {
      await db
        .from("style_briefs")
        .update({ status: "ready", brief: "", palette: [], written_at: new Date().toISOString(), updated_at: new Date().toISOString() })
        .eq(col(target), target.id);
      return;
    }
    const { data: signed } = await db.storage.from("images").createSignedUrls(src.paths, 10 * 60);
    const urls = (signed ?? []).map((s) => s.signedUrl).filter(Boolean) as string[];
    const { output } = await generateText({
      model: MODEL,
      output: Output.object({ schema }),
      system:
        "You write style briefs from moodboards for Depod. Describe the shared visual direction of the images, not each image. Be concrete and useful for making design decisions. Never mention people's identities, brand names or text that appears in the images.",
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: `${target.kind === "project" ? "Project" : "Moodboard"}: "${src.name}". The first images matter most.` },
            ...urls.map((u) => ({ type: "file" as const, data: new URL(u), mediaType: "image" })),
          ],
        },
      ],
    });
    await db
      .from("style_briefs")
      .update({
        status: "ready",
        brief: output.brief.trim(),
        palette: output.palette.map((h) => h.toUpperCase()),
        written_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq(col(target), target.id)
      .eq("source_key", src.key);
  } catch (e) {
    console.error("style brief failed", target, e);
    await db.from("style_briefs").update({ status: "failed", updated_at: new Date().toISOString() }).eq(col(target), target.id);
  }
}
