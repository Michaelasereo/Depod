import type { Metadata } from "next";
import { PlansClient } from "@/app/settings/plans/PlansClient";
import { BillingClient } from "@/app/settings/billing/BillingClient";
import { BillingResult } from "@/app/billing/return/BillingResult";
import { PlanNotice } from "@/components/app/PlanNotice";
import { PreferencesForm } from "@/app/settings/preferences/PreferencesForm";

export const metadata: Metadata = { title: "Billing states · Depod" };

/* Demo data for Phase 6 screens (12, 13, 27, 28, 51a, 52a, 52b, 55). Not linked from the app. */
export default function BillingDemo() {
  const ws = {
    id: "demo",
    label: "Studio Co.",
    kind: "team" as const,
    plan: "team" as const,
    isOwner: true,
    interval: "year" as const,
    trial: false,
    cancelling: false,
    renewsAt: "2026-12-26",
  };
  return (
    <div className="flex flex-col gap-16 bg-bg-canvas pb-20">
      <div className="flex flex-col gap-2">
        <PlanNotice notice={{ kind: "trial", days: 9 }} workspaceId="demo" isOwner />
        <PlanNotice notice={{ kind: "grace", by: "3 Dec" }} workspaceId="demo" isOwner />
        <PlanNotice notice={{ kind: "read_only", workspace: "Studio Co." }} workspaceId="demo" isOwner />
      </div>
      <section id="plans" className="mx-auto flex w-[1040px] flex-col gap-6">
        <PlansClient ws={ws} members={5} boards={[1, 2, 3, 4, 5].map((n) => ({ id: `b${n}`, name: `Moodboard ${n}` }))} payments={false} />
      </section>
      <section id="billing" className="mx-auto w-[780px]">
        <BillingClient
          view="paid"
          payments
          ws={{
            id: "demo",
            label: "Studio Co.",
            plan: "team",
            status: "active",
            summary: "Team · 5 members · $60 a month",
            renews: "Renews 26 Dec 2026",
            cancelling: false,
            renewsAt: "26 Dec 2026",
            card: "Visa ending 4417 · expires 08/28",
            graceUntil: "",
          }}
          invoices={[
            { id: "i1", date: "26 Nov 2026", amount: "$60.00", status: "paid", description: "Team · 5 members · monthly" },
            { id: "i2", date: "26 Oct 2026", amount: "$60.00", status: "paid", description: "Team · 5 members · monthly" },
          ]}
        />
      </section>
      <section id="prefs" className="mx-auto w-[780px]">
        <PreferencesForm theme="light" dailySummary />
      </section>
      <section className="flex justify-center gap-20">
        <BillingResult state="success" workspace="Studio Co." />
        <BillingResult state="failed" />
      </section>
    </div>
  );
}
