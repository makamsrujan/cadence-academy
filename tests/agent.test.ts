import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { AGENT_SCOPES, SCOPE_DESCRIPTION, hasScope } from "@/lib/agent/scopes";
import { signAgentPayload } from "@/lib/agent/signature";

describe("agent scope model", () => {
  it("grants only explicitly listed scopes", () => {
    expect(hasScope(["coverage:read"], "coverage:read")).toBe(true);
    expect(hasScope(["coverage:read"], "support:read")).toBe(false);
    expect(hasScope([], "coverage:read")).toBe(false);
  });

  it("does not let one scope imply another", () => {
    for (const scope of AGENT_SCOPES) {
      for (const other of AGENT_SCOPES) {
        if (scope === other) continue;
        expect(hasScope([scope], other)).toBe(false);
      }
    }
  });

  it("documents every scope", () => {
    for (const scope of AGENT_SCOPES) {
      expect(SCOPE_DESCRIPTION[scope].length).toBeGreaterThan(10);
    }
  });

  it("has no scope for recordings, certificates or admin controls", () => {
    const joined = AGENT_SCOPES.join(" ");
    expect(joined).not.toMatch(/recording|certificate|admin|payment/);
  });
});

describe("agent webhook signing", () => {
  const secret = "whsec_agent_test";

  it("produces a verifiable timestamped signature", () => {
    const body = JSON.stringify({ type: "content.submission.received" });
    const timestamp = 1_700_000_000;
    const header = signAgentPayload(secret, timestamp, body);

    const [timePart, signaturePart] = header.split(",");
    expect(timePart).toBe(`t=${timestamp}`);

    const expected = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
    expect(signaturePart).toBe(`v1=${expected}`);
  });

  it("changes when the payload changes", () => {
    const a = signAgentPayload(secret, 1, JSON.stringify({ n: 1 }));
    const b = signAgentPayload(secret, 1, JSON.stringify({ n: 2 }));
    expect(a).not.toBe(b);
  });
});
