import { eq } from "drizzle-orm";
import { getDb, closeDb } from "@/db/client";
import {
  accessRules,
  examPathways,
  featureFlags,
  instruments,
  levels,
  mockExams,
  mockItems,
  plans,
  practiceExercises,
  qualificationFamilies,
  syllabusDocuments,
  users,
} from "@/db/schema";
import { hashPassword } from "@/lib/auth/password";
import {
  ENTRY_POINT_LEVELS,
  FAMILIES,
  INSTRUMENTS,
  LEVELS,
  PATHWAYS,
  SYLLABUS_DOCUMENTS,
} from "@/lib/catalogue/fixtures";
import { loadEnv } from "./_env";

loadEnv();

const origin = "https://www.trinitycollege.com";

async function main() {
  const db = await getDb();

  const existingFamilies = await db.select({ id: qualificationFamilies.id }).from(qualificationFamilies).limit(1);
  if (existingFamilies.length === 0) {
    console.log("Seeding catalogue...");
    const familyIds = new Map<string, string>();
    for (const family of FAMILIES) {
      const [row] = await db
        .insert(qualificationFamilies)
        .values({
          code: family.code,
          name: family.name,
          description: family.description,
          officialSourceUrl: family.sourceUrl,
          verification: "verified",
        })
        .returning({ id: qualificationFamilies.id });
      familyIds.set(family.code, row.id);
    }

    const instrumentIds = new Map<string, string>();
    for (const instrument of INSTRUMENTS) {
      const [row] = await db
        .insert(instruments)
        .values({
          familyId: familyIds.get(instrument.family)!,
          code: instrument.code,
          name: instrument.name,
          category: instrument.category,
          analysisProfile: instrument.analysisProfile,
          officialSourceUrl: instrument.sourceUrl,
          verification: "verified",
          sortOrder: INSTRUMENTS.indexOf(instrument),
        })
        .returning({ id: instruments.id });
      instrumentIds.set(`${instrument.family}:${instrument.code}`, row.id);
    }

    const levelIds = new Map<string, string>();
    for (const level of LEVELS) {
      const [row] = await db
        .insert(levels)
        .values({
          familyId: familyIds.get(level.family)!,
          code: level.code,
          name: level.name,
          kind: level.kind,
          ordinal: level.ordinal,
          progressionRank: level.progressionRank,
          officialSourceUrl: origin,
          verification: "verified",
        })
        .returning({ id: levels.id });
      levelIds.set(`${level.family}:${level.code}`, row.id);
    }

    for (const pathway of PATHWAYS) {
      await db.insert(examPathways).values({
        familyId: familyIds.get(pathway.family)!,
        code: pathway.code,
        name: pathway.name,
        format: pathway.format,
        description: pathway.description,
        officialSourceUrl: origin,
        verification: "verified",
      });
    }

    for (const doc of SYLLABUS_DOCUMENTS) {
      await db.insert(syllabusDocuments).values({
        familyId: familyIds.get(doc.family)!,
        instrumentId: doc.instrumentCode
          ? instrumentIds.get(`${doc.family}:${doc.instrumentCode}`) ?? null
          : null,
        title: doc.title,
        sourceUrl: doc.sourceUrl,
        edition: doc.edition,
        versionLabel: doc.versionLabel,
        status: "draft",
        retrievedAt: new Date("2026-11-09T00:00:00Z"),
        notes: `${doc.note} Seeded ${new Date().toISOString().slice(0, 10)}.`,
      });
    }

    // Access policy (ours, not Trinity's): Initial and Grade 1 are open entry;
    // every later grade needs an approved certificate for the previous grade.
    for (const level of LEVELS) {
      if (level.progressionRank === null) continue;
      const familyLevels = LEVELS.filter(
        (candidate) =>
          candidate.family === level.family &&
          candidate.progressionRank !== null &&
          (candidate.progressionRank as number) < (level.progressionRank as number),
      ).sort((a, b) => (b.progressionRank as number) - (a.progressionRank as number));
      const previous = familyLevels[0];
      const isEntryPoint = ENTRY_POINT_LEVELS.has(level.code);

      await db.insert(accessRules).values({
        familyId: familyIds.get(level.family)!,
        levelId: levelIds.get(`${level.family}:${level.code}`)!,
        ruleType: "platform_policy",
        config: {
          entryPoint: isEntryPoint,
          ...(previous
            ? { previousLevelId: levelIds.get(`${level.family}:${previous.code}`)! }
            : {}),
        },
        isEntryPoint,
        notes: isEntryPoint
          ? "Open entry on this platform. Not a Trinity entry requirement."
          : "Requires an approved certificate for the previous level. Platform policy, not a Trinity requirement.",
      });
    }

    console.log(`Seeded ${FAMILIES.length} families, ${INSTRUMENTS.length} instruments, ${LEVELS.length} levels.`);
  } else {
    console.log("Catalogue already seeded - skipping.");
  }

  const existingPlans = await db.select({ id: plans.id }).from(plans).limit(1);
  if (existingPlans.length === 0) {
    const monthlyCents = Number(process.env.PLAN_MONTHLY_CENTS ?? 2900);
    const annualCents = Number(process.env.PLAN_ANNUAL_CENTS ?? 29000);
    await db.insert(plans).values([
      {
        code: "premium_monthly",
        name: "Academy Premium - Monthly",
        description: "Full syllabus-mapped courses, AI tutor, practice studio and mock examinations.",
        interval: "month",
        amountCents: monthlyCents,
        currency: "USD",
        providerPriceId: process.env.STRIPE_PRICE_MONTHLY ?? null,
        features: [
          "Trinity-aligned AI video courses",
          "Interactive AI tutor",
          "Instrument listening and feedback",
          "Grade-specific resource library",
          "Unofficial mock examinations",
        ],
        sortOrder: 1,
      },
      {
        code: "premium_annual",
        name: "Academy Premium - Annual",
        description: "Twelve months of the full academy, billed once a year.",
        interval: "year",
        amountCents: annualCents,
        currency: "USD",
        providerPriceId: process.env.STRIPE_PRICE_ANNUAL ?? null,
        features: ["Everything in monthly", "Two months equivalent saved"],
        sortOrder: 2,
      },
    ]);
    console.log("Seeded subscription plans.");
  }

  await db
    .insert(featureFlags)
    .values([
      { key: "free_practice_experience", enabled: true, description: "Public general practice playground (no Trinity content)." },
      { key: "ai_tutor_chat", enabled: true, description: "Lesson-scoped AI tutor conversation." },
      { key: "midi_analysis", enabled: true, description: "MIDI note/rhythm comparison." },
      { key: "audio_analysis", enabled: true, description: "Monophonic audio pitch/rhythm analysis." },
      { key: "mock_exams", enabled: true, description: "Unofficial mock examinations." },
      { key: "certificate_ai_assist", enabled: false, description: "AI pre-classification of uploaded certificates (reviewer decides)." },
    ])
    .onConflictDoNothing();

  const existingExercises = await db.select({ id: practiceExercises.id }).from(practiceExercises).limit(1);
  if (existingExercises.length === 0) {
    const piano = await db.select().from(instruments).where(eq(instruments.code, "piano")).limit(1);
    const flute = await db.select().from(instruments).where(eq(instruments.code, "flute")).limit(1);
    const drums = await db.select().from(instruments).where(eq(instruments.code, "drum_kit")).limit(1);

    const scaleNotes = [60, 62, 64, 65, 67, 69, 71, 72].map((pitch, index) => ({
      pitch,
      start: index * 500,
      duration: 450,
    }));

    await db.insert(practiceExercises).values([
      {
        title: "Original: C major scale, one octave (hands separately)",
        instrumentId: piano[0]?.id,
        reference: { tempoBpm: 120, timeSignature: [4, 4], notes: scaleNotes },
        analysisProfile: "piano_midi",
        status: "published",
      },
      {
        title: "Original: five-note legato phrase",
        instrumentId: flute[0]?.id,
        reference: {
          tempoBpm: 100,
          timeSignature: [4, 4],
          notes: [60, 62, 64, 65, 67].map((pitch, index) => ({ pitch, start: index * 600, duration: 500 })),
        },
        analysisProfile: "monophonic",
        status: "published",
      },
      {
        title: "Original: steady quarter-note pulse",
        instrumentId: drums[0]?.id,
        reference: {
          tempoBpm: 90,
          timeSignature: [4, 4],
          notes: Array.from({ length: 8 }, (_, index) => ({ pitch: 36, start: index * 667, duration: 60 })),
        },
        analysisProfile: "percussion",
        status: "published",
      },
    ]);
    console.log("Seeded original practice exercises (not Trinity syllabus material).");
  }

  const existingSample = await db.select({ id: mockExams.id }).from(mockExams).where(eq(mockExams.isSample, true)).limit(1);
  if (existingSample.length === 0) {
    const [sample] = await db
      .insert(mockExams)
      .values({
        kind: "theory",
        title: "Platform sample quiz",
        instructions:
          "This is a platform sample, not a Trinity examination. It demonstrates automatic marking and is not aligned to any Trinity syllabus.",
        durationMinutes: 10,
        totalMarks: 4,
        status: "published",
        isSample: true,
      })
      .returning({ id: mockExams.id });

    await db.insert(mockItems).values([
      {
        mockExamId: sample.id,
        ordinal: 1,
        type: "multiple_choice",
        prompt: "How many beats does a semibreve (whole note) last in 4/4 time?",
        options: ["1", "2", "3", "4"],
        answerKey: { correctIndex: 3 },
        marks: 1,
      },
      {
        mockExamId: sample.id,
        ordinal: 2,
        type: "multiple_choice",
        prompt: "Which interval is C to G?",
        options: ["Perfect fourth", "Perfect fifth", "Major sixth", "Minor seventh"],
        answerKey: { correctIndex: 1 },
        marks: 1,
      },
      {
        mockExamId: sample.id,
        ordinal: 3,
        type: "multiple_choice",
        prompt: "In 3/4 time, how many quarter-note beats are in one bar?",
        options: ["2", "3", "4", "6"],
        answerKey: { correctIndex: 1 },
        marks: 1,
      },
      {
        mockExamId: sample.id,
        ordinal: 4,
        type: "multiple_choice",
        prompt: "Which clef places middle C on the first ledger line below the staff?",
        options: ["Treble clef", "Bass clef", "Alto clef", "Tenor clef"],
        answerKey: { correctIndex: 0 },
        marks: 1,
      },
    ]);
    console.log("Seeded platform sample quiz (clearly labelled as not Trinity-aligned).");
  }

  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (adminEmail && adminPassword) {
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, adminEmail.toLowerCase())).limit(1);
    if (!existing) {
      await db.insert(users).values({
        email: adminEmail.toLowerCase(),
        passwordHash: await hashPassword(adminPassword),
        fullName: process.env.ADMIN_NAME ?? "Academy Administrator",
        role: "admin",
        emailVerifiedAt: new Date(),
      });
      console.log(`Created administrator ${adminEmail}.`);
    }
  } else {
    console.log("No ADMIN_EMAIL/ADMIN_PASSWORD set - no administrator created.");
  }

  await closeDb();
  console.log("Seed complete.");
}

main().catch(async (error) => {
  console.error(error);
  await closeDb().catch(() => undefined);
  process.exit(1);
});
