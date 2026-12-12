import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { verifiedUser } from "@/lib/security/flow";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { displayName, initialsOf } from "@/lib/data/workspace";
import { Wordmark } from "@/components/brand/Logo";
import { Avatar } from "@/components/ui/display";
import { EmptyState } from "@/components/ui/overlays";
import { InviteActions } from "./InviteActions";

export const metadata: Metadata = { title: "Invite · Depod", robots: { index: false } };

/* Figma 03 Accept invite (desktop), 35b (phone). */
export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <div className="min-h-screen bg-bg-canvas">
      <header className="flex h-16 items-center px-6 sm:px-10">
        <Link href="/home" aria-label="Depod home">
          <Wordmark className="text-text-primary" />
        </Link>
      </header>
      <main className="flex justify-center px-4 pt-10 sm:pt-[18vh]">
        <Suspense fallback={<div className="h-[260px] w-full max-w-[440px] animate-pulse rounded-3xl bg-bg-subtle" />}>
          <Content params={params} />
        </Suspense>
      </main>
    </div>
  );
}

async function Content({ params }: { params: PageProps<"/invite/[token]">["params"] }) {
  const { token } = await params;
  const v = await verifiedUser();
  if (!v) redirect(`/auth/continue?next=/invite/${token}`);
  if (!/^[0-9a-f]{48}$/.test(token)) return <Dead />;

  const admin = supabaseAdmin();
  const { data: inv } = await admin.from("invites").select("email, role, expires_at, accepted_at, invited_by, workspaces(name)").eq("token", token).maybeSingle();
  if (!inv || inv.accepted_at || new Date(inv.expires_at) < new Date()) return <Dead />;
  const ws = (inv.workspaces as unknown as { name: string } | null)?.name ?? "a workspace";
  const { data: who } = inv.invited_by ? await admin.from("profiles").select("name").eq("user_id", inv.invited_by).maybeSingle() : { data: null };
  const { data: whoUser } = inv.invited_by ? await admin.auth.admin.getUserById(inv.invited_by) : { data: { user: null } };
  const inviter = displayName(who?.name, whoUser.user?.email);
  const wrong = inv.email.toLowerCase() !== (v.user.email ?? "").toLowerCase();
  const role = inv.role as "editor" | "viewer";

  return (
    <div className="flex w-full max-w-[440px] flex-col gap-4 bg-transparent sm:items-center sm:rounded-3xl sm:border sm:border-border-default sm:bg-bg-surface sm:p-10 sm:text-center">
      <Avatar initials={initialsOf(inviter)} name={inviter} size={40} />
      <h1 className="text-heading-20 text-text-primary">
        {inviter.split(" ")[0]} invited you to {ws}.
      </h1>
      <p className="text-body-15 text-text-secondary">
        <span className="hidden sm:inline">{role === "editor" ? "You'll join as an Editor: add images, build bentos and comment." : "You'll join as a Viewer: view, comment and react."}</span>
        <span className="sm:hidden">
          You&apos;ll join as {role === "editor" ? "an Editor" : "a Viewer"}. The canvas opens on a computer; we&apos;ll email you the link.
        </span>
      </p>
      {wrong ? (
        <p className="text-body-15 text-text-danger">
          This invite is for {inv.email}. You&apos;re signed in as {v.user.email}. Sign in with that email to accept it.
        </p>
      ) : (
        <InviteActions token={token} />
      )}
    </div>
  );
}

function Dead() {
  return (
    <EmptyState
      illustration="link-broken"
      title="This invite doesn't work"
      body="It was used, it expired after 7 days, or it was cancelled. Ask the person who invited you for a new one."
    />
  );
}
