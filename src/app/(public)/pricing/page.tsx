import Link from "next/link";
import type { Metadata } from "next";
import { listPublishedPlans } from "@/server/catalogue";
import { getDb } from "@/db/client";
import { getFlags } from "@/lib/features";
import { checkoutBlockedReason, isBillingConfigured } from "@/lib/billing/stripe";

export const metadata: Metadata = { title: "Plans" };
export const dynamic = "force-dynamic";

function money(cents: number, currency: string) {
  return new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: 0 }).format(cents / 100);
}

export default async function PricingPage() {
  const db = await getDb();
  const [plans, flags] = await Promise.all([listPublishedPlans(), getFlags(db)]);
  const billingReady = isBillingConfigured() && !checkoutBlockedReason();
  const pricesApproved = process.env.PUBLIC_PRICING_APPROVED === "true";

  return (
    <div className="shell" style={{ paddingBlock: "3rem 4rem" }}>
      <div className="eyebrow">Membership</div>
      <h1 style={{ marginTop: "0.5rem" }}>Plans</h1>
      <p className="lede" style={{ marginTop: "1rem" }}>
        Premium membership covers published courses across supported instruments and levels.
        You may choose a starting level without presenting a previous certificate. Course
        availability depends on publication and review.
      </p>

      <div className="grid cols-2" style={{ marginTop: "2.5rem", alignItems: "stretch" }}>
        {plans.map((plan) => (
          <div key={plan.id} className="card" style={{ display: "flex", flexDirection: "column" }}>
            <div className="spread">
              <h2 style={{ fontSize: "1.5rem" }}>{plan.name}</h2>
              <span className="badge brass">{plan.interval === "month" ? "Monthly" : "Annual"}</span>
            </div>
            <div className="display" style={{ fontSize: "2.6rem", margin: "1rem 0 0.25rem" }}>
              {pricesApproved ? money(plan.amountCents, plan.currency) : "Price pending"}
              {pricesApproved && <span className="small muted" style={{ fontFamily: "var(--font-ui)" }}> / {plan.interval}</span>}
            </div>
            <p className="small muted">{pricesApproved ? plan.description : "Pricing and eligible published content are being prepared."}</p>
            <ul style={{ paddingLeft: "1.1rem", fontSize: "0.9rem", flex: 1 }}>
              {(pricesApproved ? (plan.features ?? []) : []).map((feature) => (
                <li key={feature} style={{ marginBottom: "0.35rem" }}>
                  {feature}
                </li>
              ))}
            </ul>
            <Link
              href={billingReady ? `/app/subscription?plan=${plan.code}` : "/register"}
              className="btn"
              style={{ marginTop: "1rem" }}
            >
              {billingReady ? "Choose this plan" : "Create an account"}
            </Link>
            {!billingReady && (
              <p className="small muted" style={{ margin: "0.6rem 0 0" }}>
                Checkout is not yet enabled on this deployment.
              </p>
            )}
          </div>
        ))}
      </div>

      <div className="grid cols-3" style={{ marginTop: "2.5rem" }}>
        <div className="card flat">
          <h3>What membership includes</h3>
          <p className="small muted">
            Premium features include published lessons, eligible practice exercises and unofficial
            assessments as they become available. AI tutoring and authorised resources depend on
            configuration, review and licensing.
          </p>
        </div>
        <div className="card flat">
          <h3>What it does not include</h3>
          <p className="small muted">
            Official Trinity examination entry, Trinity results or certification. Exams are booked
            directly with Trinity or a registered centre.
          </p>
        </div>
        <div className="card flat">
          <h3>
            General practice
            <span className={`badge ${flags["free_practice_experience"] ? "ok" : "warn"}`} style={{ marginLeft: "0.5rem" }}>
              {flags["free_practice_experience"] ? "available" : "disabled"}
            </span>
          </h3>
          <p className="small muted">
            The general practice playground uses original exercises only. It never exposes Trinity
            courses, repertoire, syllabuses or mock examinations.
          </p>
        </div>
      </div>
    </div>
  );
}
