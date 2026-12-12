import type { Metadata } from "next";
import { Icon } from "@/components/icon/Icon";
import { FaqItem } from "@/components/site/site";
import { pricingFaq } from "@/content/site";
import { PricingCards } from "./PricingCards";

export const metadata: Metadata = { title: "Pricing · Depod" };

const rows: Array<[string, ...Array<string | boolean>]> = [
  ["Moodboards", "3", "Unlimited", "Unlimited", "Unlimited"],
  ["Images per moodboard", "50", "500", "2,000", "Unlimited"],
  ["Export mark", "On", "Off", "Off", "Off"],
  ["Share links", true, true, true, true],
  ["Projects and project bento", true, true, true, true],
  ["Roles (owner, editor, viewer)", false, false, true, true],
  ["Comments and reactions", false, false, true, true],
  ["Lock a direction, history", false, false, true, true],
  ["SSO, audit log, admin console", false, false, false, true],
];

/* M3 Pricing. */
export default function Pricing() {
  return (
    <main>
      <section className="flex flex-col items-center gap-10 px-5 pb-16 pt-16 md:pt-20">
        <div className="flex flex-col items-center gap-3 text-center">
          <h1 className="text-display-64 text-text-primary max-md:text-display-40">Pricing</h1>
          <p className="text-body-15 text-text-secondary">Free to try. Teams pay for collaboration, not the layout.</p>
        </div>
        <PricingCards />
      </section>

      <section className="bg-bg-surface px-5 py-20">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-10">
          <h2 className="text-center text-display-40 text-text-primary">Compare plans</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-body-15">
              <thead>
                <tr>
                  <th scope="col" className="w-[40%]">
                    <span className="sr-only">Feature</span>
                  </th>
                  {["Free", "Pro", "Team", "Enterprise"].map((p) => (
                    <th key={p} scope="col" className="pb-4 text-center text-label-13 text-text-primary">
                      {p}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(([label, ...cells]) => (
                  <tr key={label} className="border-t border-border-default">
                    <th scope="row" className="py-4 text-left font-normal text-text-primary">
                      {label}
                    </th>
                    {cells.map((c, i) => (
                      <td key={i} className="py-4 text-center text-text-secondary">
                        {c === true ? (
                          <Icon name="check" size={16} className="mx-auto text-icon-primary" />
                        ) : c === false ? (
                          <span className="text-text-tertiary" aria-label="Not included">
                            —
                          </span>
                        ) : (
                          c
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="px-5 py-20">
        <div className="mx-auto flex max-w-[880px] flex-col gap-8">
          <h2 className="text-center text-display-40 text-text-primary">Questions</h2>
          <div>
            {pricingFaq.map(([q, a]) => (
              <FaqItem key={q} question={q} answer={a} />
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
