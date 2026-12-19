import Link from "next/link";
import { listRepertoire } from "@/server/syllabus";
import { requireUser } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function RepertoirePage() {
  await requireUser("/admin/repertoire");
  const entries = await listRepertoire();

  const duets = entries.filter((entry) => entry.isDuet).length;
  const restricted = entries.filter((entry) => entry.rightsStatus === "unavailable").length;

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Syllabus intelligence</div>
          <h1 style={{ fontSize: "2rem", marginTop: "0.3rem" }}>Repertoire catalogue</h1>
          <p className="small muted" style={{ marginBottom: 0 }}>
            Titles, composers and book codes only. No score, recording or book file is hosted here.
          </p>
        </div>
        <div className="row" style={{ gap: "0.4rem" }}>
          <span className="badge">{entries.length} entries</span>
          <span className="badge">{duets} duets</span>
          {restricted > 0 && <span className="badge warn">{restricted} unavailable</span>}
        </div>
      </div>

      <div className="notice" style={{ marginBottom: "1.25rem" }}>
        A repertoire entry is a citation, not a licence. Teaching a piece requires the student to hold the
        official book or a licensed edition; the platform may link to a publisher page but must not
        redistribute the music.
      </div>

      <div className="card">
        <table className="data">
          <thead>
            <tr>
              <th>#</th>
              <th>Instrument / grade</th>
              <th>Piece</th>
              <th>Composer</th>
              <th>Book</th>
              <th>Source page</th>
              <th>Rights</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.id}>
                <td className="small muted">{entry.entryNumber}</td>
                <td className="small">
                  {entry.instrumentName ?? "Subject"}
                  <div className="muted">{entry.levelName}</div>
                </td>
                <td className="small">
                  {entry.title}
                  {entry.isDuet ? <span className="badge" style={{ marginLeft: "0.4rem" }}>duet</span> : null}
                </td>
                <td className="small">
                  {entry.composer}
                  {entry.arranger ? <div className="muted">arr. {entry.arranger}</div> : null}
                </td>
                <td className="small muted">
                  {entry.sourceBook ?? "-"}
                  {entry.publisherCode ? <div>{entry.publisherCode}</div> : null}
                </td>
                <td className="small muted">
                  {entry.pageRef ?? "-"}
                  <div>{entry.documentTitle}</div>
                </td>
                <td className="small">{entry.rightsStatus}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {entries.length === 0 && (
          <p className="small muted" style={{ marginBottom: 0 }}>
            No repertoire imported yet. Open a repertoire list in{" "}
            <Link href="/admin/syllabus">Syllabus sources</Link> to add entries.
          </p>
        )}
      </div>
    </>
  );
}
