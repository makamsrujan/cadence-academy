import Link from "next/link";
import type { Metadata } from "next";
import { listFamilies } from "@/server/catalogue";

export const metadata: Metadata = { title: "Qualification catalogue" };
export const dynamic = "force-dynamic";

export default async function QualificationsPage() {
  const families = await listFamilies();

  return (
    <div className="shell" style={{ paddingBlock: "3rem 4rem" }}>
      <div className="eyebrow">Catalogue</div>
      <h1 style={{ marginTop: "0.5rem" }}>Qualifications we build for</h1>
      <p className="lede" style={{ marginTop: "1rem" }}>
        Each family is a separate pathway with its own levels, examination formats and syllabus
        documents. Instruments are listed individually because requirements differ by instrument,
        not just by grade.
      </p>

      {families.length === 0 && <div className="notice" style={{ marginTop: "1.5rem" }}>The qualification catalogue is being reviewed and is not available in this preview yet. General original practice is available separately.</div>}

      <div className="grid" style={{ marginTop: "2.5rem" }}>
        {families.map((family) => (
          <div key={family.id} className="card" style={{ display: "grid", gap: "0.75rem" }}>
            <div className="spread" style={{ alignItems: "baseline" }}>
              <h2 style={{ fontSize: "1.6rem" }}>{family.name}</h2>
              <div className="row">
                <span className="badge">{family.instrumentCount} instruments</span>
                <span className={`badge ${family.publishedCourses > 0 ? "ok" : "warn"}`}>
                  {family.publishedCourses} published course{family.publishedCourses === 1 ? "" : "s"}
                </span>
              </div>
            </div>
            <p className="muted" style={{ margin: 0 }}>
              {family.description}
            </p>
            <p className="small" style={{ margin: 0 }}>
              <strong>Levels:</strong>{" "}
              {family.levelNames.length ? family.levelNames.join(" · ") : "Confirming with the official source"}
            </p>
            <div className="row">
              <Link href={`/qualifications/${family.code}`} className="btn small ghost">
                Open family
              </Link>
              {family.sourceUrl && (
                <a
                  href={family.sourceUrl}
                  className="small muted"
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  Official source &nearr;
                </a>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="notice" style={{ marginTop: "2.5rem" }}>
        <strong>How to read this catalogue.</strong> Where listed, levels and instruments are transcribed from
        official Trinity pages. Syllabus requirement text is only published after a source document
        has been ingested, reviewed and mapped. A family with no published course is one where that
        work is still in progress - not a hidden placeholder.
      </div>
    </div>
  );
}
