import type { Metadata } from "next";
import { Suspense } from "react";
import { after } from "next/server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { verifiedUser } from "@/lib/security/flow";
import { currentWorkspace } from "@/lib/data/workspace";
import { BRIEFS_ENABLED, needsBrief, writeBrief, type Target } from "@/lib/ai/brief";
import { AccessKeys, AvailableList, ConnectAgent, ConnectedAgents, type AgentRow, type AiRow, type KeyRow } from "./AgentsClient";

export const metadata: Metadata = { title: "AI agents · Depod" };

/* Figma 64a Settings · AI agents: Connect an agent, Connected agents, Access keys, Available to AI. */
export default function AiAgentsPage() {
  return (
    <main className="flex max-w-[780px] flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-display-40 text-text-primary">AI agents</h1>
        <p className="text-body-15 text-text-secondary">
          Let AI agents read the moodboards you choose, so they design with your taste. Agents can look, but never change anything.
        </p>
      </div>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-bg-subtle" />}>
        <Content />
      </Suspense>
    </main>
  );
}

async function Content() {
  const v = await verifiedUser();
  if (!v) redirect("/auth/continue?next=/settings/ai-agents");
  const { supabase, user } = v;
  const ws = await currentWorkspace(supabase, user.id);
  if (!ws) redirect("/home");

  const [{ data: boards }, { data: projects }, { data: sources }, { data: briefs }, { data: keys }, { data: agents }] = await Promise.all([
    supabase.from("moodboards").select("id, name, project_id").eq("workspace_id", ws.id),
    supabase.from("projects").select("id, name").eq("workspace_id", ws.id),
    supabase.from("ai_sources").select("moodboard_id, project_id").eq("user_id", user.id).eq("workspace_id", ws.id),
    supabase.from("style_briefs").select("moodboard_id, project_id, status, brief, palette, edited, image_count, written_at").eq("workspace_id", ws.id),
    supabase.from("access_keys").select("id, name, last4, created_at, last_used_at").eq("user_id", user.id).is("revoked_at", null).order("created_at"),
    supabase.from("agent_connections").select("id, name, host, created_at, last_used_at").eq("user_id", user.id).is("revoked_at", null).order("created_at"),
  ]);
  const ids = (boards ?? []).map((b) => b.id);
  const { data: images } = ids.length ? await supabase.from("images").select("moodboard_id").in("moodboard_id", ids) : { data: [] };
  const imagesIn = new Map<string, number>();
  for (const i of images ?? []) imagesIn.set(i.moodboard_id, (imagesIn.get(i.moodboard_id) ?? 0) + 1);

  const on = new Set((sources ?? []).map((s) => s.moodboard_id ?? s.project_id));
  const briefOf = (t: Target) => (briefs ?? []).find((b) => (t.kind === "moodboard" ? b.moodboard_id : b.project_id) === t.id);

  // Briefs for boards that are on follow their images: rewrite in the background when they've changed (unless edited).
  const stale: Target[] = [];
  for (const id of on) {
    if (!id) continue;
    const t: Target = { kind: ids.includes(id) ? "moodboard" : "project", id };
    if (await needsBrief(t)) stale.push(t);
  }
  if (stale.length) after(() => Promise.all(stale.map(writeBrief)));
  // Re-read the briefs we just marked as writing so the rows say so.
  const fresh = stale.length
    ? (await supabase.from("style_briefs").select("moodboard_id, project_id, status, brief, palette, edited, image_count, written_at").eq("workspace_id", ws.id)).data ?? []
    : briefs ?? [];
  const briefFor = (t: Target) => fresh.find((b) => (t.kind === "moodboard" ? b.moodboard_id : b.project_id) === t.id) ?? briefOf(t);

  const rows: AiRow[] = [
    ...(projects ?? []).map((p) => {
      const n = (boards ?? []).filter((b) => b.project_id === p.id).length;
      return { kind: "project" as const, id: p.id, name: p.name, detail: `Project · ${n} moodboard${n === 1 ? "" : "s"}` };
    }),
    ...(boards ?? []).map((b) => {
      const n = imagesIn.get(b.id) ?? 0;
      return { kind: "moodboard" as const, id: b.id, name: b.name, detail: `Moodboard · ${n} image${n === 1 ? "" : "s"}` };
    }),
  ]
    .map((r) => {
      const b = briefFor(r);
      return {
        ...r,
        on: on.has(r.id),
        brief: b ? { status: b.status as "writing" | "ready" | "failed", text: b.brief, palette: b.palette ?? [], edited: b.edited, imageCount: b.image_count, writtenAt: b.written_at } : null,
      };
    })
    // On first; projects before moodboards; then by name.
    .sort((a, b) => Number(b.on) - Number(a.on) || (a.kind === b.kind ? 0 : a.kind === "project" ? -1 : 1) || a.name.localeCompare(b.name));

  const canEdit = ws.role === "owner" || ws.role === "editor";
  const h = await headers();
  const link = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}/mcp`;
  const agentRows: AgentRow[] = (agents ?? []).map((a) => ({ id: a.id, name: a.name, host: a.host, createdAt: a.created_at, lastUsedAt: a.last_used_at }));
  const keyRows: KeyRow[] = (keys ?? []).map((k) => ({ id: k.id, name: k.name, last4: k.last4, createdAt: k.created_at, lastUsedAt: k.last_used_at }));
  return (
    <>
      <ConnectAgent link={link} />
      <ConnectedAgents agents={agentRows} />
      <AccessKeys keys={keyRows} />
      <section className="flex flex-col gap-4">
        <h2 className="text-heading-20 text-text-primary">Available to AI</h2>
        <AvailableList rows={rows} canEdit={canEdit} briefsOn={BRIEFS_ENABLED} />
      </section>
    </>
  );
}
