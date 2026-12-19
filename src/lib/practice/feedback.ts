/**
 * Contract between the classroom and the instrument-analysis engine that will
 * ship in the next phase. Nothing in this phase detects notes; fixtures are
 * labelled so they can never be mistaken for a real analysis of a student.
 */
export type PerformanceObservation = {
  kind: "timing" | "pitch" | "articulation" | "dynamics" | "continuity";
  atMs: number;
  expected: string;
  observed: string;
  severity: "info" | "minor" | "major";
  confidence: number;
};

export type PerformanceFeedback = {
  source: "fixture" | "engine";
  engine: string;
  reference: { id: string; title: string };
  durationMs: number;
  observations: PerformanceObservation[];
  reliability: { level: "none" | "low" | "medium" | "high"; note: string };
  recommendedActivities: string[];
};

export function isFixture(feedback: PerformanceFeedback): boolean {
  return feedback.source === "fixture";
}

export function feedbackDisclaimer(feedback: PerformanceFeedback): string | null {
  return feedback.source === "fixture"
    ? "Test fixture. This is not an analysis of your playing."
    : null;
}

export function validateFeedback(value: unknown): { ok: true } | { ok: false; reason: string } {
  if (!value || typeof value !== "object") return { ok: false, reason: "not an object" };
  const feedback = value as Partial<PerformanceFeedback>;
  if (feedback.source !== "fixture" && feedback.source !== "engine") {
    return { ok: false, reason: "source must be fixture or engine" };
  }
  if (!Array.isArray(feedback.observations)) return { ok: false, reason: "observations missing" };
  for (const observation of feedback.observations) {
    if (typeof observation.confidence !== "number" || observation.confidence < 0 || observation.confidence > 1) {
      return { ok: false, reason: "confidence must be 0-1" };
    }
    if (!["info", "minor", "major"].includes(observation.severity)) {
      return { ok: false, reason: "unknown severity" };
    }
  }
  return { ok: true };
}

export const SAMPLE_FEEDBACK_FIXTURE: PerformanceFeedback = {
  source: "fixture",
  engine: "fixture/none",
  reference: { id: "demo:c-major-rh", title: "C major scale, right hand" },
  durationMs: 8000,
  observations: [
    {
      kind: "timing",
      atMs: 3000,
      expected: "even quavers",
      observed: "third note early by about 120 ms",
      severity: "minor",
      confidence: 0.9,
    },
  ],
  reliability: { level: "none", note: "Synthetic fixture; no audio was analysed." },
  recommendedActivities: ["Practise with a metronome at crotchet = 60"],
};
