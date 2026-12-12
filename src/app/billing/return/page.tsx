import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { verifiedUser } from "@/lib/security/flow";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { metaOf, paystackReady, verify } from "@/lib/billing/paystack";
import { applySuccess } from "@/lib/billing/apply";
import { BillingResult } from "./BillingResult";

export const metadata: Metadata = { title: "Payment · Depod" };

/* Figma 27 Payment success, 28 Payment failed. Paystack sends people back here with ?reference=. */
export default function BillingReturn({ searchParams }: PageProps<"/billing/return">) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-bg-canvas p-6">
      <Suspense fallback={<div className="h-80 w-[360px] animate-pulse rounded-2xl bg-bg-subtle" />}>
        <Result searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Result({ searchParams }: { searchParams: PageProps<"/billing/return">["searchParams"] }) {
  const v = await verifiedUser();
  if (!v) redirect("/auth/continue");
  const sp = await searchParams;
  const reference = typeof sp.reference === "string" ? sp.reference : typeof sp.trxref === "string" ? sp.trxref : null;
  const r = reference && paystackReady() ? await settle(reference, v.supabase, v.user.id) : null;
  if (!r) return <BillingResult state="failed" />;
  return <BillingResult state={r.state} plan={r.plan} workspace={r.workspace} />;
}

async function settle(reference: string, supabase: SupabaseClient, userId: string) {
  try {
    const t = await verify(reference);
    const meta = metaOf(t);
    // Only a member of the workspace that paid sees the result.
    const { data: m } = meta
      ? await supabase.from("members").select("role").eq("workspace_id", meta.workspace_id).eq("user_id", userId).maybeSingle()
      : { data: null };
    if (!meta || !m || t.status !== "success") return null;
    await applySuccess(t);
    const { data: ws } = await supabaseAdmin().from("workspaces").select("name, kind").eq("id", meta.workspace_id).single();
    return {
      state: meta.kind === "card" ? ("card" as const) : ("success" as const),
      plan: meta.plan,
      workspace: ws?.kind === "personal" ? "Your workspace" : (ws?.name ?? "Your workspace"),
    };
  } catch {
    return null;
  }
}
