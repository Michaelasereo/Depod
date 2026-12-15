import type { Metadata } from "next";
import { LinkButton } from "@/components/ui/Button";
import { Icon } from "@/components/icon/Icon";
import { Wordmark } from "@/components/brand/Logo";
import { FaqItem, FeatureItem } from "@/components/site/site";
import { TryBoard } from "@/components/try/TryBoard";
import { EmailMeTheLink } from "./EmailMeTheLink";
import { BuildWithTaste } from "./BuildWithTaste";
import { DecideTogether } from "./DecideTogether";
import { homeFaq } from "@/content/site";

export const metadata: Metadata = {
  title: "Depod · Moodboarding for teams and AI agents",
  description: "A canvas where your team collects references and chooses a direction, and your AI agents build from it.",
};

/* Placeholder image colours (they stand in for references in the hero chips and illustrations). */
const C = {
  sand: "#C9A27E",
  slate: "#3E5C76",
  coral: "#E07A5F",
  forest: "#2F4A3A",
  rust: "#8C3B2E",
  mustard: "#D8B44A",
  cream: "#F2EAD3",
  plum: "#6E5A7E",
  sage: "#B8C4A8",
  rose: "#B5677A",
  blush: "#E8D5C4",
};

function Chip({ c }: { c: string }) {
  return (
    <span
      aria-hidden
      className="mx-1 inline-block h-[0.85em] w-[1.1em] translate-y-[0.08em] rounded-[0.22em] align-baseline md:mx-2"
      style={{ background: c }}
    />
  );
}

const features: Array<[Parameters<typeof FeatureItem>[0]["icon"], string, string]> = [
  ["image", "References", "Drop, paste or browse. Everything lands in one place."],
  ["grid", "Auto-arranging bento", "Pick a starter layout; it re-arranges as you add images."],
  ["shuffle", "Shuffle and lock", "Try new arrangements; locked tiles stay put."],
  ["folder", "Projects", "Put moodboards side by side and build one project bento."],
  ["smile", "Comments and reactions", "Talk on a single tile and vote between directions."],
  ["download", "Share with people and agents", "A clean PNG, a view-only link for clients, or a connection for your AI agents."],
];

/* M1 Home (desktop) and M2 (phone). */
export default function MarketingHome() {
  return (
    <main>
      {/* Hero */}
      <section className="flex flex-col items-center gap-8 px-5 pb-12 pt-16 text-center md:pt-24">
        <span className="hidden rounded-full border border-border-default bg-bg-surface px-4 py-2 md:inline-flex">
          <Wordmark className="h-4 w-auto text-text-primary" />
        </span>
        <h1 className="max-w-[1000px] text-[34px] font-medium leading-[1.25] tracking-[-0.02em] text-text-primary md:text-[56px]">
          Moodboarding for <Chip c={C.sand} /> teams
          <br className="hidden md:block" /> and <Chip c={C.slate} /> AI agents
        </h1>
        <p className="max-w-[640px] text-title-17 text-text-secondary">Collect references, collaborate on direction, and build with taste.</p>
        <div className="flex w-full flex-col gap-2 md:w-auto md:flex-row">
          <LinkButton href="/try">Try it free</LinkButton>
          <LinkButton href="/connect" variant="secondary" trailingIcon="arrow-right">
            Connect your agent
          </LinkButton>
        </div>
      </section>

      {/* Live demo (31, 32). On phones, the canvas waits for a computer. */}
      <section className="px-5 md:px-20">
        <div className="mx-auto hidden max-w-[1280px] flex-col gap-6 rounded-[36px] bg-bg-surface p-8 shadow-float md:flex">
          <div className="flex flex-col gap-1">
            <h2 className="text-heading-20 text-text-primary">Turn your references into a bento.</h2>
            <p className="text-caption-12 text-text-tertiary">Drop images below. No account needed.</p>
          </div>
          <TryBoard />
        </div>
        <div className="flex flex-col gap-4 md:hidden">
          <div className="grid aspect-[350/300] grid-cols-4 grid-rows-3 gap-1.5 rounded-3xl bg-bg-surface p-2">
            {[
              [C.rust, "col-span-2 row-span-2"],
              [C.cream, "col-span-2"],
              [C.slate, ""],
              [C.sand, ""],
              [C.coral, ""],
              [C.blush, "col-span-3"],
            ].map(([c, cls], i) => (
              <span key={i} className={`rounded-xl ${cls}`} style={{ background: c }} />
            ))}
          </div>
          <EmailMeTheLink />
        </div>
      </section>

      <BuildWithTaste />

      {/* Problem */}
      <section className="flex flex-col items-center gap-3 px-5 pb-16 pt-28 text-left md:items-center md:pt-36 md:text-center">
        <p className="text-[24px] font-medium leading-tight tracking-[-0.02em] text-text-tertiary md:text-[40px]">Moodboards used to take an afternoon.</p>
        <p className="text-[24px] font-medium leading-tight tracking-[-0.02em] text-text-primary md:text-[40px]">Now they take a minute.</p>
        <p className="max-w-[640px] text-body-15 text-text-secondary">
          Screenshots in one folder, Pinterest pins in another, and an hour lost lining them up by hand. Then it&rsquo;s time to build, and the direction lives in someone&rsquo;s head.
        </p>
      </section>

      {/* Scattered references become a bento */}
      <section aria-hidden className="mx-auto grid max-w-[1280px] items-center gap-8 px-5 pb-28 md:grid-cols-[1fr_auto_1fr] md:px-20">
        <div className="relative h-[300px] rounded-3xl border-[1.5px] border-dashed border-border-strong md:h-[380px]">
          <span className="absolute left-4 top-3 text-caption-12 text-text-tertiary">References</span>
          {[
            [C.blush, "8%", "18%", "28%", "26%", -4],
            [C.coral, "44%", "12%", "22%", "36%", 4],
            [C.sand, "72%", "22%", "20%", "20%", 3],
            [C.slate, "14%", "48%", "24%", "36%", 3],
            [C.cream, "42%", "56%", "30%", "26%", -3],
            [C.rust, "74%", "48%", "18%", "34%", -8],
            [C.plum, "26%", "74%", "26%", "20%", 2],
          ].map(([c, l, t, w, h, r], i) => (
            <span
              key={i}
              className="absolute rounded-xl shadow-float"
              style={{ background: c as string, left: l, top: t, width: w, height: h, transform: `rotate(${r}deg)` }}
            />
          ))}
        </div>
        <span className="mx-auto inline-flex h-10 w-20 items-center justify-center rounded-full bg-action-primary text-action-on-primary">
          <Icon name="arrow-right" />
        </span>
        <div className="grid h-[300px] grid-cols-4 grid-rows-3 gap-2 rounded-3xl bg-bg-surface p-2 md:h-[380px]">
          {[
            [C.rust, "col-span-2 row-span-2"],
            [C.cream, "col-span-2"],
            [C.slate, ""],
            [C.sand, ""],
            [C.coral, ""],
            [C.blush, "col-span-3"],
          ].map(([c, cls], i) => (
            <span key={i} className={`rounded-xl ${cls}`} style={{ background: c }} />
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto flex max-w-[1280px] flex-col gap-14 px-5 pb-32 md:px-20">
        <h2 className="text-center text-[28px] font-medium tracking-[-0.02em] text-text-primary md:text-[40px]">
          Everything a moodboard needs, in one canvas.
        </h2>
        <div className="grid gap-10 md:grid-cols-3">
          {features.map(([icon, title, body]) => (
            <FeatureItem key={title} icon={icon} title={title} body={body} />
          ))}
        </div>
      </section>

      {/* Teams */}
      <DecideTogether />

      {/* Enterprise */}
      <section className="px-5 pb-28 md:px-20">
        <div className="mx-auto flex max-w-[1280px] flex-col justify-between gap-6 rounded-[28px] bg-bg-subtle p-8 md:flex-row md:items-center md:px-12">
          <div className="flex flex-col gap-2">
            <h2 className="text-heading-20 text-text-primary">Buying for the whole design team?</h2>
            <p className="text-body-15 text-text-secondary">Several team workspaces, SSO, an audit log and invoice billing.</p>
          </div>
          <div>
            <LinkButton href="/enterprise" variant="ghost" trailingIcon="arrow-right">
              Talk to us
            </LinkButton>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="bg-bg-surface px-5 py-24">
        <div className="mx-auto flex max-w-[880px] flex-col gap-8">
          <h2 className="text-center text-[28px] font-medium tracking-[-0.02em] text-text-primary md:text-[40px]">FAQ</h2>
          <div>
            {homeFaq.map(([q, a], i) => (
              <FaqItem key={q} question={q} answer={a} defaultOpen={i === 0} />
            ))}
          </div>
        </div>
      </section>

      {/* Final call to action */}
      <section className="flex flex-col items-center gap-8 px-5 py-28 text-center">
        <h2 className="max-w-[1000px] text-[28px] font-medium leading-tight tracking-[-0.02em] text-text-primary md:text-[40px]">
          Collect references, collaborate on direction, and build with taste.
        </h2>
        <div className="flex gap-2">
          <LinkButton href="/try">Try it free</LinkButton>
          <LinkButton href="/connect" variant="secondary" trailingIcon="arrow-right">
            Connect your agent
          </LinkButton>
        </div>
      </section>
    </main>
  );
}
