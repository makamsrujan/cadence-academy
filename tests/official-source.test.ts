import { describe, expect, it } from "vitest";
import { isOfficialTrinitySource } from "@/lib/syllabus/official-source";
describe("syllabus source identity", () => {
  it("accepts official Trinity HTTPS domains", () => {
    expect(isOfficialTrinitySource("https://www.trinitycollege.com/resource?id=9079")).toBe(true);
    expect(isOfficialTrinitySource("https://support.trinitycollege.com/a")).toBe(true);
  });
  it("rejects lookalikes, credentials and non-HTTPS", () => {
    for (const url of ["http://trinitycollege.com/x", "https://trinitycollege.com.example.net/x", "https://trinitycollege.com@evil.test/", "https://eviltrinitycollege.com/", "invalid"]) expect(isOfficialTrinitySource(url)).toBe(false);
  });
});
