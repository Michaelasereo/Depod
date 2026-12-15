"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { verifiedUser } from "@/lib/security/flow";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/env";
import { LIMITS, type Interval, type PaidPlan } from "@/lib/data/plans";
import { initialize, paystackReady } from "@/lib/billing/paystack";
import { downgradeToFree, paidSeats, priceFor } from "@/lib/billing/apply";

/* Phase 6: plans and billing. Only owners change billing; the writes go through the server key. */
type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

import { needsConfirm } from "@/lib/security/confirm";

async function owner(workspaceId: string) {
  const v = await verifiedUser();
  if (!v) redirect("/auth/continue");
  const { data } = await v.supabase.from("members").select("role").eq("workspace_id", workspaceId).eq("user_id", v.user.id).maybeSingle();
  if (data?.role !== "owner") return null;
  const { data: ws } = await supabaseAdmin().from("workspaces").select("*").eq("id", workspaceId).single();
  return ws ? { ...v, ws } : null;
}

const done = () => {
  revalidatePath("/settings", "layout");
  revalidatePath("/home");
};

/** 12: Switch to Pro / Team. Sends the owner to Paystack; /billing/return finishes it. */
export async function startCheckout(workspaceId: string, plan: PaidPlan, interval: Interval): Promise<Result<{ url: string }>> {
  const o = await owner(workspaceId);
  if (!o) return { ok: false, error: "owner_only" };
  if (plan === "pro" && o.ws.kind !== "personal") return { ok: false, error: "pro_personal" };
  if (plan === "team" && o.ws.kind !== "team") return { ok: false, error: "team_only" };
  if (!paystackReady()) return { ok: false, error: "not_configured" };
  const seats = plan === "team" ? await paidSeats(workspaceId) : 1;
  try {
    const r = await initialize({
      email: o.ws.billing_email ?? o.user.email ?? "",
      amountCents: priceFor(plan, interval, seats),
      reference: `dp_${randomUUID()}`,
      callbackUrl: `${siteUrl()}/billing/return`,
      metadata: { workspace_id: workspaceId, plan, interval, seats, kind: "subscribe" },
    });
    return { ok: true, url: r.authorization_url };
  } catch {
    return { ok: false, error: "failed" };
  }
}

/**
 * 13 Update card. When a renewal failed (52a) this pays what's owed with the new card. Otherwise Paystack
 * needs a small charge to save a card; it's $1 and refunded straight away.
 */
export async function updateCard(workspaceId: string): Promise<Result<{ url: string }>> {
  const o = await owner(workspaceId);
  if (!o) return { ok: false, error: "owner_only" };
  const gate = await needsConfirm(o.user.id);
  if (gate) return gate;
  if (!paystackReady()) return { ok: false, error: "not_configured" };
  const plan = (o.ws.plan === "pro" ? "pro" : "team") as PaidPlan;
  const interval = (o.ws.billing_interval ?? "month") as Interval;
  const seats = plan === "team" ? await paidSeats(workspaceId) : 1;
  const owed = o.ws.billing_status === "past_due" || o.ws.billing_status === "read_only";
  try {
    const r = await initialize({
      email: o.ws.billing_email ?? o.user.email ?? "",
      amountCents: owed ? priceFor(plan, interval, seats) : 100,
      reference: `dp_${randomUUID()}`,
      callbackUrl: `${siteUrl()}/billing/return`,
      metadata: { workspace_id: workspaceId, plan, interval, seats, kind: owed ? "renewal" : "card" },
    });
    return { ok: true, url: r.authorization_url };
  } catch {
    return { ok: false, error: "failed" };
  }
}

/** 54: stays on the plan until the renewal date, then Free. */
export async function cancelPlan(workspaceId: string): Promise<Result> {
  const o = await owner(workspaceId);
  if (!o) return { ok: false, error: "owner_only" };
  const gate = await needsConfirm(o.user.id);
  if (gate) return gate;
  await supabaseAdmin().from("workspaces").update({ cancel_at_period_end: true }).eq("id", workspaceId);
  done();
  return { ok: true };
}

export async function keepPlan(workspaceId: string): Promise<Result> {
  const o = await owner(workspaceId);
  if (!o) return { ok: false, error: "owner_only" };
  await supabaseAdmin().from("workspaces").update({ cancel_at_period_end: false, keep_on_free: null }).eq("id", workspaceId);
  done();
  return { ok: true };
}

/**
 * 53 Move to Free with the moodboards to keep editing. A paid plan runs to its renewal date first;
 * a trial or an unpaid plan moves now.
 */
export async function moveToFree(workspaceId: string, keep: string[]): Promise<Result<{ now: boolean }>> {
  const o = await owner(workspaceId);
  if (!o) return { ok: false, error: "owner_only" };
  const gate = await needsConfirm(o.user.id);
  if (gate) return gate;
  const admin = supabaseAdmin();
  const { data: boards } = await admin.from("moodboards").select("id").eq("workspace_id", workspaceId).in("id", keep);
  const chosen = (boards ?? []).map((b) => b.id).slice(0, LIMITS.free.moodboards ?? 3);
  await admin.from("workspaces").update({ keep_on_free: chosen }).eq("id", workspaceId);
  const paid = o.ws.billing_status === "active" && o.ws.renews_at && new Date(o.ws.renews_at) > new Date();
  if (paid) await admin.from("workspaces").update({ cancel_at_period_end: true }).eq("id", workspaceId);
  else await downgradeToFree(workspaceId);
  done();
  return { ok: true, now: !paid };
}

/** 51b Stay on Free: the trial-ended modal is seen once. */
export async function dismissTrialEnded(workspaceId: string) {
  const o = await owner(workspaceId);
  if (!o) return;
  await supabaseAdmin().from("workspaces").update({ trial_ends_at: null }).eq("id", workspaceId);
  done();
}
