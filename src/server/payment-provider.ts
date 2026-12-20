import "server-only";

export type ProviderPrice = { unit_amount: number | null; currency: string; active: boolean; livemode: boolean; recurring: { interval: string; interval_count: number } | null };
export type CheckoutRequest = { priceId: string; userId: string; email: string; planCode: string; customerId: string | null; origin: string };
export interface PaymentProvider {
  getPrice(id: string): Promise<ProviderPrice>;
  createCheckout(input: CheckoutRequest): Promise<{ id: string; url: string | null; customerId: string | null }>;
  createPortal(customerId: string, returnUrl: string): Promise<string>;
}

/** Only Stripe is implemented. Additional providers must supply real adapters. */
export async function configuredPaymentProvider(): Promise<PaymentProvider | null> {
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) return null;
  const { default: Stripe } = await import("stripe");
  const client = new Stripe(secret);
  return {
    async getPrice(id) { return client.prices.retrieve(id); },
    async createCheckout(input) {
      const session = await client.checkout.sessions.create({
        mode: "subscription",
        line_items: [{ price: input.priceId, quantity: 1 }],
        customer: input.customerId ?? undefined,
        customer_email: input.customerId ? undefined : input.email,
        client_reference_id: input.userId,
        subscription_data: { metadata: { userId: input.userId, planCode: input.planCode } },
        metadata: { userId: input.userId, planCode: input.planCode },
        success_url: `${input.origin}/app/subscription?checkout=complete`,
        cancel_url: `${input.origin}/app/subscription?checkout=cancelled`,
        allow_promotion_codes: true,
      });
      return { id: session.id, url: session.url, customerId: typeof session.customer === "string" ? session.customer : null };
    },
    async createPortal(customerId, returnUrl) {
      return (await client.billingPortal.sessions.create({ customer: customerId, return_url: returnUrl })).url;
    },
  };
}
