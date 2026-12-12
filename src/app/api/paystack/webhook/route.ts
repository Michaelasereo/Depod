import { NextResponse, type NextRequest } from "next/server";
import { validSignature, verify } from "@/lib/billing/paystack";
import { applySuccess } from "@/lib/billing/apply";

/*
 * Paystack webhook. Checks the HMAC SHA-512 signature, then re-verifies the charge with Paystack before
 * changing anything. Safe to receive twice; the return page may already have applied the payment.
 */
export async function POST(request: NextRequest) {
  if (!process.env.PAYSTACK_SECRET_KEY) return NextResponse.json({ error: "not configured" }, { status: 503 });
  const raw = await request.text();
  if (!validSignature(raw, request.headers.get("x-paystack-signature"))) return NextResponse.json({ error: "bad signature" }, { status: 401 });
  const event = JSON.parse(raw) as { event: string; data?: { reference?: string } };
  if (event.event === "charge.success" && event.data?.reference) {
    try {
      await applySuccess(await verify(event.data.reference));
    } catch {
      return NextResponse.json({ error: "retry" }, { status: 500 });
    }
  }
  return NextResponse.json({ received: true });
}
