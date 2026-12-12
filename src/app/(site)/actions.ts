"use server";

import { headers } from "next/headers";
import { siteUrl } from "@/lib/env";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { computerLinkEmail, enterpriseLeadEmail, sendEmail } from "@/lib/email/send";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
type State = { ok?: boolean; error?: string } | undefined;

/* Very small per-instance throttle so the forms can't be used to send lots of email. */
const recent = new Map<string, number>();
async function throttled(key: string) {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const k = `${key}:${ip}`;
  const last = recent.get(k) ?? 0;
  if (Date.now() - last < 30_000) return true;
  recent.set(k, Date.now());
  return false;
}

/** M2: Email me the link. */
export async function emailMeTheLink(_: State, form: FormData): Promise<State> {
  const email = String(form.get("email") ?? "").trim();
  if (!EMAIL.test(email)) return { error: "Enter an email address like you@studio.co." };
  if (await throttled("link")) return { ok: true };
  await sendEmail(computerLinkEmail(email, `${siteUrl()}/try`));
  return { ok: true };
}

/** M4: the Enterprise form. Kept in the database, and emailed to SALES_EMAIL when it's set. */
export async function sendEnterpriseEnquiry(_: State, form: FormData): Promise<State> {
  const get = (k: string, max = 200) =>
    String(form.get(k) ?? "")
      .trim()
      .slice(0, max);
  const lead = { name: get("name"), email: get("email"), company: get("company"), size: get("size", 40), note: get("note", 4000) };
  if (!lead.name || !lead.company) return { error: "Add your name and company." };
  if (!EMAIL.test(lead.email)) return { error: "Enter a work email like you@company.com." };
  if (await throttled("lead")) return { ok: true };
  const { error } = await supabaseAdmin().from("enterprise_leads").insert(lead);
  if (error) return { error: "We couldn't send that. Try again in a minute." };
  if (process.env.SALES_EMAIL) await sendEmail(enterpriseLeadEmail(process.env.SALES_EMAIL, lead));
  return { ok: true };
}
