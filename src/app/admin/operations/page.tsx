import Link from "next/link";
import { redirect } from "next/navigation";
import { and, count, eq, gte, isNull, sql } from "drizzle-orm";
import { createOpsTaskAction, decideApprovalAction, registerWorkforceAction, setOpsAgentStatusAction, setOpsEmergencyStopAction, updateTaskStatusAction } from "@/app/actions/ops";
import { getDb } from "@/db/client";
import { opsApprovals, practiceSessions, users } from "@/db/schema";
import { isFounder } from "@/lib/billing/founder";
import { FLAG_KEYS, isFlagEnabled } from "@/lib/features";
import { WORKFLOWS } from "@/lib/ops/workflow";
import { WORKFORCE } from "@/lib/ops/workforce";
import { getBusinessMetrics } from "@/server/analytics";
import { listAgentKeys, listRecentAgentEvents } from "@/server/agent-webhooks";
import { getOpsBoard, opsCounts } from "@/server/ops";
import { requireUser } from "@/server/session";

export const dynamic = "force-dynamic";
const nextStatuses: Record<string, string[]> = {
  queued: ["in_progress", "blocked", "failed"], in_progress: ["awaiting_approval", "blocked", "done", "failed"],
  blocked: ["in_progress", "failed"], awaiting_approval: ["in_progress", "done", "failed"], failed: ["queued"], done: [],
};

export default async function OperationsPage({ searchParams }: { searchParams: Promise<{ error?: string; created?: string }> }) {
  const user = await requireUser("/admin/operations");
  if (!isFounder(user)) redirect("/app?error=forbidden");
  const db = await getDb();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [messages, board, taskCounts, metrics, keys, events, paused, activeLearners, pendingApprovals] = await Promise.all([
    searchParams, getOpsBoard(), opsCounts(), getBusinessMetrics(), listAgentKeys(), listRecentAgentEvents(),
    isFlagEnabled(db, FLAG_KEYS.opsEmergencyStop),
    db.select({ count: sql<number>`count(distinct ${practiceSessions.userId})::int` }).from(practiceSessions)
      .innerJoin(users, eq(users.id, practiceSessions.userId))
      .where(and(eq(users.role, "student"), isNull(users.deletedAt), gte(practiceSessions.startedAt, since))),
    db.select({ count: count() }).from(opsApprovals).where(eq(opsApprovals.status, "pending")),
  ]);
  const totalTasks = taskCounts.reduce((sum, row) => sum + Number(row.n), 0);
  const activeKeyCount = keys.filter((key) => !key.revokedAt).length;

  return <>
    <div className="page-head"><div><div className="eyebrow">Founder only</div><h1 style={{ fontSize: "2rem", marginTop: ".3rem" }}>Command centre</h1><p className="small muted">Local records · {metrics.generatedAt.slice(0, 16).replace("T", " ")} UTC</p></div><Link className="btn small ghost" href="/admin/business">Financial estimates</Link></div>
    {messages.error && <div className="alert" role="alert">{messages.error}</div>}
    {messages.created && <div className="notice" role="status">Instruction recorded as a queued task. No agent was started.</div>}
    <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
      <Metric label="Registered students" value={metrics.audience.byRole.student ?? 0} note="Excludes deleted accounts" />
      <Metric label="Active learners" value={activeLearners[0]?.count ?? 0} note="Distinct students with a practice attempt in the last 30 days" />
      <Metric label="Active subscriptions" value={metrics.commercial.activeSubscriptions} note="Local active, unexpired records; test and live may be mixed" />
      <Metric label="Reviewed lessons" value={metrics.audience.completedLessons} note="Review records, not course completion or mastery" />
      <Metric label="Published courses" value={metrics.content.publishedCourses} note="Only courses marked published" />
      <Metric label="Tasks recorded" value={totalTasks} note="Includes existing system-created records; verify their provenance" />
      <Metric label="Agent credentials" value={activeKeyCount} note="Unrevoked keys; not proof an external agent is connected" />
      <Metric label="Failed deliveries" value={metrics.reliability.failedAgentWebhookDeliveries} note="Recorded webhook deliveries" />
      <Metric label="Pending decisions" value={pendingApprovals[0]?.count ?? 0} note="Includes legacy records; verify each request" />
      <Metric label="Resources without licence" value={metrics.content.resources.publishedWithoutLicense} note="Published resources missing a licence record; legal review is separate" />
    </div>
    <p className="small muted">Collected revenue, expenses, course completion, retention, agent costs and AI usage are not yet measured reliably. They are not estimated here.</p>

    <section className="card" style={{ marginTop: "1.5rem" }}>
      <div className="spread"><div><div className="eyebrow">Automation control</div><h2 style={{ fontSize: "1.3rem", margin: ".3rem 0" }}>{paused ? "Agent operations paused" : "Agent operations available"}</h2></div><span className={`badge ${paused ? "warn" : "ok"}`}>{paused ? "Stopped" : "Not paused"}</span></div>
      <p className="small muted">The stop blocks new agent API requests and queued webhook delivery. It cannot cancel an external request already in progress or stop services outside Cadence.</p>
      <form action={setOpsEmergencyStopAction}><input type="hidden" name="paused" value={String(!paused)} /><button className="btn small ghost" type="submit">{paused ? "Resume agent operations" : "Pause agent operations"}</button></form>
    </section>

    <div className="split" style={{ marginTop: "1.5rem" }}>
      <section className="card"><div className="eyebrow">Founder instruction</div><h2 style={{ fontSize: "1.3rem", margin: ".3rem 0" }}>Create a task</h2><p className="small muted">Select a role and workflow. This creates a reviewable task; it does not generate a plan, connect an agent or execute an instruction.</p>
        <form action={createOpsTaskAction} className="stack">
          <div className="field"><label htmlFor="instruction">Instruction</label><textarea id="instruction" name="instruction" required minLength={5} maxLength={500} placeholder="Describe the work to be reviewed" /></div>
          <div className="field"><label htmlFor="agent">Assigned role</label><select id="agent" name="agent">{WORKFORCE.map((agent) => <option key={agent.code} value={agent.code}>{agent.department} · {agent.name}</option>)}</select></div>
          <div className="field"><label htmlFor="workflow">Workflow</label><select id="workflow" name="workflow">{Object.entries(WORKFLOWS).map(([code, workflow]) => <option key={code} value={code}>{workflow.label}{workflow.approverGate ? " · founder review" : ""}</option>)}</select></div>
          <div className="field"><label htmlFor="priority">Priority</label><select id="priority" name="priority" defaultValue="2"><option value="1">High</option><option value="2">Normal</option><option value="3">Low</option></select></div>
          <button className="btn small" type="submit">Record task</button>
        </form>
      </section>
      <section className="card"><div className="eyebrow">Founder decisions</div><h2 style={{ fontSize: "1.3rem", margin: ".3rem 0" }}>Approval inbox</h2><p className="small muted">Oldest 100 pending requests. A decision records consent or rejection; it does not carry out a payment, publication or other action.</p>
        {board.pending.length === 0 ? <p className="small muted">No pending requests.</p> : <div className="stack">{board.pending.map((item) => <div className="card flat" key={item.id}>
          <strong>{item.title}</strong><p className="small muted">{item.actionType.replaceAll("_", " ")} · {item.rationale}</p>
          {item.risks && <p className="small">Risks: {item.risks}</p>}
          {item.costCents !== null && <p className="small">Recorded cost: {item.costCents} minor units; currency not recorded.</p>}
          <form action={decideApprovalAction} className="stack"><input type="hidden" name="approvalId" value={item.id} /><label className="small" htmlFor={`note-${item.id}`}>Decision note</label><input id={`note-${item.id}`} name="note" maxLength={800} /><div className="row"><button className="btn small" name="decision" value="approved">Approve</button><button className="btn small ghost" name="decision" value="rejected">Reject</button></div></form>
        </div>)}</div>}
      </section>
    </div>

    <section style={{ marginTop: "2rem" }}><h2 style={{ fontSize: "1.4rem" }}>Recent tasks</h2><p className="small muted">Latest 60 by priority and update time. System-created entries may be legacy example data and require verification.</p>
      {board.tasks.length === 0 ? <p className="small muted">No task records yet.</p> : <div className="stack">{board.tasks.map((task) => <div className="card flat" key={task.id}>
        <div className="spread"><strong>{task.title}</strong><span className="badge">{task.status.replaceAll("_", " ")}</span></div>
        <p className="small muted">{task.assigneeCode ?? "Unassigned"} · {task.workflow.replaceAll("_", " ")} · priority {task.priority} · {task.createdByLabel}{task.requiresApproval ? " · founder review required" : ""}</p>
        {task.blockedReason && <p className="small">{task.blockedReason}</p>}
        {task.output && <details><summary className="small">Recorded output</summary><pre className="small" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{JSON.stringify(task.output, null, 2)}</pre></details>}
        {nextStatuses[task.status]?.length > 0 && <form action={updateTaskStatusAction} className="row" style={{ flexWrap: "wrap" }}><input type="hidden" name="taskId" value={task.id} /><label className="small" htmlFor={`status-${task.id}`}>Move to</label><select id={`status-${task.id}`} name="status">{nextStatuses[task.status].map((status) => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}</select><input name="note" aria-label="Status note" placeholder="Optional note" maxLength={500} /><button className="btn small ghost" type="submit">Update</button></form>}
      </div>)}</div>}
    </section>

    <section style={{ marginTop: "2rem" }}><h2 style={{ fontSize: "1.4rem" }}>Workforce roles</h2><p className="small muted">24 role definitions. A registered role or API key does not mean an AI worker is running. Accio Work and external automations are not assumed connected. <Link href="/admin/agents">Manage agent credentials and endpoints</Link>.</p>
      <form action={registerWorkforceAction} style={{ marginBottom: "1rem" }}><button className="btn small ghost" type="submit">Register missing roles as planned</button></form>
      <div className="grid cols-2">{WORKFORCE.map((definition) => {
        const registered = board.agents.find((agent) => agent.code === definition.code);
        const key = keys.find((item) => item.agentName === definition.code && !item.revokedAt);
        const taskRows = board.taskCounts.filter((item) => item.assigneeCode === definition.code);
        const activity = board.activity.filter((item) => item.agentCode === definition.code).slice(0, 3);
        return <details className="card flat" key={definition.code}><summary><strong>{definition.name}</strong> <span className="badge">{registered ? `registered · ${registered.status}` : "not registered"}</span></summary><p className="small muted">{definition.department} · {definition.objective}</p><p className="small">Role scopes: {registered?.scopes.length ? registered.scopes.join(", ") : "none"}. Credential: {key ? `present; last used ${key.lastUsedAt ? key.lastUsedAt.toISOString().slice(0, 10) : "never"}` : "none linked by role code"}.</p><p className="small">Task records: {taskRows.length ? taskRows.map((row) => `${row.status.replaceAll("_", " ")}: ${row.count}`).join(" · ") : "none"}. Counts do not measure agent performance.</p>{activity.length > 0 && <ul className="small">{activity.map((item, index) => <li key={`${item.action}-${index}`}>{item.action} · {item.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC</li>)}</ul>}{registered && <form action={setOpsAgentStatusAction}><input type="hidden" name="agent" value={definition.code} /><input type="hidden" name="status" value={registered.status === "active" ? "paused" : "active"} /><button className="btn small ghost" type="submit">{registered.status === "active" ? "Pause role" : "Enable role"}</button></form>}</details>;
      })}</div>
    </section>
    <section style={{ marginTop: "2rem" }}><h2 style={{ fontSize: "1.3rem" }}>Recent agent delivery records</h2>{events.length ? <ul className="small">{events.slice(0, 10).map((event) => <li key={event.id}>{event.type} · {event.status} · {event.attempts} attempts</li>)}</ul> : <p className="small muted">No delivery records. This does not establish an external connection.</p>}</section>
  </>;
}

function Metric({ label, value, note }: { label: string; value: number; note: string }) {
  return <div className="card flat"><div className="eyebrow">{label}</div><div className="numbered">{value}</div><p className="small muted">{note}</p></div>;
}
