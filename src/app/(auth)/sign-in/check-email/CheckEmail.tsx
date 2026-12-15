"use client";

import { useActionState } from "react";
import { Button, LinkButton } from "@/components/ui/Button";
import { CodeInput } from "@/components/auth/CodeInput";
import { resendSignInCode, verifySignInCode } from "../../actions";

/* Figma 34b Enter code to sign in. */
export function SignInCodeForm({ email, next }: { email: string; next?: string }) {
  const [state, action, pending] = useActionState(verifySignInCode, undefined);
  const [resend, resendAction, resending] = useActionState(resendSignInCode, undefined);
  return (
    <>
      <form action={action} className="flex flex-col gap-4">
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="next" value={next ?? ""} />
        <CodeInput error={!!state?.error} />
        {state?.error && <p className="-mt-2 text-caption-12 text-text-danger">{state.error}</p>}
        <Button htmlType="submit" fullWidth disabled={pending}>
          Verify
        </Button>
      </form>
      <form action={resendAction} className="flex flex-col gap-2">
        <input type="hidden" name="email" value={email} />
        <div className="flex gap-2">
          <Button htmlType="submit" variant="ghost" size="small" disabled={resending}>
            Resend code
          </Button>
          <LinkButton href="/sign-in" variant="ghost" size="small">
            Use another email
          </LinkButton>
        </div>
        {resend?.sent && <p className="text-caption-12 text-text-secondary">New code sent. The old one no longer works.</p>}
        {resend?.error && <p className="text-caption-12 text-text-danger">{resend.error}</p>}
      </form>
    </>
  );
}
