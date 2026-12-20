import Link from "next/link";
import { count, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { courses } from "@/db/schema";
import { startCheckoutAction, openBillingPortalAction, recordCancellationIntentAction } from "@/app/actions/billing";
import { checkoutBlockedReason, isBillingConfigured } from "@/lib/billing/stripe";
import { isSubscriptionActive } from "@/lib/access";
import { getAccessContext } from "@/server/access";
import { getSubscriptionForUser, listSubscriptionEvents } from "@/server/billing";
import { listPublishedPlans } from "@/server/catalogue";
import { requireUser } from "@/server/session";

export const dynamic = "force-dynamic";

const STATUS_COPY: Record<string, string> = {
  active: "Active",
  trialing: "Trial period",
  past_due: "Payment failed - access is suspended until payment succeeds",
  canceled: "Cancelled",
  expired: "Expired",
  paused: "Paused",
  incomplete: "Checkout not completed",
};

export default async function SubscriptionPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; checkout?: string; cancel?: string }>;
}) {
  const user = await requireUser("/app/subscription");
  const messages = await searchParams;

  const db = await getDb();
  const [ctx, subscription, plans, courseCounts] = await Promise.all([
    getAccessContext(user),
    getSubscriptionForUser(user.id),
    listPublishedPlans(),
    db.select({ count: count() }).from(courses).where(eq(courses.status, "published")),
  ]);

  const events = subscription ? await listSubscriptionEvents(subscription.id) : [];
  const portalReady = isBillingConfigured();
  const publishedCourses = courseCounts[0]?.count ?? 0;
  const checkoutEnabled = portalReady && !checkoutBlockedReason() && publishedCourses > 0;
  const billingReady = checkoutEnabled && !subscription?.providerSubscriptionId;
  const active = isSubscriptionActive(ctx.subscription, ctx.now);

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Account</div>
          <h1 style={{ fontSize: "2.1rem", marginTop: "0.3rem" }}>Subscription</h1>
        </div>
        <span className={`badge ${active ? "ok" : "warn"}`}>
          {subscription ? (STATUS_COPY[subscription.status] ?? subscription.status) : "No plan"}
        </span>
      </div>
      <div className="notice" style={{ marginBottom: "1.25rem" }}>
        <strong>{publishedCourses} published {publishedCourses === 1 ? "course" : "courses"} currently available.</strong>{" "}
        <Link href="/app/courses">View available courses</Link>. Tutor and licensed resources depend on review and configuration.
        {publishedCourses === 0 && " Checkout remains unavailable until a course is published."}
      </div>

      {messages.error && (
        <div className="alert" role="alert">
          {messages.error}
        </div>
      )}
      {messages.checkout === "complete" && (
        <div className="card flat" style={{ marginBottom: "1rem" }}>
          Checkout returned. Access is activated only after the payment provider confirms the
          subscription through a verified webhook - refresh in a moment if the badge still shows
          pending.
        </div>
      )}
      {messages.checkout === "cancelled" && (
        <div className="card flat" style={{ marginBottom: "1rem" }}>
          Checkout was cancelled. Nothing was charged.
        </div>
      )}
      {messages.cancel === "requested" && (
        <div className="card flat" style={{ marginBottom: "1rem" }}>
          Manage cancellation with the payment provider. Your subscription status changes only after
          the provider confirms it.
        </div>
      )}

      {!checkoutEnabled && (
        <div className="notice" style={{ marginBottom: "1.25rem" }}>
          <strong>Payments are not enabled on this deployment.</strong> No checkout session can be
          created, no card is collected, and no entitlement is granted by this screen. Everything below
          is the real subscription state stored in the database.
        </div>
      )}

      <div className="split">
        <div>
          <h2 style={{ fontSize: "1.3rem" }}>Current access</h2>
          {!subscription ? (
            <div className="card flat">
              <p style={{ marginBottom: "0.4rem" }}>You do not have a subscription.</p>
              <p className="small muted" style={{ marginBottom: 0 }}>
                Trinity-aligned courses, mocks and grade resources require a paid plan. The general
                practice studio stays available if the free practice experience is enabled.
              </p>
            </div>
          ) : (
            <div className="card">
              <dl className="kv">
                <div>
                  <dt>Plan</dt>
                  <dd>{subscription.planName ?? "No plan recorded"}</dd>
                </div>
                <div>
                  <dt>Status</dt>
                  <dd>{STATUS_COPY[subscription.status] ?? subscription.status}</dd>
                </div>
                <div>
                  <dt>Renews / ends</dt>
                  <dd>
                    {subscription.currentPeriodEnd
                      ? subscription.currentPeriodEnd.toISOString().slice(0, 10)
                      : "not provided by the provider"}
                  </dd>
                </div>
                <div>
                  <dt>Price</dt>
                  <dd>
                    {subscription.planAmount !== null && subscription.planAmount !== undefined
                      ? `${(subscription.planAmount / 100).toFixed(2)} ${subscription.planCurrency} / ${subscription.planInterval}`
                      : "not set"}
                  </dd>
                </div>
                <div>
                  <dt>Cancellation</dt>
                  <dd>{subscription.cancelAtPeriodEnd ? "ends at period end" : "auto-renews"}</dd>
                </div>
              </dl>

              <div className="row" style={{ gap: "0.5rem", marginTop: "0.9rem", flexWrap: "wrap" }}>
                {portalReady && (
                  <form action={openBillingPortalAction}>
                    <button className="btn small" type="submit">
                      Manage payment method
                    </button>
                  </form>
                )}
                {!subscription.cancelAtPeriodEnd && active && portalReady && (
                  <form action={recordCancellationIntentAction}>
                    <input type="hidden" name="subscriptionId" value={subscription.id} />
                    <button className="btn small ghost" type="submit">
                      Manage cancellation
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}

          <h2 style={{ fontSize: "1.3rem", marginTop: "1.75rem" }}>Billing events</h2>
          {events.length === 0 ? (
            <p className="small muted">
              No provider events recorded. Events appear only after a signature-verified webhook is
              applied.
            </p>
          ) : (
            <table className="data">
              <thead>
                <tr>
                  <th>Received</th>
                  <th>Event</th>
                  <th>Status carried</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <tr key={event.id}>
                    <td className="small">{event.receivedAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                    <td className="small">
                      <code>{event.type}</code>
                    </td>
                    <td className="small">{String(event.payload?.status ?? "-")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div>
          <h2 style={{ fontSize: "1.3rem" }}>Plans</h2>
          <div className="stack">
            {plans.map((plan) => (
              <form key={plan.id} action={startCheckoutAction} className="card">
                <input type="hidden" name="planCode" value={plan.code} />
                <div className="spread">
                  <strong>{plan.name}</strong>
                  <span className={active ? "badge ok" : "badge"}>
                    {process.env.PUBLIC_PRICING_APPROVED === "true" ? `${(plan.amountCents / 100).toFixed(2)} ${plan.currency}` : "Price pending"}
                  </span>
                </div>
                <p className="small muted" style={{ margin: "0.35rem 0 0.75rem" }}>
                  {process.env.PUBLIC_PRICING_APPROVED === "true" ? (plan.description ?? `Billed ${plan.interval === "year" ? "annually" : "monthly"}.`) : "Subscription pricing and eligible content are being prepared."}
                </p>
                <button className="btn small" type="submit" disabled={!billingReady}>
                  {billingReady ? "Choose this plan" : subscription?.providerSubscriptionId ? "Manage existing subscription" : "Checkout unavailable"}
                </button>
              </form>
            ))}
            {plans.length === 0 && (
              <p className="small muted">
                No plans are published. An administrator adds plans before checkout can be offered.
              </p>
            )}
          </div>
          <p className="small muted" style={{ marginTop: "0.75rem" }}>
            Prices are read from the database, so the business can change them without a deploy.{" "}
            <Link href="/pricing">See the public pricing page</Link>.
          </p>
        </div>
      </div>
    </>
  );
}
