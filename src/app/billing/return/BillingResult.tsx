import { Illustration } from "@/components/illustration/Illustration";
import { LinkButton } from "@/components/ui/Button";

const PERKS = {
  team: "roles, comments, reactions and the locked direction",
  pro: "unlimited moodboards, 500 images each and saved versions",
} as const;

/* 27 success, 28 failed, and the quieter card-saved case. */
export function BillingResult({
  state,
  plan = "team",
  workspace = "Your workspace",
}: {
  state: "success" | "failed" | "card";
  plan?: "pro" | "team";
  workspace?: string;
}) {
  const copy =
    state === "success"
      ? {
          art: "payment-success" as const,
          title: `You're on ${plan === "team" ? "Team" : "Pro"}`,
          body: `${workspace} now has ${PERKS[plan]}. A receipt is on its way.`,
        }
      : state === "card"
        ? { art: "payment-success" as const, title: "Card updated", body: "Your new card is saved for renewals. The $1 check is refunded." }
        : { art: "payment-failed" as const, title: "Payment didn't go through", body: "Your card wasn't charged. Try again, or use a different card." };
  return (
    <div className="flex w-[360px] max-w-full flex-col items-center gap-2 text-center">
      <Illustration name={copy.art} />
      <div className="h-2" />
      <h1 className="text-heading-20 text-text-primary">{copy.title}</h1>
      <p className="text-body-15 text-text-secondary">{copy.body}</p>
      <div className="h-2" />
      <div className="flex gap-2">
        {state === "failed" && (
          <LinkButton href="/settings/plans" variant="secondary">
            Try again
          </LinkButton>
        )}
        <LinkButton href="/home">Back to Depod</LinkButton>
      </div>
    </div>
  );
}
