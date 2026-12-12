/** Plan limits from the PRD (Pricing). null means unlimited. */
export type Plan = "free" | "pro" | "team" | "enterprise";

export const LIMITS: Record<Plan, { moodboards: number | null; images: number | null; mark: boolean }> = {
  free: { moodboards: 3, images: 50, mark: true },
  pro: { moodboards: null, images: 500, mark: false },
  team: { moodboards: null, images: 2000, mark: false },
  enterprise: { moodboards: null, images: null, mark: false },
};

export const UPGRADE_TO: Record<Plan, { plan: string; images: number | null } | null> = {
  free: { plan: "Pro", images: 500 },
  pro: { plan: "Team", images: 2000 },
  team: { plan: "Enterprise", images: null },
  enterprise: null,
};

/** Prices in US cents (PRD Pricing). Team is per paid seat (owners and editors). */
export const PRICES = {
  pro: { month: 800, year: 7200 },
  team: { month: 1200, year: 10800 },
} as const;
export type Interval = "month" | "year";
export type PaidPlan = keyof typeof PRICES;

export const money = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;

/** Team collaboration (roles, comments, reactions, direction) needs Team or Enterprise. */
export const hasTeamFeatures = (p: Plan) => p === "team" || p === "enterprise";
