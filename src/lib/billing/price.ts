/** Compare the disclosed plan against the provider's actual recurring price. */
export function matchesProviderPrice(
  plan: { amountCents: number; currency: string; interval: string },
  price: { unit_amount: number | null; currency: string; active: boolean; livemode: boolean; recurring: { interval: string; interval_count: number } | null },
  liveMode: boolean,
): boolean {
  return price.active && price.livemode === liveMode && price.unit_amount === plan.amountCents &&
    price.currency.toLowerCase() === plan.currency.toLowerCase() &&
    price.recurring?.interval === plan.interval && price.recurring.interval_count === 1;
}
