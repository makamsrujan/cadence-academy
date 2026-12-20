import { afterEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({ user: null as null | { id: string; role: string }, metrics: vi.fn(async () => ({ commercial: { activeSubscriptions: 1, trialingSubscriptions: 0, pastDueSubscriptions: 0, canceledSubscriptions: 0, byCurrency: [{ currency: "=bad", mrrCents: 1000, arrCents: 12000 }] } })) }));
vi.mock("@/server/session", () => ({ getCurrentUser: async () => fixture.user }));
vi.mock("@/server/analytics", () => ({ getBusinessMetrics: fixture.metrics }));
import { GET } from "@/app/api/admin/business-report/route";
afterEach(() => { vi.unstubAllEnvs(); fixture.user = null; fixture.metrics.mockClear(); });

describe("founder report export", () => {
  it("rejects unauthenticated users and other administrators before loading metrics", async () => {
    vi.stubEnv("FOUNDER_USER_ID", "founder");
    expect((await GET()).status).toBe(401);
    fixture.user = { id: "other", role: "admin" };
    expect((await GET()).status).toBe(403);
    expect(fixture.metrics).not.toHaveBeenCalled();
  });
  it("exports clearly labelled estimated amounts for the configured founder", async () => {
    vi.stubEnv("FOUNDER_USER_ID", "founder"); fixture.user = { id: "founder", role: "admin" };
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const csv = await response.text();
    expect(csv).toContain("estimated_mrr_minor_units");
    expect(csv).toContain("not collected revenue");
    expect(csv).toContain("'=bad");
  });
});
