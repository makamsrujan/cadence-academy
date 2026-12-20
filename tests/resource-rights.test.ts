import { describe, expect, it } from "vitest";
import { isSafeExternalResource, permitsResource, type ResourceLicence } from "@/lib/resource-rights";
const licence: ResourceLicence = { licenceType: "original", rightsHolder: "Cadence Academy", territory: "worldwide", validFrom: null, validTo: null, terms: null, evidenceUrl: null, downloadAllowed: false };
describe("resource rights", () => {
  it("requires a recorded licence for viewing and explicit download rights", () => {
    expect(permitsResource(null, "view")).toBe(false);
    expect(permitsResource(licence, "view")).toBe(true);
    expect(permitsResource(licence, "download")).toBe(false);
    expect(permitsResource({ ...licence, downloadAllowed: true }, "download")).toBe(true);
  });
  it("blocks expired, not-yet-valid or region-limited rights", () => {
    expect(permitsResource({ ...licence, validTo: "2025-01-01" }, "view", "2026-01-01")).toBe(false);
    expect(permitsResource({ ...licence, validFrom: "2027-01-01" }, "view", "2026-01-01")).toBe(false);
    expect(permitsResource({ ...licence, territory: "GB" }, "view")).toBe(false);
    expect(permitsResource({ ...licence, validTo: "2026-02-30" }, "view")).toBe(false);
  });
  it("does not serve files under link-only or unsupported rights", () => {
    const linkOnly = { ...licence, licenceType: "link_only", terms: "Link to publisher" };
    expect(permitsResource(linkOnly, "link")).toBe(true);
    expect(permitsResource(linkOnly, "view")).toBe(false);
    expect(permitsResource({ ...licence, licenceType: "licensed" }, "view")).toBe(false);
  });
  it("only permits HTTPS external links", () => {
    expect(isSafeExternalResource("https://example.com/book")).toBe(true);
    expect(isSafeExternalResource("javascript:alert(1)")).toBe(false);
    expect(isSafeExternalResource("http://example.com/book")).toBe(false);
  });
});
