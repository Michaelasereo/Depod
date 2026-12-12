import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { verifiedUser } from "@/lib/security/flow";
import { currentWorkspace } from "@/lib/data/workspace";
import { SaveTryBoard } from "./SaveTryBoard";

export const metadata: Metadata = { title: "Saving your board · Depod" };

/* After signing up from 33: the demo board becomes Untitled moodboard in a new project, then Export opens. */
export default function SavePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-bg-canvas p-6">
      <Suspense fallback={null}>
        <Content />
      </Suspense>
    </main>
  );
}

async function Content() {
  const v = await verifiedUser();
  if (!v) redirect("/auth/continue?next=/try/save");
  const ws = await currentWorkspace(v.supabase, v.user.id);
  if (!ws) redirect("/home");
  return <SaveTryBoard workspaceId={ws.id} />;
}
