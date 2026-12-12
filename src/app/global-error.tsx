"use client";

import { useEffect } from "react";
import "./globals.css";
import { reportError } from "@/lib/monitoring";

/* When the root layout itself fails: the same message as 59a, without the app around it. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => reportError(error), [error]);
  return (
    <html lang="en" data-theme="light">
      <body className="flex min-h-screen items-center justify-center bg-bg-canvas p-6">
        <div className="flex max-w-[360px] flex-col items-center gap-3 text-center">
          <h1 className="text-heading-20 text-text-primary">Something went wrong</h1>
          <p className="text-body-15 text-text-secondary">We couldn&apos;t load this page. Try again, and if it keeps happening, tell us.</p>
          <button type="button" onClick={reset} className="h-10 rounded-xl bg-action-primary px-4 text-label-13 text-action-on-primary">
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
