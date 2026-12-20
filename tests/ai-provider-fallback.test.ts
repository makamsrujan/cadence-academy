import { afterEach, describe, expect, it, vi } from "vitest";
import { askTutor, type TutorGrounding } from "@/lib/ai/tutor";
import { isSpeechConfigured } from "@/lib/ai/speech";
import { isAiConfigured } from "@/lib/ai/provider";

const grounding: TutorGrounding = {
  lesson: { id: "lesson", title: "Notes", objectives: ["Learn notes"], notesMarkdown: "C is a note.", transcript: null, tutorBrief: null, status: "published" },
  course: { title: "Piano", familyName: "Music", instrumentName: "Piano", levelName: "Grade 1", pathwayName: null },
  requirements: [{ id: "r", code: "G1", section: "technical", statement: "Practise notes." }], persona: null,
};

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("AI provider safeguards", () => {
  function configure() {
    vi.stubEnv("AI_BASE_URL", "https://ai.example.invalid/v1");
    vi.stubEnv("AI_API_KEY", "test-key");
    vi.stubEnv("AI_MODEL", "test-model");
  }
  it("does not call a provider without explicit enablement", async () => {
    configure(); vi.stubEnv("AI_TUTOR_ENABLED", "false");
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    expect(isAiConfigured()).toBe(false); expect(isSpeechConfigured()).toBe(false);
    const response = await askTutor({ grounding, question: "What is C?", history: [] });
    expect(response.status).toBe("unconfigured"); expect(fetchMock).not.toHaveBeenCalled();
  });
  it("returns an honest fallback when the configured provider fails", async () => {
    configure(); vi.stubEnv("AI_TUTOR_ENABLED", "true");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("provider unavailable")));
    const response = await askTutor({ grounding, question: "What is C?", history: [] });
    expect(response.status).toBe("error"); expect(response.grounded).toBe(false);
    expect(response.message).toMatch(/could not answer/);
  });
  it("does not send a question when there is no approved grounding", async () => {
    configure(); vi.stubEnv("AI_TUTOR_ENABLED", "true");
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    const empty = { ...grounding, lesson: { ...grounding.lesson, notesMarkdown: null }, requirements: [] };
    expect((await askTutor({ grounding: empty, question: "Teach me", history: [] })).status).toBe("no_grounding");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
