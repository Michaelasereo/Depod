"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { codeEmail, sendEmail } from "@/lib/email/send";
import { callerAddress, hitLimits, waitText } from "@/lib/rate-limit";
import { siteUrl } from "@/lib/env";
import { AFTER_SIGN_IN, finishSecondStep, sendEmailCode } from "@/lib/security/flow";
import { lockedUntil, redeemRecoveryCode, verifyEmailCode, recordFailure, clearFailures } from "@/lib/security/codes";
import { clearStep } from "@/lib/security/device";
import { clearConfirmed } from "@/lib/security/confirm";

export type FormState = { error?: string; sent?: boolean } | undefined;

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return host ? `${proto}://${host}` : siteUrl();
}

const safeNext = (next: unknown) => (typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : AFTER_SIGN_IN);

export async function signInWithGoogle(formData: FormData) {
  const supabase = await supabaseServer();
  const next = safeNext(formData.get("next"));
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) redirect("/sign-in?error=google");
  redirect(data.url);
}

/*
 * Email sign-in and sign-up by 6-digit code. Supabase makes the code (generateLink does not send anything);
 * Depod sends it through Resend in the Depod code email (60g). Typing it in signs the person in, or creates their account.
 */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function issueSignInCode(email: string): Promise<FormState> {
  if (!EMAIL_RE.test(email)) return { error: "Enter a valid email address." };
  const retry = await hitLimits([`code:e:${email}`, `code:ip:${await callerAddress()}`], [5, 20], 600);
  if (retry > 0) return { error: `Too many codes sent. Try again in ${waitText(retry)}.` };
  const { data, error } = await supabaseAdmin().auth.admin.generateLink({ type: "magiclink", email });
  const code = data?.properties?.email_otp;
  if (error || !code) return { error: "We couldn't send the code. Try again." };
  await sendEmail(codeEmail(email, code));
  return { sent: true };
}

export async function sendSignInCode(_: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const res = await issueSignInCode(email);
  if (res?.error) return res;
  const next = safeNext(formData.get("next"));
  const nextParam = next === AFTER_SIGN_IN ? "" : `&next=${encodeURIComponent(next)}`;
  redirect(`/sign-in/check-email?email=${encodeURIComponent(email)}${nextParam}`);
}

export async function resendSignInCode(_: FormState, formData: FormData): Promise<FormState> {
  return issueSignInCode(String(formData.get("email") ?? "").trim().toLowerCase());
}

export async function verifySignInCode(_: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const code = String(formData.get("code") ?? "");
  if (!EMAIL_RE.test(email)) redirect("/sign-in");
  if (code.length !== 6) return { error: "Enter all 6 digits." };
  const retry = await hitLimits([`vcode:e:${email}`, `vcode:ip:${await callerAddress()}`], [10, 40], 900);
  if (retry > 0) return { error: `Too many wrong codes. Try again in ${waitText(retry)}.` };
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
  if (error) return { error: "That code isn't right, or it has expired. Check the email or send a new code." };
  redirect(`/auth/continue?next=${encodeURIComponent(safeNext(formData.get("next")))}`);
}

const lockMessage = (iso?: string) => {
  const mins = iso ? Math.max(1, Math.ceil((new Date(iso).getTime() - Date.now()) / 60_000)) : 15;
  return `Too many wrong codes. Try again in ${mins} minute${mins === 1 ? "" : "s"}.`;
};

export async function verifyEmail(_: FormState, formData: FormData): Promise<FormState> {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/sign-in");
  const code = String(formData.get("code") ?? "");
  if (code.length !== 6) return { error: "Enter all 6 digits." };
  const res = await verifyEmailCode(data.user.id, code);
  if (!res.ok) {
    if (res.reason === "locked") return { error: lockMessage(res.lockedUntil) };
    if (res.reason === "expired") return { error: "That code has expired. Send a new one." };
    return { error: "That code isn't right. Check the email and try again." };
  }
  await finishSecondStep(formData.get("trust") === "on");
  redirect(safeNext(formData.get("next")));
}

export async function resendEmailCode(): Promise<FormState> {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/sign-in");
  const locked = await lockedUntil(data.user.id);
  if (locked) return { error: lockMessage(locked.toISOString()) };
  await sendEmailCode();
  return { sent: true };
}

export async function verifyAuthenticator(_: FormState, formData: FormData): Promise<FormState> {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/sign-in");
  const userId = data.user.id;
  const locked = await lockedUntil(userId);
  if (locked) return { error: lockMessage(locked.toISOString()) };

  if (formData.get("mode") === "recovery") {
    const res = await redeemRecoveryCode(userId, String(formData.get("recovery") ?? ""));
    if (!res.ok) return { error: res.reason === "locked" ? lockMessage(res.lockedUntil) : "That recovery code isn't right, or it's been used." };
  } else {
    const code = String(formData.get("code") ?? "");
    if (code.length !== 6) return { error: "Enter all 6 digits." };
    const { data: factors } = await supabase.auth.mfa.listFactors();
    const factor = factors?.totp.find((f) => f.status === "verified");
    if (!factor) redirect("/auth/continue");
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    if (error) {
      const until = await recordFailure(userId);
      return { error: until ? lockMessage(until.toISOString()) : "That code isn't right. Check your app and try again." };
    }
    await clearFailures(userId);
  }
  await finishSecondStep(formData.get("trust") === "on");
  redirect(safeNext(formData.get("next")));
}

export async function signOut() {
  const supabase = await supabaseServer();
  await supabase.auth.signOut({ scope: "local" });
  await clearStep();
  await clearConfirmed();
  redirect("/sign-in");
}
