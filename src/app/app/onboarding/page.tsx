import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { instruments, levels, qualificationFamilies } from "@/db/schema";
import { OnboardingForm } from "@/components/onboarding-form";
import { requireUser } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await requireUser("/app/onboarding");
  const { error } = await searchParams;
  const db = await getDb();

  const [families, allInstruments, allLevels] = await Promise.all([
    db
      .select({ id: qualificationFamilies.id, name: qualificationFamilies.name, code: qualificationFamilies.code })
      .from(qualificationFamilies)
      .orderBy(asc(qualificationFamilies.sortOrder)),
    db
      .select({
        id: instruments.id,
        familyId: instruments.familyId,
        name: instruments.name,
        analysisProfile: instruments.analysisProfile,
      })
      .from(instruments)
      .where(eq(instruments.verification, "verified"))
      .orderBy(asc(instruments.sortOrder)),
    db
      .select({
        id: levels.id,
        familyId: levels.familyId,
        name: levels.name,
        kind: levels.kind,
        progressionRank: levels.progressionRank,
      })
      .from(levels)
      .where(eq(levels.verification, "verified")),
  ]);

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Step 1 of 2</div>
          <h1 style={{ fontSize: "2.1rem", marginTop: "0.3rem" }}>Set your pathway</h1>
        </div>
        <Link href="/app" className="small">
          Skip for now &rarr;
        </Link>
      </div>

      {error && <div className="alert" role="alert">{error}</div>}
      {families.length === 0 && <div className="notice" style={{ marginBottom: "1rem" }}>No reviewed qualification pathways are available in this preview yet. You can <Link href="/app/practice">try general practice</Link>.</div>}

      <div className="split">
        <OnboardingForm families={families} instruments={allInstruments} levels={allLevels} />
        <div className="stack">
          <div className="card flat">
            <div className="eyebrow">Why we ask</div>
            <p className="small muted" style={{ marginTop: "0.6rem", marginBottom: 0 }}>
              Requirements differ by instrument, grade and examination format. Your choices decide
              which syllabus documents, lessons, resources and mock components apply to you.
            </p>
          </div>
          <div className="card flat">
            <div className="eyebrow">Access rules</div>
            <p className="small muted" style={{ marginTop: "0.6rem", marginBottom: 0 }}>
              Choose a starting level without submitting a certificate. A selection is not proof of
              exam eligibility; a published course and an eligible paid subscription are still required
              for qualification-specific lessons.
            </p>
          </div>
          <div className="notice">
            You can change instrument or add another pathway later. Existing progress and
            entitlements stay attached to the original instrument.
          </div>
        </div>
      </div>
    </>
  );
}
