"use client";

import { useState } from "react";
import { PlanCard } from "@/components/site/site";
import { cn } from "@/lib/cn";
import { PRICES } from "@/lib/data/plans";

export function PricingCards() {
  const [yearly, setYearly] = useState(false);
  const k = yearly ? "year" : "month";
  return (
    <>
      <div role="radiogroup" aria-label="Billing period" className="-mt-4 flex rounded-full bg-bg-subtle p-1">
        {[false, true].map((y) => (
          <button
            key={String(y)}
            type="button"
            role="radio"
            aria-checked={yearly === y}
            onClick={() => setYearly(y)}
            className={cn("h-8 rounded-full px-4 text-label-13", yearly === y ? "bg-bg-surface text-text-primary shadow-sm" : "text-text-secondary")}
          >
            {y ? "Yearly · save 25%" : "Monthly"}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-start justify-center gap-4">
        <PlanCard
          name="Free"
          price="$0"
          features={["3 moodboards", "50 images each", "Share links", "Depod mark on exports"]}
          actionLabel="Start free"
          actionHref="/try"
        />
        <PlanCard
          name="Pro"
          price={`$${PRICES.pro[k] / 100}`}
          unit={`a ${k}`}
          features={["Unlimited moodboards", "500 images each", "No export mark", "Saved versions"]}
          actionLabel="Choose Pro"
          actionHref="/sign-in?next=/settings/plans"
        />
        <PlanCard
          name="Team"
          price={`$${PRICES.team[k] / 100}`}
          unit={`per member a ${k}`}
          features={["Everything in Pro", "Roles, comments, reactions", "Lock a direction", "2,000 images each"]}
          actionLabel="Start Team trial"
          actionHref="/sign-in?next=/new-team"
          note="14-day trial, no card"
          highlight
        />
        <PlanCard
          name="Enterprise"
          price="Custom"
          unit="from ~$18 per member"
          features={["Several team workspaces", "SSO and SCIM", "Audit log, admin console", "Invoice billing"]}
          actionLabel="Talk to us"
          actionHref="/enterprise"
        />
      </div>
    </>
  );
}
