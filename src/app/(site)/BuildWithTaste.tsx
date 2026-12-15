import { LinkButton } from "@/components/ui/Button";

/* Home, "Build with taste" (M1b, M2b): a moodboard an AI agent can read. Drawn, not interactive. */
const tiles: Array<[string, string]> = [
  ["#C9A27E", "col-span-2 row-span-2"],
  ["#8C3B2E", ""],
  ["#D8B44A", ""],
  ["#3E5C76", "col-span-2"],
  ["#E07A5F", "col-span-2"],
  ["#6E5A7E", "col-span-2"],
  ["#F2EAD3", "col-span-2"],
];
const calls = ["list_moodboards", "get_moodboard  ·  Brand direction", "view_images  ·  7 images"];
const points: Array<[string, string]> = [
  ["Only what you turn on", "Agents read the moodboards and projects you choose, and nothing else. They can read, never change."],
  ["Claude, Cursor and any MCP client", "One link to add. Works wherever your developers already build."],
  ["Sign in with Depod, or use a key", "Approve a connection once, or create an access key and revoke it any time."],
];

export function BuildWithTaste() {
  return (
    <section className="mx-auto flex max-w-[1280px] flex-col items-start gap-8 px-5 pb-20 pt-24 md:items-center md:gap-14 md:px-20 md:pt-32">
      <div className="flex flex-col items-start gap-3 md:items-center md:text-center">
        <span className="rounded-full border border-border-default bg-bg-surface px-4 py-2 text-label-13 text-text-primary">For AI agents</span>
        <h2 className="text-display-40 text-text-primary md:text-display-48">Build with taste.</h2>
        <p className="max-w-[640px] text-body-15 text-text-secondary">
          Connect Claude, Cursor or any MCP client to your moodboards. Agents read the colours, type and imagery your team chose, so what they build looks like it belongs.
        </p>
        <div className="mt-2">
          <LinkButton href="/connect" variant="secondary" trailingIcon="arrow-right">
            Connect your agent
          </LinkButton>
        </div>
      </div>

      <div aria-hidden className="grid w-full max-w-[1200px] gap-3 rounded-[28px] bg-bg-surface p-3 shadow-float md:grid-cols-[540px_1fr] md:gap-6 md:p-8">
        <div className="flex flex-col gap-3 rounded-2xl bg-bg-canvas p-3.5 md:gap-4 md:rounded-[20px] md:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-label-13 text-text-primary">Brand direction</span>
            <span className="rounded-full bg-bg-surface px-2 py-0.5 text-caption-12 text-text-secondary">Available to AI</span>
          </div>
          <div className="grid aspect-[500/340] grid-cols-6 grid-rows-[repeat(5,1fr)] gap-2">
            {tiles.map(([c, cls], i) => (
              <span key={i} className={`rounded-xl ${cls}`} style={{ background: c }} />
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3.5 rounded-2xl bg-bg-canvas p-3.5 md:rounded-[20px] md:p-5">
          <span className="text-label-13 text-text-primary">Your AI agent</span>
          <p className="rounded-xl bg-bg-surface p-3.5 text-body-15 text-text-primary">Build the pricing page. Use our brand direction moodboard.</p>
          <div className="flex flex-col items-start gap-2">
            {calls.map((c) => (
              <span key={c} className="inline-flex items-center gap-2 rounded-[10px] border border-border-default bg-bg-surface px-3 py-1.5 text-caption-12 font-medium text-text-secondary">
                <span className="size-2 rounded-full bg-current text-text-success" />
                {c}
              </span>
            ))}
          </div>
          <p className="text-body-15 text-text-primary">Using the warm sand and slate palette, rounded tiles and the editorial headings from your board.</p>
          <div className="flex gap-1.5">
            {["#C9A27E", "#3E5C76", "#E07A5F", "#8C3B2E", "#F2EAD3"].map((c) => (
              <span key={c} className="size-7 rounded-lg" style={{ background: c }} />
            ))}
          </div>
        </div>
      </div>

      <div className="grid w-full max-w-[1200px] gap-5 md:grid-cols-3 md:gap-6">
        {points.map(([t, d]) => (
          <div key={t} className="flex flex-col gap-1.5">
            <h3 className="text-title-17 text-text-primary">{t}</h3>
            <p className="text-body-15 text-text-secondary">{d}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
