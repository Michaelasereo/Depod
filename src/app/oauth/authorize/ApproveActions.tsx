"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { useConfirmGuard } from "@/components/security/ConfirmProvider";
import { decide } from "./actions";

export function ApproveActions({ params }: { params: Record<string, string> }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const guard = useConfirmGuard();
  const go = (allow: boolean) =>
    start(async () => {
      const r = await guard(() => decide(params, allow));
      if ("error" in r) return r.error === "confirm" ? undefined : setError(r.error);
      // The app's own address (a website, or an app link like cursor://).
      window.location.assign(r.url);
    });
  return (
    <div className="flex w-full flex-col items-stretch gap-2">
      <Button fullWidth disabled={pending} onClick={() => go(true)}>
        {pending ? "Connecting…" : "Allow access"}
      </Button>
      <Button variant="ghost" fullWidth disabled={pending} onClick={() => go(false)}>
        Don&apos;t allow
      </Button>
      {error && <p className="text-caption-12 text-text-danger">{error}</p>}
    </div>
  );
}
