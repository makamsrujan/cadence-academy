"use server";

import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { courses, mockAnswers, mockAttempts, mockExams, mockItems } from "@/db/schema";
import { evaluateMockAccess } from "@/lib/access";
import { getAccessContext } from "@/server/access";
import { requireUser } from "@/server/session";

export async function submitMockAction(formData: FormData) {
  const user = await requireUser();
  const mockId = String(formData.get("mockId") ?? "");
  const acknowledged = formData.get("acknowledge") === "on";
  if (!mockId) redirect("/app/mocks");
  if (!acknowledged) {
    redirect(
      `/app/mocks/${mockId}?error=${encodeURIComponent(
        "Acknowledge that mock feedback is unofficial before submitting.",
      )}`,
    );
  }

  const db = await getDb();
  const [row] = await db
    .select({
      exam: mockExams,
      courseId: courses.id,
      familyId: courses.familyId,
      instrumentId: courses.instrumentId,
      levelId: courses.levelId,
      courseStatus: courses.status,
    })
    .from(mockExams)
    .leftJoin(courses, eq(courses.id, mockExams.courseId))
    .where(eq(mockExams.id, mockId))
    .limit(1);

  if (!row) redirect("/app/mocks");
  const ctx = await getAccessContext(user);
  const course = row.courseId && row.familyId && row.levelId && row.courseStatus ? {
    id: row.courseId, familyId: row.familyId, instrumentId: row.instrumentId,
    levelId: row.levelId, status: row.courseStatus,
  } : null;
  if (!evaluateMockAccess(ctx, row.exam, course).allowed) redirect(`/app/mocks/${mockId}?error=${encodeURIComponent("This assessment is not available on your account.")}`);

  const items = await db
    .select()
    .from(mockItems)
    .where(eq(mockItems.mockExamId, mockId))
    .orderBy(asc(mockItems.ordinal));

  let score = 0;
  let maxScore = 0;
  const graded: Array<{ itemId: string; response: Record<string, unknown>; awarded: number; feedback: string }> = [];

  for (const item of items) {
    maxScore += item.marks;
    const raw = formData.get(`item-${item.id}`);
    const selected = raw === null || raw === "" ? null : Number(raw);
    const key = item.answerKey as { correctIndex?: number; explanation?: string } | null;
    const correctIndex = key?.correctIndex;

    if (item.type === "multiple_choice" && typeof correctIndex === "number") {
      const correct = selected === correctIndex;
      if (correct) score += item.marks;
      graded.push({
        itemId: item.id,
        response: { selectedIndex: selected },
        awarded: correct ? item.marks : 0,
        feedback: `${correct ? "Correct." : `Not quite. The expected answer was "${item.options?.[correctIndex] ?? "not recorded"}".`}${typeof key?.explanation === "string" ? ` ${key.explanation.slice(0, 500)}` : ""}`,
      });
    } else {
      graded.push({
        itemId: item.id,
        response: { selectedIndex: selected },
        awarded: 0,
        feedback: "This item needs reviewer marking and has not been scored automatically.",
      });
    }
  }

  const [attempt] = await db
    .insert(mockAttempts)
    .values({
      userId: user.id,
      mockExamId: mockId,
      status: "auto_marked",
      submittedAt: new Date(),
      score,
      maxScore,
      unofficialAcknowledged: true,
      aiFeedback: {
        method: "authored answer key",
        note: "Automatically marked against the authored key. Not a Trinity assessment; no examiner was involved.",
      },
    })
    .returning({ id: mockAttempts.id });

  if (graded.length > 0) {
    await db.insert(mockAnswers).values(
      graded.map((entry) => ({
        attemptId: attempt.id,
        itemId: entry.itemId,
        response: entry.response,
        awardedMarks: entry.awarded,
        feedback: entry.feedback,
      })),
    );
  }

  redirect(`/app/mocks/attempt/${attempt.id}`);
}
