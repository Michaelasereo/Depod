import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PRICES, type Interval, type PaidPlan } from "@/lib/data/plans";
import { randomUUID } from "node:crypto";
import { chargeAuthorization, metaOf, refund, type Txn } from "./paystack";
import { paymentFailedEmail, paymentReceiptEmail, sendEmail } from "@/lib/email/send";
import { siteUrl } from "@/lib/env";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/*
 * Billing state changes, all on the server with the secret key. Every function is safe to run twice
 * (the webhook and the return page may both see the same payment).
 */
const DAY = 864e5;
const GRACE_DAYS = 7;

export const priceFor = (plan: PaidPlan, interval: Interval, seats: number) => PRICES[plan][interval] * (plan === "team" ? Math.max(1, seats) : 1);
export const addPeriod = (from: Date, interval: Interval) => {
  const d = new Date(from);
  if (interval === "year") d.setUTCFullYear(d.getUTCFullYear() + 1);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return d;
};

export async function paidSeats(workspaceId: string) {
  const { count } = await supabaseAdmin()
    .from("members")
    .select("user_id", { count: "exact", head: true })
    .eq("workspace_id", workspaceId)
    .in("role", ["owner", "editor"]);
  return count ?? 1;
}

/** A successful charge: record it once, then set the plan, the card and the next renewal. */
export async function applySuccess(t: Txn) {
  const admin = supabaseAdmin();
  const meta = metaOf(t);
  if (!meta || t.status !== "success") return { ok: false as const };
  const { data: seen } = await admin.from("invoices").select("id").eq("reference", t.reference).maybeSingle();
  if (seen) return { ok: true as const, workspaceId: meta.workspace_id, plan: meta.plan };

  const { data: ws } = await admin.from("workspaces").select("id, name, plan, renews_at, billing_email").eq("id", meta.workspace_id).single();
  if (!ws) return { ok: false as const };
  const card = t.authorization?.reusable
    ? {
        paystack_authorization: t.authorization.authorization_code,
        card_brand: t.authorization.brand,
        card_last4: t.authorization.last4,
        card_exp: `${t.authorization.exp_month}/${String(t.authorization.exp_year).slice(-2)}`,
      }
    : {};

  if (meta.kind === "card") {
    // A small charge to save a new card; it's refunded straight away.
    await admin
      .from("workspaces")
      .update({ ...card, paystack_customer: t.customer.customer_code })
      .eq("id", ws.id);
    await refund(t.reference).catch(() => {});
    await admin
      .from("invoices")
      .insert({ workspace_id: ws.id, amount_cents: t.amount, status: "refunded", description: "Card check (refunded)", reference: t.reference });
    return { ok: true as const, workspaceId: ws.id, plan: ws.plan };
  }

  const start = meta.kind === "renewal" && ws.renews_at && new Date(ws.renews_at) > new Date(Date.now() - 30 * DAY) ? new Date(ws.renews_at) : new Date();
  const renews = addPeriod(start, meta.interval);
  await admin
    .from("workspaces")
    .update({
      ...card,
      plan: meta.plan,
      billing_status: "active",
      billing_interval: meta.interval,
      renews_at: renews.toISOString(),
      grace_until: null,
      cancel_at_period_end: false,
      trial_ends_at: null,
      seat_limit: null,
      keep_on_free: null,
      billing_email: t.customer.email,
      paystack_customer: t.customer.customer_code,
    })
    .eq("id", ws.id);
  await admin.from("moodboards").update({ read_only: false }).eq("workspace_id", ws.id).eq("read_only", true);
  const label =
    meta.plan === "team"
      ? `Team · ${meta.seats} member${meta.seats === 1 ? "" : "s"} · ${meta.interval === "year" ? "yearly" : "monthly"}`
      : `Pro · ${meta.interval === "year" ? "yearly" : "monthly"}`;
  await admin.from("invoices").insert({ workspace_id: ws.id, amount_cents: t.amount, status: "paid", description: label, reference: t.reference });
  const { data: inv } = await admin.from("invoices").select("id").eq("reference", t.reference).single();
  await sendEmail(
    paymentReceiptEmail(t.customer.email, {
      workspace: ws.name,
      plan: `${meta.plan === "team" ? "Team" : "Pro"}, ${meta.interval === "year" ? "yearly" : "monthly"}`,
      members: meta.plan === "team" ? `${meta.seats} × $${PRICES.team[meta.interval] / 100}` : undefined,
      amountCents: t.amount,
      paidAt: new Date(),
      card: t.authorization?.last4 ? `${cap(t.authorization.brand)} ending ${t.authorization.last4}` : undefined,
      invoiceUrl: `${siteUrl()}/billing/invoice/${inv?.id ?? ""}`,
    }),
  );
  return { ok: true as const, workspaceId: ws.id, plan: meta.plan };
}

/** 52a: a renewal didn't go through. Seven days to fix the card, then read-only (52b). */
export async function applyRenewalFailure(workspaceId: string, amountCents: number, reference: string) {
  const admin = supabaseAdmin();
  // Retries during grace keep the first deadline; only the first failure emails.
  const { data: before } = await admin.from("workspaces").select("billing_status, grace_until").eq("id", workspaceId).single();
  const retry = before?.billing_status === "past_due" || before?.billing_status === "read_only";
  const grace = retry && before?.grace_until ? new Date(before.grace_until) : new Date(Date.now() + GRACE_DAYS * DAY);
  const { data: ws } = await admin
    .from("workspaces")
    .update({ billing_status: retry ? before!.billing_status : "past_due", grace_until: grace.toISOString() })
    .eq("id", workspaceId)
    .select("name, billing_email, card_brand, card_last4")
    .single();
  if (!retry)
    await admin
      .from("invoices")
      .insert({ workspace_id: workspaceId, amount_cents: amountCents, status: "failed", description: "Renewal didn't go through", reference });
  if (ws?.billing_email && !retry)
    await sendEmail(
      paymentFailedEmail(ws.billing_email, {
        workspace: ws.name,
        card: ws.card_last4 ? `${cap(ws.card_brand ?? "card")} ending ${ws.card_last4}` : undefined,
        graceUntil: grace,
        url: `${siteUrl()}/settings/billing`,
      }),
    );
}

/**
 * Back to Free (trial ended, cancelled, or chosen). Nothing is deleted: moodboards past the Free limit become
 * read-only, keeping the ones chosen in 53 or else the three edited most recently.
 */
export async function downgradeToFree(workspaceId: string) {
  const admin = supabaseAdmin();
  const { data: ws } = await admin.from("workspaces").select("keep_on_free").eq("id", workspaceId).single();
  await admin
    .from("workspaces")
    .update({ plan: "free", billing_status: "none", billing_interval: null, renews_at: null, grace_until: null, cancel_at_period_end: false, seat_limit: null })
    .eq("id", workspaceId);
  const { data: boards } = await admin.from("moodboards").select("id, updated_at").eq("workspace_id", workspaceId).order("updated_at", { ascending: false });
  const keep = new Set((ws?.keep_on_free as string[] | null)?.slice(0, 3) ?? (boards ?? []).slice(0, 3).map((b) => b.id));
  for (const b of boards ?? [])
    await admin
      .from("moodboards")
      .update({ read_only: !keep.has(b.id) })
      .eq("id", b.id);
}

/** Used by the cron: charge one renewal with the saved card. */
export async function chargeRenewal(ws: {
  id: string;
  plan: string;
  billing_interval: string | null;
  billing_email: string | null;
  paystack_authorization: string | null;
}) {
  const plan = (ws.plan === "pro" ? "pro" : "team") as PaidPlan;
  const interval = (ws.billing_interval ?? "month") as Interval;
  const seats = plan === "team" ? await paidSeats(ws.id) : 1;
  const amount = priceFor(plan, interval, seats);
  const reference = `dp_${randomUUID()}`;
  if (!ws.paystack_authorization || !ws.billing_email) return applyRenewalFailure(ws.id, amount, reference);
  try {
    const t = await chargeAuthorization({
      email: ws.billing_email,
      authorization: ws.paystack_authorization,
      amountCents: amount,
      reference,
      metadata: { workspace_id: ws.id, plan, interval, seats, kind: "renewal" },
    });
    if (t.status === "success") await applySuccess(t);
    else await applyRenewalFailure(ws.id, amount, reference);
  } catch {
    await applyRenewalFailure(ws.id, amount, reference);
  }
}
