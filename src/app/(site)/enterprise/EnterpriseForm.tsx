"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/controls";
import { sendEnterpriseEnquiry } from "../actions";

const field = "flex flex-col gap-2";
const label = "text-label-13 text-text-primary";

export function EnterpriseForm() {
  const [state, action, pending] = useActionState(sendEnterpriseEnquiry, undefined);
  if (state?.ok)
    return (
      <div className="flex flex-col gap-2 rounded-3xl border border-border-default bg-bg-surface p-8">
        <h2 className="text-heading-20 text-text-primary">Thanks, it&apos;s with us.</h2>
        <p className="text-body-15 text-text-secondary">We reply within one working day.</p>
      </div>
    );
  return (
    <form action={action} className="flex flex-col gap-5 rounded-3xl border border-border-default bg-bg-surface p-8">
      <label className={field}>
        <span className={label}>Name</span>
        <Input name="name" placeholder="Your name" autoComplete="name" required />
      </label>
      <label className={field}>
        <span className={label}>Work email</span>
        <Input name="email" type="email" placeholder="you@company.com" autoComplete="email" required />
      </label>
      <label className={field}>
        <span className={label}>Company</span>
        <Input name="company" placeholder="Company name" autoComplete="organization" required />
      </label>
      <label className={field}>
        <span className={label}>Design team size</span>
        <Input name="size" placeholder="e.g. 25–50" />
      </label>
      <label className={field}>
        <span className={label}>Anything we should know?</span>
        <textarea
          name="note"
          rows={5}
          maxLength={4000}
          className="rounded-xl border border-border-default bg-bg-surface px-3 py-2.5 text-body-15 text-text-primary placeholder:text-text-tertiary focus-visible:border-border-focus focus-visible:outline-none"
        />
      </label>
      {state?.error && <p className="text-caption-12 text-text-danger">{state.error}</p>}
      <Button htmlType="submit" fullWidth disabled={pending}>
        Send
      </Button>
      <p className="text-caption-12 text-text-tertiary">We reply within one working day.</p>
    </form>
  );
}
