"use server";

import { headers } from "next/headers";
import { verifiedUser } from "@/lib/security/flow";
import { approve, checkAuthorize, errorRedirect } from "@/lib/mcp/oauth";
import { needsConfirm } from "@/lib/security/confirm";

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}`;
}

/** 64e Allow access / Don't allow. Re-checks the whole request; returns where to send the browser. */
export async function decide(params: Record<string, string>, allow: boolean): Promise<{ url: string } | { error: string }> {
  const v = await verifiedUser();
  if (!v) return { error: "Your session ended. Sign in again." };
  const check = await checkAuthorize(params, await origin());
  if (check.kind === "fatal") return { error: check.message };
  if (check.kind === "error") return { url: check.url };
  const { client, redirectUri, challenge, state } = check.req;
  if (!allow) return { url: errorRedirect(redirectUri, "access_denied", state, "The person didn't allow access.") };
  // Giving an app access to your moodboards needs a fresh code.
  if (await needsConfirm(v.user.id)) return { error: "confirm" };
  const code = await approve(v.user.id, client, redirectUri, challenge);
  if (!code) return { error: "We couldn't connect the app. Try again." };
  const u = new URL(redirectUri);
  u.searchParams.set("code", code);
  if (state) u.searchParams.set("state", state);
  u.searchParams.set("iss", await origin());
  return { url: u.toString() };
}
