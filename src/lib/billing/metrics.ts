/**
 * Revenue maths from local records. Pure so the numbers can be tested and so the
 * dashboard cannot quietly substitute a different formula.
 *
 * Estimates use currently configured prices and active, unexpired subscription
 * rows. They do not represent collected payments or reconciled provider data.
 */
export type MetricPlan = {
  id: string;
  code: string;
  interval: "month" | "year";
  amountCents: number;
  currency: string;
  active: boolean;
};

export type MetricSubscription = {
  planId: string | null;
  status: "incomplete" | "trialing" | "active" | "past_due" | "canceled" | "expired" | "paused";
  createdAt: Date;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
};

export type RevenueSummary = {
  byCurrency: Array<{ currency: string; mrrCents: number; arrCents: number; activeSubscriptions: number }>;
  activeSubscriptions: number;
  trialingSubscriptions: number;
  pastDueSubscriptions: number;
  canceledSubscriptions: number;
  endingSoon: number;
  planBreakdown: Array<{ code: string; interval: string; amountCents: number; currency: string; subscribers: number }>;
};

function monthlyCents(plan: MetricPlan): number {
  return plan.interval === "year" ? Math.round(plan.amountCents / 12) : plan.amountCents;
}

export function computeRevenue(plans: MetricPlan[], subscriptions: MetricSubscription[], now = new Date()): RevenueSummary {
  const planById = new Map(plans.map((plan) => [plan.id, plan]));
  const currencyTotals = new Map<string, { mrrCents: number; active: number }>();
  const planCounts = new Map<string, number>();

  let active = 0;
  let trialing = 0;
  let pastDue = 0;
  let canceled = 0;
  let endingSoon = 0;

  for (const subscription of subscriptions) {
    if (subscription.status === "trialing") trialing += 1;
    if (subscription.status === "past_due") pastDue += 1;
    if (subscription.status === "canceled") canceled += 1;
    if (subscription.cancelAtPeriodEnd && (subscription.status === "active" || subscription.status === "trialing")) {
      endingSoon += 1;
    }
    if (subscription.status !== "active" || !subscription.planId || !subscription.currentPeriodEnd || !Number.isFinite(subscription.currentPeriodEnd.getTime()) || subscription.currentPeriodEnd <= now) continue;
    const plan = planById.get(subscription.planId);
    if (!plan) continue;

    active += 1;
    const current = currencyTotals.get(plan.currency) ?? { mrrCents: 0, active: 0 };
    current.mrrCents += monthlyCents(plan);
    current.active += 1;
    currencyTotals.set(plan.currency, current);
    planCounts.set(plan.code, (planCounts.get(plan.code) ?? 0) + 1);
  }

  return {
    byCurrency: [...currencyTotals.entries()]
      .map(([currency, value]) => ({
        currency,
        mrrCents: value.mrrCents,
        arrCents: value.mrrCents * 12,
        activeSubscriptions: value.active,
      }))
      .sort((a, b) => b.mrrCents - a.mrrCents),
    activeSubscriptions: active,
    trialingSubscriptions: trialing,
    pastDueSubscriptions: pastDue,
    canceledSubscriptions: canceled,
    endingSoon,
    planBreakdown: plans
      .filter((plan) => plan.active || (planCounts.get(plan.code) ?? 0) > 0)
      .map((plan) => ({
        code: plan.code,
        interval: plan.interval,
        amountCents: plan.amountCents,
        currency: plan.currency,
        subscribers: planCounts.get(plan.code) ?? 0,
      })),
  };
}

export function countSince<T extends { createdAt: Date }>(rows: T[], days: number, now = new Date()): number {
  const cutoff = now.getTime() - days * 24 * 60 * 60 * 1000;
  return rows.filter((row) => row.createdAt.getTime() >= cutoff).length;
}
