import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { verifiedUser } from "@/lib/security/flow";
import { currentWorkspace, displayName, workspaceLabel } from "@/lib/data/workspace";
import { paystackReady } from "@/lib/billing/paystack";
import { PlansClient } from "./PlansClient";

export const metadata: Metadata = { title: "Plans · Depod" };

/* Figma 12 Plans, 53 Downgrade: choose 3 moodboards. */
export default function PlansPage() {
  return (
    <main className="flex max-w-[1040px] flex-col gap-6">
      <Suspense fallback={<div className="h-[560px] animate-pulse rounded-2xl bg-bg-subtle" />}>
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
  const [{ data: profile }, { count }, { data: boards }] = await Promise.all([
    v.supabase.from("profiles").select("name").eq("user_id", v.user.id).maybeSingle(),
    v.supabase.from("members").select("user_id", { count: "exact", head: true }).eq("workspace_id", ws.id),
    v.supabase.from("moodboards").select("id, name, updated_at").eq("workspace_id", ws.id).order("updated_at", { ascending: false }),
  ]);
  return (
    <PlansClient
      ws={{
        id: ws.id,
        label: workspaceLabel(ws, displayName(profile?.name, v.user.email)),
        kind: ws.kind,
        plan: ws.plan,
        isOwner: ws.role === "owner",
        interval: ws.billing_interval,
        trial: ws.plan === "team" && ws.billing_status === "none" && !!ws.trial_ends_at,
        cancelling: ws.cancel_at_period_end,
        renewsAt: ws.renews_at,
      }}
      members={count ?? 1}
      boards={(boards ?? []).map((b) => ({ id: b.id, name: b.name }))}
      payments={paystackReady()}
    />
  );
}
