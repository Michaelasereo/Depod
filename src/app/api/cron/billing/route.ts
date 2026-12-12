import { NextResponse, type NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/env";
import { sendEmail, trialEndingEmail } from "@/lib/email/send";
import { chargeRenewal, downgradeToFree } from "@/lib/billing/apply";
import { paystackReady } from "@/lib/billing/paystack";

/*
 * Daily billing run (vercel.json, CRON_SECRET):
 * trial reminders (60f) and trial ends (51b), renewals and cancellations, retries during grace (52a),
 * then read-only when grace runs out (52b).
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  if (request.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const admin = supabaseAdmin();
  const now = new Date();
  const iso = now.toISOString();
  const out = { reminded: 0, trialsEnded: 0, renewed: 0, cancelled: 0, readOnly: 0 };

  // Trials: a reminder three days out, then Free. trial_ends_at stays set so Home can show 51b once.
  const in2 = new Date(now.getTime() + 2 * 864e5).toISOString();
  const in3 = new Date(now.getTime() + 3 * 864e5).toISOString();
  const { data: ending } = await admin
    .from("workspaces")
    .select("id, name")
    .eq("plan", "team")
    .eq("billing_status", "none")
    .gt("trial_ends_at", in2)
    .lte("trial_ends_at", in3);
  for (const w of ending ?? []) {
    const { data: owners } = await admin.from("members").select("user_id").eq("workspace_id", w.id).eq("role", "owner");
    for (const o of owners ?? []) {
      const { data } = await admin.auth.admin.getUserById(o.user_id);
      if (data.user?.email) await sendEmail(trialEndingEmail(data.user.email, { workspace: w.name, days: 3, url: `${siteUrl()}/settings/plans` }));
      out.reminded++;
    }
  }
  const { data: ended } = await admin.from("workspaces").select("id").eq("plan", "team").eq("billing_status", "none").lte("trial_ends_at", iso);
  for (const w of ended ?? []) {
    await downgradeToFree(w.id);
    await admin.from("workspaces").update({ trial_ends_at: iso }).eq("id", w.id);
    out.trialsEnded++;
  }

  // Renewals due today, and retries for cards that failed.
  const { data: due } = await admin
    .from("workspaces")
    .select("id, plan, billing_status, billing_interval, billing_email, paystack_authorization, cancel_at_period_end")
    .in("billing_status", ["active", "past_due"])
    .lte("renews_at", iso);
  for (const w of due ?? []) {
    if (w.cancel_at_period_end) {
      await downgradeToFree(w.id);
      out.cancelled++;
    } else if (paystackReady()) {
      await chargeRenewal(w);
      out.renewed++;
    }
  }

  // Grace is over: read-only until payment works. Nothing is deleted.
  const { data: lapsed } = await admin
    .from("workspaces")
    .update({ billing_status: "read_only" })
    .eq("billing_status", "past_due")
    .lte("grace_until", iso)
    .select("id");
  out.readOnly = lapsed?.length ?? 0;

  return NextResponse.json(out);
}
