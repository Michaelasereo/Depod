"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button, LinkButton } from "@/components/ui/Button";
import { Icon } from "@/components/icon/Icon";
import { Badge } from "@/components/ui/display";
import { EmptyState, Modal } from "@/components/ui/overlays";
import { Overlay } from "@/components/app/moodboard-dialogs";
import type { Plan } from "@/lib/data/plans";
import { cancelPlan, keepPlan, updateCard } from "./actions";
import { useConfirmGuard } from "@/components/security/ConfirmProvider";

type Ws = {
  id: string;
  label: string;
  plan: Plan;
  status: "none" | "active" | "past_due" | "read_only";
  summary: string;
  renews: string;
  cancelling: boolean;
  renewsAt: string;
  card: string | null;
  graceUntil: string;
};
type Invoice = { id: string; date: string; amount: string; status: "paid" | "failed" | "refunded"; description: string };

const card = "flex items-center justify-between gap-6 rounded-2xl border border-border-default bg-bg-surface px-5 py-4";

export function BillingClient({
  view,
  ws,
  invoices = [],
  payments = false,
}: {
  view: "paid" | "free" | "not_owner";
  ws?: Ws;
  invoices?: Invoice[];
  payments?: boolean;
}) {
  const router = useRouter();
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const guard = useConfirmGuard();

  if (view === "not_owner")
    return (
      <div className="flex justify-center py-16">
        <EmptyState
          illustration="no-access"
          title="Only owners see billing"
          body="Ask an owner of this workspace if you need a receipt or want to change the plan."
        />
      </div>
    );
  if (view === "free" || !ws)
    return (
      <div className="flex justify-center py-16">
        <EmptyState
          illustration="billing-none"
          title="Nothing to pay"
          body="This workspace is on Free. Choose a plan when you need more moodboards, images or your team."
          actionLabel="See plans"
          onAction={() => router.push("/settings/plans")}
        />
      </div>
    );

  const newCard = () =>
    start(async () => {
      setError(undefined);
      const r = await guard(() => updateCard(ws.id));
      if (!r.ok && r.error === "confirm") return;
      if (!r.ok)
        return setError(r.error === "not_configured" ? "Payments aren't switched on yet. Try again soon." : "We couldn't open the card form. Try again.");
      window.location.assign(r.url);
    });

  return (
    <div className="flex flex-col gap-6">
      {ws.status === "past_due" && (
        <p className="rounded-xl bg-status-danger-bg px-4 py-3 text-label-13 text-text-danger">
          Your last payment didn&apos;t go through. Update your card by {ws.graceUntil} to keep editing.
        </p>
      )}
      {ws.status === "read_only" && (
        <p className="rounded-xl bg-status-danger-bg px-4 py-3 text-label-13 text-text-danger">
          {ws.label} is read-only because payment didn&apos;t go through. Nothing is deleted.
        </p>
      )}

      <section className={card}>
        <div className="flex flex-col gap-0.5">
          <span className="text-label-13 text-text-primary">{ws.summary}</span>
          <span className="text-body-15 text-text-secondary">{ws.renews}</span>
        </div>
        <div className="flex gap-2">
          <LinkButton href="/settings/plans" variant="secondary" size="small">
            Change plan
          </LinkButton>
          {ws.cancelling ? (
            <Button variant="secondary" size="small" disabled={pending} onClick={() => start(async () => void (await keepPlan(ws.id), router.refresh()))}>
              Keep {ws.plan === "pro" ? "Pro" : "Team"}
            </Button>
          ) : (
            <Button variant="ghost" size="small" onClick={() => setCancelling(true)}>
              Cancel plan
            </Button>
          )}
        </div>
      </section>

      <section className={card}>
        <div className="flex flex-col gap-0.5">
          <span className="text-label-13 text-text-primary">Payment method</span>
          <span className="text-body-15 text-text-secondary">{ws.card ?? "No card saved"}</span>
        </div>
        <Button variant="secondary" size="small" disabled={pending || !payments} onClick={newCard}>
          Update card
        </Button>
      </section>
      {error && <p className="text-caption-12 text-text-danger">{error}</p>}

      <section className="flex flex-col gap-3">
        <h2 className="text-title-17 text-text-primary">Invoices</h2>
        {invoices.length ? (
          <div className="flex flex-col divide-y divide-border-default rounded-2xl border border-border-default bg-bg-surface">
            {invoices.map((i) => (
              <div key={i.id} className="flex items-center gap-4 px-5 py-3">
                <span className="w-32 text-body-15 text-text-primary">{i.date}</span>
                <span className="flex-1 truncate text-body-15 text-text-secondary">{i.description}</span>
                <span className="text-body-15 text-text-primary">{i.amount}</span>
                <Badge type={i.status === "paid" ? "success" : i.status === "failed" ? "danger" : "neutral"}>
                  {i.status === "paid" ? "Paid" : i.status === "failed" ? "Failed" : "Refunded"}
                </Badge>
                <Link
                  href={`/billing/invoice/${i.id}`}
                  target="_blank"
                  aria-label={`Invoice for ${i.date}`}
                  className="inline-flex size-8 items-center justify-center rounded-full text-text-secondary hover:bg-bg-subtle"
                >
                  <Icon name="download" size={16} />
                </Link>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-body-15 text-text-secondary">Receipts show here after your first payment.</p>
        )}
      </section>

      {cancelling && (
        <Overlay onClose={() => setCancelling(false)}>
          <Modal
            title={`Cancel your ${ws.plan === "pro" ? "Pro" : "Team"} plan?`}
            body={`${ws.label} stays on ${ws.plan === "pro" ? "Pro" : "Team"} until ${ws.renewsAt}, then moves to Free. You'll choose which 3 moodboards stay editable.`}
            secondaryLabel={`Keep ${ws.plan === "pro" ? "Pro" : "Team"}`}
            onSecondary={() => setCancelling(false)}
            primaryLabel={pending ? "Cancelling…" : "Cancel plan"}
            primaryVariant="danger"
            primaryDisabled={pending}
            onPrimary={() =>
              start(async () => {
                const r = await guard(() => cancelPlan(ws.id));
                setCancelling(false);
                if (!r.ok) return;
                router.push("/settings/plans");
              })
            }
            onClose={() => setCancelling(false)}
          />
        </Overlay>
      )}
    </div>
  );
}
