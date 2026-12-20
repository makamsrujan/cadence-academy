import { savePlanAction, toggleFeatureFlagAction } from "@/app/actions/admin";
import { listFlags, listPlans } from "@/server/admin";
import { requireUser } from "@/server/session";
import { can } from "@/lib/auth/rbac";
import { isFounder } from "@/lib/billing/founder";

export const dynamic = "force-dynamic";

export default async function AdminPlansPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string; flag?: string }>;
}) {
  const user = await requireUser("/admin/plans");
  const messages = await searchParams;
  const canManage = can(user.role, "billing:manage");

  if (!canManage) {
    return (
      <div className="alert" role="alert">
        Billing settings are restricted to administrators.
      </div>
    );
  }

  const [plans, flags] = await Promise.all([listPlans(), listFlags()]);

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Commercial</div>
          <h1 style={{ fontSize: "2.1rem", marginTop: "0.3rem" }}>Plans and feature flags</h1>
        </div>
      </div>

      {messages.error && (
        <div className="alert" role="alert">
          {messages.error}
        </div>
      )}
      {messages.saved && <div className="card flat" style={{ marginBottom: "1rem" }}>Plan updated.</div>}
      {messages.flag && <div className="card flat" style={{ marginBottom: "1rem" }}>Feature flag updated.</div>}

      <div className="notice" style={{ marginBottom: "1.25rem" }}>
        Prices live in the database and are never hardcoded in the application. Changing a price here
        does not change an existing provider subscription; create the matching price in the payment
        provider and paste its identifier below.
      </div>

      <div className="stack">
        {plans.map((plan) => (
          <form key={plan.id} action={savePlanAction} className="card">
            <input type="hidden" name="planId" value={plan.id} />
            <div className="spread">
              <div>
                <strong>{plan.name}</strong>
                <div className="small muted">
                  {plan.code} · {plan.interval} · charged in {plan.currency}
                </div>
              </div>
              <span className={`badge ${plan.active ? "ok" : "warn"}`}>{plan.active ? "active" : "hidden"}</span>
            </div>

            <div className="row" style={{ gap: "0.75rem", flexWrap: "wrap", marginTop: "0.75rem" }}>
              <div className="field" style={{ flex: 1, minWidth: 150 }}>
                <label htmlFor={`amount-${plan.id}`}>Price ({plan.currency})</label>
                <input
                  id={`amount-${plan.id}`}
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0"
                  defaultValue={(plan.amountCents / 100).toFixed(2)}
                  required
                />
              </div>
              <div className="field" style={{ flex: 2, minWidth: 240 }}>
                <label htmlFor={`price-${plan.id}`}>Provider price identifier</label>
                <input
                  id={`price-${plan.id}`}
                  name="providerPriceId"
                  defaultValue={plan.providerPriceId ?? ""}
                  placeholder="price_..."
                />
              </div>
            </div>

            <label className="check">
              <input type="checkbox" name="active" defaultChecked={plan.active} /> Available to new
              subscribers
            </label>

            <button className="btn small" type="submit" disabled={!isFounder(user)} style={{ marginTop: "0.6rem" }}>
              Save plan
            </button>
          </form>
        ))}
      </div>

      <h2 style={{ fontSize: "1.3rem", marginTop: "2rem" }}>Feature flags</h2>
      <p className="small muted">
        The free practice experience is a separate, general product. Turning it on never exposes
        Trinity-specific courses, repertoire, mocks or resources to an unpaid account.
      </p>
      <table className="data">
        <thead>
          <tr>
            <th>Flag</th>
            <th>Description</th>
            <th>State</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {flags.map((flag) => (
            <tr key={flag.key}>
              <td>
                <code>{flag.key}</code>
              </td>
              <td className="small muted">{flag.description}</td>
              <td>
                <span className={`badge ${flag.enabled ? "ok" : ""}`}>{flag.enabled ? "enabled" : "disabled"}</span>
              </td>
              <td>
                <form action={toggleFeatureFlagAction}>
                  <input type="hidden" name="key" value={flag.key} />
                  <input type="hidden" name="enabled" value={String(!flag.enabled)} />
                  <button className="btn small ghost" type="submit">
                    {flag.enabled ? "Disable" : "Enable"}
                  </button>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
