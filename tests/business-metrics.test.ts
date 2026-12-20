import { describe, expect, it } from "vitest";
import { computeRevenue, countSince, type MetricPlan, type MetricSubscription } from "@/lib/billing/metrics";

const monthly: MetricPlan = { id: "p1", code: "monthly", interval: "month", amountCents: 1900, currency: "USD", active: true };
const annual: MetricPlan = { id: "p2", code: "annual", interval: "year", amountCents: 19000, currency: "USD", active: true };

function sub(overrides: Partial<MetricSubscription> = {}): MetricSubscription {
  return {
    planId: "p1",
    status: "active",
    createdAt: new Date("2026-01-01T00:00:00Z"),
    currentPeriodEnd: new Date("2100-01-01T00:00:00Z"),
    cancelAtPeriodEnd: false,
    ...overrides,
  };
}

describe("revenue metrics", () => {
  it("normalises an annual plan to monthly and annual totals", () => {
    const summary = computeRevenue([monthly, annual], [sub({ planId: "p2" })]);
    expect(summary.byCurrency[0].mrrCents).toBe(1583);
    expect(summary.byCurrency[0].arrCents).toBe(18996);
  });

  it("counts monthly and annual together", () => {
    const summary = computeRevenue([monthly, annual], [sub(), sub({ planId: "p2" })]);
    expect(summary.activeSubscriptions).toBe(2);
    expect(summary.byCurrency[0].mrrCents).toBe(1900 + 1583);
  });

  it("excludes trials, cancellations and expired subscriptions from revenue", () => {
    const summary = computeRevenue(
      [monthly],
      [sub({ status: "trialing" }), sub({ status: "canceled" }), sub({ status: "expired" })],
    );
    expect(summary.activeSubscriptions).toBe(0);
    expect(summary.byCurrency).toHaveLength(0);
    expect(summary.trialingSubscriptions).toBe(1);
    expect(summary.canceledSubscriptions).toBe(1);
  });

  it("keeps past-due subscriptions visible but unbilled", () => {
    const summary = computeRevenue([monthly], [sub({ status: "past_due" })]);
    expect(summary.pastDueSubscriptions).toBe(1);
    expect(summary.byCurrency).toHaveLength(0);
  });

  it("excludes expired or undated periods even when status says active", () => {
    const summary = computeRevenue([monthly], [sub({ currentPeriodEnd: null }), sub({ currentPeriodEnd: new Date("2020-01-01") })]);
    expect(summary.activeSubscriptions).toBe(0);
  });

  it("reports subscriptions ending at period end", () => {
    const summary = computeRevenue([monthly], [sub({ cancelAtPeriodEnd: true })]);
    expect(summary.endingSoon).toBe(1);
    expect(summary.activeSubscriptions).toBe(1);
  });

  it("keeps existing subscriptions when a plan is closed to new sales", () => {
    const summary = computeRevenue([{ ...monthly, active: false }], [sub()]);
    expect(summary.activeSubscriptions).toBe(1);
  });

  it("keeps currencies separate instead of adding them", () => {
    const eur: MetricPlan = { ...monthly, id: "p3", currency: "EUR" };
    const summary = computeRevenue([monthly, eur], [sub(), sub({ planId: "p3" })]);
    expect(summary.byCurrency).toHaveLength(2);
  });

  it("counts recent signups in a window", () => {
    const now = new Date("2026-11-10T00:00:00Z");
    expect(countSince([sub({ createdAt: new Date("2026-11-01T00:00:00Z") }), sub({ createdAt: new Date("2025-01-01T00:00:00Z") })], 30, now)).toBe(1);
  });
});
