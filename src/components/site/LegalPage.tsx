import Link from "next/link";
import { cn } from "@/lib/cn";
import { LEGAL_UPDATED, type LegalSection } from "@/content/site";

/* M5: one template for Privacy and Terms, with a tab switch and "On this page". */
export function LegalPage({ title, current, sections }: { title: string; current: "privacy" | "terms"; sections: LegalSection[] }) {
  return (
    <main className="mx-auto grid max-w-[1200px] gap-12 px-5 py-16 md:grid-cols-[1fr_280px] md:px-[120px]">
      <div className="flex flex-col gap-10">
        <div className="flex flex-col gap-4">
          <h1 className="text-display-48 text-text-primary max-md:text-display-40">{title}</h1>
          <p className="text-caption-12 text-text-tertiary">Last updated {LEGAL_UPDATED}</p>
          <nav aria-label="Legal pages" className="flex w-fit rounded-full bg-bg-subtle p-1">
            {(["privacy", "terms"] as const).map((p) => (
              <Link
                key={p}
                href={`/${p}`}
                aria-current={current === p ? "page" : undefined}
                className={cn("rounded-full px-4 py-1.5 text-label-13", current === p ? "bg-bg-surface text-text-primary shadow-sm" : "text-text-secondary")}
              >
                {p === "privacy" ? "Privacy" : "Terms"}
              </Link>
            ))}
          </nav>
        </div>
        {sections.map((s) => (
          <section key={s.id} id={s.id} className="flex scroll-mt-24 flex-col gap-3">
            <h2 className="text-heading-20 text-text-primary">{s.title}</h2>
            {s.body.map((b) => (
              <p key={b} className="text-body-15 text-text-secondary">
                {b}
              </p>
            ))}
          </section>
        ))}
      </div>
      <aside className="hidden md:block">
        <nav aria-label="On this page" className="sticky top-8 flex flex-col gap-2 rounded-2xl border border-border-default bg-bg-surface p-4">
          <span className="text-caption-12 text-text-primary">On this page</span>
          {sections.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="text-body-15 text-text-secondary hover:text-text-primary">
              {s.title}
            </a>
          ))}
        </nav>
      </aside>
    </main>
  );
}
