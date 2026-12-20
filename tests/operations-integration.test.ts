import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { WORKFORCE } from "@/lib/ops/workforce";

const fixture = vi.hoisted(() => ({ user: { id: "", role: "admin", email: "founder@example.invalid" } }));
vi.mock("@/server/session", () => ({ requireUser: async () => fixture.user }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(`redirect:${url}`); } }));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

let db: Awaited<ReturnType<typeof import("@/db/client").getDb>>;
let closeDb: typeof import("@/db/client").closeDb;
let schema: typeof import("@/db/schema");
let actions: typeof import("@/app/actions/ops");
let authenticate: typeof import("@/server/agent-auth").authenticateAgent;
let generateKey: typeof import("@/server/agent-auth").generateAgentKey;
let dispatch: typeof import("@/server/agent-webhooks").dispatchAgentEvents;
let taskId = "", approvalId = "", token = "";

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = ":memory:";
  const client = await import("@/db/client"); db = await client.getDb(); closeDb = client.closeDb; schema = await import("@/db/schema");
  for (const file of readdirSync(path.resolve("drizzle")).filter((name) => name.endsWith(".sql")).sort())
    for (const statement of readFileSync(path.resolve("drizzle", file), "utf8").split("--> statement-breakpoint")) if (statement.trim()) await db.execute(sql.raw(statement.trim()));
  const [founder] = await db.insert(schema.users).values({ email: fixture.user.email, fullName: "Founder", passwordHash: "test", role: "admin" }).returning();
  fixture.user.id = founder.id; process.env.FOUNDER_USER_ID = founder.id;
  actions = await import("@/app/actions/ops");
  ({ authenticateAgent: authenticate, generateAgentKey: generateKey } = await import("@/server/agent-auth"));
  ({ dispatchAgentEvents: dispatch } = await import("@/server/agent-webhooks"));
});
afterAll(async () => { delete process.env.FOUNDER_USER_ID; await closeDb(); });
function data(values: Record<string, string>) { const form = new FormData(); for (const [key, value] of Object.entries(values)) form.set(key, value); return form; }

describe("founder operations", () => {
  it("registers 24 roles as planned, without fabricating tasks or overwriting roles", async () => {
    expect(new Set(WORKFORCE.map((agent) => agent.code)).size).toBe(24);
    await actions.registerWorkforceAction();
    await db.update(schema.opsAgents).set({ status: "paused" }).where(eq(schema.opsAgents.code, "chief_operating"));
    await actions.registerWorkforceAction();
    const roles = await db.select().from(schema.opsAgents);
    expect(roles).toHaveLength(24); expect(roles.find((role) => role.code === "chief_operating")?.status).toBe("paused");
    expect(await db.select().from(schema.opsTasks)).toHaveLength(0);
  });
  it("records founder instructions and queues gated approval without execution", async () => {
    await expect(actions.createOpsTaskAction(data({ instruction: "Review proposed campaign", agent: "marketing_growth", workflow: "marketing_campaign", priority: "1" }))).rejects.toThrow("redirect:/admin/operations?created=1");
    const [task] = await db.select().from(schema.opsTasks); const [approval] = await db.select().from(schema.opsApprovals);
    taskId = task.id; approvalId = approval.id;
    expect(task).toMatchObject({ status: "queued", assigneeCode: "marketing_growth", requiresApproval: true });
    expect(approval).toMatchObject({ status: "pending", actionType: "advertising_spend" });
    await actions.updateTaskStatusAction(data({ taskId, status: "in_progress" }));
    await expect(actions.updateTaskStatusAction(data({ taskId, status: "done" }))).rejects.toThrow(/needs%20founder%20approval/);
  });
  it("restricts decisions to the configured founder and records them once", async () => {
    fixture.user.id = "00000000-0000-0000-0000-000000000001";
    await expect(actions.decideApprovalAction(data({ approvalId, decision: "approved" }))).rejects.toThrow("redirect:/app");
    fixture.user.id = process.env.FOUNDER_USER_ID!;
    await actions.decideApprovalAction(data({ approvalId, decision: "approved", note: "Reviewed" }));
    await expect(actions.decideApprovalAction(data({ approvalId, decision: "approved" }))).rejects.toThrow(/approval/);
    const [approval] = await db.select().from(schema.opsApprovals).where(eq(schema.opsApprovals.id, approvalId));
    expect(approval).toMatchObject({ status: "approved", decidedBy: fixture.user.id });
    const [task] = await db.select().from(schema.opsTasks).where(eq(schema.opsTasks.id, taskId));
    expect(task.status).toBe("in_progress");
  });
  it("blocks paused roles and the global stop blocks agent requests and webhook dispatch", async () => {
    const generated = generateKey(); token = generated.key;
    await db.insert(schema.agentApiKeys).values({ name: "test", agentName: "chief_operating", keyPrefix: generated.keyPrefix, keyHash: generated.keyHash, scopes: ["ops:work"] });
    const request = () => new Request("http://localhost/api/agent/ops", { headers: { authorization: `Bearer ${token}` } });
    expect(await authenticate(request(), "ops:work")).toMatchObject({ ok: false, status: 403 });
    await actions.setOpsAgentStatusAction(data({ agent: "chief_operating", status: "active" }));
    expect((await authenticate(request(), "ops:work")).ok).toBe(true);
    const [endpoint] = await db.insert(schema.agentWebhookEndpoints).values({ name: "test", url: "https://example.invalid/hook", secret: "test", events: ["*"] }).returning();
    await db.insert(schema.agentEvents).values({ type: "test", payload: {}, endpointId: endpoint.id });
    await actions.setOpsEmergencyStopAction(data({ paused: "true" }));
    expect(await authenticate(request(), "ops:work")).toMatchObject({ ok: false, status: 503 });
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    expect(await dispatch()).toEqual({ attempted: 0, delivered: 0, failed: 0 });
    expect(fetchMock).not.toHaveBeenCalled(); vi.unstubAllGlobals();
    expect((await db.select().from(schema.agentEvents))[0].status).toBe("pending");
    await actions.setOpsEmergencyStopAction(data({ paused: "false" }));
    expect((await authenticate(request(), "ops:work")).ok).toBe(true);
  });
  it("prevents an agent from modifying another role's task or completing work", async () => {
    const { POST } = await import("@/app/api/agent/ops/route");
    const post = (id: string, status: string) => new Request("http://localhost/api/agent/ops", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ taskId: id, status }) });
    expect((await POST(post(taskId, "blocked"))).status).toBe(403);
    await expect(actions.createOpsTaskAction(data({ instruction: "Prepare a business summary", agent: "chief_operating", workflow: "finance_report", priority: "2" }))).rejects.toThrow("redirect:/admin/operations?created=1");
    const [own] = await db.select().from(schema.opsTasks).where(eq(schema.opsTasks.assigneeCode, "chief_operating"));
    expect((await POST(post(own.id, "in_progress"))).status).toBe(200);
    expect((await POST(post(own.id, "done"))).status).toBe(403);
    expect((await db.select().from(schema.opsTasks).where(eq(schema.opsTasks.id, own.id)))[0].status).toBe("in_progress");
  });
  it("returns new credentials in the action response instead of a redirect URL", async () => {
    const { createAgentKeyAction, createAgentEndpointAction } = await import("@/app/actions/agent-admin");
    const result = await createAgentKeyAction({}, data({ name: "second key", agentName: "chief_operating", "scope:ops:work": "on", rateLimitPerMinute: "20" }));
    expect(result.secret).toMatch(/^agt_/);
    const endpoint = await createAgentEndpointAction({}, data({ name: "Test endpoint", url: "https://example.invalid/endpoint", events: "ops.test" }));
    expect(endpoint.secret).toMatch(/^whsec_/);
    fixture.user.id = "00000000-0000-0000-0000-000000000001";
    await expect(createAgentKeyAction({}, data({ name: "forbidden", agentName: "chief_operating", "scope:ops:work": "on" }))).rejects.toThrow("redirect:/app");
    fixture.user.id = process.env.FOUNDER_USER_ID!;
  });
  it("reports recorded per-role work and key activity without inventing performance", async () => {
    const { getOpsBoard } = await import("@/server/ops");
    const board = await getOpsBoard();
    expect(board.taskCounts.find((row) => row.assigneeCode === "chief_operating" && row.status === "in_progress")?.count).toBe(1);
    expect(board.activity.some((row) => row.agentCode === "chief_operating" && row.action === "ops_task.agent_update")).toBe(true);
  });
});
