import type { Metadata } from "next";

export const metadata: Metadata = { title: "About the academy" };

export default function AboutPage() {
  return (
    <div className="shell" style={{ paddingBlock: "3rem 4rem" }}>
      <div className="split">
        <div>
          <div className="eyebrow">Independence</div>
          <h1 style={{ marginTop: "0.5rem" }}>An independent academy, built on official sources</h1>
          <p className="lede" style={{ marginTop: "1rem" }}>
            Cadence Academy is a private music education platform. We design our own courses around
            publicly available Trinity College London syllabuses. We are not Trinity College London,
            we are not a registered exam centre, and we cannot enter you for an examination.
          </p>
          <p>
            Our mock examinations are practice tools. They are marked by software against our own
            criteria and are never described as Trinity results or examiner decisions.
          </p>
        </div>
        <div className="card dark">
          <div className="eyebrow" style={{ color: "var(--brass-light)" }}>What we will not do</div>
          <ul className="small" style={{ paddingLeft: "1.1rem", marginBottom: 0, lineHeight: 1.9 }}>
            <li>Publish a syllabus requirement we cannot trace to an official document.</li>
            <li>Reproduce Trinity books, graded repertoire, scores or recordings without rights.</li>
            <li>Present a placeholder video or scripted response as an AI lesson.</li>
            <li>Claim that a mock result predicts a Trinity mark.</li>
            <li>Tell you that Trinity requires our grade-gating policy. It does not.</li>
          </ul>
        </div>
      </div>

      <hr className="rule" />

      <div className="grid cols-3">
        <div>
          <h3>Catalogue integrity</h3>
          <p className="small muted">
            Every qualification, instrument and syllabus document carries a source URL and a
            verification status. Requirement text is imported from an approved document, checksummed,
            and reviewed before it can support a lesson.
          </p>
        </div>
        <div>
          <h3>Content rights</h3>
          <p className="small muted">
            Lesson notes, workbooks and exercises are written for Cadence Academy. Third-party
            material is only published with a recorded licence or written permission, with territory
            and expiry tracked.
          </p>
        </div>
        <div>
          <h3>Honest AI</h3>
          <p className="small muted">
            The tutor answers from approved course material and cites what it used. The listening
            engine reports uncertainty when the signal is poor instead of inventing mistakes.
          </p>
        </div>
      </div>

      <hr className="rule" />

      <h2>Data and privacy</h2>
      <div className="grid cols-2" style={{ marginTop: "1rem" }}>
        <p className="small">
          Recordings are captured only with explicit consent, stored privately, and can be deleted
          from the practice studio at any time. Certificates are stored encrypted, visible only to
          you and to the reviewer handling your request, and are deleted when you delete your
          account.
        </p>
        <p className="small">
          We do not use recordings to train models by default. Diagnostic audio analysis happens on
          our servers for the duration of the request; the raw recording is retained only when you
          choose to keep it for your own progress history.
        </p>
      </div>
    </div>
  );
}
