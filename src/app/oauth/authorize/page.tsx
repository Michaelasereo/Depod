import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { verifiedUser } from "@/lib/security/flow";
import { checkAuthorize } from "@/lib/mcp/oauth";
import { Wordmark } from "@/components/brand/Logo";
import { EmptyState } from "@/components/ui/overlays";
import { Icon } from "@/components/icon/Icon";
import { hostOf } from "@/lib/mcp/oauth";
import { ApproveActions } from "./ApproveActions";

export const metadata: Metadata = { title: "Connect an agent · Depod", robots: { index: false } };

/* Figma 64e Approve an agent. Layout follows 03 Accept invite. */
export default function AuthorizePage({ searchParams }: PageProps<"/oauth/authorize">) {
  return (
    <div className="min-h-screen bg-bg-canvas">
      <header className="flex h-16 items-center px-6 sm:px-10">
        <Wordmark className="text-text-primary" />
      </header>
      <main className="flex justify-center px-4 pt-10 sm:pt-[14vh]">
        <Suspense fallback={<div className="h-[360px] w-full max-w-[440px] animate-pulse rounded-3xl bg-bg-subtle" />}>
          <Content searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/oauth/authorize">["searchParams"] }) {
  const sp = await searchParams;
  const params: Record<string, string> = {};
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string") params[k] = v;
  const query = new URLSearchParams(params).toString();

  const v = await verifiedUser();
  if (!v) redirect(`/auth/continue?next=${encodeURIComponent(`/oauth/authorize?${query}`)}`);

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const check = await checkAuthorize(params, origin);
  if (check.kind === "error") redirect(check.url);
  if (check.kind === "fatal") {
    return <EmptyState illustration="link-broken" title="This app can't connect" body={`${check.message} Try connecting again from the app.`} />;
  }
  const { client, redirectUri } = check.req;
  const host = hostOf(client, redirectUri);

  return (
    <div className="flex w-full max-w-[440px] flex-col gap-4 bg-transparent sm:items-center sm:rounded-3xl sm:border sm:border-border-default sm:bg-bg-surface sm:p-10 sm:text-center">
      <span className="flex size-10 items-center justify-center rounded-full bg-bg-subtle text-icon-primary">
        <Icon name="sparkle" />
      </span>
      <h1 className="text-heading-20 text-text-primary">{client.name} wants to read your moodboards</h1>
      <p className="text-body-15 text-text-secondary">
        Signed in as {v.user.email} · from {host}
      </p>
      <ul className="flex w-full flex-col gap-2.5 py-1 text-left">
        <li className="flex gap-2.5 text-body-15 text-text-primary">
          <Icon name="check" size={16} className="mt-1 shrink-0 text-icon-primary" />
          See the moodboards and projects you&apos;ve made available to AI, with their palettes and style briefs
        </li>
        <li className="flex gap-2.5 text-body-15 text-text-primary">
          <Icon name="close" size={16} className="mt-1 shrink-0 text-icon-primary" />
          Can&apos;t change, delete or share anything in Depod
        </li>
      </ul>
      <ApproveActions params={params} />
      <p className="text-caption-12 text-text-secondary">You can disconnect it any time in Settings, AI agents.</p>
    </div>
  );
}
