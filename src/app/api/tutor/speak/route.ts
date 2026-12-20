import { NextResponse } from "next/server";
import { isSpeechConfigured, SpeechNotConfiguredError, synthesizeSpeech } from "@/lib/ai/speech";
import { rateLimit } from "@/lib/rate-limit";
import { getCurrentUser } from "@/server/session";
import { getAccessContext } from "@/server/access";
import { isSubscriptionActive } from "@/lib/access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to hear the tutor." }, { status: 401 });
  const access = await getAccessContext(user);
  if (!isSubscriptionActive(access.subscription)) return NextResponse.json({ error: "An active subscription is required for tutor voice services." }, { status: 403 });

  if (!isSpeechConfigured()) {
    return NextResponse.json(
      {
        configured: false,
        error:
          "Server speech synthesis is not configured. Set AI_BASE_URL, AI_API_KEY and AI_TTS_MODEL, or use the browser voice button.",
      },
      { status: 501 },
    );
  }

  const limit = rateLimit(`tts:${user.id}`, { limit: 40, windowSeconds: 60 });
  if (!limit.allowed) {
    return NextResponse.json({ error: "Too many speech requests." }, { status: 429 });
  }

  const body = (await request.json().catch(() => null)) as { text?: string } | null;
  const text = (body?.text ?? "").trim();
  if (!text) return NextResponse.json({ error: "Nothing to speak." }, { status: 400 });
  if (text.length > 1500) return NextResponse.json({ error: "Text is too long to speak." }, { status: 413 });

  try {
    const speech = await synthesizeSpeech(text);
    return new Response(speech.audio, {
      headers: {
        "content-type": speech.contentType,
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof SpeechNotConfiguredError) {
      return NextResponse.json({ configured: false, error: "Speech is not configured." }, { status: 501 });
    }
    return NextResponse.json({ error: "Speech synthesis failed." }, { status: 502 });
  }
}
