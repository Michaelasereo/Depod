"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, LinkButton } from "@/components/ui/Button";
import { Badge } from "@/components/ui/display";
import { Checkbox } from "@/components/ui/controls";
import { Modal } from "@/components/ui/overlays";
import { Overlay } from "@/components/app/moodboard-dialogs";
import { Icon } from "@/components/icon/Icon";
import { cn } from "@/lib/cn";
import { PRICES, type Interval, type Plan } from "@/lib/data/plans";
import { moveToFree, startCheckout } from "../billing/actions";
import { useConfirmGuard } from "@/components/security/ConfirmProvider";

type Ws = {
  id: string;
  label: string;
  kind: "personal" | "team";
  plan: Plan;
  isOwner: boolean;
  interval: Interval | null;
  trial: boolean;
  cancelling: boolean;
  renewsAt: string | null;
};

const CARDS: { id: "free" | "pro" | "team"; name: string; who: string; features: string[] }[] = [
  { id: "free", name: "Free", who: "Trying it out", features: ["3 moodboards", "50 images each", "Share links", "Made with Depod mark on exports"] },
  { id: "pro", name: "Pro", who: "Individual designers", features: ["Unlimited moodboards", "500 images each", "No export mark", "Saved versions"] },
  {
    id: "team",
    name: "Team",
    who: "Design teams",
    features: ["Everything in Pro", "Roles, comments, reactions", "Lock a chosen direction", "2,000 images per moodboard"],
  },
];

const ERRORS: Record<string, string> = {
  not_configured: "Payments aren't switched on yet. Try again soon.",
  owner_only: "Only owners can change the plan.",
  failed: "We couldn't start the payment. Try again.",
};

export function PlansClient({ ws, members, boards, payments }: { ws: Ws; members: number; boards: { id: string; name: string }[]; payments: boolean }) {
  const router = useRouter();
  const [interval, setInterval] = useState<Interval>(ws.interval ?? "year");
  const [error, setError] = useState<string>();
  const [choosing, setChoosing] = useState(false);
  const [keep, setKeep] = useState<string[]>(boards.slice(0, 3).map((b) => b.id));
  const [pending, start] = useTransition();
  const guard = useConfirmGuard();

  const price = (id: "free" | "pro" | "team") => (id === "free" ? 0 : PRICES[id][interval] / 100);
  const per = (id: "free" | "pro" | "team") => (id === "team" ? `per member a ${interval}` : `a ${interval}`);

  const checkout = (plan: "pro" | "team") =>
    start(async () => {
      setError(undefined);
      const r = await startCheckout(ws.id, plan, interval);
      if (!r.ok) return setError(ERRORS[r.error] ?? ERRORS.failed);
      window.location.assign(r.url);
    });

  const toFree = () => {
    if (boards.length > 3) return setChoosing(true);
    start(async () => {
      const r = await guard(() =>
        moveToFree(
          ws.id,
          boards.map((b) => b.id),
        ),
      );
      if (!r.ok && r.error === "confirm") return;
      if (!r.ok) return setError(ERRORS[r.error] ?? ERRORS.failed);
      router.refresh();
    });
  };

  const action = (id: "free" | "pro" | "team") => {
    const current = ws.plan === id && !(id === "team" && ws.trial);
    if (current) return { label: "Current plan", disabled: true };
    if (!ws.isOwner) return { label: id === "free" ? "Move to Free" : `Switch to ${id === "pro" ? "Pro" : "Team"}`, disabled: true };
    if (id === "free" && ws.cancelling)
      return boards.length > 3
        ? { label: "Choose 3 to keep", disabled: pending, onClick: () => setChoosing(true) }
        : { label: "Moving to Free", disabled: true };
    if (id === "free") return { label: "Move to Free", disabled: pending, onClick: toFree };
    if (id === "pro" && ws.kind === "team") return { label: "For personal workspaces", disabled: true };
    if (id === "team" && ws.kind === "personal") return { label: "Create a team", href: "/new-team" };
    return { label: id === "team" && ws.trial ? "Choose Team" : `Switch to ${id === "pro" ? "Pro" : "Team"}`, disabled: pending, onClick: () => checkout(id) };
  };

  return (
    <>
      <div className="flex items-end justify-between gap-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-display-40 text-text-primary">Plans</h1>
          <p className="text-body-15 text-text-secondary">
            {ws.label} is on {ws.plan === "team" && ws.trial ? "a Team trial" : { free: "Free", pro: "Pro", team: "Team", enterprise: "Enterprise" }[ws.plan]}
            {ws.kind === "team" && ` · ${members} member${members === 1 ? "" : "s"}`}
          </p>
        </div>
        <div role="radiogroup" aria-label="Billing period" className="flex rounded-full bg-bg-subtle p-1">
          {(["month", "year"] as const).map((i) => (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={interval === i}
              onClick={() => setInterval(i)}
              className={cn("h-8 rounded-full px-4 text-label-13", interval === i ? "bg-bg-surface text-text-primary shadow-sm" : "text-text-secondary")}
            >
              {i === "month" ? "Monthly" : "Yearly · save 25%"}
            </button>
          ))}
        </div>
      </div>

      {!ws.isOwner && <p className="text-body-15 text-text-secondary">Only owners can change the plan.</p>}
      {ws.isOwner && !payments && (
        <p className="text-body-15 text-text-secondary">Payments aren&apos;t switched on yet, so plans can&apos;t be bought here today.</p>
      )}
      {ws.cancelling && ws.renewsAt && (
        <p className="text-body-15 text-text-secondary">
          Moves to Free on {new Date(ws.renewsAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}.
        </p>
      )}
      {error && <p className="text-caption-12 text-text-danger">{error}</p>}

      <div className="grid grid-cols-3 gap-4">
        {CARDS.map((c) => {
          const a = action(c.id);
          const current = ws.plan === c.id;
          return (
            <section
              key={c.id}
              className={cn("flex flex-col gap-5 rounded-2xl border bg-bg-surface p-6", current ? "border-border-focus" : "border-border-default")}
            >
              <div className="flex items-center justify-between">
                <h2 className="text-heading-20 text-text-primary">{c.name}</h2>
                {current && <Badge type="inverse">{c.id === "team" && ws.trial ? "Trial" : "Current"}</Badge>}
              </div>
              <div className="flex flex-col gap-1">
                <p className="flex items-baseline gap-1.5">
                  <span className="text-display-40 text-text-primary">${price(c.id)}</span>
                  <span className="text-body-15 text-text-secondary">{c.id === "free" ? "forever" : per(c.id)}</span>
                </p>
                <p className="text-body-15 text-text-secondary">{c.who}</p>
              </div>
              <ul className="flex flex-1 flex-col gap-2.5">
                {c.features.map((f) => (
                  <li key={f} className="flex items-center gap-2 text-body-15 text-text-primary">
                    <Icon name="check" size={16} className="text-text-secondary" />
                    {f}
                  </li>
                ))}
              </ul>
              {"href" in a && a.href ? (
                <LinkButton href={a.href} variant="secondary" fullWidth>
                  {a.label}
                </LinkButton>
              ) : (
                <Button variant={current || c.id === "free" || a.disabled ? "secondary" : "primary"} fullWidth disabled={a.disabled} onClick={a.onClick}>
                  {a.label}
                </Button>
              )}
            </section>
          );
        })}
      </div>

      <section className="flex items-center justify-between gap-6 rounded-2xl border border-border-default bg-bg-surface px-6 py-5">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-title-17 text-text-primary">Enterprise</h2>
          <p className="text-body-15 text-text-secondary">
            Several team workspaces, SSO, audit log and invoice billing. From about $18 per member a month, billed yearly.
          </p>
        </div>
        <LinkButton href="/enterprise" variant="secondary">
          Contact us
        </LinkButton>
      </section>

      {choosing && (
        <Overlay onClose={() => setChoosing(false)}>
          <Modal
            title="Choose 3 moodboards to keep editing"
            body="Free allows 3 moodboards. The rest become read-only. Nothing is deleted, and upgrading again unlocks them."
            secondaryLabel="Cancel"
            onSecondary={() => setChoosing(false)}
            primaryLabel={pending ? "Moving…" : "Move to Free"}
            primaryDisabled={pending || keep.length !== 3}
            onPrimary={() =>
              start(async () => {
                const r = await guard(() => moveToFree(ws.id, keep));
                if (!r.ok && r.error === "confirm") return;
                if (!r.ok) return setError(ERRORS[r.error] ?? ERRORS.failed);
                setChoosing(false);
                router.refresh();
              })
            }
            onClose={() => setChoosing(false)}
          >
            <div className="flex max-h-[280px] flex-col overflow-y-auto rounded-xl border border-border-default">
              {boards.map((b) => {
                const on = keep.includes(b.id);
                const toggle = () => setKeep((k) => (on ? k.filter((x) => x !== b.id) : k.length < 3 ? [...k, b.id] : k));
                return (
                  <div key={b.id} onClick={toggle} className="flex cursor-pointer items-center gap-3 border-b border-border-default px-4 py-3 last:border-b-0">
                    <Checkbox checked={on} label={b.name} disabled={!on && keep.length >= 3} />
                    <span className="truncate text-body-15 text-text-primary">{b.name}</span>
                  </div>
                );
              })}
            </div>
            <span className="text-caption-12 text-text-tertiary">{keep.length} of 3 chosen</span>
          </Modal>
        </Overlay>
      )}
    </>
  );
}
