import { HomeSkeleton } from "@/components/app/skeletons";
import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { verifiedUser } from "@/lib/security/flow";
import { currentWorkspace, listWorkspaces } from "@/lib/data/workspace";
import { parseDoc } from "@/lib/bento/doc";
import { ago, plural } from "@/lib/format";
import { AppHeader } from "@/components/app/AppHeader";
import { MoodboardCard } from "@/components/app/app";
import { EmptyState } from "@/components/ui/overlays";

export const metadata: Metadata = { title: "Shared with me · Depod" };

/* Moodboards other people made in your team workspaces, newest first. */
export default function SharedPage() {
  return (
    <div className="min-h-screen bg-bg-canvas">
      <Suspense fallback={<HomeSkeleton />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  const v = await verifiedUser();
  if (!v) redirect("/auth/continue?next=/shared");
  const { supabase, user } = v;
  const [ws, all] = await Promise.all([currentWorkspace(supabase, user.id), listWorkspaces(supabase, user.id)]);
  if (!ws) redirect("/home");
  const teams = all.filter((w) => w.kind === "team");
  const { data: boards } = teams.length
    ? await supabase
        .from("moodboards")
        .select("id, name, workspace_id, updated_at")
        .in(
          "workspace_id",
          teams.map((t) => t.id),
        )
        .neq("created_by", user.id)
        .order("updated_at", { ascending: false })
        .limit(60)
    : { data: [] };
  const ids = (boards ?? []).map((b) => b.id);
  const [{ data: images }, { data: bentos }] = ids.length
    ? await Promise.all([supabase.from("images").select("id, moodboard_id, file_path").in("moodboard_id", ids), supabase.from("bentos").select("moodboard_id, layout").in("moodboard_id", ids)])
    : [{ data: [] }, { data: [] }];
  const pathOf = new Map((images ?? []).map((i) => [i.id, i.file_path]));
  const thumbs = new Map<string, string[]>();
  for (const b of boards ?? []) {
    const doc = parseDoc(bentos?.find((x) => x.moodboard_id === b.id)?.layout);
    const list = [...[...doc.tiles].sort((a, c) => a.y - c.y || a.x - c.x).map((t) => pathOf.get(t.imageId)), ...(images ?? []).filter((i) => i.moodboard_id === b.id).map((i) => i.file_path)];
    thumbs.set(b.id, [...new Set(list.filter(Boolean) as string[])].slice(0, 7));
  }
  const paths = [...new Set([...thumbs.values()].flat())];
  const { data: signed } = paths.length ? await supabase.storage.from("images").createSignedUrls(paths, 60 * 60 * 6) : { data: [] };
  const urlOf = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  const wsName = new Map(teams.map((t) => [t.id, t.name]));

  return (
    <>
      <AppHeader supabase={supabase} user={user} current="shared" workspaceId={ws.id} />
      <main className="mx-auto flex max-w-[1440px] flex-col gap-8 px-12 pb-20 pt-14">
        <div className="flex flex-col gap-1">
          <h1 className="text-display-40 text-text-primary">Shared with me</h1>
          <p className="text-body-15 text-text-secondary">{boards?.length ? plural(boards.length, "moodboard") : "Moodboards your team makes show up here."}</p>
        </div>
        {!boards?.length ? (
          <div className="flex justify-center pt-10">
            <EmptyState illustration="shared-none" title="Nothing shared yet" body="When someone in your team workspaces makes a moodboard, it shows up here." />
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-6">
            {boards.map((b) => (
              <MoodboardCard
                key={b.id}
                href={`/m/${b.id}`}
                name={b.name}
                details={`${wsName.get(b.workspace_id) ?? ""} · edited ${ago(b.updated_at)}`}
                images={(thumbs.get(b.id) ?? []).map((p) => urlOf.get(p) ?? "").filter(Boolean)}
              />
            ))}
          </div>
        )}
      </main>
    </>
  );
}
