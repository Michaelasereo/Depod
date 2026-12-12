"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { acceptInvite, declineInvite } from "@/app/workspace/actions";

export function InviteActions({ token }: { token: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <div className="flex w-full flex-col items-stretch gap-2">
      <Button
        fullWidth
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await acceptInvite(token);
            if (!r.ok)
              return setError(
                r.error === "seat_limit"
                  ? "This workspace has no seats left. Ask the owner to add seats, or to invite you as a Viewer."
                  : r.error === "expired"
                    ? "This invite expired. Ask for a new one."
                    : "We couldn't accept the invite. Try again.",
              );
            router.push("/home");
            router.refresh();
          })
        }
      >
        {pending ? "Joining…" : "Accept invite"}
      </Button>
      <Button
        variant="ghost"
        fullWidth
        disabled={pending}
        onClick={() =>
          start(async () => {
            await declineInvite(token);
            router.push("/home");
          })
        }
      >
        Decline
      </Button>
      {error && <p className="text-caption-12 text-text-danger">{error}</p>}
    </div>
  );
}
