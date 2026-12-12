"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/controls";
import { createTeam } from "@/app/workspace/actions";

export const splitEmails = (s: string) =>
  s
    .split(/[\s,;]+/)
    .map((e) => e.trim())
    .filter(Boolean);

export function NewTeamForm({ onboarding }: { onboarding: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();

  return (
    <form
      className="flex h-fit w-full max-w-[600px] flex-col gap-5 rounded-3xl border border-border-default bg-bg-surface p-10"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setError(undefined);
        start(async () => {
          const r = await createTeam(String(f.get("name") ?? ""), splitEmails(String(f.get("emails") ?? "")));
          if (!r.ok) return setError(r.error === "name" ? "Give the workspace a name." : "We couldn't create the workspace. Try again.");
          router.push(r.skipped.length ? `/settings/members?skipped=${encodeURIComponent(r.skipped.join(","))}` : "/home");
          router.refresh();
        });
      }}
    >
      <div className="flex flex-col gap-1">
        {onboarding && <span className="text-caption-12 text-text-tertiary">Step 2 of 2</span>}
        <h1 className="text-heading-20 text-text-primary">Set up your team</h1>
      </div>
      <label className="flex flex-col gap-2">
        <span className="text-label-13 text-text-primary">Workspace name</span>
        <Input name="name" placeholder="Studio Co." autoFocus maxLength={80} required />
      </label>
      <label className="flex flex-col gap-2">
        <span className="text-label-13 text-text-primary">Invite people (optional)</span>
        <Input name="emails" leadingIcon="mail" placeholder="ada@studio.co, tunde@studio.co" autoComplete="off" />
        <span className="text-caption-12 text-text-tertiary">Invites go out as Editors. You can change roles later in Members.</span>
      </label>
      {error && <p className="text-caption-12 text-text-danger">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={() => router.push("/home")}>
          {onboarding ? "Skip for now" : "Cancel"}
        </Button>
        <Button htmlType="submit" disabled={pending}>
          {pending ? "Creating…" : "Create workspace"}
        </Button>
      </div>
    </form>
  );
}
