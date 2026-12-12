import "server-only";
import crypto from "node:crypto";

/*
 * Paystack, server side. Depod charges cards itself on renewal (charge_authorization), because Team is priced
 * per seat and Paystack plans have a fixed amount. Without PAYSTACK_SECRET_KEY nothing here runs.
 */
const BASE = "https://api.paystack.co";

export const paystackReady = () => !!process.env.PAYSTACK_SECRET_KEY;

async function call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) throw new Error("paystack_not_configured");
  const res = await fetch(`${BASE}${path}`, {
    method: init.method ?? (init.body ? "POST" : "GET"),
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const json = (await res.json()) as { status: boolean; message: string; data: T };
  if (!res.ok || !json.status) throw new Error(`paystack: ${json.message ?? res.status}`);
  return json.data;
}

export type Meta = { workspace_id: string; plan: "pro" | "team"; interval: "month" | "year"; seats: number; kind: "subscribe" | "card" | "renewal" };

export function initialize(p: { email: string; amountCents: number; reference: string; callbackUrl: string; metadata: Meta }) {
  return call<{ authorization_url: string; reference: string }>("/transaction/initialize", {
    body: {
      email: p.email,
      amount: p.amountCents,
      currency: "USD",
      reference: p.reference,
      callback_url: p.callbackUrl,
      metadata: p.metadata,
      channels: ["card"],
    },
  });
}

export type Txn = {
  status: "success" | "failed" | "abandoned" | string;
  reference: string;
  amount: number;
  currency: string;
  metadata: Meta | string | null;
  customer: { email: string; customer_code: string };
  authorization: { authorization_code: string; brand: string; last4: string; exp_month: string; exp_year: string; reusable: boolean };
};

export const verify = (reference: string) => call<Txn>(`/transaction/verify/${encodeURIComponent(reference)}`);

export function chargeAuthorization(p: { email: string; authorization: string; amountCents: number; reference: string; metadata: Meta }) {
  return call<Txn>("/transaction/charge_authorization", {
    body: { email: p.email, authorization_code: p.authorization, amount: p.amountCents, currency: "USD", reference: p.reference, metadata: p.metadata },
  });
}

export const refund = (reference: string) => call<unknown>("/refund", { body: { transaction: reference } });

/** Webhooks are signed with HMAC SHA-512 of the raw body, using the secret key. */
export function validSignature(raw: string, signature: string | null) {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key || !signature) return false;
  const digest = crypto.createHmac("sha512", key).update(raw).digest("hex");
  return digest.length === signature.length && crypto.timingSafeEqual(Buffer.from(digest), Buffer.from(signature));
}

export const metaOf = (t: Txn): Meta | null => {
  if (!t.metadata) return null;
  try {
    return typeof t.metadata === "string" ? (JSON.parse(t.metadata) as Meta) : t.metadata;
  } catch {
    return null;
  }
};
