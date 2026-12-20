import { eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import { featureFlags } from "@/db/schema";

export const FLAG_KEYS = {
  freePractice: "free_practice_experience",
  aiTutor: "ai_tutor_chat",
  audioAnalysis: "audio_analysis",
  midiAnalysis: "midi_analysis",
  certificateAiAssist: "certificate_ai_assist",
  mockExams: "mock_exams",
  opsEmergencyStop: "ops_emergency_stop",
} as const;

const DEFAULTS: Record<string, boolean> = {
  [FLAG_KEYS.freePractice]: true,
  [FLAG_KEYS.aiTutor]: true,
  [FLAG_KEYS.midiAnalysis]: true,
  [FLAG_KEYS.audioAnalysis]: false,
  [FLAG_KEYS.certificateAiAssist]: false,
  [FLAG_KEYS.mockExams]: true,
  [FLAG_KEYS.opsEmergencyStop]: false,
};

export async function getFlags(db: Database): Promise<Record<string, boolean>> {
  const rows = await db.select().from(featureFlags);
  const resolved: Record<string, boolean> = { ...DEFAULTS };
  for (const row of rows) resolved[row.key] = row.enabled;
  return resolved;
}

export async function isFlagEnabled(db: Database, key: string): Promise<boolean> {
  const [row] = await db.select().from(featureFlags).where(eq(featureFlags.key, key)).limit(1);
  return row ? row.enabled : (DEFAULTS[key] ?? false);
}

export async function setFlag(
  db: Database,
  key: string,
  enabled: boolean,
): Promise<void> {
  await db
    .insert(featureFlags)
    .values({ key, enabled, description: null })
    .onConflictDoUpdate({
      target: featureFlags.key,
      set: { enabled, updatedAt: new Date() },
    });
}
