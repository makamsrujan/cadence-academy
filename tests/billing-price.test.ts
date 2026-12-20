import { describe, expect, it } from "vitest";
import { matchesProviderPrice } from "@/lib/billing/price";

const plan = { amountCents: 999, currency: "INR", interval: "month" };
const price = { unit_amount: 999, currency: "inr", active: true, livemode: false, recurring: { interval: "month", interval_count: 1 } };

describe("checkout price agreement", () => {
  it("allows an active matching recurring sandbox price", () => expect(matchesProviderPrice(plan, price, false)).toBe(true));
  it("rejects price, currency, billing interval, mode and activation mismatches", () => {
    expect(matchesProviderPrice(plan, { ...price, unit_amount: 1000 }, false)).toBe(false);
    expect(matchesProviderPrice(plan, { ...price, currency: "usd" }, false)).toBe(false);
    expect(matchesProviderPrice(plan, { ...price, recurring: { interval: "year", interval_count: 1 } }, false)).toBe(false);
    expect(matchesProviderPrice(plan, { ...price, recurring: { interval: "month", interval_count: 2 } }, false)).toBe(false);
    expect(matchesProviderPrice(plan, { ...price, active: false }, false)).toBe(false);
    expect(matchesProviderPrice(plan, { ...price, livemode: true }, false)).toBe(false);
    expect(matchesProviderPrice(plan, { ...price, recurring: null }, false)).toBe(false);
  });
});
