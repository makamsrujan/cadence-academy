import Link from "next/link";
import { redirect } from "next/navigation";
import { isFounder } from "@/lib/billing/founder";
import { isBillingConfigured } from "@/lib/billing/stripe";
import { getBusinessMetrics } from "@/server/analytics";
import { requireUser } from "@/server/session";

export const dynamic = "force-dynamic";

function money(cents: number, currency: string): string {
  return `${(cents / 100).toFixed(2)} ${currency}`;
}

export default async function BusinessPage() {
  const user = await requireUser("/admin/business");
  if (!isFounder(user)) redirect("/app");
  const metrics = await getBusinessMetrics();
  const billing = isBillingConfigured();

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Founder view</div>
          <h1 style={{ fontSize: "2rem", marginTop: "0.3rem" }}>Business and operations</h1>
          <p className="small muted" style={{ margin: 0 }}>
            Generated {metrics.generatedAt.slice(0, 16).replace("T", " ")} from this deployment&apos;s own database.
          </p>
        </div>
        <Link href="/api/admin/business-report" className="btn small ghost">Export CSV</Link>
        <span className={`badge ${billing ? "ok" : "warn"}`}>
          {billing ? "Payment provider configured" : "No payment provider configured"}
        </span>
      </div>

      <div className="grid three" style={{ marginBottom: "1.5rem" }}>
        {metrics.commercial.byCurrency.length === 0 ? (
          <div className="card flat">
            <div className="eyebrow">Estimated monthly recurring revenue</div>
            <strong style={{ fontSize: "1.6rem" }}>-</strong>
            <p className="small muted" style={{ margin: "0.3rem 0 0" }}>
              No active paid subscriptions. Nothing is estimated in its place.
            </p>
          </div>
        ) : (
          metrics.commercial.byCurrency.map((currency) => (
            <div className="card flat" key={currency.currency}>
              <div className="eyebrow">Estimated MRR ({currency.currency})</div>
              <strong style={{ fontSize: "1.6rem" }}>{money(currency.mrrCents, currency.currency)}</strong>
              <p className="small muted" style={{ margin: "0.3rem 0 0" }}>
                {money(currency.arrCents, currency.currency)} annualised · {currency.activeSubscriptions} active
              </p>
            </div>
          ))
        )}
        <div className="card flat">
          <div className="eyebrow">Subscriptions</div>
          <strong style={{ fontSize: "1.6rem" }}>{metrics.commercial.activeSubscriptions}</strong>
          <p className="small muted" style={{ margin: "0.3rem 0 0" }}>
            {metrics.commercial.trialingSubscriptions} trial · {metrics.commercial.pastDueSubscriptions} past due ·{" "}
            {metrics.commercial.canceledSubscriptions} cancelled
          </p>
          <p className="small muted" style={{ margin: "0.2rem 0 0" }}>
            {metrics.commercial.newSubscriptions30d} new in 30 days · {metrics.commercial.endingSoon} ending at period end
          </p>
        </div>
        <div className="card flat">
          <div className="eyebrow">Learners</div>
          <strong style={{ fontSize: "1.6rem" }}>{metrics.audience.byRole.student ?? 0}</strong>
          <p className="small muted" style={{ margin: "0.3rem 0 0" }}>
            {metrics.audience.activeEntitlements} active grade entitlements · {metrics.audience.completedLessons} lessons
            completed
          </p>
          <p className="small muted" style={{ margin: "0.2rem 0 0" }}>
            {metrics.audience.practiceSessions30d} practice sessions (30d) · {metrics.audience.mockAttempts} mock attempts
          </p>
        </div>
      </div>

      <div className="card">
        <div className="eyebrow">Plans</div>
        <div style={{ overflowX: "auto", marginTop: "0.6rem" }}>
          <table className="data">
            <thead>
              <tr>
                <th>Plan</th>
                <th>Interval</th>
                <th>Price</th>
                <th>Active subscribers</th>
              </tr>
            </thead>
            <tbody>
              {metrics.commercial.planBreakdown.map((plan) => (
                <tr key={plan.code}>
                  <td>{plan.code}</td>
                  <td>{plan.interval}</td>
                  <td>{money(plan.amountCents, plan.currency)}</td>
                  <td>{plan.subscribers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small muted" style={{ marginBottom: 0 }}>
          Prices come from the plans table. <Link href="/admin/plans">Manage plans</Link>.
        </p>
      </div>

      <div className="grid two" style={{ marginTop: "1.5rem" }}>
        <div className="card">
          <div className="eyebrow">Content production</div>
          <ul className="small" style={{ margin: "0.6rem 0 0", paddingLeft: "1.1rem" }}>
            <li>{metrics.content.publishedCourses} published courses</li>
            <li>{metrics.content.lessonsByStatus.find((row) => row.status === "draft")?.n ?? 0} lessons in draft</li>
            <li>
              Videos ready: {metrics.content.videos.find((row) => row.status === "ready")?.n ?? 0} · awaiting upload:{" "}
              {metrics.content.videos.find((row) => row.status === "awaiting_upload")?.n ?? 0}
            </li>
            <li>
              Resources: {metrics.content.resources.published} published, {metrics.content.resources.publishedWithoutLicense}{" "}
              published without a licence
            </li>
            <li>{metrics.content.syllabus.requirements} requirements recorded, including drafts</li>
          </ul>
          <p className="small muted" style={{ marginBottom: 0 }}>
            <Link href="/admin/coverage">Open coverage dashboard</Link>
          </p>
        </div>

        <div className="card">
          <div className="eyebrow">Certificates and reliability</div>
          <ul className="small" style={{ margin: "0.6rem 0 0", paddingLeft: "1.1rem" }}>
            {metrics.audience.certificates.length === 0 ? (
              <li>No certificates uploaded yet</li>
            ) : (
              metrics.audience.certificates.map((row) => (
                <li key={row.status}>
                  {row.status}: {row.n}
                </li>
              ))
            )}
            <li>{metrics.reliability.failedAgentWebhookDeliveries} failed agent webhook deliveries</li>
          </ul>
          <p className="small muted" style={{ marginBottom: 0 }}>
            <Link href="/admin/certificates">Review certificates</Link> · <Link href="/admin/agents">Agent keys</Link>
          </p>
        </div>
      </div>

      <div className="card flat" style={{ marginTop: "1.5rem" }}>
        <div className="eyebrow">How to read this page</div>
        <ul className="small" style={{ margin: "0.6rem 0 0", paddingLeft: "1.1rem" }}>
          {metrics.caveats.map((caveat) => (
            <li key={caveat}>{caveat}</li>
          ))}
        </ul>
      </div>
    </>
  );
}
