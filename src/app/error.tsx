"use client";

import { useEffect } from "react";
import { Illustration } from "@/components/illustration/Illustration";
import { Button, LinkButton } from "@/components/ui/Button";
import { SystemPage } from "@/components/app/SystemPage";
import { reportError } from "@/lib/monitoring";

/* 59a Something went wrong. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => reportError(error), [error]);
  return (
    <SystemPage>
      <div className="flex w-[360px] max-w-full flex-col items-center gap-2 text-center">
        <Illustration name="connection-lost" />
        <div className="h-2" />
        <h1 className="text-heading-20 text-text-primary">Something went wrong</h1>
        <p className="text-body-15 text-text-secondary">We couldn&apos;t load this page. Try again, and if it keeps happening, tell us.</p>
        <div className="h-2" />
        <Button onClick={reset}>Try again</Button>
        <LinkButton href="/enterprise" variant="ghost" size="small">
          Contact support
        </LinkButton>
      </div>
    </SystemPage>
  );
}
