import Link from "next/link";
import { redirect } from "next/navigation";
import { can } from "@/lib/auth/rbac";
import { isFounder } from "@/lib/billing/founder";
import { listSubscribers } from "@/server/admin";
import { requireUser } from "@/server/session";

export const dynamic = "force-dynamic";

const ACTIVE = new Set(["active", "trialing"]);

export default async function AdminSubscribersPage() {
  const user = await requireUser("/admin/subscribers");
  if (!can(user.role, "subscriber:read")) redirect("/app?error=forbidden");
  const rows = await listSubscribers();

  const active = rows.filter((row) => row.subscriptionStatus && ACTIVE.has(row.subscriptionStatus));
  const pastDue = rows.filter((row) => row.subscriptionStatus === "past_due");
  const canceled = rows.filter((row) =>
    ["canceled", "expired", "paused", "incomplete"].includes(row.subscriptionStatus ?? ""),
  );

  const mrrByCurrency = new Map<string, number>();
  for (const row of active) {
    if (!row.planAmount || !row.planCurrency) continue;
    const monthly = row.planInterval === "year" ? row.planAmount / 12 : row.planAmount;
    mrrByCurrency.set(row.planCurrency, (mrrByCurrency.get(row.planCurrency) ?? 0) + monthly);
  }

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Subscribers</div>
          <h1 style={{ fontSize: "2.1rem", marginTop: "0.3rem" }}>Accounts and billing state</h1>
        </div>
        <span className="badge ok">{active.length} active</span>
      </div>

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
        <div className="card flat">
          <div className="eyebrow">Active</div>
          <div style={{ fontSize: "1.7rem" }}>{active.length}</div>
        </div>
        <div className="card flat">
          <div className="eyebrow">Past due</div>
          <div style={{ fontSize: "1.7rem" }}>{pastDue.length}</div>
        </div>
        <div className="card flat">
          <div className="eyebrow">Lapsed</div>
          <div style={{ fontSize: "1.7rem" }}>{canceled.length}</div>
        </div>
        {isFounder(user) && <div className="card flat">
          <div className="eyebrow">Recurring revenue, monthly</div>
          <div style={{ fontSize: "1.1rem", marginTop: "0.5rem" }}>
            {mrrByCurrency.size === 0
              ? "no active plan revenue"
              : [...mrrByCurrency.entries()]
                  .map(([currency, cents]) => `${(cents / 100).toFixed(2)} ${currency}`)
                  .join(" · ")}
          </div>
          <p className="small muted" style={{ marginBottom: 0 }}>
            Computed from stored plan prices, not from a payment provider report.
          </p>
        </div>}
      </div>

      <h2 style={{ fontSize: "1.3rem", marginTop: "1.75rem" }}>All accounts</h2>
      <table className="data">
        <thead>
          <tr>
            <th>Student</th>
            <th>Role</th>
            <th>Plan</th>
            <th>Status</th>
            <th>Renews / ends</th>
            <th>Joined</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.userId}>
              <td>
                {row.fullName}
                <div className="small muted">{row.email}</div>
              </td>
              <td className="small">{row.role}</td>
              <td className="small">{row.planName ?? "no plan"}</td>
              <td>
                <span
                  className={`badge ${
                    row.subscriptionStatus === "active"
                      ? "ok"
                      : row.subscriptionStatus === "past_due"
                        ? "warn"
                        : ""
                  }`}
                >
                  {row.subscriptionStatus ?? "none"}
                </span>
                {row.cancelAtPeriodEnd && <div className="small muted">cancels at period end</div>}
              </td>
              <td className="small">{row.currentPeriodEnd?.toISOString().slice(0, 10) ?? "-"}</td>
              <td className="small muted">{row.createdAt.toISOString().slice(0, 10)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="small muted" style={{ marginTop: "1.25rem" }}>
        Payment credentials never reach this screen. Support staff can read subscription state but
        cannot change billing status here; status changes come from verified payment-provider webhooks
        or a deliberate administrative action recorded in the audit log.{" "}
        <Link href="/admin/plans">Plans</Link>
      </p>
    </>
  );
}
