import Link from "next/link";
import { desc } from "drizzle-orm";
import { getDb } from "@/db/client";
import { auditLogs } from "@/db/schema";
import { getPlatformHealth } from "@/server/admin";
import { requireUser } from "@/server/session";
import { can } from "@/lib/auth/rbac";
import { billingConfigStatus } from "@/lib/billing/stripe";

export const dynamic = "force-dynamic";

export default async function AdminSystemPage() {
  const user = await requireUser("/admin/system");
  const health = await getPlatformHealth();
  const db = await getDb();
  const recentAudit = await db
    .select({
      id: auditLogs.id,
      action: auditLogs.action,
      targetType: auditLogs.targetType,
      targetId: auditLogs.targetId,
      actorLabel: auditLogs.actorLabel,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .orderBy(desc(auditLogs.createdAt))
    .limit(25);

  const checks = [
    {
      label: "Database reachable",
      ok: health.dbReachable,
      detail: health.dbDriver === "pglite" ? "Embedded PostgreSQL (development)" : "Managed PostgreSQL",
    },
    {
      label: "Billing provider configured",
      ok: health.integrations.billing,
      detail: health.integrations.billing
        ? "Webhook signature verification available"
        : "Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET to enable checkout",
    },
    {
      label: "AI tutor configured",
      ok: health.integrations.aiTutor,
      detail: health.integrations.aiTutor
        ? "Grounded answers only; citations validated against mapped requirements"
        : "Set AI_BASE_URL, AI_API_KEY and AI_MODEL",
    },
    {
      label: "Video delivery configured",
      ok: health.integrations.video,
      detail: health.integrations.video
        ? "Signed playback provider recorded"
        : "No signed playback; video lessons cannot stream until configured",
    },
    {
      label: "Published curriculum exists",
      ok: health.counts.publishedCourses > 0,
      detail: `${health.counts.publishedCourses} published courses, ${health.counts.lessons} lessons authored`,
    },
    {
      label: "Verified syllabus sources exist",
      ok: health.counts.verifiedSyllabusDocuments > 0,
      detail: `${health.counts.verifiedSyllabusDocuments} verified documents, ${health.counts.syllabusRequirements} requirements transcribed`,
    },
  ];

  const billing = billingConfigStatus();

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Operations</div>
          <h1 style={{ fontSize: "2.1rem", marginTop: "0.3rem" }}>System health</h1>
        </div>
        <span className="badge">{user.role}</span>
      </div>

      <div className="stack">
        {checks.map((check) => (
          <div key={check.label} className="card flat">
            <div className="spread">
              <strong>{check.label}</strong>
              <span className={`badge ${check.ok ? "ok" : "warn"}`}>{check.ok ? "ready" : "not configured"}</span>
            </div>
            <p className="small muted" style={{ margin: "0.4rem 0 0" }}>
              {check.detail}
            </p>
          </div>
        ))}
      </div>

      <h2 style={{ fontSize: "1.25rem", marginTop: "1.75rem" }}>Payments</h2>
      <div className="card flat">
        <div className="spread">
          <strong>Stripe</strong>
          <span className={`badge ${billing.ready ? "ok" : "warn"}`}>
            {billing.mode === "live" ? "live mode" : billing.mode === "test" ? "test mode" : "not configured"}
          </span>
        </div>
        <p className="small muted" style={{ margin: "0.4rem 0 0" }}>
          {billing.ready
            ? billing.mode === "live"
              ? "Live charging is authorised. Confirmed payments update entitlements through the signed webhook only."
              : "Test mode: card payments can be exercised with test cards. No real money moves."
            : "Checkout stays disabled until configuration is complete."}
        </p>
        {billing.blockers.length > 0 && (
          <ul className="small muted" style={{ margin: "0.5rem 0 0", paddingLeft: "1.1rem" }}>
            {billing.blockers.map((blocker) => (
              <li key={blocker}>{blocker}</li>
            ))}
          </ul>
        )}
        <p className="small muted" style={{ marginBottom: 0 }}>
          Webhook endpoint: <code>/api/billing/webhook</code>. Live charging additionally requires{" "}
          <code>BILLING_ALLOW_LIVE=true</code>, which is a founder decision, not a deployment default.
        </p>
      </div>

      <h2 style={{ fontSize: "1.25rem", marginTop: "1.75rem" }}>Data volumes</h2>
      <table className="data">
        <tbody>
          {Object.entries(health.counts).map(([key, value]) => (
            <tr key={key}>
              <th>{key.replace(/([A-Z])/g, " $1").toLowerCase()}</th>
              <td>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 style={{ fontSize: "1.25rem", marginTop: "1.75rem" }}>Recent audit trail</h2>
      {!can(user.role, "system:health") ? (
        <p className="small muted">Your role cannot read the audit trail.</p>
      ) : recentAudit.length === 0 ? (
        <p className="small muted">No audit entries yet.</p>
      ) : (
        <table className="data">
          <thead>
            <tr>
              <th>When</th>
              <th>Action</th>
              <th>Target</th>
              <th>Actor</th>
            </tr>
          </thead>
          <tbody>
            {recentAudit.map((entry) => (
              <tr key={entry.id}>
                <td className="small">{entry.createdAt.toISOString().replace("T", " ").slice(0, 19)}</td>
                <td className="small">
                  <code>{entry.action}</code>
                </td>
                <td className="small muted">
                  {entry.targetType}:{entry.targetId?.slice(0, 8) ?? "-"}
                </td>
                <td className="small muted">{entry.actorLabel ?? "system"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <p className="small muted" style={{ marginTop: "1.5rem" }}>
        Metrics are computed from the application database on request. Connect an external monitoring
        service for alerting; this page is a readiness checklist, not an uptime monitor.{" "}
        <Link href="/admin">Overview</Link>
      </p>
    </>
  );
}
