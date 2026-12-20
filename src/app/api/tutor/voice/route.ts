import { NextResponse } from "next/server";
import { isSpeechConfigured, SpeechNotConfiguredError, transcribeAudio } from "@/lib/ai/speech";
import { rateLimit } from "@/lib/rate-limit";
import { getCurrentUser } from "@/server/session";
import { getAccessContext } from "@/server/access";
import { isSubscriptionActive } from "@/lib/access";
import { getDb } from "@/db/client";
import { studentProfiles } from "@/db/schema";
import { eq } from "drizzle-orm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 8 * 1024 * 1024;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to use voice input." }, { status: 401 });
  const access = await getAccessContext(user);
  if (!isSubscriptionActive(access.subscription)) return NextResponse.json({ error: "An active subscription is required for tutor voice services." }, { status: 403 });

  const db = await getDb();
  const [profile] = await db
    .select({ consent: studentProfiles.voiceInputConsent })
    .from(studentProfiles)
    .where(eq(studentProfiles.userId, user.id))
    .limit(1);
  if (profile?.consent === false) {
    return NextResponse.json(
      { error: "Microphone input is turned off in your account settings." },
      { status: 403 },
    );
  }

  if (!isSpeechConfigured()) {
    return NextResponse.json(
      {
        configured: false,
        error:
          "Server speech recognition is not configured on this deployment. Set AI_BASE_URL, AI_API_KEY and AI_STT_MODEL, or use the browser voice button.",
      },
      { status: 501 },
    );
  }

  const limit = rateLimit(`stt:${user.id}`, { limit: 20, windowSeconds: 60 });
  if (!limit.allowed) {
    return NextResponse.json({ error: "Too many voice requests. Wait a moment." }, { status: 429 });
  }

  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof File)) {
    return NextResponse.json({ error: "No audio was uploaded." }, { status: 400 });
  }
  if (audio.size === 0 || audio.size > MAX_BYTES) {
    return NextResponse.json({ error: "Recording must be between 1 byte and 8 MB." }, { status: 413 });
  }

  try {
    const result = await transcribeAudio(audio, { language: form?.get("language")?.toString() });
    return NextResponse.json({ text: result.text, provider: "server", model: result.model });
  } catch (error) {
    if (error instanceof SpeechNotConfiguredError) {
      return NextResponse.json({ configured: false, error: "Speech recognition is not configured." }, { status: 501 });
    }
    return NextResponse.json(
      { error: "Speech recognition failed. You can type your question instead." },
      { status: 502 },
    );
  }
}
