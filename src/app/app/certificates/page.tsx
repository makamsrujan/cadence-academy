import Link from "next/link";
import { asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  certificateReviews,
  certificates,
  instruments,
  levels,
  qualificationFamilies,
} from "@/db/schema";
import { CERTIFICATE_STATUS_LABEL } from "@/lib/certificates/state";
import { deleteCertificateAction, uploadCertificateAction } from "@/app/actions/certificates";
import { requireUser } from "@/server/session";

export const dynamic = "force-dynamic";

export default async function CertificatesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; uploaded?: string; deleted?: string }>;
}) {
  const user = await requireUser("/app/certificates");
  const { error, uploaded, deleted } = await searchParams;
  const db = await getDb();

  const [families, allInstruments, allLevels, own] = await Promise.all([
    db.select().from(qualificationFamilies).orderBy(asc(qualificationFamilies.sortOrder)),
    db.select().from(instruments).orderBy(asc(instruments.sortOrder)),
    db.select().from(levels).orderBy(asc(levels.ordinal)),
    db
      .select({
        id: certificates.id,
        status: certificates.status,
        uploadedAt: certificates.uploadedAt,
        examSessionDate: certificates.examSessionDate,
        result: certificates.result,
        levelName: levels.name,
        instrumentName: instruments.name,
        familyName: qualificationFamilies.name,
        reviewerNote: certificateReviews.reason,
        decision: certificateReviews.decision,
      })
      .from(certificates)
      .innerJoin(levels, eq(levels.id, certificates.levelId))
      .innerJoin(qualificationFamilies, eq(qualificationFamilies.id, certificates.familyId))
      .leftJoin(instruments, eq(instruments.id, certificates.instrumentId))
      .leftJoin(
        certificateReviews,
        eq(certificateReviews.certificateId, certificates.id),
      )
      .where(eq(certificates.userId, user.id))
      .orderBy(desc(certificates.uploadedAt)),
  ]);

  const latestByCertificate = new Map<string, { note: string | null; decision: string }>();
  for (const row of own) {
    if (row.decision && !latestByCertificate.has(row.id)) {
      latestByCertificate.set(row.id, { note: row.reviewerNote, decision: row.decision });
    }
  }
  const unique = [...new Map(own.map((row) => [row.id, row])).values()].filter(
    (row) => row.status !== "deleted",
  );

  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">Grade access</div>
          <h1 style={{ fontSize: "2.1rem", marginTop: "0.3rem" }}>Certificates</h1>
        </div>
        <span className="badge">Optional</span>
      </div>

      <div className="notice" style={{ marginBottom: "1.5rem" }}>
        <strong>Certificates are optional.</strong> Choose a starting level in your pathway without
        uploading a previous certificate. A certificate submitted here is reviewed by staff and does
        not replace an eligible paid subscription or confirm examination eligibility.
      </div>

      {error && <div className="alert" role="alert">{error}</div>}
      {uploaded && <div className="card flat" style={{ marginBottom: "1rem" }}>Certificate received and queued for review.</div>}
      {deleted && <div className="card flat" style={{ marginBottom: "1rem" }}>Certificate deleted, including the stored file.</div>}

      <div className="split">
        <div>
          <h2 style={{ fontSize: "1.3rem" }}>Your submissions</h2>
          {unique.length === 0 ? (
            <p className="small muted">
              No certificates uploaded yet. You can select a starting level without one.
            </p>
          ) : (
            <div className="stack" style={{ marginTop: "0.75rem" }}>
              {unique.map((row) => {
                const label = CERTIFICATE_STATUS_LABEL[row.status as keyof typeof CERTIFICATE_STATUS_LABEL];
                const badgeClass =
                  row.status === "approved" ? "ok" : row.status === "pending_review" ? "warn" : "bad";
                const review = latestByCertificate.get(row.id);
                return (
                  <div key={row.id} className="card flat">
                    <div className="spread">
                      <div>
                        <strong>
                          {row.familyName} · {row.instrumentName ?? "all instruments"} · {row.levelName}
                        </strong>
                        <div className="small muted">
                          Uploaded {row.uploadedAt.toISOString().slice(0, 10)}
                          {row.examSessionDate ? ` · exam ${row.examSessionDate}` : ""}
                          {row.result ? ` · ${row.result}` : ""}
                        </div>
                      </div>
                      <span className={`badge ${badgeClass}`}>{label}</span>
                    </div>
                    {review?.note && (
                      <p className="small" style={{ margin: "0.6rem 0 0" }}>
                        Reviewer note: {review.note}
                      </p>
                    )}
                    {row.status !== "approved" && (
                      <form action={deleteCertificateAction} style={{ marginTop: "0.6rem" }}>
                        <input type="hidden" name="certificateId" value={row.id} />
                        <button className="btn small danger" type="submit">
                          Delete upload
                        </button>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {process.env.PREVIEW_MODE === "true" ? <div className="card flat"><strong>Uploads unavailable in this preview</strong><p className="small muted">Do not upload certificates or other sensitive files to the temporary preview.</p></div> : <form action={uploadCertificateAction} className="card" encType="multipart/form-data">
          <div className="eyebrow">Upload a certificate</div>
          <div className="field" style={{ marginTop: "0.75rem" }}>
            <label htmlFor="familyId">Qualification family</label>
            <select id="familyId" name="familyId" required>
              {families.map((family) => (
                <option key={family.id} value={family.id}>
                  {family.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="instrumentId">Instrument</label>
            <select id="instrumentId" name="instrumentId" required>
              {families.map((family) => (
                <optgroup key={family.id} label={family.name}>
                  {allInstruments
                    .filter((instrument) => instrument.familyId === family.id)
                    .map((instrument) => (
                      <option key={instrument.id} value={instrument.id}>
                        {instrument.name}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="levelId">Grade or level on the certificate</label>
            <select id="levelId" name="levelId" required>
              {families.map((family) => (
                <optgroup key={family.id} label={family.name}>
                  {allLevels
                    .filter((level) => level.familyId === family.id)
                    .map((level) => (
                      <option key={level.id} value={level.id}>
                        {level.name}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="examSessionDate">Exam date (optional)</label>
            <input id="examSessionDate" name="examSessionDate" type="date" />
          </div>
          <div className="field">
            <label htmlFor="result">Result shown (optional)</label>
            <input id="result" name="result" type="text" maxLength={40} placeholder="Distinction" />
          </div>
          <div className="field">
            <label htmlFor="file">Certificate file</label>
            <input id="file" name="file" type="file" accept="application/pdf,image/png,image/jpeg" required />
            <span className="small muted">PDF, PNG or JPEG up to 10 MB. Stored privately.</span>
          </div>
          <button className="btn" type="submit">
            Submit for verification
          </button>
          <p className="small muted" style={{ marginTop: "0.75rem", marginBottom: 0 }}>
            Only you and the reviewer can open this file. You can delete it at any time.
          </p>
        </form>}
      </div>

      <p className="small muted" style={{ marginTop: "1.5rem" }}>
        Need a different pathway such as a diploma? <Link href="/help">Contact support</Link> so
        eligibility can be reviewed against the official requirements.
      </p>
    </>
  );
}
