import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { verifiedUser } from "@/lib/security/flow";
import { currentWorkspace, displayName, shortDate, workspaceLabel } from "@/lib/data/workspace";
import { paidSeats, priceFor } from "@/lib/billing/apply";
import { paystackReady } from "@/lib/billing/paystack";
import { BillingClient } from "./BillingClient";

export const metadata: Metadata = { title: "Billing · Depod" };

/* Figma 13 Billing, 13b Invoice, 54 Cancel plan. */
export default function BillingPage() {
  return (
    <main className="flex max-w-[780px] flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-display-40 text-text-primary">Billing</h1>
        <p className="text-body-15 text-text-secondary">Your plan, card and receipts.</p>
      </div>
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
  const { data: profile } = await v.supabase.from("profiles").select("name").eq("user_id", v.user.id).maybeSingle();
  const label = workspaceLabel(ws, displayName(profile?.name, v.user.email));
  if (ws.role !== "owner") return <BillingClient view="not_owner" />;

  const { data: invoices } = await v.supabase
    .from("invoices")
    .select("id, amount_cents, status, description, created_at")
    .eq("workspace_id", ws.id)
    .order("created_at", { ascending: false })
    .limit(24);
  const paid = ws.billing_status !== "none" && (ws.plan === "pro" || ws.plan === "team");
  const seats = ws.plan === "team" ? await paidSeats(ws.id) : 1;
  const interval = ws.billing_interval ?? "month";
  return (
    <BillingClient
      view={paid ? "paid" : "free"}
      ws={{
        id: ws.id,
        label,
        plan: ws.plan,
        status: ws.billing_status,
        summary:
          ws.plan === "team"
            ? `Team · ${seats} member${seats === 1 ? "" : "s"} · $${priceFor("team", interval, seats) / 100} a ${interval}`
            : ws.plan === "pro"
              ? `Pro · $${priceFor("pro", interval, 1) / 100} a ${interval}`
              : "",
        renews: ws.cancel_at_period_end ? `Moves to Free on ${shortDate(ws.renews_at, true)}` : `Renews ${shortDate(ws.renews_at, true)}`,
        cancelling: ws.cancel_at_period_end,
        renewsAt: shortDate(ws.renews_at, true),
        card: ws.card_last4
          ? `${(ws.card_brand ?? "Card").replace(/^\w/, (c) => c.toUpperCase())} ending ${ws.card_last4}${ws.card_exp ? ` · expires ${ws.card_exp}` : ""}`
          : null,
        graceUntil: shortDate(ws.grace_until),
      }}
      invoices={(invoices ?? []).map((i) => ({
        id: i.id,
        date: shortDate(i.created_at, true),
        amount: `$${(i.amount_cents / 100).toFixed(2)}`,
        status: i.status,
        description: i.description,
      }))}
      payments={paystackReady()}
    />
  );
}
