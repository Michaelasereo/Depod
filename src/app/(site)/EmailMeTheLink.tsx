"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/controls";
import { emailMeTheLink } from "./actions";

/* M2: the canvas needs a computer, so phones get the link by email. */
export function EmailMeTheLink() {
  const [state, action, pending] = useActionState(emailMeTheLink, undefined);
  return (
    <form action={action} className="flex flex-col gap-3 rounded-2xl bg-bg-subtle p-4">
      <p className="text-body-15 text-text-primary">The canvas works on a computer. Get the link by email.</p>
      {state?.ok ? (
        <p className="text-label-13 text-text-secondary">Sent. Check your inbox on your computer.</p>
      ) : (
        <>
          <Input name="email" type="email" autoComplete="email" placeholder="you@email.com" aria-label="Email" required error={!!state?.error} />
          {state?.error && <p className="text-caption-12 text-text-danger">{state.error}</p>}
          <Button htmlType="submit" fullWidth disabled={pending}>
            Email me the link
          </Button>
        </>
      )}
    </form>
  );
}
