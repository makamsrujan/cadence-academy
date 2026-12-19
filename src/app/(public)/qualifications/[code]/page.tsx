import Link from "next/link";
import { notFound } from "next/navigation";
import { getFamilyDetail } from "@/server/catalogue";

export const dynamic = "force-dynamic";

export default async function FamilyPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const detail = await getFamilyDetail(code);
  if (!detail) notFound();

  const { family, instruments, levels, pathways, documents, courses } = detail;
  const categories = [...new Set(instruments.map((instrument) => instrument.category))];

  return (
    <div className="shell" style={{ paddingBlock: "2.5rem 4rem" }}>
      <Link href="/qualifications" className="small muted">
        &larr; All qualifications
      </Link>

      <div className="split" style={{ marginTop: "1.5rem" }}>
        <div>
          <div className="eyebrow">{family.verification === "verified" ? "Verified structure" : "Under verification"}</div>
          <h1 style={{ marginTop: "0.4rem" }}>{family.name}</h1>
          <p className="lede" style={{ marginTop: "1rem" }}>
            {family.description}
          </p>
          {family.officialSourceUrl && (
            <a href={family.officialSourceUrl} target="_blank" rel="noreferrer noopener" className="small">
              Official Trinity page &nearr;
            </a>
          )}
        </div>
        <div className="card flat">
          <div className="eyebrow">Levels</div>
          <div className="row" style={{ marginTop: "0.75rem" }}>
            {levels.map((level) => (
              <span key={level.id} className="badge">
                {level.name}
              </span>
            ))}
          </div>
          <div className="eyebrow" style={{ marginTop: "1.5rem" }}>
            Examination pathways
          </div>
          <div className="stack" style={{ marginTop: "0.6rem", gap: "0.5rem" }}>
            {pathways.map((pathway) => (
              <div key={pathway.id} className="small">
                <strong>{pathway.name}</strong>
                <div className="muted">{pathway.description}</div>
              </div>
            ))}
            {pathways.length === 0 && <p className="small muted">Pathways are confirmed during syllabus ingestion.</p>}
          </div>
        </div>
      </div>

      <h2 style={{ marginTop: "3rem" }}>Instruments and subjects</h2>
      <p className="small muted">
        {instruments.length} entries, grouped by family category. Requirements differ per instrument;
        choosing one opens a course only when that course has been published.
      </p>
      <div className="grid cols-3" style={{ marginTop: "1.25rem" }}>
        {categories.map((category) => (
          <div key={category} className="card flat">
            <div className="eyebrow">{category}</div>
            <ul style={{ listStyle: "none", padding: 0, margin: "0.75rem 0 0" }}>
              {instruments
                .filter((instrument) => instrument.category === category)
                .map((instrument) => (
                  <li key={instrument.id} className="small" style={{ padding: "0.3rem 0" }}>
                    {instrument.name}
                    {instrument.analysisProfile === "none" || instrument.analysisProfile === "monophonic" ? null : (
                      <span className="muted"> · {instrument.analysisProfile.replace("_", " ")}</span>
                    )}
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>

      <h2 style={{ marginTop: "3rem" }}>Syllabus sources</h2>
      <p className="small muted">
        These links are the authority for the courses we build. Document text is ingested, reviewed
        and mapped before any requirement is published.
      </p>
      <table className="data" style={{ marginTop: "1rem" }}>
        <thead>
          <tr>
            <th>Document</th>
            <th>Edition</th>
            <th>Status</th>
            <th>Source</th>
          </tr>
        </thead>
        <tbody>
          {documents.map((document) => (
            <tr key={document.id}>
              <td>{document.title}</td>
              <td className="small">{document.edition ?? "current"}</td>
              <td>
                <span className={`badge ${document.status === "published" ? "ok" : "warn"}`}>
                  {document.status === "published" ? "published" : "requirements pending"}
                </span>
              </td>
              <td>
                <a href={document.sourceUrl} target="_blank" rel="noreferrer noopener" className="small">
                  Official PDF &nearr;
                </a>
              </td>
            </tr>
          ))}
          {documents.length === 0 && (
            <tr>
              <td colSpan={4} className="small muted">
                No syllabus document has been registered for this family yet. We do not publish
                courses without one.
              </td>
            </tr>
          )}
        </tbody>
      </table>

      <h2 style={{ marginTop: "3rem" }}>Courses</h2>
      {courses.length === 0 ? (
        <div className="card flat" style={{ marginTop: "1rem" }}>
          <p style={{ marginBottom: "0.4rem" }}>
            No {family.name} course has been published yet.
          </p>
          <p className="small muted" style={{ marginBottom: 0 }}>
            A course appears here only when its syllabus requirements are ingested, every mandatory
            requirement has a reviewed lesson, and the coverage dashboard reports 100%. Building the
            shell is not the same as publishing the course.
          </p>
        </div>
      ) : (
        <table className="data" style={{ marginTop: "1rem" }}>
          <thead>
            <tr>
              <th>Course</th>
              <th>Status</th>
              <th>Syllabus complete</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {courses.map((course) => (
              <tr key={course.id}>
                <td>{course.title}</td>
                <td>{course.status}</td>
                <td>{course.syllabusComplete ? "Yes" : "No"}</td>
                <td>
                  {course.status === "published" && (
                    <Link href={`/app/courses/${course.slug}`} className="btn small ghost">
                      Open
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
