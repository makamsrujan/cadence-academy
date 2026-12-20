export class AiNotConfiguredError extends Error {
  constructor() {
    super("AI tutor is not configured");
    this.name = "AiNotConfiguredError";
  }
}

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type CompletionResult = {
  content: string;
  model: string;
  usage: { promptTokens: number; completionTokens: number };
};

export function isAiConfigured(): boolean {
  return process.env.AI_TUTOR_ENABLED === "true" && Boolean(process.env.AI_BASE_URL && process.env.AI_API_KEY && process.env.AI_MODEL);
}

/**
 * Provider-agnostic OpenAI-compatible chat call. Kept deliberately thin so the
 * tutoring layer (grounding, refusal, citation) is testable without a network.
 */
export async function completeChat(
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number; signal?: AbortSignal } = {},
): Promise<CompletionResult> {
  if (!isAiConfigured()) throw new AiNotConfiguredError();

  const base = (process.env.AI_BASE_URL ?? "").replace(/\/+$/, "");
  const response = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${process.env.AI_API_KEY}`,
    },
    body: JSON.stringify({
      model: process.env.AI_MODEL,
      messages,
      temperature: options.temperature ?? 0.3,
      max_tokens: options.maxTokens ?? 700,
    }),
    // A stalled provider must not leave the lesson waiting indefinitely.
    signal: options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(15_000)]) : AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`AI provider returned ${response.status}: ${detail.slice(0, 300)}`);
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    model?: string;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };

  const content = payload.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error("AI provider returned an empty completion");

  return {
    content,
    model: payload.model ?? process.env.AI_MODEL ?? "unknown",
    usage: {
      promptTokens: payload.usage?.prompt_tokens ?? 0,
      completionTokens: payload.usage?.completion_tokens ?? 0,
    },
  };
}
