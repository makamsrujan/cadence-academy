/**
 * Turns measured analysis into teaching language. The language model never
 * decides what happened; it receives the engine's structured result and is
 * instructed to explain only those measurements.
 */
import { completeChat, isAiConfigured } from "./provider";
import type { AnalysisResult } from "@/lib/music/types";

export function fallbackExplanation(result: AnalysisResult): string {
  const major = result.issues.filter((issue) => issue.severity === "major" && issue.type !== "low_signal");
  if (result.metrics.performedNotes === 0) {
    return result.summary;
  }
  if (major.length === 0) {
    return `${result.summary} Keep the same slow pulse and repeat it once more to make it secure.`;
  }
  const listed = major.slice(0, 3).map((issue) => `- ${issue.message}`).join("\n");
  return `${result.summary}\n\n${listed}${result.practiceSuggestion ? `\n\nNext step: ${result.practiceSuggestion}` : ""}`;
}

export async function explainAnalysis(
  result: AnalysisResult,
  context: { lessonTitle?: string | null; levelName?: string | null; instrumentName?: string | null },
): Promise<{ text: string; source: "ai" | "engine" }> {
  const fallback = fallbackExplanation(result);
  if (!isAiConfigured() || !result.reliable) return { text: fallback, source: "engine" };

  const facts = {
    summary: result.summary,
    metrics: result.metrics,
    issues: result.issues.slice(0, 12).map((issue) => ({
      type: issue.type,
      severity: issue.severity,
      message: issue.message,
      deviationMs: issue.deviationMs ?? null,
    })),
    limitations: result.limitations,
  };

  try {
    const completion = await completeChat(
      [
        {
          role: "system",
          content:
            "You are a patient piano teacher. You receive measured results from a MIDI analysis engine. " +
            "Explain them to a student in at most 120 words. Only mention issues present in the data. " +
            "Never invent notes, bars or causes. If the measurement is uncertain, say so. " +
            "End with one concrete practice step.",
        },
        {
          role: "user",
          content: `Context: ${context.instrumentName ?? "Piano"} ${context.levelName ?? ""} ${
            context.lessonTitle ?? ""
          }\nMeasurements: ${JSON.stringify(facts)}`,
        },
      ],
      { temperature: 0.2, maxTokens: 260 },
    );
    return { text: completion.content.trim(), source: "ai" };
  } catch {
    return { text: fallback, source: "engine" };
  }
}
