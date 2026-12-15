import { createHmac, timingSafeEqual } from "node:crypto";

/* The "recently confirmed" proof: a signed cookie saying this user typed a fresh code a few minutes ago. */
export const CONFIRM_COOKIE = "depod_confirm";
export const CONFIRM_WINDOW_MS = 15 * 60_000;

const sig = (payload: string, secret: string) => createHmac("sha256", secret).update(`confirm.${payload}`).digest("base64url");

export function signConfirm(userId: string, secret: string, now = Date.now()) {
  const payload = `${userId}.${now + CONFIRM_WINDOW_MS}`;
  return `${payload}.${sig(payload, secret)}`;
}

export function readConfirm(value: string | undefined, userId: string, secret: string, now = Date.now()): boolean {
  if (!value) return false;
  const [uid, exp, given] = value.split(".");
  if (!uid || !exp || !given || uid !== userId) return false;
  if (!(Number(exp) > now)) return false;
  const want = Buffer.from(sig(`${uid}.${exp}`, secret));
  const got = Buffer.from(given);
  return want.length === got.length && timingSafeEqual(want, got);
}
