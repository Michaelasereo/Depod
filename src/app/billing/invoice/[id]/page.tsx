import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { verifiedUser } from "@/lib/security/flow";
import { money } from "@/lib/data/plans";
import { PrintButton } from "./PrintButton";

export const metadata: Metadata = { title: "Invoice · Depod" };

/* 13b Invoice: a plain page to print or save as PDF. Owners only (row-level security on invoices). */
export default function Invoice({ params }: PageProps<"/billing/invoice/[id]">) {
  return (
    <main className="min-h-screen bg-bg-canvas p-8 print:bg-white print:p-0">
      <Suspense fallback={null}>
        <Content params={params} />
      </Suspense>
    </main>
  );
}

async function Content({ params }: { params: PageProps<"/billing/invoice/[id]">["params"] }) {
  const v = await verifiedUser();
  if (!v) redirect("/auth/continue");
  const { id } = await params;
  const { data: inv } = await v.supabase
    .from("invoices")
    .select("id, amount_cents, currency, status, description, reference, created_at, workspace_id")
    .eq("id", id)
    .maybeSingle();
  if (!inv) notFound();
  const { data: ws } = await v.supabase.from("workspaces").select("name, kind, billing_email").eq("id", inv.workspace_id).single();
  const date = new Date(inv.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const rows: [string, string][] = [
    ["Invoice", inv.reference ?? inv.id.slice(0, 8)],
    ["Date", date],
    ["Billed to", `${ws?.kind === "personal" ? "Personal workspace" : (ws?.name ?? "")}${ws?.billing_email ? ` · ${ws.billing_email}` : ""}`],
    ["Description", inv.description],
    ["Status", inv.status === "paid" ? "Paid" : inv.status === "refunded" ? "Refunded" : "Not paid"],
  ];
  return (
    <article className="mx-auto flex max-w-[640px] flex-col gap-8 rounded-2xl bg-bg-surface p-10 print:rounded-none print:p-0">
      <header className="flex items-center justify-between">
        <span className="text-heading-20 text-text-primary">depod</span>
        <PrintButton />
      </header>
      <h1 className="text-display-40 text-text-primary">{money(inv.amount_cents)}</h1>
      <dl className="flex flex-col">
        {rows.map(([k, val]) => (
          <div key={k} className="flex justify-between gap-6 border-b border-border-default py-3">
            <dt className="text-body-15 text-text-secondary">{k}</dt>
            <dd className="text-right text-body-15 text-text-primary">{val}</dd>
          </div>
        ))}
      </dl>
      <p className="text-caption-12 text-text-tertiary">Amounts in US dollars.</p>
    </article>
  );
}
