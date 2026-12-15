import "server-only";
import { cookies } from "next/headers";
import { env } from "../env";
import { CONFIRM_COOKIE, CONFIRM_WINDOW_MS, readConfirm, signConfirm } from "./confirm-token";

/*
 * "Confirm it's you": a fresh 6-digit code (email, or the authenticator app) before the important things, valid for 15 minutes.
 * Every protected action checks this on the server; the dialog in the browser only collects the code.
 */
export async function isConfirmed(userId: string) {
  return readConfirm((await cookies()).get(CONFIRM_COOKIE)?.value, userId, env("DEPOD_SECRET"));
}

export async function markConfirmed(userId: string) {
  (await cookies()).set(CONFIRM_COOKIE, signConfirm(userId, env("DEPOD_SECRET")), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: CONFIRM_WINDOW_MS / 1000,
  });
}

export async function clearConfirmed() {
  (await cookies()).delete(CONFIRM_COOKIE);
}

/** What a protected action hands back when the person hasn't confirmed lately; null when they have. */
export async function needsConfirm(userId: string): Promise<{ ok: false; error: "confirm" } | null> {
  return (await isConfirmed(userId)) ? null : { ok: false, error: "confirm" };
}
