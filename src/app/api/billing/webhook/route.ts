import { NextResponse } from "next/server";
import { normalizeStripeEvent, verifyWebhookSignature } from "@/lib/billing/stripe";
import { applySubscriptionEvent } from "@/server/billing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HANDLED = new Set([
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "invoice.paid",
  "invoice.payment_failed",
]);

/**
 * The raw body is required for signature verification, so this route never
 * parses JSON before checking the signature.
 */
export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Billing webhook is not configured." }, { status: 503 });
  }

  const payload = await request.text();
  if (!payload) {
    return NextResponse.json({ error: "Empty payload." }, { status: 400 });
  }

  const verification = verifyWebhookSignature({
    payload,
    header: request.headers.get("stripe-signature"),
    secret,
  });

  if (!verification.valid) {
    // Signature failures are never processed, even partially.
    return NextResponse.json({ error: `Invalid signature: ${verification.error}` }, { status: 400 });
  }

  let event: Record<string, unknown>;
  try {
    event = JSON.parse(payload) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Malformed JSON." }, { status: 400 });
  }

  const type = String(event.type ?? "");
  if (!HANDLED.has(type)) {
    return NextResponse.json({ received: true, ignored: type });
  }

  const normalized = normalizeStripeEvent(event);

  // A checkout completion carries the buyer in client_reference_id rather than
  // in subscription metadata, so normalise that before applying.
  if (type === "checkout.session.completed") {
    const session = (event.data as { object?: Record<string, unknown> } | undefined)?.object ?? {};
    const userId = (session.client_reference_id as string | undefined) ?? null;
    const customerId = typeof session.customer === "string" ? session.customer : null;
    normalized.userId = normalized.userId ?? userId;
    normalized.customerId = normalized.customerId ?? customerId;
  }

  const result = await applySubscriptionEvent(normalized);

  // 200 for genuinely unmatched events so the provider does not retry forever;
  // the failure is recorded instead of being silently swallowed.
  return NextResponse.json({
    received: true,
    eventType: type,
    ...result,
  });
}
