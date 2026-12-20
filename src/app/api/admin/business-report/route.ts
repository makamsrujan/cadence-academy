import { isFounder } from "@/lib/billing/founder";
import { getBusinessMetrics } from "@/server/analytics";
import { getCurrentUser } from "@/server/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function cell(value: string | number): string {
  const text = String(value);
  // Keep spreadsheet software from interpreting untrusted text as a formula.
  const safe = /^[\t\r\n ]*[=+@-]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response("Sign in required.", { status: 401 });
  if (!isFounder(user)) return new Response("Forbidden.", { status: 403 });
  const metrics = await getBusinessMetrics();
  const rows: Array<Array<string | number>> = [
    ["metric", "currency", "value", "basis"],
    ["active_subscriptions", "", metrics.commercial.activeSubscriptions, "local subscription records; test and live not separated"],
    ["trial_subscriptions", "", metrics.commercial.trialingSubscriptions, "local subscription records"],
    ["past_due_subscriptions", "", metrics.commercial.pastDueSubscriptions, "local subscription records"],
    ["canceled_subscriptions", "", metrics.commercial.canceledSubscriptions, "local subscription records"],
    ...metrics.commercial.byCurrency.flatMap((item) => [
      ["estimated_mrr_minor_units", item.currency, item.mrrCents, "current plan price; not collected revenue"],
      ["estimated_arr_minor_units", item.currency, item.arrCents, "annualised estimate; not collected revenue"],
    ]),
  ];
  return new Response(rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n", {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="cadence-business-report.csv"', "cache-control": "private, no-store" },
  });
}
