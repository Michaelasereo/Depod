import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { verifiedUser } from "@/lib/security/flow";
import { currentWorkspace, planLabel, displayName, workspaceLabel } from "@/lib/data/workspace";
import { logoUrls } from "@/components/app/AppHeader";
import { WorkspaceForm } from "./WorkspaceForm";

export const metadata: Metadata = { title: "Workspace · Depod" };

/* Figma 10 Workspace settings, 49c Leave workspace. */
export default function WorkspacePage() {
  return (
    <main className="flex max-w-[780px] flex-col gap-6">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-bg-subtle" />}>
        <Content />
      </Suspense>
    </main>
  );
}

async function Content() {
  const v = await verifiedUser();
  if (!v) redirect("/auth/continue");
  const ws = await currentWorkspace(v.supabase, v.user.id);
  if (!ws) redirect("/home");
  const { data: owners } = await v.supabase.from("members").select("user_id").eq("workspace_id", ws.id).eq("role", "owner");
  const { data: profile } = await v.supabase.from("profiles").select("name").eq("user_id", v.user.id).maybeSingle();
  const logo = (await logoUrls(v.supabase, [ws])).get(ws.id) ?? null;
  const name = workspaceLabel(ws, displayName(profile?.name, v.user.email));
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-display-40 text-text-primary">Workspace</h1>
        <p className="text-body-15 text-text-secondary">
          {name} · {planLabel(ws.plan)} plan
        </p>
      </div>
      <WorkspaceForm
        id={ws.id}
        name={ws.name}
        label={name}
        logo={logo}
        personal={ws.kind === "personal"}
        isOwner={ws.role === "owner"}
        onlyOwner={ws.role === "owner" && (owners?.length ?? 0) <= 1}
      />
    </>
  );
}
