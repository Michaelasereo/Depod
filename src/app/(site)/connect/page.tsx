import type { Metadata } from "next";
import { LinkButton } from "@/components/ui/Button";
import { siteUrl } from "@/lib/env";
import { CopyLink } from "./CopyLink";

export const metadata: Metadata = {
  title: "Connect your agent · Depod",
  description: "Add one link to Claude, Cursor or any app that supports MCP, and your agent can read the moodboards you choose.",
};

const steps: Array<[string, string, string]> = [
  ["1", "Turn on what agents can read", "In Settings › AI agents, switch on the moodboards and projects you want to share. Everything else stays private."],
  ["2", "Add the link", "Paste the link into your agent app, using the steps below for Claude, Cursor or Claude Code."],
  ["3", "Sign in to approve", "Depod asks you to sign in once and approve the connection. You can revoke it any time."],
];

function Code({ children }: { children: string }) {
  return <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-xl bg-bg-canvas p-3.5 font-mono text-caption-12 text-text-primary">{children}</pre>;
}

/* M6 Connect your agent. */
export default function Connect() {
  const link = `${siteUrl()}/mcp`;
  return (
    <main>
      <section className="flex flex-col items-center gap-5 px-5 pb-12 pt-16 text-center md:pt-24">
        <span className="rounded-full border border-border-default bg-bg-surface px-4 py-2 text-label-13 text-text-primary">For AI agents</span>
        <h1 className="text-display-64 text-text-primary max-md:text-display-40">Connect your agent.</h1>
        <p className="max-w-[620px] text-body-15 text-text-secondary">
          Add one link to Claude, Cursor or any app that supports MCP. Sign in to Depod to approve it, and your agent can read the moodboards you choose.
        </p>
        <CopyLink link={link} />
      </section>

      <section className="mx-auto grid max-w-[1200px] gap-4 px-5 pb-14 pt-4 md:grid-cols-3 md:gap-6 md:px-0">
        {steps.map(([n, t, d]) => (
          <div key={n} className="flex flex-col gap-2.5 rounded-[20px] bg-bg-surface p-6">
            <span className="inline-flex size-6 items-center justify-center self-start rounded-full bg-bg-canvas text-label-13 text-text-primary">{n}</span>
            <h2 className="text-title-17 text-text-primary">{t}</h2>
            <p className="text-body-15 text-text-secondary">{d}</p>
          </div>
        ))}
      </section>

      <section className="mx-auto flex max-w-[1200px] flex-col gap-5 px-5 pb-14 md:px-0">
        <h2 className="text-heading-20 text-text-primary">Setup by app</h2>
        <div className="grid gap-4 md:grid-cols-3 md:gap-6">
          <div className="flex flex-col gap-3.5 rounded-[20px] bg-bg-surface p-6">
            <h3 className="text-title-17 text-text-primary">Claude</h3>
            <ol className="flex flex-col gap-2 text-body-15 text-text-secondary">
              <li>Open Settings › Connectors.</li>
              <li>Choose Add custom connector.</li>
              <li>Paste the link and sign in to Depod.</li>
            </ol>
          </div>
          <div className="flex min-w-0 flex-col gap-3.5 rounded-[20px] bg-bg-surface p-6">
            <h3 className="text-title-17 text-text-primary">Cursor</h3>
            <p className="text-body-15 text-text-secondary">Open Cursor Settings › MCP. Add a new server to mcp.json:</p>
            <Code>{`{ "mcpServers": { "depod": { "url": "${link}" } } }`}</Code>
          </div>
          <div className="flex min-w-0 flex-col gap-3.5 rounded-[20px] bg-bg-surface p-6">
            <h3 className="text-title-17 text-text-primary">Claude Code</h3>
            <p className="text-body-15 text-text-secondary">Run this in your terminal, then sign in when asked:</p>
            <Code>{`claude mcp add --transport http depod ${link}`}</Code>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-[1200px] gap-4 px-5 pb-20 md:grid-cols-2 md:gap-6 md:px-0">
        <div className="flex flex-col gap-3 rounded-3xl bg-bg-subtle p-7">
          <h2 className="text-heading-20 text-text-primary">Can’t sign in? Use an access key.</h2>
          <p className="text-body-15 text-text-secondary">
            Create a key in Settings › AI agents and send it as a Bearer token: Authorization: Bearer your-key. Revoke it any time.
          </p>
        </div>
        <div className="flex flex-col gap-3 rounded-3xl bg-bg-subtle p-7">
          <h2 className="text-heading-20 text-text-primary">What agents can read.</h2>
          <p className="text-body-15 text-text-secondary">
            Four read-only tools: list_moodboards, get_moodboard, get_project and view_images. Only the boards and projects you turn on, and nothing can be changed.
          </p>
        </div>
      </section>

      <section className="flex flex-col items-center gap-5 px-5 pb-24 text-center">
        <h2 className="text-display-40 text-text-primary">No account yet?</h2>
        <LinkButton href="/try">Try it free</LinkButton>
      </section>
    </main>
  );
}
