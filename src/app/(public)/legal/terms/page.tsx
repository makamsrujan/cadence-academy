import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms and privacy" };

export default function TermsPage() {
  return (
    <div className="shell" style={{ paddingBlock: "3rem 4rem", maxWidth: 760 }}>
      <div className="eyebrow">Legal</div>
      <h1 style={{ marginTop: "0.5rem" }}>Terms and privacy notice</h1>
      <p className="notice" style={{ marginTop: "1.5rem" }}>
        <strong>Draft for review.</strong> This is the operative policy of the platform as built, but
        it must be reviewed by qualified counsel and completed with the registered company details,
        governing law, refund terms and data-protection contact before launch.
      </p>

      <h2 style={{ marginTop: "2rem" }}>1. Independence</h2>
      <p className="small">
        Cadence Academy is an independent education provider. We are not Trinity College London, are
        not a Trinity Registered Exam Centre, and do not enter candidates for examinations. Syllabus
        references are provided for study planning; the official Trinity syllabus always governs.
      </p>

      <h2 style={{ marginTop: "1.5rem" }}>2. Unofficial assessment</h2>
      <p className="small">
        Mock examinations, automated marking and AI feedback are practice tools. They are not Trinity
        examinations, do not predict Trinity marks, and confer no qualification.
      </p>

      <h2 style={{ marginTop: "1.5rem" }}>3. Grade access</h2>
      <p className="small">
        Access to a grade is a platform policy. It requires an active subscription and a grade
        entitlement, which is granted for open-entry levels, on approval of a certificate for the
        previous level, or by an administrator. This policy is ours and is not a Trinity entry
        requirement.
      </p>

      <h2 style={{ marginTop: "1.5rem" }}>4. Subscriptions</h2>
      <p className="small">
        Subscriptions renew automatically until cancelled. Cancellation stops future renewals and
        access continues to the end of the paid period. Failed payments move the subscription to
        past due and access may be suspended until payment succeeds.
      </p>

      <h2 style={{ marginTop: "1.5rem" }}>5. Recordings and certificates</h2>
      <p className="small">
        Microphone or MIDI capture requires your explicit consent each time you start a practice
        session. Audio is analysed to produce feedback; it is retained only if you keep the attempt,
        and can be deleted. Certificates are stored securely, used solely to verify grade access, and
        are visible to you and to the reviewer handling the request. Automated systems may classify a
        document but never approve it.
      </p>

      <h2 style={{ marginTop: "1.5rem" }}>6. Children and families</h2>
      <p className="small">
        Where a learner is below the digital-consent age in their jurisdiction, a parent or guardian
        must create and manage the account and consent to recording and data processing.
      </p>

      <h2 style={{ marginTop: "1.5rem" }}>7. Content rights</h2>
      <p className="small">
        Course notes, exercises and recordings produced by the academy are our property or licensed to
        us. Third-party works are made available only where a licence or permission permits it.
        Downloading is disabled where a licence does not allow it.
      </p>

      <h2 style={{ marginTop: "1.5rem" }}>8. Acceptable use</h2>
      <p className="small">
        Accounts are personal. Sharing course access, scraping content, or submitting another
        person&rsquo;s performance or certificate is prohibited and may result in suspension.
      </p>
    </div>
  );
}
