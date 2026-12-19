import Link from "next/link";
import { asc, count, eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  courses,
  examPathways,
  instruments,
  levels,
  qualificationFamilies,
  syllabusDocuments,
} from "@/db/schema";

export const dynamic = "force-dynamic";

export default async function AdminCataloguePage() {
  const db = await getDb();

  const [families, allInstruments, allLevels, pathways, documents, courseCounts] = await Promise.all([
    db.select().from(qualificationFamilies).orderBy(asc(qualificationFamilies.sortOrder)),
    db.select().from(instruments).orderBy(asc(instruments.sortOrder)),
    db.select().from(levels).orderBy(asc(levels.ordinal)),
    db.select().from(examPathways),
    db.select().from(syllabusDocuments),
    db
      .select({ familyId: courses.familyId, total: count() })
      .from(courses)
      .groupBy(courses.familyId),
  ]);

  const courseCountByFamily = new Map(courseCounts.map((row) => [row.familyId, Number(row.total)]));

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Catalogue</div>
          <h1 style={{ fontSize: "2.1rem", marginTop: "0.3rem" }}>Qualifications, instruments and levels</h1>
        </div>
        <span className="badge">{allInstruments.length} instruments</span>
      </div>

      <div className="notice" style={{ marginBottom: "1.25rem" }}>
        Every record carries the official source URL it was transcribed from and a verification state.
        Nothing here is inferred: if an instrument or grade is not offered by Trinity for that
        qualification family, it must not exist in this catalogue.
      </div>

      <div className="stack">
        {families.map((family) => {
          const familyInstruments = allInstruments.filter((row) => row.familyId === family.id);
          const familyLevels = allLevels.filter((row) => row.familyId === family.id);
          const familyPathways = pathways.filter((row) => row.familyId === family.id);
          const familyDocuments = documents.filter((row) => row.familyId === family.id);
          const verifiedDocuments = familyDocuments.filter((row) => row.verification === "verified");

          return (
            <section key={family.id} className="card">
              <div className="spread" style={{ alignItems: "flex-start" }}>
                <div>
                  <strong>{family.name}</strong>
                  <div className="small muted">{family.description}</div>
                  <a href={family.officialSourceUrl ?? "#"} target="_blank" rel="noreferrer" className="small">
                    Official qualification page
                  </a>
                </div>
                <div className="row" style={{ gap: "0.4rem" }}>
                  <span className={`badge ${family.verification === "verified" ? "ok" : "warn"}`}>
                    {family.verification}
                  </span>
                  <span className="badge">{courseCountByFamily.get(family.id) ?? 0} courses</span>
                </div>
              </div>

              <dl className="kv" style={{ marginTop: "0.75rem" }}>
                <div>
                  <dt>Levels</dt>
                  <dd className="small">{familyLevels.map((level) => level.name).join(" · ") || "none recorded"}</dd>
                </div>
                <div>
                  <dt>Pathways</dt>
                  <dd className="small">
                    {familyPathways.map((pathway) => pathway.name).join(" · ") || "none recorded"}
                  </dd>
                </div>
                <div>
                  <dt>Instruments</dt>
                  <dd className="small">{familyInstruments.map((row) => row.name).join(", ") || "none recorded"}</dd>
                </div>
                <div>
                  <dt>Syllabus sources</dt>
                  <dd className="small">
                    {familyDocuments.length} recorded, {verifiedDocuments.length} verified
                  </dd>
                </div>
              </dl>

              <div className="row" style={{ gap: "0.5rem", marginTop: "0.75rem" }}>
                <Link className="btn small ghost" href="/admin/syllabus">
                  Sources
                </Link>
                <Link className="btn small ghost" href="/admin/courses">
                  Courses
                </Link>
                <Link className="btn small ghost" href={`/qualifications/${family.code}`}>
                  Public page
                </Link>
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
