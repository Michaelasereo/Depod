"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";

/* M6: the link to paste into an agent app, with a copy button. */
export function CopyLink({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex w-full max-w-[560px] items-center justify-between gap-4 rounded-[20px] border border-border-default bg-bg-surface py-3.5 pl-5 pr-3.5 md:pl-6">
      <span className="min-w-0 truncate font-mono text-body-15 text-text-primary">{link}</span>
      <Button
        onClick={async () => {
          await navigator.clipboard.writeText(link);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? "Copied" : "Copy link"}
      </Button>
    </div>
  );
}
