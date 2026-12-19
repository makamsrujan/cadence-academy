import { describe, expect, it } from "vitest";
import { comparePracticeAttempts, type PracticeAttempt } from "@/lib/practice/analytics";

const attempt = (id: string, overrides: Partial<PracticeAttempt> = {}): PracticeAttempt => ({
  id, exerciseId: "exercise-1", exerciseTitle: "First steps", source: "midi", startedAt: new Date("2026-01-01T10:00:00Z"), confidence: "0.950", metrics: { noteAccuracy: 0.75 }, ...overrides,
});
describe("practice comparisons", () => {
  it("compares the latest two qualifying attempts on the same exercise and input", () => {
    const rows = [attempt("old"), attempt("new", { startedAt: new Date("2026-01-02T10:00:00Z"), metrics: { noteAccuracy: 0.9 } })];
    expect(comparePracticeAttempts(rows)).toEqual([expect.objectContaining({ latestPercent: 90, previousPercent: 75, differencePoints: 15, attemptCount: 2 })]);
  });
  it("keeps different input types and exercises separate", () => {
    const rows = [attempt("a"), attempt("b", { source: "audio" }), attempt("c", { exerciseId: "other" })];
    expect(comparePracticeAttempts(rows)).toHaveLength(3);
    expect(comparePracticeAttempts(rows).every((group) => group.previousPercent === null)).toBe(true);
  });
  it("excludes low-confidence, unknown, invalid, and deleted exercise data", () => {
    const rows = [attempt("a", { confidence: "0.69" }), attempt("b", { confidence: null }), attempt("c", { metrics: { noteAccuracy: 1.5 } }), attempt("d", { exerciseId: null }), attempt("e", { metrics: {} })];
    expect(comparePracticeAttempts(rows)).toEqual([]);
  });
  it("reports declines without treating them as increases", () => {
    const rows = [attempt("old", { metrics: { noteAccuracy: 0.8 } }), attempt("new", { startedAt: new Date("2026-01-02"), metrics: { noteAccuracy: 0.6 } })];
    expect(comparePracticeAttempts(rows)[0].differencePoints).toBe(-20);
  });
});
