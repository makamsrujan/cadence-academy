/**
 * Speech providers. Server-only: keys never reach the browser. Any
 * OpenAI-compatible endpoint that implements /audio/transcriptions and
 * /audio/speech works, so the vendor can be swapped by changing env vars.
 */
export class SpeechNotConfiguredError extends Error {
  constructor() {
    super("Speech is not configured");
    this.name = "SpeechNotConfiguredError";
  }
}

function speechBase(): string {
  return (process.env.AI_BASE_URL ?? "").replace(/\/+$/, "");
}

export function isSpeechConfigured(): boolean {
  return process.env.AI_TUTOR_ENABLED === "true" && Boolean(process.env.AI_BASE_URL && process.env.AI_API_KEY);
}

export async function transcribeAudio(
  audio: Blob,
  options: { language?: string } = {},
): Promise<{ text: string; model: string }> {
  if (!isSpeechConfigured()) throw new SpeechNotConfiguredError();
  const model = process.env.AI_STT_MODEL ?? "whisper-1";
  const form = new FormData();
  form.append("file", audio, "question.webm");
  form.append("model", model);
  if (options.language) form.append("language", options.language);

  const response = await fetch(`${speechBase()}/audio/transcriptions`, {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.AI_API_KEY}` },
    body: form,
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Speech provider returned ${response.status}: ${detail.slice(0, 200)}`);
  }
  const payload = (await response.json()) as { text?: string };
  const text = (payload.text ?? "").trim();
  if (!text) throw new Error("Speech provider returned no text");
  return { text, model };
}

/** Strips markdown so the spoken version does not read symbols aloud. */
export function speakableText(markdown: string, limit = 900): string {
  const plain = markdown
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`#>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return plain.length > limit ? `${plain.slice(0, limit)}…` : plain;
}

export async function synthesizeSpeech(text: string): Promise<{
  audio: ArrayBuffer;
  contentType: string;
}> {
  if (!isSpeechConfigured()) throw new SpeechNotConfiguredError();
  const input = speakableText(text);
  if (!input) throw new Error("Nothing to speak");

  const response = await fetch(`${speechBase()}/audio/speech`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${process.env.AI_API_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.AI_TTS_MODEL ?? "tts-1",
      voice: process.env.AI_TTS_VOICE ?? "alloy",
      input,
      response_format: "mp3",
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Speech provider returned ${response.status}: ${detail.slice(0, 200)}`);
  }
  return {
    audio: await response.arrayBuffer(),
    contentType: response.headers.get("content-type") ?? "audio/mpeg",
  };
}
