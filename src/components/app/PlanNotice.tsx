"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Banner } from "@/components/ui/display";
import { Modal } from "@/components/ui/overlays";
import { Overlay } from "@/components/app/moodboard-dialogs";
import { dismissTrialEnded } from "@/app/settings/billing/actions";

export type Notice =
  { kind: "trial"; days: number } | { kind: "trial_ended"; workspace: string } | { kind: "grace"; by: string } | { kind: "read_only"; workspace: string };

/* 51a trial, 51b trial ended, 52a payment failed, 52b read-only. Under the top nav on Home and Projects. */
export function PlanNotice({ notice, workspaceId, isOwner }: { notice: Notice; workspaceId: string; isOwner: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [pending, start] = useTransition();
  const go = (href: string) => router.push(href);

  if (notice.kind === "trial")
    return (
      <Banner
        message={`Team trial · ${notice.days} day${notice.days === 1 ? "" : "s"} left. Choose a plan to keep roles, comments and the locked direction.`}
        actionLabel={isOwner ? "Choose plan" : undefined}
        onAction={() => go("/settings/plans")}
      />
    );
  if (notice.kind === "grace")
    return (
      <Banner
        type="danger"
        message={`Your last payment didn't go through. Update your card by ${notice.by} to keep editing.`}
        actionLabel={isOwner ? "Update card" : undefined}
        onAction={() => go("/settings/billing")}
      />
    );
  if (notice.kind === "read_only")
    return (
      <Banner
        type="danger"
        message={`${notice.workspace} is read-only because payment didn't go through. Nothing is deleted.`}
        actionLabel={isOwner ? "Update card" : undefined}
        onAction={() => go("/settings/billing")}
      />
    );
  if (!open || !isOwner) return null;
  const close = () =>
    start(async () => {
      await dismissTrialEnded(workspaceId);
      setOpen(false);
      router.refresh();
    });
  return (
    <Overlay onClose={close}>
      <Modal
        title="Your Team trial has ended"
        body={`${notice.workspace} is on Free now. Anything above Free limits is read-only until you choose a plan. Nothing has been deleted.`}
        secondaryLabel="Stay on Free"
        onSecondary={close}
        primaryLabel="Choose a plan"
        primaryDisabled={pending}
        onPrimary={() =>
          start(async () => {
            await dismissTrialEnded(workspaceId);
            go("/settings/plans");
          })
        }
        onClose={close}
      />
    </Overlay>
  );
}
