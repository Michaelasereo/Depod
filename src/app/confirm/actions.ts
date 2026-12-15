"use server";

import { verifiedUser, hasAuthenticator, maskEmail } from "@/lib/security/flow";
import { clearFailures, issueEmailCode, lockedUntil, recordFailure, verifyEmailCode } from "@/lib/security/codes";
import { isConfirmed, markConfirmed } from "@/lib/security/confirm";
import { confirmCodeEmail, sendEmail } from "@/lib/email/send";
import { hitLimits, waitText } from "@/lib/rate-limit";

export type StartConfirm = { mode: "done" } | { mode: "authenticator" } | { mode: "email"; masked: string } | { error: string };
export type SubmitConfirm = { ok: true } | { ok: false; error: string };

const lockText = (iso?: string) => {
  const mins = iso ? Math.max(1, Math.ceil((new Date(iso).getTime() - Date.now()) / 60_000)) : 15;
  return `Too many wrong codes. Try again in ${mins} minute${mins === 1 ? "" : "s"}.`;
};

/** Opens the dialog: with an authenticator app it asks for that code; otherwise it emails a new one. */
export async function startConfirm(): Promise<StartConfirm> {
  const v = await verifiedUser();
  if (!v?.user.email) return { error: "Your session ended. Sign in again." };
  if (await isConfirmed(v.user.id)) return { mode: "done" };
  if (await hasAuthenticator()) return { mode: "authenticator" };
  const retry = await hitLimits([`confirm:${v.user.id}`], [4], 600);
  if (retry > 0) return { error: `Too many codes sent. Try again in ${waitText(retry)}.` };
  const code = await issueEmailCode(v.user.id);
  await sendEmail(confirmCodeEmail(v.user.email, code));
  return { mode: "email", masked: maskEmail(v.user.email) };
}

export async function submitConfirm(code: string): Promise<SubmitConfirm> {
  const v = await verifiedUser();
  if (!v) return { ok: false, error: "Your session ended. Sign in again." };
  if (!/^\d{6}$/.test(code)) return { ok: false, error: "Enter all 6 digits." };
  const userId = v.user.id;
  const locked = await lockedUntil(userId);
  if (locked) return { ok: false, error: lockText(locked.toISOString()) };

  if (await hasAuthenticator()) {
    const { data: factors } = await v.supabase.auth.mfa.listFactors();
    const factor = factors?.totp.find((f) => f.status === "verified");
    if (!factor) return { ok: false, error: "We couldn't check the code. Try again." };
    const { error } = await v.supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    if (error) {
      const until = await recordFailure(userId);
      return { ok: false, error: until ? lockText(until.toISOString()) : "That code isn't right. Check your app and try again." };
    }
    await clearFailures(userId);
  } else {
    const res = await verifyEmailCode(userId, code);
    if (!res.ok) {
      if (res.reason === "locked") return { ok: false, error: lockText(res.lockedUntil) };
      if (res.reason === "expired") return { ok: false, error: "That code has expired. Send a new one." };
      return { ok: false, error: "That code isn't right. Check the email and try again." };
    }
  }
  await markConfirmed(userId);
  return { ok: true };
}
