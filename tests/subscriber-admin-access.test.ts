import { describe, expect, it, vi } from "vitest";
const fixture = vi.hoisted(() => ({ user: { id: "reviewer", role: "reviewer" }, list: vi.fn(async () => []) }));
vi.mock("@/server/session", () => ({ requireUser: async () => fixture.user }));
vi.mock("@/server/admin", () => ({ listSubscribers: fixture.list }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(`redirect:${url}`); } }));
import SubscribersPage from "@/app/admin/subscribers/page";

describe("subscriber administration", () => {
  it("does not load student records for a reviewer without subscriber access", async () => {
    await expect(SubscribersPage()).rejects.toThrow("redirect:/app?error=forbidden");
    expect(fixture.list).not.toHaveBeenCalled();
  });
});
